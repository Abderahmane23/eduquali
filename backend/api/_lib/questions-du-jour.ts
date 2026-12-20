/**
 * Les questions du jour (20/12, migration 0102).
 *
 * Trois questions par jour, tirées d'une réserve de soixante, en fenêtre sur
 * l'accueil de l'élève : l'une après l'autre, chacune suivie de son
 * explication. Une bonne réponse rapporte 10 points, la première fois
 * seulement pour une question donnée.
 *
 * --- Le tirage ---------------------------------------------------------------
 *
 * La réserve fait un tour en vingt jours. Le premier tour suit le rang de la
 * réserve (déjà mélangée par le générateur) ; chaque tour suivant repart dans
 * un autre ordre, tiré par son numéro. Deux mois font trois tours : les
 * questions reviennent, jamais dans le même ordre ni les mêmes trios. Le
 * même jour donne les mêmes questions à tous les élèves.
 *
 * Fonctions pures.
 */

/** Le premier jour des questions du jour. */
export const PREMIER_JOUR = '2026-12-20'
export const PAR_JOUR = 3
export const TAILLE_DE_LA_RESERVE = 60
export const POINTS_PAR_BONNE_REPONSE = 10

const JOUR = 24 * 3_600_000

/** Un mélange reproductible : la même graine donne le même ordre. */
export function melange(taille: number, graine: number): number[] {
  const ordre = Array.from({ length: taille }, (_, i) => i + 1)
  if (graine === 0) return ordre
  let etat = (graine * 2654435761) >>> 0
  const hasard = () => {
    // mulberry32
    etat = (etat + 0x6d2b79f5) >>> 0
    let t = etat
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  for (let i = taille - 1; i > 0; i--) {
    const j = Math.floor(hasard() * (i + 1))
    ;[ordre[i], ordre[j]] = [ordre[j], ordre[i]]
  }
  return ordre
}

/** Les rangs (dans la réserve) des trois questions d'un jour « AAAA-MM-JJ ». */
export function rangsDuJour(jour: string, taille = TAILLE_DE_LA_RESERVE, parJour = PAR_JOUR): number[] {
  const n = Math.floor((Date.parse(`${jour}T00:00:00Z`) - Date.parse(`${PREMIER_JOUR}T00:00:00Z`)) / JOUR)
  const joursParTour = Math.floor(taille / parJour)
  const tour = Math.floor(n / joursParTour)
  const dansLeTour = ((n % joursParTour) + joursParTour) % joursParTour
  return melange(taille, Math.abs(tour)).slice(dansLeTour * parJour, dansLeTour * parJour + parJour)
}

/** La référence des points : une par élève et par question, pour toujours. */
export function referenceDesPoints(questionId: string, userId: string): string {
  return `qdj:${questionId}:${userId}`
}
