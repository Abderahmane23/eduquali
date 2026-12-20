import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { melange, rangsDuJour, referenceDesPoints } from './questions-du-jour.ts'

describe('les questions du jour (20/12)', () => {
  it('TROIS QUESTIONS PAR JOUR, LES MÊMES POUR TOUS', () => {
    assert.deepEqual(rangsDuJour('2026-12-20'), [1, 2, 3])
    assert.deepEqual(rangsDuJour('2026-12-21'), [4, 5, 6])
    assert.deepEqual(rangsDuJour('2026-12-21'), rangsDuJour('2026-12-21'))
  })

  it('UN TOUR EN VINGT JOURS, SANS DOUBLON', () => {
    const vus = new Set<number>()
    for (let j = 0; j < 20; j++) {
      const jour = new Date(Date.parse('2026-12-20T00:00:00Z') + j * 86_400_000).toISOString().slice(0, 10)
      for (const r of rangsDuJour(jour)) vus.add(r)
    }
    assert.equal(vus.size, 60)
  })

  it('LE TOUR SUIVANT REPART DANS UN AUTRE ORDRE, LUI AUSSI COMPLET', () => {
    const second = melange(60, 1)
    assert.notDeepEqual(second, melange(60, 0))
    assert.equal(new Set(second).size, 60)
    assert.deepEqual(rangsDuJour('2027-01-09'), second.slice(0, 3))
  })

  it('les points : une référence par élève et par question, pour toujours', () => {
    assert.equal(referenceDesPoints('qdj-07', 'u1'), 'qdj:qdj-07:u1')
  })
})
