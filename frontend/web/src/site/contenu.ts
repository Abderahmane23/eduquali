/**
 * Ce que disent les pages publiques du site.
 *
 * --- Pourquoi le texte vit ici, et pas dans les composants ---------------
 *
 * Quatre pages, quatre lecteurs, une seule mise en page. Le texte est une
 * donnée : il se relit d'un coup, il se corrige sans toucher au gabarit, et
 * surtout il s'ÉPROUVE — `contenu.test.ts` vérifie sur chaque phrase ce que
 * le propriétaire a décidé le 14/12 :
 *
 *   * un seul appel à l'action, le même partout ;
 *   * aucun prix ;
 *   * aucune preuve inventée — ni témoignage, ni nombre d'élèves ;
 *   * le vouvoiement.
 *
 * --- Ce que chaque phrase a le droit de dire ----------------------------
 *
 * Ce que le produit FAIT, vérifié dans le code avant d'être écrit : quinze
 * places par séance (la base le borne), une présence comptée par le serveur,
 * trois étapes d'inscription, une liste d'élèves qu'on colle. Rien de ce qui
 * est écrit ici n'est une intention.
 *
 * --- L'ordre des lecteurs ------------------------------------------------
 *
 * Les écoles, centres et cabinets de formation d'abord : c'est l'accueil.
 * Puis les élèves, les parents, et une porte pour les professeurs.
 */

import type { IconName } from '../components/ui'

/*
 * L'appel à l'action est propre à chaque page depuis le 18/12 : il nomme le
 * compte que l'on crée (revue de navigation). Un seul par page, le même en
 * haut, après les étapes et en bas.
 */

/** Les écrans du produit. `Visuels.tsx` les porte, `/ecrans/` les sert. */
export type Visuel =
  | 'tableau'
  | 'classe'
  | 'direct'
  | 'seances'
  | 'preuve'
  | 'candidature'
  | 'annonce'
  | 'cours'
  | 'depot'
  | 'offres'
  | 'fiche'
  | 'assistant'

export interface Titre {
  avant: string
  /** Le segment surligné : un seul par titre, c'est le geste de la marque. */
  surligne: string
  apres: string
}

export interface Atout {
  /** Le sur-titre : un mot, qui dit de quoi l'on parle. */
  rubrique: string
  titre: string
  texte: string
  /** Le fait qui le prouve, dit en une ligne. Facultatif. */
  fait?: string
  /**
   * L'écran qui le montre. Absent quand le haut de page le montre déjà : la
   * même carte deux fois de suite se lit comme un gabarit qu'on a oublié de
   * remplir.
   */
  visuel?: Visuel
  /**
   * L'argument le plus fort de la page, posé sur l'ardoise : une seule bande
   * sombre, au milieu, pour que l'œil s'y arrête.
   */
  ardoise?: true
}

export interface PageDuSite {
  cle: 'ecoles' | 'eleves' | 'parents' | 'professeurs'
  chemin: string
  /** Le nom du lecteur dans la navigation. */
  onglet: string
  /** Le titre de l'onglet du navigateur. */
  titreDeLaPage: string
  /** Où mène l'appel à l'action : l'inscription de ce lecteur. */
  inscription: string
  /** L'appel de la page : le compte qu'on y crée, en un geste. */
  appel: string
  hero: {
    surTitre: string
    titre: Titre
    texte: string
    rassure: string
    visuel: Visuel
  }
  /** Ce que le lecteur vit aujourd'hui, dans ses mots. */
  constat: { titre: string; scenes: { question: string; texte: string }[] }
  atouts: Atout[]
  etapes: { titre: string; liste: { titre: string; texte: string }[] }
  questions: { question: string; reponse: string }[]
  final: { titre: Titre; texte: string }

