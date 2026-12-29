/**
 * A2 : l'envoi en parties, côté site.
 *
 * Le jumeau de `backend/api/_lib/envoi.ts` et de
 * `frontend/mobile/lib/domain/usecases/envoi_reprenable.dart`. Les trois
 * doivent découper le fichier **de la même façon**.
 *
 * --- Pourquoi une divergence ici ne lèverait rien ------------------------
 *
 * Le client envoie les octets 0 à 5 Mio comme « partie 1 ». Si le serveur
 * comptait 8 Mio par partie, il signerait la partie 1 pour une autre plage,
 * R2 recollerait un fichier troué — et chaque étape répondrait « réussi ».
 * La vidéo se lirait jusqu'au premier saut.
 *
 * `envoi.test.ts` compare cette taille à celle des deux autres fichiers.
 */

/**
 * La taille d'une partie : 5 Mio.
 *
 * Le **plancher du protocole**, pas un réglage. R2 suit S3 : toute partie
 * sauf la dernière fait au moins 5 Mio, et une partie plus petite est
 * refusée à la confirmation — donc après l'avoir envoyée.
 */
export const TAILLE_DUNE_PARTIE = 5 * 1024 * 1024

/** Le poids maximal d'un dépôt : 600 Mo. */
export const POIDS_MAXIMAL = 600 * 1000 * 1000

/**
 * Combien de parties pour un fichier de cette taille.
 *
 * Au moins une, même pour un fichier vide : un envoi sans partie n'a rien à
 * recoller, et la confirmation échouerait sur une liste vide.
 */
export function nombreDeParties(octets: number): number {
  if (octets <= TAILLE_DUNE_PARTIE) return 1
  return Math.ceil(octets / TAILLE_DUNE_PARTIE)
}

/**
 * Les bornes d'une partie, en octets, `fin` exclue.
 *
 * `File.slice(debut, fin)` prend exactement ces bornes, donc la dernière
 * partie se borne à la taille du fichier plutôt qu'à un multiple — sans
 * quoi `slice` rendrait un morceau plus court que déclaré et R2 refuserait
 * la confirmation.
 */
export function bornesDeLaPartie(
  numero: number,
  octets: number,
): { debut: number; fin: number } {
  const debut = (numero - 1) * TAILLE_DUNE_PARTIE
  return { debut, fin: Math.min(debut + TAILLE_DUNE_PARTIE, octets) }
}

/**
 * L'avancement, en parties confirmées.
 *
 * **Pas en octets partis.** Une partie en vol peut encore échouer, et une
 * barre qui recule fait croire à une panne : on recommence tout, et on perd
 * vingt minutes de ligne pour rien.
 */
export function avancement(confirmees: number, parties: number): number {
  if (parties <= 0) return 0
  return Math.min(1, confirmees / parties)
}

/**
 * Le temps qu'il reste à l'envoi, d'après le débit déjà mesuré (revue de
 * performance, 29/12) : à 0,3 Mbit/s, une vidéo de trente minutes demande
 * plus d'une heure, et le professeur doit le savoir pour ne pas fermer la page.
 *
 * Rien avant 5 % et dix secondes : plus tôt, l'estimation saute d'un chiffre
 * à l'autre. Arrondie à la minute, « moins d'une minute » en dessous.
 */
export function tempsRestant(debut: number, pourcent: number, maintenant: number): string | null {
  const ecoule = maintenant - debut
  if (pourcent < 5 || pourcent >= 100 || ecoule < 10_000) return null
  const restant = (ecoule * (100 - pourcent)) / pourcent
  const minutes = Math.round(restant / 60_000)
  if (minutes < 1) return 'moins d’une minute'
  if (minutes < 60) return `environ ${minutes} min`
  const heures = Math.floor(minutes / 60)
  const reste = minutes % 60
  return `environ ${heures} h${reste > 0 ? ` ${String(reste).padStart(2, '0')}` : ''}`
}
