import { nombre } from '../calculs'
import { proche, type Candidat } from '../defis'
import type { Explication, Reglage } from '../explications'

/**
 * La lentille convergente (23/12, lot 2). Programme de 10e année : « Optique
 * géométrique ».
 *
 * Un objet devant une lentille mince : son image se forme où les rayons se
 * croisent. Les distances se comptent en centimètres, positives de part et
 * d'autre de la lentille pour une image réelle.
 *
 *   1 ÷ f = 1 ÷ d + 1 ÷ d′        grandissement = −d′ ÷ d
 */
export const FOCALES = [5, 10, 15, 20] as const
export const DISTANCE_MIN = 2
export const DISTANCE_MAX = 60
export const PAS = 0.5

export interface EtatOptique {
  /** La distance focale, en cm. */
  f: number
  /** La distance de l'objet à la lentille, en cm. */
  d: number
}

export type Image =
  | { genre: 'infini' }
  | {
      genre: 'reelle' | 'virtuelle'
      /** La distance de l'image à la lentille, en cm (toujours positive). */
      distance: number
      /** Négatif : image renversée. */
      grandissement: number
    }

/** L'image que la lentille donne de l'objet. */
export function image(e: EtatOptique): Image {
  if (proche(e.d, e.f, 1e-9)) return { genre: 'infini' }
  const dPrime = (e.f * e.d) / (e.d - e.f)
  return dPrime > 0
    ? { genre: 'reelle', distance: dPrime, grandissement: -dPrime / e.d }
    : { genre: 'virtuelle', distance: -dPrime, grandissement: -dPrime / e.d }
}

/** « 2 fois plus grande », « de même taille », « 2 fois plus petite ». */
export function taille(grandissement: number): string {
  const g = Math.abs(grandissement)
  if (proche(g, 1, 0.005)) return 'de même taille que l’objet'
  return g > 1 ? `${nombre(g, 2)} fois plus grande que l’objet` : `${nombre(1 / g, 2)} fois plus petite que l’objet`
}

export function tousLesReglages(): EtatOptique[] {
  const liste: EtatOptique[] = []
  for (const f of FOCALES) {
    for (let d = DISTANCE_MIN; d <= DISTANCE_MAX + 1e-9; d += PAS) liste.push({ f, d })
  }
  return liste
}

const cm = (x: number) => `${nombre(x, 1)} cm`

/**
 * Les ouvertures possibles : la lentille de 10 cm, et l'objet là où l'image
 * est réelle. Aucune distance n'est neutre pour toutes les consignes : le
 * labo prend la première qui ne réussit aucun défi du jour (`ouverture`).
 */
export const OUVERTURES: readonly EtatOptique[] = [30, 25, 35, 40, 22, 45, 28, 50, 18, 55, 16, 33].map((d) => ({ f: 10, d }))

