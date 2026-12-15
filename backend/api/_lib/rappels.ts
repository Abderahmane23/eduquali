/**
 * Le rappel d'une séance : une heure avant, à ceux qui y sont attendus.
 *
 * --- Ce qui manquait (16/12) -----------------------------------------------
 *
 * Le téléphone pose ses propres rappels, sur l'appareil. Qui suit ses cours
 * depuis un ordinateur n'en recevait aucun : sa place était payée, et rien ne
 * lui disait que l'heure approchait.
 *
 * --- Pourquoi il ne part jamais deux fois -----------------------------------
 *
 * L'identifiant d'un rappel se DÉDUIT de la séance et du compte. Le passage
 * tourne toutes les quinze minutes, sur une fenêtre d'une heure : il retrouve
 * donc la même séance trois ou quatre fois, écrit la même ligne, et la base
 * l'ignore. Un passage manqué se rattrape au suivant, sans rien à tenir.
 *
 * Une fonction pure : l'horloge est donnée, jamais lue ici.
 */

/** La fenêtre, en minutes. */
export const MINUTES_AVANT = 60

export interface SeanceAttendue {
  id: string
  debut: Date
  /** « Mathématiques », ou le titre du cours. */
  nom: string
  /** Le compte du professeur. */
  professeur: string | null
  /** Les comptes des élèves dont la place est confirmée. */
  eleves: string[]
}

export interface Rappel {
  id: string
  user_id: string
  kind: 'LIVE_REMINDER'
  title: string
  body: string
  route: string
}

/** « 16 h 00 », à l'heure de Conakry, quel que soit le serveur. */
export function heureDeConakry(quand: Date): string {
  const [heures, minutes] = new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Africa/Conakry',
  })
    .format(quand)
    .split(':')
  return `${Number(heures)} h ${minutes}`
}

export function rappelsAEnvoyer(
  seances: readonly SeanceAttendue[],
  maintenant: Date,
): Rappel[] {
  const fin = maintenant.getTime() + MINUTES_AVANT * 60_000
  return seances
    .filter((s) => {
      const debut = s.debut.getTime()
      // Commencée, il n'est plus temps de prévenir : le professeur a son
      // bouton « Prévenir », qui dit que le cours commence.
      return debut > maintenant.getTime() && debut <= fin && s.eleves.length > 0
    })
    .flatMap((seance) => {
      const eleves = [...new Set(seance.eleves)].filter(
        (compte) => compte !== seance.professeur,
      )
      const ligne = (compte: string, body: string): Rappel => ({
        id: `rappel-${seance.id}-${compte}`,
        user_id: compte,
        kind: 'LIVE_REMINDER',
        title: `${seance.nom} à ${heureDeConakry(seance.debut)}`,
        body,
        route: `/direct/${seance.id}/salle`,
      })
      return [
        ...eleves.map((compte) =>
          ligne(
            compte,
            'Votre cours en direct approche. La salle ouvre quinze minutes avant.',
          ),
        ),
        ...(seance.professeur
          ? [
              ligne(
                seance.professeur,
                `${eleves.length} ${eleves.length > 1 ? 'élèves inscrits' : 'élève inscrit'}. `
                  + 'La salle ouvre quinze minutes avant.',
              ),
            ]
          : []),
      ]
    })
}
