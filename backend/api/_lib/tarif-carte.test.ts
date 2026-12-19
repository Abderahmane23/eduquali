import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { tarifsParProfesseur } from './tarif-carte.ts'

const offre = (teacher_id: string, hourly_rate: number | null, hourly_rate_max: number | null = null) =>
  ({ teacher_id, hourly_rate, hourly_rate_max })

describe('le tarif sur la carte d’un professeur (19/12)', () => {
  it('UNE OFFRE À PRIX UNIQUE DONNE UN PRIX, SANS PLAFOND', () => {
    assert.deepEqual(tarifsParProfesseur([offre('p1', 50000)]).get('p1'), { min: 50000, max: null })
  })

  it('PLUSIEURS OFFRES : DU PLUS BAS AU PLUS HAUT', () => {
    const t = tarifsParProfesseur([offre('p1', 60000, 80000), offre('p1', 40000), offre('p1', 100000)])
    assert.deepEqual(t.get('p1'), { min: 40000, max: 100000 })
  })

  it('une offre sans plancher, à zéro ou aux bornes inversées ne compte pas', () => {
    const t = tarifsParProfesseur([offre('p1', null), offre('p1', 0), offre('p1', 90000, 50000)])
    assert.equal(t.has('p1'), false)
  })

  it('chaque professeur garde ses propres bornes', () => {
    const t = tarifsParProfesseur([offre('p1', 50000), offre('p2', 70000, 90000)])
    assert.deepEqual(t.get('p1'), { min: 50000, max: null })
    assert.deepEqual(t.get('p2'), { min: 70000, max: 90000 })
  })
})
