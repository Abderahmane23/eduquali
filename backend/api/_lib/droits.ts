/**
 * Qui a le droit de quoi, à un seul endroit.
 *
 * --- Ce que ce module remplace -------------------------------------------
 *
 * Rien, et c'est le problème. Les droits étaient répartis sur 163 routes :
 * 41 appels à `teacherIdOf`, 14 à `institutionIdOf`, une lecture de
 * `students` ici, un `X-Service-Key` là. Chaque route avait raison
 * séparément ; aucune ne pouvait être lue à côté des autres.
 *
 * Ce module ne remplace aucune de ces vérifications — les déplacer toutes
 * dans un `if` central serait réécrire l'autorisation de 163 routes à
 * l'aveugle, et une erreur y ouvrirait une porte que personne ne verrait.
 * Il **déclare** : les rôles, les trois façons de garder une route, et la
 * liste de celles qui sont ouvertes exprès.
 *
 * `droits.test.ts` compare la déclaration au code. C'est ce qui donne sa
 * valeur à la liste : une route qui perd sa garde devient publique en
 * silence, et aujourd'hui rien ne le dit.
 */

/** Les quatre rôles. `parent` est parti le 30/10. */
export const ROLES = ['TEACHER', 'INSTITUTION', 'STUDENT', 'ADMIN'] as const

export type Role = (typeof ROLES)[number]

/**
 * Les trois façons de garder une route, et ce que chacune décide.
 *
 * Elles ne sont pas interchangeables, et c'est ce qui rend la liste utile :
 * choisir la mauvaise n'échoue pas, cela autorise trop.
 */
export const GARDES = {
  /**
   * `c.get('userId')` — le middleware de session.
   *
   * Dit *qui* appelle. Ne dit rien de ce qu'il peut faire : c'est à la route
   * d'ajouter `teacherIdOf`, `institutionIdOf` ou une lecture de `students`.
   * Une route qui s'arrête là est ouverte à tout compte connecté.
   */
  session: "c.get('userId')",

  /**
   * `asUser(tokenOf(c))` — RLS décide.
   *
   * La requête part sous le jeton de l'appelant, et Postgres applique ses
   * politiques. C'est la garde la plus forte quand les politiques existent,
   * et la plus trompeuse quand elles manquent : la route a l'air gardée.
   *
   * `check:fonctions` et `check:db` tiennent l'autre bout.
   */
  rls: 'tokenOf(c)',

  /**
   * `X-Service-Key` — le cron, et lui seul.
   *
   * Comparé à `SUPABASE_SERVICE_ROLE_KEY`. Ces routes facturent les écoles,
   * clôturent les concours et engendrent les séances : elles ne doivent
   * jamais être atteignables par un compte, même administrateur.
   */
  service: 'X-Service-Key',
} as const

/**
 * Les routes ouvertes, sans aucune des trois gardes.
 *
 * --- Pourquoi une liste écrite à la main ---------------------------------
 *
 * Parce que c'est la seule qui se relise. Dix-sept routes, chacune ouverte
 * pour une raison nommée ci-dessous ; une dix-huitième apparue sans qu'on
 * l'ajoute ici est soit un oubli de garde, soit une décision que personne
 * n'a prise à voix haute.
 *
 * Les deux webhooks méritent un mot : ils sont ouverts parce qu'un
 * fournisseur ne porte pas de session. Ce qui les garde est la **signature**
 * du corps, vérifiée avant que la charge soit crue. Les retirer de cette
 * liste ne les sécuriserait pas ; leur retirer leur signature, oui.
 */
