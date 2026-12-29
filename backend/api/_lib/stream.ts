/**
 * Cloudflare Stream — le seul module qui parle à l'hébergeur vidéo.
 *
 * Point de sortie unique, comme LiveKit, Djomy et R2.
 *
 * --- Pourquoi Cloudflare Stream, et plus Bunny ----------------------------
 *
 * La chaîne d'enregistrement est :
 *
 *   LiveKit Egress ──écrit──▶ Cloudflare R2 ──ingère──▶ Cloudflare Stream
 *
 * L'egress de LiveKit produit un `.mp4` monolithique : il n'écrit que vers du
 * stockage compatible S3, et R2 en est. Un `.mp4` de 90 minutes servi tel quel
 * est inregardable sur une ligne guinéenne — le lecteur télécharge au débit du
 * fichier, pas du réseau, et s'arrête à chaque creux.
 *
 * Stream le découpe en HLS multi-débits (360p à 1080p) : la lecture démarre sur
 * un fragment de deux secondes très compressé, et la qualité se dégrade au lieu
 * de s'interrompre quand le signal faiblit. C'est la différence entre « le cours
 * se revoit » et « le cours se revoit chez quelqu'un qui a la fibre ».
 *
 * Ce que le passage de Bunny à Stream apporte concrètement :
 *
 *   * **R2 et Stream sont sur le même réseau interne.** Faire passer le fichier
 *     de l'un à l'autre ne traverse pas Internet, donc ne coûte pas d'egress.
 *     Avec Bunny, le fichier sortait de R2 pour entrer chez un tiers ;
 *   * **un fournisseur de moins.** Une facture, un jeton, une console, un
 *     incident possible en moins — et le reste de l'infrastructure (le Worker,
 *     R2) est déjà chez Cloudflare ;
 *   * **la signature est faite par eux.** Bunny demandait de calculer
 *     `SHA256(tokenKey + videoId + expiration)` à la main, avec un mode « chemin »
 *     qui changeait la chaîne signée — une note `⚠ à vérifier` traînait dans
 *     l'ancien module. Stream émet le jeton par API : il n'y a plus de formule à
 *     deviner.
 */

const API = 'https://api.cloudflare.com/client/v4'

export interface StreamConfig {
  accountId: string
  /** Jeton d'API avec la permission « Stream : Edit ». */
  apiToken: string
  /**
   * Le sous-domaine de lecture, `customer-xxxxxxxx`.
   *
   * Visible dans le tableau de bord Stream, et aussi dans les URL que l'API
   * rend. On le configure plutôt que de le déduire d'une réponse : la première
   * lecture d'une vidéo doit pouvoir se faire sans un appel supplémentaire.
   */
  customerCode: string
}

export class StreamError extends Error {
  readonly status: number

  constructor(message: string, status = 502) {
    super(message)
    this.status = status
    this.name = 'StreamError'
  }
}

/**
 * Les noms de champs de l'API, rassemblés.
 *
 * Même raison que pour Djomy : ce sont les seules valeurs que la documentation
 * peut contredire. Les isoler fait qu'une correction tient en une ligne au lieu
 * d'une chasse dans tout le fichier.
 */
const CHAMPS = {
  /** L'identifiant d'une vidéo dans la réponse de `copy`. */
  videoId: 'uid',
  /** L'état du traitement : `pendingupload` → `inprogress` → `ready`. */
  state: 'state',
} as const

/** Les états que Stream rend, traduits dans le vocabulaire du schéma. */
export type StreamState = 'TRANSFERRING' | 'READY' | 'FAILED'

export class CloudflareStream {
  private readonly config: StreamConfig

  constructor(config: StreamConfig) {
    this.config = config
  }

  static isConfigured(config: Partial<StreamConfig>): config is StreamConfig {
    return Boolean(config.accountId && config.apiToken && config.customerCode)
  }

  /**
   * Les URL de lecture sont-elles protégées ?
   *
   * Toujours vrai ici, et c'est structurel : `requireSignedURLs` est posé à
   * l'ingestion, donc une vidéo de cours n'est jamais lisible sans jeton. Chez
   * Bunny, l'équivalent était une option de zone qu'on pouvait oublier
   * d'activer — le module journalisait un avertissement pour cela.
   */
  get signsUrls(): boolean {
    return true
  }

