/**
 * Les cours ajoutés depuis la dernière visite de la Biblio (19/12).
 *
 * Demande du propriétaire : un badge en haut à droite du catalogue, avec le
 * nombre de cours nouveaux. La date de la dernière visite vit sur l'appareil :
 * c'est un rappel de lecture, pas une donnée du compte.
 *
 * La première visite ne montre rien : « 40 nouveaux cours » à quelqu'un qui
 * arrive dirait que tout est nouveau, ce qui ne l'aide pas à choisir.
 */
const CLE = 'eduquali.biblio.vueLe'

/** La date de la visite d'avant, ou `null` si c'est la première. */
export function derniereVisite(): number | null {
  try {
    const valeur = Number(localStorage.getItem(CLE))
    return Number.isFinite(valeur) && valeur > 0 ? valeur : null
  } catch {
    return null
  }
}

/** Retient cette visite : la prochaine comptera à partir d'ici. */
export function noterLaVisite(maintenant: number = Date.now()): void {
  try {
    localStorage.setItem(CLE, String(maintenant))
  } catch {
    // Sans stockage, le badge ne s'affiche simplement pas.
  }
}

/** Les cours créés après la visite d'avant. */
export function nouveaux<T extends { createdAt: string }>(
  cours: readonly T[],
  depuis: number | null,
): T[] {
  if (depuis === null) return []
  return cours.filter((c) => Date.parse(c.createdAt) > depuis)
}
