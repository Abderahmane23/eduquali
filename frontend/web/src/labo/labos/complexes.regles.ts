import { nombre } from '../calculs'
import { type Candidat } from '../defis'
import type { Explication, Reglage } from '../explications'

/**
 * Le plan complexe (23/12, lot 4). Programme de Terminale : « Nombres
 * complexes » (module et argument, représentation géométrique).
 *
 * Un point z = a + ib, à coordonnées entières. On le glisse, ou on le
 * transforme : multiplier par i le fait tourner d'un quart de tour, le
 * conjugué le reflète dans l'axe des réels, l'opposé le renvoie de l'autre
 * côté de O.
 */
export const BORNE = 6

export interface EtatComplexe {
  /** La partie réelle. */
  a: number
  /** La partie imaginaire. */
  b: number
}

/** Le point à l'ouverture : il ne réussit aucun défi (épreuve du lot 4). */
export const DEPART: EtatComplexe = { a: 4, b: 1 }

const MOINS = '−'
const entier = (n: number) => String(n).replace('-', MOINS)

/** « 3 + 4i », « −2i », « i », « 5 », « 0 » : la forme algébrique. */
export function ecrireZ(a: number, b: number): string {
  if (b === 0) return entier(a)
  const imaginaire = Math.abs(b) === 1 ? 'i' : `${Math.abs(b)}i`
  if (a === 0) return `${b < 0 ? MOINS : ''}${imaginaire}`
  return `${entier(a)} ${b < 0 ? MOINS : '+'} ${imaginaire}`
}

/** |z|² = a² + b² : un entier, qui se compare sans arrondi. */
export const carreDuModule = (e: EtatComplexe) => e.a ** 2 + e.b ** 2
export const module = (e: EtatComplexe) => Math.hypot(e.a, e.b)

/** « 5 », « √13 », « 2√2 » : la racine d'un entier, simplifiée. */
export function ecrireRacine(n: number): string {
  if (n === 0) return '0'
  let dehors = 1
  for (let d = Math.floor(Math.sqrt(n)); d >= 2; d--) {
    if (n % (d * d) === 0) {
      dehors = d
      break
    }
  }
  const dedans = n / (dehors * dehors)
  if (dedans === 1) return String(dehors)
  return dehors === 1 ? `√${dedans}` : `${dehors}√${dedans}`
}

/** L'argument principal, en degrés, dans ]−180 ; 180]. Nul pour z = 0. */
export function argument(e: EtatComplexe): number | null {
  if (e.a === 0 && e.b === 0) return null
  const degres = (Math.atan2(e.b, e.a) * 180) / Math.PI
  // Un zéro négatif (un point glissé sur l'axe depuis le bas) donnait −180° :
  // hors de l'intervalle, et « argument undefined » à l'écran (revue du 24/12).
  return degres === -180 ? 180 : degres
}

const EXACTS: Record<number, string> = {
  0: '0',
  1: 'π/4',
  2: 'π/2',
  3: '3π/4',
  4: 'π',
  [-1]: `${MOINS}π/4`,
  [-2]: `${MOINS}π/2`,
  [-3]: `${MOINS}3π/4`,
}

/** Le rang de l'argument en huitièmes de tour (−3 à 4), s'il tombe juste. */
export function huitiemes(e: EtatComplexe): number | null {
  const d = argument(e)
  if (d === null) return null
  const k = Math.round(d / 45)
  return Math.abs(d - k * 45) < 1e-9 ? k : null
}

/** « π/4 » quand l'angle tombe sur un huitième de tour, « ≈ 53,1° » sinon. */
export function ecrireArgument(e: EtatComplexe): string {
  const d = argument(e)
  if (d === null) return 'aucun'
  const k = huitiemes(e)
  return k !== null ? EXACTS[k]! : `≈ ${nombre(d, 1).replace('-', MOINS)}°`
}

/* --- Les trois transformations ---------------------------------------------- */

