/**
 * Une séance en direct est-elle comprise dans l'abonnement d'une école ?
 * (19/12)
 *
 * Décision du propriétaire : l'abonnement d'une école — un prix par élève et
 * par mois — comprend les séances en direct de SES professeurs. Son élève ne
 * paie pas sa place ; un élève d'ailleurs, si.
 *
 * Trois conditions, toutes nécessaires :
 *
 *   * le professeur de la séance est un professeur actif de l'école ;
 *   * l'élève est dans une classe de cette école (une inscription non close) ;
 *   * l'école a accès au service : un abonnement qui court, ou ses soixante
 *     jours d'essai — la règle d'`ecole_a_acces` (migration 0077), que la
 *     route interroge et passe ici dans `ecolesOuvertes`.
 *
 * Rend l'école qui couvre la place, ou `null` : la place se paie.
 */
export function ecoleQuiCouvre(input: {
  ecolesDuProfesseur: readonly string[]
  ecolesDeLEleve: readonly string[]
  ecolesOuvertes: readonly string[]
}): string | null {
  return (
    input.ecolesDuProfesseur.find(
      (id) => input.ecolesDeLEleve.includes(id) && input.ecolesOuvertes.includes(id),
    ) ?? null
  )
}
