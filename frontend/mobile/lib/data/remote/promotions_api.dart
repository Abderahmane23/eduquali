import 'dart:io';

import 'package:dio/dio.dart';

/// Les promotions d'établissement, vues du côté de qui les regarde.
///
/// --- Pourquoi le serveur choisit ----------------------------------------
///
/// Deux règles vivent là-bas, et aucune ne doit se recopier ici :
///
///   * **la formule décide.** Une promotion ne s'affiche qu'aux comptes
///     `FREE` — payer, c'est ne plus voir de publicité, et c'est ce qui donne
///     une raison de passer à une formule payante. Lire la formule dans le
///     client la rendrait contournable ;
///   * **l'ordre est une règle produit** : la moins vue d'abord, pour qu'une
///     promotion achetée ne reste pas derrière une autre indéfiniment.
class PromotionsApi {
  PromotionsApi(this._dio);

  final Dio _dio;

  /// Ce qu'il y a à montrer. Vide pour un compte payant — et c'est normal.
  Future<List<PromotionAd>> feed() async {
    try {
      final reponse = await _dio.get<Map<String, dynamic>>('/promotions/feed');
      final data = reponse.data ?? const {};
      return [
        for (final ligne
            in (data['promotions'] as List<dynamic>? ?? const [])
                .whereType<Map<String, dynamic>>())
          PromotionAd.fromJson(ligne),
      ];
    } on DioException {
      // Sans serveur ou sans réseau, il n'y a pas de publicité : ce n'est pas
      // une panne à signaler, c'est une absence de contenu.
      return const [];
    }
  }

  /// Les promotions de l'établissement connecté, et leurs affichages.
  ///
  /// --- Pourquoi du serveur, depuis le 24/10 -----------------------------
  ///
  /// L'écran les lisait dans la base locale, et « Affichages » y restait à
  /// **zéro pour toujours** : c'est le serveur qui compte, et la copie locale
  /// ne recevait jamais rien de lui.
  ///
  /// Affichages est ce qu'une école achète. Un chiffre qui ne bouge pas vaut
  /// moins qu'aucun chiffre : il dit que personne ne regarde.
  Future<List<MaPromotion>> miennes() async {
    try {
      final reponse = await _dio.get<Map<String, dynamic>>('/promotions/mine');
      final data = reponse.data ?? const {};
      return [
        for (final ligne
            in (data['promotions'] as List<dynamic>? ?? const [])
                .whereType<Map<String, dynamic>>())
          MaPromotion.fromJson(ligne),
      ];
    } on DioException {
      return const [];
    }
  }

  /// Une adresse pour déposer une image, valable dix minutes.
  ///
  /// Le client envoie **directement** au stockage : une image de deux mégas
  /// qui traverserait le Worker coûterait du temps de calcul facturé pour
  /// rien.
  Future<({String key, String uploadUrl})?> adresseDImage({
    required String contentType,
    required int sizeBytes,
  }) async {
    try {
      final reponse = await _dio.post<Map<String, dynamic>>(
        '/promotions/media',
        data: {'contentType': contentType, 'sizeBytes': sizeBytes},
      );
      final data = reponse.data;
      final cle = data?['key'];
      final url = data?['uploadUrl'];
      if (cle is! String || url is! String) return null;
      return (key: cle, uploadUrl: url);
    } on DioException {
      return null;
    }
  }

