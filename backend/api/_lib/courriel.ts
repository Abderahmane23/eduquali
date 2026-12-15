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
 * Le courriel d'un mot de passe oublie.
 *
 * --- Pourquoi un mot de passe provisoire, et pas un lien ----------------
 *
 * Un lien de reinitialisation demande une page qui l'accepte, un jeton a
 * usage unique, une duree de vie, et un ecran de saisie. Quatre pieces de
 * plus pour un produit ou la recuperation par courriel ne touchera, de toute
 * facon, qu'une minorite des comptes.
 *
 * Un mot de passe provisoire reutilise ce qui existe deja et marche :
 * `gabaritIdentifiants` fait exactement cela depuis l'invitation d'ecole.
 *
 * --- Ce que ce courriel ne fait pas -------------------------------------
 *
 * Il ne vante rien et ne propose rien. Quelqu'un qui a perdu son mot de
 * passe veut entrer, pas lire. Et il dit quoi faire si la demande ne vient
 * pas de lui — sans cette ligne, un courriel inattendu portant un mot de
 * passe ressemble a une intrusion.
 */
/**
 * Le code qui autorise un changement de mot de passe.
 *
 * --- Ce qu'il remplace -------------------------------------------------
 *
 * `gabaritMotDePasseOublie` annoncait un mot de passe **deja pose**, et le
 * disait en toutes lettres : « ton ancien mot de passe ne fonctionne plus ».
 * La route le posait avant toute preuve de possession, donc n'importe qui
 * pouvait faire ecrire cette phrase a n'importe qui.
 *
 * Ici rien n'a change encore. Le message porte une cle, pas un fait, et il
 * doit donc dire deux choses que l'autre ne disait pas : que le mot de passe
 * actuel marche toujours, et qu'on peut ignorer le message.
 */
export function gabaritCodeDeReinitialisation(donnees: {
  prenom: string
  code: string
  minutes: number
}): { sujet: string; html: string; texte: string } {
  const { prenom, code, minutes } = donnees
  const sujet = 'Votre code EduQuali pour changer de mot de passe'

  const texte = [
    `Bonjour ${prenom},`,
    '',
    'Vous avez demande a changer votre mot de passe.',
    '',
    `Votre code : ${code}`,
    '',
    `Il vaut ${minutes} minutes, et une seule fois.`,
    '',
    "Si vous n'avez rien demande, ignorez ce message : votre mot de passe actuel",
    'fonctionne toujours, et personne ne peut le changer sans ce code.',
  ].join('\n')

  const html = [
    '<div style="font-family:system-ui,sans-serif;font-size:15px;color:#141038">',
    `<p>Bonjour ${echapper(prenom)},</p>`,
    '<p>Vous avez demand\u00e9 \u00e0 changer votre mot de passe.</p>',
    '<p style="background:#F6F5FB;padding:16px;border-radius:12px">',
    '<strong style="font-size:28px;letter-spacing:4px">',
    echapper(code),
    '</strong>',
    '</p>',
    `<p>Il vaut ${minutes} minutes, et une seule fois.</p>`,
    '<p style="color:#5e5873">Si vous n\u2019avez rien demand\u00e9, ignorez ce ',
    'message\u00a0: votre mot de passe actuel fonctionne toujours, et personne ',
    'ne peut le changer sans ce code.</p>',
    '</div>',
  ].join('')

  return { sujet, html, texte }
}

/*
 * `gabaritMotDePasseOublie` a ete retire le 12/12.
 *
 * Il annoncait un mot de passe **deja pose** -- « ton ancien mot de passe ne
 * fonctionne plus » -- parce que la route le posait avant toute preuve de
 * possession. Elle envoie desormais un code, et c'est
 * `gabaritCodeDeReinitialisation` ci-dessus qui le porte.
 *
 * Le mot de passe provisoire subsiste ailleurs, pour un professeur inscrit
 * par son ecole : la, c'est l'ecole qui ouvre le compte, et
 * `gabaritIdentifiants` le dit.
 */

/**
 * Le code qui prouve une adresse de secours.
 *
 * Il part peut-etre chez quelqu'un qui n'a rien demande — une faute de
 * frappe suffit. La derniere phrase est donc pour cette personne-la : il n'y
 * a rien a faire, et rien n'a ete cree a son nom.
 */
export function gabaritConfirmerSecours(donnees: {
  prenom: string
  code: string
  minutes: number
}): { sujet: string; html: string; texte: string } {
  const { prenom, code, minutes } = donnees
  const sujet = 'Votre code EduQuali pour confirmer cette adresse'

  const texte = [
    `Bonjour ${prenom},`,
    '',
    'Recopiez ce code dans EduQuali pour confirmer votre adresse :',
    '',
    code,
    '',
    `Il est valable ${minutes} minutes.`,
    '',
    'Cette adresse servira à retrouver votre compte si vous oubliez votre mot de passe.',
    '',
    'Vous n’avez rien demandé ? Ignorez ce message : sans ce code, votre adresse n’est enregistrée nulle part.',
  ].join('\n')

  const html = [
    '<div style="font-family:system-ui,sans-serif;font-size:15px;color:#141038">',
    `<p>Bonjour ${echapper(prenom)},</p>`,
    '<p>Recopiez ce code dans EduQuali pour confirmer votre adresse\u00a0:</p>',
    '<p style="background:#F6F5FB;padding:16px;border-radius:12px">',
    '<strong style="font-size:28px;letter-spacing:4px">',
    echapper(code),
    '</strong>',
    '</p>',
    `<p>Il est valable ${minutes} minutes.</p>`,
    '<p>Cette adresse servira à retrouver votre compte si vous oubliez votre mot de passe.</p>',
    '<p style="color:#5e5873">Vous n’avez rien demandé\u00a0? Ignorez ce message\u00a0: ',
    'sans ce code, votre adresse n’est enregistrée nulle part.</p>',
    '</div>',
  ].join('')

  return { sujet, html, texte }
}

/**
 * Une cle du compte vient de changer, et l'ancienne adresse est prevenue.
 *
 * Deux cas, un seul message a lire : « si ce n'est pas vous, appelez-nous ».
 * Ni code, ni lien : un courriel d'alerte qui porte un lien apprend aux gens
 * a cliquer sur les faux.
 */
export function gabaritSecoursChange(donnees: {
  prenom: string
  /** Vrai quand l'equipe a remis un mot de passe provisoire par telephone. */
  provisoire?: boolean
}): { sujet: string; html: string; texte: string } {
  const { prenom, provisoire } = donnees
  const fait = provisoire
    ? 'Un mot de passe provisoire vient d’être remis par téléphone pour votre compte EduQuali.'
    : 'L’adresse de secours de votre compte EduQuali vient d’être remplacée. Celle-ci ne sert plus.'
  const alerte =
    'Ce n’est pas vous ? Appelez-nous au +224 611 72 51 21, ou répondez à ce message.'
  const sujet = provisoire
    ? 'Un mot de passe provisoire a été remis pour votre compte EduQuali'
    : 'L’adresse de secours de votre compte EduQuali a changé'

  return {
    sujet,
    texte: [`Bonjour ${prenom},`, '', fait, '', alerte].join('\n'),
    html: [
      '<div style="font-family:system-ui,sans-serif;font-size:15px;color:#141038">',
      `<p>Bonjour ${echapper(prenom)},</p>`,
      `<p>${fait}</p>`,
      `<p><strong>${alerte.replace(' ?', '\u00a0?')}</strong></p>`,
      '</div>',
    ].join(''),
  }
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
