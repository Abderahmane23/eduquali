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
 * Ce que le produit FAIT, vérifié dans le code avant d'être écrit : pas de
 * limite de places par séance (0122, 28/12), une présence comptée par le serveur,
 * trois étapes d'inscription, une liste d'élèves qu'on colle. Rien de ce qui
 * est écrit ici n'est une intention.
 *
 * --- L'ordre des lecteurs ------------------------------------------------
 *
 * Les écoles, centres et cabinets de formation d'abord : c'est l'accueil.
 * Puis les élèves, les parents, et une porte pour les professeurs.
 */

import { typographie } from '../lib/typographie'
import type { IconName } from '../components/ui'
/*
 * La commission, lue dans le fichier que le serveur facture : une page qui
 * dirait un taux pendant que le serveur en prend un autre serait pire qu'une
 * page muette.
 */
import {
  POURCENT_COMMISSION as COMMISSION,
  POURCENT_PROFESSEUR as PART_DU_PROFESSEUR,
} from '../lib/formules'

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
  | 'offres'
  | 'fiche'
  | 'assistant'
  // Pris sur l'application web à la taille d'un téléphone (22/12).
  // Depuis le 28/12 : la page d'un professeur, son tableau, un chapitre.
  | 'page-prof'
  | 'tableau-prof'
  // Le Studio IA (28/12, lot 2).
  | 'studio'
  | 'lecon'
  | 'labo'
  | 'quiz'
  | 'catalogue'
  | 'classement'
  | 'groupe'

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
  cle: 'ecoles' | 'cabinets' | 'eleves' | 'parents' | 'professeurs'
  chemin: string
  /** Le nom du lecteur dans la navigation. */
  onglet: string
  /** Le titre de l'onglet du navigateur. */
  titreDeLaPage: string
  /** Où mène l'appel à l'action : l'inscription de ce lecteur. */
  inscription: string
  /** L'appel de la page : le compte qu'on y crée, en un geste. */
  appel: string
  /**
   * Où mène l'appel, quand ce n'est pas l'inscription (19/12) : « Trouver un
   * cours » chez les élèves. L'inscription passe alors dans le lien du haut.
   */
  appelVers?: string
  hero: {
    surTitre: string
    titre: Titre
    texte: string
    rassure: string
    /** Un lien sous l'appel, pour qui veut regarder avant de créer un compte. */
    lien?: { texte: string; vers: string }
    visuel: Visuel
    /**
     * Plusieurs écrans en éventail, à la place d'un seul (19/12) : l'étendue
     * du produit, et non la seule présence. Le premier est devant.
     */
    eventail?: Visuel[]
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

  /** Les Olympiades EduQuali, mises en avant (20/12) : écoles et élèves. */
  olympiades?: { rubrique: string; titre: string; texte: string }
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
  // La première page est celle des professeurs depuis le 19/12 ; celle-ci
  // passe à `/ecoles`.
  chemin: '/ecoles',
  // Les cabinets ont leur page depuis le 31/12 : celle-ci parle aux écoles.
  onglet: 'Écoles',
  titreDeLaPage: 'EduQuali pour les écoles — Créez vos classes virtuelles',
  inscription: '/inscription/etablissement',
  // Le même appel sur l'accueil, les cabinets et les écoles (31/12), et dans
  // l'en-tête : l'essai de soixante jours d'un établissement.
  appel: 'Essayer gratuitement',
  hero: {
    surTitre: 'Pour les écoles',
    // Revue du 19/12 : l'offre complète de l'école d'abord ; la présence
    // devient un bénéfice parmi d'autres.
    titre: {
      avant: 'Créez vos classes virtuelles. ',
      surligne: 'Suivez chaque apprenant.',
      apres: '',
    },
    texte:
      'Cours en direct enregistrés, labos et présence à la minute, sur des '
      + 'comptes dédiés à vos élèves et à vos professeurs.',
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
  // Revue du 19/12 : la suite complète — le direct et sa rediffusion, les
  // quiz, les groupes de discussion, l'assistant IA, la présence, le
  // classement. Une chose par rangée, deux phrases au plus.
  atouts: [
    {
      rubrique: 'Les cours',
      titre: 'Le direct et son enregistrement, au même endroit',
      // Décision du 19/12 : l'abonnement de l'école comprend les séances de
      // ses professeurs (`ecoleQuiCouvre`, côté serveur).
      texte:
        'Vos enseignants donnent leurs cours en direct à toute une classe, et '
        + 'chaque séance est enregistrée. De 4 à 10 séances par apprenant et par '
        + 'mois sont comprises dans l’abonnement, selon le niveau choisi.',
      visuel: 'direct',
    },
    {
      rubrique: 'Les quiz',
      titre: 'Des quiz pour vérifier ce qui est compris',
      texte:
        'Vos enseignants les créent en quelques minutes, et chaque quiz '
        + 'terminé rapporte des points à l’élève.',
      visuel: 'quiz',
    },
    // Les laboratoires (22/12) : demandés par le propriétaire avec leurs
    // captures. Cinq défis par jour dans chaque labo.
    {
      rubrique: 'Les laboratoires',
      titre: 'Des laboratoires pour expérimenter sur un téléphone',
      texte:
        'Vos élèves règlent un circuit, tracent une courbe ou équilibrent une '
        + 'équation. Chaque laboratoire propose cinq défis par jour.',
      visuel: 'labo',
    },
    {
      rubrique: 'Les groupes',
      titre: 'Un groupe de discussion pour chaque classe',
      texte:
        'Professeurs et élèves y partagent les exercices et les fichiers à '
        + 'corriger.',
      visuel: 'groupe',
    },
    {
      rubrique: 'L’assistant IA',
      titre: 'Un assistant pour préparer les cours et guider les exercices',
      texte:
        'Il aide l’enseignant à préparer ses cours, et guide l’élève sur ses '
        + 'exercices sans donner la réponse.',
      visuel: 'assistant',
    },
    {
      rubrique: 'La présence',
      titre: 'Vous savez qui a suivi, à la minute près',
      texte:
        'Chaque séance compte les minutes de chaque élève, réunies par classe '
        + 'et par semaine.',
      visuel: 'preuve',
      ardoise: true,
    },
    {
      rubrique: 'Le classement',
      titre: 'Des points pour chaque effort',
      texte:
        'Chaque quiz, séance ou défi de labo rapporte des points, et une '
        + 'place au classement des élèves.',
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
          'Publiez vos offres et recevez des candidatures, avec la mention '
          + '« Identité et diplôme vérifiés » quand ces contrôles ont eu lieu.',
        visuel: 'candidature',
      },
      {
        rubrique: 'Les annonces',
        // Une annonce publique paraît dans l'application, chez les élèves
        // qui l'utilisent : c'est l'école qui se fait connaître d'eux, pas
        // un message à ses propres familles (19/12).
        titre: 'Faites connaître votre établissement aux élèves d’EduQuali',
        texte:
          'Votre annonce paraît chez tous les élèves de l’application, avec un '
          + 'compteur de vues. Une par mois est comprise avec Pro, dix avec Ultime.',
        visuel: 'annonce',
      },
      // La marque blanche (31/12).
      {
        rubrique: 'Votre marque',
        titre: 'Votre logo et vos couleurs',
        texte:
          'Vos élèves et vos professeurs retrouvent votre école dans leur espace '
          + 'et sur le lien de vos classes.',
      },
    ],
  },
  // L'offre en clair (revue du 19/12) : un paiement mensuel par élève, et ce
  // que chacun y trouve.
  roles: {
    titre: 'Ce que chacun trouve dans votre espace',
    vues: [
      {
        qui: 'L’établissement',
        icone: 'gauge',
        texte:
          'Les classes, la présence par classe et par semaine, le recrutement '
          + 'et les annonces.',
      },
      {
        qui: 'L’enseignant',
        icone: 'diploma',
        texte:
          'L’assistant IA pour ses cours et ses quiz, et un espace d’échange '
          + 'avec ses élèves.',
      },
      {
        qui: 'L’élève',
        icone: 'user',
        texte:
          'Les cours en direct de ses professeurs, leurs cours enregistrés, et '
          + 'l’assistant IA pour ses exercices.',
      },
      {
        qui: 'Le parent',
        icone: 'home',
        texte:
          'La présence de son enfant après chaque séance, dans son compte.',
      },
    ],
  },
  donnees: {
    titre: 'Ce que deviennent les données de vos élèves',
    points: [
      {
        titre: 'Vous ne voyez que vos élèves',
        texte:
          'Et seulement dans les séances de vos professeurs.',
      },
      {
        titre: 'L’élève rejoint sa classe lui-même',
        texte:
          'En acceptant votre invitation ; un groupe de classe ne s’ouvre qu’à '
          + 'ses membres.',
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
          'Votre numéro, un mot de passe et le nom de votre établissement.',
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
          'Un nom et un numéro par ligne ; chaque élève rejoint sa classe en '
          + 'créant son compte.',
      },
    ],
  },
  // Cinq questions (19/12) : « les pages ont trop de texte ». Le compte des
  // parents, la vérification, l'invitation et la carte bancaire se lisent
  // déjà plus haut.
  questions: [
    {
      question: 'Un élève peut-il suivre le cours si sa connexion est instable ?',
      reponse:
        'Oui, sur un téléphone. Si la connexion ou le courant coupe, la '
        + 'séance se rattrape sur son enregistrement.',
    },
    {
      // Décision du 19/12 : les séances de l'école sont comprises.
      question: 'Les séances en direct sont-elles comprises ?',
      reponse:
        'Oui, celles de vos professeurs, de 4 à 10 par apprenant et par mois '
        + 'selon l’abonnement. Au-delà, ou avec un autre professeur, la séance '
        + 'se paie à la réservation.',
    },
    {
      question: 'Que se passe-t-il après les soixante jours ?',
      reponse:
        'Vous réglez un tarif par apprenant, au mois ou à l’année, depuis votre '
        + 'espace : rien n’est prélevé automatiquement. Sans abonnement, vos '
        + 'classes restent lisibles.',
    },
    {
      question: 'Comment la présence est-elle comptée ?',
      reponse:
        'La salle de cours note l’heure où l’élève entre et celle où il sort. '
        + 'Un enregistrement regardé plus tard ne s’ajoute pas à sa présence.',
    },
  ],
  olympiades: {
    rubrique: 'Olympiades EduQuali',
    titre: 'Dix de vos élèves contre les autres écoles.',
    texte:
      'Une épreuve par semaine pour préparer le BEPC et le BAC, de janvier à '
      + 'mai, à Conakry. Votre équipe marque quand 8 élèves sur 10 la passent.',
  },
  final: {
    titre: { avant: 'Créez vos ', surligne: 'classes virtuelles.', apres: '' },
    texte:
      'Soixante jours pour créer vos classes, ajouter vos professeurs et '
      + 'suivre la présence, sans rien payer.',
  },
}

