import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'

/**
 * Les services aux établissements (29/12, lot 5, migration 0127).
 *
 * Trois promesses que le serveur tient, et non l'écran : une attestation
 * se vérifie sans compte par un numéro de la forme que la base accepte ;
 * le cahier des paiements reste aux cabinets ; les annonces comprises
 * suivent l'abonnement de l'établissement.
 */

const worker = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8').replace(/\r\n/g, '\n')
const migration = readFileSync(
  new URL('../../supabase/migrations/0127_attestations_et_paiements.sql', import.meta.url),
  'utf-8',
)

/** Le corps d'une route, de sa déclaration à la suivante. */
function route(declaration: string): string {
  const debut = worker.indexOf(declaration)
  assert.ok(debut >= 0, `route absente : ${declaration}`)
  const suite = worker.indexOf('\napp.', debut + declaration.length)
  return worker.slice(debut, suite < 0 ? undefined : suite)
}

describe('les attestations', () => {
  it('le numéro tiré a la forme que la base exige', () => {
    assert.match(migration, /check \(numero ~ '\^EQ-\[0-9\]\{4\}-\[A-Z0-9\]\{6\}\$'\)/)
    assert.match(worker, /return `EQ-\$\{maintenant\.getUTCFullYear\(\)\}-\$\{suite\}`/)
    // Trente-deux signes : un octet modulo 32 ne favorise aucun signe.
    assert.equal('ABCDEFGHJKLMNPQRSTUVWXYZ23456789'.length, 32)
    assert.match(worker, /const SIGNES_DU_NUMERO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'/)
  })

  it('délivrer est réservé à Pro et Ultime, et à ses propres apprenants', () => {
    const corps = route("app.post('/institution/attestations', async")
    assert.match(corps, /if \(!etablissement\.formule\.attestations\) return c\.json\(\{ error: REFUS_ATTESTATIONS, abonnement: true \}, 402\)/)
    assert.match(corps, /inscriptionDeLEtablissement\(corps\.data\.inscriptionId, etablissement\.id\)/)
  })

  it('la vérification publique ne lit aucune session et ne montre aucun numéro de téléphone', () => {
    const corps = route("app.get('/attestations/:numero'")
    assert.doesNotMatch(corps, /c\.get\('userId'\)/)
    assert.doesNotMatch(corps, /phone/)
    assert.match(corps, /valide: data\.retiree_le == null/)
  })
})

describe('le cahier des paiements', () => {
  it('reste aux cabinets et centres de formation', () => {
    assert.match(worker, /if \(etablissement\.type !== 'TRAINING_CENTER'\)/)
    for (const declaration of [
      "app.get('/institution/paiements'",
      "app.post('/institution/paiements', async",
      "app.post('/institution/paiements/frais'",
    ]) {
      assert.match(route(declaration), /const cabinet = await cabinetDuCompte\(userId\)/, declaration)
    }
  })

  it('n’encaisse rien : aucun appel au prestataire de paiement', () => {
    for (const declaration of ["app.post('/institution/paiements', async", "app.post('/institution/paiements/frais'"]) {
      assert.doesNotMatch(route(declaration), /djomy|payer|initier/i, declaration)
    }
    assert.match(migration, /moyen in \('ESPECES', 'ORANGE_MONEY', 'MTN_MOMO', 'VIREMENT', 'AUTRE'\)/)
  })
})

describe('les annonces selon l’abonnement', () => {
  it('Ultime comprend l’abonnement annonces ; Pro, une annonce par mois', () => {
    assert.match(worker, /const parLaFormule = formule\.annoncesParMois === null/)
    assert.match(worker, /const quota = actif \? ANNONCES_ABONNEMENT\.annonces : formule\.annoncesParMois \?\? 0/)
    assert.match(worker, /const comprise = abo\.publiees <= abo\.quota/)
  })

  it('la page publique ne lit que les annonces validées pour toute la communauté', () => {
    const corps = route("app.get('/promotions/publiques'")
    assert.match(corps, /\.eq\('status', 'ACTIVE'\)/)
    assert.match(corps, /\.eq\('visibility', 'PUBLIC'\)/)
    assert.doesNotMatch(corps, /c\.get\('userId'\)/)
  })
})