export function candidatsOptique(): Candidat<EtatOptique>[] {
  const liste: Candidat<EtatOptique>[] = []
  const FORMULE = '1 ÷ f = 1 ÷ d + 1 ÷ d′ : plus l’objet s’approche du foyer, plus l’image s’éloigne.'
  const reglages = tousLesReglages()
  const reelle = (e: EtatOptique) => {
    const i = image(e)
    return i.genre === 'reelle' ? i : null
  }

  // Des grandissements qu'un réglage donne exactement.
  for (const [g, mots] of [[2, 'deux fois plus grande que l’objet'], [1, 'de même taille que l’objet'], [0.5, 'deux fois plus petite que l’objet'], [3, 'trois fois plus grande que l’objet'], [4, 'quatre fois plus grande que l’objet']] as const) {
    for (const f of FOCALES) {
      const reussi = (e: EtatOptique) => e.f === f && proche(Math.abs(reelle(e)?.grandissement ?? NaN), g, 1e-6)
      if (!reglages.some(reussi)) continue
      liste.push({
        genre: 'taille',
        consigne: `Avec la lentille de ${f} cm de focale, formez une image réelle ${mots}.`,
        indice: 'Le grandissement est d′ ÷ d. À d = 2f, l’image a la taille de l’objet.',
        reussi,
      })
    }
  }

  // Des images à une distance ronde : chaque consigne vient d'un réglage.
  const vues = new Set<string>()
  for (const e of reglages) {
    const i = reelle(e)
    if (!i || i.distance > 60 || !proche(i.distance, Math.round(i.distance), 1e-6)) continue
    const cle = `${e.f}:${Math.round(i.distance)}`
    if (vues.has(cle)) continue
    vues.add(cle)
    const cible = Math.round(i.distance)
    liste.push({
      genre: 'distance',
      consigne: `Avec la lentille de ${e.f} cm de focale, formez une image réelle à ${cible} cm de la lentille.`,
      indice: FORMULE,
      reussi: (etat) => etat.f === e.f && proche(reelle(etat)?.distance ?? NaN, cible, 1e-6),
    })
  }

  // L'écran à une distance donnée de l'objet : d + d′.
  const ecrans = new Set<string>()
  for (const e of reglages) {
    const i = reelle(e)
    if (!i) continue
    const total = e.d + i.distance
    if (total > 100 || !proche(total, Math.round(total), 1e-6)) continue
    const cle = `${e.f}:${Math.round(total)}`
    if (ecrans.has(cle)) continue
    ecrans.add(cle)
    const cible = Math.round(total)
    liste.push({
      genre: 'ecran',
      consigne: `Avec la lentille de ${e.f} cm de focale, formez une image nette sur un écran placé à ${cible} cm de l’objet.`,
      indice: 'L’écran est à d + d′ de l’objet. Il faut au moins quatre fois la focale.',
      reussi: (etat) => {
        const im = reelle(etat)
        return etat.f === e.f && im !== null && proche(etat.d + im.distance, cible, 1e-6)
      },
    })
  }

  for (const f of FOCALES) {
    liste.push(
      {
        genre: 'loupe',
        consigne: `Avec la lentille de ${f} cm de focale, obtenez une image virtuelle deux fois plus grande que l’objet.`,
        indice: 'L’image est virtuelle quand l’objet est entre la lentille et son foyer : c’est la loupe.',
        reussi: (e) => {
          const i = image(e)
          return e.f === f && i.genre === 'virtuelle' && proche(i.grandissement, 2, 1e-6)
        },
      },
      {
        genre: 'infini',
        seul: true,
        consigne: `Avec la lentille de ${f} cm de focale, placez l’objet pour que l’image parte à l’infini.`,
        indice: 'Un objet au foyer donne des rayons parallèles à la sortie.',
        reussi: (e) => e.f === f && image(e).genre === 'infini',
      },
    )
  }

  liste.push(
    {
      genre: 'nature',
      seul: true,
      consigne: 'Formez une image réelle, renversée et plus petite que l’objet.',
      indice: 'L’image rétrécit quand l’objet s’éloigne : à d = 2f, elle a la taille de l’objet.',
      reussi: (e) => Math.abs(reelle(e)?.grandissement ?? NaN) < 1 - 1e-6,
    },
    {
      genre: 'nature',
      seul: true,
      consigne: 'Formez une image réelle, renversée et plus grande que l’objet.',
      indice: 'L’image grandit quand l’objet s’approche du foyer : à d = 2f, elle a la taille de l’objet.',
      reussi: (e) => Math.abs(reelle(e)?.grandissement ?? NaN) > 1 + 1e-6,
    },
  )

  return liste
}

/** « à 30 cm », pour les phrases de l'écran. */
export const ecrireDistance = cm

/* --- Les mots du labo (25/12) : chaque valeur dite avant sa formule ---------- */

export const REGLAGES_OPTIQUE = {
  f: { libelle: 'Distance focale', lettre: 'f', sens: 'De la lentille à son foyer F. Plus elle est courte, plus la lentille dévie les rayons.' },
  d: { libelle: 'Distance de l’objet', lettre: 'd', sens: 'De l’objet à la lentille.' },
} satisfies Record<keyof EtatOptique, Reglage>

export function expliquerOptique(e: EtatOptique): Explication {
  const i = image(e)
  const formule = {
    mots: '1 ÷ distance focale = 1 ÷ distance de l’objet + 1 ÷ distance de l’image.',
    lettres: '1 ÷ f = 1 ÷ d + 1 ÷ d′',
  }
  if (i.genre === 'infini') return { valeurs: [], formule }
  return {
    valeurs: [
      {
        nom: 'Grandissement',
        valeur: nombre(i.grandissement, 2).replace('-', '−'),
        sens: 'La taille de l’image, divisée par celle de l’objet. Un nombre négatif : l’image est renversée.',
      },
    ],
    formule,
  }
}