  // --- Les sections que l'accueil seul porte (15/12) ----------------------
  /** « Est-ce pour mon type d'établissement ? », juste après la promesse. */
  lecteurs?: { titre: string; texte: string; cas: { nom: string; texte: string }[] }
  /** Ce qui vient en plus des trois piliers, en plus discret. */
  aussi?: { titre: string; atouts: Atout[] }
  /** « Mon équipe, mes élèves et les parents suivront-ils ? » */
  roles?: {
    titre: string
    vues: { qui: string; texte: string; icone: IconName }[]
  }
  /** « Puis-je confier la liste de mes élèves ? » */
  donnees?: { titre: string; points: { titre: string; texte: string }[] }
}

const ECOLES: PageDuSite = {
  cle: 'ecoles',
  chemin: '/',
  onglet: 'Établissements',
  titreDeLaPage: 'EduQuali — Suivez les cours et la présence de vos élèves',
  inscription: '/inscription/etablissement',
  appel: 'Créer mon espace — 60 jours gratuits',
  hero: {
    surTitre: 'Écoles, centres et cabinets de formation',
    // La tonalité des deux revues du 18/12 : dire ce que le lecteur peut
    // faire, plutôt qu'un slogan à retenir.
    titre: {
      avant: 'Suivez les cours et ',
      surligne: 'la présence de vos élèves.',
      apres: '',
    },
    // Le moment où une école en dur s'en sert (panel du 18/12). « Coupure »
    // est parti le même jour : un cours en ligne ne tient pas une coupure de
    // courant, il se rattrape — la phrase promettait trop.
    texte:
      'Organisez vos classes, retrouvez les présences après chaque séance et '
      + 'aidez les élèves à rattraper un cours interrompu.',
    // Ce qui est gratuit et ce qui se paie, à côté du bouton (revue du
    // 18/12) : « 60 jours gratuits » se lisait comme des cours gratuits.
    rassure:
      'Sans carte bancaire. L’espace établissement est gratuit pendant '
      + 'l’essai. Les séances en direct sont payées séparément, à la '
      + 'réservation.',
    visuel: 'tableau',
  },
  constat: {
    titre: 'Ce qu’un directeur ne voit pas depuis son bureau',
    scenes: [
      {
        question: 'Le cours a-t-il eu lieu ?',
        texte:
          'Une grève, un professeur absent, une coupure de courant : les '
          + 'élèves rentrent à la maison. Les familles veulent savoir si le '
          + 'cours a eu lieu et si leur enfant y a participé.',
      },
      {
        question: 'Qui a vraiment suivi ?',
        texte:
          'Une feuille de présence se signe pour un camarade. Elle ne dit '
          + 'ni l’heure d’arrivée, ni le temps passé en cours.',
      },
      {
        question: 'Qui recruter ?',
        texte:
          'Publiez vos offres et recevez les candidatures des enseignants, '
          + 'avec leur diplôme vérifié.',
      },
    ],
  },
  atouts: [
    {
      rubrique: 'Vos classes',
      titre: 'Vos professeurs, vos classes et vos élèves, saisis une seule fois',
      texte:
        'Ajoutez vos professeurs, créez vos classes, puis collez la liste de '
        + 'vos élèves telle qu’elle est dans votre tableur ou dans WhatsApp : '
        + 'un nom et un numéro par ligne.',
      visuel: 'classe',
    },
    {
      rubrique: 'Les cours',
      titre: 'Vos enseignants donnent leurs cours en direct à des groupes de 15 élèves maximum',
      // Qui paie la place, dit ici et non à la septième question (panel du
      // 18/12) : un fondateur qui le découvre en bas de page le lit comme
      // une chose cachée.
      texte:
        'L’élève lève la main pour parler, et le professeur voit qui a '
        + 'compris. Chaque place se règle à la réservation, par l’élève ou sa '
        + 'famille, par Orange Money ou MTN MoMo.',
      visuel: 'direct',
    },
    {
      rubrique: 'La présence',
      titre: 'Vous savez qui a suivi, à la minute près',
      texte:
        'Chaque séance compte les minutes de chaque élève. Votre tableau de '
        + 'bord les réunit par classe et par semaine, et la liste par élève '
        + 'vous dit qui appeler.',
      fait: 'Le temps de présence est enregistré automatiquement par EduQuali.',
      visuel: 'preuve',
      ardoise: true,
    },
  ],
  aussi: {
    titre: 'Recruter vos professeurs, faire connaître vos inscriptions',
    atouts: [
      {
        rubrique: 'Le recrutement',
        titre: 'Recrutez vos professeurs, et voyez qui a un dossier vérifié',
        texte:
          'Publiez un poste, recevez les candidatures, retenez ou écartez en '
          + 'un geste. L’identité et le diplôme vérifiés se lisent sur la '
          + 'fiche du professeur.',
        visuel: 'candidature',
      },
      {
        rubrique: 'Les annonces',
        titre: 'Faites connaître vos inscriptions aux familles',
        texte:
          'Inscriptions ouvertes, nouvelle filière, journée portes ouvertes : '
          + 'publiez une annonce, et le compteur vous dit combien de fois elle '
          + 'a été vue.',
        visuel: 'annonce',
      },
    ],
  },
  lecteurs: {
    titre: 'Pour une école comme pour un cabinet de formation',
    texte:
      'Les classes, les séances et la présence fonctionnent partout de la '
      + 'même façon.',
    cas: [
      {
        nom: 'Une école ou un lycée',
        texte:
          'Une classe par année et par section, du collège à la Terminale. Les '
          + 'parents lisent la présence dans le compte de leur enfant.',
      },
      {
        nom: 'Un centre ou un cabinet de formation',
        texte:
          'Une classe par promotion ou par module : comptabilité, gestion, '
          + 'marketing, informatique, droit. Vos formateurs enseignent en '
          + 'direct, et vous savez qui a suivi.',
      },
      {
        nom: 'Une université ou un institut',
        texte:
          'Des classes de la licence au master, et des enseignants que vous '
          + 'recrutez en voyant qui a un dossier vérifié.',
      },
    ],
  },
  roles: {
    titre: 'Ce que voit chacun dans votre établissement',
    vues: [
      {
        qui: 'Le directeur',
        icone: 'gauge',
        texte:
          'La présence par classe et par semaine, les séances tenues et à '
          + 'venir, et en tête de liste les élèves qui ont le moins suivi.',
      },
      {
        qui: 'Le professeur',
        icone: 'diploma',
        texte:
          'Ses séances et les élèves attendus. En cours, les mains levées, et '
          + 'les réponses à ses questions, que la classe ne voit pas.',
      },
      {
        qui: 'L’élève',
        icone: 'user',
        texte:
          'L’invitation de son établissement, le groupe de sa classe, la salle '
          + 'de cours sur son téléphone, et l’enregistrement d’une séance '
          + 'manquée.',
      },
      {
        qui: 'Le parent',
        icone: 'home',
        texte:
          'Dans le compte de son enfant, après chaque séance : il était là ou '
          + 'non, les minutes suivies, l’heure d’arrivée.',
      },
    ],
  },
  donnees: {
    titre: 'Ce que deviennent les données de vos élèves',
    points: [
      {
        titre: 'Vous ne voyez que vos élèves',
        texte:
          'Et dans les séances de vos professeurs seulement. Un cours qu’un '
          + 'élève prend ailleurs ne remonte pas chez vous.',
      },
      {
        titre: 'L’élève rejoint sa classe lui-même',
        texte:
          'En acceptant votre invitation. Un groupe de classe ne s’ouvre qu’à '
          + 'ses membres, même si la fiche de votre établissement est visible '
          + 'de tous.',
      },
      {
        titre: 'Ni publicité, ni revente',
        texte:
          'Les données servent à donner les cours et à compter la présence.',
      },
    ],
  },
  etapes: {
    titre: 'Comment créer vos classes virtuelles',
    liste: [
      {
        titre: 'Créez votre compte',
        texte:
          'Votre numéro, un mot de passe et le nom de votre établissement. '
          + 'Puis une adresse de courriel, pour retrouver votre compte.',
      },
      {
        titre: 'Ajoutez vos professeurs et vos classes',
        texte:
          'Vous créez le compte de chaque professeur et vous lui remettez '
          + 'ses identifiants.',
      },
      {
        titre: 'Collez la liste de vos élèves',
        texte:
          'Un nom et un numéro par ligne. Chaque élève crée ensuite son compte '
          + 'avec ce numéro, et rejoint sa classe.',
      },
    ],
  },
  questions: [
    {
      question: 'Un élève peut-il suivre le cours si sa connexion est instable ?',
      reponse:
        'Le cours se suit sur un téléphone. Si la connexion ou le courant '
        + 'coupe, la séance n’est pas perdue : elle est enregistrée et se '
        + 'rattrape.',
    },
    {
      question: 'Nos professeurs ne sont pas à l’aise avec l’informatique.',
      reponse:
        'Vous créez leur compte pour eux et vous leur remettez leurs '
        + 'identifiants. Pour donner un cours, ils ouvrent la séance depuis '
        + 'leur téléphone ou un ordinateur.',
    },
    {
      question: 'Les parents sauront-ils s’en servir ?',
      reponse:
        'Ils n’ont rien à régler. Après chaque séance, le compte de leur '
        + 'enfant affiche une phrase — il était là, ou non — et le nombre de '
        + 'minutes suivies.',
    },
    {
      question: 'Comment la présence est-elle comptée ?',
      reponse:
        'La salle de cours note l’heure où l’élève entre et celle où il sort. '
        + 'Après une coupure, il revient et le compte reprend ; un '
        + 'enregistrement regardé plus tard ne s’ajoute pas à sa présence.',
    },
    {
      question: 'Que veut dire « vérifié » sur la fiche d’un professeur ?',
      reponse:
        'Le professeur dépose sa pièce d’identité et son diplôme. L’équipe '
        + 'd’EduQuali les contrôle avant que la mention s’affiche sur sa '
        + 'fiche.',
    },
    {
      question: 'Comment nos élèves rejoignent-ils leur classe ?',
      reponse:
        'Prévenez-les : chacun crée son compte avec le numéro que vous avez '
        + 'saisi, puis accepte l’invitation de votre établissement. Tant qu’il '
        + 'ne l’a pas fait, il apparaît « Invité » dans votre tableau de bord.',
    },
    {
      question: 'Nos classes comptent plus de quinze élèves.',
      reponse:
        'Une séance en direct compte quinze places, pour que le professeur '
        + 'puisse répondre à chacun. Pour une classe plus nombreuse, il '
        + 'programme plusieurs séances.',
    },
    {
      question: 'Les séances en direct sont-elles comprises dans l’essai ?',
      reponse:
        'L’essai couvre votre espace : classes, présence, recrutement, '
        + 'annonces. Une séance en direct se règle à la réservation, par '
        + 'l’élève ou sa famille, au tarif fixé par le professeur.',
    },
    {
      question: 'Faut-il une carte bancaire pour commencer ?',
      reponse: 'Non. L’essai s’ouvre sans aucun paiement.',
    },
    {
      question: 'Que se passe-t-il après les soixante jours ?',
      reponse:
        'Vous réglez un tarif par élève inscrit, au mois ou à l’année, depuis '
        + 'votre espace. Rien n’est '
        + 'prélevé automatiquement. Sans abonnement, vos classes et vos élèves '
        + 'restent lisibles, et les ajouts attendent le paiement.',
    },
  ],
  final: {
    titre: { avant: 'Créez vos ', surligne: 'classes virtuelles.', apres: '' },
    texte:
      'Soixante jours pour créer vos classes, ajouter vos professeurs et '
      + 'suivre la présence, sans rien payer.',
  },
}

