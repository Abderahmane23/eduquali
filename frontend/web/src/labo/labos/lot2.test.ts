import { describe, expect, it } from 'vitest'

import { DEFIS_PAR_JOUR, tirer, type Candidat } from '../defis'
import { candidatsOptique, image, taille, tousLesReglages as reglagesOptique } from './optique.regles'
import {
  candidatsPh,
  concentration,
  ecrireConcentration,
  INDICATEURS,
  nature,
  ph,
  teinte,
  tousLesReglages as reglagesPh,
} from './ph.regles'
import {
  borneNegative,
  candidatsPile,
  demiEquations,
  METAUX,
  tension,
  tousLesReglages as reglagesPile,
} from './pile.regles'

/*
 * Les labos du 23/12, lot 2 : le pH, la pile, la lentille. Chaque consigne est
 * essayée sur tous les réglages de son labo ; les formules, sur des valeurs
 * que tout manuel donne.
 */
const JOURS = Array.from({ length: 21 }, (_, i) => new Date(Date.UTC(2026, 11, 21 + i)).toISOString().slice(0, 10))

function cinqParJour<E>(labo: 'ph' | 'pile' | 'optique', candidats: () => Candidat<E>[]) {
  for (const jour of JOURS) {
    const defis = tirer(jour, labo, candidats())
    expect(defis.length, jour).toBe(DEFIS_PAR_JOUR)
    expect(new Set(defis.map((d) => d.consigne)).size, jour).toBe(DEFIS_PAR_JOUR)
  }
}

describe('acide ou base : le pH', () => {
  const acide = { solution: 'acide' as const, dilutions: 0, indicateur: 'bbt' as const }

  it('DIX FOIS PLUS DILUÉ, UNE UNITÉ DE pH VERS 7', () => {
    expect(ph(acide)).toBe(1)
    expect(ph({ ...acide, dilutions: 3 })).toBe(4)
    expect(ph({ ...acide, solution: 'base' })).toBe(13)
    expect(ph({ ...acide, solution: 'base', dilutions: 5 })).toBe(8)
    // L'eau reste à 7, quoi qu'on y ajoute d'eau.
    expect(ph({ ...acide, solution: 'eau', dilutions: 4 })).toBe(7)
    // Une solution acide ne devient jamais basique : cinq dilutions au plus.
    expect(ph({ ...acide, dilutions: 9 })).toBe(6)
  })

  it('ACIDE SOUS 7, BASIQUE AU-DESSUS, ET LA CONCENTRATION SE DIVISE PAR DIX', () => {
    expect(nature(acide)).toBe('acide')
    expect(nature({ ...acide, solution: 'eau' })).toBe('neutre')
    expect(nature({ ...acide, solution: 'base', dilutions: 5 })).toBe('basique')
    expect(concentration(acide)).toBeCloseTo(0.1, 12)
    expect(ecrireConcentration(concentration({ ...acide, dilutions: 2 })!)).toBe('0,001 mol/L')
    expect(ecrireConcentration(concentration({ ...acide, dilutions: 5 })!)).toBe('0,000001 mol/L')
    expect(concentration({ ...acide, solution: 'eau' })).toBeNull()
  })

  it('LES INDICATEURS VIRENT OÙ LES MANUELS LE DISENT', () => {
    const avec = (indicateur: 'bbt' | 'phenol' | 'helianthine', solution: 'acide' | 'eau' | 'base', dilutions: number) =>
      teinte({ solution, dilutions, indicateur }).mot
    expect([avec('bbt', 'acide', 0), avec('bbt', 'eau', 0), avec('bbt', 'base', 0)]).toEqual(['jaune', 'verte', 'bleue'])
    // pH 6 : encore acide, déjà dans la zone verte du bleu de bromothymol.
    expect(avec('bbt', 'acide', 5)).toBe('verte')
    // pH 8 : basique, mais sous le virage de la phénolphtaléine (8,2).
    expect(avec('phenol', 'base', 5)).toBe('incolore')
    expect(avec('phenol', 'base', 4)).toBe('rose')
    expect([avec('helianthine', 'acide', 1), avec('helianthine', 'acide', 3), avec('helianthine', 'acide', 4)]).toEqual(['rouge', 'orange', 'jaune'])
    // Chaque teinte a une couleur, et deux teintes voisines ne se confondent pas.
    for (const i of INDICATEURS) expect(new Set(i.teintes.map((t) => t.couleur)).size, i.id).toBe(i.teintes.length)
  })

  it('CHAQUE CONSIGNE A UN RÉGLAGE QUI LA RÉUSSIT', () => {
    const reglages = reglagesPh()
    for (const c of candidatsPh()) expect(reglages.some((e) => c.reussi(e)), c.consigne).toBe(true)
  })

  it('CINQ DÉFIS DIFFÉRENTS PAR JOUR', () => cinqParJour('ph', candidatsPh))
})

