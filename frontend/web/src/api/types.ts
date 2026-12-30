/**
 * Types du domaine, alignes sur les entites de l'application mobile.
 *
 * Les deux clients parlent le meme langage : un enseignant, une offre ou une
 * candidature ont ici exactement la forme decrite au §48. Toute divergence de
 * nommage entre le web et le mobile finirait par se payer cote serveur.
 */

export type VerificationStatus =
  | 'NONE'
  | 'PENDING'
  | 'IN_REVIEW'
  | 'VERIFIED'
  | 'REJECTED'
  | 'NEEDS_FIX'

export type Availability = 'AVAILABLE' | 'AVAILABLE_SOON' | 'UNAVAILABLE'

export type ContractType = 'PERMANENT' | 'FIXED_TERM' | 'HOURLY' | 'INTERNSHIP'

export type InstitutionType =
  | 'SCHOOL'
  | 'HIGH_SCHOOL'
  | 'UNIVERSITY'
  | 'INSTITUTE'
  | 'TRAINING_CENTER'
  | 'OTHER'

/** Statuts de candidature (§18). */
export type ApplicationStatus =
  | 'SENT'
  | 'VIEWED'
  | 'SHORTLISTED'
  | 'INTERVIEW'
  | 'OFFER_RECEIVED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'HIRED'

export interface RefItem {
  id: string
  name: string
  code?: string
  /** Pour un niveau : PRIMARY | SECONDARY | UNIVERSITY | GRADUATE. */
  category?: string
  /**
   * Pour un niveau : le palier — PRIMAIRE | COLLEGE | LYCEE | SUPERIEUR |
   * DIPLOME.
   *
   * Distinct de `category`, et c'est la raison de son existence : `category`
   * range college et lycee dans le meme « SECONDARY », alors que ce sont deux
   * paliers que personne ne confond. C'est `cycle` que `optionsFilter` compare.
   */
  cycle?: string
  /**
   * En-tete de cycle (« Lycee »), et non une classe.
   *
   * Une cible valable pour une certification ou une offre d'emploi, qui
   * visent bien un cycle entier — mais rien a faire dans la liste des
   * classes : un professeur de lycee qui voit « Lycee » a cote de « 11eme
   * annee » ne sait pas lequel cocher.
   */
  grouping?: boolean
}

export interface Certification {
  id: string
  subject: RefItem
  level: RefItem
  score: number
  issuedAt: string
}

export interface Expérience {
  id: string
  institutionName: string
  position: string
  city?: string
  startYear: number
  endYear?: number | null
  verified: boolean
}

/** Badges de confiance (§14). */
export interface TrustBadges {
  identity: boolean
  diploma: boolean
  competency: boolean
  experience: boolean
  profile: boolean
}

export interface TeacherProfile {
  id: string
  firstName: string
  lastName: string
  fullName: string
  headline: string
  bio?: string
  city?: string
  photoUrl?: string
  yearsExperience: number
  availability: Availability
  identityStatus: VerificationStatus
  diplomaStatus: VerificationStatus
  subjects: RefItem[]
  levels: RefItem[]
  certifications: Certification[]
  experiences: Expérience[]
  badges: TrustBadges
  /** Indicateur de confiance agrege (§62). */
  trustScore: number
  completionRate: number
}

export interface Institution {
  id: string
  name: string
  type: InstitutionType
  city: string
  address?: string
  description?: string
  /** Le téléphone et le site de l'établissement (29/12, lot 4). */
  phone?: string
  website?: string
  verified: boolean
}

export interface JobOffer {
  id: string
  title: string
  institution: Institution
  subject: RefItem
  levels: RefItem[]
  city: string
  contractType: ContractType
  description?: string
  salaryMin?: number
  salaryMax?: number
  salaryPublished: boolean
  minExperience: number
  requiresCertification: boolean
  publishedAt: string
  applicationCount: number
  /** PUBLISHED, CLOSED… : une offre clôturée ne reçoit plus de candidature. */
  status?: string
}

/** Contribution d'un critère au score, pour rester explicable (§22). */
export interface MatchFactor {
  key: string
  label: string
  points: number
  max: number
  detail: string
}

export interface MatchScore {
  value: number
  factors: MatchFactor[]
}

export interface RankedCandidate {
  profile: TeacherProfile
  match: MatchScore
  /**
   * Le tarif horaire de ses offres actives, du plus bas au plus haut (19/12) ;
   * celles du mode demandé quand la recherche en précise un.
   */
  tarif?: { min: number; max: number | null } | null
}

