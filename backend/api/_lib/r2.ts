/**
 * Cloudflare R2 — le dépôt des enregistrements, signé en S3 version 4.
 *
 * Point de sortie unique pour le stockage objet. R2 parle le protocole S3, donc
 * ce module vaudrait pour n'importe quel service compatible — mais il est écrit
 * pour R2, et deux choses en dépendent : la région vaut `auto`, et le point
 * d'entrée est `https://<compte>.r2.cloudflarestorage.com`.
 *
 * --- Pourquoi ce fichier existe -------------------------------------------
 *
 * L'enregistrement d'une séance fait un détour obligé :
 *
 *   LiveKit (egress) ──écrit──▶ Cloudflare R2 ──ingère──▶ Cloudflare Stream
 *
 * L'egress de LiveKit produit un `.mp4` monolithique et n'écrit que vers du
 * stockage compatible S3 ; R2 en est, nativement. Stream, de son côté, sait
 * aller chercher une vidéo à une URL. Il faut donc **une URL lisible par Stream,
 * et par personne d'autre**.
 *
 * R2 et Stream étant sur le même réseau Cloudflare, ce transfert ne traverse pas
 * Internet et ne coûte pas d'egress — ce qui n'était pas le cas quand la vidéo
 * sortait vers un tiers.
 *
 * Deux façons de l'obtenir :
 *
 *   1. rendre le dépôt public. Dix lignes de moins, et un cours à 45 000 GNF
 *      téléchargeable par quiconque devine un nom de fichier. Les noms sont
 *      dérivés d'identifiants, pas de secrets : c'est de l'obscurité, pas de la
 *      sécurité. Et il suffit d'une fuite pour que le lien circule sur WhatsApp
 *      comme circule l'APK.
 *   2. signer une URL temporaire. C'est ce qui est fait ici : deux heures, le
 *      temps que Stream ingère, puis le lien ne vaut plus rien.
 *
 * La deuxième coûte ce fichier. C'est le bon prix.
 *
 * --- Pourquoi pas le SDK AWS ----------------------------------------------
 *
 * `@aws-sdk/client-s3` pèse quelques mégaoctets et suppose un environnement
 * Node complet. Le Worker n'a besoin que de signer : HMAC et SHA-256 sont dans
 * WebCrypto, présent à l'identique sur Cloudflare et sous Node 18+.
 */

export interface R2Config {
  /** `https://<compte>.r2.cloudflarestorage.com` — sans le nom du dépôt. */
  endpoint: string
  bucket: string
  accessKey: string
  secret: string
  /** `auto` chez R2 ; une vraie région sur un autre service compatible S3. */
  region: string
}

const encoder = new TextEncoder()

const hex = (octets: ArrayBuffer): string =>
  [...new Uint8Array(octets)]
    .map((o) => o.toString(16).padStart(2, '0'))
    .join('')

async function sha256Hex(texte: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', encoder.encode(texte)))
}

async function hmac(
  cle: ArrayBuffer | Uint8Array,
  message: string,
): Promise<ArrayBuffer> {
  const importee = await crypto.subtle.importKey(
    'raw',
    cle as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return crypto.subtle.sign('HMAC', importee, encoder.encode(message))
}

/**
 * L'encodage attendu par S3, qui n'est pas celui d'`encodeURIComponent`.
 *
 * S3 exige que `!`, `'`, `(`, `)` et `*` soient encodés — `encodeURIComponent`
 * les laisse passer. Une signature calculée sur un encodage différent de celui
 * de l'URL envoyée est rejetée avec `SignatureDoesNotMatch`, un message qui ne
 * dit jamais lequel des deux est en cause.
 */
const encodeS3 = (valeur: string): string =>
  encodeURIComponent(valeur).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  )

/** Un chemin d'objet encodé segment par segment : les `/` restent des `/`. */
const encodeKey = (cle: string): string =>
  cle.split('/').map(encodeS3).join('/')

