import { proche, type Candidat } from '../defis'
import type { Explication } from '../explications'

/**
 * La pile électrochimique (23/12, lot 2). Programme de 10e année : « Pile
 * électrochimique », « Pile cuivre-zinc », « Pile Daniell », « Oxydoréduction
 * par transfert d'électrons ».
 *
 * Deux lames de métal, chacune dans une solution de ses ions, un pont salin.
 * Le métal le plus réducteur cède ses électrons : c'est la borne négative.
 *
 * Les tensions sont les valeurs théoriques à 25 °C, pour des solutions à
 * 1 mol/L (potentiels standards des manuels). Une vraie pile en donne un peu
 * moins : c'est dit à l'écran.
 */
export type IdDeMetal = 'mg' | 'zn' | 'fe' | 'cu' | 'ag'

export interface Metal {
  id: IdDeMetal
  nom: string
  /** « le zinc », « l'argent » : dans une phrase. */
  article: string
  symbole: string
  /** L'ion en solution : « Zn²⁺ ». */
  ion: string
  /** Les électrons échangés par atome. */
  electrons: number
  /** Le potentiel standard du couple, en volts. */
  potentiel: number
  couleur: string
}

/** Du plus réducteur au moins réducteur. */
export const METAUX: Metal[] = [
  { id: 'mg', nom: 'Magnésium', article: 'le magnésium', symbole: 'Mg', ion: 'Mg²⁺', electrons: 2, potentiel: -2.37, couleur: '#d5d9e0' },
  { id: 'zn', nom: 'Zinc', article: 'le zinc', symbole: 'Zn', ion: 'Zn²⁺', electrons: 2, potentiel: -0.76, couleur: '#9aa7b4' },
  { id: 'fe', nom: 'Fer', article: 'le fer', symbole: 'Fe', ion: 'Fe²⁺', electrons: 2, potentiel: -0.44, couleur: '#6f757d' },
  { id: 'cu', nom: 'Cuivre', article: 'le cuivre', symbole: 'Cu', ion: 'Cu²⁺', electrons: 2, potentiel: 0.34, couleur: '#c8733a' },
  { id: 'ag', nom: 'Argent', article: 'l’argent', symbole: 'Ag', ion: 'Ag⁺', electrons: 1, potentiel: 0.8, couleur: '#e3e6ea' },
]

export interface EtatPile {
  gauche: IdDeMetal
  droite: IdDeMetal
  /** Le pont salin est en place : sans lui, le circuit est ouvert. */
  pont: boolean
}

/**
 * La pile à l'ouverture : deux lames de cuivre, aucune tension. La pile
 * zinc-cuivre, plus attendue, réussissait huit défis avant le premier geste
 * (épreuve du lot 2).
 */
export const DEPART: EtatPile = { gauche: 'cu', droite: 'cu', pont: true }

export const metal = (id: IdDeMetal) => METAUX.find((m) => m.id === id)!

/** La tension aux bornes, en volts : zéro sans pont, ou avec deux fois le même métal. */
export function tension(e: EtatPile): number {
  if (!e.pont) return 0
  return Math.round(Math.abs(metal(e.gauche).potentiel - metal(e.droite).potentiel) * 100) / 100
}

/** Le côté de la borne négative : celui du métal le plus réducteur. Nul sans courant. */
export function borneNegative(e: EtatPile): 'gauche' | 'droite' | null {
  if (tension(e) === 0) return null
  return metal(e.gauche).potentiel < metal(e.droite).potentiel ? 'gauche' : 'droite'
}

/** Ce qui se passe à chaque lame : l'oxydation à la borne négative, la réduction à l'autre. */
export function demiEquations(e: EtatPile): { oxydation: string; reduction: string } | null {
  const cote = borneNegative(e)
  if (!cote) return null
  const moins = metal(cote === 'gauche' ? e.gauche : e.droite)
  const plus = metal(cote === 'gauche' ? e.droite : e.gauche)
  const n = (k: number) => (k > 1 ? `${k} ` : '')
  return {
    oxydation: `${moins.symbole} → ${moins.ion} + ${n(moins.electrons)}e⁻`,
    reduction: `${plus.ion} + ${n(plus.electrons)}e⁻ → ${plus.symbole}`,
  }
}

export function tousLesReglages(): EtatPile[] {
  const liste: EtatPile[] = []
  for (const g of METAUX) {
    for (const d of METAUX) {
      for (const pont of [true, false]) liste.push({ gauche: g.id, droite: d.id, pont })
    }
  }
  return liste
}

/** « 1,10 V » : toujours deux décimales, comme sur un voltmètre. */
export const volts = (v: number) =>
  `${v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} V`