export interface Application {
  id: string
  job: JobOffer
  status: ApplicationStatus
  appliedAt: string
  matchScore?: number
}

export interface TestQuestion {
  id: string
  statement: string
  options: { key: string; text: string }[]
  domain: string
  /** Absente tant que le test n'est pas termine. */
  correctKey?: string
  explanation?: string
}

export interface TestSummary {
  id: string
  title: string
  subject: RefItem
  level: RefItem
  questionCount: number
  durationMinutes: number
  passingScore: number
  rules?: string
  certification?: Certification
}

export interface DomainScore {
  domain: string
  correct: number
  total: number
  percentage: number
}

export interface TestResult {
  score: number
  correctCount: number
  totalQuestions: number
  passed: boolean
  passingScore: number
  domainScores: DomainScore[]
}

/**
 * La demande d'achat d'un cours.
 *
 * `PENDING` tant que l'argent n'est pas arrive : il n'y a pas encore
 * d'encaissement, et l'acces aux videos suit `PAID`, jamais la simple
 * existence de la ligne (migration 0012). Le montant vient du serveur, qui le
 * relit dans `video_courses` — un prix envoye par le navigateur serait un prix
 * choisi par le navigateur.
 */
/**
 * Un cours en direct, tel que le professeur le declare une fois.
 *
 * Le prix est **par eleve et par seance** (strategy.md §5.1).
 */
export interface LiveCourse {
  id: string
  teacherId: string
  teacherName: string
  subject: RefItem
  level: RefItem
  title?: string
  description?: string
  price: number
  /** Les creneaux choisis : « WD_18 », « SAT_10 »… */
  slotIds: string[]
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
  /** L'exercice de labo joint au cours (0123, 28/12), ou absent. */
  labo?: string
}

/** Ce qui se modifie après la publication (28/12) : ni le prix ni les séances. */
export interface LiveCourseChanges {
  title?: string
  description?: string | null
  labo?: string | null
}

/** Une occurrence d'un cours en direct : c'est a elle qu'on s'inscrit. */
export interface LiveSession {
  id: string
  courseId: string
  slotId: string
  /** Date ISO. */
  startsAt: string
  durationMinutes: number
  status: 'PLANNED' | 'LIVE' | 'DONE' | 'CANCELLED'
  /** Les inscrits. Il n'y a plus de limite de places (28/12, 0122). */
  inscrits: number
  price: number
  subject: RefItem
  level: RefItem
  teacherId: string
  teacherName: string
  title?: string
}

/** Ce qu'un professeur declare pour creer un cours recurrent. */
export interface LiveCourseInput {
  subjectId: string
  levelId: string
  title?: string
  description?: string
  price: number
  slotIds: string[]
  /** Publier tout de suite, ou garder en brouillon. */
  publish: boolean

  /**
   * Un quiz publié à attacher, facultatif (30/10).
   *
   * Le serveur vérifie qu'il est bien **le sien** et **publié** : un
   * brouillon attaché serait annoncé aux familles qui réservent, et refusé au
   * moment de le passer — elles verraient « Quiz introuvable » après avoir
   * payé une place.
   */
  quizId?: string

  /** Un exercice de labo à joindre, facultatif (0123, 28/12). */
  labo?: string
}

/** Le resultat d'une inscription a une seance. */
export interface EnrolmentResult {
  id: string
  purchaseId?: string
  status: 'PENDING' | 'CONFIRMED' | 'CANCELLED'
  amount: number
  /** Combien de minutes la place reste retenue sans paiement. */
  holdsMinutes?: number
  alreadyEnrolled: boolean
  payment?: 'none' | 'awaiting_confirmation' | 'redirect'
  redirectUrl?: string
  paymentError?: string
  sandbox?: boolean
  /**
   * La place est comprise dans l'abonnement de l'école de l'élève (19/12) :
   * confirmée tout de suite, sans paiement.
   */
  comprise?: boolean
}

export type PurchaseStatus =
  | 'PENDING'
  | 'PAID'
  | 'FAILED'
  | 'CANCELLED'
  | 'REFUNDED'

/** Le portefeuille choisi pour payer. */
export type WalletMethod = 'OM' | 'MOMO'

