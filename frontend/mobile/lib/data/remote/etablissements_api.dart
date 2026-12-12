import 'package:dio/dio.dart';

import '../../core/constants/app_enums.dart';
import '../../domain/entities/job_models.dart';

/// Les établissements, lus sur le serveur.
///
/// --- Pourquoi ce module existe --------------------------------------------
///
/// La liste et la fiche lisaient `catalog_repository`, c'est-à-dire la table
/// locale `institutions` — garnie **uniquement par le jeu de démonstration
/// embarqué**. Seuls six établissements inventés avaient une fiche ; un
/// établissement réel était impossible à afficher.
///
/// --- Pourquoi il a fallu écrire une route d'abord ------------------------
///
/// `GET /institutions` rend sept champs : de quoi dessiner une carte, pas de
/// quoi remplir un écran de détail. Celui du téléphone en lit **quatorze** —
/// système scolaire, diplômes délivrés, spécialités, installations, deux
/// téléphones, courriel, site.
///
/// Les colonnes existaient depuis la migration 0005 et **aucune route ne les
/// servait**. Les établissements ne se branchaient donc pas comme les
/// professeurs : `GET /institutions/:id` a été écrite le 25/10 pour ça.
///
/// --- Pourquoi `InstitutionSummary` et non un type à part ----------------
///
/// C'est l'inverse du choix fait pour les professeurs, et la raison est dans
/// les chiffres : le serveur rend **dix-neuf** champs, le modèle en porte
/// dix-neuf, et ils correspondent un pour un. Rien n'est absent à dessein —
/// une fiche d'établissement est publique de bout en bout.
///
/// Un type à part se justifie quand le serveur en envoie moins que le modèle
/// n'en porte, parce que la différence se remplit alors de vide en silence.
/// Ici il n'y a pas de différence.
class EtablissementsApi {
  EtablissementsApi(this._dio);

  final Dio _dio;

  /// Y a-t-il une adresse à appeler ?
  bool get isConfigured => _dio.options.baseUrl.isNotEmpty;

  /// Les établissements, filtrés par le serveur.
  Future<List<InstitutionSummary>> liste({String? ville}) async {
    final corps = await _liste('/institutions', {'city': ?ville});
    return [
      for (final brut in corps)
        if (brut is Map<String, dynamic>) _depuisLaListe(brut),
    ];
  }

  /// La fiche complète d'un établissement.
  ///
  /// `null` quand il n'existe pas — un lien partagé survit à la fermeture
  /// d'une école, et l'écran doit pouvoir le dire. Tout le reste lève.
  Future<InstitutionSummary?> fiche(String id) async {
    if (!isConfigured) {
      throw const EtablissementsIndisponibles('Indisponible.');
    }
    try {
      final reponse = await _dio.get<Map<String, dynamic>>(
        '/institutions/${Uri.encodeComponent(id)}',
      );
      final corps = reponse.data;
      return corps == null ? null : _depuisLaFiche(corps);
    } on DioException catch (erreur) {
      if (erreur.response?.statusCode == 404) return null;
      throw EtablissementsIndisponibles(_dire(erreur));
    }
  }

  Future<List<dynamic>> _liste(
    String chemin,
    Map<String, dynamic> parametres,
  ) async {
    if (!isConfigured) {
      throw const EtablissementsIndisponibles('Indisponible.');
    }
    try {
      final reponse = await _dio.get<List<dynamic>>(
        chemin,
        queryParameters: parametres,
      );
      return reponse.data ?? const [];
    } on DioException catch (erreur) {
      /*
       * On lève plutôt que de rendre une liste vide.
       *
       * C'est la leçon du catalogue : une liste vide et une requête ratée
       * étaient indistinguables, et l'écran affirmait « aucun cours » à
       * quelqu'un dont le catalogue était plein. Ici ce serait « aucune
       * école » à une famille qui cherche où inscrire son enfant.
       */
      throw EtablissementsIndisponibles(_dire(erreur));
    }
  }

  /// La forme de la **liste** : sept champs, et c'est tout ce qu'elle rend.
  ///
  /// Les douze autres restent nuls, et ce n'est pas une perte silencieuse :
  /// une carte de liste n'affiche ni le courriel ni les installations. La
  /// fiche les remplit quand on l'ouvre.
  InstitutionSummary _depuisLaListe(Map<String, dynamic> json) =>
      InstitutionSummary(
        id: (json['id'] ?? '').toString(),
        name: (json['name'] ?? '').toString(),
        type: InstitutionType.fromCode((json['type'] ?? '').toString()),
        city: (json['city'] ?? '').toString(),
        address: _texte(json['address']),
        description: _texte(json['description']),
        // La liste rend `verified` (un booléen), la fiche rend
        // `verificationStatus` (le statut complet). Deux formes pour un même
        // fait, et c'est le serveur qui les sépare : la liste n'a pas besoin
        // de distinguer « en attente » de « refusé ».
        verificationStatus: json['verified'] == true
            ? VerificationStatus.verified
            : VerificationStatus.pending,
      );

  /// La forme de la **fiche** : les dix-neuf champs.
  InstitutionSummary _depuisLaFiche(Map<String, dynamic> json) =>
      InstitutionSummary(
        id: (json['id'] ?? '').toString(),
        name: (json['name'] ?? '').toString(),
        type: InstitutionType.fromCode((json['type'] ?? '').toString()),
        city: (json['city'] ?? '').toString(),
        address: _texte(json['address']),
        managerName: _texte(json['managerName']),
        description: _texte(json['description']),
        logoPath: _texte(json['logoPath']),
        verificationStatus: VerificationStatus.fromCode(
          (json['verificationStatus'] ?? '').toString(),
        ),
        phone: _texte(json['phone']),
        phoneAlt: _texte(json['phoneAlt']),
        email: _texte(json['email']),
        website: _texte(json['website']),
        foundedYear: (json['foundedYear'] as num?)?.round(),
        ownership: _texte(json['ownership']),
        academicSystem: _texte(json['academicSystem']),
        // Les trois listes sont découpées **par le serveur** : elles sont
        // stockées en chaînes séparées par des virgules, et laisser les deux
        // clients les découper donnerait deux découpages différents — le web
        // avait déjà ce défaut sur `level_ids`.
        degrees: _liste2(json['degrees']),
        specialties: _liste2(json['specialties']),
        facilities: _liste2(json['facilities']),
      );

  /// Une chaîne vide devient nulle.
  ///
  /// `''` et `null` se comportent différemment à l'affichage : une fiche qui
  /// teste `email != null` montrerait une ligne « Courriel : » vide.
  static String? _texte(Object? brut) {
    final valeur = brut?.toString().trim() ?? '';
    return valeur.isEmpty ? null : valeur;
  }

  static List<String> _liste2(Object? brut) => [
    for (final v in (brut as List<dynamic>? ?? const []))
      if (v is String && v.trim().isNotEmpty) v.trim(),
  ];

  static String _dire(DioException erreur) => switch (erreur.type) {
    DioExceptionType.connectionTimeout ||
    DioExceptionType.receiveTimeout ||
    DioExceptionType.sendTimeout => 'La connexion a mis trop de temps.',
    DioExceptionType.connectionError => 'Serveur injoignable.',
    _ => 'Le serveur n’a pas répondu correctement.',
  };
}

/// La lecture n'a pas pu aboutir — ce qui n'est pas « il n'y en a aucun ».
class EtablissementsIndisponibles implements Exception {
  const EtablissementsIndisponibles(this.message);

  final String message;

  @override
  String toString() => message;
}
