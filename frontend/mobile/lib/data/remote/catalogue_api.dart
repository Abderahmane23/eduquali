import 'package:dio/dio.dart';

import '../../core/constants/app_constants.dart';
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

  static bool get isConfigured => AppConstants.hasBackend;

  /// Les cours en vente. Vide sans serveur, et sans rien signaler.
  ///
  /// Un écran qui annoncerait « catalogue indisponible » le ferait à chaque
  /// ouverture hors réseau, et ce produit s'ouvre souvent hors réseau. C'est
  /// l'écran qui décide quoi dire d'une liste vide, parce que lui seul sait
  /// ce qu'il remplaçait.
  Future<List<CoursEnVitrine>> vitrine({String? matiere}) async {
    final corps = await _get(
      '/courses',
      parametres: matiere == null ? null : {'subject': matiere},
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

  Future<Map<String, dynamic>?> _get(
    String chemin, {
    Map<String, dynamic>? parametres,
  }) async {
    if (!isConfigured) return null;
    try {
      final reponse = await _dio.get<Map<String, dynamic>>(
        chemin,
        queryParameters: parametres,
      );
      return reponse.data;
    } on DioException catch (erreur) {
      if (erreur.error is BackendUnavailable) return null;
      return null;
    } catch (_) {
      return null;
    }
  }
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