/**
 * La signature elle-même, isolée du reste.
 *
 * Exportée pour une raison précise : c'est la seule partie de ce fichier qu'un
 * **vecteur de test publié par AWS** peut vérifier. Le reste — la construction
 * de la requête canonique — dépend du style d'adressage, donc d'un choix qui
 * nous appartient ; la dérivation de la clé et la chaîne à signer, elles, sont
 * identiques pour tout le monde. Les vérifier contre la documentation vaut mieux
 * que de les vérifier contre une seconde version de mon propre raisonnement,
 * qui porterait la même erreur.
 */
export async function sigv4Signature(input: {
  canonicalRequest: string
  /** `AAAAMMJJTHHMMSSZ`. */
  timestamp: string
  /** `AAAAMMJJ/région/service/aws4_request`. */
  scope: string
  secret: string
}): Promise<string> {
  const aSigner = [
    'AWS4-HMAC-SHA256',
    input.timestamp,
    input.scope,
    await sha256Hex(input.canonicalRequest),
  ].join('\n')

  const [jour, region, service] = input.scope.split('/')
  let cle: ArrayBuffer | Uint8Array = encoder.encode(`AWS4${input.secret}`)
  for (const element of [jour, region, service, 'aws4_request']) {
    cle = await hmac(cle, element)
  }
  return hex(await hmac(cle, aSigner))
}

export class R2 {
  private readonly config: R2Config

  constructor(config: R2Config) {
    this.config = config
  }

  static isConfigured(config: Partial<R2Config>): config is R2Config {
    return Boolean(
      config.endpoint && config.bucket && config.accessKey && config.secret,
    )
  }

  /** Ce que l'egress LiveKit doit recevoir pour écrire au bon endroit. */
  get egressTarget(): {
    endpoint: string
    bucket: string
    accessKey: string
    secret: string
    region: string
  } {
    return {
      endpoint: this.config.endpoint,
      bucket: this.config.bucket,
      accessKey: this.config.accessKey,
      secret: this.config.secret,
      region: this.config.region,
    }
  }

