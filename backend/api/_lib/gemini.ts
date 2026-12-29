import catalogue from '../../../shared/ai/models.json' with { type: 'json' }

/**
 * Gemini — le seul module du Worker qui parle à Google.
 *
 * Point de sortie unique, comme Djomy, LiveKit, R2 et Stream : changer de modèle,
 * fournisseur ou de barème ne doit toucher que ce fichier.
 *
 * --- La clé ---------------------------------------------------------------
 *
 * Elle ne vit que dans `backend/.env`, jamais ailleurs. Deux raisons, et la
 * seconde est la plus concrète :
 *
 *   * une clé préfixée `VITE_` serait **recopiée dans le paquet du site** par
 *     Vite, donc lisible par n'importe quel visiteur. Le constructeur refuse
 *     une clé qui porte ce préfixe plutôt que de la laisser passer ;
 *   * l'APK circule par Bluetooth et par Xender et se décompile en quelques
 *     minutes. Une clé embarquée côté client est une clé publique, facturée à
 *     nous.
 *
 * --- L'offre payante -----------------------------------------------------
 *
 * ⚠ En offre gratuite, Google se sert des données envoyées pour améliorer ses
 * produits. L'API ne dit pas de quelle offre relève une clé : ce point se
 * vérifie à la main, et `scripts/check-gemini.mjs` le rappelle.
 *
 * --- Ce qu'on n'envoie jamais --------------------------------------------
 *
 * **Aucune donnée personnelle ne quitte le serveur par ce module.** Pour le
 * résumé d'un point de contrôle, Google reçoit la matière, le numéro du module
 * et trois nombres — « 9 ont compris, 4 pas assez, 2 non ». Pas un prénom, pas
 * un identifiant, pas une phrase écrite par un élève.
 *
 * Ce n'est pas une précaution de forme : c'est ce qui rend la question de
 * l'offre payante secondaire pour cet usage précis. Il n'y a rien à fuiter.
 * Chaque nouvel appel ajouté ici doit tenir la même règle, et c'est à
 * l'appelant de construire une invite qui ne porte pas de noms.
 */

const API = 'https://generativelanguage.googleapis.com/v1beta'

/** Les modèles, lus depuis la source partagée. */
export const MODELS = {
  build: catalogue.models.build.id,
  chat: catalogue.models.chat.id,
} as const

/** Le prix d'un appel, au tarif d'après promotion (voir models.json). */
export function coutUsd(input: {
  model: string
  tokensIn: number
  tokensOut: number
}): number {
  const tarif =
    input.model === catalogue.models.build.id
      ? catalogue.models.build
      : catalogue.models.chat
  const dollars =
    (input.tokensIn / 1_000_000) * tarif.usdPerMillionIn
    + (input.tokensOut / 1_000_000) * tarif.usdPerMillionOut
  // Six décimales, comme la colonne `ai_usage.cost_usd` : un message coûte
  // 0,002 $, arrondir au centime écrirait zéro sur chaque ligne.
  return Math.round(dollars * 1_000_000) / 1_000_000
}

/** Ce qu'un appel a réellement consommé. */
export interface GeminiUsage {
  text: string
  tokensIn: number
  tokensOut: number
  model: string
}

/** Un tour de parole, dans l'ordre où il a été dit. */
export interface GeminiTurn {
  role: 'USER' | 'MODEL'
  body: string
  /**
   * Une image jointe au tour, encodée en base64.
   *
   * --- Pourquoi une seule, et seulement sur le dernier tour --------------
   *
   * Une photo de cahier coûte environ 260 jetons à basse définition, plus si
   * le modèle la relit à chaque tour. Renvoyer l'historique des images à
   * chaque question multiplierait la facture par le nombre d'échanges, sans
   * rien apporter : le modèle a déjà décrit l'image dans sa réponse, et
   * c'est ce texte qui fait le contexte.
   *
   * L'appelant n'en joint donc qu'au tour courant.
   */
  attachment?: { mimeType: string; data: string }
}