  /**
   * Stream accepte-t-il notre jeton, et combien reste-t-il ? (17/12)
   *
   * Un compte sans abonnement Stream, ou un jeton sans « Stream : Edit »,
   * répond 403 : les rediffusions et les cours vidéo ne marchent pas, et rien
   * ne le disait avant le premier élève devant un écran noir.
   */
  async etat(): Promise<{
    acceptee: boolean
    code?: number
    motif?: string
    minutes?: number
    limite?: number
    videos?: number
  }> {
    try {
      // `call` rend déjà le `result` de Cloudflare.
      const r = await this.call('/storage-usage')
      return {
        acceptee: true,
        minutes: Number(r.totalStorageMinutes ?? 0),
        limite: Number(r.totalStorageMinutesLimit ?? 0),
        videos: Number(r.videoCount ?? 0),
      }
    } catch (cause) {
      return cause instanceof StreamError
        ? { acceptee: false, code: cause.status, motif: cause.message.slice(0, 160) }
        : { acceptee: false }
    }
  }

  private get base(): string {
    return `${API}/accounts/${this.config.accountId}/stream`
  }

  private async call(
    chemin: string,
    options: { method: 'GET' | 'POST' | 'DELETE'; body?: unknown } = {
      method: 'GET',
    },
  ): Promise<Record<string, unknown>> {
    let reponse: Response
    try {
      reponse = await fetch(`${this.base}${chemin}`, {
        method: options.method,
        headers: {
          Authorization: `Bearer ${this.config.apiToken}`,
          'Content-Type': 'application/json',
        },
        body:
          options.body === undefined ? undefined : JSON.stringify(options.body),
      })
    } catch (cause) {
      throw new StreamError(
        `Cloudflare Stream injoignable : ${cause instanceof Error ? cause.message : cause}`,
        503,
      )
    }

    const donnees = (await reponse.json().catch(() => ({}))) as Record<
      string,
      unknown
    >

    /*
     * L'API v4 rend toujours 200 avec `success: false` sur une erreur métier :
     * se fier au code HTTP seul laisserait passer un refus silencieux.
     */
    if (!reponse.ok || donnees.success === false) {
      const erreurs = Array.isArray(donnees.errors) ? donnees.errors : []
      const premier = erreurs[0] as Record<string, unknown> | undefined
      throw new StreamError(
        (premier?.message as string) ??
          `Cloudflare Stream a refusé la demande (${reponse.status}).`,
        reponse.ok ? 502 : reponse.status,
      )
    }

    return (donnees.result as Record<string, unknown>) ?? {}
  }

  /**
   * Demande à Stream d'aller chercher une vidéo à une URL.
   *
   * C'est l'étape qui remplace le téléversement : le fichier ne passe jamais par
   * le Worker, qui a une limite de taille et de durée. On lui donne une URL
   * pré-signée de R2 valable deux heures (voir `_lib/r2.ts`), et il tire.
   *
   * `requireSignedURLs` dès l'ingestion, et non après : entre la création et la
   * pose de l'option, une vidéo de cours serait publique — courte fenêtre, mais
   * une fenêtre.
   */
  async ingestFromUrl(input: {
    url: string
    name: string
  }): Promise<string> {
    const resultat = await this.call('/copy', {
      method: 'POST',
      body: {
        url: input.url,
        meta: { name: input.name },
        requireSignedURLs: true,
      },
    })
    const id = resultat[CHAMPS.videoId]
    if (typeof id !== 'string' || id === '') {
      throw new StreamError(
        'Cloudflare Stream a répondu sans identifiant de vidéo. ' +
          `Vérifier CHAMPS.videoId (« ${CHAMPS.videoId} ») contre la documentation.`,
      )
    }
    return id
  }

  /**
   * Decoupe un extrait d'une video deja deposee.
   *
   * --- Pourquoi un vrai decoupage, et pas un lecteur qui s'arrete --------
   *
   * La bande-annonce est servie a qui n'a PAS achete. Un lecteur qui
   * s'arrete a quinze secondes se contourne en avancant la barre — et ce
   * qu'on y gagne n'est pas une capture d'ecran, c'est le cours entier,
   * gratuitement.
   *
   * Cloudflare rend donc un nouvel asset, qui ne contient materiellement
   * que l'extrait. Il se stocke et se facture comme une video de quinze
   * secondes, soit un quart de minute par cours.
   *
   * L'extrait nait `requireSignedURLs` comme son original : une
   * bande-annonce publique n'est pas une adresse publique, c'est une adresse
   * qu'on signe pour quelques minutes a qui regarde la fiche.
   */
  async createClip(input: {
    videoId: string
    startSeconds: number
    endSeconds: number
    name: string
  }): Promise<string> {
    const resultat = await this.call('/clip', {
      method: 'POST',
      body: {
        clippedFromVideoUID: input.videoId,
        startTimeSeconds: Math.max(0, Math.floor(input.startSeconds)),
        endTimeSeconds: Math.max(1, Math.ceil(input.endSeconds)),
        meta: { name: input.name },
        requireSignedURLs: true,
      },
    })
    const id = resultat[CHAMPS.videoId]
    if (typeof id !== 'string' || id === '') {
      throw new StreamError(
        'Cloudflare Stream a répondu sans identifiant pour l’extrait.',
      )
    }
    return id
  }

