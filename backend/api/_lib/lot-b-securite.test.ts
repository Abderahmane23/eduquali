import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { lireCurseur } from './vitrine-ordre.ts'

/**
 * Revue de sécurité du 29/12, lot B : un paiement signé mais sans montant
 * ne s'active qu'après confirmation par Djomy, et le curseur de la vitrine
 * n'accepte qu'une date ISO.
 */
const worker = readFileSync(new URL('../[[...route]].ts', import.meta.url), 'utf-8').replace(/\r\n/g, '\n')

describe('Djomy : un événement sans montant', () => {
  it('se confirme auprès de Djomy avant d’activer quoi que ce soit', () => {
    const branches = worker.split("verdict === 'inconnu'").slice(1)
    assert.equal(branches.length, 3, 'annonces, abonnement et cours')
    for (const suite of branches) {
      assert.match(suite.slice(0, 700), /paiementConfirmeParDjomy\(/)
      assert.match(suite.slice(0, 900), /unconfirmed: true/)
    }
  })

  it('exige un statut SUCCESS, et refuse sans client Djomy', () => {
    const corps = worker.split('async function paiementConfirmeParDjomy')[1].slice(0, 400)
    assert.match(corps, /if \(!djomy/)
    assert.match(corps, /statut === 'SUCCESS'/)
  })
})

describe('Vitrine : le curseur', () => {
  it('accepte une date telle que Postgres la rend', () => {
    assert.deepEqual(lireCurseur('PUBLIC|2026-12-29T10:00:00.123456+00:00'), {
      groupe: 'PUBLIC',
      avant: '2026-12-29T10:00:00.123456+00:00',
    })
    assert.ok(lireCurseur('PRIVATE|2026-06-01T10:00:00Z'))
  })

  it('refuse ce qui ajouterait une condition au filtre', () => {
    assert.equal(lireCurseur('PUBLIC|2026-06-01,visibility.eq.PRIVATE'), null)
    assert.equal(lireCurseur('PUBLIC|2026-06-01)'), null)
    assert.equal(lireCurseur('PUBLIC|2026-06-01T10:00:00Z,owner_id.eq.x'), null)
    assert.equal(lireCurseur('PUBLIC|Mon, 01 Jun 2026 10:00:00 GMT'), null)
  })
})
