import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const route = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
const migration = readFileSync(
  new URL('../../supabase/migrations/0093_supprimer_son_compte.sql', import.meta.url),
  'utf-8',
)
const bloc = (debut: string) => {
  const i = route.indexOf(debut)
  assert.ok(i > -1, `${debut} a disparu`)
  return route.slice(i, route.indexOf('\napp.', i + debut.length))
}

describe('le compte, et la mise en vente (19/12)', () => {
  it('SUPPRIMER SON COMPTE : CONFIRMÉ PAR UN MOT, SUSPENDU, DEMANDE GARDÉE', () => {
    const b = bloc("app.post('/account/suppression'")
    assert.match(b, /'SUPPRIMER'/)
    assert.match(b, /from\('demandes_suppression'\)/)
    assert.match(b, /update\(\{ suspended: true \}\)\.eq\('id', userId\)/)
  })

  it('la demande n’est lisible que par le serveur', () => {
    assert.match(migration, /alter table demandes_suppression enable row level security/)
    assert.ok(!/create policy/.test(migration), 'une politique ouvrirait la table aux clients')
  })

  it('CORRIGER SON NOM NE TOUCHE QUE SON PROPRE PROFIL', () => {
    const b = bloc("app.patch('/account/nom'")
    assert.match(b, /\.eq\('id', userId\)/)
    assert.match(b, /first_name: corps\.data\.firstName/)
  })

  it('UN COURS NE SE MET EN VENTE QU’APRÈS VÉRIFICATION DE L’IDENTITÉ', () => {
    const b = bloc("app.patch('/courses/:id'")
    assert.match(b, /identity_status !== 'VERIFIED'/)
  })
})