  /**
   * Où en est le traitement.
   *
   * Trois états seulement sortent d'ici, parce que le schéma n'en connaît pas
   * plus : en cours, prête, échouée. Les six états internes de Stream
   * (`pendingupload`, `downloading`, `queued`, `inprogress`…) décrivent une
   * mécanique dont l'élève n'a rien à faire.
   */
  async videoState(videoId: string): Promise<StreamState> {
    const resultat = await this.call(`/${encodeURIComponent(videoId)}`)
    const statut = resultat.status as Record<string, unknown> | undefined
    const etat = String(statut?.[CHAMPS.state] ?? '')

    if (etat === 'ready' || resultat.readyToStream === true) return 'READY'
    if (etat === 'error') return 'FAILED'
    return 'TRANSFERRING'
  }

  /**
   * Un jeton de lecture, émis par Cloudflare.
   *
   * **La seule façon correcte de donner une vidéo payée**, appelée après
   * vérification de l'achat et jamais avant.
   *
   * Émis par l'API et non calculé ici : c'est le progrès par rapport à Bunny, où
   * la chaîne à signer dépendait d'un réglage de zone et où le module portait une
   * note « à vérifier au premier appel réel ». Ici, il n'y a pas de formule à se
   * tromper.
   */
  async playbackToken(
    videoId: string,
    options: { ttlSeconds?: number } = {},
  ): Promise<{ token: string; expiresAt: number }> {
    const ttl = options.ttlSeconds ?? 4 * 3600
    const expiration = Math.floor(Date.now() / 1000) + ttl
    const resultat = await this.call(
      `/${encodeURIComponent(videoId)}/token`,
      { method: 'POST', body: { exp: expiration } },
    )
    const token = resultat.token
    if (typeof token !== 'string' || token === '') {
      throw new StreamError('Cloudflare Stream n’a pas rendu de jeton.')
    }
    return { token, expiresAt: expiration }
  }

  /**
   * Le MP4 téléchargeable d'une vidéo, demandé puis attendu.
   *
   * =========================================================================
   * Pourquoi un MP4 alors que la lecture se fait en HLS
   * =========================================================================
   *
   * HLS est un manifeste et des centaines de segments. On ne le garde pas dans
   * un téléphone : `video_player` ne relit pas un dossier de segments de façon
   * fiable, et un fichier unique se range, se mesure et s'efface.
   *
   * Cloudflare fabrique ce MP4 à la demande, **sans coût de stockage** : sa
   * documentation dit « you will not incur any additional cost for storage
   * when you enable MP4s », et la page de tarifs liste les MP4 générés parmi
   * ce qui ne compte pas dans le stockage. Ce qui se paie, c'est la
   * **livraison** : un téléchargement est facturé comme une lecture, au
   * prorata du fichier transmis.
   *
   * --- Et c'est pourquoi cela coûte moins cher, pas plus ------------------
   *
   * Un élève qui regarde cinq fois un cours de 90 minutes en flux paie 450
   * minutes livrées. Le même élève qui le télécharge une fois en paie 90. Sur
   * une ligne guinéenne, où la donnée se paie aussi de son côté, le
   * téléchargement est le mode le moins cher pour les deux.
   *
   * **À condition que la reprise marche.** La facturation se fait au prorata
   * du fichier transmis : trois tentatives coupées à 60 % coûtent 1,8 fois le
   * fichier et ne donnent rien. La reprise n'est donc pas un confort, c'est
   * le contrôle de la dépense.
   */
  async enableDownload(videoId: string): Promise<{
    status: 'inprogress' | 'ready' | 'error';
    percentComplete: number;
  }> {
    // `POST` est idempotent côté Cloudflare : demandé deux fois, il rend
    // l'état du MP4 déjà en fabrication plutôt qu'un second travail.
    const resultat = await this.call(
      `/${encodeURIComponent(videoId)}/downloads`,
      { method: 'POST' },
    )
    return CloudflareStream.lireEtatMp4(resultat)
  }

