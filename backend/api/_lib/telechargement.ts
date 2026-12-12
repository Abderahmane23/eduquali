/**
 * Qui a le droit de garder un cours sur son appareil (A7).
 *
 * A7 du 07/12 : « telechargement reserve aux etablissements abonnes, fichier
 * chiffre, "Garde - 38 Mo", espace dans les reglages ».
 *
 * --- Pourquoi une fonction pure pour une comparaison de dates ------------
 *
 * Parce que la fenetre d'abonnement d'une ecole est jugee a DEUX endroits —
 * son propre tableau de bord (`GET /institution/abonnement`) et cette porte
 * — et que les deux doivent trancher pareil. Une ecole dont le tableau dit
 * « abonnee jusqu'au 3 mars » pendant que ses eleves ne peuvent pas
 * telecharger est un appel au support que personne ne sait resoudre : les
 * deux ecrans ont raison separement.
 *
 * --- La borne est STRICTE, et c'est ce qu'on veut ------------------------
 *
 * `finit_le` est l'instant ou l'acces se ferme. Une comparaison large
 * laisserait passer la milliseconde exacte de l'expiration — cas qui
 * n'arrive jamais a la main, et toujours dans une epreuve, ou il ferait
 * croire que la porte est ouverte alors qu'elle ne l'est plus.
 */

/** Pourquoi le telechargement est refuse. */
export type RefusDeTelechargement =
  /** Le compte n'appartient a aucune classe d'etablissement. */
  | 'SANS_ECOLE'
  /** L'etablissement existe, son abonnement est ferme ou jamais pris. */
  | 'ECOLE_NON_ABONNEE'

export interface VerdictDeTelechargement {
  autorise: boolean
  refus?: RefusDeTelechargement
  /** Jusqu'a quand l'acces est ouvert, en ISO. Nul si jamais souscrit. */
  finitLe: string | null
}

/**
 * La fenetre est-elle ouverte a cet instant ?
 *
 * `null`, une chaine vide ou une date illisible valent « fermee ». Une date
 * qu'on ne sait pas lire ne doit pas ouvrir une porte : l'erreur silencieuse
 * irait dans le mauvais sens, et c'est un service paye.
 */
export function fenetreOuverte(
  finitLe: string | null | undefined,
  maintenant: Date,
): boolean {
  if (!finitLe) return false
  const fin = new Date(finitLe).getTime()
  if (Number.isNaN(fin)) return false
  return fin > maintenant.getTime()
}

/**
 * Le verdict, depuis ce que la base a rendu.
 *
 * [institutionId] nul veut dire « ce compte n'est dans aucune classe » —
 * et c'est le cas le plus frequent, pas une anomalie : la plupart des
 * eleves d'EduQuali ne passent par aucune ecole.
 */
export function peutTelecharger(input: {
  institutionId: string | null | undefined
  finitLe: string | null | undefined
  maintenant: Date
}): VerdictDeTelechargement {
  if (!input.institutionId) {
    return { autorise: false, refus: 'SANS_ECOLE', finitLe: null }
  }
  const ouvert = fenetreOuverte(input.finitLe, input.maintenant)
  return ouvert
    ? { autorise: true, finitLe: input.finitLe ?? null }
    : {
        autorise: false,
        refus: 'ECOLE_NON_ABONNEE',
        finitLe: input.finitLe ?? null,
      }
}