  /**
   * Une URL signée, valable `expiresInSeconds`.
   *
   * Style chemin (`/dépôt/clé`) et non style sous-domaine : R2 accepte les deux,
   * un MinIO auto-hébergé n'accepte souvent que le premier, et l'egress LiveKit
   * est déjà configuré en `force_path_style`. Une seule forme partout évite de
   * signer dans un style et de lire dans l'autre.
   */
  async presign(input: {
    /*
     * `PUT` ajouté le 11/10, pour les pièces déposées depuis le navigateur.
     *
     * Le fichier ne traverse pas le Worker : le serveur signe une adresse, le
     * navigateur y envoie les octets directement. Un diplôme scanné pèse
     * couramment 4 Mo, et faire passer cela par un Worker — qui a une limite
     * de taille de requête et facture le temps CPU — reviendrait à payer pour
     * recopier un fichier d'un tuyau dans un autre.
     *
     * La signature ne couvre pas le corps (`UNSIGNED-PAYLOAD`, voir plus
     * bas), donc l'adresse autorise *n'importe quel* contenu sous cette clé
     * pendant sa durée de vie. C'est pourquoi la route qui la délivre choisit
     * elle-même la clé et la garde courte : un client ne peut pas écrire
     * ailleurs que là où le serveur a décidé.
     */
    method: 'GET' | 'HEAD' | 'PUT' | 'POST' | 'DELETE'
    key: string
    expiresInSeconds: number
    /**
     * Les parametres propres a l'operation, hors `X-Amz-*`.
     *
     * Un envoi en parties en demande deux — `uploadId` et
     * `partNumber` — et ils entrent dans la **requete canonique** :
     * signes sans eux, l'adresse est refusee, et le message de R2 ne
     * dit pas lequel manque.
     *
     * Une valeur vide donne un parametre sans `=`, comme `?uploads`
     * que S3 attend pour ouvrir un envoi.
     */
    query?: Array<[string, string]>
    /** Injectable pour les tests ; l'heure courante sinon. */
    now?: Date
  }): Promise<string> {
    const base = new URL(this.config.endpoint)
    const hote = base.host
    const chemin = `/${this.config.bucket}/${encodeKey(input.key)}`

    const maintenant = input.now ?? new Date()
    const horodatage = maintenant
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}/, '')
    const jour = horodatage.slice(0, 8)
    const portee = `${jour}/${this.config.region}/s3/aws4_request`

    // Les paramètres doivent être triés par nom — c'est la requête canonique,
    // pas l'URL finale, qui en décide, et S3 refuse un ordre différent.
    const parametres: Array<[string, string]> = [
      ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
      ['X-Amz-Credential', `${this.config.accessKey}/${portee}`],
      ['X-Amz-Date', horodatage],
      ['X-Amz-Expires', String(input.expiresInSeconds)],
      ['X-Amz-SignedHeaders', 'host'],
      ...(input.query ?? []),
    ]
    parametres.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    const requete = parametres
      .map(([nom, valeur]) => `${encodeS3(nom)}=${encodeS3(valeur)}`)
      .join('&')

    const canonique = [
      input.method,
      chemin,
      requete,
      `host:${hote}`,
      '',
      'host',
      // Le corps n'est pas signé : une URL pré-signée est utilisée par un tiers
      // (Bunny) dont nous ne connaissons pas la requête exacte.
      'UNSIGNED-PAYLOAD',
    ].join('\n')

    const signature = await sigv4Signature({
      canonicalRequest: canonique,
      timestamp: horodatage,
      scope: portee,
      secret: this.config.secret,
    })

    return `${base.origin}${chemin}?${requete}&X-Amz-Signature=${signature}`
  }

  /**
   * Supprime un objet.
   *
   * Appelée quand Stream a fini de transcoder : garder le `.mp4` brut après
   * l'ingestion double le stockage sans rien apporter — Stream sert désormais la
   * vidéo, et le fichier d'origine ne se relit jamais. Une erreur ici n'est
   * pas bloquante — un fichier orphelin coûte quelques centimes, pas un cours —
   * donc elle est rendue, pas levée.
   */
  /**
   * Une adresse de lecture qui ne change pas pendant une heure (29/12).
   *
   * Signée sur l'heure ronde et valable deux heures, avec
   * `response-cache-control` (vérifié : R2 l'honore). Le navigateur garde
   * l'image au lieu de la retélécharger à chaque ouverture d'un quiz, d'une
   * annonce ou de l'annuaire. Les clés portent un horodatage : un fichier
   * ne change jamais sous la même clé.
   */
  async lectureEnCache(key: string): Promise<string> {
    const heure = new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000)
    return this.presign({
      method: 'GET',
      key,
      expiresInSeconds: 7200,
      now: heure,
      query: [['response-cache-control', 'private, max-age=3600']],
    })
  }

  /**
   * La taille d'un objet, en octets, ou `null` s'il n'existe pas (31/12).
   *
   * Sert de constat de repli : si le webhook de fin d'enregistrement n'est
   * jamais arrive, le fichier dans le depot suffit a dire qu'il est pret.
   */
  async taille(key: string): Promise<number | null> {
    try {
      const url = await this.presign({ method: 'HEAD', key, expiresInSeconds: 60 })
      const reponse = await fetch(url, { method: 'HEAD' })
      if (!reponse.ok) return null
      const octets = Number(reponse.headers.get('content-length'))
      return Number.isFinite(octets) && octets > 0 ? octets : null
    } catch {
      return null
    }
  }

  /**
   * L'adresse de lecture d'un enregistrement (31/12).
   *
   * Signée sur l'heure ronde et valable cinq heures : il en reste toujours au
   * moins quatre, et l'adresse ne change pas pendant l'heure. Le navigateur
   * peut donc garder les octets déjà reçus (`response-cache-control`) au lieu
   * de les retélécharger quand l'élève revient sur la séance — c'est son
   * forfait qui paie chaque Mo.
   *
   * `telechargerSous` en fait une adresse de téléchargement : le fichier
   * s'enregistre sous ce nom au lieu de s'ouvrir dans le navigateur.
   */
  async lectureDEnregistrement(
    key: string,
    options: { type: string; telechargerSous?: string; now?: Date },
  ): Promise<{ url: string; expiresAt: number }> {
    const maintenant = options.now ?? new Date()
    const heure = new Date(Math.floor(maintenant.getTime() / 3_600_000) * 3_600_000)
    const duree = 5 * 3600
    const query: Array<[string, string]> = [
      ['response-cache-control', 'private, max-age=14400'],
      ['response-content-type', options.type],
    ]
    if (options.telechargerSous) {
      query.push([
        'response-content-disposition',
        `attachment; filename="${options.telechargerSous.replace(/[^A-Za-z0-9._-]/g, '-')}"`,
      ])
    }
    const url = await this.presign({
      method: 'GET',
      key,
      expiresInSeconds: duree,
      now: heure,
      query,
    })
    return { url, expiresAt: Math.floor(heure.getTime() / 1000) + duree }
  }

  async remove(key: string): Promise<boolean> {
    try {
      const url = await this.presign({
        method: 'DELETE',
        key,
        expiresInSeconds: 60,
      })
      const reponse = await fetch(url, { method: 'DELETE' })
      return reponse.ok || reponse.status === 404
    } catch {
      return false
    }
  }

  /* =======================================================================
   * A2 — l'envoi en parties, qui reprend apres une coupure
   * =======================================================================
   *
   * Le depot passait par une adresse presignee et un seul `PUT`. Le fichier
   * part d'un bloc : une coupure a 90 % perd les 90 %, et sur une ligne
   * guineenne un fichier de 300 Mo ne passe pas souvent d'un bloc.
   *
   * Trois operations, et une seule traverse le client :
   *
   *   1. `ouvrirEnvoi`  — le Worker demande un identifiant d'envoi ;
   *   2. `urlDUnePartie` — le Worker signe une adresse PAR PARTIE, et le
   *      client y envoie les octets directement ;
   *   3. `fermerEnvoi`  — le Worker recolle les parties.
   *
   * Pourquoi 1 et 3 passent par le Worker : l'`uploadId` ne doit pas
   * circuler avec le droit de l'abandonner, et la liste des parties est ce
   * qui decide du fichier final. Un client qui la composerait pourrait
   * recoller les parties d'un autre envoi.
   *
   * Pourquoi 2 n'y passe pas : les octets. Un Worker a une limite de taille
   * de requete et facture son temps CPU — recopier 300 Mo d'un tuyau dans un
   * autre coute cher pour ne rien apporter.
   */

  /**
   * Ouvre un envoi en parties, et rend son identifiant.
   *
   * Leve si R2 refuse : sans identifiant il n'y a pas d'envoi, et rendre
   * `null` ferait croire a un envoi qui n'existe pas — on enverrait les
   * parties dans le vide.
   */
  async ouvrirEnvoi(key: string): Promise<string> {
    const url = await this.presign({
      method: 'POST',
      key,
      expiresInSeconds: 60,
      // `?uploads` sans valeur : c'est la forme que S3 attend pour ouvrir.
      query: [['uploads', '']],
    })

    const reponse = await fetch(url, { method: 'POST' })
    const corps = await reponse.text()
    if (!reponse.ok) {
      throw new Error(
        `R2 a refuse d'ouvrir l'envoi (${reponse.status}).`,
      )
    }

    /*
     * La reponse est du XML, et c'est la seule raison pour laquelle ce
     * fichier en lit : S3 n'a pas d'autre format. Une expression plutot
     * qu'un analyseur — un Worker n'a pas de `DOMParser`, et ajouter une
     * bibliotheque pour extraire une balise serait disproportionne.
     */
    const trouve = /<UploadId>([^<]+)<\/UploadId>/.exec(corps)
    if (!trouve) {
      throw new Error("R2 n'a pas rendu d'identifiant d'envoi.")
    }
    return trouve[1]
  }

  /**
   * L'adresse d'une partie, que le client emploie directement.
   *
   * `partNumber` commence a 1 — c'est le protocole, pas un choix : S3 refuse
   * la partie 0, et le message ne dit pas pourquoi.
   */
  async urlDUnePartie(input: {
    key: string
    uploadId: string
    partNumber: number
    expiresInSeconds: number
  }): Promise<string> {
    if (input.partNumber < 1) {
      throw new Error('Les parties se comptent a partir de 1.')
    }
    return this.presign({
      method: 'PUT',
      key: input.key,
      expiresInSeconds: input.expiresInSeconds,
      query: [
        ['partNumber', String(input.partNumber)],
        ['uploadId', input.uploadId],
      ],
    })
  }

  /**
   * Recolle les parties, dans l'ordre, et rend l'etiquette du fichier final.
   *
   * --- Ce qui se passe mal ici, et comment -----------------------------
   *
   * Les parties doivent etre listees **triees par numero**. S3 refuse une
   * liste desordonnee, et c'est une bonne nouvelle : l'autre comportement
   * imaginable — recoller dans l'ordre donne — produirait un fichier melange
   * qui se lit jusqu'au premier saut.
   *
   * Le tri est donc fait ici et non laisse a l'appelant : une reprise
   * confirme les parties dans l'ordre ou elles reviennent, pas dans l'ordre
   * ou elles sont.
   */
  async fermerEnvoi(input: {
    key: string
    uploadId: string
    /** Le numero de chaque partie et l'etiquette rendue par R2. */
    parties: Array<{ partNumber: number; etag: string }>
  }): Promise<boolean> {
    if (input.parties.length === 0) {
      throw new Error("Un envoi sans partie n'a rien a recoller.")
    }

    const triees = [...input.parties].sort(
      (a, b) => a.partNumber - b.partNumber,
    )

    const corps =
      '<CompleteMultipartUpload>'
      + triees
        .map(
          (p) =>
            `<Part><PartNumber>${p.partNumber}</PartNumber>`
            // L'etiquette arrive entre guillemets dans l'en-tete `ETag`, et
            // S3 les veut dans le corps : on ne les retire pas.
            + `<ETag>${p.etag}</ETag></Part>`,
        )
        .join('')
      + '</CompleteMultipartUpload>'

    const url = await this.presign({
      method: 'POST',
      key: input.key,
      expiresInSeconds: 120,
      query: [['uploadId', input.uploadId]],
    })

    const reponse = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/xml' },
      body: corps,
    })
    const texte = await reponse.text()

    /*
     * S3 peut rendre 200 avec une erreur DANS le corps.
     *
     * C'est propre au recollage : la reponse part avant que l'operation
     * finisse, pour ne pas garder la connexion ouverte. Juger sur le seul
     * code HTTP ferait croire a un fichier complet la ou il n'y a rien — et
     * la video serait annoncee prete.
     */
    if (!reponse.ok || texte.includes('<Error>')) return false
    return texte.includes('<CompleteMultipartUploadResult')
  }

  /**
   * Abandonne un envoi et libere ses parties.
   *
   * Appelee quand un depot est annule. Sans elle les parties restent
   * facturees : R2 les garde jusqu'a ce qu'on le lui dise, et personne ne
   * les voit puisqu'elles n'ont pas de cle visible.
   *
   * Rendue et non levee, comme `remove` : un envoi orphelin coute quelques
   * centimes, pas un cours.
   */
  async abandonnerEnvoi(key: string, uploadId: string): Promise<boolean> {
    try {
      const url = await this.presign({
        method: 'DELETE',
        key,
        expiresInSeconds: 60,
        query: [['uploadId', uploadId]],
      })
      const reponse = await fetch(url, { method: 'DELETE' })
      return reponse.ok || reponse.status === 404
    } catch {
      return false
    }
  }
}

