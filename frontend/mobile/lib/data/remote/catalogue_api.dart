import 'package:dio/dio.dart';

import '../../core/network/api_client.dart';

/// La vitrine des cours vidéo, lue sur le serveur.
///
/// --- Pourquoi par le réseau ----------------------------------------------
///
/// Voir `lib/data/SOURCES.md`. En deux phrases : la descente de la
/// synchronisation est un bouchon — `sync_events` n'est écrit par personne —
/// et `video_courses` n'est pas poussable. Les deux catalogues étaient donc
/// disjoints, et un cours publié depuis le site n'arrivait jamais sur un
/// téléphone.
///
/// La base locale garde ce qui doit marcher sans réseau. Une vitrine qu'on ne
/// peut de toute façon pas regarder hors ligne n'en fait pas partie.
///
/// --- Ce que la fiche ne contient pas -------------------------------------
///
/// Aucune source lisible : ni identifiant de vidéo chez le fournisseur, ni
/// chemin de fichier, ni adresse signée. Le serveur choisit ses colonnes une
/// par une pour cette raison. On lit la table des matières, pas le livre.
class CatalogueApi {
  CatalogueApi(this._dio);

  final Dio _dio;

  /// Y a-t-il une adresse a appeler ?
  ///
  /// On interroge **le client qu'on tient**, et non `AppConstants.hasBackend`.
  /// Les deux disaient la meme chose en production et deux choses differentes
  /// partout ailleurs : la constante de compilation est vide dans une epreuve,
  /// donc chaque appel echouait avant d'atteindre le faux serveur, et cette
  /// classe etait **ineprouvable**. C'est comme ca que la confusion des deux
  /// vides du catalogue a tenu jusqu'au 25/10.
  ///
  /// Deux sources pour un seul fait, et c'est la plus eloignee qui tranchait.
  bool get isConfigured => _dio.options.baseUrl.isNotEmpty;

  /// Les cours en vente.
  ///
  /// Vide **seulement** quand le serveur répond qu'il n'y en a pas. Si la
  /// requête ne peut pas aboutir, ça lève [CatalogueIndisponible] — voir
  /// `_get`, qui explique pourquoi les deux ne doivent pas se confondre.
  ///
  /// C'est toujours l'écran qui décide quoi dire, parce que lui seul sait ce
  /// qu'il remplaçait : la différence est qu'on lui passe désormais de quoi
  /// décider.
  /// La page que la vitrine demande.
  ///
  /// --- Pourquoi le client nomme sa taille (25/10) -------------------------
  ///
  /// `GET /courses` pagine depuis le 25/10 et rend **vingt** cours quand on
  /// ne demande rien. L'écran, lui, les affiche tous dans une liste sans
  /// défilement paginé : s'il ne demandait rien, le vingt-et-unième cours
  /// disparaîtrait de la vitrine en silence — un professeur aurait payé,
  /// publié, et ne figurerait nulle part.
  ///
  /// Un client qui affiche tout doit donc demander tout, et le dire. Cent est
  /// le plafond du serveur (`PAGE_MAX`) : au-delà il rognerait sans le dire,
  /// ce qui ramènerait exactement le défaut.
  ///
  /// Le jour où le catalogue défile page par page, cette constante part et
  /// `nextBefore` prend sa place. Tant qu'il affiche tout, elle doit rester —
  /// et c'est pour ça qu'elle porte ce commentaire plutôt qu'un nombre nu.
  static const pageDeLaVitrine = 100;

  Future<List<CoursEnVitrine>> vitrine({String? matiere}) async {
    final corps = await _get(
      '/courses',
      parametres: {'limit': pageDeLaVitrine, 'subject': ?matiere},
    );
    final liste = corps?['courses'] as List<dynamic>? ?? const [];
    return [
      for (final brut in liste)
        if (brut is Map<String, dynamic>) CoursEnVitrine.fromJson(brut),
    ];
  }

  /// La fiche d'un cours, programme compris. `null` s'il est introuvable.
  Future<FicheDeCours?> fiche(String courseId) async {
    final corps = await _get('/courses/$courseId/detail');
    return corps == null ? null : FicheDeCours.fromJson(corps);
  }

