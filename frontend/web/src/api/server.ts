import { avancement, bornesDeLaPartie } from '../lib/envoi'
import { reduireImage } from '../lib/reduireImage'
import { ApiError } from './client'
import { fetchGarde } from '../lib/garde'

/**
 * Les appels au serveur EduQuali, pour ce que PostgREST ne peut pas faire.
 *
 * --- Pourquoi un module à part, et non vingt méthodes dans `VeriprofApi` --
 *
 * L'interface `VeriprofApi` a trois implémentations : Supabase en direct,
 * REST, et le backend simulé. Chaque méthode ajoutée se paie donc trois fois.
 * C'est un bon prix pour une lecture qu'un navigateur peut faire lui-même —
 * la liste des professeurs, la grille des cours — parce que le mode simulé
 * garde alors le site parcourable hors ligne.
 *
 * Ce n'est pas un bon prix pour ce qui suit. Ces appels **ne peuvent pas**
 * exister ailleurs que sur le serveur :
 *
 *   * les revenus traversent des tables dont les politiques appartiennent aux
 *     familles, pas au professeur qui encaisse ;
 *   * un retrait se vérifie contre un solde que le client ne doit pas
 *     calculer lui-même ;
 *   * l'assistant tient l'unique clé Gemini, qui ne peut pas descendre dans
 *     un navigateur ;
 *   * une adresse de dépôt est signée avec les clés R2 ;
 *   * le prix d'un cours est relu côté serveur, c'est toute la raison pour
 *     laquelle `sync.ts` refuse qu'un client écrive `video_courses`.
 *
 * Les simuler donnerait un site qui a l'air de marcher sans serveur et ne
 * marche pas avec. Sans serveur, chaque appel lève une phrase qui le dit.
 *
 * --- Le jeton -------------------------------------------------------------
 *
 * Il vient du client Supabase, qui le rafraîchit. Le lire à chaque appel
 * plutôt que de le garder : un jeton capturé au montage de la page est
 * périmé une heure plus tard, et l'écran affiche alors « reconnectez-vous »
 * à quelqu'un qui est connecté.
 */

type Lecteur = () => Promise<string | null>

/*
 * Tant que personne n'a branché de lecteur, on charge `api/index.ts`, qui le
 * branche (18/12). Le client Supabase n'est plus dans le premier paquet : un
 * écran qui appelait le serveur avant que la session l'ait chargé partait
 * sans jeton, et le serveur répondait « connectez-vous » à quelqu'un de
 * connecté.
 */
const enAttente: Lecteur = async () => {
  await import('./index')
  return lireJeton === enAttente ? null : lireJeton()
}

let lireJeton: Lecteur = enAttente

/**
 * Branche la source du jeton. Appelé une fois, par `api/index.ts`.
 *
 * Une fonction plutôt que la valeur : au moment où ce module est chargé,
 * personne n'est encore connecté.
 */
export function brancherJeton(lecteur: Lecteur): void {
  lireJeton = lecteur
}

const base = () => {
  const url = import.meta.env.VITE_API_BASE_URL?.trim()
  if (url) return url.replace(/\/$/, '')
  // Déployé derrière une API, le chemin relatif suffit et évite toute
  // question de CORS.
  return import.meta.env.PROD ? '/api/v1' : null
}

/**
 * L'adresse de la miniature d'un cours vidéo (19/12).
 *
 * Le serveur la tire de la première vidéo prête du cours, et renvoie vers
 * l'image de Cloudflare Stream. Sans vidéo prête, il répond 404 : c'est à
 * l'image de retomber sur la vignette par défaut.
 */
export function adresseDeLaVignette(coursId: string): string | null {
  const racine = base()
  return racine ? `${racine}/courses/${encodeURIComponent(coursId)}/cover` : null
}

/** La photo de profil du professeur (lot 9) : la déposer, et choisir de la montrer. */
export const photoDuProfil = {
  lire: () => appel<{ photo: string | null; publique: boolean; teacherId: string }>('/teacher/photo'),
  depot: (contentType: string, sizeBytes: number) =>
    appel<{ key: string; uploadUrl: string }>('/teacher/photo/depot', {
      method: 'POST',
      body: { contentType, sizeBytes },
    }),
  enregistrer: (corps: { cle?: string; publique: boolean }) =>
    appel<{ teacherId: string; publique: boolean }>('/teacher/photo', { method: 'POST', body: corps }),
}

/** La marque d'un établissement (31/12) : son nom, sa couleur, son logo. */
export interface Marque {
  institutionId: string
  nom: string
  couleur: string | null
  logo: string | null
}

/** Ce que le directeur règle : la couleur et le logo de son établissement. */
export interface ReglagesDeMarque {
  nom: string
  couleur: string | null
  logo: string | null
}

/**
 * La marque blanche (31/12) : l'établissement pose son logo et sa couleur,
 * et ses élèves, ses professeurs et son lien de classe s'y affichent.
 */
export const marqueBlanche = {
  /** La marque qui s'applique au compte connecté, ou `null`. */
  duCompte: () => appel<{ marque: Marque | null }>('/marque'),
  reglages: () => appel<ReglagesDeMarque>('/institution/marque'),
  depot: (contentType: string, sizeBytes: number) =>
    appel<{ key: string; uploadUrl: string }>('/institution/marque/depot', {
      method: 'POST',
      body: { contentType, sizeBytes },
    }),
  enregistrer: (corps: { couleur?: string | null; cle?: string; retirerLogo?: boolean }) =>
    appel<ReglagesDeMarque>('/institution/marque', { method: 'PUT', body: corps }),
}

/** Un cours de la vitrine de l'accueil (31/12). */
export interface CoursDeLaVitrine {
  id: string
  titre: string
  minutes: number
  etablissement: string | null
  formateur: string
  matiere: string | null
}

/** La vitrine de l'accueil : tous les cours publics, puis les formations professionnelles. */
export const vitrineDesCours = {
  lire: () =>
    appel<{ tous: CoursDeLaVitrine[]; professionnels: CoursDeLaVitrine[] }>('/vitrine/cours', {
      public: true,
    }),
}

/** Un cours écrit d'un professeur ou d'un établissement (31/12), dans la liste. */
export interface CoursEcritResume {
  id: string
  titre: string
  resume: string | null
  matiere: string
  niveau: string
  duree: number
  visibilite: 'PRIVE' | 'PUBLIC'
  auteur: string
  estAuteur: boolean
  misAJourLe: string
}

/** Ce qu'un cours écrit contient : la forme d'un chapitre des cours d'EduQuali. */
export interface ContenuDeCoursEcrit {
  sections: { titre: string; paragraphes: string[] }[]
  aRetenir: string[]
  exercices: { question: string; choix: string[]; bonne: number; explication: string }[]
}

export interface CoursEcritComplet extends CoursEcritResume {
  contenu: ContenuDeCoursEcrit
}

export interface NouveauCoursEcrit {
  titre: string
  resume?: string
  matiere: string
  niveau: string
  visibilite: 'PRIVE' | 'PUBLIC'
  contenu: ContenuDeCoursEcrit
}

/** Les cours écrits ajoutés par les professeurs et les établissements (31/12). */
export const coursEcrits = {
  liste: (niveau?: string) =>
    appel<{ cours: CoursEcritResume[]; peutAjouter: boolean }>(
      `/cours-ecrits${niveau ? `?niveau=${encodeURIComponent(niveau)}` : ''}`,
    ),
  lire: (id: string) => appel<CoursEcritComplet>(`/cours-ecrits/${encodeURIComponent(id)}`),
  creer: (cours: NouveauCoursEcrit) => appel<{ id: string }>('/cours-ecrits', { method: 'POST', body: cours }),
  modifier: (id: string, cours: NouveauCoursEcrit) =>
    appel<{ id: string }>(`/cours-ecrits/${encodeURIComponent(id)}`, { method: 'PUT', body: cours }),
  retirer: (id: string) =>
    appel<{ retire: true }>(`/cours-ecrits/${encodeURIComponent(id)}`, { method: 'DELETE' }),
}

/** Vrai quand il y a un serveur à qui parler. */
export const serveurDisponible = base() !== null

async function appel<T>(
  chemin: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
    body?: unknown
    /** Les appels publics n'exigent pas de session. */
    public?: boolean
  } = {},
): Promise<T> {
  const racine = base()
  if (!racine) {
    throw new ApiError(
      'Ce service est indisponible pour le moment. Réessayez plus tard.',
      501,
    )
  }

  const jeton = await lireJeton()
  if (!jeton && !options.public) {
    throw new ApiError('Connectez-vous pour continuer.', 401)
  }

  let reponse: Response
  try {
    // `fetchGarde` : une lecture réussie est gardée, et rendue si le réseau tombe (25/12).
    reponse = await fetchGarde(`${racine}${chemin}`, {
      method: options.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}),
      },
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch {
    throw new ApiError(
      'Pas de connexion au serveur. Vérifiez votre réseau et réessayez.',
    )
  }

  const corps = (await reponse.json().catch(() => ({}))) as Record<
    string,
    unknown
  >

  if (!reponse.ok) {
    // Le message du serveur, pas un message générique : il est écrit pour
    // être affiché, et il dit ce qu'il faut faire — « vous avez déjà une
    // demande en cours » vaut mieux que « erreur 409 ».
    throw new ApiError(
      (corps.error as string) ?? 'La demande n’a pas abouti.',
      reponse.status,
      corps,
    )
  }
  return corps as T
}

/* ===========================================================================
 * Le dossier : pièces et diplômes
 * ===========================================================================*/

export type TypePiece = 'ID_FRONT' | 'ID_BACK' | 'SELFIE' | 'DIPLOMA' | 'CV'

export interface Piece {
  id: string
  type: TypePiece
  status: string
  sizeBytes: number | null
  /** Pourquoi l'équipe l'a refusée (22/12) ; nul tant qu'elle ne l'est pas. */
  motif?: string | null
  createdAt: string
  updatedAt: string
}

/**
 * Ce qu'un professeur déclare enseigner.
 *
 * --- Pourquoi c'est la pièce la plus importante du dossier --------------
 *
 * Une famille cherche par matière et par niveau. Un professeur qui n'a rien
 * déclaré n'apparaît dans aucune recherche : il s'est inscrit, il a déposé
 * son diplôme, et il est invisible. Le site n'avait aucun écran pour cela —
 * la route existait, et personne ne l'appelait.
 *
 * --- Pourquoi l'appel remplace tout -------------------------------------
 *
 * `remplacer_competences` écrit la déclaration entière en une instruction.
 * Ajouter et retirer ligne par ligne laisserait, le temps d'un réseau qui
 * coupe, un professeur déclaré sur une matière et plus aucun niveau — donc
 * introuvable, sans que rien ne l'ait signalé.
 */
/**
 * Les cours vidéo achetés (17/12).
 *
 * Le catalogue du serveur marque chaque cours `purchased` pour le compte
 * connecté : la liste « Mes cours » en est le filtre, sans route de plus.
 */
export interface CoursAchete {
  id: string
  title: string
  teacherName: string
  subject: { id: string; name: string } | null
  purchased: boolean
}

export const mesCours = {
  achetes: async () => {
    const { courses } = await appel<{ courses: CoursAchete[] }>('/courses?limit=100')
    return courses.filter((c) => c.purchased)
  },
}

/** La classe de l'élève, après ses questions essentielles (16/12). */
export const eleveFiche = {
  /** Sa classe, et son école quand il y est inscrit (27/12, soir). */
  lire: () => appel<{ levelId: string | null; ecole?: string | null }>('/eleve/classe'),
  classe: (levelId: string) =>
    appel<{ levelId: string }>('/eleve/classe', {
      method: 'POST',
      body: { levelId },
    }),
}

