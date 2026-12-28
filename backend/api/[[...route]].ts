import { Hono, type Context } from 'hono'
import { cors } from 'hono/cors'
import { handle } from 'hono/vercel'
import { z } from 'zod'
import { parseOrigins, resolveOrigin } from './_lib/cors'
import { asService, asUser, bearer, isConfigured } from './_lib/db'
import { isAuditable, writeEvent, type AuditRow } from './_lib/audit'
import {
  deciderLot,
  deciderRetrait,
  RETRAITS_OUVERTS,
} from './_lib/operations'
import {
  Djomy,
  DjomyError,
  canTransition,
  purchaseStatusFor,
  toDjomyPhone,
} from './_lib/djomy'
import {
  envoyerCourriel,
  courrielConfigure,
  gabaritCodeDeReinitialisation,
  gabaritConfirmerSecours,
  gabaritSecoursChange,
  gabaritIdentifiants,
  gabaritInvitationSms,
} from './_lib/courriel'
import { envoyerSms, invitationDEleve, lienDeClasse } from './_lib/sms'
import { adresseDuCompte, numeroNational } from './_lib/numero'
import schemaCours from '../../shared/cours-ia/schema.json' with { type: 'json' }
import { Gemini, GeminiError, MODELS, coutUsd } from './_lib/gemini'
import { LiveKit, LiveKitError, sessionFromRoom, type LiveKitEvent } from './_lib/livekit'
import { aQuiLaReprendre, droitsDeLEleve, placeDeLIdentite } from './_lib/parole'
import { essaiDuDepot } from './_lib/controle-stockage'
import { ecoleQuiCouvre } from './_lib/seance-comprise'
import { tarifsParProfesseur } from './_lib/tarif-carte'
import { colonnesDesPreferences } from './_lib/preferences-professeur'
import { compterDemandes, notificationDeDemande, quoiValide } from './_lib/demandes'
import {
  POINTS_PAR_BONNE_REPONSE,
  rangsDuJour,
  referenceDesPoints,
} from './_lib/questions-du-jour'
import {
  defiConnu,
  defiDeLaReference,
  LABO,
  PLAFOND_PAR_JOUR,
  POINTS_PAR_DEFI,
  referenceDuDefi,
} from './_lib/labo'
import {
  COLONNE_DU_GROUPE,
  confiance,
  estUnGroupe,
  messageDeRefus,
  messageDeRetrait,
  messageDeVerification,
  MOTIF_MIN,
  motifRecevable,
  PIECES_D_IDENTITE,
  PIECES_DU_DIPLOME,
  PIECES_DU_GROUPE,
  type Confiance,
  type Piece,
} from './_lib/dossiers'
import {
  clesDesPieces,
  estUnRoleCreable,
  motifRecevable as motifDeCompteRecevable,
  MOTIF_MIN as MOTIF_DE_COMPTE_MIN,
  nomPropre,
  numeroRecevable,
  porteDeLArgent,
  refusDeModification,
  refusDeSuppression,
  SANS_ATTACHES,
  typeDEtablissement,
  type Attaches,
} from './_lib/comptes'
import {
  decisionPossible,
  estUnRetrait,
  etatDemande,
  inscriptionsParSemaine,
  messagePourLEcole,
  motifRecevable as motifDEcoleRecevable,
  MOTIF_MIN as MOTIF_D_ECOLE_MIN,
} from './_lib/equipe'
import {
  FICHES_PAR_JOUR,
  lireLesFiches,
  PIECES_DE_COURS,
  SCHEMA_FICHES,
} from './_lib/fiches'
import {
  QUESTION_DU_JOUR,
  ajouterSemaines,
  badgesDe,
  calculerSerie,
  compterActivites,
  lundiDe,
  objectifDeLaSemaine,
} from './_lib/progression'
import {
  EXAMENS,
  NIVEAU_DE_L_EXAMEN,
  dansLeTemps,
  dureeValide,
  examenDuNiveau,
  mention,
  noteSur20,
  secondesRestantes,
  type Examen,
} from './_lib/examens'
import {
  jetonNeuf,
  jetonValide,
  lignesDuRapport,
  periodeEnMots,
  texteWhatsApp,
  type Rapport,
} from './_lib/rapport'
import {
  heureDesRelances,
  heureDuRapport,
  notificationDuRapport,
  relanceDuJour,
} from './_lib/relances'
import {
  ELEVES_PAR_ECOLE,
  RELAIS,
  TOUR_DE_GUINEE,
  aConakry,
  cleDeVille,
  equipeDeLEcole,
  dansLaSemaine,
  equipeDe,
  equipeDeVille,
  fenetreDInscription,
  relaisComplet,
  resultatsDEpreuve,
  semaineDeLaSaison,
  tableauDesMedailles,
  villeDuTour,
  type Equipe,
  type ResultatDEquipe,
} from './_lib/olympiades'
import {
  coordonneesVisibles,
  etapeApres,
  fraisDeReussite,
  masquerCoordonnees,
  texteDuContrat,
  type Etape,
} from './_lib/recrutement'
import { R2 } from './_lib/r2'
import {
  debutDePeriode,
  estLEssai,
  formuleEffective,
  FORMULES,
  jourDe,
  lectureDuCours,
  joursDEssaiRestants,
  JOURS_ESSAI,
  relanceDue,
  ECOLE_PERIODES,
  PRIX_COURS_VIDEO,
  PRIX_SEANCE_DIRECT,
  TARIF_ECOLE_PAR_ELEVE,
  verdict,
  type Ressource,
} from './_lib/formules'
import { fenetreDe } from './_lib/tableau-ecole'
import {
  MINUTES_DU_CODE,
  adresseLisible,
  adresseMasquee,
  motDePasseRequis,
  rappelDu,
} from './_lib/secours'
import {
  nombreDeParties,
  partieValable,
  POIDS_MAXIMAL,
  TAILLE_DUNE_PARTIE,
} from './_lib/envoi'
import {
  langueOuverte,
  nombreDeSousTitres,
  vttValable,
} from './_lib/sous-titres'
import { peutTelecharger } from './_lib/telechargement'
import { montantRecu } from './_lib/paiement-recu'
import {
  FORMES,
  formeDe,
  quizServi,
  refusDeLaSaisie,
} from './_lib/quiz-formes'
import { CloudflareStream } from './_lib/stream'
import {
  closingEntries,
  leaderboardFor,
  shopProgress,
  testForWeek,
  weekWindow,
} from './_lib/points'
import { MINUTES_AVANT, rappelsAEnvoyer } from './_lib/rappels'
import { cumul, moyenneSur20, type NoteChiffree } from './_lib/moyenne'
import {
  ecrireCurseur,
  filtreApres,
  lireCurseur,
} from './_lib/vitrine-ordre'
import {
  // `slotById` est partie le 26/10 : la validation d'un creneau passe
  // desormais par `creneauPossible`, qui gere la forme composee
  // « jour:plage ». Elle reste exportee pour `scheduling.ts` lui-meme.
  lireInstant,
  occurrencesFor,
  // `creneauPossible` est remplacee ici le 28/10 par `refusDuCreneau`, qui
  // repond la meme chose **et** dit pourquoi. Un cours refuse sans motif
  // lisible envoie chercher une faute de frappe la ou il y a une date
  // passee.
  refusDuCreneau,
  SESSION_MINUTES,
  SLOTS,
} from './_lib/scheduling'
import {
  planWrite,
  type SyncPushItem,
  type SyncPushResult,
} from './_lib/sync'
import type { PlafondEnv } from './_lib/ratelimit'
import { hitPartage, identify, ruleFor } from './_lib/ratelimit'
import {
  canSetEnrolmentStatus,
  completionRate,
  currentSchoolYear,
  pairKey,
  scoreMatch,
  scoreTest,
  trustScore,
  type Candidate,
  type EnrolmentActor,
  type EnrolmentStatus,
  type Requirement,
} from './_lib/domain'

export const config = { runtime: 'nodejs' }

/**
 * API REST versionnee (§47).
 *
 * Un seul service pour les deux clients : l'application Flutter et le site
 * web consomment exactement les memes routes. Les regles metier
 * (compatibilite, correction, confiance) sont evaluees ici et nulle part
 * ailleurs.
 */
const app = new Hono<{ Variables: { userId?: string } }>().basePath('/api/v1')

/** Jeton de l'appelant, transmis a Supabase pour que RLS s'applique. */
const tokenOf = (c: { req: { header: (k: string) => string | undefined } }) =>
  bearer(c.req.header('Authorization'))

/*
 * CORS — liste explicite, jamais `*`.
 *
 * Le site web est servi par la meme origine et n'a besoin de rien. CORS
 * n'existe ici que pour l'application mobile (pas d'en-tete Origin sur un
 * client natif) et les outils de test. `ALLOWED_ORIGINS` accepte une liste
 * separee par des virgules ; hors production, localhost est ajoute d'office.
 */
const corsPolicy = {
  allowed: parseOrigins(process.env.ALLOWED_ORIGINS),
  isProduction: process.env.NODE_ENV === 'production',
}

app.use(
  '*',
  cors({
    // La regle vit dans `_lib/cors.ts`, pure et eprouvee cas par cas : une
    // politique d'acces qu'on ne peut pas tester est une politique qu'on relit
    // en esperant.
    origin: (origin) => resolveOrigin(origin, corsPolicy),
    allowHeaders: ['Authorization', 'Content-Type'],
    credentials: true,
    maxAge: 600,
  }),
)

/*
 * Limitation de debit (§5). Placee avant tout le reste : une requete refusee
 * ne doit pas atteindre la base.
 *
 * `/auth` passe par un compteur **partage** entre les instances : c'est la
 * seule famille ou une tentative coute un SMS facture. Les autres comptent
 * dans la memoire de l'instance — voir _lib/ratelimit.ts pour ce que cela
 * garantit et ce que cela ne garantit pas.
 */
app.use('*', async (c, next) => {
  const path = c.req.path.replace('/api/v1', '') || '/'
  if (path === '/health') return next()

  const verdict = await hitPartage(
    c.env as PlafondEnv | undefined,
    identify(tokenOf(c), c.req.raw.headers),
    ruleFor(c.req.method, path),
  )

  c.header('X-RateLimit-Limit', String(verdict.limit))
  c.header('X-RateLimit-Remaining', String(verdict.remaining))
  c.header('X-RateLimit-Reset', String(verdict.resetAt))

  if (!verdict.allowed) {
    c.header('Retry-After', String(verdict.retryAfter))
    return c.json(
      { error: `Trop de requêtes. Réessayez dans ${verdict.retryAfter} seconde(s).` },
      429,
    )
  }
  return next()
})

/*
 * Qui appelle.
 *
 * --- Pourquoi ce bloc a manque ------------------------------------------
 *
 * `c.get('userId')` etait lu par sept routes — le jeton d'entree dans une
 * salle, l'achat d'un cours, l'inscription a une seance — et **n'etait pose
 * nulle part**. Toutes repondaient donc « Connectez-vous. » a un appelant
 * parfaitement authentifie. Le defaut ne se voyait pas : les tests du depot
 * lisent le source, et un deploiement sans Supabase configure echoue de la meme
 * facon pour une autre raison.
 *
 * --- Pourquoi une verification reelle et non la lecture du jeton ---------
 *
 * Le `sub` d'un JWT se lit sans cle, en trois lignes. Ce serait suffisant si
 * `userId` ne servait qu'a choisir un affichage — mais il sert a decider, et les
 * routes qui s'en servent passent ensuite par `asService()`, qui contourne RLS.
 * Un identifiant recopie d'un jeton non verifie donnerait a quiconque la salle,
 * les achats et les inscriptions de n'importe qui.
 *
 * On paie donc un aller-retour vers Supabase par requete authentifiee. Il est
 * entre deux serveurs, pas entre le telephone et nous : ce n'est pas la latence
 * que l'usager ressent.
 *
 * Un jeton absent ou invalide ne fait pas echouer la requete : les listes
 * publiques doivent rester lisibles sans compte, et c'est chaque route qui
 * exige un compte quand elle en a besoin.
 */
app.use('*', async (c, next) => {
  const path = c.req.path.replace('/api/v1', '') || '/'

  // Un webhook porte un `Authorization` qui n'est pas un jeton Supabase : celui
  // de LiveKit est signe avec le secret du projet video. Le soumettre a Supabase
  // ferait un appel perdu par evenement — seize par classe qui commence — pour
  // un refus garanti.
  if (path.includes('/webhook')) return next()

  const jeton = tokenOf(c)
  if (!jeton) return next()

  try {
    const { data } = await asUser(jeton).auth.getUser(jeton)
    if (data.user?.id) c.set('userId', data.user.id)
  } catch (cause) {
    // Un jeton expire est le cas courant, pas une anomalie : le client se
    // reconnectera. L'echec reste dans les journaux, l'appelant recoit le refus
    // de la route qu'il visait.
    console.warn('[auth] jeton non verifiable', cause)
  }
  return next()
})

/** Les méthodes qui portent un corps à journaliser : toutes celles qui écrivent. */
const METHODES_AVEC_CORPS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

/*
 * Audit (§5). Le journal observe ce qui s'est passe et ne peut pas empecher
 * une requete d'aboutir : l'ecriture part sans etre attendue.
 */
app.use('*', async (c, next) => {
  const startedAt = Date.now()
  // Le corps est lu ici parce qu'il n'est plus lisible apres le handler.
  // Toute méthode qui écrit (24/12) : `PUT /supervision/comptes/:id` change le
  // numéro d'un compte avec un motif, et ni l'un ni l'autre n'arrivait au
  // journal, qui ne lisait que POST et PATCH.
  const payload = METHODES_AVEC_CORPS.has(c.req.method)
    ? await c.req.raw.clone().json().catch(() => undefined)
    : undefined

  await next()

  const path = c.req.path.replace('/api/v1', '') || '/'
  if (!isAuditable(c.req.method, path)) return

  const ecriture = writeEvent(
    async (row: AuditRow) => {
      const { error } = await asService().from('audit_events').insert(row)
      if (error) throw error
    },
    {
      method: c.req.method,
      path,
      status: c.res.status,
      userId: c.get('userId'),
      ip: c.req.header('x-forwarded-for')?.split(',')[0]?.trim(),
      userAgent: c.req.header('user-agent'),
      durationMs: Date.now() - startedAt,
      payload,
    },
  )
  /*
   * `waitUntil` (24/12) : sur Workers, une promesse que personne n'attend
   * peut être coupée dès que la réponse est rendue. La requête n'attend
   * toujours pas le journal, mais le journal est tenu jusqu'au bout. Hors de
   * Workers (les épreuves), il n'y a pas de contexte : on laisse partir.
   */
  try {
    c.executionCtx.waitUntil(ecriture)
  } catch {
    void ecriture
  }
})

app.onError((error, c) => {
  // Le detail technique reste dans les journaux ; l'utilisateur recoit une
  // phrase utile, jamais une trace.
  // L'etat de configuration du serveur est une information interne : il
  // reste dans les journaux, l'utilisateur recoit une phrase utile.
  console.error('[api]', c.req.method, c.req.path, error)
  return c.json(
    {
      error:
        'Le serveur n’a pas pu traiter la demande. Réessayez dans un instant.',
    },
    500,
  )
})

app.get('/health', (c) =>
  c.json({
    status: 'ok',
    database: isConfigured ? 'configured' : 'missing',
    // Quelle caisse ce deploiement utilise. Lire « sandbox » sur la production,
    // ou l'inverse, est le defaut le plus couteux de cette integration : il ne
    // se voit nulle part ailleurs, et on ne le decouvre qu'en cherchant
    // l'argent.
    payments: djomy
      ? { configured: true, environment: djomy.environment }
      : { configured: false },
    // Ce qu'un deploiement sait faire, en une lecture. Decouvrir qu'une salle
    // ne s'ouvre pas au moment du premier cours coute une classe entiere.
    live: livekit ? { configured: true } : { configured: false },
    video: video
      ? { configured: true, provider: 'cloudflare-stream', signedUrls: true }
      : { configured: false },
    // L'enregistrement demande les trois a la fois : la salle, le depot, l'hote
    // video. Un seul manquant et la rediffusion n'existe pas — autant le lire
    // ici que le decouvrir une semaine plus tard, quand un eleve la reclame.
    recording: {
      // Les trois a la fois : la salle, le depot R2, l'hote video. Un seul
      // manquant et la rediffusion n'existe pas.
      configured: Boolean(livekit && recordings && video),
      storage: recordings ? 'configured' : 'missing',
    },
    // Les points de controle marchent sans Gemini ; seul le resume manque. Le
    // lire ici evite de chercher pourquoi la phrase n'arrive pas pendant un
    // cours.
    aiSummary: gemini ? 'configured' : 'missing',
  }),
)

/*
 * --- « Ce numéro a-t-il déjà un compte ? » (28/10) --------------------
 *
 * Le refus existait, mais **à la fin**. `messageInscription` traduit le
 * « already registered » de Supabase en « Ce numéro a déjà un compte » — et
 * pour l'entendre il fallait traverser treize écrans, choisir ses matières,
 * ses créneaux, déposer son diplôme, puis apprendre qu'on avait un compte
 * depuis le début. Cette route permet de le dire à la première page.
 *
 * --- C'est un oracle, et on ne peut pas le supprimer ------------------
 *
 * Répondre à cette question, c'est par construction permettre d'énumérer les
 * comptes : les numéros guinéens tiennent en neuf chiffres dont les deux
 * premiers sont contraints par l'opérateur. L'espace est petit.
 *
 * On ne peut pas retirer l'oracle sans retirer la fonctionnalité. Trois
 * décisions l'encadrent, et ce sont les seules protections honnêtes :
 *
 *   1. **le client ne lit jamais `profiles`** — il n'en a pas le droit, RLS
 *      s'y oppose. C'est le Worker qui regarde, avec la clé de service ;
 *   2. **la réponse est un booléen**, et rien d'autre. Pas de prénom, pas de
 *      róle, pas de date : savoir qu'un numéro est pris ne doit rien
 *      apprendre sur la personne ;
 *   3. **le débit est limité** par appelant. Un balayage demanderait des
 *      années au lieu d'un après-midi. Ce n'est pas une barrière absolue,
 *      c'est la différence entre « faisable » et « pas la peine ».
 *
 * --- L'empreinte, et pas l'adresse -----------------------------------
 *
 * Un HMAC tronqué de l'adresse de l'appelant. Le Worker reconnaît toujours
 * deux demandes du même appelant ; la base ne contient jamais d'adresse IP.
 * Un simple SHA-256 ne suffirait pas — les quatre milliards d'adresses IPv4
 * se précalculent en quelques minutes.
 */
const VERIF_FENETRE_SECONDES = 60
const VERIF_PAR_FENETRE = 12

/** L'appelant, tel que Cloudflare le voit. */
function appelant(c: Context): string {
  return (
    c.req.header('CF-Connecting-IP')
    ?? c.req.header('X-Forwarded-For')?.split(',')[0]?.trim()
    ?? 'inconnu'
  )
}

/**
 * Une empreinte stable de l'appelant, qui ne permet pas de remonter à lui.
 *
 * La clé du HMAC est la clé de service : elle ne quitte jamais le Worker, et
 * poser un second secret pour ce seul usage demanderait de le déployer à la
 * main — une étape de plus qu'on oublie, et l'empreinte retomberait alors
 * sur une valeur fixe sans que rien ne le dise.
 */
async function empreinteDe(adresse: string): Promise<string> {
  const cle = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(process.env.SUPABASE_SERVICE_ROLE_KEY ?? 'sel'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign(
    'HMAC',
    cle,
    new TextEncoder().encode(adresse),
  )
  return [...new Uint8Array(signature)]
    .map((o) => o.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32)
}

/**
 * Combien de temps vaut un code de reinitialisation.
 *
 * Quinze minutes : assez pour ouvrir sa boite sur un reseau lent, assez peu
 * pour qu'un code lu par-dessus l'epaule ne serve plus le soir.
 */
const MINUTES_DE_REINITIALISATION = 15

/**
 * Six chiffres, tires du generateur cryptographique.
 *
 * Des chiffres et non des lettres : c'est la forme qu'on recopie sans se
 * tromper, et celle que ce public connait deja par les codes recus par SMS.
 * `crypto.getRandomValues` et non `Math.random`, qui est previsible.
 */
function codeDeReinitialisation(): string {
  const octets = crypto.getRandomValues(new Uint32Array(1))
  return String(octets[0] % 1_000_000).padStart(6, '0')
}

/**
 * Deux empreintes sont-elles egales, sans fuir par le temps ?
 *
 * Une comparaison `===` s'arrete au premier caractere different : repetee,
 * elle dit combien de caracteres de tete sont justes. Les empreintes
 * comparees ici font 32 caracteres et sont derivees d'un HMAC, donc la fuite
 * serait difficile a exploiter -- mais une comparaison de secret se fait a
 * temps constant, et il n'y a aucune raison de faire autrement.
 */
function memeEmpreinte(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

app.get('/auth/numero-libre', async (c) => {
  const saisi = c.req.query('numero') ?? ''
  const national = numeroNational(saisi)

  /*
   * La forme d'abord, et **sans compter la tentative**.
   *
   * Un numéro mal formé ne peut rien apprendre sur personne, et le champ
   * interroge à chaque frappe : compter les saisies incomplètes épuiserait le
   * quota avant le neuvième chiffre, et la personne verrait son propre
   * formulaire la refuser.
   */
  if (national.length !== 9) {
    return c.json({ valide: false, libre: null })
  }

  const service = asService()

  const { data: compteur, error: erreurCompteur } = await service.rpc(
    'compter_verification',
    {
      p_empreinte: await empreinteDe(appelant(c)),
      p_fenetre_secondes: VERIF_FENETRE_SECONDES,
    },
  )

  /*
   * Un compteur en panne **ferme** la route.
   *
   * C'est le sens du refus qui compte ici : laisser passer en cas d'erreur
   * ferait du limiteur une porte qu'il suffit de casser pour ouvrir. Et la
   * panne est visible — le formulaire affiche le message — au lieu d'être
   * un silence.
   */
  if (erreurCompteur) {
    console.error('[numero] compteur indisponible', erreurCompteur.message)
    return c.json({ error: 'Vérification indisponible.' }, 503)
  }

  if (typeof compteur === 'number' && compteur > VERIF_PAR_FENETRE) {
    return c.json(
      { error: 'Trop de vérifications. Réessayez dans une minute.' },
      429,
      { 'Retry-After': String(VERIF_FENETRE_SECONDES) },
    )
  }

  /*
   * La comparaison se fait en SQL, et elle est **normalisee**.
   *
   * La premiere version ecrivait `.eq('phone', national)`. Mesure sur la base
   * le 28/10 : sur 55 profils, `phone` porte SEPT formes differentes, et la
   * majorite est en `+224` suivi de neuf chiffres. L'egalite exacte aurait
   * donc repondu « libre » pour presque tous les comptes existants — la
   * fonctionnalite aurait eu l'air de marcher, sans bloquer personne, et
   * sans qu'aucune erreur ne le dise.
   *
   * `numero_a_un_compte` compare les neuf derniers chiffres, indicatif et
   * separateurs retires : la meme regle que `numeroNational` cote clients.
   *
   * Elle rend un **booleen**, et rien d'autre : aucune ligne de `profiles` ne
   * traverse le Worker, donc rien ne peut fuir par inadvertance.
   */
  const { data: pris, error } = await service.rpc('numero_a_un_compte', {
    p_national: national,
  })

  if (error) {
    console.error('[numero] lecture impossible', error.message)
    return c.json({ error: 'Vérification indisponible.' }, 503)
  }

  return c.json({ valide: true, libre: pris !== true })
})

/*
 * --- Trois appareils par compte (28/10) -------------------------------
 *
 * L'APK circule par Bluetooth et par Xender : c'est le mode de distribution
 * choisi, pas un accident. Un compte payé peut donc se partager entre dix
 * personnes, et c'est la seule fuite de revenu du produit qui ne demande
 * aucune compétence technique.
 *
 * Trois laissent passer un usage normal — le téléphone, celui du conjoint,
 * la tablette de l'enfant — et arrêtent le partage de classe.
 *
 * **Ce n'est pas une protection contre quelqu'un de déterminé** :
 * l'identifiant est posé par le client, donc falsifiable par qui décompile
 * l'APK. C'est une friction, dimensionnée pour ça.
 *
 * --- L'identité vient du jeton, jamais du corps ----------------------
 *
 * `enregistrer_appareil` prend le compte en paramètre, ce qui la rendrait
 * dangereuse si un client pouvait l'appeler : on inscrirait trois fantômes
 * sur le compte d'un autre pour en évincer les trois appareils. Elle est
 * donc fermée aux trois rôles, et c'est **ici** que l'identité est établie,
 * par le jeton que l'intermédiaire a déjà vérifié.
 */
const appareilSchema = z.object({
  /*
   * Huit caractères au moins : `SecureStore.deviceId()` en produit trente-deux,
   * et un identifiant court serait soit une troncature, soit une invention.
   */
  deviceId: z.string().min(8).max(64),
})

app.post('/auth/appareil', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const corps = appareilSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const { data, error } = await asService().rpc('enregistrer_appareil', {
    p_user: userId,
    p_appareil: corps.data.deviceId,
    p_max: APPAREILS_MAX,
  })

  if (error) {
    console.error('[appareils] enregistrement impossible', error.message)
    /*
     * On **laisse passer** en cas de panne.
     *
     * Le sens du refus est l'inverse de celui du limiteur de débit, et les
     * deux sont justes. Là-bas, une panne ouvrait une porte ; ici, elle
     * fermerait l'application à quelqu'un qui a payé. Entre laisser un
     * quatrième appareil passer une journée et empêcher un abonné d'entrer,
     * le choix n'est pas difficile.
     */
    return c.json({ actifs: null, max: APPAREILS_MAX, garde: true })
  }

  return c.json(data)
})

/** Trois : le téléphone, celui du conjoint, la tablette de l'enfant. */
const APPAREILS_MAX = 3

/*
 * --- Retrouver son mot de passe (28/10) -------------------------------
 *
 * --- Pourquoi ce n'est PAS la réinitialisation de Supabase -------------
 *
 * Un compte de ce produit est un **numéro**, pas une adresse. Son adresse
 * Supabase est synthétique — `620121212@telephone.eduquali.gn` — et ce
 * domaine n'existe pas. `resetPasswordForEmail` enverrait donc un courriel
 * dans le vide, et rien ne le signalerait.
 *
 * On réutilise ce qui marche déjà : un mot de passe provisoire posé avec la
 * clé de service, envoyé à l'adresse **réelle** du profil quand il y en a
 * une. C'est exactement ce que fait l'invitation d'école depuis le 24/10.
 *
 * --- La limite qu'il faut dire, et pas cacher --------------------------
 *
 * « Beaucoup de professeurs guinéens n'ont pas d'adresse courriel, et ceux
 * qui en ont une la consultent rarement » — c'est écrit dans la route
 * d'invitation, et c'était vrai avant d'être utile ici.
 *
 * `profiles.email` est donc **nullable**, et la majorité des comptes n'en ont
 * pas. La route distingue trois réponses, parce qu'un écran qui dirait
 * « courriel envoyé » dans les trois cas laisserait les deux tiers des gens
 * attendre un message qui n'arrivera jamais :
 *
 *   * `envoye`        — c'est parti, regardez votre boîte ;
 *   * `aucun-courriel` — ce compte n'a pas d'adresse. Rien ne peut partir,
 *                        et il faut le dire ;
 *   * `non-configure`  — le serveur n'a pas de quoi envoyer (`MAIL_FROM`
 *                        absent). C'est notre panne, pas celle de la
 *                        personne, et le message le dit.
 *
 * Un numéro inconnu rend `aucun-courriel` lui aussi : c'est la seule chose
 * que cette route cache, et elle la cache parce qu'un message différent
 * ferait d'elle un second annuaire — non limité en débit celui-là, puisque
 * l'envoi coûte de l'argent et qu'on ne peut pas le répéter.
 *
 * --- Le SMS ------------------------------------------------------------
 *
 * Non branché : aucun opérateur n'est raccordé, et `gabaritInvitationSms`
 * existe déjà sans destinataire. C'est le vrai chemin pour ce public, et il
 * reste à ouvrir.
 */
const oubliSchema = z.object({
  phone: z.string().min(9).max(20),
})

app.post('/auth/mot-de-passe/oublie', async (c) => {
  const corps = oubliSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const national = numeroNational(corps.data.phone)
  if (national.length !== 9) {
    return c.json({ error: 'Numéro invalide.' }, 400)
  }

  const service = asService()

  /*
   * Limité en débit, et plus serré que la vérification de numéro.
   *
   * Chaque appel réussi **change le mot de passe de quelqu'un** et envoie un
   * courriel. Répété, il sert à empêcher une personne d'entrer et à inonder
   * sa boîte. Le préfixe sépare ce compteur de celui de `/auth/numero-libre`
   * : partagé, taper son numéro dans le formulaire d'inscription épuiserait
   * le quota de la récupération.
   */
  const { data: compteur, error: erreurCompteur } = await service.rpc(
    'compter_verification',
    {
      p_empreinte: `oubli:${await empreinteDe(appelant(c))}`,
      p_fenetre_secondes: 600,
    },
  )

  if (erreurCompteur) {
    console.error('[oubli] compteur indisponible', erreurCompteur.message)
    return c.json({ error: 'Service indisponible.' }, 503)
  }

  if (typeof compteur === 'number' && compteur > 3) {
    return c.json(
      { error: 'Trop de demandes. Réessayez dans dix minutes.' },
      429,
      { 'Retry-After': '600' },
    )
  }

  /*
   * Et un second plafond, sur le numéro **visé**.
   *
   * Celui du dessus compte par empreinte d'appelant : il ralentit un
   * balayage, il ne protège aucune cible. Tant que la route posait un mot de
   * passe, c'était ce défaut qui rendait le verrouillage répétable — changer
   * d'adresse suffisait à recommencer sur la même personne.
   *
   * Le mot de passe ne bouge plus, donc l'enjeu a changé de nature : ce qui
   * reste à borner est la boîte de quelqu'un, qu'on pourrait inonder de
   * codes. Trois par dix minutes, comme les demandes.
   */
  const { data: visees } = await service.rpc('compter_verification', {
    p_empreinte: `oubli-cible:${national}`,
    p_fenetre_secondes: 600,
  })
  if (typeof visees === 'number' && visees > 3) {
    /*
     * La même réponse que `envoye`, et c'est voulu : dire « trop de demandes
     * sur ce numéro » ferait de cette route un annuaire — elle répondrait
     * différemment selon que le numéro a un compte ou non.
     */
    return c.json({ etat: 'envoye', minutes: MINUTES_DE_REINITIALISATION })
  }

  if (!courrielConfigure()) {
    return c.json({ etat: 'non-configure' })
  }

  const { data: profil } = await service
    .from('profiles')
    .select('id, email, courriel_confirme_le, first_name')
    .eq('phone', national)
    .maybeSingle()

  // Une adresse PROUVEE, et elle seule (0081). Celle qu'un directeur a saisie
  // pour son professeur a servi a envoyer ses identifiants ; une faute de
  // frappe y enverrait la cle du compte a un inconnu.
  const adresse = profil?.courriel_confirme_le
    ? ((profil.email as string | null) ?? '').trim()
    : ''
  // Un numéro inconnu et un compte sans adresse rendent la **même** réponse.
  if (!profil || adresse === '') {
    return c.json({ etat: 'aucun-courriel' })
  }

  /*
   * --- Le mot de passe ne bouge pas ici (12/12) ------------------------
   *
   * Cette route appelait `updateUserById(id, { password })` **avant** toute
   * preuve que l'appelant possède ce numéro ou cette adresse. Le nouveau mot
   * de passe partait bien chez le titulaire — donc pas de prise de compte —
   * mais l'ancien cessait de fonctionner à la demande de n'importe qui, sur
   * n'importe quel numéro à neuf chiffres, autant de fois qu'on veut. Un
   * verrouillage, pas une récupération.
   *
   * Ce qui part maintenant est un code à six chiffres ; c'est sa
   * présentation à `/auth/mot-de-passe/reinitialiser` qui change le mot de
   * passe. Le titulaire garde le sien tant qu'il n'a pas répondu lui-même.
   */
  const code = codeDeReinitialisation()

  const { error: erreurDemande } = await service
    .from('reinitialisations')
    .insert({
      user_id: profil.id as string,
      code_hache: await empreinteDe(`reinit:${profil.id}:${code}`),
      expire_le: new Date(
        Date.now() + MINUTES_DE_REINITIALISATION * 60_000,
      ).toISOString(),
    })
  if (erreurDemande) {
    console.error('[oubli] demande non enregistree', erreurDemande.message)
    return c.json({ error: 'Service indisponible.' }, 503)
  }

  const gabarit = gabaritCodeDeReinitialisation({
    prenom: (profil.first_name as string) || 'bonjour',
    code,
    minutes: MINUTES_DE_REINITIALISATION,
  })

  const envoi = await envoyerCourriel({ a: adresse, ...gabarit })
  if (!envoi.parti) {
    /*
     * Le courriel n'est pas parti, et c'est tout : le mot de passe n'a pas
     * bougé, la personne entre toujours avec le sien. L'état se dit quand
     * même — une demande sans code est une impasse — mais ce n'est plus « la
     * personne ne peut plus entrer du tout ».
     */
    console.error('[oubli] courriel non parti', envoi)
    return c.json({ etat: 'envoi-echoue' }, 502)
  }

  return c.json({ etat: 'envoye', minutes: MINUTES_DE_REINITIALISATION })
})

/**
 * La preuve, et le nouveau mot de passe.
 *
 * --- Ce qui tient cette route ------------------------------------------
 *
 * Six chiffres se devinent en un million d'appels : ce n'est pas la longueur
 * du code qui la tient, ce sont les quatre bornes autour.
 *
 *   * **quinze minutes** de validité ;
 *   * **cinq essais**, comptés dans la ligne elle-même — le plafond de débit
 *     de `/oublie` ne compte que les demandes, jamais les réponses ;
 *   * **un seul usage**, même dans la fenêtre ;
 *   * la **dernière demande seule** est recevable : en redemander une annule
 *     la précédente, sinon dix demandes ouvriraient dix codes à la fois.
 *
 * Un code faux et un numéro inconnu rendent la même réponse, pour la même
 * raison que `/oublie` : sans cela, la route dirait quels numéros ont un
 * compte.
 */
const reinitSchema = z.object({
  phone: z.string().min(9).max(20),
  code: z.string().min(4).max(12),
  motDePasse: z.string().min(8).max(128),
})

app.post('/auth/mot-de-passe/reinitialiser', async (c) => {
  const corps = reinitSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const national = numeroNational(corps.data.phone)
  if (national.length !== 9) return c.json({ error: 'Numéro invalide.' }, 400)

  const service = asService()

  // Le même plafond que la demande, et sur son propre préfixe : essayer des
  // codes ne doit pas être moins cher que d'en demander.
  const { data: compteur } = await service.rpc('compter_verification', {
    p_empreinte: `reinit:${await empreinteDe(appelant(c))}`,
    p_fenetre_secondes: 600,
  })
  if (typeof compteur === 'number' && compteur > 10) {
    return c.json({ error: 'Trop d’essais. Réessayez dans dix minutes.' }, 429, {
      'Retry-After': '600',
    })
  }

  const { data: profil } = await service
    .from('profiles')
    .select('id')
    .eq('phone', national)
    .maybeSingle()

  /** La même réponse pour un numéro inconnu, un code faux et un code expiré. */
  const refus = () => c.json({ error: 'Code incorrect ou expiré.' }, 400)

  if (!profil) return refus()

  const { data: demande } = await service
    .from('reinitialisations')
    .select('id, code_hache, expire_le, essais, utilise_le')
    .eq('user_id', profil.id as string)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!demande) return refus()
  if (demande.utilise_le) return refus()
  if (new Date(demande.expire_le as string).getTime() < Date.now()) return refus()
  if ((demande.essais as number) >= 5) return refus()

  const attendu = await empreinteDe(
    `reinit:${profil.id}:${corps.data.code.trim()}`,
  )
  if (!memeEmpreinte(attendu, demande.code_hache as string)) {
    // L'essai se compte avant tout le reste : sans cela, cinq essais
    // deviennent une infinité.
    await service
      .from('reinitialisations')
      .update({ essais: (demande.essais as number) + 1 })
      .eq('id', demande.id as string)
    return refus()
  }

  const { error: erreurMaj } = await service.auth.admin.updateUserById(
    profil.id as string,
    { password: corps.data.motDePasse },
  )
  if (erreurMaj) {
    console.error('[reinit] mot de passe non pose', erreurMaj.message)
    return c.json({ error: 'Service indisponible.' }, 503)
  }

  // Consommée. Une demande qui a servi ne sert plus.
  await service
    .from('reinitialisations')
    .update({ utilise_le: new Date().toISOString() })
    .eq('id', demande.id as string)

  return c.json({ etat: 'change' })
})

/**
 * Changer son mot de passe, depuis son profil.
 *
 * --- Ce qui a été demandé, et ce qui ne se peut pas ---------------------
 *
 * La demande d'origine disait « voir son mot de passe actuel et le
 * changer ». Le voir est impossible, et ce n'est pas un choix d'ici :
 * Supabase ne garde qu'une empreinte bcrypt, que personne ne peut relire —
 * ni cette route, ni le support, ni la base. Le rendre lisible voudrait dire
 * le stocker en clair à côté, c'est-à-dire remplacer un inconfort par une
 * fuite. Le propriétaire a tranché le 14/12 : changer, pas voir.
 *
 * --- Pourquoi l'ancien mot de passe est redemandé ----------------------
 *
 * Le jeton prouve qu'une session est ouverte, pas que la personne devant
 * l'écran est la titulaire : un téléphone prêté, un ordinateur d'école resté
 * connecté. Sans cette preuve, une minute d'accès suffirait à s'approprier le
 * compte pour de bon. C'est la même raison que pour la réinitialisation —
 * une preuve avant de changer quoi que ce soit.
 *
 * L'adresse du compte se lit dans le jeton, jamais dans le corps : le corps
 * ne dit que les deux mots de passe.
 */
const changementSchema = z.object({
  actuel: z.string().min(1).max(128),
  nouveau: z.string().min(8).max(128),
})

/**
 * Le mot de passe actuel ouvre-t-il ce compte ?
 *
 * Un client anonyme, sans session gardee : on ne veut que le verdict.
 * L'adresse du compte se lit dans le jeton, jamais dans le corps.
 *
 * L'appelant compte les essais AVANT, sur `changer:<compte>` : deux routes
 * posent la meme question, et deux compteurs doubleraient le nombre de mots
 * de passe qu'une session ouverte peut essayer.
 */
async function motDePasseActuel(
  jeton: string | undefined,
  actuel: string,
): Promise<'bon' | 'faux' | 'illisible'> {
  const { data: identite } = await asUser(jeton).auth.getUser(jeton)
  const adresse = identite.user?.email
  if (!adresse) return 'illisible'
  const { error } = await asUser().auth.signInWithPassword({
    email: adresse,
    password: actuel,
  })
  return error ? 'faux' : 'bon'
}

app.post('/auth/mot-de-passe/changer', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const corps = changementSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) {
    return c.json(
      { error: 'Le nouveau mot de passe fait au moins huit caractères.' },
      400,
    )
  }
  if (corps.data.actuel === corps.data.nouveau) {
    return c.json(
      { error: 'Le nouveau mot de passe est le même que l’actuel.' },
      400,
    )
  }

  const service = asService()

  /*
   * Cinq essais par dix minutes, comptés par compte.
   *
   * Cette route dit si un mot de passe est le bon : sans plafond, une
   * session ouverte servirait à deviner l'actuel. Le compteur est celui des
   * vérifications de numéro, sur son propre préfixe.
   */
  const { data: essais } = await service.rpc('compter_verification', {
    p_empreinte: `changer:${userId}`,
    p_fenetre_secondes: 600,
  })
  if (typeof essais === 'number' && essais > 5) {
    return c.json({ error: 'Trop d’essais. Réessayez dans dix minutes.' }, 429, {
      'Retry-After': '600',
    })
  }

  const verdict = await motDePasseActuel(tokenOf(c), corps.data.actuel)
  if (verdict === 'illisible') {
    return c.json({ error: 'Compte illisible. Reconnectez-vous.' }, 400)
  }
  if (verdict === 'faux') {
    return c.json({ error: 'Le mot de passe actuel n’est pas le bon.' }, 403)
  }

  const { error: erreurMaj } = await service.auth.admin.updateUserById(userId, {
    password: corps.data.nouveau,
  })
  if (erreurMaj) {
    console.error('[changer] mot de passe non pose', erreurMaj.message)
    return c.json({ error: 'Service indisponible.' }, 503)
  }

  return c.json({ etat: 'change' })
})

/**
 * L'adresse de secours : celle qui rend son compte a quelqu'un.
 *
 * --- Ce qui etait casse ------------------------------------------------
 *
 * « Mot de passe oublie » marchait et ne servait a personne : il ecrit a
 * `profiles.email`, et aucun des 85 comptes n'en avait, parce qu'aucun ecran
 * ne la demandait (mesure le 15/12).
 *
 * --- Ce qui la tient ---------------------------------------------------
 *
 * Cette adresse peut changer le mot de passe : c'est une cle du compte.
 *
 *   * elle est **prouvee** avant d'etre ecrite : un code y part ;
 *   * la remplacer, ou la poser passe l'heure de l'inscription, demande le
 *     **mot de passe actuel** — sans quoi une minute sur un telephone prete
 *     suffirait a prendre le compte pour de bon ;
 *   * l'ancienne adresse est **prevenue** quand elle est remplacee ;
 *   * l'ecran ne la recoit que **masquee**.
 *
 * La connexion ne change pas : on entre avec son numero.
 */
async function etatDuSecours(userId: string) {
  const { data } = await asService()
    .from('profiles')
    .select(
      'role, first_name, email, courriel_confirme_le, secours_vu_le, created_at',
    )
    .eq('id', userId)
    .maybeSingle()
  if (!data) return null

  const maintenant = new Date()
  const adresse = data.courriel_confirme_le
    ? ((data.email as string | null) ?? '').trim()
    : ''
  return {
    adresse,
    prenom: (data.first_name as string | null) ?? '',
    role: data.role as string,
    motDePasseRequis: motDePasseRequis({
      aUneAdresse: adresse !== '',
      creeLe: new Date(data.created_at as string),
      maintenant,
    }),
    rappel: rappelDu({
      confirmee: adresse !== '',
      role: data.role as string,
      vuLe: (data.secours_vu_le as string | null) ?? null,
      possible: courrielConfigure(),
      maintenant,
    }),
  }
}

app.get('/account/secours', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const etat = await etatDuSecours(userId)
  if (!etat) return c.json({ error: 'Compte introuvable.' }, 404)

  return c.json({
    adresse: etat.adresse === '' ? null : adresseMasquee(etat.adresse),
    possible: courrielConfigure(),
    // Une ecole ne la remet pas a plus tard : elle tient les donnees de ses
    // eleves et un abonnement.
    obligatoire: etat.role === 'INSTITUTION',
    motDePasseRequis: etat.motDePasseRequis,
    rappel: etat.rappel,
  })
})

const secoursSchema = z.object({
  adresse: z.string().max(200),
  motDePasse: z.string().min(1).max(128).optional(),
})

/*
 * Corriger son nom (19/12). Le prénom et le nom se tapaient une fois, à
 * l'inscription, et une faute restait sur chaque reçu et chaque liste.
 */
app.patch('/account/nom', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const corps = z
    .object({
      firstName: z.string().trim().min(1).max(60),
      lastName: z.string().trim().max(60).default(''),
    })
    .safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Écrivez au moins votre prénom.' }, 400)

  const { error } = await asService()
    .from('profiles')
    .update({ first_name: corps.data.firstName, last_name: corps.data.lastName || null })
    .eq('id', userId)
  if (error) {
    console.error('[compte] nom', error)
    return c.json({ error: 'Le nom n’a pas pu être enregistré. Réessayez.' }, 500)
  }
  return c.json({ firstName: corps.data.firstName, lastName: corps.data.lastName })
})

/*
 * Supprimer son compte (19/12, migration 0093) : suspendu tout de suite,
 * données personnelles effacées dans les trente jours. Le mot à écrire
 * évite qu'un geste distrait ferme un compte.
 */
app.post('/account/suppression', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const corps = (await c.req.json().catch(() => ({}))) as { confirmation?: unknown }
  if (String(corps.confirmation ?? '').trim().toUpperCase() !== 'SUPPRIMER') {
    return c.json({ error: 'Écrivez SUPPRIMER pour confirmer.' }, 400)
  }

  const service = asService()
  const { error: souci } = await service
    .from('demandes_suppression')
    .upsert({ user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true })
  if (souci) {
    console.error('[compte] suppression', souci)
    return c.json({ error: 'La demande n’a pas pu être enregistrée. Réessayez.' }, 500)
  }
  const { error } = await service.from('profiles').update({ suspended: true }).eq('id', userId)
  if (error) {
    console.error('[compte] suspension', error)
    return c.json({ error: 'La demande n’a pas pu être enregistrée. Réessayez.' }, 500)
  }
  return c.json({ demandee: true })
})

app.post('/account/secours', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const corps = secoursSchema.safeParse(await c.req.json().catch(() => ({})))
  const adresse = corps.success ? adresseLisible(corps.data.adresse) : null
  if (!corps.success || !adresse) {
    return c.json(
      { error: 'Cette adresse ne semble pas complète. Exemple : nom@gmail.com' },
      400,
    )
  }

  const etat = await etatDuSecours(userId)
  if (!etat) return c.json({ error: 'Compte introuvable.' }, 404)

  if (!courrielConfigure()) return c.json({ etat: 'non-configure' })

  const service = asService()

  if (etat.motDePasseRequis) {
    if (!corps.data.motDePasse) {
      return c.json(
        { error: 'Saisissez votre mot de passe actuel.', motif: 'mot-de-passe' },
        403,
      )
    }
    const { data: essais } = await service.rpc('compter_verification', {
      p_empreinte: `changer:${userId}`,
      p_fenetre_secondes: 600,
    })
    if (typeof essais === 'number' && essais > 5) {
      return c.json({ error: 'Trop d’essais. Réessayez dans dix minutes.' }, 429, {
        'Retry-After': '600',
      })
    }
    if ((await motDePasseActuel(tokenOf(c), corps.data.motDePasse)) !== 'bon') {
      return c.json(
        {
          error: 'Le mot de passe actuel n’est pas le bon.',
          motif: 'mot-de-passe',
        },
        403,
      )
    }
  }

  /*
   * Deux plafonds : par compte, et par boite visee.
   *
   * Le second protege quelqu'un qui n'a rien demande : sans lui, cette route
   * ecrirait a n'importe quelle adresse autant de fois qu'on ouvre de
   * comptes. Le compteur indisponible ferme la route : mieux vaut attendre
   * que servir de canon a courriels.
   */
  for (const empreinte of [
    `secours:${userId}`,
    `secours-cible:${await empreinteDe(adresse)}`,
  ]) {
    const { data: envois, error } = await service.rpc('compter_verification', {
      p_empreinte: empreinte,
      p_fenetre_secondes: 600,
    })
    if (error) {
      console.error('[secours] compteur indisponible', error.message)
      return c.json({ error: 'Service indisponible.' }, 503)
    }
    if (typeof envois === 'number' && envois > 3) {
      return c.json({ error: 'Trop de demandes. Réessayez dans dix minutes.' }, 429, {
        'Retry-After': '600',
      })
    }
  }

  const code = codeDeReinitialisation()
  const { error: erreurDemande } = await service
    .from('courriels_a_confirmer')
    .insert({
      user_id: userId,
      adresse,
      // L'adresse entre dans l'empreinte : un code recu sur l'une ne
      // confirme pas l'autre.
      code_hache: await empreinteDe(`secours:${userId}:${adresse}:${code}`),
      expire_le: new Date(Date.now() + MINUTES_DU_CODE * 60_000).toISOString(),
    })
  if (erreurDemande) {
    console.error('[secours] demande non enregistree', erreurDemande.message)
    return c.json({ error: 'Service indisponible.' }, 503)
  }

  const envoi = await envoyerCourriel({
    a: adresse,
    ...gabaritConfirmerSecours({
      prenom: etat.prenom || 'bonjour',
      code,
      minutes: MINUTES_DU_CODE,
    }),
  })
  if (!envoi.parti) {
    console.error('[secours] courriel non parti', envoi)
    return c.json({ etat: 'envoi-echoue' })
  }
  return c.json({ etat: 'envoye', minutes: MINUTES_DU_CODE })
})

const confirmerSecoursSchema = z.object({ code: z.string().min(4).max(12) })

app.post('/account/secours/confirmer', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const corps = confirmerSecoursSchema.safeParse(
    await c.req.json().catch(() => ({})),
  )
  if (!corps.success) return c.json({ error: 'Le code fait six chiffres.' }, 400)

  const service = asService()
  const refus = () => c.json({ error: 'Code incorrect ou expiré.' }, 400)

  // La derniere demande seule est recevable, comme pour le mot de passe.
  const { data: demande } = await service
    .from('courriels_a_confirmer')
    .select('id, adresse, code_hache, expire_le, essais, utilise_le')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!demande || demande.utilise_le) return refus()
  if (new Date(demande.expire_le as string).getTime() < Date.now()) return refus()
  if ((demande.essais as number) >= 5) return refus()

  const adresse = demande.adresse as string
  const attendu = await empreinteDe(
    `secours:${userId}:${adresse}:${corps.data.code.trim()}`,
  )
  if (!memeEmpreinte(attendu, demande.code_hache as string)) {
    await service
      .from('courriels_a_confirmer')
      .update({ essais: (demande.essais as number) + 1 })
      .eq('id', demande.id as string)
    return refus()
  }

  const avant = await etatDuSecours(userId)
  const maintenant = new Date().toISOString()
  const { error } = await service
    .from('profiles')
    .update({ email: adresse, courriel_confirme_le: maintenant })
    .eq('id', userId)
  if (error) {
    console.error('[secours] adresse non ecrite', error.message)
    return c.json({ error: 'Service indisponible.' }, 503)
  }

  await service
    .from('courriels_a_confirmer')
    .update({ utilise_le: maintenant })
    .eq('id', demande.id as string)

  // Un code de mot de passe deja parti chez l'ANCIENNE adresse ne doit plus
  // ouvrir le compte.
  await service
    .from('reinitialisations')
    .update({ expire_le: maintenant })
    .eq('user_id', userId)
    .is('utilise_le', null)

  if (avant && avant.adresse !== '' && avant.adresse !== adresse) {
    // Prevenir l'ancienne : si ce n'est pas la personne qui a change, c'est
    // le seul message qu'elle recevra.
    const envoi = await envoyerCourriel({
      a: avant.adresse,
      ...gabaritSecoursChange({ prenom: avant.prenom || 'bonjour' }),
    })
    if (!envoi.parti) console.error('[secours] ancienne adresse non prevenue', envoi)
  }

  return c.json({ etat: 'confirme', adresse: adresseMasquee(adresse) })
})

/** « Plus tard » : la carte revient dans trente jours. */
app.post('/account/secours/plus-tard', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { error } = await asService()
    .from('profiles')
    .update({ secours_vu_le: jourDe(new Date()) })
    .eq('id', userId)
  if (error) {
    console.error('[secours] report non ecrit', error.message)
    return c.json({ error: 'Service indisponible.' }, 503)
  }
  return c.json({ vue: true })
})

// --- Referentiel (§8, §9) --------------------------------------------------

app.get('/subjects', async (c) => {
  const { data, error } = await asUser(tokenOf(c))
    .from('subjects')
    .select('id, name, code')
    .eq('active', true)
    .order('sort_order')
  if (error) throw error
  return c.json(data)
})

app.get('/levels', async (c) => {
  // `cycle` et non seulement `category` : PRIMAIRE / COLLEGE / LYCEE /
  // SUPERIEUR / DIPLOME sont les cinq paliers que les formulaires proposent, et
  // `category` n'en distingue que trois — elle met college et lycee dans le meme
  // « SECONDARY ». Sans le cycle, un enseignant de primaire se voit proposer
  // « Master 2 ».
  //
  // `grouping` aussi, depuis le 22/10. « Primaire », « College » et
  // « Lycee » sont des EN-TETES de cycle, pas des classes : un professeur de
  // lycee qui voit « Lycee » a cote de « 11eme annee » ne sait pas lequel
  // cocher, et un parent non plus. Le client mobile les ecarte depuis
  // toujours, en lisant la colonne dans sa base locale ; le site ne le
  // pouvait pas, faute que cette route lui dise lesquels le sont. Il
  // proposait donc sept classes au primaire la ou l'application en propose
  // six, et la septieme n'est pas une classe.
  const { data, error } = await asUser(tokenOf(c))
    .from('levels')
    .select('id, name, code, category, cycle, grouping')
    .eq('active', true)
    .order('sort_order')
  if (error) throw error
  return c.json(data)
})

app.get('/levels/cities', async (c) => {
  const { data, error } = await asUser(tokenOf(c))
    .from('jobs')
    .select('city')
    .eq('status', 'PUBLISHED')
  if (error) throw error
  return c.json([...new Set((data ?? []).map((r) => r.city as string))].sort())
})

// --- Offres (§17) ----------------------------------------------------------

const JOB_FIELDS = `
  id, title, city, contract_type, description, salary_min, salary_max,
  salary_published, min_experience, requires_certification, level_ids,
  published_at, visibility, status,
  subject:subjects (id, name),
  institution:institutions (id, name, type, city, verification_status)
`

app.get('/jobs', async (c) => {
  const db = asUser(tokenOf(c))
  const { subjectId, city, contractType, query } = c.req.query()

  let request = db
    .from('jobs')
    .select(JOB_FIELDS)
    .eq('status', 'PUBLISHED')
    .eq('visibility', 'PUBLIC')
    .order('published_at', { ascending: false })

  if (subjectId) request = request.eq('subject_id', subjectId)
  if (city) request = request.eq('city', city)
  if (contractType) request = request.eq('contract_type', contractType)
  if (query) request = request.ilike('title', `%${query}%`)

  const { data, error } = await request
  if (error) throw error

  const levels = await levelLookup(db)
  return c.json((data ?? []).map((row) => shapeJob(row, levels)))
})

app.get('/jobs/:id', async (c) => {
  const db = asUser(tokenOf(c))
  const { data, error } = await db
    .from('jobs')
    .select(JOB_FIELDS)
    .eq('id', c.req.param('id'))
    .maybeSingle()
  if (error) throw error
  if (!data) return c.json({ error: 'Offre introuvable.' }, 404)

  const levels = await levelLookup(db)
  return c.json(shapeJob(data, levels))
})

// --- Enseignants (§21, §22) ------------------------------------------------

/*
 * --- Pourquoi cette route est ici, et non plus bas (25/10) --------------
 *
 * Elle etait declaree pres de la ligne 7000, et `/teachers/:id` l'est a la
 * 373. Hono resout dans l'ordre de declaration : `:id` valait donc
 * « stats », et le tableau de bord d'un professeur recevait **la fiche d'un
 * professeur nomme stats** — c'est-a-dire un 404, sur une route qui existe.
 *
 * Je ne l'avais pas vu. `_lib/ordre-des-routes.test.ts`, ecrit apres avoir
 * fait la meme erreur sur `/institutions/stats`, l'a trouve immediatement —
 * et c'est tout l'interet d'une epreuve generale plutot que de deux
 * assertions sur le cas connu.
 *
 * **Un chemin fixe passe toujours avant un parametre qui pourrait l'avaler.**
 */

/**
 * Les deux chiffres du tableau de bord d'un professeur.
 *
 * La somme des vues de cours se fait **ici** et non sur le telephone : il ne
 * connait que les cours qu'il a en cache, et un total calcule dessus serait
 * plus bas que la realite — donc faux au detriment du professeur, qui est
 * paye a la vue.
 */
app.get('/teachers/stats', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé à un professeur.' }, 403)

  const service = asService()
  const [fiche, cours] = await Promise.all([
    service
      .from('teachers')
      .select('profile_view_count')
      .eq('id', teacherId)
      .maybeSingle(),
    service
      .from('video_courses')
      .select('view_count')
      .eq('teacher_id', teacherId),
  ])

  const lignes = (cours.data ?? []) as { view_count: number }[]

  return c.json({
    profileViews: fiche.data?.profile_view_count ?? 0,
    courseViews: lignes.reduce((n, v) => n + (v.view_count ?? 0), 0),
  })
})

app.get('/teachers/:id', async (c) => {
  const profile = await loadTeacher(c.req.param('id'))
  if (!profile) return c.json({ error: 'Profil introuvable.' }, 404)
  return c.json(profile)
})

/**
 * Recherche classee (§21, §22).
 *
 * Le classement est calcule ici, avec le detail de chaque critere : un
 * etablissement doit pouvoir comprendre pourquoi un candidat passe devant un
 * autre.
 */
/*
 * --- Pourquoi un filtre par palier, et pas seulement par classe ----------
 *
 * Le filtre existait deja sur `levelId`, et il comparait des identifiants
 * exacts. Deux consequences, toutes deux visibles pour une famille :
 *
 *   * un professeur qui a declare « College » (le niveau de regroupement) sans
 *     cocher la 9eme etait **ecarte** pour un eleve de 9eme, alors qu'il
 *     enseigne exactement cela ;
 *   * a l'inverse, quand la famille ne donnait pas de classe precise — le
 *     primaire et « diplome » n'en ont pas —, aucun filtre ne s'appliquait et la
 *     liste proposait des professeurs d'universite a un eleve du primaire.
 *
 * `stage` compare le cycle (PRIMAIRE, COLLEGE, LYCEE, SUPERIEUR, DIPLOME), qui
 * est la granularite de la question posee a l'inscription. `levelId` reste
 * accepte pour affiner, mais ne rejette plus un enseignant dont la declaration
 * est plus large que la demande.
 */
app.get('/teachers', async (c) => {
  const {
    subjectId,
    levelId,
    stage,
    mode,
    city,
    certifiedOnly,
    minExperience,
    minScore,
  } = c.req.query()

  const db = asService()

  /*
   * Les candidats d'abord, les fiches ensuite.
   *
   * Cette route prenait tous les identifiants de la table, puis chargeait
   * chaque fiche dans une boucle `await` — six requetes par professeur, en
   * serie. Verifie le 17/10 sur le site en ligne : la requete ne revenait
   * jamais, 60 s sans statut. L'annuaire est l'onglet principal d'une
   * famille, d'un eleve, d'une ecole et d'un visiteur sans compte, et il
   * ne s'affichait pas.
   *
   * On reduit donc l'ensemble en SQL avant de charger quoi que ce soit, en
   * commencant par le filtre le plus selectif. Ces requetes ne lisent
   * qu'une colonne d'identifiants : elles coutent un aller-retour chacune,
   * quel que soit le nombre de professeurs.
   */
  /*
   * Le croisement se fait sur place, et non dans une fermeture.
   *
   * Ecrit d'abord avec une fonction `croiser` qui reaffectait `candidats` :
   * TypeScript ne suit pas l'effet d'une fermeture sur une variable locale,
   * croyait la variable encore `null` au point de jonction, et reduisait
   * `candidats !== null` a `never`. Le compilateur avait raison de s'en
   * plaindre — la lecture aussi est plus simple ainsi.
   */
  let candidats: string[] | null = null

  if (subjectId) {
    const { data: enseignants, error: souci } = await db
      .from('teacher_subjects')
      .select('teacher_id')
      .eq('subject_id', subjectId)
    if (souci) throw souci
    candidats = (enseignants ?? []).map((r) => String(r.teacher_id))
  }

  /*
   * Le mode d'enseignement demande : « a domicile » par defaut cote famille.
   *
   * Une famille d'eleve cherche quelqu'un qui vient a la maison. Lui
   * proposer d'abord des cours a distance ou « chez l'enseignant » lui fait
   * parcourir une liste dont la moitie ne lui convient pas, et c'est la
   * premiere liste qu'elle voit du produit.
   *
   * Le filtre passe par `tutoring_services` plutot que par la fiche : c'est
   * la que l'enseignant declare ou il se deplace, et une fiche ne le dit
   * pas.
   */
  if (mode) {
    const { data: offres, error: souci } = await db
      .from('tutoring_services')
      .select('teacher_id')
      .eq('mode', mode)
      .eq('active', true)
    if (souci) throw souci
    const duMode = (offres ?? []).map((o) => String(o.teacher_id))
    if (candidats === null) {
      candidats = duMode
    } else {
      const garde = new Set(duMode)
      candidats = candidats.filter((id) => garde.has(id))
    }
  }

  let request = db.from('teachers').select('id')
  if (city) request = request.eq('city', city)
  if (minExperience) {
    request = request.gte('years_experience', Number(minExperience))
  }
  if (candidats !== null) {
    // Aucun candidat ne survit aux filtres : inutile d'interroger la base.
    if (candidats.length === 0) return c.json([])
    request = request.in('id', candidats.slice(0, PAQUET_IDS))
  }

  /*
   * Un plafond, et il est assume.
   *
   * Les filtres qui demandent la fiche assemblee — le palier, la classe, le
   * score de certification — s'appliquent apres ce plafond : une liste tres
   * filtree peut donc etre plus courte qu'elle ne devrait. C'est le prix
   * d'une reponse, et une reponse incomplete vaut mieux qu'une requete qui
   * ne revient pas. Les filtres selectifs sont deja passes en SQL plus
   * haut, ce qui limite le cas aux recherches tres fines.
   */
  const PLAFOND = 120
  const demande = Number(c.req.query('limit') ?? 0)
  request = request.limit(
    demande > 0 ? Math.min(demande, PLAFOND) : PLAFOND,
  )

  const { data: rows, error } = await request
  if (error) throw error

  const need: Requirement = {
    subjectId: subjectId || null,
    levelIds: levelId ? [levelId] : [],
    city: city || null,
    minExperience: Number(minExperience ?? 0),
    requiresCertification: certifiedOnly === 'true',
  }

  // Toutes les fiches en six requetes, au lieu de six par professeur.
  const fiches = await chargerProfesseurs(
    (rows ?? []).map((row) => String(row.id)),
  )

  const results = []
  for (const row of rows ?? []) {
    const profile = fiches.get(String(row.id))
    if (!profile) continue

    if (subjectId && !profile.subjects.some((s) => s.id === subjectId)) continue

    // Le palier : un professeur qui n'enseigne a aucune classe de ce palier
    // n'est pas une reponse, c'est du bruit.
    if (stage && !profile.levels.some((l) => l.cycle === stage)) continue

    /*
     * La classe, en tolerant une declaration plus large.
     *
     * Un enseignant qui a coche « College » couvre la 9eme : exiger
     * l'identifiant exact l'ecartait. On accepte donc l'egalite OU le meme
     * cycle, ce qui est la relation que l'enseignant a voulu exprimer.
     */
    if (levelId) {
      const demande = profile.levels.find((l) => l.id === levelId)
      const cycleDemande = demande?.cycle
      const couvre = profile.levels.some(
        (l) => l.id === levelId || (cycleDemande && l.cycle === cycleDemande),
      )
      if (!couvre) continue
    }
    if (certifiedOnly === 'true' && profile.certifications.length === 0) continue
    if (
      minScore &&
      !profile.certifications.some((cert) => cert.score >= Number(minScore))
    ) {
      continue
    }

    results.push({ profile, match: scoreMatch(need, toCandidate(profile)) })
  }

  // Visibilite+ (§35) departage deux candidats de meme score, sans jamais
  // faire passer un profil moins pertinent devant un plus pertinent.
  results.sort((a, b) => {
    if (b.match.value !== a.match.value) return b.match.value - a.match.value
    return Number(b.profile.boosted) - Number(a.profile.boosted)
  })

  // Le tarif sur la carte (19/12) : celui des offres actives, et du mode
  // demande quand il y en a un — le prix à domicile, pour qui cherche à
  // domicile. Une lecture pour toute la liste.
  const ids = results.map((r) => String(r.profile.id))
  let offresTarifees = ids.length
    ? db
        .from('tutoring_services')
        .select('teacher_id, hourly_rate, hourly_rate_max')
        .in('teacher_id', ids)
        .eq('active', true)
    : null
  if (offresTarifees && mode) offresTarifees = offresTarifees.eq('mode', mode)
  const { data: offres } = offresTarifees
    ? await offresTarifees
    : { data: [] as { teacher_id: string; hourly_rate: number | null; hourly_rate_max: number | null }[] }
  const tarifs = tarifsParProfesseur(
    (offres ?? []).map((o) => ({
      teacher_id: String(o.teacher_id),
      hourly_rate: (o.hourly_rate as number | null) ?? null,
      hourly_rate_max: (o.hourly_rate_max as number | null) ?? null,
    })),
  )

  return c.json(
    results.map((r) => ({ ...r, tarif: tarifs.get(String(r.profile.id)) ?? null })),
  )
})

// --- Candidatures (§18) ----------------------------------------------------

app.get('/applications', async (c) => {
  const db = asUser(tokenOf(c))
  const { data, error } = await db
    .from('applications')
    .select(
      `id, status, applied_at, match_score, job:jobs (${JOB_FIELDS})`,
    )
    .order('applied_at', { ascending: false })
  if (error) throw error

  const levels = await levelLookup(db)
  return c.json(
    (data ?? []).map((row) => ({
      id: row.id,
      status: row.status,
      appliedAt: row.applied_at,
      matchScore: row.match_score,
      job: shapeJob(row.job, levels),
    })),
  )
})

const applySchema = z.object({
  jobId: z.string().min(1),
  note: z.string().max(2000).optional(),
})

// --- Visioconference et hebergement video -----------------------------------
//
// Deux fournisseurs, deux modules, et la meme regle que pour Djomy : rien
// d'autre dans le depot ne connait leur existence.
//
// `null` sans configuration, et c'est un mode de fonctionnement a part entiere :
// la grille s'affiche, on reserve une place, mais aucune salle ne s'ouvre. Les
// ecrans le disent au lieu de montrer un lecteur vide.

const livekitConfig = {
  url: (process.env.LIVEKIT_URL ?? '').trim(),
  apiKey: (process.env.LIVEKIT_API_KEY ?? '').trim(),
  apiSecret: (process.env.LIVEKIT_API_SECRET ?? '').trim(),
}
const livekit = LiveKit.isConfigured(livekitConfig)
  ? new LiveKit(livekitConfig)
  : null

/*
 * Cloudflare Stream : l'hebergement video.
 *
 * Remplace Bunny depuis le 03/10. La raison n'est pas le prix mais le reseau :
 * R2 et Stream sont chez le meme fournisseur, donc faire passer un
 * enregistrement de l'un a l'autre ne traverse pas Internet et ne coute pas
 * d'egress. Un fournisseur de moins, aussi : une facture, un jeton et une console
 * en moins.
 */
const streamConfig = {
  accountId: (process.env.CF_ACCOUNT_ID ?? '').trim(),
  apiToken: (process.env.CF_STREAM_API_TOKEN ?? '').trim(),
  customerCode: (process.env.CF_STREAM_CUSTOMER_CODE ?? '').trim(),
}
const video = CloudflareStream.isConfigured(streamConfig)
  ? new CloudflareStream(streamConfig)
  : null

/*
 * Le depot des enregistrements.
 *
 * Maillon intermediaire oblige : l'egress LiveKit ecrit vers du stockage
 * compatible S3, Cloudflare Stream
 * va chercher une video a une URL. Sans depot configure, **une seance a lieu
 * mais ne laisse pas de rediffusion** — ce qui est un mode acceptable, pas une
 * panne, et c'est pour cela que l'absence ne bloque pas l'ouverture d'une salle.
 */
/*
 * L'assistant Gemini.
 *
 * ⚠ OFFRE PAYANTE OBLIGATOIRE : en offre gratuite, Google se sert des donnees
 * envoyees pour ameliorer ses produits. Voir `shared/ai/models.json` et
 * `scripts/check-gemini.mjs`.
 *
 * `null` sans cle, et c'est un mode a part entiere : les points de controle
 * fonctionnent, le professeur voit ses decomptes, il n'a simplement pas la
 * phrase de synthese.
 */
const geminiConfig = { apiKey: (process.env.GEMINI_API_KEY ?? '').trim() }
const gemini = Gemini.isConfigured(geminiConfig) ? new Gemini(geminiConfig) : null

const recordingsConfig = {
  endpoint: (process.env.R2_ENDPOINT ?? '').trim(),
  bucket: (process.env.R2_RECORDINGS_BUCKET ?? '').trim(),
  accessKey: (process.env.R2_ACCESS_KEY_ID ?? '').trim(),
  secret: (process.env.R2_SECRET_ACCESS_KEY ?? '').trim(),
  // `auto` chez R2, toujours. La variable existe pour un service compatible S3
  // qui exigerait une vraie region.
  region: (process.env.R2_REGION ?? 'auto').trim(),
}
const recordings = R2.isConfigured(recordingsConfig)
  ? new R2(recordingsConfig)
  : null

/*
 * Plus d'avertissement « les URL ne sont pas signees ».
 *
 * Chez Bunny, la signature dependait d'une option de zone qu'on pouvait oublier
 * d'activer, et le serveur journalisait une mise en garde a chaque demarrage.
 * Stream pose `requireSignedURLs` **a l'ingestion de chaque video** : il n'y a
 * plus de reglage a oublier, donc plus rien a avertir.
 */

/**
 * Le jeton d'entree dans une salle.
 *
 * Tout le controle d'acces est ici, parce que LiveKit n'a pas de notion de
 * compte : il fait confiance au jeton que nous signons. Quatre verifications, et
 * aucune n'est superflue :
 *
 *  1. le compte existe et porte une fiche (famille ou professeur) ;
 *  2. l'eleve est **inscrit et paye** — une place retenue sans paiement
 *     n'ouvre pas la salle ;
 *  3. on est dans la fenetre de la seance : un jeton emis trois jours avant
 *     serait une porte ouverte trois jours ;
 *  4. le role decide des droits : le professeur publie, l'eleve ecoute jusqu'a
 *     ce qu'on lui donne la parole.
 */
app.post('/live/sessions/:id/token', async (c) => {
  if (!livekit) {
    return c.json({ error: 'La salle de cours est indisponible pour le moment.' }, 503)
  }

  const sessionId = c.req.param('id')
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const service = asService()
  const { data: seance } = await service
    .from('live_sessions')
    .select(
      'id, starts_at, duration_minutes, status, recording_status, live_courses ( teacher_id )',
    )
    .eq('id', sessionId)
    .maybeSingle()

  if (!seance) return c.json({ error: 'Séance introuvable.' }, 404)
  if (seance.status === 'CANCELLED') {
    return c.json({ error: 'Cette séance est annulée.' }, 409)
  }
  // Terminée par le professeur, la salle est fermée (16/12). Y entrer
  // recréait une salle vide, et la présence s'y comptait après le cours.
  if (seance.status === 'DONE') {
    return c.json({ error: 'Cette séance est terminée.' }, 409)
  }

  // La fenetre : quinze minutes avant le debut, et jusqu'a trente minutes apres
  // la fin. Avant, il n'y a rien a rejoindre ; apres, la salle est fermee et un
  // jeton valable n'aurait plus d'objet.
  const debut = new Date(String(seance.starts_at)).getTime()
  const duree = Number(seance.duration_minutes ?? 90) * 60_000
  const ouverture = debut - 15 * 60_000
  const fermeture = debut + duree + 30 * 60_000
  const maintenant = Date.now()

  if (maintenant < ouverture) {
    return c.json(
      {
        error: 'La salle ouvre quinze minutes avant le début.',
        opensAt: new Date(ouverture).toISOString(),
      },
      409,
    )
  }
  if (maintenant > fermeture) {
    return c.json({ error: 'Cette séance est terminée.' }, 409)
  }

  const lie = seance.live_courses as unknown
  const cours = (Array.isArray(lie) ? lie[0] : lie) as Record<string, unknown> | null

  // Le professeur du cours ?
  const { data: prof } = await service
    .from('teachers')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()
  const estLeProfesseur =
    prof != null && cours != null && prof.id === cours.teacher_id

  /*
   * La place utilisee pour entrer.
   *
   * Elle etait choisie : un compte famille pouvait avoir **deux places sur
   * la meme seance** — deux enfants, deux tablettes, deux paiements — et
   * l'identite LiveKit etant la place et non le compte, entrer avec la place
   * du grand frere deconnectait le grand frere. L'API rendait donc la liste
   * et l'ecran demandait « qui suit le cours ? ».
   *
   * Depuis 0064 l'eleve a son propre compte, et l'index unique
   * `(session_id, student_id)` n'en autorise qu'une. La question ne se pose
   * plus, et la reponse 409 qui la posait est partie avec elle.
   */
  let place: { id: string } | null = null

  if (!estLeProfesseur) {
    const { data: eleve } = await service
      .from('students')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle()
    if (!eleve) {
      return c.json({ error: 'Ce compte ne suit pas cette séance.' }, 403)
    }

    const { data: inscriptions } = await service
      .from('session_enrolments')
      .select('id')
      .eq('session_id', sessionId)
      .eq('student_id', eleve.id as string)
      .eq('status', 'CONFIRMED')

    const places = (inscriptions ?? []).map((ligne) => ({
      id: String(ligne.id),
    }))

    if (places.length === 0) {
      // Une place retenue sans paiement expire au bout de vingt minutes. Ouvrir
      // la salle sur une reservation non payee reviendrait a donner le cours.
      return c.json({ error: 'Votre place n’est pas encore payée.' }, 403)
    }

    // Une seule place possible, donc on la prend. Le client peut encore
    // envoyer `enrolmentId` : on verifie qu'il designe bien la sienne plutot
    // que de l'ignorer en silence.
    const demande = await c.req.json().catch(() => ({}))
    const voulue =
      typeof (demande as Record<string, unknown>).enrolmentId === 'string'
        ? String((demande as Record<string, unknown>).enrolmentId)
        : null

    place = voulue ? (places.find((p) => p.id === voulue) ?? null) : places[0]
    if (!place) {
      return c.json({ error: 'Cette place n’est pas la vôtre.' }, 403)
    }
  }

  const { data: profil } = await service
    .from('profiles')
    .select('first_name, last_name')
    .eq('id', userId)
    .maybeSingle()

  const nom = [profil?.first_name, profil?.last_name]
    .filter((p) => typeof p === 'string' && p !== '')
    .join(' ')

  const jeton = await livekit.joinToken({
    sessionId,
    // La place, ou l'enseignant. Jamais le compte : voir `LiveKit.identityFor`.
    identity: estLeProfesseur
      ? LiveKit.identityFor({ role: 'teacher', teacherId: String(prof!.id) })
      : LiveKit.identityFor({ role: 'student', enrolmentId: place!.id }),
    // Le nom du compte : depuis 0064 c'est celui de l'eleve lui-meme, et
    // c'est ce qui permet au professeur d'appeler quelqu'un dans une classe
    // de quinze.
    name: nom || 'Participant',
    role: estLeProfesseur ? 'teacher' : 'student',
    // Jusqu'a la fermeture de la fenetre, pas plus : un jeton qui traine est une
    // porte ouverte.
    ttlSeconds: Math.max(Math.ceil((fermeture - maintenant) / 1000), 300),
  })

  return c.json({
    token: jeton.token,
    url: jeton.url,
    room: jeton.room,
    role: estLeProfesseur ? 'teacher' : 'student',
    enrolmentId: place?.id ?? null,
    // **Dire qu'on enregistre.** Quinze eleves mineurs filmes pendant 90
    // minutes : qu'ils le sachent n'est pas une option d'affichage. L'ecran le
    // montre a tout le monde, professeur compris.
    recording: seance.recording_status ?? null,
    // L'heure et la duree (28/12) : la salle affiche la fin, et previent
    // vingt minutes avant.
    startsAt: seance.starts_at,
    durationMinutes: Number(seance.duration_minutes ?? 90),
  })
})

/*
 * --- La vie d'une seance, du cote serveur --------------------------------
 *
 *   ouverture ──▶ LIVE, opened_at, egress demarre
 *       │
 *       │  pendant : les webhooks LiveKit ecrivent la presence
 *       ▼
 *   fermeture ──▶ DONE, closed_at, egress arrete, salle videe
 *       │
 *       ▼
 *   egress_ended ──▶ URL signee de R2 ──▶ Stream ingere le fichier
 *       │
 *       ▼
 *   rediffusion lisible par les inscrits
 *
 * Deux principes tiennent cette chaine :
 *
 *   * **le professeur declare, le serveur constate.** L'ouverture est un geste
 *     du professeur ; la presence, la fin de l'egress et le depart d'un eleve
 *     sont constates par LiveKit. Rien de ce qui compte n'est declare par un
 *     client.
 *   * **chaque etape est rejouable.** Un webhook arrive deux fois, un
 *     professeur clique deux fois sur « ouvrir », une connexion tombe au milieu
 *     d'un transfert : aucune de ces situations ne doit produire deux
 *     enregistrements ni deux lignes de presence.
 */

/** La cle de l'objet d'une seance dans le depot. */
const recordingKey = (sessionId: string) => `seances/${sessionId}.mp4`

/**
 * La seance et son professeur, pour les routes qui exigent d'etre le professeur.
 *
 * Rend `null` plutot que de lever : les appelants repondent tous par un code
 * HTTP different selon ce qui manque, et une exception les en empecherait.
 */
async function sessionForTeacher(
  sessionId: string,
  userId: string,
): Promise<
  | { ok: true; session: Record<string, unknown>; teacherId: string }
  | { ok: false; status: 403 | 404; error: string }
> {
  const service = asService()
  const { data: seance } = await service
    .from('live_sessions')
    .select(
      'id, starts_at, duration_minutes, status, opened_at, closed_at, egress_id, recording_video_id, recording_status, live_courses ( id, teacher_id, title, subject_id )',
    )
    .eq('id', sessionId)
    .maybeSingle()

  if (!seance) return { ok: false, status: 404, error: 'Séance introuvable.' }

  const cours = one(seance.live_courses as never) as
    | Record<string, unknown>
    | undefined

  const { data: prof } = await service
    .from('teachers')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()

  if (!prof || !cours || prof.id !== cours.teacher_id) {
    return { ok: false, status: 403, error: 'Cette séance n’est pas la vôtre.' }
  }
  return { ok: true, session: seance, teacherId: String(prof.id) }
}

/**
 * Le professeur ouvre la salle.
 *
 * **Idempotent, et c'est le point.** Un professeur dont le navigateur plante
 * rouvre la page et reclique : la seance est deja `LIVE` et l'egress tourne
 * toujours — il tourne sur le serveur LiveKit, pas dans son navigateur. Demarrer
 * un second egress ecrirait sur la meme cle et perdrait la premiere moitie du
 * cours. La reponse est donc la meme qu'au premier appel, sans rien recommencer.
 */
app.post('/live/sessions/:id/open', async (c) => {
  if (!livekit) {
    return c.json({ error: 'La salle de cours est indisponible pour le moment.' }, 503)
  }
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const acces = await sessionForTeacher(c.req.param('id'), userId)
  if (!acces.ok) return c.json({ error: acces.error }, acces.status)

  const seance = acces.session
  const sessionId = String(seance.id)
  if (seance.status === 'CANCELLED') {
    return c.json({ error: 'Cette séance est annulée.' }, 409)
  }
  // Terminée, elle ne se rouvre pas (16/12) : rouvrir la repassait en direct,
  // les élèves lisaient « Rejoindre maintenant », et la suite n'était pas
  // enregistrée.
  if (seance.status === 'DONE') {
    return c.json({ error: 'Cette séance est terminée.' }, 409)
  }

  // Meme fenetre que pour le jeton d'entree : ouvrir trois jours avant n'aurait
  // pas de sens, et la valeur unique evite qu'un professeur puisse ouvrir une
  // salle que ses eleves ne peuvent pas rejoindre.
  const debut = new Date(String(seance.starts_at)).getTime()
  const duree = Number(seance.duration_minutes ?? 90) * 60_000
  const maintenant = Date.now()
  if (maintenant < debut - 15 * 60_000) {
    return c.json(
      {
        error: 'La salle ouvre quinze minutes avant le début.',
        opensAt: new Date(debut - 15 * 60_000).toISOString(),
      },
      409,
    )
  }
  if (maintenant > debut + duree + 30 * 60_000) {
    return c.json({ error: 'Cette séance est terminée.' }, 409)
  }

  const service = asService()
  const dejaOuverte = seance.opened_at != null
  let egressId = (seance.egress_id as string | null) ?? null
  let etatEnregistrement =
    (seance.recording_status as string | null) ?? null

  if (!egressId && recordings && video) {
    // L'enregistrement est un confort, pas la seance. Si l'egress refuse de
    // demarrer, le cours a lieu quand meme : l'erreur est journalisee et la
    // salle s'ouvre. L'inverse — refuser d'ouvrir parce qu'on ne peut pas
    // enregistrer — annulerait un cours paye pour une rediffusion.
    try {
      egressId = await livekit.startRecording({
        sessionId,
        s3: recordings.egressTarget,
        filename: recordingKey(sessionId),
      })
      etatEnregistrement = 'RECORDING'
    } catch (cause) {
      console.error('[live] egress non demarre', sessionId, cause)
      etatEnregistrement = 'FAILED'
    }
  }

  await service
    .from('live_sessions')
    .update({
      status: 'LIVE',
      opened_at: dejaOuverte ? seance.opened_at : new Date().toISOString(),
      room_name: LiveKit.roomFor(sessionId),
      egress_id: egressId,
      recording_status: etatEnregistrement,
      updated_at: new Date().toISOString(),
    })
    .eq('id', sessionId)

  return c.json({
    status: 'LIVE',
    alreadyOpen: dejaOuverte,
    recording: etatEnregistrement,
  })
})

/**
 * Le professeur ferme la salle.
 *
 * Trois gestes dans cet ordre, et l'ordre compte : **arreter l'egress avant de
 * vider la salle**. Supprimer la salle d'abord ferait finir l'egress sur une
 * salle vide, et selon le moment le fichier pourrait se terminer sur quelques
 * secondes de noir.
 */
app.post('/live/sessions/:id/close', async (c) => {
  if (!livekit) {
    return c.json({ error: 'La salle de cours est indisponible pour le moment.' }, 503)
  }
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const acces = await sessionForTeacher(c.req.param('id'), userId)
  if (!acces.ok) return c.json({ error: acces.error }, acces.status)

  const seance = acces.session
  const sessionId = String(seance.id)
  const egressId = (seance.egress_id as string | null) ?? null
  let etat = (seance.recording_status as string | null) ?? null

  if (egressId && etat === 'RECORDING') {
    try {
      await livekit.stopRecording(egressId)
      // `TRANSFERRING` et non `READY` : le fichier existe, mais il n'est pas
      // encore chez Stream. C'est le webhook `egress_ended` qui declenchera
      // copie, et ce peut etre une minute plus tard.
      etat = 'TRANSFERRING'
    } catch (cause) {
      console.error('[live] egress non arrete', sessionId, cause)
    }
  }

  try {
    await livekit.closeRoom(sessionId)
  } catch (cause) {
    // Une salle deja vide n'existe plus chez LiveKit : l'erreur est normale et
    // ne doit pas empecher la seance d'etre marquee terminee.
    console.warn('[live] salle deja fermee', sessionId, cause)
  }

  await closeDanglingAttendance(sessionId)

  await asService()
    .from('live_sessions')
    .update({
      status: 'DONE',
      closed_at: new Date().toISOString(),
      recording_status: etat,
      updated_at: new Date().toISOString(),
    })
    .eq('id', sessionId)

  return c.json({ status: 'DONE', recording: etat })
})

/**
 * Ferme les lignes de presence restees ouvertes sur une seance.
 *
 * Appelee a la fermeture et sur `room_finished`. Une ligne ouverte pour toujours
 * ne compte jamais ses minutes, et le temps de cours du parent resterait a zero
 * pour un cours entierement suivi.
 */
/**
 * Donner ou reprendre la parole (16/12). Les règles sont dans `_lib/parole.ts`.
 *
 * Le professeur de la séance donne et reprend. Un élève peut seulement rendre
 * la parole qu'on lui a donnée, à lui et à personne d'autre : sans cela, un
 * élève couperait le micro d'un camarade.
 *
 * L'inscription est vérifiée en base, pas seulement l'identité : `place-` suivi
 * d'un identifiant se fabrique, une place payée de CETTE séance, non.
 */
app.post('/live/sessions/:id/parole', async (c) => {
  if (!livekit) {
    return c.json({ error: 'La salle de cours est indisponible pour le moment.' }, 503)
  }
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const sessionId = c.req.param('id')
  const corps = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
  const identite = corps.identity
  const parole = corps.parole === true
  const place = placeDeLIdentite(identite)
  if (!place) return c.json({ error: 'Cet élève n’est pas dans la salle.' }, 400)

  const { data: inscription } = await asService()
    .from('session_enrolments')
    .select('id, status, students ( user_id )')
    .eq('id', place)
    .eq('session_id', sessionId)
    .maybeSingle()
  if (!inscription || inscription.status !== 'CONFIRMED') {
    return c.json({ error: 'Cet élève n’a pas de place dans cette séance.' }, 404)
  }

  const acces = await sessionForTeacher(sessionId, userId)
  if (!acces.ok) {
    const eleve = one(inscription.students as never) as
      | { user_id?: string }
      | undefined
    const rendSaPropreParole = !parole && eleve?.user_id === userId
    if (!rendSaPropreParole) {
      return c.json({ error: 'Seul le professeur donne la parole.' }, 403)
    }
  }

  try {
    if (parole) {
      const presents = await livekit.droits(sessionId)
      for (const autre of aQuiLaReprendre(presents, String(identite))) {
        await livekit.changerLesDroits(sessionId, autre, droitsDeLEleve(false))
      }
    }
    await livekit.changerLesDroits(sessionId, String(identite), droitsDeLEleve(parole))
  } catch (cause) {
    if (cause instanceof LiveKitError && cause.status === 404) {
      return c.json({ error: 'L’élève n’est plus dans la salle.' }, 409)
    }
    console.error('[live] parole', sessionId, cause)
    return c.json(
      {
        error: parole
          ? 'La parole n’a pas pu être donnée. Réessayez.'
          : 'La parole n’a pas pu être reprise. Réessayez.',
      },
      502,
    )
  }

  return c.json({ identity: String(identite), parole })
})

async function closeDanglingAttendance(sessionId: string): Promise<number> {
  const service = asService()
  const { data: ouvertes } = await service
    .from('session_attendance')
    .select('id, joined_at')
    .eq('session_id', sessionId)
    .is('left_at', null)

  const fin = new Date()
  for (const ligne of ouvertes ?? []) {
    await service
      .from('session_attendance')
      .update({
        left_at: fin.toISOString(),
        minutes: minutesBetween(String(ligne.joined_at), fin),
      })
      .eq('id', ligne.id as string)
  }
  return (ouvertes ?? []).length
}

/** Minutes entieres entre deux instants, jamais negatives. */
function minutesBetween(depuis: string, jusqu: Date): number {
  const debut = new Date(depuis).getTime()
  if (!Number.isFinite(debut)) return 0
  return Math.max(0, Math.floor((jusqu.getTime() - debut) / 60_000))
}

/**
 * Les webhooks LiveKit — la source de verite de la presence.
 *
 * Signature verifiee avant toute lecture du corps, et **reponse 200 meme sur un
 * evenement qu'on ignore** : un webhook non acquitte est reessaye, et une file
 * de reessais sur des evenements qui ne nous interessent pas finirait par
 * retarder ceux qui comptent.
 */
app.post('/live/webhooks/livekit', async (c) => {
  if (!livekit) return c.json({ error: 'Non configuré.' }, 503)

  const rawBody = await c.req.text()
  let evenement: LiveKitEvent
  try {
    evenement = await livekit.verifyWebhook(
      c.req.header('Authorization'),
      rawBody,
    )
  } catch {
    // Aucun detail : un message precis aiderait a fabriquer une signature
    // valable.
    return c.json({ error: 'Signature invalide.' }, 401)
  }

  const sessionId = sessionFromRoom(evenement.room?.name)
  const service = asService()

  switch (evenement.event) {
    case 'participant_joined': {
      if (!sessionId) break
      const identite = evenement.participant?.identity ?? ''
      const qui = LiveKit.parseIdentity(identite)
      if (!qui) break

      const userId = await accountBehind(qui)
      if (!userId) break

      // Une reconnexion est un nouveau `participant_joined`. On ferme la ligne
      // precedente avant d'ouvrir, sinon l'index unique refuse l'insertion et la
      // presence du reste du cours est perdue.
      const cle = qui.role === 'student' ? qui.enrolmentId : null
      const fermeture = service
        .from('session_attendance')
        .update({ left_at: new Date().toISOString() })
        .eq('session_id', sessionId)
        .is('left_at', null)
      await (cle
        ? fermeture.eq('enrolment_id', cle)
        : fermeture.eq('user_id', userId).is('enrolment_id', null))

      await service.from('session_attendance').insert({
        session_id: sessionId,
        user_id: userId,
        enrolment_id: cle,
        joined_at: new Date().toISOString(),
      })
      break
    }

    case 'participant_left': {
      if (!sessionId) break
      const qui = LiveKit.parseIdentity(evenement.participant?.identity ?? '')
      if (!qui) break

      const requete = service
        .from('session_attendance')
        .select('id, joined_at')
        .eq('session_id', sessionId)
        .is('left_at', null)

      const { data: lignes } = await (qui.role === 'student'
        ? requete.eq('enrolment_id', qui.enrolmentId)
        : requete.is('enrolment_id', null))

      const fin = new Date()
      for (const ligne of lignes ?? []) {
        await service
          .from('session_attendance')
          .update({
            left_at: fin.toISOString(),
            minutes: minutesBetween(String(ligne.joined_at), fin),
          })
          .eq('id', ligne.id as string)
      }
      break
    }

    case 'room_finished': {
      if (!sessionId) break
      await closeDanglingAttendance(sessionId)
      // Si le professeur a ferme son onglet sans cliquer sur « terminer », la
      // salle finit quand meme : la seance doit basculer en `DONE`, sinon elle
      // reste `LIVE` dans la grille de tout le monde.
      const { data: seance } = await service
        .from('live_sessions')
        .select('status, closed_at')
        .eq('id', sessionId)
        .maybeSingle()
      if (seance && seance.status !== 'CANCELLED' && seance.closed_at == null) {
        await service
          .from('live_sessions')
          .update({
            status: 'DONE',
            closed_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', sessionId)
      }
      break
    }

    case 'egress_ended': {
      await handleEgressEnded(evenement)
      break
    }

    default:
      break
  }

  return c.json({ received: true })
})

/**
 * Le compte derriere une identite LiveKit.
 *
 * Une place mene a son parent, un professeur a son compte. C'est la colonne
 * `user_id` de la presence : savoir *qui s'est connecte*, en plus de *quelle
 * place* a ete utilisee.
 */
async function accountBehind(
  qui:
    | { role: 'student'; enrolmentId: string }
    | { role: 'teacher'; teacherId: string },
): Promise<string | null> {
  const service = asService()
  if (qui.role === 'teacher') {
    const { data } = await service
      .from('teachers')
      .select('user_id')
      .eq('id', qui.teacherId)
      .maybeSingle()
    return (data?.user_id as string | null) ?? null
  }
  const { data } = await service
    .from('session_enrolments')
    .select('students ( user_id )')
    .eq('id', qui.enrolmentId)
    .maybeSingle()
  const eleve = one(data?.students as never) as Record<string, unknown> | undefined
  return (eleve?.user_id as string | null) ?? null
}

/**
 * L'egress a fini : faire passer le fichier de R2 a Cloudflare Stream.
 *
 * **Pourquoi une URL signee de deux heures.** Stream telecharge le fichier depuis
 * ses serveurs ; il lui faut donc une adresse accessible depuis l'extérieur. Un
 * depot public rendrait chaque enregistrement telechargeable par qui devine un
 * nom de fichier — et un nom de fichier derive d'un identifiant de seance se
 * devine. Deux heures suffisent largement pour 90 minutes de video, et passe ce
 * delai le lien ne vaut plus rien.
 */
async function handleEgressEnded(evenement: LiveKitEvent): Promise<void> {
  const info = evenement.egressInfo ?? {}
  const egressId = info.egress_id ?? info.egressId
  if (!egressId) return

  const service = asService()
  const { data: seance } = await service
    .from('live_sessions')
    .select('id, recording_status, recording_video_id, live_courses ( title )')
    .eq('egress_id', egressId)
    .maybeSingle()
  if (!seance) return

  const sessionId = String(seance.id)

  // Rejouabilite : LiveKit reessaie un webhook non acquitte, et une deuxieme
  // copie creerait une deuxieme video facturee chez Stream.
  if (seance.recording_video_id) return

  if (!recordings || !video) {
    await service
      .from('live_sessions')
      .update({ recording_status: 'FAILED' })
      .eq('id', sessionId)
    return
  }

  if (info.status === 'EGRESS_FAILED' || info.status === 'EGRESS_ABORTED') {
    console.error('[live] egress en echec', sessionId, info.status)
    await service
      .from('live_sessions')
      .update({ recording_status: 'FAILED' })
      .eq('id', sessionId)
    return
  }

  try {
    const cours = one(seance.live_courses as never) as
      | Record<string, unknown>
      | undefined
    const titre = `${(cours?.title as string) ?? 'Cours en direct'} — ${new Date().toLocaleDateString('fr-FR')}`

    /*
     * Une seule demande au lieu de deux.
     *
     * Bunny demandait de creer la video puis de lui dire ou aller la chercher :
     * entre les deux appels, une video vide existait, et un echec du second
     * laissait une coquille a nettoyer. Stream prend l'URL d'emblee.
     *
     * L'URL pre-signee vaut deux heures — le temps de l'ingestion — puis ne vaut
     * plus rien. Le depot R2 reste prive : un dossier public rendrait chaque
     * seance de 90 minutes telechargeable par qui devine un nom de fichier.
     */
    const source = await recordings.presign({
      method: 'GET',
      key: recordingKey(sessionId),
      expiresInSeconds: 2 * 3600,
    })
    const videoId = await video.ingestFromUrl({ url: source, name: titre })

    await service
      .from('live_sessions')
      .update({
        recording_video_id: videoId,
        // Toujours `TRANSFERRING` : Stream a accepte la demande, il n'a pas fini
        // de transcoder en HLS multi-debits. C'est
        // `/live/sessions/:id/replay` qui constatera la disponibilite, au moment
        // ou quelqu'un la demande.
        recording_status: 'TRANSFERRING',
        updated_at: new Date().toISOString(),
      })
      .eq('id', sessionId)
  } catch (cause) {
    console.error('[live] transfert vers Stream echoue', sessionId, cause)
    await service
      .from('live_sessions')
      .update({ recording_status: 'FAILED' })
      .eq('id', sessionId)
  }
}

/*
 * --- Les points de controle d'une seance ----------------------------------
 *
 *   le professeur ouvre le module N ──▶ 3 boutons chez les eleves, 10 s
 *                                              │
 *                                              ▼
 *                  le professeur ferme ──▶ decompte ──▶ resume par Gemini
 *                                              │
 *                                              ▼
 *                        « 4 eleves sur 15 n'ont pas suivi : reprendre »
 *
 * C'est ce qui distingue ce format d'une video. Dans une classe de quinze
 * adolescents, personne ne dit « je n'ai pas compris » — trois boutons et dix
 * secondes, si.
 *
 * Deux regles tiennent la chose :
 *
 *   * **anonyme pour la classe, nominatif pour le seul professeur.** Un eleve
 *     qui sait que sa reponse s'affiche devant quatorze camarades repond
 *     « oui », et le point de controle ne sert plus a rien ;
 *   * **le resume est une aide, pas une note.** Il n'entre dans aucun score, et
 *     Gemini ne recoit **aucune donnee personnelle** : une matiere, un numero de
 *     module, trois nombres.
 */

/** Le module en cours et son titre, tels que le professeur les declare. */
const checkpointSchema = z.object({
  moduleIndex: z.number().int().min(0).max(3),
  // Jamais un nom de personne : ce champ part dans l'invite envoyee a Google.
  topic: z.string().max(120).optional(),
})

const answerSchema = z.object({
  answer: z.enum(['YES', 'NO', 'PARTLY']),
})

/**
 * Le professeur ouvre le point de controle d'un module.
 *
 * **Rejouable.** Un professeur qui clique deux fois, ou dont le navigateur a
 * plante, retrouve le meme point de controle : la contrainte
 * `unique (session_id, module_index)` l'impose, et en ouvrir un second
 * scinderait les reponses en deux decomptes dont aucun ne serait vrai.
 */
app.post('/live/sessions/:id/checkpoints', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const parsed = checkpointSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) {
    return c.json({ error: 'Module non précisé (0 à 3).' }, 400)
  }

  const acces = await sessionForTeacher(c.req.param('id'), userId)
  if (!acces.ok) return c.json({ error: acces.error }, acces.status)

  const sessionId = String(acces.session.id)
  const service = asService()

  // Deja ouvert ? On le rend tel quel. Le professeur voit le meme panneau, et
  // les reponses deja donnees ne sont pas perdues.
  const { data: existant } = await service
    .from('session_checkpoints')
    .select('id, module_index, opened_at, closed_at')
    .eq('session_id', sessionId)
    .eq('module_index', parsed.data.moduleIndex)
    .maybeSingle()

  if (existant) {
    return c.json({
      id: existant.id,
      moduleIndex: existant.module_index,
      openedAt: existant.opened_at,
      closedAt: existant.closed_at,
      reopened: true,
    })
  }

  const { data: cree, error } = await service
    .from('session_checkpoints')
    .insert({
      session_id: sessionId,
      module_index: parsed.data.moduleIndex,
    })
    .select('id, module_index, opened_at')
    .single()

  if (error || !cree) {
    return c.json({ error: 'Le point de contrôle n’a pas pu s’ouvrir.' }, 500)
  }

  return c.json({
    id: cree.id,
    moduleIndex: cree.module_index,
    openedAt: cree.opened_at,
    closedAt: null,
    reopened: false,
  })
})

/**
 * Un eleve repond.
 *
 * Trois verifications, et la troisieme est celle qu'on oublie : la place est la
 * sienne, elle est **payee**, et le vote est **encore ouvert**. Repondre a un
 * module ferme depuis une heure rendrait faux le resume deja lu par le
 * professeur.
 */
app.post('/live/checkpoints/:id/answer', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const parsed = answerSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) {
    return c.json({ error: 'Réponse attendue : YES, NO ou PARTLY.' }, 400)
  }

  const checkpointId = c.req.param('id')
  const service = asService()

  const { data: point } = await service
    .from('session_checkpoints')
    .select('id, session_id, closed_at')
    .eq('id', checkpointId)
    .maybeSingle()

  if (!point) return c.json({ error: 'Point de contrôle introuvable.' }, 404)
  if (point.closed_at != null) {
    return c.json({ error: 'Ce module est terminé.' }, 409)
  }

  const { data: parent } = await service
    .from('students')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()
  if (!parent) {
    return c.json({ error: 'Ce compte ne suit pas cette séance.' }, 403)
  }

  const { data: places } = await service
    .from('session_enrolments')
    .select('id')
    .eq('session_id', point.session_id as string)
    .eq('student_id', parent.id as string)
    .eq('status', 'CONFIRMED')

  const liste = places ?? []
  if (liste.length === 0) {
    return c.json({ error: 'Votre place n’est pas encore payée.' }, 403)
  }

  // Deux enfants sur la meme seance : chacun repond pour sa place. Le client
  // indique laquelle, comme pour le jeton d'entree.
  const demande = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
  const voulue = typeof demande.enrolmentId === 'string' ? demande.enrolmentId : null
  const place = voulue
    ? liste.find((p) => p.id === voulue)
    : liste.length === 1
      ? liste[0]
      : null

  if (!place) {
    return c.json(
      {
        error: 'Plusieurs places sur cette séance : indiquez qui répond.',
        choices: liste.map((p) => ({ enrolmentId: p.id })),
      },
      409,
    )
  }

  // `upsert` sur la cle primaire : une reponse se donne une fois, mais un
  // double envoi (bouton tapote deux fois sur un reseau lent) ne doit pas
  // echouer sous les yeux de l'eleve.
  const { error } = await service.from('checkpoint_answers').upsert(
    {
      checkpoint_id: checkpointId,
      enrolment_id: place.id as string,
      answer: parsed.data.answer,
    },
    { onConflict: 'checkpoint_id,enrolment_id' },
  )

  if (error) {
    return c.json({ error: 'La réponse n’a pas pu être enregistrée.' }, 500)
  }
  return c.json({ recorded: true, answer: parsed.data.answer })
})

/**
 * Le professeur ferme le vote, et recoit le resume.
 *
 * La fermeture et le resume sont **un seul geste** : un resume demande
 * separement serait demande trop tard — la pause dure cinq minutes.
 *
 * Si Gemini n'est pas configure ou refuse, le decompte est rendu quand meme. Le
 * professeur a besoin des chiffres ; la phrase est un supplement, et perdre les
 * deux pour un incident chez Google serait absurde.
 */
app.post('/live/checkpoints/:id/close', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const checkpointId = c.req.param('id')
  const service = asService()

  const { data: point } = await service
    .from('session_checkpoints')
    .select(
      'id, session_id, module_index, closed_at, summary, live_sessions ( live_course_id, live_courses ( teacher_id, title, subjects ( name ), levels ( name ) ) )',
    )
    .eq('id', checkpointId)
    .maybeSingle()

  if (!point) return c.json({ error: 'Point de contrôle introuvable.' }, 404)

  const acces = await sessionForTeacher(String(point.session_id), userId)
  if (!acces.ok) return c.json({ error: acces.error }, acces.status)

  const { data: reponses } = await service
    .from('checkpoint_answers')
    .select('answer')
    .eq('checkpoint_id', checkpointId)

  const decompte = { yes: 0, partly: 0, no: 0 }
  for (const ligne of reponses ?? []) {
    if (ligne.answer === 'YES') decompte.yes += 1
    else if (ligne.answer === 'PARTLY') decompte.partly += 1
    else if (ligne.answer === 'NO') decompte.no += 1
  }

  // Deja ferme : on rend l'etat enregistre sans rappeler Gemini. Un second appel
  // paierait une deuxieme fois pour la meme phrase.
  if (point.closed_at != null) {
    return c.json({
      closedAt: point.closed_at,
      counts: decompte,
      summary: point.summary,
      alreadyClosed: true,
    })
  }

  const ferme = new Date().toISOString()
  let resume: string | null = null

  if (gemini && decompte.yes + decompte.partly + decompte.no > 0) {
    const seance = one(point.live_sessions as never) as
      | Record<string, unknown>
      | undefined
    const cours = one(seance?.live_courses as never) as
      | Record<string, unknown>
      | undefined
    const matiere = one(cours?.subjects as never) as
      | Record<string, unknown>
      | undefined
    const niveau = one(cours?.levels as never) as
      | Record<string, unknown>
      | undefined

    try {
      resume = await gemini.summariseCheckpoint({
        subject: (matiere?.name as string) ?? 'Cours',
        level: (niveau?.name as string) ?? '',
        moduleIndex: Number(point.module_index ?? 0),
        yes: decompte.yes,
        partly: decompte.partly,
        no: decompte.no,
      })
    } catch (cause) {
      // Journalise, jamais remonte tel quel : un message de Google au milieu
      // d'un cours n'aide personne.
      console.error('[checkpoint] resume indisponible', checkpointId, cause)
    }
  }

  await service
    .from('session_checkpoints')
    .update({ closed_at: ferme, summary: resume })
    .eq('id', checkpointId)

  return c.json({
    closedAt: ferme,
    counts: decompte,
    summary: resume,
    alreadyClosed: false,
  })
})

/**
 * L'etat des points de controle d'une seance.
 *
 * **Deux reponses tres differentes selon qui demande**, et c'est le coeur de la
 * regle d'anonymat :
 *
 *   * le **professeur** recoit les decomptes et les resumes — c'est son panneau
 *     « ce qui bloque » ;
 *   * un **eleve** recoit seulement : y a-t-il un vote ouvert, et ai-je deja
 *     repondu. Jamais le decompte, jamais la reponse d'un autre. Lui montrer
 *     « 11 sur 15 ont compris » lui dirait aussi qu'il est dans les quatre.
 */
app.get('/live/sessions/:id/checkpoints', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const sessionId = c.req.param('id')
  const service = asService()

  const { data: points } = await service
    .from('session_checkpoints')
    .select('id, module_index, opened_at, closed_at, summary')
    .eq('session_id', sessionId)
    .order('module_index', { ascending: true })

  const liste = points ?? []

  const { data: prof } = await service
    .from('teachers')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()

  const { data: seance } = await service
    .from('live_sessions')
    .select('live_courses ( teacher_id )')
    .eq('id', sessionId)
    .maybeSingle()
  const cours = one(seance?.live_courses as never) as
    | Record<string, unknown>
    | undefined
  const estLeProfesseur =
    prof != null && cours != null && prof.id === cours.teacher_id

  if (estLeProfesseur) {
    const decomptes = new Map<string, { yes: number; partly: number; no: number }>()
    if (liste.length > 0) {
      const { data: reponses } = await service
        .from('checkpoint_answers')
        .select('checkpoint_id, answer')
        .in(
          'checkpoint_id',
          liste.map((p) => p.id as string),
        )
      for (const ligne of reponses ?? []) {
        const cle = String(ligne.checkpoint_id)
        const total = decomptes.get(cle) ?? { yes: 0, partly: 0, no: 0 }
        if (ligne.answer === 'YES') total.yes += 1
        else if (ligne.answer === 'PARTLY') total.partly += 1
        else if (ligne.answer === 'NO') total.no += 1
        decomptes.set(cle, total)
      }
    }

    return c.json({
      role: 'teacher',
      checkpoints: liste.map((point) => ({
        id: point.id,
        moduleIndex: point.module_index,
        openedAt: point.opened_at,
        closedAt: point.closed_at,
        summary: point.summary,
        counts: decomptes.get(String(point.id)) ?? { yes: 0, partly: 0, no: 0 },
      })),
    })
  }

  // Cote eleve : ses places, pour savoir ce qu'il a deja repondu.
  const { data: parent } = await service
    .from('students')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()
  if (!parent) return c.json({ role: 'student', checkpoints: [] })

  const { data: places } = await service
    .from('session_enrolments')
    .select('id')
    .eq('session_id', sessionId)
    .eq('student_id', parent.id as string)
    .eq('status', 'CONFIRMED')

  const ids = (places ?? []).map((p) => p.id as string)
  const miennes = new Map<string, string>()
  if (ids.length > 0 && liste.length > 0) {
    const { data: reponses } = await service
      .from('checkpoint_answers')
      .select('checkpoint_id, answer, enrolment_id')
      .in(
        'checkpoint_id',
        liste.map((p) => p.id as string),
      )
      .in('enrolment_id', ids)
    for (const ligne of reponses ?? []) {
      miennes.set(String(ligne.checkpoint_id), String(ligne.answer))
    }
  }

  return c.json({
    role: 'student',
    enrolmentIds: ids,
    checkpoints: liste.map((point) => ({
      id: point.id,
      moduleIndex: point.module_index,
      openedAt: point.opened_at,
      closedAt: point.closed_at,
      // Ni decompte ni resume : voir l'en-tete de cette route.
      myAnswer: miennes.get(String(point.id)) ?? null,
    })),
  })
})

/**
 * Les seances d'une famille : celles a venir, et celles deja suivies.
 *
 * --- Pourquoi cette route existe ------------------------------------------
 *
 * Sans elle, la grille publique ne montre que les seances **a venir**. Une
 * famille qui a paye le cours de mardi n'a aucun endroit ou le retrouver
 * mercredi — ni pour voir la rediffusion, ni pour verifier ce qu'elle a paye. Un
 * cours achete qu'on ne retrouve pas est un remboursement demande.
 *
 * Les inscriptions `PENDING` y figurent aussi, et c'est voulu : une place retenue
 * dont le paiement n'est pas passe doit se voir, sinon la personne croit avoir
 * paye et se presente a 18 h devant une porte fermee.
 */
app.get('/live/my-sessions', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const service = asService()
  const { data: parent } = await service
    .from('students')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()

  // Un compte enseignant n'a pas de fiche famille : liste vide, pas une erreur.
  // Ses cours a lui se lisent par `/live/courses`.
  if (!parent) return c.json([])

  const { data, error } = await service
    .from('session_enrolments')
    .select(
      'id, status, holds_until, live_sessions ( id, slot_id, starts_at, duration_minutes, status, seats_taken, recording_status, recording_video_id, live_courses ( id, title, price, seats, labo, teacher_id, subjects ( id, name, code ), levels ( id, name, code, category ) ) )',
    )
    .eq('student_id', parent.id as string)
    .order('created_at', { ascending: false })
    .limit(60)

  if (error) return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)

  const lignes = (data ?? []).flatMap((inscription) => {
    const seance = one(inscription.live_sessions as never) as
      | Record<string, unknown>
      | undefined
    if (!seance) return []
    const cours = one(seance.live_courses as never) as
      | Record<string, unknown>
      | undefined
    const matiere = one(cours?.subjects as never) as
      | Record<string, unknown>
      | undefined
    const niveau = one(cours?.levels as never) as
      | Record<string, unknown>
      | undefined

    return [
      {
        enrolmentId: String(inscription.id),
        enrolmentStatus: String(inscription.status),
        holdsUntil: (inscription.holds_until as string | null) ?? null,
        sessionId: String(seance.id),
        slotId: String(seance.slot_id ?? ''),
        startsAt: String(seance.starts_at),
        durationMinutes: Number(seance.duration_minutes ?? 90),
        // Rempli plus bas, une fois toutes les places connues : « 52 » pour
        // « 52 minutes sur 60 ». Zero avant la seance.
        minutesAttended: 0,
        status: String(seance.status),
        // L'etat de l'enregistrement, pour que l'ecran sache s'il doit proposer
        // une rediffusion ou expliquer qu'il n'y en aura pas. **Pas
        // l'identifiant de la video** : il n'est pas lisible sans signature, et
        // le donner inviterait a le faire fuir.
        replay: seance.recording_video_id
          ? ((seance.recording_status as string | null) ?? 'TRANSFERRING')
          : null,
        courseId: cours ? String(cours.id) : '',
        title: (cours?.title as string | null) ?? null,
        // L'exercice de labo joint par le professeur (0123), ou null.
        labo: (cours?.labo as string | null) ?? null,
        price: Number(cours?.price ?? 0),
        subject: matiere
          ? { id: String(matiere.id), name: String(matiere.name) }
          : null,
        level: niveau
          ? { id: String(niveau.id), name: String(niveau.name) }
          : null,
      },
    ]
  })

  /*
   * Les minutes suivies, par place.
   *
   * --- Pourquoi une seconde requete et non une jointure --------------
   *
   * `attendance_detail` porte une ligne **par entree en salle**, pas par
   * place : un enfant qui perd le reseau et revient en a deux, et il faut
   * les additionner. Une jointure rendrait la place en double et le reste de
   * la fiche avec elle.
   *
   * Une requete pour toutes les places a la fois, et non une par seance :
   * quinze seances feraient quinze allers-retours sur une connexion lente.
   */
  const places = lignes.map((l) => l.enrolmentId)
  const minutesParPlace = new Map<string, number>()
  if (places.length > 0) {
    const { data: presences } = await service
      .from('attendance_detail')
      .select('enrolment_id, minutes')
      .in('enrolment_id', places)

    for (const ligne of presences ?? []) {
      const place = String(ligne.enrolment_id)
      minutesParPlace.set(
        place,
        (minutesParPlace.get(place) ?? 0) + Number(ligne.minutes ?? 0),
      )
    }
  }

  for (const ligne of lignes) {
    /*
     * Zero quand la seance n'a pas encore eu lieu, et c'est juste : il n'y a
     * rien a montrer avant. L'ecran s'en sert pour n'afficher la preuve que
     * sur les seances passees.
     *
     * Jamais plus que la duree : une ligne de presence qui reste ouverte
     * apres la fin du cours donnerait « 94 minutes sur 90 », ce qui se lit
     * comme une erreur de compte et ruine la confiance dans le chiffre.
     */
    ligne.minutesAttended = Math.min(
      minutesParPlace.get(ligne.enrolmentId) ?? 0,
      ligne.durationMinutes,
    )
  }

  // La plus proche d'abord parmi celles a venir, puis les passees de la plus
  // recente a la plus ancienne : c'est l'ordre dans lequel on les cherche.
  const maintenant = Date.now()
  lignes.sort((a, b) => {
    const da = new Date(a.startsAt).getTime()
    const db = new Date(b.startsAt).getTime()
    const aVenirA = da >= maintenant
    const aVenirB = db >= maintenant
    if (aVenirA !== aVenirB) return aVenirA ? -1 : 1
    return aVenirA ? da - db : db - da
  })

  return c.json(lignes)
})

/**
 * Qui suit un cours en ce moment.
 *
 * --- Pourquoi par le serveur et non en lecture directe -------------------
 *
 * La vue `attendance_detail` est en `security_invoker` : un client pourrait la
 * lire directement sans rien voir de plus que ce que la politique lui ouvre. Le
 * passage par ici n'est donc pas une question de securite mais de **nombre
 * d'implementations** : le bandeau du site, celui de l'application Flutter et
 * tout ecran a venir lisent la meme reponse, construite une fois. Un cumul de
 * minutes recalcule dans chaque client finirait par donner deux chiffres
 * differents pour la meme semaine, et c'est le chiffre qu'un parent regarde.
 *
 * **Ce que cette route ne rend jamais : rien qui touche a l'image.** Un parent
 * voit que son enfant suit un cours et depuis combien de temps. C'est une
 * presence, pas une surveillance video, et la distinction se tient ici autant
 * que dans le dessin de l'ecran.
 */
app.get('/live/presence', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  // Sous le jeton de l'appelant : c'est la politique de `session_attendance`
  // qui decide ce qu'il voit, et elle ne lui ouvre que les siens.
  const { data, error } = await asUser(tokenOf(c))
    .from('attendance_detail')
    .select(
      'id, session_id, student_name, subject_name, course_title, minutes_so_far, starts_at',
    )
    .is('left_at', null)
    .order('joined_at', { ascending: true })

  if (error) return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)

  return c.json(
    (data ?? []).map((ligne) => ({
      id: String(ligne.id),
      sessionId: String(ligne.session_id),
      studentName: (ligne.student_name as string | null) ?? undefined,
      subjectName: (ligne.subject_name as string | null) ?? undefined,
      courseTitle: (ligne.course_title as string | null) ?? undefined,
      minutes: Number(ligne.minutes_so_far ?? 0),
      startsAt: String(ligne.starts_at),
    })),
  )
})

/**
 * Le temps de cours cumule.
 *
 * Par defaut depuis lundi : c'est la semaine telle qu'une famille la compte, et
 * « cette semaine » doit dire la meme chose un vendredi qu'un dimanche. Le
 * dimanche appartient a la semaine qui finit, pas a celle qui commence — d'ou le
 * decalage sur `getUTCDay() === 0`.
 */
app.get('/live/study-minutes', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const demande = c.req.query('since')
  const depuis = demande && !Number.isNaN(Date.parse(demande))
    ? new Date(demande)
    : startOfWeek(new Date())

  const { data, error } = await asUser(tokenOf(c))
    .from('attendance_detail')
    .select('session_id, subject_name, minutes, minutes_so_far')
    .gte('joined_at', depuis.toISOString())

  if (error) return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)

  const lignes = data ?? []
  const parMatiere = new Map<string, number>()
  const seances = new Set<string>()
  let total = 0

  for (const ligne of lignes) {
    // `minutes_so_far` couvre la seance en cours ; `minutes` les terminees. La
    // vue rend la seconde dans la premiere quand la ligne est fermee, donc une
    // seule lecture suffit.
    const duree = Number(ligne.minutes_so_far ?? ligne.minutes ?? 0)
    if (!Number.isFinite(duree) || duree <= 0) continue
    total += duree
    seances.add(String(ligne.session_id))

    const matiere = (ligne.subject_name as string | null) ?? 'Autre'
    parMatiere.set(matiere, (parMatiere.get(matiere) ?? 0) + duree)
  }

  const classe = (table: Map<string, number>, cle: 'subjectName') =>
    [...table.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([nom, minutes]) => ({ [cle]: nom, minutes }))

  return c.json({
    since: depuis.toISOString(),
    totalMinutes: total,
    sessions: seances.size,
    perSubject: classe(parMatiere, 'subjectName'),
  })
})

/** Lundi 00 h 00 de la semaine d'une date. */
function startOfWeek(reference: Date): Date {
  const jour = reference.getUTCDay()
  // Dimanche vaut 0 : il ferme la semaine, il ne l'ouvre pas.
  const recul = jour === 0 ? 6 : jour - 1
  const lundi = new Date(
    Date.UTC(
      reference.getUTCFullYear(),
      reference.getUTCMonth(),
      reference.getUTCDate() - recul,
    ),
  )
  return lundi
}

/**
 * La rediffusion d'une seance.
 *
 * --- Qui y a droit --------------------------------------------------------
 *
 * Les memes que dans la salle : le professeur du cours, et les inscrits payes.
 * Un eleve qui a paye la seance du mardi a droit a la rediffusion du mardi —
 * c'est le meme cours, et c'est la reponse a « j'ai eu une coupure de courant »,
 * qui est la premiere raison de rater un cours ici.
 *
 * --- Pourquoi l'etat se verifie a la lecture ------------------------------
 *
 * Stream transcode en quelques minutes et ne nous previent pas. Interroger a la
 * demande, plutot que d'attendre un balayage nocturne, fait que l'eleve qui
 * revient une heure apres le cours trouve sa rediffusion — et nous evite une
 * tache planifiee qui interroge Stream pour des seances que personne ne regarde.
 */
/**
 * Previent les inscrits que la rediffusion est prete (B3).
 *
 * --- Pourquoi ici, et une seule fois ------------------------------------
 *
 * L'etat de l'enregistrement est constate paresseusement, quand quelqu'un
 * demande la rediffusion, et il est persiste dans la foulee. La **bascule**
 * vers `READY` n'a donc lieu qu'une fois : c'est ce qui rend cette alerte
 * idempotente sans table de suivi.
 *
 * --- Ce qu'elle change pour l'eleve -------------------------------------
 *
 * Sans elle, celui qui a manque la seance doit revenir essayer. Il essaie une
 * fois, lit « en preparation », et ne revient pas. La rediffusion existe, elle
 * a coute un encodage et du stockage, et personne ne la regarde.
 *
 * --- Ce qu'elle ne fait pas ---------------------------------------------
 *
 * Elle ne leve pas. Un echec d'ecriture ne doit pas faire echouer la lecture :
 * la rediffusion est la, et c'est ce que l'appelant est venu chercher.
 */
async function prevenirRediffusionPrete(
  sessionId: string,
  cours: Record<string, unknown> | undefined,
): Promise<void> {
  try {
    const service = asService()

    const { data: places } = await service
      .from('session_enrolments')
      .select('students ( user_id )')
      .eq('session_id', sessionId)
      .eq('status', 'CONFIRMED')

    // Un compte peut avoir deux places sur la meme seance — deux enfants. Une
    // seule ligne : deux notifications identiques se lisent comme un bogue.
    const comptes = new Set<string>()
    for (const place of places ?? []) {
      const eleve = place.students as unknown
      const ligne = (Array.isArray(eleve) ? eleve[0] : eleve) as Record<
        string,
        unknown
      > | null
      if (ligne?.user_id) comptes.add(ligne.user_id as string)
    }
    if (comptes.size === 0) return

    const titre = String(cours?.title ?? '') || 'Votre séance'

    await service.from('notifications').insert(
      [...comptes].map((compte) => ({
        id: crypto.randomUUID(),
        user_id: compte,
        kind: 'REPLAY_READY',
        title: `${titre} : l’enregistrement est prêt`,
        body: 'Vous pouvez revoir la séance, et reprendre au module que vous avez manqué.',
        // Le chemin exact de l'application : une notification dont le lien ne
        // mene nulle part est pire qu'absente. `notification-routes.test.ts`
        // compare cette forme aux routes declarees par go_router.
        route: `/direct/${sessionId}/rediffusion`,
      })),
    )
  } catch (cause) {
    console.error('[live] alerte de rediffusion non envoyee', sessionId, cause)
  }
}

app.get('/live/sessions/:id/replay', async (c) => {
  if (!video) {
    return c.json({ error: 'Les vidéos sont indisponibles pour le moment.' }, 503)
  }
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const sessionId = c.req.param('id')
  const service = asService()
  const { data: seance } = await service
    .from('live_sessions')
    .select(
      'id, starts_at, status, opened_at, recording_video_id, recording_status, live_courses ( id, teacher_id, title )',
    )
    .eq('id', sessionId)
    .maybeSingle()

  if (!seance) return c.json({ error: 'Séance introuvable.' }, 404)

  const cours = one(seance.live_courses as never) as
    | Record<string, unknown>
    | undefined

  const { data: prof } = await service
    .from('teachers')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()
  let autorise = prof != null && cours != null && prof.id === cours.teacher_id

  /// La place de l'eleve qui demande, ou nul si c'est le professeur.
  let placeDeLEleve: string | null = null

  if (!autorise) {
    const { data: parent } = await service
      .from('students')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle()
    if (parent) {
      const { data: places } = await service
        .from('session_enrolments')
        .select('id')
        .eq('session_id', sessionId)
        .eq('student_id', parent.id as string)
        .eq('status', 'CONFIRMED')
        .limit(1)
      autorise = (places ?? []).length > 0
      // Gardee pour les reperes (B3) : c'est la place, et non le compte, qui
      // porte les reponses aux points de controle.
      placeDeLEleve = ((places ?? [])[0]?.id as string | undefined) ?? null
    }
  }

  if (!autorise) {
    return c.json({ error: 'Cette séance n’est pas accessible.' }, 403)
  }

  const videoId = seance.recording_video_id as string | null
  let etat = (seance.recording_status as string | null) ?? null

  if (!videoId) {
    return c.json({ status: etat ?? 'NONE', available: false })
  }

  if (etat !== 'READY') {
    /*
     * Trois etats, pas six codes numeriques.
     *
     * Bunny rendait un entier (4 = « finished », 5 et 6 des echecs) que ce
     * fichier devait traduire. `_lib/stream.ts` rend directement le vocabulaire
     * du schema : la traduction vit dans le module du fournisseur, qui est le
     * seul endroit cense connaitre ses conventions.
     */
    const constate = await video.videoState(videoId).catch(() => null)
    if (constate) etat = constate
    if (etat !== seance.recording_status) {
      await service
        .from('live_sessions')
        .update({ recording_status: etat })
        .eq('id', sessionId)

      /*
       * B3 : l'alerte « prete ».
       *
       * Posee ICI, sur la bascule, et nulle part ailleurs. L'etat est
       * persiste juste au-dessus, donc la transition n'a lieu qu'une fois :
       * c'est ce qui rend l'alerte idempotente sans table de suivi.
       *
       * Sans elle, un eleve qui a manque la seance doit revenir essayer. Il
       * essaie une fois, lit « en preparation », et ne revient pas — la
       * rediffusion existe, et personne ne la regarde.
       *
       * Un echec d'ecriture ne fait pas echouer la lecture : la rediffusion
       * est la, et c'est ce que l'appelant est venu chercher.
       */
      if (etat === 'READY') await prevenirRediffusionPrete(sessionId, cours)
    }
  }

  if (etat !== 'READY') {
    return c.json({ status: etat, available: false })
  }

  /*
   * --- Les quatre modules, sans decouper la video ------------------------
   *
   * Le plan (strategy_implementation.md §B7) prevoyait de produire quatre
   * segments et autant de `course_items`. On rend des **reperes temporels** a la
   * place, et c'est mieux pour trois raisons :
   *
   *   * aucun re-encodage : decouper 90 minutes en quatre demanderait de
   *     retraiter la video, donc du temps machine et une occasion d'echouer ;
   *   * aucun stockage en plus : quatre segments, c'est deux fois la video chez
   *     Stream, facture ;
   *   * un seul lien a signer. Quatre videos, c'est quatre URL signees a tenir
   *     a jour, et quatre chances d'en laisser fuir une.
   *
   * Ce que l'eleve voulait — « atterrir sur le module que j'ai manque » — est
   * obtenu avec `?t=`, que le lecteur de Stream comme `video_player` savent
   * faire. Le decoupage physique resolvait un probleme qu'on n'avait pas.
   *
   * --- D'ou viennent les bornes ------------------------------------------
   *
   * `live_sessions.opened_at` est l'instant ou la salle s'ouvre, donc l'instant
   * ou l'egress commence : c'est le zero de l'enregistrement. Chaque point de
   * controle est ouvert par le professeur **a la fin** de son module, donc son
   * `opened_at` marque la fin du module et le debut du suivant.
   *
   * Sans point de controle, pas de repere : on ne coupe pas au hasard a 0, 22,
   * 45 et 67 minutes. Mieux vaut une rediffusion sans chapitres qu'une
   * rediffusion dont les chapitres mentent.
   */
  const chapitres: Array<{
    index: number
    label: string
    startSeconds: number
    /**
     * B3 : « reperes des points de controle ».
     *
     * `null` pour le professeur, qui n'a repondu a rien — c'est lui qui
     * demande. Pour un eleve : vrai s'il a repondu, faux sinon.
     *
     * La difference compte : un repere qui ne dit pas s'il est fait oblige a
     * y aller pour le savoir, et c'est exactement ce qu'un eleve qui revise
     * ne veut pas faire.
     */
    answered: boolean | null
  }> = []

  const ouverture = seance.opened_at
    ? new Date(String(seance.opened_at)).getTime()
    : null

  if (ouverture != null) {
    const { data: points } = await service
      .from('session_checkpoints')
      .select('id, module_index, opened_at')
      .eq('session_id', sessionId)
      .order('module_index', { ascending: true })

    /*
     * Les points de controle auxquels CET eleve a repondu (B3).
     *
     * Une requete, pas une par module : quatre allers-retours pour quatre
     * booleens sur une seance qu'on ouvre d'un coup.
     */
    const repondus = new Set<string>()
    if (placeDeLEleve != null && (points ?? []).length > 0) {
      const { data: reponses } = await service
        .from('checkpoint_answers')
        .select('checkpoint_id')
        .eq('enrolment_id', placeDeLEleve)
        .in(
          'checkpoint_id',
          (points ?? []).map((p) => String(p.id)),
        )
      for (const r of reponses ?? []) repondus.add(String(r.checkpoint_id))
    }

    let debut = 0
    for (const point of points ?? []) {
      chapitres.push({
        index: Number(point.module_index ?? 0),
        label: `Module ${Number(point.module_index ?? 0) + 1}`,
        startSeconds: debut,
        answered:
          placeDeLEleve == null ? null : repondus.has(String(point.id)),
      })
      const fin = Math.max(
        0,
        Math.round(
          (new Date(String(point.opened_at)).getTime() - ouverture) / 1000,
        ),
      )
      // Cinq secondes avant la bascule : l'egress demarre une seconde ou deux
      // apres l'ouverture de la salle, et un eleve qui atterrit apres la
      // premiere phrase du module croit avoir manque quelque chose.
      debut = Math.max(0, fin - 5)
    }

    // Le dernier module n'a pas de point de controle apres lui : il va de la
    // derniere bascule a la fin de l'enregistrement.
    if (chapitres.length > 0 && chapitres.length < 4) {
      chapitres.push({
        index: chapitres.length,
        label: `Module ${chapitres.length + 1}`,
        startSeconds: debut,
        // Pas de point de controle apres le dernier module : il n'y avait
        // rien a repondre, et une case vide ferait lire « manque ».
        answered: null,
      })
    }
  }

  /*
   * Quatre heures : de quoi regarder 90 minutes en s'interrompant, sans qu'un
   * lien copie reste valable une semaine.
   *
   * Un seul appel rend les deux adresses — chez Bunny il en fallait deux, donc
   * deux jetons avec deux expirations differentes pour la meme video.
   */
  const lecture = await video.playbackUrls(videoId, { ttlSeconds: 4 * 3600 })

  return c.json({
    status: 'READY',
    available: true,
    // `embed` pour le site (Chrome et Firefox ne lisent pas HLS sans
    // bibliotheque), `hls` pour l'application Flutter, ou `video_player` le lit
    // nativement par ExoPlayer.
    embed: lecture.iframe,
    hls: lecture.hls,
    signed: lecture.signed,
    expiresAt: lecture.expiresAt,
    title: (cours?.title as string) ?? null,
    startsAt: seance.starts_at,
    // Vide quand la seance n'a pas eu de point de controle : l'ecran affiche
    // alors la video sans chapitres, ce qui est honnete.
    chapters: chapitres,
  })
})

/**
 * Une URL de lecture signee pour une video de cours.
 *
 * **Verification de l'achat d'abord, signature ensuite.** C'est le seul ordre
 * acceptable : une URL signee emise sans controle vaut un cours offert, et elle
 * circule.
 *
 * --- L’abonnement fini ferme aussi la lecture (07/12) -------------------
 *
 * Decision du proprietaire : « blocage immediat, 7 jours pour renouveler ».
 * Un cours achete cesse de se lire des le lendemain de l'echeance, et les
 * copies gardees sur le telephone sont effacees au septieme jour.
 *
 * Le mur affiche par l'application est une politesse. Ce refus-ci est ce qui
 * tient la decision : l'APK circule par Bluetooth et se decompile en quelques
 * minutes, et un blocage qui ne vit que dans le client se contourne en
 * remettant la date du telephone en arriere.
 *
 * **L’achat n’est pas remis en cause.** La ligne de `course_purchases` reste,
 * le cours reparait au renouvellement, et le message le dit — un 403 muet
 * ferait croire a une panne ou a un achat perdu.
 */
app.get('/videos/:itemId/url', async (c) => {
  if (!video) {
    return c.json({ error: 'Les vidéos sont indisponibles pour le moment.' }, 503)
  }

  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data: profil } = await asService()
    .from('profiles')
    .select('plan, plan_renews_at, created_at')
    .eq('id', userId)
    .maybeSingle()

  /*
   * L'essai compte comme un abonnement : un compte de moins de soixante
   * jours lit tout. C'est `formuleEffective` qui le sait, et c'est pourquoi
   * on ne juge pas sur `plan` seul -- cela fermerait la lecture a qui essaie
   * le produit. Depuis le 12/12, l'essai porte son propre code : la porte
   * ci-dessous refusait le gratuit et refusait donc aussi l'essai.
   */
  const formule = formuleEffective({
    plan: (profil?.plan as string | undefined) ?? 'FREE',
    renouvelleLe: profil?.plan_renews_at
      ? new Date(profil.plan_renews_at as string)
      : null,
    creeLe: new Date(String(profil?.created_at ?? Date.now())),
    maintenant: new Date(),
  })

  /*
   * Le professeur n'est pas concerne : il lit ses propres cours pour les
   * relire et les corriger, et un professeur dont l'abonnement expire
   * perdrait l'acces a son propre travail. La vente de cours demande deja la
   * formule Illimite (`PaidFeature.sellCourses`) ; la relecture, non.
   */
  const estProfesseur = (await teacherIdOf(userId)) != null

  const itemId = c.req.param('itemId')

  // La lecture passe par le jeton de l'appelant : c'est RLS qui decide s'il a
  // le droit de voir cet element, et `course_items` est fermee a qui n'a pas
  // achete (migration 0010). On ne contourne pas cette regle avec la cle de
  // service — ce serait la defaire.
  const { data: element, error } = await asUser(tokenOf(c))
    .from('course_items')
    .select('id, title, chapter_id, provider_video_id, provider_status, subtitles_lang')
    .eq('id', itemId)
    .maybeSingle()

  if (error || !element) {
    // Indistinguable d'un element inexistant, volontairement : dire « vous
    // n'avez pas achete » confirmerait l'existence du contenu.
    return c.json({ error: 'Vidéo indisponible.' }, 404)
  }

  /*
   * --- Le cours du mois (19/12) ------------------------------------------
   *
   * Le gratuit lisait zero cours, alors que son abonnement en annonce un par
   * mois. Decision du proprietaire : le gratuit lit son cours du mois, et la
   * video reste fermee au-dela, jusqu'a l'achat d'un abonnement. La regle vit
   * dans `lectureDuCours`, eprouvee hors ligne.
   *
   * Apres RLS et non avant : on ne compte un cours qu'a qui y a droit. Avant
   * la signature : une URL signee puis regrettee vaut un cours offert.
   *
   * Le professeur n'est pas concerne : il relit ses propres cours pour les
   * corriger. Une ressource posee sur une seance, sans chapitre, non plus :
   * elle vient avec la place, deja payee.
   */
  const quota = formule.quotas.cours
  if (!estProfesseur && quota.max !== null && element.chapter_id) {
    const service = asService()
    const { data: chapitre } = await service
      .from('course_chapters')
      .select('course_id')
      .eq('id', element.chapter_id as string)
      .maybeSingle()
    const coursId = (chapitre?.course_id as string | undefined) ?? null

    if (coursId) {
      const maintenant = new Date()
      const depuis = debutDePeriode(quota.periode, maintenant)
      const { data: trace } = await service
        .from('usage_events')
        .select('consomme_le')
        .eq('owner_id', userId)
        .eq('ressource', 'cours')
        .eq('cible_id', coursId)
        .maybeSingle()
      const dejaCompte = Boolean(
        trace?.consomme_le
          && depuis
          && new Date(trace.consomme_le as string).getTime() >= depuis.getTime(),
      )
      const { data: compte } = depuis
        ? await service.rpc('usage_compte', {
            qui: userId,
            quoi: 'cours',
            depuis: depuis.toISOString(),
          })
        : { data: 0 }

      const decision = lectureDuCours({
        formule,
        dejaCompte,
        consomme: Number(compte ?? 0),
      })

      if (!decision.permis) {
        return c.json(
          {
            error: decision.message,
            // Un autre motif que la fin d'abonnement : le compte en a un,
            // c'est son cours du mois qui est pris. Les clients montrent
            // le message et le chemin vers les abonnements.
            reason: 'QUOTA_COURS',
            formule: formule.nom,
            max: quota.max,
          },
          403,
        )
      }

      if (decision.compter) {
        /*
         * Une ligne par cours (`usage_events_une_fois`) : un cours compte le
         * mois dernier est recompte ce mois-ci en avancant sa date, et non
         * en ajoutant une ligne que l'index refuserait.
         *
         * Un echec d'ecriture laisse lire : entre offrir une lecture et
         * fermer un cours a qui y a droit, le choix n'est pas difficile. Il
         * se voit dans les journaux.
         */
        const { error: ecriture } = await service.from('usage_events').upsert(
          {
            owner_id: userId,
            ressource: 'cours',
            cible_id: coursId,
            consomme_le: maintenant.toISOString(),
          },
          { onConflict: 'owner_id,ressource,cible_id' },
        )
        if (ecriture) console.error('[cours] quota non compte', ecriture.message)
      }
    }
  }

  const videoId = element.provider_video_id as string | undefined
  if (!videoId) {
    return c.json({ error: 'Cette vidéo n’est pas encore déposée.' }, 409)
  }
  // Ouvrir un lecteur sur une video encore en transcodage
  // donne un cadre noir.
  if (element.provider_status && element.provider_status !== 'READY') {
    return c.json(
      { error: 'Cette vidéo est en préparation.', status: element.provider_status },
      409,
    )
  }

  const lecture = await video.playbackUrls(videoId)
  /*
   * `url` conserve pour les appelants existants : le lecteur du telephone lit
   * HLS nativement, et c'est ce que cette route servait deja.
   *
   * `subtitlesLang` est rendu ICI plutot que laisse a decouvrir : sans lui,
   * le telephone devrait demander les sous-titres de chaque video pour savoir
   * s'il y en a, et recevoir 404 neuf fois sur dix. Un appel de plus par
   * video sur une ligne guineenne, pour apprendre qu'il n'y a rien.
   */
  return c.json({
    ...lecture,
    url: lecture.hls,
    subtitlesLang: (element.subtitles_lang as string | null) ?? null,
  })
})

/**
 * Prepare le MP4 d'une video, pour le garder sur l'appareil (A7).
 *
 * --- Trois portes, dans cet ordre ---------------------------------------
 *
 *  1. **l'ecole est-elle abonnee ?** C'est ce qu'A7 reserve. Decide par le
 *     serveur et non par un drapeau dans l'APK : l'APK circule de main en
 *     main par Bluetooth, et le telechargement est ce qui se revend ;
 *  2. **le cours est-il a cette personne ?** La ligne est relue avec le
 *     jeton de l'appelant, donc c'est la MEME politique RLS que la lecture.
 *     Une regle propre au telechargement creerait une seconde verite sur
 *     « qui peut voir ce cours » ;
 *  3. **le MP4 existe-t-il ?** Cloudflare le fabrique a la demande. Tant
 *     qu'il n'est pas pret, on rend l'avancement plutot qu'une erreur : ce
 *     n'est pas un echec, c'est une attente, et les deux ne se disent pas
 *     pareil a l'ecran.
 */
app.post('/videos/:itemId/telechargement', async (c) => {
  if (!video) {
    return c.json({ error: 'Les vidéos sont indisponibles pour le moment.' }, 503)
  }

  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const service = asService()

  // 1. La porte d'A7.
  const { data: inscription } = await service
    .from('institution_class_students')
    .select('id, institution_classes!inner ( institution_id )')
    .eq('student_user_id', userId)
    .neq('status', 'ENDED')
    .limit(1)
    .maybeSingle()

  const institutionId = (
    inscription as { institution_classes?: { institution_id?: string } } | null
  )?.institution_classes?.institution_id

  let finitLe: string | null = null
  if (institutionId) {
    const { data: abos } = await service
      .from('institution_subscriptions')
      .select('finit_le')
      .eq('institution_id', institutionId)
      .order('finit_le', { ascending: false })
      .limit(1)
    finitLe = ((abos ?? [])[0] as { finit_le?: string } | undefined)?.finit_le
      ?? null
  }

  const droit = peutTelecharger({
    institutionId: institutionId ?? null,
    finitLe,
    maintenant: new Date(),
  })
  if (!droit.autorise) {
    // La raison voyage : l'ecran en tire deux phrases differentes, parce que
    // les deux refus demandent deux gestes differents.
    return c.json(
      {
        error: 'Garder un cours sur l’appareil demande un établissement abonné.',
        refus: droit.refus,
      },
      403,
    )
  }

  // 2. Le cours est-il a cette personne ? C'est RLS qui tranche.
  const itemId = c.req.param('itemId')
  const { data: element, error } = await asUser(tokenOf(c))
    .from('course_items')
    .select('id, provider_video_id, provider_status')
    .eq('id', itemId)
    .maybeSingle()

  if (error || !element) return c.json({ error: 'Vidéo indisponible.' }, 404)

  const videoId = element.provider_video_id as string | undefined
  if (!videoId) {
    return c.json({ error: 'Cette vidéo n’est pas encore déposée.' }, 409)
  }
  if (element.provider_status && element.provider_status !== 'READY') {
    return c.json({ error: 'Cette vidéo est en préparation.' }, 409)
  }

  // 3. Le MP4. `enableDownload` est idempotent : demande deux fois, il rend
  // l'etat de celui qui se fabrique plutot qu'un second travail.
  const etat = await video.enableDownload(videoId)
  if (etat.status !== 'ready') {
    return c.json({
      pret: false,
      avancement: etat.percentComplete,
      /*
       * Un etat `error` est rendu comme « pas pret » et non comme une panne
       * du serveur : du point de vue de l'eleve, les deux se reessaient, et
       * un 500 ferait croire que l'application est cassee alors que c'est le
       * MP4 qui n'a pas pu se fabriquer.
       */
      enEchec: etat.status === 'error',
    })
  }

  /*
   * Douze heures. Le temps de finir un telechargement commence le soir sur
   * une ligne lente, et pas plus : l'adresse d'un MP4 se partage dans un
   * groupe, et c'est exactement ce qu'A7 reserve aux ecoles abonnees.
   */
  const { token, expiresAt } = await video.downloadToken(videoId, {
    ttlSeconds: 12 * 3600,
  })

  return c.json({
    pret: true,
    url: video.downloadUrlForToken(token),
    expireLe: new Date(expiresAt * 1000).toISOString(),
  })
})

// --- Les sous-titres d'une video (A8) ----------------------------------------
//
// Le fichier vit chez Cloudflare Stream, a cote de la video. Le Worker ne le
// garde pas : il le valide a l'aller, et il le relaie au retour.
//
// Pourquoi le relayer, et ne pas donner une adresse signee de plus : le
// lecteur du telephone prend un `ClosedCaptionFile` construit depuis une
// chaine, et une adresse de plus a signer serait une adresse de plus a
// expirer au milieu d'un cours.

/**
 * Depose les sous-titres d'une video. Reserve a son professeur.
 *
 * Le corps est le fichier `.vtt` lui-meme, en texte brut -- pas du JSON. Un
 * `.vtt` de trente kilo-octets echappe dans une chaine JSON pese le double et
 * se relit moins bien dans un journal.
 */
app.put('/videos/:itemId/sous-titres', async (c) => {
  if (!video) {
    return c.json({ error: 'Les vidéos sont indisponibles pour le moment.' }, 503)
  }

  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const langue = (c.req.query('langue') ?? 'fr').toLowerCase()
  if (!langueOuverte(langue)) {
    return c.json(
      {
        error:
          'Cette langue de sous-titres n’est pas encore ouverte. Seul le '
          + 'français l’est.',
      },
      400,
    )
  }

  const itemId = c.req.param('itemId')

  /*
   * La cle de service, et la propriete verifiee a la main.
   *
   * La RLS d'ecriture de `course_items` passe par `owner_teacher_id`
   * (migration 0070), donc le jeton de l'appelant suffirait. On redemande
   * quand meme la ligne explicitement : sans cela, un `update` qui ne touche
   * aucune ligne -- parce que la video est a quelqu'un d'autre -- rendrait un
   * succes vide, et le professeur verrait « sous-titres deposes » sur une
   * video qui n'est pas la sienne.
   */
  const { data: element } = await asService()
    .from('course_items')
    .select('id, provider_video_id, owner_teacher_id')
    .eq('id', itemId)
    .maybeSingle()

  if (!element || element.owner_teacher_id !== teacherId) {
    return c.json({ error: 'Vidéo introuvable.' }, 404)
  }

  const videoId = element.provider_video_id as string | undefined
  if (!videoId) {
    return c.json({ error: 'Cette vidéo n’est pas encore déposée.' }, 409)
  }

  const verdict = vttValable(await c.req.text().catch(() => ''))
  if (!verdict.ok) return c.json({ error: verdict.raison }, 400)

  await video.putCaptions(videoId, langue, verdict.texte)

  /*
   * La colonne n'est posee QU'APRES le depot chez Stream.
   *
   * Dans l'autre ordre, un refus de Stream laisserait la base annoncer des
   * sous-titres qui n'existent pas : le lecteur les demanderait, recevrait
   * 404, et n'afficherait rien sans rien dire.
   */
  await asService()
    .from('course_items')
    .update({ subtitles_lang: langue })
    .eq('id', itemId)

  // Un nombre, parce que « depose » ne se verifie pas et que c'est la seule
  // chose que le professeur peut comparer a ce qu'il attendait.
  return c.json({ langue, sousTitres: nombreDeSousTitres(verdict.texte) })
})

/**
 * Retire les sous-titres d'une video. Reserve a son professeur.
 *
 * La porte de sortie du mauvais fichier. Sans elle, un `.vtt` decale d'une
 * minute resterait sur le cours jusqu'a ce qu'on en redepose un -- et on ne
 * redepose pas ce qu'on n'a pas.
 */
app.delete('/videos/:itemId/sous-titres', async (c) => {
  if (!video) {
    return c.json({ error: 'Les vidéos sont indisponibles pour le moment.' }, 503)
  }

  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const itemId = c.req.param('itemId')
  const { data: element } = await asService()
    .from('course_items')
    .select('id, provider_video_id, owner_teacher_id, subtitles_lang')
    .eq('id', itemId)
    .maybeSingle()

  if (!element || element.owner_teacher_id !== teacherId) {
    return c.json({ error: 'Vidéo introuvable.' }, 404)
  }

  const langue = element.subtitles_lang as string | null
  const videoId = element.provider_video_id as string | undefined
  if (langue && videoId) await video.deleteCaptions(videoId, langue)

  await asService()
    .from('course_items')
    .update({ subtitles_lang: null })
    .eq('id', itemId)

  return c.json({ ok: true })
})

/**
 * Le fichier de sous-titres, pour qui peut voir la video.
 *
 * La ligne est redemandee avec le jeton de l'appelant : c'est la MEME
 * politique RLS qui tranche pour la video et pour ses sous-titres. Une regle
 * propre aux sous-titres creerait une seconde verite sur « qui peut voir ce
 * cours », et les deux divergeraient au premier changement.
 */
app.get('/videos/:itemId/sous-titres', async (c) => {
  if (!video) {
    return c.json({ error: 'Les vidéos sont indisponibles pour le moment.' }, 503)
  }

  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const itemId = c.req.param('itemId')
  const { data: element, error } = await asUser(tokenOf(c))
    .from('course_items')
    .select('id, provider_video_id, subtitles_lang')
    .eq('id', itemId)
    .maybeSingle()

  // Indistinguable d'un element inexistant, comme pour `/url` : dire « vous
  // n'avez pas achete » confirmerait l'existence du contenu.
  if (error || !element) return c.json({ error: 'Vidéo indisponible.' }, 404)

  const langue = element.subtitles_lang as string | null
  const videoId = element.provider_video_id as string | undefined
  if (!langue || !videoId) {
    return c.json({ error: 'Cette vidéo n’a pas de sous-titres.' }, 404)
  }

  const vtt = await video.getCaptions(videoId, langue)
  if (!vtt) return c.json({ error: 'Cette vidéo n’a pas de sous-titres.' }, 404)

  // Du `text/vtt`, pas du JSON : c'est un fichier, et le lecteur le prend tel
  // quel.
  return new Response(vtt, {
    headers: { 'content-type': 'text/vtt; charset=utf-8' },
  })
})

// --- La bande-annonce d'un cours (23/10) -------------------------------------
//
// « Coupe 15 secondes en debut au lieu et a la fin » se lisait de trois
// facons. Tranche : les quinze PREMIERES secondes de la premiere video.
//
// Le debut, et non un passage choisi plus loin, pour une raison qui tient au
// professeur plus qu'a l'eleve : il SAIT ce qui sera vu, et peut le soigner.
// Un extrait pris a 0:15 tombe sur ce qu'il n'a pas prepare, et il decouvre
// sa propre vitrine apres l'avoir publiee.

/**
 * Les deux extraits gratuits du produit, cote a cote pour qu'on ne les
 * confonde pas.
 *
 *   * `EXTRAIT_COURS`  : quinze **secondes** du debut d'un cours video. La
 *     bande-annonce, qui sert de vignette et de « short ».
 *   * `EXTRAIT_DIRECT` : quinze **minutes** du debut de l'enregistrement
 *     d'une seance. Ce qu'un visiteur voit d'un cours en direct avant
 *     d'acheter une place.
 *
 * Quinze dans les deux cas, et deux unites differentes : c'est exactement le
 * genre de paire qu'on finit par melanger. Un extrait de cours de quinze
 * minutes donnerait le cours ; un apercu de direct de quinze secondes ne
 * montrerait rien.
 */
const EXTRAIT_COURS = { debut: 0, duree: 15 } as const
const EXTRAIT_DIRECT = { debut: 0, duree: 15 * 60 } as const

/**
 * Demande le decoupage de l'extrait d'un cours.
 *
 * Reserve a son professeur. Rejouable : un extrait deja `READY` n'est pas
 * redecoupe — le second appel coute un asset de plus chez Cloudflare, et
 * personne ne saurait lequel des deux la fiche montre.
 */
app.post('/courses/:id/trailer', async (c) => {
  if (!video) {
    return c.json({ error: 'Les vidéos sont indisponibles pour le moment.' }, 503)
  }

  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const service = asService()
  const { data: cours } = await service
    .from('video_courses')
    .select('id, title, teacher_id, trailer_status')
    .eq('id', c.req.param('id'))
    .maybeSingle()

  if (!cours || cours.teacher_id !== teacherId) {
    return c.json({ error: 'Cours introuvable.' }, 404)
  }
  if (cours.trailer_status === 'READY') {
    return c.json({ status: 'READY' })
  }

  // La premiere video du cours, dans l'ordre ou l'eleve les lira.
  const { data: premiere } = await service
    .from('course_items')
    .select('provider_video_id, provider_status, course_chapters!inner ( course_id, position )')
    .eq('course_chapters.course_id', cours.id)
    .eq('kind', 'VIDEO')
    .order('position', { ascending: true })
    .limit(1)
    .maybeSingle()

  const source = premiere?.provider_video_id as string | undefined
  if (!source) {
    return c.json({ error: 'Ce cours n’a pas encore de vidéo déposée.' }, 409)
  }
  if (premiere?.provider_status && premiere.provider_status !== 'READY') {
    // Decouper une video en transcodage rend un extrait noir. On attend.
    return c.json({ error: 'La première vidéo est en préparation.' }, 409)
  }

  let extraitId: string
  try {
    extraitId = await video.createClip({
      videoId: source,
      startSeconds: EXTRAIT_COURS.debut,
      endSeconds: EXTRAIT_COURS.debut + EXTRAIT_COURS.duree,
      name: `Extrait — ${cours.title}`,
    })
  } catch (souci) {
    console.error('[extrait] decoupage impossible', souci)
    await service
      .from('video_courses')
      .update({ trailer_status: 'FAILED' })
      .eq('id', cours.id)
    return c.json({ error: 'L’extrait n’a pas pu être préparé.' }, 502)
  }

  await service
    .from('video_courses')
    .update({ trailer_video_id: extraitId, trailer_status: 'TRANSFERRING' })
    .eq('id', cours.id)

  return c.json({ status: 'TRANSFERRING' })
})

/**
 * L'adresse de lecture de la bande-annonce.
 *
 * **Publique** : c'est tout l'interet. `course_items` est fermee aux
 * non-acheteurs depuis la migration 0010, donc une famille qui n'a pas
 * achete ne peut rien lire du cours — pas meme de quoi decider de l'acheter.
 *
 * Publique ne veut pas dire ouverte : l'adresse est signee pour quelques
 * minutes. Une bande-annonce publique n'est pas une adresse publique.
 */
app.get('/courses/:id/trailer', async (c) => {
  if (!video) {
    return c.json({ error: 'Les vidéos sont indisponibles pour le moment.' }, 503)
  }

  // Cle de service, et c'est sur : on ne lit que deux colonnes d'une fiche
  // deja publique, et on ne rend l'adresse que si l'extrait est PRET.
  const { data: cours } = await asService()
    .from('video_courses')
    .select('trailer_video_id, trailer_status, status')
    .eq('id', c.req.param('id'))
    .maybeSingle()

  if (!cours || cours.status !== 'PUBLISHED') {
    return c.json({ error: 'Cours introuvable.' }, 404)
  }
  const extraitId = cours.trailer_video_id as string | null
  let etat = cours.trailer_status as string | null

  /*
   * L'etat se constate a la lecture, comme pour une rediffusion.
   *
   * Le decoupage est asynchrone et Cloudflare ne nous rappelle pas. Sans
   * cette verification, un extrait prepare resterait `PENDING` pour
   * toujours — et la fiche ne montrerait jamais de bande-annonce, sans que
   * rien ne le signale. C'est exactement la forme que prennent les pannes
   * de ce projet : un etat qui n'avance pas, et un ecran qui a l'air
   * normal.
   */
  if (extraitId && etat === 'TRANSFERRING') {
    const constate = await video.videoState(extraitId).catch(() => null)
    if (constate && constate !== etat) {
      etat = constate
      await asService()
        .from('video_courses')
        .update({ trailer_status: etat })
        .eq('id', c.req.param('id'))
    }
  }

  if (etat !== 'READY' || !extraitId) {
    // 204 et non 404 : le cours existe, il n'a simplement pas d'extrait. La
    // fiche n'affiche alors rien, plutot qu'un lecteur qui ne demarre pas.
    return c.body(null, 204)
  }

  // Quelques minutes : le temps de regarder quinze secondes, et pas le temps
  // de poser l'adresse ailleurs.
  const lecture = await video.playbackUrls(extraitId, { ttlSeconds: 600 })
  return c.json({ ...lecture, url: lecture.hls, dureeSecondes: EXTRAIT_COURS.duree })
})

// --- Les compteurs d'une video ---------------------------------------------
//
// --- Ce qu'une vue vaut ----------------------------------------------------
//
// Le lot 6 paie 10 000 GNF pour 1 000 vues. Cette phrase n'avait aucune
// definition : ni table, ni colonne, ni regle. Un fil qui defile aurait
// fabrique une vue par vignette traversee, donc des francs payes pour des
// videos que personne n'a regardees.
//
// La decision du 23/10 : **au moins trente secondes, une vue par personne et
// par jour**. Les trente secondes sont une contrainte de colonne, l'unicite
// est la cle primaire de `course_views` (migration 0042). Ni l'une ni l'autre
// n'est une convention qu'un appel oublie peut contourner.
//
// --- Ce que cela n'empeche pas, et il faut le dire ------------------------
//
// Le serveur ne peut pas verifier que trente secondes ont ete REGARDEES : il
// n'a que ce que le client lui envoie. Ce qu'il tient, c'est que fabriquer
// mille vues demande mille comptes, un par jour chacun — et que chaque compte
// laisse un numero verifie derriere lui.
//
// C'est la borne reelle, et c'est celle sur laquelle l'argent du lot 6
// repose. Elle vaut d'etre ecrite ici plutot que supposee le jour d'un
// desaccord sur un paiement.

/**
 * Combien de temps l'adresse d'une ressource reste valable.
 *
 * Cinq minutes : assez pour ouvrir un PDF de deux mega sur une connexion
 * guineenne, trop peu pour qu'une adresse partagee dans un groupe serve a
 * quelqu'un d'autre.
 */
const RESSOURCE_SECONDES = 300

/** Le seuil d'une vue, en secondes. La meme regle que le client. */
const VUE_SECONDES = 30

/**
 * Les compteurs d'un cours, et si l'appelant l'a aime.
 *
 * Une seule route pour les cinq nombres plutot que deux lectures cote client
 * — l'une sur `video_courses`, l'autre sur `course_likes`. Deux lectures
 * veulent dire deux etats a tenir, et un ecran qui montre le coeur plein
 * pendant que le compteur dit zero.
 *
 * Lisible sans compte : les totaux sont la vitrine. `aime` vaut alors `false`
 * — personne n'aime quand personne n'est connecte, et c'est le bon defaut
 * pour dessiner un coeur vide.
 */
app.get('/courses/:id/counters', async (c) => {
  const service = asService()
  const coursId = c.req.param('id')

  const { data: cours } = await service
    .from('video_courses')
    .select('view_count, like_count, share_count, comment_count, status')
    .eq('id', coursId)
    .maybeSingle()

  if (!cours || cours.status !== 'PUBLISHED') {
    return c.json({ error: 'Cours introuvable.' }, 404)
  }

  // Declare avant la lecture du compte : une epreuve du depot veut que la
  // ligne qui suit `const userId = …` decide tout de suite de son absence,
  // et elle a raison — lire `userId` puis interroger la base avec rendrait
  // « cours introuvable » a qui n'est pas connecte.
  let aime = false
  const userId = c.get('userId')
  if (userId) {
    const { data: sien } = await service
      .from('course_likes')
      .select('course_id')
      .eq('course_id', coursId)
      .eq('user_id', userId)
      .maybeSingle()
    aime = sien != null
  }

  const nombre = (valeur: unknown): number =>
    typeof valeur === 'number' ? valeur : 0

  return c.json({
    vues: nombre(cours.view_count),
    jaime: nombre(cours.like_count),
    partages: nombre(cours.share_count),
    questions: nombre(cours.comment_count),
    aime,
  })
})

/**
 * Compte une vue.
 *
 * Rejouable sans effet : la deuxieme lecture du meme jour par la meme
 * personne rend `comptee: false` et ne touche a rien. C'est voulu — le
 * client rappelle a chaque lecture plutot que de tenir un registre de ce
 * qu'il a deja signale, et un registre cote client est exactement ce qui
 * derive.
 */
app.post('/courses/:id/view', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const corps = await c.req
    .json<{ secondes?: unknown }>()
    .catch(() => ({}) as { secondes?: unknown })
  const secondes =
    typeof corps.secondes === 'number' ? Math.floor(corps.secondes) : 0

  if (secondes < VUE_SECONDES) {
    // 200 et non 400 : ce n'est pas une erreur d'appel, c'est une lecture
    // trop courte. Le client appelle a intervalles reguliers et n'a rien a
    // reparer quand la reponse dit « pas encore ».
    return c.json({ comptee: false, raison: 'trop-court' })
  }

  const service = asService()
  const { data: cours } = await service
    .from('video_courses')
    .select('id, status')
    .eq('id', c.req.param('id'))
    .maybeSingle()

  if (!cours || cours.status !== 'PUBLISHED') {
    return c.json({ error: 'Cours introuvable.' }, 404)
  }

  const { error } = await service
    .from('course_views')
    .insert({ course_id: cours.id, viewer_id: userId, seconds: secondes })

  if (error) {
    // 23505 : violation d'unicite, donc la vue du jour est deja comptee.
    // C'est le cas NORMAL d'un deuxieme appel, pas un incident.
    if (error.code === '23505') {
      return c.json({ comptee: false, raison: 'deja-vue-aujourd-hui' })
    }
    console.error('[vue] insertion impossible', error)
    return c.json({ error: 'La vue n’a pas pu être comptée.' }, 500)
  }

  return c.json({ comptee: true })
})

// --- Ce que l'eleve a vu d'un cours (27/12, soir, migration 0118) ---------
//
// Le lecteur notait les videos ouvertes dans le navigateur seulement :
// l'accueil ne pouvait pas dire « 3 videos sur 8 », et un autre appareil
// repartait de zero. Ouvrir une video la note ici aussi. Ce n'est pas une vue
// payee : celles-la restent dans `course_views`, trente secondes au moins.
//
// L'element doit appartenir au cours nomme dans l'adresse : sans ce controle,
// n'importe quel identifiant remplirait la table.
app.post('/courses/:id/avancement', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const corps = await c.req
    .json<{ itemId?: unknown }>()
    .catch(() => ({}) as { itemId?: unknown })
  const itemId = typeof corps.itemId === 'string' ? corps.itemId.trim() : ''
  if (!itemId || itemId.length > 200) {
    return c.json({ error: 'La vidéo manque.' }, 400)
  }

  const coursId = c.req.param('id')
  const service = asService()
  const { data: element } = await service
    .from('course_items')
    .select('id, course_chapters!inner ( course_id )')
    .eq('id', itemId)
    .maybeSingle()
  const chapitre = element?.course_chapters as
    | { course_id: string }
    | { course_id: string }[]
    | null
    | undefined
  const duCours = Array.isArray(chapitre) ? chapitre[0]?.course_id : chapitre?.course_id
  if (!element || duCours !== coursId) {
    return c.json({ error: 'Cette vidéo n’est pas dans ce cours.' }, 404)
  }

  const { error } = await service.from('course_item_seen').upsert(
    { viewer_id: userId, item_id: itemId, course_id: coursId, seen_at: new Date().toISOString() },
    { onConflict: 'viewer_id,item_id' },
  )
  if (error) {
    console.error('[avancement] ecriture', error.message)
    return c.json({ error: 'La vidéo n’a pas pu être notée.' }, 500)
  }
  return c.json({ ok: true })
})

/**
 * Ce que l'eleve a vu de chaque cours : les videos vues sur les videos du
 * cours, le plus recent d'abord. Cinquante cours au plus ; un document ouvert
 * ne compte pas, seules les videos font le « sur 8 ».
 */
app.get('/eleve/cours/avancement', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const service = asService()
  const { data: vues, error } = await service
    .from('course_item_seen')
    .select('item_id, course_id, seen_at')
    .eq('viewer_id', userId)
    .order('seen_at', { ascending: false })
    .limit(2000)
  if (error) {
    console.error('[avancement] lecture', error.message)
    return c.json({ error: 'Lecture impossible pour le moment.' }, 500)
  }

  // L'ordre de la lecture est celui du plus recent : le premier vu de chaque
  // cours porte sa derniere ouverture.
  const parCours = new Map<string, { vues: string[]; derniere: string }>()
  for (const v of vues ?? []) {
    const cle = v.course_id as string
    const entree = parCours.get(cle) ?? { vues: [], derniere: v.seen_at as string }
    entree.vues.push(v.item_id as string)
    parCours.set(cle, entree)
  }
  const ids = [...parCours.keys()].slice(0, 50)
  if (ids.length === 0) return c.json({ cours: [] })

  const [{ data: fiches }, { data: chapitres }] = await Promise.all([
    service.from('video_courses').select('id, title, subjects ( name )').in('id', ids),
    service.from('course_chapters').select('id, course_id').in('course_id', ids),
  ])
  const coursDuChapitre = new Map(
    (chapitres ?? []).map((ch) => [ch.id as string, ch.course_id as string]),
  )
  const { data: elements } = coursDuChapitre.size
    ? await service
        .from('course_items')
        .select('id, chapter_id')
        .eq('kind', 'VIDEO')
        .in('chapter_id', [...coursDuChapitre.keys()])
    : { data: [] as { id: string; chapter_id: string }[] }
  const videosDuCours = new Map<string, Set<string>>()
  for (const e of elements ?? []) {
    const cours = coursDuChapitre.get(e.chapter_id as string)
    if (!cours) continue
    const ensemble = videosDuCours.get(cours) ?? new Set<string>()
    ensemble.add(e.id as string)
    videosDuCours.set(cours, ensemble)
  }

  const cours = ids.flatMap((id) => {
    const fiche = (fiches ?? []).find((f) => f.id === id)
    const entree = parCours.get(id)
    if (!fiche || !entree) return []
    const toutes = videosDuCours.get(id) ?? new Set<string>()
    const videos = entree.vues.filter((v) => toutes.has(v))
    const sujet = fiche.subjects as { name: string } | { name: string }[] | null
    return [
      {
        coursId: id,
        titre: fiche.title as string,
        sujet: (Array.isArray(sujet) ? sujet[0]?.name : sujet?.name) ?? null,
        vues: videos.length,
        total: toutes.size,
        videos,
        derniere: entree.derniere,
      },
    ]
  })
  return c.json({ cours })
})

/**
 * Les compteurs de plusieurs cours, et leurs extraits, en un appel.
 *
 * --- Pourquoi une lecture groupee ----------------------------------------
 *
 * Le telephone ne synchronise PAS `video_courses` : cette table n'est pas
 * dans le `WRITABLE` de `sync.ts`, et sa copie locale ne vient donc jamais du
 * serveur. Les compteurs ajoutes a la base locale resteraient a zero pour
 * toujours, et le classement du catalogue — qui les lit — serait aveugle sans
 * que rien ne le dise.
 *
 * Un appel par cours serait pire : une rangee de dix vignettes ferait dix
 * aller-retours sur une connexion guineenne, donc une rangee qui se remplit
 * en vingt secondes.
 *
 * --- Pourquoi `trailerReady` est ici -------------------------------------
 *
 * Le fil de bandes-annonces doit savoir QUELS cours en ont une. L'etat vit
 * sur `video_courses` (migration 0041) et ne se synchronise pas davantage. Le
 * demander avec les compteurs evite une seconde liste a tenir.
 *
 * On rend un booleen et non `trailer_status` : l'etat brut inviterait le
 * client a traiter `TRANSFERRING` et `FAILED` differemment, alors qu'il n'y a
 * qu'une question — y a-t-il quelque chose a jouer.
 */
/**
 * La vignette d'un cours : une capture de sa premiere video.
 *
 * --- Pourquoi une redirection et non une image ------------------------------
 *
 * Cloudflare Stream produit une capture du flux pour chaque video, mais elle
 * **suit le jeton de lecture** — et `playbackToken` fait un appel reseau.
 * Signer vingt vignettes pour une liste couterait vingt appels avant le
 * premier pixel.
 *
 * Cette route rend donc une adresse **stable** par cours, que la vitrine
 * recopie telle quelle. La signature ne coute un appel que pour les images
 * reellement affichees, et un client les charge paresseusement.
 *
 * Une redirection plutot qu'un relais : relayer les octets ferait passer
 * chaque image par le Worker, qui facture au temps de calcul, pour un fichier
 * que Cloudflare sert deja mieux que nous depuis son reseau.
 *
 * --- Pourquoi publique ------------------------------------------------------
 *
 * Aucune verification de compte. C'est une **vitrine** : la couverture d'un
 * cours en vente se voit sans compte, comme son titre et son prix — c'est ce
 * qui donne envie de l'acheter. Le jeton signe ne donne acces qu'a cette
 * image, jamais au flux video, qui a son propre jeton et sa propre route.
 *
 * --- Le cache, et pourquoi il est court ------------------------------------
 *
 * Dix minutes. Le jeton de lecture vit plus longtemps, mais une redirection
 * mise en cache une heure survivrait au remplacement de la video par le
 * professeur : la vitrine montrerait l'ancien cours, et il n'aurait aucun
 * moyen de le corriger. Dix minutes est assez pour une session de defilement,
 * et assez court pour qu'une correction se voie le jour meme.
 */
app.get('/courses/:id/cover', async (c) => {
  if (!video) return c.json({ error: 'Vidéo non configurée.' }, 503)

  const service = asService()

  // Le premier element video **pret** du cours, dans l'ordre des chapitres
  // puis des positions : c'est celui que le lecteur ouvrirait, donc la
  // couverture ressemble a ce qu'on verra en premier.
  const { data: chapitres } = await service
    .from('course_chapters')
    .select('id')
    .eq('course_id', c.req.param('id'))
    .order('position', { ascending: true })

  const ids = (chapitres ?? []).map((ch) => ch.id as string)
  if (ids.length === 0) return c.json({ error: 'Cours introuvable.' }, 404)

  const { data: element } = await service
    .from('course_items')
    .select('provider_video_id')
    .in('chapter_id', ids)
    .eq('provider_status', 'READY')
    .not('provider_video_id', 'is', null)
    .order('position', { ascending: true })
    .limit(1)
    .maybeSingle()

  const videoId = element?.provider_video_id as string | undefined
  if (!videoId) return c.json({ error: 'Aucune vidéo prête.' }, 404)

  try {
    const lecture = await video.playbackUrls(videoId, { ttlSeconds: 3600 })
    c.header('Cache-Control', 'public, max-age=600')
    return c.redirect(lecture.thumbnail, 302)
  } catch (cause) {
    console.error('[vitrine] vignette indisponible', cause)
    // 404 et non 500 : pour un client qui charge une image, les deux se
    // valent — il n'affiche rien — et un 500 remplirait les journaux d'une
    // alerte pour une couverture manquante, qui n'est pas une panne.
    return c.json({ error: 'Vignette indisponible.' }, 404)
  }
})

app.get('/courses/counters', async (c) => {
  const brut = c.req.query('ids') ?? ''
  const ids = brut
    .split(',')
    .map((v) => v.trim())
    .filter((v) => v !== '')
    // Cinquante : une rangee en montre dix, un catalogue entier en charge
    // une page. Au-dela, c'est une extraction, et elle passerait par un
    // autre chemin que celui du catalogue.
    .slice(0, 50)

  if (ids.length === 0) return c.json({ courses: [] })

  const { data, error } = await asService()
    .from('video_courses')
    .select(
      'id, view_count, like_count, share_count, comment_count, trailer_status',
    )
    .eq('status', 'PUBLISHED')
    .in('id', ids)

  if (error) {
    console.error('[compteurs] lecture groupee impossible', error)
    return c.json({ error: 'Les compteurs sont indisponibles.' }, 500)
  }

  const nombre = (valeur: unknown): number =>
    typeof valeur === 'number' ? valeur : 0

  return c.json({
    courses: (data ?? []).map((ligne) => ({
      id: ligne.id,
      vues: nombre(ligne.view_count),
      jaime: nombre(ligne.like_count),
      partages: nombre(ligne.share_count),
      questions: nombre(ligne.comment_count),
      extraitPret: ligne.trailer_status === 'READY',
    })),
  })
})

/**
 * Pose ou retire un j'aime, et rend l'etat obtenu.
 *
 * Une bascule, et non deux routes : l'ecran a un seul bouton, et deux routes
 * laisseraient au client le soin de savoir laquelle appeler — donc de tenir
 * un etat qui peut differer de la base. Ici c'est la base qui tranche, et la
 * reponse dit ce qu'il faut dessiner.
 */
app.post('/courses/:id/like', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const service = asService()
  const coursId = c.req.param('id')
  const { data: cours } = await service
    .from('video_courses')
    .select('id, status')
    .eq('id', coursId)
    .maybeSingle()

  if (!cours || cours.status !== 'PUBLISHED') {
    return c.json({ error: 'Cours introuvable.' }, 404)
  }

  const { data: deja } = await service
    .from('course_likes')
    .select('course_id')
    .eq('course_id', coursId)
    .eq('user_id', userId)
    .maybeSingle()

  if (deja) {
    await service
      .from('course_likes')
      .delete()
      .eq('course_id', coursId)
      .eq('user_id', userId)
  } else {
    const { error } = await service
      .from('course_likes')
      .insert({ course_id: coursId, user_id: userId })
    // Deux tapotements rapides arrivent : le second trouve la ligne posee
    // par le premier. On rend l'etat, pas une erreur.
    if (error && error.code !== '23505') {
      console.error('[j aime] insertion impossible', error)
      return c.json({ error: 'Le j’aime n’a pas pu être posé.' }, 500)
    }
  }

  // Le compteur est tenu par declencheur : on le relit plutot que de le
  // deviner, sinon l'ecran afficherait un nombre que la base n'a pas.
  const { data: relu } = await service
    .from('video_courses')
    .select('like_count')
    .eq('id', coursId)
    .maybeSingle()

  return c.json({
    aime: !deja,
    jaime: typeof relu?.like_count === 'number' ? relu.like_count : 0,
  })
})

/**
 * Les cours que l'appelant a aimes.
 *
 * =========================================================================
 * Pourquoi une route a elle seule, et pas un champ dans le catalogue
 * =========================================================================
 *
 * Les listes de cours rendent deja `jaime` — le compte **public**, tenu par
 * declencheur. Aucune ne dit `aime`, c'est-a-dire « celui-ci, moi, je l'ai
 * aime » : cette information n'existait que dans la reponse de la bascule.
 *
 * Consequence visible : un coeur pose depuis un telephone ne s'allumait pas
 * sur l'autre. Le serveur le savait, personne ne le lui demandait.
 *
 * Deux facons de le dire. Ajouter `aime` a chaque liste demanderait une
 * jointure par utilisateur dans six requetes differentes, dont celles de la
 * vitrine publique qui n'ont pas d'utilisateur du tout. Une route a part
 * tient en une requete, ne touche aucune charge utile existante, et se lit
 * d'un coup au demarrage.
 *
 * --- Pas de pagination, et c'est mesure ----------------------------------
 *
 * Un plafond a 2 000 identifiants. Au-dela, la liste est tronquee et le
 * client le voit — mais c'est deja cinquante fois ce qu'un eleve peut aimer
 * en une annee scolaire, et le cas ou cela compterait serait un robot.
 */
app.get('/courses/likes', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asService()
    .from('course_likes')
    .select('course_id')
    .eq('user_id', userId)
    .limit(2000)

  if (error) {
    console.error('[j aime] lecture impossible', error.message)
    return c.json({ error: 'Liste indisponible.' }, 503)
  }

  return c.json({
    courseIds: (data ?? []).map((l) => l.course_id as string),
  })
})


/**
 * Compte un partage.
 *
 * Le seul compteur sans table : un partage quitte l'application, il n'y a
 * rien a dedupliquer contre, et consigner qui partage quoi a qui serait une
 * surveillance sans contrepartie. Il monte donc, et il ne descend jamais.
 *
 * L'increment est atomique en base — `share_count = share_count + 1` par
 * fonction — et non un lire-puis-ecrire : deux partages simultanes n'en
 * compteraient qu'un.
 */
app.post('/courses/:id/share', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const service = asService()
  const { data, error } = await service.rpc('compter_partage', {
    cours: c.req.param('id'),
  })

  if (error) {
    console.error('[partage] increment impossible', error)
    return c.json({ error: 'Le partage n’a pas pu être compté.' }, 500)
  }
  if (data == null) return c.json({ error: 'Cours introuvable.' }, 404)

  return c.json({ partages: data })
})

/**
 * Les quinze premieres minutes d'une seance, en public.
 *
 * --- Ce qu'on a decide, et ce qu'on a refuse ------------------------------
 *
 * Le lot 3 demandait « direct public 15 min ». Lu au pied de la lettre, cela
 * fait entrer un compte gratuit DANS la salle pendant un quart d'heure — avec
 * les prenoms des eleves inscrits a l'ecran, et leur fil de questions.
 *
 * Refuse le 23/10. Ce sont les quinze premieres minutes de
 * l'**enregistrement** qui deviennent publiques, apres la seance : personne
 * d'inconnu n'est jamais dans la salle, et ce qu'un visiteur voit est ce que
 * le professeur a enseigne.
 *
 * --- Pourquoi le decoupage se demande a la lecture ------------------------
 *
 * Pas de cron, et c'est le precedent de la bande-annonce : Cloudflare ne nous
 * rappelle pas. Un etat qui n'avance pas est la forme de panne que ce projet
 * produit le plus souvent — un apercu « en cours » pour toujours, et une
 * fiche qui ne montre jamais rien.
 *
 * La premiere lecture publique demande le decoupage ; les suivantes
 * constatent l'etat. Une seance que personne ne regarde ne coute donc aucun
 * asset chez Cloudflare, ce qui est le bon defaut : la plupart n'en auront
 * jamais besoin.
 *
 * **Publique ne veut pas dire ouverte** : l'adresse est signee quelques
 * minutes, comme celle de la bande-annonce.
 */
app.get('/live/sessions/:id/preview', async (c) => {
  if (!video) {
    return c.json({ error: 'Les vidéos sont indisponibles pour le moment.' }, 503)
  }

  const sessionId = c.req.param('id')
  const service = asService()
  const { data: seance } = await service
    .from('live_sessions')
    .select(
      'id, status, recording_video_id, recording_status, '
        + 'preview_video_id, preview_status, '
        + 'live_courses!inner ( id, title, status )',
    )
    .eq('id', sessionId)
    .maybeSingle()

  if (!seance) return c.json({ error: 'Séance introuvable.' }, 404)
  const ligne = seance as unknown as Record<string, unknown>

  const cours = one<Record<string, unknown>>(
    ligne.live_courses as Record<string, unknown>,
  )
  // Un cours en brouillon n'a pas de vitrine : son apercu non plus.
  if (!cours || cours.status !== 'PUBLISHED') {
    return c.json({ error: 'Séance introuvable.' }, 404)
  }

  const enregistrement = ligne.recording_video_id as string | null
  if (!enregistrement || ligne.recording_status !== 'READY') {
    /*
     * 204 et non 404 : la seance existe, elle n'a simplement pas encore
     * d'enregistrement pret. La fiche n'affiche alors rien, plutot qu'un
     * lecteur qui ne demarre pas.
     */
    return c.body(null, 204)
  }

  let apercu = ligne.preview_video_id as string | null
  let etat = ligne.preview_status as string | null

  if (!apercu) {
    try {
      apercu = await video.createClip({
        videoId: enregistrement,
        startSeconds: EXTRAIT_DIRECT.debut,
        endSeconds: EXTRAIT_DIRECT.debut + EXTRAIT_DIRECT.duree,
        name: `Aperçu — ${String(cours.title ?? 'Cours en direct')}`,
      })
      etat = 'TRANSFERRING'
    } catch (souci) {
      console.error('[apercu] decoupage impossible', souci)
      await service
        .from('live_sessions')
        .update({ preview_status: 'FAILED' })
        .eq('id', sessionId)
      // 204 : le visiteur n'a rien a faire de notre echec de decoupage, et la
      // fiche sait ne rien montrer. L'incident part dans les logs.
      return c.body(null, 204)
    }

    await service
      .from('live_sessions')
      .update({ preview_video_id: apercu, preview_status: etat })
      .eq('id', sessionId)
  } else if (etat === 'TRANSFERRING') {
    const constate = await video.videoState(apercu).catch(() => null)
    if (constate && constate !== etat) {
      etat = constate
      await service
        .from('live_sessions')
        .update({ preview_status: etat })
        .eq('id', sessionId)
    }
  }

  if (etat !== 'READY' || !apercu) return c.body(null, 204)

  // Quelques minutes : le temps de regarder un quart d'heure, et pas le temps
  // de poser l'adresse ailleurs.
  const lecture = await video.playbackUrls(apercu, { ttlSeconds: 1800 })
  return c.json({
    ...lecture,
    url: lecture.hls,
    dureeSecondes: EXTRAIT_DIRECT.duree,
  })
})

/**
 * L'apercu d'un cours en direct : la derniere seance qui en a un.
 *
 * --- Pourquoi au niveau du cours ------------------------------------------
 *
 * `/live/sessions/:id/preview` est la primitive, et elle est juste : un
 * apercu est le decoupage d'UN enregistrement.
 *
 * Mais ce n'est pas la question que se pose un visiteur. Il regarde la
 * grille, voit « Maths 3e, mardi 18 h, 25 000 GNF », et veut savoir a quoi
 * ressemble ce cours — pas a quoi ressemblait la seance du 12 octobre. La
 * seance qu'il s'apprete a reserver n'a d'ailleurs aucun enregistrement :
 * elle n'a pas eu lieu.
 *
 * Cette route cherche donc la **derniere seance terminee** du cours dont
 * l'enregistrement est pret, et redirige la question vers elle.
 *
 * --- Pourquoi une recherche et non une colonne sur le cours --------------
 *
 * On pourrait garder `preview_video_id` sur `live_courses`. Ce serait une
 * troisieme copie du meme etat, a tenir a jour quand une seance plus recente
 * arrive — et celle qu'on oublierait montrerait un extrait de l'an dernier.
 * Une recherche sur un index coute moins cher qu'un etat qui derive.
 */
app.get('/live/courses/:id/preview', async (c) => {
  const service = asService()
  const coursId = c.req.param('id')

  const { data: cours } = await service
    .from('live_courses')
    .select('id, status')
    .eq('id', coursId)
    .maybeSingle()

  // Un brouillon n'a pas de vitrine : son apercu non plus.
  if (!cours || cours.status !== 'PUBLISHED') {
    return c.json({ error: 'Cours introuvable.' }, 404)
  }

  const { data: seance } = await service
    .from('live_sessions')
    .select('id')
    .eq('live_course_id', coursId)
    .eq('status', 'DONE')
    .eq('recording_status', 'READY')
    .order('starts_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  /*
   * 204 et non 404 : le cours existe, il n'a simplement pas encore de seance
   * enregistree. C'est le cas de tout cours qui vient d'etre publie, et la
   * fiche n'affiche alors rien plutot qu'un bouton qui ne mene nulle part.
   */
  if (!seance) return c.body(null, 204)

  // On rend l'identifiant de la seance, et non son extrait : le client
  // appelle ensuite la primitive, qui decoupe a la demande et constate
  // l'etat. Dupliquer ici cette mecanique en ferait une seconde copie a
  // tenir.
  return c.json({ sessionId: seance.id })
})

// --- Cours en direct : generation des seances -------------------------------
//
// Un cours recurrent ne porte que ses creneaux ; ce sont ses occurrences qu'on
// achete. Le generateur les cree a l'avance, et il est **rejouable** : la
// contrainte `unique (live_course_id, starts_at)` fait que relancer ne cree
// aucun doublon. C'est ce qui permet de le declencher par cron sans tenir de
// curseur.

/** Combien de semaines d'avance. Quatre : un mois d'agenda visible. */
const WEEKS_AHEAD = 4

/**
 * Cree les seances manquantes de tous les cours publies.
 *
 * Rend le nombre cree. Ne supprime rien : une seance annulee garde son etat
 * `CANCELLED` et ne doit pas reapparaitre au prochain passage — ce que
 * garantit la contrainte d'unicite, pas une logique de suppression.
 */
async function generateSessions(
  /**
   * Un seul cours, ou tous les cours publies quand c'est nul.
   *
   * Le cron passe a 2 h du matin ; un professeur qui vient de publier son
   * cours ne va pas attendre jusque-la pour voir ses seances apparaitre — il
   * croirait que la publication a echoue.
   */
  coursId?: string,
): Promise<{ created: number; courses: number }> {
  const service = asService()

  let requete = service
    .from('live_courses')
    .select('id, slot_ids')
    .eq('status', 'PUBLISHED')
  if (coursId) requete = requete.eq('id', coursId)
  const { data: cours } = await requete

  if (!cours || cours.length === 0) return { created: 0, courses: 0 }

  const lignes: Record<string, unknown>[] = []
  const maintenant = new Date()

  for (const c of cours) {
    const creneaux = Array.isArray(c.slot_ids)
      ? (c.slot_ids as unknown[]).map(String)
      : []
    for (const occurrence of occurrencesFor(creneaux, {
      from: maintenant,
      weeks: WEEKS_AHEAD,
    })) {
      lignes.push({
        live_course_id: c.id,
        slot_id: occurrence.slotId,
        starts_at: occurrence.startsAt.toISOString(),
        duration_minutes: occurrence.durationMinutes,
        status: 'PLANNED',
      })
    }
  }

  if (lignes.length === 0) return { created: 0, courses: cours.length }

  // `ignoreDuplicates` plutot qu'un `upsert` qui ecrase : une seance existante
  // peut avoir ete annulee, renommee, ou porter une salle. La regenerer
  // effacerait ces changements.
  const { error, count } = await service
    .from('live_sessions')
    .upsert(lignes, {
      onConflict: 'live_course_id,starts_at',
      ignoreDuplicates: true,
      count: 'exact',
    })

  if (error) {
    console.error('[seances] generation impossible', error.message)
    return { created: 0, courses: cours.length }
  }
  return { created: count ?? 0, courses: cours.length }
}

/**
 * Declenchement manuel, reserve a la cle de service.
 *
 * Le cron fait le travail en temps normal ; ce point d'entree sert a verifier
 * apres un deploiement, et a rattraper si une execution a ete manquee. Il
 * n'est pas ouvert a un compte : un client qui pourrait le declencher pourrait
 * le declencher mille fois.
 */
app.post('/live/sessions/generate', async (c) => {
  const cle = c.req.header('X-Service-Key')
  if (!cle || cle !== process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return c.json({ error: 'Non autorisé.' }, 401)
  }
  const bilan = await generateSessions()
  const liberees = await releaseExpiredSeats()
  return c.json({ ...bilan, seatsReleased: liberees })
})

/**
 * La visioconference marche-t-elle, vue du serveur en ligne ?
 *
 * Sous la cle de service : la reponse dit si un cours peut avoir lieu, ce qui
 * n'a pas a etre public. `npm run check:livekit` la lit.
 */
app.get('/live/etat', async (c) => {
  const cle = c.req.header('X-Service-Key')
  if (!cle || cle !== process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return c.json({ error: 'Non autorisé.' }, 401)
  }
  if (!livekit) return c.json({ configuree: false, acceptee: false })

  // Une cle valable ne prouve pas que la presence se compte : LiveKit doit
  // aussi nous appeler, et cet appel se declare a la main dans son tableau de
  // bord. La derniere arrivee ecrite est la seule preuve qu'il le fait.
  const [etat, presence] = await Promise.all([
    livekit.etat(),
    asService()
      .from('session_attendance')
      .select('joined_at')
      .order('joined_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])
  return c.json({
    configuree: true,
    ...etat,
    dernierePresence: (presence.data as { joined_at?: string } | null)?.joined_at ?? null,
  })
})

/**
 * Les rappels de seance, toutes les quinze minutes.
 *
 * La regle et le texte vivent dans `_lib/rappels.ts`. Ici, on lit les seances
 * de l'heure qui vient et on ecrit. L'identifiant se deduit de la seance et du
 * compte : `ignoreDuplicates` fait qu'un rappel ne part qu'une fois, et qu'un
 * rappel deja lu ne redevient pas « nouveau ».
 */
app.post('/live/rappels', async (c) => {
  const cle = c.req.header('X-Service-Key')
  if (!cle || cle !== process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return c.json({ error: 'Non autorisé.' }, 401)
  }

  /*
   * Les places retenues et non payées, rendues à chaque quart d'heure
   * (18/12) : elles ne l'étaient qu'une fois par nuit, alors que l'écran
   * promet vingt minutes. Une séance « complète » le soir même ne l'était
   * que par des places que personne ne paierait.
   */
  await releaseExpiredSeats().catch((e: unknown) =>
    console.error('[places] liberation', e),
  )

  const maintenant = new Date()
  const service = asService()
  const { data, error } = await service
    .from('live_sessions')
    .select(
      'id, starts_at, live_courses ( title, subjects ( name ), teachers ( user_id ) ), '
        + 'session_enrolments ( status, students ( user_id ) )',
    )
    .eq('status', 'PLANNED')
    .gt('starts_at', maintenant.toISOString())
    .lte(
      'starts_at',
      new Date(maintenant.getTime() + MINUTES_AVANT * 60_000).toISOString(),
    )
    .limit(200)
  if (error) {
    console.error('[rappels] seances illisibles', error.message)
    return c.json({ error: 'Les séances n’ont pas pu être lues.' }, 503)
  }

  type Lie = Record<string, unknown> | Record<string, unknown>[] | null
  const lignes = rappelsAEnvoyer(
    (data ?? []).map((brut) => {
      const ligne = brut as unknown as Record<string, unknown>
      const cours = one(ligne.live_courses as Lie)
      const places = (ligne.session_enrolments ?? []) as Record<string, unknown>[]
      return {
        id: String(ligne.id),
        debut: new Date(String(ligne.starts_at)),
        nom:
          String(one(cours?.subjects as Lie)?.name ?? '')
          || String(cours?.title ?? '')
          || 'Votre séance',
        professeur: (one(cours?.teachers as Lie)?.user_id as string | null) ?? null,
        eleves: places
          .filter((place) => place.status === 'CONFIRMED')
          .map((place) => one(place.students as Lie)?.user_id)
          .filter((compte): compte is string => typeof compte === 'string'),
      }
    }),
    maintenant,
  )
  if (lignes.length === 0) return c.json({ rappels: 0 })

  const { error: refus } = await service
    .from('notifications')
    .upsert(lignes, { onConflict: 'id', ignoreDuplicates: true })
  if (refus) {
    console.error('[rappels] ecriture impossible', refus.message)
    return c.json({ error: 'Les rappels n’ont pas pu être écrits.' }, 503)
  }
  return c.json({ rappels: lignes.length })
})

/**
 * Les notifications du compte, pour le site.
 *
 * Le telephone les recoit par la synchronisation ; le site n'avait rien. Sous
 * le jeton de l'appelant : c'est RLS qui dit lesquelles sont les siennes.
 */
app.get('/notifications', async (c) => {
  if (!c.get('userId')) return c.json({ error: 'Connectez-vous.' }, 401)

  const base = asUser(tokenOf(c))
  const [liste, compte] = await Promise.all([
    base
      .from('notifications')
      .select('id, kind, title, body, route, read, created_at')
      .order('created_at', { ascending: false })
      .limit(50),
    base
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('read', false),
  ])
  if (liste.error || compte.error) {
    console.error('[notifications]', liste.error?.message ?? compte.error?.message)
    return c.json({ error: 'Vos notifications n’ont pas pu être lues. Réessayez dans un instant.' }, 503)
  }

  return c.json({
    nonLues: compte.count ?? 0,
    notifications: (liste.data ?? []).map((n) => ({
      id: n.id,
      type: n.kind,
      titre: n.title,
      texte: n.body,
      chemin: n.route,
      lue: n.read === true,
      recueLe: n.created_at,
    })),
  })
})

const luesSchema = z.object({
  /** Une seule, ou toutes quand elle manque. */
  id: z.string().min(1).max(200).optional(),
})

app.post('/notifications/lues', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const corps = luesSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  let geste = asUser(tokenOf(c))
    .from('notifications')
    .update({ read: true, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('read', false)
  if (corps.data.id) geste = geste.eq('id', corps.data.id)

  const { error } = await geste
  if (error) {
    console.error('[notifications] marquage impossible', error.message)
    return c.json({ error: 'La modification n’a pas été enregistrée. Réessayez dans un instant.' }, 503)
  }
  return c.json({ ok: true })
})

// --- Publier un cours en direct --------------------------------------------

const coursSchema = z.object({
  subjectId: z.string().min(1).max(64),
  levelId: z.string().min(1).max(64),
  title: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().max(2000).optional(),

  // Les bornes viennent de `shared/formules/formules.json` (A5), et la
  // contrainte SQL de la migration 0014 porte les memes. Les repeter ici sert
  // a rendre un message lisible plutot qu'une erreur de base : une faute de
  // frappe a sept chiffres doit se voir a l'ecran.
  price: z
    .number()
    .int()
    .min(PRIX_SEANCE_DIRECT.minGnf)
    .max(PRIX_SEANCE_DIRECT.maxGnf),

  // Plus de limite de places (28/12, 0122) : le champ s'accepte encore — une
  // application publiée l'envoie — et ne sert plus à rien.
  seats: z.number().int().min(1).optional(),

  /*
   * Un quiz attache au cours (30/10), facultatif.
   *
   * Le schema ne verifie que la forme. Qu'il soit **le sien** et **publie**
   * se verifie dans `attacher_quiz_au_direct`, cote base — un second chemin
   * d'ecriture oublierait le controle, pas la fonction.
   */
  quizId: z.string().trim().min(1).max(80).optional(),

  // Un exercice de labo joint au cours (0123, 28/12), facultatif : un
  // identifiant de labo du site. La base n'en garde que la forme.
  labo: z.string().regex(/^[a-z]{2,20}$/).optional(),

  // Les identifiants de creneaux choisis. La liste fermee vit dans
  // `shared/scheduling/slots.json` ; un creneau inconnu est refuse ici plutot
  // que de produire des seances a une heure qui n'existe pas.
  /*
   * Quatre au plus, et c est une baisse voulue (25/10).
   *
   * C etait six, et un creneau valait alors **plusieurs jours** : cocher
   * `WD_18` et `WD_20` engageait dix seances par semaine. Un creneau est
   * maintenant une paire `(jour, plage)`, donc quatre creneaux font quatre
   * seances — ce qui est ce que « jusqu a quatre creneaux » veut dire.
   *
   * Les cours deja publies peuvent en porter six ; ce schema ne valide que
   * les nouveaux, et le generateur les sert toujours.
   *
   * --- Douze au plus depuis le 28/10, et quatre recurrences -------------
   *
   * Le plafond du tableau porte deux idees differentes depuis qu une date
   * peut etre ecrite, et les confondre couterait quelque chose :
   *
   *   * une **recurrence** (`WD_18`, `MON:WD_18`) engage le professeur chaque
   *     semaine, indefiniment. Quatre est deja beaucoup, et c est le compte
   *     decide le 25/10 ;
   *   * une **date ecrite** est une seance, une fois. Quatre dates ne font
   *     pas un mois : un professeur qui veut une seance par semaine jusqu aux
   *     examens en ecrit huit ou dix, et le plafond de quatre lui dirait non
   *     pour une raison qui n existe pas.
   *
   * Le tableau monte donc a douze, et `tropDeRecurrences` garde les quatre
   * la ou elles valent. Un seul plafond aurait oblige a choisir entre
   * interdire un mois de seances et autoriser soixante seances par semaine.
   */
  slotIds: z.array(z.string().min(1).max(32)).min(1).max(12),

  /** Faux pour garder le cours en brouillon. */
  publish: z.boolean().default(true),
})

/**
 * Cree un cours en direct, et ses premieres seances.
 *
 * --- Le trou que ceci comble -------------------------------------------
 *
 * Il n'existait **aucun parcours de creation**, ni sur le telephone ni sur le
 * site. Les cours en direct ne pouvaient donc venir que d'un semis manuel, et
 * la consequence se lisait en chaine :
 *
 *   pas de cours -> pas de seance -> pas de place payee -> pas de presence,
 *   pas de groupe de discussion, rien dans « En direct »
 *
 * Trois fonctions terminees et invisibles, pour un formulaire manquant.
 *
 * --- Pourquoi les seances sont generees tout de suite -------------------
 *
 * Le cron de 2 h du matin les aurait creees de toute facon. Mais un professeur
 * qui publie son cours et ne voit rien apparaitre croit que la publication a
 * echoue — et republie. On genere donc pour ce seul cours, immediatement.
 */
const instantSchema = z.object({
  subjectId: z.string().min(1).max(64),
  levelId: z.string().min(1).max(64),
  title: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  price: z
    .number()
    .int()
    .min(PRIX_SEANCE_DIRECT.minGnf)
    .max(PRIX_SEANCE_DIRECT.maxGnf),
  seats: z.number().int().min(1).optional(),
  // Quatre-vingt-dix minutes par defaut, comme une seance planifiee.
  durationMinutes: z.number().int().min(15).max(240).default(90),
})

/**
 * Ouvrir un direct maintenant.
 *
 * --- Pourquoi une route a part -------------------------------------------
 *
 * `POST /live/courses` cree un cours **recurrent** : il exige des creneaux
 * du catalogue (mardi 18 h, samedi 10 h), et le generateur en tire les
 * seances des semaines suivantes. C'est le cas normal, et il le reste.
 *
 * Mais un professeur qui vient de saisir sa matiere et son prix veut
 * souvent commencer tout de suite. Lui faire choisir un creneau recurrent
 * pour un cours unique l'obligerait a declarer une habitude qu'il n'a pas,
 * et l'application annoncerait ensuite « le cours du mardi 18 h » pour une
 * seance ouverte un jeudi a 15 h 20.
 *
 * La seance creee ici n'a donc pas de creneau — `slot_id` est `null` depuis
 * la migration 0035 — et elle commence a l'instant.
 *
 * --- Ce que cette route ne fait pas --------------------------------------
 *
 * Elle n'ouvre pas la salle. `POST /live/sessions/:id/open` existe, tient
 * la fenetre d'ouverture, l'enregistrement et le jeton LiveKit : le client
 * l'appelle juste apres. Deux chemins pour ouvrir une salle finiraient par
 * diverger, et c'est la salle qui en patirait.
 */
app.post('/live/instant', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)
  const manque = await piecesManquantes(teacherId)
  if (manque) return c.json({ error: manque, dossier: true }, 403)

  const corps = instantSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) {
    return c.json(
      {
        error: 'Demande incomplète.',
        detail: corps.error.issues.map(
          (i) => `${i.path.join('.')}: ${i.message}`,
        ),
      },
      400,
    )
  }
  const entree = corps.data
  const service = asService()

  const [{ data: matiere }, { data: niveau }] = await Promise.all([
    service
      .from('subjects')
      .select('id, name')
      .eq('id', entree.subjectId)
      .maybeSingle(),
    service
      .from('levels')
      .select('id, name')
      .eq('id', entree.levelId)
      .maybeSingle(),
  ])
  if (!matiere) return c.json({ error: 'Matière inconnue.' }, 400)
  if (!niveau) return c.json({ error: 'Classe inconnue.' }, 400)

  const titre =
    entree.title?.trim()
    || `${matiere.name as string} — ${niveau.name as string}`

  const { data: cours, error: souciCours } = await service
    .from('live_courses')
    .insert({
      teacher_id: teacherId,
      subject_id: entree.subjectId,
      level_id: entree.levelId,
      title: titre,
      description: entree.description ?? null,
      price: entree.price,
      slot_ids: [],
      status: 'PUBLISHED',
    })
    .select('id')
    .single()

  if (souciCours || !cours) {
    console.error('[direct] creation du cours impossible', souciCours)
    return c.json({ error: 'La création n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  /*
   * La seance commence une minute avant l'instant present.
   *
   * `open` refuse d'ouvrir une salle plus de quinze minutes avant le debut,
   * et refuse aussi une seance terminee. Poser le debut exactement a
   * `now()` marcherait, mais la moindre derive d'horloge entre le Worker et
   * la base rendrait la salle « pas encore ouverte » au premier essai.
   */
  const debut = new Date(Date.now() - 60_000)

  const { data: seance, error: souciSeance } = await service
    .from('live_sessions')
    .insert({
      live_course_id: cours.id,
      slot_id: null,
      starts_at: debut.toISOString(),
      duration_minutes: entree.durationMinutes,
      status: 'PLANNED',
    })
    .select('id, starts_at, duration_minutes')
    .single()

  if (souciSeance || !seance) {
    console.error('[direct] creation de la seance impossible', souciSeance)
    return c.json({ error: 'La création n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  return c.json({
    courseId: cours.id as string,
    sessionId: seance.id as string,
    title: titre,
    startsAt: seance.starts_at as string,
    durationMinutes: seance.duration_minutes as number,
  })
})

app.post('/live/courses', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)
  const manque = await piecesManquantes(teacherId)
  if (manque) return c.json({ error: manque, dossier: true }, 403)

  const corps = coursSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) {
    return c.json(
      {
        error: 'Demande incomplète.',
        detail: corps.error.issues.map(
          (i) => `${i.path.join('.')}: ${i.message}`,
        ),
      },
      400,
    )
  }
  const entree = corps.data

  // Les creneaux, verifies contre la liste fermee. Un identifiant invente
  // produirait des seances a une heure qui n'existe pas, et le generateur les
  // ignorerait en silence — le professeur verrait un cours sans seance.
  //
  // Depuis le 25/10, un creneau peut etre composite — `MON:WD_18` — et
  // `creneauPossible` verifie les deux choses a la fois : que la plage
  // existe, **et** qu elle sert ce jour-la. `SUN:WD_18` est syntaxiquement
  // valable et n existe pas : le jeu partage ne donne `WD_18` que du lundi au
  // vendredi, et le laisser passer ecrirait un cours sans aucune seance.
  //
  // Depuis le 28/10 un creneau peut aussi etre une date et une heure ecrites
  // — `2026-11-03T18:30`. Les trois refus que cela ajoute sont **tous** des
  // etats qui passeraient autrement pour une publication reussie : une date
  // deja passee, une date a trente ans, et une date qui n existe pas (le
  // 31 fevrier s ecrit sans faute). Dans les trois cas le cours s ecrirait et
  // aucune seance ne serait generee.
  const motifs = entree.slotIds
    .map((id) => refusDuCreneau(id))
    .filter((m): m is string => m !== null)
  if (motifs.length > 0) {
    return c.json({ error: motifs.join(' ') }, 400)
  }

  // Quatre recurrences au plus. Le plafond du tableau est a douze pour
  // laisser ecrire un mois de dates, et sans ce second controle il
  // autoriserait douze plages hebdomadaires — soit jusqu a soixante seances
  // par semaine, qu aucun professeur ne tiendra.
  const recurrences = entree.slotIds.filter((id) => lireInstant(id) === null)
  if (recurrences.length > 4) {
    return c.json(
      {
        error:
          'Quatre créneaux hebdomadaires au plus. Au-delà, écrivez des dates.',
      },
      400,
    )
  }

  const service = asService()

  // La matiere et la classe doivent exister : la base les refuserait par cle
  // etrangere, mais avec un message que personne ne peut lire.
  const [{ data: matiere }, { data: niveau }] = await Promise.all([
    service
      .from('subjects')
      .select('id, name')
      .eq('id', entree.subjectId)
      .maybeSingle(),
    service
      .from('levels')
      .select('id, name')
      .eq('id', entree.levelId)
      .maybeSingle(),
  ])
  if (!matiere) return c.json({ error: 'Matière inconnue.' }, 400)
  if (!niveau) return c.json({ error: 'Classe inconnue.' }, 400)

  const { data: cours, error } = await service
    .from('live_courses')
    .insert({
      teacher_id: teacherId,
      subject_id: entree.subjectId,
      level_id: entree.levelId,
      title: entree.title ?? `${matiere.name} — ${niveau.name}`,
      description: entree.description ?? null,
      price: entree.price,
      slot_ids: entree.slotIds,
      status: entree.publish ? 'PUBLISHED' : 'DRAFT',
      labo: entree.labo ?? null,
    })
    .select('id, title, status, price, seats, slot_ids, quiz_id')
    .maybeSingle()

  if (error || !cours) {
    console.error('[cours] creation impossible', error)
    return c.json({ error: 'La création n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  /*
   * --- Le quiz, apres le cours et avant les seances (30/10) ----------
   *
   * Dans cet ordre pour une raison simple : la fonction d'attache a besoin du
   * cours pour verifier qu'il est bien le sien, donc le cours doit exister.
   *
   * --- Et un refus d'attache ne defait PAS le cours ------------------
   *
   * C'est le choix qui compte ici. PostgREST n'a pas de transaction : si
   * l'attache echoue, le cours est deja ecrit. On pourrait le supprimer pour
   * « revenir en arriere » — ce serait pire : le professeur a saisi son
   * titre, son prix, ses creneaux, et il perdrait tout a cause d'un quiz
   * facultatif.
   *
   * Le cours reste donc, sans quiz, et la reponse le dit. Il pourra
   * l'attacher ensuite par `POST /live/courses/:id/quiz` — ce qui est aussi
   * la raison pour laquelle cette route existe.
   */
  let quizAttache: string | null = null
  let quizRefuse: string | null = null

  if (entree.quizId) {
    const { data: attache, error: souciQuiz } = await service.rpc(
      'attacher_quiz_au_direct',
      { p_cours: cours.id as string, p_user: userId, p_quiz: entree.quizId },
    )

    if (souciQuiz) {
      // `23503` vient de la fonction : pas le sien, pas publie, ou inexistant.
      quizRefuse =
        souciQuiz.code === '23503'
          ? 'Ce quiz n’a pas pu être attaché : il doit être le vôtre et '
            + 'publié. Votre cours est créé, vous pouvez l’attacher ensuite.'
          : 'Le quiz n’a pas pu être attaché. Votre cours est créé.'
      console.error('[cours] quiz non attache', souciQuiz.message)
    } else {
      quizAttache =
        ((attache as Record<string, unknown> | null)?.quizId as string | null)
        ?? null
    }
  }

  // Les seances, maintenant — pas dans six heures.
  const bilan = entree.publish
    ? await generateSessions(cours.id as string)
    : { created: 0, courses: 0 }

  return c.json({
    id: cours.id,
    title: cours.title,
    status: cours.status,
    price: cours.price,
    seats: cours.seats,
    slotIds: cours.slot_ids,
    sessionsCreated: bilan.created,
    quizId: quizAttache,
    // Nul en temps normal. Rendu pour que l'ecran puisse le dire : un quiz
    // silencieusement non attache serait decouvert par les familles.
    quizRefuse,
  })
})

/**
 * Attacher ou detacher le quiz d'un cours en direct.
 *
 * --- Pourquoi une route a part, alors que la creation le fait deja ----
 *
 * Trois raisons, et la premiere suffit :
 *
 *   * **un cours existe avant son quiz.** Un professeur publie son cours du
 *     mardi, puis ecrit un quiz le lendemain. Sans cette route, il devrait
 *     recreer le cours — donc perdre ses seances et les places reservees ;
 *   * **une attache peut echouer a la creation** sans defaire le cours. Il
 *     faut un second chemin, sinon le message « vous pourrez l'attacher
 *     ensuite » serait faux ;
 *   * **et on doit pouvoir detacher.** Un `quizId` nul le fait.
 */
const quizDuDirectSchema = z.object({
  quizId: z.string().trim().min(1).max(80).nullable(),
})

app.post('/live/courses/:id/quiz', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const corps = quizDuDirectSchema.safeParse(
    await c.req.json().catch(() => ({})),
  )
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const { data, error } = await asService().rpc('attacher_quiz_au_direct', {
    p_cours: c.req.param('id'),
    p_user: userId,
    p_quiz: corps.data.quizId,
  })

  if (error) {
    if (error.code === '42501') return c.json({ error: 'Cours inaccessible.' }, 403)
    if (error.code === '23503') {
      /*
       * Un seul message pour les trois cas — pas le vôtre, pas publié,
       * inexistant. Les distinguer dirait à un professeur si tel identifiant
       * existe et à qui il appartient.
       */
      return c.json(
        {
          error:
            'Ce quiz doit être le vôtre et publié. Lancez-le depuis « Mes '
            + 'quiz », puis attachez-le.',
        },
        422,
      )
    }
    console.error('[cours] attache impossible', error.message)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 503)
  }

  return c.json(data)
})

/**
 * Modifier un cours deja publie (28/12) : son titre, sa description, son
 * exercice de labo. Le prix et les seances ne bougent pas — des eleves ont pu
 * reserver a ce prix et a ces heures.
 */
const modifCoursSchema = z
  .object({
    title: z.string().trim().min(3).max(120).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    labo: z.string().regex(/^[a-z]{2,20}$/).nullable().optional(),
  })
  .strict()

app.patch('/live/courses/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const corps = modifCoursSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const changes: Record<string, unknown> = {}
  if (corps.data.title !== undefined) changes.title = corps.data.title
  if (corps.data.description !== undefined) {
    changes.description = corps.data.description === '' ? null : corps.data.description
  }
  if (corps.data.labo !== undefined) changes.labo = corps.data.labo
  if (Object.keys(changes).length === 0) {
    return c.json({ error: 'Rien à modifier.' }, 400)
  }

  // Le filtre sur le professeur fait la verification : le cours d'un autre
  // ne se trouve pas, et la reponse est la meme que pour un cours inexistant.
  const { data, error } = await asService()
    .from('live_courses')
    .update(changes)
    .eq('id', c.req.param('id'))
    .eq('teacher_id', teacherId)
    .select('id, title, description, labo')
    .maybeSingle()

  if (error) {
    console.error('[cours] modification impossible', error.message)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 503)
  }
  if (!data) return c.json({ error: 'Cours introuvable.' }, 404)
  return c.json({ course: data })
})

/**
 * Les cours du professeur, avec le compte de leurs seances a venir.
 *
 * Sans cet ecran, il ne peut pas savoir ce qui existe deja — et republierait
 * le meme cours.
 */
app.get('/live/courses/mine', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const service = asService()
  const { data: cours, error } = await service
    .from('live_courses')
    .select(
      'id, title, description, labo, quiz_id, status, price, seats, slot_ids, created_at, ' +
        'subjects ( name ), levels ( name )',
    )
    .eq('teacher_id', teacherId)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('[cours] lecture impossible', error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }

  // Le typage de supabase-js ne traverse pas une jointure imbriquee : il rend
  // `GenericStringError`. Le meme contournement qu ailleurs dans ce fichier.
  const lignes = (cours ?? []) as unknown as Record<string, unknown>[]
  const ids = lignes.map((x) => x.id as string)
  const aVenir = new Map<string, number>()
  if (ids.length > 0) {
    const { data: seances } = await service
      .from('live_sessions')
      .select('live_course_id')
      .in('live_course_id', ids)
      .gte('starts_at', new Date().toISOString())
      .neq('status', 'CANCELLED')
    for (const seance of seances ?? []) {
      const k = seance.live_course_id as string
      aVenir.set(k, (aVenir.get(k) ?? 0) + 1)
    }
  }

  const nomDe = (v: unknown): string | null => {
    const ligne = Array.isArray(v) ? v[0] : v
    return (ligne as { name?: string } | null)?.name ?? null
  }

  return c.json({
    courses: lignes.map((x) => ({
      id: x.id,
      title: x.title,
      status: x.status,
      price: x.price,
      seats: x.seats,
      slotIds: x.slot_ids,
      description: (x.description as string | null) ?? null,
      labo: (x.labo as string | null) ?? null,
      quizId: (x.quiz_id as string | null) ?? null,
      subjectName: nomDe(x.subjects),
      levelName: nomDe(x.levels),
      upcomingSessions: aVenir.get(x.id as string) ?? 0,
    })),
  })
})

/** Les creneaux proposables, pour que l'ecran n'en invente aucun. */
app.get('/live/slots', (c) =>
  c.json({
    sessionMinutes: SESSION_MINUTES,
    slots: SLOTS.map((s) => ({
      id: s.id,
      label: s.label,
      days: s.days,
      start: s.start,
      end: s.end,
    })),
  }),
)

// --- S'inscrire a une seance ------------------------------------------------

const enrolSchema = z.object({
  sessionId: z.string().min(1),
  /** L'eleve concerne. Absent : c'est l'etudiant majeur lui-meme. */
  method: z.enum(['OM', 'MOMO']).optional(),
  payerPhone: z.string().min(8).max(20).optional(),
})

/** Combien de temps une place reste retenue sans paiement. */
const SEAT_HOLD_MINUTES = 20

/**
 * Inscrit a une seance et lance le paiement.
 *
 * L'ordre compte et il n'est pas interchangeable :
 *
 *  1. **prendre la place** — avant tout, parce que c'est la ressource rare.
 *     Lancer le paiement d'abord ferait payer quelqu'un pour une salle pleine ;
 *  2. creer l'inscription, qui retient la place 20 minutes ;
 *  3. lancer le paiement.
 *
 * Si l'une des deux dernieres etapes echoue, la place est rendue tout de suite.
 * Si personne ne paie, le cron la rend a l'expiration.
 */
app.post('/live/enrol', async (c) => {
  const parsed = enrolSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) return c.json({ error: 'Séance non précisée.' }, 400)

  const db = asUser(tokenOf(c))
  const { data: parent } = await db.from('students').select('id').maybeSingle()
  if (!parent) {
    return c.json({ error: 'Ce compte n’a pas de fiche famille.' }, 403)
  }
  const studentId = parent.id as string

  const service = asService()

  // La seance, son cours, son prix. Le prix est relu ici : un montant envoye
  // par le client serait un montant choisi par le client.
  const { data: seance } = await service
    .from('live_sessions')
    .select(
      'id, starts_at, status, live_courses ( id, price, title, teacher_id, seats )',
    )
    .eq('id', parsed.data.sessionId)
    .maybeSingle()

  if (!seance) return c.json({ error: 'Séance introuvable.' }, 404)
  if (seance.status !== 'PLANNED') {
    return c.json({ error: 'Cette séance n’accepte plus d’inscription.' }, 409)
  }
  if (new Date(String(seance.starts_at)).getTime() <= Date.now()) {
    return c.json({ error: 'Cette séance a déjà commencé.' }, 409)
  }

  // PostgREST rend l'objet lie tantot seul, tantot dans un tableau selon la
  // cardinalite qu'il deduit. On accepte les deux plutot que de parier.
  const lie = seance.live_courses as unknown
  const cours = (Array.isArray(lie) ? lie[0] : lie) as
    | Record<string, unknown>
    | null
  const prix = Number(cours?.price ?? 0)
  if (!cours || prix <= 0) {
    return c.json({ error: 'Ce cours n’a pas de prix.' }, 409)
  }

  // Deja inscrit ? On rend l'inscription existante. Les deux index partiels la
  // refuseraient, et un 409 ferait croire a une panne alors que la place est
  // acquise.
  let dejaQuery = service
    .from('session_enrolments')
    .select('id, status')
    .eq('session_id', seance.id as string)
    .eq('student_id', studentId)
    .limit(1)
  const { data: dejas } = await dejaQuery
  const deja = dejas && dejas.length > 0 ? dejas[0] : null

  /*
   * Une place déjà demandée (16/12).
   *
   * Elle répondait « déjà inscrit » quel que soit son état. Après un paiement
   * refusé ou vingt minutes sans valider, la place passe à CANCELLED : l'élève
   * lisait « Il reste à régler 0 GNF », et la séance lui restait fermée.
   * Maintenant : confirmée ou en cours de validation, on le dit ; en attente
   * sans paiement lancé, on le relance ; annulée, on la reprend, siège compris
   * (plus bas, après la prise du siège).
   */
  const { data: achatLie } = deja
    ? await service
        .from('course_purchases')
        .select('id, status, amount, provider_ref, updated_at')
        .eq('enrolment_id', deja.id as string)
        .maybeSingle()
    : { data: null }

  if (deja && deja.status !== 'CANCELLED') {
    const aRelancer =
      deja.status === 'PENDING'
      && achatLie != null
      && achatLie.status === 'PENDING'
      && (achatLie.provider_ref == null
        || (await relancerLaDemande(String(achatLie.provider_ref), achatLie.updated_at)))
    if (!aRelancer || !achatLie) {
      return c.json({
        id: deja.id,
        status: deja.status,
        amount: Number(achatLie?.amount ?? prix),
        alreadyEnrolled: true,
      })
    }
    const relance = await startPayment(c, {
      purchaseId: achatLie.id as string,
      amount: Number(achatLie.amount ?? prix),
      method: parsed.data.method,
      payerPhone: parsed.data.payerPhone,
      courseTitle: String(cours.title ?? 'Cours en direct'),
    })
    return c.json({
      id: deja.id,
      purchaseId: achatLie.id,
      status: 'PENDING',
      amount: Number(achatLie.amount ?? prix),
      holdsMinutes: SEAT_HOLD_MINUTES,
      alreadyEnrolled: true,
      ...relance,
    })
  }

  // 1. La place, de maniere atomique.
  const { data: prise } = await service.rpc('claim_session_seat', {
    session: seance.id as string,
  })
  if (prise !== true) {
    // Plus de limite de places (0122) : seule une séance qui n'est plus
    // ouverte refuse encore une inscription.
    return c.json({ error: 'Cette séance n’est plus ouverte à la réservation.' }, 409)
  }

  const rendreLaPlace = () =>
    service.rpc('release_session_seat', { session: seance.id as string })

  /*
   * --- La place comprise dans l'abonnement de l'école (19/12) -----------
   *
   * Décision du propriétaire : l'abonnement d'une école comprend les séances
   * de ses propres professeurs. Son élève est inscrit tout de suite, sans
   * paiement ; la règle vit dans `ecoleQuiCouvre`, éprouvée hors ligne.
   */
  const couverte = await ecoleQuiCouvreLaPlace(
    String(cours.teacher_id ?? ''),
    String(c.get('userId') ?? ''),
  )
  if (couverte) {
    const ecrite = deja
      ? await service
          .from('session_enrolments')
          .update({ status: 'CONFIRMED', updated_at: new Date().toISOString() })
          .eq('id', deja.id as string)
          .select('id')
          .single()
      : await service
          .from('session_enrolments')
          .insert({
            id: crypto.randomUUID(),
            session_id: seance.id as string,
            student_id: studentId,
            status: 'CONFIRMED',
          })
          .select('id')
          .single()
    if (ecrite.error || !ecrite.data) {
      await rendreLaPlace()
      return c.json({ error: 'L’inscription n’a pas abouti.' }, 500)
    }
    return c.json(
      {
        id: ecrite.data.id,
        status: 'CONFIRMED',
        amount: 0,
        comprise: true,
        alreadyEnrolled: Boolean(deja),
      },
      deja ? 200 : 201,
    )
  }

  // La place annulée se reprend : même ligne, même achat, siège repris.
  if (deja) {
    const commissionReprise = Math.round(prix * COURSE_COMMISSION)
    const { error: echecReprise } = await service
      .from('session_enrolments')
      .update({
        status: 'PENDING',
        holds_until: new Date(Date.now() + SEAT_HOLD_MINUTES * 60_000).toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', deja.id as string)
    const achatRepris = achatLie
      ? await service
          .from('course_purchases')
          .update({
            status: 'PENDING',
            provider_ref: null,
            amount: prix,
            commission: commissionReprise,
            updated_at: new Date().toISOString(),
          })
          .eq('id', achatLie.id as string)
          .select('id')
          .single()
      : await service
          .from('course_purchases')
          .insert({
            id: crypto.randomUUID(),
            course_id: null,
            enrolment_id: deja.id as string,
            student_id: studentId,
            amount: prix,
            commission: commissionReprise,
            status: 'PENDING',
          })
          .select('id')
          .single()
    if (echecReprise || achatRepris.error || !achatRepris.data) {
      await rendreLaPlace()
      return c.json({ error: 'Le paiement n’a pas pu être préparé.' }, 500)
    }
    const lancement = await startPayment(c, {
      purchaseId: achatRepris.data.id as string,
      amount: prix,
      method: parsed.data.method,
      payerPhone: parsed.data.payerPhone,
      courseTitle: String(cours.title ?? 'Cours en direct'),
    })
    return c.json(
      {
        id: deja.id,
        purchaseId: achatRepris.data.id,
        status: 'PENDING',
        amount: prix,
        holdsMinutes: SEAT_HOLD_MINUTES,
        alreadyEnrolled: false,
        ...lancement,
      },
      201,
    )
  }

  // 2. L'inscription, qui retient la place.
  const { data: inscription, error: echecInscription } = await service
    .from('session_enrolments')
    .insert({
      id: crypto.randomUUID(),
      session_id: seance.id as string,
      student_id: studentId,
      status: 'PENDING',
      holds_until: new Date(
        Date.now() + SEAT_HOLD_MINUTES * 60_000,
      ).toISOString(),
    })
    .select('id, status')
    .single()

  if (echecInscription || !inscription) {
    await rendreLaPlace()
    return c.json({ error: 'L’inscription n’a pas abouti.' }, 500)
  }

  // 3. Le paiement — exactement le meme chemin que pour un cours video, avec le
  // prix relu en base et la commission calculee ici.
  const commission = Math.round(prix * COURSE_COMMISSION)
  const { data: achat, error: echecAchat } = await service
    .from('course_purchases')
    .insert({
      id: crypto.randomUUID(),
      // Un achat porte soit un cours video, soit une inscription — jamais les
      // deux (contrainte `course_purchases_target_check`, migration 0015).
      course_id: null,
      enrolment_id: inscription.id as string,
      student_id: studentId,
      amount: prix,
      commission,
      status: 'PENDING',
    })
    .select('id')
    .single()

  if (echecAchat || !achat) {
    // Sans ligne de paiement, personne ne pourra jamais payer cette place :
    // on la rend tout de suite plutot que de la laisser bloquee 20 minutes.
    await service
      .from('session_enrolments')
      .update({ status: 'CANCELLED' })
      .eq('id', inscription.id as string)
    await rendreLaPlace()
    return c.json({ error: 'Le paiement n’a pas pu être préparé.' }, 500)
  }

  const lancement = await startPayment(c, {
    purchaseId: achat.id as string,
    amount: prix,
    method: parsed.data.method,
    payerPhone: parsed.data.payerPhone,
    courseTitle: String(cours.title ?? 'Cours en direct'),
  })

  return c.json(
    {
      id: inscription.id,
      purchaseId: achat.id,
      status: 'PENDING',
      amount: prix,
      holdsMinutes: SEAT_HOLD_MINUTES,
      alreadyEnrolled: false,
      ...lancement,
    },
    201,
  )
})

/**
 * Libere les places retenues sans paiement.
 *
 * Appelee par le cron. Sans elle, une inscription abandonnee garderait sa place
 * pour toujours et la seance afficherait complet en etant vide.
 */
/**
 * L'école qui couvre la place d'un élève à la séance d'un professeur, ou
 * `null` (19/12). Lit les écoles du professeur, les classes de l'élève et les
 * abonnements ; c'est `ecoleQuiCouvre` qui décide.
 */
async function ecoleQuiCouvreLaPlace(
  teacherId: string,
  userId: string,
): Promise<string | null> {
  if (!teacherId || !userId) return null
  const service = asService()
  const [{ data: duProfesseur }, { data: deLEleve }] = await Promise.all([
    service
      .from('institution_teachers')
      .select('institution_id')
      .eq('teacher_id', teacherId)
      .eq('status', 'ACTIVE'),
    service
      .from('institution_class_students')
      .select('id, institution_classes!inner ( institution_id )')
      .eq('student_user_id', userId)
      .neq('status', 'ENDED'),
  ])
  const ecolesDuProfesseur = (duProfesseur ?? []).map((l) => String(l.institution_id))
  const ecolesDeLEleve = (deLEleve ?? [])
    .map((l) => {
      const lie = (l as { institution_classes?: unknown }).institution_classes
      const classe = (Array.isArray(lie) ? lie[0] : lie) as { institution_id?: string } | null
      return classe?.institution_id ?? null
    })
    .filter((id): id is string => Boolean(id))
  const communes = ecolesDuProfesseur.filter((id) => ecolesDeLEleve.includes(id))
  if (communes.length === 0) return null

  // L'accès de l'école, essai de soixante jours compris (`ecole_a_acces`,
  // 0077) : une école qui vient de s'inscrire couvre déjà ses élèves.
  const ecolesOuvertes: string[] = []
  for (const ecole of communes) {
    const { data: acces } = await service.rpc('ecole_a_acces', { p_institution: ecole })
    if (acces === true) ecolesOuvertes.push(ecole)
  }

  return ecoleQuiCouvre({ ecolesDuProfesseur, ecolesDeLEleve, ecolesOuvertes })
}

async function releaseExpiredSeats(): Promise<number> {
  const service = asService()
  const { data: expirees } = await service
    .from('session_enrolments')
    .select('id, session_id')
    .eq('status', 'PENDING')
    .lt('holds_until', new Date().toISOString())
    .limit(200)

  if (!expirees || expirees.length === 0) return 0

  for (const e of expirees) {
    await service
      .from('session_enrolments')
      .update({ status: 'CANCELLED', updated_at: new Date().toISOString() })
      .eq('id', e.id as string)
    await service.rpc('release_session_seat', { session: e.session_id })
  }
  return expirees.length
}

/** Les seances a venir d'un cours, pour le professeur comme pour l'eleve. */
/**
 * La grille publique des cours en direct.
 *
 * =========================================================================
 * Cette route n'existait pas, et l'APK l'appelait depuis des semaines
 * =========================================================================
 *
 * `LiveApi.sessions()` interroge `/live/sessions`. **Le Worker ne la
 * déclarait pas.** Vérifié le 30/10 contre la production :
 * `GET https://eduquali-api.…/api/v1/live/sessions` → **404**.
 *
 * Deux écrans en dépendent, et chacun échoue à sa façon :
 *
 *   * `live_grid_page.dart` — la grille publique du téléphone. Vide ;
 *   * `live_now_section.dart` — la bande « en direct maintenant » du tableau
 *     de bord, qui porte `.catchError((_) => <LiveSessionSummary>[])`. Elle
 *     n'affiche donc **rien du tout**, sans message, sans trace. Une bande
 *     vide se lit « aucun cours en direct », pas « la route n'existe pas ».
 *
 * Le site, lui, marche : il lit `live_sessions` directement par PostgREST
 * (`supabase.ts → liveSessions`). C'est pour ça que le défaut a tenu — la
 * grille **fonctionne** quand on la regarde sur un écran d'ordinateur, et
 * c'est l'APK que les familles guinéennes ont.
 *
 * --- Cette route reprend la requête du site, à l'identique ------------
 *
 * Mêmes filtres, mêmes valeurs de repli, même calcul de places. Les deux
 * doivent répondre la même chose : une grille qui diffère entre le site et le
 * téléphone est pire que l'absence de l'une des deux, parce qu'on ne sait
 * plus laquelle croire.
 *
 * `seatsLeft` est borné à zéro — un compteur déréglé afficherait
 * « -1 place ».
 */
/**
 * Le rattrapage : les seances passees de l'eleve, et ou en est leur
 * rediffusion (B3).
 *
 * --- Pourquoi une route a part, et pas un filtre sur la grille ----------
 *
 * La grille (`GET /live/sessions`) est **publique** et tournee vers l'avenir :
 * elle montre ce qu'on peut reserver. Celle-ci est personnelle et tournee vers
 * le passe : elle ne montre que les seances ou cette personne avait une place.
 *
 * Les melanger aurait demande un parametre qui change la nature de la reponse —
 * publique ou privee selon un drapeau — et c'est le genre de route dont on
 * oublie un jour de verifier le compte.
 *
 * --- Les trois etats, et pourquoi on les rend tous -----------------------
 *
 * `READY` — regardable ; `TRANSFERRING` / `RECORDING` — en preparation ;
 * `FAILED` ou rien — il n'y en aura pas.
 *
 * Une liste qui ne montrerait que les rediffusions pretes serait vide juste
 * apres le cours, c'est-a-dire au moment ou on la consulte. L'eleve
 * conclurait qu'il n'y en a pas, et ne reviendrait pas.
 */
app.get('/live/rattrapage', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const service = asService()
  const { data: eleve } = await service
    .from('students')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()

  if (!eleve) return c.json({ sessions: [] })

  const { data: places } = await service
    .from('session_enrolments')
    .select(
      `session_id,
       live_sessions!inner (
         id, starts_at, status, recording_status,
         live_courses ( title, subjects ( name ), levels ( name ) )
       )`,
    )
    .eq('student_id', eleve.id as string)
    .eq('status', 'CONFIRMED')
    .lte('live_sessions.starts_at', new Date().toISOString())
    .order('session_id', { ascending: false })
    .limit(50)

  const seances = (places ?? []).map((place) => {
    const seance = (one(place.live_sessions as never) ?? {}) as Record<
      string,
      unknown
    >
    const cours = one(seance.live_courses as never) as
      | Record<string, unknown>
      | undefined
    const matiere = one(cours?.subjects as never) as
      | Record<string, unknown>
      | undefined
    const niveau = one(cours?.levels as never) as
      | Record<string, unknown>
      | undefined

    const etat = (seance.recording_status as string | null) ?? null

    return {
      id: seance.id,
      startsAt: seance.starts_at,
      // Le titre de la seance, ou la matiere a defaut : c'est ce que la
      // grille affiche deja, et deux ecrans qui nomment la meme seance
      // autrement font croire a deux seances.
      title: (cours?.title as string | null) ?? null,
      subject: (matiere?.name as string | null) ?? null,
      level: (niveau?.name as string | null) ?? null,
      recordingStatus: etat,
      available: etat === 'READY',
    }
  })

  // Les plus recentes d'abord : on rattrape ce qu'on vient de manquer, pas
  // ce qu'on a manque il y a trois semaines.
  seances.sort((a, b) =>
    String(b.startsAt ?? '').localeCompare(String(a.startsAt ?? '')),
  )

  return c.json({ sessions: seances })
})

app.get('/live/sessions', async (c) => {
  const { subjectId, levelId, days } = c.req.query()

  // Vingt-huit jours par défaut, comme le site : un mois de grille est ce
  // qu'on consulte, et au-delà les séances ne sont pas encore générées.
  const jours = Math.min(Math.max(Number(days) || 28, 1), 90)
  const jusqua = new Date(Date.now() + jours * 86_400_000).toISOString()

  // Lecture publique : la grille se consulte sans compte, comme sur le site.
  // `asUser` sans jeton reste la clé anonyme, et c'est RLS qui filtre.
  let requete = asUser(tokenOf(c))
    .from('live_sessions')
    .select(
      `id, live_course_id, slot_id, starts_at, duration_minutes, status,
       seats_taken,
       live_courses!inner (
         id, price, seats, title, teacher_id, status, quiz_id,
         quizzes ( id, status, visibility ),
         subjects ( id, name, code ),
         levels ( id, name, code, category ),
         teachers ( user_id )
       )`,
    )
    .eq('status', 'PLANNED')
    .eq('live_courses.status', 'PUBLISHED')
    .gte('starts_at', new Date().toISOString())
    .lte('starts_at', jusqua)
    .order('starts_at', { ascending: true })
    .limit(200)

  if (subjectId) requete = requete.eq('live_courses.subject_id', subjectId)
  if (levelId) requete = requete.eq('live_courses.level_id', levelId)

  const { data, error } = await requete
  if (error) {
    console.error('[direct] grille illisible', error.message)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 503)
  }

  const lignes = (data ?? []) as unknown as Record<string, unknown>[]
  if (lignes.length === 0) return c.json([])

  const premier = (valeur: unknown): Record<string, unknown> | null => {
    if (Array.isArray(valeur)) {
      return (valeur[0] as Record<string, unknown>) ?? null
    }
    return (valeur as Record<string, unknown>) ?? null
  }

  /*
   * Les noms en UN appel, et non un par séance.
   *
   * Une grille d'un mois porte facilement cent séances, dont beaucoup du même
   * professeur. Un appel par ligne ferait cent lectures pour une dizaine de
   * noms — et sur un Worker, cent lectures se paient en temps de calcul.
   */
  const comptes = new Set<string>()
  for (const ligne of lignes) {
    const cours = premier(ligne.live_courses)
    const prof = cours ? premier(cours.teachers) : null
    const userId = prof?.user_id
    if (typeof userId === 'string' && userId !== '') comptes.add(userId)
  }

  const noms = new Map<string, string>()
  if (comptes.size > 0) {
    /*
     * `public_teacher_identities` et non `profiles`.
     *
     * C'est la vue qui expose ce qu'un professeur a accepté de montrer. Lire
     * `profiles` avec la clé de service rendrait aussi le numéro de téléphone
     * sur une route **publique** — le genre de fuite qu'on n'écrit pas
     * exprès, et qu'on obtient en choisissant la table la plus évidente.
     */
    const { data: identites } = await asService()
      .from('public_teacher_identities')
      .select('id, first_name, last_name')
      .in('id', [...comptes])

    for (const identite of (identites ?? []) as Record<string, unknown>[]) {
      const id = identite.id
      if (typeof id !== 'string') continue
      noms.set(
        id,
        `${identite.first_name ?? ''} ${identite.last_name ?? ''}`.trim(),
      )
    }
  }

  return c.json(
    lignes.map((ligne) => {
      const cours = premier(ligne.live_courses) ?? {}
      const prof = premier(cours.teachers)
      const userId = typeof prof?.user_id === 'string' ? prof.user_id : ''
      const prises = typeof ligne.seats_taken === 'number' ? ligne.seats_taken : 0
      const matiere = premier(cours.subjects)
      const niveau = premier(cours.levels)

      return {
        id: String(ligne.id ?? ''),
        courseId: String(ligne.live_course_id ?? ''),
        slotId: String(ligne.slot_id ?? ''),
        startsAt: String(ligne.starts_at ?? ''),
        durationMinutes:
          typeof ligne.duration_minutes === 'number'
            ? ligne.duration_minutes
            : 90,
        status: 'PLANNED',
        // Plus de limite de places (28/12) : `illimite` le dit au site. Les
        // deux nombres restent pour l'application mobile publiée, qui dit
        // « complet » quand `seatsLeft` tombe à zéro : ils ne s'épuisent pas.
        illimite: true,
        seatsTaken: prises,
        seatsLeft: PLACES_POUR_L_APPLICATION,
        seats: PLACES_POUR_L_APPLICATION,
        price: typeof cours.price === 'number' ? cours.price : 0,
        subject: matiere
          ? { id: String(matiere.id ?? ''), name: String(matiere.name ?? '') }
          : { id: '', name: 'Matière non précisée' },
        level: niveau
          ? { id: String(niveau.id ?? ''), name: String(niveau.name ?? '') }
          : { id: '', name: '' },
        teacherId: String(cours.teacher_id ?? ''),
        teacherName: noms.get(userId) ?? '',
        title: cours.title == null ? null : String(cours.title),
        /*
         * --- Le quiz attaché, et la condition qui compte (30/10) --------
         *
         * **Seulement s'il est encore publié et public.**
         *
         * Un professeur peut masquer un quiz (`HIDDEN`) après l'avoir
         * attaché. Sans ce filtre, la grille continuerait de l'annoncer —
         * « Quiz inclus » sur la vignette — et `quiz_a_passer`, qui ne sert
         * que les quiz publiés, refuserait de le rendre. Annoncé d'un côté,
         * refusé de l'autre, et découvert par une famille qui a payé sa
         * place.
         *
         * Seul son identifiant : la grille n'a pas besoin du titre, et le
         * chercher coûterait une lecture de plus par cours pour une
         * pastille.
         *
         * ⚠ Ce filtre était d'abord dans une fonction SQL, `quiz_du_direct`,
         * **que rien n'appelait** — et le commentaire d'ici affirmait qu'un
         * « écran de détail » l'appelait, alors qu'aucun écran de ce genre
         * n'existe. La règle vivait donc dans une fonction morte pendant que
         * la grille annonçait sans filtrer. La fonction est partie ; la règle
         * est ici, où elle sert.
         */
        quizId: (() => {
          const attache = premier(cours.quizzes)
          if (attache == null || cours.quiz_id == null) return null
          const servable =
            attache.status === 'PUBLISHED' && attache.visibility === 'PUBLIC'
          return servable ? String(cours.quiz_id) : null
        })(),
      }
    }),
  )
})

app.get('/live/courses/:id/sessions', async (c) => {
  const rows = await asUser(tokenOf(c))
    .from('live_sessions')
    .select('id, slot_id, starts_at, duration_minutes, status')
    .eq('live_course_id', c.req.param('id'))
    .gte('starts_at', new Date().toISOString())
    .order('starts_at', { ascending: true })
    .limit(60)

  if (rows.error) return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  return c.json(rows.data ?? [])
})

// --- Achat d'un cours video ------------------------------------------------
//
// **Le client n'envoie que l'identifiant du cours.** Il n'envoie pas le prix :
// un montant qui vient du navigateur est un montant choisi par le navigateur.
// Le prix se relit dans `video_courses`, la commission se calcule ici, et la
// ligne est ecrite avec la cle de service — la politique d'insertion a ete
// retiree du client par la migration 0012.
//
// L'achat est enregistre `PENDING`. Il n'y a pas encore d'encaissement : aucun
// fournisseur de paiement n'est branche, et `has_bought_course()` n'ouvre les
// videos qu'a l'etat `PAID`. Ce point d'entree cree donc une demande, pas un
// acces — ce qui est la verite de ce qui se passe, et ce qui evite de donner
// le cours a qui appuie sur le bouton.
//
// Quand l'API de l'operateur sera branchee, c'est ici que partira la demande
// de paiement, et un second point d'entree recevra sa confirmation
// (`provider_ref`, `paid_at`, puis `status = 'PAID'`).

/**
 * L'encaisseur, quand il est configure.
 *
 * `null` sans configuration, et c'est un mode de fonctionnement a part
 * entiere : la demande d'achat s'enregistre `PENDING` et personne n'est
 * debite. C'est l'etat du produit tant que le compte marchand n'existe pas, et
 * l'ecran le dit — « rien n'est debite maintenant ».
 */
const djomyConfig = {
  // `DJOMY_ENVIRONMENT` vient de `[vars]` dans `wrangler.toml`, pas d'un
  // secret : ce n'est pas une donnee sensible, et la voir versionnee par
  // environnement de deploiement est precisement ce qui evite de se tromper.
  environment: process.env.DJOMY_ENVIRONMENT as
    | 'sandbox'
    | 'production'
    | undefined,
  baseUrl: (process.env.DJOMY_BASE_URL ?? '').replace(/\/$/, ''),
  clientId: process.env.DJOMY_CLIENT_ID ?? '',
  clientSecret: process.env.DJOMY_CLIENT_SECRET ?? '',
  // La documentation dit « la cle secrete du marchand (clientSecret) ». On
  // accepte une cle distincte au cas ou l'espace developpeur en delivre une.
  webhookSecret:
    process.env.DJOMY_WEBHOOK_SECRET ?? process.env.DJOMY_CLIENT_SECRET ?? '',
  countryCode: process.env.DJOMY_COUNTRY ?? 'GN',
}

const djomy = Djomy.isConfigured(djomyConfig) ? new Djomy(djomyConfig) : null

/**
 * Des cles sans environnement declare : on refuse d'encaisser.
 *
 * C'est le cas qui merite un refus plutot qu'un defaut. Choisir « production »
 * facturerait de vrais clients depuis un poste de developpement ; choisir
 * « sandbox » laisserait une mise en ligne encaisser dans le vide pendant des
 * semaines, et le defaut ne se verrait qu'au premier client qui reclame son
 * cours. Les deux se decouvrent trop tard.
 */
if (!djomy && djomyConfig.clientId !== '') {
  console.error(
    '[djomy] cles presentes mais configuration incomplete — encaissement ' +
      'desactive. Verifier DJOMY_ENVIRONMENT (sandbox|production), ' +
      'DJOMY_BASE_URL, DJOMY_CLIENT_ID, DJOMY_CLIENT_SECRET.',
  )
} else if (djomy) {
  console.log(`[djomy] encaissement actif en ${djomy.environment}`)
}

const purchaseSchema = z.object({
  courseId: z.string().min(1),
  /**
   * Le portefeuille choisi. Absent, aucun paiement n'est demande : la ligne
   * reste une intention, ce qui sert tant que l'encaissement n'existe pas.
   */
  method: z.enum(['OM', 'MOMO']).optional(),
  /**
   * Le numero qui paie. Par defaut celui du compte — mais on paie souvent avec
   * le portefeuille d'un proche, et imposer celui du compte ferait echouer la
   * moitie des paiements.
   */
  payerPhone: z.string().min(8).max(20).optional(),
})

/** La part retenue par la plateforme, identique aux deux clients. */
/**
 * La part retenue sur la vente d'un cours video.
 *
 * 0,20 : le taux arrete le 08/12. Il etait passe a 0,30 le 22/10, le contrat
 * annoncant deux prix pour le meme geste — la commission avait ete retenue
 * plutot que le paiement unique de 100 000 GNF, parce que le professeur ne
 * peut pas avancer deux mois d'abonnement avant sa premiere vente.
 *
 * **Ce taux sert aussi aux seances en direct**, et pas seulement aux cours
 * video. Cette route-ci les encaissait deja avec lui (`/sessions/:id/enrol`,
 * plus haut), tandis que `revenus_enseignant` recomptait le meme direct a
 * 60/100. Un professeur payait donc une commission et en lisait une autre
 * dans ses revenus. Migration 0069 aligne le SQL sur cette constante.
 *
 * La meme valeur vit dans le mobile et dans le site, et `formules.json` la
 * tient : les epreuves des trois la comparent a celle du fichier partage.
 */
const COURSE_COMMISSION = 0.2

app.post('/purchases', async (c) => {
  const parsed = purchaseSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) {
    return c.json({ error: 'Cours non précisé.' }, 400)
  }

  // La fiche de l'acheteur, lue sous SON jeton : c'est RLS qui garantit qu'on
  // ne peut pas acheter au nom de quelqu'un d'autre, et non un parametre.
  const db = asUser(tokenOf(c))
  const { data: parent } = await db.from('students').select('id').maybeSingle()
  if (!parent) {
    return c.json(
      { error: 'Ce compte n’a pas de fiche famille. Connectez-vous.' },
      403,
    )
  }

  const service = asService()
  const { data: course } = await service
    .from('video_courses')
    .select('id, title, price, status, teacher_id')
    .eq('id', parsed.data.courseId)
    .maybeSingle()
  if (!course) return c.json({ error: 'Cours introuvable.' }, 404)
  if (course.status !== 'PUBLISHED') {
    return c.json({ error: 'Ce cours n’est plus en vente.' }, 409)
  }

  const studentId = parent.id as string

  // Deja achete ? On rend la ligne existante au lieu d'en creer une seconde :
  // la contrainte d'unicite la refuserait, et un 409 ferait croire a une panne
  // alors que l'acces est deja acquis — ou la demande deja enregistree.
  const { data: existing } = await service
    .from('course_purchases')
    .select('id, status, amount, provider_ref, updated_at')
    .eq('course_id', course.id)
    .eq('student_id', studentId)
    .maybeSingle()

  if (existing) {
    // Une demande en attente **sans reference d'operateur** est une tentative
    // qui n'a pas abouti : l'appel a Djomy a echoue, ou aucun n'a ete fait. La
    // contrainte d'unicite empeche d'en creer une seconde, donc sans cette
    // reprise le cours devenait inachetable pour toujours.
    //
    // Un paiement refusé ou abandonné se retente aussi (16/12) : la ligne
    // restait FAILED, et « Réessayer » renvoyait le même échec.
    const echoue = existing.status === 'FAILED' || existing.status === 'CANCELLED'
    const aRelancer =
      (existing.status === 'PENDING' && existing.provider_ref == null)
      || echoue
      || (existing.status === 'PENDING'
        && (await relancerLaDemande(String(existing.provider_ref), existing.updated_at)))

    if (!aRelancer) {
      return c.json({
        id: existing.id,
        status: existing.status,
        amount: existing.amount,
        alreadyRequested: true,
      })
    }

    let montant = Number(existing.amount ?? 0)
    if (echoue) {
      // La ligne repart à zéro, au prix du jour.
      montant = Number(course.price ?? 0)
      if (montant <= 0) return c.json({ error: 'Ce cours n’a pas de prix.' }, 409)
      const { error: remise } = await service
        .from('course_purchases')
        .update({
          status: 'PENDING',
          provider_ref: null,
          amount: montant,
          commission: Math.round(montant * COURSE_COMMISSION),
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id as string)
      if (remise) {
        return c.json({ error: 'La demande n’a pas pu être enregistrée.' }, 500)
      }
    }

    const relance = await startPayment(c, {
      purchaseId: existing.id as string,
      amount: montant,
      method: parsed.data.method,
      payerPhone: parsed.data.payerPhone,
      courseTitle: String(course.title ?? ''),
    })
    return c.json({
      id: existing.id,
      status: 'PENDING',
      amount: montant,
      alreadyRequested: true,
      ...relance,
    })
  }

  const price = Number(course.price ?? 0)
  if (price <= 0) {
    return c.json({ error: 'Ce cours n’a pas de prix.' }, 409)
  }

  // Le prix et la commission sont figes maintenant : changer le tarif plus
  // tard ne doit pas reecrire ce qui a ete demande.
  const commission = Math.round(price * COURSE_COMMISSION)

  const { data: created, error } = await service
    .from('course_purchases')
    .insert({
      id: crypto.randomUUID(),
      course_id: course.id,
      student_id: studentId,
      amount: price,
      commission,
      status: 'PENDING',
    })
    .select('id, status, amount')
    .single()

  if (error || !created) {
    return c.json({ error: 'La demande n’a pas pu être enregistrée.' }, 500)
  }

  // La ligne existe avant l'appel a l'operateur, et dans cet ordre : si Djomy
  // repond apres un delai ou pas du tout, la demande est deja tracee et le
  // webhook saura la retrouver par `merchantPaymentReference`. L'inverse —
  // appeler d'abord — perdrait un paiement reussi dont nous n'aurions aucune
  // trace.
  const lancement = await startPayment(c, {
    purchaseId: created.id as string,
    amount: price,
    method: parsed.data.method,
    payerPhone: parsed.data.payerPhone,
    courseTitle: String(course.title ?? ''),
  })

  // Aucun appel au journal ici : l'intergiciel d'audit enregistre toute
  // mutation (`isAuditable`), celle-ci comprise, avec l'appelant et la charge
  // utile. Un second enregistrement ferait deux lignes pour un achat.

  return c.json(
    {
      id: created.id,
      status: created.status,
      amount: created.amount,
      alreadyRequested: false,
      ...lancement,
    },
    201,
  )
})

/**
 * Demande le paiement a Djomy et enregistre ce qu'il rend.
 *
 * Rend ce que le client doit savoir : si une confirmation est attendue sur le
 * telephone du payeur, ou s'il faut le rediriger. Un echec n'est pas fatal — la
 * demande reste enregistree, le message explique, et un nouvel appel reprendra
 * la meme ligne.
 */
/**
 * Une demande déjà partie vers l'encaisseur : la relancer, ou attendre ? (18/12)
 *
 * Une demande `PENDING` avec sa référence bloquait toute nouvelle tentative,
 * pour toujours : rien ne revenait demander à l'encaisseur, et un payeur dont
 * le téléphone n'avait pas sonné ne pouvait plus payer. On le demande donc à
 * Djomy — seulement après dix minutes, pour ne pas doubler une demande que
 * le payeur est en train de valider. Échouée ou annulée : on relance. Réussie :
 * le webhook s'est perdu, on ne relance surtout pas, et on le signale.
 */
async function relancerLaDemande(
  ref: string,
  depuis: unknown,
): Promise<boolean> {
  if (!djomy) return false
  const age = typeof depuis === 'string' ? Date.now() - Date.parse(depuis) : Infinity
  if (age < 10 * 60_000) return false
  try {
    const statut = await djomy.paymentStatus(ref)
    if (statut === 'SUCCESS') {
      console.error('[paiement] payé chez l’encaisseur, webhook manquant', { ref })
      return false
    }
    return statut === 'FAILED' || statut === 'CANCELLED'
  } catch {
    return false
  }
}

async function startPayment(
  c: Context,
  input: {
    purchaseId: string
    amount: number
    method?: 'OM' | 'MOMO'
    payerPhone?: string
    courseTitle: string
    /*
     * La table de l'achat, et ce que l'encaisseur affichera.
     *
     * Le lancement d'un paiement etait ecrit pour un cours video : il
     * recopiait la reference de l'encaisseur dans `course_purchases`, en dur.
     * Une formule s'achete par le meme geste — meme portefeuille, meme
     * telephone qui sonne — et un second lanceur aurait ete une seconde
     * occasion d'oublier la reference, ce qui rend un achat non rapprochable.
     */
    table?: 'course_purchases' | 'plan_purchases' | 'annonces_facturees'
    description?: string
  },
): Promise<{
  payment: 'none' | 'awaiting_confirmation' | 'redirect'
  redirectUrl?: string
  paymentError?: string
  sandbox?: boolean
}> {
  if (!djomy || !input.method) return { payment: 'none' }
  // Porte jusqu'a l'ecran : un paiement de test doit se voir. Sans cela, une
  // demonstration en bac a sable passe pour un encaissement reel, et personne
  // ne s'en apercoit avant de chercher l'argent.
  const sandbox = djomy.isSandbox

  // Le numero du compte sert de defaut. Il est lu sous la cle de service :
  // `profiles` est ferme a tout le monde sauf son proprietaire, et nous
  // agissons ici pour lui.
  let payerPhone = input.payerPhone
  if (!payerPhone) {
    const { data: profile } = await asService()
      .from('profiles')
      .select('phone')
      .eq('id', c.get('userId') ?? '')
      .maybeSingle()
    payerPhone = (profile?.phone as string | undefined) ?? undefined
  }
  if (!payerPhone) {
    return {
      payment: 'none',
      paymentError: 'Aucun numéro de téléphone pour le paiement.',
      sandbox,
    }
  }

  try {
    const paiement = await djomy.chargeWallet({
      method: input.method,
      payerPhone,
      amount: input.amount,
      // Notre identifiant d'achat : c'est lui qui revient dans le webhook et
      // qui permet de retrouver la ligne sans dependre de `provider_ref`.
      reference: input.purchaseId,
      description: (
        input.description ?? `Cours : ${input.courseTitle}`
      ).slice(0, 255),
      metadata: { purchase_id: input.purchaseId },
    })

    await asService()
      .from(input.table ?? 'course_purchases')
      .update({
        provider: 'DJOMY',
        provider_ref: paiement.transactionId,
        provider_method: input.method,
        payer_identifier: toDjomyPhone(payerPhone),
        // L'âge de la demande en cours : c'est lui qui dit, plus tard, s'il
        // faut demander à l'encaisseur où elle en est (18/12).
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.purchaseId)

    return paiement.redirectUrl
      ? { payment: 'redirect', redirectUrl: paiement.redirectUrl, sandbox }
      : { payment: 'awaiting_confirmation', sandbox }
  } catch (cause) {
    // Le détail reste au journal ; l'écran reçoit une phrase (18/12). Les
    // messages de l'encaisseur, et les nôtres sur ses champs, arrivaient tels
    // quels chez un parent.
    console.error(
      '[djomy] initiation',
      cause instanceof DjomyError ? cause.message : String(cause),
    )
    const message =
      'Le paiement n’a pas pu être lancé. Vérifiez le numéro, puis réessayez.'
    // La demande reste `PENDING` sans reference : le prochain appel la
    // reprendra au lieu de buter sur la contrainte d'unicite.
    return { payment: 'none', paymentError: message, sandbox }
  }
}

/**
 * Ou en est une demande d'achat.
 *
 * La page de retour interroge ce point d'entree plutot que de croire les
 * parametres d'URL que Djomy y ajoute : `?status=SUCCESS` se tape a la main.
 * Le webhook est la seule source de verite, et ceci la relit.
 */
app.get('/purchases/:id', async (c) => {
  const db = asUser(tokenOf(c))
  const { data: parent } = await db.from('students').select('id').maybeSingle()
  if (!parent) return c.json({ error: 'Compte sans fiche famille.' }, 403)

  const { data: purchase } = await asService()
    .from('course_purchases')
    .select(
      'id, course_id, status, amount, provider_method, paid_at, provider_ref',
    )
    .eq('id', c.req.param('id'))
    // Filtre sur le proprietaire : sans lui, un identifiant devine donnerait
    // l'etat de l'achat de quelqu'un d'autre.
    .eq('student_id', parent.id as string)
    .maybeSingle()

  if (!purchase) return c.json({ error: 'Demande introuvable.' }, 404)

  // Filet quand le webhook n'est pas arrive : on demande a Djomy. Le resultat
  // n'est pas ecrit ici — seul le webhook, signe, modifie l'achat. On le rend
  // comme information, en le nommant pour ce qu'il est.
  let providerStatus: string | undefined
  if (djomy && purchase.status === 'PENDING') {
    const { data: withRef } = await asService()
      .from('course_purchases')
      .select('provider_ref')
      .eq('id', purchase.id as string)
      .maybeSingle()
    const reference = withRef?.provider_ref as string | undefined
    if (reference) {
      providerStatus = await djomy
        .paymentStatus(reference)
        .catch(() => undefined)
    }
  }

  /*
   * Le titre et la reference, pour le recu (A6).
   *
   * Un recu qui ne porte que le montant et la date ne prouve rien : il se
   * retape. La reference de l'operateur est la seule chose qu'une famille
   * puisse opposer a « nous n'avons rien recu », et la seule qu'on puisse
   * dicter au support — c'est pourquoi elle retombe sur l'identifiant de la
   * demande quand l'operateur n'en a pas encore donne.
   */
  const { data: cours } = await asService()
    .from('video_courses')
    .select('title')
    .eq('id', purchase.course_id as string)
    .maybeSingle()

  return c.json({
    id: purchase.id,
    courseId: purchase.course_id,
    courseTitle: (cours?.title as string | null) ?? null,
    status: purchase.status,
    amount: purchase.amount,
    method: purchase.provider_method,
    paidAt: purchase.paid_at,
    reference: (purchase.provider_ref as string | null) ?? purchase.id,
    providerStatus,
  })
})

/**
 * Webhook Djomy : changement de statut d'un paiement.
 *
 * Public et non authentifie — c'est Djomy qui appelle, pas un compte. Ce qui
 * tient la porte est la signature HMAC du corps, verifiee **avant** toute
 * analyse : re-serialiser le JSON changerait les octets et la signature ne
 * correspondrait plus.
 *
 * Trois regles portent la correction de ce point d'entree :
 *
 *  1. **Signature d'abord.** Sans elle, n'importe qui crédite n'importe quel
 *     achat en envoyant `payment.success`.
 *  2. **Deduplication par `eventId`.** Djomy reessaie ce qui n'a pas repondu
 *     200 ; un reessai ne doit pas rejouer un encaissement.
 *  3. **Pas de retour en arriere.** Les evenements arrivent dans un ordre
 *     quelconque : un `payment.pending` reçu apres un `payment.success` ne doit
 *     pas retirer un cours deja paye.
 */
/**
 * Acheter une formule : trente jours de Découverte ou d'Illimité.
 *
 * --- Ce qui manquait ---------------------------------------------------
 *
 * `profiles.plan` existe depuis 0034, et rien ne l'écrivait : aucun compte ne
 * pouvait devenir payant. Les soixante jours d'essai menaient à un mur sans
 * porte — même avec tous les écrans de relance, la personne qui voulait payer
 * n'avait rien à quoi dire oui.
 *
 * --- Ce que le client envoie, et ce qu'il n'envoie pas ------------------
 *
 * Le nom de la formule, le portefeuille, et un numéro payeur s'il diffère du
 * sien. **Jamais le prix** : il se lit dans `FORMULES`, côté serveur. Un
 * montant venu du client serait une formule au prix qu'on veut.
 *
 * La formule ne se pose pas ici. Cette route crée la demande et fait sonner
 * le téléphone ; c'est le webhook de l'encaisseur qui constate le paiement,
 * et `activer_formule` qui écrit le compte.
 */
const abonnementSchema = z.object({
  plan: z.enum(['PRO', 'MASTER']),
  method: z.enum(['OM', 'MOMO']).optional(),
  payerPhone: z.string().min(8).max(20).optional(),
})

/** La durée vendue. Une constante, parce qu'elle est aussi dite à l'écran. */
const JOURS_PAR_ACHAT = 30

app.post('/abonnement', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const corps = abonnementSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Choisissez un abonnement.' }, 400)

  // Une école a son propre abonnement, par élève (/institution/abonnement).
  // Une formule individuelle payée par une école ne rouvrait rien (16/12).
  const { data: qui } = await asService()
    .from('profiles')
    .select('role')
    .eq('id', userId)
    .maybeSingle()
  if (qui?.role === 'INSTITUTION') {
    return c.json(
      {
        error: 'L’abonnement d’un établissement se règle par élève, depuis « Classes ».',
        chemin: '/configuration',
      },
      409,
    )
  }

  const formule = FORMULES[corps.data.plan]
  const service = asService()

  /*
   * Une demande en attente se reprend, elle ne se double pas.
   *
   * On appuie deux fois, ou l'on revient après un téléphone qui n'a pas
   * sonné : une seconde ligne ferait deux paiements possibles pour une seule
   * formule. On relance donc la même demande tant qu'elle n'a pas atteint
   * l'encaisseur, et on la rend telle quelle sinon.
   */
  /*
   * Une demande d'une AUTRE formule attend sur le téléphone (18/12) :
   * « Découverte » puis « Illimité » envoyaient deux demandes, et les deux
   * pouvaient être validées. On attend la première.
   */
  const { data: autre } = await service
    .from('plan_purchases')
    .select('id, plan, provider_ref, updated_at')
    .eq('user_id', userId)
    .neq('plan', corps.data.plan)
    .eq('status', 'PENDING')
    .not('provider_ref', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (
    autre
    && !(await relancerLaDemande(String(autre.provider_ref), autre.updated_at))
  ) {
    return c.json(
      {
        error:
          'Un paiement d’abonnement attend déjà votre validation sur votre '
          + 'téléphone. Validez-le, ou réessayez dans quelques minutes.',
      },
      409,
    )
  }

  const { data: enAttente } = await service
    .from('plan_purchases')
    .select('id, status, amount, provider_ref, updated_at')
    .eq('user_id', userId)
    .eq('plan', corps.data.plan)
    .eq('status', 'PENDING')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  let achatId: string
  if (
    enAttente
    && enAttente.provider_ref != null
    && !(await relancerLaDemande(String(enAttente.provider_ref), enAttente.updated_at))
  ) {
    return c.json({
      id: enAttente.id,
      status: 'PENDING',
      amount: enAttente.amount,
      plan: corps.data.plan,
      jours: JOURS_PAR_ACHAT,
      alreadyRequested: true,
      payment: 'awaiting_confirmation',
      sandbox: djomy?.isSandbox ?? false,
    })
  }

  if (enAttente) {
    achatId = enAttente.id as string
  } else {
    const { data: cree, error } = await service
      .from('plan_purchases')
      .insert({
        id: crypto.randomUUID(),
        user_id: userId,
        plan: corps.data.plan,
        amount: formule.prixGnf,
        jours: JOURS_PAR_ACHAT,
        status: 'PENDING',
      })
      .select('id')
      .single()

    if (error || !cree) {
      console.error('[abonnement] demande non enregistree', error?.message)
      return c.json({ error: 'La demande n’a pas pu être enregistrée.' }, 500)
    }
    achatId = cree.id as string
  }

  const lancement = await startPayment(c, {
    purchaseId: achatId,
    amount: formule.prixGnf,
    method: corps.data.method,
    payerPhone: corps.data.payerPhone,
    courseTitle: formule.nom,
    table: 'plan_purchases',
    description: `Formule ${formule.nom} — ${JOURS_PAR_ACHAT} jours`,
  })

  return c.json(
    {
      id: achatId,
      status: 'PENDING',
      amount: formule.prixGnf,
      plan: corps.data.plan,
      jours: JOURS_PAR_ACHAT,
      ...lancement,
    },
    201,
  )
})

/**
 * Où en est un achat de formule.
 *
 * L'écran l'interroge pendant que le téléphone sonne. La réponse dit le
 * statut de la demande **et** l'échéance du compte : « payé » sans la date
 * laisserait deviner si la formule est vraiment posée.
 */
app.get('/abonnement/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const service = asService()
  const { data: achat } = await service
    .from('plan_purchases')
    .select('id, plan, status, amount, jours, paid_at, provider_ref, applique_le')
    .eq('id', c.req.param('id'))
    // Les siens seulement : sans ce filtre, un identifiant deviné rendrait
    // l'achat de quelqu'un d'autre.
    .eq('user_id', userId)
    .maybeSingle()

  if (!achat) return c.json({ error: 'Demande introuvable.' }, 404)

  const { data: profil } = await service
    .from('profiles')
    .select('plan, plan_renews_at')
    .eq('id', userId)
    .maybeSingle()

  return c.json({
    id: achat.id,
    plan: achat.plan,
    status: achat.status,
    amount: achat.amount,
    jours: achat.jours,
    paidAt: achat.paid_at,
    reference: (achat.provider_ref as string | null) ?? achat.id,
    // La formule est-elle posée sur le compte ? C'est ce que l'écran attend.
    active: achat.applique_le != null,
    renouvelleLe: (profil?.plan_renews_at as string | null) ?? null,
    sandbox: djomy?.isSandbox ?? false,
  })
})

/**
 * Un événement d'une tentative précédente du même achat (18/12).
 *
 * Chaque tentative garde notre référence et reçoit sa propre transaction.
 * Le webhook retrouvait l'achat par notre référence seule : un échec tardif
 * de la tentative 1 marquait la tentative 2 échouée, le payeur réessayait, et
 * pouvait payer deux fois — le second succès étant ignoré sans un mot.
 *
 * Donc : un échec ou une annulation d'une autre transaction ne touche plus à
 * la tentative en cours. Un SUCCÈS d'une autre transaction est de l'argent
 * reçu : il passe — sauf si l'achat est déjà payé, et alors c'est un double
 * encaissement, signalé pour être remboursé.
 *
 * `null` : l'événement est celui de la tentative en cours, à traiter.
 */
function tentativeAnterieure(
  achat: Record<string, unknown>,
  nouveau: string,
  transactionId: string | undefined,
): Record<string, unknown> | null {
  const courante = achat.provider_ref == null ? null : String(achat.provider_ref)
  if (!transactionId || !courante || courante === transactionId) return null
  if (nouveau !== 'PAID') return { tentativeAnterieure: true }
  if (String(achat.status) === 'PAID') {
    console.error('[paiement] DOUBLE ENCAISSEMENT — à rembourser', {
      achat: achat.id,
      transaction: transactionId,
      dejaPayeePar: courante,
    })
    return { doubleEncaissement: true }
  }
  console.error('[paiement] payé par une tentative précédente — vérifier la tentative en cours', {
    achat: achat.id,
    transaction: transactionId,
    enCours: courante,
  })
  return null
}

/**
 * Un événement de paiement pour une facture d'annonce (0121).
 *
 * Rend `null` quand aucune facture ne correspond : le webhook conclut alors.
 * Les règles sont celles d'un achat — un montant partiel ne paie rien, un
 * événement d'une tentative précédente ne touche pas la tentative en cours —
 * avec le vocabulaire de la facture : A_PAYER, PAYEE, REMBOURSEE.
 */
async function webhookDAnnonce(
  service: ReturnType<typeof asService>,
  e: {
    eventId: string
    nouveau: 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED' | 'REFUNDED'
    reference: string | undefined
    transactionId: string | undefined
    paiement: Record<string, unknown>
  },
): Promise<{ corps: Record<string, unknown>; code: 200 | 500 } | null> {
  let requete = service
    .from('annonces_facturees')
    .select('id, institution_id, promotion_id, kind, statut, montant_gnf, provider_ref, provider_method, periode')
    .limit(1)
  requete = e.reference ? requete.eq('id', e.reference) : requete.eq('provider_ref', e.transactionId ?? '')
  const { data } = await requete
  const f = data?.[0] as Record<string, unknown> | undefined
  if (!f) return null

  const statut = String(f.statut)
  const ancienne = tentativeAnterieure(
    { ...f, status: statut === 'PAYEE' ? 'PAID' : 'PENDING' },
    e.nouveau,
    e.transactionId,
  )
  if (ancienne) return { corps: { received: true, ...ancienne }, code: 200 }

  const inchangee = { corps: { received: true, unchanged: statut }, code: 200 as const }
  const maintenant = new Date().toISOString()
  const maj: Record<string, unknown> = { updated_at: maintenant }
  if (e.transactionId) maj.provider_ref = e.transactionId
  if (typeof e.paiement.payerIdentifier === 'string') maj.payer_identifier = e.paiement.payerIdentifier

  if (e.nouveau === 'PAID') {
    if (statut !== 'A_PAYER') {
      if (statut !== 'PAYEE') {
        console.error('[annonces] payé sur une facture close — à rembourser', { facture: f.id, statut })
      }
      return inchangee
    }
    const verdict = montantRecu(f.montant_gnf, e.paiement.paidAmount)
    if (verdict === 'insuffisant') {
      console.error('[annonces] montant insuffisant', { facture: f.id, du: f.montant_gnf, paye: e.paiement.paidAmount })
      return { corps: { received: true, underpaid: true }, code: 200 }
    }
    if (verdict === 'inconnu') console.warn('[annonces] montant payé absent de l’événement', { facture: f.id })
    maj.statut = 'PAYEE'
    maj.paiement_etat = null
    maj.paye_le = maintenant
    maj.mode_paiement = f.provider_method === 'MOMO' ? 'MOMO' : 'OM'
  } else if (e.nouveau === 'FAILED' || e.nouveau === 'CANCELLED') {
    if (statut !== 'A_PAYER') return inchangee
    maj.paiement_etat = 'ECHEC'
  } else if (e.nouveau === 'REFUNDED') {
    if (statut !== 'PAYEE') return inchangee
    maj.statut = 'REMBOURSEE'
  } else {
    return inchangee
  }

  const { error } = await service.from('annonces_facturees').update(maj).eq('id', String(f.id))
  if (error) {
    // 500 : l'encaisseur rejoue ; l'événement sort du journal pour ne pas être pris pour un doublon.
    console.error('[annonces] statut non écrit', error.message)
    await service.from('payment_events').delete().eq('event_id', e.eventId)
    return { corps: { error: 'La modification n’a pas été enregistrée. Réessayez dans un instant.' }, code: 500 }
  }

  const ecole = String(f.institution_id)
  if (maj.statut === 'PAYEE') {
    const enLigne = f.kind === 'JOURS' && f.promotion_id ? await mettreEnLigneSiPrete(String(f.promotion_id)) : false
    if (!enLigne) {
      await prevenirLEcole(
        ecole,
        'Paiement reçu',
        f.kind === 'ABONNEMENT'
          ? 'Votre abonnement annonces du mois est actif : dix annonces pour toute la communauté.'
          : 'Votre annonce passe en ligne dès que l’équipe l’a validée.',
      )
    }
  }
  if (maj.statut === 'REMBOURSEE' && f.promotion_id) {
    await service
      .from('promotions')
      .update({ status: 'ENDED', updated_at: maintenant })
      .eq('id', String(f.promotion_id))
      .eq('status', 'ACTIVE')
  }
  return { corps: { received: true, annonce: true }, code: 200 }
}

app.post('/payments/djomy/webhook', async (c) => {
  if (!djomy) return c.json({ error: 'Encaissement non configuré.' }, 503)

  const rawBody = await c.req.text()
  const signature = c.req.header('X-Webhook-Signature')

  if (!(await djomy.verifyWebhook(rawBody, signature))) {
    // 401 et aucun detail : un message precis aiderait a fabriquer une
    // signature valide.
    return c.json({ error: 'Signature invalide.' }, 401)
  }

  let enveloppe: Record<string, unknown>
  try {
    enveloppe = JSON.parse(rawBody) as Record<string, unknown>
  } catch {
    return c.json({ error: 'Corps illisible.' }, 400)
  }

  const eventType = String(enveloppe.eventType ?? '')
  const eventId = String(enveloppe.eventId ?? '')
  if (!eventId) return c.json({ error: 'eventId manquant.' }, 400)

  // V1 pose les donnees directement dans `data` ; V2 les met sous
  // `data.payment`. Les deux formes coexistent selon la configuration du
  // marchand, et on ne choisit pas la sienne.
  const data = (enveloppe.data ?? {}) as Record<string, unknown>
  const paiement = (data.payment ?? data) as Record<string, unknown>

  const service = asService()

  // La deduplication passe par l'insertion : la contrainte de cle primaire
  // tranche, sans lecture prealable et donc sans course entre deux reessais
  // simultanes.
  const { error: dejaVu } = await service.from('payment_events').insert({
    event_id: eventId,
    event_type: eventType,
    transaction_id: (paiement.transactionId as string) ?? null,
    merchant_ref: (paiement.merchantPaymentReference as string) ?? null,
    status: (paiement.status as string) ?? null,
    paid_amount:
      typeof paiement.paidAmount === 'number' ? paiement.paidAmount : null,
    payload: enveloppe,
  })
  if (dejaVu) {
    // Deja traite. On repond 200 : un 4xx ferait reessayer Djomy
    // indefiniment pour un evenement dont nous avons fini.
    return c.json({ received: true, duplicate: true })
  }

  const nouveau = purchaseStatusFor(eventType)
  // Un `payout.*`, ou un type ajoute plus tard : journalise, sans toucher a
  // l'achat.
  if (!nouveau) return c.json({ received: true, ignored: eventType })

  const reference = paiement.merchantPaymentReference as string | undefined
  const transactionId = paiement.transactionId as string | undefined

  // Par notre reference d'abord — c'est l'identifiant de l'achat, et il ne
  // depend pas d'une ecriture qui a pu echouer a l'initiation.
  let requete = service
    .from('course_purchases')
    .select('id, status, amount, provider_ref')
    .limit(1)
  requete = reference
    ? requete.eq('id', reference)
    : requete.eq('provider_ref', transactionId ?? '')

  const { data: achats } = await requete
  const achat = achats?.[0]
  if (!achat) {
    /*
     * Pas un cours : peut-être une formule.
     *
     * Les deux achats passent par le même encaisseur et la même référence —
     * notre identifiant. On cherche donc ici avant de conclure que
     * l'événement ne nous concerne pas.
     */
    let requeteFormule = service
      .from('plan_purchases')
      .select('id, status, amount, provider_ref')
      .limit(1)
    requeteFormule = reference
      ? requeteFormule.eq('id', reference)
      : requeteFormule.eq('provider_ref', transactionId ?? '')

    const { data: formules } = await requeteFormule
    const achatDeFormule = formules?.[0]

    if (!achatDeFormule) {
      // Ni un cours ni une formule : peut-être une facture d'annonce (0121).
      const annonce = await webhookDAnnonce(service, {
        eventId,
        nouveau,
        reference,
        transactionId,
        paiement,
      })
      if (annonce) return c.json(annonce.corps, annonce.code)
      // L'evenement est garde : il concerne peut-etre un paiement initie
      // ailleurs, et le perdre rendrait un rapprochement impossible.
      return c.json({ received: true, unmatched: true })
    }

    const ancienne = tentativeAnterieure(achatDeFormule, nouveau, transactionId)
    if (ancienne) return c.json({ received: true, ...ancienne })

    if (!canTransition(String(achatDeFormule.status), nouveau)) {
      /*
       * Déjà `PAID`, et l'encaisseur le redit : on active quand même.
       *
       * Le cas existe — le statut s'écrit, l'activation échoue, on rend 500,
       * l'encaisseur rejoue. À ce second passage l'achat est déjà `PAID`,
       * donc il n'y a plus de transition à faire, et sans cette ligne la
       * formule resterait payée et jamais posée. `activer_formule` ne
       * s'applique qu'une fois : la rappeler ne coûte rien.
       */
      if (nouveau === 'PAID' && String(achatDeFormule.status) === 'PAID') {
        await service.rpc('activer_formule', {
          p_achat: achatDeFormule.id as string,
        })
      }
      return c.json({
        received: true,
        unchanged: String(achatDeFormule.status),
      })
    }

    // Même règle que pour un cours : un paiement partiel n'ouvre rien.
    if (nouveau === 'PAID') {
      const verdict = montantRecu(achatDeFormule.amount, paiement.paidAmount)
      if (verdict === 'insuffisant') {
        console.error('[abonnement] montant insuffisant', {
          achat: achatDeFormule.id,
          du: achatDeFormule.amount,
          paye: paiement.paidAmount,
        })
        return c.json({ received: true, underpaid: true })
      }
      if (verdict === 'inconnu') {
        console.warn('[abonnement] montant paye absent de l’evenement', {
          achat: achatDeFormule.id,
        })
      }
    }

    const maj: Record<string, unknown> = {
      status: nouveau,
      updated_at: new Date().toISOString(),
    }
    if (transactionId) maj.provider_ref = transactionId
    if (typeof paiement.fees === 'number') maj.provider_fees = paiement.fees
    if (typeof paiement.receivedAmount === 'number') {
      maj.provider_received = paiement.receivedAmount
    }
    if (typeof paiement.paymentMethod === 'string') {
      maj.provider_method = paiement.paymentMethod
    }
    if (typeof paiement.payerIdentifier === 'string') {
      maj.payer_identifier = paiement.payerIdentifier
    }
    if (nouveau === 'PAID') maj.paid_at = new Date().toISOString()

    const { error: echecFormule } = await service
      .from('plan_purchases')
      .update(maj)
      .eq('id', achatDeFormule.id as string)
    if (echecFormule) {
      // 500 : l'encaisseur réessaiera, et l'achat n'est pas perdu — à
      // condition de retirer l'événement du journal, sans quoi la reprise
      // serait jetée comme un doublon (18/12, comme pour un cours).
      console.error('[abonnement] statut non ecrit', echecFormule.message)
      await service.from('payment_events').delete().eq('event_id', eventId)
      return c.json({ error: 'La modification n’a pas été enregistrée. Réessayez dans un instant.' }, 500)
    }

    if (nouveau === 'PAID') {
      /*
       * La formule se pose ICI, et par une fonction : elle décide et écrit
       * dans la même instruction, sous verrou. Un webhook rejoué ne trouve
       * plus rien à appliquer — `applique_le` tient l'unicité.
       */
      const { error: echecActivation } = await service.rpc('activer_formule', {
        p_achat: achatDeFormule.id as string,
      })
      if (echecActivation) {
        // Payé et non activé est le pire état : on rend 500 pour que
        // l'encaisseur rejoue, et `activer_formule` reprendra où elle en est.
        console.error('[abonnement] formule non posee', echecActivation.message)
        await service.from('payment_events').delete().eq('event_id', eventId)
        return c.json({ error: 'L’abonnement n’a pas pu être activé. Réessayez dans un instant.' }, 500)
      }
    }

    return c.json({ received: true, plan: true })
  }

  const ancienne = tentativeAnterieure(achat, nouveau, transactionId)
  if (ancienne) return c.json({ received: true, ...ancienne })

  if (!canTransition(String(achat.status), nouveau)) {
    return c.json({ received: true, unchanged: String(achat.status) })
  }

  /*
   * --- Le montant, avant de marquer payé (14/12) ------------------------
   *
   * `achat.amount` était lu trois lignes plus haut et jamais comparé : un
   * paiement partiel marquait l'achat `PAID`, ouvrait le cours entier, et
   * inscrivait une vente entière au revenu du professeur. En bac à sable cela
   * ne coûte rien ; le jour de la bascule en production, c'est une faille.
   *
   * L'événement est déjà au journal (`payment_events`, plus haut) : refuser
   * ici ne perd rien, et le rapprochement reste possible à la main.
   *
   * Un montant ABSENT laisse passer, et se signale — voir `paiement-recu.ts` :
   * les noms de champs de l'encaisseur sont encore des hypothèses, et traiter
   * une absence comme un zéro refuserait tous les paiements.
   */
  if (nouveau === 'PAID') {
    const verdict = montantRecu(achat.amount, paiement.paidAmount)
    if (verdict === 'insuffisant') {
      console.error('[paiement] montant insuffisant', {
        achat: achat.id,
        du: achat.amount,
        paye: paiement.paidAmount,
      })
      return c.json({ received: true, underpaid: true })
    }
    if (verdict === 'inconnu') {
      // Pas un refus : une alerte. Si elle paraît à chaque paiement, c'est
      // que le champ du montant ne porte pas le nom qu'on lui suppose.
      console.warn('[paiement] montant paye absent de l’evenement', {
        achat: achat.id,
      })
    }
  }

  const miseAJour: Record<string, unknown> = {
    status: nouveau,
    updated_at: new Date().toISOString(),
  }
  if (transactionId) miseAJour.provider_ref = transactionId
  if (typeof paiement.fees === 'number') miseAJour.provider_fees = paiement.fees
  if (typeof paiement.receivedAmount === 'number') {
    miseAJour.provider_received = paiement.receivedAmount
  }
  if (typeof paiement.paymentMethod === 'string') {
    miseAJour.provider_method = paiement.paymentMethod
  }
  if (typeof paiement.payerIdentifier === 'string') {
    miseAJour.payer_identifier = paiement.payerIdentifier
  }
  if (nouveau === 'PAID') miseAJour.paid_at = new Date().toISOString()

  const { error: echec } = await service
    .from('course_purchases')
    .update(miseAJour)
    .eq('id', achat.id as string)

  if (echec) {
    // 500 : Djomy reessaiera, et la deduplication a deja enregistre
    // l'evenement — donc le reessai sera ignore. On retire la ligne de journal
    // pour que la reprise puisse reellement rejouer.
    await service.from('payment_events').delete().eq('event_id', eventId)
    return c.json({ error: 'La modification n’a pas été enregistrée. Réessayez dans un instant.' }, 500)
  }

  // Une inscription a une seance se confirme au paiement. Sans cela la place
  // reste « retenue » et le cron la rendrait au bout de vingt minutes — alors
  // qu'elle est payee.
  const { data: porte } = await service
    .from('course_purchases')
    .select('enrolment_id')
    .eq('id', achat.id as string)
    .maybeSingle()

  const enrolmentId = porte?.enrolment_id as string | undefined
  if (enrolmentId) {
    if (nouveau === 'PAID') {
      await service
        .from('session_enrolments')
        .update({
          status: 'CONFIRMED',
          // La place n'expire plus : elle est payee.
          holds_until: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', enrolmentId)

      // Le groupe du cours s'ouvre a la premiere place payee, et la famille y
      // entre du meme coup — son appartenance se deduit de cette place.
      //
      // Appele a chaque paiement : `assurerGroupe` ne fait rien si le groupe
      // existe, ce qui evite d'avoir a savoir qui est le premier.
      const { data: cours } = await service
        .from('session_enrolments')
        .select(
          'live_sessions!inner ( live_course_id, ' +
            'live_courses!inner ( title, subjects ( name ) ) )',
        )
        .eq('id', enrolmentId)
        .maybeSingle()

      // Le typage de supabase-js ne traverse pas un `!inner` imbrique : il
      // rend `GenericStringError`. Le meme contournement qu'ailleurs dans ce
      // fichier.
      const ligne = cours as unknown as Record<string, unknown> | null
      const brut = ligne?.live_sessions
      const seance = (Array.isArray(brut) ? brut[0] : brut) as Record<
        string,
        unknown
      > | null
      const fiche = (Array.isArray(seance?.live_courses)
        ? seance?.live_courses[0]
        : seance?.live_courses) as Record<string, unknown> | null
      const matiere = fiche?.subjects as { name?: string } | null

      if (seance?.live_course_id) {
        await assurerGroupe(
          'COURSE',
          seance.live_course_id as string,
          (fiche?.title as string) ?? matiere?.name ?? 'Cours en direct',
        )
      }
    } else if (nouveau === 'FAILED' || nouveau === 'CANCELLED') {
      const { data: avant } = await service
        .from('session_enrolments')
        .select('session_id, status')
        .eq('id', enrolmentId)
        .maybeSingle()

      await service
        .from('session_enrolments')
        .update({ status: 'CANCELLED', updated_at: new Date().toISOString() })
        .eq('id', enrolmentId)

      // On ne rend la place que si elle etait encore tenue : un double
      // evenement ne doit pas offrir une place de plus que la salle n'en a.
      if (avant && avant.status !== 'CANCELLED') {
        await service.rpc('release_session_seat', {
          session: avant.session_id,
        })
      }
    }
  }

  // Le compteur de ventes ne bouge qu'au paiement confirme, et seulement pour
  // un cours video : une seance en direct compte ses places, pas ses ventes.
  if (nouveau === 'PAID' && !enrolmentId) {
    const { data: cours } = await service
      .from('video_courses')
      .select('purchase_count')
      .eq('id', (await courseOf(achat.id as string)) ?? '')
      .maybeSingle()
    if (cours) {
      await service
        .from('video_courses')
        .update({ purchase_count: Number(cours.purchase_count ?? 0) + 1 })
        .eq('id', (await courseOf(achat.id as string)) ?? '')
    }
  }

  return c.json({ received: true, status: nouveau })
})

/** Le cours d'un achat. */
async function courseOf(purchaseId: string): Promise<string | undefined> {
  const { data } = await asService()
    .from('course_purchases')
    .select('course_id')
    .eq('id', purchaseId)
    .maybeSingle()
  return (data?.course_id as string | undefined) ?? undefined
}

app.post('/applications', async (c) => {
  const parsed = applySchema.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) {
    return c.json({ error: 'Offre non précisée.' }, 400)
  }

  const db = asUser(tokenOf(c))
  const { data: teacher } = await db.from('teachers').select('id').maybeSingle()
  if (!teacher) return c.json({ error: 'Profil enseignant introuvable.' }, 403)

  const service = asService()
  const { data: job } = await service
    .from('jobs')
    .select('id, status, subject_id, level_ids, city, min_experience, requires_certification')
    .eq('id', parsed.data.jobId)
    .maybeSingle()
  if (!job) return c.json({ error: 'Offre introuvable.' }, 404)
  // Une offre clôturée ne reçoit plus de candidature (17/12).
  if (job.status !== 'PUBLISHED') {
    return c.json({ error: 'Cette offre est clôturée.' }, 409)
  }

  const profile = await loadTeacher(teacher.id as string)
  // Le score est fige a la candidature : le profil evoluera, la decision de
  // l'etablissement doit rester lisible telle qu'elle a ete prise.
  const match = profile
    ? scoreMatch(
        {
          subjectId: job.subject_id as string,
          levelIds: (job.level_ids as string[]) ?? [],
          city: job.city as string,
          minExperience: (job.min_experience as number) ?? 0,
          requiresCertification: Boolean(job.requires_certification),
        },
        toCandidate(profile),
      )
    : null

  const { data, error } = await db
    .from('applications')
    .insert({
      job_id: job.id,
      teacher_id: teacher.id,
      cover_note: parsed.data.note,
      match_score: match?.value,
      match_factors: match?.factors,
    })
    .select('id, status, applied_at, match_score')
    .single()

  if (error) {
    const duplicate = error.code === '23505'
    return c.json(
      {
        error: duplicate
          ? 'Vous avez déjà postulé à cette offre.'
          : 'La candidature n’a pas pu être enregistrée.',
      },
      duplicate ? 409 : 500,
    )
  }

  return c.json(data, 201)
})

/**
 * Un professeur retire sa candidature (18/12).
 *
 * Le bouton existait sur le téléphone et n'écrivait que dans sa base locale :
 * l'école voyait toujours la candidature. Seul son auteur la retire, et pas
 * une fois embauché.
 */
app.post('/applications/:id/retirer', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé à un professeur.' }, 403)

  const service = asService()
  const { data: candidature } = await service
    .from('applications')
    .select('id, status')
    .eq('id', c.req.param('id'))
    .eq('teacher_id', teacherId)
    .maybeSingle()
  // La même réponse qu'elle n'existe pas ou qu'elle est à un autre.
  if (!candidature) return c.json({ error: 'Candidature introuvable.' }, 404)
  if (candidature.status === 'HIRED') {
    return c.json({ error: 'Vous êtes déjà embauché sur ce poste.' }, 409)
  }

  const { error } = await service
    .from('applications')
    .update({ status: 'WITHDRAWN', status_changed_at: new Date().toISOString() })
    .eq('id', candidature.id as string)
  if (error) return c.json({ error: 'Le retrait n’a pas pu être enregistré.' }, 503)
  return c.json({ id: candidature.id, status: 'WITHDRAWN' })
})

// --- Etablissements (surface eleve) ----------------------------------------

app.get('/institutions', async (c) => {
  const { city, type } = c.req.query()
  let request = asUser(tokenOf(c))
    .from('institutions')
    .select('id, name, type, city, address, description, verification_status')
    .order('name')

  if (city) request = request.eq('city', city)
  if (type) request = request.eq('type', type)

  const { data, error } = await request
  if (error) throw error

  const list = (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    type: row.type,
    city: row.city,
    address: row.address ?? undefined,
    description: row.description ?? undefined,
    verified: row.verification_status === 'VERIFIED',
  }))

  // Un etablissement verifie passe devant : c'est la seule hierarchie que
  // l'eleve peut verifier lui-meme.
  return c.json(
    list.sort(
      (a, b) =>
        Number(b.verified) - Number(a.verified) || a.name.localeCompare(b.name),
    ),
  )
})

// --- Demandes d'inscription (l'eleve postule a un etablissement) -----------

const ENROLMENT_FIELDS = `
  id, status, school_year, message, level_id, created_at, responded_at,
  institution:institutions (id, name, type, city, verification_status)
`

/*
 * La fiche `students` du compte connecte.
 *
 * --- Pourquoi `asUser` et non `asService` ------------------------------
 *
 * La politique « enfants : geres par le parent » fait tout le travail :
 * `student_id = my_student_id()`. Un autre compte lit une liste vide, et aucun
 * filtre ecrit a la main ne peut l'oublier. Un role sans fiche parent — un
 * enseignant, un etudiant majeur — recoit `[]` : c'est une absence
 * d'enfants, pas une erreur.
 */
/**
 * Les noms d'ecoles deja saisis, pour l'autocompletion du parcours.
 *
 * Publique : ce sont des noms d'etablissements, pas des donnees de
 * personnes, et le parcours d'inscription s'ouvre avant tout compte. La vue
 * `ecoles_connues` n'expose que le nom — ni enfant, ni parent, ni
 * professeur — et elle rassemble les trois endroits ou un nom existe deja :
 * les comptes d'etablissement, ce que les familles ont tape, et les
 * experiences declarees par les professeurs.
 */
app.get('/schools/names', async (c) => {
  const { data, error } = await asService()
    .from('ecoles_connues')
    .select('nom')
    .order('nom')
    .limit(500)

  if (error) throw error

  return c.json(
    (data ?? [])
      .map((ligne) => String(ligne.nom ?? '').trim())
      .filter((nom) => nom !== '')
      .map((nom) => ({ value: nom, label: nom })),
  )
})

/*
 * --- `GET /children` est partie le 30/10 -------------------------------
 *
 * Elle listait les enfants declares par un compte famille. Depuis 0064,
 * l'eleve est le titulaire du compte : il n'y a personne a lister, et la
 * table `children` n'existe plus.
 *
 * Ce que l'ecran en faisait — choisir pour qui on s'inscrit — n'a plus
 * d'objet : on s'inscrit pour soi. Sa classe et son etablissement se lisent
 * maintenant sur `students`, par `GET /me`.
 */

app.get('/enrolments', async (c) => {
  const { data, error } = await asUser(tokenOf(c))
    .from('enrolment_requests')
    .select(ENROLMENT_FIELDS)
    .order('created_at', { ascending: false })
  if (error) throw error

  return c.json((data ?? []).map(shapeEnrolment))
})

const enrolmentSchema = z.object({
  institutionId: z.string().min(1),
  levelId: z.string().min(1).optional(),
  message: z.string().max(2000).optional(),
})

app.post('/enrolments', async (c) => {
  const parsed = enrolmentSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) {
    return c.json({ error: 'Établissement non précisé.' }, 400)
  }

  const db = asUser(tokenOf(c))
  const { data: eleve } = await db.from('students').select('id').maybeSingle()
  if (!eleve) return c.json({ error: 'Profil élève introuvable.' }, 403)

  const { data, error } = await db
    .from('enrolment_requests')
    .insert({
      student_id: eleve.id,
      institution_id: parsed.data.institutionId,
      level_id: parsed.data.levelId,
      message: parsed.data.message,
      school_year: currentSchoolYear(),
    })
    .select(ENROLMENT_FIELDS)
    .single()

  if (error) {
    const duplicate = error.code === '23505'
    return c.json(
      {
        error: duplicate
          ? 'Une demande est déjà en cours dans cet établissement.'
          : 'La demande n’a pas pu être enregistrée.',
      },
      duplicate ? 409 : 500,
    )
  }

  return c.json(shapeEnrolment(data), 201)
})

const decisionSchema = z.object({
  status: z.enum(['VIEWED', 'ACCEPTED', 'REJECTED', 'CANCELLED']),
})

app.patch('/enrolments/:id', async (c) => {
  const parsed = decisionSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) return c.json({ error: 'Statut inconnu.' }, 400)

  const db = asUser(tokenOf(c))
  const [{ data: parent }, { data: institution }] = await Promise.all([
    db.from('students').select('id').maybeSingle(),
    db.from('institutions').select('id').maybeSingle(),
  ])

  const actor: EnrolmentActor | null = institution
    ? 'institution'
    : parent
      ? 'parent'
      : null
  if (!actor) return c.json({ error: 'Profil introuvable.' }, 403)

  // Le statut courant est relu cote serveur : le client ne le fournit pas,
  // donc il ne peut pas mentir sur le point de depart de la transition.
  const { data: existing } = await db
    .from('enrolment_requests')
    .select('status')
    .eq('id', c.req.param('id'))
    .maybeSingle()
  if (!existing) return c.json({ error: 'Demande introuvable.' }, 404)

  if (
    !canSetEnrolmentStatus(
      actor,
      existing.status as EnrolmentStatus,
      parsed.data.status,
    )
  ) {
    return c.json({ error: 'Cette suite n’est pas possible.' }, 409)
  }

  const { data, error } = await db
    .from('enrolment_requests')
    .update({
      status: parsed.data.status,
      status_changed_at: new Date().toISOString(),
      responded_at:
        parsed.data.status === 'VIEWED' ? null : new Date().toISOString(),
    })
    .eq('id', c.req.param('id'))
    .select(ENROLMENT_FIELDS)
    .maybeSingle()

  if (error) throw error
  if (!data) return c.json({ error: 'Demande introuvable.' }, 404)
  return c.json(shapeEnrolment(data))
})

// --- Tests (§10 a §13) -----------------------------------------------------

app.get('/tests', async (c) => {
  const db = asUser(tokenOf(c))
  const { data: teacher } = await db.from('teachers').select('id').maybeSingle()

  const { data: subjects } = teacher
    ? await db
        .from('teacher_subjects')
        .select('subject_id')
        .eq('teacher_id', teacher.id)
    : { data: [] }

  const subjectIds = (subjects ?? []).map((s) => s.subject_id as string)

  let request = db
    .from('tests')
    .select(
      'id, title, question_count, duration_minutes, passing_score, rules, subject:subjects (id, name), level:levels (id, name)',
    )
    .eq('active', true)

  // Un enseignant ne passe que les tests de ses matieres (§10.1).
  if (subjectIds.length > 0) request = request.in('subject_id', subjectIds)

  const { data, error } = await request
  if (error) throw error

  const { data: certs } = teacher
    ? await db
        .from('teacher_certifications')
        .select('subject_id, level_id, score, issued_at')
        .eq('teacher_id', teacher.id)
    : { data: [] }

  return c.json(
    (data ?? []).map((test) => {
      const subject = one(test.subject)
      const level = one(test.level)
      const cert = (certs ?? []).find(
        (x) => x.subject_id === subject?.id && x.level_id === level?.id,
      )
      return {
        id: test.id,
        title: test.title,
        subject,
        level,
        questionCount: test.question_count,
        durationMinutes: test.duration_minutes,
        passingScore: test.passing_score,
        rules: test.rules,
        certification: cert
          ? { score: cert.score, issuedAt: cert.issued_at }
          : undefined,
      }
    }),
  )
})

/** Questions sans la bonne reponse — elle ne quitte jamais le serveur. */
app.get('/tests/:id/questions', async (c) => {
  const { data, error } = await asUser(tokenOf(c))
    .from('test_questions_public')
    .select('id, statement, options, domain, position')
    .eq('test_id', c.req.param('id'))
    .order('position')
  if (error) throw error
  return c.json(data)
})

const submitSchema = z.object({
  answers: z.record(z.string(), z.string().nullable()),
})

/**
 * Correction (§12).
 *
 * Le calcul est refait ici a partir des reponses stockees : le serveur reste
 * la source officielle du resultat, meme lorsque le test s'est deroule hors
 * ligne (§11).
 */
app.post('/tests/:id/submit', async (c) => {
  const parsed = submitSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) return c.json({ error: 'Réponses illisibles.' }, 400)

  const testId = c.req.param('id')
  const db = asUser(tokenOf(c))
  const { data: teacher } = await db.from('teachers').select('id').maybeSingle()
  if (!teacher) return c.json({ error: 'Profil enseignant introuvable.' }, 403)

  const service = asService()
  const { data: test } = await service
    .from('tests')
    .select('id, subject_id, level_id, passing_score')
    .eq('id', testId)
    .maybeSingle()
  if (!test) return c.json({ error: 'Test introuvable.' }, 404)

  const { data: questions } = await service
    .from('test_questions')
    .select('id, correct_key, domain')
    .eq('test_id', testId)

  const outcome = scoreTest(
    (questions ?? []) as { id: string; correct_key: string; domain: string }[],
    parsed.data.answers,
    test.passing_score as number,
  )

  await service.from('test_sessions').insert({
    teacher_id: teacher.id,
    test_id: testId,
    status: 'SUBMITTED',
    expires_at: new Date().toISOString(),
    submitted_at: new Date().toISOString(),
    score: outcome.score,
    passed: outcome.passed,
    correct_count: outcome.correctCount,
    domain_scores: outcome.domainScores,
  })

  // La certification n'est delivree qu'au-dessus du seuil, et porte toujours
  // la matiere et le niveau evalues (§13).
  if (outcome.passed) {
    await service.from('teacher_certifications').upsert(
      {
        teacher_id: teacher.id,
        subject_id: test.subject_id,
        level_id: test.level_id,
        score: outcome.score,
        issued_at: new Date().toISOString(),
      },
      { onConflict: 'teacher_id,subject_id,level_id' },
    )
  }

  return c.json(outcome)
})

// --- Synchronisation (§44) -------------------------------------------------

/**
 * `/sync/push` — ce que le telephone a ecrit hors ligne.
 *
 * --- Le trou que cette route comble --------------------------------------
 *
 * L'application mobile poussait ici depuis le premier jour. La route n'existait
 * pas : tout ce qu'une personne saisissait restait sur son telephone,
 * definitivement. Un professeur qui cree un cours, un parent qui ajoute un
 * enfant — rien ne remontait, et une reinstallation de l'APK effacait le tout.
 *
 * --- Deux barrieres, aucune ne remplace l'autre --------------------------
 *
 *   * **RLS**, parce que l'ecriture passe par `asUser(jeton)` : Postgres refuse
 *     une ligne qui n'appartient pas a l'appelant ;
 *   * **la liste de colonnes** de `_lib/sync.ts`, parce que RLS ne regarde que
 *     la ligne. Un professeur possede sa ligne `teachers` : RLS le laisserait
 *     ecrire `identity_status = 'VERIFIED'` sur lui-meme, ou prolonger son
 *     propre `boosted_until`, qui se paie.
 *
 * --- Pourquoi chaque element est traite seul ----------------------------
 *
 * Pas de transaction englobante. Une file de synchronisation accumule des
 * operations independantes : si la trente-deuxieme est refusee, les trente-et-une
 * precedentes doivent rester. Tout annuler renverrait le telephone a son etat
 * initial a chaque element fautif, et il reessaierait indefiniment.
 *
 * Le client sait traiter un resultat par element — c'est la forme qu'il attend
 * (`clientRef`, `status`, `message`).
 */
const compteSchema = z.object({
  role: z.enum(['TEACHER', 'INSTITUTION', 'STUDENT']),
  phone: z.string().min(8).max(20),
  firstName: z.string().max(120).optional(),
  lastName: z.string().max(120).optional(),
  city: z.string().max(120).optional(),
  region: z.string().max(60).optional(),
  district: z.string().max(120).optional(),
  institutionName: z.string().max(200).optional(),
  institutionType: z.string().max(40).optional(),
  pendingPlan: z.enum(['FREE', 'PRO', 'MASTER']).optional(),

  /*
   * L'identifiant que le telephone a deja donne a la fiche de role.
   *
   * Le meme principe que pour `users.id` : « un compte doit porter le meme
   * identifiant sur le telephone et sur le site, sinon *le meme compte* n'est
   * qu'une facon de parler ». Ici l'enjeu est concret — les achats et les
   * inscriptions sont pousses avec `student_id`, et un identifiant different
   * de chaque cote ferait echouer la cle etrangere.
   *
   * Le serveur l'accepte donc a la creation. Il ne permet rien de plus : la
   * ligne est de toute facon liee a `auth.uid()`, et un identifiant deja pris
   * fait echouer l'insertion.
   */
  roleId: z.string().min(1).max(64).optional(),
})

/**
 * Provisionne le profil et la fiche de role d'un compte qui vient de naitre.
 *
 * --- Le defaut que cette route corrige ---------------------------------
 *
 * L'application mobile creait le compte d'authentification chez Supabase
 * (`/auth/v1/signup`) puis ecrivait tout le reste dans son SQLite. Pour le
 * serveur, elle mettait l'entite `user` dans sa file de synchronisation — que
 * `REFUSED` renvoie avec « un profil se modifie par la route de compte, qui
 * verifie le role ».
 *
 * **Cette route n'existait pas.** Un compte cree depuis le telephone avait
 * donc une identite chez Supabase et **aucune ligne `profiles`**. Les
 * consequences se lisaient partout sans jamais nommer la cause :
 *
 *   * le site ne voyait pas la personne ;
 *   * toute politique RLS appuyee sur `profiles` la rejetait ;
 *   * sa fiche `teachers` ou `parents` n'existait pas cote serveur, donc ni
 *     ses matieres, ni ses eleves, ni ses contrats ne pouvaient remonter.
 *
 * C'est le maillon manquant de « la synchro ne marche pas » : il n'y avait
 * rien a synchroniser puisque le compte n'existait pas.
 *
 * --- Pourquoi le serveur et pas le client ------------------------------
 *
 * `profiles` porte le **role**, et le role decide de tout le reste. Ouvrir son
 * ecriture a un client laisserait n'importe qui se declarer `ADMIN`. La route
 * lit donc l'identite dans le jeton — jamais dans le corps — et ecrit sous la
 * cle de service.
 *
 * --- Rejouable ---------------------------------------------------------
 *
 * Le telephone appelle apres chaque ouverture de session tant qu'il n'a pas eu
 * de reponse : une inscription interrompue par le reseau se reprend. Les
 * ecritures sont donc des `upsert`, et une deuxieme passe ne duplique rien.
 */
app.post('/account', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const corps = compteSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) {
    return c.json({ error: 'Demande illisible.', detail: corps.error.issues }, 400)
  }
  const entree = corps.data
  const service = asService()

  // Le role ne se change pas par cette route : un compte deja provisionne
  // garde le sien. Sans cette garde, un appel rejoue avec un autre role
  // suffirait a se promouvoir.
  const { data: existant } = await service
    .from('profiles')
    .select('role')
    .eq('id', userId)
    .maybeSingle()

  const role = (existant?.role as string | undefined) ?? entree.role

  /*
   * --- Le numéro est normalisé **avant** d'être écrit (28/10) ------------
   *
   * Cette ligne écrivait `entree.phone` tel que le client l'envoyait. C'est
   * de là que venait le désordre mesuré sur la base : sur 55 profils, sept
   * formes différentes — `+224` suivi de neuf chiffres pour la majorité, des
   * valeurs à 10, 11 et 12 chiffres, et jusqu'à des valeurs à quatre.
   *
   * Ce n'est pas seulement laid. Deux personnes peuvent avoir **deux comptes
   * pour le même numéro** selon la façon dont elles l'ont tapé — exactement
   * le défaut que `shared/identite/numeros.json` existe pour empêcher, et
   * que la vérification « ce numéro a-t-il un compte ? » ne peut pas
   * rattraper si la colonne ment.
   *
   * La base porte désormais une contrainte (`0054`). L'écrire aussi **ici**
   * n'est pas une ceinture de plus : sans cela, un client qui envoie
   * `+224 620 12 12 12` recevrait un refus de contrainte, c'est-à-dire une
   * erreur 500 illisible, là où la bonne réponse est de ranger le numéro.
   */
  const numeroDuCompte = numeroNational(entree.phone)
  if (!numeroDuCompte) {
    return c.json(
      { error: 'Neuf chiffres, sans l’indicatif.' },
      400,
    )
  }

  const { error: erreurProfil } = await service.from('profiles').upsert(
    {
      id: userId,
      role,
      phone: numeroDuCompte,
      first_name: entree.firstName ?? null,
      last_name: entree.lastName ?? null,
      city: entree.city ?? null,
      pending_plan: entree.pendingPlan ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  )
  if (erreurProfil) {
    console.error('[account] profil non ecrit', erreurProfil)
    return c.json({ error: 'Votre profil n’a pas pu être créé. Réessayez dans un instant.' }, 500)
  }

  // La fiche du role : c'est elle que les ecrans manipulent ensuite, et son
  // absence est ce qui rendait tout le reste invisible.
  let roleId: string | null = null
  if (role === 'TEACHER') {
    const { data } = await service
      .from('teachers')
      .upsert(
        {
          ...(entree.roleId ? { id: entree.roleId } : {}),
          user_id: userId,
          city: entree.city ?? null,
          region: entree.region ?? null,
          district: entree.district ?? null,
        },
        { onConflict: 'user_id' },
      )
      .select('id')
      .maybeSingle()
    roleId = (data?.id as string | undefined) ?? null
  } else if (role === 'STUDENT') {
    // Un etudiant majeur partage l'espace de la famille : meme fiche, role
    // distinct. Sans cette ligne son compte s'ouvrait sans `studentId`.
    const { data } = await service
      .from('students')
      .upsert(
        {
          ...(entree.roleId ? { id: entree.roleId } : {}),
          user_id: userId,
          city: entree.city ?? null,
          region: entree.region ?? null,
          district: entree.district ?? null,
        },
        { onConflict: 'user_id' },
      )
      .select('id')
      .maybeSingle()
    roleId = (data?.id as string | undefined) ?? null
  } else if (role === 'INSTITUTION') {
    const { data: deja } = await service
      .from('institutions')
      .select('id')
      .eq('owner_id', userId)
      .maybeSingle()
    if (deja?.id) {
      roleId = deja.id as string
    } else {
      const { data } = await service
        .from('institutions')
        .insert({
          ...(entree.roleId ? { id: entree.roleId } : {}),
          owner_id: userId,
          // Le nom de l'etablissement, jamais celui du responsable : le site
          // a longtemps envoye `manager_name` ici, et un lycee se retrouvait
          // nomme d'apres son directeur.
          name: entree.institutionName ?? 'Établissement',
          type: entree.institutionType ?? 'SCHOOL',
          city: entree.city ?? '',
          region: entree.region ?? null,
          district: entree.district ?? null,
          manager_name:
            [entree.firstName, entree.lastName].filter(Boolean).join(' ') ||
            null,
        })
        .select('id')
        .maybeSingle()
      roleId = (data?.id as string | undefined) ?? null
    }
  }

  return c.json({ userId, role, roleId })
})

const competencesSchema = z.object({
  // Une matiere, et les niveaux ou elle est enseignee. `teacher_levels` est
  // clee par (professeur, matiere, niveau) : les niveaux se declarent donc
  // **par matiere**, et c'est cette forme-la que le client doit envoyer.
  subjects: z
    .array(
      z.object({
        subjectId: z.string().min(1).max(64),
        levelIds: z.array(z.string().min(1).max(64)).max(40).default([]),
      }),
    )
    .max(40),
})

/**
 * Remplace les matieres et niveaux declares d'un professeur, d'un bloc.
 *
 * --- Pourquoi une route et non la synchronisation generique -----------
 *
 * `planWrite` ecrit **une ligne** a partir d'une charge utile dont les cles
 * sont des noms de colonnes. Or ces deux tables sont des ensembles : le geste
 * du professeur est « voila mes matieres », ce qui veut dire en ajouter,
 * mais aussi **retirer celles qu'il a decochees**. Une synchronisation ligne
 * par ligne ne sait pas exprimer ce retrait sans envoyer un differentiel
 * complet.
 *
 * Le client poussait donc `{subjectIds: [...]}` sous l'entite
 * `teacher_subjects`, dont les colonnes autorisees sont `teacher_id` et
 * `subject_id`. Aucune cle ne correspondait, la charge etait videe, et l'envoi
 * refuse avec « Aucune colonne reconnue ». Les competences d'un professeur
 * restaient sur son telephone — et comme `offersInSubjects` rend une liste
 * vide sans matiere declaree, son onglet d'offres restait vide cote serveur.
 *
 * --- Le remplacement est atomique -------------------------------------
 *
 * Supprimer puis reinserer en deux appels laisserait, entre les deux, un
 * professeur sans aucune matiere : visible par les autres, et introuvable dans
 * toute recherche. La fonction `remplacer_competences` fait les deux dans une
 * seule instruction.
 */
/**
 * Ce compte peut-il garder un cours sur son appareil ? (A7)
 *
 * --- Pourquoi le serveur tranche, et pas le telephone -------------------
 *
 * Parce qu'un drapeau pose dans l'APK se change. L'APK circule de main en
 * main par Bluetooth, la cle publique voyage dedans, et le telechargement
 * est ce qui se revend : un cours garde sur l'appareil se recopie.
 *
 * --- Le refus porte sa raison, et il y en a deux -------------------------
 *
 * « Sans ecole » et « ecole non abonnee » demandent deux gestes differents,
 * et un seul message pour les deux enverrait la moitie des gens au mauvais
 * endroit. Le premier est de loin le plus frequent : la plupart des eleves
 * d'EduQuali ne passent par aucune ecole.
 */
app.get('/account/telechargement', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const service = asService()

  /*
   * La classe, puis l'ecole. Lu avec la cle de service : `institution_classes`
   * n'est pas lisible par un eleve, et la question posee ici ne rend qu'un
   * booleen et une date — rien sur l'ecole ni sur les autres eleves.
   */
  const { data: inscription } = await service
    .from('institution_class_students')
    .select('id, institution_classes!inner ( institution_id )')
    .eq('student_user_id', userId)
    .neq('status', 'ENDED')
    .limit(1)
    .maybeSingle()

  const institutionId = (
    inscription as { institution_classes?: { institution_id?: string } } | null
  )?.institution_classes?.institution_id

  let finitLe: string | null = null
  if (institutionId) {
    const { data: abos } = await service
      .from('institution_subscriptions')
      .select('finit_le')
      .eq('institution_id', institutionId)
      .order('finit_le', { ascending: false })
      .limit(1)
    const courant = (abos ?? [])[0] as { finit_le?: string } | undefined
    finitLe = courant?.finit_le ?? null
  }

  const verdict = peutTelecharger({
    institutionId: institutionId ?? null,
    finitLe,
    maintenant: new Date(),
  })

  return c.json(verdict)
})

/**
 * La classe d'un élève, après ses questions essentielles (16/12).
 *
 * Le site posait la question et ne gardait pas la réponse : `students.level_id`
 * restait vide, et rien ne s'ordonnait selon la classe de l'élève. La classe
 * est vérifiée avant d'être écrite — une valeur inventée resterait sinon dans
 * la fiche, et les listes filtrées dessus seraient vides.
 */
/** La classe enregistrée de l'élève : l'accueil classe les cours selon elle. */
app.get('/eleve/classe', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const service = asService()
  // L'ecole de l'eleve (27/12, soir), pour sa carte : « 10e annee · Groupe
  // scolaire X ». Seule une place ACTIVE compte — une invitation pas encore
  // acceptee n'est pas une inscription. La plus recente, s'il en a plusieurs.
  const [{ data }, { data: inscription }] = await Promise.all([
    service.from('students').select('level_id').eq('user_id', userId).maybeSingle(),
    service
      .from('institution_class_students')
      .select('institution_classes!inner ( institutions!inner ( name ) )')
      .eq('student_user_id', userId)
      .eq('status', 'ACTIVE')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])
  const premier = <T,>(x: T | T[] | null | undefined): T | undefined => (Array.isArray(x) ? x[0] : (x ?? undefined))
  const classe = premier(inscription?.institution_classes as { institutions: { name: string } | { name: string }[] } | undefined)
  const ecole = premier(classe?.institutions)?.name ?? null
  return c.json({ levelId: (data?.level_id as string | null) ?? null, ecole })
})

app.post('/eleve/classe', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const corps = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
  const levelId = typeof corps.levelId === 'string' ? corps.levelId.trim() : ''
  if (!levelId || levelId.length > 64) {
    return c.json({ error: 'Choisissez votre classe.' }, 400)
  }

  const service = asService()
  const { data: niveau } = await service
    .from('levels')
    .select('id')
    .eq('id', levelId)
    .maybeSingle()
  if (!niveau) return c.json({ error: 'Cette classe n’existe pas.' }, 400)

  const { data: fiche, error } = await service
    .from('students')
    .update({ level_id: levelId })
    .eq('user_id', userId)
    .select('id')
    .maybeSingle()
  if (error) {
    console.error('[eleve] classe non enregistree', error)
    return c.json({ error: 'Votre classe n’a pas pu être enregistrée. Réessayez.' }, 500)
  }
  if (!fiche) return c.json({ error: 'Réservé aux élèves.' }, 403)

  return c.json({ levelId })
})

/**
 * Ce que le professeur a déclaré, matière par matière (16/12).
 *
 * L'écran « Mes compétences » cochait TOUS les niveaux sur CHAQUE matière, faute
 * de lire les paires : enregistrer pour un autre changement déclarait alors
 * des combinaisons jamais choisies, puisque l'écriture remplace tout.
 */
/**
 * Le dossier du professeur, au-delà des pièces (17/12) : expérience,
 * disponibilité, fiche diplôme.
 *
 * Le site ne savait que déposer des fichiers. Le téléphone écrit ces fiches par
 * sa file de synchronisation, qui refusait l'expérience (clés en camelCase) et
 * le diplôme (entité refusée) : elles n'arrivaient jamais. Ces routes écrivent
 * pour le compte du professeur, et ne touchent jamais un statut de
 * vérification — c'est l'exploitation qui vérifie.
 */
const DATE_ISO = /^\d{4}-\d{2}-\d{2}$/
const texteCourt = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.trim().slice(0, max) : ''

app.post('/teacher/experiences', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const corps = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
  const etablissement = texteCourt(corps.institutionName, 120)
  const poste = texteCourt(corps.position, 120)
  const debut = typeof corps.startDate === 'string' && DATE_ISO.test(corps.startDate) ? corps.startDate : ''
  const fin = typeof corps.endDate === 'string' && DATE_ISO.test(corps.endDate) ? corps.endDate : null
  if (!etablissement || !poste || !debut) {
    return c.json({ error: 'Il faut l’établissement, le poste et la date de début.' }, 400)
  }
  if (fin && fin < debut) {
    return c.json({ error: 'La date de fin précède la date de début.' }, 400)
  }

  const { data, error } = await asService()
    .from('teacher_experiences')
    .insert({
      id: crypto.randomUUID(),
      teacher_id: teacherId,
      institution_name: etablissement,
      position: poste,
      city: texteCourt(corps.city, 80) || null,
      start_date: debut,
      end_date: fin,
      is_current: fin == null,
      description: texteCourt(corps.description, 500) || null,
    })
    .select('id')
    .single()
  if (error || !data) {
    console.error('[dossier] experience', error)
    return c.json({ error: 'L’expérience n’a pas pu être enregistrée. Réessayez.' }, 500)
  }
  return c.json({ id: data.id }, 201)
})

app.delete('/teacher/experiences/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)
  await asService()
    .from('teacher_experiences')
    .delete()
    .eq('id', c.req.param('id'))
    .eq('teacher_id', teacherId)
  return c.json({ ok: true })
})

app.put('/teacher/disponibilite', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const corps = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
  const etat = String(corps.availability ?? '')
  if (!['AVAILABLE', 'AVAILABLE_SOON', 'UNAVAILABLE'].includes(etat)) {
    return c.json({ error: 'Choisissez votre disponibilité.' }, 400)
  }
  const aPartirDu =
    etat === 'AVAILABLE_SOON' && typeof corps.availableFrom === 'string' && DATE_ISO.test(corps.availableFrom)
      ? corps.availableFrom
      : null
  const { error } = await asService()
    .from('teachers')
    .update({ availability: etat, available_from: aPartirDu, updated_at: new Date().toISOString() })
    .eq('id', teacherId)
  if (error) {
    console.error('[dossier] disponibilite', error)
    return c.json({ error: 'La disponibilité n’a pas pu être enregistrée. Réessayez.' }, 500)
  }
  return c.json({ availability: etat, availableFrom: aPartirDu })
})

/*
 * « Compléter mon profil » sur le site (19/12) : ce qu'il cherche, s'il peut
 * déménager, ses heures. Les réponses étaient perdues ; seules les colonnes
 * que `colonnesDesPreferences` a validées sont écrites.
 */
app.put('/teacher/preferences', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const colonnes = colonnesDesPreferences(await c.req.json().catch(() => ({})))
  if (Object.keys(colonnes).length === 0) return c.json({ enregistre: false })

  const { error } = await asService()
    .from('teachers')
    .update({ ...colonnes, updated_at: new Date().toISOString() })
    .eq('id', teacherId)
  if (error) {
    console.error('[profil] preferences', error)
    return c.json({ error: 'Vos réponses n’ont pas pu être enregistrées. Réessayez.' }, 500)
  }
  return c.json({ enregistre: true })
})

app.post('/teacher/diplome', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const corps = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
  const type = texteCourt(corps.diplomaType, 80)
  const etablissement = texteCourt(corps.institutionName, 120)
  const annee = Number(corps.graduationYear)
  const anneeMax = new Date().getFullYear() + 1
  if (!type || !etablissement || !Number.isInteger(annee) || annee < 1950 || annee > anneeMax) {
    return c.json({ error: 'Il faut le diplôme, l’établissement et l’année d’obtention.' }, 400)
  }
  const { data, error } = await asService()
    .from('teacher_diplomas')
    .insert({
      id: crypto.randomUUID(),
      teacher_id: teacherId,
      diploma_type: type,
      institution_name: etablissement,
      field: texteCourt(corps.field, 120) || null,
      speciality: texteCourt(corps.speciality, 120) || null,
      graduation_year: annee,
      academic_level: texteCourt(corps.academicLevel, 60) || null,
    })
    .select('id')
    .single()
  if (error || !data) {
    console.error('[dossier] diplome', error)
    return c.json({ error: 'La fiche diplôme n’a pas pu être enregistrée. Réessayez.' }, 500)
  }
  return c.json({ id: data.id }, 201)
})

app.get('/teacher/competences', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const service = asService()
  const [{ data: matieres }, { data: niveaux }] = await Promise.all([
    service.from('teacher_subjects').select('subject_id').eq('teacher_id', teacherId),
    service.from('teacher_levels').select('subject_id, level_id').eq('teacher_id', teacherId),
  ])
  const paires = new Map<string, string[]>()
  for (const m of matieres ?? []) paires.set(String(m.subject_id), [])
  for (const n of niveaux ?? []) {
    const cle = String(n.subject_id ?? '')
    if (!paires.has(cle)) continue
    paires.get(cle)!.push(String(n.level_id))
  }
  return c.json({
    subjects: [...paires].map(([subjectId, levelIds]) => ({ subjectId, levelIds })),
  })
})

app.post('/teacher/competences', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const corps = competencesSchema.safeParse(
    await c.req.json().catch(() => ({})),
  )
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const { error } = await asService().rpc('remplacer_competences', {
    prof: teacherId,
    declaration: corps.data.subjects.map((m) => ({
      subject_id: m.subjectId,
      level_ids: m.levelIds,
    })),
  })

  if (error) {
    console.error('[competences] remplacement impossible', error)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  return c.json({
    subjects: corps.data.subjects.length,
    levels: corps.data.subjects.reduce((n, m) => n + m.levelIds.length, 0),
  })
})

app.post('/sync/push', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const corps = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
  const brut = Array.isArray(corps.operations) ? corps.operations : []

  if (brut.length === 0) {
    // Une file vide n'est pas une erreur : le moteur pousse de maniere
    // opportuniste, parfois sans rien a dire.
    return c.json({ results: [] })
  }

  /*
   * Plafond par appel.
   *
   * Un telephone reste hors ligne une semaine, revient avec deux mille
   * operations, et un seul appel depasserait le temps processeur du Worker. Le
   * client garde les suivantes en file et rappelle : c'est exactement ce que son
   * moteur fait deja apres un envoi partiel.
   */
  const LOT = 100
  const lot = brut.slice(0, LOT)

  // Sous le jeton de l'appelant : c'est RLS qui decide a quelles lignes il
  // touche. `asService()` ici annulerait la premiere des deux barrieres.
  const db = asUser(tokenOf(c))
  const results: SyncPushResult[] = []

  for (const element of lot) {
    const item = element as Record<string, unknown>
    const push: SyncPushItem = {
      clientRef: Number(item.clientRef ?? 0),
      entity: String(item.entity ?? ''),
      entityId: String(item.entityId ?? ''),
      operation: String(item.operation ?? ''),
      payload:
        item.payload && typeof item.payload === 'object'
          ? (item.payload as Record<string, unknown>)
          : {},
    }

    const plan = planWrite(push)

    if (plan.kind === 'refuse') {
      results.push({
        clientRef: push.clientRef,
        entity: push.entity,
        entityId: push.entityId,
        status: plan.status,
        message: plan.message,
      })
      continue
    }

    try {
      if (plan.kind === 'delete') {
        const { error } = await db.from(plan.table).delete().eq('id', plan.id)
        if (error) throw error
      } else {
        const { error } = await db
          .from(plan.table)
          .upsert(plan.row, { onConflict: 'id' })
        if (error) throw error

        if (plan.ignored.length > 0) {
          // Journalise sans echouer : une version plus recente de l'application
          // peut envoyer un champ que ce serveur ne connait pas encore, et
          // refuser tout l'element pour cela bloquerait la file.
          console.warn(
            '[sync] colonnes ignorees',
            push.entity,
            plan.ignored.join(', '),
          )
        }
      }

      results.push({
        clientRef: push.clientRef,
        entity: push.entity,
        entityId: push.entityId,
        status: 'applied',
      })
    } catch (cause) {
      /*
       * Un refus de RLS est un **conflit**, pas un echec.
       *
       * La distinction decide du comportement du telephone : `failed` se remet
       * en file et se reessaie, `conflict` s'arrete. Reessayer une ecriture que
       * RLS refusera toujours — une ligne qui n'est pas la sienne — occuperait la
       * file indefiniment, et la personne verrait un compteur d'erreurs qui ne
       * descend jamais.
       *
       * Postgres rend `42501` (insufficient_privilege) quand une politique
       * refuse ; PostgREST le relaie en `PGRST116` sur une ligne invisible.
       */
      const erreur = cause as { code?: string; message?: string }
      const refusePolitique =
        erreur.code === '42501' ||
        erreur.code === 'PGRST116' ||
        /row-level security|permission denied/i.test(erreur.message ?? '')

      results.push({
        clientRef: push.clientRef,
        entity: push.entity,
        entityId: push.entityId,
        status: refusePolitique ? 'conflict' : 'failed',
        message: refusePolitique
          ? 'Cette donnée n’appartient pas à ce compte.'
          : // Le detail technique reste dans les journaux : il nommerait des
            // colonnes et des contraintes.
            'Le serveur n’a pas pu enregistrer cette modification.',
      })
      if (!refusePolitique) {
        console.error('[sync] echec', push.entity, push.entityId, cause)
      }
    }
  }

  return c.json({
    results,
    // Ce qui reste a envoyer, pour que le client rappelle sans deviner.
    remaining: Math.max(0, brut.length - lot.length),
  })
})

/*
 * --- `GET /sync/pull` a ete retiree le 25/10 -----------------------------
 *
 * Elle lisait `sync_events`, **qu'aucun declencheur et aucune route n'ecrit**.
 * Elle rendait donc `{ changes: [], cursor }` depuis le premier jour, et le
 * telephone n'a jamais rien recu du serveur par ce chemin.
 *
 * Elle n'est pas retiree parce qu'elle ne marchait pas, mais parce que **son
 * existence coutait**. Huit domaines ont mis des donnees partagees dans la
 * base locale du telephone « en attendant la synchro », et le neuvieme — le
 * catalogue — a montre le prix : une etagere vide qui a l'air complete, alors
 * que les cours sont en vente ici. Tant qu'une route de descente figure dans
 * ce fichier, le dixieme fera pareil.
 *
 * La regle est maintenant sans ambiguite, et c'est celle de
 * `frontend/mobile/lib/data/SOURCES.md` : **ca monte par `POST /sync/push`,
 * ca descend par les routes HTTP du domaine.** La base locale du telephone
 * est un tampon d'ecriture et un cache de lecture, jamais un miroir.
 *
 * La montee reste, et elle marche : neuf entites, listees dans le `WRITABLE`
 * de `_lib/sync.ts`.
 *
 * Le jour ou une vraie descente se construit, il faudra des declencheurs sur
 * une dizaine de tables, une portee par compte, le traitement des conflits et
 * celui des suppressions. Ce commentaire partira avec cette decision, pas
 * avant. `sync_events` reste en base : la table est vide et ne gene personne,
 * et une migration de suppression coute plus que ce qu'elle rapporte.
 */

/**
 * Le prenom du titulaire d'une fiche `students` jointe.
 *
 * PostgREST rend un objet lie tantot seul, tantot dans un tableau selon la
 * cardinalite qu'il deduit : on accepte les deux plutot que de parier. Deux
 * niveaux ici, `students` puis `profiles`.
 */
function prenomDeLEleve(lie: unknown): string | null {
  const eleve = (Array.isArray(lie) ? lie[0] : lie) as Record<
    string,
    unknown
  > | null
  const profil = (
    Array.isArray(eleve?.profiles) ? eleve?.profiles[0] : eleve?.profiles
  ) as Record<string, unknown> | null
  const prenom = profil?.first_name
  return typeof prenom === 'string' && prenom !== '' ? prenom : null
}

// --- Helpers ---------------------------------------------------------------

function shapeEnrolment(row: any) {
  const institution = one<any>(row.institution)
  return {
    id: row.id,
    status: row.status,
    schoolYear: row.school_year,
    message: row.message ?? undefined,
    levelId: row.level_id ?? undefined,
    createdAt: row.created_at,
    respondedAt: row.responded_at ?? undefined,
    institution: institution
      ? {
          id: institution.id,
          name: institution.name,
          type: institution.type,
          city: institution.city,
          verified: institution.verification_status === 'VERIFIED',
        }
      : null,
  }
}

/** Supabase renvoie une relation comme objet ou tableau selon le contexte. */
function one<T>(value: T | T[] | null | undefined): T | undefined {
  if (Array.isArray(value)) return value[0]
  return value ?? undefined
}

async function levelLookup(
  db: ReturnType<typeof asUser>,
): Promise<Map<string, { id: string; name: string }>> {
  const { data } = await db.from('levels').select('id, name')
  return new Map((data ?? []).map((l) => [l.id as string, { id: l.id as string, name: l.name as string }]))
}

function shapeJob(row: any, levels: Map<string, { id: string; name: string }>) {
  const institution = one<any>(row.institution)
  return {
    id: row.id,
    title: row.title,
    subject: one<any>(row.subject),
    levels: ((row.level_ids as string[]) ?? [])
      .map((id) => levels.get(id))
      .filter(Boolean),
    city: row.city,
    contractType: row.contract_type,
    description: row.description,
    salaryMin: row.salary_min,
    salaryMax: row.salary_max,
    salaryPublished: row.salary_published,
    minExperience: row.min_experience,
    requiresCertification: row.requires_certification,
    publishedAt: row.published_at,
    applicationCount: 0,
    institution: institution
      ? {
          id: institution.id,
          name: institution.name,
          type: institution.type,
          city: institution.city,
          verified: institution.verification_status === 'VERIFIED',
        }
      : null,
  }
}

/** Profil complet, assemble avec la cle de service pour le calcul du score. */
/*
 * Les champs d'une fiche, ecrits une fois.
 *
 * La meme liste servait au chargement d'une fiche seule ; la dupliquer pour
 * le chargement par lot ferait deux fiches legerement differentes selon
 * qu'on arrive par l'annuaire ou par le lien direct.
 */
const CHAMPS_PROFESSEUR =
  'id, headline, bio, city, years_experience, availability, identity_status, '
  + 'diploma_status, boosted_until, user_id'

/*
 * La taille d'un paquet d'identifiants.
 *
 * PostgREST met le filtre `in` dans l'adresse. Une adresse trop longue est
 * refusee par la passerelle, et le refus ressemble a une liste vide : on
 * decoupe donc, plutot que de decouvrir la limite un jour ou l'annuaire
 * aura grossi.
 */
const PAQUET_IDS = 200

async function parPaquets<T>(
  ids: string[],
  lire: (lot: string[]) => Promise<T[]>,
): Promise<T[]> {
  const tout: T[] = []
  for (let i = 0; i < ids.length; i += PAQUET_IDS) {
    for (const ligne of await lire(ids.slice(i, i + PAQUET_IDS))) {
      tout.push(ligne)
    }
  }
  return tout
}

/** Regroupe des lignes par la colonne qui porte le professeur. */
function parProfesseur<T extends Record<string, unknown>>(
  lignes: T[],
  colonne = 'teacher_id',
): Map<string, T[]> {
  const paquets = new Map<string, T[]>()
  for (const ligne of lignes) {
    const cle = String(ligne[colonne])
    const liste = paquets.get(cle)
    if (liste) liste.push(ligne)
    else paquets.set(cle, [ligne])
  }
  return paquets
}

/**
 * Assemble une fiche a partir de lignes deja lues.
 *
 * Pure : aucune requete. C'est ce qui permet au chargement par lot et au
 * chargement d'une fiche seule de produire exactement la meme forme.
 */
function assemblerProfesseur(
  teacher: Record<string, any>,
  profile: Record<string, any> | null,
  subjects: any[],
  levels: any[],
  certs: any[],
  experiences: any[],
) {
  const certifications = certs.map((row) => ({
    id: row.id,
    subject: one<any>(row.subject),
    level: one<any>(row.level),
    score: row.score,
    issuedAt: row.issued_at,
  }))

  const verifiedExperience = experiences.filter(
    (e) => e.verification_status === 'VERIFIED',
  ).length

  const identityVerified = teacher.identity_status === 'VERIFIED'
  const diplomaVerified = teacher.diploma_status === 'VERIFIED'

  const badges = {
    identity: identityVerified,
    diploma: diplomaVerified,
    competency: certifications.length > 0,
    experience: verifiedExperience > 0,
    profile: false,
  }
  badges.profile = badges.identity && badges.diploma && badges.competency

  const trust = trustScore({
    identityVerified,
    diplomaVerified,
    certificationScores: certifications.map((c) => c.score as number),
    verifiedExperienceCount: verifiedExperience,
    yearsExperience: teacher.years_experience as number,
    reviewAverage: null,
    completedRecruitments: 0,
  })

  const subjectItems = subjects.map((r) => one<any>(r.subject)).filter(Boolean)

  return {
    id: teacher.id as string,
    firstName: profile?.first_name ?? '',
    lastName: profile?.last_name ?? '',
    fullName: `${profile?.first_name ?? ''} ${profile?.last_name ?? ''}`.trim(),
    headline: teacher.headline ?? '',
    bio: teacher.bio,
    city: teacher.city,
    photoUrl: profile?.photo_path ?? undefined,
    yearsExperience: teacher.years_experience as number,
    availability: teacher.availability as string,
    identityStatus: teacher.identity_status as string,
    diplomaStatus: teacher.diploma_status as string,
    subjects: subjectItems,
    levels: levels.map((r) => one<any>(r.level)).filter(Boolean),
    levelPairs: levels.map(
      (r) => pairKey(r.subject_id as string, (one<any>(r.level))?.id),
    ),
    certifications,
    experiences: experiences.map((e) => ({
      id: e.id,
      institutionName: e.institution_name,
      position: e.position,
      city: e.city,
      startYear: new Date(e.start_date as string).getFullYear(),
      endYear: e.end_date ? new Date(e.end_date as string).getFullYear() : null,
      verified: e.verification_status === 'VERIFIED',
    })),
    badges,
    trustScore: trust.value,
    trustDimensions: trust.dimensions,
    boosted:
      teacher.boosted_until != null &&
      new Date(teacher.boosted_until as string) > new Date(),
    completionRate: completionRate({
      personal_info: Boolean(profile?.first_name),
      photo: Boolean(profile?.photo_path),
      identity: identityVerified,
      diploma: diplomaVerified,
      subjects: subjectItems.length > 0,
      levels: levels.length > 0,
      experience: experiences.length > 0,
      availability: true,
      certification: certifications.length > 0,
    }),
  }
}

/**
 * Charge plusieurs fiches en six requetes, quel que soit leur nombre.
 *
 * --- Le defaut que cette fonction corrige -------------------------------
 *
 * `GET /teachers` appelait `loadTeacher` dans une boucle `await`. Chaque
 * fiche coute six requetes en trois vagues, si bien que la liste entiere
 * valait 3N allers-retours en serie. Verifie le 17/10 sur le site en
 * ligne : la requete ne revenait jamais — 60 s sans statut, deux fois de
 * suite, quand les autres routes repondaient en moins de trois secondes.
 *
 * Le defaut ne se voyait pas en developpement, ou la base tient quelques
 * professeurs de demonstration et ou chaque aller-retour coute une
 * milliseconde. Il apparait avec les vraies donnees, c'est-a-dire chez la
 * personne a qui on montre le produit.
 */
async function chargerProfesseurs(ids: string[]) {
  const fiches = new Map<string, ReturnType<typeof assemblerProfesseur>>()
  if (ids.length === 0) return fiches

  const db = asService()

  const professeurs = await parPaquets(ids, async (lot) => {
    const { data, error } = await db
      .from('teachers')
      .select(CHAMPS_PROFESSEUR)
      .in('id', lot)
    if (error) throw error
    return (data ?? []) as Record<string, any>[]
  })
  if (professeurs.length === 0) return fiches

  const presents = professeurs.map((t) => String(t.id))

  /*
   * Les cinq lectures restantes partent ensemble.
   *
   * Elles ne dependent pas l'une de l'autre : les enchainer ajouterait
   * quatre allers-retours a une route qu'on vient precisement de corriger
   * pour cela.
   */
  const comptes = professeurs
    .map((t) => String(t.user_id))
    .filter((v) => v && v !== 'null')

  const [profils, matieres, paliers, certifications, experiences] =
    await Promise.all([
      parPaquets(comptes, async (lot) => {
        const { data, error } = await db
          .from('profiles')
          .select('id, first_name, last_name, photo_path')
          .in('id', lot)
        if (error) throw error
        return (data ?? []) as Record<string, any>[]
      }),
      parPaquets(presents, async (lot) => {
        const { data, error } = await db
          .from('teacher_subjects')
          .select('teacher_id, subject:subjects (id, name)')
          .in('teacher_id', lot)
        if (error) throw error
        return (data ?? []) as Record<string, any>[]
      }),
      parPaquets(presents, async (lot) => {
        const { data, error } = await db
          .from('teacher_levels')
          // `cycle` en plus du nom : c'est lui qui dit si un enseignant
          // couvre le palier de l'eleve. Sans lui, la recherche comparait
          // des identifiants exacts et proposait un professeur
          // d'universite a une famille de 9eme.
          .select('teacher_id, subject_id, level:levels (id, name, cycle)')
          .in('teacher_id', lot)
        if (error) throw error
        return (data ?? []) as Record<string, any>[]
      }),
      parPaquets(presents, async (lot) => {
        const { data, error } = await db
          .from('teacher_certifications')
          .select(
            'teacher_id, id, score, issued_at, subject:subjects (id, name), '
            + 'level:levels (id, name)',
          )
          .in('teacher_id', lot)
        if (error) throw error
        return (data ?? []) as Record<string, any>[]
      }),
      parPaquets(presents, async (lot) => {
        const { data, error } = await db
          .from('teacher_experiences')
          .select(
            'teacher_id, id, institution_name, position, city, start_date, '
            + 'end_date, verification_status',
          )
          .in('teacher_id', lot)
        if (error) throw error
        return (data ?? []) as Record<string, any>[]
      }),
    ])

  const parCompte = new Map(profils.map((p) => [String(p.id), p]))
  const matieresDe = parProfesseur(matieres)
  const paliersDe = parProfesseur(paliers)
  const certsDe = parProfesseur(certifications)
  const experiencesDe = parProfesseur(experiences)

  for (const teacher of professeurs) {
    const id = String(teacher.id)
    fiches.set(
      id,
      assemblerProfesseur(
        teacher,
        parCompte.get(String(teacher.user_id)) ?? null,
        matieresDe.get(id) ?? [],
        paliersDe.get(id) ?? [],
        certsDe.get(id) ?? [],
        experiencesDe.get(id) ?? [],
      ),
    )
  }

  return fiches
}

/** Une seule fiche : le meme chargement, pour un identifiant. */
async function loadTeacher(teacherId: string) {
  const fiches = await chargerProfesseurs([teacherId])
  return fiches.get(teacherId) ?? null
}
function toCandidate(profile: Awaited<ReturnType<typeof loadTeacher>>): Candidate {
  return {
    subjectIds: profile!.subjects.map((s: any) => s.id),
    levelPairs: profile!.levelPairs,
    certifications: Object.fromEntries(
      profile!.certifications.map((c: any) => [
        pairKey(c.subject?.id, c.level?.id),
        c.score,
      ]),
    ),
    yearsExperience: profile!.yearsExperience,
    city: profile!.city,
    availability: profile!.availability,
  }
}

// --- Points de fidelite et concours (D1, D4) --------------------------------
//
// Le solde se calcule cote serveur et jamais dans le client : la vue
// `point_balances` somme le journal, et le client ne fait que l'afficher. Un
// solde calcule dans l'application divergerait du jour ou une ecriture arrive
// pendant que le telephone est hors ligne.

app.get('/points/balance', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  // Sous le jeton de l'appelant : RLS garantit qu'il ne lit que sa ligne.
  const { data, error } = await asUser(tokenOf(c))
    .from('point_balances')
    .select('balance, entries, last_entry_at')
    .maybeSingle()

  if (error) return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)

  // Aucune ligne = aucun point encore gagne. Un zero, pas une erreur : c'est
  // l'etat de tout compte neuf, et le refuser afficherait un message d'echec a
  // chaque nouvelle inscription.
  return c.json({
    balance: data?.balance ?? 0,
    entries: data?.entries ?? 0,
    lastEntryAt: data?.last_entry_at ?? null,
  })
})

app.get('/points/ledger', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asUser(tokenOf(c))
    .from('point_ledger')
    .select('id, delta, reason, reference, created_at')
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  return c.json({ entries: data ?? [] })
})

/**
 * Le classement des élèves, par points (19/12).
 *
 * Les vingt premiers parmi les vrais comptes élèves, avec le prénom et
 * l'initiale du nom — beaucoup sont mineurs —, et le rang de l'appelant même
 * hors des vingt. Le barème vit dans la migration 0089 : 100 à l'inscription,
 * 80 par quiz terminé, 100 par séance suivie, 200 par cours acheté.
 */
/*
 * Demander à son professeur (20/12, migration 0095) : un élève qui attend un
 * quiz, un cours vidéo ou une séance le dit ; le professeur est prévenu la
 * première fois. Redemander rafraîchit la date, sans nouvelle notification.
 */
app.post('/professeurs/:id/demandes', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const corps = (await c.req.json().catch(() => ({}))) as { quoi?: unknown }
  if (!quoiValide(corps.quoi)) return c.json({ error: 'Demande illisible.' }, 400)
  const quoi = corps.quoi

  const service = asService()
  const { data: prof } = await service
    .from('teachers')
    .select('id, user_id')
    .eq('id', c.req.param('id'))
    .maybeSingle()
  if (!prof) return c.json({ error: 'Professeur introuvable.' }, 404)
  if (prof.user_id === userId) return c.json({ error: 'C’est votre propre fiche.' }, 400)

  const { data: existante } = await service
    .from('demandes_aux_professeurs')
    .select('id')
    .eq('teacher_id', prof.id as string)
    .eq('user_id', userId)
    .eq('quoi', quoi)
    .maybeSingle()
  const deja = Boolean(existante)

  const { error } = await service
    .from('demandes_aux_professeurs')
    .upsert(
      { teacher_id: prof.id as string, user_id: userId, quoi, cree_le: new Date().toISOString() },
      { onConflict: 'teacher_id,user_id,quoi' },
    )
  if (error) {
    console.error('[demandes] ecriture', error)
    return c.json({ error: 'La demande n’a pas pu être envoyée. Réessayez.' }, 500)
  }

  if (!deja) {
    const { data: eleve } = await service
      .from('profiles')
      .select('first_name')
      .eq('id', userId)
      .maybeSingle()
    const message = notificationDeDemande(quoi, (eleve?.first_name as string | null) ?? null)
    await service.from('notifications').insert({
      id: crypto.randomUUID(),
      user_id: prof.user_id as string,
      kind: 'DEMANDE_ELEVE',
      title: message.title,
      body: message.body,
      route: null,
    })
  }
  return c.json({ demande: true, deja })
})

/** Ce que les élèves attendent de ce professeur, sur trente jours (20/12). */
app.get('/teacher/demandes', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)
  const depuis = new Date(Date.now() - 30 * 86_400_000).toISOString()
  const { data, error } = await asService()
    .from('demandes_aux_professeurs')
    .select('quoi')
    .eq('teacher_id', teacherId)
    .gte('cree_le', depuis)
  if (error) {
    console.error('[demandes] lecture', error)
    return c.json({ error: 'Les demandes sont indisponibles.' }, 503)
  }
  return c.json(compterDemandes((data ?? []) as { quoi: string }[]))
})

/*
 * Les chiffres réels d'activité (20/12) : ce qui existe vraiment sur la
 * plateforme, pour qu'un écran vide montre que la vie est ailleurs. Publics,
 * sans nom ni détail, et mis en cache dix minutes.
 */
app.get('/activite', async (c) => {
  const service = asService()
  const maintenant = new Date()
  const semaine = new Date(maintenant.getTime() + 7 * 86_400_000)
  const [seances, quiz, cours, offres] = await Promise.all([
    service
      .from('live_sessions')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'PLANNED')
      .gte('starts_at', maintenant.toISOString())
      .lte('starts_at', semaine.toISOString()),
    service
      .from('quizzes')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'PUBLISHED')
      .eq('visibility', 'PUBLIC'),
    service
      .from('video_courses')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'PUBLISHED'),
    service.from('jobs').select('institution_id').eq('status', 'PUBLISHED').limit(1000),
  ])
  c.header('Cache-Control', 'public, max-age=600')
  return c.json({
    seancesCetteSemaine: seances.count ?? 0,
    quizPublies: quiz.count ?? 0,
    coursEnVente: cours.count ?? 0,
    ecolesQuiRecrutent: new Set(
      ((offres.data ?? []) as { institution_id: string | null }[])
        .map((o) => o.institution_id)
        .filter(Boolean),
    ).size,
  })
})

app.get('/classement', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const service = asService()
  const [{ data: tete, error }, { data: moi }] = await Promise.all([
    service.rpc('classement_eleves', { limite: 20 }),
    service.rpc('rang_de_l_eleve', { qui: userId }),
  ])
  if (error) {
    console.error('[classement] lecture', error.message)
    return c.json({ error: 'Le classement n’a pas pu être lu. Réessayez dans un instant.' }, 500)
  }

  const ligneMoi = (Array.isArray(moi) ? moi[0] : moi) as
    | { rang: number; points: number }
    | null
    | undefined

  return c.json({
    top: ((tete ?? []) as {
      rang: number
      user_id: string
      prenom: string
      initiale: string
      points: number
    }[]).map((l) => ({
      rang: l.rang,
      nom: l.initiale ? `${l.prenom} ${l.initiale}.` : l.prenom,
      points: l.points,
      // Jamais l'identifiant d'un autre compte : seulement « c'est vous ».
      moi: l.user_id === userId,
    })),
    moi: { rang: ligneMoi?.rang ?? null, points: ligneMoi?.points ?? 0 },
    bareme: { inscription: 100, quiz: 80, seance: 100, achat: 200 },
  })
})

// --- Le parrainage, la provenance, les témoignages (19/12) ---------------
//
// Tirés de la revue marketing : chaque compte a un code à partager, chaque
// école un code d'inscription ; un compte neuf garde d'où il vient. La règle
// vit dans `lier_parrainage` (migration 0091) : le lien se pose une fois,
// côté serveur, et celui qui invite gagne 100 points.

/** Le site public, d'où partent les liens à partager. */
const SITE_PUBLIC = 'https://eduquali.com'

const lienSchema = z.object({
  code: z.string().trim().max(20).optional(),
  provenance: z.string().trim().max(40).optional(),
})

app.post('/parrainage/lier', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const recu = lienSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!recu.success) return c.json({ error: 'Code illisible.' }, 422)

  const { data, error } = await asService().rpc('lier_parrainage', {
    p_compte: userId,
    p_code: recu.data.code ?? null,
    p_provenance: recu.data.provenance ?? null,
  })
  if (error) {
    console.error('[parrainage] lien', error.message)
    return c.json({ error: 'Le code n’a pas pu être enregistré.' }, 500)
  }
  return c.json({ resultat: data })
})

app.get('/parrainage', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const service = asService()
  const [{ data: moi }, { count: invites }] = await Promise.all([
    service.from('profiles').select('code_parrainage').eq('id', userId).maybeSingle(),
    service
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('parraine_par', userId),
  ])
  const code = (moi?.code_parrainage as string | null) ?? null
  return c.json({
    code,
    lien: code ? `${SITE_PUBLIC}/?ref=${encodeURIComponent(code)}` : null,
    invites: invites ?? 0,
    pointsParAmi: 100,
  })
})

/**
 * Le rapport d'une école (19/12) : son lien d'inscription, puis invités,
 * comptes activés et activité des trente derniers jours — ce qu'on montre à
 * l'école après une visite, pour décider de la suite.
 */
app.get('/institution/rapport', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const service = asService()
  const depuis = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString()
  const [{ data: ecole }, { data: eleves }, { count: parLien }, { data: seances }] =
    await Promise.all([
      service.from('institutions').select('code_inscription').eq('id', institutionId).maybeSingle(),
      service
        .from('institution_class_students')
        .select('status, institution_classes!inner ( institution_id )')
        .eq('institution_classes.institution_id', institutionId),
      service
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('ecole_d_origine', institutionId),
      service
        .from('institution_teachers')
        .select('teacher_id')
        .eq('institution_id', institutionId)
        .eq('status', 'ACTIVE'),
    ])

  const lignes = (eleves ?? []) as { status: string }[]
  const professeurs = (seances ?? []).map((l) => String(l.teacher_id))

  let seancesTenues = 0
  if (professeurs.length > 0) {
    const { count } = await service
      .from('live_sessions')
      .select('id, live_courses!inner ( teacher_id )', { count: 'exact', head: true })
      .in('live_courses.teacher_id', professeurs)
      .gte('starts_at', depuis)
      .lte('starts_at', new Date().toISOString())
    seancesTenues = count ?? 0
  }

  const code = (ecole?.code_inscription as string | null) ?? null
  return c.json({
    code,
    lien: code ? `${SITE_PUBLIC}/inscription/eleve?ref=${encodeURIComponent(code)}` : null,
    invites: lignes.filter((l) => l.status === 'INVITED').length,
    actives: lignes.filter((l) => l.status === 'ACTIVE').length,
    inscritsParLien: parLien ?? 0,
    seancesTenues30j: seancesTenues,
  })
})

const temoignageSchema = z.object({
  texte: z.string().trim().min(20).max(1200),
  nomAffiche: z.string().trim().max(80).optional(),
  accord: z.boolean(),
})

/** Un témoignage écrit par une vraie personne ; publié seulement avec accord. */
app.post('/temoignages', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const recu = temoignageSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!recu.success) {
    return c.json({ error: 'Écrivez au moins vingt caractères.' }, 422)
  }
  const institutionId = await institutionIdOf(userId)
  const { error } = await asService().from('temoignages').insert({
    auteur_id: userId,
    institution_id: institutionId,
    texte: recu.data.texte,
    nom_affiche: recu.data.nomAffiche || null,
    accord_publication: recu.data.accord,
  })
  if (error) {
    console.error('[temoignages] ecriture', error.message)
    return c.json({ error: 'Votre message n’a pas pu être enregistré.' }, 500)
  }
  return c.json({ recu: true }, 201)
})

/**
 * D'où viennent les inscrits, et lesquels deviennent actifs (19/12).
 *
 * « Comparer les canaux sur des élèves actifs, pas sur des clics » : un
 * inscrit est actif s'il a gagné des points au-delà de sa bienvenue — un
 * quiz, une séance, un cours.
 */
app.get('/operations/provenances', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)

  const service = asService()
  const { data: comptes } = await service
    .from('profiles')
    .select('id, provenance, parraine_par, ecole_d_origine')
    .gte('created_at', new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString())
    .limit(5000)
  const liste = (comptes ?? []) as {
    id: string
    provenance: string | null
    parraine_par: string | null
    ecole_d_origine: string | null
  }[]

  const { data: actifs } = liste.length
    ? await service
        .from('point_ledger')
        .select('owner_id')
        .in('owner_id', liste.map((l) => l.id))
        .neq('reason', 'Bienvenue sur Eduquali')
    : { data: [] }
  const actif = new Set((actifs ?? []).map((l) => String(l.owner_id)))

  const parCanal = new Map<string, { inscrits: number; actifs: number }>()
  for (const compte of liste) {
    const canal = compte.provenance
      ?? (compte.parraine_par ? 'parrainage' : compte.ecole_d_origine ? 'école' : 'direct')
    const ligne = parCanal.get(canal) ?? { inscrits: 0, actifs: 0 }
    ligne.inscrits += 1
    if (actif.has(compte.id)) ligne.actifs += 1
    parCanal.set(canal, ligne)
  }
  return c.json({
    jours: 90,
    canaux: [...parCanal.entries()]
      .map(([canal, l]) => ({ canal, ...l }))
      .sort((a, b) => b.inscrits - a.inscrits),
  })
})

/** Les concours ouverts et ceux qui arrivent. Visible sans compte. */
app.get('/contests', async (c) => {
  const { data, error } = await asService()
    .from('contests')
    .select('id, test_id, title, opens_at, closes_at, points_prize')
    .gte('closes_at', new Date(Date.now() - 7 * 24 * 3600_000).toISOString())
    .order('opens_at', { ascending: true })
    .limit(20)

  if (error) return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)

  const maintenant = Date.now()
  return c.json({
    contests: (data ?? []).map((concours) => ({
      ...concours,
      state:
        Date.parse(concours.opens_at) > maintenant
          ? 'UPCOMING'
          : Date.parse(concours.closes_at) > maintenant
            ? 'OPEN'
            : 'CLOSED',
    })),
  })
})

/**
 * Entrer dans un concours.
 *
 * La fenetre de temps n'est pas verifiee ici mais par la politique RLS
 * (`participation : s'inscrire pendant la fenetre`). Le controle vit donc a un
 * seul endroit, et une route oubliee demain ne pourra pas le contourner.
 */
app.post('/contests/:id/enter', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asUser(tokenOf(c))
    .from('contest_entries')
    .insert({ contest_id: c.req.param('id'), user_id: userId })
    .select('id, started_at')
    .maybeSingle()

  if (error) {
    // Deja inscrit : ce n'est pas une erreur, c'est l'etat attendu quand on
    // revient sur l'ecran. Renvoyer un echec ferait croire a une panne.
    //
    // `23505` est la violation d'unicite de Postgres — ici la contrainte
    // `unique (contest_id, user_id)`.
    if (error.code === '23505') {
      const { data: existante } = await asUser(tokenOf(c))
        .from('contest_entries')
        .select('id, started_at')
        .eq('contest_id', c.req.param('id'))
        // RLS filtrerait deja sur le compte, mais l'ecrire ici dit ce que la
        // requete veut : une requete juste seulement grace a une politique
        // devient fausse le jour ou la politique bouge.
        .eq('user_id', userId)
        .maybeSingle()
      if (existante) return c.json({ entry: existante, resumed: true })
    }
    return c.json(
      { error: 'Ce concours n’accepte pas de participation en ce moment.' },
      409,
    )
  }

  return c.json({ entry: data, resumed: false })
})

const submitContestSchema = z.object({
  answers: z.record(z.string(), z.string().nullable()),
})

/**
 * Rendre sa copie.
 *
 * Corrigee avec la cle de service, parce qu'elle seule voit
 * `test_questions.correct_key` — c'est la meme raison qui ferme la table aux
 * clients. Le score n'est pas davantage accepte depuis le corps de la requete :
 * il est calcule ici, avec `scoreTest`, deja utilise par le test de competence.
 */
app.post('/contests/:id/submit', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const corps = submitContestSchema.safeParse(await c.req.json().catch(() => null))
  if (!corps.success) return c.json({ error: 'Réponses illisibles.' }, 400)

  const contestId = c.req.param('id')
  const service = asService()

  const { data: concours } = await service
    .from('contests')
    .select('id, test_id, title, closes_at')
    .eq('id', contestId)
    .maybeSingle()
  if (!concours) return c.json({ error: 'Concours inconnu.' }, 404)

  // La fermeture se verifie au moment de rendre, pas a l'ouverture : une copie
  // commencee a temps mais rendue le lendemain ne doit pas compter.
  if (Date.parse(concours.closes_at) < Date.now()) {
    return c.json({ error: 'Ce concours est terminé.' }, 409)
  }

  const { data: participation } = await service
    .from('contest_entries')
    .select('id, submitted_at')
    .eq('contest_id', contestId)
    .eq('user_id', userId)
    .maybeSingle()
  if (!participation) {
    return c.json({ error: 'Entrez d’abord dans le concours.' }, 409)
  }
  // Une copie se rend une fois : sans cela on recommencerait jusqu'a obtenir un
  // bon score, et le classement ne voudrait plus rien dire.
  if (participation.submitted_at) {
    return c.json({ error: 'Votre copie est déjà rendue.' }, 409)
  }

  const { data: questions } = await service
    .from('test_questions')
    .select('id, correct_key, domain')
    .eq('test_id', concours.test_id)

  const { data: test } = await service
    .from('tests')
    .select('passing_score')
    .eq('id', concours.test_id)
    .maybeSingle()

  const bilan = scoreTest(
    questions ?? [],
    corps.data.answers,
    test?.passing_score ?? 0,
  )

  const { error } = await service
    .from('contest_entries')
    .update({
      score: bilan.score,
      correct_count: bilan.correctCount,
      submitted_at: new Date().toISOString(),
    })
    .eq('id', participation.id)

  if (error) return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 500)

  // Pas de points ici : ils sont attribues a la fermeture, quand le classement
  // est connu. Crediter maintenant demanderait de deviner le rang final.
  return c.json({
    score: bilan.score,
    correctCount: bilan.correctCount,
    totalQuestions: bilan.totalQuestions,
  })
})

/**
 * Le classement d'un concours.
 *
 * Calcule a la lecture, jamais stocke : un rang ecrit en base se desynchronise
 * des scores au premier incident, et donnerait des chiffres saisis la ou l'on
 * attend des chiffres calcules.
 *
 * Lu avec la cle de service parce qu'un classement porte sur les copies des
 * autres, que RLS cache a juste titre. **Aucun identifiant de compte ne sort**
 * d'ici : seulement un rang, un prenom et un score.
 *
 * --- Pourquoi il faut un compte -----------------------------------------
 *
 * La liste des concours est publique ; ce classement ne l'est pas. Il rend des
 * prenoms d'eleves et leurs notes. Ouvert sans compte, n'importe qui avec
 * l'adresse lirait « Fatoumata, 14/20 » — une donnee d'enfant, sortie pour la
 * seule commodite de ne pas demander a se connecter.
 *
 * Le controle d'`auth-context.test.ts` a signale cette route alors qu'elle
 * laissait passer les visiteurs, et il avait raison.
 */
app.get('/contests/:id/leaderboard', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const contestId = c.req.param('id')
  const service = asService()

  const { data: participations, error } = await service
    .from('contest_entries')
    .select('user_id, score, started_at, submitted_at')
    .eq('contest_id', contestId)

  if (error) return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)

  const vue = leaderboardFor(
    (participations ?? []).map((p) => ({
      userId: p.user_id as string,
      score: p.score as number | null,
      startedAt: p.started_at as string,
      submittedAt: p.submitted_at as string | null,
    })),
    { me: userId },
  )

  // Les prenoms des seuls classes affiches : un podium sans nom ne motive
  // personne, et un nom complet n'est pas necessaire pour s'y reconnaitre.
  const ids = vue.podium.map((p) => p.userId)
  const prenoms = new Map<string, string>()
  if (ids.length > 0) {
    const { data: profils } = await service
      .from('profiles')
      .select('id, first_name')
      .in('id', ids)
    for (const profil of profils ?? []) {
      prenoms.set(profil.id as string, (profil.first_name as string) ?? '')
    }
  }

  return c.json({
    published: vue.published,
    participants: vue.participants,
    missing: vue.missing,
    // Le rang personnel avant le podium, ici comme a l'ecran : c'est ce que
    // l'eleve vient chercher.
    me: vue.me
      ? { rank: vue.me.rank, score: vue.me.score }
      : null,
    podium: vue.podium.map((place) => ({
      rank: place.rank,
      score: place.score,
      firstName: prenoms.get(place.userId) ?? 'Participant',
    })),
  })
})

/**
 * Fermer un concours et crediter les points.
 *
 * Reserve a la cle de service, comme la generation des seances : un client qui
 * pourrait la declencher pourrait la declencher mille fois.
 *
 * **Rejouable.** Les ecritures portent `reference = 'contest:<id>'`, et la
 * fonction commence par regarder si elles existent deja. Fermer deux fois le
 * meme concours ne double donc pas les gains — ce qui compte, parce qu'un cron
 * qui echoue a mi-chemin sera relance.
 */
app.post('/contests/:id/close', async (c) => {
  const cle = c.req.header('X-Service-Key')
  if (!cle || cle !== process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return c.json({ error: 'Non autorisé.' }, 401)
  }

  const contestId = c.req.param('id')
  const reference = `contest:${contestId}`
  const service = asService()

  const { data: concours } = await service
    .from('contests')
    .select('id, title, points_prize, closes_at')
    .eq('id', contestId)
    .maybeSingle()
  if (!concours) return c.json({ error: 'Concours inconnu.' }, 404)

  const { data: deja } = await service
    .from('point_ledger')
    .select('id')
    .eq('reference', reference)
    .limit(1)
  if ((deja ?? []).length > 0) {
    return c.json({ awarded: 0, alreadyClosed: true })
  }

  const { data: participations } = await service
    .from('contest_entries')
    .select('user_id, score, started_at, submitted_at')
    .eq('contest_id', contestId)

  const ecritures = closingEntries(
    contestId,
    concours.title as string,
    (concours.points_prize as number) ?? 0,
    (participations ?? []).map((p) => ({
      userId: p.user_id as string,
      score: p.score as number | null,
      startedAt: p.started_at as string,
      submittedAt: p.submitted_at as string | null,
    })),
  )

  if (ecritures.length === 0) return c.json({ awarded: 0, alreadyClosed: false })

  const { error } = await service.from('point_ledger').insert(ecritures)
  if (error) return c.json({ error: 'L’attribution n’a pas abouti. Réessayez dans un instant.' }, 500)

  return c.json({ awarded: ecritures.length, alreadyClosed: false })
})

// --- L'ecole, ses professeurs, ses eleves (22/10) ----------------------------
//
// Une seule chaine : l'ecole inscrit un professeur, qui inscrit ses eleves,
// et le groupe de discussion nait de la.
//
// Tout passe par la cle de service, pour la meme raison que les groupes :
// `institution_teachers` et `teacher_students` n'ont aucune politique
// d'ecriture. Un client qui pourrait y inserer choisirait ses propres eleves,
// et c'est de ces lignes que se deduit l'appartenance au groupe.

/** L'identifiant etablissement de l'appelant, ou null. */
async function institutionIdOf(userId: string): Promise<string | null> {
  const { data } = await asService()
    .from('institutions')
    .select('id, name')
    .eq('owner_id', userId)
    .maybeSingle()
  return (data?.id as string) ?? null
}

/**
 * Un mot de passe provisoire lisible au telephone.
 *
 * Pas de `l`, `I`, `1`, `O`, `0` : il sera dicte de vive voix ou recopie
 * depuis un ecran, souvent par quelqu'un qui tape lentement. Huit caracteres
 * tires de `crypto` — assez pour qu'on ne le devine pas, assez court pour
 * qu'on le retape sans se tromper.
 */
function motDePasseProvisoire(): string {
  const lettres = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  const octets = crypto.getRandomValues(new Uint8Array(8))
  return [...octets].map((o) => lettres[o % lettres.length]).join('')
}

const nouveauProfesseurSchema = z.object({
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  // Le numero national a neuf chiffres, la meme forme que partout ailleurs.
  phone: z.string().min(9).max(20),
  email: z.string().email().max(160).optional(),
})

/**
 * L'ecole inscrit un de ses professeurs.
 *
 * --- Pourquoi le compte est cree ici ------------------------------------
 *
 * Ailleurs dans ce produit, un compte se cree depuis le client, avec le
 * consentement de la personne. Ici la personne n'est pas la : c'est son
 * directeur qui la saisit, et elle recevra ses identifiants. Le compte doit
 * donc naitre cote serveur, avec la cle de service.
 *
 * Le mot de passe provisoire part a l'ecole **dans la reponse**, en plus du
 * courriel. Ce n'est pas une negligence : beaucoup de professeurs guineens
 * n'ont pas d'adresse courriel, et ceux qui en ont une la consultent
 * rarement. Un ecran qui dirait « identifiants envoyes » laisserait un
 * directeur devant un professeur qui ne recevra rien.
 */
/**
 * L'école a-t-elle accès au service ?
 *
 * --- Ce qui se ferme, et ce qui reste ---------------------------------
 *
 * Au bout des trente jours (ou de l'année), le **service** s'arrête. Les
 * données restent : les classes, les élèves, les groupes, les
 * conversations. Rien n'est supprimé, rien n'est à reconstruire, et tout
 * reprend au paiement suivant.
 *
 * C'est une distinction qui compte pour une école guinéenne : un retard de
 * paiement de deux semaines en début d'année est ordinaire, et perdre ses
 * classes pour cela ferait fuir le client au lieu de le faire payer.
 *
 * --- Pourquoi une seule fonction -------------------------------------
 *
 * `ecole_a_acces` vit dans la base et répond à tout le monde pareil. Chaque
 * route qui redéciderait ce que « abonné » veut dire finirait par se
 * tromper sur un cas — et le cas qui se trompe est toujours celui qui laisse
 * passer.
 */
async function ecoleAbonnee(institutionId: string): Promise<boolean> {
  const { data, error } = await asService().rpc('ecole_a_acces', {
    p_institution: institutionId,
  })

  if (error) {
    /*
     * Une panne **laisse passer**.
     *
     * Le sens du refus suit la même règle que pour les trois appareils :
     * entre laisser une école travailler une journée de trop et fermer le
     * produit à un client qui a payé, le choix n'est pas difficile. La
     * facturation, elle, est tenue par les lignes, pas par cette porte.
     */
    console.error('[abonnement] etat illisible', error.message)
    return true
  }

  return data === true
}

/** Le refus, écrit une fois : il doit dire quoi faire, pas seulement non. */
const REFUS_ABONNEMENT = {
  error:
    'L’abonnement de votre établissement est arrivé à échéance. Vos classes '
    + 'et vos élèves sont conservés : renouvelez pour reprendre.',
  motif: 'abonnement-echu',
} as const

/**
 * Le même refus, pour une école qui n'a jamais souscrit.
 *
 * « Votre abonnement est arrivé à échéance » dit à une école qu'elle a eu un
 * abonnement. Celle qui sort de ses soixante jours d'essai n'en a jamais eu,
 * et la phrase lui ferait chercher une facture qui n'existe pas. Elle doit
 * lire ce qui s'est passé : l'essai est fini, et rien n'est perdu.
 */
const REFUS_ESSAI_TERMINE = {
  error:
    `Votre essai de ${JOURS_ESSAI} jours est terminé. Vos classes et vos `
    + 'élèves sont conservés : souscrivez pour reprendre.',
  motif: 'essai-termine',
} as const

/**
 * La phrase du refus, selon que l'école a déjà souscrit ou non.
 *
 * Une lecture de plus, et seulement au moment du refus : la porte elle-même
 * reste une seule question posée à la base. Une panne retombe sur la phrase
 * d'échéance, qui est celle d'avant — elle est moins juste pour une école en
 * fin d'essai, mais elle dit la même chose à faire.
 */
async function refusDeLEcole(
  institutionId: string,
): Promise<typeof REFUS_ABONNEMENT | typeof REFUS_ESSAI_TERMINE> {
  const { data, error } = await asService().rpc('ecole_a_deja_souscrit', {
    p_institution: institutionId,
  })
  if (error) return REFUS_ABONNEMENT
  return data === true ? REFUS_ABONNEMENT : REFUS_ESSAI_TERMINE
}

/*
 * --- Les classes d'une ecole (29/10) ----------------------------------
 *
 * « Terminale A », et dedans un groupe par matiere.
 *
 * --- Pourquoi l'ecriture passe par une fonction SQL --------------------
 *
 * Poser une classe de sept matieres demande seize ecritures : la classe,
 * sept liens, le groupe de la classe, sept groupes de matiere. PostgREST
 * n'a pas de transaction, donc seize appels — et seize occasions de
 * s'arreter au milieu sur un reseau guineen.
 *
 * Ce que laisserait un import a moitie fait : une classe avec trois groupes
 * sur sept, **et personne pour savoir lesquels manquent**. Le directeur voit
 * sa classe creee ; les quatre professeurs ne voient rien apparaitre.
 *
 * `creer_classe` est une transaction : elle aboutit entiere ou ne laisse
 * rien. Et elle est rejouable — le directeur reappuiera.
 */
const classeSchema = z.object({
  nom: z.string().min(1).max(60),
  niveauId: z.string().max(64).optional(),
  // Le professeur principal (28/12, 0119), choisi à la troisième étape.
  professeurPrincipal: z.string().min(1).max(64).optional(),
  matieres: z
    .array(
      z.object({
        subjectId: z.string().min(1).max(64),
        teacherId: z.string().min(1).max(64),
      }),
    )
    .max(20),
})

/**
 * La visibilité de l'école : privée par défaut, publique sur décision.
 *
 * =========================================================================
 * Ce que la bascule change, et ce qu'elle NE change PAS
 * =========================================================================
 *
 * `PUBLIC` ouvre **une** politique : `etablissement : lecture publique`
 * (migration 0056), qui rend la fiche de l'établissement lisible par tous.
 * C'est ce qui le fait apparaître dans la section « Écoles » et dans
 * « Club de révision ».
 *
 * **Les groupes restent privés dans les deux cas, et ce n'est pas un réglage.**
 *
 * L'appartenance à un groupe se déduit d'une relation réelle —
 * `institution_class_subjects`, `institution_class_students` — par
 * `est_membre_groupe`. Aucune valeur de `visibility` n'entre dans cette
 * fonction, donc aucune bascule ne peut l'ouvrir. Il n'existe pas de chemin,
 * même par erreur de code côté client, qui ferait entrer un inconnu dans un
 * groupe de mineurs.
 *
 * Ce paragraphe est la raison d'être de la route plutôt qu'un `PATCH`
 * générique sur `institutions` : l'écran doit pouvoir dire exactement cela à
 * un directeur, et le dire de la même façon que le serveur le fait. Sans
 * cette phrase, un directeur prudent ne cochera jamais — et il aura raison de
 * ne pas cocher ce qu'on ne lui explique pas.
 */
const visibiliteSchema = z.object({
  visibility: z.enum(['PUBLIC', 'PRIVATE']),
})

app.get('/institution/visibilite', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const { data, error } = await asService()
    .from('institutions')
    .select('visibility')
    .eq('id', institutionId)
    .maybeSingle()

  if (error) {
    console.error('[ecole] visibilite illisible', error.message)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 503)
  }

  return c.json({
    visibility: (data?.visibility as string | undefined) ?? 'PRIVATE',
    // Rendu avec la valeur, et pas seulement écrit dans l'écran : les deux
    // clients afficheraient sinon deux phrases différentes pour une même
    // garantie, et c'est la garantie qui compte.
    groupesPrives: true,
  })
})

app.post('/institution/visibilite', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const corps = visibiliteSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  /*
   * Pas de porte d'abonnement sur ce réglage, contrairement aux écritures de
   * classe.
   *
   * Une école dont l'abonnement est échu doit pouvoir **se retirer** du
   * public. L'en empêcher la laisserait exposée sans pouvoir rien y faire, et
   * ce serait une rétention déguisée en bogue.
   */
  const { data, error } = await asService()
    .from('institutions')
    .update({ visibility: corps.data.visibility })
    .eq('id', institutionId)
    .select('visibility')
    .maybeSingle()

  if (error) {
    console.error('[ecole] bascule impossible', error.message)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 503)
  }

  return c.json({
    visibility: (data?.visibility as string | undefined) ?? corps.data.visibility,
    groupesPrives: true,
  })
})

app.post('/institution/classes', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const corps = classeSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  /*
   * La porte, posée sur les **écritures** seulement.
   *
   * Lire reste ouvert : une école dont l'abonnement est échu doit pouvoir
   * voir ses classes et ses élèves — c'est ce qui la convainc de
   * renouveler. Fermer la lecture lui montrerait un écran vide, qui
   * ressemble à des données perdues.
   */
  if (!(await ecoleAbonnee(institutionId))) {
    return c.json(await refusDeLEcole(institutionId), 402)
  }

  const service = asService()

  /*
   * Les professeurs sont verifies AVANT l'appel : chacun doit appartenir a
   * cette ecole, et y etre `ACTIVE`.
   *
   * Sans ce controle, une ecole poserait n'importe quel `teacherId` dans sa
   * classe et donnerait a cette personne l'acces au groupe — c'est
   * `est_membre_groupe` qui lit `institution_class_subjects`, sans
   * demander si le professeur a jamais accepte. Ce serait l'appropriation
   * fermee ce matin, revenue par la porte de derriere.
   */
  const demandes = [
    ...new Set([
      ...corps.data.matieres.map((m) => m.teacherId),
      ...(corps.data.professeurPrincipal ? [corps.data.professeurPrincipal] : []),
    ]),
  ]
  if (demandes.length > 0) {
    const { data: autorises } = await service
      .from('institution_teachers')
      .select('teacher_id')
      .eq('institution_id', institutionId)
      .eq('status', 'ACTIVE')
      .in('teacher_id', demandes)

    const connus = new Set((autorises ?? []).map((l) => String(l.teacher_id)))
    const inconnus = demandes.filter((t) => !connus.has(t))
    if (inconnus.length > 0) {
      return c.json(
        {
          error:
            'Un professeur de cette liste ne fait pas partie de '
            + 'l’établissement, ou n’a pas encore accepté l’invitation.',
        },
        409,
      )
    }
  }

  const { data, error } = await service.rpc('creer_classe', {
    p_institution: institutionId,
    p_nom: corps.data.nom,
    p_niveau: corps.data.niveauId ?? null,
    p_matieres: corps.data.matieres,
    // Le professeur principal, dans la même transaction (28/12, 0119).
    p_principal: corps.data.professeurPrincipal ?? null,
  })

  if (error) {
    console.error('[classes] creation impossible', error.message)
    return c.json({ error: 'Classe non créée.' }, 500)
  }

  // Le lien de la classe, rendu par la fonction (28/12, 0119).
  const code = (data as { code?: string } | null)?.code ?? null
  return c.json({
    ...(data as Record<string, unknown>),
    lien: code ? `${SITE_PUBLIC}/rejoindre/${code}` : null,
  })
})

/** Les classes de l'ecole, avec le compte de ce qui est facture. */
app.get('/institution/classes', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const service = asService()

  const { data, error } = await service
    .from('institution_classes')
    .select(
      'id, name, level_id, created_at, '
      + 'institution_class_subjects ( id, subject_id, teacher_id ), '
      + 'institution_class_students ( id, status ), '
      + 'class_join_requests ( id, status )',
    )
    .eq('institution_id', institutionId)
    .order('name')

  if (error) {
    console.error('[classes] lecture impossible', error.message)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 503)
  }

  const classes = (data ?? []).map((x) => {
    const ligne = x as unknown as Record<string, unknown>
    const eleves = (ligne.institution_class_students ?? []) as Record<
      string,
      unknown
    >[]
    const matieres = (ligne.institution_class_subjects ?? []) as Record<
      string,
      unknown
    >[]
    return {
      id: String(ligne.id ?? ''),
      nom: String(ligne.name ?? ''),
      niveauId: ligne.level_id ? String(ligne.level_id) : null,
      matieres: matieres.length,
      // Seuls les eleves non retires comptent : c'est ce qui est facture.
      eleves: eleves.filter((e) => e.status !== 'ENDED').length,
      // Les demandes arrivées par le lien, en attente de réponse (28/12).
      demandes: ((ligne.class_join_requests ?? []) as Record<string, unknown>[]).filter(
        (d) => d.status === 'PENDING',
      ).length,
    }
  })

  return c.json({
    classes,
    // Le total facture, calcule ici et pas a l'ecran : deux additions de la
    // meme chose finissent par differer, et celle-ci porte sur de l'argent.
    elevesFactures: classes.reduce((n, cl) => n + cl.eleves, 0),
    prixParEleveGnf: TARIF_ECOLE_PAR_ELEVE,
  })
})

/*
 * Les eleves d'une classe, colles en bloc.
 *
 * --- Une ligne fautive n'arrete pas l'import --------------------------
 *
 * Un directeur colle trente lignes, parfois cent. Tout annuler pour une
 * faute de frappe sur la ligne 57 l'obligerait a tout recommencer — et
 * c'est ainsi qu'on finit par saisir les eleves un par un.
 *
 * Les lignes refusees sont donc **rendues**, avec leur motif, pour qu'il
 * corrige celles-la seulement.
 */
const elevesSchema = z.object({
  eleves: z
    .array(
      z.object({
        nom: z.string().min(1).max(120),
        numero: z.string().min(1).max(20),
      }),
    )
    .min(1)
    .max(200),
})

/*
 * Un élève qui a déjà un compte entre dans la classe sans invitation :
 * `ajouter_eleves` le rattache par son numéro. Il ne l'apprenait qu'en
 * tombant sur le groupe de la classe (parcours du 17/12). Un échec ne
 * fait pas échouer l'import.
 */
async function prevenirLesInscrits(classeId: string, depuis: string) {
  const service = asService()
  const { data } = await service
    .from('institution_class_students')
    .select('student_user_id, institution_classes ( name, institutions ( name ) )')
    .eq('class_id', classeId)
    .eq('status', 'ACTIVE')
    .not('student_user_id', 'is', null)
    .gte('created_at', depuis)
  const lignes = (data ?? []) as unknown as Record<string, unknown>[]
  if (!lignes.length) return

  type Lie = Record<string, unknown> | Record<string, unknown>[] | null
  const classe = one(lignes[0].institution_classes as Lie)
  const ecole = one(classe?.institutions as Lie)
  await service
    .from('notifications')
    .insert(
      lignes.map((l) => ({
        id: crypto.randomUUID(),
        user_id: String(l.student_user_id),
        kind: 'MESSAGE',
        title: `Vous êtes dans la classe ${String(classe?.name ?? '')}`,
        body: `${String(ecole?.name ?? 'Votre école')} vous a inscrit. Le groupe de la classe est dans vos messages.`,
        route: '/discussions',
      })),
    )
    .then(() => undefined, () => undefined)
}

/*
 * Le SMS d'inscription (25/12). Demande du propriétaire : « ajout élèves :
 * doit envoyer un SMS à son numéro avec un lien d'inscription ».
 *
 * Seulement aux élèves qui viennent d'être ajoutés ET qui n'ont pas de
 * compte : ceux qui en ont un sont prévenus dans l'application
 * (`prevenirLesInscrits`). Un élève déjà dans la classe est refusé par
 * `ajouter_eleves` : il ne reçoit donc jamais deux SMS pour la même classe.
 * Deux cents au plus, la limite de l'import.
 *
 * Tant que Nimba n'est pas configuré, rien ne part : la route le dit, et
 * l'écran propose le lien par WhatsApp.
 */
async function inviterLesNouveaux(classeId: string, depuis: string): Promise<{ envoyes: number; sansSms: number }> {
  const service = asService()
  const { data } = await service
    .from('institution_class_students')
    .select('student_name, student_phone, institution_classes ( institutions ( name ) )')
    .eq('class_id', classeId)
    .eq('status', 'INVITED')
    .is('student_user_id', null)
    .not('student_phone', 'is', null)
    .gte('created_at', depuis)
    .limit(200)
  const lignes = (data ?? []) as unknown as Record<string, unknown>[]
  if (!lignes.length) return { envoyes: 0, sansSms: 0 }
  type Lie = Record<string, unknown> | Record<string, unknown>[] | null
  const ecole = String(one(one(lignes[0].institution_classes as Lie)?.institutions as Lie)?.name ?? 'Votre école')
  const env = process.env as Record<string, string | undefined>
  let envoyes = 0
  for (const l of lignes) {
    const prenom = String(l.student_name ?? '').trim().split(/\s+/)[0] || 'Bonjour'
    const resultat = await envoyerSms(
      env,
      String(l.student_phone),
      invitationDEleve({ prenom, ecole, lien: `${SITE_PUBLIC}/inscription/eleve` }),
    )
    if (resultat.envoye) envoyes += 1
    // Non configuré : inutile d'essayer les suivants.
    else if (resultat.raison === 'non-configure') break
  }
  return { envoyes, sansSms: lignes.length - envoyes }
}

app.post('/institution/classes/:id/eleves', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const corps = elevesSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  /*
   * La porte, posée sur les **écritures** seulement.
   *
   * Lire reste ouvert : une école dont l'abonnement est échu doit pouvoir
   * voir ses classes et ses élèves — c'est ce qui la convainc de
   * renouveler. Fermer la lecture lui montrerait un écran vide, qui
   * ressemble à des données perdues.
   */
  if (!(await ecoleAbonnee(institutionId))) {
    return c.json(await refusDeLEcole(institutionId), 402)
  }

  // Quelques secondes de marge : l'horloge du Worker et celle de la base.
  const depuis = new Date(Date.now() - 5000).toISOString()

  const { data, error } = await asService().rpc('ajouter_eleves', {
    p_institution: institutionId,
    p_classe: c.req.param('id'),
    p_eleves: corps.data.eleves,
    p_par: userId,
  })

  if (error) {
    console.error('[classes] eleves non ajoutes', error.message)
    return c.json({ error: 'L’ajout n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  await prevenirLesInscrits(c.req.param('id'), depuis)
  const sms = await inviterLesNouveaux(c.req.param('id'), depuis).catch(() => ({ envoyes: 0, sansSms: 0 }))

  /*
   * --- La difference est facturée tout de suite (30/10) ----------------
   *
   * Décision : une école qui dépasse le nombre d'élèves payé **n'est pas
   * arrêtée**. On lui facture la différence, au même tarif.
   *
   * C'est le bon sens du refus. Arrêter l'ajout obligerait un directeur, en
   * pleine rentrée, à choisir entre payer d'abord et inscrire sa classe —
   * et ce qu'il ferait, c'est **inscrire moins d'élèves**. Le produit
   * perdrait l'usage et l'argent.
   *
   * --- Pourquoi ici, et pas seulement au cron -------------------------
   *
   * Pour que le directeur voie le coût **au moment où il colle sa liste**,
   * pas en recevant une facture le mois suivant. Un prix découvert après
   * coup est la meilleure façon de perdre un client qui n'avait rien
   * compris de travers.
   *
   * `facturer_ecole` est rejouable : elle n'émet que la différence entre
   * les élèves actuels et ceux déjà facturés. L'appeler ici **et** au cron
   * mensuel n'émet donc rien deux fois.
   *
   * Un échec ne fait pas échouer l'import : les élèves sont entrés, et
   * c'est ce qui compte. Le cron rattrapera la ligne.
   */
  const { data: facture, error: erreurFacture } = await asService().rpc(
    'facturer_ecole',
    { p_institution: institutionId, p_prix: TARIF_ECOLE_PAR_ELEVE },
  )

  if (erreurFacture) {
    console.error('[classes] facturation differee', erreurFacture.message)
  }

  return c.json({
    ...(data as Record<string, unknown>),
    facture: facture ?? null,
    // Les SMS d'inscription partis, et ceux qui n'ont pas pu partir (25/12).
    sms,
    lienDInscription: `${SITE_PUBLIC}/inscription/eleve`,
  })
})

/*
 * --- La facturation mensuelle, par le cron (30/10) --------------------
 *
 * L'import déclenche déjà `facturer_ecole` : une école qui ajoute des
 * élèves voit la différence tout de suite.
 *
 * Ce passage-ci sert **les écoles qui n'ajoutent rien**. Sans lui, une
 * école stable serait facturée le mois de son import, puis plus jamais :
 * la facturation ne partirait que d'un geste, alors qu'elle doit partir du
 * calendrier.
 *
 * Réservé a la clé de service, comme la génération des séances : un client
 * qui pourrait le déclencher pourrait le déclencher mille fois.
 *
 * **Rejouable.** `facturer_ecole` n'émet que la différence entre les
 * élèves actuels et ceux déjà facturés pour la période. Passer deux fois
 * dans le mois n'émet donc rien la seconde fois, et une exécution manquée
 * se rattrape au passage suivant.
 */
app.post('/institution/facturation/cycle', async (c) => {
  const cle = c.req.header('X-Service-Key')
  if (!cle || cle !== process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return c.json({ error: 'Non autorisé.' }, 401)
  }

  const service = asService()

  /*
   * Seules les écoles qui ont au moins une classe. Une école inscrite qui
   * n'a jamais rien configuré ne doit rien : elle n'utilise pas le produit,
   * et lui envoyer une facture de zéro franc serait absurde.
   */
  const { data: ecoles, error } = await service
    .from('institution_classes')
    .select('institution_id')

  if (error) {
    console.error('[facturation] ecoles illisibles', error.message)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 503)
  }

  const uniques = [
    ...new Set((ecoles ?? []).map((e) => String(e.institution_id))),
  ]

  let emises = 0
  for (const institutionId of uniques) {
    const { data, error: echec } = await service.rpc('facturer_ecole', {
      p_institution: institutionId,
      p_prix: TARIF_ECOLE_PAR_ELEVE,
    })
    // Une ecole qui echoue ne doit pas arreter les autres : la boucle
    // continue, et le journal dit laquelle.
    if (echec) {
      console.error('[facturation] echec', institutionId, echec.message)
      continue
    }
    if (data) emises += 1
  }

  return c.json({ ecoles: uniques.length, lignesEmises: emises })
})

/*
 * --- Souscrire (30/10) ------------------------------------------------
 *
 * Deux formules : au mois (trente jours) ou a l'annee (trois cent
 * soixante-cinq, 5 % de remise).
 *
 * **Le montant est calcule par la base**, jamais par le client ni meme ici :
 * un prix calcule cote appelant est un prix qu'on peut choisir. La route
 * passe la formule et le tarif de reference ; `souscrire_ecole` compte les
 * eleves et fait le reste.
 *
 * ⚠ **Aucun paiement n'est encaisse ici.** La route ouvre la fenetre d'acces
 * et emet la facture ; le reglement se fait hors ligne, comme pour les
 * retraits des professeurs. Brancher Djomy demanderait d'abord un point
 * d'entree de versement, qui n'existe pas sur ce compte — voir
 * `chantiers.md`, lot 10.
 */
const souscrireSchema = z.object({
  formule: z.enum(['MOIS', 'ANNEE']),
})

app.post('/institution/abonnement', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const corps = souscrireSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const { data, error } = await asService().rpc('souscrire_ecole', {
    p_institution: institutionId,
    p_formule: corps.data.formule,
    p_prix: TARIF_ECOLE_PAR_ELEVE,
    p_jours_mois: ECOLE_PERIODES.MOIS.jours,
    p_jours_annee: ECOLE_PERIODES.ANNEE.jours,
    p_remise: ECOLE_PERIODES.ANNEE.remise,
  })

  if (error) {
    console.error('[abonnement] souscription impossible', error.message)
    return c.json({ error: 'L’abonnement n’a pas pu être pris. Réessayez dans un instant.' }, 500)
  }

  return c.json(data)
})

/**
 * L'etat de l'abonnement : jusqu'a quand, et ce que coute la suite.
 *
 * Les deux prix sont rendus **cote a cote**, calcules sur le nombre d'eleves
 * reel. Une ecole ne peut pas comparer deux formules si elle doit faire la
 * multiplication elle-meme — et c'est la comparaison qui vend l'annee.
 */
app.get('/institution/abonnement', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const service = asService()

  const { data: abos } = await service
    .from('institution_subscriptions')
    .select('id, formule, commence_le, finit_le, eleves, montant_gnf')
    .eq('institution_id', institutionId)
    .order('finit_le', { ascending: false })
    .limit(1)

  const courant = (abos ?? [])[0] as Record<string, unknown> | undefined
  const finitLe = courant ? String(courant.finit_le) : null
  const ouvert = finitLe != null && new Date(finitLe).getTime() > Date.now()

  const { count } = await service
    .from('institution_class_students')
    .select('id, institution_classes!inner ( institution_id )', {
      count: 'exact',
      head: true,
    })
    .eq('institution_classes.institution_id', institutionId)
    .neq('status', 'ENDED')

  const eleves = count ?? 0

  /*
   * L'essai, dit au dialogue (16/12). `ecole_a_acces` ouvre tout pendant
   * soixante jours après la création du compte (0077), mais cette réponse ne
   * le disait pas : le dialogue affirmait « bloqué jusqu'au paiement » à une
   * école en plein essai, qui souscrivait alors avec zéro élève.
   */
  const { data: gestionnaire } = await service
    .from('profiles')
    .select('created_at')
    .eq('id', userId)
    .maybeSingle()
  const finEssai = gestionnaire?.created_at
    ? new Date(new Date(String(gestionnaire.created_at)).getTime() + JOURS_ESSAI * 86_400_000)
    : null
  const essai = finEssai && finEssai.getTime() > Date.now()
    ? { enCours: true, finitLe: finEssai.toISOString() }
    : { enCours: false, finitLe: finEssai?.toISOString() ?? null }

  return c.json({
    ouvert,
    finitLe,
    essai,
    formule: courant ? String(courant.formule) : null,
    eleves,
    prixParEleveGnf: TARIF_ECOLE_PAR_ELEVE,
    // Les deux cote a cote, sur le nombre d'eleves reel.
    mois: {
      jours: ECOLE_PERIODES.MOIS.jours,
      montantGnf: eleves * TARIF_ECOLE_PAR_ELEVE,
    },
    annee: {
      jours: ECOLE_PERIODES.ANNEE.jours,
      remise: ECOLE_PERIODES.ANNEE.remise,
      montantGnf: Math.ceil(
        eleves * TARIF_ECOLE_PAR_ELEVE * ECOLE_PERIODES.ANNEE.mois
          * (1 - ECOLE_PERIODES.ANNEE.remise),
      ),
    },
  })
})

/**
 * Ce que l'ecole doit.
 *
 * --- Pourquoi la somme des lignes, et pas un solde -------------------
 *
 * Un solde devrait etre mis a jour par chaque ajout, chaque retrait, chaque
 * paiement. Le jour ou l'un des trois chemins oublie, c'est le solde qu'on
 * croit plutot que les mouvements — et ici ce serait une facture fausse.
 *
 * Le du se recalcule donc toujours a partir des lignes, qui sont des faits.
 * C'est la meme regle que pour les revenus d'un professeur.
 */
app.get('/institution/facturation', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const { data, error } = await asService()
    .from('institution_invoices')
    .select('id, periode, eleves, prix_unitaire, montant_gnf, motif, created_at')
    .eq('institution_id', institutionId)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('[facturation] lecture impossible', error.message)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 503)
  }

  const lignes = (data ?? []).map((x) => {
    const l = x as unknown as Record<string, unknown>
    return {
      id: String(l.id ?? ''),
      periode: String(l.periode ?? ''),
      eleves: Number(l.eleves ?? 0),
      prixUnitaireGnf: Number(l.prix_unitaire ?? 0),
      montantGnf: Number(l.montant_gnf ?? 0),
      motif: String(l.motif ?? ''),
      emiseLe: String(l.created_at ?? ''),
    }
  })

  const periode = new Date().toISOString().slice(0, 7)

  return c.json({
    lignes,
    totalGnf: lignes.reduce((n, l) => n + l.montantGnf, 0),
    // Le mois en cours, isole : c'est celui sur lequel on peut encore agir.
    moisEnCoursGnf: lignes
      .filter((l) => l.periode === periode)
      .reduce((n, l) => n + l.montantGnf, 0),
    prixParEleveGnf: TARIF_ECOLE_PAR_ELEVE,
  })
})

/*
 * --- Inviter un professeur qui a deja un compte (29/10) ---------------
 *
 * Le pendant de la decision du meme jour : l'ecole ne s'approprie plus un
 * compte existant. Il lui faut donc un moyen de **proposer**, et au
 * professeur un moyen d'**accepter**.
 *
 * --- L'ecole n'apprend RIEN -------------------------------------------
 *
 * Elle envoie un numero et recoit toujours la meme reponse, dans les trois
 * cas : compte professeur, compte d'un autre role, numero inconnu.
 *
 * Sans cette uniformite, inviter deviendrait le moyen d'interroger
 * l'annuaire qu'on vient de fermer — on tape des numeros, on lit la
 * reponse. Le professeur apparait a l'ecole le jour ou il accepte, et pas
 * avant : jusque-la, la ligne est `INVITED` et la liste du personnel ne
 * montre que les `ACTIVE`.
 *
 * C'est aussi pour cela que la reponse ne dit pas « invitation envoyee »
 * mais « si ce numero correspond a un professeur, il la verra » : la
 * premiere formule affirmerait qu'il existe.
 */
const inviterSchema = z.object({
  phone: z.string().min(9).max(20),
})

app.post('/institution/teachers/inviter', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const corps = inviterSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  /*
   * La porte, posée sur les **écritures** seulement.
   *
   * Lire reste ouvert : une école dont l'abonnement est échu doit pouvoir
   * voir ses classes et ses élèves — c'est ce qui la convainc de
   * renouveler. Fermer la lecture lui montrerait un écran vide, qui
   * ressemble à des données perdues.
   */
  if (!(await ecoleAbonnee(institutionId))) {
    return c.json(await refusDeLEcole(institutionId), 402)
  }

  const numero = numeroNational(corps.data.phone)
  if (numero.length !== 9) return c.json({ error: 'Numéro invalide.' }, 400)

  const service = asService()

  /*
   * La reponse est preparee **avant** toute lecture, et rendue telle quelle
   * a la fin quoi qu'il arrive. Ecrite ainsi, on ne peut pas introduire par
   * megarde une branche qui repondrait autre chose — c'est exactement
   * comme cela qu'un oracle reapparait : un `if (!prof) return ...` ajoute
   * six mois plus tard pour « mieux expliquer ».
   */
  const reponse = c.json({
    etat: 'proposee',
    message:
      'Si ce numéro correspond à un professeur, il verra votre invitation '
      + 'dans son application.',
  })

  const { data: profil } = await service
    .from('profiles')
    .select('id')
    .eq('phone', numero)
    .maybeSingle()
  if (!profil) return reponse

  const teacherId = await teacherIdOf(profil.id as string)
  if (!teacherId) return reponse

  // Deja dans l'ecole, ou deja invite : on ne cree pas de doublon, et on ne
  // reactive pas quelqu'un qui est parti — `ENDED` est une decision.
  const { data: lien } = await service
    .from('institution_teachers')
    .select('id, status')
    .eq('institution_id', institutionId)
    .eq('teacher_id', teacherId)
    .maybeSingle()

  if (lien && lien.status !== 'ENDED') return reponse

  if (lien) {
    await service
      .from('institution_teachers')
      .update({ status: 'INVITED' })
      .eq('id', lien.id as string)
    return reponse
  }

  await service.from('institution_teachers').insert({
    institution_id: institutionId,
    teacher_id: teacherId,
    added_by: userId,
    status: 'INVITED',
  })

  return reponse
})

/**
 * Les invitations qu'un professeur a recues.
 *
 * Il voit le nom de l'ecole : c'est ce qui lui permet de decider. L'ecole,
 * elle, ne l'a jamais vu — la dissymetrie est voulue, puisque c'est elle qui
 * a pris l'initiative.
 */
app.get('/teacher/invitations', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ invitations: [] })

  const { data, error } = await asService()
    .from('institution_teachers')
    .select('id, created_at, institutions ( id, name, city )')
    .eq('teacher_id', teacherId)
    .eq('status', 'INVITED')
    .order('created_at', { ascending: false })

  if (error) {
    console.error('[invitations] lecture impossible', error.message)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 503)
  }

  return c.json({
    invitations: (data ?? []).map((l) => {
      const ligne = l as unknown as Record<string, unknown>
      const ecole = (ligne.institutions ?? {}) as Record<string, unknown>
      return {
        id: String(ligne.id ?? ''),
        recueLe: String(ligne.created_at ?? ''),
        ecole: {
          id: String(ecole.id ?? ''),
          nom: String(ecole.name ?? ''),
          ville: String(ecole.city ?? ''),
        },
      }
    }),
  })
})

/**
 * Accepter ou refuser.
 *
 * Le refus ecrit `ENDED` et non une suppression : la ligne dit qu'une
 * proposition a eu lieu et qu'elle a ete declinee. Supprimer laisserait
 * l'ecole reinviter en boucle sans jamais savoir qu'elle insiste.
 */
const reponseInvitationSchema = z.object({
  accepte: z.boolean(),
})

app.post('/teacher/invitations/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const corps = reponseInvitationSchema.safeParse(
    await c.req.json().catch(() => ({})),
  )
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const service = asService()

  /*
   * `eq('teacher_id', teacherId)` et `eq('status', 'INVITED')` dans la
   * **mise a jour elle-meme**, et non dans une lecture prealable.
   *
   * Lire puis ecrire laisserait passer deux appels simultanes, et surtout
   * obligerait a se souvenir du controle. Ici, une invitation qui n'est pas
   * la sienne ne correspond simplement a aucune ligne.
   */
  const { data, error } = await service
    .from('institution_teachers')
    .update({ status: corps.data.accepte ? 'ACTIVE' : 'ENDED' })
    .eq('id', c.req.param('id'))
    .eq('teacher_id', teacherId)
    .eq('status', 'INVITED')
    .select('id')

  if (error) {
    console.error('[invitations] reponse impossible', error.message)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 503)
  }

  if (!data || data.length === 0) {
    return c.json({ error: 'Invitation introuvable.' }, 404)
  }

  return c.json({ etat: corps.data.accepte ? 'acceptee' : 'refusee' })
})

/**
 * Les classes ou une ecole a inscrit cet eleve, et qui attendent son accord.
 *
 * --- Ce qui manquait ---------------------------------------------------
 *
 * La reponse. `ajouter_eleves` laisse une ligne `INVITED` quand le numero n'a
 * pas encore de compte, en notant qu'elle « se rattachera le jour ou l'eleve
 * s'inscrit » — et rien ne la rattachait. La politique existe depuis 0073
 * (`classes_eleves_reponse`), aucun ecran ne l'appelait. Un eleve saisi en
 * debut d'annee restait donc « Invite » pour toujours : absent du groupe de
 * sa classe, et absent du tableau de bord de son ecole, qui est la raison
 * pour laquelle elle l'avait saisi.
 *
 * --- Pourquoi un accord, et pas un rattachement automatique -------------
 *
 * Rejoindre la classe donne a l'ecole la presence de l'eleve, et a l'eleve
 * le groupe de la classe. C'est lui qui decide, et l'ecran le lui dit.
 *
 * Le numero est celui du profil de l'appelant, lu par le serveur : le
 * demander au client laisserait reclamer la place d'un autre.
 */
async function numeroDeLEleve(userId: string): Promise<string | null> {
  const { data } = await asService()
    .from('profiles')
    .select('phone, role, suspended')
    .eq('id', userId)
    .maybeSingle()
  if (!data || data.role !== 'STUDENT' || data.suspended) return null
  return numeroNational(String(data.phone ?? '')) || null
}

app.get('/eleve/invitations', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const numero = await numeroDeLEleve(userId)
  if (!numero) return c.json({ invitations: [] })

  const { data, error } = await asService()
    .from('institution_class_students')
    .select(
      'id, created_at, '
        + 'institution_classes ( name, institutions ( id, name, city ) )',
    )
    .eq('student_phone', numero)
    .eq('status', 'INVITED')
    .is('student_user_id', null)
    .order('created_at', { ascending: false })
    .limit(20)

  if (error) {
    console.error('[eleve] invitations illisibles', error.message)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 503)
  }

  type Lie = Record<string, unknown> | Record<string, unknown>[] | null
  return c.json({
    invitations: (data ?? []).map((l) => {
      const ligne = l as unknown as Record<string, unknown>
      const classe = one(ligne.institution_classes as Lie)
      const ecole = one(classe?.institutions as Lie)
      return {
        id: String(ligne.id ?? ''),
        recueLe: String(ligne.created_at ?? ''),
        classe: String(classe?.name ?? ''),
        ecole: {
          id: String(ecole?.id ?? ''),
          nom: String(ecole?.name ?? ''),
          ville: String(ecole?.city ?? ''),
        },
      }
    }),
  })
})

app.post('/eleve/invitations/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const corps = reponseInvitationSchema.safeParse(
    await c.req.json().catch(() => ({})),
  )
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const numero = await numeroDeLEleve(userId)
  if (!numero) return c.json({ error: 'Réservé à un élève.' }, 403)

  // Les trois conditions dans la mise a jour elle-meme, comme pour un
  // professeur : une invitation qui n'est pas la sienne, ou deja prise, ne
  // correspond a aucune ligne.
  const { data, error } = await asService()
    .from('institution_class_students')
    .update(
      corps.data.accepte
        ? { status: 'ACTIVE', student_user_id: userId }
        : { status: 'ENDED' },
    )
    .eq('id', c.req.param('id'))
    .eq('student_phone', numero)
    .eq('status', 'INVITED')
    .is('student_user_id', null)
    .select('id')

  if (error) {
    console.error('[eleve] reponse impossible', error.message)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 503)
  }
  if (!data || data.length === 0) {
    return c.json({ error: 'Invitation introuvable.' }, 404)
  }
  return c.json({ etat: corps.data.accepte ? 'acceptee' : 'refusee' })
})

app.post('/institution/teachers', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) {
    return c.json({ error: 'Réservé à un établissement.' }, 403)
  }

  const corps = nouveauProfesseurSchema.safeParse(
    await c.req.json().catch(() => ({})),
  )
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)
  const { firstName, lastName, phone, email } = corps.data

  const numero = numeroNational(phone)
  if (!numero) return c.json({ error: 'Numéro invalide.' }, 400)

  const service = asService()

  /*
   * --- Un numero deja pris est SIGNALE, plus jamais attache (29/10) -----
   *
   * Ce que ce code faisait jusqu'ici : il rattachait le compte existant a
   * l'ecole. La raison etait bonne — « un professeur peut enseigner dans
   * deux ecoles » — et la consequence ne l'etait pas : une ecole pouvait
   * ajouter a son personnel quelqu'un qui n'avait rien demande, et ce
   * professeur le decouvrait en ouvrant son application.
   *
   * Decision du 29/10 : **l'ecole cree un compte neuf, ou elle ne fait
   * rien.** Rattacher un compte existant demande le consentement de son
   * titulaire, et ce consentement n'existe nulle part dans ce produit.
   *
   * --- Ce que la reponse ne dit pas -------------------------------------
   *
   * Ni le nom, ni le role, ni la date. **Uniquement que le numero est
   * pris.** La version d'avant distinguait « compte qui n'est pas
   * professeur » du cas professeur : cela revenait a donner le role de
   * n'importe qui a qui tape des numeros, et une ecole en tape des
   * dizaines par import.
   *
   * ⚠ CE QUE CETTE DECISION CASSE, et qui reste a construire : un
   * professeur **deja inscrit** devient hors d'atteinte pour les ecoles. Il
   * lui faut un chemin pour demander a rejoindre, ou accepter une demande.
   * Tant qu'il n'existe pas, une ecole dont les professeurs ont deja un
   * compte ne peut pas les inscrire. Voir `chantiers-ecoles.md` §1.
   */
  const { data: existant } = await service
    .from('profiles')
    .select('id')
    .eq('phone', numero)
    .maybeSingle()

  let teacherId: string | null = null
  let motDePasse: string | null = null

  if (existant) {
    return c.json(
      {
        error:
          'Ce numéro a déjà un compte EduQuali. Demandez à la personne de '
          + 'vous rejoindre depuis son application.',
        motif: 'numero-deja-pris',
      },
      409,
    )
  }

  {
    motDePasse = motDePasseProvisoire()
    /*
     * Toujours l'identite du NUMERO, meme quand l'ecole donne un courriel
     * (15/12). La connexion ne connait que le numero : elle cherche
     * `<numero>@telephone.eduquali.gn`. Creer le compte sous son vrai
     * courriel le rendait introuvable — un professeur qui recevait ses
     * identifiants par courriel ne pouvait jamais s'en servir.
     */
    const adresse = `${numero}@telephone.eduquali.gn`

    const { data: compte, error: erreurCompte } =
      await service.auth.admin.createUser({
        email: adresse,
        password: motDePasse,
        email_confirm: true,
        user_metadata: { first_name: firstName, last_name: lastName },
      })
    if (erreurCompte || !compte?.user) {
      console.error('[ecole] compte non cree', erreurCompte)
      return c.json({ error: 'Compte non créé.' }, 500)
    }

    const { error: erreurProfil } = await service.from('profiles').insert({
      id: compte.user.id,
      role: 'TEACHER',
      phone: numero,
      email: email ?? null,
      first_name: firstName,
      last_name: lastName,
    })
    if (erreurProfil) {
      console.error('[ecole] profil non cree', erreurProfil)
      return c.json({ error: 'Compte non créé.' }, 500)
    }

    const { data: prof, error: erreurProf } = await service
      .from('teachers')
      .insert({ user_id: compte.user.id })
      .select('id')
      .single()
    if (erreurProf || !prof) {
      console.error('[ecole] fiche professeur non creee', erreurProf)
      return c.json({ error: 'Compte non créé.' }, 500)
    }
    teacherId = prof.id as string
  }

  // Le rattachement. `23505` : il etait deja chez nous, ce qui n'est pas une
  // anomalie — le directeur a pu appuyer deux fois.
  const { error: erreurLien } = await service
    .from('institution_teachers')
    .insert({
      institution_id: institutionId,
      teacher_id: teacherId,
      added_by: userId,
    })
  if (erreurLien && erreurLien.code !== '23505') {
    console.error('[ecole] rattachement impossible', erreurLien)
    return c.json({ error: 'Le professeur n’a pas pu être ajouté. Réessayez dans un instant.' }, 500)
  }

  // Le groupe de sa classe, des maintenant : il doit exister avant le
  // premier eleve, sinon le premier ajout decide s'il nait.
  await assurerGroupe('CLASSE', teacherId, `Classe de ${firstName} ${lastName}`)

  // Le courriel, s'il y a une adresse et une cle. Son echec ne fait pas
  // echouer la creation : le professeur existe, et c'est cela qui compte.
  let courriel: 'parti' | 'non-envoye' = 'non-envoye'
  if (email && motDePasse) {
    const { data: ecole } = await service
      .from('institutions')
      .select('name')
      .eq('id', institutionId)
      .maybeSingle()
    const gabarit = gabaritIdentifiants({
      prenom: firstName,
      ecole: (ecole?.name as string) ?? 'Votre établissement',
      identifiant: numero,
      motDePasse,
    })
    const envoi = await envoyerCourriel({
      a: email,
      sujet: gabarit.sujet,
      html: gabarit.html,
      texte: gabarit.texte,
    })
    courriel = envoi.parti ? 'parti' : 'non-envoye'
  }

  return c.json({
    teacherId,
    identifiant: numero,
    // `null` quand le compte existait deja : on ne reinvente pas le mot de
    // passe de quelqu'un parce qu'une deuxieme ecole l'embauche.
    motDePasse,
    courriel,
  })
})

/** Les professeurs de l'etablissement. */
/**
 * La fiche d'une classe, et ce qu'on y retire (17/12).
 *
 * La liste des classes ne donnait que des nombres : la directrice ne voyait ni
 * qui était inscrit ou seulement invité, ni qui enseignait quelle matière, et
 * rien ne retirait un élève parti — il restait facturé.
 */
app.get('/institution/classes/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const service = asService()
  const { data: classe } = await service
    .from('institution_classes')
    .select('id, name, level_id, invitation_code, main_teacher_id, levels ( name )')
    .eq('id', c.req.param('id'))
    .eq('institution_id', institutionId)
    .maybeSingle()
  if (!classe) return c.json({ error: 'Classe introuvable.' }, 404)

  const [{ data: matieres }, { data: eleves }, seances, { data: demandes }] = await Promise.all([
    service
      .from('institution_class_subjects')
      .select('id, subject_id, teacher_id, subjects ( name ), teachers ( id, profiles!teachers_user_id_fkey ( first_name, last_name ) )')
      .eq('class_id', classe.id as string),
    service
      .from('institution_class_students')
      .select('id, student_name, student_phone, student_user_id, status, created_at')
      .eq('class_id', classe.id as string)
      .neq('status', 'ENDED')
      .order('student_name'),
    // Les séances tenues par ses élèves, 90 jours (28/12, 0119).
    service.rpc('seances_de_la_classe', { p_institution: institutionId, p_classe: classe.id as string, p_jours: 90 }),
    service
      .from('class_join_requests')
      .select('id, student_name, student_phone, message, created_at')
      .eq('class_id', classe.id as string)
      .eq('status', 'PENDING')
      .order('created_at', { ascending: false }),
  ])
  if (seances.error) console.error('[classe] seances illisibles', seances.error.message)

  const lignes = (matieres ?? []) as unknown as Record<string, unknown>[]
  const nomDuProf = (teacherId: unknown) => {
    const m = lignes.find((x) => x.teacher_id === teacherId)
    const prof = one(m?.teachers as never) as Record<string, unknown> | undefined
    const identite = one(prof?.profiles as never) as Record<string, unknown> | undefined
    return identite ? `${identite.first_name ?? ''} ${identite.last_name ?? ''}`.trim() : null
  }
  // Le professeur principal : celui de la classe, sinon le premier de ses matières.
  let principal: { id: string; nom: string } | null = null
  const idPrincipal = (classe.main_teacher_id as string | null) ?? (lignes[0]?.teacher_id as string | undefined) ?? null
  if (idPrincipal) {
    let nom = nomDuProf(idPrincipal)
    if (!nom) {
      const { data: prof } = await service
        .from('teachers')
        .select('profiles!teachers_user_id_fkey ( first_name, last_name )')
        .eq('id', idPrincipal)
        .maybeSingle()
      const identite = one(prof?.profiles as never) as Record<string, unknown> | undefined
      nom = identite ? `${identite.first_name ?? ''} ${identite.last_name ?? ''}`.trim() : null
    }
    principal = nom ? { id: idPrincipal, nom } : null
  }
  return c.json({
    id: classe.id,
    nom: classe.name,
    niveau: (one(classe.levels as never) as { name?: string } | undefined)?.name ?? null,
    niveauId: (classe.level_id as string | null) ?? null,
    lien: `${SITE_PUBLIC}/rejoindre/${classe.invitation_code as string}`,
    professeurPrincipal: principal,
    seances: seances.error ? null : (seances.data ?? []),
    demandes: (demandes ?? []).map((d) => ({
      id: d.id,
      nom: d.student_name,
      numero: d.student_phone,
      message: d.message,
      creeLe: d.created_at,
    })),
    matieres: lignes.map((m) => {
      const prof = one(m.teachers as never) as Record<string, unknown> | undefined
      const identite = one(prof?.profiles as never) as Record<string, unknown> | undefined
      return {
        id: m.id,
        subjectId: m.subject_id,
        matiere: (one(m.subjects as never) as { name?: string } | undefined)?.name ?? '',
        teacherId: m.teacher_id,
        professeur: identite
          ? `${identite.first_name ?? ''} ${identite.last_name ?? ''}`.trim()
          : '',
      }
    }),
    eleves: (eleves ?? []).map((e) => ({
      id: e.id,
      nom: e.student_name,
      numero: e.student_phone,
      inscrit: e.student_user_id != null,
      statut: e.status,
    })),
  })
})

/*
 * --- Fin d'année : le nom, le niveau, le professeur principal (28/12) -------
 *
 * « En fin d'année, il leur est facile de changer le nom, le niveau, le
 * professeur et les élèves participants. » Les élèves qui partent passent par
 * « Retirer », juste dessous : leur ligne passe à ENDED et n'est plus facturée.
 */
const classeModifieeSchema = z.object({
  nom: z.string().min(1).max(60).optional(),
  niveauId: z.string().max(64).nullable().optional(),
  professeurPrincipal: z.string().max(64).nullable().optional(),
})

app.patch('/institution/classes/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)
  const corps = classeModifieeSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)
  if (!(await ecoleAbonnee(institutionId))) return c.json(await refusDeLEcole(institutionId), 402)

  const service = asService()
  if (corps.data.professeurPrincipal) {
    const { data: prof } = await service
      .from('institution_teachers')
      .select('teacher_id')
      .eq('institution_id', institutionId)
      .eq('status', 'ACTIVE')
      .eq('teacher_id', corps.data.professeurPrincipal)
      .maybeSingle()
    if (!prof) return c.json({ error: 'Ce professeur ne fait pas partie de l’établissement.' }, 409)
  }
  const changes: Record<string, unknown> = {}
  if (corps.data.nom !== undefined) changes.name = corps.data.nom.trim()
  if (corps.data.niveauId !== undefined) changes.level_id = corps.data.niveauId || null
  if (corps.data.professeurPrincipal !== undefined) changes.main_teacher_id = corps.data.professeurPrincipal || null
  if (Object.keys(changes).length === 0) return c.json({ ok: true })

  const { data, error } = await service
    .from('institution_classes')
    .update(changes)
    .eq('id', c.req.param('id'))
    .eq('institution_id', institutionId)
    .select('id')
  if (error) {
    if (error.code === '23505') return c.json({ error: 'Une autre classe porte déjà ce nom.' }, 409)
    console.error('[classe] modification impossible', error.message)
    return c.json({ error: 'La classe n’a pas pu être modifiée. Réessayez dans un instant.' }, 503)
  }
  if (!data || data.length === 0) return c.json({ error: 'Classe introuvable.' }, 404)
  return c.json({ ok: true })
})

/*
 * --- Envoyer le lien d'une classe à des numéros (28/12) ---------------------
 *
 * L'établissement colle un ou plusieurs numéros ; chacun reçoit le lien de la
 * classe par SMS. Rien n'est ajouté à la classe : l'élève s'inscrit par le
 * lien, et l'établissement accepte sa demande. Sans SMS configuré, la route
 * le dit et l'écran propose WhatsApp.
 */
const numerosSchema = z.object({ numeros: z.array(z.string().max(20)).min(1).max(50) })

app.post('/institution/classes/:id/lien', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)
  const corps = numerosSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Ajoutez au moins un numéro.' }, 400)

  const service = asService()
  const { data: classe } = await service
    .from('institution_classes')
    .select('name, invitation_code, institutions ( name )')
    .eq('id', c.req.param('id'))
    .eq('institution_id', institutionId)
    .maybeSingle()
  if (!classe) return c.json({ error: 'Classe introuvable.' }, 404)

  const lien = `${SITE_PUBLIC}/rejoindre/${classe.invitation_code as string}`
  const ecole = String((one(classe.institutions as never) as { name?: string } | undefined)?.name ?? 'Votre école')
  const valides: string[] = []
  const refuses: string[] = []
  for (const brut of corps.data.numeros) {
    let numero = brut.replace(/\D/g, '')
    if (numero.length > 9 && numero.startsWith('224')) numero = numero.slice(-9)
    if (/^[0-9]{9}$/.test(numero)) {
      if (!valides.includes(numero)) valides.push(numero)
    } else if (brut.trim()) {
      refuses.push(brut.trim())
    }
  }
  const env = process.env as Record<string, string | undefined>
  let envoyes = 0
  for (const numero of valides) {
    const resultat = await envoyerSms(env, numero, lienDeClasse({ ecole, classe: String(classe.name ?? ''), lien }))
    if (resultat.envoye) envoyes += 1
    else if (resultat.raison === 'non-configure') break
  }
  return c.json({ lien, envoyes, sansSms: valides.length - envoyes, refuses })
})

/*
 * --- Le lien d'une classe, vu de l'élève (28/12) -----------------------------
 *
 * Ouvert à tous : la page dit quelle école et quelle classe invitent, avant
 * même de créer un compte. Rien d'autre : ni les élèves, ni les professeurs.
 */
async function classeDuLien(code: string) {
  const propre = code.trim().toUpperCase()
  if (!/^[0-9A-Z]{6,12}$/.test(propre)) return null
  const { data } = await asService()
    .from('institution_classes')
    .select('id, name, institution_id, levels ( name ), institutions ( name, city, owner_id )')
    .eq('invitation_code', propre)
    .maybeSingle()
  return data
}

app.get('/classes/rejoindre/:code', async (c) => {
  const classe = await classeDuLien(c.req.param('code'))
  if (!classe) return c.json({ error: 'Ce lien n’existe pas, ou la classe a été supprimée.' }, 404)
  const ecole = one(classe.institutions as never) as { name?: string; city?: string } | undefined
  return c.json({
    classe: {
      nom: classe.name,
      niveau: (one(classe.levels as never) as { name?: string } | undefined)?.name ?? null,
    },
    ecole: { nom: ecole?.name ?? '', ville: ecole?.city ?? '' },
  })
})

const demandeSchema = z.object({
  nom: z.string().min(1).max(120),
  message: z.string().max(300).optional(),
})

app.post('/classes/rejoindre/:code', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous pour envoyer votre demande.' }, 401)
  const corps = demandeSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Écrivez votre nom.' }, 400)

  const service = asService()
  const classe = await classeDuLien(c.req.param('code'))
  if (!classe) return c.json({ error: 'Ce lien n’existe pas, ou la classe a été supprimée.' }, 404)
  const { data: profil } = await service.from('profiles').select('role, phone').eq('id', userId).maybeSingle()
  if (profil?.role !== 'STUDENT') return c.json({ error: 'Ce lien est réservé aux élèves.' }, 403)
  const numero = typeof profil.phone === 'string' && /^[0-9]{9}$/.test(profil.phone) ? profil.phone : null

  // Déjà dans la classe : rien à demander.
  const { data: deja } = await service
    .from('institution_class_students')
    .select('id, status, student_user_id')
    .eq('class_id', classe.id as string)
    .neq('status', 'ENDED')
    .or(numero ? `student_user_id.eq.${userId},student_phone.eq.${numero}` : `student_user_id.eq.${userId}`)
  const ligne = (deja ?? [])[0]
  if (ligne?.status === 'ACTIVE') return c.json({ etat: 'deja-dans-la-classe' })
  // Invité par l'école avec ce numéro : la place l'attendait, il y entre.
  if (ligne?.status === 'INVITED') {
    await service
      .from('institution_class_students')
      .update({ status: 'ACTIVE', student_user_id: userId })
      .eq('id', ligne.id as string)
    return c.json({ etat: 'accepte' })
  }

  const { error } = await service.from('class_join_requests').insert({
    class_id: classe.id,
    student_user_id: userId,
    student_name: corps.data.nom.trim(),
    student_phone: numero,
    message: corps.data.message?.trim() || null,
  })
  if (error && error.code !== '23505') {
    console.error('[rejoindre] demande impossible', error.message)
    return c.json({ error: 'La demande n’a pas pu partir. Réessayez dans un instant.' }, 503)
  }
  if (!error) {
    // L'établissement est prévenu dans l'application.
    const proprietaire = (one(classe.institutions as never) as { owner_id?: string } | undefined)?.owner_id
    if (proprietaire) {
      await service
        .from('notifications')
        .insert({
          id: crypto.randomUUID(),
          user_id: proprietaire,
          kind: 'MESSAGE',
          title: `Nouvelle demande pour ${String(classe.name ?? 'une classe')}`,
          body: `${corps.data.nom.trim()} demande à rejoindre la classe.`,
          route: '/institution',
        })
        .then(() => undefined, () => undefined)
    }
  }
  return c.json({ etat: 'en-attente' })
})

/*
 * --- Les demandes, côté établissement (28/12) ---------------------------------
 *
 * Accepter fait entrer l'élève par `ajouter_eleves`, qui rattache son compte
 * par son numéro ; la différence d'élèves est facturée comme à l'import.
 */
app.get('/institution/demandes', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const { data, error } = await asService()
    .from('class_join_requests')
    .select('id, class_id, student_name, student_phone, message, created_at, institution_classes!inner ( name, institution_id )')
    .eq('status', 'PENDING')
    .eq('institution_classes.institution_id', institutionId)
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) {
    console.error('[demandes] lecture impossible', error.message)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 503)
  }
  return c.json({
    demandes: (data ?? []).map((d) => ({
      id: d.id,
      classeId: d.class_id,
      classe: (one(d.institution_classes as never) as { name?: string } | undefined)?.name ?? '',
      nom: d.student_name,
      numero: d.student_phone,
      message: d.message,
      creeLe: d.created_at,
    })),
  })
})

const reponseDemandeSchema = z.object({ accepte: z.boolean() })

app.post('/institution/demandes/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)
  const corps = reponseDemandeSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const service = asService()
  const { data: demande } = await service
    .from('class_join_requests')
    .select('id, class_id, student_user_id, student_name, student_phone, status, institution_classes!inner ( name, institution_id )')
    .eq('id', c.req.param('id'))
    .eq('institution_classes.institution_id', institutionId)
    .maybeSingle()
  if (!demande) return c.json({ error: 'Demande introuvable.' }, 404)
  if (demande.status !== 'PENDING') return c.json({ etat: demande.status === 'ACCEPTED' ? 'acceptee' : 'refusee' })

  if (corps.data.accepte) {
    if (!(await ecoleAbonnee(institutionId))) return c.json(await refusDeLEcole(institutionId), 402)
    const classeId = demande.class_id as string
    const numero = demande.student_phone as string | null
    // Une place qui l'attendait déjà (invité par son numéro) devient la sienne.
    const { data: invite } = numero
      ? await service
          .from('institution_class_students')
          .select('id')
          .eq('class_id', classeId)
          .eq('student_phone', numero)
          .neq('status', 'ENDED')
          .maybeSingle()
      : { data: null }
    let erreur: string | undefined
    if (invite) {
      const { error } = await service
        .from('institution_class_students')
        .update({ status: 'ACTIVE', student_user_id: demande.student_user_id })
        .eq('id', invite.id as string)
      erreur = error?.message
    } else if (numero) {
      const { error } = await service.rpc('ajouter_eleves', {
        p_institution: institutionId,
        p_classe: classeId,
        p_eleves: [{ nom: demande.student_name, numero }],
        p_par: userId,
      })
      erreur = error?.message
    } else {
      const { error } = await service.from('institution_class_students').insert({
        class_id: classeId,
        student_name: demande.student_name,
        student_user_id: demande.student_user_id,
        added_by: userId,
        status: 'ACTIVE',
      })
      erreur = error?.message
    }
    if (erreur) {
      console.error('[demandes] acceptation impossible', erreur)
      return c.json({ error: 'L’élève n’a pas pu entrer dans la classe. Réessayez dans un instant.' }, 503)
    }
    await service
      .rpc('facturer_ecole', { p_institution: institutionId, p_prix: TARIF_ECOLE_PAR_ELEVE })
      .then(() => undefined, () => undefined)
  }

  await service
    .from('class_join_requests')
    .update({ status: corps.data.accepte ? 'ACCEPTED' : 'REFUSED', decided_at: new Date().toISOString() })
    .eq('id', demande.id as string)
  const nomClasse = (one(demande.institution_classes as never) as { name?: string } | undefined)?.name ?? 'la classe'
  await service
    .from('notifications')
    .insert({
      id: crypto.randomUUID(),
      user_id: demande.student_user_id as string,
      kind: 'MESSAGE',
      title: corps.data.accepte ? `Vous êtes dans la classe ${nomClasse}` : `Demande pour ${nomClasse}`,
      body: corps.data.accepte
        ? 'Votre établissement a accepté votre demande. Le groupe de la classe est dans vos messages.'
        : 'Votre établissement n’a pas accepté votre demande. Vous pouvez le contacter.',
      route: corps.data.accepte ? '/discussions' : '/eleve',
    })
    .then(() => undefined, () => undefined)
  return c.json({ etat: corps.data.accepte ? 'acceptee' : 'refusee' })
})

/*
 * --- « Mon école », « Mon établissement » (28/12) ------------------------------
 *
 * Demande du propriétaire : « un écran qui regroupe toutes les informations
 * relatives à l'école de l'élève, ses classes, professeurs et groupes de
 * discussion ; séparer clairement le profil créé en solo du profil affilié à
 * un établissement ». Même logique pour le professeur.
 */
type LienLu = Record<string, unknown> | Record<string, unknown>[] | null | undefined
const nomDuProfil = (profil: LienLu) => {
  const p = one(profil as never) as Record<string, unknown> | undefined
  return p ? `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim() : ''
}

app.get('/eleve/mon-ecole', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const service = asService()
  const [{ data: places, error }, { data: demandes }] = await Promise.all([
    service
      .from('institution_class_students')
      .select(
        'id, institution_classes!inner ( id, name, main_teacher_id, levels ( name ), '
          + 'institutions ( id, name, city ), '
          + 'institution_class_subjects ( teacher_id, subjects ( name ), teachers ( profiles!teachers_user_id_fkey ( first_name, last_name ) ) ) )',
      )
      .eq('student_user_id', userId)
      .eq('status', 'ACTIVE'),
    service
      .from('class_join_requests')
      .select('id, created_at, institution_classes ( name, institutions ( name ) )')
      .eq('student_user_id', userId)
      .eq('status', 'PENDING')
      .order('created_at', { ascending: false }),
  ])
  if (error) {
    console.error('[mon ecole] lecture impossible', error.message)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 503)
  }

  // Les professeurs principaux qui n'enseignent pas de matière dans la classe.
  const principaux = new Set<string>()
  for (const p of (places ?? []) as unknown as Record<string, unknown>[]) {
    const k = one(p.institution_classes as never) as Record<string, unknown> | undefined
    if (k?.main_teacher_id) principaux.add(String(k.main_teacher_id))
  }
  const { data: profs } = principaux.size
    ? await service
        .from('teachers')
        .select('id, profiles!teachers_user_id_fkey ( first_name, last_name )')
        .in('id', [...principaux])
    : { data: [] as Record<string, unknown>[] }

  const ecoles = new Map<string, { id: string; nom: string; ville: string; classes: unknown[] }>()
  for (const p of (places ?? []) as unknown as Record<string, unknown>[]) {
    const k = one(p.institution_classes as never) as Record<string, unknown> | undefined
    if (!k) continue
    const ecole = one(k.institutions as never) as Record<string, unknown> | undefined
    const cle = String(ecole?.id ?? '')
    if (!ecoles.has(cle)) {
      ecoles.set(cle, { id: cle, nom: String(ecole?.name ?? ''), ville: String(ecole?.city ?? ''), classes: [] })
    }
    const matieres = ((k.institution_class_subjects ?? []) as Record<string, unknown>[]).map((m) => ({
      matiere: (one(m.subjects as never) as { name?: string } | undefined)?.name ?? '',
      professeur: nomDuProfil((one(m.teachers as never) as Record<string, unknown> | undefined)?.profiles as LienLu),
    }))
    const principal = k.main_teacher_id
      ? nomDuProfil(((profs ?? []) as unknown as Record<string, unknown>[]).find((x) => x.id === k.main_teacher_id)?.profiles as LienLu) || null
      : (matieres[0]?.professeur || null)
    ecoles.get(cle)!.classes.push({
      id: k.id,
      nom: k.name,
      niveau: (one(k.levels as never) as { name?: string } | undefined)?.name ?? null,
      professeurPrincipal: principal,
      matieres,
    })
  }

  return c.json({
    ecoles: [...ecoles.values()],
    demandes: (demandes ?? []).map((d) => {
      const k = one(d.institution_classes as never) as Record<string, unknown> | undefined
      return {
        id: d.id,
        classe: String(k?.name ?? ''),
        ecole: String((one(k?.institutions as never) as { name?: string } | undefined)?.name ?? ''),
        creeLe: d.created_at,
      }
    }),
  })
})

app.get('/teacher/mon-etablissement', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const service = asService()
  const { data: prof } = await service.from('teachers').select('id').eq('user_id', userId).maybeSingle()
  if (!prof) return c.json({ etablissements: [] })
  const teacherId = prof.id as string

  const [{ data: liens, error }, { data: matieres }, { data: principales }] = await Promise.all([
    service
      .from('institution_teachers')
      .select('status, institutions ( id, name, city )')
      .eq('teacher_id', teacherId)
      .in('status', ['ACTIVE', 'INVITED']),
    service
      .from('institution_class_subjects')
      .select('subjects ( name ), institution_classes!inner ( id, name, institution_id, levels ( name ), institution_class_students ( id, status ) )')
      .eq('teacher_id', teacherId),
    service
      .from('institution_classes')
      .select('id, name, institution_id, levels ( name ), institution_class_students ( id, status )')
      .eq('main_teacher_id', teacherId),
  ])
  if (error) {
    console.error('[mon etablissement] lecture impossible', error.message)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 503)
  }

  type Classe = { id: string; nom: string; niveau: string | null; matieres: string[]; principal: boolean; eleves: number }
  const parEcole = new Map<string, Map<string, Classe>>()
  const ajouter = (k: Record<string, unknown>, matiere: string | null, principal: boolean) => {
    const ecole = String(k.institution_id ?? '')
    if (!parEcole.has(ecole)) parEcole.set(ecole, new Map())
    const classes = parEcole.get(ecole)!
    const id = String(k.id)
    const deja = classes.get(id) ?? {
      id,
      nom: String(k.name ?? ''),
      niveau: (one(k.levels as never) as { name?: string } | undefined)?.name ?? null,
      matieres: [],
      principal: false,
      eleves: ((k.institution_class_students ?? []) as Record<string, unknown>[]).filter((e) => e.status === 'ACTIVE').length,
    }
    if (matiere && !deja.matieres.includes(matiere)) deja.matieres.push(matiere)
    if (principal) deja.principal = true
    classes.set(id, deja)
  }
  for (const m of (matieres ?? []) as unknown as Record<string, unknown>[]) {
    const k = one(m.institution_classes as never) as Record<string, unknown> | undefined
    if (k) ajouter(k, (one(m.subjects as never) as { name?: string } | undefined)?.name ?? null, false)
  }
  for (const k of (principales ?? []) as unknown as Record<string, unknown>[]) ajouter(k, null, true)

  return c.json({
    etablissements: (liens ?? []).map((l) => {
      const ecole = one(l.institutions as never) as Record<string, unknown> | undefined
      const id = String(ecole?.id ?? '')
      return {
        id,
        nom: String(ecole?.name ?? ''),
        ville: String(ecole?.city ?? ''),
        statut: l.status,
        classes: [...(parEcole.get(id)?.values() ?? [])],
      }
    }),
  })
})

app.post('/institution/classes/:id/eleves/:eleveId/retirer', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const service = asService()
  const { data: classe } = await service
    .from('institution_classes')
    .select('id')
    .eq('id', c.req.param('id'))
    .eq('institution_id', institutionId)
    .maybeSingle()
  if (!classe) return c.json({ error: 'Classe introuvable.' }, 404)

  // ENDED, pas une suppression : l'élève a été dans la classe, et la présence
  // passée reste lisible. Il quitte aussi les groupes de la classe (0056).
  const { data, error } = await service
    .from('institution_class_students')
    .update({ status: 'ENDED' })
    .eq('id', c.req.param('eleveId'))
    .eq('class_id', classe.id as string)
    .select('id')
    .maybeSingle()
  if (error) return c.json({ error: 'Le retrait n’a pas abouti. Réessayez.' }, 500)
  if (!data) return c.json({ error: 'Élève introuvable dans cette classe.' }, 404)
  return c.json({ id: data.id, statut: 'ENDED' })
})

/**
 * Retirer un professeur de l'établissement (17/12).
 *
 * Refusé tant qu'il enseigne une matière d'une classe : ses groupes de matière
 * lui restent ouverts tant qu'il en est le professeur, et le retirer de
 * l'école sans les reprendre lui laisserait l'accès aux élèves.
 */
app.post('/institution/teachers/:teacherId/retirer', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const teacherId = c.req.param('teacherId')
  const service = asService()
  const { data: enseigne } = await service
    .from('institution_class_subjects')
    .select('id, subjects ( name ), institution_classes!inner ( name, institution_id )')
    .eq('teacher_id', teacherId)
    .eq('institution_classes.institution_id', institutionId)
  const matieres = (enseigne ?? []) as unknown as Record<string, unknown>[]
  if (matieres.length > 0) {
    const liste = matieres
      .map((m) => {
        const classe = one(m.institution_classes as never) as { name?: string } | undefined
        const matiere = one(m.subjects as never) as { name?: string } | undefined
        return `${classe?.name ?? 'classe'} · ${matiere?.name ?? 'matière'}`
      })
      .join(', ')
    return c.json(
      { error: `Il enseigne encore : ${liste}. Confiez d’abord ces matières à un autre professeur.` },
      409,
    )
  }

  const { data, error } = await service
    .from('institution_teachers')
    .update({ status: 'ENDED' })
    .eq('institution_id', institutionId)
    .eq('teacher_id', teacherId)
    .eq('status', 'ACTIVE')
    .select('id')
  if (error) return c.json({ error: 'Le retrait n’a pas abouti. Réessayez.' }, 500)
  if (!data || data.length === 0) return c.json({ error: 'Ce professeur n’est pas dans votre établissement.' }, 404)
  return c.json({ teacherId, statut: 'ENDED' })
})

/**
 * Le profil de l'établissement, modifiable (17/12) : nom, type, ville,
 * description. Sous la clé de service et colonne par colonne — l'écriture
 * directe aurait aussi permis de toucher les compteurs de la vitrine.
 */
const TYPES_ETABLISSEMENT = ['SCHOOL', 'HIGH_SCHOOL', 'UNIVERSITY', 'INSTITUTE', 'TRAINING_CENTER', 'OTHER']
app.patch('/institution/profil', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const corps = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
  const champs: Record<string, unknown> = {}
  const nom = texteCourt(corps.name, 120)
  if (corps.name !== undefined) {
    if (nom.length < 2) return c.json({ error: 'Le nom de l’établissement est trop court.' }, 400)
    champs.name = nom
  }
  if (corps.type !== undefined) {
    if (!TYPES_ETABLISSEMENT.includes(String(corps.type))) {
      return c.json({ error: 'Type d’établissement inconnu.' }, 400)
    }
    champs.type = corps.type
  }
  if (corps.city !== undefined) champs.city = texteCourt(corps.city, 80) || null
  if (corps.description !== undefined) champs.description = texteCourt(corps.description, 1000) || null
  if (Object.keys(champs).length === 0) return c.json({ error: 'Rien à modifier.' }, 400)

  const { error } = await asService()
    .from('institutions')
    .update({ ...champs, updated_at: new Date().toISOString() })
    .eq('id', institutionId)
  if (error) {
    console.error('[ecole] profil', error)
    return c.json({ error: 'Le profil n’a pas pu être enregistré. Réessayez.' }, 500)
  }
  return c.json({ ok: true })
})

/* ===========================================================================
 * Le recrutement après « Retenir » (17/12) — règles dans `_lib/recrutement.ts`
 * ===========================================================================*/

/** Le salon, si l'appelant en est une partie : l'école, ou son professeur. */
async function salonDe(
  roomId: string,
  userId: string,
): Promise<
  | { ok: true; salon: Record<string, unknown>; qui: 'ECOLE' | 'PROF' }
  | { ok: false; status: 403 | 404; error: string }
> {
  const service = asService()
  const { data: salon } = await service
    .from('recruitment_rooms')
    .select('id, application_id, job_id, teacher_id, institution_id, stage, created_at, updated_at')
    .eq('id', roomId)
    .maybeSingle()
  if (!salon) return { ok: false, status: 404, error: 'Salon introuvable.' }
  const institutionId = await institutionIdOf(userId)
  if (institutionId && institutionId === salon.institution_id) {
    return { ok: true, salon, qui: 'ECOLE' }
  }
  const teacherId = await teacherIdOf(userId)
  if (teacherId && teacherId === salon.teacher_id) {
    return { ok: true, salon, qui: 'PROF' }
  }
  return { ok: false, status: 403, error: 'Ce salon n’est pas le vôtre.' }
}

async function avancerSalon(roomId: string, de: string, vers: Etape, acteur: string, note?: string) {
  const suivante = etapeApres(de, vers)
  if (suivante === de) return de
  const service = asService()
  await service
    .from('recruitment_rooms')
    .update({ stage: suivante, updated_at: new Date().toISOString() })
    .eq('id', roomId)
  await service.from('recruitment_events').insert({
    id: crypto.randomUUID(),
    room_id: roomId,
    from_stage: de,
    to_stage: suivante,
    note: note ?? null,
    actor_id: acteur,
  })
  return suivante
}

/** Prévient l'autre partie ; l'échec d'une notification n'annule rien. */
async function prevenirLAutre(
  salon: Record<string, unknown>,
  qui: 'ECOLE' | 'PROF',
  kind: string,
  titre: string,
  corps: string,
) {
  const service = asService()
  let compte: string | undefined
  if (qui === 'ECOLE') {
    const { data } = await service.from('teachers').select('user_id').eq('id', String(salon.teacher_id)).maybeSingle()
    compte = data?.user_id as string | undefined
  } else {
    const { data } = await service.from('institutions').select('owner_id').eq('id', String(salon.institution_id)).maybeSingle()
    compte = data?.owner_id as string | undefined
  }
  if (!compte) return
  await service
    .from('notifications')
    .insert({
      id: crypto.randomUUID(),
      user_id: compte,
      kind,
      title: titre,
      body: corps,
      route: `/rooms/${String(salon.id)}`,
    })
    .then(() => undefined, () => undefined)
}

/** « Contacter » un candidat retenu : ouvre le salon, ou rend celui qui existe. */
app.post('/institution/candidatures/:id/salon', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const service = asService()
  const { data: candidature } = await service
    .from('applications')
    .select('id, status, teacher_id, job:jobs!inner ( id, title, institution_id )')
    .eq('id', c.req.param('id'))
    .eq('job.institution_id', institutionId)
    .maybeSingle()
  if (!candidature) return c.json({ error: 'Candidature introuvable.' }, 404)

  const { data: existant } = await service
    .from('recruitment_rooms')
    .select('id')
    .eq('application_id', candidature.id as string)
    .limit(1)
  if ((existant ?? []).length > 0) return c.json({ id: existant![0].id })

  const job = one(candidature.job as never) as { id?: string; title?: string } | undefined
  const id = crypto.randomUUID()
  const { error } = await service.from('recruitment_rooms').insert({
    id,
    application_id: candidature.id,
    job_id: job?.id ?? null,
    teacher_id: candidature.teacher_id,
    institution_id: institutionId,
    stage: 'SHORTLISTED',
  })
  if (error) {
    console.error('[recrutement] salon', error)
    return c.json({ error: 'Le salon n’a pas pu s’ouvrir. Réessayez.' }, 500)
  }
  await service.from('applications').update({ status: 'SHORTLISTED' }).eq('id', candidature.id as string)
  await prevenirLAutre(
    { id, teacher_id: candidature.teacher_id, institution_id: institutionId },
    'ECOLE',
    'RECRUITMENT',
    'Une école veut vous rencontrer',
    `Votre candidature « ${job?.title ?? 'à une offre'} » est retenue. Le salon de recrutement est ouvert.`,
  )
  return c.json({ id }, 201)
})

/** Les salons de l'appelant, école ou professeur. */
app.get('/recrutement/salons', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const [institutionId, teacherId] = await Promise.all([institutionIdOf(userId), teacherIdOf(userId)])
  if (!institutionId && !teacherId) return c.json({ salons: [] })

  let requete = asService()
    .from('recruitment_rooms')
    .select(
      'id, application_id, stage, updated_at, jobs ( title ), institutions ( name ), '
        + 'teachers ( profiles!teachers_user_id_fkey ( first_name, last_name ) )',
    )
    .order('updated_at', { ascending: false })
    .limit(50)
  requete = institutionId
    ? requete.eq('institution_id', institutionId)
    : requete.eq('teacher_id', teacherId as string)
  const { data } = await requete
  const lignes = (data ?? []) as unknown as Record<string, unknown>[]
  return c.json({
    salons: lignes.map((l) => {
      const prof = one(l.teachers as never) as Record<string, unknown> | undefined
      const identite = one(prof?.profiles as never) as Record<string, unknown> | undefined
      return {
        id: l.id,
        // Pour qu'une candidature mène à son salon, sur le téléphone (18/12).
        candidatureId: l.application_id,
        etape: l.stage,
        misAJour: l.updated_at,
        poste: (one(l.jobs as never) as { title?: string } | undefined)?.title ?? 'Recrutement',
        avec: institutionId
          ? `${identite?.first_name ?? ''} ${identite?.last_name ?? ''}`.trim() || 'Professeur'
          : (one(l.institutions as never) as { name?: string } | undefined)?.name ?? 'Établissement',
      }
    }),
  })
})

/** Le salon : où en est le recrutement, et tout ce qui s'y est dit. */
app.get('/recrutement/salons/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const acces = await salonDe(c.req.param('id'), userId)
  if (!acces.ok) return c.json({ error: acces.error }, acces.status)
  const { salon, qui } = acces
  const roomId = String(salon.id)
  const service = asService()

  const [job, ecole, prof, messages, entretiens, propositions, contrats] = await Promise.all([
    salon.job_id
      ? service.from('jobs').select('title').eq('id', String(salon.job_id)).maybeSingle()
      : Promise.resolve({ data: null }),
    service.from('institutions').select('name').eq('id', String(salon.institution_id)).maybeSingle(),
    service
      .from('teachers')
      .select('id, headline, profiles!teachers_user_id_fkey ( first_name, last_name )')
      .eq('id', String(salon.teacher_id))
      .maybeSingle(),
    service
      .from('messages')
      .select('id, sender_id, sender_role, body, sent_at')
      .eq('room_id', roomId)
      .order('sent_at', { ascending: true })
      .limit(200),
    service.from('interviews').select('id, scheduled_at, mode, status, location, meeting_link, comment').eq('room_id', roomId).order('scheduled_at'),
    service.from('recruitment_offers').select('*').eq('room_id', roomId).order('created_at', { ascending: false }).limit(1),
    service.from('contracts').select('id, reference, body_text, status, teacher_signed_at, institution_signed_at, teacher_signature_path, institution_signature_path').eq('room_id', roomId).order('created_at', { ascending: false }).limit(1),
  ])

  const visibles = coordonneesVisibles(String(salon.stage))
  const identite = one((prof.data as Record<string, unknown> | null)?.profiles as never) as Record<string, unknown> | undefined
  const proposition = (propositions.data ?? [])[0] as Record<string, unknown> | undefined
  const contrat = (contrats.data ?? [])[0] as Record<string, unknown> | undefined
  return c.json({
    id: roomId,
    qui,
    etape: salon.stage,
    poste: (job.data as { title?: string } | null)?.title ?? 'Recrutement',
    ecole: (ecole.data as { name?: string } | null)?.name ?? 'Établissement',
    professeur: identite ? `${identite.first_name ?? ''} ${identite.last_name ?? ''}`.trim() : 'Professeur',
    teacherId: salon.teacher_id,
    messages: (messages.data ?? []).map((m) => ({
      id: m.id,
      deMoi: m.sender_id === userId,
      role: m.sender_role,
      texte: visibles ? String(m.body) : masquerCoordonnees(String(m.body)).texte,
      envoyeLe: m.sent_at,
    })),
    entretiens: (entretiens.data ?? []).map((e) => ({
      id: e.id,
      le: e.scheduled_at,
      mode: e.mode,
      statut: e.status,
      lieu: e.location,
      lien: e.meeting_link,
      commentaire: e.comment,
    })),
    proposition: proposition
      ? {
          id: proposition.id,
          poste: proposition.position,
          typeContrat: proposition.contract_type,
          salaireMensuel: proposition.monthly_salary,
          debut: proposition.start_date,
          dureeMois: proposition.duration_months,
          essaiJours: proposition.trial_period_days,
          horaires: proposition.schedule,
          statut: proposition.status,
          demande: proposition.change_request,
        }
      : null,
    contrat: contrat
      ? {
          id: contrat.id,
          reference: contrat.reference,
          texte: contrat.body_text,
          statut: contrat.status,
          signeParLeProfesseur: contrat.teacher_signed_at,
          signeParLEcole: contrat.institution_signed_at,
          signataireProfesseur: String(contrat.teacher_signature_path ?? '').replace(/^nom:/, '') || null,
          signataireEcole: String(contrat.institution_signature_path ?? '').replace(/^nom:/, '') || null,
        }
      : null,
  })
})

app.post('/recrutement/salons/:id/messages', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const acces = await salonDe(c.req.param('id'), userId)
  if (!acces.ok) return c.json({ error: acces.error }, acces.status)
  const corps = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
  const texte = texteCourt(corps.body, 4000)
  if (!texte) return c.json({ error: 'Écrivez un message.' }, 400)

  // Le texte d'origine est gardé ; le masquage est une couche d'affichage,
  // levée à la signature du contrat. `masked` dit qu'il y avait à cacher.
  const masque = !coordonneesVisibles(String(acces.salon.stage)) && masquerCoordonnees(texte).masque
  const id = crypto.randomUUID()
  const { error } = await asService().from('messages').insert({
    id,
    room_id: acces.salon.id,
    sender_id: userId,
    sender_role: acces.qui === 'ECOLE' ? 'INSTITUTION' : 'TEACHER',
    body: texte,
    masked: masque,
  })
  if (error) return c.json({ error: 'Le message n’est pas parti. Réessayez.' }, 500)
  await prevenirLAutre(acces.salon, acces.qui, 'MESSAGE', 'Nouveau message de recrutement', texte.slice(0, 80))
  return c.json({ id, masque }, 201)
})

app.post('/recrutement/salons/:id/entretiens', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const acces = await salonDe(c.req.param('id'), userId)
  if (!acces.ok) return c.json({ error: acces.error }, acces.status)
  if (acces.qui !== 'ECOLE') return c.json({ error: 'L’école propose l’entretien.' }, 403)
  const corps = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
  const le = typeof corps.scheduledAt === 'string' ? Date.parse(corps.scheduledAt) : NaN
  if (!Number.isFinite(le) || le < Date.now()) return c.json({ error: 'Choisissez une date à venir.' }, 400)
  const mode = corps.mode === 'ONLINE' ? 'ONLINE' : 'ON_SITE'
  const { error } = await asService().from('interviews').insert({
    id: crypto.randomUUID(),
    room_id: acces.salon.id,
    scheduled_at: new Date(le).toISOString(),
    mode,
    status: 'PROPOSED',
    location: texteCourt(corps.location, 200) || null,
    meeting_link: texteCourt(corps.meetingLink, 300) || null,
    comment: texteCourt(corps.comment, 500) || null,
  })
  if (error) return c.json({ error: 'L’entretien n’a pas pu être proposé. Réessayez.' }, 500)
  await avancerSalon(String(acces.salon.id), String(acces.salon.stage), 'INTERVIEW', userId)
  await prevenirLAutre(acces.salon, 'ECOLE', 'INTERVIEW', 'Un entretien vous est proposé',
    new Date(le).toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Africa/Conakry' }))
  return c.json({ ok: true }, 201)
})

app.post('/recrutement/entretiens/:id/reponse', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const service = asService()
  const { data: entretien } = await service.from('interviews').select('id, room_id, status').eq('id', c.req.param('id')).maybeSingle()
  if (!entretien) return c.json({ error: 'Entretien introuvable.' }, 404)
  const acces = await salonDe(String(entretien.room_id), userId)
  if (!acces.ok) return c.json({ error: acces.error }, acces.status)
  if (acces.qui !== 'PROF') return c.json({ error: 'Le professeur répond à l’entretien.' }, 403)
  const corps = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
  const statut = corps.accepter === true ? 'ACCEPTED' : 'DECLINED'
  await service.from('interviews').update({ status: statut, updated_at: new Date().toISOString() }).eq('id', entretien.id as string)
  await prevenirLAutre(acces.salon, 'PROF', 'INTERVIEW',
    statut === 'ACCEPTED' ? 'Entretien accepté' : 'Entretien décliné', 'Le professeur a répondu à votre proposition d’entretien.')
  return c.json({ statut })
})

app.post('/recrutement/salons/:id/proposition', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const acces = await salonDe(c.req.param('id'), userId)
  if (!acces.ok) return c.json({ error: acces.error }, acces.status)
  if (acces.qui !== 'ECOLE') return c.json({ error: 'L’école fait la proposition.' }, 403)
  const corps = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
  const poste = texteCourt(corps.position, 120)
  const type = ['PERMANENT', 'FIXED_TERM', 'HOURLY'].includes(String(corps.contractType)) ? String(corps.contractType) : ''
  const salaire = Number(corps.monthlySalary)
  const debut = typeof corps.startDate === 'string' ? Date.parse(corps.startDate) : NaN
  if (!poste || !type || !Number.isInteger(salaire) || salaire <= 0 || !Number.isFinite(debut)) {
    return c.json({ error: 'Il faut le poste, le type de contrat, le salaire mensuel et la date de début.' }, 400)
  }
  const duree = Number(corps.durationMonths)
  const essai = Number(corps.trialPeriodDays)
  const { data, error } = await asService().from('recruitment_offers').insert({
    id: crypto.randomUUID(),
    room_id: acces.salon.id,
    position: poste,
    contract_type: type,
    monthly_salary: salaire,
    start_date: new Date(debut).toISOString(),
    duration_months: Number.isInteger(duree) && duree > 0 ? duree : null,
    trial_period_days: Number.isInteger(essai) && essai >= 0 ? essai : null,
    schedule: texteCourt(corps.schedule, 200) || null,
    status: 'SENT',
    sent_at: new Date().toISOString(),
  }).select('id').single()
  if (error || !data) return c.json({ error: 'La proposition n’a pas pu partir. Réessayez.' }, 500)
  await avancerSalon(String(acces.salon.id), String(acces.salon.stage), 'OFFER_SENT', userId)
  await prevenirLAutre(acces.salon, 'ECOLE', 'OFFER', 'Une proposition d’embauche',
    `${poste} · ${salaire.toLocaleString('fr-FR')} GNF par mois.`)
  return c.json({ id: data.id }, 201)
})

app.post('/recrutement/propositions/:id/reponse', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const service = asService()
  const { data: offre } = await service.from('recruitment_offers').select('id, room_id, status').eq('id', c.req.param('id')).maybeSingle()
  if (!offre) return c.json({ error: 'Proposition introuvable.' }, 404)
  const acces = await salonDe(String(offre.room_id), userId)
  if (!acces.ok) return c.json({ error: acces.error }, acces.status)
  if (acces.qui !== 'PROF') return c.json({ error: 'Le professeur répond à la proposition.' }, 403)
  if (offre.status !== 'SENT') return c.json({ error: 'Cette proposition a déjà une réponse.' }, 409)
  const corps = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
  const reponse = ['ACCEPTED', 'CHANGES_REQUESTED', 'DECLINED'].includes(String(corps.reponse)) ? String(corps.reponse) : ''
  if (!reponse) return c.json({ error: 'Acceptez, demandez une modification, ou déclinez.' }, 400)
  await service.from('recruitment_offers').update({
    status: reponse,
    change_request: reponse === 'CHANGES_REQUESTED' ? texteCourt(corps.note, 500) || null : null,
    responded_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq('id', offre.id as string)
  if (reponse === 'ACCEPTED') {
    await avancerSalon(String(acces.salon.id), String(acces.salon.stage), 'OFFER_ACCEPTED', userId)
  }
  await prevenirLAutre(acces.salon, 'PROF', 'OFFER',
    reponse === 'ACCEPTED' ? 'Proposition acceptée' : reponse === 'DECLINED' ? 'Proposition déclinée' : 'Modification demandée',
    'Le professeur a répondu à votre proposition.')
  return c.json({ statut: reponse })
})

app.post('/recrutement/salons/:id/contrat', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const acces = await salonDe(c.req.param('id'), userId)
  if (!acces.ok) return c.json({ error: acces.error }, acces.status)
  if (acces.qui !== 'ECOLE') return c.json({ error: 'L’école prépare le contrat.' }, 403)
  const service = asService()
  const { data: offres } = await service.from('recruitment_offers').select('*').eq('room_id', String(acces.salon.id)).eq('status', 'ACCEPTED').order('created_at', { ascending: false }).limit(1)
  const offre = (offres ?? [])[0] as Record<string, unknown> | undefined
  if (!offre) return c.json({ error: 'Il faut d’abord une proposition acceptée.' }, 409)
  const { data: deja } = await service.from('contracts').select('id').eq('offer_id', String(offre.id)).limit(1)
  if ((deja ?? []).length > 0) return c.json({ id: deja![0].id })

  const [{ data: ecole }, { data: prof }] = await Promise.all([
    service.from('institutions').select('name').eq('id', String(acces.salon.institution_id)).maybeSingle(),
    service.from('teachers').select('profiles!teachers_user_id_fkey ( first_name, last_name )').eq('id', String(acces.salon.teacher_id)).maybeSingle(),
  ])
  const identite = one((prof as Record<string, unknown> | null)?.profiles as never) as Record<string, unknown> | undefined
  const jour = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const reference = `EQ-${jour}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`
  const id = crypto.randomUUID()
  const { error } = await service.from('contracts').insert({
    id,
    room_id: acces.salon.id,
    offer_id: offre.id,
    reference,
    body_text: texteDuContrat({
      reference,
      ecole: String(ecole?.name ?? 'L’établissement'),
      professeur: `${identite?.first_name ?? ''} ${identite?.last_name ?? ''}`.trim() || 'Le professeur',
      poste: String(offre.position),
      typeContrat: String(offre.contract_type),
      salaireMensuel: Number(offre.monthly_salary),
      debut: String(offre.start_date),
      dureeMois: offre.duration_months as number | null,
      essaiJours: offre.trial_period_days as number | null,
      horaires: offre.schedule as string | null,
    }),
    status: 'PENDING_SIGNATURES',
  })
  if (error) return c.json({ error: 'Le contrat n’a pas pu être préparé. Réessayez.' }, 500)
  await prevenirLAutre(acces.salon, 'ECOLE', 'CONTRACT', 'Votre contrat est prêt', `Contrat ${reference} : lisez-le et signez-le.`)
  return c.json({ id, reference }, 201)
})

/**
 * Signer : le nom complet tapé, horodaté (17/12). Le téléphone dessine une
 * signature ; le site prend le nom. Chacun signe une fois.
 */
app.post('/recrutement/contrats/:id/signer', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const service = asService()
  const { data: contrat } = await service.from('contracts').select('id, room_id, status, teacher_signed_at, institution_signed_at').eq('id', c.req.param('id')).maybeSingle()
  if (!contrat) return c.json({ error: 'Contrat introuvable.' }, 404)
  const acces = await salonDe(String(contrat.room_id), userId)
  if (!acces.ok) return c.json({ error: acces.error }, acces.status)
  const corps = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
  const nom = texteCourt(corps.nomComplet, 120)
  if (nom.length < 3) return c.json({ error: 'Écrivez votre nom complet pour signer.' }, 400)

  const maintenant = new Date().toISOString()
  const ecole = acces.qui === 'ECOLE'
  if ((ecole ? contrat.institution_signed_at : contrat.teacher_signed_at) != null) {
    return c.json({ error: 'Vous avez déjà signé ce contrat.' }, 409)
  }
  const signeParLesDeux = ecole ? contrat.teacher_signed_at != null : contrat.institution_signed_at != null
  await service.from('contracts').update({
    ...(ecole
      ? { institution_signed_at: maintenant, institution_signature_path: `nom:${nom}` }
      : { teacher_signed_at: maintenant, teacher_signature_path: `nom:${nom}` }),
    status: signeParLesDeux ? 'SIGNED' : 'PENDING_SIGNATURES',
    updated_at: maintenant,
  }).eq('id', contrat.id as string)
  if (signeParLesDeux) {
    await avancerSalon(String(acces.salon.id), String(acces.salon.stage), 'CONTRACT_SIGNED', userId)
  }
  await prevenirLAutre(acces.salon, acces.qui, 'CONTRACT',
    signeParLesDeux ? 'Contrat signé par les deux parties' : 'Contrat signé, à votre tour',
    signeParLesDeux ? 'Le contrat est complet.' : 'L’autre partie a signé. Il reste votre signature.')
  return c.json({ statut: signeParLesDeux ? 'SIGNED' : 'PENDING_SIGNATURES' })
})

/** Confirmer l'embauche : contrat signé par les deux, puis l'école l'enregistre. */
app.post('/recrutement/salons/:id/embauche', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const acces = await salonDe(c.req.param('id'), userId)
  if (!acces.ok) return c.json({ error: acces.error }, acces.status)
  if (acces.qui !== 'ECOLE') return c.json({ error: 'L’école confirme l’embauche.' }, 403)
  const service = asService()
  const { data: contrats } = await service.from('contracts').select('id, status, offer_id').eq('room_id', String(acces.salon.id)).order('created_at', { ascending: false }).limit(1)
  const contrat = (contrats ?? [])[0] as Record<string, unknown> | undefined
  if (!contrat || contrat.status !== 'SIGNED') {
    return c.json({ error: 'Le contrat doit être signé par les deux parties.' }, 409)
  }
  const { data: deja } = await service.from('recruitments').select('id').eq('room_id', String(acces.salon.id)).limit(1)
  if ((deja ?? []).length > 0) return c.json({ id: deja![0].id })
  const { data: offre } = await service.from('recruitment_offers').select('monthly_salary, start_date, trial_period_days').eq('id', String(contrat.offer_id)).maybeSingle()
  const id = crypto.randomUUID()
  const salaire = Number(offre?.monthly_salary ?? 0)
  const { error } = await service.from('recruitments').insert({
    id,
    room_id: acces.salon.id,
    teacher_id: acces.salon.teacher_id,
    institution_id: acces.salon.institution_id,
    contract_id: contrat.id,
    start_date: offre?.start_date ?? new Date().toISOString(),
    monthly_salary: salaire,
    trial_period_days: offre?.trial_period_days ?? null,
    success_fee_amount: fraisDeReussite(salaire),
  })
  if (error) return c.json({ error: 'L’embauche n’a pas pu être enregistrée. Réessayez.' }, 500)
  // Embauché, il rejoint l'établissement (s'il n'y était pas déjà).
  const { data: lien } = await service.from('institution_teachers').select('id, status').eq('institution_id', String(acces.salon.institution_id)).eq('teacher_id', String(acces.salon.teacher_id)).maybeSingle()
  if (!lien) {
    await service.from('institution_teachers').insert({ institution_id: acces.salon.institution_id, teacher_id: acces.salon.teacher_id, status: 'ACTIVE' }).then(() => undefined, () => undefined)
  } else if (lien.status !== 'ACTIVE') {
    await service.from('institution_teachers').update({ status: 'ACTIVE' }).eq('id', lien.id as string)
  }
  await avancerSalon(String(acces.salon.id), String(acces.salon.stage), 'HIRED', userId)
  await prevenirLAutre(acces.salon, 'ECOLE', 'RECRUITMENT', 'Embauche confirmée', 'Bienvenue dans l’établissement.')
  return c.json({ id }, 201)
})

app.get('/institution/teachers', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  /*
   * Sous la clé de service, une fois l'école connue (16/12).
   *
   * La lecture passait par le jeton de l'école, et `profiles` n'est lisible
   * que par son titulaire : les noms revenaient vides, et « Nouvelle classe »
   * proposait des professeurs sans nom. Le filtre sur l'établissement remplace
   * la règle de ligne qu'on contourne.
   */
  const { data: ecole } = await asService()
    .from('institutions')
    .select('id')
    .eq('owner_id', userId)
    .maybeSingle()
  if (!ecole) return c.json({ error: 'Réservé aux établissements.' }, 403)

  const { data, error } = await asService()
    .from('institution_teachers')
    .select(
      'id, created_at, status, teachers ( id, headline, profiles!teachers_user_id_fkey ( first_name, last_name, phone ) )',
    )
    .eq('institution_id', ecole.id as string)
    .eq('status', 'ACTIVE')
    .order('created_at', { ascending: false })

  if (error) {
    console.error('[ecole] lecture impossible', error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }

  const lignes = (data ?? []) as unknown as Record<string, unknown>[]
  return c.json({
    teachers: lignes.map((ligne) => {
      const prof = ligne.teachers as Record<string, unknown> | null
      const profil = prof?.profiles as Record<string, unknown> | null
      return {
        id: prof?.id ?? null,
        firstName: profil?.first_name ?? '',
        lastName: profil?.last_name ?? '',
        phone: profil?.phone ?? '',
        headline: prof?.headline ?? null,
        since: ligne.created_at,
      }
    }),
  })
})

const nouvelEleveSchema = z.object({
  name: z.string().min(1).max(120),
  phone: z.string().min(9).max(20),
})

/**
 * Ajoute un eleve a la classe d'un professeur.
 *
 * Deux appelants, et c'est voulu : le professeur lui-meme, et l'ecole qui
 * l'emploie. `added_by` garde lequel — la difference compte le jour ou l'on
 * se demande qui a mis cet enfant dans cette classe.
 *
 * L'eleve n'a souvent pas encore de compte : on garde son nom et son numero,
 * et la ligne passe a `ACTIVE` le jour ou quelqu'un s'inscrit avec ce
 * numero. C'est l'etat `INVITED`, et c'est le cas courant en Guinee.
 */
app.post('/teachers/:id/students', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = c.req.param('id')
  const service = asService()

  // Le professeur lui-meme, ou l'ecole qui l'emploie. Rien d'autre : la
  // porte d'une liste d'enfants.
  const sien = (await teacherIdOf(userId)) === teacherId
  let autorise = sien
  if (!autorise) {
    const institutionId = await institutionIdOf(userId)
    if (institutionId) {
      const { data } = await service
        .from('institution_teachers')
        .select('id')
        .eq('institution_id', institutionId)
        .eq('teacher_id', teacherId)
        .eq('status', 'ACTIVE')
        .maybeSingle()
      autorise = data != null
    }
  }
  if (!autorise) return c.json({ error: 'Classe inaccessible.' }, 403)

  const corps = nouvelEleveSchema.safeParse(
    await c.req.json().catch(() => ({})),
  )
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const numero = numeroNational(corps.data.phone)
  if (!numero) return c.json({ error: 'Numéro invalide.' }, 400)

  // Le compte existe peut-etre deja : on le rattache tout de suite plutot
  // que d'attendre qu'il s'inscrive.
  const { data: profil } = await service
    .from('profiles')
    .select('id')
    .eq('phone', numero)
    .maybeSingle()

  const { data: ligne, error } = await service
    .from('teacher_students')
    .insert({
      teacher_id: teacherId,
      student_name: corps.data.name.trim(),
      student_phone: numero,
      student_user_id: profil?.id ?? null,
      added_by: userId,
      status: profil ? 'ACTIVE' : 'INVITED',
    })
    .select('id, status')
    .single()

  if (error) {
    // `23505` : il est deja dans cette classe. Le dire plutot que de rendre
    // 500 — le professeur a appuye deux fois, ce n'est pas une panne.
    if (error.code === '23505') {
      return c.json({ error: 'Cet élève est déjà dans votre classe.' }, 409)
    }
    console.error('[classe] eleve non ajoute', error)
    return c.json({ error: 'Élève non ajouté.' }, 500)
  }

  // Le groupe, si personne ne l'a encore ouvert. Rejouable sans risque.
  const { data: prof } = await service
    .from('teachers')
    .select('profiles!teachers_user_id_fkey ( first_name, last_name )')
    .eq('id', teacherId)
    .maybeSingle()
  const p = (prof?.profiles ?? null) as Record<string, unknown> | null
  const nom = `${p?.first_name ?? ''} ${p?.last_name ?? ''}`.trim()
  await assurerGroupe('CLASSE', teacherId, nom ? `Classe de ${nom}` : 'Ma classe')

  return c.json({
    id: ligne.id,
    status: ligne.status,
    // Le gabarit d'invitation, rendu tel quel. Aucun operateur n'est
    // raccorde : c'est a l'ecran de proposer de l'envoyer, et a la personne
    // de choisir par quoi.
    sms: gabaritInvitationSms({
      prenom: corps.data.name.trim().split(' ')[0],
      professeur: nom || 'Votre professeur',
    }),
  })
})

/** Les eleves d'une classe. */
app.get('/teachers/:id/students', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asUser(tokenOf(c))
    .from('teacher_students')
    .select('id, student_name, student_phone, student_user_id, status, created_at')
    .eq('teacher_id', c.req.param('id'))
    .neq('status', 'ENDED')
    .order('student_name')

  if (error) {
    console.error('[classe] lecture impossible', error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }

  return c.json({
    students: (data ?? []).map((e) => ({
      id: e.id,
      name: e.student_name,
      phone: e.student_phone,
      inscrit: e.student_user_id != null,
      status: e.status,
      since: e.created_at,
    })),
  })
})

// --- Les devoirs, les notes et les exercices (26/10) ------------------------
//
// Le modele et la raison de chaque choix vivent dans la migration 0047. Le
// resume qui sert a lire ces routes :
//
//   * une note porte sur un **devoir**, parce que c'est le seul des trois
//     modeles qui porte son denominateur, donc le seul qui permette une
//     moyenne ;
//   * elle designe un **`teacher_students`**, la liste du professeur, qui
//     marche avant que l'eleve ait un compte ;
//   * `student_user_id` est « le compte par lequel cet eleve est joint » :
//     le sien pour un universitaire, celui de son parent pour un ecolier. La
//     porte de la famille est donc la meme colonne.
//
// Tout passe par `asUser` : les politiques de 0047 expriment exactement qui
// lit et qui ecrit, donc aucune de ces routes n'a besoin de la cle de
// service. Une route qui l'emploierait pourrait se tromper ; une politique
// se trompe une fois et pour tout le monde.

const devoirSchema = z.object({
  title: z.string().min(1).max(120),
  instructions: z.string().max(2000).optional(),
  subjectId: z.string().optional(),
  levelId: z.string().optional(),
  kind: z.enum(['NOTE', 'EXERCISE']).default('NOTE'),
  exerciseKind: z.enum(['MATCH_CARDS', 'MULTIPLE_CHOICE']).optional(),
  // Le contenu d'un exercice. Bouchon par demande explicite du 25/10 : la
  // forme est figee, le contenu se completera plus tard.
  content: z.record(z.string(), z.unknown()).optional(),
  maxScore: z.number().int().min(1).max(100).default(20),
  dueAt: z.string().optional(),
})

const notesSchema = z.object({
  grades: z
    .array(
      z.object({
        studentId: z.string().min(1),
        score: z.number().min(0),
        comment: z.string().max(500).optional(),
      }),
    )
    .min(1)
    .max(100),
})

/** Un devoir, mis en forme pour l'ecran. */
function ficheDuDevoir(ligne: Record<string, unknown>) {
  const matiere = ligne.subjects as { name?: string } | null
  const niveau = ligne.levels as { name?: string } | null
  return {
    id: ligne.id,
    title: ligne.title,
    instructions: ligne.instructions ?? null,
    kind: ligne.kind,
    exerciseKind: ligne.exercise_kind ?? null,
    content: ligne.content ?? {},
    maxScore: ligne.max_score,
    dueAt: ligne.due_at ?? null,
    createdAt: ligne.created_at,
    subject: matiere?.name ?? null,
    level: niveau?.name ?? null,
  }
}

/*
 * Les colonnes d'un devoir, en un endroit : trois routes les lisent, et trois
 * listes qui s'ecartent rendent trois formes de la meme fiche.
 *
 * --- Le transtypage qui suit chaque lecture, et pourquoi ---------------
 *
 * `supabase-js` analyse la chaine de `select` **au niveau du type** pour
 * deduire la forme de la ligne. Une chaine concatenee lui echappe : il rend
 * alors `GenericStringError`, et chaque acces a un champ ne compile pas.
 *
 * On concatene quand meme, pour deux raisons qui pesent plus lourd : la ligne
 * tiendrait sinon sur cent-cinquante colonnes, et `check-jointures.mjs`
 * n'accepte que les arguments faits de litteraux et de `+` — un `select`
 * construit autrement sort de la sonde qui le rejoue contre la vraie base.
 *
 * Donc : chaque lecture est suivie d'un `as unknown as`, comme ailleurs dans
 * ce fichier pour les jointures imbriquees. Le compilateur ne verifie plus la
 * forme, mais la sonde verifie que la requete resout — ce qui est la seule
 * garantie qui compte ici, puisque PostgREST resout a l'execution.
 */
const COLONNES_DEVOIR =
  'id, title, instructions, kind, exercise_kind, content, max_score, ' +
  'due_at, created_at, subjects ( name ), levels ( name )'

/**
 * Creer un devoir, ou un exercice.
 *
 * Le refus d'un `EXERCISE` sans forme est fait **ici**, bien que la base le
 * tienne aussi : la contrainte rendrait une erreur Postgres qu'aucun ecran ne
 * sait lire, et le professeur verrait « 500 » pour une case oubliee.
 */
app.post('/assignments', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const corps = devoirSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const d = corps.data
  if (d.kind === 'EXERCISE' && !d.exerciseKind) {
    return c.json({ error: 'Choisissez la forme de l’exercice.' }, 400)
  }
  if (d.kind === 'NOTE' && d.exerciseKind) {
    return c.json(
      { error: 'Un devoir ordinaire n’a pas de forme d’exercice.' },
      400,
    )
  }

  const { data: ligne, error } = await asUser(tokenOf(c))
    .from('assignments')
    .insert({
      teacher_id: teacherId,
      title: d.title.trim(),
      instructions: d.instructions?.trim() || null,
      subject_id: d.subjectId ?? null,
      level_id: d.levelId ?? null,
      kind: d.kind,
      exercise_kind: d.exerciseKind ?? null,
      content: d.content ?? {},
      max_score: d.maxScore,
      due_at: d.dueAt ?? null,
    })
    .select(COLONNES_DEVOIR)
    .single()

  if (error) {
    console.error('[devoirs] creation impossible', error)
    return c.json({ error: 'Devoir non créé.' }, 500)
  }

  return c.json(
    ficheDuDevoir(ligne as unknown as Record<string, unknown>),
    201,
  )
})

/**
 * Les devoirs du professeur appelant.
 *
 * Pas de pagination : un professeur donne quelques dizaines de devoirs par
 * an, et la politique de lecture le borne a ses propres lignes. Le jour ou
 * cette liste depasse une page, elle meritera un curseur comme `/courses`.
 */
app.get('/assignments', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ assignments: [] })

  const { data, error } = await asUser(tokenOf(c))
    .from('assignments')
    .select(COLONNES_DEVOIR)
    .eq('teacher_id', teacherId)
    .order('created_at', { ascending: false })
    .limit(200)

  if (error) {
    console.error('[devoirs] lecture impossible', error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }

  return c.json({
    assignments: (data ?? []).map((l) =>
      ficheDuDevoir(l as unknown as Record<string, unknown>),
    ),
  })
})

/**
 * Les notes d'un devoir, cote professeur.
 *
 * Rend **toute sa classe**, notee ou non : l'ecran de saisie a besoin de la
 * liste entiere, et un eleve absent de la reponse serait un eleve qu'on
 * oublie de noter sans jamais le remarquer.
 */
app.get('/assignments/:id/grades', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const db = asUser(tokenOf(c))
  const devoirId = c.req.param('id')

  const { data: devoir } = await db
    .from('assignments')
    .select('id, title, max_score, teacher_id')
    .eq('id', devoirId)
    .maybeSingle()

  if (!devoir || devoir.teacher_id !== teacherId) {
    return c.json({ error: 'Devoir introuvable.' }, 404)
  }

  const { data: listeBrute } = await db
    .from('teacher_students')
    .select('id, student_name')
    .eq('teacher_id', teacherId)
    .neq('status', 'ENDED')
    .order('student_name')

  const { data: notes } = await db
    .from('assignment_grades')
    .select('student_id, score, comment, graded_at')
    .eq('assignment_id', devoirId)

  const eleves = (listeBrute ?? []) as unknown as Record<string, unknown>[]

  const parEleve = new Map<string, Record<string, unknown>>()
  for (const note of notes ?? []) {
    parEleve.set(note.student_id as string, note as Record<string, unknown>)
  }

  return c.json({
    assignment: {
      id: devoir.id,
      title: devoir.title,
      maxScore: devoir.max_score,
    },
    grades: eleves.map((e) => {
      const note = parEleve.get(e.id as string)
      return {
        studentId: e.id,
        name: e.student_name,
        // `null` et non `0` : « pas encore note » et « a eu zero » sont deux
        // choses, et les confondre accuse un enfant.
        score: note ? Number(note.score) : null,
        comment: (note?.comment as string | null) ?? null,
        gradedAt: (note?.graded_at as string | null) ?? null,
      }
    }),
  })
})

/**
 * Poser ou corriger les notes d'un devoir, en une fois.
 *
 * `upsert` sur `(assignment_id, student_id)` : corriger une note est le geste
 * courant, pas l'exception. Un professeur relit une copie, change un 12 en
 * 14, et la route doit accepter le meme envoi deux fois.
 *
 * Le bareme est tenu par un declencheur de la base (0047), pas ici : une
 * note au-dessus de son bareme ne se voit pas dans une liste et se voit dans
 * une moyenne, ou elle est deja melangee aux autres.
 */
app.put('/assignments/:id/grades', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const corps = notesSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const db = asUser(tokenOf(c))
  const devoirId = c.req.param('id')

  const { error } = await db.from('assignment_grades').upsert(
    corps.data.grades.map((n) => ({
      assignment_id: devoirId,
      student_id: n.studentId,
      score: n.score,
      comment: n.comment?.trim() || null,
      graded_at: new Date().toISOString(),
    })),
    { onConflict: 'assignment_id,student_id' },
  )

  if (error) {
    // `42501` : la politique a refuse. Le devoir n'est pas le sien, ou
    // l'eleve a quitte sa classe. Les deux sont des situations normales.
    if (error.code === '42501') {
      return c.json(
        { error: 'Ce devoir ou cet élève n’est pas le vôtre.' },
        403,
      )
    }
    // Le declencheur du bareme leve un message en clair : on le transmet.
    if (error.message?.includes('bareme')) {
      return c.json({ error: 'Une note dépasse le barème du devoir.' }, 400)
    }
    console.error('[notes] ecriture impossible', error)
    return c.json({ error: 'Notes non enregistrées.' }, 500)
  }

  return c.json({ saved: corps.data.grades.length })
})

/**
 * La porte de la famille : les notes des eleves joints par ce compte.
 *
 * --- Pourquoi la moyenne est calculee ici ------------------------------
 *
 * En `sum(score) / sum(max_score)`, et **non** en moyenne des pourcentages.
 * La difference n'est pas academique : 18/20 et 1/5 donnent 19/25 = 76 % par
 * la somme, et 55 % par la moyenne des taux. Le second est faux, et il est
 * faux **au detriment de l'enfant**.
 *
 * Et le telephone ne peut pas la faire : il ne connait pas tous les devoirs.
 */
app.get('/students/grades', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const db = asUser(tokenOf(c))

  // Les eleves que ce compte represente. `ENDED` compris : les notes d'un
  // trimestre fini restent lisibles — une note donnee appartient a l'eleve.
  const { data: mesEleves, error: souci } = await db
    .from('teacher_students')
    .select(
      'id, student_name, teacher_id, ' +
        'teachers ( profiles!teachers_user_id_fkey ( first_name, last_name ) )',
    )
    .eq('student_user_id', userId)

  if (souci) {
    console.error('[notes] eleves illisibles', souci)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }

  const eleves = (mesEleves ?? []) as unknown as Record<string, unknown>[]
  if (eleves.length === 0) return c.json({ students: [] })

  const { data: notesBrutes, error } = await db
    .from('assignment_grades')
    .select(
      'student_id, score, comment, graded_at, ' +
        'assignments ( id, title, kind, max_score, subjects ( name ) )',
    )
    .in(
      'student_id',
      eleves.map((e) => e.id as string),
    )
    .order('graded_at', { ascending: false })

  if (error) {
    console.error('[notes] lecture impossible', error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }

  const notes = (notesBrutes ?? []) as unknown as Record<string, unknown>[]

  const parEleve = new Map<string, Record<string, unknown>[]>()
  for (const note of notes) {
    const cle = note.student_id as string
    const deja = parEleve.get(cle) ?? []
    deja.push(note as Record<string, unknown>)
    parEleve.set(cle, deja)
  }

  return c.json({
    students: eleves.map((eleve) => {
      const lie = eleve.teachers as unknown
      const prof = (Array.isArray(lie) ? lie[0] : lie) as Record<
        string,
        unknown
      > | null
      const compte = prof?.profiles as unknown
      const identite = (Array.isArray(compte) ? compte[0] : compte) as {
        first_name?: string
        last_name?: string
      } | null

      const siennes = parEleve.get(eleve.id as string) ?? []
      const chiffrees: NoteChiffree[] = []

      const notees = siennes.map((note) => {
        const d = note.assignments as unknown
        const devoir = (Array.isArray(d) ? d[0] : d) as Record<
          string,
          unknown
        > | null
        const matiere = devoir?.subjects as { name?: string } | null
        const bareme = Number(devoir?.max_score ?? 0)
        const score = Number(note.score)
        chiffrees.push({ score, maxScore: bareme })
        return {
          assignmentId: devoir?.id ?? null,
          title: devoir?.title ?? null,
          kind: devoir?.kind ?? 'NOTE',
          subject: matiere?.name ?? null,
          score,
          maxScore: bareme,
          comment: note.comment ?? null,
          gradedAt: note.graded_at,
        }
      })

      return {
        studentId: eleve.id,
        name: eleve.student_name,
        teacherName:
          [identite?.first_name, identite?.last_name].filter(Boolean).join(' ')
          || null,
        grades: notees,
        /*
         * La moyenne sur vingt, calculee par `_lib/moyenne`.
         *
         * **Le rapport des sommes**, et non la moyenne des rapports : 18/20
         * et 1/5 font 15,20 par la premiere et 11,00 par la seconde. Quatre
         * points d'ecart, au detriment de l'eleve — et les deux formules
         * rendent le meme nombre des que tous les baremes sont egaux, donc
         * l'erreur ne se voit pas sur un jeu d'essai ordinaire.
         *
         * Dans un module plutot qu'ici, pour qu'une epreuve puisse choisir le
         * cas qui les separe. `moyenne.test.ts` le fait, et verifie aussi que
         * cette route l'appelle vraiment.
         */
        average: moyenneSur20(chiffrees),
        // Le detail, pour que l'ecran puisse expliquer le chiffre plutot que
        // de demander qu'on lui fasse confiance : « 15,20 — 19 points sur 25 ».
        ...cumul(chiffrees),
      }
    }),
  })
})

// --- Le professeur et sa classe ---------------------------------------------

/** L'identifiant professeur de l'appelant, ou null. */
/**
 * Un direct ne se lance qu'avec une identité et un diplôme vérifiés (16/12).
 *
 * C'est la règle du mobile (`dossier_professeur.dart`) : une famille paie pour
 * un professeur dont on a vu la pièce. Le site la contournait, et le serveur
 * ne la vérifiait pas. Rend la phrase à afficher, ou `null` si rien ne manque.
 */
async function piecesManquantes(teacherId: string): Promise<string | null> {
  const { data } = await asService()
    .from('teachers')
    .select('identity_status, diploma_status')
    .eq('id', teacherId)
    .maybeSingle()
  const manque = [
    data?.identity_status === 'VERIFIED' ? null : 'votre identité',
    data?.diploma_status === 'VERIFIED' ? null : 'votre diplôme',
  ].filter((x): x is string => x !== null)
  if (manque.length === 0) return null
  return manque.length === 2
    ? 'Pour lancer un cours en direct, votre identité et votre diplôme doivent être vérifiés. Déposez-les depuis votre dossier.'
    : `Pour lancer un cours en direct, ${manque[0]} doit être vérifié${manque[0] === 'votre identité' ? 'e' : ''}. Déposez la pièce depuis votre dossier.`
}

async function teacherIdOf(userId: string): Promise<string | null> {
  const { data } = await asService()
    .from('teachers')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()
  return (data?.id as string) ?? null
}

/**
 * Les seances du professeur : celle en cours, et les suivantes.
 *
 * Sert le gros bouton de l'accueil. Il n'existait aucune route pour cela — le
 * cote famille avait `/live/my-sessions`, le professeur rien — et un professeur
 * ne pouvait donc atteindre sa propre salle qu'en passant par la grille
 * publique de tous les cours.
 */
app.get('/live/teacher/sessions', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ sessions: [] })

  // `?passees=1` (17/12) : la page « Mes séances » montre aussi les
  // soixante derniers jours, avec l'état de l'enregistrement. Sans lui, la
  // réponse reste celle du tableau de bord.
  const passees = c.req.query('passees') === '1'
  const service = asService()
  const { data, error } = await service
    .from('live_sessions')
    .select(
      'id, starts_at, duration_minutes, status, seats_taken, recording_status, ' +
        'live_courses!inner ( id, title, teacher_id, seats, subjects ( name ) )',
    )
    .eq('live_courses.teacher_id', teacherId)
    .neq('status', 'CANCELLED')
    // Les seances d'hier n'interessent plus le tableau ; celle d'il y a deux
    // heures peut encore attendre une rediffusion ou un retardataire.
    .gte(
      'starts_at',
      new Date(Date.now() - (passees ? 60 * 86_400_000 : 4 * 3600_000)).toISOString(),
    )
    .order('starts_at', { ascending: !passees })
    .limit(passees ? 60 : 10)

  if (error) return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)

  // Les jointures `!inner` imbriquees depassent l'inference de supabase-js, qui
  // rend alors un type d'erreur. Le fichier fait deja ce transtypage pour les
  // relations ; on l'applique a la ligne entiere.
  const seances = (data ?? []) as unknown as Record<string, unknown>[]

  return c.json({
    sessions: seances.map((seance) => {
      const lie = seance.live_courses as unknown
      const cours = (Array.isArray(lie) ? lie[0] : lie) as Record<
        string,
        unknown
      > | null
      const matiere = cours?.subjects as { name?: string } | null
      return {
        id: seance.id,
        startsAt: seance.starts_at,
        durationMinutes: seance.duration_minutes,
        status: seance.status,
        seatsTaken: seance.seats_taken,
        seats: cours?.seats ?? 0,
        title: cours?.title ?? null,
        subject: matiere?.name ?? null,
        recording: seance.recording_status ?? null,
      }
    }),
  })
})

/**
 * Annuler une séance (17/12).
 *
 * Il n'existait aucune route : la base laissait le professeur écrire le statut,
 * sans prévenir personne ni rendre les places. Ici, une séance à venir dont
 * AUCUNE place n'est payée s'annule : les places en attente sont rendues et
 * les inscrits prévenus. Une place payée demande un remboursement, qui passe
 * par l'exploitation : la route le dit au lieu d'annuler à moitié.
 */
app.post('/live/sessions/:id/cancel', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const acces = await sessionForTeacher(c.req.param('id'), userId)
  if (!acces.ok) return c.json({ error: acces.error }, acces.status)
  const seance = acces.session
  const sessionId = String(seance.id)

  if (seance.status !== 'PLANNED') {
    return c.json({ error: 'Seule une séance à venir s’annule.' }, 409)
  }
  if (new Date(String(seance.starts_at)).getTime() <= Date.now()) {
    return c.json({ error: 'Cette séance a déjà commencé.' }, 409)
  }

  const service = asService()
  const { data: places } = await service
    .from('session_enrolments')
    .select('id, status, students ( user_id )')
    .eq('session_id', sessionId)
    .neq('status', 'CANCELLED')
  const ids = (places ?? []).map((p) => p.id as string)

  if (ids.length > 0) {
    const { count: payees } = await service
      .from('course_purchases')
      .select('id', { count: 'exact', head: true })
      .in('enrolment_id', ids)
      .eq('status', 'PAID')
    if ((payees ?? 0) > 0) {
      return c.json(
        {
          error:
            `${payees} élève${(payees ?? 0) > 1 ? 's ont' : ' a'} déjà payé. Écrivez à `
            + 'contact@eduquali.com pour annuler et rembourser.',
        },
        409,
      )
    }
  }

  await service
    .from('live_sessions')
    .update({ status: 'CANCELLED', updated_at: new Date().toISOString() })
    .eq('id', sessionId)
  if (ids.length > 0) {
    await service
      .from('session_enrolments')
      .update({ status: 'CANCELLED', updated_at: new Date().toISOString() })
      .in('id', ids)
    await service
      .from('course_purchases')
      .update({ status: 'CANCELLED', updated_at: new Date().toISOString() })
      .in('enrolment_id', ids)
      .eq('status', 'PENDING')

    const cours = one(seance.live_courses as never) as { title?: string } | undefined
    const comptes = (places ?? [])
      .map((p) => (one(p.students as never) as { user_id?: string } | undefined)?.user_id)
      .filter((u): u is string => typeof u === 'string')
    if (comptes.length > 0) {
      await service
        .from('notifications')
        .insert(
          comptes.map((compte) => ({
            id: crypto.randomUUID(),
            user_id: compte,
            kind: 'LIVE_STARTING',
            title: `${cours?.title ?? 'Votre séance'} est annulée`,
            body: 'Le professeur a annulé cette séance. Aucun paiement n’a été pris.',
            route: '/direct',
          })),
        )
        .then(() => undefined, () => undefined)
    }
  }

  return c.json({ id: sessionId, status: 'CANCELLED', prevenus: ids.length })
})

/**
 * Qui est attendu, et qui est la.
 *
 * Deux listes en une : les places vendues (`session_enrolments`) et la presence
 * constatee (`attendance_detail`). Le professeur a besoin des deux ensemble —
 * « douze inscrits, sept presents » est la seule phrase qui lui dit s'il doit
 * attendre ou commencer.
 *
 * Lu avec la cle de service : les places appartiennent aux familles, et RLS les
 * cache au professeur a juste titre. Ce qui sort d'ici est donc restreint a la
 * main — un prenom d'enfant et un etat de presence, jamais un telephone ni un
 * identifiant de compte.
 */
app.get('/live/sessions/:id/roster', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const sessionId = c.req.param('id')
  const service = asService()

  // La seance est-elle bien la sienne ? Sans ce controle, un professeur lirait
  // la classe d'un autre.
  const { data: seance } = await service
    .from('live_sessions')
    .select('id, starts_at, live_courses!inner ( teacher_id )')
    .eq('id', sessionId)
    .maybeSingle()

  const lie = seance?.live_courses as unknown
  const cours = (Array.isArray(lie) ? lie[0] : lie) as Record<
    string,
    unknown
  > | null
  if (!seance || cours?.teacher_id !== teacherId) {
    return c.json({ error: 'Séance introuvable.' }, 404)
  }

  const { data: places } = await service
    .from('session_enrolments')
    .select('id, status, student_id, students ( profiles ( first_name ) )')
    .eq('session_id', sessionId)
    .eq('status', 'CONFIRMED')

  const { data: presents } = await service
    .from('attendance_detail')
    .select('enrolment_id, minutes_so_far, left_at')
    .eq('session_id', sessionId)
    .is('left_at', null)

  const enSalle = new Map<string, number>()
  for (const ligne of presents ?? []) {
    if (ligne.enrolment_id) {
      enSalle.set(
        ligne.enrolment_id as string,
        (ligne.minutes_so_far as number) ?? 0,
      )
    }
  }

  return c.json({
    expected: (places ?? []).length,
    present: enSalle.size,
    roster: (places ?? []).map((place) => {
      return {
        enrolmentId: place.id,
        // Le prenom de l'eleve, et rien d'autre : le professeur n'a pas
        // besoin du reste du compte pour faire son cours.
        name: prenomDeLEleve(place.students) ?? 'Élève',
        present: enSalle.has(place.id as string),
        minutes: enSalle.get(place.id as string) ?? 0,
      }
    }),
  })
})

/**
 * Prevenir que le cours commence.
 *
 * Une place, ou toutes. Ecrit des lignes dans `notifications`, que le
 * destinataire lit avec sa propre politique — c'est la seule table que le
 * serveur ecrit pour quelqu'un d'autre, et elle n'a volontairement aucune
 * politique d'insertion pour les clients.
 *
 * **Pas de SMS.** Chaque message coute, et un professeur qui previent quinze
 * familles deux fois par seance y passerait son benefice. La notification entre
 * dans l'application ; le jour ou le SMS existera, il sera une decision avec un
 * budget, pas un effet de bord d'un bouton.
 */
const notifySchema = z.object({
  enrolmentIds: z.array(z.string().min(1)).max(60).optional(),
  all: z.boolean().optional(),
})

app.post('/live/sessions/:id/notify', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const corps = notifySchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const sessionId = c.req.param('id')
  const service = asService()

  const { data: seance } = await service
    .from('live_sessions')
    .select(
      'id, starts_at, live_courses!inner ( teacher_id, title, subjects ( name ) )',
    )
    .eq('id', sessionId)
    .maybeSingle()

  const lie = seance?.live_courses as unknown
  const cours = (Array.isArray(lie) ? lie[0] : lie) as Record<
    string,
    unknown
  > | null
  if (!seance || cours?.teacher_id !== teacherId) {
    return c.json({ error: 'Séance introuvable.' }, 404)
  }

  let requete = service
    .from('session_enrolments')
    .select('id, students!inner ( user_id )')
    .eq('session_id', sessionId)
    .eq('status', 'CONFIRMED')

  if (!corps.data.all) {
    const choisies = corps.data.enrolmentIds ?? []
    if (choisies.length === 0) {
      return c.json({ error: 'Personne à prévenir.' }, 400)
    }
    requete = requete.in('id', choisies)
  }

  const { data: places, error } = await requete
  if (error) return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)

  const matiere = cours?.subjects as { name?: string } | null
  const titre = (cours?.title as string) ?? matiere?.name ?? 'Cours en direct'

  // Un compte peut avoir deux places sur la meme seance — deux enfants. Une
  // seule notification : deux lignes identiques dans la liste se lisent comme
  // un bogue.
  const comptes = new Set<string>()
  for (const place of places ?? []) {
    const eleve = place.students as unknown
    const ligne = (Array.isArray(eleve) ? eleve[0] : eleve) as Record<
      string,
      unknown
    > | null
    if (ligne?.user_id) comptes.add(ligne.user_id as string)
  }

  if (comptes.size === 0) return c.json({ notified: 0 })

  const maintenant = new Date().toISOString()
  const { error: erreurEcriture } = await service.from('notifications').insert(
    [...comptes].map((compte) => ({
      id: crypto.randomUUID(),
      user_id: compte,
      kind: 'LIVE_STARTING',
      title: `${titre} commence`,
      body: 'Le professeur vous attend dans la salle.',
      // Le chemin exact de l'application mobile : la notification n'existe que
      // pour ouvrir la salle, et go_router ne resout rien d'autre. Une
      // notification dont le lien ne mene nulle part est pire qu'absente — on
      // la touche, rien ne se passe, et le cours commence sans l'eleve.
      route: `/direct/${sessionId}/salle`,
      created_at: maintenant,
      updated_at: maintenant,
    })),
  )

  if (erreurEcriture) {
    console.error('[live] notification impossible', erreurEcriture)
    return c.json({ error: 'L’envoi n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  return c.json({ notified: comptes.size })
})

/**
 * Ce qui attend le professeur (lot 4, 26/12) : « À corriger » et « Élèves à
 * relancer », en tête de son accueil, en chiffres réels.
 *
 * À corriger : les retours de l'équipe (une vidéo refusée à la revue, une
 * pièce du dossier refusée, chacune avec son motif) et les questions que ses
 * élèves ratent le plus (`questions_a_revoir`, 0115). Aucun devoir ne se rend
 * dans le produit : les quiz se corrigent seuls.
 *
 * À relancer : les élèves dont la dernière séance avec lui, sur quatorze
 * jours, a été manquée, d'après la présence comptée par le serveur
 * (`eleves_a_relancer`, 0115).
 *
 * Une lecture qui échoue n'éteint pas les autres : la carte montre ce qui a
 * été lu, et le dit (`partiel`).
 */
app.get('/prof/a-faire', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const service = asService()
  const [videos, pieces, questions, eleves] = await Promise.all([
    service
      .from('video_courses')
      .select('id, title, revue_motif')
      .eq('teacher_id', teacherId)
      .not('revue_motif', 'is', null)
      .neq('status', 'PUBLISHED')
      .order('updated_at', { ascending: false })
      .limit(5),
    service
      .from('teacher_documents')
      .select('id, type, motif_refus')
      .eq('teacher_id', teacherId)
      .eq('status', 'REJECTED')
      .limit(5),
    service.rpc('questions_a_revoir', { p_user: userId }),
    service.rpc('eleves_a_relancer', { p_user: userId }),
  ])
  for (const [nom, lecture] of [['videos', videos], ['pieces', pieces], ['questions', questions], ['eleves', eleves]] as const) {
    if (lecture.error) console.error(`[a-faire] ${nom} illisible`, lecture.error.message)
  }

  return c.json({
    aCorriger: {
      videos: (videos.data ?? []).map((v) => ({ id: v.id as string, titre: v.title as string, motif: (v.revue_motif as string | null) ?? null })),
      pieces: (pieces.data ?? []).map((p) => ({ id: p.id as string, type: p.type as string, motif: (p.motif_refus as string | null) ?? null })),
      questions: Array.isArray(questions.data) ? questions.data : [],
    },
    aRelancer: Array.isArray(eleves.data) ? eleves.data : [],
    partiel: Boolean(videos.error || pieces.error || questions.error || eleves.error),
  })
})

/**
 * Les minutes suivies par les élèves d'un professeur (27/12) : le total, par
 * cours et par séance tenue (`minutes_du_professeur`, 0116). Obligatoire,
 * dit le propriétaire : le professeur voit ce que ses élèves ont suivi, cours
 * par cours, et non plus seulement « en salle depuis 12 min » pendant le
 * direct. Une des trois périodes de l'école (7, 30, 90 jours).
 */
app.get('/prof/minutes', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const { data, error } = await asService().rpc('minutes_du_professeur', {
    p_user: userId,
    p_jours: fenetreDe(c.req.query('jours')),
  })
  if (error || !data) {
    console.error('[minutes] professeur illisible', error?.message)
    return c.json({ error: 'Les minutes sont indisponibles. Réessayez dans un instant.' }, 503)
  }
  return c.json(data)
})

/**
 * Relancer un élève (lot 4, 26/12) : une notification, rien d'autre.
 *
 * Seulement les élèves que `eleves_a_relancer` rend pour ce professeur : la
 * route ne prévient pas n'importe quel compte dont on connaîtrait
 * l'identifiant. Une relance par jour, par professeur et par élève :
 * l'identifiant se déduit (comme les relances automatiques), et la base
 * ignore le doublon.
 *
 * **Pas de SMS**, pour la même raison que `/live/sessions/:id/notify` : un
 * message coûte, et le professeur qui relance quinze élèves y laisserait
 * son bénéfice.
 *
 * Le texte ne reproche rien : il dit qui attend l'élève, et comment
 * rattraper la séance manquée.
 */
const relancerSchema = z.object({
  studentIds: z.array(z.string().min(1)).min(1).max(20),
})

app.post('/prof/relancer', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const corps = relancerSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const service = asService()
  const { data: liste, error } = await service.rpc('eleves_a_relancer', { p_user: userId })
  if (error) {
    console.error('[relancer] liste illisible', error.message)
    return c.json({ error: 'La relance n’a pas abouti. Réessayez dans un instant.' }, 503)
  }
  const permis = new Set(((Array.isArray(liste) ? liste : []) as { studentId?: string }[]).map((e) => e.studentId))
  const choisis = corps.data.studentIds.filter((id) => permis.has(id))
  if (choisis.length === 0) return c.json({ error: 'Personne à relancer.' }, 400)

  const [{ data: eleves }, { data: fiche }] = await Promise.all([
    service.from('students').select('id, user_id').in('id', choisis),
    service.from('teachers').select('profiles!teachers_user_id_fkey ( first_name, last_name )').eq('id', teacherId).maybeSingle(),
  ])
  const profil = (fiche as { profiles?: unknown } | null)?.profiles
  const p = (Array.isArray(profil) ? profil[0] : profil) as { first_name?: string | null; last_name?: string | null } | undefined
  const nom = [p?.first_name, p?.last_name].filter(Boolean).join(' ').trim() || 'Votre professeur'

  const maintenant = new Date().toISOString()
  const jour = maintenant.slice(0, 10)
  const lignes = (eleves ?? []).map((e) => ({
    id: `relance-prof:${teacherId}:${e.user_id as string}:${jour}`,
    user_id: e.user_id as string,
    kind: 'RELANCE',
    title: `${nom} vous attend`,
    body: 'À sa prochaine séance en direct. La dernière se rattrape sur l’enregistrement.',
    route: '/direct',
    updated_at: maintenant,
  }))
  const { error: refus } = await service.from('notifications').upsert(lignes, { onConflict: 'id', ignoreDuplicates: true })
  if (refus) {
    console.error('[relancer] ecriture impossible', refus.message)
    return c.json({ error: 'La relance n’a pas abouti. Réessayez dans un instant.' }, 500)
  }
  return c.json({ relances: lignes.length })
})

/**
 * Le repertoire du professeur — **derive, jamais stocke**.
 *
 * --- Pourquoi pas une table de contacts ---------------------------------
 *
 * Un professeur connait deja des familles : celles inscrites a ses seances,
 * celles sous contrat, celles qui lui ont ecrit une demande. Ces liens existent
 * en base. Une table `contacts` en ferait une copie, et une copie diverge : le
 * contrat se termine, la ligne reste.
 *
 * Surtout, **l'acces suit la relation**. Une liste stockee est une copie
 * permanente des coordonnees d'enfants dans l'application ; derivee, elle
 * disparait d'elle-meme quand la relation s'arrete. Pour un produit qui
 * manipule des mineurs, c'est la difference qui compte.
 *
 * --- Pourquoi pas le carnet d'adresses du telephone ---------------------
 *
 * `READ_CONTACTS` est une permission lourde, la plupart des entrees ne sont pas
 * des comptes, et cela ajouterait un greffon a un APK qui pese deja 77,9 Mo —
 * pour un resultat moins bon que ce que la base sait deja.
 *
 * Ce que ceci ne couvre pas : inviter quelqu'un sans relation prealable. C'est
 * une **invitation par numero**, pas un contact, et cela ne stocke toujours
 * rien.
 */
app.get('/live/teacher/contacts', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ contacts: [] })

  const service = asService()

  // Les familles passees par mes seances.
  const { data: parMesSeances } = await service
    .from('session_enrolments')
    .select(
      'student_id, students!inner ( user_id, profiles!inner ( first_name, last_name ) ), ' +
        'live_sessions!inner ( live_courses!inner ( teacher_id ) )',
    )
    .eq('live_sessions.live_courses.teacher_id', teacherId)
    .eq('status', 'CONFIRMED')
    .limit(200)

  // Celles sous contrat avec moi.
  const { data: parContrat } = await service
    .from('work_contracts')
    .select('student_id, students ( user_id, profiles ( first_name, last_name ) )')
    .eq('teacher_id', teacherId)
    .in('status', ['PENDING', 'ACTIVE'])
    .limit(200)

  const repertoire = new Map<
    string,
    { studentId: string; name: string; sources: Set<string> }
  >()

  const ajouter = (ligne: Record<string, unknown>, source: string) => {
    const eleve = ligne.students as unknown
    const p = (Array.isArray(eleve) ? eleve[0] : eleve) as Record<
      string,
      unknown
    > | null
    if (!p) return
    const profil = p.profiles as unknown
    const pr = (Array.isArray(profil) ? profil[0] : profil) as Record<
      string,
      unknown
    > | null
    const studentId = ligne.student_id as string
    if (!studentId) return

    const nom = [pr?.first_name, pr?.last_name]
      .filter(Boolean)
      .join(' ')
      .trim()
    const existant = repertoire.get(studentId)
    if (existant) {
      existant.sources.add(source)
      return
    }
    repertoire.set(studentId, {
      studentId,
      name: nom.length > 0 ? nom : 'Famille',
      sources: new Set([source]),
    })
  }

  const desSeances = (parMesSeances ?? []) as unknown as Record<
    string,
    unknown
  >[]
  const desContrats = (parContrat ?? []) as unknown as Record<
    string,
    unknown
  >[]
  for (const ligne of desSeances) ajouter(ligne, 'SESSION')
  for (const ligne of desContrats) ajouter(ligne, 'CONTRACT')

  return c.json({
    contacts: [...repertoire.values()]
      .map((contact) => ({
        studentId: contact.studentId,
        name: contact.name,
        // D'ou je le connais : « a suivi vos seances » se lit mieux qu'une
        // liste de noms sans contexte.
        sources: [...contact.sources],
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr')),
  })
})

/**
 * Ouvre le groupe d'une relation, si personne ne l'a encore fait.
 *
 * --- Pourquoi le serveur, et pas le client ------------------------------
 *
 * `chat_groups` n'a **aucune politique d'ecriture** : un client qui pourrait
 * creer un groupe choisirait ses propres membres, puisque l'appartenance se
 * deduit de `kind` et `source_id`. La creation passe donc par la cle de
 * service, au moment ou la relation nait.
 *
 * --- Pourquoi c'est sans danger de l'appeler deux fois ------------------
 *
 * `unique (kind, source_id)` : le deuxieme appel se heurte a la contrainte et
 * ne fait rien. On peut donc l'appeler a chaque paiement confirme sans se
 * demander si c'est le premier — ce qui evite d'avoir a le savoir.
 */
async function assurerGroupe(
  kind: 'COURSE' | 'CONTRACT' | 'CLASSE',
  sourceId: string,
  name: string,
): Promise<void> {
  const { error } = await asService()
    .from('chat_groups')
    .insert({ kind, source_id: sourceId, name })

  // `23505` : il existait deja. C'est le cas courant, pas une anomalie.
  if (error && error.code !== '23505') {
    console.error('[chat] groupe non ouvert', kind, sourceId, error)
  }
}

// --- Les promotions d'etablissement (10/10) ---------------------------------

/**
 * Les promotions a montrer a cette personne, et rien de plus.
 *
 * --- Pourquoi une route, alors que RLS les ouvre deja -------------------
 *
 * La politique `promotion : visible quand elle est active` laisse n'importe
 * quel compte lire les promotions actives. Le client pourrait donc les lire en
 * direct. Deux raisons de passer ici quand meme :
 *
 *   * **la formule decide.** Une promotion ne s'affiche qu'aux comptes `FREE`
 *     — c'est ce qui donne une raison de passer a une formule payante. Lire la
 *     formule dans le client la rendrait contournable ;
 *   * **le choix de ce qu'on montre** est une regle produit (la moins vue
 *     d'abord, pour etaler la diffusion). Dans le client, chaque ecran la
 *     recopierait.
 */
// --- Publier une promotion ------------------------------------------------
//
// --- Le defaut que ces routes corrigent -----------------------------------
//
// `promotions_repository.publish()` ecrivait **en local**, et nulle part
// ailleurs. `promotions` n'est pas dans le `WRITABLE` de `sync.ts`, et il n'y
// avait aucune route de publication : le Worker n'exposait que
// `/promotions/feed` et `/promotions/:id/view`.
//
// Une ecole qui publiait sa mise en avant depuis son telephone voyait donc :
// la formule verifiee, l'identifiant tire, la ligne ecrite, le compteur
// « Affichages » a zero. Et aucune famille ne voyait jamais rien.
//
// C'est une fonction **payante** — elle demande la formule MASTER — qui ne
// faisait rien. Trouvee le 23/10 par l'epreuve de `SOURCES.md`, qui demande
// une raison ecrite a chaque depot local.
//
// --- Pourquoi la formule est jugee ici -----------------------------------
//
// Le depot mobile la verifiait deja, et ce controle reste utile : il evite un
// aller-retour pour dire non. Mais c'est le serveur qui tranche — l'APK
// circule par Bluetooth et se decompile en quelques minutes.

/*
 * --- Le prix des annonces (28/12, 0120) ---------------------------------------
 *
 * « Mon réseau » (PRIVATE) est gratuit. « Toute la communauté » (PUBLIC) est
 * comprise dans l'abonnement annonces du mois (dix au plus), sinon chaque jour
 * coûte 300 000 GNF. La formule MASTER n'est plus exigée : le prix se lit à
 * l'écran, au simulateur, avant de publier.
 */
/*
 * Plus de limite de places par séance (28/12, 0122) : « Une séance compte
 * quinze places » est retiré du produit. L'application mobile publiée lit
 * encore `seatsLeft` pour dire « complet » : elle reçoit ce nombre, qui ne
 * s'épuise jamais, jusqu'à sa mise à jour.
 */
const PLACES_POUR_L_APPLICATION = 999

const ANNONCE_PRIX_PAR_JOUR = 300_000
const ANNONCES_ABONNEMENT = { prixGnf: 500_000, annonces: 10 } as const

/** « 2026-12 » : le mois d'une facture d'annonce, en UTC. */
const periodeDe = (date: Date) => date.toISOString().slice(0, 7)

/**
 * L'abonnement annonces du mois, et ce qu'il en reste.
 *
 * Actif quand il est PAYÉ (0121) : pris et non réglé, il ne couvre rien, et
 * `enAttente` donne la facture à régler. Une annonce refusée ne consomme pas
 * le quota.
 */
async function abonnementAnnonces(institutionId: string, maintenant: Date) {
  const service = asService()
  const periode = periodeDe(maintenant)
  const debutDuMois = `${periode}-01T00:00:00Z`
  const [{ data: abo }, { count }] = await Promise.all([
    service
      .from('annonces_facturees')
      .select('id, statut')
      .eq('institution_id', institutionId)
      .eq('kind', 'ABONNEMENT')
      .eq('periode', periode)
      .in('statut', ['A_PAYER', 'PAYEE'])
      .maybeSingle(),
    service
      .from('promotions')
      .select('id', { count: 'exact', head: true })
      .eq('institution_id', institutionId)
      .eq('visibility', 'PUBLIC')
      .is('motif_refus', null)
      .gte('created_at', debutDuMois),
  ])
  const publiees = count ?? 0
  const actif = abo?.statut === 'PAYEE'
  return {
    actif,
    enAttente: abo && abo.statut === 'A_PAYER' ? String(abo.id) : null,
    publiees,
    restantes: actif ? Math.max(0, ANNONCES_ABONNEMENT.annonces - publiees) : 0,
    periode,
  }
}

/** Le compte qui tient un établissement : c'est lui qu'on prévient. */
async function proprietaireDe(institutionId: string): Promise<string | null> {
  const { data } = await asService()
    .from('institutions')
    .select('owner_id')
    .eq('id', institutionId)
    .maybeSingle()
  return (data?.owner_id as string | null) ?? null
}

/** Une notification à l'école, sur sa page des annonces ; son échec n'arrête rien. */
async function prevenirLEcole(institutionId: string, title: string, body: string) {
  const owner = await proprietaireDe(institutionId)
  if (!owner) return
  await asService()
    .from('notifications')
    .insert({ id: crypto.randomUUID(), user_id: owner, kind: 'MESSAGE', title, body, route: '/institution/promotions' })
    .then(() => undefined, () => undefined)
}

/**
 * Met en ligne une annonce pour toute la communauté quand elle est prête (0121).
 *
 * Prête : validée par l'équipe, non refusée, et sa facture payée (ou aucune
 * facture, quand l'abonnement la couvre). Appelée après la validation ET après
 * le paiement : les deux arrivent dans n'importe quel ordre. La durée achetée
 * part du jour de la mise en ligne, pas du jour de la demande.
 */
async function mettreEnLigneSiPrete(promotionId: string): Promise<boolean> {
  const service = asService()
  const { data: p } = await service
    .from('promotions')
    .select('id, institution_id, title, status, valide_le, motif_refus, starts_at, ends_at')
    .eq('id', promotionId)
    .maybeSingle()
  if (!p || p.status !== 'DRAFT' || !p.valide_le || p.motif_refus) return false

  const { data: factures } = await service
    .from('annonces_facturees')
    .select('statut')
    .eq('promotion_id', promotionId)
    .eq('kind', 'JOURS')
    .in('statut', ['A_PAYER', 'PAYEE'])
  if ((factures ?? []).some((f) => f.statut === 'A_PAYER')) return false

  const duree =
    p.starts_at && p.ends_at
      ? Math.max(24 * 3600 * 1000, Date.parse(String(p.ends_at)) - Date.parse(String(p.starts_at)))
      : 30 * 24 * 3600 * 1000
  const maintenant = Date.now()
  const { data: misAJour } = await service
    .from('promotions')
    .update({
      status: 'ACTIVE',
      starts_at: new Date(maintenant).toISOString(),
      ends_at: new Date(maintenant + duree).toISOString(),
      updated_at: new Date(maintenant).toISOString(),
    })
    .eq('id', promotionId)
    // Une seule mise en ligne, même si la validation et le paiement arrivent ensemble.
    .eq('status', 'DRAFT')
    .select('id')
    .maybeSingle()
  if (!misAJour) return false

  await prevenirLEcole(
    String(p.institution_id),
    `« ${String(p.title)} » est en ligne`,
    'Toutes les familles d’EduQuali peuvent la voir.',
  )
  return true
}

/**
 * Une adresse pour deposer l'image d'une promotion.
 *
 * Le meme mecanisme que les pieces d'un professeur : une adresse signee dix
 * minutes, et le client envoie directement a R2. Le Worker ne voit jamais les
 * octets — une image de deux mega qui traverserait un Worker coute du temps
 * de calcul facture pour rien.
 */
app.post('/promotions/media', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  if (!documents) {
    return c.json({ error: 'Le dépôt de fichiers est indisponible pour le moment.' }, 503)
  }

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) {
    return c.json({ error: 'Réservé à un établissement.' }, 403)
  }

  const corps = await c.req
    .json<{ contentType?: unknown; sizeBytes?: unknown }>()
    .catch(() => ({}) as { contentType?: unknown; sizeBytes?: unknown })

  const TYPES: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    // Une vidéo courte (28/12) : MP4, 50 Mo au plus.
    'video/mp4': 'mp4',
  }
  const type = String(corps.contentType ?? '')
  const extension = TYPES[type]
  if (!extension) {
    return c.json(
      { error: 'Une image JPEG, PNG ou WebP, ou une vidéo MP4, est attendue.' },
      422,
    )
  }

  const taille = typeof corps.sizeBytes === 'number' ? corps.sizeBytes : 0
  // Cinq mega : une photo de telephone passe largement, et au-dela l'envoi
  // n'aboutira pas sur une connexion guineenne.
  const video = extension === 'mp4'
  if (!video && (taille <= 0 || taille > 5 * 1024 * 1024)) {
    return c.json({ error: 'L’image doit peser moins de 5 Mo.' }, 422)
  }
  if (video && (taille <= 0 || taille > 50 * 1024 * 1024)) {
    return c.json({ error: 'La vidéo doit peser moins de 50 Mo.' }, 422)
  }

  const cle = `promotions/${institutionId}/${Date.now()}.${extension}`
  const url = await documents.presign({
    method: 'PUT',
    key: cle,
    expiresInSeconds: 600,
  })

  return c.json({ key: cle, uploadUrl: url, expiresInSeconds: 600 })
})

const promotionSchema = z.object({
  title: z.string().trim().min(1).max(120),
  message: z.string().trim().max(400).optional(),
  // Les cles rendues par `/promotions/media`. On ne prend pas d'URL : une
  // adresse exterieure sortirait du depot ferme, et rien ne la signerait.
  mediaKeys: z.array(z.string().trim().min(1)).min(1).max(4),
  // De un à quatre-vingt-dix jours (28/12) : le simulateur compte au jour.
  durationDays: z.number().int().min(1).max(90).optional(),
  /*
   * Prive ou public, et **prive par defaut** (25/10).
   *
   * `.default` et non `.optional` : un champ absent prend donc la valeur
   * sure, et la route n'a pas a se souvenir de choisir. C'est la meme
   * raison que le `default 'PRIVATE'` de la colonne — deux endroits
   * decident, et tous les deux decident de cacher.
   *
   * Un defaut qui publie se decouvre toujours trop tard : une ecole qui
   * partage un conseil de classe a ses parents n'a pas demande que la ville
   * entiere le lise. Un defaut qui cache se decouvre tout de suite, et se
   * corrige d'une bascule.
   */
  visibility: z.enum(['PRIVATE', 'PUBLIC']).default('PRIVATE'),
})

/**
 * Met une promotion en ligne.
 *
 * « Mon réseau » part **ACTIVE** : une école qui remplit ce formulaire veut
 * être vue. « Toute la communauté » part en brouillon (0121) : l'équipe la
 * regarde, et elle passe en ligne validée et payée — `mettreEnLigneSiPrete`.
 * Elle s'arrête à `ends_at` : `/promotions/feed` ne lit que les actives
 * dont la fin n'est pas passée.
 */
app.post('/promotions', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) {
    return c.json({ error: 'Réservé à un établissement.' }, 403)
  }

  const service = asService()

  const recu = promotionSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!recu.success) {
    return c.json(
      { error: 'Donnez un titre et au moins une image.', details: recu.error.issues },
      422,
    )
  }

  const jours = recu.data.durationDays ?? 30
  const maintenant = new Date()
  const fin = new Date(maintenant.getTime() + jours * 24 * 3600 * 1000)
  const pourTous = recu.data.visibility === 'PUBLIC'

  const { data: ligne, error } = await service
    .from('promotions')
    .insert({
      id: crypto.randomUUID(),
      institution_id: institutionId,
      title: recu.data.title,
      message: recu.data.message ?? null,
      // La table garde une chaine separee par des virgules : elle precede la
      // convention actuelle, comme `video_courses.level_ids`.
      media_paths: recu.data.mediaKeys.join(','),
      visibility: recu.data.visibility,
      // La durée se garde dans l'écart entre les deux dates ; la mise en
      // ligne la fera partir du jour où l'annonce paraît.
      status: pourTous ? 'DRAFT' : 'ACTIVE',
      starts_at: maintenant.toISOString(),
      ends_at: fin.toISOString(),
    })
    .select('id, status, visibility, starts_at, ends_at')
    .single()

  if (error || !ligne) {
    console.error('[promotions] publication impossible', error)
    return c.json({ error: 'L’annonce n’a pas pu être publiée.' }, 500)
  }

  // Toute la communauté : comprise dans l'abonnement payé du mois, sinon facturée.
  let facture: { id: string; montantGnf: number; jours: number } | null = null
  if (pourTous) {
    const abo = await abonnementAnnonces(institutionId, maintenant)
    // La nouvelle annonce est déjà comptée dans `publiees`.
    const comprise = abo.actif && abo.publiees <= ANNONCES_ABONNEMENT.annonces
    if (!comprise) {
      const montantGnf = jours * ANNONCE_PRIX_PAR_JOUR
      const { data: cree, error: erreurFacture } = await service
        .from('annonces_facturees')
        .insert({
          institution_id: institutionId,
          promotion_id: ligne.id,
          kind: 'JOURS',
          jours,
          periode: periodeDe(maintenant),
          montant_gnf: montantGnf,
        })
        .select('id')
        .single()
      if (erreurFacture || !cree) {
        // Sans facture, l'annonce passerait en ligne gratuitement à la validation.
        console.error('[promotions] facture impossible', erreurFacture?.message)
        await service.from('promotions').delete().eq('id', ligne.id)
        return c.json({ error: 'L’annonce n’a pas pu être enregistrée. Réessayez dans un instant.' }, 503)
      }
      facture = { id: String(cree.id), montantGnf, jours }
    }
  }

  return c.json({ ...ligne, facture, enAttenteDeValidation: pourTous }, 201)
})

/**
 * Les promotions de l'etablissement connecte, et leurs affichages.
 *
 * « Affichages » est ce qu'une ecole achete : le chiffre doit venir du
 * serveur, qui le compte. Le telephone l'affichait depuis sa base locale, ou
 * il restait a zero pour toujours.
 */
/*
 * --- Ce qu'une ecole et un professeur voient de leur vitrine (25/10) -------
 *
 * Trois routes d'ecriture et deux de lecture, posees ensemble parce qu'elles
 * n'ont aucun sens separees : un compteur qu'on n'ecrit pas reste a zero, et
 * un zero se lit comme « personne ne regarde ».
 *
 * Les trois ecritures passent par les fonctions de la migration 0046, sous le
 * **jeton du lecteur** et non la cle de service. Ce n'est pas un detail :
 * chacune lit `auth.uid()` pour savoir qui regarde, et sous la cle de service
 * `auth.uid()` est nul — la fonction rendrait `false` sans rien compter.
 *
 * C'est exactement le defaut que 0037 et 0044 ont introduit sur
 * `redeem_shop_item` et `enregistrer_affichage`, et que
 * `_lib/roles-appelants.test.ts` garde desormais.
 */

/*
 * La fenetre des deux chiffres « nouveaux ».
 *
 * Trente jours glissants et non le mois civil, arrete le 25/10 : un
 * directeur qui ouvre son application le 2 du mois verrait deux jours
 * d'activite et croirait que tout s'est arrete.
 *
 * Nomme une fois, et rendu au client dans la reponse (`windowDays`) : l'ecran
 * ecrit « sur 30 jours » a partir de ce chiffre plutot que de le retaper, et
 * le jour ou la fenetre change, la phrase suit.
 */
const FENETRE_JOURS = 30

/** Une vue de la fiche d un etablissement. */
app.post('/institutions/:id/profile-view', async (c) => {
  // Un visiteur sans compte ne compte pas — decide le 25/10. On refuse ici
  // plutot que de laisser la fonction rendre `false` : le client saura que
  // son appel n'avait pas lieu d'etre, au lieu de croire a un doublon.
  //
  // Le refus tient sur la ligne qui suit la liaison, sans rien entre les
  // deux : `auth-context.test.ts` l'exige, et la raison est bonne — un
  // commentaire glisse la decale, et une decision qui s'eloigne de sa
  // liaison finit par manquer.
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asUser(tokenOf(c)).rpc(
    'enregistrer_vue_ecole',
    { ecole: c.req.param('id') },
  )

  if (error) {
    console.error('[ecole] vue de fiche non comptee', error)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  // `counted: false` n'est pas une erreur : la personne avait deja ouvert
  // cette fiche aujourd'hui.
  return c.json({ counted: data === true })
})

/** Une vue de la fiche d'un professeur. */
app.post('/teachers/:id/profile-view', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asUser(tokenOf(c)).rpc(
    'enregistrer_vue_prof',
    { prof: c.req.param('id') },
  )

  if (error) {
    console.error('[professeur] vue de fiche non comptee', error)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  return c.json({ counted: data === true })
})

/** Un clic sur une mise en avant. */
app.post('/promotions/:id/click', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asUser(tokenOf(c)).rpc('enregistrer_clic', {
    promo: c.req.param('id'),
  })

  if (error) {
    console.error('[promotions] clic non compte', error)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  return c.json({ counted: data === true })
})


/**
 * Le tableau de bord d'une école, et la présence de ses élèves.
 *
 * --- Ce qui manquait ---------------------------------------------------
 *
 * Une école saisissait ses professeurs, ses classes et ses élèves, puis ne
 * voyait plus rien. La présence est comptée à la minute, et deux personnes la
 * lisaient : le professeur, pour sa séance, et la famille, pour son enfant.
 * Le directeur — celui qui paie — n'avait aucun écran, et sa page d'arrivée
 * était la liste des offres d'emploi.
 *
 * --- Qui lit quoi -------------------------------------------------------
 *
 * L'identifiant de l'école vient du **jeton**, jamais de l'adresse : la
 * fonction SQL le prend en paramètre et ne vérifie rien — c'est ici que se
 * décide de quelle école on parle. Un `:id` dans le chemin serait la présence
 * des élèves de n'importe quelle école à qui connaît son identifiant.
 *
 * Ce que la base rend est borné des deux côtés (voir 0080) : les élèves qui
 * ont accepté leur classe, dans les séances des professeurs de l'école.
 *
 * --- Pas de porte d'abonnement ------------------------------------------
 *
 * Ces deux lectures restent ouvertes après l'essai. Fermer le tableau de bord
 * à une école qui n'a pas payé lui retirerait la seule chose qui lui montre
 * ce qu'elle paierait pour garder.
 */
app.get('/institution/tableau', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) {
    return c.json({ error: 'Réservé à un établissement.' }, 403)
  }

  const [{ data, error }, { data: fiche }, quiz, minutes, { data: affectes }, { count: enAttente }] = await Promise.all([
    asService().rpc('tableau_de_lecole', {
      p_institution: institutionId,
      p_jours: fenetreDe(c.req.query('jours')),
    }),
    // Le nom de l'établissement, en tête du tableau (20/12). L'en-tête lisait
    // le nom du compte, c'est-à-dire celui du responsable.
    asService().from('institutions').select('name').eq('id', institutionId).maybeSingle(),
    // Les quiz terminés par ses élèves (lot 4, 0115) : le troisième chiffre de santé.
    asService().rpc('quiz_de_lecole', {
      p_institution: institutionId,
      p_jours: fenetreDe(c.req.query('jours')),
    }),
    // Les minutes suivies, par classe et par cours (27/12, 0116).
    asService().rpc('minutes_de_lecole', {
      p_institution: institutionId,
      p_jours: fenetreDe(c.req.query('jours')),
    }),
    // Les professeurs qui ont une classe : une matière, ou le titre de principal (28/12).
    asService()
      .from('institution_classes')
      .select('main_teacher_id, institution_class_subjects ( teacher_id )')
      .eq('institution_id', institutionId),
    // Les demandes d'inscription en attente (28/12, 0119).
    asService()
      .from('class_join_requests')
      .select('id, institution_classes!inner ( institution_id )', { count: 'exact', head: true })
      .eq('status', 'PENDING')
      .eq('institution_classes.institution_id', institutionId),
  ])
  if (quiz.error) console.error('[tableau] quiz illisibles', quiz.error.message)
  if (minutes.error) console.error('[tableau] minutes illisibles', minutes.error.message)
  if (error || !data) {
    console.error('[tableau] ecole illisible', error?.message)
    return c.json({ error: 'Le tableau de bord est indisponible.' }, 503)
  }
  const tableau = data as { ecole?: Record<string, unknown> }
  const termines = (quiz.data as { termines?: number } | null)?.termines
  const lues = minutes.data as {
    total?: { suivies: number; dues: number }
    parClasse?: Record<string, { suivies: number; dues: number }>
    parCours?: unknown[]
  } | null
  const parClasse = (tableau as { parClasse?: { id: string }[] }).parClasse ?? []
  const avecClasse = new Set<string>()
  for (const k of (affectes ?? []) as Record<string, unknown>[]) {
    if (k.main_teacher_id) avecClasse.add(String(k.main_teacher_id))
    for (const m of (k.institution_class_subjects ?? []) as Record<string, unknown>[]) {
      if (m.teacher_id) avecClasse.add(String(m.teacher_id))
    }
  }
  return c.json({
    ...tableau,
    ecole: {
      ...(tableau.ecole ?? {}),
      nom: (fiche?.name as string | null | undefined) ?? null,
      professeursAvecClasse: avecClasse.size,
      demandes: enAttente ?? 0,
    },
    // Nul si la lecture a échoué : l'écran écrit « — », pas un zéro qui mentirait.
    quiz: { termines: typeof termines === 'number' ? termines : null },
    // Les minutes de chaque classe, sur sa ligne (27/12).
    parClasse: parClasse.map((k) => ({
      ...k,
      minutesSuivies: lues ? (lues.parClasse?.[k.id]?.suivies ?? 0) : null,
      minutesDues: lues ? (lues.parClasse?.[k.id]?.dues ?? 0) : null,
    })),
    minutes: lues ? { suivies: lues.total?.suivies ?? 0, dues: lues.total?.dues ?? 0, parCours: lues.parCours ?? [] } : null,
  })
})

app.get('/institution/presence', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) {
    return c.json({ error: 'Réservé à un établissement.' }, 403)
  }

  const [{ data, error }, quiz, minutes] = await Promise.all([
    asService().rpc('presence_de_lecole', {
      p_institution: institutionId,
      p_jours: fenetreDe(c.req.query('jours')),
    }),
    asService().rpc('quiz_de_lecole', {
      p_institution: institutionId,
      p_jours: fenetreDe(c.req.query('jours')),
    }),
    asService().rpc('minutes_de_lecole', {
      p_institution: institutionId,
      p_jours: fenetreDe(c.req.query('jours')),
    }),
  ])
  if (error || !data) {
    console.error('[presence] ecole illisible', error?.message)
    return c.json({ error: 'La présence est indisponible.' }, 503)
  }
  if (quiz.error) console.error('[presence] quiz illisibles', quiz.error.message)
  // Les quiz terminés de chaque élève (lot 4), sur la même ligne que sa présence.
  const parEleve = ((quiz.data as { parEleve?: Record<string, number> } | null)?.parEleve ?? null)
  const presence = data as { eleves?: { id: string }[]; seances?: { id: string }[] }
  if (minutes.error) console.error('[presence] minutes illisibles', minutes.error.message)
  const parSeance = (minutes.data as { parSeance?: Record<string, { suivies: number; dues: number }> } | null)?.parSeance ?? null
  return c.json({
    ...presence,
    eleves: (presence.eleves ?? []).map((e) => ({ ...e, quizTermines: parEleve ? (parEleve[e.id] ?? 0) : null })),
    // Les minutes suivies de chaque séance (27/12), sur sa ligne.
    seances: (presence.seances ?? []).map((s) => ({
      ...s,
      minutesSuivies: parSeance ? (parSeance[s.id]?.suivies ?? 0) : null,
      minutesDues: parSeance ? (parSeance[s.id]?.dues ?? 0) : null,
    })),
  })
})

/**
 * La fiche d'un élève, pour son école (27/12, `fiche_eleve_de_lecole`, 0117) :
 * sa ligne de classe, son compte s'il l'a ouvert, les cours qu'il suit chez
 * les professeurs de l'école avec ses heures et ses minutes, ses dernières
 * séances et ses quiz terminés. L'identifiant est celui de sa ligne de
 * classe ; l'école vient du jeton, et une ligne d'une autre école rend 404.
 */
app.get('/institution/eleves/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const { data, error } = await asService().rpc('fiche_eleve_de_lecole', {
    p_institution: institutionId,
    p_eleve: c.req.param('id'),
    p_jours: fenetreDe(c.req.query('jours') ?? '90'),
  })
  if (error) {
    console.error('[fiche eleve] illisible', error.message)
    return c.json({ error: 'La fiche est indisponible. Réessayez dans un instant.' }, 503)
  }
  if (!data) return c.json({ error: 'Cet élève n’est pas dans vos classes.' }, 404)
  return c.json(data)
})

/**
 * Le recrutement d'une école : ses offres, et leurs candidats.
 *
 * --- Ce qui manquait ---------------------------------------------------
 *
 * Tout. La table `jobs` et ses politiques existent depuis la première
 * migration, la synchronisation refuse l'entité `job` avec pour motif « une
 * offre est publiée par un établissement depuis son espace » — et cet espace
 * n'avait aucune route. Aucune école ne pouvait publier une offre : les
 * dix-sept qui existent viennent du jeu de démonstration.
 *
 * Côté site, l'onglet « Offres » d'une école lui montrait donc les annonces
 * des AUTRES écoles, avec une invitation à postuler.
 *
 * --- L'école vient du jeton ---------------------------------------------
 *
 * `institution_id` n'est jamais lu dans le corps : une offre publiée au nom
 * d'une autre école serait une usurpation d'enseigne. Même règle pour une
 * candidature : on vérifie qu'elle porte sur une offre de l'appelant avant
 * d'y toucher.
 */
const offreSchema = z
  .object({
    title: z.string().trim().min(3).max(120),
    subjectId: z.string().min(1).max(64),
    levelIds: z.array(z.string().min(1).max(64)).max(8).default([]),
    city: z.string().trim().min(2).max(60),
    contractType: z.enum(['PERMANENT', 'FIXED_TERM', 'HOURLY', 'INTERNSHIP']),
    description: z.string().trim().max(2000).optional(),
    // Des francs entiers : un salaire à virgule serait une faute de frappe.
    salaryMin: z.number().int().min(0).max(100_000_000).optional(),
    salaryMax: z.number().int().min(0).max(100_000_000).optional(),
    salaryPublished: z.boolean().default(false),
    minExperience: z.number().int().min(0).max(40).default(0),
    // Ce que le téléphone demandait déjà, et que la base garde (18/12).
    requiresCertification: z.boolean().default(false),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .refine(
    (o) =>
      o.salaryMin === undefined
      || o.salaryMax === undefined
      || o.salaryMin <= o.salaryMax,
    { message: 'salaire' },
  )

app.get('/institution/jobs', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) {
    return c.json({ error: 'Réservé à un établissement.' }, 403)
  }

  const service = asService()
  const { data, error } = await service
    .from('jobs')
    .select(`${JOB_FIELDS}, applications ( id, status )`)
    .eq('institution_id', institutionId)
    .neq('status', 'ARCHIVED')
    .order('created_at', { ascending: false })
  if (error) {
    console.error('[offres] ecole illisible', error.message)
    return c.json({ error: 'Vos offres sont indisponibles.' }, 503)
  }

  const levels = await levelLookup(service)
  return c.json({
    offres: (data ?? []).map((ligne) => {
      const row = ligne as unknown as Record<string, unknown>
      const candidatures = (row.applications ?? []) as { status: string }[]
      return {
        ...shapeJob(row, levels),
        status: row.status,
        applicationCount: candidatures.length,
        // Celles qui attendent une réponse : ni retenues, ni écartées.
        aTraiter: candidatures.filter((a) =>
          ['SENT', 'VIEWED'].includes(a.status),
        ).length,
      }
    }),
  })
})

app.post('/jobs', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) {
    return c.json({ error: 'Réservé à un établissement.' }, 403)
  }

  const corps = offreSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) {
    const salaire = corps.error.issues.some((i) => i.message === 'salaire')
    return c.json(
      {
        error: salaire
          ? 'Le salaire minimum dépasse le salaire maximum.'
          : 'Il manque le titre, la matière, la ville ou le type de contrat.',
      },
      400,
    )
  }

  if (!(await ecoleAbonnee(institutionId))) {
    return c.json(await refusDeLEcole(institutionId), 402)
  }

  const offre = corps.data
  const { data, error } = await asService()
    .from('jobs')
    .insert({
      institution_id: institutionId,
      title: offre.title,
      subject_id: offre.subjectId,
      level_ids: offre.levelIds,
      city: offre.city,
      contract_type: offre.contractType,
      description: offre.description || null,
      salary_min: offre.salaryMin ?? null,
      salary_max: offre.salaryMax ?? null,
      salary_published: offre.salaryPublished,
      min_experience: offre.minExperience,
      requires_certification: offre.requiresCertification,
      start_date: offre.startDate ?? null,
      status: 'PUBLISHED',
      visibility: 'PUBLIC',
      published_at: new Date().toISOString(),
    })
    .select('id')
    .single()

  if (error || !data) {
    // Une matière inconnue échoue ici, sur la clé étrangère.
    console.error('[offres] non publiee', error?.message)
    return c.json({ error: 'L’offre n’a pas pu être publiée.' }, 400)
  }
  return c.json({ id: data.id }, 201)
})

app.post('/jobs/:id/cloturer', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) {
    return c.json({ error: 'Réservé à un établissement.' }, 403)
  }

  const { data, error } = await asService()
    .from('jobs')
    .update({ status: 'CLOSED', updated_at: new Date().toISOString() })
    .eq('id', c.req.param('id'))
    // La sienne seulement : sans ce filtre, on clôturerait l'offre d'une
    // autre école en devinant son identifiant.
    .eq('institution_id', institutionId)
    .select('id')
    .maybeSingle()

  if (error) return c.json({ error: 'L’offre n’a pas pu être clôturée.' }, 503)
  if (!data) return c.json({ error: 'Offre introuvable.' }, 404)
  return c.json({ id: data.id, status: 'CLOSED' })
})

app.get('/institution/candidatures', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) {
    return c.json({ error: 'Réservé à un établissement.' }, 403)
  }

  const { data, error } = await asService()
    .from('applications')
    .select(
      'id, status, applied_at, match_score, '
        + 'job:jobs!inner ( id, title, institution_id ), '
        + 'teacher:teachers ( id, headline, city, identity_status, '
        // Le lien est nomme : `teachers` rejoint `profiles` par deux cles, et
        // PostgREST repond 300 plutot que de choisir.
        + 'diploma_status, profiles!teachers_user_id_fkey ( first_name, last_name ) )',
    )
    .eq('job.institution_id', institutionId)
    .order('applied_at', { ascending: false })
    .limit(100)

  if (error) {
    console.error('[candidatures] ecole illisible', error.message)
    return c.json({ error: 'Les candidatures sont indisponibles.' }, 503)
  }

  return c.json({
    candidatures: (data ?? []).map((ligne) => {
      // Une relation PostgREST arrive en objet ou en tableau d'un element.
      type Lie = Record<string, unknown> | Record<string, unknown>[] | null
      const row = ligne as unknown as Record<string, unknown>
      const job = one(row.job as Lie)
      const teacher = one(row.teacher as Lie)
      const profil = one(teacher?.profiles as Lie)
      return {
        id: row.id,
        status: row.status,
        appliedAt: row.applied_at,
        // Le score figé au dépôt (0 à 100), pour ranger les candidats d'une
        // même offre (17/12). Nul pour une candidature d'avant le calcul.
        score: typeof row.match_score === 'number' ? row.match_score : null,
        offre: { id: job?.id, titre: job?.title },
        // Ce que la fiche publique du professeur montre déjà, et rien de
        // plus : ni numéro, ni courriel.
        professeur: {
          id: teacher?.id,
          nom: [profil?.first_name, profil?.last_name]
            .filter(Boolean)
            .join(' '),
          titre: teacher?.headline ?? null,
          ville: teacher?.city ?? null,
          identiteVerifiee: teacher?.identity_status === 'VERIFIED',
          diplomeVerifie: teacher?.diploma_status === 'VERIFIED',
        },
      }
    }),
  })
})

/** Ce qu'une école répond à une candidature. */
const reponseSchema = z.object({
  // `VIEWED` : la candidature a été lue, ou sort de la présélection (18/12).
  statut: z.enum(['VIEWED', 'SHORTLISTED', 'REJECTED']),
})

app.post('/institution/candidatures/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) {
    return c.json({ error: 'Réservé à un établissement.' }, 403)
  }

  const corps = reponseSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Réponse illisible.' }, 400)

  const service = asService()
  const { data: candidature } = await service
    .from('applications')
    .select('id, job:jobs!inner ( institution_id )')
    .eq('id', c.req.param('id'))
    .eq('job.institution_id', institutionId)
    .maybeSingle()

  // La même réponse qu'elle n'existe pas ou qu'elle vise une autre école :
  // sinon cette route dirait quels identifiants existent.
  if (!candidature) return c.json({ error: 'Candidature introuvable.' }, 404)

  const { error } = await service
    .from('applications')
    .update({
      status: corps.data.statut,
      status_changed_at: new Date().toISOString(),
    })
    .eq('id', candidature.id as string)

  if (error) {
    console.error('[candidatures] reponse non ecrite', error.message)
    return c.json({ error: 'La réponse n’a pas pu être enregistrée.' }, 503)
  }
  return c.json({ id: candidature.id, status: corps.data.statut })
})

/**
 * Les cinq chiffres du tableau de bord d'une ecole.
 *
 * --- Pourquoi ces cinq et pas les trois d'avant --------------------------
 *
 * Le bandeau portait « postes pourvus », « en attente » et « GNF par mois ».
 * Un directeur sait ce que ses contrats lui coutent — il les a signes. Ce
 * qu'il ne sait pas, c'est **si on le voit**.
 *
 * --- Trente jours glissants, et non le mois civil -----------------------
 *
 * Un directeur qui ouvre son application le 2 du mois verrait deux jours
 * d'activite et croirait que tout s'est arrete. Une fenetre glissante dit
 * toujours la meme duree.
 *
 * --- Les inscriptions **acceptees**, et non les demandes recues ---------
 *
 * Une ecole qui lit « douze nouveaux eleves » et n'en voit arriver que trois
 * ne fait plus confiance au chiffre — ni aux quatre autres. Un tableau de
 * bord se juge en entier.
 */
/*
 * --- L'ordre de ces deux routes compte (25/10) ---------------------------
 *
 * `/institutions/stats` est declaree **avant** `/institutions/:id`, et ce
 * n'est pas un detail de mise en page : Hono resout dans l'ordre de
 * declaration, donc un `:id` pose en premier capture `stats` comme
 * identifiant.
 *
 * Je l'avais ecrit dans le mauvais ordre. Le tableau de bord d'une ecole
 * aurait recu « Etablissement introuvable » a la place de ses cinq chiffres —
 * un 404 parfaitement credible, sur une route qui existe, et personne
 * n'aurait pense a l'ordre des declarations.
 *
 * La regle generale : **un chemin fixe passe toujours avant un parametre qui
 * pourrait l'avaler.** Elle vaut aussi pour `/courses/counters` avant
 * `/courses/:id`, deja pose ainsi.
 *
 * `_lib/ordre-des-routes.test.ts` garde cette regle pour toutes les routes
 * du fichier, et non pour ces deux-la seulement.
 */

app.get('/institutions/stats', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) {
    return c.json({ error: 'Réservé à un établissement.' }, 403)
  }

  const service = asService()
  const depuis = new Date(Date.now() - FENETRE_JOURS * 86_400_000).toISOString()

  const [fiche, promos, profs, eleves] = await Promise.all([
    service
      .from('institutions')
      .select('profile_view_count')
      .eq('id', institutionId)
      .maybeSingle(),
    // Les deux compteurs de toutes ses mises en avant, actives ou non : une
    // campagne terminee a quand meme ete vue, et l'ecole l'a payee.
    service
      .from('promotions')
      .select('views, click_count')
      .eq('institution_id', institutionId),
    service
      .from('work_contracts')
      .select('id')
      .eq('institution_id', institutionId)
      .gte('created_at', depuis),
    /*
     * --- « Nouveaux élèves » valait STRUCTURELLEMENT zéro (30/10) ------
     *
     * Ce compte lisait `enrolment_requests` avec `status = 'ACCEPTED'`.
     *
     * **Rien ne peut créer une ligne dans cette table.** Les seules routes
     * qui l'écrivent — `POST /enrolments`, `PATCH /enrolments/:id` — ne sont
     * appelées par aucun client, sur aucune des deux applications. La
     * fonctionnalité existe en base depuis la migration `0004` et n'a jamais
     * eu d'écran.
     *
     * Le tableau de bord d'une école affichait donc une tuile « Nouveaux
     * élèves », en vert, qui ne pouvait jamais dire autre chose que **0**.
     *
     * Et le pire n'est pas le zéro : c'est qu'une école qui vient d'importer
     * trente élèves par la page de configuration le lisait juste après. Le
     * chiffre ne manquait pas d'information — il **contredisait** ce qu'elle
     * venait de faire, et la conclusion naturelle est que l'import a échoué.
     *
     * On compte donc là où les élèves arrivent réellement :
     * `institution_class_students`, rempli par `ajouter_eleves`. Le lien à
     * l'école passe par la classe, qui est ce qui porte `institution_id`.
     *
     * Les `INVITED` comptent, et ce n'est pas une facilité : un élève inscrit
     * par son école **est** un élève nouveau pour elle, qu'il ait déjà ouvert
     * l'application ou non. Ne compter que les `ACTIVE` ferait réapparaître
     * le même défaut en plus discret — un chiffre qui reste à zéro pendant
     * que le travail est fait.
     *
     * `ENDED` est exclu : un élève parti n'est pas une arrivée.
     */
    service
      .from('institution_class_students')
      .select('id, institution_classes!inner(institution_id)')
      .eq('institution_classes.institution_id', institutionId)
      .neq('status', 'ENDED')
      .gte('created_at', depuis),
  ])

  const lignes = (promos.data ?? []) as { views: number; click_count: number }[]

  return c.json({
    windowDays: FENETRE_JOURS,
    profileViews: fiche.data?.profile_view_count ?? 0,
    promotionViews: lignes.reduce((n, p) => n + (p.views ?? 0), 0),
    promotionClicks: lignes.reduce((n, p) => n + (p.click_count ?? 0), 0),
    newTeachers: (profs.data ?? []).length,
    newStudents: (eleves.data ?? []).length,
  })
})

/**
 * La fiche complete d'un etablissement.
 *
 * --- Pourquoi cette route existe (25/10) --------------------------------
 *
 * `GET /institutions` rend sept champs : de quoi dessiner une carte dans une
 * liste, et pas de quoi remplir un ecran de detail. Celui du telephone lit
 * quatorze champs — systeme scolaire, diplomes delivres, specialites,
 * installations, telephones, courriel, site — et les lisait **dans la base
 * locale**, garnie par le jeu de demonstration.
 *
 * Les colonnes existent depuis la migration 0005. Elles n'etaient servies par
 * aucune route : la fiche d'un etablissement reel etait donc impossible a
 * afficher, et seuls les six etablissements inventes avaient une fiche.
 *
 * --- Pourquoi `maybeSingle` et un 404 explicite ------------------------
 *
 * Un etablissement supprime laisse des liens partages derriere lui. Un 404
 * nomme le cas ; une reponse vide avec 200 ferait afficher une fiche sans
 * nom, et personne ne saurait si c'est l'ecole ou l'application qui a un
 * probleme.
 *
 * --- Pourquoi publique ---------------------------------------------------
 *
 * Aucune verification de compte. La fiche d'un etablissement est une vitrine
 * — c'est ce qu'une famille lit **avant** de creer un compte, et le lui
 * fermer serait fermer la porte a l'entree.
 *
 * Elle ne rend donc que ce qui est public : ni `owner_id`, ni les contrats,
 * ni les eleves inscrits. Le nom du responsable y est, parce qu'une ecole
 * l'affiche sur sa facade.
 */
app.get('/institutions/:id', async (c) => {
  /*
   * --- Et pourquoi `visibility` est filtre ici (12/12) -------------------
   *
   * 0056 a ferme les ecoles non publiques par une policy :
   *
   *     for select using (visibility = 'PUBLIC' or owner_id = auth.uid())
   *
   * `GET /institutions` la respecte, parce qu'il lit sous le jeton de
   * l'appelant. Cette route-ci lisait sous la cle de service, qui contourne
   * la RLS, et sans aucun filtre : la fiche de contact complete d'un
   * etablissement qui a choisi de ne pas etre liste -- adresse, nom du
   * responsable, deux numeros, courriel -- se lisait avec son seul
   * identifiant.
   *
   * On garde la cle de service, parce que la route est publique par dessein
   * et qu'un visiteur n'a pas de jeton, et on y ajoute la moitie de la
   * policy qui concerne un visiteur. L'autre moitie -- `owner_id` -- ne
   * s'applique pas ici : un proprietaire lit sa fiche par son espace.
   */
  const { data, error } = await asService()
    .from('institutions')
    .select(
      'id, name, type, city, address, manager_name, description, logo_path, '
        + 'verification_status, phone, phone_alt, email, website, '
        + 'founded_year, ownership, academic_system, degrees, specialties, '
        + 'facilities',
    )
    .eq('id', c.req.param('id'))
    .eq('visibility', 'PUBLIC')
    .maybeSingle()

  if (error) {
    console.error('[etablissement] lecture impossible', error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }
  if (!data) return c.json({ error: 'Établissement introuvable.' }, 404)

  // `select` concatene : voir la note au-dessus de `COLONNES_DEVOIR`, qui
  // explique pourquoi l'inference de supabase-js y renonce et pourquoi on
  // concatene quand meme.
  const fiche = data as unknown as Record<string, unknown>

  /*
   * Les trois listes sont stockees en chaines separees par des virgules
   * (migration 0005) : c'est la convention de cette table, comme
   * `video_courses.level_ids`. On les decoupe **ici** et non chez le client,
   * pour que les deux clients n'en fassent pas deux decoupages differents —
   * le web avait deja ce defaut sur `level_ids`.
   */
  const liste = (brut: unknown): string[] =>
    String(brut ?? '')
      .split(',')
      .map((v) => v.trim())
      .filter((v) => v !== '')

  return c.json({
    id: fiche.id,
    name: fiche.name,
    type: fiche.type,
    city: fiche.city,
    address: fiche.address ?? null,
    managerName: fiche.manager_name ?? null,
    description: fiche.description ?? null,
    logoPath: fiche.logo_path ?? null,
    verificationStatus: fiche.verification_status,
    phone: fiche.phone ?? null,
    phoneAlt: fiche.phone_alt ?? null,
    email: fiche.email ?? null,
    website: fiche.website ?? null,
    foundedYear: fiche.founded_year ?? null,
    ownership: fiche.ownership ?? null,
    academicSystem: fiche.academic_system ?? null,
    degrees: liste(fiche.degrees),
    specialties: liste(fiche.specialties),
    facilities: liste(fiche.facilities),
  })
})

/** Les tarifs des annonces, l'abonnement du mois, et ce qui reste à payer (28/12). */
app.get('/promotions/tarifs', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const [abo, { data: lignes }] = await Promise.all([
    abonnementAnnonces(institutionId, new Date()),
    asService()
      .from('annonces_facturees')
      .select('id, kind, jours, periode, montant_gnf, statut, created_at, promotions ( title )')
      .eq('institution_id', institutionId)
      .eq('statut', 'A_PAYER')
      .order('created_at', { ascending: false })
      .limit(50),
  ])
  const aPayer = (lignes ?? []).map((l) => ({
    id: l.id,
    kind: l.kind,
    jours: l.jours,
    periode: l.periode,
    montantGnf: l.montant_gnf,
    titre: (one(l.promotions as never) as { title?: string } | undefined)?.title ?? null,
  }))
  return c.json({
    prixParJour: ANNONCE_PRIX_PAR_JOUR,
    abonnement: { ...ANNONCES_ABONNEMENT, actif: abo.actif, restantes: abo.restantes, enAttente: abo.enAttente },
    aPayer: { totalGnf: aPayer.reduce((n, l) => n + Number(l.montantGnf ?? 0), 0), lignes: aPayer },
  })
})

/**
 * Prendre l'abonnement annonces du mois : 500 000 GNF, dix annonces (28/12).
 *
 * Crée la facture du mois, ou rend celle qui existe : l'écran la paie ensuite
 * par `/promotions/factures/:id/payer`. L'abonnement ne couvre rien avant
 * d'être payé (0121).
 */
app.post('/promotions/abonnement', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const service = asService()
  const periode = periodeDe(new Date())
  const { error } = await service.from('annonces_facturees').insert({
    institution_id: institutionId,
    kind: 'ABONNEMENT',
    periode,
    montant_gnf: ANNONCES_ABONNEMENT.prixGnf,
  })
  // 23505 : déjà pris ce mois-ci — c'est la réponse attendue, pas une panne.
  if (error && error.code !== '23505') {
    console.error('[promotions] abonnement impossible', error.message)
    return c.json({ error: 'L’abonnement n’a pas pu être pris. Réessayez dans un instant.' }, 503)
  }
  const { data: facture } = await service
    .from('annonces_facturees')
    .select('id, statut')
    .eq('institution_id', institutionId)
    .eq('kind', 'ABONNEMENT')
    .eq('periode', periode)
    .in('statut', ['A_PAYER', 'PAYEE'])
    .maybeSingle()
  if (!facture) return c.json({ error: 'L’abonnement n’a pas pu être pris. Réessayez dans un instant.' }, 503)
  return c.json({ id: facture.id, statut: facture.statut, periode, ...ANNONCES_ABONNEMENT })
})

/* --- Les factures d'annonces, côté école (0121) ------------------------------ */

const COLONNES_FACTURE =
  'id, institution_id, promotion_id, kind, jours, periode, montant_gnf, statut, paiement_etat, '
  + 'mode_paiement, numero_facture, paye_le, created_at, provider_ref, updated_at, promotions ( title )'

/** Une facture telle que l'école et l'équipe la lisent. */
function factureLue(f: Record<string, unknown>) {
  return {
    id: String(f.id),
    numero: (f.numero_facture as string | null) ?? null,
    kind: f.kind as 'JOURS' | 'ABONNEMENT',
    jours: (f.jours as number | null) ?? null,
    periode: String(f.periode),
    montantGnf: Number(f.montant_gnf ?? 0),
    statut: f.statut as 'A_PAYER' | 'PAYEE' | 'ANNULEE' | 'REMBOURSEE',
    paiementEtat: (f.paiement_etat as 'EN_ATTENTE' | 'ECHEC' | null) ?? null,
    modePaiement: (f.mode_paiement as string | null) ?? null,
    payeLe: (f.paye_le as string | null) ?? null,
    creeLe: String(f.created_at),
    promotionId: (f.promotion_id as string | null) ?? null,
    titre: (one(f.promotions as never) as { title?: string } | undefined)?.title ?? null,
  }
}

/** La facture imprimable : la ligne, et qui la doit. */
async function factureImprimable(f: Record<string, unknown>) {
  const { data: ecole } = await asService()
    .from('institutions')
    .select('name, city, address, phone')
    .eq('id', String(f.institution_id))
    .maybeSingle()
  return {
    ...factureLue(f),
    ecole: {
      nom: (ecole?.name as string | null) ?? 'Établissement',
      ville: (ecole?.city as string | null) ?? null,
      adresse: (ecole?.address as string | null) ?? null,
      telephone: (ecole?.phone as string | null) ?? null,
    },
  }
}

/** Les factures de l'école, et ses réclamations avec la réponse de l'équipe. */
app.get('/promotions/factures', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const service = asService()
  const [{ data: factures }, { data: reclamations }] = await Promise.all([
    service
      .from('annonces_facturees')
      .select(COLONNES_FACTURE)
      .eq('institution_id', institutionId)
      .order('created_at', { ascending: false })
      .limit(50),
    service
      .from('reclamations_annonces')
      .select('id, facture_id, promotion_id, message, statut, reponse, created_at, resolue_le')
      .eq('institution_id', institutionId)
      .order('created_at', { ascending: false })
      .limit(20),
  ])
  return c.json({
    factures: ((factures ?? []) as unknown as Record<string, unknown>[]).map(factureLue),
    reclamations: ((reclamations ?? []) as Record<string, unknown>[]).map((r) => ({
      id: String(r.id),
      factureId: (r.facture_id as string | null) ?? null,
      promotionId: (r.promotion_id as string | null) ?? null,
      message: String(r.message),
      statut: r.statut as 'OUVERTE' | 'RESOLUE',
      reponse: (r.reponse as string | null) ?? null,
      creeLe: String(r.created_at),
      resolueLe: (r.resolue_le as string | null) ?? null,
    })),
  })
})

/** Une facture de l'école : l'écran de paiement l'interroge, la page imprimable la montre. */
app.get('/promotions/factures/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const { data: f } = await asService()
    .from('annonces_facturees')
    .select(COLONNES_FACTURE)
    .eq('id', c.req.param('id'))
    // Les siennes seulement : un identifiant deviné ne lit pas la facture d'une autre école.
    .eq('institution_id', institutionId)
    .maybeSingle()
  if (!f) return c.json({ error: 'Facture introuvable.' }, 404)
  return c.json({ ...(await factureImprimable(f as unknown as Record<string, unknown>)), sandbox: djomy?.isSandbox ?? false })
})

const paiementDeFactureSchema = z.object({
  method: z.enum(['OM', 'MOMO']),
  payerPhone: z.string().trim().min(8).max(20).optional(),
})

/**
 * Payer une facture d'annonce par Orange Money ou MTN MoMo (0121).
 *
 * Le même lanceur que les cours et les formules. Une demande qui attend déjà
 * sur le téléphone se rend telle quelle : deux demandes, deux paiements
 * possibles pour une seule facture.
 */
app.post('/promotions/factures/:id/payer', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const corps = paiementDeFactureSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Choisissez Orange Money ou MTN MoMo, et un numéro valide.' }, 422)

  const service = asService()
  const { data: lue } = await service
    .from('annonces_facturees')
    .select(COLONNES_FACTURE)
    .eq('id', c.req.param('id'))
    .eq('institution_id', institutionId)
    .maybeSingle()
  const f = lue as unknown as Record<string, unknown> | null
  if (!f) return c.json({ error: 'Facture introuvable.' }, 404)
  if (f.statut !== 'A_PAYER') {
    return c.json({ error: f.statut === 'PAYEE' ? 'Cette facture est déjà payée.' : 'Cette facture n’est plus à payer.' }, 409)
  }
  if (!djomy) {
    return c.json({ error: 'Le paiement en ligne est indisponible. L’équipe EduQuali vous contacte pour le régler.' }, 503)
  }

  if (
    f.paiement_etat === 'EN_ATTENTE'
    && f.provider_ref != null
    && !(await relancerLaDemande(String(f.provider_ref), f.updated_at))
  ) {
    return c.json({ id: f.id, payment: 'awaiting_confirmation', alreadyRequested: true, sandbox: djomy.isSandbox })
  }

  const lancement = await startPayment(c, {
    purchaseId: String(f.id),
    amount: Number(f.montant_gnf),
    method: corps.data.method,
    payerPhone: corps.data.payerPhone,
    courseTitle: 'Annonce',
    table: 'annonces_facturees',
    description:
      f.kind === 'ABONNEMENT'
        ? `Abonnement annonces EduQuali — ${String(f.periode)}`
        : `Annonce EduQuali — ${String(f.jours)} jour${Number(f.jours) > 1 ? 's' : ''}`,
  })
  if (lancement.payment !== 'none') {
    await service.from('annonces_facturees').update({ paiement_etat: 'EN_ATTENTE' }).eq('id', String(f.id))
  }
  return c.json({ id: f.id, ...lancement })
})

const reclamationSchema = z.object({
  factureId: z.string().trim().min(1).max(64).optional(),
  promotionId: z.string().trim().min(1).max(64).optional(),
  message: z.string().trim().min(10).max(1000),
})

/** Signaler un problème sur une annonce ou une facture ; l'équipe répond. */
app.post('/promotions/reclamations', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)

  const corps = reclamationSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Décrivez le problème en 10 caractères au moins.' }, 422)

  const service = asService()
  // La facture et l'annonce citées sont les siennes, ou rien n'est relié.
  const [facture, annonce] = await Promise.all([
    corps.data.factureId
      ? service.from('annonces_facturees').select('id').eq('id', corps.data.factureId).eq('institution_id', institutionId).maybeSingle()
      : Promise.resolve({ data: null }),
    corps.data.promotionId
      ? service.from('promotions').select('id').eq('id', corps.data.promotionId).eq('institution_id', institutionId).maybeSingle()
      : Promise.resolve({ data: null }),
  ])
  const { data, error } = await service
    .from('reclamations_annonces')
    .insert({
      institution_id: institutionId,
      facture_id: (facture.data?.id as string | undefined) ?? null,
      promotion_id: (annonce.data?.id as string | undefined) ?? null,
      message: corps.data.message,
    })
    .select('id')
    .single()
  if (error || !data) {
    console.error('[promotions] réclamation non enregistrée', error?.message)
    return c.json({ error: 'Votre message n’a pas pu être envoyé. Réessayez dans un instant.' }, 503)
  }
  return c.json({ id: data.id, statut: 'OUVERTE' }, 201)
})

app.get('/promotions/mine', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ promotions: [] })

  const { data, error } = await asService()
    .from('promotions')
    .select('id, title, message, media_paths, status, starts_at, ends_at, views, visibility, motif_refus')
    .eq('institution_id', institutionId)
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) {
    console.error('[promotions] lecture impossible', error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }

  return c.json({
    promotions: (data ?? []).map((p) => ({
      id: p.id,
      title: p.title,
      message: p.message,
      images: String(p.media_paths ?? '')
        .split(',')
        .filter((cle) => cle !== ''),
      status: p.status,
      startsAt: p.starts_at,
      endsAt: p.ends_at,
      views: typeof p.views === 'number' ? p.views : 0,
      visibility: p.visibility,
      motifRefus: p.motif_refus ?? null,
    })),
  })
})

/** Arrete une promotion avant son terme. */
app.post('/promotions/:id/end', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const institutionId = await institutionIdOf(userId)
  if (!institutionId) {
    return c.json({ error: 'Réservé à un établissement.' }, 403)
  }

  const service = asService()
  const { data, error } = await service
    .from('promotions')
    .update({ status: 'ENDED', ends_at: new Date().toISOString() })
    // Les deux conditions : la promotion, ET son proprietaire. Sans la
    // seconde, une ecole arreterait la mise en avant d'une autre.
    .eq('id', c.req.param('id'))
    .eq('institution_id', institutionId)
    .select('id')
    .maybeSingle()

  if (error) {
    console.error('[promotions] arret impossible', error)
    return c.json({ error: 'L’annonce n’a pas pu être retirée. Réessayez dans un instant.' }, 500)
  }
  if (!data) return c.json({ error: 'Promotion introuvable.' }, 404)

  return c.json({ id: data.id, status: 'ENDED' })
})

/**
 * Les etablissements dont quelqu'un fait partie.
 *
 * Deux liens, et deux seulement : un professeur sous contrat actif, et un
 * parent dont un enfant a une inscription acceptee. Ce sont les deux
 * relations que le produit sait etablir, et elles ont toutes les deux une
 * ligne en base — rien n'est devine.
 *
 * Une demande d'inscription **en attente** ne compte pas : une famille qui a
 * ecrit a six ecoles n'est pas pour autant dans la confidence des six.
 *
 * Rend une liste vide pour tout le monde d'autre, ce qui donne le bon defaut
 * sans cas particulier : le flux ne sert alors que les mises en avant
 * publiques.
 */
async function ecolesDeMesRelations(
  service: ReturnType<typeof asService>,
  userId: string,
): Promise<string[]> {
  // Il n'existe pas d'aide `studentIdOf` dans ce fichier : le motif y est
  // ecrit en ligne a deux endroits. On le suit plutot que d'en inventer une
  // troisieme forme.
  const teacherId = await teacherIdOf(userId)
  const { data: parent } = await service
    .from('students')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()
  const studentId = (parent?.id as string | undefined) ?? null

  const [contrats, inscriptions] = await Promise.all([
    teacherId
      ? service
          .from('work_contracts')
          .select('institution_id')
          .eq('teacher_id', teacherId)
          .eq('status', 'ACTIVE')
      : Promise.resolve({ data: [] as { institution_id: string }[] }),
    studentId
      ? service
          .from('enrolment_requests')
          .select('institution_id')
          .eq('student_id', studentId)
          .eq('status', 'ACCEPTED')
      : Promise.resolve({ data: [] as { institution_id: string }[] }),
  ])

  const ids = new Set<string>()
  for (const ligne of (contrats.data ?? []) as { institution_id: string }[]) {
    ids.add(ligne.institution_id)
  }
  for (const ligne of (inscriptions.data ?? []) as {
    institution_id: string
  }[]) {
    ids.add(ligne.institution_id)
  }
  return [...ids]
}

app.get('/promotions/feed', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const service = asService()

  /*
   * Tout le monde voit les annonces (28/12). La règle « payer, c'est ne plus
   * en voir » cachait « toute la communauté » à toutes les familles abonnées :
   * l'école payait une audience qu'on lui retirait. Levée à la demande du
   * propriétaire.
   */

  /*
   * --- La portee, depuis le 25/10 ------------------------------------
   *
   * Une mise en avant est **privee par defaut** (migration 0046). Privee ne
   * veut pas dire invisible : ca veut dire visible par les relations de
   * l'etablissement — ses professeurs sous contrat, et les familles dont un
   * enfant y est inscrit.
   *
   * Le defaut qui publie se decouvre toujours trop tard : une ecole qui
   * partage un conseil de classe a ses parents n'a pas demande que la ville
   * entiere le lise. L'inverse — un defaut qui cache — se decouvre tout de
   * suite, et se corrige d'une bascule.
   *
   * Les relations se lisent **ici** et non dans une politique RLS : le flux
   * passe par la cle de service, donc aucune politique ne s'applique. Les
   * calculer dans la requete demanderait un `or` sur deux sous-requetes, que
   * `postgrest` n'exprime pas, et un `rpc` de plus a fermer.
   */
  const relations = await ecolesDeMesRelations(service, userId)

  let requete = service
    .from('promotions')
    .select(
      'id, title, message, media_paths, views, institution_id, ends_at, ' +
        'institutions!inner ( name, city, type )',
    )
    .eq('status', 'ACTIVE')

  requete = relations.length > 0
    ? requete.or(
        `visibility.eq.PUBLIC,institution_id.in.(${relations.join(',')})`,
      )
    : requete.eq('visibility', 'PUBLIC')

  const { data: lues, error } = await requete
    // La moins vue d'abord : une promotion achetee ne doit pas rester derriere
    // une autre indefiniment. C'est l'etalement le plus simple qui soit juste.
    .order('views', { ascending: true })
    .limit(12)

  if (error) {
    console.error('[promotions] lecture impossible', error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }

  // Une annonce s'arrête à la fin achetée (28/12) : rien ne la passait à
  // ENDED, et une annonce de sept jours restait en ligne indéfiniment.
  const maintenant = Date.now()
  const data = ((lues ?? []) as unknown as Record<string, unknown>[])
    .filter((p) => !p.ends_at || Date.parse(String(p.ends_at)) > maintenant)
    .slice(0, 3)

  // Le premier média de chaque annonce, signé une heure (28/12) : l'écran
  // l'affiche, image ou vidéo.
  const medias = new Map<string, { url: string; type: 'image' | 'video' }>()
  if (documents) {
    for (const p of (data ?? []) as unknown as Record<string, unknown>[]) {
      const cle = String(p.media_paths ?? '').split(',')[0]
      if (!cle) continue
      const url = await documents
        .presign({ method: 'GET', key: cle, expiresInSeconds: 3600 })
        .catch(() => null)
      if (url) medias.set(String(p.id), { url, type: cle.endsWith('.mp4') ? 'video' : 'image' })
    }
  }

  return c.json({
    // Le typage de supabase-js ne traverse pas un `!inner` : il rend
    // `GenericStringError`. Le meme contournement qu'ailleurs dans ce fichier.
    promotions: ((data ?? []) as unknown as Record<string, unknown>[]).map((p) => {
      const lie = p.institutions as unknown
      const etablissement = (Array.isArray(lie) ? lie[0] : lie) as Record<
        string,
        unknown
      > | null
      return {
        id: p.id,
        title: p.title,
        message: p.message,
        // Le premier media seulement : une carte de tableau de bord n'affiche
        // qu'une image, et envoyer la liste entiere ferait telecharger le
        // reste pour rien sur une connexion lente.
        image: ((p.media_paths as string) ?? '').split(',')[0] || null,
        // Le premier média, lisible (28/12) : une adresse signée une heure, et son type.
        media: medias.get(String(p.id)) ?? null,
        institutionName: (etablissement?.name as string) ?? 'Établissement',
        institutionCity: (etablissement?.city as string) ?? null,
        institutionType: (etablissement?.type as string) ?? null,
      }
    }),
  })
})

/**
 * Compte un affichage.
 *
 * Une vue par personne et par jour : c'est `enregistrer_affichage` qui tient
 * l'unicite, et le compteur n'avance que si la vue etait nouvelle. Le
 * spectateur n'a aucun droit d'ecriture sur `promotions` — la politique le
 * reserve a l'etablissement — donc la fonction le fait pour lui, sous son
 * propre jeton pour que `auth.uid()` soit bien le sien.
 */
app.post('/promotions/:id/view', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asUser(tokenOf(c)).rpc(
    'enregistrer_affichage',
    { promo: c.req.param('id') },
  )

  if (error) {
    console.error('[promotions] affichage non compte', error)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  // `counted: false` n'est pas une erreur : la personne l'avait deja vue
  // aujourd'hui, ou la promotion n'est plus active.
  return c.json({ counted: data === true })
})

// --- Les groupes de discussion (04/10) --------------------------------------
//
// Un groupe par relation : un cours en direct, un contrat. L'appartenance est
// derivee par `est_membre_groupe()` cote Postgres et jamais stockee — l'acces
// suit la relation, donc il expire avec elle. Voir la migration 0027.
//
// Les trois routes lisent et ecrivent **sous le jeton du lecteur**, jamais sous
// la cle de service : c'est RLS qui decide qui voit quoi, et passer par la cle
// reviendrait a recopier la regle d'appartenance dans du TypeScript — une
// seconde definition qui finirait par s'ecarter de celle de la base.

/**
 * Les groupes de la personne, avec leur dernier message.
 *
 * `chat_groups` ne rend que les siens : la politique de select appelle
 * `est_membre_groupe`. On n'a donc rien a filtrer ici, et c'est voulu.
 */
app.get('/chat/groups', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  /*
   * --- Une seule lecture, depuis le 30/10 ----------------------------
   *
   * Cette route faisait deux requêtes et assemblait : les groupes, puis les
   * **deux cents** derniers messages tous groupes confondus, dont on
   * gardait le premier de chacun.
   *
   * Ce dernier point était un défaut silencieux : une personne dans sept
   * groupes bavards voyait les deux cents messages venir des deux plus
   * actifs, et les cinq autres s'affichaient « Pas encore de message »
   * alors qu'ils en avaient. Rien ne l'aurait signalé.
   *
   * `groupes_de` rend l'arbre, le dernier message **de chaque** groupe et
   * le compte de non-lus, en une lecture. Le compte de non-lus ne
   * s'exprime d'ailleurs pas en PostgREST : c'est un `count(*) where seq >
   * curseur`, par groupe.
   */
  const { data, error } = await asService().rpc('groupes_de', {
    p_user: userId,
  })

  if (error) {
    console.error('[chat] lecture des groupes impossible', error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }

  return c.json({ groups: data ?? [] })
})

/*
 * --- Rejoindre un groupe (20/12, migration 0103) ---------------------------
 *
 * L'élève sans groupe demande à rejoindre la classe d'un professeur ou celle
 * d'une école, comme on demande à entrer dans un clan. Celui qui a la classe
 * reçoit une notification, voit le profil et accepte. Accepter ajoute
 * l'élève à la classe ; le groupe s'ouvre alors à lui par la règle de
 * toujours (`est_membre_groupe`) — aucune appartenance n'est écrite à part.
 *
 * Le consentement de l'élève (0073) est tenu : la ligne n'entre dans la
 * classe que parce qu'il l'a demandé lui-même, et seule une demande à son
 * nom s'accepte.
 */
type CibleDeGroupe = 'CLASSE' | 'CLASSE_ECOLE'

interface GroupeARejoindre {
  kind: CibleDeGroupe
  source_id: string
  nom: string
  ecole: string | null
  ville: string | null
  professeurs: string[] | null
  matieres: string[] | null
  membres: number | null
  demande: string | null
}

interface DemandeDeGroupe {
  id: string
  user_id: string
  kind: CibleDeGroupe
  source_id: string
  statut: 'EN_ATTENTE' | 'ACCEPTEE'
  cree_le: string
}

/** Au-delà, l'élève attend une réponse : une demande n'est pas une annonce. */
const DEMANDES_EN_ATTENTE_MAX = 10

/** « Mariama B. » : le prénom et l'initiale, comme au classement. */
const nomCourt = (p: { first_name?: unknown; last_name?: unknown } | null | undefined) => {
  const prenom = String(p?.first_name ?? '').trim() || 'Un élève'
  const initiale = String(p?.last_name ?? '').trim().slice(0, 1)
  return initiale ? `${prenom} ${initiale}.` : prenom
}

/** Ceux qui décident : le professeur, ou l'école et les professeurs de la classe. */
async function decideursDe(kind: CibleDeGroupe, sourceId: string): Promise<string[]> {
  const service = asService()
  if (kind === 'CLASSE') {
    const { data } = await service.from('teachers').select('user_id').eq('id', sourceId).maybeSingle()
    return data?.user_id ? [data.user_id as string] : []
  }
  const [{ data: classe }, { data: matieres }] = await Promise.all([
    service.from('institution_classes').select('institution_id').eq('id', sourceId).maybeSingle(),
    service.from('institution_class_subjects').select('teacher_id').eq('class_id', sourceId),
  ])
  const idsProfs = ((matieres ?? []) as { teacher_id: string | null }[])
    .map((m) => m.teacher_id)
    .filter((id): id is string => Boolean(id))
  const [{ data: ecole }, { data: profs }] = await Promise.all([
    classe?.institution_id
      ? service.from('institutions').select('owner_id').eq('id', classe.institution_id as string).maybeSingle()
      : Promise.resolve({ data: null }),
    idsProfs.length > 0
      ? service.from('teachers').select('user_id').in('id', idsProfs)
      : Promise.resolve({ data: [] }),
  ])
  const ids = [
    (ecole as { owner_id?: string } | null)?.owner_id,
    ...((profs ?? []) as { user_id: string | null }[]).map((t) => t.user_id),
  ].filter((id): id is string => Boolean(id))
  return [...new Set(ids)]
}

/** Le nom du groupe, tel que la liste le montre. */
async function nomDeLaCible(kind: CibleDeGroupe, sourceId: string): Promise<string> {
  const service = asService()
  if (kind === 'CLASSE') {
    const { data: prof } = await service.from('teachers').select('user_id').eq('id', sourceId).maybeSingle()
    const { data: p } = prof?.user_id
      ? await service.from('profiles').select('first_name, last_name').eq('id', prof.user_id as string).maybeSingle()
      : { data: null }
    const nom = `${p?.first_name ?? ''} ${p?.last_name ?? ''}`.trim()
    return nom ? `Classe de ${nom}` : 'Classe'
  }
  const { data } = await service.from('institution_classes').select('name').eq('id', sourceId).maybeSingle()
  return (data?.name as string | undefined) ?? 'Classe'
}

async function demandeDe(id: string): Promise<DemandeDeGroupe | null> {
  const { data } = await asService()
    .from('demandes_de_groupe')
    .select('id, user_id, kind, source_id, statut, cree_le')
    .eq('id', id)
    .maybeSingle()
  return (data as DemandeDeGroupe | null) ?? null
}

/** Les classes que l'élève peut demander à rejoindre : sa ville d'abord. */
app.get('/chat/groupes-a-rejoindre', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const [{ data, error }, fiche] = await Promise.all([
    asService().rpc('groupes_a_rejoindre', { p_user: userId }),
    ficheEleve(userId),
  ])
  if (error) {
    console.error('[rejoindre] liste', error.message)
    return c.json({ error: 'La liste des groupes n’a pas pu être lue. Réessayez dans un instant.' }, 503)
  }
  const sienne = (fiche?.city ?? '').trim().toLowerCase()
  const groupes = ((data ?? []) as GroupeARejoindre[]).map((g) => ({
    kind: g.kind,
    sourceId: g.source_id,
    nom: g.nom,
    ecole: g.ecole,
    ville: g.ville,
    professeurs: (g.professeurs ?? []).filter(Boolean),
    matieres: (g.matieres ?? []).filter(Boolean),
    membres: g.membres ?? 0,
    demande: g.demande === 'EN_ATTENTE' ? ('EN_ATTENTE' as const) : null,
  }))
  const chezLui = (ville: string | null) => Number(Boolean(sienne) && (ville ?? '').trim().toLowerCase() === sienne)
  groupes.sort(
    (a, b) => chezLui(b.ville) - chezLui(a.ville) || b.membres - a.membres || a.nom.localeCompare(b.nom, 'fr'),
  )
  return c.json({ groupes })
})

const demandeDeGroupeSchema = z.object({
  kind: z.enum(['CLASSE', 'CLASSE_ECOLE']),
  sourceId: z.string().min(1).max(100),
})

/** L'élève demande ; ceux qui décident sont prévenus, une fois. */
app.post('/chat/demandes', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const corps = demandeDeGroupeSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)
  const { kind, sourceId } = corps.data

  const service = asService()
  const { data: profil } = await service
    .from('profiles')
    .select('role, first_name, last_name')
    .eq('id', userId)
    .maybeSingle()
  if (profil?.role !== 'STUDENT') return c.json({ error: 'Réservé aux comptes élèves.' }, 403)

  // La cible doit être dans SA liste : vérifiée ou publique, et pas déjà à lui.
  const { data: liste, error } = await service.rpc('groupes_a_rejoindre', { p_user: userId })
  if (error) {
    console.error('[rejoindre] liste', error.message)
    return c.json({ error: 'La demande n’a pas pu être envoyée. Réessayez dans un instant.' }, 503)
  }
  const cible = ((liste ?? []) as GroupeARejoindre[]).find((g) => g.kind === kind && g.source_id === sourceId)
  if (!cible) return c.json({ error: 'Ce groupe ne reçoit pas de demande.' }, 404)
  if (cible.demande === 'EN_ATTENTE') return c.json({ demande: 'EN_ATTENTE', deja: true })

  const { count } = await service
    .from('demandes_de_groupe')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('statut', 'EN_ATTENTE')
  if ((count ?? 0) >= DEMANDES_EN_ATTENTE_MAX) {
    return c.json({
      error: `Vous avez déjà ${DEMANDES_EN_ATTENTE_MAX} demandes en attente. Une réponse arrive avant d’en envoyer d’autres.`,
    }, 429)
  }

  const { data: demande, error: erreurEcriture } = await service
    .from('demandes_de_groupe')
    .upsert(
      {
        user_id: userId,
        kind,
        source_id: sourceId,
        statut: 'EN_ATTENTE',
        cree_le: new Date().toISOString(),
        decide_le: null,
        decide_par: null,
      },
      { onConflict: 'user_id,kind,source_id' },
    )
    .select('id')
    .single()
  if (erreurEcriture || !demande) {
    console.error('[rejoindre] ecriture', erreurEcriture)
    return c.json({ error: 'La demande n’a pas pu être envoyée. Réessayez.' }, 500)
  }

  const decideurs = await decideursDe(kind, sourceId)
  if (decideurs.length > 0) {
    const { error: erreurNotif } = await service.from('notifications').insert(
      decideurs.map((u) => ({
        id: crypto.randomUUID(),
        user_id: u,
        kind: 'DEMANDE_GROUPE',
        title: 'Demande pour rejoindre votre classe',
        body: `${nomCourt(profil)} demande à rejoindre ${cible.nom}.`,
        route: `/demandes-groupe/${demande.id as string}`,
      })),
    )
    if (erreurNotif) console.error('[rejoindre] notification', erreurNotif.message)
  }
  return c.json({ demande: 'EN_ATTENTE', deja: false })
})

/** Le profil de l'élève qui demande, pour celui qui décide. */
app.get('/chat/demandes/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const demande = await demandeDe(c.req.param('id'))
  if (!demande) return c.json({ error: 'Demande introuvable.' }, 404)
  if (!(await decideursDe(demande.kind, demande.source_id)).includes(userId)) {
    return c.json({ error: 'Cette demande ne vous est pas adressée.' }, 403)
  }

  const service = asService()
  const [{ data: profil }, fiche, nom] = await Promise.all([
    service.from('profiles').select('first_name, last_name, created_at').eq('id', demande.user_id).maybeSingle(),
    ficheEleve(demande.user_id),
    nomDeLaCible(demande.kind, demande.source_id),
  ])
  const { data: niveau } = fiche?.level_id
    ? await service.from('levels').select('name').eq('id', fiche.level_id).maybeSingle()
    : { data: null }
  return c.json({
    id: demande.id,
    statut: demande.statut,
    envoyeeLe: demande.cree_le,
    groupe: { kind: demande.kind, nom },
    eleve: {
      nom: nomCourt(profil),
      niveau: (niveau?.name as string | undefined) ?? null,
      ville: fiche?.city ?? null,
      inscritLe: (profil?.created_at as string | undefined) ?? null,
    },
  })
})

/** Accepter : l'élève entre dans la classe, et le groupe s'ouvre à lui. */
app.post('/chat/demandes/:id/accepter', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const demande = await demandeDe(c.req.param('id'))
  if (!demande) return c.json({ error: 'Demande introuvable.' }, 404)
  if (!(await decideursDe(demande.kind, demande.source_id)).includes(userId)) {
    return c.json({ error: 'Cette demande ne vous est pas adressée.' }, 403)
  }
  if (demande.statut === 'ACCEPTEE') return c.json({ statut: 'ACCEPTEE', deja: true })

  const service = asService()
  const { data: profil } = await service
    .from('profiles')
    .select('first_name, last_name')
    .eq('id', demande.user_id)
    .maybeSingle()
  const nomEleve = `${profil?.first_name ?? ''} ${profil?.last_name ?? ''}`.trim() || 'Élève'
  const table = demande.kind === 'CLASSE' ? 'teacher_students' : 'institution_class_students'
  const colonne = demande.kind === 'CLASSE' ? 'teacher_id' : 'class_id'

  // Déjà invité dans cette classe : on active la ligne plutôt que d'en doubler.
  const { data: lignes } = await service
    .from(table)
    .select('id, status')
    .eq(colonne, demande.source_id)
    .eq('student_user_id', demande.user_id)
  const vivante = ((lignes ?? []) as { id: string; status: string }[]).find((l) => l.status !== 'ENDED')
  const { error } = vivante
    ? await service.from(table).update({ status: 'ACTIVE' }).eq('id', vivante.id)
    : await service.from(table).insert({
        [colonne]: demande.source_id,
        student_name: nomEleve,
        student_user_id: demande.user_id,
        added_by: userId,
        status: 'ACTIVE',
      })
  if (error && error.code !== '23505') {
    console.error('[rejoindre] ajout a la classe', error)
    return c.json({ error: 'L’élève n’a pas pu être ajouté. Réessayez.' }, 500)
  }

  const nom = await nomDeLaCible(demande.kind, demande.source_id)
  if (demande.kind === 'CLASSE') await assurerGroupe('CLASSE', demande.source_id, nom)

  await service
    .from('demandes_de_groupe')
    .update({ statut: 'ACCEPTEE', decide_le: new Date().toISOString(), decide_par: userId })
    .eq('id', demande.id)
  await service.from('notifications').insert({
    id: crypto.randomUUID(),
    user_id: demande.user_id,
    kind: 'DEMANDE_GROUPE_ACCEPTEE',
    title: `Vous avez rejoint ${nom}`,
    body: 'Le groupe de la classe est ouvert dans vos messages.',
    route: '/discussions',
  })
  return c.json({ statut: 'ACCEPTEE', deja: false })
})

/**
 * Marquer un groupe comme lu.
 *
 * Le client envoie le `seq` du dernier message qu'il affiche. Le curseur ne
 * **recule** jamais : deux écrans ouverts, ou deux réponses dans le
 * désordre, et des messages déjà lus redeviendraient non lus. Une pastille
 * qui revient sans raison apprend à l'ignorer, et c'est la seule chose qu'on
 * ne peut pas se permettre avec un signal dont tout l'intérêt est qu'on y
 * croie.
 */
const luSchema = z.object({ seq: z.number().int().min(0) })

app.post('/chat/groups/:id/lu', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const corps = luSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const { data, error } = await asService().rpc('marquer_lu', {
    p_groupe: c.req.param('id'),
    p_user: userId,
    p_seq: corps.data.seq,
  })

  if (error) {
    // `42501` vient de la fonction : ce groupe n'est pas le sien.
    const refuse = error.code === '42501' || /inaccessible/.test(error.message)
    if (refuse) return c.json({ error: 'Groupe inaccessible.' }, 403)
    console.error('[chat] marquage impossible', error.message)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 503)
  }

  return c.json({ lastSeq: data })
})

/**
 * Les messages d'un groupe, du plus ancien au plus recent.
 *
 * Pagine par le haut (`before`) : une discussion se lit par le bas, et on
 * remonte. Cinquante a la fois — assez pour remplir un ecran deux fois, pas
 * assez pour faire attendre sur un reseau lent.
 */
app.get('/chat/groups/:id/messages', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const db = asUser(tokenOf(c))
  const groupId = c.req.param('id')
  const avant = c.req.query('before')
  const depuis = Number(c.req.query('since') ?? 0)

  let requete = db
    .from('chat_messages')
    .select(
      'id, group_id, author_id, body, created_at, client_id, seq, '
        + 'piece_cle, piece_type, piece_nom, piece_taille, piece_mime, '
        + 'assignments ( id, title, kind, exercise_kind, max_score )',
    )
    .eq('group_id', groupId)

  /*
   * --- Deux lectures, et la premiere est neuve (27/10) ----------------
   *
   * **En delta** (`?since=<seq>`) : ce qui suit, par ordre croissant. C'est
   * la lecture que le telephone fait toutes les dix secondes, et elle passe
   * de 14,5 Ko a une vingtaine d'octets quand rien n'a bouge.
   *
   * L'idee vient d'*Iris*, la file de synchronisation de Messenger : une
   * suite totalement ordonnee et un curseur par lecteur. Meta a publie
   * −40 % de donnees hors media sur ce seul changement.
   *
   * **Par page vers le passe** (`?before=<date>`, ou rien) : les cinquante
   * derniers, par date decroissante. C'est le comportement d'avant, garde
   * tel quel — le site l'attend et n'a pas a changer en meme temps.
   *
   * Pourquoi `seq` et pas `created_at` pour le delta : `created_at` a des
   * egalites. Deux messages dans la meme milliseconde portent la meme date,
   * et un curseur sur la date en saute un **definitivement et en silence**.
   * Voir la migration 0050, qui ne parle que de cela.
   */
  if (depuis > 0) {
    requete = requete
      .gt('seq', depuis)
      .order('seq', { ascending: true })
      .limit(200)
  } else {
    requete = requete.order('created_at', { ascending: false }).limit(50)
    if (avant) requete = requete.lt('created_at', avant)
  }

  const { data: brutes, error } = await requete
  if (error) {
    console.error('[chat] lecture des messages impossible', error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }

  // `select` concatene : voir la note au-dessus de `COLONNES_DEVOIR`.
  const messages = (brutes ?? []) as unknown as Record<string, unknown>[]

  // Un groupe dont on n'est pas membre rend zero message, pas une erreur :
  // c'est RLS qui filtre, et il n'a pas a dire si le groupe existe.
  const auteurs = [
    ...new Set(messages.map((m) => m.author_id as string)),
  ]
  const noms = new Map<string, { name: string; role: string }>()
  if (auteurs.length > 0) {
    // Sous la cle de service, et pour une seule raison : `profiles` est ferme
    // a tout le monde sauf son proprietaire, or afficher « Fatoumata » plutot
    // qu'un identifiant est le minimum d'une discussion. Seuls le prenom et le
    // role sortent — ni telephone, ni adresse.
    const { data: profils } = await asService()
      .from('profiles')
      .select('id, first_name, role')
      .in('id', auteurs)
    for (const profil of profils ?? []) {
      noms.set(profil.id as string, {
        name: (profil.first_name as string) ?? 'Quelqu’un',
        role: (profil.role as string) ?? 'STUDENT',
      })
    }
  }

  /*
   * L'exercice joint, s'il y en a un.
   *
   * Lu dans la meme requete que le message : un second appel par message
   * ferait cinquante requetes pour peindre une discussion, sur une connexion
   * guineenne. La politique de `assignments` (0047) ouvre les devoirs d'un
   * professeur a ses eleves, donc l'embarquement sort naturellement vide pour
   * quelqu'un qui n'y a pas droit — et le message reste lisible sans sa
   * piece, ce qui est le bon degrade.
   */
  const exerciceDe = (m: Record<string, unknown>) => {
    const lie = m.assignments as unknown
    const devoir = (Array.isArray(lie) ? lie[0] : lie) as Record<
      string,
      unknown
    > | null
    if (!devoir) return null
    return {
      id: devoir.id,
      title: devoir.title,
      kind: devoir.kind,
      exerciseKind: devoir.exercise_kind ?? null,
      maxScore: devoir.max_score,
    }
  }

  /*
   * La pièce jointe (25/12) : une adresse de lecture signée une heure. La
   * clé est revérifiée ici, en plus de la contrainte de 0112 : on ne signe
   * jamais rien hors du dossier du groupe et de l'auteur.
   */
  const pieces = new Map<string, Record<string, unknown>>()
  for (const m of messages) {
    const cle = typeof m.piece_cle === 'string' ? m.piece_cle : null
    if (!cle || !documents) continue
    if (!cle.startsWith(`messages/${groupId}/${String(m.author_id)}/`) || cle.includes('..')) continue
    pieces.set(String(m.id), {
      type: m.piece_type,
      nom: m.piece_nom ?? null,
      taille: m.piece_taille ?? null,
      mime: m.piece_mime ?? null,
      url: await documents.presign({ method: 'GET', key: cle, expiresInSeconds: 3600 }),
    })
  }

  return c.json({
    messages: messages
      .map((m) => ({
        exercise: exerciceDe(m),
        piece: pieces.get(String(m.id)) ?? null,
        id: m.id,
        /*
         * La sequence, rendue au client.
         *
         * Il en garde le maximum **par groupe, dans sa base locale** et le
         * renvoie en `?since=`. Gardee dans l'etat de l'ecran, elle serait
         * perdue a la fermeture et la conversation entiere repartirait a
         * chaque ouverture — exactement ce qu'on cherche a eviter.
         */
        seq: Number(m.seq ?? 0),
        // L'identifiant que le client avait donne, renvoye tel quel : c'est
        // ainsi qu'un telephone retire de sa file d'attente **exactement** le
        // bon message, au lieu de comparer des textes.
        clientId: m.client_id ?? null,
        groupId: m.group_id,
        authorId: m.author_id,
        authorName: noms.get(m.author_id as string)?.name ?? 'Quelqu’un',
        authorRole: noms.get(m.author_id as string)?.role ?? 'STUDENT',
        body: m.body,
        sentAt: m.created_at,
      }))
      // Rendus dans l'ordre de lecture, apres avoir ete pris dans l'ordre
      // inverse : c'est la seule facon de prendre les cinquante *derniers*.
      .reverse(),
  })
})

/**
 * Déposer une pièce jointe dans une discussion (25/12) : une photo, un
 * fichier ou un message vocal. Même mécanisme que l'image d'une étape de
 * quiz : une adresse signée dix minutes, le navigateur envoie directement à
 * R2. Il faut être membre du groupe (`est_membre_groupe`).
 */
const PIECES_DU_CHAT: Record<'IMAGE' | 'AUDIO' | 'FICHIER', { types: Record<string, string>; max: number }> = {
  IMAGE: { types: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }, max: 5 * 1024 * 1024 },
  AUDIO: {
    types: { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/aac': 'aac' },
    max: 5 * 1024 * 1024,
  },
  FICHIER: {
    types: {
      'application/pdf': 'pdf',
      'application/msword': 'doc',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
      'application/vnd.ms-excel': 'xls',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
      'application/vnd.ms-powerpoint': 'ppt',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
      'text/plain': 'txt',
      'image/jpeg': 'jpg',
      'image/png': 'png',
    },
    max: 10 * 1024 * 1024,
  },
}

app.post('/chat/groups/:id/pieces', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  if (!documents) return c.json({ error: 'Le dépôt de fichiers est indisponible pour le moment.' }, 503)

  const groupId = c.req.param('id')
  const { data: membre } = await asService().rpc('est_membre_groupe', { groupe: groupId, qui: userId })
  if (membre !== true) return c.json({ error: 'Vous ne faites plus partie de ce groupe.' }, 403)

  const corps = await c.req
    .json<{ type?: unknown; contentType?: unknown; sizeBytes?: unknown }>()
    .catch(() => ({}) as { type?: unknown; contentType?: unknown; sizeBytes?: unknown })
  const genre = PIECES_DU_CHAT[String(corps.type) as keyof typeof PIECES_DU_CHAT]
  if (!genre) return c.json({ error: 'Type de pièce inconnu.' }, 422)
  // Le type sans ses paramètres : « audio/webm;codecs=opus » est un webm.
  const mime = String(corps.contentType ?? '').split(';')[0]!.trim()
  const extension = genre.types[mime]
  if (!extension) {
    return c.json({ error: 'Ce format n’est pas accepté. Envoyez une photo, un PDF, un document Office ou un message vocal.' }, 422)
  }
  const taille = typeof corps.sizeBytes === 'number' ? corps.sizeBytes : 0
  if (taille <= 0 || taille > genre.max) {
    return c.json({ error: `Le fichier doit peser moins de ${Math.round(genre.max / 1024 / 1024)} Mo.` }, 422)
  }

  const cle = `messages/${groupId}/${userId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${extension}`
  const url = await documents.presign({ method: 'PUT', key: cle, expiresInSeconds: 600 })
  return c.json({ key: cle, uploadUrl: url, expiresInSeconds: 600 })
})

const chatEnvoiSchema = z.object({
  body: z.string().min(1).max(2000),
  // Un exercice joint, facultatif. L'identifiant seul : le contenu vit dans
  // `assignments`, et le recopier dans le message en ferait deux versions
  // dont une se fige le jour ou le professeur corrige l'enonce.
  assignmentId: z.string().min(1).optional(),
  /*
   * L'identifiant que le client a donne a son message (27/10).
   *
   * **Facultatif**, et c'est voulu : le site n'en envoie pas encore, et
   * l'exiger casserait sa messagerie le temps qu'il soit mis a jour. Un
   * message sans `clientId` se comporte exactement comme avant.
   *
   * Ce qu'il apporte : le serveur voit deux requetes identiques, mais seul le
   * telephone sait qu'il **reessaie**. Sur un reseau guineen, un delai
   * depasse est le cas courant — le texte revient dans le champ, la personne
   * appuie encore, et le message partait deux fois.
   */
  clientId: z.string().min(8).max(64).optional(),
  /*
   * La pièce jointe (25/12), déjà déposée par `POST /chat/groups/:id/pieces`.
   * Sa clé doit être dans le dossier du groupe et de l'auteur (revérifié
   * ci-dessous, et par la contrainte de 0112).
   */
  piece: z
    .object({
      cle: z.string().min(10).max(300),
      type: z.enum(['IMAGE', 'AUDIO', 'FICHIER']),
      nom: z.string().trim().max(200).optional(),
      taille: z.number().int().min(1).max(10 * 1024 * 1024).optional(),
      mime: z.string().max(100).optional(),
    })
    .optional(),
})

/**
 * Ecrire dans un groupe.
 *
 * L'auteur vient du jeton, jamais du corps : `author_id = auth.uid()` est dans
 * la politique d'insertion, donc ecrire au nom d'un autre est refuse par la
 * base et non par une verification qu'on pourrait oublier ici.
 */
app.post('/chat/groups/:id/messages', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const corps = chatEnvoiSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Message vide ou trop long.' }, 400)

  const db = asUser(tokenOf(c))
  const groupId = c.req.param('id')

  const piece = corps.data.piece
  if (piece && (!piece.cle.startsWith(`messages/${groupId}/${userId}/`) || piece.cle.includes('..'))) {
    return c.json({ error: 'Cette pièce jointe n’est pas la vôtre.' }, 403)
  }

  /*
   * L'exercice joint doit etre **le sien**.
   *
   * La politique de lecture de `assignments` ouvre les devoirs d'un
   * professeur a tous ses eleves (0047), ce qui est voulu : un eleve doit
   * pouvoir ouvrir l'exercice qu'on lui partage. Mais cela veut dire qu'un
   * eleve pourrait coller dans le groupe un exercice qu'il n'a pas ecrit, et
   * qu'un professeur pourrait y coller celui d'un collegue.
   *
   * La cle etrangere ne dit rien de la propriete, et il n'existe pas de
   * politique d'insertion sur `chat_messages` qui puisse l'exprimer : elle
   * porterait sur une colonne d'une autre table. Donc le controle est ici,
   * explicitement, et il refuse plutot que d'ignorer la piece jointe — une
   * piece silencieusement perdue est pire qu'un refus.
   */
  if (corps.data.assignmentId) {
    const teacherId = await teacherIdOf(userId)
    const { data: devoir } = await db
      .from('assignments')
      .select('id, teacher_id')
      .eq('id', corps.data.assignmentId)
      .maybeSingle()

    if (!devoir || !teacherId || devoir.teacher_id !== teacherId) {
      return c.json(
        { error: 'Cet exercice n\u2019est pas le vôtre.' },
        403,
      )
    }
  }

  const { data: ligne, error } = await db
    .from('chat_messages')
    .insert({
      group_id: groupId,
      author_id: userId,
      body: corps.data.body.trim(),
      assignment_id: corps.data.assignmentId ?? null,
      client_id: corps.data.clientId ?? null,
      ...(piece
        ? {
            piece_cle: piece.cle,
            piece_type: piece.type,
            piece_nom: piece.nom ?? null,
            piece_taille: piece.taille ?? null,
            piece_mime: piece.mime ?? null,
          }
        : {}),
    })
    .select('id, created_at')
    .maybeSingle()

  /*
   * --- Le reessai, et pourquoi il ne rend PAS une erreur ------------
   *
   * `23505` sur `chat_messages_client_idx` (migration 0049) veut dire : ce
   * message est deja la. C'est un reessai, pas une faute.
   *
   * On relit la ligne et on rend **la meme reponse qu'un premier envoi
   * reussi**. Un reessai doit etre indiscernable d'une reussite : rendre un
   * 409 ferait reessayer encore, et afficher une erreur sur un message qui
   * est bien arrive est la pire des deux fautes possibles ici.
   */
  if (error?.code === '23505' && corps.data.clientId) {
    const { data: deja } = await db
      .from('chat_messages')
      .select('id, created_at')
      .eq('group_id', groupId)
      .eq('author_id', userId)
      .eq('client_id', corps.data.clientId)
      .maybeSingle()

    if (deja) {
      return c.json({ id: deja.id, sentAt: deja.created_at, repris: true })
    }
  }

  if (error) {
    // `42501` : la politique a refuse. Le compte n'est pas membre — place
    // annulee, contrat termine. Le dire franchement vaut mieux qu'une erreur
    // technique, parce que c'est une situation normale.
    if (error.code === '42501') {
      return c.json({ error: 'Vous ne faites plus partie de ce groupe.' }, 403)
    }
    console.error('[chat] envoi impossible', error)
    return c.json({ error: 'L’envoi n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  // Remonter le groupe dans la liste. Sous la cle de service : `chat_groups`
  // n'a aucune politique d'ecriture, a dessein — un client qui pourrait la
  // modifier pourrait se renommer un groupe. Ici le serveur ne touche qu'une
  // date, et seulement apres que la base a accepte le message.
  await asService()
    .from('chat_groups')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', groupId)

  return c.json({ id: ligne?.id, sentAt: ligne?.created_at })
})

// --- La boutique (D2) -------------------------------------------------------

/**
 * Le catalogue, et ou l'on en est.
 *
 * Le solde et la distance au lot suivant partent avec le catalogue, en une
 * seule reponse : trois appels pour peindre un ecran, sur une connexion
 * guineenne, ce sont trois occasions d'afficher la page a moitie.
 */
app.get('/shop/items', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const db = asUser(tokenOf(c))

  const { data: lots, error } = await db
    .from('shop_items')
    .select(
      'id, name, summary, image, points_price, value_gnf, stock, kind, draws_at',
    )
    .eq('active', true)
    .order('position', { ascending: true })

  if (error) return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)

  // RLS limite la vue des soldes a sa propre ligne : pas de ligne = zero point.
  const { data: solde } = await db
    .from('point_balances')
    .select('balance')
    .maybeSingle()
  const balance = (solde?.balance as number) ?? 0

  const progression = shopProgress(
    balance,
    (lots ?? []).map((lot) => ({
      id: lot.id as string,
      pointsPrice: lot.points_price as number,
      stock: lot.stock as number,
    })),
  )

  // Les lots mis de cote, dans le meme appel : un second aller-retour pour
  // savoir quels coeurs allumer ferait apparaitre la liste puis les coeurs,
  // ce qui se lit comme un defaut d'affichage.
  const { data: favoris } = await db.from('shop_favorites').select('item_id')
  const misDeCote = new Set((favoris ?? []).map((f) => f.item_id as string))

  // Combien de mises par tirage, pour que l'ecran puisse dire « vous avez trois
  // chances » plutot que de laisser compter.
  const { data: mises } = await db
    .from('redemptions')
    .select('item_id')
    .eq('kind', 'RAFFLE')
    .eq('status', 'PENDING')
  const chances = new Map<string, number>()
  for (const mise of mises ?? []) {
    const cle = mise.item_id as string
    chances.set(cle, (chances.get(cle) ?? 0) + 1)
  }

  return c.json({
    balance,
    nextId: progression.nextId,
    missing: progression.missing,
    items: (lots ?? []).map((lot) => ({
      ...lot,
      affordable: progression.affordable.includes(lot.id as string),
      favorite: misDeCote.has(lot.id as string),
      entries: chances.get(lot.id as string) ?? 0,
    })),
  })
})

/**
 * Les lots mis de cote, avec leur fiche.
 *
 * Sert l'accueil, qui les affiche sans ouvrir la boutique : la jointure se fait
 * ici plutot que de demander a l'ecran de croiser deux listes.
 */
app.get('/shop/favorites', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asUser(tokenOf(c))
    .from('shop_favorites')
    .select(
      'item_id, created_at, shop_items ( id, name, summary, image, points_price, value_gnf, stock )',
    )
    .order('created_at', { ascending: false })
    .limit(20)

  if (error) return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)

  return c.json({
    items: (data ?? [])
      .map((ligne) => ligne.shop_items)
      .filter((lot) => lot != null),
  })
})

/**
 * Mettre un lot de cote, ou l'en retirer.
 *
 * `PUT` et `DELETE` plutot qu'une bascule : les deux sont **idempotents**. Un
 * telephone qui reessaie apres une coupure ne doit pas eteindre le coeur qu'il
 * venait d'allumer, ce qu'une bascule ferait exactement une fois sur deux.
 */
app.put('/shop/items/:id/favorite', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { error } = await asUser(tokenOf(c))
    .from('shop_favorites')
    .upsert(
      { user_id: userId, item_id: c.req.param('id') },
      { onConflict: 'user_id,item_id' },
    )

  if (error) return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 500)
  return c.json({ favorite: true })
})

app.delete('/shop/items/:id/favorite', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { error } = await asUser(tokenOf(c))
    .from('shop_favorites')
    .delete()
    .eq('user_id', userId)
    .eq('item_id', c.req.param('id'))

  if (error) return c.json({ error: 'La suppression n’a pas abouti. Réessayez dans un instant.' }, 500)
  return c.json({ favorite: false })
})

/**
 * Echanger ses points contre un lot.
 *
 * Tout le travail est dans `redeem_shop_item`, cote base : verifier le solde,
 * debiter le journal et decrementer le stock doivent tenir dans une seule
 * instruction. Fait ici en trois requetes, deux demandes simultanees — un
 * telephone qui reessaie apres une coupure — passeraient toutes deux la
 * verification et debiteraient deux fois.
 *
 * La fonction est appelee **sous le jeton de l'appelant** : elle lit `auth.uid()`
 * pour savoir qui echange. Avec la cle de service, `auth.uid()` serait nul et
 * l'echange serait refuse — ce qui est la bonne facon d'echouer.
 */
app.post('/shop/items/:id/redeem', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asUser(tokenOf(c)).rpc('redeem_shop_item', {
    item: c.req.param('id'),
  })

  if (error) {
    console.error('[boutique] echange impossible', error)
    return c.json({ error: 'L’échange n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  const resultat = Array.isArray(data) ? data[0] : data
  if (resultat?.redemption_id) {
    return c.json({ redemptionId: resultat.redemption_id })
  }

  /*
   * Un refus est une reponse, pas une panne.
   *
   * Les motifs sont traduits ici et non dans la base : la base dit ce qui s'est
   * passe, l'API dit ce que la personne doit lire. « NOT_ENOUGH_POINTS » affiche
   * tel quel serait du jargon sur un ecran d'enfant.
   */
  const motifs: Record<string, string> = {
    NOT_ENOUGH_POINTS: 'Il vous manque des points pour ce lot.',
    OUT_OF_STOCK: 'Ce lot vient d’être pris. Il revient bientôt.',
    UNKNOWN_ITEM: 'Ce lot n’existe plus.',
    DRAW_CLOSED: 'Le tirage de ce lot est déjà passé.',
    NOT_SIGNED_IN: 'Connectez-vous.',
  }
  const motif = String(resultat?.reason ?? 'UNKNOWN_ITEM')
  return c.json({ error: motifs[motif] ?? 'Échange refusé.', reason: motif }, 409)
})

/** Ses propres demandes, en cours ou traitees. */
app.get('/shop/redemptions', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asUser(tokenOf(c))
    .from('redemptions')
    .select('id, item_id, points_spent, status, requested_at, note')
    .order('requested_at', { ascending: false })
    .limit(20)

  if (error) return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  return c.json({ redemptions: data ?? [] })
})

/**
 * Les tests proposes en concours, dans l'ordre de rotation.
 *
 * Les tests de niveau universitaire (`_l1`, `_l2`) sont ecartes : un concours
 * hebdomadaire s'adresse aux eleves, et proposer un test de L2 a un collegien
 * donnerait une page de zeros et plus personne la semaine suivante.
 */
const TESTS_DE_CONCOURS = [
  'test_math_lycee',
  'test_fran_lycee',
  'test_angl_lycee',
]

/** Ce que gagne le premier d'un concours hebdomadaire. */
const ENJEU_HEBDOMADAIRE = 100

/**
 * Le cycle des concours : fermer ceux qui sont echus, ouvrir celui de la semaine.
 *
 * --- Pourquoi un seul point d'entree pour les deux ----------------------
 *
 * Les deux gestes vont ensemble : un concours qui se termine doit distribuer ses
 * points, et la semaine suivante doit en proposer un autre. Separes, on
 * deploierait un cron qui ouvre sans jamais fermer — des concours qui
 * s'accumulent et ne recompensent personne, ce qui est exactement l'etat du
 * 03/10 avant ce code.
 *
 * --- Rejouable, et c'est la propriete qui compte -----------------------
 *
 * Le cron tourne chaque nuit. La fenetre de la semaine est **derivee de la
 * date** (`weekWindow`), donc mardi et mercredi calculent le meme `opens_at` :
 * il suffit de regarder s'il existe deja. Et la fermeture reconnait les
 * concours deja payes a leur `reference` dans le journal. Une execution manquee
 * se rattrape au passage suivant, sans etat a reparer.
 */
async function cycleContests(now: Date = new Date()): Promise<{
  closed: number
  awarded: number
  opened: string | null
}> {
  const service = asService()
  const maintenant = now.toISOString()
  let closed = 0
  let awarded = 0

  // --- Fermer ce qui est echu ---------------------------------------------
  const { data: echus } = await service
    .from('contests')
    .select('id, title, points_prize')
    .lt('closes_at', maintenant)
    // Une quinzaine suffit : au-dela, c'est un rattrapage et le passage suivant
    // prendra la suite. Tout traiter d'un coup depasserait le temps processeur
    // du Worker un lendemain de panne.
    .order('closes_at', { ascending: false })
    .limit(15)

  for (const concours of echus ?? []) {
    const reference = `contest:${concours.id}`

    const { data: deja } = await service
      .from('point_ledger')
      .select('id')
      .eq('reference', reference)
      .limit(1)
    if ((deja ?? []).length > 0) continue

    const { data: participations } = await service
      .from('contest_entries')
      .select('user_id, score, started_at, submitted_at')
      .eq('contest_id', concours.id)

    const ecritures = closingEntries(
      concours.id as string,
      concours.title as string,
      (concours.points_prize as number) ?? 0,
      (participations ?? []).map((p) => ({
        userId: p.user_id as string,
        score: p.score as number | null,
        startedAt: p.started_at as string,
        submittedAt: p.submitted_at as string | null,
      })),
    )

    // Un concours sans copie rendue n'est pas une erreur : personne n'a joue.
    // Il reste « non paye », et le passage suivant le reverra sans rien faire.
    if (ecritures.length === 0) continue

    const { error } = await service.from('point_ledger').insert(ecritures)
    if (error) {
      console.error(`[concours] attribution impossible ${concours.id}`, error)
      continue
    }
    closed += 1
    awarded += ecritures.length
  }

  // --- Ouvrir celui de la semaine ----------------------------------------
  const fenetre = weekWindow(now)
  const { data: dejaOuvert } = await service
    .from('contests')
    .select('id')
    .eq('opens_at', fenetre.opensAt)
    .limit(1)

  if ((dejaOuvert ?? []).length > 0) {
    return { closed, awarded, opened: null }
  }

  const testId = testForWeek(fenetre.opensAt, TESTS_DE_CONCOURS)
  if (!testId) return { closed, awarded, opened: null }

  // Le test doit exister : sur une base dont le referentiel n'est pas seme,
  // inserer echouerait sur la cle etrangere et le cron se plaindrait chaque
  // nuit sans que personne ne sache pourquoi.
  const { data: test } = await service
    .from('tests')
    .select('id')
    .eq('id', testId)
    .maybeSingle()
  if (!test) {
    console.warn(`[concours] test ${testId} absent : aucun concours ouvert`)
    return { closed, awarded, opened: null }
  }

  const semaine = fenetre.opensAt.slice(0, 10)
  const { data: ouvert, error: erreurOuverture } = await service
    .from('contests')
    .insert({
      test_id: testId,
      title: `Concours de la semaine du ${semaine}`,
      opens_at: fenetre.opensAt,
      closes_at: fenetre.closesAt,
      points_prize: ENJEU_HEBDOMADAIRE,
    })
    .select('id')
    .maybeSingle()

  if (erreurOuverture) {
    console.error('[concours] ouverture impossible', erreurOuverture)
    return { closed, awarded, opened: null }
  }

  return { closed, awarded, opened: (ouvert?.id as string) ?? null }
}

/**
 * Declenchement du cycle, reserve a la cle de service.
 *
 * Le cron l'appelle chaque nuit ; ce point d'entree sert aussi a verifier apres
 * un deploiement, et a rattraper une execution manquee. Comme la generation des
 * seances, il n'est pas ouvert a un compte : un client qui pourrait le
 * declencher pourrait le declencher mille fois.
 */
app.post('/contests/cycle', async (c) => {
  const cle = c.req.header('X-Service-Key')
  if (!cle || cle !== process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return c.json({ error: 'Non autorisé.' }, 401)
  }
  return c.json(await cycleContests())
})

/* ===========================================================================
 * Le dossier du professeur : ses pieces
 * ===========================================================================
 *
 * --- Le defaut que ceci corrige ------------------------------------------
 *
 * Les quatre pastilles du profil — identite, diplome, competence, experience
 * — ne pouvaient passer au vert que depuis le telephone. Sur le site, la
 * fiche etait en lecture seule : un professeur qui n'a pas l'application
 * restait non verifie a vie, et des professeurs verifies sont precisement ce
 * que ce produit vend.
 *
 * --- Pourquoi le fichier ne traverse pas le Worker ----------------------
 *
 * Le serveur signe une adresse, le navigateur y envoie les octets. Un
 * diplome scanne pese 3 a 5 Mo ; le faire passer par un Worker reviendrait a
 * payer du temps de calcul pour recopier un fichier d'un tuyau dans un
 * autre, avec une limite de taille de requete au bout.
 *
 * C'est le serveur qui choisit la cle, jamais le client : une adresse signee
 * autorise n'importe quel contenu sous *cette* cle, donc laisser le client la
 * nommer lui permettrait d'ecraser la piece de quelqu'un d'autre.
 */

const documentsConfig = {
  endpoint: (process.env.R2_ENDPOINT ?? '').trim(),
  // Un depot a part quand il existe. A defaut celui des enregistrements, qui
  // est prive et signe de la meme facon : mieux vaut un prefixe dans un
  // depot ferme que pas de depot du tout.
  bucket: (
    process.env.R2_DOCUMENTS_BUCKET
    ?? process.env.R2_RECORDINGS_BUCKET
    ?? ''
  ).trim(),
  accessKey: (process.env.R2_ACCESS_KEY_ID ?? '').trim(),
  secret: (process.env.R2_SECRET_ACCESS_KEY ?? '').trim(),
  region: (process.env.R2_REGION ?? 'auto').trim(),
}
const documents = R2.isConfigured(documentsConfig)
  ? new R2(documentsConfig)
  : null

/**
 * Les dépôts R2 répondent-ils, avec les clés du serveur ? (17/12)
 *
 * Réservé à la clé de service, comme `/live/etat`. Dépose, relit et efface un
 * petit fichier dans chaque dépôt : voir `_lib/controle-stockage.ts`. Ne rend
 * aucune clé, seulement oui/non et le code d'erreur de R2.
 */
app.get('/stockage/etat', async (c) => {
  const cle = c.req.header('X-Service-Key')
  if (!cle || cle !== process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return c.json({ error: 'Non autorisé.' }, 401)
  }
  const [enregistrements, pieces, lecture] = await Promise.all([
    recordings ? essaiDuDepot(recordings) : Promise.resolve(null),
    documents ? essaiDuDepot(documents) : Promise.resolve(null),
    video ? video.etat() : Promise.resolve(null),
  ])
  return c.json({
    enregistrements: enregistrements ?? { configure: false },
    documents: pieces ?? { configure: false },
    // Cloudflare Stream : les rediffusions et les cours vidéo en dépendent.
    stream: lecture ?? { configure: false },
    // Le même dépôt sert aux deux quand R2_DOCUMENTS_BUCKET est vide.
    memeDepot: documentsConfig.bucket === recordingsConfig.bucket,
  })
})

/** Les types de piece qu'un professeur depose lui-meme. */
const TYPES_PIECE = ['ID_FRONT', 'ID_BACK', 'SELFIE', 'DIPLOMA', 'CV'] as const

const pieceSchema = z.object({
  type: z.enum(TYPES_PIECE),
  // Pour choisir l'extension, et pour refuser un exécutable. Jamais pour
  // nommer la cle : le nom d'origine peut contenir n'importe quoi.
  contentType: z.enum([
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
  ]),
  sizeBytes: z
    .number()
    .int()
    .positive()
    // 12 Mo : un scan de diplome en PDF depasse rarement 5 Mo, et au-dela
    // c'est une photo non compressee qu'il vaut mieux refuser tout de suite
    // que de faire monter pendant huit minutes sur un reseau guineen.
    .max(12 * 1024 * 1024),
})

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
}

/** Les pieces deja deposees, et leur etat de verification. */
app.get('/teacher/documents', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ documents: [] })

  const { data, error } = await asService()
    .from('teacher_documents')
    .select('id, type, status, size_bytes, motif_refus, created_at, updated_at')
    .eq('teacher_id', teacherId)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('[pieces] lecture impossible', error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }

  return c.json({
    documents: (data ?? []).map((piece) => ({
      id: piece.id,
      type: piece.type,
      status: piece.status,
      sizeBytes: piece.size_bytes,
      // Pourquoi l'équipe l'a refusée (22/12) : sans cela, on redépose la même.
      motif: piece.status === 'REJECTED' ? (piece.motif_refus ?? null) : null,
      createdAt: piece.created_at,
      updatedAt: piece.updated_at,
    })),
    // Le chemin de stockage ne sort jamais : il ne servirait a rien au client
    // (le depot est prive) et il dit ou chercher.
  })
})

/**
 * Une adresse pour deposer une piece, valable dix minutes.
 *
 * La ligne est creee avant le depot, a l'etat `PENDING_UPLOAD` : si le
 * telechargement echoue, on garde la trace d'une tentative plutot qu'un
 * fichier orphelin dont personne ne connait le proprietaire.
 */
app.post('/teacher/documents', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  if (!documents) {
    return c.json(
      {
        error:
          'Le dépôt de pièces est indisponible pour le moment. '
          + 'Contactez le support.',
      },
      503,
    )
  }

  const corps = pieceSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) {
    return c.json(
      {
        error:
          'Fichier refusé. Acceptés : photo JPEG, PNG, WEBP ou PDF, '
          + '12 Mo au maximum.',
      },
      400,
    )
  }
  const { type, contentType, sizeBytes } = corps.data

  const service = asService()

  // Une piece par type : la seconde remplace la premiere. Un professeur qui
  // reprend une photo floue ne doit pas laisser derriere lui une pile de
  // versions dont le verificateur ne saurait pas laquelle regarder.
  await service
    .from('teacher_documents')
    .delete()
    .eq('teacher_id', teacherId)
    .eq('type', type)
    .neq('status', 'VERIFIED')

  const cle = `pieces/${teacherId}/${type}-${Date.now()}.${
    EXTENSIONS[contentType]
  }`

  const { data: ligne, error } = await service
    .from('teacher_documents')
    .insert({
      teacher_id: teacherId,
      type,
      storage_path: cle,
      size_bytes: sizeBytes,
      status: 'PENDING_UPLOAD',
    })
    .select('id')
    .single()

  if (error || !ligne) {
    console.error('[pieces] creation impossible', error)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  const url = await documents.presign({
    method: 'PUT',
    key: cle,
    // Dix minutes : assez pour 5 Mo sur une connexion lente, assez court
    // pour qu'une adresse recuperee dans un journal ne serve plus a rien.
    expiresInSeconds: 600,
  })

  return c.json({ id: ligne.id, uploadUrl: url, expiresInSeconds: 600 })
})

/**
 * Le depot a abouti.
 *
 * Le navigateur le declare apres son `PUT`. On ne le croit pas sur parole
 * pour autant : l'etat devient `UPLOADED`, pas `VERIFIED`. La verification
 * est un acte humain, et c'est elle qui allume la pastille.
 */
app.post('/teacher/documents/:id/uploaded', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const { data, error } = await asService()
    .from('teacher_documents')
    .update({ status: 'UPLOADED', updated_at: new Date().toISOString() })
    .eq('id', c.req.param('id'))
    // La piece est-elle bien la sienne ? Sans ce filtre, un identifiant devine
    // ferait avancer le dossier d'un autre.
    .eq('teacher_id', teacherId)
    .eq('status', 'PENDING_UPLOAD')
    .select('id, type, status')
    .maybeSingle()

  if (error) {
    console.error('[pieces] mise a jour impossible', error)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 500)
  }
  if (!data) return c.json({ error: 'Pièce introuvable.' }, 404)

  // Le dossier passe « en attente » (22/12) : une pièce refusée puis
  // redéposée ne doit pas laisser le professeur sur « refusé ». Sans jamais
  // faire échouer le dépôt.
  await rafraichirLaConfiance(teacherId).catch((cause) => {
    console.error('[pieces] confiance non recalculee', cause)
  })

  return c.json({ id: data.id, type: data.type, status: data.status })
})

/* ===========================================================================
 * La vérification des pièces, par l'équipe (22/12)
 * ===========================================================================
 *
 * Le panneau de l'équipe (admin.eduquali.com) lit la file des pièces reçues,
 * ouvre une pièce, et la vérifie ou la refuse. Les règles sont dans
 * `_lib/dossiers.ts` ; ici, la base et le dépôt.
 *
 * --- Ce que ces routes rendent, et ce qu'elles taisent ---------------------
 *
 * Le nom, la ville et les pièces : de quoi décider. Ni le numéro de
 * téléphone, ni le chemin de stockage. Une pièce ne sort que par une adresse
 * signée, valable cinq minutes, demandée au moment de l'ouvrir.
 *
 * --- La trace --------------------------------------------------------------
 *
 * `/operations/*` est journalisé en lecture comme en écriture
 * (`isAuditable`) : qui a ouvert quelle pièce, qui a tranché, et quand. C'est
 * la seule partie du produit qui montre une pièce d'identité à quelqu'un
 * d'autre que son propriétaire.
 */

/** Recalcule l'identité et le diplôme d'un professeur d'après ses pièces. */
async function rafraichirLaConfiance(teacherId: string): Promise<{
  identite: Confiance
  diplome: Confiance
  avant: { identite: string; diplome: string }
} | null> {
  const service = asService()
  const [{ data: fiche }, { data: pieces }] = await Promise.all([
    service
      .from('teachers')
      .select('identity_status, diploma_status')
      .eq('id', teacherId)
      .maybeSingle(),
    service
      .from('teacher_documents')
      .select('type, status')
      .eq('teacher_id', teacherId),
  ])
  if (!fiche) return null

  const avant = {
    identite: String(fiche.identity_status ?? 'NONE'),
    diplome: String(fiche.diploma_status ?? 'NONE'),
  }
  const liste = (pieces ?? []) as Piece[]
  const identite = confiance(avant.identite, liste, PIECES_D_IDENTITE)
  const diplome = confiance(avant.diplome, liste, PIECES_DU_DIPLOME)

  if (identite !== avant.identite || diplome !== avant.diplome) {
    // La clé de service : `teachers_guard` (0072) refuse ces deux colonnes à
    // tout autre appelant.
    const { error } = await service
      .from('teachers')
      .update({ identity_status: identite, diploma_status: diplome })
      .eq('id', teacherId)
    if (error) {
      console.error('[dossiers] confiance non posee', error.message)
      return null
    }
  }
  return { identite, diplome, avant }
}

/** Un dossier tel que le panneau le lit : la fiche, et toutes ses pièces. */
function dossierDe(
  fiche: Record<string, unknown>,
  pieces: readonly Record<string, unknown>[],
  depuis: string | null,
) {
  const id = fiche.id as string
  const profil = one<{ first_name?: string; last_name?: string }>(fiche.profiles as never)
  return {
    teacherId: id,
    nom: `${profil?.first_name ?? ''} ${profil?.last_name ?? ''}`.trim() || 'Professeur',
    titre: (fiche.headline as string | null) ?? null,
    ville: (fiche.city as string | null) ?? null,
    identite: String(fiche.identity_status ?? 'NONE'),
    diplome: String(fiche.diploma_status ?? 'NONE'),
    depuis,
    pieces: pieces
      .filter((piece) => piece.teacher_id === id)
      .map((piece) => ({
        id: piece.id as string,
        type: piece.type as string,
        status: piece.status as string,
        sizeBytes: (piece.size_bytes as number | null) ?? null,
        motif: (piece.motif_refus as string | null) ?? null,
        recueLe: piece.updated_at as string,
      })),
  }
}

/**
 * Les professeurs vérifiés (23/12) : la liste d'où une vérification se retire.
 *
 * Cinquante au plus, et une recherche par nom ou par numéro : on retire une
 * vérification à quelqu'un de précis, on ne parcourt pas une liste pour cela.
 */
async function professeursVerifies(
  q: string,
): Promise<{ code: 200 | 400 | 503; corps: Record<string, unknown> }> {
  const illisible = {
    code: 503 as const,
    corps: { error: 'Les professeurs vérifiés n’ont pas pu être lus. Réessayez dans un instant.' },
  }
  const service = asService()

  let utilisateurs: string[] | null = null
  const cherche = q.trim()
  if (cherche !== '') {
    // Même nettoyage que la recherche d'un compte : le texte entre dans un
    // filtre PostgREST, qui a sa grammaire.
    const chiffres = cherche.replace(/\D/g, '')
    const texte = cherche.replace(/[,()%.\\]/g, ' ').trim()
    const motifs =
      texte.length >= 2 ? [`first_name.ilike.%${texte}%`, `last_name.ilike.%${texte}%`] : []
    if (chiffres.length >= 3) motifs.push(`phone.ilike.%${chiffres}%`)
    if (motifs.length === 0) {
      return { code: 400, corps: { error: 'Cherchez au moins deux caractères.' } }
    }
    const { data: profils, error } = await service
      .from('profiles')
      .select('id')
      .eq('role', 'TEACHER')
      .or(motifs.join(','))
      .limit(50)
    if (error) {
      console.error('[dossiers] recherche impossible', error.message)
      return illisible
    }
    utilisateurs = ((profils ?? []) as unknown as { id: string }[]).map((p) => p.id)
    if (utilisateurs.length === 0) return { code: 200, corps: { enAttente: 0, total: 0, dossiers: [] } }
  }

  let requete = service
    .from('teachers')
    .select(
      'id, headline, city, identity_status, diploma_status, profiles!teachers_user_id_fkey ( first_name, last_name )',
      { count: 'exact' },
    )
    .or('identity_status.eq.VERIFIED,diploma_status.eq.VERIFIED')
  if (utilisateurs) requete = requete.in('user_id', utilisateurs)
  const { data, error, count } = await requete.order('id').limit(50)
  if (error) {
    console.error('[dossiers] verifies illisibles', error.message)
    return illisible
  }

  const fiches = (data ?? []) as unknown as Record<string, unknown>[]
  const ids = fiches.map((fiche) => fiche.id as string)
  const { data: pieces, error: erreurPieces } = ids.length > 0
    ? await service
        .from('teacher_documents')
        .select('id, teacher_id, type, status, size_bytes, motif_refus, updated_at')
        .in('teacher_id', ids)
        .neq('status', 'PENDING_UPLOAD')
        .order('type')
    : { data: [], error: null }
  if (erreurPieces) {
    console.error('[dossiers] pieces illisibles', erreurPieces.message)
    return illisible
  }

  return {
    code: 200,
    corps: {
      enAttente: 0,
      total: count ?? fiches.length,
      dossiers: fiches.map((fiche) => dossierDe(fiche, (pieces ?? []) as Record<string, unknown>[], null)),
    },
  }
}

/**
 * La file : les professeurs dont une pièce attend, les plus anciens d'abord.
 *
 * Chaque dossier porte TOUTES ses pièces déposées, pas seulement celles qui
 * attendent : on ne vérifie pas un verso sans voir que le recto l'est déjà.
 *
 * `?etat=VERIFIED` rend les professeurs vérifiés, pour retirer une
 * vérification ; `q` y cherche un nom ou un numéro.
 */
app.get('/operations/dossiers', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)

  if (c.req.query('etat') === 'VERIFIED') {
    const rendu = await professeursVerifies(c.req.query('q') ?? '')
    return c.json(rendu.corps, rendu.code)
  }

  const service = asService()
  const { data: recues, error } = await service
    .from('teacher_documents')
    .select('teacher_id, updated_at')
    .eq('status', 'UPLOADED')
    .order('updated_at', { ascending: true })
    .limit(500)
  if (error) {
    console.error('[dossiers] file illisible', error.message)
    return c.json({ error: 'La file des dossiers n’a pas pu être lue. Réessayez dans un instant.' }, 503)
  }

  // Un professeur, une ligne, à la date de sa plus ancienne pièce en attente.
  const depuis = new Map<string, string>()
  for (const ligne of recues ?? []) {
    const id = ligne.teacher_id as string
    if (!depuis.has(id)) depuis.set(id, ligne.updated_at as string)
  }
  const enAttente = depuis.size
  const ids = [...depuis.keys()].slice(0, 50)
  if (ids.length === 0) return c.json({ enAttente: 0, dossiers: [] })

  const [{ data: fiches, error: erreurFiches }, { data: pieces, error: erreurPieces }] = await Promise.all([
    service
      .from('teachers')
      .select('id, headline, city, identity_status, diploma_status, profiles!teachers_user_id_fkey ( first_name, last_name )')
      .in('id', ids),
    service
      .from('teacher_documents')
      .select('id, teacher_id, type, status, size_bytes, motif_refus, updated_at')
      .in('teacher_id', ids)
      .neq('status', 'PENDING_UPLOAD')
      .order('type'),
  ])
  if (erreurFiches || erreurPieces) {
    console.error('[dossiers] dossiers illisibles', erreurFiches?.message ?? erreurPieces?.message)
    return c.json({ error: 'La file des dossiers n’a pas pu être lue. Réessayez dans un instant.' }, 503)
  }

  const parProfesseur = new Map<string, Record<string, unknown>>()
  for (const fiche of fiches ?? []) parProfesseur.set(fiche.id as string, fiche)

  return c.json({
    enAttente,
    total: enAttente,
    dossiers: ids
      .filter((id) => parProfesseur.has(id))
      .map((id) =>
        dossierDe(parProfesseur.get(id)!, (pieces ?? []) as Record<string, unknown>[], depuis.get(id) ?? null),
      ),
  })
})

/**
 * Ouvrir une pièce : une adresse signée, valable cinq minutes.
 *
 * Demandée au moment d'ouvrir, jamais d'avance : une liste qui porterait
 * cinquante adresses de pièces d'identité en ferait autant de liens à
 * laisser traîner dans un historique.
 */
app.get('/operations/dossiers/pieces/:id/lien', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  if (!documents) {
    return c.json({ error: 'Le dépôt des pièces est indisponible pour le moment.' }, 503)
  }

  const { data: piece } = await asService()
    .from('teacher_documents')
    .select('storage_path, status')
    .eq('id', c.req.param('id'))
    .maybeSingle()
  const cle = (piece?.storage_path as string | null) ?? ''
  // Un envoi interrompu n'a rien déposé : il n'y a rien à ouvrir.
  if (!piece || cle === '' || piece.status === 'PENDING_UPLOAD') {
    return c.json({ error: 'Pièce introuvable.' }, 404)
  }

  const url = await documents.presign({ method: 'GET', key: cle, expiresInSeconds: 300 })
  return c.json({
    url,
    expiresInSeconds: 300,
    // Pour choisir entre une image et un lecteur de PDF, sans donner la clé.
    genre: cle.toLowerCase().endsWith('.pdf') ? 'pdf' : 'image',
  })
})

const decisionDePieceSchema = z.object({
  decision: z.enum(['VERIFIED', 'REJECTED']),
  motif: z.string().max(600).optional(),
})

/**
 * Vérifier ou refuser une pièce.
 *
 * Un refus porte son motif : le professeur le lit dans sa notification et à
 * côté de la pièce. La décision recalcule l'identité et le diplôme du
 * professeur, et le prévient quand son dossier change d'état.
 */
app.post('/operations/dossiers/pieces/:id/decision', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)

  const corps = decisionDePieceSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Décision illisible.' }, 400)
  const { decision } = corps.data
  if (decision === 'REJECTED' && !motifRecevable(corps.data.motif)) {
    return c.json(
      {
        error:
          `Écrivez pourquoi la pièce est refusée, en ${MOTIF_MIN} caractères au moins : `
          + 'le professeur le lira.',
      },
      400,
    )
  }
  const motif = decision === 'REJECTED' ? (corps.data.motif ?? '').trim() : null

  const id = c.req.param('id')
  const service = asService()
  const maintenant = new Date().toISOString()
  const { data: piece, error } = await service
    .from('teacher_documents')
    .update({ status: decision, motif_refus: motif, decide_le: maintenant, updated_at: maintenant })
    .eq('id', id)
    // Seule une pièce reçue se tranche : deux membres de l'équipe sur la
    // même pièce ne décident pas deux fois, et une pièce vérifiée ne se
    // refuse pas d'un clic en retard.
    .eq('status', 'UPLOADED')
    .select('id, teacher_id, type, status')
    .maybeSingle()
  if (error) {
    console.error('[dossiers] decision non ecrite', error.message)
    return c.json({ error: 'La décision n’a pas pu être enregistrée. Réessayez.' }, 503)
  }
  if (!piece) {
    const { data: existante } = await service
      .from('teacher_documents')
      .select('status')
      .eq('id', id)
      .maybeSingle()
    if (!existante) return c.json({ error: 'Pièce introuvable.' }, 404)
    return c.json(
      { error: 'Cette pièce a déjà été tranchée, ou vient d’être remplacée.', status: existante.status },
      409,
    )
  }

  const teacherId = piece.teacher_id as string
  const apres = await rafraichirLaConfiance(teacherId)

  // Prévenir le professeur, sans jamais faire échouer la décision : elle est
  // écrite, et le dossier la montre de toute façon.
  try {
    const message =
      decision === 'REJECTED'
        ? messageDeRefus(piece.type as string, motif ?? '')
        : apres
          ? messageDeVerification(apres.avant, apres)
          : null
    if (message) {
      const { data: fiche } = await service
        .from('teachers')
        .select('user_id')
        .eq('id', teacherId)
        .maybeSingle()
      if (fiche?.user_id) {
        await service.from('notifications').insert({
          id: crypto.randomUUID(),
          user_id: fiche.user_id as string,
          kind: 'DOSSIER',
          title: message.title,
          body: message.body,
          // Le dossier, dans l'application ; le site le traduit en `/profil/dossier`.
          route: '/teacher/identity',
        })
      }
    }
  } catch (cause) {
    console.error('[dossiers] notification non ecrite', cause)
  }

  return c.json({
    id: piece.id,
    type: piece.type,
    status: piece.status,
    identite: apres?.identite ?? null,
    diplome: apres?.diplome ?? null,
  })
})

// « Retrait » nomme déjà la sortie d'argent d'un professeur (`retraitSchema`).
const retraitDeVerificationSchema = z.object({
  groupe: z.string(),
  motif: z.string().max(600).optional(),
})

/**
 * Retirer la vérification de l'identité ou du diplôme d'un professeur (23/12).
 *
 * Le retrait porte sur le GROUPE, pas sur une pièce : des comptes ont été
 * vérifiés à la main, sans pièce « VERIFIED » à refuser. Les pièces vérifiées
 * du groupe, quand il y en a, passent à « refusée » avec le motif : le
 * professeur les redépose, et la file les revoit.
 *
 * Ce que le retrait ferme : `piecesManquantes` exige une identité et un
 * diplôme vérifiés pour lancer un cours en direct. C'est l'effet voulu, et
 * c'est pourquoi il se motive et se journalise.
 */
app.post('/operations/dossiers/:teacherId/retrait', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)

  const corps = retraitDeVerificationSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success || !estUnGroupe(corps.data.groupe)) {
    return c.json({ error: 'Dites ce qui est retiré : l’identité ou le diplôme.' }, 400)
  }
  if (!motifRecevable(corps.data.motif)) {
    return c.json(
      {
        error:
          `Écrivez pourquoi la vérification est retirée, en ${MOTIF_MIN} caractères au moins : `
          + 'le professeur le lira.',
      },
      400,
    )
  }
  const groupe = corps.data.groupe
  const motif = corps.data.motif.trim()
  const colonne = COLONNE_DU_GROUPE[groupe]

  const teacherId = c.req.param('teacherId')
  const service = asService()
  const { data: fiche } = await service
    .from('teachers')
    .select('id, user_id, identity_status, diploma_status')
    .eq('id', teacherId)
    .maybeSingle()
  if (!fiche) return c.json({ error: 'Professeur introuvable.' }, 404)
  if (String(fiche[colonne] ?? 'NONE') !== 'VERIFIED') {
    return c.json({ error: 'Cette vérification n’est pas posée : il n’y a rien à retirer.' }, 409)
  }

  // La clé de service : `teachers_guard` (0072) refuse ces colonnes à tout
  // autre appelant. Le filtre sur l'état d'avant évite un second retrait,
  // parti d'un autre poste.
  const { data: posee, error } = await service
    .from('teachers')
    .update({ [colonne]: 'REJECTED' })
    .eq('id', teacherId)
    .eq(colonne, 'VERIFIED')
    .select('id')
    .maybeSingle()
  if (error) {
    console.error('[dossiers] retrait non ecrit', error.message)
    return c.json({ error: 'Le retrait n’a pas pu être enregistré. Réessayez.' }, 503)
  }
  if (!posee) {
    return c.json({ error: 'Cette vérification vient d’être retirée par quelqu’un d’autre.' }, 409)
  }

  // Les pièces et la notification : jamais au prix du retrait, qui est écrit.
  try {
    const maintenant = new Date().toISOString()
    await service
      .from('teacher_documents')
      .update({ status: 'REJECTED', motif_refus: motif, decide_le: maintenant, updated_at: maintenant })
      .eq('teacher_id', teacherId)
      .in('type', [...PIECES_DU_GROUPE[groupe]])
      .eq('status', 'VERIFIED')
    if (fiche.user_id) {
      const message = messageDeRetrait(groupe, motif)
      await service.from('notifications').insert({
        id: crypto.randomUUID(),
        user_id: fiche.user_id as string,
        kind: 'DOSSIER',
        title: message.title,
        body: message.body,
        route: '/teacher/identity',
      })
    }
  } catch (cause) {
    console.error('[dossiers] pieces ou notification non ecrites', cause)
  }

  return c.json({
    teacherId,
    groupe,
    identite: groupe === 'identite' ? 'REJECTED' : String(fiche.identity_status ?? 'NONE'),
    diplome: groupe === 'diplome' ? 'REJECTED' : String(fiche.diploma_status ?? 'NONE'),
  })
})

/* ===========================================================================
 * Le tableau de bord et les établissements, pour l'équipe (23/12)
 * ===========================================================================
 *
 * Le panneau s'ouvre sur des chiffres : combien d'établissements, de
 * professeurs et d'élèves, ce qui attend une décision, et ce qui s'est passé
 * sur trente jours. Puis la vérification d'un établissement, qui ne se
 * posait qu'à la main dans la base.
 *
 * Les règles sont dans `_lib/equipe.ts`.
 */

/** Un comptage qui dit quand il n'a pas abouti : nul, et non zéro. */
async function compter(
  table: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  filtre?: (requete: any) => any,
): Promise<number | null> {
  const base = asService().from(table).select('*', { count: 'exact', head: true })
  const { count, error } = await (filtre ? filtre(base) : base)
  if (error) {
    // « 0 élève » ressemblerait à une plateforme vide : on dit que le chiffre manque.
    console.error('[equipe] comptage impossible', table, error.message)
    return null
  }
  return count ?? 0
}

/**
 * Les chiffres du tableau de bord.
 *
 * Des comptages seulement, aucun nom : compter n'est pas consulter, et cette
 * route n'est pas journalisée (`isAuditable`), comme `/supervision/totaux`.
 */
app.get('/operations/tableau', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)

  const service = asService()
  const maintenant = new Date()
  const ilYA = (jours: number) =>
    new Date(maintenant.getTime() - jours * 86_400_000).toISOString()

  const [
    ecoles,
    professeurs,
    eleves,
    ecoles7,
    professeurs7,
    eleves7,
    ecolesAVerifier,
    retraits,
    lots,
    seances30,
    places30,
    achats30,
    { data: recues, error: erreurRecues },
    { data: comptes },
  ] = await Promise.all([
    compter('institutions'),
    compter('teachers'),
    compter('students'),
    compter('institutions', (q) => q.gte('created_at', ilYA(7))),
    compter('teachers', (q) => q.gte('created_at', ilYA(7))),
    compter('students', (q) => q.gte('created_at', ilYA(7))),
    compter('institutions', (q) => q.eq('verification_status', 'PENDING')),
    compter('payout_requests', (q) => q.in('status', [...RETRAITS_OUVERTS])),
    compter('redemptions', (q) => q.eq('status', 'PENDING')),
    compter('live_sessions', (q) => q.eq('status', 'DONE').gte('starts_at', ilYA(30))),
    compter('session_enrolments', (q) => q.eq('status', 'CONFIRMED').gte('created_at', ilYA(30))),
    compter('course_purchases', (q) => q.eq('status', 'PAID').gte('created_at', ilYA(30))),
    service.from('teacher_documents').select('teacher_id').eq('status', 'UPLOADED').limit(2000),
    service.from('profiles').select('role, created_at').gte('created_at', ilYA(56)).limit(5000),
  ])

  return c.json({
    totaux: { ecoles, professeurs, eleves },
    nouveaux7: { ecoles: ecoles7, professeurs: professeurs7, eleves: eleves7 },
    aTraiter: {
      // Des professeurs, pas des pièces : c'est le nombre de dossiers à ouvrir.
      dossiers: erreurRecues
        ? null
        : new Set((recues ?? []).map((ligne) => ligne.teacher_id as string)).size,
      ecoles: ecolesAVerifier,
      retraits,
      lots,
    },
    activite30: { seances: seances30, places: places30, achats: achats30 },
    inscriptions: inscriptionsParSemaine(
      (comptes ?? []) as { role: string; created_at: string }[],
      maintenant,
    ),
  })
})

/**
 * Les établissements, par état de vérification.
 *
 * En attente : les plus anciens d'abord, c'est une file. Refusés ou
 * vérifiés : les plus récents d'abord, c'est un registre. Chaque ligne porte
 * de quoi vérifier — le responsable, le téléphone, l'adresse, et combien de
 * classes et d'élèves l'établissement a déjà saisis.
 */
app.get('/operations/ecoles', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)

  const etat = etatDemande(c.req.query('etat'))
  const service = asService()
  const { data, error, count } = await service
    .from('institutions')
    .select(
      'id, owner_id, name, type, city, address, manager_name, phone, email, website, ownership, verification_status, created_at',
      { count: 'exact' },
    )
    .eq('verification_status', etat)
    .order('created_at', { ascending: etat === 'PENDING' })
    .limit(50)
  if (error) {
    console.error('[ecoles] liste illisible', error.message)
    return c.json({ error: 'Les établissements n’ont pas pu être lus. Réessayez dans un instant.' }, 503)
  }

  const lignes = data ?? []
  const ids = lignes.map((ligne) => ligne.id as string)
  const responsables = [...new Set(lignes.map((l) => l.owner_id as string | null).filter((x): x is string => !!x))]
  const [{ data: classes }, { data: profils }] = await Promise.all([
    ids.length > 0
      ? service.from('institution_classes').select('id, institution_id').in('institution_id', ids).limit(2000)
      : Promise.resolve({ data: [] as { id: string; institution_id: string }[] }),
    responsables.length > 0
      ? service.from('profiles').select('id, first_name, last_name').in('id', responsables)
      : Promise.resolve({ data: [] as { id: string; first_name: string | null; last_name: string | null }[] }),
  ])
  const idsDeClasses = (classes ?? []).map((classe) => classe.id as string)
  const { data: eleves } = idsDeClasses.length > 0
    ? await service
        .from('institution_class_students')
        .select('class_id')
        .in('class_id', idsDeClasses)
        .neq('status', 'ENDED')
        .limit(5000)
    : { data: [] as { class_id: string }[] }

  const ecoleDeLaClasse = new Map((classes ?? []).map((classe) => [classe.id as string, classe.institution_id as string]))
  const nombreDeClasses = new Map<string, number>()
  for (const classe of classes ?? []) {
    const id = classe.institution_id as string
    nombreDeClasses.set(id, (nombreDeClasses.get(id) ?? 0) + 1)
  }
  const nombreDEleves = new Map<string, number>()
  for (const eleve of eleves ?? []) {
    const id = ecoleDeLaClasse.get(eleve.class_id as string)
    if (id) nombreDEleves.set(id, (nombreDEleves.get(id) ?? 0) + 1)
  }
  const nomDuResponsable = new Map(
    (profils ?? []).map((p) => [p.id as string, `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim()]),
  )

  return c.json({
    etat,
    total: count ?? lignes.length,
    ecoles: lignes.map((ligne) => ({
      id: ligne.id as string,
      nom: ligne.name as string,
      type: ligne.type as string,
      statut: (ligne.ownership as string | null) ?? null,
      ville: ligne.city as string,
      adresse: (ligne.address as string | null) ?? null,
      responsable:
        (ligne.manager_name as string | null)
        || nomDuResponsable.get((ligne.owner_id as string | null) ?? '')
        || null,
      telephone: (ligne.phone as string | null) ?? null,
      courriel: (ligne.email as string | null) ?? null,
      site: (ligne.website as string | null) ?? null,
      etat: ligne.verification_status as string,
      creeLe: ligne.created_at as string,
      classes: nombreDeClasses.get(ligne.id as string) ?? 0,
      eleves: nombreDEleves.get(ligne.id as string) ?? 0,
    })),
  })
})

const decisionDEcoleSchema = z.object({
  decision: z.enum(['VERIFIED', 'REJECTED']),
  motif: z.string().max(600).optional(),
})

/**
 * Vérifier ou refuser un établissement.
 *
 * Aucune pièce n'est déposée pour un établissement : la décision repose sur
 * ce que l'équipe a vérifié elle-même, et elle l'écrit. Le motif d'un refus
 * part au responsable ; la note d'une vérification reste interne.
 *
 * Refuser un établissement VÉRIFIÉ lui retire sa vérification (23/12). Il
 * rejoint les refusés, d'où il se vérifie de nouveau.
 */
/*
 * =========================================================================
 * Les fiches du panneau de l'équipe (25/12)
 * =========================================================================
 *
 * Demandes du propriétaire : une page par professeur (son dossier complet,
 * lisible et téléchargeable, sa photo, le bloquer, le modifier), la même
 * pour un établissement (vérifié après lecture de ses documents), une page
 * des élèves (leurs noms, pas d'identifiant ; modifier, supprimer, changer
 * le mot de passe), et un onglet des vidéos (la regarder, la valider pour
 * publication ; les directs enregistrés y sont aussi).
 *
 * Toutes réservées à l'équipe (`operateurOf`) et passées au journal d'audit
 * (`/operations*`). Les gestes sur un COMPTE (modifier, bloquer, mot de
 * passe, supprimer) restent ceux de `/supervision/comptes/:id`.
 */
const nomDe = (p: Record<string, unknown> | null | undefined) =>
  `${String(p?.first_name ?? '')} ${String(p?.last_name ?? '')}`.trim() || 'Sans nom'

/** Une adresse signée, ou nulle sans dépôt configuré. */
async function signer(cle: string | null | undefined, secondes = 300): Promise<string | null> {
  if (!cle || !documents) return null
  return documents.presign({ method: 'GET', key: cle, expiresInSeconds: secondes })
}

type LiePanneau = Record<string, unknown> | Record<string, unknown>[] | null

app.get('/operations/professeurs/:teacherId', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  const service = asService()
  const teacherId = c.req.param('teacherId')
  const { data: prof } = await service
    .from('teachers')
    .select('id, user_id, headline, city, identity_status, diploma_status, created_at, profiles!teachers_user_id_fkey ( first_name, last_name, phone, photo_path, suspended )')
    .eq('id', teacherId)
    .maybeSingle()
  if (!prof) return c.json({ error: 'Professeur introuvable.' }, 404)
  const profil = one(prof.profiles as LiePanneau)
  const [{ data: pieces }, { data: diplomes }, { count: cours }, { count: seances }] = await Promise.all([
    service.from('teacher_documents').select('id, type, status, size_bytes, motif_refus, storage_path, updated_at').eq('teacher_id', teacherId).neq('status', 'PENDING_UPLOAD').order('updated_at', { ascending: false }),
    service.from('teacher_diplomas').select('id, diploma_type, institution_name, field, graduation_year, status').eq('teacher_id', teacherId).order('graduation_year', { ascending: false }),
    service.from('video_courses').select('id', { count: 'exact', head: true }).eq('teacher_id', teacherId),
    service.from('live_courses').select('id', { count: 'exact', head: true }).eq('teacher_id', teacherId),
  ])
  const liste = (pieces ?? []) as Record<string, unknown>[]
  // La photo : celle du profil, sinon la photo de visage du dossier.
  const selfie = liste.find((d) => d.type === 'SELFIE' && d.status !== 'REJECTED')
  const photo = await signer((profil?.photo_path as string | null) ?? (selfie?.storage_path as string | null) ?? null, 3600)
  return c.json({
    teacherId,
    userId: prof.user_id,
    nom: nomDe(profil),
    phone: profil?.phone ?? null,
    titre: prof.headline ?? null,
    ville: prof.city ?? null,
    identite: prof.identity_status,
    diplome: prof.diploma_status,
    suspendu: Boolean(profil?.suspended),
    depuis: prof.created_at,
    photo,
    pieces: liste.map((d) => ({
      id: d.id,
      type: d.type,
      status: d.status,
      sizeBytes: d.size_bytes ?? null,
      motif: d.motif_refus ?? null,
      recueLe: d.updated_at,
      genre: String(d.storage_path ?? '').toLowerCase().endsWith('.pdf') ? 'pdf' : 'image',
    })),
    diplomes: ((diplomes ?? []) as Record<string, unknown>[]).map((d) => ({
      id: d.id,
      type: d.diploma_type,
      etablissement: d.institution_name,
      domaine: d.field ?? null,
      annee: d.graduation_year,
      status: d.status,
    })),
    cours: cours ?? 0,
    directs: seances ?? 0,
  })
})

app.get('/operations/ecoles/:id/fiche', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  const service = asService()
  const id = c.req.param('id')
  const { data: ecole } = await service
    .from('institutions')
    .select('id, name, type, city, district, address, manager_name, phone, email, website, verification_status, owner_id, logo_path, created_at')
    .eq('id', id)
    .maybeSingle()
  if (!ecole) return c.json({ error: 'Établissement introuvable.' }, 404)
  const [{ data: docs }, { data: historique }, { data: classes }, { data: proprio }] = await Promise.all([
    service.from('institution_documents').select('id, type, nom, size_bytes, storage_path, ouvert_le, created_at').eq('institution_id', id).order('created_at', { ascending: false }),
    service.from('institution_verifications').select('decision, motif, created_at').eq('institution_id', id).order('created_at', { ascending: false }).limit(20),
    service.from('institution_classes').select('id, name, institution_class_students ( id, status )').eq('institution_id', id),
    ecole.owner_id
      ? service.from('profiles').select('first_name, last_name, phone, suspended').eq('id', ecole.owner_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ])
  const lesClasses = (classes ?? []) as Record<string, unknown>[]
  const p = proprio as Record<string, unknown> | null
  return c.json({
    id: ecole.id,
    nom: ecole.name,
    type: ecole.type,
    ville: ecole.city ?? null,
    commune: ecole.district ?? null,
    adresse: ecole.address ?? null,
    responsable: ecole.manager_name ?? null,
    phone: ecole.phone ?? null,
    email: ecole.email ?? null,
    site: ecole.website ?? null,
    etat: ecole.verification_status,
    depuis: ecole.created_at,
    logo: await signer(ecole.logo_path as string | null, 3600),
    proprietaire: ecole.owner_id
      ? { userId: ecole.owner_id, nom: nomDe(p), phone: p?.phone ?? null, suspendu: Boolean(p?.suspended) }
      : null,
    classes: lesClasses.length,
    eleves: lesClasses.reduce(
      (n, k) => n + ((k.institution_class_students as { status: string }[] | null) ?? []).filter((e) => e.status !== 'ENDED').length,
      0,
    ),
    documents: ((docs ?? []) as Record<string, unknown>[]).map((d) => ({
      id: d.id,
      type: d.type,
      nom: d.nom ?? null,
      sizeBytes: d.size_bytes ?? null,
      ouvert: Boolean(d.ouvert_le),
      recuLe: d.created_at,
      genre: String(d.storage_path ?? '').toLowerCase().endsWith('.pdf') ? 'pdf' : 'image',
    })),
    historique: ((historique ?? []) as Record<string, unknown>[]).map((h) => ({ decision: h.decision, motif: h.motif, le: h.created_at })),
  })
})

/** Ouvrir un document d'établissement : il est noté lu, par qui et quand. */
app.get('/operations/ecoles/documents/:id/lien', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  if (!documents) return c.json({ error: 'Le dépôt des pièces est indisponible pour le moment.' }, 503)
  const service = asService()
  const { data: doc } = await service.from('institution_documents').select('id, storage_path, ouvert_le').eq('id', c.req.param('id')).maybeSingle()
  if (!doc) return c.json({ error: 'Document introuvable.' }, 404)
  if (!doc.ouvert_le) {
    await service.from('institution_documents').update({ ouvert_le: new Date().toISOString(), ouvert_par: operateur }).eq('id', doc.id)
  }
  const cle = String(doc.storage_path)
  return c.json({
    url: await documents.presign({ method: 'GET', key: cle, expiresInSeconds: 300 }),
    expiresInSeconds: 300,
    genre: cle.toLowerCase().endsWith('.pdf') ? 'pdf' : 'image',
  })
})

/* --- Les élèves, par leur nom ---------------------------------------------- */

app.get('/operations/eleves', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  const q = (c.req.query('q') ?? '').trim().slice(0, 60)
  const page = Math.max(1, Number(c.req.query('page') ?? 1) || 1)
  const parPage = 30
  let requete = asService()
    .from('profiles')
    .select('id, first_name, last_name, phone, city, suspended, created_at', { count: 'exact' })
    .eq('role', 'STUDENT')
  if (q) {
    const chiffres = q.replace(/\D/g, '')
    const motif = q.replace(/[%,()*]/g, ' ').trim()
    requete = chiffres.length >= 3
      ? requete.ilike('phone', `%${chiffres}%`)
      : requete.or(`first_name.ilike.%${motif}%,last_name.ilike.%${motif}%`)
  }
  const { data, count, error } = await requete.order('created_at', { ascending: false }).range((page - 1) * parPage, page * parPage - 1)
  if (error) {
    console.error('[operations] eleves', error.message)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 503)
  }
  return c.json({
    total: count ?? 0,
    page,
    parPage,
    eleves: ((data ?? []) as Record<string, unknown>[]).map((p) => ({
      userId: p.id,
      nom: nomDe(p),
      phone: p.phone ?? null,
      ville: p.city ?? null,
      suspendu: Boolean(p.suspended),
      depuis: p.created_at,
    })),
  })
})

app.get('/operations/eleves/:userId', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  const service = asService()
  const userId = c.req.param('userId')
  const { data: profil } = await service.from('profiles').select('id, role, first_name, last_name, phone, city, suspended, created_at').eq('id', userId).maybeSingle()
  if (!profil || profil.role !== 'STUDENT') return c.json({ error: 'Élève introuvable.' }, 404)
  const [{ data: fiche }, { data: classes }, { count: quiz }, { data: points }] = await Promise.all([
    service.from('students').select('level_id, school_name, city, district, levels ( name )').eq('user_id', userId).maybeSingle(),
    service.from('institution_class_students').select('status, institution_classes ( name, institutions ( name ) )').eq('student_user_id', userId).neq('status', 'ENDED'),
    service.from('quiz_attempts').select('quiz_id', { count: 'exact', head: true }).eq('user_id', userId),
    service.from('point_ledger').select('delta').eq('user_id', userId).limit(5000),
  ])
  return c.json({
    userId,
    nom: nomDe(profil),
    prenom: profil.first_name ?? '',
    nomDeFamille: profil.last_name ?? '',
    phone: profil.phone ?? null,
    ville: (fiche?.city as string | null) ?? profil.city ?? null,
    commune: (fiche?.district as string | null) ?? null,
    niveau: (one(fiche?.levels as LiePanneau)?.name as string | undefined) ?? null,
    niveauId: (fiche?.level_id as string | null) ?? null,
    ecole: (fiche?.school_name as string | null) ?? null,
    suspendu: Boolean(profil.suspended),
    depuis: profil.created_at,
    classes: ((classes ?? []) as Record<string, unknown>[]).map((k) => {
      const classe = one(k.institution_classes as LiePanneau)
      return { classe: String(classe?.name ?? ''), ecole: String(one(classe?.institutions as LiePanneau)?.name ?? ''), inscrit: k.status === 'ACTIVE' }
    }),
    reponsesDeQuiz: quiz ?? 0,
    points: ((points ?? []) as { delta: number }[]).reduce((n, l) => n + Number(l.delta ?? 0), 0),
  })
})

const ficheEleveSchema = z.object({
  niveauId: z.string().trim().max(64).nullable().optional(),
  ecole: z.string().trim().max(120).nullable().optional(),
  ville: z.string().trim().max(80).nullable().optional(),
})

/** Ce que l'élève a déclaré de sa scolarité. Le nom et le numéro passent par `/supervision/comptes/:id`. */
app.patch('/operations/eleves/:userId', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  const corps = ficheEleveSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)
  const changement: Record<string, unknown> = {}
  if (corps.data.niveauId !== undefined) changement.level_id = corps.data.niveauId || null
  if (corps.data.ecole !== undefined) changement.school_name = corps.data.ecole || null
  if (corps.data.ville !== undefined) changement.city = corps.data.ville || null
  if (Object.keys(changement).length === 0) return c.json({ error: 'Rien à modifier.' }, 400)
  const { error } = await asService().from('students').update(changement).eq('user_id', c.req.param('userId'))
  if (error) {
    console.error('[operations] fiche eleve', error.message)
    return c.json({ error: 'La modification n’a pas pu être enregistrée.' }, 500)
  }
  return c.json({ userId: c.req.param('userId'), ...corps.data })
})

/* --- Les vidéos, regardées avant d'être publiées --------------------------- */

app.get('/operations/videos', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  const etat = c.req.query('etat') ?? 'EN_REVUE'
  const service = asService()
  if (etat === 'DIRECTS') {
    const { data } = await service
      .from('live_sessions')
      .select('id, starts_at, duration_minutes, recording_status, live_courses ( title, teachers ( profiles!teachers_user_id_fkey ( first_name, last_name ) ) )')
      .not('recording_status', 'is', null)
      .order('starts_at', { ascending: false })
      .limit(100)
    return c.json({
      directs: ((data ?? []) as Record<string, unknown>[]).map((d) => {
        const cours = one(d.live_courses as LiePanneau)
        return {
          id: d.id,
          titre: (cours?.title as string | null) ?? 'Séance en direct',
          professeur: nomDe(one(one(cours?.teachers as LiePanneau)?.profiles as LiePanneau)),
          le: d.starts_at,
          minutes: d.duration_minutes,
          etat: d.recording_status,
        }
      }),
    })
  }
  const { data } = await service
    .from('video_courses')
    .select('id, title, status, price, purchase_count, updated_at, teachers ( profiles!teachers_user_id_fkey ( first_name, last_name ) )')
    .eq('status', ['EN_REVUE', 'PUBLISHED', 'HIDDEN', 'DRAFT'].includes(etat) ? etat : 'EN_REVUE')
    .order('updated_at', { ascending: false })
    .limit(100)
  return c.json({
    videos: ((data ?? []) as Record<string, unknown>[]).map((v) => ({
      id: v.id,
      titre: v.title,
      etat: v.status,
      prix: v.price,
      achats: v.purchase_count,
      le: v.updated_at,
      professeur: nomDe(one(one(v.teachers as LiePanneau)?.profiles as LiePanneau)),
    })),
  })
})

app.get('/operations/videos/:id', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  const service = asService()
  const id = c.req.param('id')
  const { data: cours } = await service
    .from('video_courses')
    .select('id, title, description, status, price, purchase_count, revue_motif, updated_at, teacher_id, teachers ( profiles!teachers_user_id_fkey ( first_name, last_name ) )')
    .eq('id', id)
    .maybeSingle()
  if (!cours) return c.json({ error: 'Cours introuvable.' }, 404)
  const { data: elements } = await service
    .from('course_items')
    .select('id, title, kind, position, provider_video_id, provider_status, duration_seconds, course_chapters!inner ( course_id, title, position )')
    .eq('course_chapters.course_id', id)
    .order('position')
  const items = []
  for (const e of (elements ?? []) as Record<string, unknown>[]) {
    const chapitre = one(e.course_chapters as LiePanneau)
    let lecture: string | null = null
    if (e.kind === 'VIDEO' && e.provider_video_id && video && e.provider_status === 'READY') {
      lecture = (await video.playbackUrls(String(e.provider_video_id), { ttlSeconds: 3600 }).catch(() => null))?.iframe ?? null
    }
    items.push({
      id: e.id,
      titre: e.title,
      genre: e.kind,
      chapitre: chapitre?.title ?? null,
      pret: e.provider_status === 'READY',
      minutes: e.duration_seconds ? Math.round(Number(e.duration_seconds) / 60) : null,
      lecture,
    })
  }
  return c.json({
    id: cours.id,
    titre: cours.title,
    description: cours.description ?? null,
    etat: cours.status,
    prix: cours.price,
    achats: cours.purchase_count,
    motif: cours.revue_motif ?? null,
    le: cours.updated_at,
    teacherId: cours.teacher_id,
    professeur: nomDe(one(one(cours.teachers as LiePanneau)?.profiles as LiePanneau)),
    items,
  })
})

const decisionDeVideoSchema = z.object({
  decision: z.enum(['PUBLISHED', 'HIDDEN', 'DRAFT']),
  motif: z.string().trim().max(600).optional(),
})

/** Publier un cours, le masquer, ou le renvoyer au professeur avec un motif. */
app.post('/operations/videos/:id/decision', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  const corps = decisionDeVideoSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Décision illisible.' }, 400)
  const { decision } = corps.data
  const motif = corps.data.motif?.trim() ?? ''
  if (decision !== 'PUBLISHED' && motif.length < 10) {
    return c.json({ error: 'Écrivez pourquoi, en 10 caractères au moins : le professeur le lira.' }, 400)
  }
  const service = asService()
  const { data: cours } = await service.from('video_courses').select('id, title, teachers ( user_id )').eq('id', c.req.param('id')).maybeSingle()
  if (!cours) return c.json({ error: 'Cours introuvable.' }, 404)
  const { error } = await service
    .from('video_courses')
    .update({
      status: decision,
      revue_motif: decision === 'PUBLISHED' ? null : motif,
      revu_par: operateur,
      revu_le: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', cours.id)
  if (error) {
    console.error('[operations] decision video', error.message)
    return c.json({ error: 'La décision n’a pas pu être enregistrée.' }, 500)
  }
  const auteur = one(cours.teachers as LiePanneau)?.user_id
  if (auteur) {
    await service
      .from('notifications')
      .insert({
        id: crypto.randomUUID(),
        user_id: String(auteur),
        kind: 'MESSAGE',
        title: decision === 'PUBLISHED' ? `« ${cours.title} » est publié` : `« ${cours.title} » vous revient`,
        body: decision === 'PUBLISHED' ? 'L’équipe a regardé votre cours : il est en ligne.' : motif,
        route: '/cours/mes-cours',
      })
      .then(() => undefined, () => undefined)
  }
  return c.json({ id: cours.id, etat: decision })
})

const modificationDeVideoSchema = z.object({
  titre: z.string().trim().min(3).max(120),
  description: z.string().trim().max(4000).nullable().optional(),
})

app.put('/operations/videos/:id', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  const corps = modificationDeVideoSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Un titre de 3 caractères au moins est attendu.' }, 400)
  const { error } = await asService()
    .from('video_courses')
    .update({ title: corps.data.titre, description: corps.data.description ?? null, updated_at: new Date().toISOString() })
    .eq('id', c.req.param('id'))
  if (error) return c.json({ error: 'La modification n’a pas pu être enregistrée.' }, 500)
  return c.json({ id: c.req.param('id'), ...corps.data })
})

/** Supprimer un cours : refusé s'il a été acheté (on le masque alors). */
app.delete('/operations/videos/:id', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  const service = asService()
  const { data: cours } = await service.from('video_courses').select('id, purchase_count').eq('id', c.req.param('id')).maybeSingle()
  if (!cours) return c.json({ error: 'Cours introuvable.' }, 404)
  if (Number(cours.purchase_count ?? 0) > 0) {
    return c.json({ error: 'Ce cours a été acheté : masquez-le plutôt, les élèves qui l’ont payé le gardent.' }, 409)
  }
  const { error } = await service.from('video_courses').delete().eq('id', cours.id)
  if (error) return c.json({ error: 'La suppression n’a pas abouti.' }, 500)
  return c.json({ id: cours.id, supprime: true })
})

/* --- Les annonces : valider, encaisser, facturer, répondre (0121) ----------- */

/**
 * La page « Annonces » du panneau : ce qui attend une validation, les
 * factures, et les réclamations — trois onglets, une seule lecture.
 */
app.get('/operations/annonces', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  const service = asService()

  const [aValider, factures, reclamations] = await Promise.all([
    service
      .from('promotions')
      .select('id, title, message, media_paths, starts_at, ends_at, created_at, institutions ( name, city )')
      .eq('visibility', 'PUBLIC')
      .eq('status', 'DRAFT')
      .is('motif_refus', null)
      .order('created_at', { ascending: true })
      .limit(100),
    service
      .from('annonces_facturees')
      .select(`${COLONNES_FACTURE}, institutions ( name )`)
      .order('created_at', { ascending: false })
      .limit(200),
    service
      .from('reclamations_annonces')
      .select('id, facture_id, promotion_id, message, statut, reponse, created_at, resolue_le, institutions ( name )')
      // OUVERTE avant RESOLUE, les plus récentes d'abord.
      .order('statut', { ascending: true })
      .order('created_at', { ascending: false })
      .limit(100),
  ])

  const annonces = (aValider.data ?? []) as Record<string, unknown>[]
  const ids = annonces.map((p) => String(p.id))
  const { data: facturesDesAnnonces } = ids.length
    ? await service
        .from('annonces_facturees')
        .select('promotion_id, statut, montant_gnf')
        .in('promotion_id', ids)
        .in('statut', ['A_PAYER', 'PAYEE'])
    : { data: [] as Record<string, unknown>[] }
  const factureDe = new Map(
    ((facturesDesAnnonces ?? []) as Record<string, unknown>[]).map((f) => [
      String(f.promotion_id),
      { statut: String(f.statut), montantGnf: Number(f.montant_gnf ?? 0) },
    ]),
  )

  const lignesDeFactures = ((factures.data ?? []) as Record<string, unknown>[]).map((f) => ({
    ...factureLue(f),
    ecole: (one(f.institutions as LiePanneau)?.name as string | undefined) ?? 'Établissement',
  }))
  const lignesDeReclamations = ((reclamations.data ?? []) as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    ecole: (one(r.institutions as LiePanneau)?.name as string | undefined) ?? 'Établissement',
    factureId: (r.facture_id as string | null) ?? null,
    promotionId: (r.promotion_id as string | null) ?? null,
    message: String(r.message),
    statut: r.statut as 'OUVERTE' | 'RESOLUE',
    reponse: (r.reponse as string | null) ?? null,
    creeLe: String(r.created_at),
  }))

  const lignesAValider = []
  for (const p of annonces) {
    const ecole = one(p.institutions as LiePanneau)
    const cle = String(p.media_paths ?? '').split(',')[0]
    const url = cle && documents
      ? await documents.presign({ method: 'GET', key: cle, expiresInSeconds: 3600 }).catch(() => null)
      : null
    const debut = Date.parse(String(p.starts_at ?? ''))
    const fin = Date.parse(String(p.ends_at ?? ''))
    lignesAValider.push({
      id: String(p.id),
      titre: String(p.title),
      message: (p.message as string | null) ?? null,
      ecole: (ecole?.name as string | undefined) ?? 'Établissement',
      ville: (ecole?.city as string | undefined) ?? null,
      jours: Number.isFinite(debut) && Number.isFinite(fin) ? Math.max(1, Math.round((fin - debut) / 86_400_000)) : null,
      demandeeLe: String(p.created_at),
      media: url ? { url, type: cle.endsWith('.mp4') ? ('video' as const) : ('image' as const) } : null,
      // `null` : aucune facture, l'abonnement du mois la couvre.
      facture: factureDe.get(String(p.id)) ?? null,
    })
  }

  return c.json({
    aValider: lignesAValider,
    factures: lignesDeFactures,
    reclamations: lignesDeReclamations,
    compte: {
      aValider: lignesAValider.length,
      aPayer: lignesDeFactures.filter((f) => f.statut === 'A_PAYER').length,
      reclamations: lignesDeReclamations.filter((r) => r.statut === 'OUVERTE').length,
    },
  })
})

const decisionDAnnonceSchema = z.object({
  decision: z.enum(['VALIDER', 'REFUSER']),
  motif: z.string().trim().max(600).optional(),
})

/** Valider une annonce pour toute la communauté, ou la refuser avec un motif que l'école lira. */
app.post('/operations/annonces/:id/decision', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  const corps = decisionDAnnonceSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Décision illisible.' }, 400)
  const motif = corps.data.motif?.trim() ?? ''
  if (corps.data.decision === 'REFUSER' && motif.length < 10) {
    return c.json({ error: 'Écrivez pourquoi, en 10 caractères au moins : l’école le lira.' }, 400)
  }

  const service = asService()
  const id = c.req.param('id')
  const { data: p } = await service
    .from('promotions')
    .select('id, institution_id, title, status, visibility')
    .eq('id', id)
    .maybeSingle()
  if (!p || p.visibility !== 'PUBLIC') return c.json({ error: 'Annonce introuvable.' }, 404)
  if (p.status !== 'DRAFT') return c.json({ error: 'Cette annonce a déjà été traitée.' }, 409)
  const ecole = String(p.institution_id)
  const maintenant = new Date().toISOString()

  if (corps.data.decision === 'VALIDER') {
    const { error } = await service
      .from('promotions')
      .update({ valide_le: maintenant, motif_refus: null, updated_at: maintenant })
      .eq('id', id)
      .eq('status', 'DRAFT')
    if (error) {
      console.error('[operations] validation d’annonce', error.message)
      return c.json({ error: 'La décision n’a pas pu être enregistrée.' }, 500)
    }
    const enLigne = await mettreEnLigneSiPrete(id)
    if (!enLigne) {
      await prevenirLEcole(ecole, `« ${String(p.title)} » est validée`, 'Elle passe en ligne dès que sa facture est payée.')
    }
    return c.json({ id, etat: enLigne ? 'EN_LIGNE' : 'VALIDEE' })
  }

  const { error } = await service
    .from('promotions')
    .update({ status: 'ENDED', motif_refus: motif, updated_at: maintenant })
    .eq('id', id)
    .eq('status', 'DRAFT')
  if (error) {
    console.error('[operations] refus d’annonce', error.message)
    return c.json({ error: 'La décision n’a pas pu être enregistrée.' }, 500)
  }
  // Une facture encore à payer ne l'est plus ; une facture payée attend le remboursement.
  await service
    .from('annonces_facturees')
    .update({ statut: 'ANNULEE', note: 'Annonce refusée', traite_par: operateur, updated_at: maintenant })
    .eq('promotion_id', id)
    .eq('statut', 'A_PAYER')
  const { data: payee } = await service
    .from('annonces_facturees')
    .select('id')
    .eq('promotion_id', id)
    .eq('statut', 'PAYEE')
    .maybeSingle()
  await prevenirLEcole(ecole, `« ${String(p.title)} » n’a pas été publiée`, motif)
  return c.json({ id, etat: 'REFUSEE', aRembourser: payee ? String(payee.id) : null })
})

/** Une facture d'annonce, imprimable, vue par l'équipe. */
app.get('/operations/annonces/factures/:id', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  const { data: f } = await asService()
    .from('annonces_facturees')
    .select(`${COLONNES_FACTURE}, note`)
    .eq('id', c.req.param('id'))
    .maybeSingle()
  if (!f) return c.json({ error: 'Facture introuvable.' }, 404)
  const ligne = f as Record<string, unknown>
  return c.json({ ...(await factureImprimable(ligne)), note: (ligne.note as string | null) ?? null })
})

const gesteSurFactureSchema = z.object({
  statut: z.enum(['PAYEE', 'ANNULEE', 'REMBOURSEE']),
  mode: z.enum(['OM', 'MOMO', 'ESPECES', 'VIREMENT']).optional(),
  note: z.string().trim().max(600).optional(),
})

/**
 * Encaisser à la main, annuler (l'annonce devient gratuite), ou rembourser.
 *
 * Trois passages seulement : à payer → payée, à payer → annulée, payée →
 * remboursée. Le numéro de facture est posé par la base au passage à PAYEE.
 */
app.post('/operations/annonces/factures/:id', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  const corps = gesteSurFactureSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Geste illisible.' }, 400)
  const { statut, mode } = corps.data
  if (statut === 'PAYEE' && !mode) return c.json({ error: 'Dites comment le paiement a été reçu.' }, 400)

  const service = asService()
  const id = c.req.param('id')
  const { data: f } = await service
    .from('annonces_facturees')
    .select('id, institution_id, promotion_id, kind, statut')
    .eq('id', id)
    .maybeSingle()
  if (!f) return c.json({ error: 'Facture introuvable.' }, 404)
  const depuis = statut === 'REMBOURSEE' ? 'PAYEE' : 'A_PAYER'
  if (f.statut !== depuis) {
    return c.json({ error: statut === 'REMBOURSEE' ? 'Seule une facture payée se rembourse.' : 'Cette facture n’est plus à payer.' }, 409)
  }

  const maintenant = new Date().toISOString()
  const maj: Record<string, unknown> = { statut, traite_par: operateur, updated_at: maintenant, paiement_etat: null }
  if (statut === 'PAYEE') {
    maj.mode_paiement = mode
    maj.paye_le = maintenant
  }
  if (corps.data.note) maj.note = corps.data.note
  const { data: faite, error } = await service
    .from('annonces_facturees')
    .update(maj)
    .eq('id', id)
    // Le passage tient si personne ne l'a fait entre-temps (le webhook, un collègue).
    .eq('statut', depuis)
    .select('id')
    .maybeSingle()
  if (error) {
    console.error('[operations] geste sur facture d’annonce', error.message)
    return c.json({ error: 'Le geste n’a pas pu être enregistré.' }, 500)
  }
  if (!faite) return c.json({ error: 'Cette facture vient de changer. Rechargez la page.' }, 409)

  const ecole = String(f.institution_id)
  const promotionId = (f.promotion_id as string | null) ?? null
  if (statut === 'PAYEE' || statut === 'ANNULEE') {
    const enLigne = f.kind === 'JOURS' && promotionId ? await mettreEnLigneSiPrete(promotionId) : false
    if (!enLigne) {
      await prevenirLEcole(
        ecole,
        statut === 'PAYEE' ? 'Paiement reçu' : 'Facture annulée',
        statut === 'PAYEE'
          ? f.kind === 'ABONNEMENT'
            ? 'Votre abonnement annonces du mois est actif.'
            : 'Votre annonce passe en ligne dès que l’équipe l’a validée.'
          : 'Vous n’avez rien à payer pour cette annonce.',
      )
    }
  } else {
    if (promotionId) {
      await service
        .from('promotions')
        .update({ status: 'ENDED', updated_at: maintenant })
        .eq('id', promotionId)
        .eq('status', 'ACTIVE')
    }
    await prevenirLEcole(ecole, 'Remboursement', 'Le montant de votre facture d’annonce vous est remboursé.')
  }

  const { data: apres } = await service.from('annonces_facturees').select(`${COLONNES_FACTURE}, note`).eq('id', id).maybeSingle()
  return c.json(apres ? await factureImprimable(apres as Record<string, unknown>) : { id, statut })
})

const reponseAReclamationSchema = z.object({ reponse: z.string().trim().min(3).max(1000) })

/** Répondre à une réclamation : l'école lit la réponse sur sa page des annonces. */
app.post('/operations/annonces/reclamations/:id', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  const corps = reponseAReclamationSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Écrivez une réponse.' }, 400)

  const service = asService()
  const { data: r, error } = await service
    .from('reclamations_annonces')
    .update({
      statut: 'RESOLUE',
      reponse: corps.data.reponse,
      resolue_le: new Date().toISOString(),
      resolue_par: operateur,
    })
    .eq('id', c.req.param('id'))
    .select('id, institution_id')
    .maybeSingle()
  if (error) {
    console.error('[operations] réponse à une réclamation', error.message)
    return c.json({ error: 'La réponse n’a pas pu être enregistrée.' }, 500)
  }
  if (!r) return c.json({ error: 'Réclamation introuvable.' }, 404)
  await prevenirLEcole(String(r.institution_id), 'Réponse à votre réclamation', corps.data.reponse)
  return c.json({ id: r.id, statut: 'RESOLUE' })
})

/** Un direct enregistré : l'équipe le regarde comme une vidéo. */
app.get('/operations/directs/:id', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  const { data: seance } = await asService()
    .from('live_sessions')
    .select('id, starts_at, duration_minutes, recording_status, recording_video_id, live_courses ( title, teachers ( profiles!teachers_user_id_fkey ( first_name, last_name ) ) )')
    .eq('id', c.req.param('id'))
    .maybeSingle()
  if (!seance) return c.json({ error: 'Séance introuvable.' }, 404)
  const cours = one(seance.live_courses as LiePanneau)
  const lecture = seance.recording_video_id && video
    ? (await video.playbackUrls(String(seance.recording_video_id), { ttlSeconds: 3600 }).catch(() => null))?.iframe ?? null
    : null
  return c.json({
    id: seance.id,
    titre: (cours?.title as string | null) ?? 'Séance en direct',
    professeur: nomDe(one(one(cours?.teachers as LiePanneau)?.profiles as LiePanneau)),
    le: seance.starts_at,
    minutes: seance.duration_minutes,
    etat: seance.recording_status,
    lecture,
  })
})

/* --- Un établissement dépose ses documents (0114) -------------------------- */

const TYPES_DE_DOCUMENT_D_ECOLE = ['AGREMENT', 'REGISTRE', 'IDENTITE_RESPONSABLE', 'AUTRE'] as const
const FORMATS_DE_DOCUMENT: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

app.get('/institution/documents', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)
  const { data } = await asService()
    .from('institution_documents')
    .select('id, type, nom, size_bytes, created_at')
    .eq('institution_id', institutionId)
    .order('created_at', { ascending: false })
  return c.json({
    documents: ((data ?? []) as Record<string, unknown>[]).map((d) => ({
      id: d.id,
      type: d.type,
      nom: d.nom ?? null,
      sizeBytes: d.size_bytes ?? null,
      recuLe: d.created_at,
    })),
  })
})

app.post('/institution/documents/depot', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)
  if (!documents) return c.json({ error: 'Le dépôt de fichiers est indisponible pour le moment.' }, 503)
  const corps = await c.req
    .json<{ contentType?: unknown; sizeBytes?: unknown }>()
    .catch(() => ({}) as { contentType?: unknown; sizeBytes?: unknown })
  const extension = FORMATS_DE_DOCUMENT[String(corps.contentType ?? '')]
  if (!extension) return c.json({ error: 'Un PDF ou une photo (JPEG, PNG, WebP) est attendu.' }, 422)
  const taille = typeof corps.sizeBytes === 'number' ? corps.sizeBytes : 0
  if (taille <= 0 || taille > 10 * 1024 * 1024) return c.json({ error: 'Le document doit peser moins de 10 Mo.' }, 422)
  const cle = `ecoles/${institutionId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${extension}`
  return c.json({
    key: cle,
    uploadUrl: await documents.presign({ method: 'PUT', key: cle, expiresInSeconds: 600 }),
    expiresInSeconds: 600,
  })
})

const documentDEcoleSchema = z.object({
  cle: z.string().min(10).max(300),
  type: z.enum(TYPES_DE_DOCUMENT_D_ECOLE),
  nom: z.string().trim().max(200).optional(),
  taille: z.number().int().min(1).max(10 * 1024 * 1024).optional(),
})

app.post('/institution/documents', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé à un établissement.' }, 403)
  const corps = documentDEcoleSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)
  if (!corps.data.cle.startsWith(`ecoles/${institutionId}/`) || corps.data.cle.includes('..')) {
    return c.json({ error: 'Ce document n’est pas le vôtre.' }, 403)
  }
  const { data, error } = await asService()
    .from('institution_documents')
    .insert({
      institution_id: institutionId,
      type: corps.data.type,
      storage_path: corps.data.cle,
      nom: corps.data.nom ?? null,
      size_bytes: corps.data.taille ?? null,
    })
    .select('id, created_at')
    .single()
  if (error) {
    console.error('[ecole] document', error.message)
    return c.json({ error: 'Le document n’a pas pu être enregistré. Réessayez.' }, 500)
  }
  return c.json({ id: data.id, recuLe: data.created_at })
})

app.post('/operations/ecoles/:id/decision', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)

  const corps = decisionDEcoleSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Décision illisible.' }, 400)
  const { decision } = corps.data
  if (!motifDEcoleRecevable(corps.data.motif)) {
    return c.json(
      {
        error:
          decision === 'VERIFIED'
            ? `Écrivez comment vous avez vérifié cet établissement, en ${MOTIF_D_ECOLE_MIN} caractères au moins.`
            : `Écrivez pourquoi l’établissement est refusé, en ${MOTIF_D_ECOLE_MIN} caractères au moins : il le lira.`,
      },
      400,
    )
  }
  const motif = corps.data.motif.trim()

  const id = c.req.param('id')
  const service = asService()
  const { data: ecole } = await service
    .from('institutions')
    .select('id, name, owner_id, verification_status')
    .eq('id', id)
    .maybeSingle()
  if (!ecole) return c.json({ error: 'Établissement introuvable.' }, 404)

  // Vérifier, c'est avoir lu (25/12, 0114) : au moins un document, et tous ouverts.
  if (decision === 'VERIFIED') {
    const { data: pieces } = await service.from('institution_documents').select('id, ouvert_le').eq('institution_id', id)
    const liste = (pieces ?? []) as { id: string; ouvert_le: string | null }[]
    if (liste.length === 0) {
      return c.json({ error: 'Cet établissement n’a déposé aucun document : il ne peut pas encore être vérifié.' }, 409)
    }
    const nonLus = liste.filter((d) => !d.ouvert_le).length
    if (nonLus > 0) {
      return c.json({ error: `Ouvrez d’abord ${nonLus > 1 ? `les ${nonLus} documents non lus` : 'le document non lu'} de l’établissement.` }, 409)
    }
  }
  const actuel = String(ecole.verification_status)
  if (!decisionPossible(actuel, decision)) {
    return c.json(
      {
        error:
          actuel === 'VERIFIED'
            ? 'Cet établissement est déjà vérifié.'
            : 'Cet établissement est déjà refusé. Il peut seulement être vérifié.',
        etat: actuel,
      },
      409,
    )
  }
  const retrait = estUnRetrait(actuel, decision)

  // La clé de service : `institutions_guard` (0072) refuse cette colonne à
  // tout autre appelant. Le filtre sur l'état d'avant évite qu'une seconde
  // décision, partie d'un autre poste, n'écrase la première.
  const { data: posee, error } = await service
    .from('institutions')
    .update({ verification_status: decision })
    .eq('id', id)
    .eq('verification_status', actuel)
    .select('id')
    .maybeSingle()
  if (error) {
    console.error('[ecoles] decision non ecrite', error.message)
    return c.json({ error: 'La décision n’a pas pu être enregistrée. Réessayez.' }, 503)
  }
  if (!posee) {
    return c.json({ error: 'Cet établissement vient d’être tranché par quelqu’un d’autre.' }, 409)
  }

  // La trace de la décision et la notification : jamais au prix de la
  // décision elle-même, qui est écrite.
  try {
    // `decided_by` (24/12, migration 0109) : qui a décidé est écrit ici aussi,
    // plus seulement dans le journal d'audit. Et l'échec se lit : supabase-js
    // ne lève pas, le `catch` plus bas ne voyait donc jamais une trace perdue.
    const { error: trace } = await service
      .from('institution_verifications')
      .insert({ institution_id: id, decision, motif, decided_by: operateur })
    if (trace) console.error('[ecoles] trace de la decision non ecrite', id, trace.message)
    if (ecole.owner_id) {
      const message = messagePourLEcole(decision, String(ecole.name ?? ''), motif, retrait)
      await service.from('notifications').insert({
        id: crypto.randomUUID(),
        user_id: ecole.owner_id as string,
        kind: 'ECOLE_VERIFICATION',
        title: message.title,
        body: message.body,
        // Le profil de l'établissement, dans l'application ; le site le
        // traduit en `/profil`.
        route: '/institution/profile',
      })
    }
  } catch (cause) {
    console.error('[ecoles] trace ou notification non ecrite', cause)
  }

  return c.json({ id, etat: decision, retrait })
})

/* ===========================================================================
 * Les revenus et les retraits
 * ===========================================================================
 *
 * --- Pourquoi un calcul et non un solde stocke --------------------------
 *
 * Trois sources alimentent ce que gagne un professeur, et aucune n'a la meme
 * forme : les places vendues sur ses seances, les achats de ses cours video,
 * les echeances reglees de ses contrats. Un solde stocke devrait etre mis a
 * jour par chacun de ces trois chemins, et le jour ou l'un oublie, c'est le
 * solde qu'on croit plutot que les mouvements.
 *
 * `revenus_enseignant()` (migration 0031) additionne les trois en une
 * requete, sous `security definer` : les places appartiennent aux familles,
 * et leurs politiques cachent au professeur ce qu'il a lui-meme encaisse.
 */

/**
 * Le plancher d'un retrait.
 *
 * Chaque virement Orange Money coute une commission a peu pres fixe : sous
 * ce montant, elle mange la somme. Le professeur attend donc d'avoir de quoi
 * que le virement vaille la peine, et l'ecran le lui dit avant qu'il demande.
 */
const RETRAIT_MINIMUM = 50_000

app.get('/teacher/revenue', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const service = asService()

  const { data, error } = await service.rpc('revenus_enseignant', {
    prof: teacherId,
  })
  if (error) {
    console.error('[revenus] calcul impossible', error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }

  // `returns table` rend un tableau d'une ligne.
  const ligne = (Array.isArray(data) ? data[0] : data) as Record<
    string,
    number
  > | null

  const direct = Number(ligne?.direct_gnf ?? 0)
  const videos = Number(ligne?.videos_gnf ?? 0)
  const contrats = Number(ligne?.contrats_gnf ?? 0)
  const retire = Number(ligne?.retire_gnf ?? 0)
  const enCours = Number(ligne?.en_cours_gnf ?? 0)

  const { data: retraits } = await service
    .from('payout_requests')
    .select('id, amount, method, status, decision_note, requested_at, settled_at')
    .eq('teacher_id', teacherId)
    .order('requested_at', { ascending: false })
    .limit(20)

  const gagne = direct + videos + contrats

  return c.json({
    // Ce qui a ete gagne, par origine : « 1 200 000 » sans dire d'ou il
    // vient ne permet pas de decider quoi faire de plus.
    earned: { live: direct, videos, contracts: contrats, total: gagne },
    seats: Number(ligne?.places ?? 0),
    purchases: Number(ligne?.achats ?? 0),
    paidOut: retire,
    pending: enCours,
    // Ce qu'il peut demander maintenant. Jamais negatif : un arrondi ou une
    // correction manuelle ne doit pas afficher « -15 000 a retirer ».
    available: Math.max(0, gagne - retire - enCours),
    minimum: RETRAIT_MINIMUM,
    payouts: (retraits ?? []).map((r) => ({
      id: r.id,
      amount: r.amount,
      method: r.method,
      status: r.status,
      note: r.decision_note,
      requestedAt: r.requested_at,
      settledAt: r.settled_at,
    })),
  })
})

const retraitSchema = z.object({
  amount: z.number().int().positive(),
  method: z.enum(['ORANGE', 'MTN', 'CASH']),
  /** Les quatre derniers chiffres du numero, pour qu'il reconnaisse le sien. */
  last4: z
    .string()
    .regex(/^[0-9]{4}$/)
    .optional(),
})

/**
 * Demander un retrait.
 *
 * Le montant est verifie **ici** contre ce qui est reellement disponible, et
 * c'est pourquoi `payout_requests` n'a aucune politique d'insertion : un
 * client qui pourrait inserer demanderait un million sur un solde de zero.
 *
 * Le double appui est tenu par l'index partiel de 0031, pas par ce code : une
 * seule demande peut etre en cours par professeur, et c'est la base qui le
 * refuse. Un controle en lecture puis ecriture laisserait passer deux
 * requetes parties en meme temps.
 */
app.post('/teacher/payouts', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const corps = retraitSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)
  const { amount, method, last4 } = corps.data

  // L'identite verifiee avant tout versement (28/12) : l'argent part vers un
  // numero, et il faut savoir a qui. Le diplome n'est pas demande ici — il
  // sert a enseigner, pas a etre paye.
  const { data: pieces } = await asService()
    .from('teachers')
    .select('identity_status')
    .eq('id', teacherId)
    .maybeSingle()
  if (pieces?.identity_status !== 'VERIFIED') {
    return c.json(
      {
        error:
          'Pour retirer votre argent, votre identité doit être vérifiée. '
          + 'Déposez votre pièce depuis votre dossier.',
        dossier: true,
      },
      403,
    )
  }

  if (amount < RETRAIT_MINIMUM) {
    return c.json(
      {
        error:
          `Le retrait minimum est de ${RETRAIT_MINIMUM.toLocaleString('fr-FR')} `
          + 'GNF : en dessous, les frais de transfert dépasseraient le montant.',
      },
      400,
    )
  }

  const service = asService()

  const { data, error: erreurCalcul } = await service.rpc(
    'revenus_enseignant',
    { prof: teacherId },
  )
  if (erreurCalcul) {
    console.error('[retrait] calcul impossible', erreurCalcul)
    return c.json({ error: 'Le calcul n’a pas abouti. Réessayez dans un instant.' }, 500)
  }
  const ligne = (Array.isArray(data) ? data[0] : data) as Record<
    string,
    number
  > | null
  const disponible = Math.max(
    0,
    Number(ligne?.direct_gnf ?? 0)
      + Number(ligne?.videos_gnf ?? 0)
      + Number(ligne?.contrats_gnf ?? 0)
      - Number(ligne?.retire_gnf ?? 0)
      - Number(ligne?.en_cours_gnf ?? 0),
  )

  if (amount > disponible) {
    return c.json(
      {
        error:
          'Montant supérieur à ce qui est disponible '
          + `(${disponible.toLocaleString('fr-FR')} GNF).`,
      },
      400,
    )
  }

  const { data: creee, error } = await service
    .from('payout_requests')
    .insert({
      teacher_id: teacherId,
      amount,
      method,
      method_last4: last4 ?? null,
    })
    .select('id, amount, method, status, requested_at')
    .single()

  if (error) {
    // 23505 : l'index partiel a refuse une seconde demande en cours. Ce n'est
    // pas une panne, c'est la reponse — et elle se lit mieux ainsi qu'en
    // « erreur serveur ».
    if (error.code === '23505') {
      return c.json(
        {
          error:
            'Vous avez déjà une demande en cours. Elle doit être réglée '
            + 'avant la suivante.',
        },
        409,
      )
    }
    console.error('[retrait] enregistrement impossible', error)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  return c.json({
    id: creee.id,
    amount: creee.amount,
    method: creee.method,
    status: creee.status,
    requestedAt: creee.requested_at,
  })
})

/* ===========================================================================
 * Les cours a domicile
 * ===========================================================================
 *
 * --- Pourquoi c'est la ligne la plus importante de cette serie -----------
 *
 * C'est la plus riche du modele economique : 500 000 a 900 000 GNF par mois
 * et par eleve, contre quelques milliers pour une place en direct. Les
 * tables existaient depuis `0001_schema.sql` ; aucune route ne les servait,
 * sur aucun client. Une offre a domicile ne pouvait donc ni se publier ni se
 * recevoir.
 *
 * --- Une offre, pas un tarif impose --------------------------------------
 *
 * `hourly_rate` est ce que le professeur demande, et le dossier de reference
 * le dit explicitement : on est toujours pret a negocier avec les parents.
 * Le serveur ne plafonne donc rien — il refuse seulement l'absurde, qui
 * trahit une faute de frappe plutot qu'une intention.
 */

const offreDomicileSchema = z.object({
  subjectId: z.string().min(1),
  levelIds: z.array(z.string().min(1)).min(1).max(12),
  mode: z.enum(['AT_STUDENT', 'AT_TEACHER', 'ONLINE']).default('AT_STUDENT'),
  // 1 000 a 5 000 000 GNF : en dessous c'est un zero oublie, au-dessus c'en
  // est un de trop. Entre les deux, c'est au professeur de decider.
  hourlyRate: z.number().int().min(1_000).max(5_000_000).optional(),
  // Le plafond, facultatif : absent, l'offre annonce un prix unique.
  hourlyRateMax: z.number().int().min(1_000).max(5_000_000).optional(),
  city: z.string().max(80).optional(),
  districts: z.array(z.string().min(1).max(80)).max(12).default([]),
  availabilityNote: z.string().max(400).optional(),
  description: z.string().max(1500).optional(),
  active: z.boolean().default(true),
})
  /*
   * Le plafond n'est jamais sous le plancher.
   *
   * La base le refuse aussi, et c'est voulu — la file de synchronisation
   * ecrit la meme colonne sans traverser cette route. Mais une contrainte
   * Postgres rend un message qui ne parle pas francais, et il arrive apres
   * que l'offre a ete envoyee. Ici, le refus est lisible.
   *
   * On n'inverse pas les deux bornes en silence : inverser ferait annoncer
   * un tarif que le professeur n'a jamais ecrit, et c'est la famille qui
   * lirait le mauvais nombre.
   */
  .refine(
    (o) =>
      o.hourlyRateMax === undefined
      || o.hourlyRate === undefined
      || o.hourlyRateMax >= o.hourlyRate,
    { message: 'Le tarif maximum ne peut pas être sous le minimum.' },
  )

/**
 * Les offres a domicile, publiques.
 *
 * Publique comme la liste des professeurs et celle des offres d'emploi : on
 * regarde avant d'ouvrir un compte, et l'accueil promet deja que « le compte
 * n'est reclame qu'au moment de contacter quelqu'un ». RLS l'autorise depuis
 * 0002 — `active or teacher_id = my_teacher_id()`.
 *
 * Ce qu'elle ne montre pas, et ne doit jamais montrer : le telephone, le
 * courriel et les pieces. Ils ne circulent qu'apres mise en relation (§30).
 */
app.get('/tutoring/offers', async (c) => {
  const ville = (c.req.query('city') ?? '').trim()
  const matiere = (c.req.query('subjectId') ?? '').trim()

  let requete = asService()
    .from('tutoring_services')
      /*
       * `*` et non la liste des colonnes, depuis le 22/10.
       *
       * Une colonne ajoutee par migration ne doit pas pouvoir casser cette
       * route **avant** que la migration soit posee. Nommer
       * `hourly_rate_max` dans la liste a fait exactement cela : PostgREST
       * refuse le SELECT entier pour une colonne inconnue, le Worker a rendu
       * 500, et l'annuaire des cours a domicile — l'onglet principal d'une
       * famille, d'un eleve, d'une ecole et d'un visiteur — s'est vide d'un
       * coup.
       *
       * Le Worker et les migrations se deploient separement, et dans
       * n'importe quel ordre. `*` rend ce qui existe : avant la migration le
       * plafond est absent, ce qui veut dire « prix unique », et c'est
       * exactement ce qu'il faut afficher.
       */
    /*
     * --- La septieme requete ambigue de la 0046 (trouvee le 26/10) ------
     *
     * `profiles!inner` sans nommer la cle. La migration 0046 a cree un
     * **second** chemin de `teachers` vers `profiles`, et PostgREST refuse
     * alors de choisir : `PGRST201`, 300, et cette route rend 500.
     *
     * Six requetes ont ete corrigees le 25/10. Celle-ci ne l'a pas ete, et
     * la sonde ne la voyait pas : son argument finissait par une virgule, ce
     * qui la faisait classer parmi les requetes « composees autrement que
     * par des litteraux » et donc **ignorer en silence**.
     *
     * C'est l'onglet principal d'une famille, d'un eleve, d'une ecole et
     * d'un visiteur. Il est vide en production depuis la 0046.
     *
     * `!inner` est garde **apres** le nom de la cle : c'est lui qui permet
     * de filtrer sur `teachers.profiles.suspended` juste en dessous.
     */
    .select(
      '*, subjects ( id, name ), '
        + 'teachers!inner ( id, headline, city, years_experience, '
        + 'profiles!teachers_user_id_fkey!inner '
        + '( first_name, last_name, suspended ) )',
    )
    .eq('active', true)
    // Un compte suspendu ne doit pas rester au catalogue : la jointure
    // `!inner` sur `profiles` permet de filtrer dessus.
    .eq('teachers.profiles.suspended', false)
    .order('created_at', { ascending: false })
    .limit(60)

  if (ville) requete = requete.ilike('city', `%${ville}%`)
  if (matiere) requete = requete.eq('subject_id', matiere)

  const { data, error } = await requete
  if (error) {
    console.error('[domicile] catalogue illisible', error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }

  const lignes = (data ?? []) as unknown as Record<string, unknown>[]

  return c.json({
    offers: lignes.map((offre) => {
      const matiereLue = offre.subjects as { id?: string; name?: string } | null
      const prof = offre.teachers as Record<string, unknown> | null
      const compte = prof?.profiles as Record<string, unknown> | null
      const prenom = String(compte?.first_name ?? '').trim()
      const nom = String(compte?.last_name ?? '').trim()
      return {
        id: offre.id,
        teacherId: offre.teacher_id,
        // Le prenom et l'initiale, pas le nom complet : c'est ce que montre
        // deja la liste publique des professeurs.
        teacherName: nom ? `${prenom} ${nom.charAt(0)}.` : prenom,
        headline: prof?.headline ?? null,
        yearsExperience: prof?.years_experience ?? 0,
        subject: {
          id: matiereLue?.id ?? offre.subject_id,
          name: matiereLue?.name ?? '',
        },
        levelIds: offre.level_ids ?? [],
        mode: offre.mode,
        hourlyRate: offre.hourly_rate,
        hourlyRateMax: offre.hourly_rate_max,
        city: offre.city,
        districts: offre.districts ?? [],
        availabilityNote: offre.availability_note,
        description: offre.description,
      }
    }),
  })
})

/** Mes offres a domicile. */
app.get('/tutoring/services/mine', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ services: [] })

  const { data, error } = await asService()
    .from('tutoring_services')
      /*
       * `*` et non la liste des colonnes, depuis le 22/10.
       *
       * Une colonne ajoutee par migration ne doit pas pouvoir casser cette
       * route **avant** que la migration soit posee. Nommer
       * `hourly_rate_max` dans la liste a fait exactement cela : PostgREST
       * refuse le SELECT entier pour une colonne inconnue, le Worker a rendu
       * 500, et l'annuaire des cours a domicile — l'onglet principal d'une
       * famille, d'un eleve, d'une ecole et d'un visiteur — s'est vide d'un
       * coup.
       *
       * Le Worker et les migrations se deploient separement, et dans
       * n'importe quel ordre. `*` rend ce qui existe : avant la migration le
       * plafond est absent, ce qui veut dire « prix unique », et c'est
       * exactement ce qu'il faut afficher.
       */
    .select('*, subjects ( id, name )')
    .eq('teacher_id', teacherId)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('[domicile] lecture impossible', error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }

  // La relation imbriquee depasse l'inference de supabase-js, qui rend alors
  // un type d'erreur. Meme transtypage que partout ailleurs dans ce fichier.
  const offres = (data ?? []) as unknown as Record<string, unknown>[]

  return c.json({
    services: offres.map((offre) => {
      const matiere = offre.subjects as { id?: string; name?: string } | null
      return {
        id: offre.id,
        subject: { id: matiere?.id ?? offre.subject_id, name: matiere?.name ?? '' },
        levelIds: offre.level_ids ?? [],
        mode: offre.mode,
        hourlyRate: offre.hourly_rate,
        hourlyRateMax: offre.hourly_rate_max,
        city: offre.city,
        districts: offre.districts ?? [],
        availabilityNote: offre.availability_note,
        description: offre.description,
        active: offre.active,
        createdAt: offre.created_at,
      }
    }),
  })
})

/** Publier une offre a domicile. */
app.post('/tutoring/services', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const corps = offreDomicileSchema.safeParse(
    await c.req.json().catch(() => ({})),
  )
  if (!corps.success) {
    return c.json(
      { error: 'Offre incomplète : matière et au moins un niveau.' },
      400,
    )
  }
  const o = corps.data

  const service = asService()

  // La ville par defaut est celle du profil : la redemander alors qu'elle a
  // ete donnee a l'inscription est exactement la redondance que l'audit du
  // 04/10 reprochait au parcours.
  let ville = o.city
  if (!ville) {
    const { data: fiche } = await service
      .from('teachers')
      .select('city')
      .eq('id', teacherId)
      .maybeSingle()
    ville = (fiche?.city as string) ?? undefined
  }

  const { data, error } = await service
    .from('tutoring_services')
    .insert({
      teacher_id: teacherId,
      subject_id: o.subjectId,
      level_ids: o.levelIds,
      mode: o.mode,
      hourly_rate: o.hourlyRate ?? null,
      // Le plafond : absent, l'offre annonce un prix unique. La base refuse
      // un plafond sous le plancher — la contrainte est la et pas seulement
      // dans l'ecran, parce que la file de synchronisation ecrit la meme
      // colonne sans le traverser.
      //
      // La cle n'est posee que s'il y a un plafond : avant la migration, la
      // colonne n'existe pas, et l'envoyer a `null` ferait refuser toute la
      // publication. Un professeur ne pourrait plus publier d'offre du tout.
      ...(o.hourlyRateMax === undefined
        ? {}
        : { hourly_rate_max: o.hourlyRateMax }),
      city: ville ?? null,
      districts: o.districts,
      availability_note: o.availabilityNote ?? null,
      description: o.description ?? null,
      active: o.active,
    })
    .select('id')
    .single()

  if (error) {
    // 23503 : la matiere n'existe pas. Le dire plutot que « erreur serveur ».
    if (error.code === '23503') {
      return c.json({ error: 'Matière ou niveau inconnu.' }, 400)
    }
    console.error('[domicile] publication impossible', error)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  return c.json({ id: data.id })
})

/** Retirer ou remettre une offre. */
app.patch('/tutoring/services/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const corps = z
    .object({
      active: z.boolean().optional(),
      hourlyRate: z.number().int().min(1_000).max(5_000_000).optional(),
      hourlyRateMax: z.number().int().min(1_000).max(5_000_000).nullable()
        .optional(),
    })
    .safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const modification: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  }
  if (corps.data.active !== undefined) modification.active = corps.data.active
  if (corps.data.hourlyRate !== undefined) {
    modification.hourly_rate = corps.data.hourlyRate
  }
  // `null` est une valeur, et non une absence : c'est ainsi qu'un professeur
  // revient d'un intervalle a un prix unique. `undefined` laisse la colonne
  // telle quelle.
  if (corps.data.hourlyRateMax !== undefined) {
    modification.hourly_rate_max = corps.data.hourlyRateMax
  }

  const { data, error } = await asService()
    .from('tutoring_services')
    .update(modification)
    .eq('id', c.req.param('id'))
    .eq('teacher_id', teacherId)
    .select('id, active, hourly_rate')
    .maybeSingle()

  if (error) {
    console.error('[domicile] mise a jour impossible', error)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 500)
  }
  if (!data) return c.json({ error: 'Offre introuvable.' }, 404)

  return c.json({ id: data.id, active: data.active, hourlyRate: data.hourly_rate })
})

/**
 * Les demandes recues sur mes offres.
 *
 * Lu avec la cle de service, et restreint a la main : le professeur voit le
 * prenom de l'enfant, la matiere et la date souhaitee. Ni telephone ni
 * adresse — ils ne circulent qu'apres mise en relation (§30), et c'est la
 * seule chose qui rende acceptable qu'un inconnu publie une offre a domicile
 * pour des mineurs.
 */
/**
 * Demander un cours à domicile, et retrouver ses demandes (17/12).
 *
 * Seul le téléphone écrivait, par sa file de synchronisation, et ne vérifiait
 * qu'une demande ouverte par offre sur l'appareil. Le site renvoyait à
 * l'application. Ici le serveur vérifie l'offre, refuse une seconde demande
 * ouverte et prévient le professeur.
 */
app.post('/tutoring/requests', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const corps = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
  const serviceId = typeof corps.serviceId === 'string' ? corps.serviceId : ''
  const message =
    typeof corps.message === 'string' ? corps.message.trim().slice(0, 300) : ''
  const debut =
    typeof corps.preferredStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(corps.preferredStart)
      ? corps.preferredStart
      : null
  if (!serviceId) return c.json({ error: 'Choisissez un cours.' }, 400)

  const service = asService()
  const { data: eleve } = await service
    .from('students')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()
  if (!eleve) return c.json({ error: 'Réservé aux élèves et aux familles.' }, 403)

  const { data: offre } = await service
    .from('tutoring_services')
    .select('id, active, teacher_id, subjects ( name ), teachers ( user_id )')
    .eq('id', serviceId)
    .maybeSingle()
  if (!offre || offre.active !== true) {
    return c.json({ error: 'Ce cours n’est plus proposé.' }, 409)
  }

  const { data: ouverte } = await service
    .from('tutoring_requests')
    .select('id')
    .eq('student_id', eleve.id as string)
    .eq('service_id', serviceId)
    .in('status', ['SENT', 'ACCEPTED'])
    .limit(1)
  if ((ouverte ?? []).length > 0) {
    return c.json({ error: 'Vous avez déjà une demande en cours pour ce cours.' }, 409)
  }

  const { data: creee, error } = await service
    .from('tutoring_requests')
    .insert({
      id: crypto.randomUUID(),
      student_id: eleve.id as string,
      service_id: serviceId,
      message: message || null,
      preferred_start: debut,
      status: 'SENT',
    })
    .select('id, status')
    .single()
  if (error || !creee) {
    console.error('[domicile] demande non enregistree', error)
    return c.json({ error: 'La demande n’a pas pu être envoyée. Réessayez.' }, 500)
  }

  // Le professeur est prévenu ; l'échec d'une notification n'annule pas la
  // demande, qui reste visible dans sa liste.
  const prof = one(offre.teachers as never) as { user_id?: string } | undefined
  const matiere = (one(offre.subjects as never) as { name?: string } | undefined)?.name
  if (prof?.user_id) {
    const { data: profil } = await service
      .from('profiles')
      .select('first_name')
      .eq('id', userId)
      .maybeSingle()
    await service
      .from('notifications')
      .insert({
        id: crypto.randomUUID(),
        user_id: prof.user_id,
        kind: 'MESSAGE',
        title: 'Une demande de cours à domicile',
        body: `${(profil?.first_name as string | undefined) ?? 'Un élève'} demande des cours${matiere ? ` de ${matiere}` : ''}.`,
        route: '/teacher/tutoring',
      })
      .then(() => undefined, () => undefined)
  }

  return c.json({ id: creee.id, status: creee.status }, 201)
})

app.get('/tutoring/requests/mine', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const service = asService()
  const { data: eleve } = await service
    .from('students')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()
  if (!eleve) return c.json({ requests: [] })

  const { data } = await service
    .from('tutoring_requests')
    .select(
      'id, status, message, preferred_start, created_at, responded_at, '
        + 'tutoring_services ( id, subjects ( name ), teachers ( id, profiles!teachers_user_id_fkey ( first_name, last_name ) ) )',
    )
    .eq('student_id', eleve.id as string)
    .order('created_at', { ascending: false })
    .limit(30)

  const lignes = (data ?? []) as unknown as Record<string, unknown>[]
  return c.json({
    requests: lignes.map((ligne) => {
      const offre = one(ligne.tutoring_services as never) as Record<string, unknown> | undefined
      const prof = one(offre?.teachers as never) as Record<string, unknown> | undefined
      const identite = one(prof?.profiles as never) as Record<string, unknown> | undefined
      return {
        id: ligne.id,
        status: ligne.status,
        createdAt: ligne.created_at,
        respondedAt: ligne.responded_at,
        preferredStart: ligne.preferred_start,
        subject: (one(offre?.subjects as never) as { name?: string } | undefined)?.name ?? null,
        teacherId: prof?.id ?? null,
        teacherName: identite
          ? `${identite.first_name ?? ''} ${identite.last_name ?? ''}`.trim()
          : '',
      }
    }),
  })
})

app.get('/tutoring/requests', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ requests: [] })

  const service = asService()

  const { data: miennes } = await service
    .from('tutoring_services')
    .select('id')
    .eq('teacher_id', teacherId)

  const ids = (miennes ?? []).map((o) => o.id as string)
  if (ids.length === 0) return c.json({ requests: [] })

  const { data, error } = await service
    .from('tutoring_requests')
    .select(
      'id, service_id, status, message, preferred_start, created_at, '
        + 'responded_at, students ( profiles ( first_name ) ), '
        + 'tutoring_services ( subjects ( name ) )',
    )
    .in('service_id', ids)
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) {
    console.error('[domicile] demandes illisibles', error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }

  const lignes = (data ?? []) as unknown as Record<string, unknown>[]

  return c.json({
    requests: lignes.map((demande) => {
      const offre = demande.tutoring_services as {
        subjects?: { name?: string } | null
      } | null
      return {
        id: demande.id,
        serviceId: demande.service_id,
        status: demande.status,
        message: demande.message,
        preferredStart: demande.preferred_start,
        createdAt: demande.created_at,
        respondedAt: demande.responded_at,
        studentName: prenomDeLEleve(demande.students) ?? 'Élève',
        subject: offre?.subjects?.name ?? null,
      }
    }),
  })
})

/**
 * Accepter ou refuser une demande.
 *
 * Accepter ouvre le groupe de discussion : c'est le moment ou les deux
 * personnes ont une raison de se parler, et c'est ce passage-la qui
 * transforme une annonce en relation.
 */
app.patch('/tutoring/requests/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const corps = z
    .object({ status: z.enum(['ACCEPTED', 'DECLINED']) })
    .safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const service = asService()
  const demandeId = c.req.param('id')

  // L'offre visee est-elle bien la mienne ? Une demande se designe par son
  // identifiant, et rien dans la table ne porte le professeur : c'est la
  // jointure qui le dit.
  const { data: demande } = await service
    .from('tutoring_requests')
    .select('id, service_id, tutoring_services!inner ( teacher_id )')
    .eq('id', demandeId)
    .eq('tutoring_services.teacher_id', teacherId)
    .maybeSingle()

  if (!demande) return c.json({ error: 'Demande introuvable.' }, 404)

  const { error } = await service
    .from('tutoring_requests')
    .update({
      status: corps.data.status,
      responded_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', demandeId)

  if (error) {
    console.error('[domicile] reponse impossible', error)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  return c.json({ id: demandeId, status: corps.data.status })
})

/* ===========================================================================
 * L'assistant
 * ===========================================================================
 *
 * --- Ou vit la cle, et pourquoi -----------------------------------------
 *
 * Le navigateur ne parle jamais a Google. Il parle a cette route, qui detient
 * l'unique cle et decide qui a le droit de s'en servir. Une cle prefixee
 * `VITE_` serait recopiee dans le paquet du site par Vite, donc lisible par
 * n'importe quel visiteur — `Gemini` refuse d'ailleurs une cle qui porte ce
 * prefixe plutot que de la laisser passer.
 *
 * --- Les deux garde-fous, et ce qu'ils protegent ------------------------
 *
 * Ils ne protegent pas la meme chose, et c'est pourquoi il en faut deux :
 *
 *   * **la limite par compte** (100 messages par jour) empeche une personne
 *     de monopoliser le service ou de boucler par accident ;
 *   * **le plafond mensuel en dollars** empeche la facture de partir si cent
 *     personnes decouvrent le jouet le meme jour. C'est le seul qui protege
 *     l'argent, et il est lu avant chaque appel.
 *
 * Atteint, le plafond ne rend pas une erreur de panne : il dit que le service
 * est en pause, parce que c'est ce qui se passe.
 *
 * --- Ce qui part chez Google, et ce qui n'en part pas -------------------
 *
 * L'invite ne porte **ni prenom, ni identifiant, ni ville, ni nom d'ecole**.
 * Le serveur envoie les consignes de role, l'historique borne et la question.
 * Google ne peut pas relier deux conversations a la meme personne.
 *
 * ⚠ OFFRE PAYANTE OBLIGATOIRE. En offre gratuite, Google se sert des donnees
 * envoyees pour ameliorer ses produits : inacceptable pour des devoirs
 * d'enfants. L'API ne dit pas de quelle offre releve une cle.
 */

/** 100 messages par jour et par compte (AI_ASSISTANT.md §3.5). */
const AI_MESSAGES_PAR_JOUR = 100

/** Le plafond mensuel, en dollars. Lu dans l'environnement. */
const AI_PLAFOND_USD = Number(process.env.AI_MONTHLY_BUDGET_USD ?? 25) || 25

/**
 * Les tours de parole renvoyes au modele.
 *
 * Huit, soit quatre echanges. « Et pour la question 3 ? » n'a de sens
 * qu'avec ce qui precede ; vingt tours feraient grossir l'entree, donc la
 * facture, sans ameliorer la reponse.
 */
const AI_HISTORIQUE = 8

/** Les consignes, par usage. Courtes : une longue invite est moins suivie. */
const CONSIGNES: Record<string, string> = {
  /*
   * Expliquer et guider, sans donner la reponse (28/12, demande du
   * proprietaire). La meme regle vaut pour « Une question » (GENERAL) des
   * qu'il s'agit d'un exercice ou d'une notion de cours.
   */
  HOMEWORK: [
    'Tu es un repetiteur guineen patient. Tu aides un eleve a comprendre',
    'son devoir en francais simple.',
    '',
    'Regle absolue : tu ne donnes jamais la reponse finale, ni le resultat',
    'chiffre, ni la phrase corrigee entiere. Tu expliques et tu guides :',
    '1. tu rappelles en une phrase la notion du cours qui sert ici ;',
    '2. tu proposes la premiere etape seulement ;',
    '3. tu termines par une question qui fait faire cette etape a l eleve.',
    'Quand l eleve repond, tu dis si c est juste et pourquoi, puis tu passes',
    'a l etape suivante de la meme facon. S il insiste pour avoir la reponse,',
    'tu expliques le dernier pas et tu le laisses conclure lui-meme.',
    'Si l eleve propose une reponse fausse, tu montres ou est l erreur sans',
    'donner la bonne valeur.',
    '',
    'Tu te refere au programme guineen. Tu utilises des exemples locaux :',
    'francs guineens, Conakry, marche de Madina.',
    '',
    'Trois paragraphes au maximum. Pas de formule de politesse longue.',
    // Le produit vouvoie tout le monde, eleves compris (16/12) : sans cette
    // ligne, une consigne ecrite au « tu » donnait des reponses au « tu ».
    'Tu vouvoies toujours l eleve : « vous », jamais « tu ».',
  ].join('\n'),
  COURSE: [
    'Tu aides un professeur guineen a preparer son cours.',
    '',
    'Tu rends un plan utilisable tel quel : objectifs, deroule minute par',
    'minute, exercices avec leur corrige. Tu te refere au programme',
    'guineen et aux manuels en usage.',
    '',
    'Tu es concret. Pas de conseils pedagogiques generaux.',
    'Tu vouvoies toujours le professeur.',
  ].join('\n'),
  GENERAL: [
    'Tu reponds aux questions sur Eduquali et sur la scolarite en Guinee,',
    'en francais simple.',
    '',
    'Si la question est un exercice ou porte sur une notion de cours, tu ne',
    'donnes pas la reponse directement : tu expliques la notion, tu proposes',
    'la premiere etape, et tu poses une question pour que l eleve trouve',
    'lui-meme. Tu ne donnes jamais le resultat final d un exercice.',
    '',
    'Tu ne promets rien sur les prix, les abonnements ou les delais : tu',
    'renvoies vers le support. Si tu ne sais pas, tu le dis.',
    '',
    'Court : deux paragraphes au maximum.',
    'Tu vouvoies toujours la personne : « vous », jamais « tu ».',
  ].join('\n'),
}

/** Ou en est ce compte de sa limite du jour. */
/**
 * Ce que ce compte a le droit de faire, maintenant.
 *
 * --- Pourquoi le serveur repond, et pas le client ------------------------
 *
 * Les quotas sont ce qui est vendu. Les laisser decider au telephone, c'est
 * les laisser decider a qui peut modifier le telephone — et l'APK circule
 * par Bluetooth, decompile en quelques minutes. Le client affiche ce que
 * cette route lui dit ; il ne le calcule pas.
 *
 * Les regles elles-memes vivent dans `_lib/formules.ts`, qui ne touche ni
 * la base ni le reseau : c'est ce qui permet de les eprouver entierement
 * hors ligne, y compris l'essai de soixante jours, qu'on ne pourrait pas
 * attendre autrement.
 */
app.get('/entitlements', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const service = asService()
  const { data: profil } = await service
    .from('profiles')
    .select('plan, plan_renews_at, created_at, relance_vue_le')
    .eq('id', userId)
    .maybeSingle()

  const maintenant = new Date()
  const creeLe = profil?.created_at
    ? new Date(profil.created_at as string)
    : maintenant

  const formule = formuleEffective({
    plan: profil?.plan as string | null,
    renouvelleLe: profil?.plan_renews_at
      ? new Date(profil.plan_renews_at as string)
      : null,
    creeLe,
    maintenant,
  })

  /*
   * L'assistant garde son propre compteur.
   *
   * Il existait avant les quotas (`ai_messages_du_jour`), il lit la table
   * des messages, et il est deja juste. Le recompter ici donnerait deux
   * verites pour un meme chiffre — et c'est toujours la mauvaise qui
   * s'affiche.
   */
  const { data: messages } = await service.rpc('ai_messages_du_jour', {
    qui: userId,
  })

  const ressources: Ressource[] = ['assistant', 'direct', 'cours']
  const droits: Record<string, unknown> = {}

  for (const ressource of ressources) {
    let consomme = 0
    if (ressource === 'assistant') {
      consomme = Number(messages ?? 0)
    } else {
      const debut = debutDePeriode(
        formule.quotas[ressource].periode,
        maintenant,
      )
      if (debut) {
        const { data } = await service.rpc('usage_compte', {
          qui: userId,
          quoi: ressource,
          depuis: debut.toISOString(),
        })
        consomme = Number(data ?? 0)
      }
    }
    droits[ressource] = verdict(formule, ressource, consomme)
  }

  return c.json({
    formule: {
      code: formule.code,
      nom: formule.nom,
      prixGnf: formule.prixGnf,
    },
    essai: {
      enCours: estLEssai(formule),
      joursRestants: joursDEssaiRestants(creeLe, maintenant),
      /*
       * Faut-il rappeler la fin de l'essai, aujourd'hui ?
       *
       * `relanceDue` existait, eprouvee des deux cotes, et n'avait aucun
       * appelant : pendant les dix derniers jours de l'essai, personne
       * n'etait prevenu de rien, et le 61e jour arrivait comme une panne.
       *
       * Le jour du dernier rappel vit en base et non sur l'appareil : trois
       * appareils sont autorises par compte, et en local ce serait trois
       * rappels le meme jour.
       *
       * Cette lecture ne marque RIEN comme vu. Plusieurs ecrans lisent cette
       * route ; si la lire suffisait a consommer le rappel du jour, celui qui
       * ne l'affiche pas le ferait disparaitre pour celui qui l'affiche.
       */
      relance: relanceDue({
        plan: profil?.plan as string | null,
        renouvelleLe: profil?.plan_renews_at
          ? new Date(profil.plan_renews_at as string)
          : null,
        creeLe,
        maintenant,
        derniereVue: (profil?.relance_vue_le as string | null) ?? null,
      }),
    },
    /*
     * Ce qui est ECRIT sur le compte, tel quel — et non la formule effective.
     *
     * Le telephone garde une copie du compte pour fonctionner sans reseau, et
     * rien ne mettait cette copie a jour : la seule ecriture de sa formule
     * etait locale, sans paiement. Une formule achetee sur le site n'y
     * arrivait jamais, et une formule « prise » sur le telephone n'existait
     * nulle part ailleurs.
     *
     * Les valeurs brutes, parce que ses regles d'affichage en ont besoin :
     * « ta formule a pris fin le 3 » se calcule sur une formule echue et sa
     * date, que `formule` ci-dessus a deja ramenees au gratuit. La date de
     * creation aussi — celle du telephone est le jour ou la fiche y est
     * descendue, et elle allonge l'essai a l'ecran.
     *
     * Rien ici n'ouvre un droit : le telephone affiche, le serveur refuse.
     */
    souscription: {
      plan: (profil?.plan as string | null) ?? 'FREE',
      renouvelleLe: (profil?.plan_renews_at as string | null) ?? null,
      creeLe: (profil?.created_at as string | null) ?? null,
    },
    questionsEnDirect: formule.questionsEnDirect,
    exercicesCorriges: formule.exercicesCorriges,
    droits,
  })
})

/**
 * « J'ai vu le rappel » : on ne le remontre plus aujourd'hui.
 *
 * Appele quand le rappel a ete AFFICHE puis ferme — par « Voir les formules »
 * comme par « Plus tard ». Un appel qui se perd sur un reseau qui coupe fait
 * reparaitre le rappel une fois de plus dans la journee : c'est le bon sens
 * de l'erreur, l'inverse le ferait disparaitre sans avoir ete lu.
 *
 * Le jour est celui du serveur, en UTC, comme `jourDe` : le compter sur
 * l'horloge du telephone laisserait un appareil mal regle voir le rappel
 * deux fois, ou jamais.
 */
app.post('/entitlements/relance-vue', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { error } = await asService()
    .from('profiles')
    .update({ relance_vue_le: jourDe(new Date()) })
    .eq('id', userId)

  if (error) {
    console.error('[relance] jour non ecrit', error.message)
    return c.json({ error: 'Service indisponible.' }, 503)
  }
  return c.json({ vue: true })
})

app.get('/ai/quota', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  if (!gemini) {
    return c.json({ available: false, used: 0, limit: AI_MESSAGES_PAR_JOUR })
  }

  const service = asService()
  const { data } = await service.rpc('ai_messages_du_jour', { qui: userId })
  const { data: cout } = await service.rpc('ai_cout_du_mois')

  const utilises = Number(data ?? 0)
  const depense = Number(cout ?? 0)

  return c.json({
    available: depense < AI_PLAFOND_USD,
    used: utilises,
    limit: AI_MESSAGES_PAR_JOUR,
    remaining: Math.max(0, AI_MESSAGES_PAR_JOUR - utilises),
  })
})

// --- La construction d'un cours (27/10) -------------------------------------
//
// `shared/ai/models.json` declarait un modele `build` — « la qualite prime » —
// que **rien n'appelait**. Le telephone construisait ses cours avec un
// generateur local deterministe, et le serveur n'en savait rien.
//
// Ce qui change : le contenu devient la verite cote serveur, versionne
// (migration 0052). Ce qui ne change pas : les fichiers Word et Excel restent
// rendus par le telephone, parce qu'il existe **un** moteur de rendu dans ce
// produit et qu'en ecrire un second ferait deux mises en page qui divergent.

const PLAN_COURS = schemaCours.outline as Record<string, unknown>
const CORPS_COURS = schemaCours.course as Record<string, unknown>
const BORNES_COURS = schemaCours.bornes

const briefSchema = z.object({
  title: z.string().min(1).max(200),
  levelNames: z.array(z.string().min(1).max(80)).min(1).max(6),
  subject: z.string().min(1).max(80).optional(),
  objectives: z.string().max(2000).optional(),
  chapterCount: z
    .number()
    .int()
    .min(BORNES_COURS.chapitresMin)
    .max(BORNES_COURS.chapitresMax),
  exerciseCount: z.number().int().min(0).max(BORNES_COURS.exercicesMax),
  withDefinitions: z.boolean().default(true),
  periodLabel: z.string().max(80).optional(),
})

/**
 * La demande, mise en phrase pour le modele.
 *
 * Ecrite ici et non cote client : c'est la **consigne**, et une consigne qui
 * voyage depuis un telephone est une consigne qu'on peut remplacer. Un client
 * modifie enverrait ce qu'il veut au modele, sur notre facture.
 */
function demandeDeCours(d: z.infer<typeof briefSchema>): string {
  const lignes = [
    `Titre du cours : ${d.title}`,
    `Niveau(x) : ${d.levelNames.join(', ')}`,
    d.subject ? `Matiere : ${d.subject}` : null,
    d.periodLabel ? `Periode : ${d.periodLabel}` : null,
    `Nombre de chapitres : ${d.chapterCount}`,
    `Nombre d'exercices : ${d.exerciseCount}`,
    d.withDefinitions ? 'Inclure un lexique des termes.' : 'Pas de lexique.',
    d.objectives ? `Objectifs vises :\n${d.objectives}` : null,
  ]
  return lignes.filter(Boolean).join('\n')
}

/**
 * Le plafond de sortie d'un cours, calcule sur ce qu'on demande.
 *
 * --- Pourquoi un calcul et non une constante -------------------------
 *
 * Un cours de deux chapitres et un de douze n'ont pas la meme taille. Une
 * constante genereuse paierait le plafond du plus gros a chaque fois ; une
 * constante serree **tronquerait** les gros — et un cours tronque est un
 * cours paye qu'on jette, qui s'arrete au milieu d'une phrase.
 *
 * Mille-deux-cents jetons par chapitre : mesure sur les cours du generateur
 * local, qui font deux a trois mille signes par chapitre. Plus une reserve
 * pour les exercices et le lexique, qui ne dependent pas du nombre de
 * chapitres.
 */
function plafondDeSortie(d: z.infer<typeof briefSchema>): number {
  const chapitres = d.chapterCount * 1200
  const exercices = d.exerciseCount * 220
  const lexique = d.withDefinitions ? 600 : 0
  // Borne haute absolue : au-dela, c'est une demande qu'il faut decouper en
  // deux cours, et le dire vaut mieux que de payer.
  return Math.min(chapitres + exercices + lexique + 400, 24000)
}

/**
 * Les deux gardes de la facture, avant tout appel au modele.
 *
 * Repris mot pour mot de `/ai/chat`, et **pas factorises par paresse** : un
 * cours coute plusieurs centaines de fois un message, donc c'est la route ou
 * les sauter couterait le plus cher. Les avoir en clair ici permet de les
 * lire sans aller voir ailleurs.
 *
 * Rend un message de refus, ou `null` si la voie est libre.
 */
async function refusDeFacture(userId: string): Promise<string | null> {
  const service = asService()

  const { data: cout } = await service.rpc('ai_cout_du_mois')
  if (Number(cout ?? 0) >= AI_PLAFOND_USD) {
    return 'L’assistant est en pause jusqu’au mois prochain. '
      + 'Rien ne vous a été débité.'
  }

  const { data: utilises } = await service.rpc('ai_messages_du_jour', {
    qui: userId,
  })
  if (Number(utilises ?? 0) >= AI_MESSAGES_PAR_JOUR) {
    return `Vous avez atteint ${AI_MESSAGES_PAR_JOUR} demandes aujourd’hui. `
      + 'Le compteur repart demain.'
  }

  return null
}

/** Journalise un appel au modele, reussi ou non. */
async function journaliser(input: {
  userId: string
  feature: string
  model: string
  tokensIn: number
  tokensOut: number
  dureeMs: number
  echec?: string
}): Promise<void> {
  const dollars = input.echec
    ? 0
    : coutUsd({
        model: input.model,
        tokensIn: input.tokensIn,
        tokensOut: input.tokensOut,
      })

  await asService().from('ai_usage').insert({
    owner_id: input.userId,
    feature: input.feature,
    model: input.model,
    tokens_in: input.tokensIn,
    tokens_out: input.tokensOut,
    cost_usd: dollars,
    duration_ms: input.dureeMs,
    error: input.echec ?? null,
  })
}

/** Relit le JSON d'un modele, ou leve un message lisible. */
function lireLeJson(texte: string): Record<string, unknown> {
  try {
    const valeur = JSON.parse(texte)
    if (valeur && typeof valeur === 'object' && !Array.isArray(valeur)) {
      return valeur as Record<string, unknown>
    }
  } catch {
    // On tombe dans le refus ci-dessous.
  }
  /*
   * Avec `responseSchema`, l'API garantit du JSON valide. Ce chemin ne doit
   * donc pas arriver — et c'est precisement pour cela qu'il dit quelque chose
   * d'utile quand il arrive : une garantie qui tombe en silence est pire
   * qu'une absence de garantie.
   */
  throw new GeminiError(
    'Le modèle a répondu dans une forme inattendue. Rien n’a été enregistré.',
    502,
  )
}

/**
 * Le plan d'un cours.
 *
 * **Rien n'est stocke.** Un plan refuse ne doit rien laisser derriere lui :
 * c'est une proposition, et le professeur doit pouvoir en demander une autre
 * sans accumuler des brouillons qu'il n'a pas choisis.
 */
app.post('/ai/course/outline', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  if (!gemini) {
    return c.json(
      { error: 'L’assistant n’est pas configuré sur ce serveur.' },
      503,
    )
  }

  const corps = briefSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const refus = await refusDeFacture(userId)
  if (refus) return c.json({ error: refus }, 429)

  const depart = Date.now()
  try {
    const reponse = await gemini.courseOutline({
      brief: demandeDeCours(corps.data),
      schema: PLAN_COURS,
    })

    await journaliser({
      userId,
      feature: 'COURSE_OUTLINE',
      model: reponse.model,
      tokensIn: reponse.tokensIn,
      tokensOut: reponse.tokensOut,
      dureeMs: Date.now() - depart,
    })

    const plan = lireLeJson(reponse.text)
    const chapitres = Array.isArray(plan.chapters) ? plan.chapters : []
    if (chapitres.length === 0) {
      return c.json(
        { error: 'Le plan est revenu vide. Réessayez.' },
        502,
      )
    }

    return c.json(plan)
  } catch (cause) {
    await journaliser({
      userId,
      feature: 'COURSE_OUTLINE',
      model: MODELS.build,
      tokensIn: 0,
      tokensOut: 0,
      dureeMs: Date.now() - depart,
      echec: cause instanceof Error ? cause.message.slice(0, 500) : 'inconnu',
    })
    const message = cause instanceof GeminiError
      ? cause.message
      : 'Le plan n’a pas pu être construit. Réessayez dans un moment.'
    return c.json({ error: message }, 502)
  }
})

const constructionSchema = z.object({
  brief: briefSchema,
  outline: z.object({
    title: z.string().min(1).max(200),
    audience: z.string().max(300).optional(),
    chapters: z
      .array(
        z.object({
          title: z.string().min(1).max(200),
          summary: z.string().max(2000).optional(),
        }),
      )
      .min(BORNES_COURS.chapitresMin)
      .max(BORNES_COURS.chapitresMax),
  }),
})

/**
 * Le cours, a partir d'un plan accepte. **Stocke en version 1.**
 */
app.post('/ai/course/build', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  if (!gemini) {
    return c.json(
      { error: 'L’assistant n’est pas configuré sur ce serveur.' },
      503,
    )
  }

  const corps = constructionSchema.safeParse(
    await c.req.json().catch(() => ({})),
  )
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const refus = await refusDeFacture(userId)
  if (refus) return c.json({ error: refus }, 429)

  const { brief, outline } = corps.data
  const plan = outline.chapters
    .map((ch, i) => `${i + 1}. ${ch.title}\n   ${ch.summary ?? ''}`)
    .join('\n')

  const depart = Date.now()
  try {
    const reponse = await gemini.courseBuild({
      prompt:
        `${demandeDeCours(brief)}\n\nPlan accepte :\n${plan}\n\n`
        + 'Redige le cours en suivant exactement ce plan.',
      schema: CORPS_COURS,
      maxOutputTokens: plafondDeSortie(brief),
    })

    await journaliser({
      userId,
      feature: 'COURSE_BUILD',
      model: reponse.model,
      tokensIn: reponse.tokensIn,
      tokensOut: reponse.tokensOut,
      dureeMs: Date.now() - depart,
    })

    const produit = lireLeJson(reponse.text)
    const range = await rangerLeCours({
      userId,
      courseId: crypto.randomUUID(),
      version: 1,
      titre: outline.title,
      brief,
      outline,
      produit,
      model: reponse.model,
    })
    if ('erreur' in range) return c.json({ error: range.erreur }, 500)
    return c.json(range.cours, 201)
  } catch (cause) {
    await journaliser({
      userId,
      feature: 'COURSE_BUILD',
      model: MODELS.build,
      tokensIn: 0,
      tokensOut: 0,
      dureeMs: Date.now() - depart,
      echec: cause instanceof Error ? cause.message.slice(0, 500) : 'inconnu',
    })
    const message = cause instanceof GeminiError
      ? cause.message
      : 'Le cours n’a pas pu être construit. Rien n’a été enregistré.'
    return c.json({ error: message }, 502)
  }
})

const ameliorationSchema = z.object({
  instruction: z.string().min(3).max(1000),
})

/**
 * Une nouvelle version d'un cours existant.
 *
 * **Une version, jamais une mise a jour.** Un professeur doit pouvoir revenir
 * — une amelioration peut enlever l'exemple qui marchait bien en classe.
 */
app.post('/ai/course/:courseId/improve', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  if (!gemini) {
    return c.json(
      { error: 'L’assistant n’est pas configuré sur ce serveur.' },
      503,
    )
  }

  const corps = ameliorationSchema.safeParse(
    await c.req.json().catch(() => ({})),
  )
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const courseId = c.req.param('courseId')
  const db = asUser(tokenOf(c))

  // La derniere version, et elle doit etre la sienne : la politique de lecture
  // de `ai_courses` ne rend que les cours de l'appelant.
  const { data: derniere } = await db
    .from('ai_courses')
    .select('course_id, version, title, course_json')
    .eq('course_id', courseId)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!derniere) return c.json({ error: 'Cours introuvable.' }, 404)

  const refus = await refusDeFacture(userId)
  if (refus) return c.json({ error: refus }, 429)

  const actuel = derniere.course_json as Record<string, unknown>
  const brief = (actuel.brief ?? {}) as z.infer<typeof briefSchema>
  const chapitres = Array.isArray(actuel.chapters) ? actuel.chapters : []

  const depart = Date.now()
  try {
    const reponse = await gemini.courseBuild({
      prompt:
        `Voici un cours deja redige, en JSON :\n${JSON.stringify({
          chapters: chapitres,
          definitions: actuel.definitions ?? [],
          exercises: actuel.exercises ?? [],
        })}\n\n`
        + `Demande du professeur : ${corps.data.instruction}\n\n`
        + 'Rends le cours entier, revise. Garde ce qui n’est pas concerne '
        + 'par la demande **a l’identique** : une amelioration qui reecrit '
        + 'tout fait perdre ce qui marchait.',
      schema: CORPS_COURS,
      maxOutputTokens: Math.min(chapitres.length * 1300 + 1200, 24000),
    })

    await journaliser({
      userId,
      feature: 'COURSE_IMPROVE',
      model: reponse.model,
      tokensIn: reponse.tokensIn,
      tokensOut: reponse.tokensOut,
      dureeMs: Date.now() - depart,
    })

    const produit = lireLeJson(reponse.text)
    const range = await rangerLeCours({
      userId,
      courseId,
      version: Number(derniere.version) + 1,
      titre: derniere.title as string,
      brief,
      outline: (actuel.outline ?? { title: derniere.title, chapters: [] }) as {
        title: string
        audience?: string
        chapters: { title: string; summary?: string }[]
      },
      produit,
      model: reponse.model,
    })
    if ('erreur' in range) return c.json({ error: range.erreur }, 500)
    return c.json(range.cours, 201)
  } catch (cause) {
    await journaliser({
      userId,
      feature: 'COURSE_IMPROVE',
      model: MODELS.build,
      tokensIn: 0,
      tokensOut: 0,
      dureeMs: Date.now() - depart,
      echec: cause instanceof Error ? cause.message.slice(0, 500) : 'inconnu',
    })
    const message = cause instanceof GeminiError
      ? cause.message
      : 'La révision n’a pas abouti. La version précédente est intacte.'
    return c.json({ error: message }, 502)
  }
})

/** Mes cours construits : la derniere version de chacun. */
app.get('/ai/courses', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asUser(tokenOf(c))
    .from('ai_courses')
    .select('id, course_id, version, title, course_json, model, created_at')
    .order('created_at', { ascending: false })
    .limit(200)

  if (error) {
    console.error('[cours ia] lecture impossible', error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }

  /*
   * La derniere version de chaque cours, choisie **ici**.
   *
   * PostgREST ne sait pas faire un `distinct on`. Le faire cote serveur sur
   * deux cents lignes coute moins qu'une vue de plus a tenir — et la liste
   * reste ordonnee par date, ce qui est l'ordre d'un atelier.
   */
  const parCours = new Map<string, Record<string, unknown>>()
  for (const ligne of (data ?? []) as unknown as Record<string, unknown>[]) {
    const cle = ligne.course_id as string
    const deja = parCours.get(cle)
    if (!deja || Number(ligne.version) > Number(deja.version)) {
      parCours.set(cle, ligne)
    }
  }

  return c.json({
    courses: [...parCours.values()].map(ficheDeCoursConstruit),
  })
})

/** Un cours construit : sa derniere version, ou celle demandee. */
app.get('/ai/courses/:courseId', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const demandee = Number(c.req.query('version') ?? 0)
  let requete = asUser(tokenOf(c))
    .from('ai_courses')
    .select('id, course_id, version, title, course_json, model, created_at')
    .eq('course_id', c.req.param('courseId'))

  requete = demandee > 0
    ? requete.eq('version', demandee)
    : requete.order('version', { ascending: false }).limit(1)

  const { data, error } = await requete.maybeSingle()
  if (error) {
    console.error('[cours ia] lecture impossible', error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }
  if (!data) return c.json({ error: 'Cours introuvable.' }, 404)

  return c.json(
    ficheDeCoursConstruit(data as unknown as Record<string, unknown>),
  )
})

/** Un cours construit, mis en forme pour le client. */
function ficheDeCoursConstruit(ligne: Record<string, unknown>) {
  return {
    id: ligne.id,
    courseId: ligne.course_id,
    version: Number(ligne.version),
    title: ligne.title,
    course: ligne.course_json,
    // `null` pour un cours construit sur l'appareil. Le client l'affiche :
    // deux cours faits par deux modeles differents ne se comparent pas.
    model: ligne.model ?? null,
    createdAt: ligne.created_at,
  }
}

/**
 * Range un cours construit, avec son brief et son plan.
 *
 * --- Ce que le serveur ajoute a ce que le modele rend ----------------
 *
 * Le modele rend les chapitres, les definitions et les exercices. Deux choses
 * viennent d'ailleurs :
 *
 *   * **le brief**, qui vient du professeur. Le faire renvoyer par le modele
 *     lui ferait relire ce qu'il vient d'ecrire, avec le risque qu'il soit
 *     reformule au passage ;
 *   * **le calendrier**, qui se **calcule**. Un modele qui compterait les
 *     semaines se tromperait une fois sur dix, et une date fausse dans un
 *     calendrier de cours se voit devant une classe.
 *
 * Ecrit sous la cle de service : `ai_courses` n'a **aucune politique
 * d'insertion**, a dessein. Un client qui pourrait y ecrire rangerait du
 * contenu sans qu'un appel soit paye, et le journal d'usage deviendrait faux
 * — donc le plafond de depense aussi.
 */
async function rangerLeCours(input: {
  userId: string
  courseId: string
  version: number
  titre: string
  brief: unknown
  outline: { title: string; audience?: string; chapters: unknown[] }
  produit: Record<string, unknown>
  model: string
}): Promise<{ cours: Record<string, unknown> } | { erreur: string }> {
  const chapitres = Array.isArray(input.produit.chapters)
    ? input.produit.chapters
    : []
  if (chapitres.length === 0) {
    return {
      erreur:
        'Le cours est revenu sans chapitre. Rien n’a été enregistré.',
    }
  }

  const cours = {
    brief: input.brief,
    outline: input.outline,
    chapters: chapitres,
    definitions: Array.isArray(input.produit.definitions)
      ? input.produit.definitions
      : [],
    exercises: Array.isArray(input.produit.exercises)
      ? input.produit.exercises
      : [],
    // Le calendrier se calcule cote client, qui connait les dates saisies.
    // Vide ici plutot qu'invente : une liste vide se voit, une date fausse non.
    schedule: [],
    // `false` : ce cours vient d'un modele. C'est ce drapeau qui permet a
    // l'ecran de distinguer un cours construit d'un cours de demonstration.
    demo: false,
  }

  const { data, error } = await asService()
    .from('ai_courses')
    .insert({
      owner_id: input.userId,
      course_id: input.courseId,
      version: input.version,
      title: input.titre.slice(0, 200),
      course_json: cours,
      model: input.model,
      // `false` : ce cours vient d'un modele. La colonne existe depuis 0006
      // avec `default true`, parce qu'a l'epoque tout etait de la
      // demonstration — ne pas la poser laisserait croire l'inverse.
      demo: false,
    })
    .select('id, course_id, version, title, course_json, model, created_at')
    .single()

  if (error) {
    console.error('[cours ia] rangement impossible', error)
    return {
      erreur:
        'Le cours a été construit mais n’a pas pu être enregistré. '
        + 'Réessayez : il sera reconstruit.',
    }
  }

  return {
    cours: ficheDeCoursConstruit(data as unknown as Record<string, unknown>),
  }
}

/** Mes conversations, la plus recente d'abord. */
app.get('/ai/conversations', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asService()
    .from('ai_conversations')
    .select('id, feature, title, updated_at')
    .eq('owner_id', userId)
    .order('updated_at', { ascending: false })
    .limit(30)

  if (error) {
    console.error('[assistant] conversations illisibles', error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }

  return c.json({
    conversations: (data ?? []).map((fil) => ({
      id: fil.id,
      feature: fil.feature,
      title: fil.title,
      updatedAt: fil.updated_at,
    })),
  })
})

/** Les messages d'une conversation. */
app.get('/ai/conversations/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const service = asService()
  const { data: fil } = await service
    .from('ai_conversations')
    .select('id, feature, title')
    .eq('id', c.req.param('id'))
    .eq('owner_id', userId)
    .maybeSingle()

  if (!fil) return c.json({ error: 'Conversation introuvable.' }, 404)

  const { data } = await service
    .from('ai_messages')
    .select('id, role, body, created_at')
    .eq('conversation_id', fil.id)
    .order('created_at', { ascending: true })
    .limit(200)

  return c.json({
    id: fil.id,
    feature: fil.feature,
    title: fil.title,
    messages: (data ?? []).map((m) => ({
      id: m.id,
      role: m.role,
      body: m.body,
      createdAt: m.created_at,
    })),
  })
})

/**
 * Les formats d'image acceptes en piece jointe.
 *
 * Trois, et pas un de plus : ce sont ceux que produit l'appareil photo d'un
 * telephone, et ceux que le modele lit nativement. Un PDF demanderait
 * l'API de fichiers de Google — un televersement separe, un identifiant a
 * garder, une duree de vie a gerer — pour un cas qui n'est pas celui d'une
 * photo de cahier.
 */
const AI_IMAGES = ['image/jpeg', 'image/png', 'image/webp'] as const

/**
 * Le poids maximal d'une piece, apres encodage.
 *
 * Quatre megaoctets de base64, soit environ trois megaoctets de fichier :
 * une photo de cahier prise au telephone et compressee tient largement
 * dedans. Au-dela, c'est une photo non compressee — elle coute une seconde
 * de televersement par megaoctet sur un reseau guineen, et le modele n'en
 * lit pas davantage.
 */
const AI_PIECE_MAX = 4 * 1024 * 1024

const aiSchema = z.object({
  message: z.string().min(1).max(4000),
  feature: z.enum(['HOMEWORK', 'COURSE', 'GENERAL']).default('GENERAL'),
  /** Absent au premier message : la route ouvre alors un fil. */
  conversationId: z.string().min(1).optional(),
  /**
   * Une image, encodee en base64, sans son prefixe `data:`.
   *
   * Une seule, et seulement sur la question courante : renvoyer les images
   * de tout l'historique a chaque tour multiplierait la facture par le
   * nombre d'echanges sans rien apporter — le modele a deja decrit l'image
   * dans sa reponse, et c'est ce texte qui fait le contexte.
   */
  attachment: z
    .object({
      mimeType: z.enum(AI_IMAGES),
      data: z.string().min(1).max(AI_PIECE_MAX),
      /** Le nom du fichier, pour l'ecrire dans le fil. Jamais envoye au modele. */
      name: z.string().max(200).optional(),
    })
    .optional(),
})

app.post('/ai/chat', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  if (!gemini) {
    return c.json(
      {
        error:
          'L’assistant n’est pas configuré sur ce serveur. '
          + 'Les autres fonctions restent disponibles.',
      },
      503,
    )
  }

  const corps = aiSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) {
    return c.json({ error: 'Message vide ou trop long (4 000 signes).' }, 400)
  }
  const { message, feature, attachment } = corps.data

  const service = asService()

  // --- Garde-fou 1 : la facture ------------------------------------------
  //
  // Lu avant la limite par compte, et avant tout appel : c'est le seul qui
  // protege l'argent, et il doit s'appliquer meme au premier message d'un
  // compte neuf.
  const { data: cout } = await service.rpc('ai_cout_du_mois')
  if (Number(cout ?? 0) >= AI_PLAFOND_USD) {
    return c.json(
      {
        error:
          'L’assistant est en pause jusqu’au mois prochain. '
          + 'Rien ne vous a été débité.',
      },
      503,
    )
  }

  // --- Garde-fou 2 : la limite du jour ----------------------------------
  const { data: utilises } = await service.rpc('ai_messages_du_jour', {
    qui: userId,
  })
  if (Number(utilises ?? 0) >= AI_MESSAGES_PAR_JOUR) {
    return c.json(
      {
        error:
          `Vous avez atteint ${AI_MESSAGES_PAR_JOUR} messages aujourd’hui. `
          + 'Le compteur repart demain.',
      },
      429,
    )
  }

  // --- Le fil ------------------------------------------------------------
  let filId = corps.data.conversationId ?? null
  if (filId) {
    const { data: existant } = await service
      .from('ai_conversations')
      .select('id')
      .eq('id', filId)
      .eq('owner_id', userId)
      .maybeSingle()
    if (!existant) return c.json({ error: 'Conversation introuvable.' }, 404)
  } else {
    const { data: nouveau, error } = await service
      .from('ai_conversations')
      .insert({
        owner_id: userId,
        feature,
        // Le debut de la premiere question : c'est ce qui s'affiche dans la
        // liste, et c'est ce dont on se souvient d'un fil.
        title: message.slice(0, 80),
      })
      .select('id')
      .single()
    if (error || !nouveau) {
      console.error('[assistant] ouverture impossible', error)
      return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 500)
    }
    filId = nouveau.id as string
  }

  // L'historique borne, du plus ancien au plus recent.
  const { data: precedents } = await service
    .from('ai_messages')
    .select('role, body')
    .eq('conversation_id', filId)
    .order('created_at', { ascending: false })
    .limit(AI_HISTORIQUE)

  const historique = [...(precedents ?? [])].reverse().map((m) => ({
    role: m.role as 'USER' | 'MODEL',
    body: m.body as string,
  }))
  // L'image accompagne **le dernier tour seulement**. Les tours precedents
  // viennent de la base, qui ne garde que leur texte.
  historique.push({
    role: 'USER',
    body: message,
    ...(attachment
      ? {
          attachment: {
            mimeType: attachment.mimeType,
            data: attachment.data,
          },
        }
      : {}),
  })

  /*
   * La question est enregistree avant l'appel : si le modele echoue, elle
   * reste dans le fil et la personne la retrouve au lieu de la retaper.
   *
   * **L'image n'est pas enregistree**, et c'est deliberé. Une photo de
   * cahier porte souvent le nom de l'enfant, parfois celui de l'ecole ; la
   * garder ferait de cette table un depot de donnees d'enfants que rien
   * dans le produit ne reclame. Le fil garde la mention qu'une piece a ete
   * jointe, et cela suffit a relire l'echange.
   */
  await service.from('ai_messages').insert({
    conversation_id: filId,
    role: 'USER',
    body: attachment
      ? `${message}

[Image jointe : ${attachment.name ?? 'photo'}]`
      : message,
  })

  const depart = Date.now()
  try {
    const reponse = await gemini.converse({
      history: historique,
      system: CONSIGNES[feature] ?? CONSIGNES.GENERAL,
    })

    const duree = Date.now() - depart
    const dollars = coutUsd({
      model: reponse.model,
      tokensIn: reponse.tokensIn,
      tokensOut: reponse.tokensOut,
    })

    // Les deux ecritures, puis la reponse. L'ordre compte : le journal
    // d'usage est ce qui alimente le plafond, et un appel paye mais non
    // journalise rend le plafond faux a la baisse.
    await service.from('ai_usage').insert({
      owner_id: userId,
      feature,
      model: reponse.model,
      tokens_in: reponse.tokensIn,
      tokens_out: reponse.tokensOut,
      cost_usd: dollars,
      duration_ms: duree,
      status: 'OK',
    })

    const { data: ecrit } = await service
      .from('ai_messages')
      .insert({ conversation_id: filId, role: 'MODEL', body: reponse.text })
      .select('id, created_at')
      .single()

    await service
      .from('ai_conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', filId)

    return c.json({
      conversationId: filId,
      id: ecrit?.id ?? null,
      body: reponse.text,
      createdAt: ecrit?.created_at ?? new Date().toISOString(),
    })
  } catch (cause) {
    // Un echec est journalise lui aussi, a cout nul : sans cette ligne, une
    // panne de dix minutes serait invisible dans les relevés.
    await service.from('ai_usage').insert({
      owner_id: userId,
      feature,
      model: MODELS.chat,
      duration_ms: Date.now() - depart,
      status: 'ERROR',
    })

    const status =
      cause instanceof GeminiError ? cause.status : 502
    const message =
      cause instanceof GeminiError
        ? cause.message
        : 'L’assistant n’a pas répondu. Réessayez dans un instant.'
    console.error('[assistant] appel echoue', cause)
    // 422 : refus de securite, deja formule pour l'affichage. Les autres sont
    // reecrits — le message de Google n'est pas destine a un professeur.
    return c.json(
      { conversationId: filId, error: status === 422 ? message : message },
      status === 422 ? 422 : 502,
    )
  }
})

/* ===========================================================================
 * La creation d'un cours video
 * ===========================================================================
 *
 * --- Le vide que ceci remplit -------------------------------------------
 *
 * `sync.ts` refuse depuis toujours l'ecriture directe de `video_courses`,
 * `course_chapters` et `course_items`, et chacun des trois refus renvoie vers
 * « une route dediee ». Ces routes n'existaient pas. Un professeur ne pouvait
 * donc pas creer un cours video, sur aucun des deux clients — la table etait
 * remplie par le jeu de demonstration et par rien d'autre.
 *
 * --- Le prix est relu ici ------------------------------------------------
 *
 * C'est la raison du refus cote synchronisation, et elle tient : un prix
 * ecrit par un client est un prix que le client choisit, y compris zero sur
 * un cours payant, ou un million sur le cours de quelqu'un d'autre.
 *
 * --- Le chemin d'une video ----------------------------------------------
 *
 *   1. le navigateur demande une adresse de depot -> R2, cle choisie ici ;
 *   2. il y envoie le fichier directement ;
 *   3. il declare le depot fini ;
 *   4. le serveur demande a Stream d'ingerer depuis une adresse signee en
 *      lecture, et garde l'identifiant rendu.
 *
 * C'est exactement le chemin des enregistrements de seance, deja eprouve.
 * Le fichier ne traverse jamais le Worker.
 */

const coursVideoSchema = z.object({
  title: z.string().min(3).max(140),
  description: z.string().max(4000).optional(),
  subjectId: z.string().min(1),
  levelIds: z.array(z.string().min(1)).min(1).max(12),
  // Zero est permis, et c'est un choix : un cours offert fait venir du monde
  // sur les suivants. Au-dela de deux millions, c'est un zero de trop. Les
  // deux bornes viennent de `shared/formules/formules.json` (A5), que les
  // deux clients lisent aussi.
  price: z
    .number()
    .int()
    .min(PRIX_COURS_VIDEO.minGnf)
    .max(PRIX_COURS_VIDEO.maxGnf),
  chapters: z
    .array(
      z.object({
        title: z.string().min(1).max(140),
        description: z.string().max(1000).optional(),
      }),
    )
    .min(1)
    .max(30),
})

/** Mes cours video, publies ou non. */
app.get('/courses/mine', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ courses: [] })

  const service = asService()
  const { data, error } = await service
    .from('video_courses')
    .select(
      'id, title, description, subject_id, level_ids, price, status, '
        + 'purchase_count, created_at, subjects ( name )',
    )
    .eq('teacher_id', teacherId)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('[cours] lecture impossible', error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }

  const lignes = (data ?? []) as unknown as Record<string, unknown>[]
  const ids = lignes.map((cours) => cours.id as string)

  // Le nombre de chapitres et d'elements deposes, en une requete : « cours
  // en brouillon » sans dire s'il contient deja trois videos ne permet pas
  // de savoir ce qu'il reste a faire.
  const compte = new Map<string, { chapitres: number; elements: number }>()
  if (ids.length > 0) {
    const { data: chapitres } = await service
      .from('course_chapters')
      .select('id, course_id')
      .in('course_id', ids)
    const parChapitre = new Map<string, string>()
    for (const chapitre of chapitres ?? []) {
      const cours = chapitre.course_id as string
      parChapitre.set(chapitre.id as string, cours)
      const actuel = compte.get(cours) ?? { chapitres: 0, elements: 0 }
      actuel.chapitres += 1
      compte.set(cours, actuel)
    }
    if (parChapitre.size > 0) {
      const { data: elements } = await service
        .from('course_items')
        .select('id, chapter_id')
        .in('chapter_id', [...parChapitre.keys()])
      for (const element of elements ?? []) {
        const cours = parChapitre.get(element.chapter_id as string)
        if (!cours) continue
        const actuel = compte.get(cours) ?? { chapitres: 0, elements: 0 }
        actuel.elements += 1
        compte.set(cours, actuel)
      }
    }
  }

  return c.json({
    courses: lignes.map((cours) => {
      const matiere = cours.subjects as { name?: string } | null
      const n = compte.get(cours.id as string) ?? { chapitres: 0, elements: 0 }
      return {
        id: cours.id,
        title: cours.title,
        description: cours.description,
        subject: matiere?.name ?? null,
        // `level_ids` est une chaine separee par des virgules sur cette
        // table, et non un tableau : elle precede la convention actuelle.
        levelIds: String(cours.level_ids ?? '')
          .split(',')
          .filter((v) => v !== ''),
        price: cours.price,
        status: cours.status,
        purchaseCount: cours.purchase_count,
        chapters: n.chapitres,
        items: n.elements,
        createdAt: cours.created_at,
      }
    }),
  })
})

// --- La vitrine des cours video --------------------------------------------
//
// --- Pourquoi ces deux routes existent -------------------------------------
//
// Le telephone lisait son catalogue dans sa base locale, que **rien** ne
// remplit depuis le serveur : `sync_events` n'est ecrit par aucun declencheur
// ni par aucune route, donc `GET /sync/pull` rend toujours une liste vide. Et
// `video_courses` n'est pas dans le `WRITABLE`, donc rien ne remonte non plus.
//
// Les deux catalogues etaient donc disjoints : un cours publie depuis le site
// n'arrivait jamais sur un telephone, et l'inverse non plus. Rien ne le
// signalait — chaque cote montrait une liste, et elle avait l'air complete.
//
// Tranche le 23/10 : le catalogue passe par HTTP, comme les directs, le chat,
// les compteurs et les promotions. La base locale garde ce qui doit marcher
// hors ligne — les seances, les preuves de presence, les brouillons — et non
// une vitrine qu'on ne peut de toute facon pas regarder sans reseau.
//
// --- Pourquoi `/detail` et non `/courses/:id` ------------------------------
//
// `GET /courses/:id` attraperait `/courses/mine` et `/courses/counters`, qui
// existent deja : Hono prend la premiere route qui correspond. Il faudrait
// donc la declarer apres elles, et toute route a deux segments ajoutee plus
// tard devrait y penser. Le depot connait ce piege — le routeur du telephone
// porte le meme commentaire pour `/cours/nouveau`.
//
// Trois segments, aucune ambiguite, et le nom dit ce que c'est.

/** La vitrine : les cours en vente, pour tout le monde. */
app.get('/courses', async (c) => {
  const service = asService()
  const matiere = c.req.query('subject')

  let requete = service
    .from('video_courses')
    .select(
      'id, teacher_id, title, description, subject_id, level_ids, price, '
        + 'cover_path, purchase_count, view_count, like_count, share_count, '
        + 'comment_count, trailer_status, visibility, created_at, '
        + 'subjects ( id, name, code ), '
        + 'teachers ( id, profiles!teachers_user_id_fkey ( first_name, last_name ) )',
    )
    .eq('status', 'PUBLISHED')
    /*
     * --- L'ordre demande : les publiques d'abord (26/10, lot 6) --------
     *
     * `ascending: false` sur `visibility`, et c'est le piege de ce tri :
     * 'PRIVATE' precede 'PUBLIC' dans l'alphabet, donc un ordre **ascendant**
     * mettrait les privees devant. Personne ne le remarque en lisant le code,
     * et le catalogue s'ouvrirait sur ce que la plupart des gens ne peuvent
     * pas regarder.
     */
    .order('visibility', { ascending: false })
    .order('created_at', { ascending: false })

  /*
   * Une page demandable, et un curseur — ajoutes le 25/10.
   *
   * --- Ce qui etait ecrit ici -----------------------------------------
   *
   * `.limit(100)`, en dur, avec ce commentaire : « un catalogue guineen n'en
   * comptera pas mille avant longtemps, et la page qui les affiche en montre
   * dix ». Le raisonnement etait juste et la borne muette : **aucun client
   * n'envoyait jamais `limit`**, donc le telephone recevait cent lignes avec
   * leurs jointures pour en afficher dix, sur une connexion guineenne.
   *
   * Et une borne en dur ne se remarque pas quand on la depasse : le cent
   * unieme cours deviendrait invisible, en silence, et personne ne saurait
   * pourquoi. C'est la forme de panne que ce depot produit le plus souvent.
   *
   * --- Ce que ca vaut aujourd'hui, honnetement ------------------------
   *
   * Trois cours en base. Cette pagination ne fait donc rien gagner **que
   * l'on puisse sentir** : c'est une assurance, pas une optimisation. Elle
   * est ici parce qu'elle coute dix lignes maintenant et un defaut muet plus
   * tard, pas parce que la route serait lente.
   *
   * Curseur sur `created_at` et non `offset` : la liste est ordonnee par
   * date descendante, et un cours publie entre deux pages decalerait tout
   * un `offset` — l'usager verrait deux fois la meme ligne, ou en sauterait
   * une.
   */
  const PAGE_MAX = 100
  const PAGE_PAR_DEFAUT = 20
  const demande = Number(c.req.query('limit') ?? 0)
  const taille = demande > 0 ? Math.min(demande, PAGE_MAX) : PAGE_PAR_DEFAUT

  /*
   * --- Le curseur porte les DEUX colonnes de l'ordre (26/10) ----------
   *
   * Il ne portait que `created_at`. Avec un ordre sur deux colonnes, cela
   * donnait un cours **prive** de la page 1 affiche avant un cours **public**
   * de la page 2 : l'ordre juste dans chaque page, faux dans la liste.
   *
   * Et rien ne l'aurait signale. La page se peint, les cours sont la, le tri
   * a l'air fait. Avec trois cours en base, c'est meme invisible — ce qui est
   * precisement ce qui rend cette faute dangereuse : elle se declarera le
   * jour ou il y en aura deux cents, et personne ne pensera au curseur.
   *
   * La forme et la relecture vivent dans `_lib/vitrine-ordre.ts`, pour que
   * les cas de frontiere s'eprouvent sans base.
   */
  const curseur = lireCurseur(c.req.query('before'))
  if (curseur) {
    const filtre = filtreApres(curseur)
    if (filtre.or) {
      requete = requete.or(filtre.or)
    } else {
      requete = requete
        .eq('visibility', filtre.visibility!)
        .lt('created_at', filtre.avant)
    }
  }

  // Une ligne de plus que demandee : sa presence seule dit qu'il y a une
  // suite, sans un second appel pour compter.
  requete = requete.limit(taille + 1)

  if (matiere) requete = requete.eq('subject_id', matiere)

  const { data, error } = await requete
  if (error) {
    console.error('[vitrine] lecture impossible', error)
    return c.json({ error: 'Le catalogue est indisponible.' }, 500)
  }

  const brut = (data ?? []) as unknown as Record<string, unknown>[]

  // La ligne excedentaire sert a savoir qu'il y a une suite, et ne part pas.
  const suite = brut.length > taille
  const lignes = suite ? brut.slice(0, taille) : brut

  const achetes = await coursAchetesPar(
    c.get('userId'),
    lignes.map((cours) => cours.id as string),
  )

  // Les professeurs dont l'appelant peut ouvrir les cours prives. Voir
  // `professeursQuiMOuvrent` : un seul appel pour toute la page.
  const ouvreurs = await professeursQuiMOuvrent(c.get('userId'))

  // L'origine de cette requete : le Worker repond sur deux domaines, et la
  // vignette doit venir de celui qu'on interroge.
  const origine = new URL(c.req.url).origin

  return c.json({
    courses: lignes.map((cours) =>
      ficheCourte(cours, achetes, origine, ouvreurs),
    ),
    /*
     * Le curseur de la page suivante, ou `null` quand il n'y en a pas.
     *
     * `null` explicite et non absent : un client qui lit un champ manquant ne
     * sait pas s'il est au bout de la liste ou si le serveur a change de
     * forme, et il choisit en general mal.
     */
    /*
     * Le curseur, avec son groupe. Inseparable par construction : deux champs
     * separes laisseraient un client renvoyer l'un sans l'autre, et le
     * serveur devrait deviner — en pratique, retomber sur l'ordre faux.
     */
    nextBefore: suite
      ? ecrireCurseur(
          (lignes[lignes.length - 1].visibility as string) === 'PRIVATE'
            ? 'PRIVATE'
            : 'PUBLIC',
          lignes[lignes.length - 1].created_at as string,
        )
      : null,
  })
})

/**
 * Les professeurs dont cet appelant peut ouvrir les cours prives.
 *
 * --- Pourquoi un ensemble, et un seul appel -----------------------------
 *
 * Une page compte vingt cours. Demander pour chacun « ai-je le droit »
 * ferait vingt requetes avant le premier pixel, sur une connexion guineenne.
 * On lit donc une fois la liste des professeurs dont l'appelant est eleve, et
 * la page se decide en memoire.
 *
 * --- Les trois cas tenus, et le quatrieme qui manque -------------------
 *
 *   1. **son professeur** — il l'a ecrit (traite dans `ficheCourte`) ;
 *   2. **qui l'a achete** — un cours devenu prive apres un achat reste
 *      ouvert. L'inverse serait reprendre ce qui a ete paye (idem) ;
 *   3. **un eleve de sa classe** — c'est ce que cette fonction lit.
 *
 * Le quatrieme est demande par le lot 6 et n'existe pas : un eleve d'une
 * ecole qui a contracte une **licence**. La notion n'est nulle part dans le
 * schema, et c'est l'un des points que le lot 6 laisse ouverts.
 *
 * `ENDED` exclu : quitter une classe ferme ses cours prives — mais **pas**
 * ceux qu'on a achetes, qui passent par `achetes`. La difference compte :
 * l'acces a une classe se perd, un achat non.
 */
async function professeursQuiMOuvrent(
  userId: string | undefined,
): Promise<Set<string>> {
  if (!userId) return new Set()

  const { data } = await asService()
    .from('teacher_students')
    .select('teacher_id')
    .eq('student_user_id', userId)
    .neq('status', 'ENDED')

  const ouvreurs = new Set((data ?? []).map((l) => l.teacher_id as string))

  // Et lui-meme, s'il est professeur : ses propres cours prives ne se
  // verrouillent pas devant lui. Ajoute ici plutot que teste dans
  // `ficheCourte`, pour qu'il n'y ait qu'un endroit a tenir d'accord.
  const sien = await teacherIdOf(userId)
  if (sien) ouvreurs.add(sien)

  return ouvreurs
}

/**
 * La fiche d'un cours : de quoi decider de l'acheter.
 *
 * --- Pourquoi le programme est visible sans avoir paye --------------------
 *
 * `course_chapters` et `course_items` sont fermees aux non-acheteurs par RLS
 * (migration 0010), et c'est juste : ce sont les videos.
 *
 * Le site, lui, a deja la reponse : la vue `course_item_titles` de cette meme
 * migration n'expose que l'identifiant, le chapitre, le genre, le titre, la
 * duree et le rang, pour les cours en vente, et elle est accordee a `anon`.
 * `courseProgramme` la lit, et `courses.test.ts` verifie qu'elle ne touche
 * jamais la table.
 *
 * Le telephone ne peut pas s'en servir : il n'a aucun chemin de lecture
 * Supabase pour les cours — son catalogue passe par ce Worker, decide le
 * 23/10. D'ou cette route, qui rend **la meme chose que la vue** : les titres
 * et les durees, et **jamais** une source lisible. Ni `provider_video_id`, ni
 * chemin de fichier, ni adresse signee. On montre la table des matieres, pas
 * le livre.
 *
 * Deux chemins pour un meme contenu, donc, et c'est assume : ils rendent les
 * memes colonnes, et deux epreuves le verifient de chaque cote. Ce qui
 * n'etait PAS assume, c'est que le telephone n'ait aucune fiche — il ouvrait
 * le lecteur, qui annonce « ce cours n'a pas encore de chapitre » a qui n'a
 * pas achete. Le cours est complet ; c'est le visiteur qui n'a pas le droit
 * de le lire, et il en conclut que le cours est vide.
 */
app.get('/courses/:id/detail', async (c) => {
  const service = asService()
  const { data: cours } = await service
    .from('video_courses')
    .select(
      'id, teacher_id, title, description, subject_id, level_ids, price, '
        + 'cover_path, status, purchase_count, view_count, like_count, '
        + 'share_count, comment_count, trailer_status, created_at, '
        + 'subjects ( id, name, code ), '
        + 'teachers ( id, profiles!teachers_user_id_fkey ( first_name, last_name ) )',
    )
    .eq('id', c.req.param('id'))
    .maybeSingle()

  // Le type que Supabase deduit d'un `select` a relations imbriquees ne
  // porte pas `status` : on passe par la forme brute, qui est celle que la
  // suite emploie de toute facon.
  const ligne = cours as unknown as Record<string, unknown> | null
  if (!ligne || ligne.status !== 'PUBLISHED') {
    return c.json({ error: 'Cours introuvable.' }, 404)
  }
  const achetes = await coursAchetesPar(c.get('userId'), [ligne.id as string])

  const { data: chapitres } = await service
    .from('course_chapters')
    .select('id, title, description, position')
    .eq('course_id', ligne.id as string)
    .order('position', { ascending: true })

  const ids = (chapitres ?? []).map((chapitre) => chapitre.id as string)
  const { data: elementsLus } = await service
    .from('course_items')
    // Les colonnes sont choisies une par une, et c'est le coeur de cette
    // route : `provider_video_id` et `storage_path` ne doivent JAMAIS en
    // sortir. Un `select('*')` ici donnerait le cours entier a qui ne l'a
    // pas achete.
    .select('id, chapter_id, kind, title, position, duration_seconds')
    .in('chapter_id', ids)
    .order('position', { ascending: true })

  const elements = (elementsLus ?? []) as unknown as Record<string, unknown>[]

  return c.json({
    // Meme origine que la liste : la fiche et la tuile doivent montrer la
    // meme image, sinon l ouverture d un cours fait clignoter sa couverture.
    ...ficheCourte(ligne, achetes, new URL(c.req.url).origin),
    chapters: (chapitres ?? []).map((chapitre) => ({
      id: chapitre.id,
      title: chapitre.title,
      description: chapitre.description,
      position: chapitre.position,
      items: elements
        .filter((element) => element.chapter_id === chapitre.id)
        .map((element) => ({
          id: element.id,
          kind: element.kind,
          title: element.title,
          position: element.position,
          durationSeconds: element.duration_seconds,
        })),
    })),
  })
})

/**
 * Lesquels de ces cours l'appelant a-t-il achetes ?
 *
 * Vide sans compte, et c'est le bon defaut : la vitrine se lit sans se
 * connecter, et personne n'a rien achete.
 */
/*
 * --- Pourquoi \`profiles!teachers_user_id_fkey\` et non \`profiles\` ---------
 *
 * La migration 0046 a cree \`teacher_profile_views(teacher_id, viewer_id)\`,
 * dont les deux colonnes referencent \`teachers\` et \`profiles\`. PostgREST y
 * voit donc un **second chemin** entre ces deux tables — un many-to-many a
 * travers la table de vues — et refuse de choisir : \`PGRST201\`, « more than
 * one relationship was found ».
 *
 * Toute requete qui ecrivait \`teachers ( profiles ( ... ) )\` a cesse de
 * repondre **le jour ou la migration a ete posee**, avec un 300 que la route
 * traduit en 500. Le catalogue a rendu « Le catalogue est indisponible » en
 * production, et rien dans le code du Worker n'avait change.
 *
 * C'est la forme de panne la plus desagreable de ce depot : une migration
 * qui ajoute une table casse une lecture qui ne la mentionne pas. Aucune
 * epreuve locale ne pouvait le voir — elles lisent du texte, et PostgREST
 * resout les relations a l'execution, contre le schema reel.
 *
 * Nommer la cle etrangere leve l'ambiguite pour de bon : la jointure ne
 * depend plus de ce qu'on ajoutera a cote.
 */
async function coursAchetesPar(
  userId: string | undefined,
  ids: readonly string[],
): Promise<Set<string>> {
  if (!userId || ids.length === 0) return new Set()

  const service = asService()
  const { data: parent } = await service
    .from('students')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()
  if (!parent) return new Set()

  const { data } = await service
    .from('course_purchases')
    .select('course_id')
    .eq('student_id', parent.id as string)
    // Une demande sans paiement n'est pas un achat : la fiche proposait
    // « Ouvrir le cours » sur un contenu que la base refuse.
    .eq('status', 'PAID')
    .in('course_id', [...ids])

  return new Set((data ?? []).map((achat) => achat.course_id as string))
}

/** Un cours tel que la vitrine le decrit, sans son contenu lisible. */
function ficheCourte(
  cours: Record<string, unknown>,
  achetes: Set<string>,
  /**
   * L'origine de la requete en cours, pour composer l'adresse de la
   * vignette de repli.
   *
   * Passee plutot que devinee : le Worker repond sur
   * `eduquali-api.abder4it.workers.dev` et sur `eduquali.com`, et une
   * adresse ecrite en dur en servirait une seule — les images du site
   * viendraient alors d'un autre domaine, ce que la politique de contenu
   * peut refuser.
   *
   * Vide, la vignette de repli est omise : le champ reste nul, et l'ecran
   * affiche ce qu'il affiche aujourd'hui pour un cours sans couverture.
   */
  origine = '',
  /**
   * Les professeurs dont l'appelant est eleve, pour decider du verrou.
   *
   * Vide par defaut : les autres appelants de cette fonction servent des
   * fiches ou la question ne se pose pas, et un ensemble vide verrouille
   * tous les cours prives — ce qui est le bon defaut. Se tromper du cote du
   * verrou montre un flou a quelqu'un qui aurait pu regarder ; se tromper de
   * l'autre cote donne une video a quelqu'un qui n'y a pas droit.
   */
  ouvreurs: Set<string> = new Set(),
): Record<string, unknown> {
  const matiere = cours.subjects as Record<string, unknown> | null
  const prof = one<Record<string, unknown>>(
    cours.teachers as Record<string, unknown>,
  )
  const identite = prof
    ? one<Record<string, unknown>>(prof.profiles as Record<string, unknown>)
    : undefined

  const nombre = (valeur: unknown): number =>
    typeof valeur === 'number' ? valeur : 0

  const prix = nombre(cours.price)

  /*
   * --- Public ou prive, et verrouille ou non (26/10, lot 6) ----------
   *
   * Un cours prive **reste dans la liste**, floute et verrouille : c'est un
   * dispositif de decouverte, pas une cachotterie. `status = 'HIDDEN'` fait
   * l'autre chose — il retire le cours de la liste.
   *
   * Le verrou se calcule **ici**, cote serveur. Un telephone qui decide seul
   * s'il a le droit d'ouvrir une video n'est pas une autorisation, c'est une
   * suggestion : il suffit de modifier la reponse pour la lever.
   *
   * Trois portes, et l'ordre compte pour la lecture :
   *
   *   * l'avoir **achete** — un cours devenu prive apres un achat reste
   *     ouvert. L'inverse serait reprendre ce qui a ete paye ;
   *   * en etre **l'auteur**, ou etre **eleve de son professeur**. Les deux
   *     passent par `ouvreurs`, qui contient le professeur appelant
   *     lui-meme : « les professeurs dont je peux ouvrir les cours prives »
   *     inclut naturellement moi. Un second parametre pour le dire aurait
   *     laisse deux endroits a tenir d'accord.
   */
  const privee = cours.visibility === 'PRIVATE'
  const verrouille =
    privee
    && !achetes.has(cours.id as string)
    && !ouvreurs.has(cours.teacher_id as string)

  return {
    id: cours.id,
    visibility: privee ? 'PRIVATE' : 'PUBLIC',
    /*
     * `locked`, et non une absence.
     *
     * Le cours part **entier** — titre, matiere, professeur, prix — parce que
     * c'est ce qui donne envie d'y avoir droit. Ce qui ne part pas, c'est son
     * contenu : `course_chapters` et `course_items` sont fermees par RLS
     * (migration 0010), donc meme un client qui ignorerait ce drapeau
     * n'obtiendrait aucune video.
     *
     * Le drapeau sert a l'ecran : flou leger, cadenas, et pas de bouton de
     * lecture. Pas a la securite, qui est ailleurs et ne depend pas de lui.
     */
    locked: verrouille,
    title: cours.title,
    description: cours.description ?? null,
    teacherId: cours.teacher_id,
    teacherName: identite
      ? `${identite.first_name ?? ''} ${identite.last_name ?? ''}`.trim()
      : '',
    subject: matiere
      ? { id: matiere.id, name: matiere.name, code: matiere.code }
      : null,
    // `level_ids` est une chaine separee par des virgules sur cette table :
    // elle precede la convention actuelle.
    levelIds: String(cours.level_ids ?? '')
      .split(',')
      .map((v) => v.trim())
      .filter((v) => v !== ''),
    price: prix,
    // Ce qui revient au professeur. Calcule ici, avec le taux du serveur, et
    // non par le client : trois endroits l'ecrivaient a la main, et deux
    // disaient autre chose.
    net: Math.round(prix * (1 - COURSE_COMMISSION)),
    /*
     * --- La vignette de repli, ajoutee le 25/10 ----------------------
     *
     * Les trois cours du jeu de demonstration avaient tous
     * `cover_path: null`, et c'est le cas courant : une couverture qu'un
     * professeur doit penser a televerser est une couverture absente.
     *
     * Cloudflare Stream produit une capture du flux pour chaque video, sans
     * qu'on la demande. Mais elle **suit le jeton de lecture**, et
     * `playbackToken` fait un appel reseau : signer vingt vignettes pour une
     * liste couterait vingt appels avant le premier pixel.
     *
     * D'ou cette adresse : une route a nous, stable, qui signe **a la
     * demande** et redirige. La signature ne coute donc un appel que pour
     * les images reellement affichees — et une liste n'en affiche qu'une
     * dizaine, chargees paresseusement par le client.
     *
     * Rien n'est stocke. Une vignette rangee dans R2 aurait demande de la
     * regenerer quand le professeur remplace sa video, et personne n'y
     * penserait : la couverture montrerait l'ancien cours.
     *
     * `trailer_status === 'READY'` est la condition, et c'est un raccourci
     * assume : une bande-annonce n'existe que si une video a ete prete, donc
     * c'est le signe le moins cher qu'il y a quelque chose a capturer. Sans
     * cette garde, chaque tuile d'un cours sans video irait chercher un 404.
     */
    coverPath:
      cours.cover_path
      ?? (origine !== '' && cours.trailer_status === 'READY'
        ? `${origine}/courses/${cours.id as string}/cover`
        : null),
    sales: nombre(cours.purchase_count),
    views: nombre(cours.view_count),
    likes: nombre(cours.like_count),
    shares: nombre(cours.share_count),
    comments: nombre(cours.comment_count),
    trailerReady: cours.trailer_status === 'READY',
    createdAt: cours.created_at,
    purchased: achetes.has(cours.id as string),
  }
}

/** Creer un cours video, en brouillon, avec ses chapitres. */
app.post('/courses', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const corps = coursVideoSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) {
    return c.json(
      {
        error:
          'Cours incomplet : un titre, une matière, un niveau, un prix et '
          + 'au moins un chapitre.',
      },
      400,
    )
  }
  const cours = corps.data

  const service = asService()
  const coursId = crypto.randomUUID()

  const { error } = await service.from('video_courses').insert({
    id: coursId,
    teacher_id: teacherId,
    title: cours.title,
    description: cours.description ?? null,
    subject_id: cours.subjectId,
    level_ids: cours.levelIds.join(','),
    price: cours.price,
    // Brouillon : un cours sans video ne doit pas apparaitre au catalogue.
    // C'est la publication, plus tard, qui verifie qu'il a du contenu.
    status: 'DRAFT',
  })

  if (error) {
    if (error.code === '23503') {
      return c.json({ error: 'Matière inconnue.' }, 400)
    }
    console.error('[cours] creation impossible', error)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  const chapitres = cours.chapters.map((chapitre, index) => ({
    id: crypto.randomUUID(),
    course_id: coursId,
    title: chapitre.title,
    description: chapitre.description ?? null,
    position: index,
  }))

  const { error: erreurChapitres } = await service
    .from('course_chapters')
    .insert(chapitres)

  if (erreurChapitres) {
    // Le cours sans ses chapitres ne sert a rien : on le retire plutot que de
    // laisser un brouillon vide que le professeur ne saura pas reparer.
    await service.from('video_courses').delete().eq('id', coursId)
    console.error('[cours] chapitres impossibles', erreurChapitres)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  return c.json({
    id: coursId,
    status: 'DRAFT',
    chapters: chapitres.map((chapitre) => ({
      id: chapitre.id,
      title: chapitre.title,
      position: chapitre.position,
    })),
  })
})

/** Le detail d'un de mes cours, avec ses chapitres et ses elements. */
app.get('/courses/:id/content', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const service = asService()
  const { data: cours } = await service
    .from('video_courses')
    .select('id, title, status, price')
    .eq('id', c.req.param('id'))
    .eq('teacher_id', teacherId)
    .maybeSingle()

  if (!cours) return c.json({ error: 'Cours introuvable.' }, 404)

  const { data: chapitres } = await service
    .from('course_chapters')
    .select('id, title, description, position')
    .eq('course_id', cours.id)
    .order('position', { ascending: true })

  const ids = (chapitres ?? []).map((chapitre) => chapitre.id as string)

  // `.in('x', [])` rend zero ligne sans erreur : la requete part toujours,
  // plutot qu'un ternaire dont les deux branches n'ont pas le meme type.
  const { data: elementsLus } = await service
    .from('course_items')
    .select(
      'id, chapter_id, kind, title, position, duration_seconds, '
        + 'provider_status, provider_video_id, subtitles_lang',
    )
    .in('chapter_id', ids)
    .order('position', { ascending: true })
  const elements = (elementsLus ?? []) as unknown as Record<
    string,
    unknown
  >[]

  /*
   * L'etat d'une video, demande a Stream a la lecture.
   *
   * =====================================================================
   * Pourquoi une video restait « en preparation » pour toujours
   * =====================================================================
   *
   * `provider_status` ne s'ecrivait qu'a trois moments : `PENDING_UPLOAD`
   * a la creation de l'element, `TRANSFERRING` quand Stream accepte le
   * fichier, `FAILED` si le transfert echoue.
   *
   * **Personne n'ecrivait jamais `READY`.** Il n'existe pas de webhook
   * Stream — seul LiveKit en a un — le cron ne fait que les seances, les
   * concours et la facturation des ecoles, et les trois appels a
   * `videoState` servaient la rediffusion d'une seance, l'extrait et
   * l'apercu d'un direct. Aucun ne regardait un element de cours.
   *
   * Le 15/11, une video deposee etait `ready` chez Stream depuis
   * plusieurs minutes et `TRANSFERRING` en base. Le professeur lisait
   * « une video est en preparation chez l'hebergeur, cela prend quelques
   * minutes » — et c'etait faux : cela prenait l'eternite, et « Mettre en
   * vente » ne paraissait jamais.
   *
   * --- Pourquoi a la lecture, et non par un webhook --------------------
   *
   * Un webhook demanderait une route publique, une verification de
   * signature et un evenement a rejouer. La rediffusion d'une seance
   * resout deja le meme probleme de la meme facon, dans ce fichier : on
   * demande l'etat quand il n'est pas `READY`, et on l'ecrit s'il a
   * change. Deux mecaniques pour une question font deux endroits ou se
   * tromper.
   *
   * Le cout est borne, et il s'eteint de lui-meme : seuls les elements
   * encore `TRANSFERRING` sont interroges, un element devenu `READY` ne
   * l'est plus jamais, et `PENDING_UPLOAD` est ecarte faute de video a
   * nommer. Douze au plus par affichage — les suivants se rattrapent au
   * prochain, et cinquante videos deposees le meme jour ne partent pas en
   * cinquante sous-requetes.
   */
  const enCours = elements.filter(
    (element) =>
      element.provider_status === 'TRANSFERRING'
      && typeof element.provider_video_id === 'string'
      && element.provider_video_id !== '',
  )

  if (video && enCours.length > 0) {
    const lot = enCours.slice(0, 12)
    const etats = await Promise.all(
      lot.map((element) =>
        video
          .videoState(String(element.provider_video_id))
          .catch(() => null),
      ),
    )

    for (const [rang, element] of lot.entries()) {
      const etat = etats[rang]
      // `null` : l'hebergeur n'a pas repondu. On garde l'etat connu —
      // ecrire `FAILED` sur un reseau qui tousse condamnerait une video
      // qui va bien.
      if (!etat || etat === element.provider_status) continue

      element.provider_status = etat
      await service
        .from('course_items')
        .update({ provider_status: etat })
        .eq('id', element.id as string)
    }
  }

  return c.json({
    id: cours.id,
    title: cours.title,
    status: cours.status,
    price: cours.price,
    chapters: (chapitres ?? []).map((chapitre) => ({
      id: chapitre.id,
      title: chapitre.title,
      description: chapitre.description,
      position: chapitre.position,
      items: elements
        .filter((element) => element.chapter_id === chapitre.id)
        .map((element) => ({
          id: element.id,
          kind: element.kind,
          title: element.title,
          position: element.position,
          durationSeconds: element.duration_seconds,
          status: element.provider_status,
          // A8 : l'ecran du professeur a besoin de savoir si cette video est
          // deja sous-titree, pour proposer « deposer » ou « retirer ». Sans
          // ce champ, les deux actions seraient offertes partout et l'une des
          // deux ne ferait rien.
          subtitlesLang: (element.subtitles_lang as string | null) ?? null,
        })),
    })),
  })
})

const elementSchema = z.object({
  chapterId: z.string().min(1),
  title: z.string().min(1).max(140),
  // 600 Mo : une heure de cours filmee au telephone. Au-dela, le depot
  // n'aboutira pas sur une connexion guineenne, et il vaut mieux le dire.
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(600 * 1024 * 1024),
  contentType: z.enum(['video/mp4', 'video/quicktime', 'video/webm']),
})

/** Une adresse pour deposer la video d'un chapitre. */
app.post('/courses/items', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  if (!documents) {
    return c.json({ error: 'Le dépôt de vidéos est indisponible pour le moment.' }, 503)
  }

  const corps = elementSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) {
    return c.json(
      { error: 'Vidéo refusée. MP4, MOV ou WEBM, 600 Mo au maximum.' },
      400,
    )
  }

  const service = asService()

  // Le chapitre appartient-il a un de mes cours ? Sans ce controle, un
  // identifiant devine ferait deposer une video dans le cours d'un autre.
  const { data: chapitre } = await service
    .from('course_chapters')
    .select('id, course_id, video_courses!inner ( teacher_id )')
    .eq('id', corps.data.chapterId)
    .eq('video_courses.teacher_id', teacherId)
    .maybeSingle()

  if (!chapitre) return c.json({ error: 'Chapitre introuvable.' }, 404)

  const { count } = await service
    .from('course_items')
    .select('id', { count: 'exact', head: true })
    .eq('chapter_id', chapitre.id)

  const elementId = crypto.randomUUID()
  const cle = `cours/${teacherId}/${elementId}.mp4`

  const { error } = await service.from('course_items').insert({
    id: elementId,
    chapter_id: chapitre.id,
    kind: 'VIDEO',
    title: corps.data.title,
    local_path: cle,
    position: count ?? 0,
    provider_status: 'PENDING_UPLOAD',
  })

  if (error) {
    console.error('[cours] element impossible', error)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  const url = await documents.presign({
    method: 'PUT',
    key: cle,
    // Trente minutes : une video de 300 Mo sur une connexion a 2 Mbit/s met
    // vingt minutes. Dix auraient expire au milieu du depot.
    expiresInSeconds: 1800,
  })

  return c.json({ id: elementId, uploadUrl: url, expiresInSeconds: 1800 })
})

/**
 * Le depot est fini : faire ingerer la video par Stream.
 *
 * Stream va chercher le fichier lui-meme, par une adresse signee en lecture
 * valable une heure — le temps du transcodage. On garde l'identifiant rendu ;
 * c'est lui que `/videos/:itemId/url` signera plus tard pour la lecture.
 */
/**
 * L'adresse d'une ressource : un exercice, un corrige, un document.
 *
 * --- La decision, et ce qu'elle ne pretend pas ---------------------------
 *
 * « Les ressources se consultent sans se telecharger. » Tranche : **decourager
 * la copie facile**, et rien de plus. Pas de bouton de telechargement, une
 * adresse qui expire, et on n'empeche ni la photo d'ecran ni le fichier garde
 * par le lecteur du telephone — on ne pretend pas le faire.
 *
 * C'est ce qui separe cette decision de celle de la bande-annonce. Un lecteur
 * video qui s'arreterait a quinze secondes se contourne en avancant la barre,
 * et ce qu'on y gagnerait serait le cours entier : il fallait donc un vrai
 * decoupage. Ici, ce qu'on gagnerait en forcant la copie est **un exercice
 * qu'on a paye** — et on l'a paye.
 *
 * --- Pourquoi cinq minutes -----------------------------------------------
 *
 * Assez pour ouvrir un PDF de deux mega sur une connexion guineenne, trop peu
 * pour qu'une adresse partagee dans un groupe serve a quelqu'un d'autre. Dix
 * minutes servent au depot, parce qu'un envoi est plus long qu'une lecture ;
 * une heure sert a l'ingestion video, qui est une machine qui parle a une
 * machine.
 *
 * --- Qui a le droit ------------------------------------------------------
 *
 * Celui qui a achete le cours, et son auteur. Verifie ici, par la cle de
 * service — `has_bought_course` existe en base mais cette route ne passe pas
 * par RLS, et un `if` dans un client ne garde rien.
 */
app.get('/courses/items/:id/resource', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  if (!documents) {
    return c.json({ error: 'Le dépôt de fichiers est indisponible pour le moment.' }, 503)
  }

  const service = asService()
  const { data: lu } = await service
    .from('course_items')
    .select(
      'id, kind, local_path, remote_url, '
        + 'course_chapters!inner ( course_id, '
        + 'video_courses!inner ( id, teacher_id, status ) )',
    )
    .eq('id', c.req.param('id'))
    .maybeSingle()

  if (!lu) return c.json({ error: 'Ressource introuvable.' }, 404)
  const element = lu as unknown as Record<string, unknown>

  const chapitre = one<Record<string, unknown>>(
    element.course_chapters as Record<string, unknown>,
  )
  const cours = chapitre
    ? one<Record<string, unknown>>(
        chapitre.video_courses as Record<string, unknown>,
      )
    : undefined
  if (!cours) return c.json({ error: 'Ressource introuvable.' }, 404)

  // Une video ne passe pas par ici : elle a son propre chemin, signe par
  // Cloudflare Stream. Servir son fichier d'origine donnerait le master.
  if (element.kind === 'VIDEO') {
    return c.json(
      { error: 'Une vidéo ne se lit pas par cette adresse.' },
      409,
    )
  }

  /*
   * Un lien n'est pas un fichier : il n'y a rien a signer, et le rendre tel
   * quel est la seule chose a faire. Le professeur l'a choisi public.
   */
  if (element.kind === 'LINK') {
    const adresse = element.remote_url as string | null
    if (!adresse) return c.json({ error: 'Ce lien est vide.' }, 409)
    return c.json({ url: adresse, kind: 'LINK' })
  }

  const teacherId = await teacherIdOf(userId)
  const estLAuteur = teacherId != null && teacherId === cours.teacher_id

  if (!estLAuteur) {
    if (cours.status !== 'PUBLISHED') {
      return c.json({ error: 'Ressource introuvable.' }, 404)
    }
    const { data: parent } = await service
      .from('students')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle()
    const { data: achat } = parent
      ? await service
          .from('course_purchases')
          .select('course_id')
          .eq('course_id', cours.id as string)
          .eq('student_id', parent.id as string)
          // PAYE, et pas seulement demande (16/12). Une ligne existe des
          // qu'on appuie sur « Acheter » : sans ce filtre, abandonner le
          // paiement ouvrait le document. La base l'exige deja pour les
          // videos (`has_bought_course`) ; cette route passe par la cle de
          // service, donc elle doit le redire.
          .eq('status', 'PAID')
          .limit(1)
          .maybeSingle()
      : { data: null }

    if (!achat) {
      // 403 et non 404 : la ressource existe, et le dire est utile — c'est
      // une raison d'acheter. Un 404 laisserait croire a une panne.
      return c.json(
        { error: 'Ce document fait partie du cours. Achetez-le pour l’ouvrir.' },
        403,
      )
    }
  }

  const cle = element.local_path as string | null
  if (!cle) {
    return c.json({ error: 'Le professeur n’a pas encore déposé ce fichier.' }, 409)
  }

  const url = await documents.presign({
    method: 'GET',
    key: cle,
    expiresInSeconds: RESSOURCE_SECONDES,
  })

  return c.json({
    url,
    kind: element.kind,
    expiresInSeconds: RESSOURCE_SECONDES,
  })
})

/* ===========================================================================
 * A4 — les ressources d'une seance
 * ===========================================================================
 *
 * « Rattacher plusieurs ressources a une seance, avec ordre. »
 *
 * --- Pourquoi UN `PUT` qui remplace, et non trois routes ---------------
 *
 * Ajouter, retirer, reordonner : trois routes, trois occasions de laisser la
 * liste dans un etat que personne n'a voulu. Un `PUT` qui pose la liste
 * entiere est **idempotent** — le renvoyer deux fois donne le meme resultat —
 * et l'ordre y est naturel : c'est l'ordre du tableau.
 *
 * Le cout : deux professeurs qui composent la meme seance en meme temps se
 * recouvrent, le dernier gagne. C'est assume — une seance a un professeur, et
 * c'est verifie.
 */

/** La seance, et son professeur. */
const seanceDe = async (sessionId: string, teacherId: string) => {
  const { data } = await asService()
    .from('live_sessions')
    .select('id, live_courses!inner ( teacher_id )')
    .eq('id', sessionId)
    .eq('live_courses.teacher_id', teacherId)
    .maybeSingle()
  return data as Record<string, unknown> | null
}

/**
 * Les ressources posees sur une seance, dans l'ordre voulu.
 *
 * Lisible par le professeur et par les inscrits — c'est le meme controle que
 * la rediffusion, et pour la meme raison : ce qui est pose sur une seance
 * appartient a ceux qui l'ont payee.
 */
app.get('/live/sessions/:id/ressources', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const sessionId = c.req.param('id')
  const service = asService()

  const { data: seance } = await service
    .from('live_sessions')
    .select('id, live_courses ( teacher_id )')
    .eq('id', sessionId)
    .maybeSingle()
  if (!seance) return c.json({ error: 'Séance introuvable.' }, 404)

  const cours = one(seance.live_courses as never) as
    | Record<string, unknown>
    | undefined

  const teacherId = await teacherIdOf(userId)
  let autorise = teacherId != null && cours?.teacher_id === teacherId

  if (!autorise) {
    const { data: eleve } = await service
      .from('students')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle()
    if (eleve) {
      const { data: places } = await service
        .from('session_enrolments')
        .select('id')
        .eq('session_id', sessionId)
        .eq('student_id', eleve.id as string)
        .eq('status', 'CONFIRMED')
        .limit(1)
      autorise = (places ?? []).length > 0
    }
  }

  if (!autorise) {
    return c.json({ error: 'Cette séance n’est pas accessible.' }, 403)
  }

  const { data: lignes } = await service
    .from('session_resources')
    .select(
      'position, course_items!inner ( id, kind, title, description, '
        + 'duration_seconds, provider_status )',
    )
    .eq('session_id', sessionId)
    .order('position', { ascending: true })

  /*
   * Le `!inner` imbrique depasse l'inference de supabase-js : il rend un
   * type d’erreur au lieu de la ligne. Le passage par `unknown` est celui
   * qu'emploie deja `/courses/items/:id/uploaded`, et pour la meme raison.
   */
  const posees = (lignes ?? []) as unknown as Array<Record<string, unknown>>

  return c.json({
    resources: posees.flatMap((ligne) => {
      const item = one(
        ligne.course_items as never,
      ) as Record<string, unknown> | undefined
      /*
       * `flatMap` et non `map` : `one()` peut rendre `undefined` — une
       * ressource posee dont l'element a disparu. La cascade de `0070`
       * l'empeche, mais la nier par un `as` ferait tomber sur `item.id`
       * au lieu de la sauter. Une liste a laquelle il manque une ligne se
       * voit ; un ecran qui leve ne s'affiche pas.
       */
      if (!item) return []
      return [{
        id: String(item.id),
        kind: String(item.kind ?? 'VIDEO'),
        title: String(item.title ?? ''),
        description: (item.description as string | null) ?? null,
        durationSeconds: (item.duration_seconds as number | null) ?? null,
        status: (item.provider_status as string | null) ?? null,
        position: Number(ligne.position ?? 0),
      }]
    }),
  })
})

const ressourcesSchema = z.object({
  /**
   * Les ressources, dans l'ordre voulu.
   *
   * Un tableau et non une table `{ id: position }` : l'ordre est porte par le
   * tableau lui-meme, et une table d'entiers invite a laisser des trous — qui
   * se mettent a compter le jour ou quelqu'un les trie.
   *
   * Vide est permis : c'est ainsi qu'on detache tout.
   */
  itemIds: z.array(z.string().min(1).max(64)).max(50),
})

/**
 * Pose la liste des ressources d'une seance.
 *
 * --- Les deux controles, et ce qu'ils empechent ------------------------
 *
 * 1. **La seance est a moi.** Sans cela, un identifiant devine poserait des
 *    ressources sur le cours d'un autre — et elles seraient lues par ses
 *    eleves.
 *
 * 2. **Les ressources sont a moi.** Celui-la est le moins evident et le plus
 *    grave : rattacher la ressource d'un autre professeur la rendrait lisible
 *    a mes inscrits, qui ne l'ont pas payee. La politique RLS de `0070`
 *    l'autorise justement — « l'inscrit a une seance ou elle est posee » — et
 *    c'est exactement pour cela qu'il faut verifier ICI qui l'a posee.
 */
app.put('/live/sessions/:id/ressources', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const sessionId = c.req.param('id')
  const seance = await seanceDe(sessionId, teacherId)
  if (!seance) return c.json({ error: 'Séance introuvable.' }, 404)

  const corps = ressourcesSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) {
    return c.json(
      { error: 'Liste de ressources invalide. Cinquante au maximum.' },
      400,
    )
  }

  /*
   * Les doublons sont refuses plutot que dedupliques.
   *
   * La contrainte `unique (session_id, item_id)` les refuserait de toute
   * facon, mais avec un message de base de donnees. Et les dedupliquer
   * silencieusement rendrait une liste plus courte que celle envoyee : le
   * client afficherait la sienne, le serveur garderait l'autre.
   */
  const ids = corps.data.itemIds
  if (new Set(ids).size !== ids.length) {
    return c.json(
      { error: 'Une ressource est posée deux fois sur cette séance.' },
      400,
    )
  }

  const service = asService()

  if (ids.length > 0) {
    const { data: miennes } = await service
      .from('course_items')
      .select('id')
      .eq('owner_teacher_id', teacherId)
      .in('id', ids)

    const connues = new Set((miennes ?? []).map((r) => String(r.id)))
    const etrangeres = ids.filter((id) => !connues.has(id))
    if (etrangeres.length > 0) {
      /*
       * 403 et non 404 : la ressource existe peut-etre, et le dire serait
       * deja une information. Le message ne distingue pas « inconnue » de
       * « a quelqu'un d'autre » — c'est la meme regle que pour un cours non
       * achete.
       */
      return c.json(
        {
          error:
            'Une de ces ressources n’est pas à vous. Déposez-la d’abord, ou '
            + 'choisissez-en une autre.',
        },
        403,
      )
    }
  }

  /*
   * Remplacer, et non comparer puis ajuster.
   *
   * Un `delete` suivi d'un `insert` sur une liste de cinquante lignes au
   * plus : c'est une table de liaison, pas un journal. Calculer la
   * difference demanderait de lire l'ancienne liste, d'en deduire trois
   * ensembles et de les appliquer dans le bon ordre — trois fois plus de
   * code pour le meme resultat, et trois fois plus d'endroits ou se tromper
   * sur l'ordre.
   */
  await service.from('session_resources').delete().eq('session_id', sessionId)

  if (ids.length > 0) {
    const { error } = await service.from('session_resources').insert(
      ids.map((itemId, rang) => ({
        session_id: sessionId,
        item_id: itemId,
        // Le rang du tableau, pas un compteur a trous : c'est l'ordre que le
        // professeur a compose.
        position: rang,
      })),
    )
    if (error) {
      console.error('[seance] ressources non posees', error)
      return c.json({ error: 'Les ressources n’ont pas pu être posées.' }, 500)
    }
  }

  return c.json({ count: ids.length })
})

/* ===========================================================================
 * A2 — l'envoi en parties, qui reprend apres une coupure
 * ===========================================================================
 *
 * Le depot d'un bloc reste (`POST /courses/items` rend une adresse `PUT`) :
 * il convient a un document de deux mega, et le remplacer partout aurait
 * demande de reecrire les deux clients d'un coup.
 *
 * Ces quatre routes ouvrent le chemin reprenable, pour les videos :
 *
 *   POST   .../envoi              ouvre, ou REPREND un envoi en cours
 *   GET    .../envoi/parties/:n   signe une adresse pour une partie
 *   PUT    .../envoi/parties/:n   note qu'une partie est confirmee
 *   POST   .../envoi/fermer       recolle, puis fait ingerer par Stream
 *
 * Les octets ne traversent jamais le Worker : il signe, le client envoie. Un
 * Worker a une limite de taille de requete et facture son temps CPU —
 * recopier 300 Mo d'un tuyau dans un autre coute cher pour ne rien apporter.
 */

/**
 * La ressource, et son auteur.
 *
 * --- Pourquoi `owner_teacher_id` et non la chaine du chapitre -----------
 *
 * Les routes existantes verifient l'appartenance par
 * `chapter_id -> course_chapters -> video_courses -> teacher_id`. Depuis
 * `0070`, `chapter_id` peut etre nul — une ressource de bibliotheque — et
 * cette chaine rend alors zero ligne : la route repondrait « introuvable »
 * pour une ressource que son auteur vient de creer.
 *
 * Une comparaison au lieu d'une jointure a trois tables, et elle marche dans
 * les deux cas.
 */
const ressourceDe = async (itemId: string, teacherId: string) => {
  const { data } = await asService()
    .from('course_items')
    .select('id, local_path, title, upload_id, upload_bytes, provider_status')
    .eq('id', itemId)
    .eq('owner_teacher_id', teacherId)
    .maybeSingle()
  return data as Record<string, unknown> | null
}

const envoiSchema = z.object({
  /** Le poids annonce par le client. Il decide du nombre de parties. */
  bytes: z.number().int().min(1).max(POIDS_MAXIMAL),
})

/**
 * Ouvre un envoi, ou reprend celui qui est en cours.
 *
 * --- Les deux cas, et pourquoi c'est la MEME route ---------------------
 *
 * Le client ne sait pas s'il reprend : il a ete tue, reinstalle, ou il
 * change d'appareil. Lui demander de distinguer « ouvrir » de « reprendre »
 * lui ferait porter un etat qu'il n'a pas.
 *
 * La route repond donc toujours la meme chose : l'identifiant de l'envoi, la
 * taille d'une partie, le nombre de parties, et **celles qui sont deja
 * faites**. Un depot neuf a une liste vide ; une reprise a la sienne. Le
 * client boucle sur ce qui manque, dans les deux cas.
 */
app.post('/courses/items/:id/envoi', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)
  if (!documents) {
    return c.json({ error: 'Le dépôt de vidéos est indisponible pour le moment.' }, 503)
  }

  const corps = envoiSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) {
    return c.json(
      { error: 'Poids du fichier manquant, ou au-delà de 600 Mo.' },
      400,
    )
  }

  const element = await ressourceDe(c.req.param('id'), teacherId)
  if (!element) return c.json({ error: 'Ressource introuvable.' }, 404)

  const cle = element.local_path as string | null
  if (!cle) return c.json({ error: 'Aucun fichier attendu.' }, 409)

  const service = asService()
  let uploadId = element.upload_id as string | null

  /*
   * Un envoi deja ouvert se reprend, et le poids annonce doit correspondre.
   *
   * Un poids different veut dire un AUTRE fichier : reprendre dessus
   * melangerait les parties des deux, et le recollage produirait un fichier
   * qui se lit jusqu'au premier saut. On abandonne alors l'ancien envoi
   * plutot que de le poursuivre.
   */
  const poidsConnu = element.upload_bytes as number | null
  if (uploadId && poidsConnu !== corps.data.bytes) {
    await documents.abandonnerEnvoi(cle, uploadId)
    await service
      .from('course_item_parts')
      .delete()
      .eq('item_id', element.id as string)
    uploadId = null
  }

  if (!uploadId) {
    try {
      uploadId = await documents.ouvrirEnvoi(cle)
    } catch (cause) {
      console.error('[envoi] ouverture impossible', cause)
      return c.json({ error: 'Le dépôt n’a pas pu commencer.' }, 502)
    }
    await service
      .from('course_items')
      .update({
        upload_id: uploadId,
        upload_bytes: corps.data.bytes,
        provider_status: 'PENDING_UPLOAD',
        updated_at: new Date().toISOString(),
      })
      .eq('id', element.id as string)
  }

  const { data: faites } = await service
    .from('course_item_parts')
    .select('part_number')
    .eq('item_id', element.id as string)

  return c.json({
    uploadId,
    partSize: TAILLE_DUNE_PARTIE,
    parts: nombreDeParties(corps.data.bytes),
    // Les parties deja confirmees. C'est ce qui fait la reprise : le client
    // boucle sur ce qui n'y est pas.
    done: (faites ?? []).map((p) => Number(p.part_number)),
  })
})

/** L'adresse d'une partie. */
app.get('/courses/items/:id/envoi/parties/:n', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)
  if (!documents) {
    return c.json({ error: 'Le dépôt de vidéos est indisponible pour le moment.' }, 503)
  }

  const element = await ressourceDe(c.req.param('id'), teacherId)
  if (!element) return c.json({ error: 'Ressource introuvable.' }, 404)

  const cle = element.local_path as string | null
  const uploadId = element.upload_id as string | null
  const octets = element.upload_bytes as number | null
  if (!cle || !uploadId || octets == null) {
    return c.json({ error: 'Aucun envoi en cours.' }, 409)
  }

  /*
   * Le numero est verifie avant de signer.
   *
   * Sans ce controle, un numero trop grand donne une adresse valable pour une
   * partie qui ne sera jamais recollee : les octets partent, ils sont
   * factures, et ils n'entrent dans aucun fichier. Personne ne s'en apercoit
   * — le recollage reussit avec les parties qu'il connait.
   */
  const numero = Number(c.req.param('n'))
  if (!partieValable(numero, octets)) {
    return c.json(
      { error: `Partie hors bornes : 1 à ${nombreDeParties(octets)}.` },
      400,
    )
  }

  const url = await documents.urlDUnePartie({
    key: cle,
    uploadId,
    partNumber: numero,
    // Dix minutes par partie : 5 Mio a 200 kbit/s prennent trois minutes et
    // demie, et une adresse qui expire au milieu fait recommencer la partie.
    expiresInSeconds: 600,
  })

  return c.json({ url, partNumber: numero, expiresInSeconds: 600 })
})

/**
 * Note qu'une partie est confirmee.
 *
 * L'etiquette arrive entre guillemets dans l'en-tete `ETag` de R2, et le
 * recollage les veut. On ne les retire pas : les enlever — reflexe naturel en
 * lisant un en-tete — fait echouer sur `InvalidPart`, apres que tout est
 * envoye.
 */
app.put('/courses/items/:id/envoi/parties/:n', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const element = await ressourceDe(c.req.param('id'), teacherId)
  if (!element) return c.json({ error: 'Ressource introuvable.' }, 404)

  const octets = element.upload_bytes as number | null
  if (element.upload_id == null || octets == null) {
    return c.json({ error: 'Aucun envoi en cours.' }, 409)
  }

  const numero = Number(c.req.param('n'))
  if (!partieValable(numero, octets)) {
    return c.json({ error: 'Partie hors bornes.' }, 400)
  }

  const parse = z
    .object({ etag: z.string().min(1).max(200) })
    .safeParse(await c.req.json().catch(() => ({})))
  if (!parse.success) {
    return c.json({ error: 'Étiquette de la partie manquante.' }, 400)
  }

  /*
   * `upsert` et non `insert` : R2 accepte de renvoyer une partie, et c'est ce
   * que fait une reprise quand elle doute. La cle primaire
   * `(item_id, part_number)` rend l'ecriture idempotente, et la DERNIERE
   * etiquette est la bonne.
   */
  const { error } = await asService()
    .from('course_item_parts')
    .upsert(
      {
        item_id: element.id as string,
        part_number: numero,
        etag: parse.data.etag,
      },
      { onConflict: 'item_id,part_number' },
    )

  if (error) {
    console.error('[envoi] partie non notee', error)
    return c.json({ error: 'La partie n’a pas pu être notée.' }, 500)
  }

  return c.json({ ok: true, partNumber: numero })
})

/**
 * Recolle les parties, puis fait ingerer la video par Stream.
 *
 * --- Pourquoi le recollage et l'ingestion dans la meme route -----------
 *
 * Parce qu'entre les deux, le fichier existe chez R2 et n'est annonce a
 * personne. Si le client s'arretait la, la video resterait
 * `PENDING_UPLOAD` pour toujours — exactement la panne du 15/11, ou rien
 * n'ecrivait jamais `READY` et ou le professeur lisait « en preparation »
 * jusqu'a l'eternite.
 */
app.post('/courses/items/:id/envoi/fermer', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)
  if (!documents || !video) {
    return c.json({ error: 'Les vidéos sont indisponibles pour le moment.' }, 503)
  }

  const element = await ressourceDe(c.req.param('id'), teacherId)
  if (!element) return c.json({ error: 'Ressource introuvable.' }, 404)

  const cle = element.local_path as string | null
  const uploadId = element.upload_id as string | null
  const octets = element.upload_bytes as number | null
  if (!cle || !uploadId || octets == null) {
    return c.json({ error: 'Aucun envoi en cours.' }, 409)
  }

  const service = asService()
  const { data: faites } = await service
    .from('course_item_parts')
    .select('part_number, etag')
    .eq('item_id', element.id as string)

  const parties = (faites ?? []).map((p) => ({
    partNumber: Number(p.part_number),
    etag: String(p.etag),
  }))

  /*
   * Toutes les parties, pas seulement quelques-unes.
   *
   * R2 recolle ce qu'on lui donne : une partie manquante produit un fichier
   * troue, qui se lit jusqu'au trou. Le controle est ici parce que c'est le
   * dernier endroit ou on sait encore combien il en fallait.
   */
  const attendues = nombreDeParties(octets)
  if (parties.length !== attendues) {
    const manquantes = Array.from({ length: attendues }, (_, i) => i + 1)
      .filter((n) => !parties.some((p) => p.partNumber === n))
    return c.json(
      {
        error: 'Le dépôt n’est pas fini.',
        missing: manquantes,
        parts: attendues,
      },
      409,
    )
  }

  const recolle = await documents.fermerEnvoi({ key: cle, uploadId, parties })
  if (!recolle) {
    return c.json({ error: 'Les parties n’ont pas pu être assemblées.' }, 502)
  }

  // L'envoi est fini : on efface son etat. Le garder ferait croire a un envoi
  // en cours, et un nouveau depot sur le meme element reprendrait un envoi
  // que R2 a deja ferme.
  await service
    .from('course_items')
    .update({ upload_id: null, updated_at: new Date().toISOString() })
    .eq('id', element.id as string)
  await service
    .from('course_item_parts')
    .delete()
    .eq('item_id', element.id as string)

  const lecture = await documents.presign({
    method: 'GET',
    key: cle,
    expiresInSeconds: 3600,
  })

  try {
    const videoId = await video.ingestFromUrl({
      url: lecture,
      name: String(element.title ?? 'Cours'),
    })
    await service
      .from('course_items')
      .update({
        provider_video_id: videoId,
        provider_status: 'TRANSFERRING',
        updated_at: new Date().toISOString(),
      })
      .eq('id', element.id as string)
    return c.json({ status: 'TRANSFERRING' })
  } catch (cause) {
    console.error('[envoi] ingestion impossible', cause)
    /*
     * Le fichier est chez R2, complet. Ce qui a echoue est l'ingestion, et
     * elle se rejoue : `POST /courses/items/:id/uploaded` fait exactement
     * cela. L'etat reste `PENDING_UPLOAD` pour que l'ecran le propose.
     */
    return c.json(
      { error: 'Le fichier est déposé, mais la préparation n’a pas démarré.' },
      502,
    )
  }
})

app.post('/courses/items/:id/uploaded', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  if (!documents || !video) {
    return c.json({ error: 'Les vidéos sont indisponibles pour le moment.' }, 503)
  }

  const service = asService()
  const { data: lu } = await service
    .from('course_items')
    .select(
      'id, local_path, title, chapter_id, '
        + 'course_chapters!inner ( video_courses!inner ( teacher_id ) )',
    )
    .eq('id', c.req.param('id'))
    .eq('course_chapters.video_courses.teacher_id', teacherId)
    .maybeSingle()

  if (!lu) return c.json({ error: 'Élément introuvable.' }, 404)
  // Deux niveaux de `!inner` depassent l'inference de supabase-js.
  const element = lu as unknown as Record<string, unknown>

  const cle = element.local_path as string | null
  if (!cle) return c.json({ error: 'Aucun fichier attendu.' }, 409)

  const lecture = await documents.presign({
    method: 'GET',
    key: cle,
    expiresInSeconds: 3600,
  })

  try {
    const videoId = await video.ingestFromUrl({
      url: lecture,
      name: String(element.title ?? 'Cours'),
    })
    await service
      .from('course_items')
      .update({
        provider_video_id: videoId,
        provider_status: 'TRANSFERRING',
        updated_at: new Date().toISOString(),
      })
      .eq('id', element.id)

    return c.json({ id: element.id, status: 'TRANSFERRING' })
  } catch (cause) {
    console.error('[cours] ingestion refusee', cause)
    await service
      .from('course_items')
      .update({ provider_status: 'FAILED' })
      .eq('id', element.id)
    return c.json(
      { error: 'Le transfert vers l’hébergeur vidéo a échoué.' },
      502,
    )
  }
})

/**
 * Publier ou retirer un cours.
 *
 * Publier verifie qu'il y a quelque chose a voir : un cours au catalogue
 * sans une seule video prete est une promesse qu'on ne tient pas, et un
 * acheteur decouvre l'ecran vide apres avoir paye.
 */
/**
 * Supprimer un cours — et ce qui s'y oppose.
 *
 * --- Un cours achete ne se supprime pas ----------------------------------
 *
 * Une famille qui a paye 75 000 GNF pour un cours doit pouvoir le revoir
 * autant de fois qu'elle veut : c'est la promesse qui l'a fait payer. Le
 * supprimer la lui reprendrait, et aucun remboursement n'est prevu — ni
 * d'ailleurs souhaitable, puisque le cours a bien ete suivi.
 *
 * La route refuse donc, et propose la sortie : masquer. Un cours masque
 * quitte le catalogue — personne ne peut plus l'acheter — et reste visible
 * pour ceux qui l'ont deja.
 *
 * Refuser sans dire quoi faire serait un cul-de-sac. Le message nomme donc
 * le nombre d'achats et le geste de remplacement.
 */
app.delete('/courses/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const service = asService()
  const coursId = c.req.param('id')

  const { data: cours } = await service
    .from('video_courses')
    .select('id, title')
    .eq('id', coursId)
    .eq('teacher_id', teacherId)
    .maybeSingle()
  if (!cours) return c.json({ error: 'Cours introuvable.' }, 404)

  const { count } = await service
    .from('course_purchases')
    .select('id', { count: 'exact', head: true })
    .eq('course_id', coursId)

  const achats = Number(count ?? 0)
  if (achats > 0) {
    return c.json(
      {
        error:
          `Ce cours a été acheté ${achats} fois. Le supprimer reprendrait `
          + 'à ces familles ce qu’elles ont payé. Masquez-le : il quitte '
          + 'le catalogue, et reste visible pour elles.',
        purchases: achats,
        suggestion: 'HIDDEN',
      },
      409,
    )
  }

  /*
   * Les chapitres et les elements partent avec le cours.
   *
   * `course_chapters` est en `on delete cascade` depuis la migration 0006 ;
   * on supprime donc le cours seul et la base fait le reste. Supprimer les
   * enfants a la main risquerait de laisser un cours sans sommaire si
   * l'appel echouait entre les deux.
   */
  const { error } = await service
    .from('video_courses')
    .delete()
    .eq('id', coursId)
    .eq('teacher_id', teacherId)

  if (error) {
    console.error('[cours] suppression impossible', error)
    return c.json({ error: 'La suppression n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  return c.json({ deleted: coursId, title: cours.title as string })
})

app.patch('/courses/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé au professeur.' }, 403)

  const corps = z
    .object({
      status: z.enum(['PUBLISHED', 'HIDDEN', 'DRAFT']).optional(),
      price: z
        .number()
        .int()
        .min(PRIX_COURS_VIDEO.minGnf)
        .max(PRIX_COURS_VIDEO.maxGnf)
        .optional(),
      // Le titre et la description se corrigent : une faute de frappe dans
      // un titre reste a l'ecran de tous ceux qui parcourent le catalogue,
      // et obliger a refaire le cours pour la corriger serait absurde.
      title: z.string().trim().min(3).max(120).optional(),
      description: z.string().trim().max(2000).optional(),
    })
    .safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const service = asService()
  const coursId = c.req.param('id')

  const { data: cours } = await service
    .from('video_courses')
    .select('id')
    .eq('id', coursId)
    .eq('teacher_id', teacherId)
    .maybeSingle()
  if (!cours) return c.json({ error: 'Cours introuvable.' }, 404)

  if (corps.data.status === 'PUBLISHED') {
    /*
     * Mettre en vente, seulement une fois l'identité vérifiée (19/12).
     *
     * Le site promet aux familles des professeurs dont l'identité est
     * contrôlée ; un cours vendu par un compte non vérifié démentirait cette
     * promesse au moment même où quelqu'un paie. Le reste — préparer le cours,
     * déposer ses vidéos — reste ouvert pendant la vérification.
     */
    const { data: prof } = await service
      .from('teachers')
      .select('identity_status')
      .eq('id', teacherId)
      .maybeSingle()
    if (prof?.identity_status !== 'VERIFIED') {
      return c.json(
        {
          error:
            'Votre cours pourra être mis en vente une fois votre identité '
            + 'vérifiée. Déposez votre pièce d’identité dans votre dossier.',
        },
        403,
      )
    }

    const { data: chapitres } = await service
      .from('course_chapters')
      .select('id')
      .eq('course_id', coursId)
    const ids = (chapitres ?? []).map((chapitre) => chapitre.id as string)
    const { count } = ids.length
      ? await service
          .from('course_items')
          .select('id', { count: 'exact', head: true })
          .in('chapter_id', ids)
          .eq('provider_status', 'READY')
      : { count: 0 }

    if (!count) {
      return c.json(
        {
          error:
            'Aucune vidéo prête. Déposez au moins une vidéo et attendez la '
            + 'fin de sa préparation avant de publier.',
        },
        409,
      )
    }
  }

  const modification: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  }
  /*
   * « Publier » soumet le cours à l'équipe (25/12, 0114) : il passe EN_REVUE,
   * et c'est l'équipe qui le publie après l'avoir regardé.
   */
  if (corps.data.status) modification.status = corps.data.status === 'PUBLISHED' ? 'EN_REVUE' : corps.data.status
  if (corps.data.status === 'PUBLISHED') modification.revue_motif = null
  if (corps.data.price !== undefined) modification.price = corps.data.price

  const { data, error } = await service
    .from('video_courses')
    .update(modification)
    .eq('id', coursId)
    .select('id, status, price')
    .single()

  if (error) {
    console.error('[cours] mise a jour impossible', error)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  return c.json({ id: data.id, status: data.status, price: data.price })
})

/**
 * La preuve de presence d'une seance, pour la famille.
 *
 * --- Ce que cette route sert -------------------------------------------
 *
 * « Votre enfant etait la. Vous le voyez. » C'est la promesse faite au
 * parent, et la seule chose qu'il vient chercher apres une seance. Les
 * minutes partaient deja avec `/live/my-sessions` ; ce qui manquait, ce sont
 * les trois faits que la charte demande autour d'elles : l'heure d'arrivee,
 * les points de controle auxquels l'eleve a repondu, et ce qui a ete
 * travaille.
 *
 * --- Qui peut la lire ---------------------------------------------------
 *
 * La famille qui detient la place, et le professeur du cours. Personne
 * d'autre : « les minutes de presence d'un eleve ne s'affichent qu'a son
 * parent et a son professeur ».
 *
 * Lue sous la cle de service, et restreinte **a la main** : la presence est
 * ecrite par les webhooks LiveKit, donc sous une identite qui n'est celle de
 * personne, et les politiques de `session_attendance` ne sauraient pas
 * decider ici. Le controle ci-dessous est donc le seul qui existe — c'est
 * pourquoi il est le premier du corps, avant toute lecture.
 */
app.get('/live/sessions/:id/presence', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const sessionId = c.req.param('id')
  const service = asService()

  // --- Qui demande ? -----------------------------------------------------
  const { data: parent } = await service
    .from('students')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()
  const teacherId = await teacherIdOf(userId)

  const { data: seance } = await service
    .from('live_sessions')
    .select(
      'id, starts_at, duration_minutes, status, recording_status, '
        + 'recording_video_id, '
        + 'live_courses!inner ( id, title, teacher_id, subjects ( name ), '
        + 'levels ( name ) )',
    )
    .eq('id', sessionId)
    .maybeSingle()

  if (!seance) return c.json({ error: 'Séance introuvable.' }, 404)

  // La jointure `!inner` imbriquee depasse l'inference de supabase-js, qui
  // rend alors un type d'erreur. Meme transtypage que partout ailleurs.
  const lue = seance as unknown as Record<string, unknown>
  const lie = lue.live_courses
  const cours = (Array.isArray(lie) ? lie[0] : lie) as Record<
    string,
    unknown
  > | null

  // --- La place de cette famille sur cette seance -----------------------
  //
  // Une seule, celle qui est confirmee : une place annulee n'a pas de
  // presence a montrer, et une place en attente non plus.
  const { data: place } = parent
    ? await service
        .from('session_enrolments')
        .select('id, students ( profiles ( first_name ) )')
        .eq('session_id', sessionId)
        .eq('student_id', parent.id)
        .eq('status', 'CONFIRMED')
        .maybeSingle()
    : { data: null }

  const estLeProfesseur = Boolean(teacherId) && cours?.teacher_id === teacherId
  if (!place && !estLeProfesseur) {
    // Indistinguable d'une seance inexistante, volontairement : dire « vous
    // n'avez pas de place sur cette seance » confirmerait qu'elle existe et
    // qui la suit.
    return c.json({ error: 'Séance introuvable.' }, 404)
  }

  // --- La presence --------------------------------------------------------
  //
  // Une ligne par entree en salle : un enfant qui perd le reseau et revient
  // en a deux. On additionne les minutes et on garde la **premiere** entree,
  // qui est l'heure d'arrivee.
  const { data: presences } = place
    ? await service
        .from('attendance_detail')
        .select('joined_at, minutes')
        .eq('enrolment_id', place.id)
        .order('joined_at', { ascending: true })
    : { data: [] }

  const lignes = presences ?? []
  const minutes = Math.min(
    lignes.reduce((total, l) => total + Number(l.minutes ?? 0), 0),
    Number(lue.duration_minutes ?? 90),
  )
  const arrivee = lignes.length > 0 ? String(lignes[0].joined_at) : null

  // --- Les points de controle --------------------------------------------
  const { data: controles } = await service
    .from('session_checkpoints')
    .select('id')
    .eq('session_id', sessionId)

  const idsControles = (controles ?? []).map((cp) => cp.id as string)
  const { count: repondus } = place && idsControles.length > 0
    ? await service
        .from('checkpoint_answers')
        .select('checkpoint_id', { count: 'exact', head: true })
        .eq('enrolment_id', place.id)
        .in('checkpoint_id', idsControles)
    : { count: 0 }

  const eleve = place ? prenomDeLEleve(place.students) : null
  const matiere = cours?.subjects as { name?: string } | null
  const niveau = cours?.levels as { name?: string } | null

  return c.json({
    sessionId,
    startsAt: lue.starts_at,
    durationMinutes: lue.duration_minutes,
    // Le prenom, et rien d'autre : la phrase se lit « Aissatou a suivi 52
    // minutes sur 60 », pas « l'eleve de la place 7 ».
    studentName: eleve,
    minutesAttended: minutes,
    /*
     * L'heure d'arrivee, et jamais un retard calcule.
     *
     * « Ne jamais faire de reproche. Un retard se dit avec l'heure
     * d'arrivee. » Le serveur rend donc l'heure ; c'est l'ecran qui decide
     * s'il la montre, et il ne la commente pas.
     */
    joinedAt: arrivee,
    checkpointsAnswered: repondus ?? 0,
    checkpointsTotal: idsControles.length,
    // Ce qui a ete travaille : le titre du cours, qui est ce que le
    // professeur a nomme en le publiant.
    title: cours?.title ?? null,
    subject: matiere?.name ?? null,
    level: niveau?.name ?? null,
    /*
     * L'etat de l'enregistrement, pas son identifiant : il n'est pas lisible
     * sans signature, et le donner inviterait a le faire fuir.
     *
     * C'est lui qui porte la phrase de rattrapage — « les minutes manquantes
     * sont sur l'enregistrement » — et la charte en fait une regle : une
     * absence se dit avec le moyen de rattraper.
     */
    replay: lue.recording_video_id
      ? ((lue.recording_status as string | null) ?? 'TRANSFERRING')
      : null,
  })
})

/**
 * L'application elle-meme, sans adaptateur.
 *
 * Exportee pour que Cloudflare Workers la serve directement
 * (`worker.ts`) : Hono tourne nativement sur les deux plateformes, et un
 * second exemplaire du code de routage aurait diverge du premier.
 */
/* ===========================================================================
 * L'espace d'exploitation
 * ===========================================================================
 *
 * --- Ce qui n'existait pas ------------------------------------------------
 *
 * Deux files se remplissaient sans que personne puisse y repondre : les
 * demandes de retrait des professeurs, et les echanges de la boutique. On y
 * repondait dans l'editeur SQL de Supabase — a la main, sans trace, avec la
 * cle de service ouverte dans un onglet.
 *
 * Ce sont les deux operations qui font tourner l'entreprise. Payer les
 * professeurs, c'est l'offre entiere ; livrer les lots, c'est la boucle de
 * retour entiere.
 *
 * --- Qui a le droit -------------------------------------------------------
 *
 * Un compte dont `profiles.role` vaut `ADMIN`, verifie **a chaque appel** et
 * sous la cle de service. Pas de RLS ici : ces routes lisent la file de tous
 * les professeurs, ce qu'aucune politique de ligne ne doit ouvrir a un compte
 * de navigateur.
 *
 * `ADMIN` est hors de portee d'un client : le schema d'inscription n'accepte
 * que `TEACHER | INSTITUTION | PARENT | STUDENT`, et `/account` refuse de
 * changer le role d'un compte deja cree. La valeur ne se pose donc qu'avec la
 * cle de service ou dans l'editeur SQL.
 *
 * --- Ce qui est journalise ------------------------------------------------
 *
 * Tout. Le middleware d'audit couvre deja toute mutation ; `isAuditable`
 * ajoute les lectures de `/operations`, parce que lire qui attend combien
 * d'argent est une donnee personnelle.
 */

/* ===========================================================================
 * La supervision (23/10)
 * ===========================================================================
 *
 * « Les totaux par categorie — eleves, professeurs, etablissements — et les
 * liens vers les groupes et les videos. »
 *
 * --- Nombres ET listes, et ce que cela coute ------------------------------
 *
 * La question a ete posee : des nombres, ou des listes ? Les listes ont ete
 * choisies, parce qu'un signalement ne se traite pas avec un total — il faut
 * pouvoir retrouver la personne dont on parle.
 *
 * Ce choix ouvre des donnees personnelles d'enfants a un ecran de plus. Il
 * est donc tenu par trois choses, et pas par une :
 *
 *   1. `ADMIN` verifie a chaque appel, sous la cle de service. Le role est
 *      hors de portee d'un client : il ne se pose qu'en SQL.
 *   2. La lecture d'une liste NOMINATIVE est journalisee — qui, quand,
 *      laquelle. Les totaux ne le sont pas : compter n'est pas consulter.
 *   3. Les listes sont bornees et paginees. Une route qui rend tout d'un
 *      coup est une route qui s'exporte d'un coup.
 */

/** Ce qu'on compte, et d'ou. */
const CATEGORIES = {
  eleves: { table: 'students', libelle: 'Élèves' },
  professeurs: { table: 'teachers', libelle: 'Professeurs' },
  etablissements: { table: 'institutions', libelle: 'Établissements' },
  groupes: { table: 'chat_groups', libelle: 'Groupes' },
  cours: { table: 'video_courses', libelle: 'Cours vidéo' },
  directs: { table: 'live_sessions', libelle: 'Séances en direct' },
} as const

/**
 * Les totaux par categorie.
 *
 * Compter n'est pas consulter : cette route n'est pas journalisee, et c'est
 * delibere. Un ecran de supervision se rafraichit, et une trace d'audit qui
 * se remplit a chaque coup d'oeil noie celles qui comptent.
 */
app.get('/supervision/totaux', async (c) => {
  const admin = await operateurOf(c.get('userId'))
  if (!admin) return c.json({ error: 'Réservé à l’administration.' }, 403)

  const service = asService()
  const totaux: Record<string, { libelle: string; total: number }> = {}

  for (const [clef, def] of Object.entries(CATEGORIES)) {
    const { count, error } = await service
      .from(def.table)
      .select('*', { count: 'exact', head: true })
    if (error) {
      console.error('[supervision] comptage impossible', def.table, error)
      // Un total manquant est dit, pas remplace par zero : « 0 eleve »
      // ressemble a une plateforme vide, et c'est la pire des reponses.
      totaux[clef] = { libelle: def.libelle, total: -1 }
      continue
    }
    totaux[clef] = { libelle: def.libelle, total: count ?? 0 }
  }

  return c.json({ totaux })
})

/** Les listes qu'on peut ouvrir, et les colonnes qu'elles rendent. */
const LISTES = {
  eleves: {
    table: 'students',
    colonnes: 'id, level_id, school_name, city, created_at',
    tri: 'created_at',
  },
  professeurs: {
    table: 'teachers',
    colonnes:
      'id, headline, city, created_at, '
      + 'profiles!teachers_user_id_fkey ( first_name, last_name, phone )',
    tri: 'created_at',
  },
  etablissements: {
    table: 'institutions',
    colonnes: 'id, name, type, city, verified, created_at',
    tri: 'created_at',
  },
  groupes: {
    table: 'chat_groups',
    colonnes: 'id, kind, name, last_at',
    tri: 'created_at',
  },
  cours: {
    table: 'video_courses',
    colonnes: 'id, title, price, status, purchase_count, created_at',
    tri: 'created_at',
  },
} as const

/** Dix par page, comme le catalogue. Au-dela, une liste s'exporte. */
const PAR_PAGE = 10

/**
 * Chercher un compte, par numero ou par nom.
 *
 * --- Pourquoi cette route existe ---------------------------------------
 *
 * Les listes de `/supervision/:liste` sont chronologiques et paginees a
 * dix. Retrouver quelqu'un dont on parle au telephone y est impossible
 * passe dix inscriptions : on tourne les pages.
 *
 * --- Ce qu'elle rend, et ce qu'elle ne rend pas ------------------------
 *
 * Le minimum pour reconnaitre une personne et ouvrir sa fiche. Pas son
 * adresse, pas ses achats, pas ses messages : une recherche se fait les
 * yeux sur l'ecran, souvent a cote de quelqu'un, et chaque colonne de plus
 * est une donnee montree a qui regarde par-dessus l'epaule.
 *
 * Deux caracteres au minimum. Une recherche a une lettre rend la moitie de
 * la base, ce qui n'est pas une recherche mais un export.
 */
app.get('/supervision/comptes', async (c) => {
  if (!(await operateurOf(c.get('userId')))) {
    return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  }

  const q = (c.req.query('q') ?? '').trim()
  if (q.length < 2) {
    return c.json({ error: 'Cherchez au moins deux caractères.' }, 400)
  }

  /*
   * Un numero se cherche sur les chiffres seuls.
   *
   * On tape « 620 12 12 12 » ou « +224620121212 » selon ce qu'on a sous les
   * yeux ; la colonne, elle, porte neuf chiffres. Sans ce nettoyage, la
   * recherche la plus frequente — un numero lu a voix haute — ne rendrait
   * rien, et on conclurait que le compte n'existe pas.
   */
  const chiffres = q.replace(/\D/g, '')

  /*
   * Le texte cherche entre dans un filtre PostgREST, qui a sa grammaire.
   *
   * `.or()` recoit une liste de conditions separees par des virgules, et
   * `%` y est le joker. Interpoler `q` brut laissait donc un administrateur
   * ajouter une condition avec une virgule, ou tout ramener avec `%%`. Son
   * role lui donne deja la lecture de `profiles`, donc la portee s'arretait
   * a elargir sa propre recherche -- mais un filtre construit par
   * concatenation est une classe entiere, et elle se ferme ici.
   */
  const texte = q.replace(/[,()%.\\]/g, ' ').trim()
  if (texte.length < 2 && chiffres.length < 3) {
    return c.json({ error: 'Cherchez au moins deux caractères.' }, 400)
  }

  const motifs =
    texte.length >= 2
      ? [`first_name.ilike.%${texte}%`, `last_name.ilike.%${texte}%`]
      : []
  if (chiffres.length >= 3) motifs.push(`phone.ilike.%${chiffres}%`)

  const { data, error } = await asService()
    .from('profiles')
    .select('id, first_name, last_name, phone, role, suspended, created_at')
    .or(motifs.join(','))
    .order('created_at', { ascending: false })
    .limit(20)

  if (error) {
    console.error('[supervision] recherche impossible', error.message)
    return c.json({ error: 'La recherche n’a pas abouti. Réessayez dans un instant.' }, 500)
  }

  /*
   * `supabase-js` ne sait pas typer le retour d'un `.or()` : il rend une
   * union avec son type d'erreur, et chaque colonne devient inconnue. Le
   * cast passe par `unknown` parce que les deux types ne se recouvrent pas
   * — c'est la meme manoeuvre que pour les selections `!inner`.
   */
  const lignes = (data ?? []) as unknown as Array<{
    id: string
    first_name: string | null
    last_name: string | null
    phone: string | null
    role: string
    suspended: boolean | null
    created_at: string
  }>

  return c.json({
    comptes: lignes.map((l) => ({
      id: l.id,
      nom: [l.first_name, l.last_name].filter(Boolean).join(' '),
      phone: l.phone,
      role: l.role,
      suspendu: l.suspended === true,
      creeLe: l.created_at,
    })),
  })
})

/**
 * La fiche d'un compte : ce qui est eparpille, reuni.
 *
 * --- Pourquoi une fiche, et pas cinq listes ----------------------------
 *
 * Un compte peut etre eleve ET professeur. Les listes separees ne le
 * montrent pas : on cherche la personne dans l'une, on ne la trouve pas, et
 * on conclut qu'elle n'existe pas — alors qu'elle est dans l'autre.
 */
app.get('/supervision/comptes/:id', async (c) => {
  if (!(await operateurOf(c.get('userId')))) {
    return c.json({ error: 'Réservé à l’exploitation.' }, 403)
  }

  const service = asService()
  const id = c.req.param('id')

  const { data: brut } = await service
    .from('profiles')
    .select(
      'id, first_name, last_name, phone, role, suspended, plan, '
        + 'plan_renews_at, created_at',
    )
    .eq('id', id)
    .maybeSingle()

  if (!brut) return c.json({ error: 'Compte introuvable.' }, 404)

  // Meme manoeuvre que la recherche : la selection en chaine concatenee
  // echappe a l'inference de `supabase-js`.
  const profil = brut as unknown as {
    id: string
    first_name: string | null
    last_name: string | null
    phone: string | null
    role: string
    suspended: boolean | null
    plan: string | null
    plan_renews_at: string | null
    created_at: string
  }

  // Les deux fiches, et non l'une ou l'autre : c'est tout l'interet.
  const [{ data: eleve }, { data: prof }, { data: ecoles }, attaches] = await Promise.all([
    service.from('students').select('id, level_id, school_name, city')
      .eq('user_id', id).maybeSingle(),
    service.from('teachers').select('id, headline, city')
      .eq('user_id', id).maybeSingle(),
    service.from('institutions').select('id, name, type, city, verification_status')
      .eq('owner_id', id).limit(1),
    attachesDuCompte(id),
  ])
  const ecole = (ecoles ?? [])[0] ?? null

  // Ce qu'il a paye, et ce a quoi il s'est inscrit. Des COMPTES, pas des
  // listes : l'operateur a besoin de savoir « est-ce que ce compte a de
  // l'argent dessus » avant de decider quoi que ce soit.
  let achats = 0
  let places = 0
  if (eleve?.id) {
    const [{ count: a }, { count: p }] = await Promise.all([
      service.from('course_purchases').select('id', { count: 'exact', head: true })
        .eq('student_id', eleve.id as string).eq('status', 'PAID'),
      service.from('session_enrolments').select('id', { count: 'exact', head: true })
        .eq('student_id', eleve.id as string).eq('status', 'CONFIRMED'),
    ])
    achats = a ?? 0
    places = p ?? 0
  }

  return c.json({
    id: profil.id,
    nom: [profil.first_name, profil.last_name].filter(Boolean).join(' '),
    // Séparés, pour le formulaire de modification (23/12).
    prenom: profil.first_name ?? '',
    nomDeFamille: profil.last_name ?? '',
    etablissement: ecole
      ? {
          id: ecole.id as string,
          nom: ecole.name as string,
          type: ecole.type as string,
          ville: (ecole.city as string | null) ?? null,
          etat: String(ecole.verification_status ?? 'PENDING'),
        }
      : null,
    // Un compte qui porte de l'argent se suspend, il ne se supprime pas. Nul :
    // les paiements n'ont pas pu être lus, et rien ne se supprime dans le doute.
    porteDeLArgent: attaches ? porteDeLArgent(attaches) : null,
    phone: profil.phone,
    role: profil.role,
    suspendu: profil.suspended === true,
    formule: profil.plan ?? 'FREE',
    formuleFinitLe: profil.plan_renews_at ?? null,
    creeLe: profil.created_at,
    eleve: eleve
      ? { id: eleve.id, niveau: eleve.level_id, ecole: eleve.school_name, ville: eleve.city }
      : null,
    professeur: prof
      ? { id: prof.id, titre: prof.headline, ville: prof.city }
      : null,
    achatsPayes: achats,
    placesConfirmees: places,
  })
})

const suspensionSchema = z.object({
  suspendu: z.boolean(),
  /**
   * Le motif, obligatoire pour suspendre.
   *
   * Une suspension sans raison ecrite est une suspension que personne ne
   * sait lever : six mois plus tard, on retrouve un compte ferme et plus
   * personne ne se rappelle pourquoi. Il part dans le journal d'audit.
   */
  motif: z.string().trim().max(500).optional(),
})

/**
 * Suspendre ou reactiver un compte.
 *
 * --- Pourquoi la cle de service, et pas le jeton de l'operateur --------
 *
 * `profiles_guard()` refuse tout changement de `role` ou de `suspended` qui
 * ne vient pas de `service_role` — meme a un ADMIN, meme depuis l'editeur
 * SQL. C'est voulu : un GRANT reintroduit par erreur ne suffirait pas a
 * rouvrir la breche. La porte est ici, derriere la verification du role.
 */
app.patch('/supervision/comptes/:id', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)

  const parsed = suspensionSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) return c.json({ error: 'Demande incomplète.' }, 400)
  const { suspendu, motif } = parsed.data

  if (suspendu && !(motif ?? '').trim()) {
    return c.json({ error: 'Dites pourquoi : une suspension sans motif ne se lève pas.' }, 400)
  }

  const id = c.req.param('id')

  /*
   * On ne se suspend pas soi-meme.
   *
   * Ce n'est pas un cas theorique : la ligne d'a cote dans une liste. Et
   * l'operateur perdrait l'acces a l'ecran qui permet de lever la
   * suspension — le compte serait clos pour de bon.
   */
  if (id === operateur) {
    return c.json({ error: 'Un compte ne se suspend pas lui-même.' }, 409)
  }

  const service = asService()
  const { data: avant } = await service
    .from('profiles')
    .select('id, role, suspended')
    .eq('id', id)
    .maybeSingle()

  if (!avant) return c.json({ error: 'Compte introuvable.' }, 404)
  if (avant.role === 'ADMIN') {
    return c.json({ error: 'Un compte d’exploitation ne se suspend pas ici.' }, 409)
  }

  const { error } = await service
    .from('profiles')
    .update({ suspended: suspendu, updated_at: new Date().toISOString() })
    .eq('id', id)

  if (error) {
    console.error('[supervision] suspension impossible', error.message)
    return c.json({ error: 'La modification n’a pas pu être enregistrée.' }, 500)
  }

  /*
   * Bloquer, vraiment (25/12). `suspended` ne fermait que ce que la base
   * filtre : un compte suspendu se connectait encore, et appelait les routes
   * du serveur. Le compte d'authentification est maintenant banni (cent ans),
   * et débanni à la levée. Un échec ici est noté ; la suspension reste posée.
   */
  const { error: ban } = await service.auth.admin.updateUserById(id, { ban_duration: suspendu ? '876000h' : 'none' })
  if (ban) console.error('[supervision] blocage de la connexion impossible', ban.message)

  // L'intergiciel d'audit enregistre l'appel, l'appelant et la charge utile
  // — donc le motif avec. Un second enregistrement ferait deux lignes.
  return c.json({ id, suspendu, connexionBloquee: suspendu && !ban })
})

const motifProvisoireSchema = z.object({
  motif: z.string().trim().min(10).max(500),
})

/**
 * Remettre un mot de passe provisoire, au telephone.
 *
 * Pour qui n'a pas d'adresse de secours : la personne appelle, l'operateur
 * verifie son identite, et lui dicte un mot de passe qu'elle changera.
 *
 * **Ce geste ouvre le compte de quelqu'un.** Il est donc tenu par quatre
 * choses : le role d'exploitation verifie a chaque appel ; un motif d'au
 * moins dix caracteres — ce qui a ete verifie — qui part au journal avec le
 * nom de l'operateur ; jamais sur un compte d'exploitation, le sien compris ;
 * et l'adresse de secours prevenue s'il y en a une.
 *
 * Le mot de passe est rendu UNE fois, dans la reponse. Le journal garde la
 * demande, jamais la reponse.
 */
app.post('/supervision/comptes/:id/mot-de-passe', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)

  const corps = motifProvisoireSchema.safeParse(
    await c.req.json().catch(() => ({})),
  )
  if (!corps.success) {
    return c.json(
      { error: 'Écrivez comment vous avez vérifié l’identité de la personne.' },
      400,
    )
  }

  const id = c.req.param('id')
  const service = asService()
  const { data: compte } = await service
    .from('profiles')
    .select('id, role, suspended')
    .eq('id', id)
    .maybeSingle()

  if (!compte) return c.json({ error: 'Compte introuvable.' }, 404)
  if (compte.role === 'ADMIN') {
    return c.json(
      { error: 'Un compte d’exploitation ne se réinitialise pas ici.' },
      409,
    )
  }
  if (compte.suspended) {
    return c.json({ error: 'Ce compte est suspendu. Réactivez-le d’abord.' }, 409)
  }

  const motDePasse = motDePasseProvisoire()
  const { error } = await service.auth.admin.updateUserById(id, {
    password: motDePasse,
  })
  if (error) {
    console.error('[supervision] mot de passe non pose', error.message)
    return c.json({ error: 'Le mot de passe n’a pas pu être posé.' }, 503)
  }

  const secours = await etatDuSecours(id)
  if (secours && secours.adresse !== '') {
    await envoyerCourriel({
      a: secours.adresse,
      ...gabaritSecoursChange({ prenom: secours.prenom || 'bonjour', provisoire: true }),
    })
  }

  return c.json({ motDePasse })
})

/* ---------------------------------------------------------------------------
 * Créer, modifier et supprimer un compte (23/12). Les règles : `_lib/comptes.ts`.
 * ------------------------------------------------------------------------- */

/**
 * Ce qu'un compte porte comme argent. Nul quand une lecture a échoué : dans le
 * doute, rien ne se supprime.
 */
async function attachesDuCompte(userId: string): Promise<Attaches | null> {
  const service = asService()
  const [eleves, profs, ecoles] = await Promise.all([
    service.from('students').select('id').eq('user_id', userId).limit(20),
    service.from('teachers').select('id').eq('user_id', userId).limit(20),
    service.from('institutions').select('id').eq('owner_id', userId).limit(20),
  ])
  if (eleves.error || profs.error || ecoles.error) {
    console.error('[comptes] fiches illisibles', eleves.error?.message ?? profs.error?.message ?? ecoles.error?.message)
    return null
  }
  const attaches: Attaches = { ...SANS_ATTACHES }

  const idsEleves = (eleves.data ?? []).map((ligne) => ligne.id as string)
  if (idsEleves.length > 0) {
    const [achats, places] = await Promise.all([
      service.from('course_purchases').select('id', { count: 'exact', head: true })
        .in('student_id', idsEleves).eq('status', 'PAID'),
      service.from('session_enrolments').select('id', { count: 'exact', head: true })
        .in('student_id', idsEleves).eq('status', 'CONFIRMED'),
    ])
    if (achats.error || places.error) {
      console.error('[comptes] achats illisibles', achats.error?.message ?? places.error?.message)
      return null
    }
    attaches.achatsPayes = achats.count ?? 0
    attaches.placesConfirmees = places.count ?? 0
  }

  for (const prof of profs.data ?? []) {
    // Le même calcul que la page des revenus : ce qui est gagné, retiré ou demandé.
    const { data, error } = await service.rpc('revenus_enseignant', { prof: prof.id as string })
    if (error) {
      console.error('[comptes] revenus illisibles', error.message)
      return null
    }
    const ligne = (Array.isArray(data) ? data[0] : data) as Record<string, number> | null
    attaches.revenusGnf +=
      Number(ligne?.direct_gnf ?? 0)
      + Number(ligne?.videos_gnf ?? 0)
      + Number(ligne?.contrats_gnf ?? 0)
      + Number(ligne?.retire_gnf ?? 0)
      + Number(ligne?.en_cours_gnf ?? 0)
    attaches.ventes += Number(ligne?.places ?? 0) + Number(ligne?.achats ?? 0)
  }

  const idsEcoles = (ecoles.data ?? []).map((ligne) => ligne.id as string)
  if (idsEcoles.length > 0) {
    const factures = await service
      .from('institution_invoices')
      .select('id', { count: 'exact', head: true })
      .in('institution_id', idsEcoles)
    if (factures.error) {
      console.error('[comptes] factures illisibles', factures.error.message)
      return null
    }
    attaches.factures = factures.count ?? 0
  }
  return attaches
}

const nouveauCompteSchema = z.object({
  role: z.string().max(20),
  prenom: z.string().max(200),
  nom: z.string().max(200),
  numero: z.string().max(40),
  ville: z.string().max(200).optional(),
  etablissement: z.string().max(200).optional(),
  type: z.string().max(40).optional(),
})

/**
 * Créer un compte : un élève, un professeur ou un établissement.
 *
 * Le même compte qu'à l'inscription : l'identité du NUMÉRO pour la connexion,
 * le profil, puis la fiche du rôle. Le mot de passe est provisoire, et rendu
 * UNE fois, dans la réponse : l'opérateur le dicte, la personne le change.
 *
 * Trois écritures, sans transaction possible entre l'authentification et la
 * base : si le profil ou la fiche échoue, l'identité créée est retirée. Sans
 * cela, le numéro resterait pris par un compte inutilisable.
 */
app.post('/supervision/comptes', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)

  const corps = nouveauCompteSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)
  const { role } = corps.data
  if (!estUnRoleCreable(role)) {
    return c.json({ error: 'Choisissez un élève, un professeur ou un établissement.' }, 400)
  }
  const prenom = nomPropre(corps.data.prenom)
  const nom = nomPropre(corps.data.nom)
  if (!prenom || !nom) return c.json({ error: 'Écrivez le prénom et le nom.' }, 400)
  const numero = numeroNational(corps.data.numero)
  if (!numeroRecevable(numero)) {
    return c.json({ error: 'Le numéro doit compter neuf chiffres.' }, 400)
  }
  const ville = nomPropre(corps.data.ville ?? '')
  const nomDeLEcole = role === 'INSTITUTION' ? nomPropre(corps.data.etablissement ?? '', 120) : null
  if (role === 'INSTITUTION' && !nomDeLEcole) {
    return c.json({ error: 'Écrivez le nom de l’établissement.' }, 400)
  }

  const service = asService()
  const { data: existant } = await service
    .from('profiles')
    .select('id')
    .eq('phone', numero)
    .maybeSingle()
  if (existant) {
    return c.json({ error: 'Ce numéro a déjà un compte.', motif: 'numero-deja-pris' }, 409)
  }

  const motDePasse = motDePasseProvisoire()
  const { data: compte, error: erreurCompte } = await service.auth.admin.createUser({
    // Toujours l'identité du numéro : la connexion ne connaît que lui.
    email: adresseDuCompte(numero),
    password: motDePasse,
    email_confirm: true,
    user_metadata: { first_name: prenom, last_name: nom },
  })
  if (erreurCompte || !compte?.user) {
    console.error('[comptes] identite non creee', erreurCompte?.message)
    const pris = /already|exists/i.test(erreurCompte?.message ?? '')
    return c.json(
      {
        error: pris
          ? 'Ce numéro a déjà un identifiant de connexion.'
          : 'Le compte n’a pas pu être créé. Réessayez dans un instant.',
      },
      pris ? 409 : 503,
    )
  }
  const id = compte.user.id

  const fiche = async (): Promise<string | null> => {
    const { error: erreurProfil } = await service.from('profiles').insert({
      id,
      role,
      phone: numero,
      first_name: prenom,
      last_name: nom,
      city: ville,
    })
    if (erreurProfil) return erreurProfil.message
    if (role === 'TEACHER') {
      const { error } = await service.from('teachers').insert({ user_id: id, city: ville })
      return error?.message ?? null
    }
    if (role === 'STUDENT') {
      const { error } = await service.from('students').insert({ user_id: id, city: ville })
      return error?.message ?? null
    }
    const { error } = await service.from('institutions').insert({
      owner_id: id,
      name: nomDeLEcole,
      type: typeDEtablissement(corps.data.type),
      city: ville ?? '',
      manager_name: `${prenom} ${nom}`,
    })
    return error?.message ?? null
  }

  const echec = await fiche()
  if (echec) {
    console.error('[comptes] fiche non creee, identite retiree', echec)
    // Le profil part avec l'identité (cascade) ; le numéro redevient libre.
    const { error: erreurRetrait } = await service.auth.admin.deleteUser(id)
    if (erreurRetrait) console.error('[comptes] identite non retiree', erreurRetrait.message)
    return c.json({ error: 'Le compte n’a pas pu être créé. Réessayez dans un instant.' }, 503)
  }

  // Le journal garde la demande, jamais cette réponse.
  return c.json({ id, role, identifiant: numero, motDePasse })
})

const modificationDeCompteSchema = z.object({
  prenom: z.string().max(200),
  nom: z.string().max(200),
  numero: z.string().max(40),
  motif: z.string().max(600).optional(),
})

/**
 * Modifier un compte : le prénom, le nom, le numéro.
 *
 * Le numéro est l'identifiant de connexion. Le changer change donc aussi
 * l'identité côté authentification, et c'est pourquoi la modification se
 * motive : le motif part au journal avec le nom de l'opérateur.
 *
 * L'identité d'abord, le profil ensuite. Si le profil échoue, l'identité
 * retrouve son ancien numéro : sinon la personne se connecterait avec un
 * numéro que sa fiche ne porte pas.
 */
app.put('/supervision/comptes/:id', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)

  const corps = modificationDeCompteSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)
  const prenom = nomPropre(corps.data.prenom)
  const nom = nomPropre(corps.data.nom)
  if (!prenom || !nom) return c.json({ error: 'Écrivez le prénom et le nom.' }, 400)
  const numero = numeroNational(corps.data.numero)
  if (!numeroRecevable(numero)) {
    return c.json({ error: 'Le numéro doit compter neuf chiffres.' }, 400)
  }
  if (!motifDeCompteRecevable(corps.data.motif)) {
    return c.json(
      { error: `Écrivez pourquoi ce compte est modifié, en ${MOTIF_DE_COMPTE_MIN} caractères au moins.` },
      400,
    )
  }

  const id = c.req.param('id')
  const service = asService()
  const { data: avant } = await service
    .from('profiles')
    .select('id, role, phone')
    .eq('id', id)
    .maybeSingle()
  if (!avant) return c.json({ error: 'Compte introuvable.' }, 404)
  const refus = refusDeModification(String(avant.role))
  if (refus) return c.json({ error: refus.message }, refus.code)

  const ancien = String(avant.phone ?? '')
  const numeroChange = numero !== ancien
  if (numeroChange) {
    const { data: pris } = await service
      .from('profiles')
      .select('id')
      .eq('phone', numero)
      .neq('id', id)
      .maybeSingle()
    if (pris) return c.json({ error: 'Ce numéro a déjà un compte.', motif: 'numero-deja-pris' }, 409)

    const { error: erreurIdentite } = await service.auth.admin.updateUserById(id, {
      email: adresseDuCompte(numero),
      email_confirm: true,
    })
    if (erreurIdentite) {
      console.error('[comptes] numero non change', erreurIdentite.message)
      return c.json({ error: 'Le numéro n’a pas pu être changé. Réessayez dans un instant.' }, 503)
    }
  }

  const { error } = await service
    .from('profiles')
    .update({ first_name: prenom, last_name: nom, phone: numero, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) {
    console.error('[comptes] profil non modifie', error.message)
    if (numeroChange && numeroRecevable(ancien)) {
      const { error: erreurRetour } = await service.auth.admin.updateUserById(id, {
        email: adresseDuCompte(ancien),
        email_confirm: true,
      })
      if (erreurRetour) console.error('[comptes] ancien numero non remis', erreurRetour.message)
    }
    return c.json({ error: 'La modification n’a pas pu être enregistrée.' }, 503)
  }

  return c.json({ id, nom: `${prenom} ${nom}`, prenom, nomDeFamille: nom, phone: numero, numeroChange })
})

const suppressionDeCompteSchema = z.object({
  confirmation: z.string().max(40),
  motif: z.string().max(600).optional(),
})

/**
 * Supprimer un compte, pour de bon.
 *
 * Tout suit le compte dans la base : c'est pourquoi un compte qui porte de
 * l'argent est refusé ici (`refusDeSuppression`), et pourquoi les paiements
 * illisibles valent refus. La suppression sert aux comptes ouverts par
 * erreur, aux doublons et aux essais.
 *
 * `POST …/suppression` et non `DELETE` : la demande porte un motif et une
 * confirmation, et un corps sur `DELETE` se perd chez certains intermédiaires.
 */
app.post('/supervision/comptes/:id/suppression', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)

  const corps = suppressionDeCompteSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)
  if (!motifDeCompteRecevable(corps.data.motif)) {
    return c.json(
      { error: `Écrivez pourquoi ce compte est supprimé, en ${MOTIF_DE_COMPTE_MIN} caractères au moins.` },
      400,
    )
  }

  const id = c.req.param('id')
  const service = asService()
  const { data: compte } = await service
    .from('profiles')
    .select('id, role, phone')
    .eq('id', id)
    .maybeSingle()
  if (!compte) return c.json({ error: 'Compte introuvable.' }, 404)

  const attaches = await attachesDuCompte(id)
  if (!attaches) {
    return c.json(
      { error: 'Les paiements de ce compte n’ont pas pu être lus : rien n’est supprimé. Réessayez dans un instant.' },
      503,
    )
  }
  const refus = refusDeSuppression({
    cible: id,
    operateur,
    role: String(compte.role),
    numero: (compte.phone as string | null) ?? null,
    confirmation: corps.data.confirmation,
    attaches,
  })
  if (refus) return c.json({ error: refus.message }, refus.code)

  /*
   * Ce qui ne suit pas le compte tout seul, relevé AVANT de le supprimer :
   *
   *   * son établissement — `owner_id` devient nul à la suppression, et il
   *     resterait sans personne pour le gérer, introuvable par son responsable ;
   *   * les pièces d'identité d'un professeur, qui sont des fichiers du dépôt.
   *
   * Elles ne sont retirées qu'APRÈS : si la suppression du compte échoue, il
   * garde son établissement et ses pièces.
   */
  const illisible = () =>
    c.json(
      { error: 'Ce qui est attaché à ce compte n’a pas pu être lu : rien n’est supprimé. Réessayez dans un instant.' },
      503,
    )
  const [lectureEcoles, lectureProfs] = await Promise.all([
    service.from('institutions').select('id').eq('owner_id', id).limit(20),
    service.from('teachers').select('id').eq('user_id', id).limit(20),
  ])
  // Une lecture qui échoue rendait une liste vide (24/12) : le compte partait,
  // et ses pièces restaient dans le dépôt sans plus aucune ligne pour les nommer.
  if (lectureEcoles.error || lectureProfs.error) {
    console.error('[comptes] attaches illisibles', lectureEcoles.error?.message ?? lectureProfs.error?.message)
    return illisible()
  }
  const idsEcoles = (lectureEcoles.data ?? []).map((ligne) => ligne.id as string)
  const idsProfs = (lectureProfs.data ?? []).map((ligne) => ligne.id as string)
  const lecturePieces = idsProfs.length > 0
    ? await service.from('teacher_documents').select('storage_path').in('teacher_id', idsProfs)
    : { data: [] as { storage_path: string | null }[], error: null }
  if (lecturePieces.error) {
    console.error('[comptes] pieces illisibles', lecturePieces.error.message)
    return illisible()
  }
  const cles = clesDesPieces(lecturePieces.data ?? [])

  /*
   * Les pièces à retirer sont NOTÉES avant de supprimer le compte (24/12,
   * migration 0110). Leurs lignes (`teacher_documents`) partent avec lui :
   * après, plus rien ne nomme un fichier dont le retrait aurait échoué.
   * Sans dépôt joignable, on ne supprime pas : les fichiers resteraient.
   */
  if (cles.length > 0) {
    if (!documents) {
      return c.json(
        { error: 'Le dépôt des pièces n’est pas joignable : rien n’est supprimé. Réessayez dans un instant.' },
        503,
      )
    }
    const { error: note } = await service
      .from('depot_a_purger')
      .upsert(cles.map((cle) => ({ cle, motif: 'compte supprime' })), { onConflict: 'cle' })
    if (note) {
      console.error('[comptes] pieces non notees', note.message)
      return illisible()
    }
  }

  const { error } = await service.auth.admin.deleteUser(id)
  if (error) {
    console.error('[comptes] suppression impossible', error.message)
    // Le compte reste : ses pièces ne sont plus à purger.
    if (cles.length > 0) await service.from('depot_a_purger').delete().in('cle', cles)
    return c.json({ error: 'Ce compte est encore lié à d’autres données. Suspendez-le.' }, 409)
  }

  // Le compte n'existe plus : ce qui suit ne peut plus l'empêcher. Ce qui
  // échoue se lit, avec de quoi le retrouver : un identifiant, une clé.
  let etablissementsRestants = 0
  if (idsEcoles.length > 0) {
    const { error: erreurEcole } = await service.from('institutions').delete().in('id', idsEcoles)
    if (erreurEcole) {
      etablissementsRestants = idsEcoles.length
      console.error('[comptes] etablissement non supprime', idsEcoles.join(', '), erreurEcole.message)
    }
  }
  let piecesRestantes = 0
  if (documents) {
    for (const cle of cles) {
      if (await documents.remove(cle)) {
        await service.from('depot_a_purger').delete().eq('cle', cle)
      } else {
        piecesRestantes += 1
        console.error('[comptes] piece non retiree du depot, gardee dans depot_a_purger', cle)
      }
    }
    /*
     * Ce qui était resté d'une suppression précédente : on retente, vingt
     * fichiers au plus, les plus anciens d'abord. Sans cela la liste ne
     * ferait que grandir, et personne ne la viderait. Un échec ici ne change
     * rien à la suppression qui vient d'aboutir.
     */
    const { data: anciens } = await service
      .from('depot_a_purger')
      .select('cle')
      .order('created_at', { ascending: true })
      .limit(20)
    for (const ligne of anciens ?? []) {
      const cle = String(ligne.cle)
      if (cles.includes(cle)) continue
      if (await documents.remove(cle)) await service.from('depot_a_purger').delete().eq('cle', cle)
    }
  }

  return c.json({ id, supprime: true, restes: { etablissements: etablissementsRestants, pieces: piecesRestantes } })
})

/**
 * Une liste nominative.
 *
 * **Journalisee**, contrairement aux totaux : c'est ici qu'on regarde des
 * personnes, et il faut pouvoir dire qui l'a fait. La trace porte la liste
 * et la page, pas les lignes — recopier des noms dans un journal d'audit
 * reviendrait a les stocker deux fois.
 */
app.get('/supervision/:liste', async (c) => {
  const admin = await operateurOf(c.get('userId'))
  if (!admin) return c.json({ error: 'Réservé à l’administration.' }, 403)

  const nom = c.req.param('liste') as keyof typeof LISTES
  /*
   * `Object.hasOwn`, et non la verite de `LISTES[nom]`.
   *
   * `/supervision/__proto__`, `/constructor` et `/toString` rendaient un
   * `def` non nul -- herite de la chaine de prototypes -- franchissaient ce
   * garde, et finissaient en `from(undefined)`, soit une 500 generique.
   * Aucune fuite, et une porte qui n'avait aucune raison d'exister.
   */
  const def = Object.hasOwn(LISTES, nom) ? LISTES[nom] : undefined
  if (!def) return c.json({ error: 'Liste inconnue.' }, 404)

  const page = Math.max(1, Number(c.req.query('page') ?? '1') || 1)
  const debut = (page - 1) * PAR_PAGE

  const service = asService()
  const { data, count, error } = await service
    .from(def.table)
    .select(def.colonnes, { count: 'exact' })
    .order(def.tri, { ascending: false })
    .range(debut, debut + PAR_PAGE - 1)

  if (error) {
    console.error('[supervision] lecture impossible', nom, error)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 500)
  }

  // La trace est ecrite par le middleware d'audit, qui couvre `/supervision`
  // depuis le 23/10. L'ecrire ici en plus la doublerait — et deux traces
  // d'une meme consultation se lisent comme deux consultations.

  return c.json({ liste: nom, page, parPage: PAR_PAGE, total: count ?? 0, lignes: data ?? [] })
})

/** Le compte est-il de la maison ? Rend son identifiant, ou `null`. */
async function operateurOf(userId: string | undefined): Promise<string | null> {
  if (!userId) return null
  const { data } = await asService()
    .from('profiles')
    .select('role')
    .eq('id', userId)
    .maybeSingle()
  return data?.role === 'ADMIN' ? userId : null
}

/**
 * La file des retraits a regler.
 *
 * Chaque ligne porte **ce que l'operateur doit savoir pour decider** : qui,
 * combien, par quel canal, depuis quand — et le revenu recalcule du
 * professeur, pour qu'il puisse voir si la somme est due sans ouvrir un
 * second ecran.
 */
app.get('/operations/payouts', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)

  const service = asService()
  const { data, error } = await service
    .from('payout_requests')
    .select(
      `id, amount, method, method_last4, status, requested_at,
       teachers ( id, profiles!teachers_user_id_fkey ( first_name, last_name, phone ) )`,
    )
    .in('status', [...RETRAITS_OUVERTS])
    .order('requested_at', { ascending: true })
    .limit(100)

  if (error) throw error

  const lignes = (data ?? []) as unknown as Record<string, unknown>[]

  // Le revenu de chaque professeur, recalcule. Une file de cent lignes fait
  // cent appels au pire ; elle en fait rarement dix, et la justesse du
  // montant vaut plus ici que le nombre d'allers-retours.
  const sorties = []
  for (const ligne of lignes) {
    const lie = ligne.teachers as Record<string, unknown> | null
    const prof = (Array.isArray(lie) ? lie[0] : lie) as
      | Record<string, unknown>
      | null
    const fiche = prof?.profiles as Record<string, unknown> | null
    const personne = (Array.isArray(fiche) ? fiche[0] : fiche) as
      | Record<string, unknown>
      | null

    let disponible: number | null = null
    if (prof?.id) {
      const { data: revenu } = await service.rpc('revenus_enseignant', {
        prof: prof.id as string,
      })
      const premier = Array.isArray(revenu) ? revenu[0] : revenu
      const r = premier as Record<string, unknown> | null
      disponible = r?.disponible == null ? null : Number(r.disponible)
    }

    sorties.push({
      id: ligne.id as string,
      amount: Number(ligne.amount ?? 0),
      method: ligne.method as string,
      methodLast4: (ligne.method_last4 as string | null) ?? null,
      status: ligne.status as string,
      requestedAt: ligne.requested_at as string,
      teacherId: (prof?.id as string) ?? null,
      teacherName: [personne?.first_name, personne?.last_name]
        .filter(Boolean)
        .join(' '),
      // Le numero complet, parce que l'operateur doit envoyer l'argent
      // quelque part. C'est la seule route du produit qui le rend, et elle
      // est fermee a tout ce qui n'est pas `ADMIN`.
      teacherPhone: (personne?.phone as string | null) ?? null,
      available: disponible,
    })
  }

  return c.json({ payouts: sorties })
})

const decisionRetrait = z.object({
  decision: z.enum(['PAID', 'REJECTED']),
  note: z.string().max(500).optional(),
  /**
   * Le montant, retape par l'operateur.
   *
   * C'est la seule operation du produit qu'on ne peut pas annuler : l'argent
   * part par Orange Money et ne revient pas. Retaper la somme est la garde
   * la plus simple contre la ligne d'a cote — celle qu'aucune verification
   * de permission ne remplace.
   */
  amountConfirmed: z.number().int().positive().optional(),
})

app.post('/operations/payouts/:id/decision', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)

  const parsed = decisionRetrait.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) return c.json({ error: 'Décision non précisée.' }, 400)
  const { decision, note, amountConfirmed } = parsed.data

  const service = asService()
  const { data: demande } = await service
    .from('payout_requests')
    .select('id, amount, status')
    .eq('id', c.req.param('id'))
    .maybeSingle()

  if (!demande) return c.json({ error: 'Demande introuvable.' }, 404)

  /*
   * La decision vient du module pur, et pas d'ici.
   *
   * Les trois gardes — deja tranchee, refus sans motif, montant retape qui
   * ne correspond pas — sont verifiees dans `_lib/operations.ts`, sans base
   * et sans reseau. Une garde qu'on ne peut eprouver qu'en montant une
   * infrastructure n'est jamais eprouvee, et c'est la seule operation du
   * produit qu'on ne peut pas annuler.
   */
  const verdict = deciderRetrait(
    {
      id: demande.id as string,
      amount: Number(demande.amount),
      status: demande.status as string,
    },
    { decision, note, amountConfirmed },
  )

  if (!verdict.ok) {
    if (verdict.deja) {
      return c.json({ id: demande.id, status: verdict.status, already: true })
    }
    return c.json({ error: verdict.message }, verdict.code as 400 | 409)
  }

  // Mise a jour conditionnelle : deux operateurs qui tranchent en meme temps
  // n'ecrivent qu'une fois, et le second lit `already`.
  const { data: regle, error } = await service
    .from('payout_requests')
    .update({
      status: verdict.status,
      decision_note: verdict.note,
      settled_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', demande.id as string)
    .in('status', [...RETRAITS_OUVERTS])
    .select('id, status')
    .maybeSingle()

  if (error) throw error
  if (!regle) {
    return c.json({ id: demande.id, status: demande.status, already: true })
  }

  return c.json({ id: regle.id, status: regle.status })
})

/** La file des lots a remettre. */
app.get('/operations/redemptions', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)

  /*
   * --- Une jointure impossible, trouvee le 26/10 ----------------------
   *
   * Le `select` embarquait `profiles ( ... )`. PostgREST a toujours refuse :
   * `PGRST200`, « no foreign key relationship between 'redemptions' and
   * 'profiles' » — et pour une raison definitive. `redemptions.user_id`
   * reference **`auth.users`**, pas `profiles` (migration 0021). Il n'y a
   * aucune cle entre ces deux tables, donc aucun embarquement possible.
   *
   * Et `if (error) throw error` : cette route rendait donc **500**, depuis
   * toujours. La file des lots a remettre n'a jamais pu s'ouvrir.
   *
   * Elle n'a pas ete vue parce que la sonde l'ignorait : son argument est un
   * gabarit `\`...\`` multiligne, que l'extracteur ne lisait pas. C'est la
   * meme famille de trou que la virgule finale, corrigee le meme jour.
   *
   * --- Deux lectures, et pourquoi pas une vue ------------------------
   *
   * On pourrait poser une cle de `redemptions` vers `profiles` — mais ce
   * serait une migration pour arranger une requete, alors que `auth.users`
   * est la bonne reference pour une demande faite par un compte. On lit donc
   * les profils separement, comme le fait deja la messagerie pour les
   * auteurs de messages.
   */
  const { data, error } = await asService()
    .from('redemptions')
    .select(
      'id, user_id, points_spent, status, requested_at, '
        + 'shop_items ( id, name )',
    )
    .eq('status', 'PENDING')
    .order('requested_at', { ascending: true })
    .limit(100)

  if (error) throw error

  const demandes = (data ?? []) as unknown as Record<string, unknown>[]

  // Les personnes, en un seul appel. Sous la cle de service : `profiles` est
  // ferme a tout le monde sauf son proprietaire, et l'exploitation a besoin
  // du nom et du telephone pour remettre un lot en main propre.
  const qui = new Map<string, Record<string, unknown>>()
  const comptes = [...new Set(demandes.map((d) => d.user_id as string))]
  if (comptes.length > 0) {
    const { data: profils } = await asService()
      .from('profiles')
      .select('id, first_name, last_name, phone, city')
      .in('id', comptes)
    for (const profil of profils ?? []) {
      qui.set(profil.id as string, profil as Record<string, unknown>)
    }
  }

  const un = (valeur: unknown) => {
    const lie = Array.isArray(valeur) ? valeur[0] : valeur
    return (lie ?? null) as Record<string, unknown> | null
  }

  return c.json({
    redemptions: demandes.map((ligne) => {
      const lot = un(ligne.shop_items)
      // La personne vient de la seconde lecture, et non d'un embarquement :
      // voir le commentaire au-dessus de la requete.
      const personne = qui.get(ligne.user_id as string) ?? null
      return {
        id: ligne.id as string,
        pointsSpent: Number(ligne.points_spent ?? 0),
        requestedAt: ligne.requested_at as string,
        itemName: (lot?.name as string) ?? 'Lot retire du catalogue',
        studentName: [personne?.first_name, personne?.last_name]
          .filter(Boolean)
          .join(' '),
        studentPhone: (personne?.phone as string | null) ?? null,
        city: (personne?.city as string | null) ?? null,
      }
    }),
  })
})

const decisionLot = z.object({
  decision: z.enum(['DELIVERED', 'REFUSED']),
  note: z.string().max(500).optional(),
})

app.post('/operations/redemptions/:id/decision', async (c) => {
  const operateur = await operateurOf(c.get('userId'))
  if (!operateur) return c.json({ error: 'Réservé à l’exploitation.' }, 403)

  const parsed = decisionLot.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) return c.json({ error: 'Décision non précisée.' }, 400)
  const { decision, note } = parsed.data

  const service = asService()
  const id = c.req.param('id')

  if (decision === 'REFUSED') {
    /*
     * Par la fonction, et pas autrement.
     *
     * Un refus touche trois choses : le statut, le stock du lot, et les
     * points de l'eleve. Trois ecritures separees laissent une fenetre ou
     * l'eleve a perdu ses points sans que le lot soit revenu en stock.
     */
    const verdict = deciderLot({ decision, note })
    if (!verdict.ok) return c.json({ error: verdict.message }, 400)

    const { data, error } = await service.rpc('refuser_lot', {
      demande: id,
      motif: note,
    })
    if (error) throw error

    const premier = Array.isArray(data) ? data[0] : data
    const resultat = premier as Record<string, unknown> | null
    const raison = (resultat?.raison as string | null) ?? null

    if (raison === 'INCONNUE') {
      return c.json({ error: 'Demande introuvable.' }, 404)
    }
    if (raison === 'DEJA_TRANCHEE') {
      return c.json({ id, status: 'REFUSED', already: true })
    }
    if (raison) return c.json({ error: 'Le refus n’a pas été enregistré. Réessayez dans un instant.' }, 409)

    return c.json({
      id,
      status: 'REFUSED',
      pointsRendus: Number(resultat?.rendu ?? 0),
    })
  }

  // La remise, elle, ne touche qu'une ligne : la mise a jour conditionnelle
  // suffit, et elle est idempotente par construction.
  const { data: remis, error } = await service
    .from('redemptions')
    .update({
      status: 'DELIVERED',
      decided_at: new Date().toISOString(),
      note: note ?? null,
    })
    .eq('id', id)
    .eq('status', 'PENDING')
    .select('id, status')
    .maybeSingle()

  if (error) throw error
  if (!remis) {
    const { data: deja } = await service
      .from('redemptions')
      .select('id, status')
      .eq('id', id)
      .maybeSingle()
    if (!deja) return c.json({ error: 'Demande introuvable.' }, 404)
    return c.json({ id: deja.id, status: deja.status, already: true })
  }

  return c.json({ id: remis.id, status: remis.status })
})

/*
 * =========================================================================
 * Les quiz (lot 13, 30/10)
 * =========================================================================
 *
 * **Aucune de ces routes ne lit `quiz_answers`.**
 *
 * `quiz_answers.correcte` est la correction. Si elle part au téléphone, le
 * quiz ne mesure plus rien : il suffit de lire la réponse de l'API. Et l'APK
 * circule par Bluetooth — il se décompile en quelques minutes.
 *
 * Les tables d'étapes et de réponses n'ont donc aucune politique de lecture
 * (migration 0062), et tout passe par des fonctions. Celle qui sert un quiz à
 * passer — `quiz_a_passer` — n'émet pas la colonne.
 *
 * C'est pourquoi on ne trouvera ici ni `from('quiz_steps')` ni
 * `from('quiz_answers')` : une seule de ces deux lectures, écrite un jour par
 * commodité, suffirait à rendre tous les quiz du produit inutiles, et rien ne
 * le signalerait — l'écran marcherait très bien.
 */

/**
 * Une adresse pour déposer l'image d'une étape.
 *
 * Même mécanisme que l'image d'une promotion : une adresse signée dix
 * minutes, et le client envoie **directement** à R2. Le Worker ne voit jamais
 * les octets.
 */
app.post('/quiz/images', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  if (!documents) {
    return c.json({ error: 'Le dépôt de fichiers est indisponible pour le moment.' }, 503)
  }

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé aux professeurs.' }, 403)

  const corps = await c.req
    .json<{ contentType?: unknown; sizeBytes?: unknown }>()
    .catch(() => ({}) as { contentType?: unknown; sizeBytes?: unknown })

  const TYPES: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  }
  const extension = TYPES[String(corps.contentType ?? '')]
  if (!extension) {
    return c.json({ error: 'Une image JPEG, PNG ou WebP est attendue.' }, 422)
  }

  const taille = typeof corps.sizeBytes === 'number' ? corps.sizeBytes : 0
  // Deux méga : une photo de téléphone recompressée passe, et au-delà l'envoi
  // n'aboutira pas sur une connexion guinéenne — et un quiz en fait une par
  // étape.
  if (taille <= 0 || taille > 2 * 1024 * 1024) {
    return c.json({ error: 'L’image doit peser moins de 2 Mo.' }, 422)
  }

  const cle = `quiz/${teacherId}/${Date.now()}.${extension}`
  const url = await documents.presign({
    method: 'PUT',
    key: cle,
    expiresInSeconds: 600,
  })

  return c.json({ key: cle, uploadUrl: url, expiresInSeconds: 600 })
})

/** Quinze minutes : le temps de passer un quiz, pas celui de le partager. */
const QUIZ_IMAGE_SECONDES = 900

/**
 * Remplace `imagePath` par une adresse de lecture signée, étape par étape.
 *
 * --- Pourquoi ici, et pas dans la fonction SQL -------------------------
 *
 * `quiz_a_passer` est du SQL : elle ne peut pas signer. Elle rend donc la
 * **clé** de stockage, qui n'est pas lisible par un téléphone.
 *
 * Sans cette étape, le champ arriverait rempli et l'image ne s'afficherait
 * jamais — et l'écran montrerait le « ? » prévu pour l'absence d'image. Un
 * dépôt réussi se lirait exactement comme un dépôt qu'on n'a pas fait. C'est
 * le genre de panne dont personne ne fait de rapport : elle ressemble à un
 * professeur qui n'a pas mis d'image.
 *
 * On retire aussi la clé de la réponse : elle ne sert à rien au client et
 * dit comment le stockage est rangé.
 */
async function signerImagesDuQuiz(quiz: unknown): Promise<unknown> {
  if (!quiz || typeof quiz !== 'object') return quiz
  const corps = quiz as Record<string, unknown>
  const etapes = corps.steps
  if (!Array.isArray(etapes)) return quiz

  const signees = await Promise.all(
    etapes.map(async (brut) => {
      if (!brut || typeof brut !== 'object') return brut
      const etape = { ...(brut as Record<string, unknown>) }
      const cle = etape.imagePath
      delete etape.imagePath

      if (typeof cle !== 'string' || cle.length === 0 || !documents) {
        return { ...etape, imageUrl: null }
      }

      try {
        return {
          ...etape,
          imageUrl: await documents.presign({
            method: 'GET',
            key: cle,
            expiresInSeconds: QUIZ_IMAGE_SECONDES,
          }),
        }
      } catch (erreur) {
        /*
         * Une signature qui échoue ne doit pas emporter le quiz : les neuf
         * autres étapes restent passables, et celle-là montrera son « ? ».
         *
         * On le journalise parce que c'est un défaut de notre côté, pas une
         * étape sans image — et sans cette ligne les deux seraient
         * indistinguables depuis la production.
         */
        console.error('[quiz] image non signee', cle, erreur)
        return { ...etape, imageUrl: null }
      }
    }),
  )

  return { ...corps, steps: signees }
}

const quizSchema = z.object({
  titre: z.string().trim().min(1).max(120),
  /*
   * Les quatre types (14/12). `QuizTypesPage` les nommait et les grisait
   * depuis le 30/10 ; `quizzes.kind` les attendait depuis 0062, qui avait
   * posé la colonne pour qu'un second type n'oblige pas à migrer des lignes.
   *
   * Le schéma les nomme un par un : un client qui enverrait autre chose est
   * refusé ici, et pas par la contrainte de la base — dont le message n'est
   * pas une interface.
   */
  kind: z.enum(FORMES).default('QA'),
  matiereId: z.string().trim().min(1).max(60).optional(),
  niveauIds: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
})

app.post('/quiz', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const corps = quizSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const { data, error } = await asService().rpc('creer_quiz', {
    p_user: userId,
    p_titre: corps.data.titre,
    p_kind: corps.data.kind,
    p_matiere: corps.data.matiereId ?? null,
    p_niveaux: corps.data.niveauIds.join(','),
  })

  if (error) {
    if (error.code === '42501') {
      return c.json({ error: 'Réservé aux professeurs.' }, 403)
    }
    console.error('[quiz] creation impossible', error.message)
    return c.json({ error: 'La création n’a pas abouti. Réessayez dans un instant.' }, 503)
  }

  // Le brouillon est en base dès maintenant : la suite de la saisie ne vit
  // pas dans la mémoire du téléphone.
  return c.json({ quizId: data, status: 'DRAFT' }, 201)
})

/**
 * Une étape et ses réponses.
 *
 * Le client appelle ceci sur « Continuer » **et** sur « Terminer » : dans les
 * deux cas l'étape affichée doit être enregistrée avant d'aller plus loin.
 *
 * Le `position` vient du client parce que c'est lui qui affiche « 2/2 », et
 * que revenir sur l'étape 1 pour la corriger doit réécrire l'étape 1 — pas en
 * ajouter une troisième. La fonction s'appuie sur `(quiz_id, position)` pour
 * que renvoyer deux fois la même étape donne le même état.
 */
const etapeSchema = z.object({
  position: z.number().int().min(1).max(100),
  // Six secondes par défaut, comme demandé. Les bornes refusent le zéro
  // qu'un champ de saisie laisse taper, et qui ferait une étape impassable.
  secondes: z.number().int().min(3).max(300).default(10),
  // Facultative. Absente, l'écran montre un « ? » à sa place.
  imagePath: z.string().trim().max(400).optional(),
  question: z.string().trim().min(1).max(500),
  /*
   * Pourquoi c'est la bonne réponse (25/12), facultatif. Absente : on n'y
   * touche pas (le téléphone ne l'envoie pas encore). Vide : on l'efface.
   */
  explication: z.string().trim().max(600).nullable().optional(),
  reponses: z
    .array(
      z.object({
        libelle: z.string().trim().min(1).max(200),
        correcte: z.boolean().default(false),
        /*
         * Le vis-à-vis, pour un quiz `MATCH` : `libelle` est le mot, `paire`
         * est sa définition. Les trois autres types ne l'envoient pas, et la
         * colonne reste nulle.
         */
        paire: z.string().trim().min(1).max(200).optional(),
      }),
    )
    .min(2)
    .max(8),
})

app.post('/quiz/:id/etapes', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const corps = etapeSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  /*
   * Ce qui vaut pour une étape dépend du type du quiz.
   *
   * Un « vrai ou faux » a deux réponses et une seule vraie ; un « remettre
   * dans l'ordre » n'a rien à cocher, puisque l'ordre de saisie EST la
   * réponse ; un appariement attend un vis-à-vis par mot, et deux vis-à-vis
   * identiques rendraient la correction fausse.
   *
   * Le type se lit en base et non dans le corps de la requête : il est fixé à
   * la création du quiz, et le laisser voyager avec chaque étape ouvrirait la
   * porte à deux étapes d'un même quiz jugées selon deux règles.
   */
  const { data: leQuiz } = await asService()
    .from('quizzes')
    .select('kind')
    .eq('id', c.req.param('id'))
    .maybeSingle()

  const refus = refusDeLaSaisie(
    formeDe(leQuiz?.kind as string | null | undefined),
    corps.data.reponses,
  )
  if (refus) return c.json({ error: refus }, 400)

  const { data, error } = await asService().rpc('enregistrer_etape', {
    p_quiz: c.req.param('id'),
    p_user: userId,
    p_position: corps.data.position,
    p_secondes: corps.data.secondes,
    p_image: corps.data.imagePath ?? null,
    p_question: corps.data.question,
    p_reponses: corps.data.reponses,
  })

  if (error) {
    if (error.code === '42501') return c.json({ error: 'Quiz inaccessible.' }, 403)
    console.error('[quiz] etape impossible', error.message)
    return c.json({ error: 'L’enregistrement n’a pas abouti. Réessayez dans un instant.' }, 503)
  }

  // L'explication, par sa propre fonction (0111) : `enregistrer_etape` n'est
  // pas réécrite. Un échec ici ne défait pas l'étape : on le dit.
  if (corps.data.explication !== undefined) {
    const { error: sansExplication } = await asService().rpc('ecrire_explication', {
      p_etape: data,
      p_user: userId,
      p_texte: corps.data.explication ?? '',
    })
    if (sansExplication) {
      console.error('[quiz] explication non enregistree', sansExplication.message)
      return c.json({ etapeId: data, position: corps.data.position, explication: 'non-enregistree' })
    }
  }

  return c.json({ etapeId: data, position: corps.data.position })
})

/**
 * « Terminer » : publier.
 *
 * Trois refus viennent de la fonction, et le plus utile est le troisième :
 * une étape sans aucune réponse vraie ne peut pas être réussie, et cela ne se
 * voit **qu'en passant le quiz**. L'auteur, lui, voit un quiz complet.
 *
 * On traduit son rang en message, au lieu de renvoyer le texte de Postgres :
 * le rang est ce que le professeur a sous les yeux — « 3/5 » — et le message
 * de la base n'est pas une interface.
 */
app.post('/quiz/:id/publier', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asService().rpc('publier_quiz', {
    p_quiz: c.req.param('id'),
    p_user: userId,
  })

  if (error) {
    if (error.code === '42501') return c.json({ error: 'Quiz inaccessible.' }, 403)

    if (error.code === '23514') {
      const rang = /etape (\d+)/.exec(error.message)?.[1]
      return c.json(
        {
          error: rang
            ? `L'étape ${rang} a besoin d'au moins deux réponses, dont une `
              + 'marquée vraie.'
            : 'Ajoutez au moins une étape avant de publier.',
          etape: rang ? Number(rang) : null,
        },
        400,
      )
    }

    console.error('[quiz] publication impossible', error.message)
    return c.json({ error: 'La publication n’a pas abouti. Réessayez dans un instant.' }, 503)
  }

  return c.json({ ...(data as Record<string, unknown>), status: 'PUBLISHED' })
})

/**
 * Retirer un quiz du catalogue, sans rien detruire.
 *
 * `publier_quiz` ne regarde pas l'etat de depart, donc la meme route le
 * remet en ligne ensuite. Etapes et tentatives restent en place : un quiz
 * retire est un quiz rangé, pas un quiz perdu.
 */
app.post('/quiz/:id/retirer', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asService().rpc('retirer_quiz', {
    p_quiz: c.req.param('id'),
    p_user: userId,
  })

  if (error) {
    if (error.code === '42501') return c.json({ error: 'Quiz inaccessible.' }, 403)

    console.error('[quiz] retrait impossible', error.message)
    return c.json({ error: 'Le quiz n’a pas pu être retiré. Réessayez dans un instant.' }, 503)
  }

  return c.json({ ...(data as Record<string, unknown>), status: 'HIDDEN' })
})

/**
 * Supprimer un quiz que personne n’a passe.
 *
 * Le refus n'est pas une precaution de style. `quiz_attempts.quiz_id`
 * cascade sur `quizzes` : supprimer un quiz deja passe effacerait la note
 * de chaque eleve, et c'est la seule trace qu'un professeur en ait — la
 * correction est `stable` et ne garde rien.
 *
 * Le message dit **combien** d'eleves l'ont passe, parce que c'est la
 * reponse a la question qui suit : « est-ce que je peux le jeter ? ».
 */
app.delete('/quiz/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asService().rpc('supprimer_quiz', {
    p_quiz: c.req.param('id'),
    p_user: userId,
  })

  if (error) {
    if (error.code === '42501') return c.json({ error: 'Quiz inaccessible.' }, 403)

    if (error.code === 'P0001') {
      // Le nombre est dans le message leve par la fonction : on le reprend
      // plutot que de relire la table, et un `409` dit « pas dans cet
      // etat » la ou un `400` dirait « demande malformee ».
      const eleves = /par (\d+) eleve/.exec(error.message)?.[1]
      return c.json(
        {
          error: eleves
            ? `Ce quiz a déjà été passé par ${eleves} élève(s). Le `
              + 'supprimer effacerait leurs notes : retirez-le du '
              + 'catalogue à la place.'
            : 'Ce quiz a déjà été passé. Retirez-le du catalogue à la place.',
          eleves: eleves ? Number(eleves) : null,
        },
        409,
      )
    }

    console.error('[quiz] suppression impossible', error.message)
    return c.json({ error: 'La suppression n’a pas abouti. Réessayez dans un instant.' }, 503)
  }

  return c.json(data as Record<string, unknown>)
})

/**
 * Un quiz à passer — sans la correction.
 *
 * `quiz_a_passer` n'émet pas `correcte`, et c'est la seule porte de sortie
 * des étapes vers un client. Elle ne rend que les quiz **publiés** : sans ce
 * filtre, connaître un identifiant suffirait à lire le quiz de quelqu'un
 * avant qu'il le publie.
 */
app.get('/quiz/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  // Publié, et une épreuve des Olympiades dans sa semaine (20/12).
  const verrou = await verrouDuQuiz(c.req.param('id'), new Date())
  if (verrou) return c.json({ error: verrou.message }, verrou.statut)

  const { data, error } = await asService().rpc('quiz_a_passer', {
    p_quiz: c.req.param('id'),
  })

  if (error) {
    console.error('[quiz] lecture impossible', error.message)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 503)
  }

  if (!data) return c.json({ error: 'Quiz introuvable.' }, 404)

  /*
   * `quizServi` mélange ce qu'il faut mélanger et détache ce qui ne doit
   * pas sortir : l'ordre vrai d'un `ORDER`, l'appariement d'un `MATCH`.
   * L'essai de l'auteur passe par le même chemin — un essai sert à voir
   * ce qu'un élève verra.
   */
  return c.json(await signerImagesDuQuiz(quizServi(data)))
})

/**
 * « Tester le quiz » : l'auteur passe son propre brouillon.
 *
 * Déclaré AVANT `GET /quiz/:id` serait inutile — le chemin a un segment de
 * plus, donc les deux ne se disputent rien.
 *
 * `quiz_pour_essai` n'émet pas la correction, elle non plus. L'auteur la
 * connaît, donc la cacher ne le protège pas : c'est l'essai qu'on protège. Un
 * essai sert à voir ce qu'un élève verra, et s'il recevait la correction il
 * n'exercerait pas le même chemin que le passage réel.
 */
app.get('/quiz/:id/essai', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asService().rpc('quiz_pour_essai', {
    p_quiz: c.req.param('id'),
    p_user: userId,
  })

  if (error) {
    console.error('[quiz] essai impossible', error.message)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 503)
  }

  // Nul veut dire « pas le vôtre », pas « introuvable ». On rend 404 dans les
  // deux cas : distinguer les deux dirait à un curieux quels identifiants
  // existent.
  if (!data) return c.json({ error: 'Quiz introuvable.' }, 404)

  /*
   * `quizServi` mélange ce qu'il faut mélanger et détache ce qui ne doit
   * pas sortir : l'ordre vrai d'un `ORDER`, l'appariement d'un `MATCH`.
   * L'essai de l'auteur passe par le même chemin — un essai sert à voir
   * ce qu'un élève verra.
   */
  return c.json(await signerImagesDuQuiz(quizServi(data)))
})

/**
 * Corriger une étape.
 *
 * C'est l'autre moitié du dispositif : le client ne reçoit jamais `correcte`,
 * donc il ne peut pas corriger lui-même. Il envoie ce qui a été coché, le
 * serveur dit juste ou faux — **et quelles réponses étaient bonnes**.
 *
 * Ce dernier point est volontaire : un quiz qui donne une note sans dire la
 * bonne réponse n'apprend rien. Elles ne partent qu'en réponse à une
 * tentative, jamais avec la question.
 */
const correctionSchema = z.object({
  cochees: z.array(z.string().trim().min(1).max(80)).max(8),
  /*
   * L'essai du professeur : on corrige, on n'inscrit rien.
   *
   * Le client appelle **la meme** correction dans les deux modes — `essai` ne
   * changeait que le quiz charge et les libelles. C'est donc ici que la
   * difference se fait, sinon un professeur qui relit son propre quiz
   * apparaitrait dans ses resultats.
   *
   * Par defaut `false` : un appel qui oublie le drapeau inscrit. L'inverse
   * perdrait des resultats en silence, et un resultat manquant ne se voit
   * pas — alors qu'un essai inscrit par erreur se voit tout de suite dans la
   * liste du professeur.
   */
  essai: z.boolean().optional().default(false),
  /*
   * Le chrono est tombe sans que rien ne soit coche.
   *
   * Le client comptait deja trois sorties — justes, faux, manquees — et
   * appelait pourtant la meme correction dans les trois cas. Inscrire sans
   * ce drapeau ferait d'une etape expiree une etape FAUSSE, et c'est
   * exactement la confusion que 0066 refuse : dix fausses a l'etape 9 disent
   * que la classe a une lacune, dix expirees disent que son chrono est trop
   * court.
   *
   * Une etape expiree n'a donc pas de ligne. On corrige quand meme — l'eleve
   * doit voir les bonnes reponses — mais on n'inscrit rien.
   */
  expire: z.boolean().optional().default(false),
})

app.post('/quiz/etapes/:id/corriger', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const corps = correctionSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  // `repondre_etape` corrige **et** inscrit ; `corriger_etape` corrige seule.
  // Les deux rendent le meme verdict, donc l'ecran ne change pas.
  //
  // Depuis le 17/12 :
  //   * l'essai (corriger sans inscrire) n'est qu'a l'AUTEUR du quiz. Il etait
  //     ouvert a tous : un eleve lisait la correction sans laisser de trace,
  //     puis repondait juste ;
  //   * une etape expiree s'inscrit comme non repondue (aucune case), et
  //     comme la premiere reponse compte, on ne la rattrape plus apres avoir
  //     vu la correction.
  /*
   * Avant d'inscrire (20/12) : le quiz est publié, une épreuve des
   * Olympiades se passe dans sa semaine, et le chronomètre d'un examen blanc
   * est celui du serveur. Une réponse refusée n'est pas inscrite.
   */
  // La réponse qui termine un quiz rapporte ses points (trigger de 0089) :
  // on le dit à l'écran, pour « +80 points », mais seulement si c'est vrai.
  const debutDeLaReponse = new Date(Date.now() - 2000).toISOString()
  let quizDeLEtape: string | null = null
  if (!corps.data.essai) {
    const { data: lie } = await asService().rpc('controle_de_l_etape', {
      p_etape: c.req.param('id'),
    })
    const etape = (Array.isArray(lie) ? lie[0] : lie) as
      | { quiz_id: string; status: string; examen: string | null; duree_minutes: number | null; epreuve: string | null }
      | null
      | undefined
    quizDeLEtape = etape?.quiz_id ?? null
    if (etape && etape.status !== 'PUBLISHED') {
      return c.json({ error: 'Ce quiz n’est pas publié.' }, 409)
    }
    if (etape?.epreuve && !dansLaSemaine(etape.epreuve, new Date())) {
      return c.json({ error: semaineDeLEpreuve(etape.epreuve) }, 409)
    }
    if (etape?.examen) {
      const { data: commence } = await asService()
        .from('examens_commences')
        .select('debut')
        .eq('quiz_id', etape.quiz_id)
        .eq('user_id', userId)
        .maybeSingle()
      const debut = commence?.debut ? new Date(String(commence.debut)) : null
      if (!dansLeTemps(debut, Number(etape.duree_minutes), new Date())) {
        return c.json(
          { error: debut ? 'Le temps de cet examen est écoulé.' : 'Commencez l’examen depuis sa page.' },
          409,
        )
      }
    }
  }

  let essaiDeLAuteur = false
  if (corps.data.essai) {
    const { data: auteur } = await asService().rpc('auteur_de_l_etape', {
      p_etape: c.req.param('id'),
    })
    essaiDeLAuteur =
      typeof auteur === 'string' && auteur === (await teacherIdOf(userId))
  }
  const { data, error } = essaiDeLAuteur
    ? await asService().rpc('corriger_etape', {
        p_etape: c.req.param('id'),
        p_cochees: corps.data.cochees,
      })
    : await asService().rpc('repondre_etape', {
        p_etape: c.req.param('id'),
        p_cochees: corps.data.expire ? [] : corps.data.cochees,
        p_user: userId,
      })

  if (error) {
    // `42704` : l'etape n'existe pas. Un identifiant invente, ou une etape
    // supprimee pendant qu'on la passait.
    if (error.code === '42704') {
      return c.json({ error: 'Cette étape n’existe plus.' }, 404)
    }
    console.error('[quiz] correction impossible', error.message)
    return c.json({ error: 'La correction n’a pas abouti. Réessayez dans un instant.' }, 503)
  }

  let pointsGagnes = 0
  if (quizDeLEtape && !essaiDeLAuteur) {
    const { data: ligne } = await asService()
      .from('point_ledger')
      .select('delta')
      .eq('reference', `quiz:${quizDeLEtape}:${userId}`)
      .gte('created_at', debutDeLaReponse)
      .maybeSingle()
    pointsGagnes = Number(ligne?.delta ?? 0)
  }
  /*
   * L'explication du professeur (25/12), avec la correction et jamais avant :
   * la fonction (0111) exige la réponse inscrite de cet élève, ou l'auteur.
   * Illisible, elle manque, et la correction part quand même.
   */
  const { data: explication } = await asService().rpc('explication_de_l_etape', {
    p_etape: c.req.param('id'),
    p_user: userId,
  })
  return c.json({
    ...(data as Record<string, unknown>),
    pointsGagnes,
    explication: typeof explication === 'string' ? explication : null,
  })
})

/**
 * Qui a passe ce quiz, et comment.
 *
 * =========================================================================
 * Ce que le professeur lit, et ce qu'il ne lit pas
 * =========================================================================
 *
 * Par eleve : son nom, combien d'etapes il a repondues, combien de justes.
 * Et le total d'etapes du quiz, pour que « 6 sur 8 » ait un denominateur.
 *
 * Les etapes **sans reponse** se deduisent : total moins repondues. Elles
 * n'ont pas de ligne, par choix — voir l'en-tete de 0066. Dix absences a
 * l'etape 9 disent que son chrono est trop court, pas que la classe a une
 * lacune, et melanger les deux ferait corriger le mauvais defaut.
 *
 * On ne rend **pas** les reponses cochees. Savoir que l'etape 4 n'est pas
 * passee suffit a corriger ; relire le cheminement d'un eleve de quinze ans
 * n'est pas du meme ordre.
 *
 * --- La propriete est verifiee ici, et pas par RLS ----------------------
 *
 * La requete passe sous la cle de service, donc la politique
 * « tentative : l eleve et son professeur » ne s'applique pas. Sans le
 * controle explicite ci-dessous, n'importe quel compte connecte lirait les
 * resultats de n'importe quel quiz.
 */
app.get('/quiz/:id/resultats', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  // Tout dans la fonction, rien ici : la regle de 0062 veut qu'aucune route
  // ne lise `quiz_steps` ni `quiz_answers` en direct, et `les-quiz.test.ts`
  // la garde. Compter les etapes depuis la route aurait franchi la ligne pour
  // un comptage.
  const { data, error } = await asService().rpc('resultats_du_quiz', {
    p_quiz: c.req.param('id'),
    p_user: userId,
  })

  if (error) {
    // `42501` : pas le professeur de ce quiz, ou quiz inexistant. La fonction
    // ne distingue pas les deux, pour ne pas devenir un annuaire.
    if (error.code === '42501') {
      return c.json({ error: 'Quiz inaccessible.' }, 403)
    }
    console.error('[quiz] resultats illisibles', error.message)
    return c.json({ error: 'Résultats indisponibles.' }, 503)
  }

  return c.json(data)
})

/**
 * Le résultat d'un élève sur un quiz qu'il a déjà passé (24/12).
 *
 * Toucher un quiz « Fait » propose « Voir le résultat » : le score, puis
 * chaque question avec son verdict et la bonne réponse. La fonction ne rend
 * la bonne réponse que pour une étape déjà répondue par cet élève, et rien
 * du tout s'il n'a jamais répondu à ce quiz (0107).
 *
 * `p_user` est celui du jeton, jamais un paramètre de l'adresse : on ne lit
 * que son propre résultat.
 */
app.get('/quiz/:id/mon-resultat', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asService().rpc('mon_resultat_du_quiz', {
    p_quiz: c.req.param('id'),
    p_user: userId,
  })

  if (error) {
    console.error('[quiz] resultat illisible', error.message)
    return c.json({ error: 'Ce résultat n’a pas pu être lu. Réessayez dans un instant.' }, 503)
  }
  if (!data) return c.json({ error: 'Vous n’avez pas encore passé ce quiz.' }, 404)

  // Les explications des étapes déjà répondues (0111), par rang.
  const { data: explications } = await asService().rpc('explications_du_quiz', {
    p_quiz: c.req.param('id'),
    p_user: userId,
  })
  const parRang = (explications ?? {}) as Record<string, string>
  const resultat = data as { steps?: { position: number }[] } & Record<string, unknown>
  return c.json({
    ...resultat,
    steps: (resultat.steps ?? []).map((etape) => ({ ...etape, explication: parRang[String(etape.position)] ?? null })),
  })
})

/**
 * Le catalogue : les quiz publiés et publics.
 *
 * C'est la section « Quiz gratuits » demandée, et c'est la même liste qui
 * alimente la section du compte d'un élève — filtrée par son niveau.
 */
app.get('/quiz', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asService().rpc('quiz_catalogue', {
    p_matiere: c.req.query('subjectId') ?? null,
    p_niveau: c.req.query('levelId') ?? null,
  })

  if (error) {
    console.error('[quiz] catalogue illisible', error.message)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 503)
  }

  // Les examens blancs ont leur page (20/12) : un examen chronométré au
  // milieu des quiz de dix secondes se lancerait sans qu'on l'ait choisi.
  const [{ data: examens }, { data: epreuves }] = await Promise.all([
    asService().from('quizzes').select('id').not('examen', 'is', null).limit(1000),
    // Les épreuves des Olympiades non plus (20/12) : passée avant sa semaine,
    // une épreuve ne compterait plus jamais dans le relais de la classe.
    asService().from('olympiades_epreuves').select('quiz_id').limit(1000),
  ])
  const aPart = new Set([
    ...((examens ?? []) as { id: string }[]).map((e) => e.id),
    ...((epreuves ?? []) as { quiz_id: string }[]).map((e) => e.quiz_id),
  ])
  const quizzes = ((data ?? []) as { id: string }[]).filter((q) => !aPart.has(q.id))

  // Ce que l'élève a déjà passé (20/12) : la carte porte une pastille verte
  // et son score. Ses propres tentatives seulement.
  const { data: tentatives } = quizzes.length
    ? await asService()
        .from('quiz_attempts')
        .select('quiz_id, juste')
        .eq('user_id', userId)
        .in('quiz_id', quizzes.map((q) => q.id))
        .limit(5000)
    : { data: [] }
  const passes = new Map<string, { repondues: number; justes: number }>()
  for (const t of (tentatives ?? []) as { quiz_id: string; juste: boolean }[]) {
    const p = passes.get(t.quiz_id) ?? { repondues: 0, justes: 0 }
    p.repondues += 1
    if (t.juste) p.justes += 1
    passes.set(t.quiz_id, p)
  }
  return c.json({
    quizzes: quizzes.map((q) => (passes.has(q.id) ? { ...q, passe: passes.get(q.id) } : q)),
  })
})

/**
 * Les quiz du professeur, brouillons compris.
 *
 * C'est le chemin de retour vers une saisie interrompue. Sans lui, écrire le
 * brouillon en base n'aurait servi à rien : on aurait pris la peine de ne
 * rien perdre, et perdu le moyen d'y revenir.
 */
app.get('/teacher/quiz', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const { data, error } = await asService().rpc('quiz_de_professeur', {
    p_user: userId,
  })

  if (error) {
    console.error('[quiz] liste du professeur illisible', error.message)
    return c.json({ error: 'Ces informations n’ont pas pu être lues. Réessayez dans un instant.' }, 503)
  }

  return c.json({ quizzes: data ?? [] })
})

// =============================================================================
// Série du 20/12 : la progression de l'élève, les examens blancs, le rapport
// aux parents, les relances, les Olympiades EduQuali.
//
// Les règles vivent dans `_lib/progression.ts`, `_lib/examens.ts`,
// `_lib/rapport.ts`, `_lib/relances.ts` et `_lib/olympiades.ts` ; ici, on lit
// et on écrit. Aucune route ne lit `quiz_steps` : les étapes se comptent par
// les fonctions de 0096.
// =============================================================================

interface ExamenPublie {
  id: string
  titre: string
  examen: Examen
  duree_minutes: number
  subject_id: string | null
  level_ids: string | null
  etapes: number
  repondues: number
  justes: number
  debut: string | null
  fini_le: string | null
  created_at: string
}

/** Un examen est terminé quand tout est répondu, ou quand le temps est passé. */
function etatDeLExamen(e: ExamenPublie, maintenant: Date) {
  const debut = e.debut ? new Date(e.debut) : null
  const tempsPasse = debut ? !dansLeTemps(debut, e.duree_minutes, maintenant) : false
  const termine = e.etapes > 0 && (e.repondues >= e.etapes || tempsPasse)
  const note = termine ? noteSur20(e.justes, e.etapes) : null
  return {
    id: e.id,
    titre: e.titre,
    examen: e.examen,
    dureeMinutes: e.duree_minutes,
    matiereId: e.subject_id,
    niveauIds: (e.level_ids ?? '').split(',').filter(Boolean),
    etapes: e.etapes,
    repondues: e.repondues,
    commence: Boolean(debut),
    termine,
    note,
    mention: note === null ? null : mention(note),
    secondesRestantes:
      debut && !termine ? secondesRestantes(debut, e.duree_minutes, maintenant) : null,
    finiLe: e.fini_le,
  }
}

async function examensDe(userId: string): Promise<ExamenPublie[] | null> {
  const { data, error } = await asService().rpc('examens_publies', { p_user: userId })
  if (error) {
    console.error('[examens] lecture', error.message)
    return null
  }
  return (data ?? []) as ExamenPublie[]
}

/** La fiche élève du compte : son niveau, sa ville, son école. */
async function ficheEleve(userId: string): Promise<{
  id: string
  level_id: string | null
  city: string | null
  institution_id: string | null
} | null> {
  const { data } = await asService()
    .from('students')
    .select('id, level_id, city, institution_id')
    .eq('user_id', userId)
    .maybeSingle()
  return (data as { id: string; level_id: string | null; city: string | null; institution_id: string | null } | null) ?? null
}

/**
 * Les lignes d'activité, sur six mois : le grand livre des points, et les
 * questions du jour (0099), qui comptent dans la série sans rapporter de
 * points.
 */
async function activitesDe(userId: string, depuis: Date) {
  const [{ data }, { data: questions }] = await Promise.all([
    asService()
      .from('point_ledger')
      .select('reference, created_at')
      .eq('owner_id', userId)
      .gte('created_at', depuis.toISOString())
      .order('created_at', { ascending: false })
      .limit(2000),
    asService()
      .from('reponses_du_jour')
      .select('jour, repondu_le')
      .eq('user_id', userId)
      .gte('jour', depuis.toISOString().slice(0, 10))
      .limit(1200),
  ])
  return [
    ...((data ?? []) as { reference: string | null; created_at: string }[]),
    ...((questions ?? []) as { jour: string; repondu_le: string }[]).map((q) => ({
      reference: `${QUESTION_DU_JOUR}${q.jour}`,
      created_at: q.repondu_le,
    })),
  ]
}

const SIX_MOIS = 26 * 7 * 24 * 3_600_000

/**
 * Toutes les lignes d'une lecture, mille par mille.
 *
 * PostgREST rend mille lignes au plus par requête, quelle que soit la limite
 * demandée : sans pages, une relance oublierait le mille-et-unième élève.
 */
async function parPages<T>(
  lire: (de: number, a: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
  plafond = 50_000,
): Promise<T[]> {
  const lignes: T[] = []
  for (let de = 0; de < plafond; de += 1000) {
    const { data, error } = await lire(de, de + 999)
    if (error) {
      console.error('[pages] lecture', error.message)
      break
    }
    lignes.push(...((data ?? []) as T[]))
    if (!data || data.length < 1000) break
  }
  return lignes
}

/**
 * La progression de l'élève : série, objectif de la semaine, badges, rang.
 *
 * Tout se déduit : du grand livre des points pour l'activité, des tentatives
 * pour les examens, des échanges pour la boutique. Rien ne se déclare.
 */
app.get('/eleve/progression', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const maintenant = new Date()
  const service = asService()
  const [lignes, examens, { count: lots }, { data: rang }] = await Promise.all([
    activitesDe(userId, new Date(maintenant.getTime() - SIX_MOIS)),
    examensDe(userId),
    service
      .from('redemptions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .neq('status', 'REFUSED'),
    service.rpc('rang_de_l_eleve', { qui: userId }),
  ])

  const comptes = compterActivites(lignes, maintenant)
  const serie = calculerSerie(comptes.semainesActives, maintenant)
  const etats = (examens ?? []).map((e) => etatDeLExamen(e, maintenant))
  const passes = etats.filter((e) => e.termine)
  const meilleureNote = passes.reduce<number | null>(
    (m, e) => (e.note !== null && (m === null || e.note > m) ? e.note : m),
    null,
  )
  const ligneRang = (Array.isArray(rang) ? rang[0] : rang) as
    | { rang: number; points: number }
    | null
    | undefined

  return c.json({
    serie,
    objectif: objectifDeLaSemaine(comptes.cetteSemaine),
    badges: badgesDe({
      seances: comptes.seances,
      quizTermines: comptes.quizTermines,
      examens: passes.length,
      meilleureNote,
      lotsBoutique: lots ?? 0,
      serie: serie.semaines,
      questionsDuJour: comptes.questionsDuJour,
      defisLabo: comptes.defisLabo,
    }),
    rang: ligneRang?.rang ?? null,
    points: ligneRang?.points ?? 0,
  })
})

/** Les examens blancs publiés, et où en est l'élève sur chacun. */
app.get('/examens', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const [examens, fiche] = await Promise.all([examensDe(userId), ficheEleve(userId)])
  if (!examens) {
    return c.json({ error: 'Les examens blancs n’ont pas pu être lus. Réessayez dans un instant.' }, 503)
  }
  const maintenant = new Date()
  return c.json({
    examens: examens.filter((e) => e.etapes > 0).map((e) => etatDeLExamen(e, maintenant)),
    monExamen: examenDuNiveau(fiche?.level_id),
  })
})

/**
 * Commencer un examen blanc : le serveur note l'heure, une fois.
 *
 * Revenir sur la page rend le même début : le chronomètre ne repart pas à
 * zéro, et les étapes déjà répondues sont sautées.
 */
app.post('/examens/:id/commencer', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)

  const id = c.req.param('id')
  const service = asService()
  const { data: q } = await service
    .from('quizzes')
    .select('id, title, examen, duree_minutes, status')
    .eq('id', id)
    .maybeSingle()
  if (!q || !q.examen || q.status !== 'PUBLISHED') {
    return c.json({ error: 'Cet examen blanc n’est pas ouvert.' }, 404)
  }

  const { error: refus } = await service
    .from('examens_commences')
    .upsert({ quiz_id: id, user_id: userId }, { onConflict: 'quiz_id,user_id', ignoreDuplicates: true })
  if (refus) {
    console.error('[examens] debut', refus.message)
    return c.json({ error: 'L’examen n’a pas pu commencer. Réessayez dans un instant.' }, 503)
  }

  const [{ data: commence }, { data: quiz, error }, examens] = await Promise.all([
    service.from('examens_commences').select('debut').eq('quiz_id', id).eq('user_id', userId).maybeSingle(),
    service.rpc('quiz_a_passer', { p_quiz: id }),
    examensDe(userId),
  ])
  if (error || !quiz) {
    return c.json({ error: 'Les questions n’ont pas pu être lues. Réessayez dans un instant.' }, 503)
  }

  const maintenant = new Date()
  const debut = new Date(String(commence?.debut ?? maintenant.toISOString()))
  const duree = Number(q.duree_minutes)
  const moi = (examens ?? []).find((e) => e.id === id)
  return c.json({
    id,
    titre: q.title,
    examen: q.examen,
    dureeMinutes: duree,
    debut: debut.toISOString(),
    secondesRestantes: secondesRestantes(debut, duree, maintenant),
    dejaRepondues: moi?.repondues ?? 0,
    quiz: await signerImagesDuQuiz(quizServi(quiz)),
  })
})

const examenDuQuizSchema = z.object({
  examen: z.enum(EXAMENS).nullable(),
  dureeMinutes: z.number().int().min(5).max(240).nullable().optional(),
})

/** Faire d'un brouillon de quiz un examen blanc, ou le défaire. */
app.put('/quiz/:id/examen', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const corps = examenDuQuizSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)
  if (corps.data.examen && !dureeValide(corps.data.dureeMinutes)) {
    return c.json({ error: 'Donnez une durée entre 5 et 240 minutes.' }, 400)
  }

  const teacherId = await teacherIdOf(userId)
  if (!teacherId) return c.json({ error: 'Réservé aux professeurs.' }, 403)
  const service = asService()
  const { data: q } = await service
    .from('quizzes')
    .select('teacher_id, status')
    .eq('id', c.req.param('id'))
    .maybeSingle()
  if (!q || q.teacher_id !== teacherId) return c.json({ error: 'Quiz inaccessible.' }, 403)
  if (q.status !== 'DRAFT') {
    return c.json({ error: 'Un examen publié garde sa durée. Retirez-le d’abord du catalogue.' }, 409)
  }

  const { error } = await service
    .from('quizzes')
    .update({
      examen: corps.data.examen,
      duree_minutes: corps.data.examen ? corps.data.dureeMinutes : null,
    })
    .eq('id', c.req.param('id'))
  if (error) {
    console.error('[examens] reglage', error.message)
    return c.json({ error: 'Le réglage n’a pas été enregistré. Réessayez dans un instant.' }, 503)
  }
  return c.json({ examen: corps.data.examen, dureeMinutes: corps.data.dureeMinutes ?? null })
})

const brouillonSchema = z.object({
  examen: z.enum(EXAMENS),
  matiereId: z.string().trim().min(1).max(60),
  matiere: z.string().trim().min(2).max(60),
  questions: z.number().int().min(5).max(20).default(10),
  dureeMinutes: z.number().int().min(5).max(240).default(60),
  consigne: z.string().trim().max(300).optional(),
})

const SCHEMA_EXAMEN = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          reponses: { type: 'array', items: { type: 'string' } },
          juste: { type: 'integer' },
        },
        required: ['question', 'reponses', 'juste'],
      },
    },
  },
  required: ['questions'],
}

/**
 * Le brouillon d'un examen blanc, préparé par l'assistant.
 *
 * Un BROUILLON : il arrive dans les quiz du professeur, qui relit chaque
 * question, corrige et publie. Rien ne part chez un élève sans lui.
 */
app.post('/examens/brouillon', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  if (!gemini) return c.json({ error: 'L’assistant n’est pas configuré sur ce serveur.' }, 503)
  const corps = brouillonSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)
  if (!(await teacherIdOf(userId))) return c.json({ error: 'Réservé aux professeurs.' }, 403)

  const refus = await refusDeFacture(userId)
  if (refus) return c.json({ error: refus }, 429)

  const { examen, matiere, matiereId, questions, dureeMinutes, consigne } = corps.data
  const niveau = examen === 'BEPC' ? '10e année (BEPC)' : 'terminale (BAC)'
  const depart = Date.now()
  let lues: { question: string; reponses: string[]; juste: number }[] = []
  try {
    const reponse = await gemini.examDraft({
      prompt:
        `Matière : ${matiere}. Niveau : ${niveau}. ${questions} questions.`
        + (consigne ? ` Consigne du professeur : ${consigne}` : ''),
      schema: SCHEMA_EXAMEN,
    })
    await journaliser({
      userId,
      feature: 'EXAMEN_BLANC',
      model: reponse.model,
      tokensIn: reponse.tokensIn,
      tokensOut: reponse.tokensOut,
      dureeMs: Date.now() - depart,
    })
    const brut = lireLeJson(reponse.text).questions
    lues = (Array.isArray(brut) ? brut : [])
      .filter((q): q is { question: string; reponses: string[]; juste: number } =>
        Boolean(q) && typeof q.question === 'string' && Array.isArray(q.reponses)
          && Number.isInteger(q.juste) && q.juste >= 0 && q.juste < q.reponses.length)
      .filter((q) => q.reponses.length >= 2 && q.reponses.length <= 8)
      .slice(0, questions)
  } catch (cause) {
    await journaliser({
      userId,
      feature: 'EXAMEN_BLANC',
      model: MODELS.build,
      tokensIn: 0,
      tokensOut: 0,
      dureeMs: Date.now() - depart,
      echec: cause instanceof Error ? cause.message.slice(0, 500) : 'inconnu',
    })
    return c.json({ error: 'Le brouillon n’a pas pu être préparé. Réessayez dans un moment.' }, 502)
  }
  if (lues.length === 0) return c.json({ error: 'Le brouillon est revenu vide. Réessayez.' }, 502)

  const service = asService()
  const { data: quizId, error } = await service.rpc('creer_quiz', {
    p_user: userId,
    p_titre: `${matiere} · examen blanc du ${examen}`.slice(0, 120),
    p_kind: 'QA',
    p_matiere: matiereId,
    p_niveaux: NIVEAU_DE_L_EXAMEN[examen],
  })
  if (error || !quizId) {
    console.error('[examens] brouillon', error?.message)
    return c.json({ error: 'Le brouillon n’a pas pu être enregistré. Réessayez.' }, 503)
  }
  await service
    .from('quizzes')
    .update({ examen, duree_minutes: dureeMinutes })
    .eq('id', String(quizId))

  for (const [i, q] of lues.entries()) {
    const { error: etape } = await service.rpc('enregistrer_etape', {
      p_quiz: String(quizId),
      p_user: userId,
      p_position: i + 1,
      p_secondes: 60,
      p_image: null,
      p_question: q.question.trim().slice(0, 500),
      p_reponses: q.reponses.map((libelle, j) => ({
        libelle: String(libelle).trim().slice(0, 200) || '—',
        correcte: j === q.juste,
      })),
    })
    if (etape) console.error('[examens] etape du brouillon', etape.message)
  }

  return c.json({ quizId: String(quizId), questions: lues.length }, 201)
})

// --- Les questions du jour (0102) ------------------------------------------------

interface QuestionDeLaReserve {
  id: string
  rang: number
  question: string
  reponses: { id: string; libelle: string }[]
  juste: string
  explication: string
}

/** Les trois questions d'un jour, dans l'ordre du tirage. */
async function questionsDe(jour: string): Promise<QuestionDeLaReserve[]> {
  const rangs = rangsDuJour(jour)
  const { data } = await asService()
    .from('banque_du_jour')
    .select('id, rang, question, reponses, juste, explication')
    .in('rang', rangs)
  const lues = (data ?? []) as QuestionDeLaReserve[]
  return rangs.map((r) => lues.find((q) => q.rang === r)).filter((q): q is QuestionDeLaReserve => Boolean(q))
}

/**
 * Les trois questions du jour de l'élève, et ses réponses déjà données.
 *
 * La bonne réponse et l'explication ne sortent que pour une question à
 * laquelle il a répondu.
 */
app.get('/eleve/questions-du-jour', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const jour = new Date().toISOString().slice(0, 10)
  const [questions, { data: deja }] = await Promise.all([
    questionsDe(jour),
    asService().from('reponses_du_jour').select('question_id, juste').eq('user_id', userId).eq('jour', jour),
  ])
  const repondues = new Map(((deja ?? []) as { question_id: string; juste: boolean }[]).map((r) => [r.question_id, r.juste]))
  return c.json({
    jour,
    points: POINTS_PAR_BONNE_REPONSE,
    questions: questions.map((q) => ({
      id: q.id,
      question: q.question,
      reponses: q.reponses,
      ...(repondues.has(q.id)
        ? { repondue: { juste: repondues.get(q.id), correcte: q.juste, explication: q.explication } }
        : {}),
    })),
  })
})

const reponseDuJourSchema = z.object({
  questionId: z.string().trim().min(1).max(60),
  reponseId: z.string().trim().min(1).max(80),
})

/**
 * Répondre à une des trois questions : une fois par jour et par question. Une
 * bonne réponse rapporte 10 points, la première fois pour cette question.
 */
app.post('/eleve/questions-du-jour', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const corps = reponseDuJourSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)

  const jour = new Date().toISOString().slice(0, 10)
  const q = (await questionsDe(jour)).find((x) => x.id === corps.data.questionId)
  if (!q) return c.json({ error: 'Cette question n’est plus celle du jour. Rouvrez l’accueil.' }, 409)

  const service = asService()
  const juste = corps.data.reponseId === q.juste
  const { error } = await service
    .from('reponses_du_jour')
    .insert({ user_id: userId, jour, question_id: q.id, juste })
  if (error) {
    if (/duplicate/i.test(error.message)) {
      return c.json({ error: 'Vous avez déjà répondu à cette question aujourd’hui.' }, 409)
    }
    console.error('[questions du jour] ecriture', error.message)
    return c.json({ error: 'La réponse n’a pas été enregistrée. Réessayez dans un instant.' }, 503)
  }

  // 10 points, la première fois seulement : la référence est unique par élève
  // et par question, et `crediter_points` ne crédite pas deux fois.
  let points = 0
  if (juste) {
    const reference = referenceDesPoints(q.id, userId)
    const { data: deja } = await service.from('point_ledger').select('id').eq('reference', reference).maybeSingle()
    if (!deja) {
      const { error: refus } = await service.rpc('crediter_points', {
        beneficiaire: userId,
        montant: POINTS_PAR_BONNE_REPONSE,
        motif: 'Question du jour réussie',
        cle: reference,
      })
      if (!refus) points = POINTS_PAR_BONNE_REPONSE
      else console.error('[questions du jour] points', refus.message)
    }
  }
  return c.json({ juste, correcte: q.juste, explication: q.explication, points })
})

// --- Deux questions après la séance (0100) --------------------------------------

/**
 * La dernière séance suivie (moins de 48 h) et ses deux questions : celles
 * du quiz rattaché au cours, sinon deux de sa matière. Nul sans séance
 * récente ou sans question à poser.
 */
async function apresSeance(userId: string): Promise<{
  seance: { id: string; titre: string }
  etapes: { step_id: string; question: string; kind: string; reponses: { id: string; libelle: string }[] }[]
} | null> {
  const service = asService()
  const depuis = new Date(Date.now() - 48 * 3_600_000).toISOString()
  const { data: presence } = await service
    .from('session_attendance')
    .select('session_id, minutes, joined_at')
    .eq('user_id', userId)
    .gt('minutes', 0)
    .gte('joined_at', depuis)
    .order('joined_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!presence?.session_id) return null
  const { data: seance } = await service
    .from('live_sessions')
    .select('id, live_courses ( title, quiz_id, subject_id, subjects ( name ) )')
    .eq('id', String(presence.session_id))
    .maybeSingle()
  type Lie = Record<string, unknown> | Record<string, unknown>[] | null
  const cours = one((seance as Record<string, unknown> | null)?.live_courses as Lie)
  if (!cours) return null
  const { data: etapes } = await service.rpc('questions_apres_seance', {
    p_quiz: (cours.quiz_id as string | null) ?? null,
    p_matiere: (cours.subject_id as string | null) ?? null,
    p_graine: String(presence.session_id),
  })
  const liste = (etapes ?? []) as { step_id: string; question: string; kind: string; reponses: { id: string; libelle: string }[] }[]
  if (liste.length === 0) return null
  return {
    seance: {
      id: String(presence.session_id),
      titre: String(one(cours.subjects as Lie)?.name ?? cours.title ?? 'Votre séance'),
    },
    etapes: liste,
  }
}

/*
 * Les fiches d'un cours (21/12, lot 3, migration 0104) : une photo, un PDF
 * ou un texte devient une carte mentale, des fiches, un QCM et un résumé.
 * Le document n'est pas gardé ; seul ce qui en est tiré l'est. Cinq par jour
 * et par compte, sous le plafond mensuel de l'assistant.
 */
const fichesSchema = z
  .object({
    texte: z.string().trim().min(200).max(20000).optional(),
    piece: z
      .object({
        mimeType: z.enum(PIECES_DE_COURS),
        data: z.string().min(1).max(AI_PIECE_MAX),
      })
      .optional(),
  })
  .refine((v) => Boolean(v.texte) !== Boolean(v.piece), { message: 'Un texte ou une pièce, pas les deux.' })

app.post('/fiches', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  if (!gemini) return c.json({ error: 'L’assistant n’est pas configuré sur ce serveur.' }, 503)
  const corps = fichesSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) {
    return c.json({ error: 'Envoyez une photo, un PDF, ou un texte d’au moins quelques lignes.' }, 400)
  }

  const refus = await refusDeFacture(userId)
  if (refus) return c.json({ error: refus }, 429)
  const service = asService()
  const { count } = await service
    .from('fiches_ia')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('cree_le', new Date(Date.now() - 86_400_000).toISOString())
  if ((count ?? 0) >= FICHES_PAR_JOUR) {
    return c.json({ error: `Vous avez préparé ${FICHES_PAR_JOUR} cours en 24 heures. Le compteur repart demain.` }, 429)
  }

  const { texte, piece } = corps.data
  const depart = Date.now()
  let contenu: ReturnType<typeof lireLesFiches> = null
  try {
    const reponse = await gemini.fichesDuCours({ texte, piece, schema: SCHEMA_FICHES })
    await journaliser({
      userId,
      feature: 'FICHES',
      model: reponse.model,
      tokensIn: reponse.tokensIn,
      tokensOut: reponse.tokensOut,
      dureeMs: Date.now() - depart,
    })
    contenu = lireLesFiches(lireLeJson(reponse.text))
  } catch (cause) {
    await journaliser({
      userId,
      feature: 'FICHES',
      model: MODELS.build,
      tokensIn: 0,
      tokensOut: 0,
      dureeMs: Date.now() - depart,
      echec: cause instanceof Error ? cause.message.slice(0, 500) : 'inconnu',
    })
    return c.json({ error: 'Les fiches n’ont pas pu être préparées. Réessayez dans un moment.' }, 502)
  }
  if (!contenu) {
    return c.json({
      error: 'Ce document ne se lit pas comme un cours. Essayez une photo plus nette, ou collez le texte.',
    }, 422)
  }

  const { data, error } = await service
    .from('fiches_ia')
    .insert({
      user_id: userId,
      titre: contenu.titre,
      matiere: contenu.matiere,
      source: texte ? 'texte' : piece?.mimeType === 'application/pdf' ? 'pdf' : 'photo',
      contenu,
    })
    .select('id')
    .single()
  if (error || !data) {
    console.error('[fiches] ecriture', error?.message)
    return c.json({ error: 'Les fiches n’ont pas pu être rangées. Réessayez.' }, 503)
  }
  return c.json({ id: data.id as string }, 201)
})

app.get('/fiches', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const { data, error } = await asService()
    .from('fiches_ia')
    .select('id, titre, matiere, source, cree_le')
    .eq('user_id', userId)
    .order('cree_le', { ascending: false })
    .limit(100)
  if (error) {
    console.error('[fiches] liste', error.message)
    return c.json({ error: 'Vos fiches n’ont pas pu être lues. Réessayez dans un instant.' }, 503)
  }
  return c.json({
    fiches: ((data ?? []) as { id: string; titre: string; matiere: string; source: string; cree_le: string }[])
      .map((f) => ({ id: f.id, titre: f.titre, matiere: f.matiere, source: f.source, creeLe: f.cree_le })),
  })
})

app.get('/fiches/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const { data } = await asService()
    .from('fiches_ia')
    .select('id, titre, matiere, cree_le, contenu')
    .eq('id', c.req.param('id'))
    .eq('user_id', userId)
    .maybeSingle()
  if (!data) return c.json({ error: 'Ces fiches sont introuvables.' }, 404)
  return c.json({
    id: data.id as string,
    titre: data.titre as string,
    matiere: data.matiere as string,
    creeLe: data.cree_le as string,
    contenu: data.contenu,
  })
})

app.delete('/fiches/:id', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const { error } = await asService()
    .from('fiches_ia')
    .delete()
    .eq('id', c.req.param('id'))
    .eq('user_id', userId)
  if (error) {
    console.error('[fiches] suppression', error.message)
    return c.json({ error: 'La suppression n’a pas abouti. Réessayez.' }, 503)
  }
  return c.json({ supprime: true })
})

/*
 * Les laboratoires (21/12) : les défis tournent dans le navigateur ; le
 * serveur crédite les points d'un défi réussi, une fois par défi et par
 * compte, et rend la liste de ceux qui le sont déjà.
 */
app.get('/labo/defis', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const { data, error } = await asService()
    .from('point_ledger')
    .select('reference')
    .eq('owner_id', userId)
    .like('reference', `${LABO}%`)
    // Les défis sont du jour : trois jours suffisent, à vingt défis par jour.
    .gte('created_at', new Date(Date.now() - 3 * 86_400_000).toISOString())
    .limit(200)
  if (error) {
    console.error('[labo] lecture', error.message)
    return c.json({ error: 'Les défis n’ont pas pu être lus. Réessayez dans un instant.' }, 503)
  }
  const faits = ((data ?? []) as { reference: string }[])
    .map((l) => defiDeLaReference(l.reference))
    .filter((d): d is string => d !== null)
  return c.json({ faits })
})

app.post('/labo/defis', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const corps = (await c.req.json().catch(() => ({}))) as { labo?: unknown; defi?: unknown }
  if (!defiConnu(corps.labo, corps.defi)) return c.json({ error: 'Défi inconnu.' }, 400)
  const reference = referenceDuDefi(corps.labo as string, corps.defi as string, userId)

  /*
   * « Déjà crédité ? », le plafond du jour et le crédit : dans une seule
   * fonction, sous un verrou par compte (24/12, migration 0108). Les trois
   * étaient trois requêtes d'ici : lancées ensemble, quatre-vingts demandes
   * lisaient toutes un compte sous le plafond. Le plafond se compte sur le
   * jour du serveur, pas sur celui qu'écrit le téléphone dans l'identifiant.
   */
  const { data, error } = await asService().rpc('crediter_defi_de_labo', {
    p_user: userId,
    p_reference: reference,
    p_points: POINTS_PAR_DEFI,
    p_plafond: PLAFOND_PAR_JOUR,
  })
  if (error) {
    console.error('[labo] points', error.message)
    return c.json({ error: 'Les points n’ont pas pu être crédités. Réessayez.' }, 503)
  }
  return c.json(data)
})

app.get('/eleve/apres-seance', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const r = await apresSeance(userId)
  if (!r) return c.json({ seance: null, etapes: [] })
  return c.json({
    seance: r.seance,
    etapes: r.etapes.map((e) => ({ etapeId: e.step_id, question: e.question, kind: e.kind, reponses: e.reponses })),
  })
})

const reponseApresSeanceSchema = z.object({
  etapeId: z.string().trim().min(1).max(120),
  cochees: z.array(z.string().trim().min(1).max(120)).min(1).max(8),
})

/** Corriger une des deux questions : rien n'est inscrit dans le quiz d'origine. */
app.post('/eleve/apres-seance/corriger', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const corps = reponseApresSeanceSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)
  const r = await apresSeance(userId)
  if (!r || !r.etapes.some((e) => e.step_id === corps.data.etapeId)) {
    return c.json({ error: 'Cette question n’est plus proposée.' }, 409)
  }
  const { data, error } = await asService().rpc('corriger_etape', {
    p_etape: corps.data.etapeId,
    p_cochees: corps.data.cochees,
  })
  if (error || !data) {
    console.error('[apres seance] correction', error?.message)
    return c.json({ error: 'La correction n’a pas abouti. Réessayez dans un instant.' }, 503)
  }
  return c.json(data)
})

// --- Le rapport de la semaine aux parents ------------------------------------

async function rapportDe(userId: string, maintenant: Date): Promise<Rapport> {
  const service = asService()
  const semaine = lundiDe(maintenant)
  const debut = new Date(`${semaine}T00:00:00Z`)
  const fin = new Date(`${ajouterSemaines(semaine, 1)}T00:00:00Z`)

  const [{ data: profil }, { data: presences }, lignes, examens, { data: rang }, fiche] =
    await Promise.all([
      service.from('profiles').select('first_name').eq('id', userId).maybeSingle(),
      service
        .from('session_attendance')
        .select('session_id, minutes')
        .eq('user_id', userId)
        .gte('joined_at', debut.toISOString())
        .lt('joined_at', fin.toISOString()),
      activitesDe(userId, new Date(maintenant.getTime() - SIX_MOIS)),
      examensDe(userId),
      service.rpc('rang_de_l_eleve', { qui: userId }),
      ficheEleve(userId),
    ])

  const comptes = compterActivites(lignes, maintenant)
  const quizDeLaSemaine = lignes.filter(
    (l) => l.reference?.startsWith('quiz:') && l.created_at >= debut.toISOString(),
  ).length
  const examensDeLaSemaine = (examens ?? [])
    .map((e) => ({ e, etat: etatDeLExamen(e, maintenant) }))
    .filter(({ e, etat }) => etat.termine && e.fini_le && e.fini_le >= debut.toISOString())
    .map(({ e, etat }) => ({ titre: e.titre, examen: e.examen, note: etat.note ?? 0 }))

  let prochaineSeance: Rapport['prochaineSeance'] = null
  if (fiche) {
    const { data: places } = await service
      .from('session_enrolments')
      .select('live_sessions ( starts_at, status, live_courses ( title ) )')
      .eq('student_id', fiche.id)
      .eq('status', 'CONFIRMED')
      .limit(50)
    type Lie = Record<string, unknown> | Record<string, unknown>[] | null
    const avenir = (places ?? [])
      .map((p) => one((p as Record<string, unknown>).live_sessions as Lie))
      .filter((s): s is Record<string, unknown> =>
        Boolean(s) && s!.status === 'PLANNED' && String(s!.starts_at) > maintenant.toISOString())
      .sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)))[0]
    if (avenir) {
      prochaineSeance = {
        titre: String(one(avenir.live_courses as Lie)?.title ?? 'Séance en direct'),
        debut: String(avenir.starts_at),
      }
    }
  }

  const ligneRang = (Array.isArray(rang) ? rang[0] : rang) as { rang: number } | null | undefined
  const minutes = ((presences ?? []) as { session_id: string; minutes: number | null }[])
  return {
    prenom: String(profil?.first_name ?? '').trim() || 'votre enfant',
    semaine,
    minutes: minutes.reduce((total, p) => total + (p.minutes ?? 0), 0),
    seances: new Set(minutes.map((p) => p.session_id)).size,
    quiz: quizDeLaSemaine,
    examens: examensDeLaSemaine,
    serie: calculerSerie(comptes.semainesActives, maintenant).semaines,
    rang: ligneRang?.rang ?? null,
    prochaineSeance,
  }
}

async function jetonDuParent(userId: string, renouveler = false): Promise<string | null> {
  const service = asService()
  if (!renouveler) {
    const { data } = await service.from('liens_parents').select('jeton').eq('user_id', userId).maybeSingle()
    if (data?.jeton) return String(data.jeton)
  }
  const jeton = jetonNeuf()
  const { error } = await service
    .from('liens_parents')
    .upsert({ user_id: userId, jeton, cree_le: new Date().toISOString() }, { onConflict: 'user_id' })
  if (error) {
    console.error('[rapport] jeton', error.message)
    return null
  }
  return jeton
}

/** Le rapport de l'élève connecté, son lien et le message prêt à envoyer. */
app.get('/eleve/rapport', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const jeton = await jetonDuParent(userId)
  if (!jeton) return c.json({ error: 'Le lien n’a pas pu être préparé. Réessayez dans un instant.' }, 503)
  const rapport = await rapportDe(userId, new Date())
  const lien = `${SITE_PUBLIC}/r/${jeton}`
  return c.json({ rapport, lignes: lignesDuRapport(rapport), periode: periodeEnMots(rapport.semaine), lien, message: texteWhatsApp(rapport, lien) })
})

/** Changer de lien : l'ancien ne montre plus rien. */
app.post('/eleve/rapport/nouveau-lien', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const jeton = await jetonDuParent(userId, true)
  if (!jeton) return c.json({ error: 'Le lien n’a pas pu être changé. Réessayez dans un instant.' }, 503)
  return c.json({ lien: `${SITE_PUBLIC}/r/${jeton}` })
})

/**
 * Le rapport, lu par le parent, sans compte.
 *
 * Le jeton est le seul droit d'accès : 24 caractères tirés au hasard, que
 * l'élève peut changer. Le prénom seul, jamais le nom ni le numéro.
 */
app.get('/rapport/:jeton', async (c) => {
  const jeton = c.req.param('jeton')
  if (!jetonValide(jeton)) return c.json({ error: 'Ce lien n’existe pas.' }, 404)
  const { data } = await asService().from('liens_parents').select('user_id').eq('jeton', jeton).maybeSingle()
  if (!data?.user_id) {
    return c.json({ error: 'Ce lien n’est plus valable. Demandez le nouveau à votre enfant.' }, 404)
  }
  const rapport = await rapportDe(String(data.user_id), new Date())
  c.header('Cache-Control', 'private, max-age=300')
  return c.json({ rapport, lignes: lignesDuRapport(rapport), periode: periodeEnMots(rapport.semaine) })
})

// --- Les relances ---------------------------------------------------------------

/**
 * Le passage des relances : appelé par le cron tous les quarts d'heure, il
 * n'agit qu'à 9 h (relances) et le dimanche à 18 h (rapport). Les
 * identifiants se déduisent : repasser n'écrit aucun doublon.
 */
app.post('/relances', async (c) => {
  const cle = c.req.header('X-Service-Key')
  if (!cle || cle !== process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return c.json({ error: 'Non autorisé.' }, 401)
  }
  const maintenant = new Date(c.req.query('maintenant') ?? Date.now())
  const relances = heureDesRelances(maintenant)
  const rapport = heureDuRapport(maintenant)
  if (!relances && !rapport) return c.json({ relances: 0, rapports: 0 })

  const service = asService()
  const [comptes, activites, fiches] = await Promise.all([
    parPages<{ id: string; created_at: string }>((de, a) =>
      service.from('profiles').select('id, created_at').eq('role', 'STUDENT').order('id').range(de, a)),
    parPages<{ owner_id: string; reference: string | null; created_at: string }>((de, a) =>
      service
        .from('point_ledger')
        .select('owner_id, reference, created_at')
        .gte('created_at', new Date(maintenant.getTime() - SIX_MOIS).toISOString())
        .or('reference.like.quiz:*,reference.like.seance:*')
        .order('id')
        .range(de, a), 200_000),
    parPages<{ user_id: string; level_id: string | null }>((de, a) =>
      service.from('students').select('user_id, level_id').order('id').range(de, a)),
  ])

  const questions = await parPages<{ user_id: string; jour: string; repondu_le: string }>((de, a) =>
    service
      .from('reponses_du_jour')
      .select('user_id, jour, repondu_le')
      .gte('jour', new Date(maintenant.getTime() - SIX_MOIS).toISOString().slice(0, 10))
      .order('repondu_le')
      .range(de, a), 200_000)
  for (const q of questions) {
    activites.push({ owner_id: q.user_id, reference: `${QUESTION_DU_JOUR}${q.jour}`, created_at: q.repondu_le })
  }

  const parEleve = new Map<string, { reference: string | null; created_at: string }[]>()
  for (const l of activites) {
    const liste = parEleve.get(l.owner_id) ?? []
    liste.push(l)
    parEleve.set(l.owner_id, liste)
  }

  const ecrire: Record<string, unknown>[] = []
  if (relances) {
    const niveaux = new Map(
      fiches.map((f) => [f.user_id, f.level_id]),
    )
    // Les examens publiés, et qui les a déjà passés.
    const { data: examens } = await service
      .from('quizzes')
      .select('id, examen')
      .not('examen', 'is', null)
      .eq('status', 'PUBLISHED')
      .limit(500)
    const listeExamens = (examens ?? []) as { id: string; examen: Examen }[]
    const passes = listeExamens.length
      ? await parPages<{ user_id: string; quiz_id: string }>((de, a) =>
          service
            .from('quiz_attempts')
            .select('user_id, quiz_id')
            .in('quiz_id', listeExamens.map((e) => e.id))
            .order('user_id')
            .range(de, a), 200_000)
      : []
    const dejaPasses = new Set(passes.map((p) => `${p.user_id}:${p.quiz_id}`))

    for (const compte of comptes) {
      const lignes = parEleve.get(compte.id) ?? []
      const comptesDeLEleve = compterActivites(lignes, maintenant)
      const examen = examenDuNiveau(niveaux.get(compte.id))
      const enAttente = examen
        && listeExamens.some((e) => e.examen === examen && !dejaPasses.has(`${compte.id}:${e.id}`))
      const relance = relanceDuJour(
        {
          userId: compte.id,
          creeLe: new Date(compte.created_at),
          derniereActivite: lignes.length
            ? new Date(lignes.map((l) => l.created_at).sort().at(-1)!)
            : null,
          serie: calculerSerie(comptesDeLEleve.semainesActives, maintenant),
          examenEnAttente: enAttente ? examen : null,
        },
        maintenant,
      )
      if (relance) ecrire.push({ ...relance })
    }
  }

  let rapports = 0
  if (rapport) {
    const quatreSemaines = new Date(maintenant.getTime() - 28 * 24 * 3_600_000).toISOString()
    for (const [userId, lignes] of parEleve) {
      if (lignes.some((l) => l.created_at >= quatreSemaines)) {
        ecrire.push(notificationDuRapport(userId, maintenant))
        rapports += 1
      }
    }
  }

  // `?essai=1` : tout est calculé, rien n'est écrit. C'est ainsi qu'on
  // éprouve le passage sans prévenir de vrais élèves.
  if (c.req.query('essai') === '1') {
    return c.json({ essai: true, relances: ecrire.length - rapports, rapports })
  }

  if (ecrire.length > 0) {
    for (let i = 0; i < ecrire.length; i += 500) {
      const { error } = await service
        .from('notifications')
        .upsert(ecrire.slice(i, i + 500), { onConflict: 'id', ignoreDuplicates: true })
      if (error) {
        console.error('[relances] ecriture', error.message)
        return c.json({ error: 'Les relances n’ont pas pu être écrites.' }, 503)
      }
    }
  }
  return c.json({ relances: ecrire.length - rapports, rapports })
})

// --- Les Olympiades EduQuali ----------------------------------------------------

interface Saison { id: string; titre: string; debut: string; fin: string }

/** La saison en cours, sinon la prochaine, sinon la dernière. */
async function saisonCourante(
  maintenant: Date,
  service = asService(),
): Promise<Saison | null> {
  const { data } = await service
    .from('olympiades_saisons')
    .select('id, titre, debut, fin')
    .order('debut', { ascending: true })
  const saisons = (data ?? []) as Saison[]
  const jour = maintenant.toISOString().slice(0, 10)
  return saisons.find((s) => s.fin >= jour) ?? saisons.at(-1) ?? null
}

interface EpreuveLue {
  id: string
  semaine: string
  examen: Examen
  quiz_id: string
  titre: string
  /** Relue par un professeur et publiée : sinon, l'élève ne la voit pas. */
  publiee: boolean
}

async function epreuvesDe(saisonId: string): Promise<EpreuveLue[]> {
  const { data } = await asService()
    .from('olympiades_epreuves')
    .select('id, semaine, examen, quiz_id, quizzes ( title, status )')
    .eq('saison_id', saisonId)
    .order('semaine', { ascending: true })
  type Lie = Record<string, unknown> | Record<string, unknown>[] | null
  return ((data ?? []) as Record<string, unknown>[]).map((e) => ({
    id: String(e.id),
    semaine: String(e.semaine),
    examen: e.examen as Examen,
    quiz_id: String(e.quiz_id),
    titre: String(one(e.quizzes as Lie)?.title ?? 'Épreuve'),
    publiee: one(e.quizzes as Lie)?.status === 'PUBLISHED',
  }))
}

/**
 * Les équipes de chaque examen : qui court avec qui.
 *
 * Un élève d'une école inscrite court avec sa classe ; les autres avec leur
 * ville. Seuls les élèves qui préparent l'examen comptent dans le relais.
 */
async function equipesDeLaSaison(saisonId: string): Promise<{
  parExamen: Record<Examen, Map<string, { equipe: Equipe; membres: string[] }>>
  equipeDe: Map<string, Equipe>
}> {
  /*
   * Depuis le 25/12 (0113) : une équipe par école de Conakry, faite des dix
   * élèves qu'elle a choisis. Chacun passe l'épreuve de son examen ; le
   * relais se compte sur la part de l'équipe qui passe cet examen (8 sur 10,
   * en proportion). L'ancienne composition (classes, villes) est gardée
   * dessous, appelée seulement si aucune sélection n'existe encore.
   */
  const service = asService()
  const { data: choisis } = await service
    .from('olympiades_selection')
    .select('student_user_id, institution_id, institutions ( name ), institution_class_students ( institution_classes ( level_id ) )')
    .eq('saison_id', saisonId)
  if ((choisis ?? []).length > 0) {
    type Lie = Record<string, unknown> | Record<string, unknown>[] | null
    const lignes = (choisis ?? []) as Record<string, unknown>[]
    const ids = lignes.map((l) => String(l.student_user_id))
    const { data: niveaux } = await service.from('students').select('user_id, level_id').in('user_id', ids)
    const niveauDe = new Map(((niveaux ?? []) as { user_id: string; level_id: string | null }[]).map((n) => [n.user_id, n.level_id]))
    const parExamen: Record<Examen, Map<string, { equipe: Equipe; membres: string[] }>> = { BEPC: new Map(), BAC: new Map() }
    const equipeDeLEleve = new Map<string, Equipe>()
    for (const l of lignes) {
      const userId = String(l.student_user_id)
      const classe = one(one(l.institution_class_students as Lie)?.institution_classes as Lie)
      const examen = examenDuNiveau(niveauDe.get(userId) ?? (classe?.level_id as string | null) ?? null)
      const equipe = equipeDeLEcole(String(l.institution_id), String(one(l.institutions as Lie)?.name ?? ''))
      equipeDeLEleve.set(userId, equipe)
      if (!examen) continue
      const groupe = parExamen[examen].get(equipe.cle) ?? { equipe, membres: [] }
      groupe.membres.push(userId)
      parExamen[examen].set(equipe.cle, groupe)
    }
    return { parExamen, equipeDe: equipeDeLEleve }
  }
  // Seuls les élèves qui ont dit « je participe » courent (0101).
  const participants = new Set(
    (await parPages<{ user_id: string }>((de, a) =>
      service
        .from('olympiades_participants')
        .select('user_id')
        .eq('saison_id', saisonId)
        .eq('inscrit', true)
        .order('user_id')
        .range(de, a))).map((p) => p.user_id),
  )
  const [fiches, { data: inscrites }, membres] = await Promise.all([
    // Dans l'ordre d'inscription : un nouveau rejoint la dernière équipe de
    // sa ville, et les équipes existantes ne bougent pas.
    parPages<{ user_id: string | null; level_id: string | null; city: string | null }>((de, a) =>
      service
        .from('students')
        .select('user_id, level_id, city')
        .order('created_at', { ascending: true })
        .order('id')
        .range(de, a)),
    service.from('olympiades_inscriptions').select('institution_id').eq('saison_id', saisonId),
    parPages<Record<string, unknown>>((de, a) =>
      service
        .from('institution_class_students')
        .select('student_user_id, institution_classes ( id, name, level_id, institution_id, institutions ( name ) )')
        .eq('status', 'ACTIVE')
        .not('student_user_id', 'is', null)
        .order('id')
        .range(de, a)),
  ])
  const ecoles = new Set(((inscrites ?? []) as { institution_id: string }[]).map((i) => i.institution_id))
  type Lie = Record<string, unknown> | Record<string, unknown>[] | null
  const classeDe = new Map<string, { id: string; nom: string; niveau: string | null; ecoleId: string; ecoleNom: string }>()
  for (const ligne of membres) {
    const classe = one(ligne.institution_classes as Lie)
    if (!classe || !ecoles.has(String(classe.institution_id))) continue
    classeDe.set(String(ligne.student_user_id), {
      id: String(classe.id),
      nom: String(classe.name),
      niveau: (classe.level_id as string | null) ?? null,
      ecoleId: String(classe.institution_id),
      ecoleNom: String(one(classe.institutions as Lie)?.name ?? ''),
    })
  }

  const parExamen: Record<Examen, Map<string, { equipe: Equipe; membres: string[] }>> = {
    BEPC: new Map(),
    BAC: new Map(),
  }
  const equipeDeLEleve = new Map<string, Equipe>()
  const ajouter = (userId: string, examen: Examen, equipe: Equipe) => {
    equipeDeLEleve.set(userId, equipe)
    const groupe = parExamen[examen].get(equipe.cle) ?? { equipe, membres: [] }
    groupe.membres.push(userId)
    parExamen[examen].set(equipe.cle, groupe)
  }

  // Les élèves d'une école inscrite : leur classe.
  const parVille = new Map<string, { userId: string; ville: string | null; examen: Examen }[]>()
  for (const fiche of fiches) {
    if (!fiche.user_id || !participants.has(fiche.user_id)) continue
    const classe = classeDe.get(fiche.user_id)
    const examen = examenDuNiveau(fiche.level_id ?? classe?.niveau)
    if (!examen) continue
    if (classe) {
      ajouter(fiche.user_id, examen, equipeDe({
        classeId: classe.id,
        classeNom: classe.nom,
        ecoleId: classe.ecoleId,
        ecoleNom: classe.ecoleNom,
      }))
      continue
    }
    const cle = `${examen}|${cleDeVille(fiche.city)}`
    const liste = parVille.get(cle) ?? []
    liste.push({ userId: fiche.user_id, ville: fiche.city, examen })
    parVille.set(cle, liste)
  }

  // Les autres : par ville et par examen, quinze au plus par équipe.
  for (const liste of parVille.values()) {
    liste.forEach((eleve, rang) =>
      ajouter(eleve.userId, eleve.examen, equipeDeVille(eleve.ville, eleve.examen, rang, liste.length)))
  }
  return { parExamen, equipeDe: equipeDeLEleve }
}

/** Les notes sur 20 de ceux qui ont TERMINÉ l'épreuve dans sa semaine. */
async function notesDeLEpreuve(e: EpreuveLue): Promise<Map<string, number>> {
  const { data } = await asService().rpc('tentatives_du_quiz', {
    p_quiz: e.quiz_id,
    p_depuis: `${e.semaine}T00:00:00Z`,
    p_jusqua: `${ajouterSemaines(e.semaine, 1)}T00:00:00Z`,
  })
  const notes = new Map<string, number>()
  for (const t of (data ?? []) as { user_id: string; repondues: number; justes: number; etapes: number }[]) {
    if (t.etapes > 0 && t.repondues >= t.etapes) notes.set(t.user_id, noteSur20(t.justes, t.etapes))
  }
  return notes
}

async function resultatsDeLaSaison(saison: Saison, maintenant: Date) {
  const [epreuves, equipes, { count: inscrites }] = await Promise.all([
    epreuvesDe(saison.id),
    equipesDeLaSaison(saison.id),
    asService()
      .from('olympiades_inscriptions')
      .select('institution_id', { count: 'exact', head: true })
      .eq('saison_id', saison.id),
  ])
  const cetteSemaine = lundiDe(maintenant)
  const terminees = epreuves.filter((e) => e.semaine < cetteSemaine)
  const resultats: ResultatDEquipe[][] = []
  for (const e of terminees) {
    resultats.push(resultatsDEpreuve(equipes.parExamen[e.examen], await notesDeLEpreuve(e)))
  }
  return { epreuves, equipes, resultats, inscrites: inscrites ?? 0, cetteSemaine }
}

/**
 * Les Olympiades, pour tout le monde : la saison, les épreuves, le tableau
 * des médailles des équipes et des écoles. Aucun nom d'élève.
 */
app.get('/olympiades', async (c) => {
  const maintenant = new Date()
  // La clé de service : des totaux par équipe, jamais une ligne d'élève.
  const saison = await saisonCourante(maintenant, asService())
  if (!saison) return c.json({ saison: null, epreuves: [], tableau: [], ecoles: [], tour: TOUR_DE_GUINEE, relais: RELAIS, ecolesInscrites: 0, semaine: null })
  const r = await resultatsDeLaSaison(saison, maintenant)
  c.header('Cache-Control', 'public, max-age=600')
  return c.json({
    saison,
    semaine: semaineDeLaSaison(saison.debut, saison.fin, maintenant),
    epreuves: r.epreuves.map((e) => ({
      id: e.id,
      semaine: e.semaine,
      examen: e.examen,
      titre: e.titre,
      etat: e.semaine < r.cetteSemaine ? 'TERMINEE' : e.semaine === r.cetteSemaine ? 'EN_COURS' : 'A_VENIR',
    })),
    tableau: tableauDesMedailles(r.resultats).slice(0, 20),
    ecoles: tableauDesMedailles(r.resultats, true).slice(0, 20),
    tour: TOUR_DE_GUINEE,
    relais: RELAIS,
    ecolesInscrites: r.inscrites,
  })
})

/**
 * Les Olympiades, vues du compte connecté.
 *
 * L'élève : son équipe, l'épreuve de la semaine, où en est le relais, la
 * ville atteinte. L'école : inscrite ou non.
 */
app.get('/olympiades/moi', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const maintenant = new Date()
  const saison = await saisonCourante(maintenant)
  if (!saison) return c.json({ saison: null })

  const institutionId = await institutionIdOf(userId)
  if (institutionId) {
    const service = asService()
    const [{ data }, { data: ecole }, { data: choisis }, { data: eleves }] = await Promise.all([
      service.from('olympiades_inscriptions').select('inscrite_le').eq('saison_id', saison.id).eq('institution_id', institutionId).maybeSingle(),
      service.from('institutions').select('city, district').eq('id', institutionId).maybeSingle(),
      service.from('olympiades_selection').select('class_student_id').eq('saison_id', saison.id).eq('institution_id', institutionId),
      service
        .from('institution_class_students')
        .select('id, student_name, student_user_id, institution_classes!inner ( name, level_id, institution_id )')
        .eq('institution_classes.institution_id', institutionId)
        .eq('status', 'ACTIVE')
        .order('student_name')
        .limit(500),
    ])
    type Lie = Record<string, unknown> | Record<string, unknown>[] | null
    const dejaChoisis = new Set(((choisis ?? []) as { class_student_id: string }[]).map((x) => x.class_student_id))
    return c.json({
      saison,
      ecole: {
        inscrite: Boolean(data) && dejaChoisis.size > 0,
        // Conakry d'abord (25/12) : la ville de l'école, ou l'une de ses communes.
        aConakry: aConakry(ecole?.city as string | null, ecole?.district as string | null),
        ville: (ecole?.city as string | null) ?? null,
        aChoisir: ELEVES_PAR_ECOLE,
        // Les élèves des classes de l'école, avec leur classe ; sans compte, ils ne peuvent pas courir.
        eleves: ((eleves ?? []) as Record<string, unknown>[]).map((e) => {
          const classe = one(e.institution_classes as Lie)
          return {
            id: String(e.id),
            nom: String(e.student_name ?? ''),
            classe: String(classe?.name ?? ''),
            examen: examenDuNiveau((classe?.level_id as string | null) ?? null),
            compte: e.student_user_id !== null,
            choisi: dejaChoisis.has(String(e.id)),
          }
        }),
      },
    })
  }

  const [r, { data: reponse }] = await Promise.all([
    resultatsDeLaSaison(saison, maintenant),
    asService()
      .from('olympiades_participants')
      .select('inscrit')
      .eq('saison_id', saison.id)
      .eq('user_id', userId)
      .maybeSingle(),
  ])
  const inscrit = reponse ? Boolean(reponse.inscrit) : null
  const participation = {
    inscrit,
    // Une seule fois : tant qu'il n'a pas répondu, et dans la fenêtre.
    aDemander: inscrit === null && fenetreDInscription(saison.debut, maintenant) && r.equipes.equipeDe.has(userId),
  }
  // Choisi par son école (0113) : c'est elle qui l'inscrit, pas un « oui » de sa part.
  const equipe = r.equipes.equipeDe.get(userId) ?? null
  const fiche = await ficheEleve(userId)
  const examen = examenDuNiveau(fiche?.level_id)
  const epreuve = r.epreuves.find(
    (e) => e.semaine === r.cetteSemaine && e.examen === examen && e.publiee,
  ) ?? null
  const groupe = equipe && examen ? r.equipes.parExamen[examen].get(equipe.cle) : undefined

  let maNote: number | null = null
  let participants = 0
  if (epreuve && groupe) {
    const notes = await notesDeLEpreuve(epreuve)
    maNote = notes.get(userId) ?? null
    participants = groupe.membres.filter((m) => notes.has(m)).length
  }
  const ligne = equipe ? tableauDesMedailles(r.resultats).find((l) => l.cle === equipe.cle) : undefined

  return c.json({
    saison,
    semaine: semaineDeLaSaison(saison.debut, saison.fin, maintenant),
    examen,
    equipe: equipe
      ? {
          nom: equipe.nom,
          membres: groupe?.membres.length ?? 0,
          participants,
          relais: relaisComplet(participants, groupe?.membres.length ?? 0),
          or: ligne?.or ?? 0,
          argent: ligne?.argent ?? 0,
          bronze: ligne?.bronze ?? 0,
          etapes: ligne?.etapes ?? 0,
          ville: villeDuTour(ligne?.etapes ?? 0),
        }
      : null,
    epreuve: epreuve && equipe
      ? { quizId: epreuve.quiz_id, titre: epreuve.titre, faite: maNote !== null, note: maNote }
      : null,
    relais: RELAIS,
    participation,
  })
})

const participationSchema = z.object({ inscrit: z.boolean() })

/** « Je participe » ou « Pas cette saison » : la réponse de l'élève (0101). */
app.post('/olympiades/participation', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const corps = participationSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)
  const saison = await saisonCourante(new Date())
  if (!saison) return c.json({ error: 'Aucune saison n’est ouverte.' }, 409)
  const { error } = await asService()
    .from('olympiades_participants')
    .upsert(
      { saison_id: saison.id, user_id: userId, inscrit: corps.data.inscrit, repondu_le: new Date().toISOString() },
      { onConflict: 'saison_id,user_id' },
    )
  if (error) {
    console.error('[olympiades] participation', error.message)
    return c.json({ error: 'Votre réponse n’a pas été enregistrée. Réessayez dans un instant.' }, 503)
  }
  return c.json({ saison: saison.id, inscrit: corps.data.inscrit })
})

/** Inscrire son école à la saison : ses classes deviennent des équipes. */
app.post('/olympiades/inscription', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  const institutionId = await institutionIdOf(userId)
  if (!institutionId) return c.json({ error: 'Réservé aux écoles.' }, 403)
  const saison = await saisonCourante(new Date())
  if (!saison) return c.json({ error: 'Aucune saison n’est ouverte.' }, 409)

  // Conakry d'abord (25/12) : les autres villes viendront à une prochaine saison.
  const { data: ecole } = await asService().from('institutions').select('city, district').eq('id', institutionId).maybeSingle()
  if (!aConakry(ecole?.city as string | null, ecole?.district as string | null)) {
    return c.json({ error: 'La saison 1 des Olympiades se court à Conakry. Votre école pourra s’inscrire à une prochaine saison.' }, 409)
  }

  // Dix élèves, choisis par l'école (0113).
  const corps = z.object({ eleves: z.array(z.string().min(1).max(64)).length(ELEVES_PAR_ECOLE) }).safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: `Choisissez exactement ${ELEVES_PAR_ECOLE} élèves.` }, 400)

  const { error } = await asService().rpc('choisir_les_dix', {
    p_saison: saison.id,
    p_institution: institutionId,
    p_eleves: corps.data.eleves,
  })
  if (error) {
    if (error.code === '23505') return c.json({ error: 'Un de ces élèves court déjà pour une autre école.' }, 409)
    if (error.code === '22023') return c.json({ error: 'Choisissez dix élèves différents, inscrits dans vos classes et qui ont un compte.' }, 400)
    console.error('[olympiades] inscription', error.message)
    return c.json({ error: 'L’inscription n’a pas abouti. Réessayez dans un instant.' }, 503)
  }
  return c.json({ saison, inscrite: true, eleves: ELEVES_PAR_ECOLE })
})

/**
 * Le passage d'un quiz est-il ouvert ? Publié, et une épreuve des Olympiades
 * dans sa semaine (20/12). Rend le refus, ou nul.
 */
async function verrouDuQuiz(
  quizId: string,
  maintenant: Date,
): Promise<{ statut: 404 | 409; message: string } | null> {
  const [{ data: q }, { data: e }] = await Promise.all([
    asService().from('quizzes').select('status').eq('id', quizId).maybeSingle(),
    asService().from('olympiades_epreuves').select('semaine').eq('quiz_id', quizId).maybeSingle(),
  ])
  if (q && q.status !== 'PUBLISHED') return { statut: 404, message: 'Ce quiz n’est pas publié.' }
  if (e?.semaine && !dansLaSemaine(String(e.semaine), maintenant)) {
    return { statut: 409, message: semaineDeLEpreuve(String(e.semaine)) }
  }
  return null
}

/** « Cette épreuve se passe du lundi 11 au dimanche 17 janvier. » */
function semaineDeLEpreuve(semaine: string): string {
  return `Cette épreuve se passe ${periodeEnMots(semaine)}.`
}

/**
 * Le contenu d'EduQuali à relire (20/12) : examens blancs et épreuves,
 * questions et corrections. L'équipe seulement ; un professeur relit, puis
 * l'équipe publie.
 */
app.get('/admin/contenus', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  if (!(await operateurOf(userId))) return c.json({ error: 'Réservé à l’équipe EduQuali.' }, 403)
  const { data, error } = await asService().rpc('contenus_a_relire')
  if (error) {
    console.error('[contenus] lecture', error.message)
    return c.json({ error: 'Le contenu n’a pas pu être lu. Réessayez dans un instant.' }, 503)
  }
  return c.json({ contenus: data ?? [] })
})

/**
 * Publier un contenu relu. Un examen blanc entre au catalogue de sa page ;
 * une épreuve reste hors catalogue, et s'ouvre pendant sa semaine.
 */
app.post('/admin/contenus/:id/publier', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  if (!(await operateurOf(userId))) return c.json({ error: 'Réservé à l’équipe EduQuali.' }, 403)
  const id = c.req.param('id')
  const service = asService()
  const [{ data: q }, { data: e }] = await Promise.all([
    service.from('quizzes').select('teacher_id').eq('id', id).maybeSingle(),
    service.from('olympiades_epreuves').select('semaine').eq('quiz_id', id).maybeSingle(),
  ])
  if (!q || q.teacher_id !== null) return c.json({ error: 'Ce contenu n’est pas celui d’EduQuali.' }, 404)
  const { error } = await service
    .from('quizzes')
    .update({ status: 'PUBLISHED', visibility: e ? 'PRIVATE' : 'PUBLIC' })
    .eq('id', id)
  if (error) {
    console.error('[contenus] publication', error.message)
    return c.json({ error: 'La publication n’a pas abouti. Réessayez dans un instant.' }, 503)
  }
  return c.json({ id, status: 'PUBLISHED' })
})

const epreuveSchema = z.object({
  semaine: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  examen: z.enum(EXAMENS),
  quizId: z.string().trim().min(1).max(80),
})

/** Programmer l'épreuve d'une semaine : la maison seulement. */
app.post('/olympiades/epreuves', async (c) => {
  const userId = c.get('userId')
  if (!userId) return c.json({ error: 'Connectez-vous.' }, 401)
  if (!(await operateurOf(userId))) return c.json({ error: 'Réservé à l’équipe EduQuali.' }, 403)
  const corps = epreuveSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!corps.success) return c.json({ error: 'Demande illisible.' }, 400)
  const { semaine, examen, quizId } = corps.data
  if (lundiDe(new Date(`${semaine}T12:00:00Z`)) !== semaine) {
    return c.json({ error: 'Une épreuve commence un lundi.' }, 400)
  }
  const saison = await saisonCourante(new Date())
  if (!saison || semaine < saison.debut || semaine > saison.fin) {
    return c.json({ error: 'Cette semaine n’est pas dans la saison.' }, 400)
  }
  const service = asService()
  const [{ data: q }, { count: tentatives }, { data: deja }] = await Promise.all([
    service.from('quizzes').select('status').eq('id', quizId).maybeSingle(),
    service.from('quiz_attempts').select('user_id', { count: 'exact', head: true }).eq('quiz_id', quizId),
    service.from('olympiades_epreuves').select('semaine').eq('quiz_id', quizId).maybeSingle(),
  ])
  if (!q) return c.json({ error: 'Ce quiz n’existe pas.' }, 404)
  // Un quiz déjà passé ne compterait pour personne : la première réponse
  // reste, datée hors de la semaine.
  if ((tentatives ?? 0) > 0) {
    return c.json({ error: 'Ce quiz a déjà été passé. Choisissez-en un neuf.' }, 409)
  }
  if (deja && deja.semaine !== semaine) {
    return c.json({ error: 'Ce quiz est déjà l’épreuve d’une autre semaine.' }, 409)
  }
  // Hors du catalogue : l'épreuve ne s'ouvre que depuis les Olympiades.
  await service.from('quizzes').update({ visibility: 'PRIVATE' }).eq('id', quizId)
  const { error } = await service
    .from('olympiades_epreuves')
    .upsert({ saison_id: saison.id, semaine, examen, quiz_id: quizId }, { onConflict: 'saison_id,semaine,examen' })
  if (error) {
    console.error('[olympiades] epreuve', error.message)
    return c.json({ error: 'L’épreuve n’a pas été programmée. Réessayez dans un instant.' }, 503)
  }
  return c.json({ semaine, examen, quizId }, 201)
})

export { app }

export const GET = handle(app)
export const POST = handle(app)
export const PATCH = handle(app)
export const DELETE = handle(app)
export default handle(app)
