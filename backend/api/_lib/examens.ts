/**
 * Les examens blancs du BEPC et du BAC (20/12).
 *
 * Un examen blanc est un quiz qui porte trois choses de plus : l'examen
 * préparé, une durée totale et une note sur 20. Il réutilise les étapes, la
 * correction côté serveur et les points des quiz : deux moteurs de correction
 * finiraient par ne plus juger pareil.
 *
 * Fonctions pures.
 */

export const EXAMENS = ['BEPC', 'BAC'] as const
export type Examen = (typeof EXAMENS)[number]

export function examenValide(valeur: unknown): valeur is Examen {
  return valeur === 'BEPC' || valeur === 'BAC'
}

/** Le niveau où se prépare chaque examen. */
export const NIVEAU_DE_L_EXAMEN: Record<Examen, string> = {
  BEPC: 'lvl_10',
  BAC: 'lvl_terminale',
}

/** L'examen préparé à un niveau, ou nul. La 12e année prépare déjà le BAC. */
export function examenDuNiveau(niveau: string | null | undefined): Examen | null {
  if (niveau === 'lvl_10' || niveau === 'lvl_9') return 'BEPC'
  if (niveau === 'lvl_terminale' || niveau === 'lvl_12') return 'BAC'
  return null
}

/** Entre 5 minutes et 4 heures. */
export function dureeValide(minutes: unknown): minutes is number {
  return typeof minutes === 'number'
    && Number.isInteger(minutes)
    && minutes >= 5
    && minutes <= 240
}

/** La note sur 20, au demi-point près. Une étape sans réponse compte fausse. */
export function noteSur20(justes: number, etapes: number): number {
  if (etapes <= 0) return 0
  const brute = (Math.max(0, Math.min(justes, etapes)) / etapes) * 20
  return Math.round(brute * 2) / 2
}

/** Deux minutes de grâce : le réseau guinéen ne doit pas coûter une réponse. */
export const GRACE_MINUTES = 2

/**
 * La réponse arrive-t-elle à temps ?
 *
 * Sans début connu, l'examen n'a pas été commencé par la route prévue : la
 * réponse est refusée plutôt que de compter sans chronomètre.
 */
export function dansLeTemps(
  debut: Date | null,
  dureeMinutes: number,
  maintenant: Date,
): boolean {
  if (!debut) return false
  const fin = debut.getTime() + (dureeMinutes + GRACE_MINUTES) * 60_000
  return maintenant.getTime() <= fin
}

/** Le temps restant, en secondes, jamais négatif. */
export function secondesRestantes(
  debut: Date,
  dureeMinutes: number,
  maintenant: Date,
): number {
  const fin = debut.getTime() + dureeMinutes * 60_000
  return Math.max(0, Math.floor((fin - maintenant.getTime()) / 1000))
}

/** Une mention en mots, sans jugement : la note parle d'elle-même. */
export function mention(note: number): string {
  if (note >= 16) return 'Très bien'
  if (note >= 14) return 'Bien'
  if (note >= 12) return 'Assez bien'
  if (note >= 10) return 'La moyenne'
  return 'À retravailler'
}