const ELEVES: PageDuSite = {
  cle: 'eleves',
  chemin: '/eleves',
  onglet: 'Élèves',
  titreDeLaPage: 'EduQuali pour les élèves — Posez vos questions en direct',
  inscription: '/inscription/eleve',
  appel: 'Créer mon compte élève',
  hero: {
    surTitre: 'Élèves du collège, du lycée et de l’université',
    titre: {
      avant: 'Posez vos questions ',
      surligne: 'en direct.',
      apres: ' Retrouvez le cours si vous l’avez manqué.',
    },
    texte:
      'Suivez les séances sur votre téléphone et reprenez l’enregistrement '
      + 'si votre connexion coupe.',
    rassure:
      'Sans carte bancaire. L’essai ouvre l’assistant et les quiz ; chaque '
      + 'séance en direct se paie à la réservation.',
    visuel: 'seances',
  },
  constat: {
    titre: 'Ce qui manque quand on révise seul',
    scenes: [
      {
        question: 'À qui poser la question ?',
        texte:
          'Une vidéo ne répond pas. Quand on bloque sur un exercice, on '
          + 'reste bloqué.',
      },
      {
        question: 'Est-ce le bon programme ?',
        texte:
          'Les cours trouvés en ligne suivent souvent le programme d’un '
          + 'autre pays.',
      },
      {
        question: 'Et si le courant coupe ?',
        texte: 'Un cours manqué ne revient pas, et il faut le recopier.',
      },
    ],
  },
  atouts: [
    {
      rubrique: 'Le direct',
      titre: 'Un vrai cours, avec un professeur présent',
      texte:
        'Vous levez la main pour parler, et le professeur vérifie que chacun '
        + 'a compris. Les cours sont rangés par matière et par classe, du '
        + 'collège au master.',
    },
    {
      rubrique: 'Le rattrapage',
      titre: 'Une séance manquée se rattrape',
      texte:
        'La séance est enregistrée. Si le réseau ou le courant vous a '
        + 'lâché, vous la reprenez sur l’enregistrement.',
      visuel: 'preuve',
      ardoise: true,
    },
    {
      rubrique: 'Les révisions',
      titre: 'Des cours enregistrés et des quiz pour réviser',
      texte:
        'Les professeurs publient leurs cours en vidéo, chapitre par '
        + 'chapitre, et des quiz pour vous tester avant un devoir.',
      visuel: 'cours',
    },
    {
      rubrique: 'Entre deux cours',
      titre: 'Vous bloquez sur un exercice ? L’assistant vous montre la méthode',
      texte:
        'Il ne donne pas la réponse : il vous guide une étape à la fois, et '
        + 'vérifie que vous suivez.',
      fait: 'Sans limite pendant l’essai.',
      visuel: 'assistant',
    },
  ],
  etapes: {
    titre: 'Comment suivre votre premier cours',
    liste: [
      {
        titre: 'Créez votre compte',
        texte: 'Votre numéro, un mot de passe, votre nom.',
      },
      {
        titre: 'Choisissez un cours',
        texte: 'Par matière et par classe, en direct ou enregistré.',
      },
      {
        titre: 'Entrez dans la salle',
        texte: 'À l’heure de la séance, depuis votre téléphone.',
      },
    ],
  },
  questions: [
    {
      question: 'Et si ma connexion coupe pendant le cours ?',
      reponse:
        'Vous revenez dans la salle dès qu’elle revient. Et ce que vous avez '
        + 'manqué se rattrape sur l’enregistrement de la séance.',
    },
    {
      question: 'Sur quel appareil puis-je suivre un cours ?',
      reponse:
        'Sur votre téléphone, ou sur ce site depuis un ordinateur.',
    },
    {
      question: 'Comment se paie un cours ?',
      reponse:
        'À la réservation, par Orange Money ou MTN MoMo, pendant l’essai comme '
        + 'après. Votre téléphone reçoit une demande à valider ; vous pouvez '
        + 'aussi indiquer le numéro d’un parent.',
    },
    {
      question: 'Faut-il une carte bancaire ?',
      reponse: 'Non. Le compte s’ouvre sans paiement.',
    },
  ],
  final: {
    titre: { avant: 'Votre place est ', surligne: 'dans la classe.', apres: '' },
    texte:
      'Soixante jours d’essai : l’assistant et les quiz sans limite. Une '
      + 'séance en direct se règle à la réservation, par Orange Money ou MTN '
      + 'MoMo.',
  },
}