export interface PurchaseRequest {
  id: string
  status: PurchaseStatus
  amount: number
  /** Vrai quand une demande existait deja pour ce cours et ce compte. */
  alreadyRequested: boolean
  /**
   * Ce que l'acheteur doit faire ensuite :
   *
   * - `none` : rien n'a ete demande a l'operateur — pas de compte marchand
   *   configure, ou aucun portefeuille choisi. La demande est enregistree.
   * - `awaiting_confirmation` : l'operateur a notifie le telephone du payeur.
   *   Il confirme sur son appareil ; nous attendons le webhook.
   * - `redirect` : il faut l'envoyer sur `redirectUrl` (portail, carte).
   */
  payment: 'none' | 'awaiting_confirmation' | 'redirect'
  redirectUrl?: string
  /** Ce qui a empeche la demande de paiement, quand elle a echoue. */
  paymentError?: string
  /**
   * Vrai quand l'encaissement tourne en bac a sable : aucun argent reel ne
   * bouge.
   *
   * L'ecran doit le montrer. Sans cela, une demonstration en bac a sable passe
   * pour un encaissement reel — on croit avoir vendu, et on ne cherche l'argent
   * que des semaines plus tard.
   */
  sandbox?: boolean
}

/** L'etat d'une demande, relu depuis notre serveur. */
export interface PurchaseState {
  id: string
  courseId: string
  status: PurchaseStatus
  amount: number
  method?: string
  paidAt?: string
  /**
   * Ce que l'operateur en dit, quand le webhook n'est pas encore arrive.
   *
   * Information, pas verite : seul un webhook signe modifie l'achat.
   */
  providerStatus?: string
}

/**
 * La mise en avant d'un etablissement.
 *
 * C'est ce qu'il achete avec la formule Master, et ce qu'il achete est
 * precisement d'etre vu par des gens qui n'ont pas de compte : la meme annonce
 * derriere une authentification ne touche personne.
 *
 * `views` n'y figure pas. Le compteur appartient a l'etablissement qui a paye,
 * pas au visiteur, et l'exposer permettrait a un concurrent de mesurer son
 * audience.
 */
export interface Promotion {
  id: string
  institutionId: string
  institutionName: string
  city?: string
  title: string
  message?: string
}

/**
 * Une mise en avant, vue par l'établissement qui l'a payée.
 *
 * `Promotion` plus haut est la même ligne vue par une famille : un titre et
 * un message. Celle-ci porte ce que l'école vient mesurer — l'état, les
 * affichages comptés, et la date de fin. Deux vues, deux noms.
 */
export interface MaPromotion {
  id: string
  title: string
  message?: string
  status: 'DRAFT' | 'ACTIVE' | 'ENDED'
  /** Affichages comptés par le serveur, une fois par personne et par jour. */
  views: number
  startsAt?: string
  endsAt?: string
  createdAt: string
  /** Mon réseau (PRIVATE) ou toute la communauté (PUBLIC, validée par l'équipe — 0121). */
  visibility?: 'PRIVATE' | 'PUBLIC'
  /** Pourquoi l'équipe l'a refusée ; l'école le lit. */
  motifRefus?: string
}

/**
 * Une offre de cours a domicile.
 *
 * C'est ce qu'une famille vient chercher en premier, et c'est publiable : le
 * serveur ouvre les offres actives a tout le monde (migration 0002, « cours :
 * offres actives visibles »). Le tarif y figure — le cacher obligerait a
 * ecrire pour le demander, ce qui est precisement le geste qu'on veut eviter
 * d'imposer avant d'avoir choisi.
 */
export interface TutoringOffer {
  id: string
  teacherId: string
  subject: RefItem
  levels: RefItem[]
  /** AT_STUDENT (chez l'eleve), AT_TEACHER (chez le professeur), ONLINE. */
  mode: 'AT_STUDENT' | 'AT_TEACHER' | 'ONLINE'
  /** Le plancher du tarif horaire. Seul, il vaut prix unique. */
  hourlyRate?: number
  /**
   * Le plafond, ou absent pour un prix unique.
   *
   * En Guinee le tarif se negocie — cette application l'ecrit elle-meme sur
   * la page des repetiteurs. Un nombre unique disait le contraire de ce que
   * tout le monde fait.
   */
  hourlyRateMax?: number
  city?: string
  /** Quartiers desservis — ce qui decide si un professeur peut venir. */
  districts: string[]
  availabilityNote?: string
  description?: string
}

