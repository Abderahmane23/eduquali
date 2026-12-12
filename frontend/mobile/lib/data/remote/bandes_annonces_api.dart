import 'package:dio/dio.dart';

import '../../core/network/api_client.dart';

/// Les bandes-annonces : quinze secondes du début d'un cours.
///
/// --- Pourquoi elles passent par le serveur -------------------------------
///
/// L'extrait est un asset Cloudflare Stream à part, et son adresse de lecture
/// est **signée pour quelques minutes**. Une bande-annonce publique n'est pas
/// une adresse publique : l'adresse se demande à chaque fois, et elle expire.
///
/// `course_items` reste fermée aux non-acheteurs (migration 0010). L'extrait
/// est donc la seule chose qu'une famille peut voir d'un cours avant de
/// l'acheter — et c'est tout l'intérêt du fil.
class BandesAnnoncesApi {
  BandesAnnoncesApi(this._dio);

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

  /// L'extrait d'un cours, ou `null` s'il n'y en a pas.
  ///
  /// Le serveur rend **204 sans corps** quand le cours existe mais n'a pas
  /// d'extrait prêt — ce qui est le cas de tous les cours publiés avant que
  /// le découpage n'existe. `null` dit la même chose ici : la vignette reste
  /// une vignette, et le fil passe à la suivante.
  Future<Extrait?> lire(String courseId) async {
    if (!isConfigured) return null;
    try {
      final reponse = await _dio.get<Map<String, dynamic>>(
        '/courses/$courseId/trailer',
      );
      final corps = reponse.data;
      if (corps == null) return null;
      final url = corps['url'];
      if (url is! String || url.isEmpty) return null;
      return Extrait(
        url: url,
        secondes: corps['dureeSecondes'] is int
            ? corps['dureeSecondes'] as int
            : 15,
      );
    } on DioException catch (erreur) {
      // Ni le réseau ni un 404 ne doivent casser un fil : on passe à la
      // vignette suivante. Un fil qui s'arrête au premier extrait manquant
      // est un fil vide, et personne ne saurait pourquoi.
      if (erreur.error is BackendUnavailable) return null;
      return null;
    } catch (_) {
      return null;
    }
  }
}

/// Une bande-annonce lisible.
class Extrait {
  const Extrait({required this.url, required this.secondes});

  /// L'adresse HLS, signée et valable quelques minutes.
  final String url;

  /// Sa durée annoncée.
  final int secondes;
}
