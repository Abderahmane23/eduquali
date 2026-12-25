/**
 * Un geste qui se voit tout de suite, et qui revient en arrière s'il échoue
 * (lot 1, 25/12).
 *
 * Sur un réseau guinéen, attendre la réponse du serveur avant de montrer le
 * résultat d'un toucher, c'est une seconde ou deux pendant lesquelles rien ne
 * bouge : on retouche, et le geste part deux fois. Ici, l'écran change
 * d'abord ; l'appel part ensuite ; s'il échoue, l'écran reprend sa valeur
 * d'avant, et la phrase d'erreur dit ce qui n'a pas été enregistré.
 *
 * Réservé aux gestes qui ne coûtent rien à défaire : marquer lu, envoyer un
 * message (qui reste affiché, marqué « Non envoyé »). Jamais pour un
 * paiement, une suppression ou une inscription : là, on attend le serveur.
 */
export async function geste<T>(options: {
  /** La valeur affichée avant le geste. */
  avant: T
  /** Ce que l'écran montre tout de suite. */
  apres: T
  /** Pose une valeur à l'écran. */
  poser: (valeur: T) => void
  /** L'appel au serveur. */
  appel: () => Promise<unknown>
  /** Appelé avec la phrase d'erreur, après le retour en arrière. */
  echec?: (message: string) => void
}): Promise<boolean> {
  options.poser(options.apres)
  try {
    await options.appel()
    return true
  } catch (cause) {
    options.poser(options.avant)
    options.echec?.(cause instanceof Error && cause.message ? cause.message : 'La modification n’a pas été enregistrée. Réessayez.')
    return false
  }
}
