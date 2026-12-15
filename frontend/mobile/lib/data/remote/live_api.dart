import 'package:dio/dio.dart';

import '../../core/network/api_client.dart';
import '../../domain/entities/live_models.dart';

/// Le seul endroit où l'application parle des cours en direct au serveur.
///
/// --- Pourquoi tout passe par le serveur ----------------------------------
///
/// Les autres fonctions du téléphone lisent la base locale et se synchronisent.
/// Celle-ci ne peut pas, et chaque route le justifie :
///
///   * prendre une **place** est une mise à jour conditionnelle que seul le
///     serveur peut rendre atomique — quinze téléphones réclament le même siège ;
///   * le **jeton d'entrée** est signé avec un secret qui ne quitte pas le
///     serveur ;
///   * l'adresse d'une **rediffusion** n'est signée qu'après vérification du
///     paiement ;
///   * le **temps de cours** est compté par le serveur de visioconférence. Le
///     laisser calculer au client serait laisser mentir le compteur que le
///     parent paie pour lire.
///
/// Point de sortie unique : si une route change de forme, un seul fichier bouge.
class LiveApi {
  LiveApi(this._dio);

  final Dio _dio;

  /// La grille publique. Lisible sans compte, comme sur le site.
  Future<List<LiveSessionSummary>> sessions({
    String? subjectId,
    String? levelId,
    int? days,
  }) async {
    final data = await _liste(
      '/live/sessions',
      query: {
        if (subjectId != null && subjectId.isNotEmpty) 'subjectId': subjectId,
        if (levelId != null && levelId.isNotEmpty) 'levelId': levelId,
        // Marqueur null-aware : la cle disparait quand la valeur est nulle.
        'days': ?days,
      },
    );
    return data.map(LiveSessionSummary.fromJson).toList(growable: false);
  }

  /// Les séances réservées par la famille connectée, passées comprises.
  ///
  /// Sans cette liste, une séance payée disparaît dès le lendemain : ni
  /// rediffusion, ni trace de l'achat.
  Future<List<MySession>> mySessions() async {
    final data = await _liste('/live/my-sessions');
    return data.map(MySession.fromJson).toList(growable: false);
  }

  /// S'inscrit et lance le paiement.
  ///
  /// `childId` indique **qui** suit le cours. Il décide du prénom affiché au
  /// professeur dans la salle et du nom sous lequel le temps de cours est
  /// compté : une famille à deux enfants inscrits sur la même séance a deux
  /// places distinctes, et les confondre fausserait les deux compteurs.
  Future<EnrolmentOutcome> enrol({
    required String sessionId,
    String? childId,
    String? method,
    String? payerPhone,
  }) async {
    final reponse = await _appel<Map<String, dynamic>>(
      () => _dio.post<Map<String, dynamic>>(
        '/live/enrol',
        data: {
          'sessionId': sessionId,
          if (childId != null && childId.isNotEmpty) 'childId': childId,
          if (method != null && method.isNotEmpty) 'method': method,
          if (payerPhone != null && payerPhone.isNotEmpty)
            'payerPhone': payerPhone,
        },
      ),
    );
    return EnrolmentOutcome.fromJson(reponse);
  }

  /// Le jeton d'entrée dans la salle.
  ///
  /// Émis par le serveur, qui vérifie l'inscription payée et la fenêtre horaire :
  /// LiveKit n'a pas de notion de compte et fait confiance à ce jeton. Le secret
  /// qui le signe ne quitte jamais le serveur.
  Future<RoomAccess> roomToken(String sessionId, {String? enrolmentId}) async {
    final reponse = await _appel<Map<String, dynamic>>(
      () => _dio.post<Map<String, dynamic>>(
        '/live/sessions/${Uri.encodeComponent(sessionId)}/token',
        data: {
          if (enrolmentId != null && enrolmentId.isNotEmpty)
            'enrolmentId': enrolmentId,
        },
      ),
    );
    return RoomAccess.fromJson(reponse);
  }

