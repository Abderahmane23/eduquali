import formules from '../../../../shared/formules/formules.json'

/**
 * La fin d'abonnement, telle que le site la lit.
 *
 * Décision du propriétaire, 07/12 : « blocage immédiat, 7 jours pour
 * renouveler ». Le serveur refuse de signer une vidéo dès le lendemain de
 * l'échéance et renvoie trois faits avec son refus ; ce module les traduit en
 * ce que l'écran affiche.
 *
 * --- Pourquoi le site recompte, alors que le serveur sait --------------
 *
 * Le serveur renvoie l'échéance (`endedAt`) et le sursis (`graceDays`), pas
 * le nombre de jours restants. C'est volontaire : un nombre calculé par le
 * serveur vieillit entre l'envoi et l'affichage, et une page laissée ouverte
 * la nuit annoncerait « 3 jours » le lendemain matin. Le compte se fait donc
 * ici, à chaque rendu, à partir d'une date qui ne bouge pas.
 *
 * Le jumeau Dart est `subscription_rules.dart`, et `abonnement-fini.test.ts`
 * vérifie que les trois annoncent le même sursis.
 */

/** Le sursis, lu dans le fichier partagé plutôt que tapé ici. */
export const JOURS_AVANT_PURGE = (formules as { joursAvantPurge: number })
  .joursAvantPurge

/** Ce que le serveur renvoie avec son refus de lecture. */
export interface FinDAbonnement {
  /** L'échéance, en ISO. Absente si le compte n'en a jamais eu. */
  readonly endedAt: string | null
  /** Le sursis annoncé par le serveur, en jours. */
  readonly graceDays: number
  /**
   * Vrai quand c'est un ESSAI qui s'est terminé, et non un abonnement.
   *
   * Le mur disait « ton abonnement est arrivé à son terme » à tout le monde.
   * Or au 61ᵉ jour personne n'a eu d'abonnement : la phrase parlait à côté
   * pour chaque compte, et faisait chercher un renouvellement là où il n'y a
   * rien à renouveler.
   */
  readonly essai: boolean
}

/**
 * Reconnaît un refus de lecture pour fin d'abonnement.
 *
 * Sur `reason`, et non sur la phrase : un message retouché ferait retomber
 * l'écran sur un bandeau générique, et personne ne verrait la régression —
 * le bandeau s'affiche, il dit quelque chose de vrai, il manque seulement
 * les sept jours et le bouton.
 */
export function finDAbonnement(
  details: Record<string, unknown> | undefined,
): FinDAbonnement | null {
  if (!details || details.reason !== 'SUBSCRIPTION_ENDED') return null

  const fin = details.endedAt
  const sursis = details.graceDays

  return {
    endedAt: typeof fin === 'string' && fin !== '' ? fin : null,
    graceDays: typeof sursis === 'number' ? sursis : JOURS_AVANT_PURGE,
    // Un serveur d'avant le 14/12 ne rend pas ce champ : sans lui, on garde
    // la phrase d'abonnement, qui est celle d'avant.
    essai: details.essai === true,
  }
}

/**
 * Les jours qui restent avant que les copies hors ligne soient effacées.
 *
 * `null` quand on ne sait pas quand l'abonnement a fini : sans échéance, pas
 * de compte à rebours, et inventer une date serait pire que se taire.
 *
 * Arrondi vers le haut, parce que « 0 jour » se lit « c'est perdu » : tant
 * qu'il reste une heure, la phrase doit dire 1. Zéro est réservé au moment
 * où c'est vraiment fait.
 */
export function joursAvantEffacement(
  fin: FinDAbonnement,
  maintenant: Date,
): number | null {
  if (fin.endedAt === null) return null

  const echeance = new Date(fin.endedAt)
  if (Number.isNaN(echeance.getTime())) return null

  // Le jour de l'échéance compte encore : la lecture ferme le lendemain, et
  // le sursis part de là. C'est la règle d'`isActive`, côté téléphone.
  const purge = new Date(echeance.getTime())
  purge.setUTCDate(purge.getUTCDate() + 1 + fin.graceDays)

  const reste = purge.getTime() - maintenant.getTime()
  if (reste <= 0) return 0
  return Math.ceil(reste / 86_400_000)
}

/**
 * Reconnaît un cours fermé parce que le cours du mois est déjà pris (19/12).
 *
 * Le compte a un abonnement — le Gratuit, ou Découverte — et son quota de
 * cours enregistrés est atteint. Ce n'est pas une fin d'abonnement : pas de
 * sursis à compter, seulement le message du serveur et le chemin vers les
 * abonnements. Rend ce message, ou `null` pour tout autre refus.
 */
export function coursVerrouille(
  details: Record<string, unknown> | undefined,
  message: string | undefined,
): string | null {
  if (!details || details.reason !== 'QUOTA_COURS') return null
  return message ?? 'Ce cours est fermé jusqu’à votre prochain abonnement.'
}
