/**
 * Les cartes de cours de l'accueil (31/12), en règles pures.
 *
 * Les vrais cours publics d'abord ; des exemples aux noms visiblement
 * fictifs seulement pour arriver à une rangée de trois. Une carte inventée ne
 * doit jamais passer pour un client : on ne l'ajoute que lorsqu'il manque des
 * vrais cours, et son nom le dit (« Cabinet Exemple »).
 */

import type { CarteDeCours } from './contenu'

export const CARTES_PAR_RANGEE = 3

export interface CarteAffichee extends CarteDeCours {
  /** L'identifiant d'un vrai cours ; absent sur un exemple, qui ne mène nulle part. */
  id?: string
}

export function rangeeDeCours(
  reels: readonly CarteAffichee[],
  exemples: readonly CarteDeCours[],
  maximum = 6,
): CarteAffichee[] {
  const vrais = reels.slice(0, maximum)
  if (vrais.length >= CARTES_PAR_RANGEE) return vrais
  return [...vrais, ...exemples.slice(0, CARTES_PAR_RANGEE - vrais.length)]
}

/** « 2 h 25 », « 45 min » ; `null` pour un cours sans vidéo minutée. */
export function dureeCourte(minutes: number): string | null {
  if (!(minutes > 0)) return null
  if (minutes < 60) return `${minutes} min`
  const heures = Math.floor(minutes / 60)
  const reste = minutes % 60
  return reste === 0 ? `${heures} h` : `${heures} h ${String(reste).padStart(2, '0')}`
}

/** La couleur de la vignette : celle de la matière, ou une couleur de la charte. */
export function teinteDeLaVignette(matiere: string | null, rang: number): string {
  const nom = (matiere ?? '').toLowerCase()
  if (nom.startsWith('math')) return 'var(--matiere-maths)'
  if (nom.startsWith('phys')) return 'var(--matiere-physique)'
  if (nom.startsWith('chim')) return 'var(--matiere-chimie)'
  if (nom.startsWith('svt') || nom.startsWith('bio')) return 'var(--matiere-svt)'
  if (nom.startsWith('hist') || nom.startsWith('géo')) return 'var(--matiere-histoire)'
  if (nom.startsWith('fran')) return 'var(--matiere-francais)'
  if (nom.startsWith('angl') || nom.startsWith('lang')) return 'var(--matiere-langues)'
  const charte = ['var(--violette)', 'var(--matiere-svt)', 'var(--matiere-langues)', 'var(--matiere-histoire)']
  return charte[rang % charte.length]
}