  /// L'adresse d'une ressource : un exercice, un corrigé, un document.
  ///
  /// --- Ce qu'elle change par rapport à avant -----------------------------
  ///
  /// La ressource s'ouvrait depuis un **chemin local** : le fichier était
  /// déjà sur le téléphone, et il y restait. Rien n'expirait, rien ne
  /// vérifiait l'achat au moment de l'ouverture.
  ///
  /// Elle vient maintenant d'une adresse signée **cinq minutes**, et le
  /// serveur vérifie que le cours a été acheté. Ce qui est décourage, c'est
  /// la copie facile — partager cette adresse dans un groupe ne sert à
  /// personne, elle est morte avant d'arriver.
  ///
  /// Ce qu'on n'empêche pas, et qu'on ne prétend pas empêcher : la photo
  /// d'écran, et le fichier que le lecteur du téléphone garde pour lui.
  Future<AdresseDeRessource?> ressource(String itemId) async {
    final corps = await _get('/courses/items/$itemId/resource');
    final url = corps?['url'];
    if (url is! String || url.isEmpty) return null;
    return AdresseDeRessource(
      url: url,
      genre: corps?['kind'] as String? ?? 'DOCUMENT',
      secondes: corps?['expiresInSeconds'] is int
          ? corps!['expiresInSeconds'] as int
          : 0,
    );
  }

  /// Les sous-titres d'une vidéo, en WebVTT. `null` quand elle n'en a pas.
  ///
  /// --- Pourquoi du texte, et pas une adresse ------------------------------
  ///
  /// Le lecteur du téléphone prend un `ClosedCaptionFile` construit depuis
  /// une chaîne. Une adresse de plus serait une adresse de plus à signer, et
  /// à voir expirer au milieu d'un cours d'une heure — les sous-titres
  /// disparaîtraient en cours de route, sans rien dire.
  ///
  /// --- Ce que cet appel coûte --------------------------------------------
  ///
  /// Un aller-retour par vidéo ouverte, et neuf fois sur dix il rend 404 :
  /// la plupart des cours n'ont pas de sous-titres. C'est assumé tant que
  /// `subtitlesLang` ne descend pas jusqu'à la base locale — l'y faire
  /// descendre demande une colonne Drift, une colonne de synchronisation et
  /// leur garde, pour économiser une requête de quatre cents octets.
  Future<String?> sousTitres(String itemId) async {
    if (!isConfigured) return null;
    try {
      final reponse = await _dio.get<String>(
        '/videos/$itemId/sous-titres',
        options: Options(responseType: ResponseType.plain),
      );
      final texte = reponse.data;
      return texte == null || texte.isEmpty ? null : texte;
    } on DioException {
      // 404 est le cas courant — pas de sous-titres — et une panne réseau ne
      // vaut pas mieux ici : dans les deux cas, on lit la vidéo sans eux.
      // Lever ferait échouer une lecture pour un confort absent.
      return null;
    }
  }

  /// Lit une adresse, et **distingue les deux vides**.
  ///
  /// --- Le defaut que ce changement corrige (25/10) ------------------------
  ///
  /// Cette fonction rendait `null` pour tout : serveur absent, hors ligne,
  /// delai depasse, 500, 404. `vitrine()` transformait ce `null` en liste
  /// vide, et l'ecran affichait « aucun cours » — exactement ce qu'il
  /// affiche quand le serveur repond qu'il n'y en a pas.
  ///
  /// **Une etagere vide et une requete qui a echoue etaient
  /// indistinguables.** Signale le 24/10 : « no videos appears in the
  /// catalogue », alors que `GET /courses` rendait trois cours.
  ///
  /// Le plus couteux n'etait pas le bogue, c'etait que l'ecran avait deja la
  /// bonne phrase. `catalog_page.dart` porte une branche `error:` qui dit
  /// « Catalogue indisponible — Reessayez dans un instant » : elle ne
  /// pouvait pas s'afficher, parce que l'information avait ete jetee ici.
  ///
  /// L'ancien commentaire de `vitrine()` deleguait la decision a l'ecran —
  /// « lui seul sait ce qu'il remplacait » — et le raisonnement est juste.
  /// Mais la delegation etait nominale : on ne lui passait pas de quoi
  /// decider.
  ///
  /// --- La regle, maintenant ----------------------------------------------
  ///
  /// `null` ne veut plus dire qu'une chose : **le serveur a repondu que ca
  /// n'existe pas.** Tout le reste leve, et Riverpod le porte jusqu'a la
  /// branche `error:` de l'ecran, qui sait quoi en dire.
  Future<Map<String, dynamic>?> _get(
    String chemin, {
    Map<String, dynamic>? parametres,
  }) async {
    if (!isConfigured) {
      throw const CatalogueIndisponible('Indisponible.');
    }
    try {
      final reponse = await _dio.get<Map<String, dynamic>>(
        chemin,
        queryParameters: parametres,
      );
      return reponse.data;
    } on DioException catch (erreur) {
      // Le seul `null` legitime : le serveur a repondu, et la chose n'existe
      // pas. `fiche()` et `ressource()` s'en servent.
      if (erreur.response?.statusCode == 404) return null;
      throw CatalogueIndisponible(_dire(erreur));
    }
  }

