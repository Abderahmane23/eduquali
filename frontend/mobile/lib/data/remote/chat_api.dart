import 'package:dio/dio.dart';

import 'devoirs_api.dart';

import '../../core/network/api_client.dart';

/// Le seul endroit où l'application parle des groupes au serveur.
///
/// --- Pourquoi les groupes ne passent pas par la synchronisation ----------
///
/// Le reste de l'application est « local d'abord » : on écrit dans SQLite et
/// la file d'envoi rattrape. Un groupe ne peut pas fonctionner ainsi, et pour
/// deux raisons :
///
///   * **l'appartenance est calculée par la base**, pas par le téléphone
///     (`est_membre_groupe`). Un client qui déciderait lui-même de ce qu'il
///     peut lire déciderait d'entrer dans un groupe d'enfants ;
///   * un message doit arriver aux **autres**. Une file qui rattrape dans une
///     heure fait répondre à une question que tout le monde a oubliée.
///
/// Les messages sont tout de même rangés en local après lecture, pour que la
/// discussion se relise hors réseau — c'est ce que fait n'importe quelle
/// messagerie, et c'est indispensable ici.
class ChatApi {
  ChatApi(this._dio);

  final Dio _dio;

  /// Les groupes de la personne. Le serveur ne rend que les siens : c'est la
  /// politique de lecture qui filtre, pas un paramètre qu'on pourrait oublier.
  Future<List<ChatGroup>> groups() async {
    final data = await _appel(
      () => _dio.get<Map<String, dynamic>>('/chat/groups'),
    );
    return [
      for (final ligne
          in (data['groups'] as List<dynamic>? ?? const [])
              .whereType<Map<String, dynamic>>())
        ChatGroup.fromJson(ligne),
    ];
  }

  /// Les messages d'un groupe.
  ///
  /// --- Deux lectures, et il faut savoir laquelle on fait ---------------
  ///
  /// [depuis] demande **le delta** : ce qui suit cette sequence, et rien
  /// d'autre. C'est la lecture repetee, celle qui tourne toutes les dix
  /// secondes — elle passe de 14,5 Ko a une vingtaine d'octets quand rien
  /// n'a bouge. L'idee vient de la file *Iris* de Messenger : une suite
  /// ordonnee, un curseur par lecteur.
  ///
  /// [before] remonte dans le **passe**, par pages : une discussion se lit
  /// par le bas, et on remonte quand on cherche quelque chose.
  ///
  /// Les deux ensemble n'ont pas de sens, et le serveur donne la priorite au
  /// delta. On ne les passe donc jamais ensemble.
  Future<List<ChatMessage>> messages(
    String groupId, {
    DateTime? before,
    int depuis = 0,
  }) async {
    final data = await _appel(
      () => _dio.get<Map<String, dynamic>>(
        '/chat/groups/$groupId/messages',
        queryParameters: {
          if (depuis > 0) 'since': depuis,
          if (before != null) 'before': before.toUtc().toIso8601String(),
        },
      ),
    );
    return [
      for (final ligne
          in (data['messages'] as List<dynamic>? ?? const [])
              .whereType<Map<String, dynamic>>())
        ChatMessage.fromJson(ligne),
    ];
  }