/**
 * Un cours video, tel que la vitrine le montre.
 *
 * Ce qui n'y est pas : le fichier. `local_path` et `remote_url` sont fermes a
 * qui n'a pas achete (migration 0010), et c'est voulu — le programme est la
 * vitrine, la video est la marchandise. Un type qui porterait l'adresse du
 * fichier inviterait a l'afficher.
 */
export interface VideoCourse {
  id: string
  title: string
  description?: string
  /** L'exercice de labo joint (0125) : `ohm`, ou `perso:<id>`. */
  labo?: string
  teacherId: string
  teacherName: string
  /** La photo que le professeur montre (lot 9), absente sinon. */
  teacherPhotoUrl?: string
  subject?: RefItem
  levels: RefItem[]
  price: number
  /** Ce que touche le professeur, commission de 20 % deduite. */
  net: number
  chapterCount: number
  videoCount: number
  /** Duree totale en secondes, quand les durees sont connues. */
  totalSeconds: number
  /**
   * Combien de familles l'ont achete.
   *
   * Vient de la vue `video_courses_ventes`, qui compte des lignes que
   * l'appelant ne peut pas lire : `course_purchases` est fermee par RLS.
   * Sans ce chiffre, « les cours les plus suivis » aurait ete un ordre
   * invente — et un classement faux est pire qu'une liste non classee,
   * parce qu'il est cru.
   */
  sales: number

  /**
   * Les compteurs de la migration 0042.
   *
   * Une vue vaut au moins trente secondes de lecture, une par personne et par
   * jour : en dessous, un fil qui defile fabriquerait des vues qu'on paierait
   * sans que personne ait regarde. Le lot 6 paie 10 000 GNF pour 1 000 vues,
   * et c'est cette definition qui manquait a la promesse.
   *
   * Zero quand la migration n'est pas encore posee : la vitrine se lit avec
   * `select('*')` justement pour que l'absence d'une colonne ne casse rien.
   */
  views: number
  likes: number
  shares: number
  /** Les questions de tous les chapitres du cours. */
  comments: number

  /**
   * La date de creation, en ISO.
   *
   * Elle sert au classement, et a lui seul : un cours de moins de sept jours
   * entre en premiere page sans compteurs, sinon il n'a aucune facon
   * d'obtenir sa premiere vue.
   */
  createdAt: string
}

/** Un element du sommaire : une video, un document, un lien. */
export interface CourseItemPreview {
  id: string
  kind: 'VIDEO' | 'DOCUMENT' | 'LINK'
  title: string
  durationSeconds?: number
}

export interface CourseChapterPreview {
  id: string
  title: string
  description?: string
  position: number
  items: CourseItemPreview[]
}

export interface JobSearchQuery {
  subjectId?: string
  levelId?: string
  city?: string
  contractType?: ContractType
  query?: string
}

export interface TeacherSearchQuery {
  subjectId?: string
  levelId?: string
  /**
   * Le palier : PRIMAIRE | COLLEGE | LYCEE | SUPERIEUR | DIPLOME.
   *
   * Filtre **dur** cote serveur, et non une simple ponderation : un professeur
   * d'universite n'est pas une reponse moins bonne pour un eleve de 9eme, c'est
   * une mauvaise reponse. Il n'apparait pas.
   */
  stage?: string
  /**
   * `AT_STUDENT` | `AT_TEACHER` | `ONLINE`.
   *
   * Les ecrans famille posent `AT_STUDENT` par defaut : une famille d'eleve
   * cherche quelqu'un qui vient a la maison, et lui faire parcourir une liste
   * dont la moitie ne se deplace pas est la premiere liste qu'elle voit du
   * produit.
   */
  mode?: string
  city?: string
  certifiedOnly?: boolean
  minScore?: number
  minExperience?: number
}

export interface Session {
  userId: string
  role: 'TEACHER' | 'INSTITUTION' | 'STUDENT' | 'ADMIN'
  teacherId?: string
  institutionId?: string
  /** Fiche parent, presente pour un compte PARENT. */
  studentId?: string
  /** Ville declaree : sert a restreindre les listes a la zone de l'usager. */
  city?: string
  displayName: string

