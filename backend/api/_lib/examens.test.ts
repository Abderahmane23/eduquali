import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  dansLeTemps,
  dureeValide,
  examenDuNiveau,
  examenValide,
  mention,
  noteSur20,
  secondesRestantes,
} from './examens.ts'

describe('les examens blancs (20/12)', () => {
  it('DEUX EXAMENS : LE BEPC ET LE BAC', () => {
    assert.equal(examenValide('BEPC'), true)
    assert.equal(examenValide('BAC'), true)
    assert.equal(examenValide('CEE'), false)
  })

  it('le niveau dit l’examen préparé', () => {
    assert.equal(examenDuNiveau('lvl_10'), 'BEPC')
    assert.equal(examenDuNiveau('lvl_terminale'), 'BAC')
    assert.equal(examenDuNiveau('lvl_12'), 'BAC')
    assert.equal(examenDuNiveau('lvl_7'), null)
  })

  it('LA NOTE EST SUR 20, AU DEMI-POINT', () => {
    assert.equal(noteSur20(7, 10), 14)
    assert.equal(noteSur20(1, 3), 6.5)
    assert.equal(noteSur20(0, 0), 0)
    assert.equal(noteSur20(12, 10), 20)
  })

  it('une durée entre 5 minutes et 4 heures', () => {
    assert.equal(dureeValide(60), true)
    assert.equal(dureeValide(4), false)
    assert.equal(dureeValide(241), false)
    assert.equal(dureeValide(30.5), false)
  })

  it('LE CHRONOMÈTRE EST CELUI DU SERVEUR, AVEC DEUX MINUTES DE GRÂCE', () => {
    const debut = new Date('2026-12-20T10:00:00Z')
    assert.equal(dansLeTemps(debut, 60, new Date('2026-12-20T11:01:59Z')), true)
    assert.equal(dansLeTemps(debut, 60, new Date('2026-12-20T11:02:01Z')), false)
    assert.equal(dansLeTemps(null, 60, debut), false)
    assert.equal(secondesRestantes(debut, 60, new Date('2026-12-20T10:59:00Z')), 60)
    assert.equal(secondesRestantes(debut, 60, new Date('2026-12-20T12:00:00Z')), 0)
  })

  it('une mention en mots', () => {
    assert.equal(mention(9.5), 'À retravailler')
    assert.equal(mention(10), 'La moyenne')
    assert.equal(mention(17), 'Très bien')
  })
})
