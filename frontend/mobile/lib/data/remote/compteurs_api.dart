import 'package:dio/dio.dart';

import '../../core/network/api_client.dart';

/// Les compteurs d'une vidéo : vues, j'aime, partages, questions.
///
/// --- Pourquoi tout passe par le serveur ----------------------------------
///
/// `course_views` et `course_likes` n'ont **aucune politique d'écriture**
/// (migration 0042). Pour les vues c'est la seule façon de tenir la règle :
/// un client qui insérerait lui-même choisirait son propre nombre de
/// secondes, et la contrainte `>= 30` ne garderait plus qu'un nombre, pas un
/// fait. Et le lot 6 paie 10 000 GNF pour mille vues.
///
/// --- Pourquoi aucun appel n'est fatal ------------------------------------
///
/// Aucune de ces quatre méthodes ne lève. Un j'aime perdu parce que le
/// réseau a coupé est un j'aime perdu ; un écran de lecture qui s'effondre
/// parce qu'un compteur n'a pas pu monter est une vidéo qu'on ne regarde
/// pas. La vidéo passe d'abord, et chaque méthode dit par son retour si
/// elle a abouti.
class CompteursApi {
  CompteursApi(this._dio);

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

  /// Les cinq nombres d'un cours, ou `null` si la lecture a échoué.
  Future<Compteurs?> lire(String courseId) async {
    final corps = await _get('/courses/$courseId/counters');
    return corps == null ? null : Compteurs.fromJson(corps);
  }

  /// Les compteurs de plusieurs cours, et leurs extraits, en un appel.
  ///
  /// --- Pourquoi groupé ---------------------------------------------------
  ///
  /// `video_courses` ne se synchronise pas : la table n'est pas dans le
  /// `WRITABLE` du serveur, et la copie locale du téléphone ne vient jamais
  /// de lui. Les compteurs de la base locale resteraient donc à zéro pour
  /// toujours — et le classement du catalogue, qui les lit, serait aveugle
  /// sans que rien ne le dise.
  ///
  /// Un appel par cours serait pire : une rangée de dix vignettes ferait dix
  /// aller-retours, donc une rangée qui se remplit en vingt secondes.
  ///
  /// Rend une carte vide quand le serveur est absent. L'appelant garde alors
  /// ce qu'il a — des zéros et aucun extrait — et le classement retombe sur
  /// les ventes locales et la fenêtre de sept jours, qui, elles, ne
  /// dépendent pas du réseau.
  Future<Map<String, CompteursDuCours>> lot(Iterable<String> courseIds) async {
    final ids = courseIds.take(50).toList();
    if (ids.isEmpty) return const {};

    final corps = await _get('/courses/counters?ids=${ids.join(',')}');
    final liste = corps?['courses'] as List<dynamic>? ?? const [];
    return {
      for (final brut in liste)
        if (brut is Map<String, dynamic> && brut['id'] is String)
          brut['id'] as String: CompteursDuCours.fromJson(brut),
    };
  }

  /// Signale une vue. À appeler **une fois**, au franchissement du seuil.
  ///
  /// Rend vrai quand elle a été comptée. Faux veut dire « trop court » ou
  /// « déjà vue aujourd'hui » — deux réponses normales, pas des pannes.
  Future<bool> signalerVue(String courseId, {required int secondes}) async {
    final corps = await _post(
      '/courses/$courseId/view',
      data: {'secondes': secondes},
    );
    return corps?['comptee'] == true;
  }

  /// Bascule le j'aime et rend l'état obtenu, ou `null` si l'appel a échoué.
  ///
  /// Une bascule, et non deux méthodes : c'est la base qui tranche, et sa
  /// réponse dit ce qu'il faut dessiner. Deux méthodes laisseraient à
  /// l'écran le soin de savoir laquelle appeler, donc de tenir un état qui
  /// peut différer de la base.
  Future<({bool aime, int jaime})?> basculerJaime(String courseId) async {
    final corps = await _post('/courses/$courseId/like');
    if (corps == null) return null;
    return (
      aime: corps['aime'] == true,
      jaime: corps['jaime'] is int ? corps['jaime'] as int : 0,
    );
  }

  /// Compte un partage. Rend le nouveau total, ou `null`.
  Future<int?> partager(String courseId) async {
    final corps = await _post('/courses/$courseId/share');
    final total = corps?['partages'];
    return total is int ? total : null;
  }

  Future<Map<String, dynamic>?> _get(String chemin) =>
      _appel(() => _dio.get<Map<String, dynamic>>(chemin));

  Future<Map<String, dynamic>?> _post(String chemin, {Object? data}) =>
      _appel(() => _dio.post<Map<String, dynamic>>(chemin, data: data));

  /// Avale tout : ni le réseau ni le serveur ne doivent casser une lecture.
  Future<Map<String, dynamic>?> _appel(
    Future<Response<Map<String, dynamic>>> Function() envoi,
  ) async {
    if (!isConfigured) return null;
    try {
      final reponse = await envoi();
      return reponse.data;
    } on DioException catch (erreur) {
      if (erreur.error is BackendUnavailable) return null;
      return null;
    } catch (_) {
      return null;
    }
  }
}

/// Les cinq nombres d'un cours.
class Compteurs {
  const Compteurs({
    this.vues = 0,
    this.jaime = 0,
    this.partages = 0,
    this.questions = 0,
    this.aime = false,
  });

  factory Compteurs.fromJson(Map<String, dynamic> json) {
    int n(String cle) => json[cle] is int ? json[cle] as int : 0;
    return Compteurs(
      vues: n('vues'),
      jaime: n('jaime'),
      partages: n('partages'),
      questions: n('questions'),
      aime: json['aime'] == true,
    );
  }

  final int vues;
  final int jaime;
  final int partages;
  final int questions;

  /// Vrai si la personne connectée a aimé ce cours. Faux sans compte — et
  /// c'est le bon défaut pour dessiner un cœur vide.
  final bool aime;

  Compteurs copyWith({int? jaime, int? partages, bool? aime}) => Compteurs(
    vues: vues,
    jaime: jaime ?? this.jaime,
    partages: partages ?? this.partages,
    questions: questions,
    aime: aime ?? this.aime,
  );
}

/// Les compteurs d'un cours dans une lecture groupée, et son extrait.
///
/// Distinct de [Compteurs] : celui-ci ne porte pas `aime`, parce que la
/// lecture groupée ne demande pas de compte — elle lit la vitrine. Mélanger
/// les deux donnerait un `aime` toujours faux qu'un écran finirait par
/// croire, et un cœur vide sur un cours qu'on a aimé.
class CompteursDuCours {
  const CompteursDuCours({
    this.vues = 0,
    this.jaime = 0,
    this.partages = 0,
    this.questions = 0,
    this.extraitPret = false,
  });

  factory CompteursDuCours.fromJson(Map<String, dynamic> json) {
    int n(String cle) => json[cle] is int ? json[cle] as int : 0;
    return CompteursDuCours(
      vues: n('vues'),
      jaime: n('jaime'),
      partages: n('partages'),
      questions: n('questions'),
      extraitPret: json['extraitPret'] == true,
    );
  }

  final int vues;
  final int jaime;
  final int partages;
  final int questions;

  /// Vrai quand l'extrait est découpé et lisible.
  ///
  /// Un booléen et non l'état brut : `TRANSFERRING`, `READY` et `FAILED` ne
  /// posent qu'une question — y a-t-il quelque chose à jouer. Un écran qui
  /// comparerait les trois chaînes en oublierait une, et montrerait une
  /// vignette pour un extrait en cours de découpage.
  final bool extraitPret;
}