  /**
   * Les écrans essentiels sont-ils répondus ?
   *
   * --- Pourquoi déduit et non stocké -----------------------------------
   *
   * Une colonne `essentials_done` aurait suffi. Elle aurait aussi pu
   * **mentir** : posée à vrai le jour de l’inscription, elle resterait
   * vraie après qu’un professeur a supprimé sa dernière matière, et elle
   * l’enverrait sur un écran vide en lui disant que tout va bien.
   *
   * Déduit de ce qui existe : une matière déclarée pour un professeur,
   * une classe pour un élève. Une école et un administrateur n’ont aucun
   * écran essentiel, donc toujours vrai.
   *
   * **Facultatif, et vrai quand il manque** : une session construite sans
   * cette information ne doit pas barrer la route. Un barrage posé par
   * erreur enferme quelqu’un dehors de son propre compte ; un barrage
   * manquant le laisse passer, et le pop-up reste là pour le rattraper.
   */
  essentielRepondu?: boolean
}

/**
 * Une présence en cours, telle que le bandeau parent la lit.
 *
 * `minutes` vient du serveur, pas de l'horloge du navigateur : celle d'un
 * téléphone n'est pas toujours juste, et « en direct depuis 23 min » doit être
 * exact — c'est le chiffre sur lequel un parent juge si l'abonnement sert.
 */
export interface LivePresence {
  id: string
  sessionId: string
  /** Le prénom de l'enfant quand la place en porte un. */
  childName?: string
  subjectName?: string
  courseTitle?: string
  minutes: number
  startsAt: string
}

/** Le temps de cours cumulé sur une période. */
export interface StudySummary {
  /** Début de la période, en ISO. */
  since: string
  totalMinutes: number
  /** Une ligne par enfant, la plus longue d'abord. */
  perChild: Array<{ childName: string; minutes: number }>
  perSubject: Array<{ subjectName: string; minutes: number }>
  /** Nombre de séances distinctes suivies. */
  sessions: number
}

/**
 * La rediffusion d'une séance.
 *
 * `embed` est l'adresse du lecteur Cloudflare Stream, signée et temporaire. Elle n'est
 * présente que lorsque `available` est vrai — un champ toujours là mais parfois
 * vide inviterait à l'afficher dans un `iframe` qui échouerait en silence.
 */
/**
 * Un repère de module dans la rediffusion.
 *
 * Des secondes, pas un fichier : découper la vidéo en quatre aurait demandé un
 * ré-encodage, doublé le stockage facturé et multiplié par quatre les URL
 * signées à tenir. `?t=` répond à la même question — « où commence le module
 * que j'ai manqué ? » — sans rien de tout cela.
 */
export interface ReplayChapter {
  index: number
  label: string
  startSeconds: number
}

export interface SessionReplay {
  status: 'NONE' | 'RECORDING' | 'TRANSFERRING' | 'READY' | 'FAILED'
  available: boolean
  /** Le lecteur de Stream, pour les séances enregistrées avant le 31/12. */
  embed?: string
  /**
   * Les séances enregistrées dans R2 (31/12) : le MP4 en 360p et l'audio
   * seul, lus directement par `<video>` et `<audio>`, sans lecteur à charger.
   */
  mp4?: string
  audio?: string
  downloads?: { video?: string; audio?: string }
  /** Poids en octets, mesuré par LiveKit ou estimé d'après la durée. */
  sizes?: { video?: number; audio?: number }
  durationSeconds?: number
  /**
   * Vide quand la séance n'a eu aucun point de contrôle : on ne coupe pas au
   * hasard. Mieux vaut pas de chapitres que des chapitres qui mentent.
   */
  chapters?: ReplayChapter[]
  /** Expiration du lien, en secondes epoch. */
  expiresAt?: number
  title?: string
  startsAt?: string
}

/** Ce que l'ouverture ou la fermeture d'une salle rend au professeur. */
export interface RoomState {
  status: 'LIVE' | 'DONE'
  alreadyOpen?: boolean
  recording: string | null
}

/**
 * Une séance qu'une famille a réservée.
 *
 * Distincte de `LiveSession`, qui décrit la vitrine : ici s'ajoutent l'état de
 * l'inscription, le prénom de l'enfant concerné et la disponibilité de la
 * rediffusion — trois choses qu'un visiteur anonyme ne doit pas voir.
 *
 * Ce qu'elle ne porte pas : l'identifiant de la vidéo. Il n'est lisible
 * qu'accompagné d'une signature, et le faire figurer ici inviterait à le
 * transmettre.
 */
