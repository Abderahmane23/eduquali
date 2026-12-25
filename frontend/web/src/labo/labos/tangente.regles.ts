import { nombre } from '../calculs'
import { proche, unique, type Candidat } from '../defis'
import type { Explication, Reglage } from '../explications'

/**
 * Tangente et dérivée (23/12, lot 1). Programme de Terminale : « Analyse »,
 * « Dérivation ».
 *
 * On choisit une fonction et un point de sa courbe : la tangente se trace, et
 * sa pente est le nombre dérivé. Là où elle est horizontale, la fonction
 * passe par un maximum ou un minimum.
 */
export interface Fonction {
  id: string
  /** « x² − 2 » : ce qu'on lit à l'écran, après « f(x) = ». */
  ecriture: string
  /** « 2x » : la dérivée, après « f′(x) = ». */
  derivee: string
  f: (x: number) => number
  d: (x: number) => number
  /** La dérivée seconde : son signe dit maximum ou minimum. */
  d2: (x: number) => number
}

/*
 * Quatre fonctions dont la courbe tient dans le repère (de −6 à 6) pour tous
 * les points du curseur : le point choisi ne sort jamais du dessin. Leurs
 * tangentes horizontales tombent sur des abscisses que le curseur atteint.
 */
export const FONCTIONS: Fonction[] = [
  { id: 'carre', ecriture: '0,5x² − 2', derivee: 'x', f: (x) => 0.5 * x * x - 2, d: (x) => x, d2: () => 1 },
  { id: 'bosse', ecriture: '−0,5x² + x + 2', derivee: '−x + 1', f: (x) => -0.5 * x * x + x + 2, d: (x) => -x + 1, d2: () => -1 },
  { id: 'cube', ecriture: 'x³ ÷ 3 − x', derivee: 'x² − 1', f: (x) => x ** 3 / 3 - x, d: (x) => x * x - 1, d2: (x) => 2 * x },
  { id: 'creux', ecriture: '0,25x² + x − 1', derivee: '0,5x + 1', f: (x) => 0.25 * x * x + x - 1, d: (x) => 0.5 * x + 1, d2: () => 0.5 },
]

/** Les abscisses que le curseur atteint : de −3 à 3, par demi. */
export const ABSCISSES = Array.from({ length: 13 }, (_, i) => -3 + i * 0.5)

export interface EtatTangente {
  fonction: string
  x0: number
}

export const fonctionDe = (e: EtatTangente) => FONCTIONS.find((f) => f.id === e.fonction) ?? FONCTIONS[0]!

/** Le nombre dérivé au point choisi : la pente de la tangente. */
export const nombreDerive = (e: EtatTangente) => fonctionDe(e).d(e.x0)

/** La tangente au point choisi : y = m x + p. */
export function tangente(e: EtatTangente): { m: number; p: number } {
  const f = fonctionDe(e)
  const m = f.d(e.x0)
  return { m, p: f.f(e.x0) - m * e.x0 }
}

const ecrire = (x: number) => nombre(x, 2).replace('-', '−')

/** « y = 4x − 6 », « y = −2 » : l'équation de la tangente. */
export function ecrireTangente(e: EtatTangente): string {
  const { m, p } = tangente(e)
  if (proche(m, 0, 1e-9)) return `y = ${ecrire(p)}`
  const terme = proche(m, 1, 1e-9) ? 'x' : proche(m, -1, 1e-9) ? '−x' : `${ecrire(m)}x`
  if (proche(p, 0, 1e-9)) return `y = ${terme}`
  return `y = ${terme} ${p < 0 ? `− ${ecrire(-p)}` : `+ ${ecrire(p)}`}`
}

/** Ce que fait la fonction au point choisi. */
export function sens(e: EtatTangente): 'monte' | 'descend' | 'maximum' | 'minimum' | 'palier' {
  const f = fonctionDe(e)
  const m = f.d(e.x0)
  if (m > 1e-9) return 'monte'
  if (m < -1e-9) return 'descend'
  const courbure = f.d2(e.x0)
  return courbure < 0 ? 'maximum' : courbure > 0 ? 'minimum' : 'palier'
}

/**
 * Les ouvertures possibles : la parabole en x = 1 d'abord, puis tous les
 * autres points. Chaque point réussit au moins une consigne : le labo prend
 * le premier qui ne réussit aucun défi du jour (`ouverture`).
 */
export const ouverturesTangente = (): EtatTangente[] => [
  { fonction: 'carre', x0: 1 },
  ...FONCTIONS.flatMap((f) => ABSCISSES.map((x0) => ({ fonction: f.id, x0 }))),
]

/**
 * Cet extremum est-il seulement local ? Sur x³ ÷ 3 − x, la tangente est
 * horizontale en x = −1 alors que la courbe monte plus haut en x = 3 : dire
 * « le maximum de la courbe » envoyait l'élève au mauvais point (24/12).
 */
