import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'

import { FORMULES, FORMULES_EN_VENTE } from './formules.ts'

/**
 * Lot 9 (29/12) : les limites levées sur ce que l'élève paie, les
 * abonnements d'élève retirés de la vente, la photo publique du professeur.
 */

const worker = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8').replace(/\r\n/g, '\n')
const partage = JSON.parse(readFileSync('../shared/formules/formules.json', 'utf-8')) as {
  formules: { code: string; enVente?: boolean; quotas: Record<string, { max: number | null }> }[]
}

function route(declaration: string): string {
  const debut = worker.indexOf(declaration)
  assert.ok(debut >= 0, `route absente : ${declaration}`)
  const suite = worker.indexOf('\napp.', debut + declaration.length)
  return worker.slice(debut, suite < 0 ? undefined : suite)
}

describe('les abonnements d’élève', () => {
  it('AUCUN N’EST EN VENTE, ICI COMME DANS LE FICHIER PARTAGÉ', () => {
    assert.equal(FORMULES_EN_VENTE.length, 0)
    for (const f of partage.formules) {
      assert.equal(f.enVente, false, f.code)
      assert.equal(FORMULES[f.code as keyof typeof FORMULES].enVente, f.enVente, f.code)
    }
  })

  it('UN ABONNEMENT RETIRÉ NE S’ACHÈTE PLUS ; LE STUDIO, SI', () => {
    const corps = route("app.post('/abonnement'")
    assert.match(corps, /\(corps\.data\.plan === 'PRO' \|\| corps\.data\.plan === 'MASTER'\) && !FORMULES\[corps\.data\.plan\]\.enVente/)
    assert.match(corps, /410/)
  })

  it('LES SÉANCES DU COMPTE GRATUIT N’ONT PLUS DE PLAFOND', () => {
    assert.equal(FORMULES.FREE.quotas.direct.max, null)
    assert.equal(partage.formules.find((f) => f.code === 'FREE')?.quotas.direct.max, null)
  })
})

describe('la photo publique du professeur', () => {
  it('LA ROUTE PUBLIQUE NE SERT QU’UNE PHOTO MONTRÉE, PAR UNE ADRESSE SIGNÉE', () => {
    const corps = route("app.get('/photos/professeurs/:teacherId'")
    assert.match(corps, /if \(!prof\?\.photo_publique \|\| !cle\) return c\.json\(\{ error: 'Photo indisponible\.' \}, 404\)/)
    // Une adresse signée, stable une heure depuis le 30/12 (mise en cache).
    assert.match(corps, /documents\.lectureEnCache\(cle\)/)
    assert.doesNotMatch(corps, /c\.get\('userId'\)/)
  })

  it('SEULE UNE CLÉ DÉPOSÉE PAR LE COMPTE DEVIENT SA PHOTO', () => {
    const corps = route("app.post('/teacher/photo', async")
    assert.match(corps, /if \(!corps\.data\.cle\.startsWith\(`photos\/\$\{userId\}\/`\)\)/)
  })

  it('UNE PHOTO N’EST PAS MONTRÉE PAR DÉFAUT', () => {
    const migration = readFileSync(new URL('../../supabase/migrations/0130_photo_publique.sql', import.meta.url), 'utf-8')
    assert.match(migration, /add column if not exists photo_publique boolean not null default false/)
  })
})