/** Le dossier au-delà des pièces : expérience, disponibilité, diplôme (17/12). */
export const dossierComplet = {
  /** Ce qu'il cherche, sa mobilité, ses heures (19/12). */
  preferences: (input: Record<string, unknown>) =>
    appel<{ enregistre: boolean }>('/teacher/preferences', {
      method: 'PUT',
      body: input,
    }),
  ajouterExperience: (input: {
    institutionName: string
    position: string
    city?: string
    startDate: string
    endDate?: string
  }) => appel<{ id: string }>('/teacher/experiences', { method: 'POST', body: input }),
  retirerExperience: (id: string) =>
    appel<{ ok: boolean }>(`/teacher/experiences/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  disponibilite: (availability: string, availableFrom?: string) =>
    appel<{ availability: string }>('/teacher/disponibilite', {
      method: 'PUT',
      body: { availability, availableFrom },
    }),
  diplome: (input: {
    diplomaType: string
    institutionName: string
    field?: string
    graduationYear: number
  }) => appel<{ id: string }>('/teacher/diplome', { method: 'POST', body: input }),
}

export const competences = {
  /** Les paires matière → niveaux, telles qu'enregistrées. */
  lire: () =>
    appel<{ subjects: { subjectId: string; levelIds: string[] }[] }>(
      '/teacher/competences',
    ),
  declarer: (subjects: { subjectId: string; levelIds: string[] }[]) =>
    appel<{ subjects: number; levels: number }>('/teacher/competences', {
      method: 'POST',
      body: { subjects },
    }),
}

/**
 * « Ce numéro a-t-il déjà un compte ? »
 *
 * --- Pourquoi une route, et pas une lecture de `profiles` --------------
 *
 * Un client ne peut pas interroger `profiles` : RLS s'y oppose, et c'est la
 * seule barrière du projet puisque la clé publique est dans le paquet. La
 * question passe donc par le serveur, qui regarde avec la clé de service et
 * **ne rend qu'un booléen**.
 *
 * `public: true` : on pose cette question avant d'avoir un compte.
 *
 * Le serveur limite le débit par appelant — répondre à cette question, c'est
 * par construction permettre d'énumérer les comptes, et les numéros guinéens
 * tiennent en neuf chiffres. Un 429 n'est donc pas une anomalie ici : c'est
 * la protection qui parle, et l'écran doit le dire sans accuser la personne.
 */
export const numero = {
  /*
   * Huit secondes au plus (17/12). Une réponse qui ne venait jamais laissait
   * l'inscription sur « Vérification du numéro… », et « Continuer » ne menait
   * nulle part. Passé ce délai, l'écran dit « vérification impossible, vous
   * pouvez continuer » : le compte vérifie de toute façon le numéro à la fin.
   */
  libre: (saisi: string) => {
    let minuterie: ReturnType<typeof setTimeout> | undefined
    const delai = new Promise<never>((_, refuser) => {
      minuterie = setTimeout(
        () => refuser(new Error('La vérification du numéro ne répond pas.')),
        8_000,
      )
    })
    return Promise.race([
      appel<{ valide: boolean; libre: boolean | null }>(
        `/auth/numero-libre?numero=${encodeURIComponent(saisi)}`,
        { public: true },
      ),
      delai,
    ]).finally(() => clearTimeout(minuterie))
  },
}

/**
 * Retrouver son mot de passe.
 *
 * --- Les quatre états, et pourquoi ils ne se confondent pas -----------
 *
 * Un compte de ce produit est un **numéro**, et `profiles.email` est
 * nullable : la majorité des comptes n'ont pas d'adresse. Un écran qui
 * répondrait « courriel envoyé » dans tous les cas laisserait donc la
 * plupart des gens attendre un message qui n'arrivera jamais — en croyant
 * que c'est leur boîte qui est en faute.
 *
 *   * `envoye`         — regardez votre boîte ;
 *   * `aucun-courriel`  — ce compte n'a pas d'adresse (ou n'existe pas) ;
 *   * `non-configure`   — le serveur ne sait pas encore envoyer. Notre
 *                         panne, pas celle de la personne ;
 *   * `envoi-echoue`    — le code n'est pas parti. Le mot de passe n'a pas
 *                         bougé, mais la demande est une impasse.
 *
 * --- Deux temps depuis le 12/12 ----------------------------------------
 *
 * La demande ne change plus rien : elle envoie un code. C'est
 * `reinitialiser` qui pose le nouveau mot de passe, et seulement sur
 * présentation de ce code.
 *
 * La route posait le mot de passe avant toute preuve de possession. Le
 * nouveau partait bien chez le titulaire — donc pas de prise de compte —
 * mais l'ancien cessait de fonctionner à la demande de n'importe qui, sur
 * n'importe quel numéro à neuf chiffres. Un verrouillage, pas une
 * récupération.
 */
export const motDePasse = {
  oublie: (phone: string) =>
    appel<{
      etat: 'envoye' | 'aucun-courriel' | 'non-configure' | 'envoi-echoue'
      minutes?: number
    }>('/auth/mot-de-passe/oublie', {
      method: 'POST',
      body: { phone },
      public: true,
    }),

  /**
   * Le code reçu, et le nouveau mot de passe.
   *
   * Un code faux, expiré, déjà servi, ou un numéro sans compte rendent tous
   * la même erreur : sans cela, cette route dirait quels numéros ont un
   * compte, et elle s'interroge bien plus vite que la demande puisqu'elle
   * n'envoie aucun courriel.
   */
  reinitialiser: (phone: string, code: string, motDePasse: string) =>
    appel<{ etat: 'change' }>('/auth/mot-de-passe/reinitialiser', {
      method: 'POST',
      body: { phone, code, motDePasse },
      public: true,
    }),

  /**
   * Changer son mot de passe, connecté, depuis son profil.
   *
   * L'actuel est redemandé : le jeton prouve qu'une session est ouverte, pas
   * que la personne devant l'écran est la titulaire. Il ne peut pas être
   * *affiché* — le serveur n'en garde qu'une empreinte que personne ne sait
   * relire — donc l'écran le fait saisir, et laisse voir ce qu'on tape.
   */
  changer: (actuel: string, nouveau: string) =>
    appel<{ etat: 'change' }>('/auth/mot-de-passe/changer', {
      method: 'POST',
      body: { actuel, nouveau },
    }),
}

/**
 * Déclarer son compte au serveur : la ligne `profiles`, et la fiche du rôle.
 *
 * --- Pourquoi le site l'appelle depuis le 14/12 -------------------------
 *
 * Onze identités existent chez Supabase **sans profil** — toutes créées entre
 * le 5 octobre et le 10 novembre, depuis le téléphone, avant que cette route
 * existe ou quand son appel n'a pas abouti. Leur titulaire tape son numéro
 * et son mot de passe, Supabase les accepte, et l'écran répondait « Ce compte
 * n'a pas encore de profil ». Vrai, et sans issue : la personne a un compte
 * et ne peut rien en faire.
 *
 * La route de réparation existait déjà — c'est celle que le téléphone
 * appelle. Elle lit l'identité dans le jeton, jamais dans le corps, et son
 * schéma n'accepte que les trois rôles publics : passer par elle ne permet
 * pas de se déclarer administrateur.
 */
export const compte = {
  /** Corriger son prénom et son nom (19/12). */
  renommer: (firstName: string, lastName: string) =>
    appel<{ firstName: string; lastName: string }>('/account/nom', {
      method: 'PATCH',
      body: { firstName, lastName },
    }),
  /** Supprimer son compte : suspendu tout de suite, effacé sous trente jours. */
  supprimer: (confirmation: string) =>
    appel<{ demandee: boolean }>('/account/suppression', {
      method: 'POST',
      body: { confirmation },
    }),
  declarer: (entree: {
    role: 'TEACHER' | 'INSTITUTION' | 'STUDENT'
    phone: string
  }) =>
    appel<{ id: string }>('/account', {
      method: 'POST',
      body: entree,
    }),
}

/**
 * Acheter une formule : trente jours de Découverte ou d'Illimité.
 *
 * Le client envoie le NOM de la formule et le portefeuille. Jamais le prix :
 * il se lit côté serveur, sinon ce serait une formule au prix qu'on veut.
 *
 * Et la demande ne pose rien : elle fait sonner le téléphone. C'est
 * l'encaisseur qui constate le paiement, et `suivre` qui dit quand la formule
 * est réellement posée sur le compte (`active`).
 */
export interface AchatDeFormule {
  id: string
  status: 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED'
  amount: number
  plan: 'PRO' | 'MASTER'
  jours: number
  alreadyRequested?: boolean
  payment?: 'none' | 'awaiting_confirmation' | 'redirect'
  redirectUrl?: string
  paymentError?: string
  /** Vrai : aucun argent n'est prélevé ni reçu. L'écran doit le dire. */
  sandbox?: boolean
}

export interface SuiviDeFormule {
  id: string
  plan: 'PRO' | 'MASTER'
  status: 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED'
  amount: number
  jours: number
  paidAt: string | null
  reference: string
  /** La formule est posée sur le compte. « Payé » seul ne le dit pas. */
  active: boolean
  renouvelleLe: string | null
  sandbox: boolean
}

export const abonnement = {
  acheter: (entree: {
    // STUDIO (28/12) : le Studio IA du professeur, par le même circuit.
    // LABO (lot 3) : un labo à soi de plus.
    plan: 'PRO' | 'MASTER' | 'STUDIO' | 'LABO'
    method: 'OM' | 'MOMO'
    payerPhone?: string
  }) => appel<AchatDeFormule>('/abonnement', { method: 'POST', body: entree }),

  suivre: (id: string) =>
    appel<SuiviDeFormule>(`/abonnement/${encodeURIComponent(id)}`),
}

/* ===========================================================================
 * Le Studio IA du professeur (28/12)
 * ===========================================================================*/

export interface EtatDuStudio {
  actif: boolean
  jusqua: string | null
  /** Les labos qu'il peut encore créer : le compris du mois, plus ses crédits. */
  labosRestants: number
  labosComprisRestants: number
  /** Le Studio commun de l'école du professeur (0126), quand c'est lui qui ouvre. */
  parLEcole: string | null
  creationsCeMois: number
  creationsParMois: number
  essaisRestants: number
  prixGnf: number
  jours: number
  labosCompris: number
  prixLaboGnf: number
}

/** Ce que le professeur demande pour un cours. Les noms sont ceux du serveur. */
export interface BriefDeCours {
  title: string
  levelNames: string[]
  subject?: string
  objectives?: string
  chapterCount: number
  exerciseCount: number
  withDefinitions: boolean
}

export interface PlanDeCours {
  title: string
  audience?: string
  chapters: { title: string; summary?: string }[]
}

export interface CoursConstruit {
  id: string
  courseId: string
  version: number
  title: string
  course: {
    chapters: { number: number; title: string; content: string; durationHours?: number }[]
    definitions: { term: string; definition: string; chapter: number }[]
    exercises: { number: number; chapter: number; statement: string; solution: string }[]
  }
  createdAt: string
}

export interface ScriptDuStudio {
  id: string
  titre: string
  accroche: string
  scenes: { titre: string; secondes: number; voix: string; ecran: string }[]
  conclusion: string
  format: 'COURS' | 'CLIP' | 'PRESENTATION'
  public: string
  creeLe: string
}

export const studioIa = {
  etat: () => appel<EtatDuStudio>('/studio/etat'),
  /** Le plan se propose sans abonnement : il coûte un centime. */
  plan: (brief: BriefDeCours) =>
    appel<PlanDeCours>('/ai/course/outline', { method: 'POST', body: brief }),
  cours: (brief: BriefDeCours, outline: PlanDeCours) =>
    appel<CoursConstruit>('/studio/cours', { method: 'POST', body: { brief, outline } }),
  script: (entree: { sujet: string; public: string; format: ScriptDuStudio['format']; notes?: string }) =>
    appel<ScriptDuStudio>('/studio/script', { method: 'POST', body: entree }),
  quiz: (entree: {
    sujet: string
    public: string
    type: 'QCM' | 'VRAI_FAUX' | 'MIXTE'
    questions: number
    consigne?: string
  }) => appel<{ quizId: string; questions: number }>('/studio/quiz', { method: 'POST', body: entree }),
  creations: () =>
    appel<{
      cours: { courseId: string; version: number; titre: string; creeLe: string }[]
      scripts: ScriptDuStudio[]
    }>('/studio/creations'),
  lireCours: (courseId: string) =>
    appel<CoursConstruit>(`/ai/courses/${encodeURIComponent(courseId)}`),

  /** Les labos à soi (lot 3). */
  labo: (entree: { titre: string; modele: string; notion: string; reglages: string; mesure: string; defis?: string }) =>
    appel<LaboASoi & { html: string }>('/studio/labo', { method: 'POST', body: entree }),
  labos: () => appel<{ labos: LaboASoi[] }>('/studio/labos'),
  soumettreLabo: (id: string) =>
    appel<{ id: string; statut: string }>(`/studio/labos/${encodeURIComponent(id)}/soumettre`, { method: 'POST' }),
  lireLabo: (id: string) =>
    appel<{ id: string; titre: string; statut: LaboASoi['statut']; html: string }>(`/labos/perso/${encodeURIComponent(id)}`),

  /** Les clips courts (lot 3). */
  clipsVideos: () =>
    appel<{
      videos: { itemId: string; titre: string; cours: string; secondes: number | null }[]
      lots: { id: string; titre: string; creeLe: string }[]
    }>('/studio/clips/videos'),
  /** Rend `{ id }`, ou `{ etat: 'TRANSCRIPTION' }` quand la vidéo se transcrit encore. */
  clips: (itemId: string) =>
    appel<{ id?: string; etat?: 'TRANSCRIPTION'; message?: string }>('/studio/clips', {
      method: 'POST',
      body: { itemId },
    }),
  lotDeClips: (id: string) => appel<LotDeClips>(`/studio/clips/${encodeURIComponent(id)}`),
  telechargerClip: (id: string, videoId: string) =>
    appel<{ pret: boolean; url?: string; pourcent?: number }>(`/studio/clips/${encodeURIComponent(id)}/telecharger`, {
      method: 'POST',
      body: { videoId },
    }),
}

export interface LotDeClips {
  id: string
  titre: string
  titreVideo: string
  creeLe: string
  clips: {
    videoId: string
    titre: string
    legende: string
    debut: number
    fin: number
    secondes: number
    etat: 'PREPARATION' | 'PRET' | 'ECHEC'
    lecture: string | null
  }[]
}

export interface LaboASoi {
  id: string
  titre: string
  modele: string
  statut: 'BROUILLON' | 'A_VALIDER' | 'VALIDE' | 'REFUSE'
  motif?: string | null
  creeLe: string
}

export type CodeFormuleEcole = 'BASIC' | 'PRO' | 'ULTIME'

/** Une formule d'établissement, telle que le serveur la rend (0126). */
export interface FormuleEcoleLue {
  code: CodeFormuleEcole
  nom: string
  prixParEleveGnf: number
  minimumEleves: number
  maximumEleves: number
  plafondGnf: number | null
  professeurs: number
  assistantParJour: number
  seancesParMois: number
  studioCreations: number
  attestations: boolean
  paiements: boolean
  annoncesParMois: number | null
  labosPersonnalises: number
}

export const dossier = {
  pieces: () => appel<{ documents: Piece[] }>('/teacher/documents'),

  /**
   * Dépose une pièce.
   *
   * Trois temps, et c'est voulu : le serveur signe une adresse, le navigateur
   * y envoie les octets, puis déclare que c'est fait. Le fichier ne traverse
   * jamais le Worker — un diplôme scanné pèse 4 Mo, et le faire passer par un
   * serveur facturé au temps de calcul reviendrait à payer pour recopier un
   * fichier d'un tuyau dans un autre.
   */
  async deposer(type: TypePiece, choisi: File): Promise<Piece> {
    // Une photo de diplôme reste lisible à 2 200 px ; un PDF part tel quel.
    const fichier = await reduireImage(choisi, { cote: 2200, maxOctets: 1_500_000 })
    const { id, uploadUrl } = await appel<{ id: string; uploadUrl: string }>(
      '/teacher/documents',
      {
        method: 'POST',
        body: {
          type,
          contentType: fichier.type,
          sizeBytes: fichier.size,
        },
      },
    )

    const envoi = await fetch(uploadUrl, {
      method: 'PUT',
      // Le type doit être celui annoncé : R2 le stocke et le renvoie à la
      // lecture, et un PDF servi en `application/octet-stream` se télécharge
      // au lieu de s'ouvrir.
      headers: { 'Content-Type': fichier.type },
      body: fichier,
    }).catch(() => null)

    if (!envoi || !envoi.ok) {
      throw new ApiError(
        'L’envoi du fichier a échoué. Vérifiez votre connexion et '
          + 'recommencez — rien n’a été enregistré.',
      )
    }

    return appel<Piece>(
      `/teacher/documents/${encodeURIComponent(id)}/uploaded`,
      { method: 'POST' },
    )
  },
}

/* ===========================================================================
 * Les revenus
 * ===========================================================================*/

export interface Retrait {
  id: string
  amount: number
  method: 'ORANGE' | 'MTN' | 'CASH'
  status: 'REQUESTED' | 'APPROVED' | 'PAID' | 'REJECTED'
  note: string | null
  requestedAt: string
  settledAt: string | null
}

export interface Revenus {
  earned: { live: number; videos: number; contracts: number; total: number }
  seats: number
  purchases: number
  paidOut: number
  pending: number
  available: number
  minimum: number
  payouts: Retrait[]
}

export const revenus = {
  lire: () => appel<Revenus>('/teacher/revenue'),
  demander: (input: {
    amount: number
    method: 'ORANGE' | 'MTN' | 'CASH'
    last4?: string
  }) => appel<Retrait>('/teacher/payouts', { method: 'POST', body: input }),
}

/* ===========================================================================
 * Les cours à domicile
 * ===========================================================================*/

export type ModeDomicile = 'AT_STUDENT' | 'AT_TEACHER' | 'ONLINE'

export interface OffreDomicile {
  id: string
  teacherId: string
  teacherName: string
  headline: string | null
  yearsExperience: number
  subject: { id: string; name: string }
  levelIds: string[]
  mode: ModeDomicile
  hourlyRate: number | null
  city: string | null
  districts: string[]
  availabilityNote: string | null
  description: string | null
}

export interface MonOffreDomicile {
  id: string
  subject: { id: string; name: string }
  levelIds: string[]
  mode: ModeDomicile
  hourlyRate: number | null
  city: string | null
  districts: string[]
  availabilityNote: string | null
  description: string | null
  active: boolean
  createdAt: string
}

export interface DemandeDomicile {
  id: string
  serviceId: string
  status: string
  message: string | null
  preferredStart: string | null
  createdAt: string
  respondedAt: string | null
  /** Le serveur l'appelle `studentName` ; `childName` reste pour l'ancien. */
  studentName?: string
  childName?: string
  subject: string | null
}

export const domicile = {
  // Publique : on regarde avant d'ouvrir un compte.
  catalogue: (query: { city?: string; subjectId?: string } = {}) => {
    const params = new URLSearchParams()
    if (query.city) params.set('city', query.city)
    if (query.subjectId) params.set('subjectId', query.subjectId)
    const qs = params.toString()
    return appel<{ offers: OffreDomicile[] }>(
      `/tutoring/offers${qs ? `?${qs}` : ''}`,
      { public: true },
    )
  },

  miennes: () => appel<{ services: MonOffreDomicile[] }>(
    '/tutoring/services/mine',
  ),

  publier: (input: {
    subjectId: string
    levelIds: string[]
    /**
     * Facultatif depuis le 07/12 : on ne demande plus où le cours a lieu.
     *
     * Le serveur porte `z.enum([...]).default('AT_STUDENT')`, donc ne pas
     * l’envoyer retient « je me déplace chez l’élève ». Le rendre
     * obligatoire ici alors qu’il ne l’est pas là-bas obligeait l’écran à
     * inventer une valeur pour un champ qu’il n’affiche plus.
     */
    mode?: ModeDomicile
    hourlyRate?: number
    city?: string
    districts?: string[]
    availabilityNote?: string
    description?: string
  }) => appel<{ id: string }>('/tutoring/services', {
    method: 'POST',
    body: input,
  }),

  basculer: (id: string, active: boolean) =>
    appel<{ id: string; active: boolean }>(
      `/tutoring/services/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: { active } },
    ),

  demandes: () => appel<{ requests: DemandeDomicile[] }>('/tutoring/requests'),

  /** Un élève demande un cours à domicile (17/12). */
  demander: (input: { serviceId: string; message?: string; preferredStart?: string }) =>
    appel<{ id: string; status: string }>('/tutoring/requests', {
      method: 'POST',
      body: input,
    }),

  /** Les demandes envoyées par l'élève. */
  mesDemandes: () =>
    appel<{
      requests: {
        id: string
        status: string
        createdAt: string
        subject: string | null
        teacherId: string | null
        teacherName: string
      }[]
    }>('/tutoring/requests/mine'),

  repondre: (id: string, status: 'ACCEPTED' | 'DECLINED') =>
    appel<{ id: string; status: string }>(
      `/tutoring/requests/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: { status } },
    ),
}

/* ===========================================================================
 * La discussion
 * ===========================================================================*/

export interface Groupe {
  id: string
  kind: 'COURSE' | 'CONTRACT' | 'CLASSE' | 'CLASSE_ECOLE' | 'MATIERE'
  sourceId: string
  /** Le groupe de la classe, pour un groupe de matière. */
  parentId: string | null
  name: string
  lastBody: string | null
  lastAt: string | null
  /** Les messages des autres au-delà de ce qu'on a lu (0061). */
  unread: number
  estAdmin?: boolean
}

export interface MessageGroupe {
  id: string
  groupId: string
  authorId: string
  authorName: string
  authorRole: string
  body: string
  sentAt: string
  /** Le rang du message : c'est lui qu'on marque comme lu. */
  seq?: number
  /** Une photo, un fichier ou un message vocal (25/12), avec son adresse signée une heure. */
  piece?: PieceDeMessage | null
}

export type TypeDePiece = 'IMAGE' | 'AUDIO' | 'FICHIER'

export interface PieceDeMessage {
  type: TypeDePiece
  nom: string | null
  taille: number | null
  mime: string | null
  url: string
}

/** Ce qui part avec un message, une fois le fichier déposé. */
export interface PieceEnvoyee {
  cle: string
  type: TypeDePiece
  nom?: string
  taille?: number
  mime?: string
}

export const discussion = {
  /** Lu jusqu'à ce message (17/12). Le curseur ne recule jamais. */
  lu: (id: string, seq: number) =>
    appel<{ lastSeq: number }>(`/chat/groups/${encodeURIComponent(id)}/lu`, {
      method: 'POST',
      body: { seq },
    }),
  groupes: () => appel<{ groups: Groupe[] }>('/chat/groups'),
  messages: (id: string, before?: string) => {
    const qs = before ? `?before=${encodeURIComponent(before)}` : ''
    return appel<{ messages: MessageGroupe[] }>(
      `/chat/groups/${encodeURIComponent(id)}/messages${qs}`,
    )
  },
  /**
   * Le serveur ne rend que l'identifiant et l'heure : il n'a pas à renvoyer
   * un message que l'écran vient d'écrire. C'est l'écran qui compose la
   * bulle, et c'est pourquoi elle apparaît sans attendre la réponse.
   */
  envoyer: (id: string, body: string, options: { piece?: PieceEnvoyee; clientId?: string } = {}) =>
    appel<{ id: string; sentAt: string }>(
      `/chat/groups/${encodeURIComponent(id)}/messages`,
      { method: 'POST', body: { body, ...options } },
    ),

  /**
   * Dépose une pièce jointe (25/12) : le serveur signe une adresse, les octets
   * partent directement au stockage, sans notre en-tête (voir `deposerImage`).
   */
  deposer: async (id: string, fichier: Blob, type: TypeDePiece, nom?: string): Promise<PieceEnvoyee> => {
    const mime = fichier.type.split(';')[0]!.trim()
    const { key, uploadUrl } = await appel<{ key: string; uploadUrl: string }>(
      `/chat/groups/${encodeURIComponent(id)}/pieces`,
      { method: 'POST', body: { type, contentType: mime, sizeBytes: fichier.size } },
    )
    let envoi: Response
    try {
      envoi = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': mime }, body: fichier })
    } catch {
      throw new ApiError('Pas de connexion au serveur. Vérifiez votre réseau et réessayez.')
    }
    if (!envoi.ok) throw new ApiError('Le fichier n’a pas pu être envoyé. Réessayez.', envoi.status)
    return { cle: key, type, nom, taille: fichier.size, mime }
  },
}

/**
 * Rejoindre un groupe (20/12, migration 0103) : l'élève demande à entrer dans
 * la classe d'un professeur ou d'une école ; celui qui a la classe accepte.
 */
export interface GroupeARejoindre {
  kind: 'CLASSE' | 'CLASSE_ECOLE'
  sourceId: string
  nom: string
  ecole: string | null
  ville: string | null
  professeurs: string[]
  matieres: string[]
  membres: number
  demande: 'EN_ATTENTE' | null
}

export interface DemandeDeGroupe {
  id: string
  statut: 'EN_ATTENTE' | 'ACCEPTEE'
  envoyeeLe: string
  groupe: { kind: 'CLASSE' | 'CLASSE_ECOLE'; nom: string }
  eleve: { nom: string; niveau: string | null; ville: string | null; inscritLe: string | null }
}

export const rejoindre = {
  groupes: () => appel<{ groupes: GroupeARejoindre[] }>('/chat/groupes-a-rejoindre'),
  demander: (kind: GroupeARejoindre['kind'], sourceId: string) =>
    appel<{ demande: 'EN_ATTENTE'; deja: boolean }>('/chat/demandes', {
      method: 'POST',
      body: { kind, sourceId },
    }),
  lire: (id: string) => appel<DemandeDeGroupe>(`/chat/demandes/${encodeURIComponent(id)}`),
  accepter: (id: string) =>
    appel<{ statut: 'ACCEPTEE'; deja: boolean }>(
      `/chat/demandes/${encodeURIComponent(id)}/accepter`,
      { method: 'POST' },
    ),
}

/* ===========================================================================
 * Le tableau de bord du professeur
 * ===========================================================================*/

export interface SeanceProf {
  id: string
  startsAt: string
  durationMinutes: number
  status: string
  seatsTaken: number
  title: string | null
  subject: string | null
  /** RECORDING, READY, FAILED… : la rediffusion existe-t-elle ? */
  recording?: string | null
}

export interface Inscrit {
  enrolmentId: string
  name: string
  present: boolean
  minutes: number
}

export interface MonCoursVideo {
  id: string
  title: string
  description: string | null
  subject: string | null
  levelIds: string[]
  price: number
  /** EN_REVUE (25/12) : « Mettre en vente » le soumet à l'équipe, qui le publie après l'avoir regardé. */
  status: 'DRAFT' | 'EN_REVUE' | 'PUBLISHED' | 'HIDDEN'
  purchaseCount: number
  chapters: number
  items: number
  createdAt: string
}

/** Des minutes suivies sur des minutes dues : plafonnées à la durée de chaque séance. */
export interface Minutes {
  suivies: number
  dues: number
}

/** Les minutes suivies par les élèves d'un professeur (27/12). */
export interface MinutesDuProf {
  jours: number
  total: Minutes & { seances: number }
  parCours: (Minutes & { coursId: string; titre: string; seances: number })[]
  parSeance: Record<string, Minutes & { presents: number; inscrits: number }>
}

/** La fiche d'un élève, pour son école (27/12). */
export interface FicheEleveEcole {
  jours: number
  eleve: { id: string; nom: string; numero: string | null; classeId: string; classe: string; statut: 'INVITED' | 'ACTIVE' | string; ajouteLe: string }
  /** Nul tant que l'élève n'a pas ouvert son compte et accepté sa classe. */
  compte: { prenom: string | null; nom: string | null; ville: string | null; derniereConnexion: string | null; creeLe: string } | null
  total: Minutes & { places: number; presences: number }
  cours: (Minutes & { id: string; titre: string; professeur: string; places: number; presences: number; derniere: string | null })[]
  seances: (Minutes & { id: string; titre: string; debut: string })[]
  quiz: { termines: number; derniers: { titre: string; le: string }[] }
}

/** Ce qui attend le professeur (lot 4, 26/12). */
export interface AFaireDuProf {
  aCorriger: {
    /** Refusées à la revue de l'équipe, avec le motif. */
    videos: { id: string; titre: string; motif: string | null }[]
    /** Pièces du dossier refusées : SELFIE, ID_FRONT, ID_BACK, DIPLOMA, OTHER. */
    pieces: { id: string; type: string; motif: string | null }[]
    /** Les questions que ses élèves ratent le plus (au moins 5 réponses, moins de la moitié justes). */
    questions: { quizId: string; quiz: string; rang: number; question: string; essais: number; justes: number }[]
  }
  /** Les élèves dont la dernière séance avec lui, sur 14 jours, a été manquée. */
  aRelancer: { studentId: string; nom: string | null; derniere: string; manquees: number; relanceAujourdhui: boolean }[]
  /** Une lecture a échoué : la carte montre ce qui a été lu. */
  partiel: boolean
}

export const prof = {
  seances: () => appel<{ sessions: SeanceProf[] }>('/live/teacher/sessions'),

  /** À venir ET passées, soixante jours (17/12) : la page « Mes séances ». */
  toutesMesSeances: () =>
    appel<{ sessions: SeanceProf[] }>('/live/teacher/sessions?passees=1'),

  /** Annuler une séance à venir sans place payée ; les inscrits sont prévenus. */
  annuler: (sessionId: string) =>
    appel<{ id: string; status: string; prevenus: number }>(
      `/live/sessions/${encodeURIComponent(sessionId)}/cancel`,
      { method: 'POST' },
    ),

  inscrits: (sessionId: string) =>
    appel<{ expected: number; present: number; roster: Inscrit[] }>(
      `/live/sessions/${encodeURIComponent(sessionId)}/roster`,
    ),

  /** Prévenir une place, ou toutes. */
  prevenir: (sessionId: string, cible: { enrolmentIds?: string[]; all?: boolean }) =>
    appel<{ notified: number }>(
      `/live/sessions/${encodeURIComponent(sessionId)}/notify`,
      { method: 'POST', body: cible },
    ),

  contacts: () =>
    appel<{ contacts: { studentId: string; name: string; sources: string[] }[] }>(
      '/live/teacher/contacts',
    ),

  /** Les minutes suivies par ses élèves (27/12) : le total, par cours et par séance tenue. */
  minutes: (jours: 7 | 30 | 90 = 30) => appel<MinutesDuProf>(`/prof/minutes?jours=${jours}`),

  /** Ce qui l'attend (lot 4, 26/12) : « À corriger » et « Élèves à relancer », en tête de l'accueil. */
  aFaire: () => appel<AFaireDuProf>('/prof/a-faire'),

  /** Une notification à chaque élève choisi, une par jour au plus ; pas de SMS. */
  relancer: (studentIds: string[]) =>
    appel<{ relances: number }>('/prof/relancer', { method: 'POST', body: { studentIds } }),

  mesCoursVideo: () => appel<{ courses: MonCoursVideo[] }>('/courses/mine'),
}

/* ===========================================================================
 * L'ecole, ses professeurs, ses eleves
 * ===========================================================================
 *
 * Tout passe par le serveur, et sans repli local : `institution_teachers` et
 * `teacher_students` n'ont aucune politique d'ecriture, parce que c'est de
 * ces lignes que se deduit l'appartenance a un groupe d'enfants.
 */

export interface ProfesseurCree {
  teacherId: string
  identifiant: string
  /** `null` quand le compte existait deja : on ne reinvente pas le mot de
   *  passe de quelqu'un parce qu'une deuxieme ecole l'embauche. */
  motDePasse: string | null
  courriel: 'parti' | 'non-envoye'
}

export interface ProfesseurDeLEcole {
  id: string
  firstName: string
  lastName: string
  phone: string
  headline: string | null
  since: string
}

export interface EleveDeLaClasse {
  id: string
  name: string
  phone: string | null
  inscrit: boolean
  status: 'INVITED' | 'ACTIVE' | 'ENDED'
  since: string
}

/* ===========================================================================
 * La supervision
 * ===========================================================================*/

export interface TotalSupervision {
  libelle: string
  /** `-1` quand le comptage a echoue : « 0 eleve » ressemble a une
   *  plateforme vide, et c'est la pire des reponses. */
  total: number
}

export interface CompteTrouve {
  id: string
  nom: string
  phone: string | null
  role: string
  suspendu: boolean
  creeLe: string
}

export interface FicheDeCompte extends CompteTrouve {
  formule: string
  formuleFinitLe: string | null
  /** Un compte peut être élève ET professeur : les deux fiches, pas l'une. */
  eleve: {
    id: string
    niveau: string | null
    ecole: string | null
    ville: string | null
  } | null
  professeur: { id: string; titre: string | null; ville: string | null } | null
  achatsPayes: number
  placesConfirmees: number
  /** Séparés, pour le formulaire de modification (23/12). */
  prenom: string
  nomDeFamille: string
  etablissement: { id: string; nom: string; type: string; ville: string | null; etat: string } | null
  /**
   * Un compte qui porte de l'argent se suspend, il ne se supprime pas.
   * Nul : les paiements n'ont pas pu être lus, et rien ne se supprime.
   */
  porteDeLArgent: boolean | null
}

/** Un compte que l'équipe crée : jamais un compte de l'équipe. */
export interface NouveauCompte {
  role: 'STUDENT' | 'TEACHER' | 'INSTITUTION'
  prenom: string
  nom: string
  numero: string
  ville?: string
  /** Le nom de l'établissement, et son type : pour ce rôle seulement. */
  etablissement?: string
  type?: string
}

export const supervision = {
  /** Compter n'est pas consulter : cette route n'est pas journalisee. */
  totaux: () =>
    appel<{ totaux: Record<string, TotalSupervision> }>('/supervision/totaux'),

  /** Une liste nominative. **Journalisee** : qui, quand, laquelle. */
  liste: (nom: string, page = 1) =>
    appel<{
      liste: string
      page: number
      parPage: number
      total: number
      lignes: Record<string, unknown>[]
    }>(`/supervision/${encodeURIComponent(nom)}?page=${page}`),

  /**
   * Chercher un compte, par numéro ou par nom.
   *
   * Les listes sont chronologiques et paginées à dix : retrouver quelqu'un
   * dont on parle au téléphone y est impossible passé dix inscriptions.
   */
  chercher: (q: string) =>
    appel<{ comptes: CompteTrouve[] }>(
      `/supervision/comptes?q=${encodeURIComponent(q)}`,
    ),

  /** La fiche d'un compte : ce qui est éparpillé, réuni. */
  compte: (id: string) =>
    appel<FicheDeCompte>(`/supervision/comptes/${encodeURIComponent(id)}`),

  /**
   * Créer un compte. Le mot de passe provisoire revient UNE fois : il se
   * dicte, et la personne le change depuis son profil.
   */
  creer: (corps: NouveauCompte) =>
    appel<{ id: string; role: string; identifiant: string; motDePasse: string }>(
      '/supervision/comptes',
      { method: 'POST', body: corps },
    ),

  /**
   * Modifier le prénom, le nom ou le numéro. Le numéro est l'identifiant de
   * connexion ; le motif part au journal.
   */
  modifier: (id: string, corps: { prenom: string; nom: string; numero: string; motif: string }) =>
    appel<{
      id: string
      nom: string
      prenom: string
      nomDeFamille: string
      phone: string
      numeroChange: boolean
    }>(`/supervision/comptes/${encodeURIComponent(id)}`, { method: 'PUT', body: corps }),

  /**
   * Supprimer un compte pour de bon. Le serveur refuse un compte qui porte
   * des paiements, un compte de l'équipe, et le sien.
   */
  supprimer: (id: string, corps: { confirmation: string; motif: string }) =>
    // `restes` (24/12) : ce qui n'a pas pu être retiré après la suppression du
    // compte. Les pièces restées sont notées côté serveur pour être purgées.
    appel<{ id: string; supprime: boolean; restes?: { etablissements: number; pieces: number } }>(
      `/supervision/comptes/${encodeURIComponent(id)}/suppression`,
      { method: 'POST', body: corps },
    ),

  /**
   * Suspendre ou réactiver.
   *
   * Le motif est obligatoire pour suspendre : une suspension sans raison
   * écrite est une suspension que personne ne sait lever.
   */
  suspendre: (id: string, suspendu: boolean, motif?: string) =>
    appel<{ id: string; suspendu: boolean }>(
      `/supervision/comptes/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: { suspendu, motif } },
    ),

  /**
   * Remettre un mot de passe provisoire, à qui n'a pas d'adresse de secours.
   *
   * Rendu une seule fois : le journal garde le motif et l'opérateur, jamais
   * le mot de passe.
   */
  motDePasseProvisoire: (id: string, motif: string) =>
    appel<{ motDePasse: string }>(
      `/supervision/comptes/${encodeURIComponent(id)}/mot-de-passe`,
      { method: 'POST', body: { motif } },
    ),
}

