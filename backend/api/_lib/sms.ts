/**
 * L'envoi de SMS, par Nimba SMS (20/12) — BRANCHÉ le 25/12.
 *
 * --- Le point de sortie unique ------------------------------------------
 *
 * Comme `courriel.ts` pour le courriel : le rapport aux parents, les
 * relances et l'invitation d'un élève ajouté à une classe passent tous par
 * ici. Changer d'opérateur, c'est changer ce seul fichier.
 *
 * --- Le format de l'appel (25/12) ----------------------------------------
 *
 * La documentation de developers.nimbasms.com ne répondait pas (404). Le
 * format vient du SDK officiel, github.com/nimbasms/nimbasms-node :
 *
 *   POST https://api.nimbasms.com/v1/messages
 *   Authorization: Basic base64("SERVICE_ID:SECRET_TOKEN")
 *   { "sender_name": "...", "to": ["6XXXXXXXX"], "message": "..." }
 *
 * Le numéro part en neuf chiffres, comme dans l'exemple SMS du SDK. Le
 * premier envoi réel le confirmera : s'il est refusé, la raison est écrite
 * dans le journal du Worker, jamais à l'écran.
 *
 * --- Ce qui ne part pas ----------------------------------------------------
 *
 * Tant qu'une des trois valeurs manque (NIMBA_SERVICE_ID, NIMBA_SECRET_TOKEN,
 * NIMBA_SENDER_NAME), rien ne part : `envoyerSms` le dit, et l'appelant
 * propose WhatsApp. Un SMS se paie : chaque appelant n'en envoie qu'un par
 * personne et par geste (un élève ajouté une fois à une classe).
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
  | { envoye: false; raison: 'non-configure' | 'numero-invalide' | 'refuse' | 'injoignable' }

const ADRESSE = 'https://api.nimbasms.com/v1/messages'

/** Le numéro en neuf chiffres, comme le SDK de Nimba l'envoie pour un SMS. */
export function numeroNimba(numero: string): string | null {
  const international = numeroInternational(numero)
  return international ? international.slice(4) : null
}

/**
 * Envoie un SMS. `envoi` est `fetch`, remplaçable par les épreuves.
 *
 * Ne lève jamais : un SMS qui ne part pas ne doit pas faire échouer le geste
 * qui l'a demandé (l'élève est ajouté, même sans SMS).
 */
export async function envoyerSms(
  env: Record<string, string | undefined>,
  numero: string,
  texte: string,
  envoi: typeof fetch = fetch,
): Promise<ResultatSms> {
  const destinataire = numeroNimba(numero)
  if (!destinataire) return { envoye: false, raison: 'numero-invalide' }
  const config = configSms(env)
  if (!config) return { envoye: false, raison: 'non-configure' }
  try {
    const reponse = await envoi(ADRESSE, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${btoa(`${config.serviceId}:${config.secret}`)}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ sender_name: config.expediteur, to: [destinataire], message: texte }),
      signal: AbortSignal.timeout(10_000),
    })
    if (reponse.ok) return { envoye: true }
    // La raison va au journal, jamais le secret : seul le statut et le corps de Nimba.
    console.error('[sms] refuse par Nimba', reponse.status, (await reponse.text().catch(() => '')).slice(0, 300))
    return { envoye: false, raison: 'refuse' }
  } catch (erreur) {
    console.error('[sms] Nimba injoignable', erreur instanceof Error ? erreur.message : String(erreur))
    return { envoye: false, raison: 'injoignable' }
  }
}

/**
 * L'invitation d'un élève ajouté à une classe d'établissement (25/12).
 *
 * En caractères du SMS de base (GSM 03.38) : « é » et « à » y sont, mais ni
 * « ê », ni l'apostrophe courbe, ni les guillemets français. Un seul caractère hors de cet alphabet fait
 * passer le message en Unicode, à 70 caractères par SMS au lieu de 160, et
 * le coût double.
 */
export function invitationDEleve(donnees: { prenom: string; ecole: string; lien: string }): string {
  const ecole = donnees.ecole.replace(/[’‘]/g, "'").slice(0, 40)
  const texte = `${donnees.prenom}, ${ecole} vous a inscrit sur EduQuali. Créez votre compte avec ce numéro : ${donnees.lien}`
  return texte.length <= 160 ? texte : `${donnees.prenom}, votre école vous a inscrit sur EduQuali : ${donnees.lien}`
}

/**
 * Le lien d'une classe, envoyé par l'établissement à un ou plusieurs numéros
 * (28/12). L'élève ouvre le lien, remplit ses informations, et l'établissement
 * accepte sa demande. Mêmes règles d'alphabet que ci-dessus.
 */
export function lienDeClasse(donnees: { ecole: string; classe: string; lien: string }): string {
  const ecole = donnees.ecole.replace(/[’‘]/g, "'").slice(0, 40)
  const classe = donnees.classe.replace(/[’‘]/g, "'").slice(0, 30)
  const texte = `${ecole} vous invite dans la classe ${classe} sur EduQuali. Inscrivez-vous ici : ${donnees.lien}`
  return texte.length <= 160 ? texte : `Votre école vous invite sur EduQuali : ${donnees.lien}`
}
