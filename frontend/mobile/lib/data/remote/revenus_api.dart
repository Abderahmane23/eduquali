import 'package:dio/dio.dart';

/// Ce qu'un professeur a gagné, et ce qu'il peut retirer.
///
/// --- Le défaut que ce module corrige --------------------------------------
///
/// Le tableau de bord lisait `videoCoursesRepository.earningsOf(id)` — la
/// table locale des achats de cours vidéo. Deux conséquences, et les deux
/// vont dans le même sens :
///
///   * **une seule origine sur trois.** Le serveur additionne les directs,
///     les cours vidéo et les contrats avec un établissement
///     (`revenus_enseignant`, migration 0031). Le local ne connaît que la
///     deuxième.
///   * **seulement cet appareil.** Un achat enregistré pendant que le
///     téléphone était hors réseau, ou fait depuis le site, n'y figure pas.
///
/// Le professeur voyait donc **moins que ce qu'il avait gagné**. C'est le
/// sens de l'erreur qui compte : un chiffre trop bas sur ce qu'on doit à
/// quelqu'un n'est pas une imprécision, c'est une raison de ne plus faire
/// confiance au produit — et il n'a aucun moyen de vérifier.
///
/// --- Pourquoi le serveur calcule, et pas le client -----------------------
///
/// Le total a trois sources, dont deux que le téléphone ne voit pas. Et
/// `revenus_enseignant` est une fonction Postgres : elle additionne les trois
/// en une requête, sous la clé de service, parce que les tables de contrats
/// et de places n'ont aucune politique de lecture pour un professeur.
class RevenusApi {
  RevenusApi(this._dio);

  final Dio _dio;

  /// Y a-t-il une adresse à appeler ?
  bool get isConfigured => _dio.options.baseUrl.isNotEmpty;

  /// Les revenus d'un professeur, calculés par le serveur.
  Future<Revenus> lire() async {
    if (!isConfigured) {
      throw const RevenusIndisponibles('Indisponible.');
    }
    try {
      final reponse = await _dio.get<Map<String, dynamic>>('/teacher/revenue');
      return Revenus.fromJson(reponse.data ?? const {});
    } on DioException catch (erreur) {
      /*
       * On lève, et ici c'est plus important qu'ailleurs.
       *
       * Rendre zéro sur un échec de lecture dirait à un professeur qu'il n'a
       * rien gagné. C'est le pire message possible, et il est faux.
       */
      throw RevenusIndisponibles(_dire(erreur));
    }
  }

  /// Demande un retrait, et rend l'identifiant de la demande.
  ///
  /// Le montant est vérifié **par le serveur** contre ce qui est réellement
  /// disponible : `payout_requests` n'a aucune politique d'insertion, et
  /// c'est voulu — un client qui pourrait insérer demanderait un million sur
  /// un solde de zéro.
  ///
  /// Le double appui est refusé par un index partiel en base, pas par un
  /// contrôle ici : deux requêtes parties en même temps passeraient toutes
  /// les deux un contrôle en lecture puis écriture.
  Future<String> demanderUnRetrait({
    required int montant,
    required String methode,
    String? quatreDerniers,
  }) async {
    if (!isConfigured) {
      throw const RevenusIndisponibles('Indisponible.');
    }
    try {
      final reponse = await _dio.post<Map<String, dynamic>>(
        '/teacher/payouts',
        data: {'amount': montant, 'method': methode, 'last4': ?quatreDerniers},
      );
      return (reponse.data?['id'] ?? '').toString();
    } on DioException catch (erreur) {
      // Le serveur refuse pour une raison précise — solde insuffisant,
      // demande déjà en cours, minimum non atteint. On la transmet telle
      // quelle : « Demande impossible » ferait réessayer indéfiniment.
      final dit = erreur.response?.data;
      final message = dit is Map && dit['error'] is String
          ? dit['error'] as String
          : _dire(erreur);
      throw RevenusIndisponibles(message);
    }
  }

  static String _dire(DioException erreur) => switch (erreur.type) {
    DioExceptionType.connectionTimeout ||
    DioExceptionType.receiveTimeout ||
    DioExceptionType.sendTimeout => 'La connexion a mis trop de temps.',
    DioExceptionType.connectionError => 'Serveur injoignable.',
    _ => 'Le serveur n’a pas répondu correctement.',
  };
}