export const classe = {
  /** L'ecole inscrit un de ses professeurs. */
  inscrireProfesseur: (donnees: {
    firstName: string
    lastName: string
    phone: string
    email?: string
  }) =>
    appel<ProfesseurCree>('/institution/teachers', {
      method: 'POST',
      body: donnees,
    }),

  professeurs: () =>
    appel<{ teachers: ProfesseurDeLEcole[] }>('/institution/teachers'),

  /** Deux appelants : le professeur lui-meme, et l'ecole qui l'emploie. */
  ajouterEleve: (teacherId: string, donnees: { name: string; phone: string }) =>
    appel<{ id: string; status: string; sms: string }>(
      `/teachers/${encodeURIComponent(teacherId)}/students`,
      { method: 'POST', body: donnees },
    ),

  eleves: (teacherId: string) =>
    appel<{ students: EleveDeLaClasse[] }>(
      `/teachers/${encodeURIComponent(teacherId)}/students`,
    ),
}

/* ===========================================================================
 * La création d'un cours vidéo
 * ===========================================================================*/

export interface ChapitreCree {
  id: string
  title: string
  position: number
}

/**
 * Ce que le compte a le droit de faire, selon le serveur.
 *
 * C'est lui l'autorite : les quotas sont ce qui est vendu, et les laisser
 * decider au telephone revient a les laisser decider a qui peut modifier le
 * telephone. L'ecran affiche ce que cette route dit ; il ne le calcule pas.
 */
export const droits = {
  lire: () =>
    appel<{
      formule: { code: string; nom: string; prixGnf: number }
      essai: {
        enCours: boolean
        joursRestants: number
        /** Faut-il rappeler la fin de l'essai aujourd'hui ? Une fois par
         *  jour, pendant les dix derniers jours. */
        relance?: boolean
      }
      questionsEnDirect: boolean
      exercicesCorriges: boolean
      droits: Record<
        string,
        { permis: boolean; restant: number | null; max: number | null }
      >
    }>('/entitlements'),

  /**
   * « J'ai vu le rappel. » On ne le remontre plus aujourd'hui.
   *
   * Appelé quand le rappel a été affiché puis fermé. S'il se perd, le rappel
   * reparaît une fois de plus : c'est le bon sens de l'erreur.
   */
  relanceVue: () =>
    appel<{ vue: boolean }>('/entitlements/relance-vue', { method: 'POST' }),
}

export const direct = {
  /**
   * Ouvre un cours en direct qui commence maintenant.
   *
   * Rend la seance creee ; la salle s'ouvre ensuite par `api.openRoom`,
   * qui tient la fenetre d'ouverture, l'enregistrement et le jeton. Deux
   * chemins pour ouvrir une salle finiraient par diverger.
   */
  immediat: (input: {
    subjectId: string
    levelId: string
    title?: string
    description?: string
    price: number
    seats?: number
    durationMinutes?: number
  }) =>
    appel<{
      courseId: string
      sessionId: string
      title: string
      startsAt: string
      durationMinutes: number
    }>('/live/instant', { method: 'POST', body: input }),
}

