import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { montantRecu } from './paiement-recu.ts'

/**
 * Un paiement partiel n'ouvre pas le cours entier.
 *
 * Le webhook marquait `PAID` sur la seule foi du statut de l'événement : le
 * montant dû était lu et jamais comparé. Inoffensif en bac à sable, c'est une
 * faille le jour de la bascule en production.
 */
describe('le montant reçu', () => {
  it('couvre le montant dû, ou ne le couvre pas', () => {
    assert.equal(montantRecu(45000, 45000), 'suffisant')
    assert.equal(montantRecu(45000, 50000), 'suffisant')
    assert.equal(montantRecu(45000, 44999), 'insuffisant')
    assert.equal(montantRecu(45000, 0), 'insuffisant')
  })

  it('le montant dû arrive parfois en texte, depuis la base', () => {
    // `numeric` sort de PostgREST en chaîne selon la colonne.
    assert.equal(montantRecu('45000', 45000), 'suffisant')
    assert.equal(montantRecu('45000', 100), 'insuffisant')
  })

  it('UN MONTANT ABSENT N’EST PAS UN MONTANT NUL', () => {
    /*
     * Les noms de champs de l'encaisseur sont encore des hypothèses. Si le
     * montant arrivait sous un nom qu'on ne lit pas, le traiter comme zéro
     * refuserait TOUS les paiements, y compris les bons — et un cours payé
     * qui ne s'ouvre pas est la pire panne de ce produit.
     */
    assert.equal(montantRecu(45000, undefined), 'inconnu')
    assert.equal(montantRecu(45000, null), 'inconnu')
    assert.equal(montantRecu(45000, '45000'), 'inconnu')
    assert.equal(montantRecu(45000, Number.NaN), 'inconnu')
  })

  it('et un montant dû illisible ne permet pas de juger', () => {
    assert.equal(montantRecu(undefined, 45000), 'inconnu')
    assert.equal(montantRecu('gratuit', 45000), 'inconnu')
  })
})

describe('le webhook s’en sert avant de marquer payé', () => {
  const routes = readFileSync(
    new URL('../[[...route]].ts', import.meta.url),
    'utf-8',
  )
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')

  it('LE MONTANT EST COMPARÉ, ET UN PAIEMENT INSUFFISANT NE PASSE PAS', () => {
    assert.match(routes, /montantRecu\(achat\.amount, paiement\.paidAmount\)/)
    assert.match(routes, /underpaid: true/)
  })

  it('et la comparaison vient AVANT l’écriture du statut', () => {
    // Après, l'achat serait déjà `PAID` et le refus ne refuserait plus rien.
    const comparaison = routes.indexOf('montantRecu(achat.amount')
    const ecriture = routes.indexOf('miseAJour.paid_at')
    assert.ok(comparaison > 0, 'la comparaison a disparu')
    assert.ok(comparaison < ecriture, 'elle vient après l’écriture')
  })
})
