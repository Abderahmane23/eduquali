import 'package:dio/dio.dart';

import '../../core/constants/app_constants.dart';

/// « Ce numéro a-t-il déjà un compte ? »
///
/// --- Pourquoi une route, et pas une lecture directe ----------------------
///
/// Le téléphone ne peut pas interroger `profiles` : RLS s'y oppose, et c'est
/// la seule barrière du projet puisque la clé publique voyage dans l'APK —
/// qui circule par Bluetooth et se décompile en quelques minutes. La question
/// passe donc par le serveur, qui regarde avec la clé de service et **ne rend
/// qu'un booléen**.
///
/// --- Ce que la réponse ne dit pas ---------------------------------------
///
/// Ni prénom, ni rôle, ni date. Savoir qu'un numéro est pris ne doit rien
/// apprendre sur la personne : répondre à cette question, c'est déjà
/// permettre d'énumérer les comptes, et les numéros guinéens tiennent en neuf
/// chiffres dont les deux premiers sont contraints par l'opérateur.
///
/// Le serveur limite donc le débit par appelant. Un 429 n'est pas une
/// anomalie ici : c'est la protection qui parle.
class NumeroApi {
  NumeroApi(this._dio);

  final Dio _dio;

  static bool get isConfigured => AppConstants.hasBackend;

  /// `true` si le numéro est libre, `null` si l'on ne sait pas.
  ///
  /// **`null` n'est pas `false`.** Serveur absent, réseau coupé, 429, 503 :
  /// on ne sait pas, et l'écran doit laisser passer. Rendre `false` par
  /// prudence arrêterait l'inscription de quelqu'un qui n'a pas de compte,
  /// sur une connexion guinéenne, sans rien qui l'explique — et l'unicité
  /// reste tenue par la base, qui refusera à la création.
  Future<bool?> estLibre(String saisi) async {
    if (!isConfigured) return null;

    try {
      final reponse = await _dio.get<Map<String, dynamic>>(
        '/auth/numero-libre',
        queryParameters: {'numero': saisi},
        // Le refus fait partie des réponses attendues : sans cela, Dio lève
        // sur un 429 et le `catch` ci-dessous le confondrait avec une panne
        // réseau. Le résultat serait le même — on laisse passer — mais la
        // trace dirait la mauvaise chose.
        options: Options(validateStatus: (code) => code != null && code < 500),
      );

      final corps = reponse.data;
      if (corps == null) return null;

      // Le serveur rend `{valide: false, libre: null}` pour un numéro
      // incomplet. Ce n'est pas « pris », c'est « pas encore la question ».
      final libre = corps['libre'];
      return libre is bool ? libre : null;
    } on DioException {
      return null;
    }
  }
}