const PARENTS: PageDuSite = {
  cle: 'parents',
  chemin: '/parents',
  onglet: 'Parents',
  titreDeLaPage: 'EduQuali pour les parents — Voyez combien de temps votre enfant a suivi',
  inscription: '/inscription/eleve',
  appel: 'Créer le compte de mon enfant',
  hero: {
    surTitre: 'Parents d’élèves',
    titre: {
      avant: 'Après chaque cours, voyez combien de temps votre enfant ',
      surligne: 'a suivi.',
      apres: '',
    },
    texte: 'Consultez sa présence et le contenu travaillé depuis son compte.',
    rassure:
      'Sans carte bancaire. Le compte est celui de votre enfant ; chaque '
      + 'séance se paie à la réservation, depuis le numéro de votre choix.',
    visuel: 'preuve',
  },
  constat: {
    titre: 'Ce qu’on ne sait pas quand on paie un répétiteur',
    scenes: [
      {
        question: 'Est-il venu mardi ?',
        texte: 'Vous payez le mois, et vous n’étiez pas à la maison.',
      },
      {
        question: 'Qu’ont-ils fait pendant l’heure ?',
        texte: 'Rien ne dit quel chapitre a été travaillé.',
      },
      {
        question: 'Qui est-il vraiment ?',
        texte: 'Son niveau et son diplôme, vous les tenez de sa parole.',
      },
    ],
  },
  atouts: [
    {
      rubrique: 'La présence',
      titre: 'Les minutes de votre enfant, après chaque séance',
      texte:
        'Combien de minutes il a suivies, à quelle heure il est arrivé, à '
        + 'combien de questions du professeur il a répondu.',
      fait: 'Le temps de présence est enregistré automatiquement par EduQuali.',
    },
    {
      rubrique: 'Le professeur',
      titre: 'Vous savez qui enseigne',
      texte:
        'Chaque professeur a sa fiche : ses matières, son parcours, et la '
        + 'mention « Vérifié » quand son identité et son diplôme ont été '
        + 'contrôlés.',
      visuel: 'fiche',
      ardoise: true,
    },
    {
      rubrique: 'Le groupe',
      titre: 'Quinze élèves au plus, et un cours qui se rattrape',
      texte:
        'Votre enfant peut poser sa question. Et si le courant a coupé, la '
        + 'séance se reprend sur son enregistrement.',
      visuel: 'seances',
    },
  ],
  etapes: {
    titre: 'Comment commencer',
    liste: [
      {
        titre: 'Créez le compte de votre enfant',
        texte: 'Un numéro, un mot de passe, son nom.',
      },
      {
        titre: 'Réservez une séance',
        texte: 'Par matière et par classe, avec le professeur de votre choix.',
      },
      {
        titre: 'Lisez sa présence',
        texte: 'Elle s’affiche dans son compte après chaque séance.',
      },
    ],
  },
  questions: [
    {
      question: 'Dois-je créer un compte pour moi ?',
      reponse:
        'Non. Le compte est celui de votre enfant. Vous y lisez sa présence '
        + 'après chaque séance.',
    },
    {
      question: 'Puis-je payer depuis mon propre numéro ?',
      reponse:
        'Oui. Au moment de payer, vous indiquez le numéro Orange Money ou '
        + 'MTN MoMo qui règle, et c’est ce téléphone qui valide.',
    },
    {
      question: 'Qui voit les informations de mon enfant ?',
      reponse:
        'Le professeur voit le prénom des élèves inscrits à sa séance. Si son '
        + 'école l’a inscrit dans une classe et qu’il l’a rejointe, elle voit '
        + 'sa présence aux cours de ses professeurs. Le détail est dans nos '
        + 'mentions légales.',
    },
    {
      question: 'Et s’il manque une séance ?',
      reponse:
        'Il la rattrape sur l’enregistrement, et sa présence affiche ce '
        + 'qu’il a réellement suivi.',
    },
  ],
  final: {
    // « Vous payez, vous savez » ne disait pas quoi (revue du 18/12).
    titre: { avant: 'Après chaque séance, ', surligne: 'sa présence s’affiche.', apres: '' },
    texte:
      'Soixante jours d’essai, sans carte bancaire. Chaque séance se règle à '
      + 'la réservation, depuis le numéro de votre choix.',
  },
}