  /// Le professeur ouvre la salle. Rejouable : recliquer ne relance pas un
  /// second enregistrement.
  Future<RoomState> openRoom(String sessionId) async {
    final reponse = await _appel<Map<String, dynamic>>(
      () => _dio.post<Map<String, dynamic>>(
        '/live/sessions/${Uri.encodeComponent(sessionId)}/open',
        data: const {},
      ),
    );
    return RoomState.fromJson(reponse);
  }

  /// Donne ou reprend la parole à un élève (16/12).
  ///
  /// Le serveur change ses droits dans LiveKit : c'est ce qui ouvre ou ferme
  /// son micro. Un élève ne peut que rendre la sienne.
  Future<void> parole(
    String sessionId,
    String identity, {
    required bool donnee,
  }) async {
    await _appel<Map<String, dynamic>>(
      () => _dio.post<Map<String, dynamic>>(
        '/live/sessions/${Uri.encodeComponent(sessionId)}/parole',
        data: {'identity': identity, 'parole': donnee},
      ),
    );
  }

  /// Le professeur ferme la salle : l'egress s'arrête, puis tout le monde sort.
  Future<RoomState> closeRoom(String sessionId) async {
    final reponse = await _appel<Map<String, dynamic>>(
      () => _dio.post<Map<String, dynamic>>(
        '/live/sessions/${Uri.encodeComponent(sessionId)}/close',
        data: const {},
      ),
    );
    return RoomState.fromJson(reponse);
  }

  /// Les points de contrôle d'une séance.
  Future<CheckpointsView> checkpoints(String sessionId) async {
    final reponse = await _appel<Map<String, dynamic>>(
      () => _dio.get<Map<String, dynamic>>(
        '/live/sessions/${Uri.encodeComponent(sessionId)}/checkpoints',
      ),
    );
    return CheckpointsView.fromJson(reponse);
  }

  /// Un élève répond à un point de contrôle.
  Future<void> answerCheckpoint(
    String checkpointId,
    String answer, {
    String? enrolmentId,
  }) async {
    await _appel<Map<String, dynamic>>(
      () => _dio.post<Map<String, dynamic>>(
        '/live/checkpoints/${Uri.encodeComponent(checkpointId)}/answer',
        data: {
          'answer': answer,
          if (enrolmentId != null && enrolmentId.isNotEmpty)
            'enrolmentId': enrolmentId,
        },
      ),
    );
  }

  /// L'état de la rediffusion d'une séance, et son flux signé si elle est prête.
  Future<SessionReplay> replay(String sessionId) async {
    final reponse = await _appel<Map<String, dynamic>>(
      () => _dio.get<Map<String, dynamic>>(
        '/live/sessions/${Uri.encodeComponent(sessionId)}/replay',
      ),
    );
    return SessionReplay.fromJson(reponse);
  }

  /// Les seances passees de l'eleve, et ou en est leur rediffusion (B3).
  ///
  /// Les trois etats sont rendus, pas seulement les rediffusions pretes : une
  /// liste vide juste apres le cours — c'est-a-dire au moment ou on la
  /// consulte — ferait conclure qu'il n'y en a pas.
  Future<List<SeanceARattraper>> rattrapage() async {
    final reponse = await _appel<Map<String, dynamic>>(
      () => _dio.get<Map<String, dynamic>>('/live/rattrapage'),
    );
    final liste = reponse['sessions'] as List<dynamic>? ?? const [];
    return [
      for (final brut in liste)
        if (brut is Map<String, dynamic>) SeanceARattraper.fromJson(brut),
    ];
  }

