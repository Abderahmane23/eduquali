/**
 * L'envoi de courriel — le seul endroit du depot qui en envoie.
 *
 * --- Pourquoi un module, et pas un `fetch` au point d'appel --------------
 *
 * La regle du depot : une dependance externe passe par exactement un module,
 * pour que changer de fournisseur touche un fichier. Celle-ci a une raison de
 * plus — un courriel part une fois et ne se reprend pas. Le compter, le
 * tracer et decider quoi faire d'un echec ne doit pas se decider a trois
 * endroits.
 *
 * --- Ce qui se passe quand la cle n'est pas posee ------------------------
 *
 * Rien, et c'est dit. `envoyerCourriel` ne leve pas : elle rend un resultat
 * qui porte l'etat. L'appelant decide — et dans ce produit il decide
 * toujours la meme chose, parce que c'est la seule reponse honnete en
 * Guinee : **afficher les identifiants a l'ecran de toute facon**.
 *
 * Beaucoup de professeurs n'ont pas d'adresse courriel, et ceux qui en ont
 * une la consultent rarement. Un ecran qui dirait « identifiants envoyes »
 * et rien d'autre laisserait un directeur devant un professeur qui ne
 * recevra rien. L'ecran montre donc le mot de passe, toujours, et le
 * courriel est un confort en plus.
 */

const CLE = (process.env.RESEND_API_KEY ?? '').trim()

/**
 * L'expediteur.
 *
 * Un domaine verifie chez Resend, sinon le fournisseur refuse. `onboarding@
 * resend.dev` fonctionne sans verification mais n'envoie qu'a l'adresse du
 * titulaire du compte : utile pour une premiere epreuve, inutilisable en
 * production. C'est pourquoi il n'est pas le defaut — un defaut qui marche
 * en test et se tait en production est le pire des deux.
 */
const EXPEDITEUR = (process.env.MAIL_FROM ?? '').trim()

export const courrielConfigure = (): boolean =>
  CLE.length > 0 && EXPEDITEUR.length > 0

export type ResultatCourriel =
  | { parti: true }
  | { parti: false; raison: 'non-configure' | 'refuse' | 'injoignable'; detail?: string }

/**
 * Envoie un courriel. Ne leve jamais.
 *
 * Un envoi qui echoue ne doit pas faire echouer le geste qui l'a declenche :
 * le professeur a ete cree, et c'est cela qui compte. Perdre le compte parce
 * que le courriel n'est pas parti serait le pire des deux echecs.
 */
export async function envoyerCourriel(courriel: {
  a: string
  sujet: string
  html: string
  texte: string
}): Promise<ResultatCourriel> {
  if (!courrielConfigure()) {
    return { parti: false, raison: 'non-configure' }
  }

  try {
    const reponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${CLE}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from: EXPEDITEUR,
        to: [courriel.a],
        subject: courriel.sujet,
        html: courriel.html,
        // La version texte part avec : un client qui n'affiche pas le HTML
        // montrerait un courriel vide, et c'est celui qui porte un mot de
        // passe.
        text: courriel.texte,
      }),
    })

    if (reponse.ok) return { parti: true }

    const detail = await reponse.text().catch(() => '')
    console.error('[courriel] refuse', reponse.status, detail.slice(0, 300))
    return { parti: false, raison: 'refuse', detail: `${reponse.status}` }
  } catch (souci) {
    console.error('[courriel] injoignable', souci)
    return { parti: false, raison: 'injoignable' }
  }
}

/**
 * Le courriel d'un professeur que son ecole vient d'inscrire.
 *
 * Il porte un mot de passe provisoire, donc il dit trois choses et pas une
 * de plus : qui l'a inscrit, avec quoi se connecter, et qu'il faut le
 * changer. Un courriel qui vante le produit autour d'un mot de passe le
 * noie.
 */
export function gabaritIdentifiants(donnees: {
  prenom: string
  ecole: string
  identifiant: string
  motDePasse: string
}): { sujet: string; html: string; texte: string } {
  const { prenom, ecole, identifiant, motDePasse } = donnees
  const sujet = `${ecole} vous a inscrit sur EduQuali`

  const texte = [
    `Bonjour ${prenom},`,
    '',
    `${ecole} vient de vous inscrire sur EduQuali.`,
    '',
    `Identifiant : ${identifiant}`,
    `Mot de passe provisoire : ${motDePasse}`,
    '',
    'Changez-le a votre premiere connexion.',
    '',
    "Si vous ne connaissez pas cet etablissement, ignorez ce message : le",
    "compte reste inutilisable tant que vous ne vous connectez pas.",
  ].join('\n')

  const html = [
    '<div style="font-family:system-ui,sans-serif;font-size:15px;color:#141038">',
    `<p>Bonjour ${echapper(prenom)},</p>`,
    `<p><strong>${echapper(ecole)}</strong> vient de vous inscrire sur EduQuali.</p>`,
    '<p style="background:#F6F5FB;padding:16px;border-radius:12px">',
    `Identifiant : <strong>${echapper(identifiant)}</strong><br>`,
    `Mot de passe provisoire : <strong>${echapper(motDePasse)}</strong>`,
    '</p>',
    '<p>Changez-le à votre première connexion.</p>',
    '<p style="color:#55536F;font-size:13px">',
    "Si vous ne connaissez pas cet établissement, ignorez ce message : le ",
    'compte reste inutilisable tant que vous ne vous connectez pas.',
    '</p>',
    '</div>',
  ].join('')

  return { sujet, html, texte }
}

/**
 * Le gabarit d'invitation d'un eleve, par SMS.
 *
 * **Non branche**, et c'est demande tel quel : aucun operateur n'est
 * raccorde. La fonction existe pour que le texte soit ecrit, eprouve, et
 * qu'il n'y ait rien a inventer le jour du raccordement.
 *
 * Cent soixante caracteres : au-dela, l'operateur facture deux messages et
 * les coupe parfois au mauvais endroit.
 */
export function gabaritInvitationSms(donnees: {
  prenom: string
  professeur: string
}): string {
  const texte =
    `${donnees.prenom}, ${donnees.professeur} vous a ajoute a sa classe sur ` +
    `EduQuali. Installez l'application et connectez-vous avec ce numero.`
  return texte.length <= 160 ? texte : `${texte.slice(0, 157)}...`
}

/** Les caracteres qui changeraient le sens du HTML. */
function echapper(texte: string): string {
  return texte
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