const PROFESSEURS: PageDuSite = {
  cle: 'professeurs',
  chemin: '/enseigner',
  onglet: 'Professeurs',
  titreDeLaPage: 'EduQuali pour les professeurs — Donnez vos cours en ligne, sans vous déplacer',
  inscription: '/inscription/enseignant',
  appel: 'Créer mon compte professeur',
  hero: {
    surTitre: 'Professeurs et répétiteurs',
    titre: {
      avant: 'Donnez vos cours en ligne, ',
      surligne: 'sans vous déplacer.',
      apres: '',
    },
    texte: 'Accueillez jusqu’à 15 élèves par séance et fixez le prix de votre cours.',
    rassure: 'Sans carte bancaire. Un téléphone ou un ordinateur suffit.',
    visuel: 'direct',
  },
  constat: {
    titre: 'Ce que coûte un cours à domicile',
    scenes: [
      {
        question: 'Combien d’heures sur la route ?',
        texte:
          'Traverser la ville pour un seul élève, puis la retraverser pour '
          + 'un autre.',
      },
      {
        question: 'Combien d’élèves par jour ?',
        texte: 'Ce n’est pas votre savoir qui limite votre revenu, c’est le trajet.',
      },
      {
        question: 'Qui vous trouve ?',
        texte: 'Une école qui recrute ne sait pas que vous existez.',
      },
    ],
  },
  atouts: [
    {
      rubrique: 'Le direct',
      titre: 'Une séance, quinze élèves',
      texte:
        'Vous choisissez le créneau, la matière, la classe et votre prix par '
        + 'élève. Les élèves réservent leur place, et vous voyez qui est '
        + 'attendu avant d’entrer dans la salle.',
    },
    {
      rubrique: 'Vos cours vidéo',
      titre: 'Vos cours enregistrés, vendus au prix que vous fixez',
      texte:
        'Vous déposez vos vidéos, chapitre par chapitre. La part retenue '
        + 'vous est indiquée avant la mise en vente, et chaque achat '
        + 's’affiche sur votre tableau de bord.',
      visuel: 'depot',
      ardoise: true,
    },
    {
      rubrique: 'Les écoles',
      titre: 'Les écoles publient leurs postes, vous postulez',
      texte:
        'Vous voyez les offres dans vos matières. Un dossier vérifié — '
        + 'identité et diplôme — s’affiche sur votre fiche et vous distingue.',
      visuel: 'offres',
    },
  ],
  etapes: {
    titre: 'Comment donner votre premier cours',
    liste: [
      {
        titre: 'Créez votre compte',
        texte: 'Votre numéro, un mot de passe, votre nom.',
      },
      {
        titre: 'Indiquez vos matières',
        texte: 'Les élèves et les écoles vous trouvent par matière et par classe.',
      },
      {
        titre: 'Programmez une séance',
        texte: 'Vous choisissez le créneau, les élèves réservent.',
      },
    ],
  },
  questions: [
    {
      question: 'Comment suis-je payé ?',
      reponse:
        'Vos revenus s’affichent sur votre tableau de bord. Vous demandez '
        + 'leur versement, par Orange Money ou MTN MoMo.',
    },
    {
      question: 'Quelle part EduQuali retient-il ?',
      reponse:
        'Votre part s’affiche à côté du prix, pendant que vous le '
        + 'saisissez.',
    },
    {
      question: 'De quel matériel ai-je besoin ?',
      reponse: 'Un téléphone ou un ordinateur, et une connexion.',
    },
    {
      question: 'Une école peut-elle m’ajouter à ses professeurs ?',
      reponse:
        'Oui. Elle vous invite par votre numéro. Vous voyez l’invitation dans '
        + 'votre espace, et vous décidez de la rejoindre.',
    },
    {
      question: 'Puis-je enseigner plusieurs matières ?',
      reponse:
        'Oui. Vous indiquez toutes vos matières, et les classes où vous les '
        + 'enseignez.',
    },
  ],
  final: {
    titre: {
      avant: 'Enseignez à quinze élèves, ',
      surligne: 'depuis chez vous.',
      apres: '',
    },
    texte:
      'Soixante jours d’essai pour publier vos cours et recevoir vos premières '
      + 'réservations, sans rien payer.',
  },
}