export const ROUTES_OUVERTES: readonly string[] = [
  // La sonde. Rien d'intime : elle ping la base et rend `ok`.
  'GET /health',

  /*
   * La mesure du réseau (31/12). La page `/mesure` se partage par un lien à
   * des élèves qui n'ont pas forcément de compte. Les cibles sont des
   * adresses déjà publiques ; l'envoi est lu puis oublié ; le relevé ne garde
   * ni adresse IP ni compte, et le plafond `write` le borne.
   */
  'GET /mesures/cibles',

  // La vitrine de l'accueil (31/12) : les cours publiés et publics, avec leur
  // durée, leur formateur et leur établissement. Rien d'autre ne sort.
  'GET /vitrine/cours',
  'POST /mesures/envoi',
  'POST /mesures',

  // Avant la connexion, par définition.
  'GET /auth/numero-libre',
  'POST /auth/mot-de-passe/oublie',
  /*
   * La preuve, et le nouveau mot de passe.
   *
   * Ouverte pour la même raison que la demande : qui a oublié son mot de
   * passe n'a pas de session. Ce qui tient cette route n'est donc pas une
   * garde d'authentification mais le code envoyé par courriel — quinze
   * minutes, cinq essais, un seul usage, et un plafond de débit.
   */
  'POST /auth/mot-de-passe/reinitialiser',

  // L'annuaire public. Devenu public le 02/11 : une famille doit pouvoir
  // regarder avant de créer un compte, sinon elle ne le crée pas.
  'GET /teachers',
  'GET /teachers/:id',
  'GET /institutions/:id',
  // Le lien d'une classe (28/12) : la page dit quelle école et quelle classe
  // invitent, avant de créer un compte. Ni élèves, ni professeurs.
  'GET /classes/rejoindre/:code',
  'GET /schools/names',
  'GET /tutoring/offers',

  // La vitrine d'un cours : bande-annonce, couverture, compteurs. C'est ce
  // qui donne envie d'acheter ; la fermer rendrait le catalogue muet.
  'GET /courses/:id/trailer',
  'GET /courses/:id/cover',
  'GET /courses/counters',
  // Les chiffres d'activité (20/12) : quatre totaux publics, sans nom ni
  // détail, pour qu'un écran vide montre que la vie est ailleurs.
  'GET /activite',

  // Le programme des directs, et leurs aperçus. Même raison.
  'GET /live/sessions/:id/preview',
  'GET /live/courses/:id/preview',
  'GET /live/slots',

  // Les concours, visibles de tous : c'est un classement.
  'GET /contests',
  // Les Olympiades (20/12) : la saison, les épreuves et le tableau des
  // médailles des équipes et des écoles. Aucun nom d'élève.
  'GET /olympiades',
  // Le rapport de la semaine, lu par un parent qui n'a pas de compte. Le
  // jeton tiré au hasard est le droit d'accès ; l'élève peut le changer.
  'GET /rapport/:jeton',
  // Vérifier une attestation par son numéro (29/12, lot 5) : c'est ce que
  // fait un employeur, sans compte. Le nom, la formation, l'établissement.
  'GET /attestations/:numero',
  // La note moyenne des cours du catalogue, sans nom ni commentaire (lot 7).
  'GET /avis-des-cours',
  // La vitrine des cours, lue sans compte (déclarées le 29/12 : elles lisent
  // la session pour savoir ce que le lecteur a acheté, sans jamais refuser).
  'GET /courses',
  'GET /courses/:id/detail',
  'GET /courses/:id/counters',
  // Les avis d'un cours : initiales seules ; la session dit si l'on peut noter.
  'GET /courses/:id/avis',
  // Un labo à soi validé par l'équipe, lisible par un visiteur.
  'GET /labos/perso/:id',
  // La photo d'un professeur, seulement s'il a choisi de la montrer (lot 9).
  'GET /photos/professeurs/:teacherId',

  // Les deux webhooks. Gardés par la signature du corps, pas par une
  // session : LiveKit et Djomy n'en portent pas.
  'POST /live/webhooks/livekit',
  'POST /payments/djomy/webhook',
]

/**
 * Les routes ouvertes qui lisent quand meme la cle de service.
 *
 * --- Pourquoi cette liste existe --------------------------------------
 *
 * La combinaison a l'air fautive : pas de session, et RLS contourne. Le
 * premier controle ecrit disait « jamais », et il a trouve quatre routes
 * — toutes legitimes, chacune pour une raison qui tient :
 *
 *   * on ne peut pas verifier qu'un numero est libre sans lire `profiles`,
 *     et celui qui s'inscrit n'a pas encore de session ;
 *   * un mot de passe oublie se reinitialise par definition sans session ;
 *   * signer une bande-annonce Cloudflare Stream demande un secret, et
 *     c'est la vitrine : la fermer rendrait le catalogue muet ;
 *   * l'annuaire public joint six tables et classe les candidats. Il
 *     pourrait passer par des politiques `anon`, et ce serait mieux — mais
 *     ce serait aussi six politiques a ecrire juste pour une liste deja
 *     publique par decision.
 *
 * La liste est donc exacte dans les deux sens, comme celle d'au-dessus :
 * une cinquieme route qui lirait la cle de service sans session tombe, et
 * c'est le moment ou quelqu'un doit dire pourquoi.
 *
 * ⚠ Ce que cela coute, et qui est assume : `/auth/numero-libre` permet de
 * sonder quels numeros sont inscrits. C'est le prix d'un message utile a
 * l'inscription — « ce numero a deja un compte » — et c'est une
 * enumeration lente, limitee par le plafond de requetes.
 */