/**
 * La page des cabinets et centres de formation (31/12).
 *
 * Ils sont des clients au même titre que les écoles (décision du 28/12) :
 * ils forment des professionnels à une certification. Ce qui les décide :
 * toucher des apprenants hors de leur salle, vendre un cours enregistré sans
 * le redonner, et garder leurs contenus à leur nom.
 */
const CABINETS: PageDuSite = {
  cle: 'cabinets',
  chemin: '/cabinets',
  onglet: 'Cabinets',
  titreDeLaPage: 'EduQuali pour les cabinets de formation — Vendez vos formations en ligne',
  inscription: '/inscription/etablissement',
  appel: 'Essayer gratuitement',
  hero: {
    surTitre: 'Pour les cabinets et centres de formation',
    titre: {
      avant: 'Vendez vos formations en ligne. ',
      surligne: 'Formez dans toute la Guinée.',
      apres: '',
    },
    texte:
      'Cours en direct, vidéos, quiz et labos, à votre nom et à vos couleurs. '
      + 'Vos apprenants vous suivent depuis leur téléphone.',
    rassure: '60 jours gratuits, sans carte bancaire.',
    visuel: 'tableau',
  },
  constat: {
    titre: 'Ce qui change pour votre cabinet',
    scenes: [
      {
        question: 'De nouveaux apprenants',
        texte:
          'Vos formations ne dépendent plus d’une salle : on les suit de '
          + 'Conakry, de Kankan ou de Labé.',
      },
      {
        question: 'Un cours enregistré une fois',
        texte:
          'Une vidéo publiée se vend autant de fois qu’on l’achète, sans '
          + 'nouvelle séance à donner.',
      },
      {
        question: 'Vos contenus restent à vous',
        texte:
          'Gardez-les privés pour vos apprenants, ou vendez-les à toute la '
          + 'communauté EduQuali.',
      },
    ],
  },
  atouts: [
    {
      rubrique: 'Les cours en direct',
      titre: 'Le direct et son enregistrement, au même endroit',
      texte:
        'Vos formateurs donnent leurs cours en direct, et chaque séance est '
        + 'enregistrée. Vos apprenants la revoient à leur rythme.',
      visuel: 'direct',
    },
    {
      rubrique: 'Les cours vidéo',
      titre: 'Enregistrez une fois, vendez sans limite',
      texte:
        'Publiez vos cours vidéo au prix que vous fixez. Un cours privé reste '
        + 'à vos apprenants ; un cours public s’ouvre à toute la communauté.',
      visuel: 'catalogue',
      ardoise: true,
    },
    {
      rubrique: 'Le Studio IA',
      titre: 'Créez plus vite avec l’IA',
      texte:
        'Un cours, un quiz ou le script d’une vidéo, écrits avec l’IA et relus '
        + 'par vous. Et vos propres laboratoires interactifs, à partir de nos modèles.',
      visuel: 'studio',
    },
    {
      rubrique: 'Les groupes',
      titre: 'Un groupe d’échange pour chaque formation',
      texte:
        'Formateurs et apprenants y partagent les exercices, les documents et '
        + 'leurs questions.',
      visuel: 'groupe',
    },
    {
      rubrique: 'Le suivi',
      titre: 'Vous savez qui a suivi, à la minute près',
      texte:
        'Chaque séance compte les minutes de chaque apprenant. '
        + 'Dès l’abonnement Pro, le suivi de leurs paiements et leurs attestations vérifiables en ligne.',
      visuel: 'preuve',
    },
  ],
  aussi: {
    titre: 'Se faire connaître, à son nom',
    atouts: [
      {
        rubrique: 'Votre marque',
        titre: 'Votre logo et vos couleurs',
        texte:
          'Vos apprenants retrouvent votre cabinet dans leur espace et sur le '
          + 'lien de vos formations.',
      },
      {
        rubrique: 'Les annonces',
        titre: 'Faites connaître vos formations aux apprenants d’EduQuali',
        texte:
          'Votre annonce paraît chez tous les apprenants de l’application, avec '
          + 'un compteur de vues. Une par mois est comprise avec Pro, dix avec Ultime.',
        visuel: 'annonce',
      },
    ],
  },
  roles: {
    titre: 'Ce que chacun trouve dans votre espace',
    vues: [
      {
        qui: 'Le cabinet',
        icone: 'gauge',
        texte: 'Les formations, la présence par semaine, les paiements des apprenants et les annonces.',
      },
      {
        qui: 'Le formateur',
        icone: 'diploma',
        texte: 'Le Studio IA pour ses cours et ses quiz, et un groupe d’échange avec ses apprenants.',
      },
      {
        qui: 'L’apprenant',
        icone: 'user',
        texte: 'Les cours en direct, leurs enregistrements, les vidéos et l’assistant IA.',
      },
    ],
  },
  etapes: {
    titre: 'Comment mettre vos formations en ligne',
    liste: [
      {
        titre: 'Créez votre compte',
        texte: 'Votre numéro, un mot de passe et le nom de votre cabinet.',
      },
      {
        titre: 'Ajoutez vos formateurs et vos formations',
        texte: 'Vous créez le compte de chaque formateur, puis vous publiez vos cours.',
      },
      {
        titre: 'Partagez un lien',
        texte:
          'Un lien par formation, envoyé par SMS ou sur WhatsApp : chaque '
          + 'apprenant crée son compte et vous rejoint.',
      },
    ],
  },
  questions: [
    {
      question: 'Mes cours et mes vidéos m’appartiennent-ils ?',
      reponse:
        'Oui. Vous restez propriétaire de vos contenus, et vous pouvez les '
        + 'retirer quand vous voulez.',
    },
    {
      question: 'Mes apprenants peuvent-ils suivre avec une connexion faible ?',
      reponse:
        'Oui, sur un téléphone. Un mode économie garde le son et l’écran '
        + 'partagé, et chaque séance se rattrape sur son enregistrement.',
    },
    {
      question: 'Les séances en direct sont-elles comprises ?',
      reponse:
        'Oui, celles de vos formateurs, de 4 à 10 par apprenant et par mois '
        + 'selon l’abonnement. Au-delà, la séance se paie à la réservation.',
    },
    {
      question: 'Que se passe-t-il après les soixante jours ?',
      reponse:
        'Vous réglez un tarif par apprenant, au mois ou à l’année, depuis votre '
        + 'espace : rien n’est prélevé automatiquement.',
    },
  ],
  final: {
    titre: { avant: 'Mettez vos formations ', surligne: 'en ligne.', apres: '' },
    texte:
      'Soixante jours pour ajouter vos formateurs, publier vos cours et '
      + 'inviter vos apprenants, sans rien payer.',
  },
}

