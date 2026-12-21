/**
 * Ce que le chronomètre d'un test fait à ce rendu (21/12).
 *
 * Écrit à part pour être éprouvé : le temps restant valait zéro avant d'être
 * réglé, et « temps écoulé » envoyait la copie vide dès « Commencer le
 * test ». `reste` est donc nul tant que le chronomètre n'est pas armé, et
 * rien ne part pendant un envoi ni après une erreur (pas de second envoi
 * par-dessus « Renvoyer mes réponses »).
 */
export function pasDuChrono(etat: {
  /** Le professeur a touché « Commencer le test ». */
  parti: boolean
  /** Le résultat est arrivé. */
  fini: boolean
  /** Un envoi est en cours, ou vient d'échouer. */
  bloque: boolean
  /** Les secondes restantes ; nul avant que la durée du test soit posée. */
  reste: number | null
}): 'rien' | 'envoyer' | 'compter' {
  if (!etat.parti || etat.fini || etat.bloque || etat.reste === null) return 'rien'
  return etat.reste <= 0 ? 'envoyer' : 'compter'
}