  /// Une phrase pour l'ecran, pas une trace pour nous.
  static String _dire(DioException erreur) {
    if (erreur.error is BackendUnavailable) return 'Serveur injoignable.';
    return switch (erreur.type) {
      DioExceptionType.connectionTimeout ||
      DioExceptionType.receiveTimeout ||
      DioExceptionType.sendTimeout => 'La connexion a mis trop de temps.',
      DioExceptionType.connectionError => 'Serveur injoignable.',
      _ => 'Le serveur n a pas repondu correctement.',
    };
  }
}

/// La liste n'a pas pu etre demandee — ce qui n'est pas « elle est vide ».
///
/// Elle porte une phrase parce que l'ecran l'affiche : « reessayez dans un
/// instant » apres un delai depasse et apres un 500 ne disent pas la meme
/// chose a quelqu'un qui est dans un trou de reseau.
class CatalogueIndisponible implements Exception {
  const CatalogueIndisponible(this.message);

  final String message;

  @override
  String toString() => message;
}

/// Un cours tel que la vitrine le décrit.
class CoursEnVitrine {
  const CoursEnVitrine({
    required this.id,
    required this.titre,
    required this.prix,
    required this.net,
    required this.creeLe,
    this.description,
    this.professeurId = '',
    this.professeur = '',
    this.matiereId,
    this.matiere,
    this.classeIds = const [],
    this.couverture,
    this.ventes = 0,
    this.vues = 0,
    this.jaime = 0,
    this.partages = 0,
    this.questions = 0,
    this.extraitPret = false,
    this.achete = false,
    this.privee = false,
    this.verrouille = false,
  });

  factory CoursEnVitrine.fromJson(Map<String, dynamic> json) {
    int n(String cle) => json[cle] is int ? json[cle] as int : 0;
    String? texte(String cle) {
      final valeur = json[cle];
      return valeur is String && valeur.isNotEmpty ? valeur : null;
    }

    final matiere = json['subject'] as Map<String, dynamic>?;

    return CoursEnVitrine(
      id: json['id'] as String? ?? '',
      titre: texte('title') ?? 'Cours',
      description: texte('description'),
      professeurId: json['teacherId'] as String? ?? '',
      professeur: json['teacherName'] as String? ?? '',
      matiereId: matiere?['id'] as String?,
      matiere: matiere?['name'] as String?,
      classeIds: [
        for (final id in json['levelIds'] as List<dynamic>? ?? const [])
          if (id is String && id.isNotEmpty) id,
      ],
      prix: n('price'),
      net: n('net'),
      couverture: texte('coverPath'),
      ventes: n('sales'),
      vues: n('views'),
      jaime: n('likes'),
      partages: n('shares'),
      questions: n('comments'),
      extraitPret: json['trailerReady'] == true,
      // L'époque quand le serveur n'a pas de date : un cours sans date n'est
      // jamais « neuf », donc il n'entre pas en première page par erreur.
      creeLe:
          DateTime.tryParse(texte('createdAt') ?? '') ??
          DateTime.fromMillisecondsSinceEpoch(0),
      achete: json['purchased'] == true,
      privee: (json['visibility'] ?? 'PUBLIC').toString() == 'PRIVATE',
      /*
       * Le verrou vient du serveur, et **par defaut il est pose**.
       *
       * `json['locked'] == true` plutot que `!= false` : une reponse d'un
       * serveur plus ancien, qui ne connait pas ce champ, laisse donc le
       * cours ouvert — et c'est le bon arbitrage ici, parce que l'ecran ne
       * tient aucune securite. Le contenu d'un cours est ferme par RLS
       * (migration 0010) : un telephone qui ignorerait ce drapeau
       * n'obtiendrait aucune video.
       *
       * Le drapeau sert a l'affichage : flou leger, cadenas, pas de bouton
       * de lecture. Le faire decider par le client serait une suggestion,
       * pas une autorisation.
       */
      verrouille: json['locked'] == true,
    );
  }

  final String id;
  final String titre;
  final String? description;
  final String professeurId;
  final String professeur;
  final String? matiereId;
  final String? matiere;
  final List<String> classeIds;

  /// Ce que paie l'élève.
  final int prix;

  /// Ce qui revient au professeur, commission retenue. **Calculé par le
  /// serveur** : trois endroits l'écrivaient à la main, et deux disaient
  /// autre chose.
  final int net;

