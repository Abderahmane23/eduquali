import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import {
  atomes,
  bilan,
  discriminant,
  distanceParcourue,
  dureeDeChute,
  ecrireEquation,
  eclat,
  estEquilibree,
  intensiteMilliamperes,
  nombre,
  racines,
  REACTIONS,
  sommet,
  tensionR1,
  vitesseFinale,
} from './calculs'
import {
  DEFIS_CHIMIE,
  DEFIS_CHUTE,
  DEFIS_FONCTIONS,
  DEFIS_OHM,
  TOUS_LES_DEFIS,
} from './defis'

/**
 * Les laboratoires (21/12) : chaque formule, et chaque défi atteignable.
 * Un labo qui calcule faux enseigne faux : c'est la pire panne possible.
 */
describe('les calculs des laboratoires', () => {
  it('LA LOI D’OHM : I = U / (R₁ + R₂), ET RIEN QUAND LE CIRCUIT EST OUVERT', () => {
    expect(intensiteMilliamperes({ tension: 12, r1: 120, ferme: true })).toBeCloseTo(50, 6)
    expect(intensiteMilliamperes({ tension: 12, r1: 240, ferme: true })).toBeCloseTo(33.333, 2)
    expect(intensiteMilliamperes({ tension: 12, r1: 120, ferme: false })).toBe(0)
    expect(tensionR1({ tension: 12, r1: 120, ferme: true })).toBeCloseTo(6, 6)
    expect(eclat({ tension: 12, r1: 60, ferme: true })).toBe(1)
    expect(eclat({ tension: 12, r1: 60, ferme: false })).toBe(0)
  })

  it('LES FONCTIONS : RACINES, DISCRIMINANT, SOMMET', () => {
    expect(racines({ forme: 'affine', a: 2, b: -4, c: 0 })).toEqual([2])
    expect(racines({ forme: 'affine', a: 0, b: 3, c: 0 })).toEqual([])
    const p = { forme: 'second-degre' as const, a: 1, b: -3, c: 2 }
    expect(discriminant(p)).toBe(1)
    expect(racines(p)).toEqual([1, 2])
    expect(sommet(p)).toEqual({ x: 1.5, y: -0.25 })
    expect(racines({ forme: 'second-degre', a: 1, b: 0, c: 1 })).toEqual([])
    expect(racines({ forme: 'second-degre', a: 1, b: -2, c: 1 })).toEqual([1])
  })

  it('LA CHIMIE : CHAQUE RÉACTION S’ÉQUILIBRE PAR SA SOLUTION, ET PAS AUTREMENT', () => {
    expect(atomes('Fe2O3')).toEqual({ Fe: 2, O: 3 })
    expect(atomes('CH4')).toEqual({ C: 1, H: 4 })
    for (const r of REACTIONS) {
      expect(estEquilibree(r, r.solution), r.id).toBe(true)
      // Le double est équilibré, mais pas en plus petits entiers.
      expect(estEquilibree(r, r.solution.map((k) => k * 2)), r.id).toBe(false)
      expect(estEquilibree(r, r.solution.map(() => 1)), r.id).toBe(false)
    }
    const eau = REACTIONS[0]!
    expect(bilan(eau, [2, 1, 2]).gauche).toEqual({ H: 4, O: 2 })
    expect(ecrireEquation(eau, [2, 1, 2])).toBe('2H₂ + O₂ → 2H₂O')
  })

  it('LA CHUTE LIBRE : t = √(2h/g), v = g·t', () => {
    expect(dureeDeChute(45, 9.8)).toBeCloseTo(3.03, 2)
    expect(dureeDeChute(20, 1.6)).toBeCloseTo(5, 6)
    expect(vitesseFinale(20, 9.8)).toBeCloseTo(19.8, 1)
    expect(distanceParcourue(2, 9.8)).toBeCloseTo(19.6, 6)
    expect(nombre(33.333)).toBe('33,3')
  })
})

describe('les défis des laboratoires', () => {
  it('CHAQUE DÉFI A UN RÉGLAGE QUI LE RÉUSSIT', () => {
    expect(DEFIS_OHM.map((d) => d.reussi({ tension: 12, r1: 120, ferme: true }))).toEqual([true, true, false])
    expect(DEFIS_OHM[2]!.reussi({ tension: 4.5, r1: 240, ferme: true })).toBe(true)
    expect(DEFIS_FONCTIONS[0]!.reussi({ forme: 'affine', a: 2, b: 0, c: 0 })).toBe(true)
    expect(DEFIS_FONCTIONS[1]!.reussi({ forme: 'affine', a: -1, b: 3, c: 0 })).toBe(true)
    expect(DEFIS_FONCTIONS[2]!.reussi({ forme: 'second-degre', a: 1, b: 0, c: 2 })).toBe(true)
    for (const d of DEFIS_CHIMIE) {
      const r = REACTIONS.find((x) => x.id === d.id)!
      expect(d.reussi({ reaction: r.id, coefs: r.solution }), d.id).toBe(true)
    }
    expect(DEFIS_CHUTE[0]!.reussi({ hauteur: 20, astre: 'terre', arrivee: true })).toBe(true)
    expect(DEFIS_CHUTE[0]!.reussi({ hauteur: 20, astre: 'terre', arrivee: false })).toBe(false)
    expect(DEFIS_CHUTE[1]!.reussi({ hauteur: 45, astre: 'terre', arrivee: true })).toBe(true)
    expect(DEFIS_CHUTE[2]!.reussi({ hauteur: 20, astre: 'lune', arrivee: true })).toBe(true)
  })

  it('LE SERVEUR CONNAÎT EXACTEMENT LES MÊMES DÉFIS', () => {
    const serveur = readFileSync(
      new URL('../../../../backend/api/_lib/labo.ts', import.meta.url),
      'utf-8',
    )
    for (const [labo, ids] of Object.entries(TOUS_LES_DEFIS)) {
      expect(serveur, labo).toContain(`${labo}: [${ids.map((id) => `'${id}'`).join(', ')}]`)
    }
  })
})