  /// L'apercu public d'un cours en direct : ses quinze premieres minutes.
  ///
  /// --- Pourquoi deux appels ---------------------------------------------
  ///
  /// Le premier demande au serveur **quelle** seance a un enregistrement
  /// pret — ce n'est pas celle qu'on s'apprete a reserver, qui n'a pas eu
  /// lieu. Le second demande l'extrait de cette seance, que le serveur
  /// decoupe a la premiere demande et dont il constate l'etat ensuite.
  ///
  /// Nul quand il n'y a rien a montrer : un cours qui vient d'etre publie n'a
  /// aucune seance enregistree, et c'est le cas normal. L'ecran n'affiche
  /// alors pas de bouton, plutot qu'un bouton qui ne mene nulle part.
  ///
  /// N'echoue jamais : un apercu manquant n'est pas une raison de casser la
  /// grille des directs.
  Future<ApercuDuDirect?> apercuDuCours(String courseId) async {
    final quelle = await _peutEchouer(
      () => _dio.get<Map<String, dynamic>>(
        '/live/courses/${Uri.encodeComponent(courseId)}/preview',
      ),
    );
    final sessionId = quelle?['sessionId'];
    if (sessionId is! String || sessionId.isEmpty) return null;

    final extrait = await _peutEchouer(
      () => _dio.get<Map<String, dynamic>>(
        '/live/sessions/${Uri.encodeComponent(sessionId)}/preview',
      ),
    );
    final url = extrait?['url'];
    if (url is! String || url.isEmpty) return null;

    return ApercuDuDirect(
      sessionId: sessionId,
      url: url,
      secondes: extrait?['dureeSecondes'] is int
          ? extrait!['dureeSecondes'] as int
          : 15 * 60,
    );
  }

  /// Comme [_appel], mais rend `null` au lieu de lever.
  ///
  /// Pour les lectures dont l'absence est un cas normal : un apercu qui
  /// n'existe pas encore, un extrait en cours de decoupage. Le serveur rend
  /// alors 204, sans corps.
  Future<Map<String, dynamic>?> _peutEchouer(
    Future<Response<Map<String, dynamic>>> Function() envoi,
  ) async {
    try {
      final reponse = await envoi();
      return reponse.data;
    } catch (_) {
      return null;
    }
  }

  /// La preuve de presence d'une seance.
  ///
  /// Reservee a la famille qui detient la place et au professeur du cours :
  /// « les minutes de presence d'un eleve ne s'affichent qu'a son parent et
  /// a son professeur ». Le serveur rend 404 a tout autre compte, et le meme
  /// 404 qu'a une seance inexistante — dire « vous n'avez pas de place sur
  /// cette seance » confirmerait qu'elle existe et qui la suit.
  Future<PresenceProof> presenceProof(String sessionId) async {
    final reponse = await _appel<Map<String, dynamic>>(
      () => _dio.get<Map<String, dynamic>>(
        '/live/sessions/${Uri.encodeComponent(sessionId)}/presence',
      ),
    );
    return PresenceProof.fromJson(reponse);
  }

  /// Qui, parmi les siens, suit un cours en ce moment.
  Future<List<LivePresence>> presence() async {
    final data = await _liste('/live/presence');
    return data.map(LivePresence.fromJson).toList(growable: false);
  }

  /// Le temps de cours cumulé, par défaut depuis lundi.
  Future<StudySummary> studyMinutes({DateTime? since}) async {
    final reponse = await _appel<Map<String, dynamic>>(
      () => _dio.get<Map<String, dynamic>>(
        '/live/study-minutes',
        queryParameters: {
          if (since != null) 'since': since.toUtc().toIso8601String(),
        },
      ),
    );
    return StudySummary.fromJson(reponse);
  }

  // --- Plomberie ----------------------------------------------------------

  Future<List<Map<String, dynamic>>> _liste(
    String chemin, {
    Map<String, Object?> query = const {},
  }) async {
    final reponse = await _appel<List<dynamic>>(
      () => _dio.get<List<dynamic>>(chemin, queryParameters: query),
    );
    return reponse.whereType<Map<String, dynamic>>().toList(growable: false);
  }

  /// Exécute un appel et traduit l'échec en message lisible.
  ///
  // --- Cote professeur ------------------------------------------------------

  /// Mes seances : celle en cours, et les suivantes.
  Future<List<TeacherSession>> teacherSessions() async {
    final corps = await _appel(
      () => _dio.get<Map<String, dynamic>>('/live/teacher/sessions'),
    );
    return [
      for (final ligne
          in (corps['sessions'] as List<dynamic>? ?? const [])
              .whereType<Map<String, dynamic>>())
        TeacherSession.fromJson(ligne),
    ];
  }