export const studio = {
  creer: (input: {
    title: string
    description?: string
    subjectId: string
    levelIds: string[]
    price: number
    chapters: { title: string; description?: string }[]
    /** L'exercice de labo joint (0125). */
    labo?: string
  }) => appel<{ id: string; status: string; chapters: ChapitreCree[] }>(
    '/courses',
    { method: 'POST', body: input },
  ),

  contenu: (id: string) =>
    appel<{
      id: string
      title: string
      status: string
      price: number
      labo: string | null
      chapters: {
        id: string
        title: string
        description: string | null
        position: number
        items: {
          id: string
          kind: string
          title: string
          position: number
          durationSeconds: number | null
          status: string | null
        }[]
      }[]
    }>(`/courses/${encodeURIComponent(id)}/content`),

  /**
   * Dépose une vidéo de chapitre, en parties, avec reprise.
   *
   * --- Ce que ce chemin remplace, et pourquoi (A2) ------------------------
   *
   * Un seul `PUT` de trente minutes. Une coupure à 90 % perdait les 90 % —
   * et sur une ligne guinéenne, une vidéo de 300 Mo ne passe pas souvent
   * d'un bloc. Le téléphone a changé le 09/12 ; le site était resté dessus.
   *
   * L'état de l'envoi vit **au serveur**, pas dans l'onglet : les étiquettes
   * (`ETag`) sont ce qui permet de recoller, et un onglet fermé les perdrait
   * avec les parties déjà envoyées. Le site ne garde donc rien — il demande
   * au serveur ce qui est déjà passé, et reprend là.
   */
  async deposerVideo(
    chapterId: string,
    titre: string,
    fichier: File,
    onProgress?: (pourcent: number) => void,
  ): Promise<{ id: string; status: string }> {
    const { id } = await appel<{ id: string; uploadUrl: string }>(
      '/courses/items',
      {
        method: 'POST',
        body: {
          chapterId,
          title: titre,
          contentType: fichier.type,
          sizeBytes: fichier.size,
        },
      },
    )

    const { parts, done } = await appel<{ parts: number; done: number[] }>(
      `/courses/items/${encodeURIComponent(id)}/envoi`,
      { method: 'POST', body: { bytes: fichier.size } },
    )

    /*
     * Les parties déjà confirmées, rendues par le serveur.
     *
     * C'est toute la reprise, et elle ne coûte rien au site : il ne garde
     * aucun état. Rouvrir la page et redéposer le même fichier repart d'ici.
     */
    const faites = new Set(done)
    onProgress?.(Math.round(avancement(faites.size, parts) * 100))

    /*
     * Deux allers-retours de moins par partie (revue de performance, 29/12) :
     * les adresses arrivent par lots de dix, et la confirmation d'une partie
     * part pendant l'envoi de la suivante. On l'attend avant d'en confirmer
     * une autre, et avant de recoller : une confirmation ratée arrête tout,
     * comme avant.
     */
    const aEnvoyer = Array.from({ length: parts }, (_, i) => i + 1).filter((n) => !faites.has(n))
    const adresses = new Map<number, string>()
    let confirmation: Promise<unknown> | null = null

    for (let rang = 0; rang < aEnvoyer.length; rang++) {
      const numero = aEnvoyer[rang]!
      if (!adresses.has(numero)) {
        const lot = aEnvoyer.slice(rang, rang + 10)
        const recues = await appel<{ adresses: { partNumber: number; url: string }[] }>(
          `/courses/items/${encodeURIComponent(id)}/envoi/adresses`,
          { method: 'POST', body: { parties: lot } },
        )
        for (const a of recues.adresses) adresses.set(a.partNumber, a.url)
      }

      const { debut, fin } = bornesDeLaPartie(numero, fichier.size)
      const partie = fichier.slice(debut, fin, fichier.type)
      const etag = await envoiDUnePartie(adresses.get(numero)!, partie).catch(async () => {
        // Une adresse expirée (réseau très lent) : une neuve, une fois.
        const { url } = await appel<{ url: string }>(
          `/courses/items/${encodeURIComponent(id)}/envoi/parties/${numero}`,
        )
        return envoiDUnePartie(url, partie)
      })

      if (confirmation) await confirmation
      confirmation = appel(
        `/courses/items/${encodeURIComponent(id)}/envoi/parties/${numero}`,
        { method: 'PUT', body: { etag } },
      ).then(() => {
        faites.add(numero)
        /*
         * L'avancement se compte en parties confirmées, et non en octets
         * partis : une partie en vol peut encore échouer, et une barre qui
         * recule fait croire à une panne — on recommence tout par prudence.
         */
        onProgress?.(Math.round(avancement(faites.size, parts) * 100))
      })
      // Attendue plus bas ; ceci évite seulement l'alerte « rejet non traité »
      // du navigateur pendant que la partie suivante est en vol.
      confirmation.catch(() => undefined)
    }
    if (confirmation) await confirmation

    // Le recollage, et l'ingestion avec : entre les deux, le fichier existe
    // chez l'hébergeur et n'est annoncé à personne.
    const { status } = await appel<{ status: string }>(
      `/courses/items/${encodeURIComponent(id)}/envoi/fermer`,
      { method: 'POST' },
    )
    return { id, status }
  },

  publier: (id: string, status: 'PUBLISHED' | 'HIDDEN' | 'DRAFT') =>
    appel<{ id: string; status: string }>(
      `/courses/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: { status } },
    ),

  /** Corriger la fiche : le titre, la description, le prix. */
  modifier: (
    id: string,
    champs: { title?: string; description?: string; price?: number; labo?: string | null },
  ) =>
    appel<{ id: string; status: string }>(
      `/courses/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: champs },
    ),

  /**
   * Supprimer un cours.
   *
   * Le serveur refuse si quelqu'un l'a achete : la famille a paye pour le
   * revoir autant de fois qu'elle veut, et le supprimer le lui reprendrait.
   * Il rend alors un 409 qui nomme le nombre d'achats et propose de
   * masquer — l'ecran relaie ce message tel quel.
   */
  supprimer: (id: string) =>
    appel<{ deleted: string; title: string }>(
      `/courses/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),
}

/**
 * Une partie, envoyée au stockage, et son étiquette.
 *
 * --- Le piège, et pourquoi il ne lèverait qu'à la fin -------------------
 *
 * R2 rend l'étiquette dans l'en-tête `ETag`, et c'est elle qui permet le
 * recollage. **Un navigateur ne la lit pas** sur une réponse d'une autre
 * origine, sauf si le seau R2 l'expose : sa règle CORS doit porter
 * `ExposeHeaders: ETag`. Sans cela, `getResponseHeader('etag')` rend `null`
 * — alors que l'envoi a parfaitement réussi.
 *
 * Le téléphone ne connaît pas ce problème : ce n'est pas un navigateur, et
 * rien ne lui cache l'en-tête. C'est pourquoi ce chemin pouvait marcher d'un
 * côté et pas de l'autre, et pourquoi le message ci-dessous nomme la règle à
 * poser plutôt que de dire « échec ».
 *
 * `XMLHttpRequest` et non `fetch` : `fetch` ne rapporte pas la progression
 * d'un corps sortant, et une vidéo de 300 Mo sans barre ressemble à une page
 * figée — la personne recommence, ce qui double le transfert.
 */
function envoiDUnePartie(url: string, partie: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const requete = new XMLHttpRequest()
    requete.open('PUT', url, true)
    requete.setRequestHeader('Content-Type', partie.type || 'video/mp4')

    requete.onload = () => {
      if (requete.status < 200 || requete.status >= 300) {
        reject(
          new ApiError(
            'L’envoi de cette partie a échoué. Réessayez : les parties déjà '
              + 'envoyées sont gardées.',
          ),
        )
        return
      }

      /*
       * Les guillemets sont gardés.
       *
       * R2 veut l'étiquette telle quelle au recollage. Les retirer — réflexe
       * naturel en lisant un en-tête — fait échouer sur `InvalidPart`, après
       * que tout est envoyé.
       */
      const etag = requete.getResponseHeader('etag')
      if (!etag) {
        reject(
          new ApiError(
            // Pour qui exploite : la règle CORS du seau R2 doit exposer
            // l'en-tête ETag. Le professeur, lui, n'y peut rien.
            'L’envoi de la vidéo a échoué. Réessayez, ou appelez-nous si cela '
              + 'se répète.',
          ),
        )
        return
      }
      resolve(etag)
    }

    requete.onerror = () =>
      reject(
        new ApiError(
          'Pas de connexion pendant l’envoi. Réessayez : les parties déjà '
            + 'envoyées sont gardées.',
        ),
      )

    requete.send(partie)
  })
}


/* ===========================================================================
 * L'assistant
 * ===========================================================================*/

export type UsageAssistant = 'HOMEWORK' | 'COURSE' | 'GENERAL'

export interface MessageIA {
  id: string
  role: 'USER' | 'MODEL'
  body: string
  createdAt: string
}

export const assistant = {
  quota: () =>
    appel<{
      available: boolean
      used: number
      limit: number
      remaining?: number
    }>('/ai/quota'),

  fils: () =>
    appel<{
      conversations: {
        id: string
        feature: UsageAssistant
        title: string | null
        updatedAt: string
      }[]
    }>('/ai/conversations'),

  fil: (id: string) =>
    appel<{
      id: string
      feature: UsageAssistant
      title: string | null
      messages: MessageIA[]
    }>(`/ai/conversations/${encodeURIComponent(id)}`),

  demander: (input: {
    message: string
    feature: UsageAssistant
    conversationId?: string
    /**
     * Une image, encodée en base64 sans son préfixe `data:`.
     *
     * Le serveur ne l'enregistre pas : une photo de cahier porte souvent le
     * prénom de l'enfant, parfois le nom de l'école. Le fil garde la mention
     * qu'une pièce a été jointe, et cela suffit à relire l'échange.
     */
    attachment?: { mimeType: string; data: string; name?: string }
  }) => appel<{
    conversationId: string
    id: string | null
    body: string
    createdAt: string
  }>('/ai/chat', { method: 'POST', body: input }),
}

/** Les formats d'image que l'assistant accepte, et le poids maximal. */
export const PIECE_FORMATS = ['image/jpeg', 'image/png', 'image/webp']

/** Trois mégaoctets de fichier : une photo de cahier compressée tient dedans. */
export const PIECE_POIDS_MAX = 3 * 1024 * 1024

/**
 * Lit un fichier en base64, sans son préfixe.
 *
 * `FileReader` rend `data:image/jpeg;base64,AAAA…` ; le serveur attend la
 * partie après la virgule, et le type est envoyé à part. Découper ici plutôt
 * que sur le serveur évite de faire voyager deux fois la même information.
 */
export function lireEnBase64(fichier: File): Promise<string> {
  return new Promise((resoudre, rejeter) => {
    const lecteur = new FileReader()
    lecteur.onerror = () => rejeter(new ApiError('Fichier illisible.', 400))
    lecteur.onload = () => {
      const brut = String(lecteur.result ?? '')
      const virgule = brut.indexOf(',')
      resoudre(virgule >= 0 ? brut.slice(virgule + 1) : brut)
    }
    lecteur.readAsDataURL(fichier)
  })
}

/* ===========================================================================
 * La boutique
 * ===========================================================================*/

/**
 * Un lot du catalogue.
 *
 * La route reprend les colonnes de `shop_items` telles quelles — donc en
 * `snake_case` — et y ajoute trois champs calculés. Les renommer ici
 * donnerait deux vocabulaires pour la même ligne ; mieux vaut un seul, même
 * imparfait, et le dire.
 */
export interface LotBoutique {
  id: string
  name: string
  summary: string | null
  image: string | null
  points_price: number
  value_gnf: number | null
  stock: number | null
  /** ITEM : un objet. DRAW : un tirage, où l'on achète des chances. */
  kind: 'ITEM' | 'DRAW'
  draws_at: string | null
  affordable: boolean
  favorite: boolean
  entries: number
}

/**
 * La configuration d'un établissement : professeurs, classes, élèves.
 *
 * --- Pourquoi tout passe par le serveur -------------------------------
 *
 * Poser une classe de sept matières demande seize écritures. PostgREST n'a
 * pas de transaction : en seize appels, une coupure laisse une classe avec
 * trois groupes sur sept, **et personne ne sait lesquels manquent**. Le
 * directeur voit sa classe créée ; les quatre professeurs ne voient rien.
 *
 * `creer_classe` est une transaction, et elle est rejouable — ce qui compte,
 * parce qu'un directeur dont l'appel a coupé réappuiera.
 */
export interface ClasseEcole {
  id: string
  nom: string
  niveauId: string | null
  matieres: number
  eleves: number
  /** Les demandes arrivées par le lien, en attente de réponse (28/12). */
  demandes?: number
}

/** Une séance tenue par les élèves d'une classe (28/12, 0119). */
export interface SeanceDeClasse {
  id: string
  titre: string
  matiere: string | null
  professeur: string
  debut: string
  duree: number
  inscrits: number
  presents: number
  suivies: number
  dues: number
}

/** Une demande d'inscription arrivée par le lien d'une classe (28/12). */
export interface DemandeDInscription {
  id: string
  classeId?: string
  classe?: string
  nom: string
  numero: string | null
  message: string | null
  creeLe: string
}

/** « Mon école » : les écoles de l'élève, ses classes, ses demandes (28/12). */
export interface MonEcole {
  ecoles: {
    id: string
    nom: string
    ville: string
    classes: {
      id: string
      nom: string
      niveau: string | null
      professeurPrincipal: string | null
      matieres: { matiere: string; professeur: string }[]
    }[]
  }[]
  demandes: { id: string; classe: string; ecole: string; creeLe: string }[]
}

/** « Mon établissement » : où le professeur enseigne, et ses classes (28/12). */
export interface MonEtablissement {
  etablissements: {
    id: string
    nom: string
    ville: string
    statut: 'ACTIVE' | 'INVITED'
    classes: { id: string; nom: string; niveau: string | null; matieres: string[]; principal: boolean; eleves: number }[]
  }[]
}

export const rattachement = {
  monEcole: () => appel<MonEcole>('/eleve/mon-ecole'),
  monEtablissement: () => appel<MonEtablissement>('/teacher/mon-etablissement'),
}

/** Ce que la page d'un lien de classe montre, avant tout compte. */
export interface ClasseDuLien {
  classe: { nom: string; niveau: string | null }
  /** `couleur` et `logo` : la marque de l'établissement (31/12), ou `null`. */
  ecole: { nom: string; ville: string; couleur?: string | null; logo?: string | null }
}

/**
 * Le lien d'une classe, vu de l'élève (28/12) : la classe et l'école, puis
 * sa demande, que l'établissement accepte ou refuse.
 */
export const lienDeClasse = {
  lire: (code: string) =>
    appel<ClasseDuLien>(`/classes/rejoindre/${encodeURIComponent(code)}`, { public: true }),
  demander: (code: string, entree: { nom: string; message?: string }) =>
    appel<{ etat: 'en-attente' | 'accepte' | 'deja-dans-la-classe' }>(
      `/classes/rejoindre/${encodeURIComponent(code)}`,
      { method: 'POST', body: entree },
    ),
}

export interface LigneFacture {
  id: string
  periode: string
  eleves: number
  prixUnitaireGnf: number
  montantGnf: number
  motif: string
  emiseLe: string
}

/** Une offre de l'école, avec ce que ses candidats attendent. */
export interface OffreDeLEcole {
  id: string
  title: string
  subject: { id: string; name: string } | null
  levels: { id: string; name: string }[]
  city: string
  contractType: string
  publishedAt: string | null
  status: 'DRAFT' | 'PUBLISHED' | 'CLOSED' | 'ARCHIVED'
  applicationCount: number
  /** Les candidatures qui attendent une réponse. */
  aTraiter: number
}

/** Ce qu'une école saisit pour publier une offre. */
export interface NouvelleOffre {
  title: string
  subjectId: string
  city: string
  contractType: 'PERMANENT' | 'FIXED_TERM' | 'HOURLY' | 'INTERNSHIP'
  description?: string
  salaryMin?: number
  salaryMax?: number
  salaryPublished?: boolean
}

/** Une candidature reçue par l'école. */
export interface CandidatureRecue {
  id: string
  status: string
  appliedAt: string
  /** La correspondance au poste, de 0 à 100, figée au dépôt (17/12). */
  score?: number | null
  offre: { id: string; titre: string }
  professeur: {
    id: string
    nom: string
    titre: string | null
    ville: string | null
    identiteVerifiee: boolean
    diplomeVerifie: boolean
  }
}

/** La fenêtre que regarde une école : sept jours, trente ou quatre-vingt-dix. */
export type FenetreEcole = 7 | 30 | 90

/** Le tableau de bord d'une école, tel que le serveur le rend. */
export interface TableauEcole {
  jours: number
  ecole: {
    /** Le nom de l'établissement, en tête du tableau (20/12). */
    nom?: string | null
    classes: number
    professeurs: number
    /** Les professeurs qui ont une classe : une matière ou le titre de principal (28/12). */
    professeursAvecClasse?: number
    /** Les demandes d'inscription en attente (28/12). */
    demandes?: number
    elevesSaisis: number
    elevesInscrits: number
    elevesInvites: number
  }
  seances: {
    tenues: number
    aVenir: number
    prochaines: {
      id: string
      titre: string
      debut: string
      minutes: number
      professeur: string
    }[]
  }
  /** Les places réservées par ses élèves, et celles qui ont été suivies. */
  presence: {
    places: number
    presences: number
    minutesDues: number
    minutesSuivies: number
  }
  parClasse: {
    id: string
    nom: string
    eleves: number
    inscrits: number
    places: number
    presences: number
    /** Les minutes suivies par la classe (27/12) ; nul si la lecture a échoué. */
    minutesSuivies?: number | null
    minutesDues?: number | null
  }[]
  parSemaine: { semaine: string; places: number; presences: number }[]
  recrutement: { offresEnLigne: number; candidaturesATraiter: number }
  /** Les quiz terminés par ses élèves sur la période (lot 4) ; nul si la lecture a échoué. */
  quiz?: { termines: number | null }
  /** Les minutes suivies (27/12) : le total et par cours ; nul si la lecture a échoué. */
  minutes?: (Minutes & { parCours: (Minutes & { coursId: string; titre: string; professeur: string; seances: number })[] }) | null
  visibilite: {
    vuesDeLaFiche: number
    misesEnAvant: number
    famillesAtteintes: number
  }
}

/** La présence d'un élève de l'école sur la période. */
export interface PresenceDUnEleve {
  id: string
  classeId: string
  classe: string
  nom: string
  statut: 'INVITED' | 'ACTIVE'
  places: number
  presences: number
  minutesDues: number
  minutesSuivies: number
  dernierePresence: string | null
  /** Ses quiz terminés sur la période (lot 4) ; nul si la lecture a échoué. */
  quizTermines?: number | null
}

export interface PresenceDUneSeance {
  id: string
  titre: string
  debut: string
  minutes: number
  professeur: string
  inscrits: number
  presents: number
  /** Les minutes suivies pendant la séance (27/12) ; nul si la lecture a échoué. */
  minutesSuivies?: number | null
  minutesDues?: number | null
}

export interface PresenceEcole {
  jours: number
  classes: { id: string; nom: string }[]
  eleves: PresenceDUnEleve[]
  seances: PresenceDUneSeance[]
}

/** Où en est l'adresse de secours du compte. */
export interface EtatDuSecours {
  /** Masquée (« m•••a@gmail.com »), ou nulle s'il n'y en a pas de prouvée. */
  adresse: string | null
  /** Le serveur a de quoi envoyer. */
  possible: boolean
  /** Une école ne la remet pas à plus tard. */
  obligatoire: boolean
  motDePasseRequis: boolean
  /** Faut-il montrer la carte sur l'accueil ? */
  rappel: boolean
}

/**
 * L'adresse de secours : où part le code d'un mot de passe oublié.
 *
 * Prouvée par un code avant d'être enregistrée : une faute de frappe enverrait
 * sinon la clé du compte à un inconnu.
 */
export const secours = {
  lire: () => appel<EtatDuSecours>('/account/secours'),
  demander: (adresse: string, motDePasse?: string) =>
    appel<{ etat: 'envoye' | 'non-configure' | 'envoi-echoue' }>(
      '/account/secours',
      { method: 'POST', body: { adresse, motDePasse } },
    ),
  confirmer: (code: string) =>
    appel<{ etat: 'confirme'; adresse: string }>('/account/secours/confirmer', {
      method: 'POST',
      body: { code },
    }),
  plusTard: () =>
    appel<{ vue: true }>('/account/secours/plus-tard', { method: 'POST' }),
}

/** Une école qui invite : un professeur à la rejoindre, un élève dans sa classe. */
export interface InvitationDEcole {
  id: string
  recueLe: string
  /** La classe, pour un élève. Absente pour un professeur. */
  classe?: string
  ecole: { id: string; nom: string; ville: string }
}

/**
 * Les invitations d'une école, et la réponse.
 *
 * Deux adresses, une par rôle : le serveur ne lit ni le même lien ni la même
 * preuve. L'écran, lui, pose la même question.
 */
export const invitations = {
  lire: (role: 'TEACHER' | 'STUDENT') =>
    appel<{ invitations: InvitationDEcole[] }>(
      role === 'TEACHER' ? '/teacher/invitations' : '/eleve/invitations',
    ),
  repondre: (role: 'TEACHER' | 'STUDENT', id: string, accepte: boolean) =>
    appel<{ etat: string }>(
      role === 'TEACHER'
        ? `/teacher/invitations/${encodeURIComponent(id)}`
        : `/eleve/invitations/${encodeURIComponent(id)}`,
      { method: 'POST', body: { accepte } },
    ),
}

export interface NotificationRecue {
  id: string
  type: string
  titre: string
  texte: string
  /** Un chemin de l'application mobile : voir `lib/notifications.ts`. */
  chemin: string | null
  lue: boolean
  recueLe: string
}

/**
 * Ce que le serveur a à dire à ce compte : une séance qui approche, le
 * professeur qui appelle, un enregistrement prêt.
 */
/**
 * Donner ou reprendre la parole à un élève, pendant un cours en direct.
 *
 * Le serveur change ses droits dans LiveKit : c'est ce qui ouvre ou ferme son
 * micro, et non un message dans la salle. Un élève ne peut que rendre la sienne.
 */
export const parole = {
  changer: (sessionId: string, identity: string, donnee: boolean) =>
    appel<{ identity: string; parole: boolean }>(
      `/live/sessions/${encodeURIComponent(sessionId)}/parole`,
      { method: 'POST', body: { identity, parole: donnee } },
    ),
}

export const notifications = {
  lire: () =>
    appel<{ nonLues: number; notifications: NotificationRecue[] }>(
      '/notifications',
    ),
  /** Une seule, ou toutes. */
  marquerLues: (id?: string) =>
    appel<{ ok: boolean }>('/notifications/lues', {
      method: 'POST',
      body: id ? { id } : {},
    }),
}

/* ===========================================================================
 * Le recrutement après « Retenir » (17/12)
 * ===========================================================================*/

export interface SalonResume {
  id: string
  etape: string
  misAJour: string
  poste: string
  avec: string
}

export interface Salon {
  id: string
  qui: 'ECOLE' | 'PROF'
  etape: string
  poste: string
  ecole: string
  professeur: string
  teacherId: string
  messages: { id: string; deMoi: boolean; role: string; texte: string; envoyeLe: string }[]
  entretiens: { id: string; le: string; mode: string; statut: string; lieu: string | null; lien: string | null; commentaire: string | null }[]
  proposition: {
    id: string
    poste: string
    typeContrat: string
    salaireMensuel: number
    debut: string
    dureeMois: number | null
    essaiJours: number | null
    horaires: string | null
    statut: string
    demande: string | null
  } | null
  contrat: {
    id: string
    reference: string
    texte: string
    statut: string
    signeParLeProfesseur: string | null
    signeParLEcole: string | null
    signataireProfesseur: string | null
    signataireEcole: string | null
  } | null
}

export const recrutement = {
  contacter: (candidatureId: string) =>
    appel<{ id: string }>(`/institution/candidatures/${encodeURIComponent(candidatureId)}/salon`, { method: 'POST' }),
  salons: () => appel<{ salons: SalonResume[] }>('/recrutement/salons'),
  salon: (id: string) => appel<Salon>(`/recrutement/salons/${encodeURIComponent(id)}`),
  ecrire: (id: string, body: string) =>
    appel<{ id: string; masque: boolean }>(`/recrutement/salons/${encodeURIComponent(id)}/messages`, { method: 'POST', body: { body } }),
  proposerEntretien: (id: string, input: { scheduledAt: string; mode: 'ON_SITE' | 'ONLINE'; location?: string; meetingLink?: string }) =>
    appel<{ ok: boolean }>(`/recrutement/salons/${encodeURIComponent(id)}/entretiens`, { method: 'POST', body: input }),
  repondreEntretien: (entretienId: string, accepter: boolean) =>
    appel<{ statut: string }>(`/recrutement/entretiens/${encodeURIComponent(entretienId)}/reponse`, { method: 'POST', body: { accepter } }),
  proposer: (id: string, input: { position: string; contractType: string; monthlySalary: number; startDate: string; durationMonths?: number; trialPeriodDays?: number; schedule?: string }) =>
    appel<{ id: string }>(`/recrutement/salons/${encodeURIComponent(id)}/proposition`, { method: 'POST', body: input }),
  repondreProposition: (propositionId: string, reponse: 'ACCEPTED' | 'CHANGES_REQUESTED' | 'DECLINED', note?: string) =>
    appel<{ statut: string }>(`/recrutement/propositions/${encodeURIComponent(propositionId)}/reponse`, { method: 'POST', body: { reponse, note } }),
  preparerContrat: (id: string) =>
    appel<{ id: string }>(`/recrutement/salons/${encodeURIComponent(id)}/contrat`, { method: 'POST' }),
  signer: (contratId: string, nomComplet: string) =>
    appel<{ statut: string }>(`/recrutement/contrats/${encodeURIComponent(contratId)}/signer`, { method: 'POST', body: { nomComplet } }),
  embaucher: (id: string) =>
    appel<{ id: string }>(`/recrutement/salons/${encodeURIComponent(id)}/embauche`, { method: 'POST' }),
}

export interface FicheClasse {
  id: string
  nom: string
  niveau: string | null
  /** Depuis le 28/12 (0119) : le niveau, le lien, le principal, les séances, les demandes. */
  niveauId?: string | null
  lien?: string
  professeurPrincipal?: { id: string; nom: string } | null
  seances?: SeanceDeClasse[] | null
  demandes?: DemandeDInscription[]
  matieres: { id: string; subjectId: string; matiere: string; teacherId: string; professeur: string }[]
  /** `matricule` : le code de l'élève dans l'établissement (31/12), s'il en a un. */
  eleves: { id: string; nom: string; numero: string | null; matricule?: string | null; inscrit: boolean; statut: string }[]
}

export const ecole = {
  /** La fiche d'une classe : matières, professeurs, élèves (17/12). */
  classe: (id: string) =>
    appel<FicheClasse>(`/institution/classes/${encodeURIComponent(id)}`),

  /** La fiche d'un élève (27/12) : ses cours suivis, ses heures et ses minutes, ses quiz. */
  eleve: (id: string) => appel<FicheEleveEcole>(`/institution/eleves/${encodeURIComponent(id)}`),

  /** Retirer un élève parti : il quitte la classe et n'est plus facturé. */
  retirerEleve: (classeId: string, eleveId: string) =>
    appel<{ id: string }>(
      `/institution/classes/${encodeURIComponent(classeId)}/eleves/${encodeURIComponent(eleveId)}/retirer`,
      { method: 'POST' },
    ),

  /** Retirer un professeur qui n'enseigne plus aucune matière de l'école. */
  retirerProfesseur: (teacherId: string) =>
    appel<{ teacherId: string }>(
      `/institution/teachers/${encodeURIComponent(teacherId)}/retirer`,
      { method: 'POST' },
    ),

  /** Le profil de l'établissement : nom, type, ville, description ; adresse, téléphone, site (lot 4). */
  modifierProfil: (input: {
    name?: string
    type?: string
    city?: string
    description?: string
    address?: string
    phone?: string
    website?: string
  }) =>
    appel<{ ok: boolean }>('/institution/profil', { method: 'PATCH', body: input }),

  /**
   * Le tableau de bord : les classes, les séances tenues, la présence.
   *
   * L'école n'est pas nommée dans l'adresse : le serveur la lit dans le
   * jeton. Un identifiant passé ici serait la présence des élèves de
   * n'importe quelle école.
   */
  tableau: (jours: FenetreEcole) =>
    appel<TableauEcole>(`/institution/tableau?jours=${jours}`),

  /** La présence, élève par élève et séance par séance. */
  presence: (jours: FenetreEcole) =>
    appel<PresenceEcole>(`/institution/presence?jours=${jours}`),

  /** Les offres de l'école, toutes, avec leurs candidatures comptées. */
  offres: () => appel<{ offres: OffreDeLEcole[] }>('/institution/jobs'),

  /**
   * Publier une offre.
   *
   * L'école n'est pas dans le corps : le serveur la lit dans le jeton. Une
   * offre publiée au nom d'une autre école serait une usurpation d'enseigne.
   */
  publierOffre: (offre: NouvelleOffre) =>
    appel<{ id: string }>('/jobs', { method: 'POST', body: offre }),

  cloturerOffre: (id: string) =>
    appel<{ id: string; status: string }>(`/jobs/${id}/cloturer`, {
      method: 'POST',
    }),

  /** Les candidatures reçues sur les offres de l'école. */
  candidatures: () =>
    appel<{ candidatures: CandidatureRecue[] }>('/institution/candidatures'),

  /** Retenir ou écarter une candidature. */
  repondre: (id: string, statut: 'SHORTLISTED' | 'REJECTED') =>
    appel<{ id: string; status: string }>(`/institution/candidatures/${id}`, {
      method: 'POST',
      body: { statut },
    }),

  /**
   * Inviter un professeur qui a déjà un compte.
   *
   * La réponse est **la même dans les trois cas** — compte professeur,
   * compte d'un autre rôle, numéro inconnu. Sans cette uniformité, inviter
   * deviendrait le moyen d'interroger l'annuaire : on tape des numéros, on
   * lit la réponse. L'écran ne doit donc rien en déduire non plus.
   */
  inviter: (phone: string) =>
    appel<{ etat: string; message: string }>(
      '/institution/teachers/inviter',
      { method: 'POST', body: { phone } },
    ),

  classes: () =>
    appel<{
      classes: ClasseEcole[]
      elevesFactures: number
      prixParEleveGnf: number
    }>('/institution/classes'),

  /**
   * L'abonnement : où on en est, et les deux formules côte à côte.
   *
   * Les deux montants sont calculés **par le serveur**, sur le nombre
   * d'élèves réel. Un prix calculé dans le navigateur est un prix qu'on peut
   * choisir — et c'est toute la raison pour laquelle `souscrire_ecole`
   * recalcule le sien au lieu de croire l'appelant.
   */
  abonnement: () =>
    appel<{
      ouvert: boolean
      finitLe: string | null
      /** Les soixante jours d'essai : tout est ouvert sans abonnement. */
      essai?: { enCours: boolean; finitLe: string | null }
      formule: 'MOIS' | 'ANNEE' | null
      eleves: number
      /** La formule de l'établissement (0126), et les trois pour en changer. */
      offre: CodeFormuleEcole
      offres: (FormuleEcoleLue & { montantMoisGnf: number })[]
      prixParEleveGnf: number
      mois: { jours: number; montantGnf: number }
      annee: { jours: number; remise: number; montantGnf: number }
    }>('/institution/abonnement'),

  /** Changer de formule : Basic, Pro ou Ultime (0126). */
  changerFormule: (formule: CodeFormuleEcole) =>
    appel<{ formule: CodeFormuleEcole }>('/institution/formule', { method: 'POST', body: { formule } }),

  /** Tous les élèves de l'établissement (lot 4). */
  eleves: () =>
    appel<{
      eleves: {
        id: string
        nom: string
        numero: string | null
        matricule?: string | null
        classeId: string | null
        classe: string
        statut: string
        compte: boolean
        ajouteLe: string
      }[]
    }>('/institution/eleves'),

  /** Les cours vidéo de ses professeurs (lot 4). */
  videos: () =>
    appel<{
      videos: {
        id: string
        titre: string
        statut: string
        prix: number
        matiere: string | null
        professeur: string
        creeLe: string
      }[]
    }>('/institution/videos'),

  /** Ce que l'abonnement ouvre : la page Services (lot 5). */
  services: () =>
    appel<{
      etablissement: string
      cabinet: boolean
      formule: {
        code: CodeFormuleEcole
        nom: string
        attestations: boolean
        paiements: boolean
        annoncesParMois: number | null
        labosPersonnalises: number
      }
    }>('/institution/services'),

  /** Les attestations délivrées (lot 5, Pro et Ultime). */
  attestations: () =>
    appel<{ comprises: boolean; formule: string; attestations: Attestation[] }>('/institution/attestations'),

  delivrerAttestation: (corps: { inscriptionId: string; titre: string; detail?: string }) =>
    appel<Attestation>('/institution/attestations', { method: 'POST', body: corps }),

  retirerAttestation: (id: string) =>
    appel<Attestation>(`/institution/attestations/${encodeURIComponent(id)}/retirer`, { method: 'POST' }),

  /** Le cahier des paiements des apprenants (lot 5, cabinets, Pro et Ultime). */
  paiements: () => appel<CahierDesPaiements>('/institution/paiements'),

  noterPaiement: (corps: { inscriptionId: string; montantGnf: number; payeLe?: string; moyen: MoyenDePaiement; note?: string }) =>
    appel<{ id: string }>('/institution/paiements', { method: 'POST', body: corps }),

  fixerFrais: (inscriptionId: string, montantDuGnf: number) =>
    appel<{ inscriptionId: string; montantDuGnf: number }>('/institution/paiements/frais', {
      method: 'POST',
      body: { inscriptionId, montantDuGnf },
    }),

  effacerPaiement: (id: string) =>
    appel<{ id: string; supprime: true }>(`/institution/paiements/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  souscrire: (formule: 'MOIS' | 'ANNEE') =>
    appel<{
      abonnementId: string
      formule: string
      finitLe: string
      eleves: number
      montantGnf: number
    }>('/institution/abonnement', { method: 'POST', body: { formule } }),

  /**
   * La visibilité de l'établissement.
   *
   * `groupesPrives` est rendu **avec** la valeur, et toujours vrai. Ce n'est
   * pas une redondance décorative : l'écran doit pouvoir affirmer que les
   * groupes restent privés en tenant cette affirmation du serveur, et non
   * d'une phrase écrite dans le navigateur. Les deux clients diraient sinon
   * deux choses pour une même garantie — et c'est la garantie qui compte.
   */
  visibilite: () =>
    appel<{ visibility: 'PUBLIC' | 'PRIVATE'; groupesPrives: boolean }>(
      '/institution/visibilite',
    ),

  basculerVisibilite: (visibility: 'PUBLIC' | 'PRIVATE') =>
    appel<{ visibility: 'PUBLIC' | 'PRIVATE'; groupesPrives: boolean }>(
      '/institution/visibilite',
      { method: 'POST', body: { visibility } },
    ),

  creerClasse: (entree: {
    nom: string
    niveauId?: string
    matieres: { subjectId: string; teacherId: string }[]
    /** Le professeur principal (28/12). */
    professeurPrincipal?: string
  }) =>
    appel<{ classeId: string; groupeId: string; matieres: number; lien: string | null }>(
      '/institution/classes',
      { method: 'POST', body: entree },
    ),

  /** Fin d'année (28/12) : le nom, le niveau, le professeur principal. */
  modifierClasse: (
    classeId: string,
    entree: { nom?: string; niveauId?: string | null; professeurPrincipal?: string | null },
  ) =>
    appel<{ ok: true }>(`/institution/classes/${encodeURIComponent(classeId)}`, {
      method: 'PATCH',
      body: entree,
    }),

  /** Le lien de la classe, envoyé par SMS à un ou plusieurs numéros (28/12). */
  envoyerLeLien: (classeId: string, numeros: string[]) =>
    appel<{ lien: string; envoyes: number; sansSms: number; refuses: string[] }>(
      `/institution/classes/${encodeURIComponent(classeId)}/lien`,
      { method: 'POST', body: { numeros } },
    ),

  /** Les demandes d'inscription en attente, toutes classes (28/12). */
  demandesDInscription: () => appel<{ demandes: DemandeDInscription[] }>('/institution/demandes'),

  /** Accepter ou refuser une demande d'inscription (28/12). */
  repondreALaDemande: (demandeId: string, accepte: boolean) =>
    appel<{ etat: 'acceptee' | 'refusee' }>(`/institution/demandes/${encodeURIComponent(demandeId)}`, {
      method: 'POST',
      body: { accepte },
    }),

  /**
   * Coller une liste d'élèves.
   *
   * Les lignes fautives reviennent dans `refuses`, **l'import n'est pas
   * annulé**. Tout annuler pour une faute de frappe ligne 57 ferait saisir
   * les élèves un par un — ce que cette page existe pour éviter.
   */
  ajouterEleves: async (classeId: string, eleves: { nom: string; numero: string; matricule?: string }[]) => {
    type Reponse = {
      ajoutes: number
      refuses: { nom: string; numero: string; motif: string }[]
      facture: { eleves: number; montantGnf: number; motif: string } | null
      /** Les SMS d'inscription partis, et ceux qui n'ont pas pu partir (25/12). */
      sms?: { envoyes: number; sansSms: number }
      lienDInscription?: string
    }
    /*
     * Par paquets de 200 (31/12) : le serveur n'en prend pas plus à la fois,
     * et un fichier Excel en porte souvent davantage. Les bilans s'ajoutent ;
     * la facture est celle du dernier paquet, qui compte tous les élèves.
     */
    const PAQUET = 200
    let total: Reponse = { ajoutes: 0, refuses: [], facture: null, sms: { envoyes: 0, sansSms: 0 } }
    for (let debut = 0; debut < eleves.length; debut += PAQUET) {
      const r = await appel<Reponse>(`/institution/classes/${classeId}/eleves`, {
        method: 'POST',
        body: { eleves: eleves.slice(debut, debut + PAQUET) },
      })
      total = {
        ajoutes: total.ajoutes + r.ajoutes,
        refuses: [...total.refuses, ...(r.refuses ?? [])],
        facture: r.facture ?? total.facture,
        sms: {
          envoyes: (total.sms?.envoyes ?? 0) + (r.sms?.envoyes ?? 0),
          sansSms: (total.sms?.sansSms ?? 0) + (r.sms?.sansSms ?? 0),
        },
        lienDInscription: r.lienDInscription ?? total.lienDInscription,
      }
    }
    return total
  },

  facturation: () =>
    appel<{
      lignes: LigneFacture[]
      totalGnf: number
      moisEnCoursGnf: number
      prixParEleveGnf: number
    }>('/institution/facturation'),
}

