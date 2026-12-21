import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { lireLesFiches } from './fiches.ts'

const bon = {
  lisible: true,
  titre: 'La photosynthèse',
  matiere: 'SVT',
  resume: 'Les plantes vertes fabriquent du glucose avec la lumière.',
  carte: {
    centre: 'Photosynthèse',
    branches: [
      { titre: 'Où ?', idees: ['Les feuilles'] },
      { titre: 'Entrées', idees: ['CO₂', 'Eau'] },
      { titre: 'Sorties', idees: ['Glucose', 'O₂'] },
    ],
  },
  fiches: [1, 2, 3, 4].map((n) => ({ recto: `Question ${n}`, verso: `Réponse ${n}` })),
  qcm: [1, 2, 3].map((n) => ({
    question: `Question ${n} ?`,
    reponses: ['A', 'B', 'C', 'D'],
    juste: 1,
    explication: 'Parce que.',
  })),
}

/** Ce que rend le modèle passe par cette relecture avant la Biblio (21/12). */
describe('les fiches tirées d’un cours', () => {
  it('UNE RÉPONSE COMPLÈTE EST GARDÉE', () => {
    const f = lireLesFiches(bon)
    assert.ok(f)
    assert.equal(f.carte.branches.length, 3)
    assert.equal(f.qcm[0]!.juste, 1)
  })

  it('UN DOCUMENT ILLISIBLE, OU TROP MAIGRE, NE DONNE RIEN', () => {
    assert.equal(lireLesFiches({ ...bon, lisible: false }), null)
    assert.equal(lireLesFiches({ ...bon, fiches: bon.fiches.slice(0, 2) }), null)
    assert.equal(lireLesFiches({ ...bon, resume: '' }), null)
  })

  it('UNE QUESTION SANS BONNE RÉPONSE VALABLE, OU À DEUX RÉPONSES IDENTIQUES, EST ÉCARTÉE', () => {
    const qcm = [
      ...bon.qcm,
      { question: 'Hors bornes ?', reponses: ['A', 'B'], juste: 5, explication: '' },
      { question: 'Doublon ?', reponses: ['Oui', 'oui', 'Non'], juste: 0, explication: '' },
    ]
    assert.equal(lireLesFiches({ ...bon, qcm })!.qcm.length, 3)
  })

  it('LES BORNES TIENNENT : SIX BRANCHES AU PLUS, DES TEXTES COURTS', () => {
    const branches = Array.from({ length: 9 }, (_, i) => ({ titre: `B${i} ${'x'.repeat(80)}`, idees: ['i'] }))
    const f = lireLesFiches({ ...bon, carte: { centre: 'C', branches } })!
    assert.equal(f.carte.branches.length, 6)
    assert.ok(f.carte.branches.every((b) => b.titre.length <= 40))
  })
})
