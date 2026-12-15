/**
 * L'adresse de secours : ce qui se décide sans base ni réseau.
 *
 * Elle a un pouvoir, celui de changer le mot de passe. Les règles ci-dessous
 * disent quand on la demande, quand il faut prouver qui l'on est pour la
 * poser, et comment on la montre sans la livrer.
 */

/** Le domaine des identités synthétiques : il n'existe pas, rien n'y arrive. */
const DOMAINE_SYNTHETIQUE = '@telephone.eduquali.gn'

/** Le code vaut quinze minutes, comme celui du mot de passe oublié. */
export const MINUTES_DU_CODE = 15

/** Après avoir fermé la carte, on ne la revoit pas avant trente jours. */
export const JOURS_AVANT_RAPPEL = 30

/**
 * Pendant l'heure qui suit l'inscription, le mot de passe n'est pas redemandé.
 *
 * La personne vient de le choisir, à l'écran d'avant. Passé cette heure, une
 * session ouverte ne prouve plus qui tient l'appareil.
 */
export const MINUTES_DE_CONFIANCE = 60

/**
 * L'adresse telle qu'on l'enregistre, ou `null` si elle n'en est pas une.
 *
 * En minuscules et sans espaces : « Mariama@Gmail.com » et
 * « mariama@gmail.com » sont la même boîte, et deux écritures feraient deux
 * plafonds d'envoi.
 */
export function adresseLisible(saisie: string): string | null {
  const a = saisie.trim().toLowerCase()
  if (a.length < 6 || a.length > 160) return null
  if (!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/.test(a)) return null
  if (a.endsWith(DOMAINE_SYNTHETIQUE)) return null
  return a
}

/**
 * « m•••o@gmail.com » : assez pour la reconnaître, pas assez pour l'apprendre.
 *
 * L'écran d'un compte ouvert sur un appareil partagé ne doit pas donner
 * l'adresse complète de son titulaire.
 */
export function adresseMasquee(adresse: string): string {
  const coupe = adresse.lastIndexOf('@')
  if (coupe < 1) return '•••'
  const nom = adresse.slice(0, coupe)
  const fin = nom.length > 3 ? nom[nom.length - 1] : ''
  return `${nom[0]}•••${fin}${adresse.slice(coupe)}`
}

/** Faut-il le mot de passe actuel pour poser cette adresse ? */
export function motDePasseRequis(entree: {
  aUneAdresse: boolean
  creeLe: Date
  maintenant: Date
}): boolean {
  // Remplacer une adresse prouvée le demande toujours.
  if (entree.aUneAdresse) return true
  const minutes =
    (entree.maintenant.getTime() - entree.creeLe.getTime()) / 60_000
  return !(minutes >= 0 && minutes < MINUTES_DE_CONFIANCE)
}

/**
 * Faut-il montrer la carte sur l'accueil ?
 *
 * Une école la voit tant qu'elle n'a pas d'adresse : elle tient les données de
 * ses élèves et un abonnement, et perdre son compte c'est perdre les deux. Les
 * autres peuvent la remettre à plus tard, trente jours.
 *
 * Jamais quand le serveur n'a pas de quoi envoyer : demander une adresse qu'on
 * ne peut pas confirmer est une impasse.
 */
export function rappelDu(entree: {
  confirmee: boolean
  role: string
  vuLe: string | null
  possible: boolean
  maintenant: Date
}): boolean {
  if (entree.confirmee || !entree.possible || entree.role === 'ADMIN') return false
  if (entree.role === 'INSTITUTION' || !entree.vuLe) return true
  const vu = Date.parse(`${entree.vuLe}T00:00:00Z`)
  if (Number.isNaN(vu)) return true
  return entree.maintenant.getTime() - vu >= JOURS_AVANT_RAPPEL * 86_400_000
}