/** i × (a + ib) = −b + ia : un quart de tour dans le sens direct. */
export const foisI = (e: EtatComplexe): EtatComplexe => ({ a: e.b === 0 ? 0 : -e.b, b: e.a })
export const conjugue = (e: EtatComplexe): EtatComplexe => ({ a: e.a, b: e.b === 0 ? 0 : -e.b })
export const oppose = (e: EtatComplexe): EtatComplexe => ({ a: e.a === 0 ? 0 : -e.a, b: e.b === 0 ? 0 : -e.b })

type Paire = readonly [number, number]
const fois = ([a, b]: Paire, [c, d]: Paire): Paire => [a * c - b * d, a * d + b * c]
const est = (e: EtatComplexe, [a, b]: Paire) => e.a === a && e.b === b

export function tousLesReglages(): EtatComplexe[] {
  const liste: EtatComplexe[] = []
  for (let a = -BORNE; a <= BORNE; a++) {
    for (let b = -BORNE; b <= BORNE; b++) liste.push({ a, b })
  }
  return liste
}

/** Les produits à poser : le texte de l'énoncé, et ses deux facteurs. */
export const PRODUITS: { texte: string; facteurs: readonly [Paire, Paire] }[] = [
  { texte: 'i(2 + i)', facteurs: [[0, 1], [2, 1]] },
  { texte: 'i(3 − 2i)', facteurs: [[0, 1], [3, -2]] },
  { texte: '(1 + i)²', facteurs: [[1, 1], [1, 1]] },
  { texte: '(1 − i)²', facteurs: [[1, -1], [1, -1]] },
  { texte: '(2 + i)²', facteurs: [[2, 1], [2, 1]] },
  { texte: '(2 − i)²', facteurs: [[2, -1], [2, -1]] },
  { texte: '(2 + i)(1 + i)', facteurs: [[2, 1], [1, 1]] },
  { texte: '(1 + 2i)(2 − i)', facteurs: [[1, 2], [2, -1]] },
  { texte: '(1 + 2i)(1 + i)', facteurs: [[1, 2], [1, 1]] },
  { texte: '(1 + i)(1 − i)', facteurs: [[1, 1], [1, -1]] },
  { texte: '(1 + i)(2 + 2i)', facteurs: [[1, 1], [2, 2]] },
  { texte: '(3 + i)(1 − i)', facteurs: [[3, 1], [1, -1]] },
]

/** z² + p z + q = r + s i, à coefficients entiers. */
export const EQUATIONS: { texte: string; p: number; q: number; r: number; s: number; indice: string }[] = (() => {
  const CARRE = 'i² = −1 : le carré d’un imaginaire pur est un réel négatif.'
  const DOUBLE = '(a + ib)² = a² − b² + 2abi : cherchez a² = b².'
  const DELTA = 'Δ est négatif : les deux solutions sont conjuguées, z = (−b ± i√(−Δ)) ÷ (2a).'
  return [
    { texte: 'z² = −4', p: 0, q: 0, r: -4, s: 0, indice: CARRE },
    { texte: 'z² = −9', p: 0, q: 0, r: -9, s: 0, indice: CARRE },
    { texte: 'z² = −25', p: 0, q: 0, r: -25, s: 0, indice: CARRE },
    { texte: 'z² = 2i', p: 0, q: 0, r: 0, s: 2, indice: DOUBLE },
    { texte: 'z² = −2i', p: 0, q: 0, r: 0, s: -2, indice: DOUBLE },
    { texte: 'z² = 8i', p: 0, q: 0, r: 0, s: 8, indice: DOUBLE },
    { texte: 'z² + 2z + 5 = 0', p: 2, q: 5, r: 0, s: 0, indice: DELTA },
    { texte: 'z² − 4z + 13 = 0', p: -4, q: 13, r: 0, s: 0, indice: DELTA },
    { texte: 'z² + 4z + 8 = 0', p: 4, q: 8, r: 0, s: 0, indice: DELTA },
    { texte: 'z² − 2z + 2 = 0', p: -2, q: 2, r: 0, s: 0, indice: DELTA },
    { texte: 'z² − 6z + 13 = 0', p: -6, q: 13, r: 0, s: 0, indice: DELTA },
    { texte: 'z² + 2z + 10 = 0', p: 2, q: 10, r: 0, s: 0, indice: DELTA },
    { texte: 'z² + 6z + 10 = 0', p: 6, q: 10, r: 0, s: 0, indice: DELTA },
  ]
})()