export class GeminiError extends Error {
  readonly status: number

  constructor(message: string, status = 502) {
    super(message)
    this.status = status
    this.name = 'GeminiError'
  }
}

export interface GeminiConfig {
  apiKey: string
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export class Gemini {
  private readonly apiKey: string

  constructor(config: GeminiConfig) {
    if (config.apiKey.startsWith('VITE_')) {
      // Le préfixe trahit une clé copiée depuis un fichier de client. Refuser
      // au démarrage vaut mieux que de découvrir la fuite dans un paquet publié.
      throw new GeminiError(
        'GEMINI_API_KEY porte le prefixe VITE_ : cette cle a ete prevue pour un '
          + 'client et ne doit pas servir cote serveur.',
        500,
      )
    }
    this.apiKey = config.apiKey
  }

  static isConfigured(config: Partial<GeminiConfig>): config is GeminiConfig {
    return Boolean(config.apiKey && config.apiKey.trim().length > 20)
  }

  /**
   * Un appel de génération, avec reprises sur les refus passagers.
   *
   * Google renvoie des `503 high demand` qui durent quelques secondes. Sans
   * reprise, un professeur perdrait son résumé au moment précis où il en a
   * besoin — pendant la pause de cinq minutes.
   *
   * Les autres codes ne sont **pas** réessayés : un 400 est une invite mal
   * formée et un 429 un plafond atteint. Insister ne ferait qu'ajouter du
   * retard à une erreur certaine.
   */
  private async generate(
    model: string,
    prompt: string | GeminiTurn[],
    options: {
      maxOutputTokens?: number
      temperature?: number
      /**
       * Le délai de l'appel, en millisecondes (28/12). Celui du catalogue
       * (20 s) va à une conversation ; un cours entier ou un labo en prend
       * plus d'une minute, et 20 s le coupaient avant la fin. Un appel long
       * n'est pas relancé après un dépassement : l'attente doublerait.
       */
      delaiMs?: number
      /** Consignes système, versionnées par l'appelant. */
      system?: string
      /**
       * Le schéma que la réponse doit respecter.
       *
       * --- Pourquoi ça change tout pour la construction d'un cours ------
       *
       * Sans lui, le modèle rend de la prose, et il faut l'analyser : une
       * expression régulière sur « Chapitre 1 : », un découpage sur les
       * sauts de ligne. Ça marche neuf fois sur dix, et la dixième produit
       * un cours à deux chapitres au lieu de six — **sans erreur**, parce
       * que l'analyse a trouvé ce qu'elle cherchait, juste moins.
       *
       * Avec lui, l'API garantit la forme. Ce qui sort est du JSON valide
       * répondant au schéma, ou c'est une erreur — et une erreur se voit.
       *
       * La forme vit dans `shared/cours-ia/schema.json`, parce que le
       * téléphone et la base ont besoin de la même.
       */
      responseSchema?: Record<string, unknown>
    } = {},
  ): Promise<GeminiUsage> {
    const corps = {
      contents:
        typeof prompt === 'string'
          ? [{ role: 'user', parts: [{ text: prompt }] }]
          : prompt.map((tour) => ({
              // Google nomme `model` ce que nous nommons `MODEL`, et `user`
              // ce que nous nommons `USER`. La traduction se fait ici, une
              // fois : les tables et le reste du code gardent nos noms.
              role: tour.role === 'MODEL' ? 'model' : 'user',
              /*
               * L'image **avant** le texte.
               *
               * C'est l'ordre que Google recommande pour une question qui
               * porte sur une image : le modèle lit la piece, puis la
               * consigne. Dans l'autre sens, il commence a repondre avant
               * d'avoir regarde.
               */
              parts: tour.attachment
                ? [
                    {
                      inline_data: {
                        mime_type: tour.attachment.mimeType,
                        data: tour.attachment.data,
                      },
                    },
                    { text: tour.body },
                  ]
                : [{ text: tour.body }],
            })),
      ...(options.system
        ? { systemInstruction: { parts: [{ text: options.system }] } }
        : {}),
      generationConfig: {
        // Court par construction : un résumé qu'on lit pendant une pause de
        // cinq minutes ne fait pas trois paragraphes.
        maxOutputTokens: options.maxOutputTokens ?? 320,
        // Bas : on résume des chiffres, on n'écrit pas un poème. Une
        // température haute inventerait des nuances que les données ne portent
        // pas.
        temperature: options.temperature ?? 0.2,
        // La sortie structurée, quand l'appelant en demande une. Les deux
        // champs vont ensemble : le type MIME sans le schéma rend du JSON de
        // forme libre, ce qui ne garantit rien de plus que de la prose.
        ...(options.responseSchema
          ? {
              responseMimeType: 'application/json',
              responseSchema: options.responseSchema,
            }
          : {}),
      },
    }

    const delai = options.delaiMs ?? (Number(catalogue.timeoutMs) || 20000)
    const essais = delai > 60_000 ? 1 : Number(catalogue.retries) || 3
    for (let essai = 1; ; essai += 1) {
      let reponse: Response
      try {
        reponse = await fetch(`${API}/models/${model}:generateContent`, {
          method: 'POST',
          headers: {
            'x-goog-api-key': this.apiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(corps),
          signal: AbortSignal.timeout(delai),
        })
      } catch (cause) {
        if (essai >= essais) {
          throw new GeminiError(
            `Gemini injoignable : ${cause instanceof Error ? cause.message : cause}`,
            503,
          )
        }
        await sleep(essai * 1000)
        continue
      }

      if (reponse.status === 503 && essai < essais) {
        await sleep(essai * 1000)
        continue
      }

      const donnees = (await reponse.json().catch(() => ({}))) as Record<
        string,
        unknown
      >

      if (!reponse.ok) {
        const erreur = donnees.error as Record<string, unknown> | undefined
        // Le message de Google, jamais la clé : elle n'apparaît pas dans les
        // réponses, et ce commentaire est là pour qu'on ne l'y ajoute pas en
        // journalisant l'en-tête.
        throw new GeminiError(
          (erreur?.message as string) ?? `Gemini a refuse (${reponse.status}).`,
          reponse.status,
        )
      }

      const candidats = donnees.candidates
      const premier = Array.isArray(candidats) ? candidats[0] : undefined
      const contenu = (premier as Record<string, unknown> | undefined)?.content
      const parties = (contenu as Record<string, unknown> | undefined)?.parts
      const texte = Array.isArray(parties)
        ? parties
            .map((p) => (p as Record<string, unknown>).text)
            .filter((t): t is string => typeof t === 'string')
            .join('')
        : ''

      if (texte.trim() === '') {
        // Un refus de sécurité arrive ici : la réponse est valide, mais vide,
        // et `finishReason` dit « SAFETY ». Le distinguer d'une panne change
        // ce qu'on affiche — « reformulez » plutôt que « réessayez ».
        const raison = (premier as Record<string, unknown> | undefined)
          ?.finishReason
        if (raison === 'SAFETY' || raison === 'PROHIBITED_CONTENT') {
          throw new GeminiError(
            'Cette question n’a pas pu être traitée. Reformulez-la, ou '
              + 'posez-la autrement.',
            422,
          )
        }
        throw new GeminiError('Gemini a repondu sans texte.')
      }

      // Les jetons réellement comptés par Google, et non une estimation : le
      // plafond mensuel ne vaut que s'il additionne la même chose que la
      // facture. Absents sur certaines réponses — zéro alors, et la ligne de
      // journal le dira par un coût nul.
      const compteur = donnees.usageMetadata as
        | Record<string, unknown>
        | undefined
      return {
        text: texte.trim(),
        tokensIn: Number(compteur?.promptTokenCount) || 0,
        tokensOut: Number(compteur?.candidatesTokenCount) || 0,
        model,
      }
    }
  }

  /**
   * Un tour de conversation avec l'assistant.
   *
   * --- Ce qui part chez Google, et ce qui n'en part pas -------------------
   *
   * Le module pose depuis le premier jour qu'aucune donnée personnelle ne le
   * traverse. Un assistant de devoirs met cette règle à l'épreuve, puisque la
   * question de l'élève part forcément. Ce qui reste tenu, et que l'appelant
   * doit tenir avec lui :
   *
   *   * l'historique envoyé ne contient que des questions et des réponses —
   *     ni prénom, ni identifiant de compte, ni ville, ni nom d'école ;
   *   * les consignes système décrivent un rôle, pas une personne.
   *
   * Google ne peut donc pas relier deux conversations au même enfant.
   *
   * --- Pourquoi l'historique complet et non le dernier message -----------
   *
   * « Et pour la question 3 ? » ne veut rien dire seul. Le modèle n'a pas de
   * mémoire entre deux appels : c'est nous qui la lui rendons, et c'est aussi
   * pour cela que l'historique est **borné** par l'appelant — vingt tours de
   * parole feraient grossir l'entrée, donc la facture, sans améliorer la
   * réponse.
   */
  async converse(input: {
    history: GeminiTurn[]
    system: string
    maxOutputTokens?: number
  }): Promise<GeminiUsage> {
    if (input.history.length === 0) {
      throw new GeminiError('Aucune question a poser.', 400)
    }
    return this.generate(MODELS.chat, input.history, {
      system: input.system,
      // Assez pour une explication en trois paragraphes avec un exemple
      // chiffré. Au-delà, le modèle reformule ce qu'il vient de dire.
      maxOutputTokens: input.maxOutputTokens ?? 900,
      // Plus haut que pour un résumé de chiffres : une explication a besoin
      // de reformuler, de choisir un exemple. Trop bas, elle récite.
      temperature: 0.6,
    })
  }

  /**
   * Le plan d'un cours, avant de l'écrire.
   *
   * --- Pourquoi deux appels et non un seul -----------------------------
   *
   * Parce que le professeur doit pouvoir **refuser le plan** avant qu'on
   * paie le cours. Un plan coûte quelques centimes ; un cours de six
   * chapitres coûte cinquante fois plus. Construire d'un trait obligerait à
   * jeter le tout quand le plan ne va pas — et un professeur qui a payé
   * d'attente un cours hors sujet ne réessaie pas.
   *
   * C'est aussi ce que faisait le générateur local, et c'était juste.
   *
   * --- Le modèle : `build`, et non `chat` ------------------------------
   *
   * `shared/ai/models.json` déclare un modèle `build` — « la qualité
   * prime » — **que rien n'utilisait**. Il était déclaré et mort. Un plan de
   * cours mal structuré gâche les six appels qui suivent, donc c'est
   * l'endroit où payer plus cher se rentabilise.
   */
  async courseOutline(input: {
    brief: string
    schema: Record<string, unknown>
    maxOutputTokens?: number
  }): Promise<GeminiUsage> {
    return this.generate(MODELS.build, input.brief, {
      system: CONSIGNES_PLAN,
      responseSchema: input.schema,
      // Un plan, c'est un titre, une audience et six résumés de deux
      // phrases. Au-delà, le modèle écrit le cours dans le plan.
      maxOutputTokens: input.maxOutputTokens ?? 1200,
      delaiMs: 60_000,
      // Bas : un plan ne doit pas surprendre. C'est la structure qui compte,
      // et une température haute invente des chapitres hors programme.
      temperature: 0.3,
    })
  }

  /**
   * Le cours, à partir d'un plan accepté.
   *
   * --- La taille de sortie, et pourquoi elle est la vraie contrainte ----
   *
   * Un cours de six chapitres rédigés fait facilement huit mille jetons de
   * sortie. C'est le poste de dépense le plus lourd du produit — plusieurs
   * centaines de fois un message de chat.
   *
   * D'où le plafond passé par l'appelant, calculé sur le nombre de chapitres
   * demandés : un cours qui dépasse se fait **tronquer par l'API**, et un
   * cours tronqué est un cours payé qu'on jette. Mieux vaut un plafond
   * généreux et un refus net qu'un fichier Word qui s'arrête au milieu d'une
   * phrase.
   */
  async courseBuild(input: {
    prompt: string
    schema: Record<string, unknown>
    maxOutputTokens: number
  }): Promise<GeminiUsage> {
    return this.generate(MODELS.build, input.prompt, {
      system: CONSIGNES_COURS,
      responseSchema: input.schema,
      maxOutputTokens: input.maxOutputTokens,
      delaiMs: 150_000,
      // Un peu plus haut que le plan : rédiger demande de choisir un exemple,
      // une formulation. Trop bas, le cours récite une définition de manuel.
      temperature: 0.5,
    })
  }

  /**
   * Le brouillon d'un examen blanc (20/12) : des questions à choix, avec la
   * bonne réponse. Un BROUILLON : le professeur relit, corrige et publie.
   * Jamais présenté comme un sujet officiel.
   */
  async examDraft(input: {
    prompt: string
    schema: Record<string, unknown>
  }): Promise<GeminiUsage> {
    return this.generate(MODELS.build, input.prompt, {
      system: CONSIGNES_EXAMEN,
      responseSchema: input.schema,
      maxOutputTokens: 4000,
      delaiMs: 60_000,
      // Bas : une question d'examen doit avoir une seule bonne réponse, pas
      // une formulation inventive qui en rendrait deux défendables.
      temperature: 0.3,
    })
  }

  /**
   * Les fiches d'un cours (21/12) : carte mentale, fiches, QCM et résumé,
   * tirés d'une photo, d'un PDF ou d'un texte collé par l'élève.
   *
   * Le modèle « build » : il lit un document entier, et une erreur dans un
   * QCM de révision coûte plus cher qu'une seconde d'attente.
   */
  async fichesDuCours(input: {
    texte?: string
    piece?: { mimeType: string; data: string }
    schema: Record<string, unknown>
  }): Promise<GeminiUsage> {
    const consigne = input.texte
      ? `Voici le cours de l'élève :\n\n${input.texte}`
      : 'Le cours de l’élève est dans la pièce jointe.'
    return this.generate(
      MODELS.build,
      [{ role: 'USER', body: consigne, ...(input.piece ? { attachment: input.piece } : {}) }],
      {
        system: CONSIGNES_FICHES,
        responseSchema: input.schema,
        maxOutputTokens: 6000,
        temperature: 0.2,
      },
    )
  }

  /**
   * Le script d'un cours vidéo, pour le Studio IA (28/12) : les scènes, ce
   * que dit le professeur et ce que montre l'écran. Un texte à dire, que le
   * professeur adapte ; jamais une vidéo produite à sa place.
   */
  async scriptVideo(input: {
    prompt: string
    schema: Record<string, unknown>
  }): Promise<GeminiUsage> {
    return this.generate(MODELS.build, input.prompt, {
      system: CONSIGNES_SCRIPT,
      responseSchema: input.schema,
      maxOutputTokens: 3500,
      delaiMs: 60_000,
      temperature: 0.6,
    })
  }

  /**
   * Le brouillon d'un quiz, pour le Studio IA (28/12). Comme l'examen blanc,
   * un BROUILLON que le professeur relit ; mais pour toute matière, et pour
   * des apprenants adultes autant que pour des élèves.
   */
  async quizDraft(input: {
    prompt: string
    schema: Record<string, unknown>
  }): Promise<GeminiUsage> {
    return this.generate(MODELS.build, input.prompt, {
      system: CONSIGNES_QUIZ,
      responseSchema: input.schema,
      maxOutputTokens: 4000,
      delaiMs: 60_000,
      temperature: 0.3,
    })
  }

  /**
   * Les extraits d'une vidéo, pour des clips courts (28/12, lot 3) : le
   * modèle lit la transcription horodatée et choisit trois passages qui se
   * comprennent seuls. Il ne voit pas l'image : seulement les mots.
   */
  async clipsDraft(input: {
    prompt: string
    schema: Record<string, unknown>
  }): Promise<GeminiUsage> {
    return this.generate(MODELS.build, input.prompt, {
      system: CONSIGNES_CLIPS,
      responseSchema: input.schema,
      maxOutputTokens: 1500,
      temperature: 0.4,
      delaiMs: 60_000,
    })
  }

  /**
   * L'animation d'un labo à soi, pour le Studio IA (28/12, lot 3) : un
   * document HTML autonome, sans réseau, que le site n'affiche que dans un
   * cadre isolé, et que l'équipe valide avant qu'un élève le voie.
   */
  async labDraft(input: { prompt: string }): Promise<GeminiUsage> {
    return this.generate(MODELS.build, input.prompt, {
      system: CONSIGNES_LABO,
      maxOutputTokens: 14000,
      delaiMs: 150_000,
      temperature: 0.4,
    })
  }

  /**
   * Résume ce qui n'est pas passé dans un module, pour le professeur.
   *
   * **Entrée sans aucune donnée personnelle** : la matière, le numéro du module
   * et trois décomptes. Rien ne permet d'identifier un élève, donc rien ne
   * fuite — et c'est à cette condition que l'appel est acceptable.
   *
   * **Sortie : une aide, pas une note.** Deux ou trois phrases que le professeur
   * lit pendant la pause de cinq minutes. Elle n'entre dans aucun score, et le
   * schéma le redit (`session_checkpoints.summary`).
   */
  async summariseCheckpoint(input: {
    subject: string
    level: string
    moduleIndex: number
    yes: number
    partly: number
    no: number
    /** Titre du module, s'il en a un. Jamais un nom de personne. */
    topic?: string
  }): Promise<string> {
    const total = input.yes + input.partly + input.no
    if (total === 0) {
      // Pas d'appel du tout : il n'y a rien à résumer, et une invite sur zéro
      // réponse produirait une phrase inventée.
      throw new GeminiError('Aucune reponse a resumer.', 400)
    }

    const invite = [
      'Tu aides un professeur guinéen pendant une pause de 5 minutes, au milieu',
      "d'un cours en direct de 90 minutes avec 15 élèves au maximum.",
      '',
      `Matière : ${input.subject}. Classe : ${input.level}.`,
      `Module ${input.moduleIndex + 1} sur 4${input.topic ? ` — ${input.topic}` : ''}.`,
      '',
      'Les élèves viennent de répondre à « est-ce passé ? » :',
      `- ${input.yes} ont compris`,
      `- ${input.partly} pas assez`,
      `- ${input.no} n'ont pas compris`,
      '',
      'Écris en français, 2 à 3 phrases maximum, à la deuxième personne.',
      'Dis ce que ces chiffres impliquent concrètement pour les 5 minutes qui',
      'viennent : reprendre, avancer, ou poser une question de vérification.',
      "Sois direct, sans formule de politesse et sans répéter les chiffres tels",
      'quels.',
      "N'invente aucune information sur un élève en particulier : tu ne sais rien",
      "d'eux, et tu ne dois rien supposer.",
    ].join('\n')

    return (await this.generate(MODELS.chat, invite)).text
  }
}

/*
 * === Les consignes système de la construction de cours ==================
 *
 * Versionnées ici, en dur, et **courtes** — moins de 1 500 jetons, comme le
 * demande le §5 de la feuille de route. Une consigne longue se fait obéir de
 * moins en moins à mesure qu'elle s'allonge, et celle-ci doit tenir sur six
 * appels d'affilée.
 *
 * Elles sont en français parce que le cours est en français : demander en
 * anglais d'écrire en français fait traduire, et une traduction se reconnaît.
 */

/** Pour le plan : la structure, et rien d'autre. */
const CONSIGNES_PLAN = `Tu prepares le PLAN d'un cours pour un enseignant guineen.

Regles :
- Le programme guineen, pas un programme generique. Les classes vont de la
  1ere annee du primaire a la terminale, puis le superieur.
- Un chapitre = une seance ou deux. Pas un chapitre par notion.
- Le resume d'un chapitre dit ce qu'il COUVRE, pas son plan interne.
- N'invente pas de prerequis qui n'existent pas dans le programme du niveau
  demande.
- Si la demande est hors programme pour ce niveau, propose le plan le plus
  proche qui y est, sans commentaire.

Tu rends uniquement le JSON demande.`

/** Pour l'examen blanc : des questions justes, une seule bonne réponse. */
const CONSIGNES_FICHES = `Tu prepares des fiches de revision pour un eleve guineen, a partir de SON cours.

Regles :
- N'utilise QUE ce qui est dans le cours fourni. N'ajoute aucune notion qui
  n'y est pas, aucune date, aucun chiffre invente.
- Si le document n'est pas un cours lisible (photo floue, page blanche,
  autre chose qu'un cours), reponds lisible = false et laisse le reste court.
- En francais correct, phrases courtes, sans tutoyer ni vouvoyer : des
  phrases de manuel.
- titre : le sujet du cours, en quelques mots. matiere : la matiere.
- resume : cinq a huit phrases, l'essentiel du cours, dans l'ordre du cours.
- carte : la notion centrale en trois mots au plus, puis trois a six
  branches ; chaque branche a un titre de trois mots au plus et deux a quatre
  idees courtes.
- fiches : six a dix fiches. recto : une question ou une notion. verso : la
  reponse en une ou deux phrases.
- qcm : cinq a huit questions, quatre reponses chacune, UNE SEULE juste,
  les autres plausibles ; juste est l'indice de la bonne reponse (0 a 3) ;
  explication : une phrase qui dit pourquoi.
- Verifie chaque calcul et chaque formule avant de l'ecrire.
`

const CONSIGNES_EXAMEN = `Tu prepares le BROUILLON d'un examen blanc pour un professeur guineen.

Regles :
- Le programme guineen du niveau demande : BEPC en 10e annee, BAC en
  terminale. Rien hors programme.
- Des questions a choix : quatre reponses, UNE SEULE juste, les trois autres
  plausibles. Une question dont deux reponses se defendent est fausse.
- Des questions courtes, lisibles sur un telephone. Pas de tableau, pas de
  figure : l'ecran n'en affiche pas.
- Verifie chaque calcul avant de l'ecrire.
- N'ecris jamais que le sujet vient d'un examen officiel ou d'une annee
  donnee.

Tu rends uniquement le JSON demande.`

/** Pour le script d'un cours vidéo (Studio IA, 28/12). */
const CONSIGNES_SCRIPT = `Tu ecris le script d'une video pour un professeur ou un formateur guineen.

Regles :
- Il parle face camera, ou au-dessus de son ecran. Des phrases courtes, a dire
  a voix haute, en francais simple, en vouvoyant ceux qui regardent.
- L'accroche dit en une phrase ce que la personne saura faire a la fin.
- Chaque scene : un titre court, sa duree en secondes, ce que dit le
  professeur (voix), et ce que montre l'ecran (ecran) : un tableau, un
  schema a dessiner, un exemple ecrit.
- Les durees additionnees tombent sur la duree demandee, a dix secondes pres.
- Les exemples sont guineens quand c'est possible : francs guineens, villes du
  pays, situations locales.
- N'invente ni chiffre officiel, ni date, ni citation.
- AUCUN Markdown.

Tu rends uniquement le JSON demande.`

/** Pour les clips courts du Studio IA (28/12, lot 3). */
const CONSIGNES_CLIPS = `Tu choisis des extraits courts dans la video d'un professeur guineen, pour les reseaux sociaux.

Tu recois sa transcription, ligne par ligne, chaque ligne avec son debut en secondes.

Regles :
- Trois extraits, de 20 a 60 secondes chacun, qui ne se chevauchent pas.
- Chacun se comprend seul : une idee complete, une astuce, un exemple, une erreur a eviter. Il commence au debut d'une phrase et finit a la fin d'une phrase.
- debut et fin en secondes, pris dans les temps de la transcription.
- titre : six mots au plus, qui donnent envie de regarder.
- legende : une ou deux phrases pour accompagner le clip, en vouvoyant, sans dieses ni emoji.
- N'invente rien qui ne soit pas dit dans la transcription.

Tu rends uniquement le JSON demande.`

/** Pour le labo a soi du Studio IA (28/12, lot 3). */
const CONSIGNES_LABO = `Tu ecris un labo interactif pour un professeur ou un formateur guineen : une petite experience qu'un eleve regle et observe sur son telephone.

Tu rends UN SEUL document HTML complet, et rien d'autre : pas de texte avant, pas de bloc de code, pas de Markdown.

Regles techniques, sans exception :
- Tout est dans le fichier : le CSS dans une balise style, le JavaScript dans une balise script, les dessins en SVG ou en canvas.
- AUCUNE ressource exterieure : pas de lien, pas d'image distante, pas de police, pas de bibliotheque, pas d'appel reseau (ni fetch, ni XMLHttpRequest, ni WebSocket).
- Pas de stockage : ni localStorage, ni cookie.
- Lisible sur un telephone de 360 pixels de large : une colonne, des curseurs ou des boutons d'au moins 44 pixels de haut, du texte d'au moins 15 pixels.
- Couleurs sobres : fond blanc, texte sombre, une couleur d'accent #3A2FC9.

Ce que contient le labo :
- En haut : le titre, puis la notion en deux phrases.
- Les reglages que l'eleve change (curseurs ou boutons), chacun avec son nom, sa valeur et son unite.
- Le dessin ou la courbe qui suit les reglages en direct.
- La valeur mesuree, dite en mots avant sa formule : « L'intensite I = U / R vaut 50 mA ».
- En bas : les defis du professeur, chacun coche automatiquement quand l'eleve l'a reussi.
- En francais correct, en vouvoyant l'eleve. Verifie chaque calcul.`

/** Pour le quiz du Studio IA (28/12) : toute matiere, tout public. */
const CONSIGNES_QUIZ = `Tu prepares le BROUILLON d'un quiz pour un professeur ou un formateur guineen.

Regles :
- Le sujet, le public et le nombre de questions sont dans la demande.
- QCM : quatre reponses, UNE SEULE juste, les trois autres plausibles.
- Vrai ou faux : exactement deux reponses, « Vrai » puis « Faux ».
- Une question dont deux reponses se defendent est fausse : reecris-la.
- Des questions courtes, lisibles sur un telephone. Pas de tableau, pas de
  figure.
- Verifie chaque calcul avant de l'ecrire.
- N'ecris jamais que le sujet vient d'un examen officiel.

Tu rends uniquement le JSON demande.`

/** Pour le cours : le contenu, et ce qui n'y a pas sa place. */
const CONSIGNES_COURS = `Tu rediges un cours pour un enseignant guineen, a partir d'un plan accepte.

Regles de fond :
- Prose suivie, comme un manuel. Pas de liste a puces dans le contenu d'un
  chapitre : ce texte part dans un fichier Word, et des tirets y restent tels
  quels.
- AUCUN Markdown. Ni dieses, ni etoiles, ni accolades. Les formules
  s'ecrivent en texte : « f de x egale x au carre » ou « f(x) = x^2 ».
- Les exemples sont guineens quand c'est possible : des francs guineens, des
  villes du pays, des situations locales. Un exercice sur le prix du metro
  parisien ne sert personne a Kankan.
- Chaque exercice a un corrige REDIGE, pas une reponse seule. Le professeur
  le lit avant de le donner.
- Les definitions sont rattachees au chapitre ou le terme apparait pour la
  premiere fois.

Regles de forme :
- Respecte exactement le nombre de chapitres du plan, et leurs titres.
- Numerote les chapitres a partir de 1, dans l'ordre du plan.
- N'ajoute ni introduction generale ni conclusion : le fichier les met en
  page lui-meme.

Tu rends uniquement le JSON demande.`