  /** L'état du MP4, sans le redemander. */
  async downloadStatus(videoId: string): Promise<{
    status: 'inprogress' | 'ready' | 'error';
    percentComplete: number;
  }> {
    const resultat = await this.call(
      `/${encodeURIComponent(videoId)}/downloads`,
    )
    return CloudflareStream.lireEtatMp4(resultat)
  }

  /**
   * L'état, quelle que soit la forme que Cloudflare rend.
   *
   * La réponse place l'objet sous `default` — mais la forme a bougé entre les
   * versions de l'API, et une lecture rigide rendrait `undefined` sans lever :
   * le client attendrait un MP4 prêt qui ne vient jamais.
   */
  private static lireEtatMp4(resultat: Record<string, unknown>): {
    status: 'inprogress' | 'ready' | 'error';
    percentComplete: number;
  } {
    const defaut = (resultat.default ?? resultat) as Record<string, unknown>
    const brut = String(defaut.status ?? 'inprogress')
    const status =
      brut === 'ready' || brut === 'error' ? brut : 'inprogress'
    const pct = Number(defaut.percentComplete ?? (status === 'ready' ? 100 : 0))
    return {
      status: status as 'inprogress' | 'ready' | 'error',
      percentComplete: Number.isFinite(pct) ? pct : 0,
    }
  }

  /**
   * Un jeton qui ouvre **aussi** le MP4.
   *
   * `downloadable: true` est ce qui distingue ce jeton de celui de lecture.
   * Sans ce drapeau, l'adresse du MP4 d'une vidéo signée répond 403 — et
   * c'est le genre de panne que ce dépôt connaît trop bien : rien ne lève,
   * le bouton tourne, et personne ne sait pourquoi.
   *
   * Cloudflare plafonne ces jetons à **24 heures**. C'est la seule limite qui
   * compte ici : un cours de 300 Mo sur une connexion coupée toutes les dix
   * minutes se télécharge en plusieurs fois, et la reprise doit tenir dans
   * cette fenêtre — au-delà, il faut redemander un jeton, pas recommencer le
   * fichier.
   */
  async downloadToken(
    videoId: string,
    options: { ttlSeconds?: number } = {},
  ): Promise<{ token: string; expiresAt: number }> {
    const maximum = 24 * 3600
    const demande = options.ttlSeconds ?? 12 * 3600
    const ttl = Math.min(demande, maximum)
    const expiration = Math.floor(Date.now() / 1000) + ttl

    const resultat = await this.call(
      `/${encodeURIComponent(videoId)}/token`,
      { method: 'POST', body: { exp: expiration, downloadable: true } },
    )
    const token = resultat.token
    if (typeof token !== 'string' || token === '') {
      throw new StreamError('Cloudflare Stream n’a pas rendu de jeton.')
    }
    return { token, expiresAt: expiration }
  }

  /**
   * L'adresse du MP4, à partir d'un jeton `downloadable` (A7).
   *
   * --- Pourquoi un MP4, et pas le flux HLS --------------------------------
   *
   * HLS est un **manifeste** : un fichier texte qui nomme des centaines de
   * petits segments. Le « télécharger » voudrait dire les récupérer tous et
   * les recoller — et le lecteur du téléphone ne lit pas un dossier de
   * segments, il lit un chemin de fichier.
   *
   * Cloudflare fabrique un MP4 unique à la demande (`enableDownload`), et
   * c'est lui qu'on garde sur l'appareil. C'est aussi pourquoi le
   * téléchargement n'est pas instantané : le MP4 se fabrique, et
   * `downloadStatus` dit où il en est.
   */
  downloadUrlForToken(token: string): string {
    return `https://${this.config.customerCode}.cloudflarestream.com/${token}/downloads/default.mp4`
  }

