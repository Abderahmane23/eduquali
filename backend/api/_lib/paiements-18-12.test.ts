import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/**
 * Les paiements qui échouent (revue du 18/12) : double encaissement, demande
 * bloquée pour toujours, abonnement payé et jamais posé, place retenue toute
 * la nuit, message technique à l'écran. Ce qui ne doit pas revenir.
 */
const route = readFileSync('api/[[...route]].ts', 'utf-8')
const corpsDe = (tete: string): string => {
  const debut = route.indexOf(tete)
  assert.ok(debut > 0, tete)
  return route.slice(debut, route.indexOf('\n})\n', debut))
}
const fonction = (tete: string): string => {
  const debut = route.indexOf(tete)
  assert.ok(debut > 0, tete)
  return route.slice(debut, route.indexOf('\n}\n', debut))
}

describe('le webhook et les tentatives', () => {
  it('un événement d’une autre transaction ne touche pas la tentative en cours', () => {
    const aide = fonction('function tentativeAnterieure(')
    assert.match(aide, /courante === transactionId\) return null/)
    assert.match(aide, /if \(nouveau !== 'PAID'\) return \{ tentativeAnterieure: true \}/)
    // Un second succès sur un achat payé est signalé, pas ignoré.
    assert.match(aide, /DOUBLE ENCAISSEMENT/)
  })

  it('les deux branches — cours et abonnement — le vérifient avant tout changement', () => {
    const webhook = corpsDe("app.post('/payments/djomy/webhook'")
    assert.equal(webhook.match(/tentativeAnterieure\(/g)?.length, 2)
    const coursAvant = webhook.indexOf('tentativeAnterieure(achat,')
    const coursChange = webhook.indexOf("if (!canTransition(String(achat.status), nouveau))")
    assert.ok(coursAvant > 0 && coursAvant < coursChange)
    // Les deux lectures portent la transaction en cours.
    assert.equal(webhook.match(/\.select\('id, status, amount, provider_ref'\)/g)?.length, 2)
  })

  it('un abonnement qui n’a pas pu s’écrire laisse l’encaisseur rejouer', () => {
    const webhook = corpsDe("app.post('/payments/djomy/webhook'")
    const branche = webhook.slice(webhook.indexOf('const achatDeFormule'), webhook.indexOf("return c.json({ received: true, plan: true })"))
    // Chaque 500 de la branche retire d'abord l'événement du journal.
    const cinqCents = branche.match(/, 500\)/g)?.length ?? 0
    const retraits = branche.match(/from\('payment_events'\)\.delete\(\)/g)?.length ?? 0
    assert.equal(cinqCents, 2)
    assert.equal(retraits, cinqCents)
  })
})

describe('une demande en attente ne bloque plus pour toujours', () => {
  it('après dix minutes, on demande à l’encaisseur où elle en est', () => {
    const aide = fonction('async function relancerLaDemande(')
    assert.match(aide, /10 \* 60_000/)
    assert.match(aide, /djomy\.paymentStatus\(ref\)/)
    assert.match(aide, /statut === 'FAILED' \|\| statut === 'CANCELLED'/)
  })

  it('le cours, la place et l’abonnement s’en servent', () => {
    for (const tete of ["app.post('/purchases'", "app.post('/live/enrol'", "app.post('/abonnement'"]) {
      assert.match(corpsDe(tete), /relancerLaDemande\(/, tete)
    }
  })

  it('deux abonnements différents ne se paient pas en même temps', () => {
    const abonnement = corpsDe("app.post('/abonnement'")
    assert.match(abonnement, /\.neq\('plan', corps\.data\.plan\)/)
    assert.match(abonnement, /attend déjà votre validation/)
  })
})

describe('le reste', () => {
  it('les places retenues sont rendues tous les quarts d’heure', () => {
    assert.match(corpsDe("app.post('/live/rappels'"), /releaseExpiredSeats\(\)/)
  })

  it('le message de l’encaisseur reste au journal, l’écran reçoit une phrase', () => {
    const lancement = fonction('async function startPayment(')
    // Le détail part au journal ; la phrase envoyée à l'écran est fixe.
    assert.doesNotMatch(lancement, /const message =\s*cause instanceof DjomyError/)
    assert.match(lancement, /Vérifiez le numéro, puis réessayez\./)
  })
})