const ELEVES: PageDuSite = {
  cle: 'eleves',
  chemin: '/eleves',
  onglet: 'Élèves',
  titreDeLaPage: 'EduQuali pour les élèves — Apprenez à votre rythme',
  inscription: '/inscription/eleve',
  // Revue du 19/12 : trouver un cours d'abord ; le compte, dans le lien.
  appel: 'Trouver un cours',
  appelVers: '/direct',
  hero: {
    surTitre: 'Pour les élèves',
    titre: {
      avant: 'Apprenez à votre rythme. ',
      surligne: 'Progressez à chaque cours.',
      apres: '',
    },
    texte:
      'Un professeur vérifié en direct, l’enregistrement pour revoir, et '
      + 'l’assistant quand vous bloquez.',
    // Le compte gratuit, sans école (19/12) : on regarde des cours et on
    // réserve soi-même un cours en direct.
    rassure:
      'Compte gratuit, même sans école, et sans carte bancaire. Une séance en '
      + 'direct se paie à la réservation, sauf si votre école l’inclut.',
    lien: { texte: 'Créer un compte', vers: '/inscription/eleve' },
    visuel: 'seances',
  },
  // Revue du 19/12 : le haut de page, puis le direct, les enregistrements,
  // l'assistant et les quiz. La coupure se dit dans les enregistrements, en
  // disant ce que l'élève peut faire.
  atouts: [
    {
      rubrique: 'Le direct',
      titre: 'Un professeur vérifié, en direct',
      texte:
        'Vous levez la main pour poser votre question, et le professeur '
        + 'vérifie que chacun a compris.',
    },
    {
      rubrique: 'Les enregistrements',
      titre: 'Si la connexion coupe, vous pouvez reprendre le cours',
      texte:
        'L’enregistrement vous permet de revoir la séance une fois votre '
        + 'connexion rétablie.',
      visuel: 'cours',
      ardoise: true,
    },
    {
      rubrique: 'L’assistant et les quiz',
      titre: 'Vous bloquez sur un exercice ? L’assistant vous montre la méthode',
      texte:
        'Il vous guide une étape à la fois, sans donner la réponse. Les quiz '
        + 'des professeurs vous testent avant un devoir.',
      visuel: 'assistant',
    },
    {
      rubrique: 'Le classement',
      titre: 'Des points pour chaque effort',
      texte:
        'Chaque quiz, séance ou défi de labo rapporte des points, et une '
        + 'place au classement des élèves.',
      visuel: 'classement',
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
        'Revenez dans la salle dès qu’elle revient ; ce que vous avez manqué '
        + 'se rattrape sur l’enregistrement.',
    },
    {
      question: 'Sur quel appareil puis-je suivre un cours ?',
      reponse:
        'Sur votre téléphone, ou sur ce site depuis un ordinateur.',
    },
    {
      question: 'Comment se paie un cours ?',
      reponse:
        'À la réservation, par Orange Money ou MTN MoMo. Vous pouvez aussi '
        + 'payer depuis le numéro d’un parent.',
    },
  ],
  olympiades: {
    rubrique: 'Olympiades EduQuali',
    titre: 'Préparez le BEPC et le BAC en équipe.',
    texte:
      'Une épreuve par semaine, si votre école de Conakry vous choisit parmi ses dix élèves. '
      + 'Chaque semaine gagnée fait avancer votre équipe sur le tour de Guinée.',
  },
  final: {
    titre: { avant: 'Trouvez votre cours. ', surligne: 'Entrez dans la classe.', apres: '' },
    texte:
      'Soixante jours d’essai, sans carte bancaire. Une séance en direct se '
      + 'paie à la réservation, sauf si votre école l’inclut.',
  },
}

