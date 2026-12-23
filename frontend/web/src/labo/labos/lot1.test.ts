import { describe, expect, it } from 'vitest'

import { DEFIS_PAR_JOUR, tirer } from '../defis'
import {
  candidatsDroites,
  equation,
  fraction,
  longueur,
  milieu,
  ordonnee,
  pente,
  tousLesReglages as reglagesDroites,
  vecteur,
} from './droites.regles'
import {
  candidatsProjectile,
  dureeDuVol,
  fleche,
  portee,
  position,
  tousLesReglages as reglagesProjectile,
} from './projectile.regles'
import { ABSCISSES, candidatsTangente, ecrireTangente, FONCTIONS, nombreDerive, sens, tangente } from './tangente.regles'

/*
 * Les labos du 23/12, lot 1. Une consigne impossible ferait perdre confiance
 * dans tout le labo : chaque consigne est donc essayée sur TOUS les réglages
 * de son labo, et les formules sur des valeurs connues.
 */
const JOURS = Array.from({ length: 21 }, (_, i) => new Date(Date.UTC(2026, 11, 21 + i)).toISOString().slice(0, 10))
const LONG = 30_000

describe('droites et vecteurs', () => {
  const A = { ax: 1, ay: 2, bx: 4, by: 0 }

  it('LE VECTEUR, LA PENTE, L’ORDONNÉE À L’ORIGINE, LE MILIEU ET LA LONGUEUR', () => {
    expect(vecteur(A)).toEqual({ x: 3, y: -2 })
    expect(pente(A)).toBeCloseTo(-2 / 3, 10)
    expect(ordonnee(A)).toBeCloseTo(8 / 3, 10)
    expect(milieu(A)).toEqual({ x: 2.5, y: 1 })
    expect(longueur({ ax: 0, ay: 0, bx: 3, by: 4 })).toBe(5)
    // Une droite verticale n'a pas de coefficient directeur.
    expect(pente({ ax: 2, ay: 0, bx: 2, by: 3 })).toBeNull()
  })

  it('L’ÉQUATION S’ÉCRIT EN FRACTIONS, COMME AU COLLÈGE', () => {
    expect(fraction(4, -6)).toBe('−2/3')
    expect(fraction(6, 3)).toBe('2')
    expect(equation(A)).toBe('y = −(2/3)x + 8/3')
    expect(equation({ ax: 0, ay: -1, bx: 1, by: 1 })).toBe('y = 2x − 1')
    expect(equation({ ax: 0, ay: 0, bx: 2, by: 2 })).toBe('y = x')
    expect(equation({ ax: -1, ay: 3, bx: 4, by: 3 })).toBe('y = 3')
    expect(equation({ ax: -2, ay: 0, bx: -2, by: 5 })).toBe('x = −2')
    expect(equation({ ax: 1, ay: 1, bx: 1, by: 1 })).toBe('A et B sont confondus')
  })

  it('CHAQUE CONSIGNE A UN RÉGLAGE QUI LA RÉUSSIT', () => {
    const reglages = reglagesDroites()
    for (const c of candidatsDroites()) expect(reglages.some((e) => c.reussi(e)), c.consigne).toBe(true)
  }, LONG)

  it('CINQ DÉFIS DIFFÉRENTS PAR JOUR', () => {
    for (const jour of JOURS) {
      const defis = tirer(jour, 'droites', candidatsDroites())
      expect(defis.length, jour).toBe(DEFIS_PAR_JOUR)
      expect(new Set(defis.map((d) => d.consigne)).size, jour).toBe(DEFIS_PAR_JOUR)
    }
  }, LONG)
})