  /**
   * Les adresses de lecture d'une vidéo signée.
   *
   * Le jeton remplace l'identifiant **dans le chemin** : c'est la forme que
   * Cloudflare attend pour une vidéo en `requireSignedURLs`, et mettre le jeton
   * en paramètre de requête ne marche pas.
   *
   * Deux adresses, parce que les deux clients n'ont pas les mêmes contraintes :
   *
   *   * `iframe` pour le site — Chrome et Firefox ne lisent pas HLS sans
   *     bibliothèque, et embarquer un lecteur pour 90 minutes de vidéo sur une
   *     ligne instable est le code qu'on écrit mal ;
   *   * `hls` pour l'application Flutter, où `video_player` le lit nativement
   *     par ExoPlayer, sans un octet de plus dans l'APK.
   */
  async playbackUrls(
    videoId: string,
    options: { ttlSeconds?: number } = {},
  ): Promise<{
    hls: string
    iframe: string
    // La vignette passe par `urlsForToken` depuis le 25/10, et ce type ne la
    // declarait pas : `GET /courses/:id/cover` la lisait quand meme — a
    // l'execution l'objet la porte — mais `tsc` refusait la ligne. Un type
    // qui omet ce que la fonction rend n'est pas une imprecision : il force
    // l'appelant a mentir au compilateur pour lire la verite.
    thumbnail: string
    signed: boolean
    expiresAt: number
  }> {
    // Un jeton se réutilise tant qu'il lui reste plus de la moitié de sa vie
    // (29/12) : chaque miniature du catalogue et chaque ouverture de vidéo
    // payaient un appel à l'API Stream, 0,3 à 1 s avant la première image.
    const ttl = options.ttlSeconds ?? 4 * 3600
    const cle = `${videoId}:${ttl}`
    const maintenant = Math.floor(Date.now() / 1000)
    const garde = this.jetons.get(cle)
    if (garde && garde.expiresAt - maintenant > ttl / 2) {
      return { ...this.urlsForToken(garde.token), signed: true, expiresAt: garde.expiresAt }
    }
    const { token, expiresAt } = await this.playbackToken(videoId, options)
    if (this.jetons.size > 2000) this.jetons.clear()
    this.jetons.set(cle, { token, expiresAt })
    return { ...this.urlsForToken(token), signed: true, expiresAt }
  }

  /** Les jetons de lecture déjà émis, par vidéo et par durée (le temps d'un isolat). */
  private readonly jetons = new Map<string, { token: string; expiresAt: number }>()

  /**
   * La forme des adresses, à partir d'un jeton déjà obtenu.
   *
   * Séparée de l'appel réseau pour une raison de test : c'est la **seule** partie
   * de ce module qui s'éprouve hors ligne, et c'est aussi celle où une erreur
   * passe inaperçue — une adresse mal formée rend une vidéo noire, pas une
   * exception.
   */
  urlsForToken(token: string): {
    hls: string
    iframe: string
    thumbnail: string
  } {
    const racine = `https://${this.config.customerCode}.cloudflarestream.com/${token}`
    return {
      hls: `${racine}/manifest/video.m3u8`,
      iframe: `${racine}/iframe`,
      /*
       * Une image extraite de la video elle-meme, ajoutee le 25/10.
       *
       * Cloudflare en produit une pour chaque video, sans qu on la demande :
       * c est une capture du flux, donc elle ressemble toujours au cours. Une
       * couverture qu un professeur doit penser a televerser est une
       * couverture absente — les trois cours du jeu de demonstration avaient
       * tous `cover_path: null`.
       *
       * **Elle suit le jeton**, donc elle expire avec lui. Utilisable la ou
       * un jeton existe deja — la fiche d un cours — et **pas** dans une
       * liste : `playbackToken` fait un appel reseau, et signer vingt
       * vignettes couterait vingt appels avant le premier pixel.
       *
       * Pour la vitrine, la vignette doit etre **stockee une fois** quand la
       * video passe READY, et `cover_path` pointer dessus. Voir le lot 8,
       * fournee 2, point 1.
       */
      thumbnail: `${racine}/thumbnails/thumbnail.jpg`,
    }
  }

  /** Supprime une vidéo. */
  async deleteVideo(videoId: string): Promise<void> {
    await this.call(`/${encodeURIComponent(videoId)}`, { method: 'DELETE' })
  }

  // =======================================================================
  // Les sous-titres (A8)
  //
  // Trois opérations qui ne passent pas par `call` : l'une envoie du
  // multipart, l'autre reçoit du texte brut. `call` sérialise en JSON et
  // analyse du JSON — l'y forcer donnerait un `Content-Type` faux à l'aller
  // et un `JSON.parse` sur du WebVTT au retour.
  //
  // Elles gardent en revanche sa discipline : l'API v4 répond 200 avec
  // `success: false` sur un refus métier, et juger sur le code HTTP seul
  // laisserait passer un dépôt qui n'a pas eu lieu.
  // =======================================================================