const PARENTS: PageDuSite = {
  cle: 'parents',
  chemin: '/parents',
  onglet: 'Parents',
  titreDeLaPage: 'EduQuali pour les parents — Voyez sa présence',
  // Le parcours parent : le même compte élève, et un écran qui dit au
  // parent que le compte est au nom de son enfant (19/12).
  inscription: '/inscription/parent',
  appel: 'Créer le compte de mon enfant',
  hero: {
    surTitre: 'Parents d’élèves',
    titre: {
      avant: 'Accompagnez votre enfant. ',
      surligne: 'Voyez sa présence.',
      apres: '',
    },
    // Ce que le parent voit vraiment : la présence, et le titre que le
    // professeur a donné au cours (écran de présence, 19/12).
    texte: 'Consultez sa présence et le titre de chaque cours depuis son compte.',
    // Le compte et le paiement, dits dès le haut (revue du 19/12).
    rassure:
      'Sans carte bancaire et sans compte parent. Chaque séance se paie à la '
      + 'réservation, depuis le numéro de votre choix, sauf si son école l’inclut.',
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
        texte: 'Le titre de chaque cours s’affiche avec sa présence.',
      },
      {
        question: 'Qui enseigne ?',
        texte:
          'Ses matières, son parcours, et ce qui a été vérifié.',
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
    },
    {
      rubrique: 'Le professeur',
      titre: 'Un professeur vérifié à chaque cours en direct',
      texte:
        'Un cours en direct ne se lance qu’après le contrôle de l’identité et '
        + 'du diplôme du professeur. Sa fiche l’indique.',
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
          'Si elle l’a inscrit dans une classe, elle voit sa présence aux cours '
          + 'de ses professeurs.',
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
        'Non : le compte est celui de votre enfant, et vous y lisez sa '
        + 'présence.',
    },
    {
      question: 'Combien coûte une séance ?',
      reponse:
        'Chaque professeur fixe son prix, affiché avant la réservation.',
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
    titre: { avant: 'Créez son compte. ', surligne: 'Suivez sa présence.', apres: '' },
    texte:
      'Soixante jours d’essai, sans carte bancaire. Chaque séance se paie à '
      + 'la réservation, sauf si son école l’inclut.',
  },
}