describe('la pile électrochimique', () => {
  const daniell = { gauche: 'zn' as const, droite: 'cu' as const, pont: true }

  it('LA PILE DANIELL DONNE 1,10 V, ET LE ZINC EST SA BORNE NÉGATIVE', () => {
    expect(tension(daniell)).toBe(1.1)
    expect(borneNegative(daniell)).toBe('gauche')
    expect(borneNegative({ ...daniell, gauche: 'cu', droite: 'zn' })).toBe('droite')
    expect(demiEquations(daniell)).toEqual({ oxydation: 'Zn → Zn²⁺ + 2 e⁻', reduction: 'Cu²⁺ + 2 e⁻ → Cu' })
    // L'argent n'échange qu'un électron.
    expect(demiEquations({ gauche: 'cu', droite: 'ag', pont: true })?.reduction).toBe('Ag⁺ + e⁻ → Ag')
  })

  it('SANS PONT SALIN, OU AVEC DEUX FOIS LE MÊME MÉTAL, AUCUNE TENSION', () => {
    expect(tension({ ...daniell, pont: false })).toBe(0)
    expect(borneNegative({ ...daniell, pont: false })).toBeNull()
    expect(tension({ gauche: 'fe', droite: 'fe', pont: true })).toBe(0)
    expect(demiEquations({ gauche: 'fe', droite: 'fe', pont: true })).toBeNull()
  })

  it('LES DIX PILES ONT DIX TENSIONS DIFFÉRENTES, DU PLUS RÉDUCTEUR AU MOINS RÉDUCTEUR', () => {
    const potentiels = METAUX.map((m) => m.potentiel)
    expect([...potentiels].sort((a, b) => a - b)).toEqual(potentiels)
    const tensions = new Set<number>()
    METAUX.forEach((a, i) => METAUX.slice(i + 1).forEach((b) => tensions.add(tension({ gauche: a.id, droite: b.id, pont: true }))))
    expect(tensions.size).toBe(10)
    expect(Math.max(...tensions)).toBe(3.17)
  })

  it('CHAQUE CONSIGNE A UN MONTAGE QUI LA RÉUSSIT, ET « D’ARGENT » S’ÉLIDE', () => {
    const reglages = reglagesPile()
    const candidats = candidatsPile()
    for (const c of candidats) expect(reglages.some((e) => c.reussi(e)), c.consigne).toBe(true)
    expect(candidats.some((c) => c.consigne.includes('lame d’argent'))).toBe(true)
    expect(candidats.some((c) => c.consigne.includes('de argent'))).toBe(false)
  })

  it('CINQ DÉFIS DIFFÉRENTS PAR JOUR', () => cinqParJour('pile', candidatsPile))
})

describe('la lentille convergente', () => {
  it('1 ÷ f = 1 ÷ d + 1 ÷ d′', () => {
    // f = 10 cm, objet à 15 cm : image réelle à 30 cm, renversée, deux fois plus grande.
    expect(image({ f: 10, d: 15 })).toEqual({ genre: 'reelle', distance: 30, grandissement: -2 })
    // À 2f, l'image est à 2f, de même taille.
    expect(image({ f: 10, d: 20 })).toEqual({ genre: 'reelle', distance: 20, grandissement: -1 })
    // Entre la lentille et le foyer : virtuelle, droite, agrandie (la loupe).
    expect(image({ f: 10, d: 5 })).toEqual({ genre: 'virtuelle', distance: 10, grandissement: 2 })
    // Au foyer : à l'infini.
    expect(image({ f: 10, d: 10 })).toEqual({ genre: 'infini' })
  })

  it('LA TAILLE SE DIT EN MOTS', () => {
    expect(taille(-2)).toBe('2 fois plus grande que l’objet')
    expect(taille(-1)).toBe('de même taille que l’objet')
    expect(taille(-0.5)).toBe('2 fois plus petite que l’objet')
    expect(taille(2)).toBe('2 fois plus grande que l’objet')
  })

  it('CHAQUE CONSIGNE A UN RÉGLAGE QUI LA RÉUSSIT', () => {
    const reglages = reglagesOptique()
    for (const c of candidatsOptique()) expect(reglages.some((e) => c.reussi(e)), c.consigne).toBe(true)
  })

  it('CINQ DÉFIS DIFFÉRENTS PAR JOUR', () => cinqParJour('optique', candidatsOptique))
})