describe('tangente et dérivée', () => {
  it('LE NOMBRE DÉRIVÉ EST LA PENTE DE LA TANGENTE', () => {
    // f(x) = 0,5x² − 2 : f′(x) = x. En 2, la tangente passe par (2 ; 0) avec la pente 2.
    const e = { fonction: 'carre', x0: 2 }
    expect(nombreDerive(e)).toBe(2)
    expect(tangente(e)).toEqual({ m: 2, p: -4 })
    expect(ecrireTangente(e)).toBe('y = 2x − 4')
    expect(ecrireTangente({ fonction: 'carre', x0: 0 })).toBe('y = −2')
    expect(ecrireTangente({ fonction: 'carre', x0: 1 })).toBe('y = x − 2,5')
  })

  it('LE POINT CHOISI NE SORT JAMAIS DU REPÈRE', () => {
    for (const f of FONCTIONS) {
      for (const x of ABSCISSES) expect(Math.abs(f.f(x)), `${f.id} en ${x}`).toBeLessThanOrEqual(6)
    }
  })

  it('LA DÉRIVÉE ÉCRITE EST BIEN CELLE DE LA FONCTION', () => {
    // Le taux d'accroissement, sur un pas minuscule, rejoint la dérivée.
    for (const f of FONCTIONS) {
      for (const x of ABSCISSES) {
        const h = 1e-6
        expect((f.f(x + h) - f.f(x - h)) / (2 * h), `${f.id} en ${x}`).toBeCloseTo(f.d(x), 4)
        expect((f.d(x + h) - f.d(x - h)) / (2 * h), `${f.id}'' en ${x}`).toBeCloseTo(f.d2(x), 4)
      }
    }
  })

  it('MAXIMUM, MINIMUM, MONTE, DESCEND', () => {
    expect(sens({ fonction: 'cube', x0: -1 })).toBe('maximum')
    expect(sens({ fonction: 'cube', x0: 1 })).toBe('minimum')
    expect(sens({ fonction: 'cube', x0: 2 })).toBe('monte')
    expect(sens({ fonction: 'cube', x0: 0 })).toBe('descend')
    expect(sens({ fonction: 'bosse', x0: 1 })).toBe('maximum')
  })

  it('CHAQUE CONSIGNE A UN POINT QUI LA RÉUSSIT', () => {
    const reglages = FONCTIONS.flatMap((f) => ABSCISSES.map((x0) => ({ fonction: f.id, x0 })))
    for (const c of candidatsTangente()) expect(reglages.some((e) => c.reussi(e)), c.consigne).toBe(true)
  })

  it('CINQ DÉFIS DIFFÉRENTS PAR JOUR', () => {
    for (const jour of JOURS) {
      const defis = tirer(jour, 'tangente', candidatsTangente())
      expect(defis.length, jour).toBe(DEFIS_PAR_JOUR)
      expect(new Set(defis.map((d) => d.consigne)).size, jour).toBe(DEFIS_PAR_JOUR)
    }
  })
})

describe('le tir d’un projectile', () => {
  const tir = { angle: 45, vitesse: 20, arrivee: true }

  it('LA PORTÉE, LA HAUTEUR ET LA DURÉE, SANS AIR', () => {
    // À 45° et 20 m/s : R = v² ÷ g = 40,8 m ; H = R ÷ 4 ; T = 2 v sin 45° ÷ g.
    expect(portee(tir)).toBeCloseTo(400 / 9.8, 6)
    expect(fleche(tir)).toBeCloseTo(100 / 9.8, 6)
    expect(dureeDuVol(tir)).toBeCloseTo((2 * 20 * Math.SQRT1_2) / 9.8, 6)
    // Le projectile retombe où la formule le dit, et ne passe pas sous le sol.
    expect(position(tir, dureeDuVol(tir)).x).toBeCloseTo(portee(tir), 6)
    expect(position(tir, dureeDuVol(tir) + 1).y).toBe(0)
  })

  it('DEUX ANGLES QUI FONT 90° ENVOIENT AUSSI LOIN, ET 45° LE PLUS LOIN', () => {
    expect(portee({ ...tir, angle: 30 })).toBeCloseTo(portee({ ...tir, angle: 60 }), 9)
    for (const angle of [15, 30, 40, 50, 60, 75]) expect(portee({ ...tir, angle })).toBeLessThan(portee(tir))
  })

  it('CHAQUE CONSIGNE A UN RÉGLAGE QUI LA RÉUSSIT, ET NE SE RÉUSSIT PAS SANS TIRER', () => {
    const reglages = reglagesProjectile()
    for (const c of candidatsProjectile()) {
      expect(reglages.some((e) => c.reussi(e)), c.consigne).toBe(true)
      expect(reglages.some((e) => c.reussi({ ...e, arrivee: false })), c.consigne).toBe(false)
    }
  })

  it('CINQ DÉFIS DIFFÉRENTS PAR JOUR', () => {
    for (const jour of JOURS) {
      const defis = tirer(jour, 'projectile', candidatsProjectile())
      expect(defis.length, jour).toBe(DEFIS_PAR_JOUR)
      expect(new Set(defis.map((d) => d.consigne)).size, jour).toBe(DEFIS_PAR_JOUR)
    }
  })
})
