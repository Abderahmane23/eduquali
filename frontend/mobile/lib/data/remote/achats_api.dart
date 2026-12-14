import 'package:dio/dio.dart';

import '../../domain/usecases/achat.dart';

/// L'achat d'un cours vidéo (A6).
///
/// --- Pourquoi ce fichier n'existait pas ---------------------------------
///
/// Le serveur encaisse depuis le 23/10 et le site s'en sert. Le téléphone,
/// lui, portait un bouton « Acheter · 25 000 GNF » qui poussait vers le
/// lecteur — lequel répondait « vidéo indisponible », parce que le cours
/// n'était pas payé. Le geste le plus important du produit menait à un mur,
/// et rien ne le signalait : les deux boutons de la fiche visaient le même
/// écran.
class AchatsApi {
  AchatsApi(this._dio);

  final Dio _dio;

  bool get isConfigured => _dio.options.baseUrl.isNotEmpty;

  /// Demande l'achat, et lance le paiement.
  ///
  /// [payeur] est le numéro qui règle. Nul = celui du compte. On paie souvent
  /// avec le portefeuille d'un parent, d'un oncle, d'un voisin ; l'imposer
  /// ferait échouer la moitié des paiements.
  Future<DemandeDAchat> acheter({
    required String coursId,
    required Portefeuille portefeuille,
    String? payeur,
  }) async {
    _exigeUnServeur();
    try {
      final reponse = await _dio.post<Map<String, dynamic>>(
        '/purchases',
        data: {
          'courseId': coursId,
          'method': portefeuille.code,
          if (payeur != null && payeur.trim().isNotEmpty)
            'payerPhone': payeur.trim(),
        },
      );
      return DemandeDAchat.fromJson(reponse.data ?? const {});
    } on DioException catch (erreur) {
      throw AchatImpossible(raison(erreur));
    }
  }

  /// Relit l'état d'une demande.
  ///
  /// **Rien ici ne décide qu'un cours est payé** : l'état vient du serveur,
  /// qui le tient d'un webhook signé par l'opérateur.
  Future<EtatDeLaDemande> etat(String demandeId) async {
    _exigeUnServeur();
    try {
      final reponse = await _dio.get<Map<String, dynamic>>(
        '/purchases/$demandeId',
      );
      return EtatDeLaDemande.fromJson(reponse.data ?? const {});
    } on DioException catch (erreur) {
      throw AchatImpossible(raison(erreur));
    }
  }

  void _exigeUnServeur() {
    if (!isConfigured) {
      throw const AchatImpossible(
        'Le serveur n’est pas relié à cette application.',
      );
    }
  }

  /// Le message du serveur quand il y en a un : il est écrit pour être
  /// affiché, et il dit quoi faire — « ce cours n’est plus en vente »
  /// vaut mieux que « erreur 409 ».
  ///
  /// Publique : l'achat d'une formule parle au même encaisseur et doit dire
  /// ses refus avec les mêmes mots.
  static String raison(DioException erreur) {
    final corps = erreur.response?.data;
    if (corps is Map && corps['error'] is String)
      return corps['error'] as String;
    return switch (erreur.type) {
      DioExceptionType.connectionTimeout ||
      DioExceptionType.receiveTimeout ||
      DioExceptionType.sendTimeout =>
        'Le serveur met trop de temps à répondre.',
      DioExceptionType.connectionError => 'Pas de connexion au serveur.',
      _ => 'La demande n’a pas pu être enregistrée.',
    };
  }
}

class AchatImpossible implements Exception {
  const AchatImpossible(this.message);
  final String message;
  @override
  String toString() => message;
}

/// Ce que le serveur rend quand la demande est posée.
class DemandeDAchat {
  const DemandeDAchat({
    required this.id,
    required this.statut,
    required this.montant,
    required this.confirmationAttendue,
    required this.essai,
    this.erreurDePaiement,
  });

  final String id;
  final String statut;
  final int montant;

  /// Le téléphone du payeur a reçu une demande à valider.
  ///
  /// Faux quand l'opérateur n'a pas été joint : la demande est enregistrée,
  /// mais promettre une sonnerie qui ne viendra pas fait conclure que
  /// l'application est cassée.
  final bool confirmationAttendue;

  /// Un paiement de bac à sable. Il doit se voir, même quand il réussit.
  final bool essai;

  /// Ce qui a empêché le lancement, s'il y a lieu. La demande reste posée.
  final String? erreurDePaiement;

  factory DemandeDAchat.fromJson(Map<String, dynamic> json) => DemandeDAchat(
    id: json['id'] as String? ?? '',
    statut: json['status'] as String? ?? 'PENDING',
    montant: (json['amount'] as num?)?.toInt() ?? 0,
    confirmationAttendue: json['payment'] == 'awaiting_confirmation',
    essai: json['sandbox'] == true,
    erreurDePaiement: json['paymentError'] as String?,
  );
}

/// L'état d'une demande, relu.
class EtatDeLaDemande {
  const EtatDeLaDemande({
    required this.statut,
    required this.montant,
    required this.titreDuCours,
    required this.reference,
    required this.portefeuille,
    required this.paye,
  });

  final String statut;
  final int montant;
  final String? titreDuCours;

  /// La référence chez l'opérateur, ou l'identifiant de la demande à défaut.
  final String reference;

  final Portefeuille? portefeuille;
  final DateTime? paye;

  factory EtatDeLaDemande.fromJson(Map<String, dynamic> json) =>
      EtatDeLaDemande(
        statut: json['status'] as String? ?? 'PENDING',
        montant: (json['amount'] as num?)?.toInt() ?? 0,
        titreDuCours: json['courseTitle'] as String?,
        reference: json['reference'] as String? ?? json['id'] as String? ?? '',
        portefeuille: Portefeuille.depuisLeCode(json['method'] as String?),
        paye: json['paidAt'] is String
            ? DateTime.tryParse(json['paidAt'] as String)
            : null,
      );
}