export const boutique = {
  /**
   * Le catalogue, le solde et la distance au lot suivant, en un seul appel.
   *
   * Trois appels pour peindre un écran, sur une connexion guinéenne, ce sont
   * trois occasions d'afficher la page à moitié.
   */
  lots: () =>
    appel<{
      items: LotBoutique[]
      balance: number
      nextId: string | null
      missing: number
    }>('/shop/items'),

  /** PUT et DELETE, comme la route : mettre de côté n'est pas un envoi. */
  favori: (id: string, oui: boolean) =>
    appel<{ favorite: boolean }>(
      `/shop/items/${encodeURIComponent(id)}/favorite`,
      // PUT, comme la route (16/12) : un POST répondait « introuvable », et
      // le bouton « Mettre de côté » ne faisait rien.
      { method: oui ? 'PUT' : 'DELETE' },
    ),

  echanger: (id: string) =>
    appel<{ redemptionId: string }>(
      `/shop/items/${encodeURIComponent(id)}/redeem`,
      { method: 'POST' },
    ),

  echanges: () =>
    appel<{
      redemptions: {
        id: string
        item_id: string
        points_spent: number
        status: string
        requested_at: string
        note: string | null
      }[]
    }>('/shop/redemptions'),

  solde: () => appel<{ balance: number }>('/points/balance'),

  /**
   * Le classement des élèves (19/12) : les vingt premiers, le rang de
   * l'appelant, et le barème qui fait gagner les points.
   */
  classement: () => appel<ClassementDesEleves>('/classement'),

  /**
   * D'où viennent les points, et où ils sont partis.
   *
   * --- Pourquoi l'écran en avait besoin ---------------------------------
   *
   * La boutique affichait un solde et rien d'autre. Un compteur sans
   * historique ne se vérifie pas : il faut croire le chiffre. Et quand il
   * baisse — un échange, un cadeau envoyé — rien ne disait pourquoi.
   *
   * Le serveur rend les cinquante derniers mouvements, le plus récent
   * d'abord ; au-delà, personne ne remonte. Les colonnes gardent leur nom de
   * table, comme le reste de cette façade : un seul vocabulaire, même
   * imparfait.
   */
  mouvements: () =>
    appel<{
      entries: {
        id: string
        delta: number
        reason: string
        reference: string | null
        created_at: string
      }[]
    }>('/points/ledger'),
}

