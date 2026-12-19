import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Le parrainage et la provenance (19/12), tenus par la migration 0091 et
 * quatre routes. Faute de base locale, on relit ce qui décide.
 */
const migration = readFileSync(
  new URL('../../supabase/migrations/0091_parrainage_et_provenance.sql', import.meta.url),
  'utf-8',
)
const route = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8')
const corps = (debut: string) => {
  const i = route.indexOf(debut)
  assert.ok(i > 0, `${debut} a disparu`)
  return route.slice(i, route.indexOf('\napp.', i + 1))
}

describe('le parrainage (19/12)', () => {
  it('LE LIEN SE POSE UNE FOIS, CÔTÉ SERVEUR, ET PAS UN MOIS PLUS TARD', () => {
    assert.match(migration, /if code = '' or deja is not null then/)
    assert.match(migration, /cree < now\(\) - interval '2 days'/)
    assert.match(migration, /revoke all on function lier_parrainage\(uuid, text, text\) from authenticated/)
  })

  it('celui qui invite gagne 100 points, une fois par ami, et jamais pour lui-même', () => {
    assert.match(migration, /crediter_points\(parrain, 100, 'Ami invité', 'parrainage:' \|\| p_compte\)/)
    assert.match(migration, /if parrain = p_compte then/)
  })

  it('un code d’école rattache l’inscrit à l’école qui l’a fait venir', () => {
    assert.match(migration, /update profiles set ecole_d_origine = ecole/)
  })

  it('la route lie le compte de l’appelant, et pas un autre', () => {
    assert.match(corps("app.post('/parrainage/lier'"), /p_compte: userId/)
  })

  it('UN TÉMOIGNAGE N’EST PUBLIÉ QU’AVEC ACCORD', () => {
    assert.match(migration, /accord_publication boolean not null default false/)
    assert.match(corps("app.post('/temoignages'"), /accord_publication: recu\.data\.accord/)
  })

  it('les provenances sont réservées à l’exploitation', () => {
    assert.match(corps("app.get('/operations/provenances'"), /operateurOf\(c\.get\('userId'\)\)/)
  })
})