  /// Pose le curseur de lecture d'un groupe.
  ///
  /// =========================================================================
  /// Pourquoi cette methode a du etre ecrite apres coup
  /// =========================================================================
  ///
  /// Le curseur, la route et la pastille existaient depuis le 30/10. **Rien
  /// ne les appelait.**
  ///
  /// Le resultat n'aurait pas ressemble a une panne : les pastilles
  /// s'affichent, les comptes sont justes, et ils **ne redescendent jamais**.
  /// On ouvre un groupe, on lit tout, on sort, la pastille dit encore sept.
  /// Au bout de trois jours elle dit soixante, et on cesse de la regarder.
  ///
  /// C'est exactement le defaut que la migration `0061` dit vouloir eviter —
  /// « une pastille qui revient sans raison apprend a l'ignorer » — et il
  /// serait arrive par l'absence d'un appel, pas par une faute dans le
  /// mecanisme.
  ///
  /// --- Pourquoi on ne leve pas quand ca echoue ------------------------
  ///
  /// Marquer comme lu est un confort, pas une information. Si l'appel echoue,
  /// la pastille reste un peu trop longtemps ; si on levait, la lecture d'une
  /// discussion afficherait une erreur alors que les messages sont la et
  /// lisibles. On avale donc, et le prochain passage reposera le curseur —
  /// qui ne recule jamais, donc reessayer est sans danger.
  Future<void> marquerLu(String groupId, int seq) async {
    if (_dio.options.baseUrl.isEmpty || seq <= 0) return;
    try {
      await _dio.post<Map<String, dynamic>>(
        '/chat/groups/$groupId/lu',
        data: {'seq': seq},
      );
    } on DioException {
      // Volontairement muet : voir l'en-tete.
    }
  }

  /// Envoie un message. L'auteur vient du jeton, jamais d'ici.
  ///
  /// [exerciceId] joint un exercice. L'identifiant seul : recopier l'enonce
  /// dans le message en ferait deux versions, dont une se figerait le jour ou
  /// le professeur le corrige.
  ///
  /// Le serveur verifie que l'exercice est bien **le sien** : la politique de
  /// lecture l'ouvre a tous ses eleves, a dessein, donc sans ce controle un
  /// eleve pourrait coller dans le groupe un exercice qu'il n'a pas ecrit.
  /// [clientId] rend l'envoi **idempotent**.
  ///
  /// Sur un reseau guineen, un delai depasse est le cas courant : la reponse
  /// se perd, le telephone croit l'envoi echoue, et la personne appuie encore.
  /// Sans identifiant, le serveur voit deux requetes et ecrit deux lignes —
  /// quinze familles lisent la consigne en double.
  ///
  /// Avec, l'index unique de la migration 0049 fait que le serveur rend la
  /// ligne deja ecrite. Un reessai est alors indiscernable d'une reussite,
  /// ce qui est exactement ce qu'on veut : un reessai n'est pas une faute.
  Future<({String id, DateTime sentAt})> send(
    String groupId,
    String body, {
    String? exerciceId,
    String? clientId,
  }) async {
    final data = await _appel(
      () => _dio.post<Map<String, dynamic>>(
        '/chat/groups/$groupId/messages',
        data: {
          'body': body,
          'assignmentId': ?exerciceId,
          'clientId': ?clientId,
        },
      ),
    );
    return (
      id: (data['id'] ?? '').toString(),
      sentAt:
          DateTime.tryParse((data['sentAt'] ?? '').toString()) ??
          DateTime.now(),
    );
  }

  Future<T> _appel<T>(Future<Response<T>> Function() requete) async {
    try {
      final reponse = await requete();
      final corps = reponse.data;
      if (corps == null) {
        throw const ChatApiException('Le serveur a répondu sans contenu.');
      }
      return corps;
    } on DioException catch (erreur) {
      if (erreur.error is BackendUnavailable) {
        throw const ChatApiException(
          'Les groupes ont besoin du serveur, qui n’est pas encore en ligne.',
          offline: true,
        );
      }
      throw ChatApiException(_describe(erreur), offline: _estHorsLigne(erreur));
    }
  }

  bool _estHorsLigne(DioException erreur) =>
      erreur.type == DioExceptionType.connectionError ||
      erreur.type == DioExceptionType.connectionTimeout ||
      erreur.type == DioExceptionType.receiveTimeout;