  /// Qui est attendu, et qui est entre.
  Future<Roster> roster(String sessionId) async {
    final corps = await _appel(
      () => _dio.get<Map<String, dynamic>>(
        '/live/sessions/${Uri.encodeComponent(sessionId)}/roster',
      ),
    );
    return Roster.fromJson(corps);
  }

  /// Prevenir une place, ou toutes.
  ///
  /// Rend le nombre de comptes prevenus — pas de places : deux enfants d'une
  /// meme famille ne font qu'une notification.
  Future<int> notifySession(
    String sessionId, {
    List<String>? enrolmentIds,
    bool all = false,
  }) async {
    final corps = await _appel(
      () => _dio.post<Map<String, dynamic>>(
        '/live/sessions/${Uri.encodeComponent(sessionId)}/notify',
        data: {
          if (all) 'all': true,
          if (!all && enrolmentIds != null) 'enrolmentIds': enrolmentIds,
        },
      ),
    );
    return (corps['notified'] as num?)?.toInt() ?? 0;
  }

  /// Les créneaux proposables, tels que le serveur les connaît.
  ///
  /// Jamais une liste écrite dans l'écran : un créneau inventé produirait des
  /// séances à une heure qui n'existe pas, et le générateur les ignorerait en
  /// silence — le professeur verrait un cours sans aucune séance.
  Future<List<LiveSlot>> slots() async {
    final corps = await _appel(
      () => _dio.get<Map<String, dynamic>>('/live/slots'),
    );
    return [
      for (final ligne
          in (corps['slots'] as List<dynamic>? ?? const [])
              .whereType<Map<String, dynamic>>())
        LiveSlot.fromJson(ligne),
    ];
  }

  /// Publie un cours en direct, et rend le nombre de séances créées.
  ///
  /// Les séances arrivent tout de suite : le cron de 2 h du matin les aurait
  /// créées de toute façon, mais un professeur qui publie et ne voit rien
  /// croirait que la publication a échoué.
  Future<CreatedCourse> createCourse({
    required String subjectId,
    required String levelId,
    required int price,
    required List<String> slotIds,
    String? title,
    String? description,
    int seats = 15,
    bool publish = true,

    /// Un quiz publié à attacher, ou nul. Le serveur vérifie qu'il est bien
    /// le sien et publié — un brouillon attaché serait annoncé aux familles
    /// qui réservent, et refusé au moment de le passer.
    String? quizId,
  }) async {
    final corps = await _appel(
      () => _dio.post<Map<String, dynamic>>(
        '/live/courses',
        data: {
          'subjectId': subjectId,
          'levelId': levelId,
          'price': price,
          'seats': seats,
          'slotIds': slotIds,
          'publish': publish,
          if (title != null && title.trim().isNotEmpty) 'title': title.trim(),
          if (description != null && description.trim().isNotEmpty)
            'description': description.trim(),
          'quizId': ?quizId,
        },
      ),
    );
    return CreatedCourse.fromJson(corps);
  }

  /// Attache ou détache le quiz d'un cours en direct.
  ///
  /// Un cours existe souvent avant son quiz : on publie le cours du mardi,
  /// puis on écrit le quiz le lendemain. Sans ce chemin, il faudrait recréer
  /// le cours — donc perdre ses séances et les places réservées.
  ///
  /// `null` détache.
  Future<void> attacherQuiz(String coursId, String? quizId) async {
    await _appel(
      () => _dio.post<Map<String, dynamic>>(
        '/live/courses/${Uri.encodeComponent(coursId)}/quiz',
        data: {'quizId': quizId},
      ),
    );
  }

  /// Mes cours déjà publiés, pour ne pas republier le même.
  Future<List<MyCourse>> myCourses() async {
    final corps = await _appel(
      () => _dio.get<Map<String, dynamic>>('/live/courses/mine'),
    );
    return [
      for (final ligne
          in (corps['courses'] as List<dynamic>? ?? const [])
              .whereType<Map<String, dynamic>>())
        MyCourse.fromJson(ligne),
    ];
  }

