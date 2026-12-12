import 'package:dio/dio.dart';

import '../../core/constants/app_constants.dart';

/// Le résultat d'un enregistrement d'appareil.
class PlaceAppareil {
  const PlaceAppareil({required this.garde, this.actifs, this.max = 3});

  /// Cet appareil-ci a-t-il gardé sa place ?
  ///
  /// `false` veut dire qu'il a été évincé : trois appareils plus récemment
  /// utilisés occupent déjà les places.
  final bool garde;

  /// Combien d'appareils sont actifs, ou `null` si le serveur n'a pas répondu.
  final int? actifs;

  final int max;

  /// Ce qu'on retient quand on ne sait pas : la place est gardée.
  ///
  /// **Le sens de ce défaut est l'inverse de celui du limiteur de débit**, et
  /// les deux sont justes. Là-bas, une panne ouvrait une porte ; ici, elle
  /// fermerait l'application à quelqu'un qui a payé. Entre laisser passer un
  /// quatrième appareil une journée et empêcher un abonné d'entrer sur une
  /// connexion guinéenne, le choix n'est pas difficile.
  static const inconnu = PlaceAppareil(garde: true);
}

/// Trois appareils par compte.
///
/// --- Pourquoi ce plafond existe -----------------------------------------
///
/// L'APK circule par Bluetooth et par Xender : c'est le mode de distribution
/// choisi, pas un accident. Un compte payé peut donc se partager entre dix
/// personnes, et c'est la seule fuite de revenu du produit qui ne demande
/// aucune compétence technique.
///
/// Trois laissent passer un usage normal — le téléphone, celui du conjoint,
/// la tablette de l'enfant — et arrêtent le partage de classe.
///
/// **Ce n'est pas une protection contre quelqu'un de déterminé** :
/// l'identifiant vient de `SecureStore.deviceId()`, donc de ce téléphone,
/// donc falsifiable par qui décompile l'APK. C'est une friction, et elle est
/// dimensionnée pour ça.
///
/// --- Ce que le serveur évince, et pourquoi ça compte --------------------
///
/// Le **moins récemment vu**, jamais le plus ancien. La différence décide si
/// la fonctionnalité est tenable : `SecureStore` efface son magasin quand le
/// trousseau Android s'abîme (`resetOnError: true`, sans quoi l'application
/// ne démarrerait plus du tout), et une réinstallation fait la même chose.
///
/// L'appareil revient donc avec un identifiant **neuf** sans que personne
/// n'ait triché. Évincer le plus ancien ferait perdre un vrai téléphone au
/// profit d'un fantôme, et trois réinstallations enfermeraient l'abonné
/// dehors de son propre compte.
class AppareilsApi {
  AppareilsApi(this._dio);

  final Dio _dio;

  static bool get isConfigured => AppConstants.hasBackend;

  /// Annonce cet appareil, et dit s'il garde sa place.
  Future<PlaceAppareil> annoncer(String deviceId) async {
    if (!isConfigured) return PlaceAppareil.inconnu;

    try {
      final reponse = await _dio.post<Map<String, dynamic>>(
        '/auth/appareil',
        data: {'deviceId': deviceId},
      );

      final corps = reponse.data;
      if (corps == null) return PlaceAppareil.inconnu;

      /*
       * `garde` absent vaut « gardé », pas « évincé ».
       *
       * Une réponse d'une version plus ancienne du serveur, ou un corps
       * tronqué, ne doit pas déconnecter quelqu'un. Le défaut par absence
       * va toujours dans le sens de laisser entrer.
       */
      final garde = corps['garde'];
      return PlaceAppareil(
        garde: garde is bool ? garde : true,
        actifs: corps['actifs'] is int ? corps['actifs'] as int : null,
        max: corps['max'] is int ? corps['max'] as int : 3,
      );
    } on DioException {
      // Réseau coupé, 500, délai dépassé : on ne sait pas, on laisse entrer.
      return PlaceAppareil.inconnu;
    }
  }
}