/**
 * Les espaces insécables du français, posées une fois pour tout le site.
 *
 * Une espace ordinaire devant « ? » ou « : » laisse le signe passer seul à la
 * ligne suivante : sur un téléphone, la première phrase de l'accueil
 * commençait par « : ». Les écrire à la main dans chaque phrase, c'est en
 * oublier une sur dix ; on les pose donc ici, sur toutes.
 */
export function typographie(texte: string): string {
  return texte
    .replace(/ ([?!;])/g, '\u202f$1')
    .replace(/ :/g, '\u00a0:')
    .replace(/« /g, '«\u00a0')
    .replace(/ »/g, '\u00a0»')
}

const NON_LUS = new Set(['cle', 'chemin', 'inscription', 'visuel', 'icone'])

function habiller<T>(valeur: T): T {
  if (typeof valeur === 'string') return typographie(valeur) as T
  if (Array.isArray(valeur)) return valeur.map(habiller) as T
  if (valeur && typeof valeur === 'object') {
    return Object.fromEntries(
      Object.entries(valeur).map(([cle, v]) => [
        cle,
        NON_LUS.has(cle) ? v : habiller(v),
      ]),
    ) as T
  }
  return valeur
}

/** Les quatre pages, dans l'ordre de la navigation. */
export const PAGES: PageDuSite[] = [ECOLES, ELEVES, PARENTS, PROFESSEURS].map(
  habiller,
)

