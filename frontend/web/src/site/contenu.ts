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
  /**
   * Où mène l'appel, quand ce n'est pas l'inscription (19/12) : « Trouver un
   * cours » chez les élèves. L'inscription passe alors dans le lien du haut.
   */
  appelVers?: string
  hero: {
    /**
     * La vision d'EduQuali, avant de s'adresser au lecteur (28/12, demande du
     * propriétaire) : la première chose qu'on lit sur la page d'accueil.
     */
    vision?: { titre: string; texte: string }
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
  /**
   * Ce qu'en disent ceux qui l'utilisent (28/12) : des paroles réelles,
   * fournies par le propriétaire. Le nom et la phrase, sans photo (pas de
   * photo d'élève sur le site) ni rôle inventé.
   */
  temoignages?: { titre: string; liste: { nom: string; citation: string }[] }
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
  onglet: 'Établissements',
  titreDeLaPage: 'EduQuali pour les établissements — Créez vos classes virtuelles',
  inscription: '/inscription/etablissement',
  appel: 'Créer l’espace de mon établissement',
  hero: {
    surTitre: 'Pour les écoles, centres et universités',
    // Revue du 19/12 : l'offre complète de l'école d'abord ; la présence
    // devient un bénéfice parmi d'autres.
    titre: {
      avant: 'Créez vos classes virtuelles. ',
      surligne: 'Suivez chaque élève.',
      apres: '',
    },
    texte:
      'Offrez à vos élèves et enseignants des comptes dédiés : cours en '
      + 'direct, exercices partagés et un assistant IA.',
    // La seconde phrase, sur les séances payées à la réservation, est
    // retirée à la demande du propriétaire (19/12) : elle reste dans « Les
    // cours », dans la FAQ et sur la page Tarifs.
    rassure: '60 jours gratuits, sans carte bancaire.',
    visuel: 'tableau',
    eventail: ['tableau', 'classe', 'assistant'],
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
        'Vos enseignants donnent leurs cours à quinze élèves au plus, et '
        + 'chaque séance est enregistrée. Ces séances sont comprises dans '
        + 'l’abonnement.',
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
      titre: 'Un assistant pour bâtir les cours et résoudre les exercices',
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
        'Chaque quiz, séance ou cours acheté rapporte des points, et une '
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
          'Votre annonce paraît chez tous les élèves de l’application, et un '
          + 'compteur dit combien de fois elle a été vue.',
        visuel: 'annonce',
      },
    ],
  },
  // L'offre en clair (revue du 19/12) : un paiement mensuel par élève, et ce
  // que chacun y trouve.
  roles: {
    titre: 'Un abonnement par élève, et tout est compris',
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
        'Oui, celles de vos professeurs, pendant l’essai comme avec '
        + 'l’abonnement. Les séances d’autres professeurs se paient à la '
        + 'réservation.',
    },
    {
      question: 'Que se passe-t-il après les soixante jours ?',
      reponse:
        'Vous réglez un tarif par élève, au mois ou à l’année, depuis votre '
        + 'espace : rien n’est prélevé automatiquement. Sans abonnement, vos '
        + 'classes restent lisibles.',
    },
    {
      question: 'Nos classes comptent plus de quinze élèves.',
      reponse:
        'Une séance compte quinze places, pour que le professeur réponde à '
        + 'chacun. Pour une classe plus nombreuse, il programme plusieurs '
        + 'séances.',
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
    surTitre: 'Pour les élèves et leurs parents',
    titre: {
      avant: 'Apprenez à votre rythme. ',
      surligne: 'Progressez à chaque cours.',
      apres: '',
    },
    texte:
      'Des cours en ligne, des séances en direct ou un professeur à domicile, '
      + 'avec un assistant IA pour vos exercices.',
    // Le compte gratuit, sans école (19/12) : on regarde des cours et on
    // réserve soi-même un cours en direct.
    rassure:
      'Compte gratuit, même sans école, et sans carte bancaire. Une séance en '
      + 'direct se paie à la réservation.',
    lien: { texte: 'Créer un compte', vers: '/inscription/eleve' },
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
        'Chaque quiz, séance ou cours acheté rapporte des points, et une '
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
      'Une épreuve par semaine, dans l’équipe de votre école à Conakry. '
      + 'Chaque semaine gagnée fait avancer votre équipe sur le tour de Guinée.',
  },
  final: {
    titre: { avant: 'Votre place est ', surligne: 'dans la classe.', apres: '' },
    texte:
      'Soixante jours d’essai : l’assistant et les quiz sans limite. Une '
      + 'séance en direct se paie à la réservation.',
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
      + 'réservation, depuis le numéro de votre choix.',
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
      titre: 'Vous savez qui enseigne',
      texte:
        'Chaque professeur a sa fiche, avec la mention « Identité et diplôme '
        + 'vérifiés » quand ces contrôles ont eu lieu.',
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
    titre: { avant: 'Après chaque séance, ', surligne: 'sa présence s’affiche.', apres: '' },
    texte:
      'Soixante jours d’essai, sans carte bancaire. Chaque séance se paie à '
      + 'la réservation.',
  },
}

const PROFESSEURS: PageDuSite = {
  cle: 'professeurs',
  // La première page du site (19/12, demande du propriétaire).
  chemin: '/',
  onglet: 'Professeurs',
  titreDeLaPage: 'EduQuali pour les enseignants — Enseignez à votre façon',
  inscription: '/inscription/enseignant',
  appel: 'Publier mon cours',
  hero: {
    vision: {
      titre: 'Le savoir, par des Guinéens, pour les Guinéens.',
      texte:
        'EduQuali rend les cours de qualité accessibles à distance et à petit '
        + 'prix, de l’école aux compétences professionnelles.',
    },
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
  // La troisième section de l'accueil (28/12) : les paroles de trois
  // utilisateurs, données par le propriétaire.
  temoignages: {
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
  },
  // Revue du 19/12 : ce que le professeur gagne, et non ce que lui coûte le
  // cours à domicile.
  constat: {
    titre: 'Ce que l’espace enseignant vous permet',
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
      titre: 'Un profil vérifié vous distingue',
      texte:
        'Déposez votre pièce d’identité et votre diplôme. Une fois contrôlés, '
        + 'votre fiche indique « Identité et diplôme vérifiés ».',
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
      avant: 'Enseignez à quinze élèves, ',
      surligne: 'depuis chez vous.',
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
      lien: { texte: 'Voir la page enseignants', vers: '/' },
    },
  ],
})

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

export function pageDe(cle: PageDuSite['cle']): PageDuSite {
  const page = PAGES.find((p) => p.cle === cle)
  if (!page) throw new Error(`page inconnue : ${cle}`)
  return page
}