/** z vérifie-t-il z² + p z + q = r + s i ? Tout est entier : aucun arrondi. */
export function solution(e: EtatComplexe, eq: { p: number; q: number; r: number; s: number }): boolean {
  const reel = e.a ** 2 - e.b ** 2 + eq.p * e.a + eq.q
  const imaginaire = 2 * e.a * e.b + eq.p * e.b
  return reel === eq.r && imaginaire === eq.s
}

export function candidatsComplexes(): Candidat<EtatComplexe>[] {
  const liste: Candidat<EtatComplexe>[] = []

  // 17 manque : c'est le carré du module du point de l'ouverture.
  for (const n of [2, 5, 8, 10, 13, 18, 20]) {
    liste.push({
      genre: 'module',
      consigne: `Placez un point z de module ${ecrireRacine(n)}.`,
      indice: '|z|² = a² + b² : cherchez deux carrés dont la somme convient.',
      reussi: (e) => carreDuModule(e) === n,
    })
  }
  liste.push({
    genre: 'module',
    consigne: 'Placez un point z de module 5, hors des deux axes.',
    indice: '|z|² = a² + b² : 25 est la somme de deux carrés.',
    reussi: (e) => carreDuModule(e) === 25 && e.a !== 0 && e.b !== 0,
  })

  for (const k of [1, 3, -1, -3]) {
    liste.push({
      genre: 'argument',
      consigne: `Placez un point z d’argument ${EXACTS[k]}, de module supérieur à 3.`,
      indice: 'L’argument est l’angle entre l’axe des réels et la demi-droite qui va de O au point. Sur une diagonale du repère, il vaut π/4, 3π/4, −π/4 ou −3π/4.',
      reussi: (e) => huitiemes(e) === k && carreDuModule(e) > 9,
    })
  }
  for (const [k, m] of [[2, 4], [-2, 5], [4, 3], [0, 6]] as const) {
    liste.push({
      genre: 'argument',
      consigne: `Placez le point z d’argument ${EXACTS[k]} et de module ${m}.`,
      indice: 'Un argument multiple de π/2 place z sur un axe : réel si l’argument est 0 ou π, imaginaire pur sinon.',
      reussi: (e) => huitiemes(e) === k && carreDuModule(e) === m * m,
    })
  }

  for (const [a, b] of [[2, 3], [-4, 1], [-1, -5], [5, -2]] as const) {
    liste.push({
      genre: 'conjugue',
      consigne: `Placez le conjugué de ${ecrireZ(a, b)}.`,
      indice: 'Le conjugué garde la partie réelle et change le signe de la partie imaginaire. Son point est le symétrique par rapport à l’axe des réels.',
      reussi: (e) => est(e, [a, -b]),
    })
  }
  for (const [a, b] of [[-1, 4], [3, -2], [2, 5], [-6, -1]] as const) {
    liste.push({
      genre: 'oppose',
      consigne: `Placez l’opposé de ${ecrireZ(a, b)}.`,
      indice: 'L’opposé change les deux signes : le point fait un demi-tour autour de O.',
      reussi: (e) => est(e, [-a, -b]),
    })
  }

  for (const p of PRODUITS) {
    const produit = fois(p.facteurs[0], p.facteurs[1])
    liste.push({
      genre: 'produit',
      consigne: `Calculez ${p.texte}, puis placez le résultat.`,
      indice: 'i² = −1 : développez, puis regroupez la partie réelle et la partie imaginaire.',
      reussi: (e) => est(e, produit),
    })
  }

  for (const [z1, z2] of [[[2, 3], [1, -5]], [[-4, 1], [1, 2]], [[5, -1], [-2, -3]], [[-1, -2], [-3, 6]]] as const) {
    liste.push({
      genre: 'somme',
      consigne: `Placez la somme de ${ecrireZ(z1[0], z1[1])} et de ${ecrireZ(z2[0], z2[1])}.`,
      indice: 'On ajoute les parties réelles entre elles, et les parties imaginaires entre elles.',
      reussi: (e) => est(e, [z1[0] + z2[0], z1[1] + z2[1]]),
    })
  }
  for (const [z1, z2] of [[[3, 2], [5, -1]], [[1, -4], [-2, -1]]] as const) {
    liste.push({
      genre: 'somme',
      consigne: `Placez la différence (${ecrireZ(z1[0], z1[1])}) − (${ecrireZ(z2[0], z2[1])}).`,
      indice: 'On retranche les parties réelles entre elles, et les parties imaginaires entre elles.',
      reussi: (e) => est(e, [z1[0] - z2[0], z1[1] - z2[1]]),
    })
  }

  for (const eq of EQUATIONS) {
    liste.push({
      genre: 'equation',
      consigne: `Placez une solution de ${eq.texte}.`,
      indice: eq.indice,
      reussi: (e) => solution(e, eq),
    })
  }

  liste.push(
    {
      genre: 'axe',
      seul: true,
      consigne: 'Placez un imaginaire pur de module 4.',
      indice: 'La partie réelle d’un imaginaire pur est nulle : il est sur l’axe vertical.',
      reussi: (e) => e.a === 0 && Math.abs(e.b) === 4,
    },
    {
      genre: 'axe',
      seul: true,
      consigne: 'Placez un réel négatif de module 3.',
      indice: 'La partie imaginaire d’un réel est nulle : il est sur l’axe horizontal.',
      reussi: (e) => e.b === 0 && e.a === -3,
    },
    {
      genre: 'axe',
      seul: true,
      consigne: 'Placez un point z égal à son conjugué, de module 5.',
      indice: 'z = z̄ veut dire que la partie imaginaire est nulle.',
      reussi: (e) => e.b === 0 && Math.abs(e.a) === 5,
    },
    {
      genre: 'axe',
      seul: true,
      consigne: 'Placez un point z égal à l’opposé de son conjugué, de module 2.',
      indice: 'z = −z̄ veut dire que la partie réelle est nulle.',
      reussi: (e) => e.a === 0 && Math.abs(e.b) === 2,
    },
  )

  return liste
}