/* ===========================================================================
 * Les concours
 * ===========================================================================*/

/** Un concours hebdomadaire, tel que le serveur le rend. */
export interface Concours {
  id: string
  test_id: string
  title: string
  opens_at: string
  closes_at: string
  points_prize: number
  /** Calculé par le serveur à partir de l'heure, jamais stocké. */
  state: 'UPCOMING' | 'OPEN' | 'CLOSED'
}

/** Une ligne de classement. */
export interface Rang {
  userId: string
  score: number
  rank: number
  /** Durée de la copie, en secondes : elle départage à score égal. */
  durationSeconds: number
}

/**
 * Le classement d'un concours.
 *
 * --- Pourquoi `published` existe ----------------------------------------
 *
 * Le podium reste fermé tant que dix copies n'ont pas été rendues.
 * Annoncer un classement national à quatre participants n'est pas une
 * approximation, c'est une affirmation fausse sur le pays. Le rang
 * personnel, lui, est toujours rendu : il est honnête quel que soit le
 * nombre de participants, et c'est lui qu'un élève vient chercher.
 */
export interface Classement {
  published: boolean
  participants: number
  podium: Rang[]
  me: Rang | null
  missing: number
}

/* ===========================================================================
 * Le parrainage, la provenance, le rapport d'une école, les témoignages
 * (19/12) — tirés de la revue marketing.
 * ===========================================================================*/

/** Les chiffres réels d'activité de la plateforme (20/12), publics. */
export interface Activite {
  seancesCetteSemaine: number
  quizPublies: number
  coursEnVente: number
  ecolesQuiRecrutent: number
}

export const activite = {
  lire: () => appel<Activite>('/activite'),
}

/** Demander à son professeur (20/12, migration 0095). */
export type QuoiDemande = 'QUIZ' | 'COURS_VIDEO' | 'SEANCE'

export const demandes = {
  envoyer: (teacherId: string, quoi: QuoiDemande) =>
    appel<{ demande: boolean; deja: boolean }>(
      `/professeurs/${encodeURIComponent(teacherId)}/demandes`,
      { method: 'POST', body: { quoi } },
    ),
  /** Ce que les élèves attendent du professeur connecté, sur trente jours. */
  miennes: () => appel<{ quiz: number; coursVideo: number; seance: number }>('/teacher/demandes'),
}

export const parrainage = {
  /** Mon code, mon lien à partager, et combien d'amis se sont inscrits. */
  lire: () =>
    appel<{ code: string | null; lien: string | null; invites: number; pointsParAmi: number }>(
      '/parrainage',
    ),
  /** Pose, une fois, le code et la provenance d'un compte neuf. */
  lier: (corps: { code?: string; provenance?: string }) =>
    appel<{ resultat: string }>('/parrainage/lier', { method: 'POST', body: corps }),
}

export interface RapportDEcole {
  code: string | null
  lien: string | null
  invites: number
  actives: number
  inscritsParLien: number
  seancesTenues30j: number
}

export const rapportDEcole = {
  lire: () => appel<RapportDEcole>('/institution/rapport'),
}

export const temoignages = {
  envoyer: (corps: { texte: string; nomAffiche?: string; accord: boolean }) =>
    appel<{ recu: boolean }>('/temoignages', { method: 'POST', body: corps }),
}

export const provenances = {
  lire: () =>
    appel<{ jours: number; canaux: { canal: string; inscrits: number; actifs: number }[] }>(
      '/operations/provenances',
    ),
}

/** Le classement des élèves, tel que le rend `/classement`. */
export interface ClassementDesEleves {
  top: { rang: number; nom: string; points: number; moi: boolean }[]
  moi: { rang: number | null; points: number }
  bareme: { inscription: number; quiz: number; seance: number; achat: number }
}

export const concours = {
  /** Les concours ouverts et ceux qui arrivent. Visible sans compte. */
  liste: () => appel<{ contests: Concours[] }>('/contests', { public: true }),

  /** S'inscrire. Revenir sur l'écran n'est pas une erreur. */
  participer: (id: string) =>
    appel<{ entryId: string; startedAt: string }>(
      `/contests/${encodeURIComponent(id)}/enter`,
      { method: 'POST' },
    ),

  classement: (id: string) =>
    appel<Classement>(
      `/contests/${encodeURIComponent(id)}/leaderboard`,
    ),

  /** Rendre sa copie (16/12) : la route existait, rien ne l'appelait. */
  rendre: (id: string, answers: Record<string, string>) =>
    appel<{ score: number; correctCount: number; totalQuestions: number }>(
      `/contests/${encodeURIComponent(id)}/submit`,
      { method: 'POST', body: { answers } },
    ),
}

/* ===========================================================================
 * L'exploitation
 * ===========================================================================
 *
 * Les deux files que personne ne pouvait traiter : les retraits des
 * professeurs, et les lots de la boutique. On y répondait dans l'éditeur SQL
 * de Supabase — à la main, sans trace, avec la clé de service ouverte dans
 * un onglet.
 *
 * Tout passe par le serveur, et jamais par Supabase en direct : ces lectures
 * traversent la file de tous les professeurs, ce qu'aucune politique de
 * ligne ne doit ouvrir à un compte de navigateur.
 */

/**
 * Une demande de retrait, vue de l'exploitation.
 *
 * `Retrait` plus haut est la même ligne vue par le professeur qui l'a faite.
 * Celle-ci porte ce que l'opérateur doit savoir pour décider : le numéro où
 * envoyer l'argent, et le revenu recalculé pour voir si la somme est due.
 * Deux vues, deux noms — un seul type aurait fait fuiter le numéro vers
 * l'écran du professeur.
 */
export interface RetraitARegler {
  id: string
  amount: number
  method: 'ORANGE' | 'MTN' | 'CASH'
  methodLast4: string | null
  status: string
  requestedAt: string
  teacherId: string | null
  teacherName: string
  /** Le numéro complet : c'est là que l'argent doit partir. */
  teacherPhone: string | null
  /** Le revenu recalculé, pour voir si la somme est due. */
  available: number | null
}

/** Un lot échangé, en attente de remise. */
export interface Echange {
  id: string
  pointsSpent: number
  requestedAt: string
  itemName: string
  studentName: string
  studentPhone: string | null
  city: string | null
}

/* ===========================================================================
 * Le fil des mises en avant
 * ===========================================================================
 *
 * --- Pourquoi par le serveur ---------------------------------------------
 *
 * Le site lisait `promotions` directement dans Supabase. Deux choses s'y
 * perdaient, et ce sont les deux qui font qu'une école paie :
 *
 *   - **Qui voit la publicité.** « Payer, c'est ne plus en voir » est une
 *     règle de formule, pas une règle de ligne : aucune politique RLS ne
 *     peut la tenir. Une famille abonnée voyait donc les annonces qu'elle
 *     avait payé pour ne plus voir.
 *   - **Les affichages.** Rien ne les comptait. L'école achetait une
 *     visibilité qu'elle ne pouvait pas mesurer, et la rotation « la moins
 *     vue d'abord » ne tournait jamais.
 */

/** Une mise en avant telle que le fil la rend. */
export interface MiseEnAvant {
  id: string
  title: string
  message: string | null
  mediaPaths: string
  views: number
  institutionName: string
  institutionCity: string | null
  institutionType: string | null
  /** Le premier média, lisible une heure (28/12) : une image ou une vidéo. */
  media?: { url: string; type: 'image' | 'video' } | null
}

/** Les tarifs des annonces, l'abonnement du mois, et ce qui reste à payer (28/12, 0120). */
/** Une facture d'annonce (0121) : à payer, payée (avec son numéro), annulée ou remboursée. */
export interface FactureDAnnonce {
  id: string
  numero: string | null
  kind: 'JOURS' | 'ABONNEMENT'
  jours: number | null
  periode: string
  montantGnf: number
  statut: 'A_PAYER' | 'PAYEE' | 'ANNULEE' | 'REMBOURSEE'
  paiementEtat: 'EN_ATTENTE' | 'ECHEC' | null
  modePaiement: string | null
  payeLe: string | null
  creeLe: string
  promotionId: string | null
  titre: string | null
}

/** La facture imprimable : la ligne, et l'établissement qui la doit. */
export interface FactureImprimable extends FactureDAnnonce {
  ecole: { nom: string; ville: string | null; adresse: string | null; telephone: string | null }
  sandbox?: boolean
  note?: string | null
}

export interface ReclamationDAnnonce {
  id: string
  factureId: string | null
  promotionId: string | null
  message: string
  statut: 'OUVERTE' | 'RESOLUE'
  reponse: string | null
  creeLe: string
  resolueLe?: string | null
}

/** Ce que rend le lancement d'un paiement : le téléphone sonne, une page s'ouvre, ou rien. */
export interface LancementDePaiement {
  id: string
  payment: 'none' | 'awaiting_confirmation' | 'redirect'
  redirectUrl?: string
  paymentError?: string
  sandbox?: boolean
  alreadyRequested?: boolean
}

export interface TarifsDesAnnonces {
  prixParJour: number
  /**
   * `enAttente` : l'abonnement du mois est pris et pas encore payé — l'identifiant de sa facture.
   * `parLaFormule` : compris dans l'abonnement Ultime ; `restantes` compte aussi l'annonce de Pro (lot 5).
   */
  abonnement: {
    prixGnf: number
    annonces: number
    actif: boolean
    parLaFormule?: boolean
    formule?: string
    restantes: number
    enAttente: string | null
  }
  aPayer: {
    totalGnf: number
    lignes: { id: string; kind: 'JOURS' | 'ABONNEMENT'; jours: number | null; periode: string; montantGnf: number; titre: string | null }[]
  }
}

/**
 * Publier une annonce depuis le site (28/12). Le serveur exigeait au moins un
 * média, que le site n'envoyait pas : chaque publication était refusée.
 */
/** Ce que l'équipe relit après publication (lot 6) ; les avis depuis le lot 7. */
export type GenreRelu = 'COURS_DIRECT' | 'QUIZ' | 'OFFRE' | 'AVIS'

/** Les avis sur un cours vidéo (lot 7) : les initiales seules, et ce que le lecteur peut faire. */
export interface AvisDuCours {
  moyenne: number | null
  nombre: number
  avis: { initiales: string; note: number; commentaire: string | null; le: string }[]
  monAvis: { note: number; commentaire: string | null; masque: boolean } | null
  peutNoter: boolean
}

export const avisDesCours = {
  lire: (coursId: string) => appel<AvisDuCours>(`/courses/${encodeURIComponent(coursId)}/avis`, { public: true }),
  noter: (coursId: string, corps: { note: number; commentaire?: string }) =>
    appel<AvisDuCours>(`/courses/${encodeURIComponent(coursId)}/avis`, { method: 'POST', body: corps }),
  /** La moyenne de plusieurs cours, pour les cartes du catalogue. */
  notes: (ids: readonly string[]) =>
    appel<{ notes: Record<string, { moyenne: number; nombre: number }> }>(
      `/avis-des-cours?ids=${encodeURIComponent(ids.join(','))}`,
      { public: true },
    ),
}

/** Une attestation délivrée par un établissement (lot 5). */
export interface Attestation {
  id: string
  numero: string
  apprenant: string
  titre: string
  detail: string | null
  delivreeLe: string
  retireeLe: string | null
  inscriptionId: string | null
}

/** Ce qu'un visiteur lit en vérifiant un numéro. */
export interface AttestationVerifiee {
  numero: string
  apprenant: string
  titre: string
  detail: string | null
  delivreeLe: string
  retireeLe: string | null
  valide: boolean
  etablissement: { id: string | null; nom: string; ville: string | null }
}

export const verifierAttestation = (numero: string) =>
  appel<AttestationVerifiee>(`/attestations/${encodeURIComponent(numero)}`, { public: true })

export type MoyenDePaiement = 'ESPECES' | 'ORANGE_MONEY' | 'MTN_MOMO' | 'VIREMENT' | 'AUTRE'

export interface CahierDesPaiements {
  compris: boolean
  formule: string
  eleves: { id: string; nom: string; classe: string; duGnf: number | null; payeGnf: number; resteGnf: number | null }[]
  paiements: {
    id: string
    inscriptionId: string
    apprenant: string
    montantGnf: number
    payeLe: string
    moyen: MoyenDePaiement
    note: string | null
  }[]
}

export const annonces = {
  tarifs: () => appel<TarifsDesAnnonces>('/promotions/tarifs'),
  /** Crée (ou rend) la facture d'abonnement du mois ; elle se paie ensuite par `payer`. */
  prendreLAbonnement: () =>
    appel<{ id: string; statut: FactureDAnnonce['statut']; periode: string; prixGnf: number; annonces: number }>(
      '/promotions/abonnement',
      { method: 'POST' },
    ),
  factures: () =>
    appel<{ factures: FactureDAnnonce[]; reclamations: ReclamationDAnnonce[] }>('/promotions/factures'),
  facture: (id: string) => appel<FactureImprimable>(`/promotions/factures/${encodeURIComponent(id)}`),
  payer: (id: string, corps: { method: 'OM' | 'MOMO'; payerPhone?: string }) =>
    appel<LancementDePaiement>(`/promotions/factures/${encodeURIComponent(id)}/payer`, { method: 'POST', body: corps }),
  reclamer: (corps: { factureId?: string; promotionId?: string; message: string }) =>
    appel<{ id: string; statut: 'OUVERTE' }>('/promotions/reclamations', { method: 'POST', body: corps }),
  /** Une adresse signée dix minutes pour déposer l'image ou la vidéo. */
  depot: (contentType: string, sizeBytes: number) =>
    appel<{ key: string; uploadUrl: string }>('/promotions/media', {
      method: 'POST',
      body: { contentType, sizeBytes },
    }),
  publier: (entree: {
    title: string
    message?: string
    mediaKeys: string[]
    durationDays: number
    visibility: 'PRIVATE' | 'PUBLIC'
  }) =>
    appel<{
      id: string
      facture: { id: string; montantGnf: number; jours: number } | null
      enAttenteDeValidation: boolean
    }>('/promotions', {
      method: 'POST',
      body: entree,
    }),
}

export const promotions = {
  /**
   * Les trois annonces à montrer, ou aucune.
   *
   * Tout le monde les voit depuis le 28/12, comptes payants compris : la
   * règle « payer, c'est ne plus en voir » est levée.
   */
  fil: () =>
    appel<{ promotions: MiseEnAvant[]; reason?: string }>(
      '/promotions/feed',
    ),

  /**
   * Compte un affichage.
   *
   * Le serveur n'en retient qu'un par personne et par jour — `counted:
   * false` n'est donc pas une erreur, c'est le cas ordinaire d'une seconde
   * visite. L'appel ne bloque rien : une annonce s'affiche même si le
   * comptage échoue.
   */
  vue: (id: string) =>
    appel<{ counted: boolean }>(
      `/promotions/${encodeURIComponent(id)}/view`,
      { method: 'POST' },
    ),
}

/**
 * L'adresse de lecture d'une vidéo achetée.
 *
 * Par le serveur, et seulement par lui : signer une adresse Cloudflare
 * Stream demande un secret qui ne descend jamais dans un navigateur. Le
 * serveur vérifie l'achat sous le jeton de l'appelant — c'est RLS qui
 * décide, pas lui — puis signe pour quelques heures.
 */
export const video = {
  adresse: (itemId: string) =>
    appel<{
      hls: string
      iframe: string
      thumbnail?: string
      signed: boolean
      expiresAt: number
      url: string
    }>(`/videos/${encodeURIComponent(itemId)}/url`),
}

/**
 * Les documents et les liens d'un cours acheté.
 *
 * L'adresse d'un fichier est signée et vit quelques minutes : elle se demande
 * au moment d'ouvrir, jamais d'avance.
 */
export const ressourcesDeCours = {
  adresse: (itemId: string) =>
    appel<{ url: string; kind: string; expiresInSeconds?: number }>(
      `/courses/items/${encodeURIComponent(itemId)}/resource`,
    ),
}

/** Une pièce d'un dossier, vue par l'équipe. */
export interface PieceDeDossier {
  id: string
  type: string
  status: string
  sizeBytes: number | null
  motif: string | null
  recueLe: string
}

/** Le dossier d'un professeur dont une pièce attend. */
export interface DossierAVerifier {
  teacherId: string
  nom: string
  titre: string | null
  ville: string | null
  identite: string
  diplome: string
  depuis: string | null
  pieces: PieceDeDossier[]
}

/**
 * La vérification des pièces des professeurs, par l'équipe (22/12).
 *
 * Réservé aux comptes `ADMIN` : le serveur le vérifie à chaque appel, et
 * trace les lectures comme les décisions.
 */
