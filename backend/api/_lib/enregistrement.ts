/**
 * Quand arrêter un enregistrement oublié (31/12).
 *
 * LiveKit arrête de lui-même l'enregistrement quand la salle se vide. Mais une
 * salle ne se vide pas toujours : le professeur ferme son onglet sans cliquer
 * sur « Terminer », deux élèves restent à discuter, et l'enregistrement
 * continue jusqu'à la limite de trois heures. Chaque minute est facturée
 * (0,02 $ la vidéo, 0,005 $ l'audio), pour une fin de rediffusion que personne
 * ne regardera.
 *
 * Le passage de chaque quart d'heure (`/live/rappels`) arrête donc ce qui
 * dépasse :
 *
 *   * trente minutes après la fin prévue, si le professeur n'est plus dans la
 *     salle — le cours est fini, ce qui reste n'est pas le cours ;
 *   * une heure après, dans tous les cas — un cours qui déborde d'une heure
 *     n'est plus la séance réservée.
 *
 * Trente minutes, c'est aussi la fenêtre pendant laquelle un professeur peut
 * encore ouvrir sa salle en retard : la règle ne coupe jamais un cours que le
 * serveur laisserait commencer.
 */

export const MARGES_D_ARRET = {
  /** Après la fin prévue, si le professeur est parti. */
  sansProfesseurMinutes: 30,
  /** Après la fin prévue, quoi qu'il arrive. */
  maximumMinutes: 60,
} as const

export function doitArreterLEnregistrement(input: {
  debut: Date
  dureeMinutes: number
  maintenant: Date
  professeurPresent: boolean
}): boolean {
  const fin = input.debut.getTime() + input.dureeMinutes * 60_000
  const depasse = (input.maintenant.getTime() - fin) / 60_000
  if (depasse >= MARGES_D_ARRET.maximumMinutes) return true
  return depasse >= MARGES_D_ARRET.sansProfesseurMinutes && !input.professeurPresent
}

/**
 * Faut-il demander à LiveKit qui est dans la salle ?
 *
 * Seulement entre les deux marges : avant, on n'arrête rien ; après, on
 * arrête sans regarder. L'appel à LiveKit n'est donc fait que lorsque sa
 * réponse change la décision.
 */
export function presenceUtile(input: {
  debut: Date
  dureeMinutes: number
  maintenant: Date
}): boolean {
  const fin = input.debut.getTime() + input.dureeMinutes * 60_000
  const depasse = (input.maintenant.getTime() - fin) / 60_000
  return (
    depasse >= MARGES_D_ARRET.sansProfesseurMinutes &&
    depasse < MARGES_D_ARRET.maximumMinutes
  )
}