export function local(e: EtatTangente): boolean {
  const s = sens(e)
  if (s !== 'maximum' && s !== 'minimum') return false
  const f = fonctionDe(e).f
  const ici = f(e.x0)
  return ABSCISSES.some((x) => (s === 'maximum' ? f(x) > ici + 1e-9 : f(x) < ici - 1e-9))
}

export function candidatsTangente(): Candidat<EtatTangente>[] {
  const liste: Candidat<EtatTangente>[] = []
  for (const f of FONCTIONS) {
    const sur = `Sur f(x) = ${f.ecriture}`
    const pentes = unique(ABSCISSES.map((x) => f.d(x)), 2).filter((m) => !proche(m, 0, 1e-9))
    for (const m of pentes) {
      liste.push({
        genre: 'pente',
        consigne: `${sur}, trouvez un point où la tangente a pour coefficient directeur ${ecrire(m)}.`,
        indice: `Le coefficient directeur de la tangente est le nombre dérivé : f′(x) = ${f.derivee}.`,
        reussi: (e) => e.fonction === f.id && proche(nombreDerive(e), m, 1e-9),
      })
      // Une droite de même pente, passant ailleurs : on ne cherche que la pente.
      liste.push({
        genre: 'parallele',
        consigne: `${sur}, trouvez un point où la tangente est parallèle à la droite y = ${proche(m, 1, 1e-9) ? '' : proche(m, -1, 1e-9) ? '−' : ecrire(m)}x + 5.`,
        indice: 'Deux droites parallèles ont le même coefficient directeur : cherchez x tel que f′(x) ait cette valeur.',
        reussi: (e) => e.fonction === f.id && proche(nombreDerive(e), m, 1e-9),
      })
    }
    for (const x of ABSCISSES) {
      const etat = { fonction: f.id, x0: x }
      const { m, p } = tangente(etat)
      if (proche(m, 0, 1e-9)) continue
      liste.push({
        genre: 'equation',
        consigne: `${sur}, trouvez le point dont la tangente est ${ecrireTangente(etat)}.`,
        indice: 'La tangente en a est y = f′(a)(x − a) + f(a).',
        reussi: (e) => e.fonction === f.id && proche(tangente(e).m, m, 1e-9) && proche(tangente(e).p, p, 1e-9),
      })
    }
    liste.push({
      genre: 'horizontale',
      seul: true,
      consigne: `${sur}, trouvez un point où la tangente est horizontale.`,
      indice: `La tangente est horizontale quand f′(x) = 0, avec f′(x) = ${f.derivee}.`,
      reussi: (e) => e.fonction === f.id && proche(nombreDerive(e), 0, 1e-9),
    })
    const etats = ABSCISSES.map((x) => ({ fonction: f.id, x0: x }))
    const haut = etats.find((e) => sens(e) === 'maximum')
    if (haut) {
      liste.push({
        genre: 'extremum',
        seul: true,
        consigne: `${sur}, placez-vous au maximum ${local(haut) ? 'local ' : ''}de la courbe.`,
        indice: 'Au maximum, la dérivée s’annule : la fonction monte avant, et descend après.',
        reussi: (e) => e.fonction === f.id && sens(e) === 'maximum',
      })
    }
    const bas = etats.find((e) => sens(e) === 'minimum')
    if (bas) {
      liste.push({
        genre: 'extremum',
        seul: true,
        consigne: `${sur}, placez-vous au minimum ${local(bas) ? 'local ' : ''}de la courbe.`,
        indice: 'Au minimum, la dérivée s’annule : la fonction descend avant, et monte après.',
        reussi: (e) => e.fonction === f.id && sens(e) === 'minimum',
      })
    }
  }
  return liste
}

/* --- Les mots du labo (25/12) : chaque valeur dite avant sa formule ---------- */

export const REGLAGES_TANGENTE = {
  fonction: { libelle: 'Fonction' },
  x0: { libelle: 'Abscisse du point', lettre: 'x', sens: 'Où se trouve le point sur la courbe, de gauche à droite.' },
} satisfies Record<keyof EtatTangente, Reglage>

/** La phrase sous le grand chiffre : le nombre dérivé, dit sans son nom. */
export const SENS_DU_NOMBRE_DERIVE = 'De combien la tangente monte quand on avance de 1 : c’est son coefficient directeur.'

export function expliquerTangente(e: EtatTangente): Explication {
  const f = fonctionDe(e)
  return {
    valeurs: [
      { nom: 'Point choisi', valeur: `(${ecrire(e.x0)} ; ${ecrire(f.f(e.x0))})`, sens: 'Le point de la courbe où passe la tangente.' },
      { nom: 'Tangente', valeur: ecrireTangente(e), sens: 'La droite qui a la direction de la courbe en ce point.' },
      { nom: 'Dérivée', lettre: 'f′(x)', valeur: f.derivee, sens: 'La règle qui donne le nombre dérivé en chaque point.' },
    ],
  }
}