export const dossiersAVerifier = {
  liste: () =>
    appel<{ enAttente: number; dossiers: DossierAVerifier[] }>('/operations/dossiers'),

  /** Les professeurs vérifiés : la liste d'où une vérification se retire. */
  verifies: (q = '') =>
    appel<{ total: number; dossiers: DossierAVerifier[] }>(
      `/operations/dossiers?etat=VERIFIED${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ''}`,
    ),

  /**
   * Retirer la vérification de l'identité ou du diplôme. Le professeur lit le
   * motif, et ses cours en direct se ferment jusqu'à une nouvelle vérification.
   */
  retirer: (teacherId: string, corps: { groupe: 'identite' | 'diplome'; motif: string }) =>
    appel<{ teacherId: string; groupe: string; identite: string; diplome: string }>(
      `/operations/dossiers/${encodeURIComponent(teacherId)}/retrait`,
      { method: 'POST', body: corps },
    ),

  /** L'adresse d'une pièce, signée pour cinq minutes : demandée à l'ouverture. */
  lien: (id: string) =>
    appel<{ url: string; expiresInSeconds: number; genre: 'image' | 'pdf' }>(
      `/operations/dossiers/pieces/${encodeURIComponent(id)}/lien`,
    ),

  /** Vérifier ou refuser une pièce. Un refus porte son motif, lu par le professeur. */
  decider: (id: string, corps: { decision: 'VERIFIED' | 'REJECTED'; motif?: string }) =>
    appel<{
      id: string
      type: string
      status: string
      identite: string | null
      diplome: string | null
    }>(`/operations/dossiers/pieces/${encodeURIComponent(id)}/decision`, {
      method: 'POST',
      body: corps,
    }),
}

/** Les chiffres du tableau de bord de l'équipe. Nul : le comptage n'a pas abouti. */
export interface TableauDeLEquipe {
  totaux: { ecoles: number | null; professeurs: number | null; eleves: number | null }
  nouveaux7: { ecoles: number | null; professeurs: number | null; eleves: number | null }
  aTraiter: { dossiers: number | null; ecoles: number | null; retraits: number | null; lots: number | null }
  activite30: { seances: number | null; places: number | null; achats: number | null }
  inscriptions: { semaine: string; eleves: number; professeurs: number; ecoles: number }[]
}

/** Un établissement, vu par l'équipe pour le vérifier. */
export interface EcoleAVerifier {
  id: string
  nom: string
  type: string
  statut: string | null
  ville: string
  adresse: string | null
  responsable: string | null
  telephone: string | null
  courriel: string | null
  site: string | null
  etat: string
  creeLe: string
  classes: number
  eleves: number
}

/**
 * Le tableau de bord et la vérification des établissements (23/12).
 * Réservé aux comptes `ADMIN` : le serveur le vérifie à chaque appel.
 */
export const equipe = {
  tableau: () => appel<TableauDeLEquipe>('/operations/tableau'),

  ecoles: (etat: 'PENDING' | 'REJECTED' | 'VERIFIED') =>
    appel<{ etat: string; total: number; ecoles: EcoleAVerifier[] }>(
      `/operations/ecoles?etat=${encodeURIComponent(etat)}`,
    ),

  /**
   * Vérifier ou refuser un établissement. Le motif est obligatoire dans les
   * deux sens. Refuser un établissement vérifié lui retire sa vérification.
   */
  deciderEcole: (id: string, corps: { decision: 'VERIFIED' | 'REJECTED'; motif: string }) =>
    appel<{ id: string; etat: string; retrait?: boolean }>(
      `/operations/ecoles/${encodeURIComponent(id)}/decision`,
      { method: 'POST', body: corps },
    ),
}

export const exploitation = {
  retraits: () =>
    appel<{ payouts: RetraitARegler[] }>('/operations/payouts'),

  /**
   * Régler un retrait.
   *
   * `amountConfirmed` est le montant retapé par l'opérateur. C'est la seule
   * opération du produit qu'on ne peut pas annuler — l'argent part par
   * Orange Money et ne revient pas — et retaper la somme est la seule garde
   * qui attrape l'erreur de ligne.
   */
  reglerRetrait: (
    id: string,
    corps: {
      decision: 'PAID' | 'REJECTED'
      note?: string
      amountConfirmed?: number
    },
  ) =>
    appel<{ id: string; status: string; already?: boolean }>(
      `/operations/payouts/${encodeURIComponent(id)}/decision`,
      { method: 'POST', body: corps },
    ),

  echanges: () =>
    appel<{ redemptions: Echange[] }>('/operations/redemptions'),

  /** Remettre ou refuser un lot. Un refus rend les points et le stock. */
  trancherEchange: (
    id: string,
    corps: { decision: 'DELIVERED' | 'REFUSED'; note?: string },
  ) =>
    appel<{
      id: string
      status: string
      already?: boolean
      pointsRendus?: number
    }>(`/operations/redemptions/${encodeURIComponent(id)}/decision`, {
      method: 'POST',
      body: corps,
    }),
}

/**
 * Les quiz (lot 13, 30/10).
 *
 * --- Pourquoi ici, et pas dans `VeriprofApi` --------------------------
 *
 * Pour la raison exacte qui ouvre ce fichier : ces appels **ne peuvent pas**
 * exister ailleurs que sur le serveur.
 *
 * `quiz_answers.correcte` est la correction. Elle n'a aucune politique de
 * lecture (migration 0062), parce que RLS filtre des lignes et non des
 * colonnes : il n'existe pas de façon de rendre la table lisible en cachant
 * cette colonne. Un navigateur ne peut donc pas lire les étapes, et encore
 * moins corriger.
 *
 * Et c'est voulu. Si le client savait quelle réponse est la bonne, le quiz ne
 * mesurerait plus rien — il suffirait de regarder la réponse de l'API.
 *
 * En simuler une version pour le mode hors serveur donnerait un site qui a
 * l'air de marcher sans serveur et ne marche pas avec. Sans serveur, chaque
 * appel lève une phrase qui le dit.
 */
export interface ReponseSaisie {
  libelle: string
  correcte: boolean
  /**
   * Le vis-à-vis, pour un quiz `MATCH` : `libelle` est le mot, `paire` est
   * sa définition. Absente pour les trois autres types.
   */
  paire?: string
}

export interface EtapeAPasser {
  id: string
  position: number
  secondes: number
  question: string
  /**
   * L'adresse de lecture, signée par le serveur pour un quart d'heure.
   *
   * Et non la clé de stockage : le serveur signe chaque étape à la lecture.
   * Sans cela le champ arriverait rempli et l'image ne s'afficherait jamais —
   * un dépôt réussi se lirait exactement comme un dépôt qu'on n'a pas fait.
   */
  imageUrl: string | null
  answers: { id: string; position: number; libelle: string }[]
  /**
   * La colonne de droite d'un quiz `MATCH` : des mots mélangés, et rien
   * d'autre.
   *
   * Des libellés et non des identifiants, et c'est le serveur qui mélange.
   * Les deux côtés d'un couple vivent sur **la même ligne** en base : rendre
   * l'identifiant du vis-à-vis reviendrait à rendre l'appariement. L'écran
   * renvoie donc des mots.
   */
  droites?: string[]
}

export interface QuizAPasser {
  id: string
  title: string
  kind: string
  essai?: boolean
  steps: EtapeAPasser[]
}

export interface QuizDuProfesseur {
  id: string
  title: string
  status: 'DRAFT' | 'PUBLISHED' | 'HIDDEN'
  etapes: number
}

/** Ce que rend `GET /quiz/:id/mon-resultat` : le score inscrit, puis chaque question. */
export interface ResultatDeMonQuiz {
  id: string
  title: string
  kind: string
  etapes: number
  repondues: number
  justes: number
  steps: { position: number; question: string; juste: boolean | null; correctes: string[] | null; explication?: string | null }[]
}

export interface QuizDuCatalogue {
  id: string
  title: string
  etapes: number
  secondes: number
  subjectId: string | null
  /** Déjà passé par l'élève connecté (20/12) : ses réponses et ses justes. */
  passe?: { repondues: number; justes: number }
}

export const quiz = {
  /** Ouvre un brouillon. C'est lui qui fait que la saisie vit en base. */
  creer: (corps: {
    titre: string
    kind?: string
    matiereId?: string
    niveauIds?: string[]
  }) =>
    appel<{ quizId: string; status: string }>('/quiz', {
      method: 'POST',
      body: corps,
    }),

  /**
   * Enregistre une étape et ses réponses.
   *
   * Le `position` vient de nous parce que c'est nous qui affichons « 2/2 », et
   * que revenir corriger l'étape 1 doit **réécrire** l'étape 1 — pas en
   * ajouter une troisième.
   */
  etape: (
    quizId: string,
    corps: {
      position: number
      secondes: number
      question: string
      imagePath?: string
      /** Pourquoi c'est la bonne réponse (25/12). Vide : effacée. */
      explication?: string
      reponses: ReponseSaisie[]
    },
  ) =>
    appel<{ etapeId: string; position: number; explication?: 'non-enregistree' }>(
      `/quiz/${encodeURIComponent(quizId)}/etapes`,
      { method: 'POST', body: corps },
    ),

  /** « Lancer le quiz » : le publier. */
  publier: (quizId: string) =>
    appel<{ quizId: string; etapes: number; status: string }>(
      `/quiz/${encodeURIComponent(quizId)}/publier`,
      { method: 'POST' },
    ),

  /**
   * « Retirer du catalogue » : le quiz sort de la liste des élèves.
   *
   * Rien n'est détruit — ses étapes et les notes déjà obtenues restent, et
   * `publier` le remet en ligne tel quel. C’est le geste à proposer quand
   * la suppression est refusée.
   */
  retirer: (quizId: string) =>
    appel<{ quizId: string; status: string }>(
      `/quiz/${encodeURIComponent(quizId)}/retirer`,
      { method: 'POST' },
    ),

  /**
   * Supprimer un quiz que personne n’a passé.
   *
   * Le serveur refuse par un `409` dès qu’une tentative existe : la
   * cascade effacerait la note de chaque élève. Le message rendu dit
   * combien l’ont passé, et c’est lui qu’on affiche.
   */
  supprimer: (quizId: string) =>
    appel<{ quizId: string; supprime: boolean }>(
      `/quiz/${encodeURIComponent(quizId)}`,
      { method: 'DELETE' },
    ),

  /** Un quiz publié, tel qu'un élève le reçoit — sans la correction. */
  aPasser: (quizId: string) =>
    appel<QuizAPasser>(`/quiz/${encodeURIComponent(quizId)}`),

  /** « Tester le quiz » : le même, servi à son auteur, sans la correction. */
  pourEssai: (quizId: string) =>
    appel<QuizAPasser>(`/quiz/${encodeURIComponent(quizId)}/essai`),

  /**
   * Corrige une étape. **C'est le serveur qui sait**, pas nous.
   *
   * Il rend aussi les bonnes réponses, mais seulement là, en retour d'une
   * tentative : un quiz qui donne une note sans dire la bonne réponse
   * n'apprend rien.
   */
  /**
   * [essai] : l'auteur relit son propre quiz, et rien ne s'inscrit.
   *
   * Le serveur choisit la fonction d'après ce drapeau — `corriger_etape` ne
   * garde rien, `repondre_etape` inscrit la tentative. Sans lui, un
   * professeur qui relit son quiz apparaîtrait dans ses propres résultats.
   */
  corriger: (
    etapeId: string,
    cochees: string[],
    quoi: { essai?: boolean; expire?: boolean } = {},
  ) =>
    /*
     * `correctes` suit le type du quiz, et c'est le serveur qui choisit sa
     * forme : des identifiants pour `QA` et `TF`, la suite attendue pour
     * `ORDER`, des couples pour `MATCH`.
     */
    appel<{
      juste: boolean
      correctes: (string | { libelle: string; paire: string })[]
      /** Les points que CETTE réponse vient de faire gagner (fin d'un premier passage). */
      pointsGagnes?: number
      /** Pourquoi, écrit par le professeur ; rendu seulement avec la correction (25/12). */
      explication?: string | null
    }>(
      `/quiz/etapes/${encodeURIComponent(etapeId)}/corriger`,
      {
        method: 'POST',
        // Un objet et non deux positions : `corriger(id, cochees, false,
        // true)` ne dit pas lequel des deux est lequel.
        body: { cochees, essai: quoi.essai ?? false, expire: quoi.expire ?? false },
      },
    ),

  /**
   * Qui a passé ce quiz, et comment.
   *
   * Les étapes sans réponse se déduisent : `etapes - repondues`. Elles n'ont
   * pas de ligne, par choix — dix absences à l'étape 9 disent que son chrono
   * est trop court, pas que la classe a une lacune.
   */
  resultats: (quizId: string) =>
    appel<{
      quizId: string
      titre: string
      etapes: number
      eleves: {
        userId: string
        nom: string | null
        repondues: number
        justes: number
        dernierPassage: string | null
      }[]
    }>(`/quiz/${encodeURIComponent(quizId)}/resultats`),

  /** Les quiz du professeur connecté, brouillons compris. */
  miens: () => appel<{ quizzes: QuizDuProfesseur[] }>('/teacher/quiz'),

  /** Le catalogue : les quiz publiés et publics. */
  catalogue: () => appel<{ quizzes: QuizDuCatalogue[] }>('/quiz'),
  /** Le nombre de quiz pas encore passés, pour la pastille de la barre. */
  aFaire: () => appel<{ nombre: number }>('/eleve/quiz-a-faire'),

  /**
   * Le résultat de l'élève connecté sur un quiz qu'il a déjà passé (24/12).
   * La bonne réponse n'y figure que pour une question déjà répondue ; sans
   * aucune réponse, le serveur répond 404.
   */
  monResultat: (quizId: string) =>
    appel<ResultatDeMonQuiz>(`/quiz/${encodeURIComponent(quizId)}/mon-resultat`),

  /**
   * Dépose l'image d'une étape, et rend la **clé** à poser sur l'étape.
   *
   * Deux temps : le serveur signe une adresse, puis les octets partent
   * **directement** au stockage. Le `PUT` se fait avec un `fetch` nu — sans
   * notre en-tête `Authorization` : l'adresse porte son autorisation dans ses
   * paramètres, et R2 calcule sa signature **sur les en-têtes**. En ajouter un
   * fait refuser la requête avec un 403 qui ressemble à un problème de droits.
   */
  deposerImage: async (choisi: File): Promise<string> => {
    const types: Record<string, true> = {
      'image/jpeg': true,
      'image/png': true,
      'image/webp': true,
    }
    if (!types[choisi.type]) {
      throw new ApiError('Choisissez une image JPEG, PNG ou WebP.', 422)
    }
    const fichier = await reduireImage(choisi, { cote: 1280 })

    const { key, uploadUrl } = await appel<{
      key: string
      uploadUrl: string
    }>('/quiz/images', {
      method: 'POST',
      body: { contentType: fichier.type, sizeBytes: fichier.size },
    })

    const envoi = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': fichier.type },
      body: fichier,
    })
    if (!envoi.ok) {
      throw new ApiError(
        'L’image n’a pas pu être envoyée. Réessayez — le reste de votre '
          + 'étape est intact.',
      )
    }

    return key
  },
}

/*
 * Série du 20/12 : la progression de l'élève, les examens blancs, le rapport
 * aux parents et les Olympiades EduQuali. Les règles vivent côté serveur
 * (`backend/api/_lib/progression.ts`, `examens.ts`, `rapport.ts`,
 * `olympiades.ts`) : ici, on lit.
 */

export type ExamenNational = 'BEPC' | 'BAC'

/** Les quatre niveaux d'un badge (20/12), du plus bas au plus haut. */
export type NiveauDeBadge = 'bronze' | 'argent' | 'or' | 'platine'

export interface Badge {
  id: string
  titre: string
  /** La marche suivante, ou la phrase du platine. */
  pourLObtenir: string
  obtenu: boolean
  /** Absents d'un serveur d'avant le 20/12 : le badge reste à un niveau. */
  niveau?: NiveauDeBadge | null
  valeur?: number
  /** Le seuil de la marche suivante ; nul au platine. */
  seuil?: number | null
  seuils?: number[]
  /** Les quatre paliers et leur tâche (21/12), pour la fenêtre du badge. */
  paliers?: { niveau: NiveauDeBadge; seuil: number; tache: string; atteint: boolean }[]
}

export interface Progression {
  serie: { semaines: number; actifCetteSemaine: boolean; enDanger: boolean; gels: string[] }
  objectif: { fait: number; cible: number; atteint: boolean }
  badges: Badge[]
  rang: number | null
  points: number
}

export const progression = {
  lire: () => appel<Progression>('/eleve/progression'),
}

/**
 * Ce qu'un élève a vu de chaque cours vidéo (27/12, migration 0118).
 *
 * Le lecteur notait les vidéos ouvertes dans le navigateur seulement :
 * l'accueil ne pouvait pas dire « 3 vidéos sur 8 », et un autre appareil
 * repartait de zéro. Une vidéo ouverte est maintenant notée aussi sur le
 * serveur ; il rend, par cours, les vidéos vues sur les vidéos du cours, le
 * plus récent d'abord.
 */
export interface AvancementDUnCours {
  coursId: string
  titre: string
  sujet: string | null
  vues: number
  total: number
  /** Les identifiants des vidéos vues, pour reprendre sur un autre appareil. */
  videos: string[]
  derniere: string
}

export const coursVideo = {
  avancement: () => appel<{ cours: AvancementDUnCours[] }>('/eleve/cours/avancement'),
  /** Une vidéo ouverte : rien n'est compté deux fois, l'heure est mise à jour. */
  vue: (coursId: string, itemId: string) =>
    appel<{ ok: true }>(`/courses/${encodeURIComponent(coursId)}/avancement`, {
      method: 'POST',
      body: { itemId },
    }),
}

export interface ExamenBlanc {
  id: string
  titre: string
  examen: ExamenNational
  dureeMinutes: number
  matiereId: string | null
  niveauIds: string[]
  etapes: number
  repondues: number
  commence: boolean
  termine: boolean
  note: number | null
  mention: string | null
  secondesRestantes: number | null
  finiLe: string | null
}

