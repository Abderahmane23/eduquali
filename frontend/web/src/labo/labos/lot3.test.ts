import { describe, expect, it } from 'vitest'

import { DEFIS_PAR_JOUR, tirer, type Candidat } from '../defis'
import {
  candidatsBalance,
  depart,
  diviser,
  diviseur,
  ecrire,
  EQUATIONS,
  faire,
  pesee,
  refus,
  verification,
  peutRetirerUn,
  peutRetirerX,
  resolue,
  resoudre,
  retirerUn,
  retirerX,
  valeurLue,
} from './balance.regles'
import {
  calcul,
  candidatsStats,
  DEPART as CLASSE_DE_DEPART,
  etendue,
  frequence,
  mediane,
  mode,
  moyenne,
  serie,
  total,
  tousLesReglages as reglagesStats,
} from './stats.regles'
import {
  angle,
  candidatsTriangle,
  cosinus,
  DEPART as TRIANGLE_DE_DEPART,
  ecrireHypotenuse,
  ecrireRapport,
  entiere,
  hypotenuse,
  sinus,
  tangente,
  tousLesReglages as reglagesTriangle,
} from './triangle.regles'

/*
 * Les labos du 23/12, lot 3 : le triangle rectangle, la balance des
 * équations, les notes de la classe. Programme de 10e année.
 */
const JOURS = Array.from({ length: 21 }, (_, i) => new Date(Date.UTC(2026, 11, 21 + i)).toISOString().slice(0, 10))
const LONG = 30_000

function cinqParJour<E>(labo: 'triangle' | 'balance' | 'stats', candidats: Candidat<E>[]) {
  for (const jour of JOURS) {
    const defis = tirer(jour, labo, candidats)
    expect(defis.length, jour).toBe(DEFIS_PAR_JOUR)
    expect(new Set(defis.map((d) => d.consigne)).size, jour).toBe(DEFIS_PAR_JOUR)
  }
}

describe('le triangle rectangle', () => {
  const t = { adjacent: 4, oppose: 3 }

  it('PYTHAGORE, PUIS LE SINUS, LE COSINUS ET LA TANGENTE', () => {
    expect(hypotenuse(t)).toBe(5)
    expect(entiere(t)).toBe(5)
    expect(entiere({ adjacent: 4, oppose: 4 })).toBeNull()
    expect(sinus(t)).toBeCloseTo(0.6, 12)
    expect(cosinus(t)).toBeCloseTo(0.8, 12)
    expect(tangente(t)).toBe(0.75)
    expect(angle(t)).toBeCloseTo(36.8699, 3)
    expect(angle({ adjacent: 5, oppose: 5 })).toBeCloseTo(45, 10)
    // sin² + cos² = 1, pour tous les triangles du labo.
    for (const e of reglagesTriangle()) expect(sinus(e) ** 2 + cosinus(e) ** 2).toBeCloseTo(1, 12)
  })

  it('UN RAPPORT EXACT S’ÉCRIT EN FRACTION, UN AUTRE EN DÉCIMALES', () => {
    expect(ecrireRapport(3, 5, 0.6)).toBe('3/5 = 0,6')
    expect(ecrireRapport(6, 10, 0.6)).toBe('3/5 = 0,6')
    expect(ecrireRapport(4, null, 4 / Math.hypot(4, 4))).toBe('0,707')
    // Un entier ne se répète pas : « 1 », et non « 1 = 1 ».
    expect(ecrireRapport(5, 5, 1)).toBe('1')
  })

  it('L’HYPOTÉNUSE S’ÉCRIT JUSTE, OU SOUS SA RACINE', () => {
    expect(ecrireHypotenuse(t)).toBe('5')
    expect(ecrireHypotenuse({ adjacent: 7, oppose: 5 })).toBe('√74 ≈ 8,6')
  })

  it('CHAQUE CONSIGNE A UN TRIANGLE QUI LA RÉUSSIT, ET LE TRIANGLE DE L’OUVERTURE N’EN RÉUSSIT AUCUNE', () => {
    const reglages = reglagesTriangle()
    for (const c of candidatsTriangle()) {
      expect(reglages.some((e) => c.reussi(e)), c.consigne).toBe(true)
      // Un défi réussi avant d'avoir touché à rien : dix points pour rien.
      expect(c.reussi(TRIANGLE_DE_DEPART), c.consigne).toBe(false)
    }
  })

  it('CINQ DÉFIS DIFFÉRENTS PAR JOUR', () => cinqParJour('triangle', candidatsTriangle()))
})

