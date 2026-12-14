/**
 * Le tableau de bord d'une école : la fenêtre qu'elle regarde.
 *
 * Trois fenêtres, et pas un nombre libre : sept jours, trente, quatre-vingt-
 * dix. Un paramètre libre finirait en `?jours=3650`, et la réponse grossirait
 * avec l'histoire de l'école au lieu de ce qu'elle regarde. La fonction SQL
 * borne de son côté — ceci évite seulement de lui envoyer n'importe quoi, et
 * garantit que l'écran et le serveur parlent des mêmes trois périodes.
 */
export const FENETRES = [7, 30, 90] as const

export type Fenetre = (typeof FENETRES)[number]

/** Trente jours par défaut : c'est le mois d'une école. */
export const FENETRE_PAR_DEFAUT: Fenetre = 30

/** La fenêtre demandée, ou celle par défaut si elle n'est pas l'une des trois. */
export function fenetreDe(valeur: string | undefined | null): Fenetre {
  const lue = Number(valeur)
  return (FENETRES as readonly number[]).includes(lue)
    ? (lue as Fenetre)
    : FENETRE_PAR_DEFAUT
}
