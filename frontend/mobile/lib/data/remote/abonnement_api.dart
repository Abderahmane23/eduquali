import 'package:dio/dio.dart';

import '../../domain/usecases/achat.dart';
import '../../domain/usecases/subscription_rules.dart';
import 'achats_api.dart';

/// La formule du compte : l'acheter, et lire ce que le serveur en sait.
///
/// --- Ce que ce fichier remplace ----------------------------------------
///
/// Une écriture locale. La feuille d'abonnement posait `plan` et une échéance
/// à un mois dans la base du téléphone, **sans paiement** : toucher « Illimité »
/// suffisait à ouvrir, sur cet appareil, tout ce que l'écran garde. Le serveur
/// n'en savait rien, et refusait ensuite ce que l'écran venait d'ouvrir.
///
/// L'inverse manquait aussi : une formule payée sur le site n'arrivait jamais
/// ici, puisque rien ne lisait le compte.
///
/// **Rien dans ce fichier ne décide qu'une formule est payée.** L'achat fait
/// sonner le téléphone du payeur ; c'est le webhook signé de l'opérateur qui
/// constate le paiement, et le serveur qui écrit le compte.
class AbonnementApi {
  AbonnementApi(this._dio);

  final Dio _dio;

  bool get isConfigured => _dio.options.baseUrl.isNotEmpty;

  /// Demande trente jours d'une formule, et lance le paiement.
  ///
  /// Le prix n'est pas envoyé : le serveur le lit dans ses propres règles. Un
  /// montant venu du téléphone serait une formule au prix qu'on veut.
  Future<DemandeDAchat> acheter({
    required SubscriptionPlan formule,
    required Portefeuille portefeuille,
    String? payeur,
  }) async {
    _exigeUnServeur();
    try {
      final reponse = await _dio.post<Map<String, dynamic>>(
        '/abonnement',
        data: {
          'plan': formule.code,
          'method': portefeuille.code,
          if (payeur != null && payeur.trim().isNotEmpty)
            'payerPhone': payeur.trim(),
        },
      );
      return DemandeDAchat.fromJson(reponse.data ?? const {});
    } on DioException catch (erreur) {
      throw AchatImpossible(AchatsApi.raison(erreur));
    }
  }

  /// Relit où en est une demande.
  Future<EtatDeLaFormule> etat(String demandeId) async {
    _exigeUnServeur();
    try {
      final reponse = await _dio.get<Map<String, dynamic>>(
        '/abonnement/$demandeId',
      );
      return EtatDeLaFormule.fromJson(reponse.data ?? const {});
    } on DioException catch (erreur) {
      throw AchatImpossible(AchatsApi.raison(erreur));
    }
  }

  /// Ce que le serveur sait du compte : sa formule, son essai, et s'il faut
  /// rappeler la fin de l'essai aujourd'hui.
  Future<DroitsDuCompte> droits() async {
    _exigeUnServeur();
    try {
      final reponse = await _dio.get<Map<String, dynamic>>('/entitlements');
      return DroitsDuCompte.fromJson(reponse.data ?? const {});
    } on DioException catch (erreur) {
      throw AchatImpossible(AchatsApi.raison(erreur));
    }
  }

  /// « J'ai vu le rappel » : il ne reparaît plus aujourd'hui, sur aucun des
  /// appareils du compte.
  ///
  /// Un appel qui se perd fait reparaître le rappel une fois de plus dans la
  /// journée. C'est le bon sens de l'erreur : l'inverse le ferait disparaître
  /// sans avoir été lu.
  Future<void> relanceVue() async {
    if (!isConfigured) return;
    try {
      await _dio.post<Map<String, dynamic>>('/entitlements/relance-vue');
    } on DioException {
      // Voir ci-dessus.
    }
  }

  void _exigeUnServeur() {
    if (!isConfigured) {
      throw const AchatImpossible(
        'Le serveur n’est pas relié à cette application.',
      );
    }
  }
}

/// L'état d'une demande de formule, relu.
class EtatDeLaFormule {
  const EtatDeLaFormule({
    required this.statut,
    required this.montant,
    required this.reference,
    required this.posee,
    required this.paye,
    required this.renouvelleLe,
  });

  final String statut;
  final int montant;

  /// La référence chez l'opérateur, ou l'identifiant de la demande à défaut.
  final String reference;

  /// La formule est-elle **posée sur le compte** ?
  ///
  /// C'est ce que l'écran attend, et non `PAID` : entre les deux il y a
  /// l'activation, et annoncer une formule que le compte n'a pas encore ferait
  /// rouvrir un cours qui se refuserait.
  final bool posee;

  final DateTime? paye;

  /// Jusqu'à quand la formule court.
  final DateTime? renouvelleLe;

  factory EtatDeLaFormule.fromJson(Map<String, dynamic> json) =>
      EtatDeLaFormule(
        statut: json['status'] as String? ?? 'PENDING',
        montant: (json['amount'] as num?)?.toInt() ?? 0,
        reference: json['reference'] as String? ?? json['id'] as String? ?? '',
        posee: json['active'] == true,
        paye: _date(json['paidAt']),
        renouvelleLe: _date(json['renouvelleLe']),
      );
}

/// Ce que le serveur sait du compte.
class DroitsDuCompte {
  const DroitsDuCompte({
    required this.plan,
    required this.renouvelleLe,
    required this.creeLe,
    required this.joursDEssaiRestants,
    required this.relance,
  });

  /// La formule **écrite** sur le compte, échue ou non : `FREE`, `PRO`,
  /// `MASTER`. Les règles d'affichage du téléphone font le reste, comme elles
  /// le faisaient sur la valeur locale.
  ///
  /// **Nul quand le serveur ne l'a pas dit.** Un serveur plus ancien que
  /// cette application ne rend pas `souscription` ; y lire « FREE » par
  /// défaut RETIRERAIT sa formule à quelqu'un qui l'a payée. Nul veut dire
  /// « garde ce que tu avais ».
  final String? plan;

  final DateTime? renouvelleLe;

  /// La vraie date de création du compte, ou nul si le serveur ne l'a pas.
  final DateTime? creeLe;

  final int joursDEssaiRestants;

  /// Faut-il rappeler la fin de l'essai aujourd'hui ?
  final bool relance;

  factory DroitsDuCompte.fromJson(Map<String, dynamic> json) {
    final souscription = json['souscription'];
    final compte = souscription is Map ? souscription : const {};
    final essai = json['essai'];
    final periode = essai is Map ? essai : const {};
    return DroitsDuCompte(
      plan: compte['plan'] is String ? compte['plan'] as String : null,
      renouvelleLe: _date(compte['renouvelleLe']),
      creeLe: _date(compte['creeLe']),
      joursDEssaiRestants: (periode['joursRestants'] as num?)?.toInt() ?? 0,
      relance: periode['relance'] == true,
    );
  }
}

DateTime? _date(Object? valeur) =>
    valeur is String ? DateTime.tryParse(valeur)?.toLocal() : null;