describe('la balance des équations', () => {
  it('QUARANTE ÉQUATIONS, TOUTES JUSTES, TOUTES DIFFÉRENTES', () => {
    expect(EQUATIONS.length).toBe(40)
    expect(new Set(EQUATIONS.map((e) => e.id)).size).toBe(40)
    expect(new Set(EQUATIONS.map((e) => ecrire(e))).size).toBe(40)
    for (const e of EQUATIONS) {
      // La solution vérifie l'équation.
      expect(e.a * e.solution + e.b, e.id).toBe(e.c * e.solution + e.d)
      expect(e.solution, e.id).toBeGreaterThanOrEqual(2)
      // Tout tient sur un plateau : cinq boîtes et dix-huit poids au plus.
      expect(Math.max(e.a, e.c), e.id).toBeLessThanOrEqual(5)
      expect(Math.max(e.b, e.d), e.id).toBeLessThanOrEqual(18)
    }
  })

  it('L’ÉQUATION S’ÉCRIT COMME ELLE EST POSÉE', () => {
    expect(ecrire({ a: 2, b: 3, c: 0, d: 11 })).toBe('2x + 3 = 11')
    expect(ecrire({ a: 3, b: 2, c: 1, d: 10 })).toBe('3x + 2 = x + 10')
    expect(ecrire({ a: 5, b: 0, c: 2, d: 9 })).toBe('5x = 2x + 9')
    expect(ecrire({ a: 0, b: 11, c: 2, d: 3 })).toBe('11 = 2x + 3')
  })

  it('LE MÊME GESTE DES DEUX CÔTÉS GARDE L’ÉQUILIBRE, ET NE RETIRE QUE CE QUI EST LÀ', () => {
    const e = depart('e-2-3-0-11')
    expect(peutRetirerX(e)).toBe(false)
    expect(retirerX(e)).toBe(e)
    expect(peutRetirerUn(e)).toBe(true)
    const sansPoids = retirerUn(retirerUn(retirerUn(e)))
    expect(ecrire(sansPoids)).toBe('2x = 8')
    expect(peutRetirerUn(sansPoids)).toBe(false)
    // On ne partage qu'une fois les boîtes seules, et quand le partage tombe juste.
    expect(diviseur(e)).toBeNull()
    expect(diviseur(sansPoids)).toBe(2)
    const fin = diviser(sansPoids)
    expect(ecrire(fin)).toBe('x = 4')
    expect(resolue(fin)).toBe(true)
    expect(valeurLue(fin)).toBe(4)
  })

  it('UN GESTE IMPOSSIBLE DIT POURQUOI, ET NE CHANGE RIEN', () => {
    const e = depart('e-2-3-0-11')
    expect(refus(e, 'un')).toBeNull()
    expect(refus(e, 'x')).toBe('Il n’y a pas de boîte à droite : on ne retire que ce qui est posé des deux côtés.')
    expect(refus(e, 'partage')).toBe('Des poids sont posés avec les boîtes : retirez-les d’abord des deux côtés.')
    expect(faire(e, 'x')).toBe(e)
    expect(ecrire(faire(e, 'un'))).toBe('2x + 2 = 10')
    const deuxCotes = depart('e-5-0-2-9')
    expect(refus(deuxCotes, 'un')).toBe('Il n’y a pas de poids à gauche : on ne retire que ce qui est posé des deux côtés.')
    expect(refus(deuxCotes, 'partage')).toBe('Il reste des boîtes des deux côtés : retirez-en d’abord une de chaque côté.')
    const fin = resoudre('e-2-3-0-11').etat
    for (const geste of ['un', 'x', 'partage'] as const) {
      expect(refus(fin, geste)).toBe('x est seul sur son plateau : l’équation est résolue.')
      expect(faire(fin, geste)).toBe(fin)
    }
  })

  it('LA SOLUTION SE VÉRIFIE DANS L’ÉQUATION DU DÉPART', () => {
    const parId = (id: string) => EQUATIONS.find((e) => e.id === id)!
    expect(verification(parId('e-2-3-0-11'))).toBe('2 × 4 + 3 = 11')
    expect(verification(parId('e-3-2-1-10'))).toBe('3 × 4 + 2 = 4 + 10')
    expect(verification(parId('e-0-11-2-3'))).toBe('11 = 2 × 4 + 3')
    expect(pesee(parId('e-3-2-1-10'))).toBe(14)
    // Aucune équation n'est résolue en arrivant.
    for (const e of EQUATIONS) expect(resolue(depart(e.id)), e.id).toBe(false)
  })

  it('CHAQUE ÉQUATION SE RÉSOUT PAR LES GESTES DU LABO, ET DONNE SA SOLUTION', () => {
    for (const e of EQUATIONS) {
      const { etat, gestes } = resoudre(e.id)
      expect(resolue(etat), ecrire(e)).toBe(true)
      expect(valeurLue(etat), ecrire(e)).toBe(e.solution)
      expect(gestes, ecrire(e)).toBeLessThanOrEqual(20)
    }
    // Un défi ne se réussit que sur SON équation.
    const [premier, second] = candidatsBalance()
    const resolu = resoudre(EQUATIONS[0]!.id).etat
    expect(premier!.reussi(resolu)).toBe(true)
    expect(second!.reussi(resolu)).toBe(false)
    expect(premier!.reussi(depart(EQUATIONS[0]!.id))).toBe(false)
  })

  it('CINQ DÉFIS DIFFÉRENTS PAR JOUR', () => cinqParJour('balance', candidatsBalance()))
})

