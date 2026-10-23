import 'package:dio/dio.dart';

import '../../core/constants/app_constants.dart';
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

  static bool get isConfigured => AppConstants.hasBackend;

  /// Les cinq nombres d'un cours, ou `null` si la lecture a échoué.
  Future<Compteurs?> lire(String courseId) async {
    final corps = await _get('/courses/$courseId/counters');
    return corps == null ? null : Compteurs.fromJson(corps);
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