export interface ExamenCommence {
  id: string
  titre: string
  examen: ExamenNational
  dureeMinutes: number
  debut: string
  secondesRestantes: number
  dejaRepondues: number
  quiz: QuizAPasser
}

export const examens = {
  liste: () => appel<{ examens: ExamenBlanc[]; monExamen: ExamenNational | null }>('/examens'),
  /** Le serveur note l'heure une fois : revenir ne remet pas le chronomètre à zéro. */
  commencer: (id: string) =>
    appel<ExamenCommence>(`/examens/${encodeURIComponent(id)}/commencer`, { method: 'POST' }),
  /** Faire d'un brouillon un examen blanc (ou le défaire, avec `null`). */
  regler: (quizId: string, examen: ExamenNational | null, dureeMinutes: number | null) =>
    appel<{ examen: ExamenNational | null; dureeMinutes: number | null }>(
      `/quiz/${encodeURIComponent(quizId)}/examen`,
      { method: 'PUT', body: { examen, dureeMinutes } },
    ),
  /** Le brouillon préparé par l'assistant, à relire avant de publier. */
  brouillon: (corps: {
    examen: ExamenNational
    matiereId: string
    matiere: string
    questions: number
    dureeMinutes: number
    consigne?: string
  }) => appel<{ quizId: string; questions: number }>('/examens/brouillon', { method: 'POST', body: corps }),
}

export interface RapportDeLaSemaine {
  rapport: {
    prenom: string
    semaine: string
    minutes: number
    seances: number
    quiz: number
    examens: { titre: string; examen: string; note: number }[]
    serie: number
    rang: number | null
    prochaineSeance: { titre: string; debut: string } | null
  }
  lignes: string[]
  periode: string
}

export const rapport = {
  /** Le rapport de l'élève connecté, son lien et le message prêt à envoyer. */
  mien: () => appel<RapportDeLaSemaine & { lien: string; message: string }>('/eleve/rapport'),
  /** Changer de lien : l'ancien ne montre plus rien. */
  nouveauLien: () => appel<{ lien: string }>('/eleve/rapport/nouveau-lien', { method: 'POST' }),
  /** Lu par le parent, sans compte. */
  parJeton: (jeton: string) =>
    appel<RapportDeLaSemaine>(`/rapport/${encodeURIComponent(jeton)}`, { public: true }),
}

export interface LigneDesMedailles {
  cle: string
  nom: string
  or: number
  argent: number
  bronze: number
  etapes: number
  ville: string
}

export interface Olympiades {
  saison: { id: string; titre: string; debut: string; fin: string } | null
  semaine: number | null
  epreuves: { id: string; semaine: string; examen: ExamenNational; titre: string; etat: 'TERMINEE' | 'EN_COURS' | 'A_VENIR' }[]
  tableau: LigneDesMedailles[]
  ecoles: LigneDesMedailles[]
  tour: string[]
  relais: { sur: number; au_moins: number }
  ecolesInscrites: number
}

export interface EleveAChoisir {
  id: string
  nom: string
  classe: string
  examen: ExamenNational | null
  /** Sans compte, il ne peut pas passer l'épreuve : il ne se choisit pas. */
  compte: boolean
  choisi: boolean
}

export interface OlympiadesMoi {
  saison: Olympiades['saison']
  semaine?: number | null
  examen?: ExamenNational | null
  ecole?: {
    inscrite: boolean
    /** Conakry d'abord (25/12) : la saison 1 ne se court que là. */
    aConakry?: boolean
    ville?: string | null
    aChoisir?: number
    eleves?: EleveAChoisir[]
  }
  equipe?: {
    nom: string
    membres: number
    participants: number
    relais: boolean
    or: number
    argent: number
    bronze: number
    etapes: number
    ville: string
  } | null
  epreuve?: { quizId: string; titre: string; faite: boolean; note: number | null } | null
  relais?: { sur: number; au_moins: number }
  /** La réponse de l'élève à « Participez-vous ? », et s'il faut la poser (0101). */
  participation?: { inscrit: boolean | null; aDemander: boolean }
}

export const olympiades = {
  saison: () => appel<Olympiades>('/olympiades', { public: true }),
  moi: () => appel<OlympiadesMoi>('/olympiades/moi'),
  // Les dix élèves choisis par l'école (25/12, 0113) : des identifiants de la classe.
  inscrire: (eleves: string[]) =>
    appel<{ inscrite: boolean }>('/olympiades/inscription', { method: 'POST', body: { eleves } }),
  participer: (inscrit: boolean) =>
    appel<{ inscrit: boolean }>('/olympiades/participation', { method: 'POST', body: { inscrit } }),
  programmer: (corps: { semaine: string; examen: ExamenNational; quizId: string }) =>
    appel<{ semaine: string }>('/olympiades/epreuves', { method: 'POST', body: corps }),
}

/** Le contenu d'EduQuali à relire, puis à publier (20/12) : l'équipe seule. */
export interface ContenuARelire {
  id: string
  titre: string
  examen: ExamenNational | null
  status: 'DRAFT' | 'PUBLISHED' | 'HIDDEN'
  visibility: 'PUBLIC' | 'PRIVATE'
  epreuve: string | null
  etapes: { position: number; question: string; reponses: { libelle: string; correcte: boolean }[] }[]
}

export const contenus = {
  aRelire: () => appel<{ contenus: ContenuARelire[] }>('/admin/contenus'),
  publier: (id: string) =>
    appel<{ id: string; status: string }>(`/admin/contenus/${encodeURIComponent(id)}/publier`, {
      method: 'POST',
    }),
}

/**
 * Les questions du jour (20/12, migration 0102) : trois par jour, chacune
 * suivie de son explication ; 10 points par bonne réponse, la première fois.
 */
export interface QuestionDuJour {
  id: string
  question: string
  reponses: { id: string; libelle: string }[]
  /** Présente seulement si l'élève a déjà répondu aujourd'hui. */
  repondue?: { juste: boolean; correcte: string; explication: string }
}

export const questionsDuJour = {
  lire: () => appel<{ jour: string; points: number; questions: QuestionDuJour[] }>('/eleve/questions-du-jour'),
  repondre: (questionId: string, reponseId: string) =>
    appel<{ juste: boolean; correcte: string; explication: string; points: number }>(
      '/eleve/questions-du-jour',
      { method: 'POST', body: { questionId, reponseId } },
    ),
}

/** Deux questions juste après une séance suivie (20/12, migration 0100). */
export interface ApresSeance {
  seance: { id: string; titre: string } | null
  etapes: { etapeId: string; question: string; kind: string; reponses: { id: string; libelle: string }[] }[]
}

export const apresSeance = {
  lire: () => appel<ApresSeance>('/eleve/apres-seance'),
  corriger: (etapeId: string, cochees: string[]) =>
    appel<{ juste: boolean; correctes: (string | { libelle: string; paire: string })[] }>(
      '/eleve/apres-seance/corriger',
      { method: 'POST', body: { etapeId, cochees } },
    ),
}

/**
 * Les laboratoires (21/12) : les défis déjà réussis, et les points d'un
 * défi qui vient de l'être. Les labos eux-mêmes tournent dans le navigateur.
 */
export const labo = {
  faits: () => appel<{ faits: string[] }>('/labo/defis'),
  reussir: (laboId: string, defi: string) =>
    // `plafond` : les deux cents points du jour sont gagnés, le défi est réussi sans points.
    appel<{ points: number; deja: boolean; plafond?: boolean }>('/labo/defis', {
      method: 'POST',
      body: { labo: laboId, defi },
    }),
}

/**
 * Les fiches d'un cours (21/12, lot 3) : carte mentale, fiches, QCM et
 * résumé, tirés d'une photo, d'un PDF ou d'un texte.
 */
export interface ContenuDesFiches {
  titre: string
  matiere: string
  resume: string
  carte: { centre: string; branches: { titre: string; idees: string[] }[] }
  fiches: { recto: string; verso: string }[]
  qcm: { question: string; reponses: string[]; juste: number; explication: string }[]
}

export interface FichesRangees {
  id: string
  titre: string
  matiere: string
  source: 'photo' | 'pdf' | 'texte'
  creeLe: string
}

export const fiches = {
  liste: () => appel<{ fiches: FichesRangees[] }>('/fiches'),
  lire: (id: string) =>
    appel<{ id: string; titre: string; matiere: string; creeLe: string; contenu: ContenuDesFiches }>(
      `/fiches/${encodeURIComponent(id)}`,
    ),
  creer: (corps: { texte: string } | { piece: { mimeType: string; data: string } }) =>
    appel<{ id: string }>('/fiches', { method: 'POST', body: corps }),
  supprimer: (id: string) =>
    appel<{ supprime: boolean }>(`/fiches/${encodeURIComponent(id)}`, { method: 'DELETE' }),
}

/* ===========================================================================
 * Les fiches du panneau de l'équipe (25/12)
 *
 * Un professeur, un établissement, un élève, un cours vidéo, un direct
 * enregistré : chacun a sa page. Les gestes sur un compte (modifier,
 * bloquer, mot de passe, supprimer) restent ceux de `supervision`.
 * ===========================================================================*/

export interface FicheDeProfesseur {
  teacherId: string
  userId: string
  nom: string
  phone: string | null
  titre: string | null
  ville: string | null
  identite: string
  diplome: string
  suspendu: boolean
  depuis: string
  photo: string | null
  pieces: (PieceDeDossier & { genre: 'image' | 'pdf' })[]
  diplomes: { id: string; type: string; etablissement: string; domaine: string | null; annee: number; status: string }[]
  cours: number
  directs: number
}

export interface DocumentDEcole {
  id: string
  type: 'AGREMENT' | 'REGISTRE' | 'IDENTITE_RESPONSABLE' | 'AUTRE'
  nom: string | null
  sizeBytes: number | null
  ouvert?: boolean
  recuLe: string
  genre?: 'image' | 'pdf'
}

export interface FicheDEcole {
  id: string
  nom: string
  type: string
  ville: string | null
  commune: string | null
  adresse: string | null
  responsable: string | null
  phone: string | null
  email: string | null
  site: string | null
  etat: string
  depuis: string
  logo: string | null
  proprietaire: { userId: string; nom: string; phone: string | null; suspendu: boolean } | null
  classes: number
  eleves: number
  documents: DocumentDEcole[]
  historique: { decision: string; motif: string; le: string }[]
}

export interface EleveDuPanneau {
  userId: string
  nom: string
  phone: string | null
  ville: string | null
  suspendu: boolean
  depuis: string
}

export interface FicheDEleve extends EleveDuPanneau {
  prenom: string
  nomDeFamille: string
  commune: string | null
  niveau: string | null
  niveauId: string | null
  ecole: string | null
  classes: { classe: string; ecole: string; inscrit: boolean }[]
  reponsesDeQuiz: number
  points: number
}

export interface CoursDuPanneau {
  id: string
  titre: string
  etat: 'DRAFT' | 'EN_REVUE' | 'PUBLISHED' | 'HIDDEN'
  prix: number
  achats: number
  le: string
  professeur: string
}

export interface FicheDeCours extends CoursDuPanneau {
  description: string | null
  motif: string | null
  teacherId: string
  items: { id: string; titre: string; genre: string; chapitre: string | null; pret: boolean; minutes: number | null; lecture: string | null }[]
}

export interface DirectEnregistre {
  id: string
  titre: string
  professeur: string
  le: string
  minutes: number
  etat: string
  lecture?: string | null
  /** Le MP4 d'un direct enregistré dans R2 (31/12), à la place de `lecture`. */
  video?: string | null
}

export const panneau = {
  professeur: (teacherId: string) =>
    appel<FicheDeProfesseur>(`/operations/professeurs/${encodeURIComponent(teacherId)}`),

  ecole: (id: string) => appel<FicheDEcole>(`/operations/ecoles/${encodeURIComponent(id)}/fiche`),

  /** Ouvrir un document d'établissement le note lu : « vérifié » l'exige. */
  lienDocumentDEcole: (id: string) =>
    appel<{ url: string; expiresInSeconds: number; genre: 'image' | 'pdf' }>(
      `/operations/ecoles/documents/${encodeURIComponent(id)}/lien`,
    ),

  eleves: (q = '', page = 1) =>
    appel<{ total: number; page: number; parPage: number; eleves: EleveDuPanneau[] }>(
      `/operations/eleves?page=${page}${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ''}`,
    ),

  eleve: (userId: string) => appel<FicheDEleve>(`/operations/eleves/${encodeURIComponent(userId)}`),

  modifierEleve: (userId: string, corps: { niveauId?: string | null; ecole?: string | null; ville?: string | null }) =>
    appel<{ userId: string }>(`/operations/eleves/${encodeURIComponent(userId)}`, { method: 'PATCH', body: corps }),

  videos: (etat: 'EN_REVUE' | 'PUBLISHED' | 'HIDDEN' | 'DRAFT') =>
    appel<{ videos: CoursDuPanneau[] }>(`/operations/videos?etat=${etat}`),

  directs: () => appel<{ directs: DirectEnregistre[] }>('/operations/videos?etat=DIRECTS'),

  video: (id: string) => appel<FicheDeCours>(`/operations/videos/${encodeURIComponent(id)}`),

  deciderVideo: (id: string, corps: { decision: 'PUBLISHED' | 'HIDDEN' | 'DRAFT'; motif?: string }) =>
    appel<{ id: string; etat: string }>(`/operations/videos/${encodeURIComponent(id)}/decision`, { method: 'POST', body: corps }),

  modifierVideo: (id: string, corps: { titre: string; description?: string | null }) =>
    appel<{ id: string }>(`/operations/videos/${encodeURIComponent(id)}`, { method: 'PUT', body: corps }),

  supprimerVideo: (id: string) =>
    appel<{ id: string; supprime: boolean }>(`/operations/videos/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  direct: (id: string) => appel<DirectEnregistre>(`/operations/directs/${encodeURIComponent(id)}`),

  /* --- Les labos à soi à valider (lot 3, 0125) --- */

  labos: () =>
    appel<{
      labos: {
        id: string
        titre: string
        modele: string
        consigne: { notion: string; reglages: string; mesure: string; defis: string | null }
        html: string
        creeLe: string
        auteur: string
      }[]
    }>('/operations/labos'),

  deciderLabo: (id: string, corps: { decision: 'VALIDE' | 'REFUSE'; motif?: string }) =>
    appel<{ id: string; statut: string }>(`/operations/labos/${encodeURIComponent(id)}/decision`, {
      method: 'POST',
      body: corps,
    }),

  /* --- La relecture des publications (lot 6, 0128) --- */

  publications: () =>
    appel<{
      aRelire: {
        genre: GenreRelu
        id: string
        titre: string
        detail: string | null
        auteur: string
        matiere: string | null
        publieLe: string
        lien: string
      }[]
      decidees: {
        genre: GenreRelu
        id: string
        titre: string | null
        decision: 'VALIDEE' | 'RETIREE'
        motif: string | null
        decideeLe: string
      }[]
    }>('/operations/publications'),

  deciderPublication: (genre: GenreRelu, id: string, corps: { decision: 'VALIDEE' | 'RETIREE'; motif?: string }) =>
    appel<{ genre: GenreRelu; id: string; decision: string }>(
      `/operations/publications/${genre}/${encodeURIComponent(id)}/decision`,
      { method: 'POST', body: corps },
    ),

  /* --- Les annonces (0121) --- */

  annonces: () => appel<PageDesAnnonces>('/operations/annonces'),

  deciderAnnonce: (id: string, corps: { decision: 'VALIDER' | 'REFUSER'; motif?: string }) =>
    appel<{ id: string; etat: 'EN_LIGNE' | 'VALIDEE' | 'REFUSEE'; aRembourser?: string | null }>(
      `/operations/annonces/${encodeURIComponent(id)}/decision`,
      { method: 'POST', body: corps },
    ),

  factureDAnnonce: (id: string) =>
    appel<FactureImprimable>(`/operations/annonces/factures/${encodeURIComponent(id)}`),

  gesteSurFacture: (
    id: string,
    corps: { statut: 'PAYEE' | 'ANNULEE' | 'REMBOURSEE'; mode?: 'OM' | 'MOMO' | 'ESPECES' | 'VIREMENT'; note?: string },
  ) =>
    appel<FactureImprimable>(`/operations/annonces/factures/${encodeURIComponent(id)}`, { method: 'POST', body: corps }),

  repondreReclamation: (id: string, reponse: string) =>
    appel<{ id: string; statut: 'RESOLUE' }>(`/operations/annonces/reclamations/${encodeURIComponent(id)}`, {
      method: 'POST',
      body: { reponse },
    }),
}

/** Une annonce pour toute la communauté qui attend l'équipe. `facture: null` : l'abonnement la couvre. */
export interface AnnonceAValider {
  id: string
  titre: string
  message: string | null
  ecole: string
  ville: string | null
  jours: number | null
  demandeeLe: string
  media: { url: string; type: 'image' | 'video' } | null
  facture: { statut: string; montantGnf: number } | null
}

export interface PageDesAnnonces {
  aValider: AnnonceAValider[]
  factures: (FactureDAnnonce & { ecole: string })[]
  reclamations: (ReclamationDAnnonce & { ecole: string })[]
  compte: { aValider: number; aPayer: number; reclamations: number }
}

/**
 * Les documents d'un établissement, pour sa vérification (25/12, 0114). Le
 * fichier part directement au stockage, sans notre en-tête (voir `deposerImage`).
 */
export const documentsDeLEcole = {
  liste: () => appel<{ documents: DocumentDEcole[] }>('/institution/documents'),

  deposer: async (choisi: File, type: DocumentDEcole['type']): Promise<{ id: string }> => {
    const fichier = await reduireImage(choisi, { cote: 2200, maxOctets: 1_500_000 })
    const { key, uploadUrl } = await appel<{ key: string; uploadUrl: string }>('/institution/documents/depot', {
      method: 'POST',
      body: { contentType: fichier.type, sizeBytes: fichier.size },
    })
    let envoi: Response
    try {
      envoi = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': fichier.type }, body: fichier })
    } catch {
      throw new ApiError('Pas de connexion au serveur. Vérifiez votre réseau et réessayez.')
    }
    if (!envoi.ok) throw new ApiError('Le document n’a pas pu être envoyé. Réessayez.', envoi.status)
    return appel<{ id: string }>('/institution/documents', {
      method: 'POST',
      body: { cle: key, type, nom: fichier.name.slice(0, 200), taille: fichier.size },
    })
  },
}