  /// Envoie le fichier à une adresse signée. Vrai si le dépôt a abouti.
  ///
  /// --- Pourquoi un client NU --------------------------------------------
  ///
  /// Le `Dio` du projet ajoute `Authorization: Bearer <jeton>` à chaque
  /// requête. Envoyé à une adresse signée, cet en-tête **casse la
  /// signature** : R2 calcule la sienne sur les en-têtes reçus, et un de plus
  /// ne correspond plus. On obtiendrait un 403 qui ressemble à un refus de
  /// droits, alors que c'est l'en-tête qui est de trop.
  ///
  /// Et il ne faut pas l'envoyer de toute façon : l'adresse signée porte déjà
  /// son autorisation, et notre jeton n'a rien à faire chez un tiers.
  ///
  /// --- Pourquoi c'est ici, et non dans `DocumentPipeline` ---------------
  ///
  /// Ce dépôt n'avait **aucun envoi vers une adresse signée** : ni pour une
  /// vidéo de cours, ni pour un diplôme, ni pour une image. `DocumentPipeline`
  /// choisit des fichiers, il ne les envoie pas.
  ///
  /// Il y vivra mieux le jour où un deuxième appelant arrivera. Le poser ici
  /// maintenant évite d'inventer une abstraction pour un seul usage — et le
  /// jour où la vidéo d'un cours devra partir, ce sera le même code, qu'on
  /// déplacera avec deux appelants sous les yeux plutôt qu'un.
  Future<bool> envoyerFichier({
    required File fichier,
    required String url,
    required String contentType,
  }) async {
    try {
      final octets = await fichier.readAsBytes();
      final nu = Dio();
      await nu.put<void>(
        url,
        data: Stream.fromIterable([octets]),
        options: Options(
          headers: {
            'Content-Type': contentType,
            // La longueur est obligatoire : sans elle, Dio envoie en
            // `chunked`, et la signature de R2 ne couvre pas ce cas.
            Headers.contentLengthHeader: octets.length,
          },
        ),
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  /// Met la promotion en ligne. Rend son identifiant, ou lève.
  ///
  /// --- Pourquoi elle lève, contrairement au reste de ce fichier ---------
  ///
  /// Le flux et le compteur s'avalent en silence : une publicité absente
  /// n'est pas une panne à signaler. Une **publication** est l'inverse — une
  /// école vient de remplir un formulaire et de payer une formule pour cela.
  /// Un échec avalé lui laisserait croire que c'est parti, et c'est
  /// exactement le défaut que cette route corrige.
  Future<String> publier({
    required String titre,
    required List<String> cles,
    String? message,
    int jours = 30,

    /// Publique, ou reservee aux relations de l'etablissement ?
    ///
    /// **Faux par defaut**, et le defaut est le meme des deux cotes : la
    /// colonne vaut `PRIVATE` par defaut (migration 0046) et le schema de la
    /// route emploie `.default('PRIVATE')`. Trois endroits decident, et tous
    /// les trois decident de cacher.
    ///
    /// Un defaut qui publie se decouvre toujours trop tard : une ecole qui
    /// partage un conseil de classe a ses parents n'a pas demande que la
    /// ville entiere le lise. Un defaut qui cache se decouvre tout de suite,
    /// et se corrige d'un geste.
    bool publique = false,
  }) async {
    try {
      final reponse = await _dio.post<Map<String, dynamic>>(
        '/promotions',
        data: {
          'title': titre,
          'mediaKeys': cles,
          'visibility': publique ? 'PUBLIC' : 'PRIVATE',
          if (message != null && message.trim().isNotEmpty) 'message': message,
          'durationDays': jours,
        },
      );
      final id = reponse.data?['id'];
      if (id is! String || id.isEmpty) {
        throw const PromotionApiException(
          'Le serveur n’a pas confirmé la publication.',
        );
      }
      return id;
    } on DioException catch (erreur) {
      final corps = erreur.response?.data;
      final message = corps is Map<String, dynamic>
          ? corps['error'] as String?
          : null;
      throw PromotionApiException(
        // Le message du serveur plutôt qu'un message générique : « la mise en
        // avant fait partie de la formule Illimité » dit quoi faire.
        message ?? 'L’annonce n’a pas pu être publiée. Réessayez.',
        formuleRequise: erreur.response?.statusCode == 402,
      );
    }
  }

  /// Arrête une promotion avant son terme.
  Future<bool> arreter(String promotionId) async {
    try {
      await _dio.post<Map<String, dynamic>>('/promotions/$promotionId/end');
      return true;
    } on DioException {
      return false;
    }
  }

  /// Annonce un affichage.
  ///
  /// Le serveur compte **une vue par personne et par jour** : rouvrir l'onglet
  /// ne gonfle rien. L'échec est avalé — un compteur manqué n'est pas une
  /// raison de déranger quelqu'un, et « Affichages » reste un ordre de
  /// grandeur, pas une facture.
  Future<void> recordView(String promotionId) async {
    try {
      await _dio.post<Map<String, dynamic>>('/promotions/$promotionId/view');
    } on DioException {
      // Silencieux, à dessein.
    }
  }
}

/// Une promotion prête à afficher.
class PromotionAd {
  const PromotionAd({
    required this.id,
    required this.title,
    required this.institutionName,
    this.message,
    this.image,
    this.institutionCity,
    this.institutionType,
  });

  factory PromotionAd.fromJson(Map<String, dynamic> json) => PromotionAd(
    id: (json['id'] ?? '').toString(),
    title: (json['title'] ?? '').toString(),
    institutionName: (json['institutionName'] ?? 'Établissement').toString(),
    message: json['message']?.toString(),
    image: json['image']?.toString(),
    institutionCity: json['institutionCity']?.toString(),
    institutionType: json['institutionType']?.toString(),
  );

  final String id;
  final String title;
  final String institutionName;
  final String? message;

  /// Le premier média seulement : une carte n'affiche qu'une image, et
  /// télécharger le reste coûterait pour rien sur une connexion lente.
  final String? image;
  final String? institutionCity;

  /// `SCHOOL`, `HIGH_SCHOOL`, `UNIVERSITY`… Sert au ciblage, pas à l'affichage.
  final String? institutionType;
}

/// Ce qui empêche une publication, dit à l'école.
class PromotionApiException implements Exception {
  const PromotionApiException(this.message, {this.formuleRequise = false});

  final String message;

  /// Vrai quand le serveur a répondu 402 : la formule ne couvre pas la mise
  /// en avant. L'écran ouvre alors la feuille des formules, plutôt que
  /// d'afficher un refus sans sortie.
  final bool formuleRequise;

  @override
  String toString() => message;
}

/// Une promotion de l'établissement, telle que le serveur la connaît.
class MaPromotion {
  const MaPromotion({
    required this.id,
    required this.titre,
    required this.statut,
    required this.affichages,
    this.message,
    this.images = const [],
    this.finLe,
  });

  factory MaPromotion.fromJson(Map<String, dynamic> json) => MaPromotion(
    id: (json['id'] ?? '').toString(),
    titre: (json['title'] ?? '').toString(),
    statut: (json['status'] ?? 'DRAFT').toString(),
    affichages: json['views'] is int ? json['views'] as int : 0,
    message: json['message']?.toString(),
    images: [
      for (final cle in json['images'] as List<dynamic>? ?? const [])
        if (cle is String && cle.isNotEmpty) cle,
    ],
    finLe: DateTime.tryParse((json['endsAt'] ?? '').toString()),
  );

  final String id;
  final String titre;

  /// `ACTIVE`, `ENDED`.
  final String statut;

  /// Ce que l'école achète. Compté par le serveur, **une vue par personne et
  /// par jour** : rouvrir l'onglet ne gonfle rien.
  final int affichages;

  final String? message;
  final List<String> images;
  final DateTime? finLe;

  bool get enLigne => statut == 'ACTIVE';
}