/* --- Les mots du labo (25/12) : chaque valeur dite avant sa formule ---------- */

export const REGLAGES_COMPLEXES = {
  a: { libelle: 'Partie réelle', lettre: 'a', sens: 'La position du point, de gauche à droite.' },
  b: { libelle: 'Partie imaginaire', lettre: 'b', sens: 'La position du point, de bas en haut.' },
} satisfies Record<keyof EtatComplexe, Reglage>

/** Sous les trois boutons qui transforment z. */
export const SENS_DES_TRANSFORMATIONS = 'Multiplier par i fait tourner z d’un quart de tour autour de O, sans changer son module.'

/** La phrase sous le grand chiffre. */
export function decrireZ(e: EtatComplexe): string {
  return e.a === 0 && e.b === 0
    ? 'z est à l’origine : son module est nul, et il n’a pas d’argument.'
    : 'Un point du plan : sa partie réelle se lit à l’horizontale, sa partie imaginaire à la verticale.'
}

export function expliquerComplexes(e: EtatComplexe): Explication {
  const formule = {
    mots: 'Module au carré = partie réelle au carré + partie imaginaire au carré.',
    lettres: '|z|² = a² + b²',
  }
  const degres = argument(e)
  if (degres === null) return { valeurs: [], formule }
  const r = module(e)
  return {
    valeurs: [
      {
        nom: 'Module',
        lettre: '|z|',
        valeur: `${ecrireRacine(carreDuModule(e))}${Number.isInteger(r) ? '' : ` ≈ ${nombre(r, 2)}`}`,
        sens: 'La distance du point à l’origine O.',
      },
      {
        nom: 'Argument',
        lettre: 'arg z',
        valeur: `${ecrireArgument(e)}${huitiemes(e) !== null ? ` (${entier(Math.round(degres))}°)` : ''}`,
        sens: 'L’angle entre l’axe horizontal et la flèche qui va de O au point.',
      },
      {
        nom: 'Conjugué',
        lettre: 'z̄',
        valeur: ecrireZ(e.a, conjugue(e).b),
        sens: 'Le symétrique de z par rapport à l’axe des réels, l’axe horizontal.',
      },
    ],
    formule,
  }
}