export interface MySession {
  enrolmentId: string
  enrolmentStatus: 'PENDING' | 'CONFIRMED' | 'CANCELLED'
  /** Fin de la réservation provisoire, quand le paiement n'est pas passé. */
  holdsUntil?: string
  childName?: string
  sessionId: string
  slotId: string
  startsAt: string
  durationMinutes: number
  status: 'PLANNED' | 'LIVE' | 'DONE' | 'CANCELLED'
  /** État de la rediffusion, ou absent s'il n'y en aura pas. */
  replay?: 'RECORDING' | 'TRANSFERRING' | 'READY' | 'FAILED'
  courseId: string
  title?: string
  price: number
  subject?: RefItem
  level?: RefItem
  /**
   * Les minutes suivies, comptées par le serveur de visioconférence.
   *
   * Absentes tant que la séance n'a pas eu lieu. Le serveur les renvoie
   * depuis le 12/10 ; le web ne les lisait pas, et la liste des séances
   * passées ne disait donc pas si l'enfant y était.
   */
  minutesAttended?: number
  /** L'exercice de labo joint par le professeur (0123, 28/12). */
  labo?: string
}

/**
 * Un enfant inscrit par un compte parent.
 *
 * --- Pourquoi le web en avait besoin ------------------------------------
 *
 * `POST /live/enrol` accepte un `childId` optionnel, et le web ne l'envoyait
 * jamais : toute place prise depuis le site était enregistrée avec
 * `child_id = null`. Conséquences, pour un parent de deux enfants : les deux
 * réservations se confondaient en une seule ligne par séance, et la preuve de
 * présence disait « Vous étiez là » au lieu de nommer l'enfant.
 *
 * L'application mobile n'avait pas ce défaut — elle lit ses enfants dans sa
 * base locale. Le web les lit directement dans `children` : la règle RLS
 * « enfants : gérés par le parent » existe pour cela.
 */
export interface Child {
  id: string
  firstName: string
  levelId?: string
  levelName?: string
  schoolName?: string
}

/**
 * La preuve de présence : ce qu'un parent reçoit après chaque séance.
 *
 * --- Pourquoi ce type existe --------------------------------------------
 *
 * C'est le cœur de la promesse — il paie, et il sait. Le serveur sert
 * `GET /live/sessions/:id/presence` depuis le 12/10 et l'application le lit ;
 * sur le web, rien ne l'appelait. Une famille qui n'a pas de téléphone
 * Android n'avait donc aucun moyen de vérifier ce qu'elle payait.
 *
 * Ce que ce type ne porte pas, et ne portera pas : ni note, ni classement,
 * ni comparaison avec les autres élèves. EduQuali promet ce qu'il mesure.
 */
export interface PresenceProof {
  sessionId: string
  startsAt: string
  durationMinutes: number
  /** Comptées par le serveur, jamais déclarées par l'élève. */
  minutesAttended: number
  checkpointsAnswered: number
  checkpointsTotal: number
  /** Le prénom de l'élève. Absent pour un compte qui suit pour lui-même. */
  childName?: string
  /**
   * L'heure d'entrée en salle. **Jamais un retard calculé** : un retard se
   * dit avec l'heure d'arrivée, et l'écran ne la commente pas.
   */
  joinedAt?: string
  title?: string
  subject?: string
  level?: string
  /** L'état de l'enregistrement, ou absent s'il n'y en a pas. */
  replay?: 'RECORDING' | 'TRANSFERRING' | 'READY' | 'FAILED'
}

/**
 * Un point de contrôle de module.
 *
 * Quatre par séance (`moduleIndex` 0 à 3). `counts` et `summary` ne sont
 * remplis **que pour le professeur** : montrer « 11 sur 15 ont compris » à un
 * élève lui apprendrait aussi qu'il fait partie des quatre, et c'est exactement
 * ce qui le pousserait à répondre « oui » la prochaine fois.
 */
export interface Checkpoint {
  id: string
  moduleIndex: number
  openedAt: string
  closedAt?: string
  /** Professeur seulement. */
  counts?: CheckpointCounts
  /** Professeur seulement. Une aide pour la pause, jamais une note. */
  summary?: string
  /** Élève seulement : ce qu'il a répondu, pour savoir que c'est parti. */
  myAnswer?: CheckpointAnswer
}

export interface CheckpointCounts {
  yes: number
  partly: number
  no: number
}

export type CheckpointAnswer = 'YES' | 'NO' | 'PARTLY'

export interface CheckpointsView {
  role: 'teacher' | 'student'
  checkpoints: Checkpoint[]
  /** Élève : ses places sur cette séance, quand il y en a plusieurs. */
  enrolmentIds?: string[]
}
