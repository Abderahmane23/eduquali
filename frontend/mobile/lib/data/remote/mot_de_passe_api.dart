import 'package:dio/dio.dart';

/// Le mot de passe : le retrouver avec un code, et le changer.
///
/// --- Ce que ce fichier remplace ----------------------------------------
///
/// « Mot de passe oublié » cherchait le numéro dans la base **du téléphone**
/// et ouvrait la session du compte trouvé — sans code, sans courriel, sans
/// rien. Taper le numéro de quelqu'un suffisait à entrer dans son compte sur
/// cet appareil : celui d'un frère, d'un parent, de quiconque s'y est
/// connecté un jour. C'est la fonction retirée le 02/10 (`signInWithPhone`),
/// revenue par une autre porte.
///
/// La preuve est désormais celle du site : un code à six chiffres envoyé à
/// l'adresse du compte, quinze minutes, cinq essais, un seul usage. Le
/// téléphone ne décide plus de rien.
class MotDePasseApi {
  MotDePasseApi(this._dio);

  final Dio _dio;

  bool get isConfigured => _dio.options.baseUrl.isNotEmpty;

  /// Demande un code pour le compte de ce numéro.
  ///
  /// Le mot de passe actuel n'est pas touché : tant que le code n'a pas
  /// servi, on entre toujours avec celui qu'on connaît.
  Future<CodeDemande> oublie(String numero) async {
    _exigeUnServeur();
    try {
      final reponse = await _dio.post<Map<String, dynamic>>(
        '/auth/mot-de-passe/oublie',
        data: {'phone': numero.trim()},
      );
      return CodeDemande.depuis(reponse.data?['etat'] as String?);
    } on DioException catch (erreur) {
      throw MotDePasseRefuse(_raison(erreur));
    }
  }

  /// Le code reçu, et le nouveau mot de passe.
  ///
  /// Un code faux, expiré, déjà servi ou un numéro sans compte rendent tous
  /// la même erreur : sans cela, cette route dirait quels numéros ont un
  /// compte.
  Future<void> reinitialiser({
    required String numero,
    required String code,
    required String nouveau,
  }) async {
    _exigeUnServeur();
    try {
      await _dio.post<Map<String, dynamic>>(
        '/auth/mot-de-passe/reinitialiser',
        data: {
          'phone': numero.trim(),
          'code': code.trim(),
          'motDePasse': nouveau,
        },
      );
    } on DioException catch (erreur) {
      throw MotDePasseRefuse(_raison(erreur));
    }
  }

  /// Changer son mot de passe, connecté.
  ///
  /// L'actuel est redemandé : la session prouve qu'un téléphone est
  /// connecté, pas que la personne qui le tient est la titulaire.
  Future<void> changer({
    required String actuel,
    required String nouveau,
  }) async {
    _exigeUnServeur();
    try {
      await _dio.post<Map<String, dynamic>>(
        '/auth/mot-de-passe/changer',
        data: {'actuel': actuel, 'nouveau': nouveau},
      );
    } on DioException catch (erreur) {
      throw MotDePasseRefuse(_raison(erreur));
    }
  }

  void _exigeUnServeur() {
    if (!isConfigured) {
      throw const MotDePasseRefuse(
        'Le serveur n’est pas relié à cette application.',
      );
    }
  }

  static String _raison(DioException erreur) {
    final corps = erreur.response?.data;
    if (corps is Map && corps['error'] is String) {
      return corps['error'] as String;
    }
    return switch (erreur.type) {
      DioExceptionType.connectionTimeout ||
      DioExceptionType.receiveTimeout ||
      DioExceptionType.sendTimeout =>
        'Le serveur met trop de temps à répondre.',
      // Le mot de passe se décide sur le serveur : sans réseau il n'y a rien
      // à tenter, et il vaut mieux le dire que laisser réessayer.
      DioExceptionType.connectionError =>
        'Pas de connexion. Le mot de passe se change avec du réseau.',
      _ => 'La demande n’a pas abouti. Réessayez dans un instant.',
    };
  }
}

class MotDePasseRefuse implements Exception {
  const MotDePasseRefuse(this.message);
  final String message;
  @override
  String toString() => message;
}

/// Ce que le serveur a fait de la demande de code.
enum CodeDemande {
  /// Le code est parti vers l'adresse du compte.
  envoye,

  /// Le compte n'a pas d'adresse : rien ne peut lui être envoyé.
  aucunCourriel,

  /// Le serveur n'envoie pas encore de courriels.
  nonConfigure,

  /// L'envoi a échoué. Le mot de passe n'a pas changé.
  envoiEchoue;

  /// Tout état inconnu se lit « l'envoi a échoué » : c'est le seul qui ne
  /// promet rien, et annoncer un code qui n'est pas parti fait attendre
  /// devant une boîte vide.
  static CodeDemande depuis(String? etat) => switch (etat) {
    'envoye' => CodeDemande.envoye,
    'aucun-courriel' => CodeDemande.aucunCourriel,
    'non-configure' => CodeDemande.nonConfigure,
    _ => CodeDemande.envoiEchoue,
  };

  /// Ce que l'écran en dit. Les phrases du site, mot pour mot : c'est le même
  /// compte et le même courriel.
  String get phrase => switch (this) {
    CodeDemande.envoye =>
      'Un code vient de partir vers l’adresse de votre compte. Recopiez-le '
          'ci-dessous avec votre nouveau mot de passe. Jusque-là, votre mot de '
          'passe actuel fonctionne toujours.',
    CodeDemande.aucunCourriel =>
      'Ce compte n’a pas d’adresse courriel enregistrée, donc rien ne peut '
          'y être envoyé. Écrivez-nous depuis la page Contact avec votre numéro.',
    CodeDemande.nonConfigure =>
      'L’envoi de courriels n’est pas encore activé sur ce serveur. Ce '
          'n’est pas votre compte qui est en cause — écrivez-nous depuis la '
          'page Contact.',
    CodeDemande.envoiEchoue =>
      'Le code n’est pas parti. Votre mot de passe n’a pas changé — vous entrez '
          'toujours avec celui que vous connaissez. Réessayez dans un instant.',
  };
}
