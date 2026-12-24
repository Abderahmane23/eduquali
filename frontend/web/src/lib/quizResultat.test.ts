import { describe, expect, it } from 'vitest'

import { compterResultat, LIBELLE_DU_STATUT, statutDe, type EtapeDuResultat } from './quizResultat'

const etape = (position: number, juste: boolean | null): EtapeDuResultat => ({
  position,
  question: `Question ${position}`,
  juste,
  correctes: juste === null ? null : ['La bonne'],
})

describe('le résultat d’un quiz déjà passé', () => {
  it('UNE QUESTION SANS RÉPONSE N’EST NI JUSTE NI FAUSSE', () => {
    expect(statutDe(etape(1, true))).toBe('juste')
    expect(statutDe(etape(2, false))).toBe('fausse')
    expect(statutDe(etape(3, null))).toBe('sans')
    expect(LIBELLE_DU_STATUT.sans).toBe('Sans réponse')
  })

  it('LES TROIS COMPTES FONT LE NOMBRE DE QUESTIONS', () => {
    const etapes = [etape(1, true), etape(2, true), etape(3, false), etape(4, null), etape(5, true)]
    const compte = compterResultat(etapes)
    expect(compte).toEqual({ justes: 3, fausses: 1, sans: 1 })
    expect(compte.justes + compte.fausses + compte.sans).toBe(etapes.length)
    expect(compterResultat([])).toEqual({ justes: 0, fausses: 0, sans: 0 })
  })
})