/**
 * Ce qu'en disent ceux qui l'utilisent (28/12) : des paroles réelles,
 * fournies par le propriétaire. Le nom et la phrase, sans photo (pas de photo
 * d'élève sur le site) ni rôle inventé. Sur l'accueil, en deuxième section.
 */
export const TEMOIGNAGES = {
  titre: 'Ce qu’en disent ceux qui l’utilisent',
  liste: [
    {
      nom: 'Ibrahim Sylla',
      citation: 'En huit ans, nous n’avions jamais eu ça ! Enfin un labo pour tester les théories que nous apprenons.',
    },
    {
      nom: 'Mariam Condé',
      citation: 'Nous avons tout ici : des vidéos, des cours, un labo, et même un professeur à domicile !',
    },
    {
      nom: 'Mamadou Sako',
      citation: 'J’aime que tout ici ait été fait par des Guinéens, pour les Guinéens.',
    },
  ],
} as const

const PROFESSEURS: PageDuSite = {
  cle: 'professeurs',
  // La première page du site jusqu'au 28/12 ; l'accueil est maintenant la
  // page des élèves et des enseignants (`AccueilDuSite`).
  chemin: '/enseignants',
  onglet: 'Professeurs',
  titreDeLaPage: 'EduQuali pour les enseignants — Enseignez à votre façon',
  inscription: '/inscription/enseignant',
  appel: 'Publier mon cours',
  hero: {
    surTitre: 'Pour les enseignants',
    // Revue du 19/12 : vendre ses cours seul, et enseigner aussi en direct
    // ou à domicile.
    titre: {
      avant: 'Enseignez à votre façon. ',
      surligne: 'Développez votre activité.',
      apres: '',
    },
    texte:
      'Vendez vos cours en ligne, donnez des séances en direct ou à domicile, '
      + 'sans être rattaché à un établissement.',
    // Ce qui est gratuit et ce qui se prélève, à côté du premier bouton
    // (revue du 19/12).
    rassure:
      'L’inscription et la publication de cours sont gratuites. EduQuali '
      + `prélève ${COMMISSION} sur chaque vente.`,
    lien: { texte: 'Découvrir l’espace enseignant', vers: '#espace' },
    visuel: 'direct',
  },
  // Revue du 19/12 : ce que le professeur gagne, et non ce que lui coûte le
  // cours à domicile.
  constat: {
    titre: 'Ce que l’espace enseignant vous permet',
    scenes: [
      {
        question: 'Plusieurs élèves à la fois',
        texte:
          'Une séance en ligne accueille tous vos élèves, sans limite de '
          + 'places et sans trajet entre deux maisons.',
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
      titre: 'Une séance, tous vos élèves',
      texte:
        'Vous choisissez le créneau, la matière et votre prix, et vous voyez '
        + 'qui a réservé.',
    },
    {
      rubrique: 'Vos cours vidéo',
      titre: 'Vos cours enregistrés, vendus au prix que vous fixez',
      texte:
        'Vous déposez vos vidéos chapitre par chapitre, et chaque achat '
        + 's’affiche sur votre tableau de bord.',
      visuel: 'catalogue',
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
      titre: 'Vérifié, vous donnez vos cours en direct',
      texte:
        'Déposez votre pièce d’identité et votre diplôme. Une fois contrôlés, '
        + 'le direct s’ouvre et votre fiche l’indique.',
      visuel: 'fiche',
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
        `Vous gardez ${PART_DU_PROFESSEUR} de chaque vente, versés par Orange `
        + 'Money ou MTN MoMo à votre demande.',
    },
    {
      question: 'De quel matériel ai-je besoin ?',
      reponse: 'Un téléphone ou un ordinateur, et une connexion.',
    },
    {
      question: 'Une école peut-elle m’ajouter à ses professeurs ?',
      reponse:
        'Oui : elle vous invite par votre numéro, et vous décidez de la '
        + 'rejoindre.',
    },
  ],
  final: {
    titre: {
      avant: 'Publiez votre cours. ',
      surligne: 'Fixez votre prix.',
      apres: '',
    },
    // Revue du 19/12 : pas d'essai à promettre à qui ne paie rien.
    texte:
      'Inscrivez-vous et publiez vos cours gratuitement.',
  },
}

// Les espaces insécables du français : la règle vit dans `lib/typographie`
// depuis que les bulles de la chouette s'en servent aussi (21/12).
export { typographie }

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
/**
 * La page des Olympiades EduQuali (20/12).
 *
 * Elle s'adresse d'abord aux écoles, qui inscrivent leurs classes, puis aux
 * élèves. Aucun chiffre de participation n'est écrit : le tableau des
 * médailles se lit en direct, et il est vide avant la première semaine.
 */
export interface PageOlympiades {
  titreDeLaPage: string
  hero: { surTitre: string; titre: Titre; texte: string; rassure: string }
  regles: { titre: string; liste: { titre: string; texte: string }[] }
  recit: { titre: string; texte: string }
  questions: { question: string; reponse: string }[]
  final: { titre: Titre; texte: string }
}

export const OLYMPIADES: PageOlympiades = habiller<PageOlympiades>({
  titreDeLaPage: 'EduQuali — Olympiades : le BEPC et le BAC en équipe',
  hero: {
    surTitre: 'Olympiades EduQuali',
    titre: { avant: 'Une épreuve par semaine. ', surligne: 'Dix élèves par école.', apres: '' },
    texte:
      'Vingt semaines pour préparer le BEPC et le BAC, école contre école, à '
      + 'Conakry. Votre équipe marque quand 8 élèves sur 10 passent l’épreuve.',
    rassure: 'Saison 1 : du lundi 11 janvier au dimanche 30 mai 2027.',
  },
  regles: {
    titre: 'Comment se joue une saison',
    liste: [
      {
        titre: 'Une épreuve chaque lundi',
        texte:
          'Un quiz sur le programme du BEPC ou du BAC, à passer dans la '
          + 'semaine, depuis un téléphone.',
      },
      {
        titre: 'Le relais de l’équipe',
        texte:
          'Votre équipe marque si 8 élèves sur 10 passent l’épreuve. Son score '
          + 'est la moyenne de leurs notes sur 20.',
      },
      {
        titre: 'Les médailles de la semaine',
        texte:
          'Les trois meilleures équipes prennent l’or, l’argent et le bronze. '
          + 'Le tableau ne montre aucun nom d’élève.',
      },
    ],
  },
  recit: {
    titre: 'Le tour de Guinée',
    texte:
      'Une saison, c’est vingt villes, de Conakry à Nzérékoré. Chaque semaine '
      + 'où son relais est complet, votre équipe avance d’une ville.',
  },
  questions: [
    {
      question: 'Qui peut participer ?',
      reponse:
        'Pour cette première saison, les écoles de Conakry. Chacune inscrit '
        + 'dix élèves de 10e année ou de terminale, qu’elle choisit.',
    },
    {
      question: 'Combien coûte l’inscription ?',
      reponse:
        'Rien : l’inscription aux Olympiades est gratuite. L’école choisit '
        + 'ses dix élèves depuis son compte EduQuali.',
    },
    {
      question: 'Les épreuves sont-elles des sujets officiels ?',
      reponse:
        'Non : ce sont des sujets d’entraînement sur le programme guinéen, '
        + 'relus par un professeur. Aucun ne reprend un sujet d’examen.',
    },
  ],
  final: {
    titre: { avant: 'Choisissez ', surligne: 'vos dix élèves.', apres: '' },
    texte:
      'Les écoles de Conakry courent la saison 1. Elle commence le lundi 11 '
      + 'janvier.',
  },
})

export const PAGES: PageDuSite[] = [ECOLES, CABINETS, ELEVES, PARENTS, PROFESSEURS].map(
  habiller,
)

/**
 * La page des laboratoires (21/12) : on essaie avant de s'inscrire. Les
 * labos eux-mêmes portent leurs mots ; la page n'en ajoute que trois.
 */
export interface PageLaboratoires {
  titreDeLaPage: string
  hero: { surTitre: string; titre: Titre; texte: string; rassure: string }
}

export const LABORATOIRES: PageLaboratoires = habiller<PageLaboratoires>({
  titreDeLaPage: 'EduQuali — Laboratoires : expérimentez sans compte',
  hero: {
    surTitre: 'Laboratoires',
    // Le nombre est celui de `LABOS` : une épreuve le compare (`labo.test.ts`).
    titre: { avant: 'Seize laboratoires. ', surligne: 'Essayez tout de suite.', apres: '' },
    texte:
      'Réglez un circuit, tracez une courbe, équilibrez une équation, croisez deux plantes. '
      + 'Le résultat se calcule sous vos yeux, sans compte.',
    // Dix points, et non vingt : c'est ce que le serveur crédite depuis le 21/12.
    rassure: 'Gratuit. Avec un compte, chaque défi réussi rapporte 10 points.',
  },
})

/* --- L'accueil (28/12, soir) ---------------------------------------------
 *
 * Un message pour tous, puis une section par public, chacune avec un vrai
 * écran. Les « pourquoi » du propriétaire entrent dans ces sections au lieu
 * de former trois blocs à part : chaque idée ne se dit qu'une fois. Le bloc
 * du Studio IA n'entre qu'avec sa vraie capture (lot 2).
 *
 * Rien d'inventé : « Seize labos » et « cinq défis » sont comparés à
 * `LABOS` et à `DEFIS_PAR_JOUR` par une épreuve.
 */
/* --- L'accueil : les cabinets de formation et les écoles (31/12) ----------
 *
 * Décision du propriétaire, le 31/12 : le site sert d'abord les cabinets de
 * formation professionnelle et les écoles. Les élèves et les professeurs
 * gardent leur page (`/eleves`, `/enseignants`), sous « Professeurs et
 * élèves » dans le menu.
 *
 * Ce que le directeur se demande avant de cliquer : vais-je toucher plus
 * d'apprenants, est-ce du travail en plus, mes contenus restent-ils à moi ?
 * Chaque section répond à l'une des trois. L'ancienne version : le
 * scratchpad du 31/12 (`avant-site-b2b`).
 */

/** Une carte de cours de la vitrine : un vrai cours, ou un exemple. */
export interface CarteDeCours {
  titre: string
  minutes: number
  /** Le cabinet ou l'école ; `null` pour un professeur indépendant. */
  etablissement: string | null
  formateur: string
  matiere: string | null
}

export interface PageDAccueil {
  titreDeLaPage: string
  appel: string
  inscription: string
  hero: { surTitre: string; titre: Titre; texte: string; rassure: string }
  cours: {
    tous: string
    professionnels: string
    lien: { texte: string; vers: string }
    /**
     * Les exemples, tant que le catalogue public n'a pas trois cours dans
     * une rangée. Des noms visiblement fictifs (« Cabinet Exemple ») : une
     * carte inventée ne doit jamais se lire comme un client.
     */
    exemples: { tous: CarteDeCours[]; professionnels: CarteDeCours[] }
  }
  benefices: {
    titre: Titre
    liste: { titre: string; texte: string; exemples?: string[] }[]
  }
  fonctions: {
    titre: Titre
    cartes: { titre: string; texte: string; icone: IconName }[]
  }
  etapes: { titre: string; liste: { titre: string; texte: string }[] }
  questions: { question: string; reponse: string }[]
  final: { titre: Titre; texte: string }
}

export const ACCUEIL: PageDAccueil = habiller<PageDAccueil>({
  titreDeLaPage: 'EduQuali — Mettez vos formations en ligne, touchez toute la Guinée',
  appel: 'Essayer gratuitement',
  inscription: '/inscription/etablissement',
  hero: {
    surTitre: 'Pour les cabinets de formation et les écoles',
    titre: { avant: 'Mettez vos formations en ligne. ', surligne: 'Touchez toute la Guinée.', apres: '' },
    texte: 'Cours en direct, vidéos, quiz, labos et assistant IA, à votre nom. Vos contenus restent à vous.',
    rassure: '60 jours gratuits, sans carte bancaire.',
  },
  cours: {
    tous: 'Tous les cours',
    professionnels: 'Formations professionnelles',
    lien: { texte: 'Voir tout le catalogue', vers: '/cours' },
    exemples: {
      tous: [
        { titre: 'Les fonctions, chapitre par chapitre', minutes: 145, etablissement: 'Groupe scolaire Exemple', formateur: 'Mamadou Diallo', matiere: 'Mathématiques' },
        { titre: 'Électricité : la loi d’Ohm en exercices', minutes: 95, etablissement: 'Groupe scolaire Exemple', formateur: 'Ibrahima Condé', matiere: 'Physique' },
        { titre: 'Préparer le BAC : les probabilités', minutes: 120, etablissement: 'Lycée Exemple', formateur: 'Kadiatou Sow', matiere: 'Mathématiques' },
      ],
      professionnels: [
        { titre: 'Gestion de la maintenance industrielle', minutes: 380, etablissement: 'Cabinet Exemple', formateur: 'Alpha Barry', matiere: 'Maintenance' },
        { titre: 'Auxiliaire de vie sociale : les gestes du quotidien', minutes: 240, etablissement: 'Centre de formation Exemple', formateur: 'Aminata Touré', matiere: 'Santé' },
        { titre: 'Accompagner une personne en situation de handicap', minutes: 210, etablissement: 'Cabinet Exemple', formateur: 'Fatoumata Bah', matiere: 'Accompagnement' },
      ],
    },
  },
  benefices: {
    titre: { avant: 'Formez plus d’apprenants. ', surligne: 'Sans travailler plus.', apres: '' },
    liste: [
      {
        titre: 'Touchez toute la Guinée',
        texte:
          'Vos apprenants vous suivent depuis Conakry, Kankan ou Labé, sur leur téléphone. '
          + 'Gardez un cours privé pour vos classes, ou vendez-le à toute la communauté EduQuali.',
      },
      {
        titre: 'Gardez tout à votre nom',
        texte:
          'Votre logo et votre couleur dans l’espace de vos apprenants et sur le lien de vos classes. '
          + 'Vos cours et vos vidéos restent à vous.',
      },
      {
        titre: 'Créez plus vite avec l’IA',
        texte: 'Le Studio IA prépare vos contenus ; vous les relisez, puis vous les publiez.',
        exemples: [
          'Un cours complet : le plan, les chapitres, les exercices et leurs corrigés.',
          'Le script d’une vidéo, scène par scène.',
          'Un quiz, rangé dans vos quiz pour relecture.',
          'Vos propres laboratoires interactifs, créés avec le Studio IA à partir de nos modèles.',
          'Des clips courts tirés de vos vidéos, pour les réseaux.',
          'Et vos apprenants transforment un PDF en carte mentale, fiches et QCM.',
        ],
      },
    ],
  },
  fonctions: {
    titre: { avant: 'Tout ce qu’il vous faut. ', surligne: 'Dans un seul espace.', apres: '' },
    cartes: [
      {
        icone: 'chat',
        titre: 'Des groupes d’échange',
        texte: 'Un groupe par classe ou par formation, entre le formateur et ses apprenants : exercices, fichiers et questions.',
      },
      {
        icone: 'video',
        titre: 'Enregistrez une fois, vendez sans limite',
        texte: 'Chaque séance en direct est enregistrée pour vos apprenants. Vos cours vidéo se vendent autant de fois qu’on les achète.',
      },
      {
        icone: 'flask',
        titre: 'Des laboratoires interactifs',
        texte: 'Vos apprenants expérimentent sur leur téléphone, avec cinq défis par jour dans chaque labo.',
      },
      {
        icone: 'users',
        titre: 'La gestion de vos apprenants',
        texte: 'Classes, formations et inscriptions : vous ajoutez, modifiez et retirez vos apprenants en quelques gestes.',
      },
      {
        icone: 'gauge',
        titre: 'Un tableau de bord',
        texte: 'La présence de chaque apprenant à la minute, par classe et par semaine.',
      },
      {
        icone: 'send',
        titre: 'Un seul lien',
        texte: 'Un lien par classe, à partager sur WhatsApp : l’apprenant l’ouvre et rejoint la classe dès votre accord.',
      },
      {
        icone: 'bell',
        titre: 'L’invitation par SMS',
        texte: 'Collez la liste de vos apprenants : chacun reçoit un SMS avec le lien pour s’inscrire.',
      },
      {
        icone: 'broadcast',
        titre: 'Un réseau d’apprenants élargi',
        texte: 'Vos cours publics et vos annonces paraissent chez les apprenants d’EduQuali. De quoi vous faire connaître au-delà de votre ville.',
      },
      {
        icone: 'sparkle',
        titre: 'Le Studio IA',
        texte: 'Cours, quiz, scripts, labos et clips, préparés avec l’IA et relus par vous.',
      },
    ],
  },
  etapes: {
    titre: 'Comment commencer',
    liste: [
      { titre: 'Créez votre espace', texte: 'Votre numéro, un mot de passe et le nom de votre établissement.' },
      { titre: 'Ajoutez vos formateurs et vos cours', texte: 'Vous créez le compte de chaque formateur, puis vous publiez vos cours.' },
      { titre: 'Partagez un lien', texte: 'Un lien par classe, par SMS ou sur WhatsApp : vos apprenants vous rejoignent.' },
    ],
  },
  questions: [
    {
      question: 'Mes contenus m’appartiennent-ils ?',
      reponse: 'Oui. Vos cours, vos vidéos et vos documents restent à vous, et vous pouvez les retirer quand vous voulez.',
    },
    {
      question: 'Combien cela coûte-t-il ?',
      reponse: 'Soixante jours gratuits, puis un tarif par apprenant et par mois, selon l’abonnement. Rien n’est prélevé automatiquement.',
    },
    {
      question: 'Et si la connexion de mes apprenants est faible ?',
      reponse: 'Un mode économie garde le son et l’écran partagé. Chaque séance se rattrape sur son enregistrement, en vidéo légère ou en audio seul.',
    },
    {
      question: 'Les séances en direct sont-elles comprises ?',
      reponse: 'Oui, celles de vos formateurs, de 4 à 10 par apprenant et par mois selon l’abonnement. Au-delà, la séance se paie à la réservation.',
    },
  ],
  final: {
    titre: { avant: 'Essayez EduQuali. ', surligne: '60 jours gratuits.', apres: '' },
    texte: 'Ajoutez vos formateurs, publiez vos cours et invitez vos apprenants.',
  },
})

/* --- Les fonctionnalités (28/12, soir) -------------------------------------
 *
 * Une seule page, un bloc fermé par fonction : le visiteur n'ouvre que ce
 * qui l'intéresse.
 */
export interface Fonction {
  cle: string
  titre: string
  resume: string
  texte: string
  visuel: Visuel
  lien?: { texte: string; vers: string }
}

export interface PageFonctionnalites {
  titreDeLaPage: string
  hero: { surTitre: string; titre: Titre; texte: string; rassure: string }
  liste: Fonction[]
  final: { titre: Titre; texte: string }
}

export const FONCTIONNALITES: PageFonctionnalites = habiller<PageFonctionnalites>({
  titreDeLaPage: 'EduQuali — Toutes les fonctionnalités',
  hero: {
    surTitre: 'Fonctionnalités',
    titre: { avant: 'Apprenez et enseignez. ', surligne: 'Huit outils, un compte.', apres: '' },
    texte: 'Pour les élèves, les apprenants, les professeurs et les établissements.',
    rassure: 'Compte gratuit, sans carte bancaire.',
  },
  liste: [
    {
      cle: 'assistant',
      titre: 'Assistant IA',
      resume: 'Il vous guide pas à pas.',
      texte:
        'Il vous explique la méthode et vous pose des questions pour avancer. '
        + 'Il ne donne pas la réponse toute faite.',
      visuel: 'assistant',
    },
    {
      cle: 'studio',
      titre: 'Studio IA',
      resume: 'Pour les professeurs et les formateurs.',
      texte:
        'Écrivez un cours, un quiz ou le script d’une vidéo avec l’IA, créez votre labo et tirez des clips courts de vos vidéos. '
        + 'La première création est offerte.',
      visuel: 'studio',
    },
    {
      cle: 'labos',
      titre: 'Labos',
      resume: 'Seize expériences sur votre téléphone.',
      texte:
        'Physique, chimie, maths, biologie et langues : réglez, lancez, mesurez. '
        + 'Cinq nouveaux défis chaque jour.',
      visuel: 'labo',
      lien: { texte: 'Voir les laboratoires', vers: '/laboratoires' },
    },
    {
      cle: 'olympiades',
      titre: 'Olympiades',
      resume: 'Le BEPC et le BAC, en équipe.',
      texte:
        'Une épreuve par semaine, école contre école. '
        + 'Votre équipe marque quand 8 élèves sur 10 passent l’épreuve.',
      visuel: 'classement',
      lien: { texte: 'Voir les Olympiades', vers: '/olympiades' },
    },
    {
      cle: 'direct',
      titre: 'Cours en direct',
      resume: 'Votre professeur en direct, puis l’enregistrement.',
      texte:
        'Vous posez vos questions pendant le cours. '
        + 'Chaque séance s’enregistre : vous la revoyez si vous l’avez manquée.',
      visuel: 'direct',
    },
    {
      cle: 'video',
      titre: 'Cours vidéo',
      resume: 'Des cours enregistrés, chapitre par chapitre.',
      texte:
        'Vous les regardez à votre rythme, autant de fois qu’il le faut. '
        + `Le professeur garde ${PART_DU_PROFESSEUR} de chaque vente.`,
      visuel: 'catalogue',
    },
    {
      cle: 'examens',
      titre: 'Examens et quiz',
      resume: 'Des examens blancs du BEPC et du BAC, préparés par les professeurs.',
      texte:
        'Chronométrés et notés sur 20, comme le jour de l’examen. '
        + 'Les quiz se corrigent après chaque réponse.',
      visuel: 'quiz',
    },
    {
      cle: 'classes',
      titre: 'Classes virtuelles',
      resume: 'Pour les écoles et les cabinets de formation.',
      texte:
        'L’établissement crée ses classes et y invite ses apprenants. '
        + 'La présence se compte à la minute.',
      visuel: 'tableau',
      lien: { texte: 'Voir l’offre établissements et cabinets', vers: '/ecoles' },
    },
  ],
  final: {
    titre: { avant: 'Créez votre compte. ', surligne: 'C’est gratuit.', apres: '' },
    texte: 'Un compte suffit, sans carte bancaire.',
  },
})

export function pageDe(cle: PageDuSite['cle']): PageDuSite {
  const page = PAGES.find((p) => p.cle === cle)
  if (!page) throw new Error(`page inconnue : ${cle}`)
  return page
}
