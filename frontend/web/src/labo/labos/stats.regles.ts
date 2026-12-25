import { nombre } from '../calculs'
import { proche, type Candidat } from '../defis'
import type { Explication } from '../explications'

/**
 * Les notes de la classe (23/12, lot 3). Programme de 10e année :
 * « Statistiques ».
 *
 * Cinq notes possibles, et pour chacune le nombre d'élèves qui l'ont eue
 * (l'effectif). La moyenne, la médiane, le mode, l'étendue et les fréquences
 * se recalculent à chaque élève ajouté ou retiré.
 */
export const NOTES = [8, 10, 12, 14, 16] as const
export const EFFECTIF_MAX = 6

/** L'effectif de chaque note, dans l'ordre de `NOTES`. */
export interface EtatStats {
  effectifs: number[]
}

/** La classe à l'ouverture : quatre élèves, trop peu pour réussir un défi. */
export const DEPART: EtatStats = { effectifs: [1, 2, 1, 0, 0] }

export const total = (e: EtatStats) => e.effectifs.reduce((somme, n) => somme + n, 0)

/** Toutes les notes de la classe, rangées de la plus basse à la plus haute. */
export function serie(e: EtatStats): number[] {
  return NOTES.flatMap((note, i) => Array.from({ length: e.effectifs[i] ?? 0 }, () => note))
}

/** La moyenne : la somme des notes, divisée par le nombre d'élèves. Nulle pour une classe vide. */
export function moyenne(e: EtatStats): number | null {
  const n = total(e)
  if (n === 0) return null
  return NOTES.reduce((somme, note, i) => somme + note * (e.effectifs[i] ?? 0), 0) / n
}

/** « (1 × 8 + 2 × 10) ÷ 3 = 28 ÷ 3 ≈ 9,33 » : le calcul de la moyenne, posé. */
export function calcul(e: EtatStats): string | null {
  const n = total(e)
  if (n === 0) return null
  const termes = NOTES.flatMap((note, i) => ((e.effectifs[i] ?? 0) > 0 ? [`${e.effectifs[i]} × ${note}`] : []))
  const somme = NOTES.reduce((s, note, i) => s + note * (e.effectifs[i] ?? 0), 0)
  // « ≈ » quand la division ne tombe pas juste à deux décimales.
  const juste = (somme * 100) % n === 0
  return `(${termes.join(' + ')}) ÷ ${n} = ${somme} ÷ ${n} ${juste ? '=' : '≈'} ${nombre(somme / n, 2)}`
}

/** La médiane : la note du milieu ; pour un effectif pair, la moyenne des deux du milieu. */
export function mediane(e: EtatStats): number | null {
  const notes = serie(e)
  if (notes.length === 0) return null
  const milieu = Math.floor(notes.length / 2)
  return notes.length % 2 === 1 ? notes[milieu]! : (notes[milieu - 1]! + notes[milieu]!) / 2
}

/** Le mode : la note la plus fréquente. Nul quand deux notes sont à égalité, ou sans élève. */
export function mode(e: EtatStats): number | null {
  const max = Math.max(...e.effectifs)
  if (max === 0 || e.effectifs.filter((n) => n === max).length > 1) return null
  return NOTES[e.effectifs.indexOf(max)]!
}

/** L'étendue : l'écart entre la plus haute et la plus basse des notes obtenues. */
export function etendue(e: EtatStats): number | null {
  const notes = serie(e)
  return notes.length === 0 ? null : notes[notes.length - 1]! - notes[0]!
}

/** La fréquence d'une note : la part de la classe qui l'a eue, de 0 à 1. */
export function frequence(e: EtatStats, note: number): number {
  const n = total(e)
  const rang = (NOTES as readonly number[]).indexOf(note)
  return n === 0 || rang < 0 ? 0 : (e.effectifs[rang] ?? 0) / n
}

/** Tous les réglages : 7⁵, soit 16 807 classes. Pour les épreuves. */
export function tousLesReglages(): EtatStats[] {
  const liste: EtatStats[] = []
  const n = EFFECTIF_MAX + 1
  for (let k = 0; k < n ** NOTES.length; k++) {
    const effectifs: number[] = []
    let reste = k
    for (let i = 0; i < NOTES.length; i++) {
      effectifs.push(reste % n)
      reste = Math.floor(reste / n)
    }
    liste.push({ effectifs })
  }
  return liste
}

/** Une classe compte au moins cinq élèves : à un seul, tout est trop facile. */
const CLASSE = 5
const assez = (e: EtatStats) => total(e) >= CLASSE
const egal = (valeur: number | null, cible: number) => valeur !== null && proche(valeur, cible, 1e-9)
const virgule = (x: number) => String(x).replace('.', ',')

