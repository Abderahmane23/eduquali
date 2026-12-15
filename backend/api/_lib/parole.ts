/**
 * Donner la parole à un élève, pendant un cours en direct (16/12).
 *
 * --- Ce qui ne marchait pas -------------------------------------------------
 *
 * Le bouton « Donner la parole » publiait un message `floor` dans la salle.
 * Personne ne le lisait, et l'eût-on lu, il n'aurait rien pu ouvrir : le jeton
 * d'un élève porte `canPublish: false`, et ce sont les droits que LiveKit
 * applique, pas un message. Le site promettait « l'élève lève la main pour
 * parler » ; l'élève levait la main, et restait muet.
 *
 * --- Ce qui se passe maintenant ---------------------------------------------
 *
 * Le professeur demande au serveur, et le serveur change les droits de l'élève
 * dans LiveKit (`UpdateParticipant`). L'élève est prévenu par LiveKit lui-même,
 * et c'est lui qui allume son micro : on n'allume pas le micro d'un mineur à
 * sa place.
 *
 * Trois règles, toutes ici pour être éprouvées sans salle :
 *
 *   * le micro seulement — ni la caméra, ni le partage d'écran ;
 *   * un élève à la fois — donner la parole la reprend aux autres ;
 *   * les données restent ouvertes dans les deux cas — la main levée et les
 *     messages écrits passent par elles.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * La place d'un élève, lue dans son identité LiveKit (`place-<inscription>`).
 *
 * `null` pour tout le reste : le professeur, une identité inventée, une place
 * qui n'a pas la forme d'un identifiant — elle irait sinon jusqu'à la base.
 */
export function placeDeLIdentite(identite: unknown): string | null {
  if (typeof identite !== 'string' || !identite.startsWith('place-')) return null
  const id = identite.slice('place-'.length)
  return UUID.test(id) ? id : null
}

/** Les droits d'un élève dans la salle, avec ou sans la parole. */
export function droitsDeLEleve(parole: boolean): {
  canSubscribe: true
  canPublish: boolean
  canPublishData: true
  canPublishSources: string[]
} {
  return {
    canSubscribe: true,
    canPublish: parole,
    canPublishData: true,
    canPublishSources: parole ? ['MICROPHONE'] : [],
  }
}

/** Qui perd la parole quand on la donne à `identite` : un élève parle à la fois. */
export function aQuiLaReprendre(
  presents: readonly { identity: string; canPublish: boolean }[],
  identite: string,
): string[] {
  return presents
    .filter(
      (p) =>
        p.identity !== identite
        && p.canPublish
        && placeDeLIdentite(p.identity) !== null,
    )
    .map((p) => p.identity)
}