  String _describe(DioException erreur) {
    final corps = erreur.response?.data;
    if (corps is Map && corps['error'] is String) {
      return corps['error'] as String;
    }
    return switch (erreur.type) {
      DioExceptionType.connectionTimeout ||
      DioExceptionType.sendTimeout ||
      DioExceptionType.receiveTimeout => 'Délai dépassé. Réessayez.',
      DioExceptionType.connectionError =>
        'Serveur injoignable. Vérifiez votre connexion.',
      _ => 'Le serveur n’a pas pu traiter la demande.',
    };
  }
}

/// Un groupe, tel que la liste l'affiche.
class ChatGroup {
  const ChatGroup({
    required this.id,
    required this.kind,
    required this.sourceId,
    required this.name,
    this.parentId,
    this.unread = 0,
    this.estAdmin = false,
    this.lastBody,
    this.lastAt,
  });

  factory ChatGroup.fromJson(Map<String, dynamic> json) => ChatGroup(
    id: (json['id'] ?? '').toString(),
    kind: (json['kind'] ?? 'COURSE').toString(),
    sourceId: (json['sourceId'] ?? '').toString(),
    name: (json['name'] ?? 'Groupe').toString(),
    parentId: json['parentId']?.toString(),
    // Lecture tolerante : un serveur d'avant le 30/10 ne rend pas ce champ,
    // et un groupe sans compte doit s'afficher sans pastille — pas lever.
    unread: json['unread'] is num ? (json['unread'] as num).toInt() : 0,
    // Meme lecture tolerante : faux par defaut. Afficher un badge
    // d'administration a tort serait pire que de ne pas l'afficher — il dit
    // « vous pouvez agir ici », et on chercherait les boutons.
    estAdmin: json['estAdmin'] == true,
    lastBody: json['lastBody']?.toString(),
    lastAt: DateTime.tryParse((json['lastAt'] ?? '').toString()),
  );

  final String id;

  /// `COURSE`, `CONTRACT`, `CLASSE`, `CLASSE_ECOLE` ou `MATIERE`.
  final String kind;
  final String sourceId;
  final String name;

  /// Le groupe qui contient celui-ci. Une matiere pointe sur sa classe.
  ///
  /// Nul pour un groupe de premier niveau — un cours en direct, un contrat,
  /// ou la classe elle-meme.
  ///
  /// ⚠ Rien a voir avec l'eleve : c'est un noeud pere. Le renommage du
  /// 30/10 l'avait emporte, et l'arborescence des classes se serait
  /// reconstruite sur des identifiants de compte.
  final String? parentId;

  /// Les messages des AUTRES qu'on n'a pas encore lus.
  ///
  /// Les siens n'y sont pas : on n'a pas a lire ce qu'on vient d'ecrire, et
  /// une pastille qui apparait quand on envoie fait douter du reste.
  final int unread;

  /// Vrai quand cette personne administre le groupe.
  ///
  /// Pour une matiere : le professeur qui l'enseigne, ou le directeur de
  /// l'ecole. Pour une classe : le directeur seul. C'est `est_admin_groupe`
  /// qui le dit, et le serveur le rend avec la liste — un appel par groupe
  /// ferait sept allers-retours pour une Terminale.
  final bool estAdmin;

  final String? lastBody;
  final DateTime? lastAt;

  /// Un groupe qui en contient d'autres se replie ; une matiere non.
  bool get estUneClasse => kind == 'CLASSE_ECOLE';

  /// Ce que la liste écrit sous le nom quand rien n'a encore été dit.
  String get apercu => lastBody ?? 'Pas encore de message';
}

/// Un message dans un groupe.
/// Un exercice joint a un message.
///
/// Son contenu n'est **pas** ici : seuls le titre, la forme et le bareme, de
/// quoi dessiner la ligne. Le contenu se lira dans l'ecran de l'exercice, qui
/// le relit au serveur — une copie dans le message se figerait le jour ou le
/// professeur corrige l'enonce.
class ExerciceJoint {
  const ExerciceJoint({
    required this.id,
    required this.titre,
    required this.bareme,
    this.forme,
  });