/** Un profil de la démo de l'accueil. */
export interface ProfilDeDemo {
  cle: 'ecole' | 'cours' | 'enseigner'
  onglet: string
  /** Un vrai écran du produit, marqué « Exemple ». */
  visuel: Visuel
  etapes: string[]
  lien: { texte: string; vers: string }
}

/**
 * La démo par profil de l'accueil (18/12).
 *
 * « En quelques secondes, la personne comprend que le service est pour elle,
 * voit ce qu'il lui apporte et sait quoi faire ensuite. » Trois profils, un
 * écran réel marqué « Exemple », trois étapes, un lien. Pas de fenêtre qui
 * s'ouvre à l'arrivée : c'est le visiteur qui choisit.
 */
export const DEMO: { titre: string; profils: ProfilDeDemo[] } = habiller({
  titre: 'Que voulez-vous faire avec EduQuali ?',
  profils: [
    {
      cle: 'ecole',
      onglet: 'Gérer mon établissement',
      visuel: 'classe',
      etapes: [
        'Créez vos classes et ajoutez vos professeurs.',
        'Collez la liste de vos élèves : un nom et un numéro par ligne.',
        'Après chaque séance, retrouvez la présence de chaque élève.',
      ],
      lien: { texte: 'Créer mon espace — 60 jours gratuits', vers: '/inscription/etablissement' },
    },
    {
      cle: 'cours',
      onglet: 'Trouver un cours',
      visuel: 'preuve',
      etapes: [
        'Choisissez un cours en direct par matière et par classe.',
        'Réservez votre place, payée par Orange Money ou MTN MoMo.',
        'Après la séance, la présence s’affiche dans le compte de l’élève.',
      ],
      lien: { texte: 'Voir la page élèves et parents', vers: '/eleves-et-parents' },
    },
    {
      cle: 'enseigner',
      onglet: 'Enseigner',
      visuel: 'direct',
      etapes: [
        'Indiquez vos matières et les classes où vous enseignez.',
        'Programmez une séance et fixez votre prix.',
        'Les élèves réservent ; vous voyez qui est attendu avant d’entrer.',
      ],
      lien: { texte: 'Voir la page enseignants', vers: '/enseigner' },
    },
  ],
})

export function pageDe(cle: PageDuSite['cle']): PageDuSite {
  const page = PAGES.find((p) => p.cle === cle)
  if (!page) throw new Error(`page inconnue : ${cle}`)
  return page
}