describe('les notes de la classe', () => {
  // Deux élèves à 8, un à 10, trois à 12, aucun à 14, un à 16.
  const classe = { effectifs: [2, 1, 3, 0, 1] }

  it('L’EFFECTIF, LA MOYENNE, LA MÉDIANE, LE MODE, L’ÉTENDUE ET LA FRÉQUENCE', () => {
    expect(total(classe)).toBe(7)
    expect(serie(classe)).toEqual([8, 8, 10, 12, 12, 12, 16])
    expect(moyenne(classe)).toBeCloseTo(78 / 7, 12)
    expect(mediane(classe)).toBe(12)
    expect(mode(classe)).toBe(12)
    expect(etendue(classe)).toBe(8)
    expect(frequence(classe, 12)).toBeCloseTo(3 / 7, 12)
    // Un effectif pair : la médiane est entre les deux notes du milieu.
    expect(mediane({ effectifs: [1, 1, 1, 1, 0] })).toBe(11)
  })

  it('UNE CLASSE VIDE N’A NI MOYENNE NI MÉDIANE, ET DEUX NOTES À ÉGALITÉ N’ONT PAS DE MODE', () => {
    const vide = { effectifs: [0, 0, 0, 0, 0] }
    expect([moyenne(vide), mediane(vide), mode(vide), etendue(vide)]).toEqual([null, null, null, null])
    expect(frequence(vide, 12)).toBe(0)
    expect(mode({ effectifs: [2, 0, 2, 0, 0] })).toBeNull()
  })

  it('LE CALCUL DE LA MOYENNE SE POSE, ET DIT QUAND IL NE TOMBE PAS JUSTE', () => {
    expect(calcul(CLASSE_DE_DEPART)).toBe('(1 × 8 + 2 × 10 + 1 × 12) ÷ 4 = 40 ÷ 4 = 10')
    expect(calcul(classe)).toBe('(2 × 8 + 1 × 10 + 3 × 12 + 1 × 16) ÷ 7 = 78 ÷ 7 ≈ 11,14')
    expect(calcul({ effectifs: [0, 0, 0, 0, 0] })).toBeNull()
  })

  it('CHAQUE CONSIGNE A UNE CLASSE QUI LA RÉUSSIT, ET LA CLASSE DE L’OUVERTURE N’EN RÉUSSIT AUCUNE', () => {
    const reglages = reglagesStats()
    expect(reglages.length).toBe(16807)
    const impossibles = candidatsStats().filter((c) => !reglages.some((e) => c.reussi(e))).map((c) => c.consigne)
    expect(impossibles).toEqual([])
    expect(candidatsStats().filter((c) => c.reussi(CLASSE_DE_DEPART)).map((c) => c.consigne)).toEqual([])
  }, LONG)

  it('CINQ DÉFIS DIFFÉRENTS PAR JOUR', () => cinqParJour('stats', candidatsStats()))
})