  factory ExerciceJoint.fromJson(Map<String, dynamic> json) => ExerciceJoint(
    id: (json['id'] ?? '').toString(),
    titre: (json['title'] ?? 'Exercice').toString(),
    bareme: (json['maxScore'] as num?)?.toInt() ?? 20,
    forme: TypeDExercice.depuisLeCode(json['exerciseKind'] as String?),
  );

  final String id;
  final String titre;
  final int bareme;

  /// Nulle pour un devoir ordinaire joint par erreur : l'ecran le dessine
  /// alors comme un devoir, plutot que de ne rien dessiner.
  final TypeDExercice? forme;
}

class ChatMessage {
  const ChatMessage({
    required this.id,
    required this.groupId,
    required this.authorId,
    required this.authorName,
    required this.authorRole,
    required this.body,
    required this.sentAt,
    this.pending = false,
    this.exercice,
    this.clientId,
    this.seq = 0,
  });

  factory ChatMessage.fromJson(Map<String, dynamic> json) => ChatMessage(
    id: (json['id'] ?? '').toString(),
    groupId: (json['groupId'] ?? '').toString(),
    authorId: (json['authorId'] ?? '').toString(),
    authorName: (json['authorName'] ?? 'Quelqu’un').toString(),
    authorRole: (json['authorRole'] ?? 'PARENT').toString(),
    body: (json['body'] ?? '').toString(),
    sentAt:
        DateTime.tryParse((json['sentAt'] ?? '').toString()) ?? DateTime.now(),
    exercice: json['exercise'] is Map<String, dynamic>
        ? ExerciceJoint.fromJson(json['exercise'] as Map<String, dynamic>)
        : null,
    // L'identifiant que ce telephone avait donne, renvoye par le serveur.
    // `null` pour un message du site, qui n'en envoie pas encore.
    clientId: json['clientId'] as String?,
    seq: (json['seq'] as num?)?.toInt() ?? 0,
  );

  final String id;
  final String groupId;
  final String authorId;
  final String authorName;

  /// Le rôle du compte, pour distinguer le professeur d'un coup d'œil.
  final String authorRole;
  final String body;
  final DateTime sentAt;

  /// Posé localement, pas encore confirmé par le serveur. Le message s'affiche
  /// quand même, en attente : sans cela, écrire sur une connexion lente ne
  /// montre rien et l'on réécrit trois fois le même message.
  final bool pending;

  /// L'exercice joint, s'il y en a un.
  final ExerciceJoint? exercice;

  /// L'identifiant pose par le telephone qui a envoye ce message.
  ///
  /// C'est la cle qui permet de reconnaitre, au retour du serveur, que la
  /// ligne confirmee **est** celle qu'on avait posee en attente. L'ecran
  /// comparait les textes : deux « ok » dans la minute et l'un des deux
  /// disparaissait alors qu'il etait bien parti.
  final String? clientId;

  /// La sequence donnee par le serveur. Le maximum d'un groupe est le
  /// curseur de lecture en delta. `0` pour un message pas encore parti.
  final int seq;

  bool get fromTeacher => authorRole == 'TEACHER';

  ChatMessage withId(String nouveau, DateTime quand) => ChatMessage(
    id: nouveau,
    groupId: groupId,
    authorId: authorId,
    authorName: authorName,
    authorRole: authorRole,
    body: body,
    sentAt: quand,
    // La pièce jointe survit à la confirmation. Sans cette ligne, l'exercice
    // disparaîtrait de l'écran au moment où le serveur accepte le message —
    // un clignotement qui se lit comme un échec d'envoi.
    exercice: exercice,
    clientId: clientId,
    seq: seq,
  );
}

class ChatApiException implements Exception {
  const ChatApiException(this.message, {this.offline = false});

  final String message;

  /// Vrai quand c'est le réseau et non le serveur : l'écran propose alors de
  /// réessayer plutôt que d'expliquer un refus.
  final bool offline;

  @override
  String toString() => message;
}
