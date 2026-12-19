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
 *   * un seul appel à l'action par page ;
 *   * aucun prix tapé : les montants vivent sur la page Tarifs, et le seul
 *     pourcentage, la commission, est lu dans `shared/formules/formules.json`
 *     (revue du 19/12) ;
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
import {
  POURCENT_COMMISSION as COMMISSION,
  POURCENT_PROFESSEUR as PART_DU_PROFESSEUR,
  TARIFS,
} from '../lib/formules'

/*
 * La commission et les limites de l'assistant, lues dans le fichier que le
 * serveur facture : une page qui dirait un taux pendant que le serveur en
 * prend un autre serait pire qu'une page muette.
 */
const ASSISTANT_PAR_JOUR = TARIFS.formules.find((f) => f.code === 'FREE')?.quotas.assistant?.max
const ILLIMITE = TARIFS.formules.find((f) => f.code === 'MASTER')?.nom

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
    /** Un lien sous l'appel, pour qui veut regarder avant de créer un compte. */
    lien?: { texte: string; vers: string }
    visuel: Visuel
  }
  /**
   * Trois questions ou trois avantages, juste après le haut de page. Absent
   * de la page des élèves : leur ordre passe du haut de page au direct.
   */
  constat?: { titre: string; scenes: { question: string; texte: string }[] }
  atouts: Atout[]
  etapes: { titre: string; liste: { titre: string; texte: string }[] }
  questions: { question: string; reponse: string }[]
  final: { titre: Titre; texte: string }

  // --- Les sections que certaines pages seulement portent ------------------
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
  appel: 'Créer l’espace de mon établissement',
  hero: {
    surTitre: 'Pour les écoles, centres et universités',
    // La tonalité des revues du 18/12 : dire ce que le lecteur peut faire,
    // plutôt qu'un slogan à retenir.
    titre: {
      avant: 'Suivez les cours et ',
      surligne: 'la présence de vos élèves.',
      apres: '',
    },
    // « Reprendre » et non « continuer » : un cours en ligne ne tient pas une
    // coupure de courant, il se reprend sur son enregistrement.
    texte:
      'Organisez vos classes, consultez la présence après chaque séance et '
      + 'aidez les élèves à reprendre un cours interrompu.',
    // La seconde phrase, sur les séances payées à la réservation, est
    // retirée à la demande du propriétaire (19/12) : elle reste dans « Les
    // cours », dans la FAQ et sur la page Tarifs.
    rassure: '60 jours gratuits, sans carte bancaire.',
    visuel: 'tableau',
  },
  // Revue du 19/12 : trois bénéfices après le sélecteur, à la place des
  // trois questions d'un directeur.
  constat: {
    titre: 'Vos classes, la présence et les cours, au même endroit',
    scenes: [
      {
        question: 'Organiser vos classes',
        texte:
          'Vos professeurs, vos classes et vos élèves sont saisis une seule '
          + 'fois.',
      },
      {
        question: 'Suivre les présences',
        texte:
          'Après chaque séance, vous savez qui a suivi, et combien de minutes.',
      },
      {
        question: 'Garder les cours accessibles',
        texte:
          'Une séance interrompue par une coupure se reprend sur son '
          + 'enregistrement.',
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
    titre: 'Recruter vos professeurs, faire connaître votre établissement',
    atouts: [
      {
        rubrique: 'Le recrutement',
        titre: 'Recrutez vos professeurs',
        // Revue du 19/12 : « vérifié » ne se promet que là où le contrôle a
        // eu lieu.
        texte:
          'Publiez vos offres et recevez des candidatures. La fiche d’un '
          + 'enseignant indique « Identité et diplôme vérifiés » lorsque ces '
          + 'contrôles ont été effectués.',
        visuel: 'candidature',
      },
      {
        rubrique: 'Les annonces',
        // Une annonce publique paraît dans l'application, chez les élèves
        // qui l'utilisent : c'est l'école qui se fait connaître d'eux, pas
        // un message à ses propres familles (19/12).
        titre: 'Faites connaître votre établissement aux élèves d’EduQuali',
        texte:
          'Inscriptions ouvertes, nouvelle filière, journée portes ouvertes : '
          + 'votre annonce paraît dans l’application, chez les élèves qui '
          + 'l’utilisent. Le compteur vous dit combien de fois elle a été vue.',
        visuel: 'annonce',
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
      // Revue du 19/12 : « Ils n'ont rien à régler » se lisait « rien à
      // payer », alors que chaque séance se paie.
      question: 'Les parents doivent-ils créer leur propre compte ?',
      reponse:
        'Le compte est créé au nom de l’élève. La famille peut y consulter sa '
        + 'présence après chaque séance. Les séances en direct se paient à la '
        + 'réservation.',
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
        'Le professeur dépose sa pièce d’identité et son diplôme. Une fois '
        + 'que l’équipe d’EduQuali les a contrôlés, sa fiche indique '
        + '« Identité et diplôme vérifiés ».',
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
    // Aligné sur la page Tarifs (revue du 19/12).
    rassure:
      'Créez votre compte sans carte bancaire. Pendant l’essai, découvrez '
      + 'les fonctionnalités incluses ; les séances en direct se paient à la '
      + 'réservation.',
    lien: { texte: 'Voir les cours disponibles', vers: '/direct' },
    visuel: 'seances',
  },
  // Revue du 19/12 : le haut de page, puis le direct, les enregistrements,
  // l'assistant et les quiz. La coupure se dit dans les enregistrements, en
  // disant ce que l'élève peut faire.
  atouts: [
    {
      rubrique: 'Le direct',
      titre: 'Un vrai cours, avec un professeur présent',
      texte:
        'Vous levez la main pour poser votre question, et le professeur '
        + 'vérifie que chacun a compris. Les cours sont rangés par matière et '
        + 'par classe, du collège au master.',
    },
    {
      rubrique: 'Les enregistrements',
      titre: 'Si la connexion coupe, vous pouvez reprendre le cours',
      texte:
        'L’enregistrement vous permet de revoir la séance une fois votre '
        + 'connexion rétablie. Les professeurs publient aussi leurs cours en '
        + 'vidéo, chapitre par chapitre.',
      visuel: 'cours',
      ardoise: true,
    },
    {
      rubrique: 'L’assistant et les quiz',
      titre: 'Vous bloquez sur un exercice ? L’assistant vous montre la méthode',
      texte:
        'Il vous guide une étape à la fois, sans donner la réponse. Les quiz '
        + 'des professeurs vous testent avant un devoir.',
      fait:
        `L’assistant est sans limite pendant l’essai, puis ${ASSISTANT_PAR_JOUR} `
        + `questions par jour, ou sans limite avec l’abonnement ${ILLIMITE}.`,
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
  // Le parcours parent : le même compte élève, et un écran qui dit au
  // parent que le compte est au nom de son enfant (19/12).
  inscription: '/inscription/parent',
  appel: 'Créer le compte de mon enfant',
  hero: {
    surTitre: 'Parents d’élèves',
    titre: {
      avant: 'Après chaque cours, voyez combien de temps votre enfant ',
      surligne: 'a suivi.',
      apres: '',
    },
    // Ce que le parent voit vraiment : la présence, et le titre que le
    // professeur a donné au cours (écran de présence, 19/12).
    texte: 'Consultez sa présence et le titre de chaque cours depuis son compte.',
    // Le compte et le paiement, dits dès le haut (revue du 19/12).
    rassure:
      'Sans carte bancaire. Vous n’avez pas besoin de créer un compte parent '
      + 'distinct : votre enfant a son compte, et vous pouvez régler chaque '
      + 'séance à la réservation, depuis le numéro Orange Money ou MTN MoMo de '
      + 'votre choix.',
    visuel: 'preuve',
  },
  constat: {
    titre: 'Les questions que les familles se posent',
    scenes: [
      {
        question: 'Le cours a-t-il eu lieu ?',
        texte: 'Consultez la présence après la séance.',
      },
      {
        question: 'Qu’ont-ils travaillé ?',
        texte: 'Retrouvez le contenu abordé, si cette information est disponible.',
      },
      {
        question: 'Qui enseigne ?',
        texte:
          'Consultez les matières et le parcours du professeur, ainsi que le '
          + 'statut de vérification de son identité et de son diplôme.',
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
        + 'mention « Identité et diplôme vérifiés » lorsque ces contrôles ont '
        + 'été effectués.',
      visuel: 'fiche',
      ardoise: true,
    },
  ],
  donnees: {
    titre: 'Qui voit les informations de votre enfant',
    points: [
      {
        titre: 'Le professeur',
        texte: 'Il voit le prénom des élèves inscrits à sa séance.',
      },
      {
        titre: 'Son école',
        texte:
          'Si elle l’a inscrit dans une classe et qu’il l’a rejointe, elle voit '
          + 'sa présence aux cours de ses professeurs.',
      },
      {
        titre: 'Ni publicité, ni revente',
        texte:
          'Les données servent à donner les cours et à compter la présence.',
      },
    ],
  },
  etapes: {
    titre: 'Comment commencer',
    liste: [
      {
        titre: 'Créez le compte de votre enfant',
        texte: 'Un numéro, un mot de passe, son nom.',
      },
      {
        titre: 'Réservez une séance',
        texte:
          'Choisissez la matière et le professeur, puis payez par Orange Money '
          + 'ou MTN MoMo.',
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
      question: 'Combien coûte une séance ?',
      reponse:
        'Chaque professeur fixe le prix de sa séance. Il s’affiche avant la '
        + 'réservation.',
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
    // Ce qui est gratuit et ce qui se prélève, à côté du premier bouton
    // (revue du 19/12).
    rassure:
      'L’inscription et la publication de cours sont gratuites. EduQuali '
      + `prélève ${COMMISSION} sur chaque vente ; votre part est affichée avant `
      + 'la mise en vente.',
    visuel: 'direct',
  },
  // Revue du 19/12 : ce que le professeur gagne, et non ce que lui coûte le
  // cours à domicile.
  constat: {
    titre: 'Développez votre activité sans multiplier les déplacements',
    scenes: [
      {
        question: 'Plusieurs élèves à la fois',
        texte:
          'Une séance en ligne accueille jusqu’à quinze élèves, sans trajet '
          + 'entre deux maisons.',
      },
      {
        question: 'Vendre vos cours enregistrés',
        texte:
          'Vos cours en vidéo se vendent au prix que vous fixez, même quand '
          + 'vous n’êtes pas en ligne.',
      },
      {
        question: 'Être visible auprès des écoles',
        texte:
          'Les écoles publient leurs offres, et votre fiche montre vos '
          + 'matières et votre parcours.',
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
        'Vous déposez vos vidéos, chapitre par chapitre. Votre part vous est '
        + 'indiquée avant la mise en vente, et chaque achat s’affiche sur votre '
        + 'tableau de bord.',
      visuel: 'depot',
      ardoise: true,
    },
    {
      rubrique: 'Les offres d’emploi',
      titre: 'Les écoles publient leurs postes, vous postulez',
      texte:
        'Vous voyez les offres dans vos matières, et vous suivez vos '
        + 'candidatures depuis votre espace.',
      visuel: 'offres',
    },
    {
      rubrique: 'La vérification',
      titre: 'Un profil vérifié vous distingue',
      texte:
        'Déposez votre pièce d’identité et votre diplôme. Une fois contrôlés, '
        + 'votre fiche indique « Identité et diplôme vérifiés ».',
      visuel: 'fiche',
    },
    {
      rubrique: 'Vos revenus',
      titre: 'Votre part, avant chaque vente',
      texte:
        `EduQuali prélève ${COMMISSION} du prix de chaque vente, et votre part `
        + `de ${PART_DU_PROFESSEUR} s’affiche pendant que vous saisissez le prix. `
        + 'Vous demandez le versement de vos revenus par Orange Money ou MTN '
        + 'MoMo.',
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
        `EduQuali prélève ${COMMISSION} du prix de chaque vente. Votre part, `
        + `${PART_DU_PROFESSEUR}, s’affiche à côté du prix pendant que vous le `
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
    // Revue du 19/12 : pas d'essai à promettre à qui ne paie rien.
    texte:
      'Inscrivez-vous et publiez vos cours gratuitement. Avant chaque vente, '
      + `vérifiez le montant de votre part après la commission de ${COMMISSION}.`,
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

const NON_LUS = new Set(['cle', 'chemin', 'inscription', 'visuel', 'icone', 'vers'])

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
  /** Ce que ce profil y fait, en une phrase. */
  resume: string
  /** La suite pour ce profil, et pour lui seul. */
  lien: { texte: string; vers: string }
}

/**
 * Le sélecteur de profil de l'accueil (18/12, resserré le 19/12).
 *
 * « En quelques secondes, la personne comprend que le service est pour elle,
 * voit ce qu'il lui apporte et sait quoi faire ensuite. » Trois profils, un
 * écran réel marqué « Exemple », une phrase, un lien. Les trois étapes de
 * l'école répétaient « Comment créer vos classes virtuelles », plus bas :
 * elles sont restées là-bas (revue du 19/12). Pas de fenêtre qui s'ouvre à
 * l'arrivée : c'est le visiteur qui choisit.
 */
export const DEMO: { titre: string; profils: ProfilDeDemo[] } = habiller({
  titre: 'Que voulez-vous faire avec EduQuali ?',
  profils: [
    {
      cle: 'ecole',
      onglet: 'Gérer mon établissement',
      visuel: 'classe',
      resume:
        'Créez vos classes, ajoutez vos professeurs et retrouvez la présence de '
        + 'chaque élève après chaque séance.',
      lien: { texte: ECOLES.appel, vers: ECOLES.inscription },
    },
    {
      cle: 'cours',
      onglet: 'Trouver un cours',
      visuel: 'preuve',
      resume:
        'Choisissez un cours en direct, réservez votre place par Orange Money '
        + 'ou MTN MoMo, et retrouvez la présence dans le compte de l’élève.',
      lien: { texte: 'Voir la page élèves et parents', vers: '/eleves-et-parents' },
    },
    {
      cle: 'enseigner',
      onglet: 'Enseigner',
      visuel: 'direct',
      resume:
        'Programmez vos séances au prix que vous fixez : les élèves réservent, '
        + 'et vous voyez qui est attendu.',
      lien: { texte: 'Voir la page enseignants', vers: '/enseigner' },
    },
  ],
})

export function pageDe(cle: PageDuSite['cle']): PageDuSite {
  const page = PAGES.find((p) => p.cle === cle)
  if (!page) throw new Error(`page inconnue : ${cle}`)
  return page
}
