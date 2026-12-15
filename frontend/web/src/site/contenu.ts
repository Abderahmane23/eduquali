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

/** Le seul appel à l'action du site. Écrit une fois. */
export const APPEL = 'Obtenez vos 60 jours d’essai gratuit'

export type Visuel =
  | 'tableau'
  | 'classe'
  | 'direct'
  | 'preuve'
  | 'candidature'
  | 'annonce'
  | 'cours'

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
  final: { titre: string; texte: string }
}

const ECOLES: PageDuSite = {
  cle: 'ecoles',
  chemin: '/',
  onglet: 'Établissements',
  titreDeLaPage: 'EduQuali — Vos classes virtuelles, la présence comptée à la minute',
  inscription: '/inscription/etablissement',
  hero: {
    surTitre: 'Fondateurs et directeurs d’écoles, de centres et de cabinets de formation',
    titre: {
      avant: 'Vos classes virtuelles, et la présence de chaque élève ',
      surligne: 'comptée à la minute',
      apres: '.',
    },
    texte:
      'Vos professeurs donnent leurs cours en direct, à quinze élèves au '
      + 'plus. Vous voyez qui a suivi, classe par classe, sans attendre la '
      + 'fin du trimestre.',
    rassure:
      'Sans carte bancaire. Trois étapes pour ouvrir le compte : votre '
      + 'numéro, un mot de passe, le nom de votre établissement.',
    visuel: 'tableau',
  },
  constat: {
    titre: 'Ce qu’un directeur ne voit pas depuis son bureau',
    scenes: [
      {
        question: 'Le cours a-t-il eu lieu ?',
        texte:
          'Une grève, un professeur absent, une coupure de courant : les '
          + 'élèves rentrent à la maison, et les parents qui paient la '
          + 'scolarité demandent des comptes.',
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
          'Faute de mieux, on recrute par relations. Et un dossier papier '
          + 'ne dit pas si le diplôme est authentique.',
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
      titre: 'Vos professeurs enseignent en direct, à quinze élèves au plus',
      texte:
        'L’élève lève la main pour parler, le professeur reprend avant de '
        + 'continuer. La séance est enregistrée : une coupure de courant ne '
        + 'fait pas perdre le cours, il se rattrape.',
      fait: 'Quinze places par séance, pas une de plus.',
      visuel: 'direct',
    },
    {
      rubrique: 'La présence',
      titre: 'Vous savez qui a suivi, à la minute près',
      texte:
        'Chaque séance compte les minutes de chaque élève. Votre tableau de '
        + 'bord les réunit par classe et par semaine, et la liste par élève '
        + 'vous dit qui appeler.',
      fait: 'Compté par EduQuali, pas déclaré par l’élève.',
      visuel: 'preuve',
    },
    {
      rubrique: 'Le recrutement',
      titre: 'Recrutez des professeurs dont le dossier a été vérifié',
      texte:
        'Publiez un poste, recevez les candidatures, retenez ou écartez en '
        + 'un geste. Un profil dont l’identité et le diplôme ont été vérifiés '
        + 'le porte sur sa fiche.',
      visuel: 'candidature',
    },
    {
      rubrique: 'La visibilité',
      titre: 'Les familles voient vos annonces, et vous savez combien',
      texte:
        'Inscriptions ouvertes, nouvelle filière, journée portes ouvertes : '
        + 'publiez une annonce, et le compteur vous dit combien de familles '
        + 'l’ont vue.',
      visuel: 'annonce',
    },
  ],
  etapes: {
    titre: 'Comment créer vos classes virtuelles',
    liste: [
      {
        titre: 'Ouvrez votre compte',
        texte: 'Votre numéro, un mot de passe, le nom de votre établissement.',
      },
      {
        titre: 'Ajoutez vos professeurs et vos classes',
        texte:
          'Vous créez le compte de chaque professeur et vous lui remettez '
          + 'ses identifiants.',
      },
      {
        titre: 'Collez la liste de vos élèves',
        texte: 'Un nom et un numéro par ligne : la classe est prête.',
      },
    ],
  },
  questions: [
    {
      question: 'Nos élèves n’ont pas tous une bonne connexion. Est-ce que cela tient ?',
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
      question: 'Que veut dire « vérifié » sur la fiche d’un professeur ?',
      reponse:
        'Le professeur dépose sa pièce d’identité et son diplôme. L’équipe '
        + 'd’EduQuali les contrôle avant que la mention s’affiche sur sa '
        + 'fiche.',
    },
    {
      question: 'Que deviennent les données de nos élèves ?',
      reponse:
        'Elles servent à donner les cours et à compter la présence, rien '
        + 'd’autre : ni publicité, ni revente. Vous ne voyez la présence que '
        + 'de vos élèves, dans les séances de vos professeurs. Le détail est '
        + 'dans nos mentions légales.',
    },
    {
      question: 'Un cabinet de formation peut-il l’utiliser, ou seulement une école ?',
      reponse:
        'Oui. À l’inscription vous indiquez votre type d’établissement : '
        + 'école, lycée, université, institut, centre de formation ou club de '
        + 'révision. Les classes, les séances et la présence fonctionnent de '
        + 'la même façon.',
    },
    {
      question: 'Faut-il une carte bancaire pour commencer ?',
      reponse: 'Non. L’essai s’ouvre sans aucun paiement.',
    },
    {
      question: 'Que se passe-t-il après les soixante jours ?',
      reponse:
        'Vous choisissez une formule depuis votre espace. Rien n’est prélevé '
        + 'automatiquement, et vos classes comme vos élèves sont conservés.',
    },
  ],
  final: {
    titre: 'Créez vos classes virtuelles.',
    texte: 'Soixante jours, tout ouvert, sans rien payer.',
  },
}

const ELEVES: PageDuSite = {
  cle: 'eleves',
  chemin: '/eleves',
  onglet: 'Élèves',
  titreDeLaPage: 'EduQuali pour les élèves — Des cours en direct, à quinze',
  inscription: '/inscription/eleve',
  hero: {
    surTitre: 'Élèves du collège, du lycée et de l’université',
    titre: {
      avant: 'Suivez vos cours ',
      surligne: 'en direct',
      apres: ', avec un professeur qui vous répond.',
    },
    texte:
      'Quinze élèves par séance, pas un de plus. Vous levez la main, le '
      + 'professeur reprend. Et si le courant coupe, le cours se rattrape.',
    rassure: 'Sans carte bancaire. Sur votre téléphone, ou sur ce site.',
    visuel: 'direct',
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
        'La séance a lieu à heure fixe, à quinze au plus. Vous levez la main '
        + 'pour parler, et le professeur vérifie que tout le monde a compris '
        + 'avant de continuer.',
      fait: 'Quinze places par séance, pas une de plus.',
    },
    {
      rubrique: 'Le rattrapage',
      titre: 'Une séance manquée se rattrape',
      texte:
        'La séance est enregistrée. Si le réseau ou le courant vous a '
        + 'lâché, vous la reprenez sur l’enregistrement.',
      visuel: 'preuve',
    },
    {
      rubrique: 'Les révisions',
      titre: 'Des cours enregistrés et des quiz pour réviser',
      texte:
        'Les professeurs publient leurs cours en vidéo, chapitre par '
        + 'chapitre, et des quiz pour vous tester avant un devoir.',
      visuel: 'cours',
    },
  ],
  etapes: {
    titre: 'Comment suivre votre premier cours',
    liste: [
      {
        titre: 'Ouvrez votre compte',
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
        'Par Orange Money ou MTN MoMo. Votre téléphone reçoit une demande à '
        + 'valider ; vous pouvez aussi indiquer le numéro d’un parent.',
    },
    {
      question: 'Faut-il une carte bancaire ?',
      reponse: 'Non. Le compte s’ouvre sans paiement.',
    },
  ],
  final: {
    titre: 'Votre place est dans la classe.',
    texte: 'Soixante jours, tout ouvert, sans rien payer.',
  },
}

const PARENTS: PageDuSite = {
  cle: 'parents',
  chemin: '/parents',
  onglet: 'Parents',
  titreDeLaPage: 'EduQuali pour les parents — Votre enfant était là, vous le voyez',
  inscription: '/inscription/eleve',
  hero: {
    surTitre: 'Parents d’élèves',
    titre: {
      avant: 'Votre enfant était en cours. ',
      surligne: 'Vous le voyez',
      apres: '.',
    },
    texte:
      'Après chaque séance, EduQuali affiche les minutes suivies, l’heure '
      + 'd’arrivée et ce qui a été travaillé.',
    rassure:
      'Sans carte bancaire. Le compte est celui de votre enfant : vous y '
      + 'lisez sa présence.',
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
      fait: 'Compté par EduQuali, pas déclaré par l’élève.',
    },
    {
      rubrique: 'Le professeur',
      titre: 'Vous savez qui enseigne',
      texte:
        'Chaque professeur a sa fiche : ses matières, son parcours, et la '
        + 'mention « Vérifié » quand son identité et son diplôme ont été '
        + 'contrôlés.',
      visuel: 'candidature',
    },
    {
      rubrique: 'Le groupe',
      titre: 'Quinze élèves au plus, et un cours qui se rattrape',
      texte:
        'Votre enfant peut poser sa question. Et si le courant a coupé, la '
        + 'séance se reprend sur son enregistrement.',
      fait: 'Quinze places par séance, pas une de plus.',
      visuel: 'direct',
    },
  ],
  etapes: {
    titre: 'Comment commencer',
    liste: [
      {
        titre: 'Ouvrez le compte de votre enfant',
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
        'Le professeur voit le prénom des élèves inscrits à sa séance. Le '
        + 'détail est dans nos mentions légales.',
    },
    {
      question: 'Et s’il manque une séance ?',
      reponse:
        'Il la rattrape sur l’enregistrement, et sa présence affiche ce '
        + 'qu’il a réellement suivi.',
    },
  ],
  final: {
    titre: 'Vous payez, vous savez.',
    texte: 'Soixante jours, tout ouvert, sans rien payer.',
  },
}

const PROFESSEURS: PageDuSite = {
  cle: 'professeurs',
  chemin: '/enseigner',
  onglet: 'Professeurs',
  titreDeLaPage: 'EduQuali pour les professeurs — Quinze élèves, sans un trajet',
  inscription: '/inscription/enseignant',
  hero: {
    surTitre: 'Professeurs et répétiteurs',
    titre: {
      avant: 'Quinze élèves, ',
      surligne: 'sans un trajet',
      apres: '.',
    },
    texte:
      'Donnez vos cours en direct depuis chez vous, vendez vos cours '
      + 'enregistrés au prix que vous fixez, et répondez aux offres des '
      + 'écoles qui cherchent votre matière.',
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
        'Vous fixez l’heure, la matière et la classe. Les élèves réservent '
        + 'leur place, et vous voyez qui est attendu avant d’ouvrir la salle.',
      fait: 'Quinze places par séance, pas une de plus.',
    },
    {
      rubrique: 'Vos cours vidéo',
      titre: 'Vos cours enregistrés, vendus au prix que vous fixez',
      texte:
        'Vous déposez vos vidéos, chapitre par chapitre. La part retenue '
        + 'vous est indiquée avant la mise en vente, et chaque achat '
        + 's’affiche sur votre tableau de bord.',
      visuel: 'cours',
    },
    {
      rubrique: 'Les écoles',
      titre: 'Les écoles publient leurs postes, vous postulez',
      texte:
        'Vous voyez les offres dans vos matières. Un dossier vérifié — '
        + 'identité et diplôme — s’affiche sur votre fiche et vous distingue.',
      visuel: 'candidature',
    },
  ],
  etapes: {
    titre: 'Comment donner votre premier cours',
    liste: [
      {
        titre: 'Ouvrez votre compte',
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
        'Elle vous est indiquée dans votre espace, avant chaque mise en '
        + 'vente.',
    },
    {
      question: 'De quel matériel ai-je besoin ?',
      reponse: 'Un téléphone ou un ordinateur, et une connexion.',
    },
    {
      question: 'Puis-je enseigner plusieurs matières ?',
      reponse:
        'Oui. Vous indiquez toutes vos matières, et les classes où vous les '
        + 'enseignez.',
    },
  ],
  final: {
    titre: 'Enseignez à quinze, depuis chez vous.',
    texte: 'Soixante jours, tout ouvert, sans rien payer.',
  },
}

/** Les quatre pages, dans l'ordre de la navigation. */
export const PAGES: PageDuSite[] = [ECOLES, ELEVES, PARENTS, PROFESSEURS]

export function pageDe(cle: PageDuSite['cle']): PageDuSite {
  const page = PAGES.find((p) => p.cle === cle)
  if (!page) throw new Error(`page inconnue : ${cle}`)
  return page
}