  final String? couverture;
  final int ventes;
  final int vues;
  final int jaime;
  final int partages;
  final int questions;

  /// Vrai quand la bande-annonce est découpée et lisible.
  final bool extraitPret;

  final DateTime creeLe;

  /// Vrai quand la famille connectée l'a acheté. **C'est la base qui
  /// tranche**, pas un drapeau posé par l'écran — et c'est la seule réponse
  /// qu'on ne peut pas contourner depuis un téléphone.
  final bool achete;

  /// Vrai pour un cours prive : reserve aux eleves de son professeur.
  ///
  /// **Il reste dans le catalogue**, floute et verrouille. Ce n'est pas une
  /// cachotterie : c'est un dispositif de decouverte — on voit qu'il existe
  /// davantage si l'on appartient quelque part. `status = 'HIDDEN'` fait
  /// l'autre chose, et retire le cours de la liste.
  final bool privee;

  /// Vrai quand ce compte ne peut pas l'ouvrir. **Calcule par le serveur.**
  ///
  /// Un cours prive n'est pas verrouille pour tout le monde : son professeur,
  /// ses eleves et quiconque l'a achete le gardent ouvert. Un achat survit
  /// donc au passage en prive — l'inverse serait reprendre ce qui a ete paye.
  final bool verrouille;
}

/// La fiche d'un cours : la vitrine, plus le programme.
class FicheDeCours {
  const FicheDeCours({required this.cours, this.chapitres = const []});

  factory FicheDeCours.fromJson(Map<String, dynamic> json) => FicheDeCours(
    cours: CoursEnVitrine.fromJson(json),
    chapitres: [
      for (final brut in json['chapters'] as List<dynamic>? ?? const [])
        if (brut is Map<String, dynamic>) ChapitreAnnonce.fromJson(brut),
    ],
  );

  final CoursEnVitrine cours;

  /// Le programme, **titres et durées seulement**.
  final List<ChapitreAnnonce> chapitres;

  /// La durée totale annoncée, quand les durées sont connues.
  Duration get duree => Duration(
    seconds: [
      for (final chapitre in chapitres)
        for (final element in chapitre.elements) element.secondes ?? 0,
    ].fold(0, (total, s) => total + s),
  );

  int get nombreDeVideos => [
    for (final chapitre in chapitres)
      for (final element in chapitre.elements)
        if (element.genre == 'VIDEO') element,
  ].length;
}

/// Un chapitre, tel qu'il s'annonce avant l'achat.
class ChapitreAnnonce {
  const ChapitreAnnonce({
    required this.id,
    required this.titre,
    this.description,
    this.elements = const [],
  });

  factory ChapitreAnnonce.fromJson(Map<String, dynamic> json) =>
      ChapitreAnnonce(
        id: json['id'] as String? ?? '',
        titre: json['title'] as String? ?? 'Chapitre',
        description: json['description'] as String?,
        elements: [
          for (final brut in json['items'] as List<dynamic>? ?? const [])
            if (brut is Map<String, dynamic>) ElementAnnonce.fromJson(brut),
        ],
      );

  final String id;
  final String titre;
  final String? description;
  final List<ElementAnnonce> elements;
}

/// Un élément d'un chapitre, sans sa source.
class ElementAnnonce {
  const ElementAnnonce({
    required this.id,
    required this.genre,
    required this.titre,
    this.secondes,
  });

  factory ElementAnnonce.fromJson(Map<String, dynamic> json) => ElementAnnonce(
    id: json['id'] as String? ?? '',
    genre: json['kind'] as String? ?? 'VIDEO',
    titre: json['title'] as String? ?? '',
    secondes: json['durationSeconds'] is int
        ? json['durationSeconds'] as int
        : null,
  );

  final String id;

  /// `VIDEO`, `DOCUMENT` ou `LINK`.
  final String genre;

  final String titre;

  /// Nulle quand le fournisseur n'a pas encore rendu la durée.
  final int? secondes;
}

/// L'adresse d'une ressource, et ce qu'elle vaut.
class AdresseDeRessource {
  const AdresseDeRessource({
    required this.url,
    required this.genre,
    required this.secondes,
  });

  final String url;

  /// `DOCUMENT` ou `LINK`. Une vidéo ne passe pas par là : elle a son propre
  /// chemin, signé par l'hébergeur.
  final String genre;

  /// Combien de temps elle reste valable. Zéro pour un lien, qui ne se signe
  /// pas — le professeur l'a choisi public.
  final int secondes;

  bool get estUnLien => genre == 'LINK';
}