/// La lecture n'a pas abouti — ce qui n'est **pas** « zéro ».
class RevenusIndisponibles implements Exception {
  const RevenusIndisponibles(this.message);

  final String message;

  @override
  String toString() => message;
}

/// Ce qu'un professeur a gagné, par origine.
class Revenus {
  const Revenus({
    required this.direct,
    required this.videos,
    required this.contrats,
    required this.total,
    required this.places,
    required this.achats,
    required this.retire,
    required this.enCours,
    required this.disponible,
    required this.minimum,
    required this.retraits,
  });

  factory Revenus.fromJson(Map<String, dynamic> json) {
    final gagne = (json['earned'] as Map<String, dynamic>?) ?? const {};
    return Revenus(
      /*
       * Par origine, et c'est le point de cet écran.
       *
       * « 1 200 000 » sans dire d'où il vient ne permet pas de décider quoi
       * faire de plus. Un professeur qui voit que ses directs rapportent
       * trois fois ses vidéos en programme un quatrième ; celui qui ne voit
       * qu'un total ne change rien.
       */
      direct: _entier(gagne['live']),
      videos: _entier(gagne['videos']),
      contrats: _entier(gagne['contracts']),
      total: _entier(gagne['total']),
      places: _entier(json['seats']),
      achats: _entier(json['purchases']),
      retire: _entier(json['paidOut']),
      enCours: _entier(json['pending']),
      disponible: _entier(json['available']),
      // Le minimum vient du serveur et n'est pas retapé : l'écran écrit
      // « minimum N GNF » à partir de ce chiffre, donc la phrase suit le jour
      // où il change. Une règle affichée qui ne vaut plus fait réessayer.
      minimum: _entier(json['minimum']),
      retraits: [
        for (final brut in (json['payouts'] as List<dynamic>? ?? const []))
          if (brut is Map<String, dynamic>) Retrait.fromJson(brut),
      ],
    );
  }

  /// Les trois origines, et leur somme.
  final int direct;
  final int videos;
  final int contrats;
  final int total;

  /// Les places vendues en direct, et les achats de cours vidéo.
  final int places;
  final int achats;

  final int retire;
  final int enCours;

  /// Ce qu'il peut demander maintenant. Jamais négatif — le serveur le borne.
  final int disponible;

  /// Le montant minimal d'une demande, décidé par le serveur.
  final int minimum;

  final List<Retrait> retraits;

  /// Y a-t-il une demande en cours ?
  ///
  /// Une seule est permise à la fois, et c'est un index partiel en base qui
  /// le tient. L'écran le lit pour désactiver le bouton plutôt que de laisser
  /// quelqu'un appuyer et recevoir un refus.
  bool get uneDemandeEnCours =>
      retraits.any((r) => r.statut == 'PENDING' || r.statut == 'APPROVED');
}

/// Une demande de retrait.
class Retrait {
  const Retrait({
    required this.id,
    required this.montant,
    required this.methode,
    required this.statut,
    this.note,
    this.demandeLe,
    this.regleLe,
  });

  factory Retrait.fromJson(Map<String, dynamic> json) => Retrait(
    id: (json['id'] ?? '').toString(),
    montant: _entier(json['amount']),
    methode: (json['method'] ?? '').toString(),
    statut: (json['status'] ?? '').toString(),
    // La note d'un refus : « numéro introuvable », « compte non vérifié ».
    // Sans elle, un refus est un mur — et le professeur rappelle.
    note: (json['note'] as String?)?.trim().isEmpty ?? true
        ? null
        : json['note'] as String,
    demandeLe: DateTime.tryParse((json['requestedAt'] ?? '').toString()),
    regleLe: DateTime.tryParse((json['settledAt'] ?? '').toString()),
  );

  final String id;
  final int montant;
  final String methode;
  final String statut;
  final String? note;
  final DateTime? demandeLe;
  final DateTime? regleLe;
}

/// Un entier, quelle que soit la forme reçue.
///
/// `num` et non `int` : un montant passé par JSON peut arriver en `double`
/// — `50000.0` — et un `as int` lèverait sur un chiffre parfaitement valable.
int _entier(Object? brut) => brut is num ? brut.round() : 0;
