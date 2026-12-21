import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { defiConnu, defiDeLaReference, referenceDuDefi } from './labo.ts'

const MAINTENANT = new Date('2026-12-21T10:00:00Z')

/** Les défis du jour des labos (21/12) : ce que le serveur accepte de payer. */
describe('les défis des laboratoires', () => {
  it('UN DÉFI DU JOUR, DE LA VEILLE OU DU LENDEMAIN EST ACCEPTÉ', () => {
    assert.equal(defiConnu('ohm', '2026-12-21-0', MAINTENANT), true)
    assert.equal(defiConnu('chimie', '2026-12-20-4', MAINTENANT), true)
    assert.equal(defiConnu('chute', '2026-12-22-2', MAINTENANT), true)
  })

  it('UN AUTRE JOUR, UN RANG HORS DE 0 À 4 OU UN LABO INCONNU NE L’EST PAS', () => {
    assert.equal(defiConnu('ohm', '2026-12-18-0', MAINTENANT), false)
    assert.equal(defiConnu('ohm', '2026-12-21-5', MAINTENANT), false)
    assert.equal(defiConnu('cuisine', '2026-12-21-0', MAINTENANT), false)
    assert.equal(defiConnu('ohm', 'nimporte', MAINTENANT), false)
  })

  it('LES DÉFIS FIXES D’AVANT RESTENT ACCEPTÉS, ET LA RÉFÉRENCE SE RELIT', () => {
    assert.equal(defiConnu('ohm', 'allumer', MAINTENANT), true)
    const ref = referenceDuDefi('ohm', '2026-12-21-3', 'u1')
    assert.equal(ref, 'labo:ohm:2026-12-21-3:u1')
    assert.equal(defiDeLaReference(ref), 'ohm:2026-12-21-3')
  })
})
