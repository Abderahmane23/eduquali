/**
 * L'envoi de SMS, par Nimba SMS (20/12) — POSÉ, PAS ENCORE BRANCHÉ.
 *
 * --- Ce qui est en place ---------------------------------------------------
 *
 * Le point de sortie unique, comme `courriel.ts` pour le courriel : le jour où
 * le compte existe, c'est le seul fichier à toucher. Le rapport aux parents,
 * les relances et les cours par SMS (façon Eneza) passeront tous par ici.
 *
 * --- Ce qui reste (dernier lot de la série du 20/12) ----------------------
 *
 * 1. Le propriétaire ouvre le compte et fait valider le nom d'expéditeur.
 * 2. Il remplit NIMBA_SERVICE_ID, NIMBA_SECRET_TOKEN et NIMBA_SENDER_NAME.
 * 3. On vérifie le format exact de l'appel sur developers.nimbasms.com (les
 *    exemples trouvés viennent de bibliothèques tierces) et on écrit l'envoi.
 *
 * D'ici là, `envoyerSms` ne part jamais : il le dit, et l'appelant continue.
 * Un SMS se paie : un plafond par jour viendra avec l'envoi réel.
 */

export interface ConfigSms {
  serviceId: string
  secret: string
  expediteur: string
}

/** La configuration, ou nul tant qu'une des trois valeurs manque. */
export function configSms(env: Record<string, string | undefined>): ConfigSms | null {
  const serviceId = env.NIMBA_SERVICE_ID?.trim()
  const secret = env.NIMBA_SECRET_TOKEN?.trim()
  const expediteur = env.NIMBA_SENDER_NAME?.trim()
  if (!serviceId || !secret || !expediteur) return null
  return { serviceId, secret, expediteur }
}

/** Le numéro au format international : neuf chiffres guinéens → +224… */
export function numeroInternational(numero: string): string | null {
  const chiffres = numero.replace(/\D/g, '')
  if (/^224[0-9]{9}$/.test(chiffres)) return `+${chiffres}`
  if (/^[0-9]{9}$/.test(chiffres)) return `+224${chiffres}`
  return null
}

export type ResultatSms =
  | { envoye: true }
  | { envoye: false; raison: 'non-configure' | 'pas-encore-branche' | 'numero-invalide' }

/**
 * Envoie un SMS. Aujourd'hui, ne part jamais.
 *
 * La signature est celle du jour où l'envoi sera écrit : les appelants n'auront
 * pas à changer.
 */
export async function envoyerSms(
  env: Record<string, string | undefined>,
  numero: string,
  _texte: string,
): Promise<ResultatSms> {
  if (!numeroInternational(numero)) return { envoye: false, raison: 'numero-invalide' }
  if (!configSms(env)) return { envoye: false, raison: 'non-configure' }
  return { envoye: false, raison: 'pas-encore-branche' }
}