export function candidatsPile(): Candidat<EtatPile>[] {
  const liste: Candidat<EtatPile>[] = []
  const REGLE = 'La tension est l’écart entre les deux métaux : plus ils sont éloignés dans le classement, plus elle est grande.'
  const paires: [Metal, Metal][] = []
  METAUX.forEach((a, i) => METAUX.slice(i + 1).forEach((b) => paires.push([a, b])))
  const tensions = paires.map(([a, b]) => Math.round((b.potentiel - a.potentiel) * 100) / 100)

  for (const v of tensions) {
    liste.push({
      genre: 'tension',
      consigne: `Montez une pile de ${volts(v)}.`,
      indice: REGLE,
      reussi: (e) => proche(tension(e), v, 0.005),
    })
  }

  for (const m of METAUX.slice(0, -1)) {
    liste.push({
      genre: 'borne',
      consigne: `Montez une pile dont ${m.article} est la borne négative.`,
      indice: 'La borne négative est le métal qui cède le plus facilement ses électrons.',
      reussi: (e) => {
        const cote = borneNegative(e)
        return cote !== null && (cote === 'gauche' ? e.gauche : e.droite) === m.id
      },
    })
  }
  for (const m of METAUX.slice(1)) {
    liste.push({
      genre: 'borne',
      consigne: `Montez une pile dont ${m.article} est la borne positive.`,
      indice: 'À la borne positive, les ions du métal captent des électrons : il se dépose.',
      reussi: (e) => {
        const cote = borneNegative(e)
        return cote !== null && (cote === 'gauche' ? e.droite : e.gauche) === m.id
      },
    })
  }

  liste.push(
    {
      genre: 'extreme',
      seul: true,
      consigne: 'Montez la pile qui donne la plus grande tension.',
      indice: 'Le métal le plus réducteur d’un côté, le moins réducteur de l’autre.',
      reussi: (e) => proche(tension(e), Math.max(...tensions), 0.005),
    },
    {
      genre: 'extreme',
      seul: true,
      consigne: 'Montez la pile qui donne la plus petite tension, sans qu’elle soit nulle.',
      indice: 'Deux métaux voisins dans le classement.',
      reussi: (e) => proche(tension(e), Math.min(...tensions), 0.005),
    },
  )

  for (const m of METAUX) {
    for (const seuil of [0.5, 1, 1.5, 2, 3]) {
      const possible = METAUX.some((autre) => Math.abs(autre.potentiel - m.potentiel) > seuil)
      if (!possible) continue
      liste.push({
        genre: 'avec',
        // « d'argent », et non « de argent ».
        consigne: `Avec une lame ${/^[aeiou]/i.test(m.nom) ? 'd’' : 'de '}${m.nom.toLowerCase()}, obtenez plus de ${volts(seuil)}.`,
        indice: REGLE,
        reussi: (e) => (e.gauche === m.id || e.droite === m.id) && tension(e) > seuil,
      })
    }
  }

  for (const m of METAUX.slice(0, -1)) {
    liste.push({
      genre: 'sens',
      consigne: `Mettez ${m.article} à gauche, et faites aller les électrons de la gauche vers la droite.`,
      indice: 'Dans le fil, les électrons vont de la borne négative à la borne positive.',
      reussi: (e) => e.gauche === m.id && borneNegative(e) === 'gauche',
    })
  }
  for (const m of METAUX.slice(1)) {
    liste.push({
      genre: 'sens',
      consigne: `Mettez ${m.article} à gauche, et faites aller les électrons de la droite vers la gauche.`,
      indice: 'Dans le fil, les électrons vont de la borne négative à la borne positive.',
      reussi: (e) => e.gauche === m.id && borneNegative(e) === 'droite',
    })
  }

  for (const [a, b] of [paires[5]!, paires[0]!, paires[9]!]) {
    liste.push({
      genre: 'pont',
      seul: true,
      consigne: `Montez une pile ${a.nom.toLowerCase()}-${b.nom.toLowerCase()}, puis retirez le pont salin.`,
      indice: 'Sans pont salin, les ions ne passent plus d’un bécher à l’autre : le circuit est ouvert.',
      reussi: (e) =>
        !e.pont && ((e.gauche === a.id && e.droite === b.id) || (e.gauche === b.id && e.droite === a.id)),
    })
  }

  return liste
}

/* --- Les mots du labo (25/12) : chaque valeur dite avant sa formule ---------- */

/** La phrase sous le grand chiffre : ce qui manque, ou ce qu'est la tension. */
export function decrirePile(e: EtatPile): string {
  if (!e.pont) return 'Sans pont salin, le circuit est ouvert : aucune tension.'
  if (tension(e) === 0) return 'Deux lames du même métal ne donnent aucune tension.'
  return 'La tension naît de la différence entre les deux métaux.'
}

export function expliquerPile(e: EtatPile): Explication {
  const formule = { mots: 'Valeurs théoriques, pour des solutions à 1 mol/L. Une vraie pile donne un peu moins.' }
  const cote = borneNegative(e)
  const equations = demiEquations(e)
  if (!cote || !equations) return { valeurs: [], formule }
  const negatif = metal(cote === 'gauche' ? e.gauche : e.droite)
  const positif = metal(cote === 'gauche' ? e.droite : e.gauche)
  return {
    valeurs: [
      { nom: 'Borne négative', valeur: negatif.nom, sens: `Ce métal cède des électrons, il s’oxyde : ${equations.oxydation}.` },
      { nom: 'Borne positive', valeur: positif.nom, sens: `Ses ions prennent ces électrons, ils se réduisent : ${equations.reduction}.` },
    ],
    formule,
  }
}