export const OUVERTES_AVEC_CLE_DE_SERVICE: readonly string[] = [
  // Avant la connexion : il n'y a pas de session a lire.
  'GET /auth/numero-libre',
  'POST /auth/mot-de-passe/oublie',
  // Elle lit `reinitialisations`, table fermee a tous les clients, et pose
  // le mot de passe par l'API d'administration : les deux demandent la cle.
  'POST /auth/mot-de-passe/reinitialiser',

  // Le relevé de mesure du réseau (31/12) : `mesures_reseau` n'a aucune
  // politique, donc seule la clé de service y écrit. La route n'en lit rien.
  'POST /mesures',
  // Le rattachement d'un professeur à un établissement ne se lit pas ligne à
  // ligne par un visiteur : la clé de service en tire le seul nom.
  'GET /vitrine/cours',

  // La vitrine. Signer une adresse Cloudflare Stream demande un secret, et
  // les compteurs agregent des tables que personne n'a le droit de lire ligne
  // a ligne — ce qui est publie est le total, pas le detail.
  'GET /courses/:id/trailer',
  'GET /courses/:id/cover',
  'GET /courses/counters',
  // Les chiffres d'activité (20/12) : quatre totaux publics, sans nom ni
  // détail, pour qu'un écran vide montre que la vie est ailleurs.
  'GET /activite',
  'GET /live/sessions/:id/preview',
  'GET /live/courses/:id/preview',

  // Les listes publiques par decision du 02/11. Elles pourraient passer par
  // des politiques `anon`, et ce serait mieux : ce serait aussi une dizaine de
  // politiques a ecrire pour des donnees deja publiques. Note comme une dette
  // assumee, et non comme un choix oublie.
  'GET /teachers',
  'GET /institutions/:id',
  'GET /schools/names',
  'GET /contests',
  'GET /tutoring/offers',
  // Les Olympiades : des totaux par équipe et par école, sans nom d'élève.
  'GET /olympiades',
  // Le rapport aux parents : le jeton est le droit d'accès (voir plus haut).
  'GET /rapport/:jeton',
  // Une attestation : la table est fermée à tous les clients ; le numéro tiré
  // au hasard est la clé de lecture (lot 5).
  'GET /attestations/:numero',
  // La vitrine des cours et un labo validé (29/12) : elles joignent des
  // tables fermées aux clients (achats, compteurs, labos à soi) et n'en
  // rendent que la part publique.
  'GET /courses',
  'GET /courses/:id/detail',
  'GET /courses/:id/counters',
  'GET /labos/perso/:id',
  // La photo montrée par un professeur : la signer demande un secret (lot 9).
  'GET /photos/professeurs/:teacherId',
]

/**
 * Ce que chaque rôle peut faire, en mots.
 *
 * --- Ce que cette table est, et ce qu'elle n'est pas ---------------------
 *
 * Elle est la **référence** : ce qu'on répond quand on demande « est-ce
 * qu'une école peut supprimer un cours ? ». Elle n'est pas appliquée à
 * l'exécution — ce sont les routes et les politiques RLS qui autorisent.
 *
 * Écrire une table qui décide vraiment demanderait de faire passer les 163
 * routes par elle. C'est la bonne direction, et c'est aussi la manière la
 * plus sûre de perdre une vérification en chemin. Elle se peuple donc
 * d'abord comme documentation vérifiée, et les routes y viennent une par
 * une.
 */
export const MATRICE: Readonly<Record<Role, readonly string[]>> = {
  TEACHER: [
    'publier et retirer un cours vidéo, avec ses chapitres et ses ressources',
    'relire ses propres cours, même abonnement expiré',
    'ouvrir un cours en direct, tenir la séance, voir les présences',
    'créer, modifier, publier et retirer un quiz',
    'proposer des cours à domicile, et fixer son tarif',
    'lire ses revenus et demander un versement',
    'répondre aux questions sous ses vidéos',
  ],
  INSTITUTION: [
    'créer ses classes, y inscrire des élèves, nommer un professeur par classe',
    'publier une offre d’emploi et lire les candidatures',
    'ajouter un professeur à son établissement',
    'lire ses factures, et le nombre d’élèves qui les détermine',
    'mettre son établissement en avant (formule Illimité)',
  ],
  STUDENT: [
    'acheter un cours vidéo, et le lire tant que l’abonnement court',
    'réserver une place dans un direct, et y lever la main',
    'passer un quiz et un concours',
    'demander son inscription dans un établissement',
    'écrire à un professeur (formule Découverte)',
  ],
  ADMIN: [
    'approuver ou refuser un compte en attente',
    'régler les versements aux professeurs',
    'lire le journal d’audit',
  ],
}