export function candidatsStats(): Candidat<EtatStats>[] {
  const liste: Candidat<EtatStats>[] = []
  const MOYENNE = 'Moyenne = somme des notes ÷ nombre d’élèves. Une note haute tire la moyenne vers le haut.'
  const MEDIANE = 'La médiane partage la classe en deux moitiés : autant d’élèves au-dessus qu’au-dessous.'

  for (const cible of [10, 11, 12, 13, 14, 11.5, 12.5]) {
    liste.push({
      genre: 'moyenne',
      consigne: `Composez une classe d’au moins ${CLASSE} élèves dont la moyenne est ${virgule(cible)}.`,
      indice: MOYENNE,
      reussi: (e) => assez(e) && egal(moyenne(e), cible),
    })
  }

  for (const cible of [10, 11, 12, 13, 14]) {
    liste.push({
      genre: 'mediane',
      consigne: `Composez une classe d’au moins ${CLASSE} élèves dont la médiane est ${cible}, avec des élèves à chacune des cinq notes.`,
      indice: MEDIANE,
      reussi: (e) => assez(e) && e.effectifs.every((n) => n >= 1) && egal(mediane(e), cible),
    })
  }

  for (const [m, med] of [[12, 10], [12, 14], [11, 12], [13, 12], [11, 10], [13, 14], [10, 8], [14, 16]] as const) {
    liste.push({
      genre: 'ecart',
      consigne: `Composez une classe d’au moins ${CLASSE} élèves dont la moyenne est ${m} et la médiane ${med}.`,
      indice: 'Quelques notes éloignées déplacent la moyenne sans déplacer la médiane.',
      reussi: (e) => assez(e) && egal(moyenne(e), m) && egal(mediane(e), med),
    })
  }

  for (const note of NOTES) {
    for (const m of [11, 12, 13]) {
      // À six élèves par note au plus, un mode à 8 ne laisse pas monter la
      // moyenne jusqu'à 13, ni un mode à 16 la laisser descendre jusqu'à 11.
      if (note === m || Math.abs(note - m) > 4) continue
      liste.push({
        genre: 'mode',
        consigne: `Faites de ${note} la note la plus fréquente, dans une classe d’au moins ${CLASSE} élèves dont la moyenne est ${m}.`,
        indice: 'Le mode est la note qui revient le plus souvent : il peut être loin de la moyenne.',
        reussi: (e) => assez(e) && mode(e) === note && egal(moyenne(e), m),
      })
    }
  }

  for (const [n, m] of [[10, 12], [20, 12], [15, 12], [10, 11], [20, 13], [12, 12], [16, 11]] as const) {
    // Le même genre que la moyenne seule : deux par jour au plus, à elles deux.
    liste.push({
      genre: 'moyenne',
      consigne: `Composez une classe de ${n} élèves dont la moyenne est ${m}.`,
      indice: `La somme des notes doit valoir ${n} × ${m}.`,
      reussi: (e) => total(e) === n && egal(moyenne(e), m),
    })
  }

  for (const [note, part, mots] of [[12, 0.5, 'la moitié'], [16, 0.25, 'un quart'], [8, 0.25, 'un quart'], [10, 0.5, 'la moitié'], [14, 0.2, 'un cinquième'], [12, 0.2, 'un cinquième']] as const) {
    liste.push({
      genre: 'frequence',
      consigne: `Composez une classe d’au moins ${CLASSE} élèves où ${mots} de la classe a ${note}.`,
      indice: 'Fréquence = effectif de la note ÷ effectif total.',
      reussi: (e) => assez(e) && proche(frequence(e, note), part, 1e-9),
    })
  }

  for (const cible of [2, 4, 6]) {
    liste.push({
      genre: 'etendue',
      seul: true,
      consigne: `Composez une classe d’au moins dix élèves dont l’étendue est ${cible}.`,
      indice: 'L’étendue est l’écart entre la meilleure note et la moins bonne.',
      reussi: (e) => total(e) >= 10 && etendue(e) === cible,
    })
  }

  return liste
}

/* --- Les mots du labo (25/12) : chaque valeur dite avant sa formule ---------- */

/** La phrase sous le grand chiffre. */
export const SENS_DE_LA_MOYENNE = 'La moyenne est la somme de toutes les notes, divisée par le nombre d’élèves.'

export function expliquerStats(e: EtatStats): Explication {
  const n = total(e)
  const med = mediane(e)
  const ecart = etendue(e)
  const frequent = mode(e)
  const pose = calcul(e)
  const formule = { mots: 'Moyenne = somme des notes ÷ nombre d’élèves.', ...(pose ? { ici: pose } : {}) }
  if (n === 0 || med === null || ecart === null) return { valeurs: [], formule }
  return {
    valeurs: [
      { nom: 'Effectif', valeur: `${n} élève${n > 1 ? 's' : ''}`, sens: 'Le nombre d’élèves de la classe.' },
      { nom: 'Médiane', valeur: nombre(med, 1), sens: 'La note du milieu, quand on range les notes de la plus basse à la plus haute.' },
      {
        nom: 'Mode',
        valeur: frequent === null ? 'plusieurs' : String(frequent),
        // Deux notes à égalité : la série a plusieurs modes, pas aucun (revue du 24/12).
        sens: frequent === null ? 'La note la plus fréquente. Ici, plusieurs notes sont à égalité.' : 'La note la plus fréquente.',
      },
      { nom: 'Étendue', valeur: String(ecart), sens: 'L’écart entre la note la plus haute et la note la plus basse.' },
    ],
    formule,
  }
}