  /* =====================================================================
   * A4 — les ressources d'une seance
   * =====================================================================
   *
   * « Rattacher plusieurs ressources a une seance, avec ordre. »
   *
   * Deux methodes, et une seule ecriture : le serveur prend la liste
   * entiere. Trois appels — ajouter, retirer, reordonner — seraient trois
   * occasions de laisser la liste dans un etat que personne n'a voulu.
   */

  /// Les ressources posees sur une seance, dans l'ordre voulu.
  ///
  /// Lisible par le professeur et par les inscrits : ce qui est pose sur une
  /// seance appartient a ceux qui l'ont payee.
  Future<List<RessourceDeSeance>> ressourcesDeLaSeance(String seanceId) async {
    final corps = await _appel(
      () => _dio.get<Map<String, dynamic>>(
        '/live/sessions/${Uri.encodeComponent(seanceId)}/ressources',
      ),
    );
    return [
      for (final ligne
          in (corps['resources'] as List<dynamic>? ?? const [])
              .whereType<Map<String, dynamic>>())
        RessourceDeSeance.fromJson(ligne),
    ];
  }

  /// Pose la liste des ressources d'une seance, dans cet ordre.
  ///
  /// L'ordre est celui de la liste : c'est le professeur qui decide de la
  /// suite — l'enonce avant le corrige, et non l'ordre de depot.
  ///
  /// Une liste vide detache tout, et c'est voulu : il n'y a pas d'autre geste
  /// pour cela.
  Future<void> poserLesRessources(
    String seanceId,
    List<String> itemIds,
  ) async {
    await _appel(
      () => _dio.put<Map<String, dynamic>>(
        '/live/sessions/${Uri.encodeComponent(seanceId)}/ressources',
        data: {'itemIds': itemIds},
      ),
    );
  }

  /// Le repertoire : les familles que je connais deja.
  Future<List<TeacherContact>> teacherContacts() async {
    final corps = await _appel(
      () => _dio.get<Map<String, dynamic>>('/live/teacher/contacts'),
    );
    return [
      for (final ligne
          in (corps['contacts'] as List<dynamic>? ?? const [])
              .whereType<Map<String, dynamic>>())
        TeacherContact.fromJson(ligne),
    ];
  }