  /**
   * Dépose un fichier de sous-titres sur une vidéo.
   *
   * Le fichier est **remplacé**, pas ajouté : une langue n'a qu'un fichier.
   * C'est ce qu'on veut pour corriger une faute — redéposer suffit — et
   * c'est ce qui évite deux pistes « fr » dont personne ne sait laquelle le
   * lecteur choisit.
   */
  async putCaptions(
    videoId: string,
    langue: string,
    vtt: string,
  ): Promise<void> {
    const formulaire = new FormData()
    formulaire.append(
      'file',
      new Blob([vtt], { type: 'text/vtt' }),
      `${langue}.vtt`,
    )

    let reponse: Response
    try {
      reponse = await fetch(
        `${this.base}/${encodeURIComponent(videoId)}/captions/${encodeURIComponent(langue)}`,
        {
          method: 'PUT',
          // Pas de `Content-Type` à la main : `FormData` pose le sien, avec
          // la frontière. L'écrire ici donnerait une frontière absente et un
          // corps illisible pour Cloudflare.
          headers: { Authorization: `Bearer ${this.config.apiToken}` },
          body: formulaire,
        },
      )
    } catch (cause) {
      throw new StreamError(
        `Cloudflare Stream injoignable : ${cause instanceof Error ? cause.message : cause}`,
        503,
      )
    }

    const donnees = (await reponse.json().catch(() => ({}))) as Record<
      string,
      unknown
    >
    if (!reponse.ok || donnees.success === false) {
      const erreurs = Array.isArray(donnees.errors) ? donnees.errors : []
      const premier = erreurs[0] as Record<string, unknown> | undefined
      throw new StreamError(
        (premier?.message as string) ??
          `Cloudflare Stream a refusé les sous-titres (${reponse.status}).`,
        reponse.ok ? 502 : reponse.status,
      )
    }
  }

  /**
   * Le fichier de sous-titres, tel quel.
   *
   * Rendu en texte et non en adresse signée : le lecteur du téléphone prend
   * un `ClosedCaptionFile` construit depuis une chaîne, et une adresse de
   * plus à signer serait une adresse de plus à expirer au milieu d'un cours.
   *
   * `null` quand la vidéo n'a pas cette langue — un cas courant, pas une
   * erreur : la plupart des cours n'ont pas de sous-titres.
   */
  /**
   * Fait transcrire une vidéo par Cloudflare (28/12, lot 3 : les clips
   * courts). Asynchrone : la piste apparaît quelques minutes plus tard, et
   * `getCaptions` la rend alors. Le français est pris en charge.
   */
  async generateCaptions(videoId: string, langue: string): Promise<void> {
    await this.call(
      `/${encodeURIComponent(videoId)}/captions/${encodeURIComponent(langue)}/generate`,
      { method: 'POST' },
    )
  }

  async getCaptions(videoId: string, langue: string): Promise<string | null> {
    let reponse: Response
    try {
      reponse = await fetch(
        `${this.base}/${encodeURIComponent(videoId)}/captions/${encodeURIComponent(langue)}/vtt`,
        { headers: { Authorization: `Bearer ${this.config.apiToken}` } },
      )
    } catch (cause) {
      throw new StreamError(
        `Cloudflare Stream injoignable : ${cause instanceof Error ? cause.message : cause}`,
        503,
      )
    }

    if (reponse.status === 404) return null
    if (!reponse.ok) {
      throw new StreamError(
        `Cloudflare Stream a refusé la demande (${reponse.status}).`,
        reponse.status,
      )
    }

    const texte = await reponse.text()
    /*
     * Un corps vide, ou qui ne commence pas par `WEBVTT`, vaut « pas de
     * sous-titres ».
     *
     * Cloudflare rend parfois un JSON d'erreur avec un 200 : le passer au
     * lecteur lui ferait afficher `{"success":false...}` en incrustation sur
     * la vidéo, ce qui est pire que rien.
     */
    return texte.trimStart().startsWith('WEBVTT') ? texte : null
  }

  /** Retire les sous-titres d'une langue. */
  async deleteCaptions(videoId: string, langue: string): Promise<void> {
    await this.call(
      `/${encodeURIComponent(videoId)}/captions/${encodeURIComponent(langue)}`,
      { method: 'DELETE' },
    )
  }
}
