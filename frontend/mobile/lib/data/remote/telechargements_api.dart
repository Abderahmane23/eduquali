import 'package:dio/dio.dart';

import '../../domain/usecases/telechargement.dart';

/// Garder un cours sur l'appareil (A7).
///
/// --- Pourquoi le serveur tranche, et pas ce fichier ---------------------
///
/// Un drapeau posé dans l'APK se change. L'APK circule de main en main par
/// Bluetooth, la clé publique voyage dedans, et le téléchargement est
/// précisément ce qui se revend : un cours gardé sur l'appareil se recopie.
///
/// Ce module demande donc, il ne décide pas.
class TelechargementsApi {
  TelechargementsApi(this._dio);

  final Dio _dio;

  bool get isConfigured => _dio.options.baseUrl.isNotEmpty;

  /// Ce compte a-t-il le droit de garder un cours ?
  ///
  /// Un refus n'est pas une erreur : c'est le cas le plus fréquent, la
  /// plupart des élèves ne passant par aucune école. Il revient donc en
  /// valeur, avec sa raison, et non en exception.
  Future<DroitDeTelecharger> droit() async {
    if (!isConfigured) {
      return const DroitDeTelecharger(autorise: false);
    }
    try {
      final reponse = await _dio.get<Map<String, dynamic>>(
        '/account/telechargement',
      );
      final corps = reponse.data ?? const {};
      final fin = corps['finitLe'];
      return DroitDeTelecharger(
        autorise: corps['autorise'] == true,
        refus: DroitDeTelecharger.refusDepuisLeCode(corps['refus'] as String?),
        finitLe: fin is String ? DateTime.tryParse(fin) : null,
      );
    } on DioException {
      // Hors ligne, on ne promet rien : le bouton reste fermé, et c'est le
      // bon sens de l'erreur — ouvrir une porte payante sur une panne de
      // réseau est le défaut qu'on ne verrait jamais.
      return const DroitDeTelecharger(autorise: false);
    }
  }

  /// Demande la préparation du fichier, et rend son adresse si elle est prête.
  ///
  /// Cloudflare fabrique le MP4 à la demande : le premier appel la déclenche,
  /// les suivants rendent l'avancement. **Ce n'est pas un échec**, et l'écran
  /// ne doit pas le dire comme tel.
  Future<FichierAPreparer> preparer(String itemId) async {
    if (!isConfigured) {
      throw const TelechargementImpossible(
        'Le serveur n’est pas relié à cette application.',
      );
    }
    try {
      final reponse = await _dio.post<Map<String, dynamic>>(
        '/videos/$itemId/telechargement',
      );
      final corps = reponse.data ?? const {};
      return FichierAPreparer(
        pret: corps['pret'] == true,
        url: corps['url'] as String?,
        avancement: (corps['avancement'] as num?)?.toDouble() ?? 0,
        enEchec: corps['enEchec'] == true,
      );
    } on DioException catch (erreur) {
      final corps = erreur.response?.data;
      if (corps is Map && corps['error'] is String) {
        throw TelechargementImpossible(
          corps['error'] as String,
          refus: DroitDeTelecharger.refusDepuisLeCode(corps['refus'] as String?),
        );
      }
      throw const TelechargementImpossible(
        'La préparation du fichier n’a pas pu démarrer.',
      );
    }
  }
}

class TelechargementImpossible implements Exception {
  const TelechargementImpossible(this.message, {this.refus});

  final String message;

  /// Renseigné quand c'est la porte d'A7 qui a refusé, et non une panne :
  /// l'écran en tire une phrase qui dit quoi faire.
  final RefusDeTelechargement? refus;

  @override
  String toString() => message;
}

/// L'état du MP4 chez l'hébergeur.
class FichierAPreparer {
  const FichierAPreparer({
    required this.pret,
    required this.url,
    required this.avancement,
    required this.enEchec,
  });

  final bool pret;

  /// L'adresse signée, valable douze heures. Nulle tant que ce n'est pas prêt.
  final String? url;

  /// De 0 à 100, tel que l'hébergeur le compte.
  final double avancement;

  /// La fabrication a échoué chez l'hébergeur. Se réessaie.
  final bool enEchec;
}