  /// Les messages du serveur sont déjà écrits pour l'usager (« Votre place
  /// n'est pas encore payée », « La salle ouvre quinze minutes avant le
  /// début ») : on les relaie tels quels plutôt que de les remplacer par une
  /// phrase générique, qui obligerait la personne à deviner.
  Future<T> _appel<T>(Future<Response<T>> Function() requete) async {
    try {
      final reponse = await requete();
      final corps = reponse.data;
      if (corps == null) {
        throw const LiveApiException('Le serveur a répondu sans contenu.');
      }
      return corps;
    } on DioException catch (erreur) {
      if (erreur.error is BackendUnavailable) {
        throw const LiveApiException(
          'Les cours en direct ont besoin du serveur, qui n’est pas encore en '
          'ligne.',
          offline: true,
        );
      }
      throw LiveApiException(_describe(erreur), offline: _estHorsLigne(erreur));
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

class LiveApiException implements Exception {
  const LiveApiException(this.message, {this.offline = false});

  final String message;

  /// Vrai quand c'est le réseau et non le serveur. L'écran propose alors de
  /// réessayer plutôt que d'expliquer un refus.
  final bool offline;

  @override
  String toString() => message;
}

/// Une séance vue par son professeur.
class TeacherSession {
  const TeacherSession({
    required this.id,
    required this.startsAt,
    required this.durationMinutes,
    required this.status,
    required this.seatsTaken,
    required this.seats,
    this.title,
    this.subject,
  });

  factory TeacherSession.fromJson(Map<String, dynamic> json) => TeacherSession(
    id: (json['id'] ?? '').toString(),
    startsAt:
        DateTime.tryParse((json['startsAt'] ?? '').toString()) ??
        DateTime.now(),
    durationMinutes: (json['durationMinutes'] as num?)?.toInt() ?? 90,
    status: (json['status'] ?? 'PLANNED').toString(),
    seatsTaken: (json['seatsTaken'] as num?)?.toInt() ?? 0,
    seats: (json['seats'] as num?)?.toInt() ?? 0,
    title: json['title']?.toString(),
    subject: json['subject']?.toString(),
  );

  final String id;
  final DateTime startsAt;
  final int durationMinutes;
  final String status;
  final int seatsTaken;
  final int seats;
  final String? title;
  final String? subject;

  DateTime get endsAt => startsAt.add(Duration(minutes: durationMinutes));

  String get label => title ?? subject ?? 'Cours en direct';

  /// La même fenêtre que celle du serveur : quinze minutes avant, trente après.
  /// Recopiée ici pour ne pas proposer un bouton qui échouerait.
  bool canOpenAt(DateTime maintenant) =>
      maintenant.isAfter(startsAt.subtract(const Duration(minutes: 15))) &&
      maintenant.isBefore(endsAt.add(const Duration(minutes: 30)));
}

/// Un élève attendu, et s'il est entré.
class RosterEntry {
  const RosterEntry({
    required this.enrolmentId,
    required this.name,
    required this.present,
    required this.minutes,
  });

  factory RosterEntry.fromJson(Map<String, dynamic> json) => RosterEntry(
    enrolmentId: (json['enrolmentId'] ?? '').toString(),
    name: (json['name'] ?? 'Élève').toString(),
    present: json['present'] == true,
    minutes: (json['minutes'] as num?)?.toInt() ?? 0,
  );

  final String enrolmentId;
  final String name;
  final bool present;
  final int minutes;
}

/// La classe d'une séance : combien sont attendus, combien sont là.
class Roster {
  const Roster({
    required this.expected,
    required this.present,
    required this.entries,
  });

  factory Roster.fromJson(Map<String, dynamic> json) => Roster(
    expected: (json['expected'] as num?)?.toInt() ?? 0,
    present: (json['present'] as num?)?.toInt() ?? 0,
    entries: [
      for (final ligne
          in (json['roster'] as List<dynamic>? ?? const [])
              .whereType<Map<String, dynamic>>())
        RosterEntry.fromJson(ligne),
    ],
  );

  final int expected;
  final int present;
  final List<RosterEntry> entries;

  /// Ceux qu'il reste à faire venir — la seule liste sur laquelle on agit.
  List<RosterEntry> get absents => [
    for (final e in entries)
      if (!e.present) e,
  ];
}

/// Une famille du répertoire, et d'où le professeur la connaît.
class TeacherContact {
  const TeacherContact({
    required this.studentId,
    required this.name,
    required this.sources,
  });

  factory TeacherContact.fromJson(Map<String, dynamic> json) => TeacherContact(
    studentId: (json['studentId'] ?? '').toString(),
    name: (json['name'] ?? 'Famille').toString(),
    sources: [
      for (final s in (json['sources'] as List<dynamic>? ?? const []))
        s.toString(),
    ],
  );

  final String studentId;
  final String name;

  /// `SESSION` : a suivi une de mes séances. `CONTRACT` : sous contrat.
  final List<String> sources;

  String get origin => sources.contains('CONTRACT')
      ? 'Sous contrat avec vous'
      : 'A suivi vos séances';
}

/// Un créneau de la liste fermée du serveur.
class LiveSlot {
  const LiveSlot({
    required this.id,
    required this.label,
    required this.days,
    required this.start,
    required this.end,
  });

  factory LiveSlot.fromJson(Map<String, dynamic> json) => LiveSlot(
    id: (json['id'] ?? '').toString(),
    label: (json['label'] ?? '').toString(),
    days: [
      for (final j in (json['days'] as List<dynamic>? ?? const []))
        j.toString(),
    ],
    start: (json['start'] ?? '').toString(),
    end: (json['end'] ?? '').toString(),
  );

  final String id;

  /// « 18 h – 19 h 30 », tel que le serveur le libelle.
  final String label;

  /// Les jours où ce créneau existe : `MON`, `SAT`…
  final List<String> days;
  final String start;
  final String end;

  /// Les sept jours, dans l'ordre de la semaine, avec leur nom court.
  ///
  /// --- Pourquoi ici et non dans l'ecran ---------------------------------
  ///
  /// Deux endroits en ont besoin : `resume`, juste en dessous, et le
  /// selecteur « Quand » depuis le 25/10. Recopier la liste dans l'ecran
  /// aurait donne deux tables de noms, et celle qui ne sert qu'a l'affichage
  /// aurait fini par differer — un « Mer » devenu « Mercredi » d'un cote.
  ///
  /// L'ordre est celui de la semaine guineenne, lundi en premier. Dart n'a
  /// pas de constante pour ca, et `DateTime.weekday` compte lundi = 1 : la
  /// liste suit cette numerotation pour qu'un index s'y lise sans calcul.
  static const List<({String code, String nom})> semaine = [
    (code: 'MON', nom: 'Lundi'),
    (code: 'TUE', nom: 'Mardi'),
    (code: 'WED', nom: 'Mercredi'),
    (code: 'THU', nom: 'Jeudi'),
    (code: 'FRI', nom: 'Vendredi'),
    (code: 'SAT', nom: 'Samedi'),
    (code: 'SUN', nom: 'Dimanche'),
  ];

  /// « Lun–Ven · 18 h – 19 h 30 » : ce qu'une case à cocher doit afficher.
  String get resume {
    const noms = {
      'MON': 'Lun',
      'TUE': 'Mar',
      'WED': 'Mer',
      'THU': 'Jeu',
      'FRI': 'Ven',
      'SAT': 'Sam',
      'SUN': 'Dim',
    };
    // Cinq jours d'affilée se lisent mieux en intervalle qu'en énumération.
    final libelles = [for (final j in days) noms[j] ?? j];
    final jours = libelles.length >= 4
        ? '${libelles.first}–${libelles.last}'
        : libelles.join(', ');
    return '$jours · $label';
  }
}

/// Ce que le serveur rend après une publication.
class CreatedCourse {
  const CreatedCourse({
    required this.id,
    required this.title,
    required this.status,
    required this.sessionsCreated,
  });

  factory CreatedCourse.fromJson(Map<String, dynamic> json) => CreatedCourse(
    id: (json['id'] ?? '').toString(),
    title: (json['title'] ?? 'Cours en direct').toString(),
    status: (json['status'] ?? 'DRAFT').toString(),
    sessionsCreated: (json['sessionsCreated'] as num?)?.toInt() ?? 0,
  );

  final String id;
  final String title;
  final String status;

  /// Combien de séances ont été posées dans les quatre semaines à venir.
  final int sessionsCreated;

  bool get published => status == 'PUBLISHED';
}

/// Un cours que j'ai publié.
class MyCourse {
  const MyCourse({
    required this.id,
    required this.title,
    required this.status,
    required this.price,
    required this.seats,
    required this.upcomingSessions,
    this.subjectName,
    this.levelName,
  });

  factory MyCourse.fromJson(Map<String, dynamic> json) => MyCourse(
    id: (json['id'] ?? '').toString(),
    title: (json['title'] ?? 'Cours en direct').toString(),
    status: (json['status'] ?? 'DRAFT').toString(),
    price: (json['price'] as num?)?.toInt() ?? 0,
    seats: (json['seats'] as num?)?.toInt() ?? 15,
    upcomingSessions: (json['upcomingSessions'] as num?)?.toInt() ?? 0,
    subjectName: json['subjectName']?.toString(),
    levelName: json['levelName']?.toString(),
  );

  final String id;
  final String title;
  final String status;
  final int price;
  final int seats;

  /// Les séances à venir. Zéro sur un cours publié veut dire que les créneaux
  /// n'ont rien produit — c'est ce qu'il faut pouvoir voir.
  final int upcomingSessions;
  final String? subjectName;
  final String? levelName;

  bool get published => status == 'PUBLISHED';
}

/// L'apercu public d'un cours en direct.
class ApercuDuDirect {
  const ApercuDuDirect({
    required this.sessionId,
    required this.url,
    required this.secondes,
  });

  /// La seance dont il est tire. Montree a l'ecran : « extrait du cours du
  /// 12 octobre » dit ce qu'on regarde, et un extrait sans date laisse croire
  /// qu'il vient de la seance qu'on s'apprete a reserver.
  final String sessionId;

  /// L'adresse HLS, signee pour une demi-heure.
  final String url;

  /// Sa duree : quinze minutes, sauf si la seance a ete plus courte.
  final int secondes;
}

/// Une ressource posée sur une séance (A4).
///
/// --- Pourquoi `position` est portée, alors que la liste est déjà ordonnée ---
///
/// Parce que la liste rendue par le serveur est triée, mais qu'un écran qui
/// réordonne a besoin du rang pour dire ce qu'il déplace. Sans elle, le
/// glisser-déposer renverrait la liste dans l'ordre de l'affichage — ce qui
/// marche jusqu'au jour où l'affichage filtre.
class RessourceDeSeance {
  const RessourceDeSeance({
    required this.id,
    required this.kind,
    required this.title,
    required this.position,
    this.description,
    this.durationSeconds,
    this.status,
  });

  factory RessourceDeSeance.fromJson(Map<String, dynamic> json) =>
      RessourceDeSeance(
        id: (json['id'] ?? '').toString(),
        kind: (json['kind'] ?? 'VIDEO').toString(),
        title: (json['title'] ?? 'Ressource').toString(),
        position: (json['position'] as num?)?.toInt() ?? 0,
        description: json['description']?.toString(),
        durationSeconds: (json['durationSeconds'] as num?)?.toInt(),
        status: json['status']?.toString(),
      );

  final String id;

  /// VIDEO, DOCUMENT ou LINK — les trois codes de `course_items.kind`.
  final String kind;

  final String title;

  /// Le rang voulu par le professeur : l'énoncé avant le corrigé.
  final int position;

  final String? description;
  final int? durationSeconds;

  /// L'état du transcodage, pour une vidéo. Nul pour un document ou un lien :
  /// ils n'en ont pas, et afficher « prêt » sur un PDF laisserait croire
  /// qu'il y avait quelque chose à attendre.
  final String? status;

  /// Une vidéo se lit-elle maintenant ?
  ///
  /// `READY` et rien d'autre : ouvrir un lecteur sur une vidéo en transcodage
  /// donne un cadre noir, et c'est la panne du 15/11 vue de l'autre côté.
  bool get lisible => kind != 'VIDEO' || status == 'READY';
}

/// Une seance passee, telle que l'ecran de rattrapage la montre (B3).
class SeanceARattraper {
  const SeanceARattraper({
    required this.id,
    required this.debut,
    required this.titre,
    required this.matiere,
    required this.niveau,
    required this.etatRediffusion,
    required this.disponible,
  });

  final String id;
  final DateTime? debut;

  /// Le titre de la seance, ou nul : la grille retombe alors sur la matiere,
  /// et cet ecran fait pareil. Deux ecrans qui nomment la meme seance
  /// autrement font croire a deux seances.
  final String? titre;
  final String? matiere;
  final String? niveau;

  /// `READY`, `TRANSFERRING`, `RECORDING`, `FAILED`, ou nul.
  final String? etatRediffusion;

  final bool disponible;

  factory SeanceARattraper.fromJson(Map<String, dynamic> json) =>
      SeanceARattraper(
        id: json['id'] as String? ?? '',
        debut: json['startsAt'] is String
            ? DateTime.tryParse(json['startsAt'] as String)
            : null,
        titre: json['title'] as String?,
        matiere: json['subject'] as String?,
        niveau: json['level'] as String?,
        etatRediffusion: json['recordingStatus'] as String?,
        disponible: json['available'] == true,
      );
}
