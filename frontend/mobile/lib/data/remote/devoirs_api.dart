import 'package:dio/dio.dart';

/// Les devoirs, les notes et les exercices.
///
/// --- Ce que ce module ne fait pas, et pourquoi ----------------------------
///
/// **Il ne calcule aucune moyenne.** Le serveur la rend, et c'est une règle,
/// pas une commodité :
///
///   * une moyenne juste est le **rapport des sommes**,
///     `somme(note) / somme(barème)`, et non la moyenne des rapports. Les deux
///     rendent le même nombre quand tous les barèmes sont égaux — donc l'erreur
///     ne se voit jamais sur un essai ordinaire. 18/20 et 1/5 donnent 15,20 par
///     la première et 11,00 par la seconde ;
///   * et le téléphone ne connaît pas tous les devoirs : il en calculerait une
///     sur ce qu'il a reçu, qui serait plus basse que la vraie.
///
/// Une moyenne trop basse sur le travail d'un enfant n'est pas une imprécision.
/// C'est la seule donnée de ce produit qu'une famille va contester, et elle
/// aura raison.
///
/// --- Et il ne rend jamais zéro à la place d'un vide ----------------------
///
/// `moyenne` est `null` quand il n'y a aucune note, `score` est `null` quand un
/// devoir n'est pas encore corrigé. « 0/20 » dirait qu'un enfant a tout raté
/// alors qu'il n'a rien rendu, et une lecture qui échoue lève plutôt que de
/// rendre une page vide qui ressemble à un bulletin sans notes.
class DevoirsApi {
  DevoirsApi(this._dio);

  final Dio _dio;

  bool get isConfigured => _dio.options.baseUrl.isNotEmpty;

  /// Les devoirs du professeur connecté.
  Future<List<Devoir>> mesDevoirs() async {
    final corps = await _lire('/assignments');
    return [
      for (final brut in (corps['assignments'] as List<dynamic>? ?? const []))
        if (brut is Map<String, dynamic>) Devoir.fromJson(brut),
    ];
  }

  /// Créer un devoir, ou un exercice.
  Future<Devoir> creer({
    required String titre,
    String? consignes,
    String? matiereId,
    String? niveauId,
    int bareme = 20,
    DateTime? pourLe,
    TypeDExercice? exercice,
  }) async {
    if (!isConfigured) {
      throw const DevoirsIndisponibles('Indisponible.');
    }
    try {
      final reponse = await _dio.post<Map<String, dynamic>>(
        '/assignments',
        data: {
          'title': titre,
          if (consignes != null && consignes.trim().isNotEmpty)
            'instructions': consignes.trim(),
          'subjectId': ?matiereId,
          'levelId': ?niveauId,
          'maxScore': bareme,
          if (pourLe != null) 'dueAt': pourLe.toUtc().toIso8601String(),
          // La forme décide du type : un exercice est un devoir qui porte sa
          // forme. Le serveur refuse les deux incohérences, et la base aussi.
          'kind': exercice == null ? 'NOTE' : 'EXERCISE',
          if (exercice != null) 'exerciseKind': exercice.code,
          // Bouchon assumé : la forme est figée, le contenu se complétera.
          if (exercice != null) 'content': exercice.gabarit,
        },
      );
      return Devoir.fromJson(reponse.data ?? const {});
    } on DioException catch (erreur) {
      throw DevoirsIndisponibles(_raison(erreur));
    }
  }

  /// La classe d'un devoir : chaque élève, noté ou non.
  Future<CopiesDUnDevoir> copies(String devoirId) async {
    final corps = await _lire('/assignments/$devoirId/grades');
    return CopiesDUnDevoir.fromJson(corps);
  }

  /// Poser ou corriger les notes d'un devoir, en une fois.
  ///
  /// Toutes ensemble et non une par une : un professeur corrige une pile de
  /// copies, et quinze requêtes sur une connexion guinéenne, c'est quinze
  /// occasions d'en perdre une sans le savoir.
  Future<int> noter(String devoirId, List<NoteAPoser> notes) async {
    if (!isConfigured) {
      throw const DevoirsIndisponibles('Indisponible.');
    }
    if (notes.isEmpty) return 0;
    try {
      final reponse = await _dio.put<Map<String, dynamic>>(
        '/assignments/$devoirId/grades',
        data: {
          'grades': [
            for (final note in notes)
              {
                'studentId': note.eleveId,
                'score': note.note,
                if (note.appreciation != null &&
                    note.appreciation!.trim().isNotEmpty)
                  'comment': note.appreciation!.trim(),
              },
          ],
        },
      );
      return (reponse.data?['saved'] as num?)?.toInt() ?? 0;
    } on DioException catch (erreur) {
      // Le serveur refuse pour une raison précise : une note au-dessus du
      // barème, un élève qui a quitté la classe. On la transmet telle quelle.
      final dit = erreur.response?.data;
      throw DevoirsIndisponibles(
        dit is Map && dit['error'] is String
            ? dit['error'] as String
            : _raison(erreur),
      );
    }
  }

  /// Les notes des élèves que ce compte représente.
  ///
  /// Pour un universitaire, lui-même. Pour un parent, ses enfants — le numéro
  /// inscrit dans la classe du professeur est le sien, c'est lui qui a le
  /// téléphone.
  Future<List<BulletinDUnEleve>> bulletins() async {
    final corps = await _lire('/students/grades');
    return [
      for (final brut in (corps['students'] as List<dynamic>? ?? const []))
        if (brut is Map<String, dynamic>) BulletinDUnEleve.fromJson(brut),
    ];
  }

  Future<Map<String, dynamic>> _lire(String chemin) async {
    if (!isConfigured) {
      throw const DevoirsIndisponibles('Indisponible.');
    }
    try {
      final reponse = await _dio.get<Map<String, dynamic>>(chemin);
      return reponse.data ?? const {};
    } on DioException catch (erreur) {
      /*
       * On lève, et jamais une liste vide.
       *
       * Une liste vide se dessine comme « aucune note », et c'est le pire
       * message possible pour un parent dont l'enfant travaille : il ne
       * saurait pas s'il doit s'inquiéter du travail ou du réseau.
       */
      throw DevoirsIndisponibles(_raison(erreur));
    }
  }

  static String _raison(DioException erreur) => switch (erreur.type) {
    DioExceptionType.connectionTimeout ||
    DioExceptionType.receiveTimeout ||
    DioExceptionType.sendTimeout => 'La connexion a mis trop de temps.',
    DioExceptionType.connectionError => 'Serveur injoignable.',
    _ => 'Le serveur n’a pas répondu correctement.',
  };
}

/// La lecture n'a pas abouti — ce qui n'est **pas** « aucune note ».
class DevoirsIndisponibles implements Exception {
  const DevoirsIndisponibles(this.message);

  final String message;

  @override
  String toString() => message;
}

/// Les deux formes d'exercice prévues.
///
/// Visuelles et bouchonnées, comme demandé le 25/10 : la forme est figée pour
/// que les écrans se dessinent, le contenu se complétera plus tard. Le
/// `gabarit` est ce que le serveur stockera dans `assignments.content` — un
/// squelette nommé, pour qu'on voie tout de suite ce qui manquera.
enum TypeDExercice {
  /// Des paires à relier : un mot et sa définition, un pays et sa capitale.
  cartesAApparier('MATCH_CARDS', 'Cartes à relier'),

  /// Une question, plusieurs réponses, une seule juste.
  choixMultiple('MULTIPLE_CHOICE', 'Questions à choix');

  const TypeDExercice(this.code, this.libelle);

  final String code;
  final String libelle;

  static TypeDExercice? depuisLeCode(String? code) => switch (code) {
    'MATCH_CARDS' => cartesAApparier,
    'MULTIPLE_CHOICE' => choixMultiple,
    _ => null,
  };

  /// Le squelette envoyé au serveur à la création.
  ///
  /// Explicitement vide, et **nommé** : un `{}` anonyme ne dirait pas ce qui
  /// manque le jour où quelqu'un reprend ce travail.
  Map<String, dynamic> get gabarit => switch (this) {
    cartesAApparier => {'version': 1, 'pairs': <Map<String, String>>[]},
    choixMultiple => {'version': 1, 'questions': <Map<String, dynamic>>[]},
  };
}

/// Un devoir, ou un exercice.
class Devoir {
  const Devoir({
    required this.id,
    required this.titre,
    required this.bareme,
    required this.creeLe,
    this.consignes,
    this.matiere,
    this.niveau,
    this.exercice,
    this.pourLe,
  });

  factory Devoir.fromJson(Map<String, dynamic> json) => Devoir(
    id: (json['id'] ?? '').toString(),
    titre: (json['title'] ?? 'Devoir').toString(),
    bareme: (json['maxScore'] as num?)?.toInt() ?? 20,
    creeLe: DateTime.tryParse((json['createdAt'] ?? '').toString()),
    consignes: _texte(json['instructions']),
    matiere: _texte(json['subject']),
    niveau: _texte(json['level']),
    exercice: TypeDExercice.depuisLeCode(json['exerciseKind'] as String?),
    pourLe: DateTime.tryParse((json['dueAt'] ?? '').toString()),
  );

  final String id;
  final String titre;
  final int bareme;
  final DateTime? creeLe;
  final String? consignes;
  final String? matiere;
  final String? niveau;

  /// Non nul pour un exercice dans l'application.
  final TypeDExercice? exercice;

  final DateTime? pourLe;

  bool get estUnExercice => exercice != null;
}

/// La classe d'un devoir : chaque élève, noté ou non.
class CopiesDUnDevoir {
  const CopiesDUnDevoir({
    required this.devoirId,
    required this.titre,
    required this.bareme,
    required this.copies,
  });

  factory CopiesDUnDevoir.fromJson(Map<String, dynamic> json) {
    final devoir = (json['assignment'] as Map<String, dynamic>?) ?? const {};
    return CopiesDUnDevoir(
      devoirId: (devoir['id'] ?? '').toString(),
      titre: (devoir['title'] ?? 'Devoir').toString(),
      bareme: (devoir['maxScore'] as num?)?.toInt() ?? 20,
      copies: [
        for (final brut in (json['grades'] as List<dynamic>? ?? const []))
          if (brut is Map<String, dynamic>) Copie.fromJson(brut),
      ],
    );
  }

  final String devoirId;
  final String titre;
  final int bareme;
  final List<Copie> copies;

  /// Combien restent à corriger. C'est le seul chiffre qui demande un geste.
  int get aCorriger => copies.where((c) => c.note == null).length;
}

/// La copie d'un élève, corrigée ou non.
class Copie {
  const Copie({
    required this.eleveId,
    required this.nom,
    this.note,
    this.appreciation,
    this.corrigeeLe,
  });

  factory Copie.fromJson(Map<String, dynamic> json) => Copie(
    eleveId: (json['studentId'] ?? '').toString(),
    nom: (json['name'] ?? 'Élève').toString(),
    // `null` et non `0` : « pas encore corrigée » et « a eu zéro » sont deux
    // choses, et les confondre accuse un enfant.
    note: (json['score'] as num?)?.toDouble(),
    appreciation: _texte(json['comment']),
    corrigeeLe: DateTime.tryParse((json['gradedAt'] ?? '').toString()),
  );

  final String eleveId;
  final String nom;
  final double? note;
  final String? appreciation;
  final DateTime? corrigeeLe;
}

/// Une note à envoyer.
class NoteAPoser {
  const NoteAPoser({
    required this.eleveId,
    required this.note,
    this.appreciation,
  });

  final String eleveId;
  final double note;
  final String? appreciation;
}

/// Ce qu'une famille lit : un élève, ses notes, sa moyenne.
class BulletinDUnEleve {
  const BulletinDUnEleve({
    required this.eleveId,
    required this.nom,
    required this.notes,
    required this.obtenu,
    required this.sur,
    this.moyenne,
    this.professeur,
  });

  factory BulletinDUnEleve.fromJson(Map<String, dynamic> json) =>
      BulletinDUnEleve(
        eleveId: (json['studentId'] ?? '').toString(),
        nom: (json['name'] ?? 'Élève').toString(),
        notes: [
          for (final brut in (json['grades'] as List<dynamic>? ?? const []))
            if (brut is Map<String, dynamic>) NoteObtenue.fromJson(brut),
        ],
        // `null` et non `0` : un élève sans note n'a pas zéro de moyenne.
        moyenne: (json['average'] as num?)?.toDouble(),
        obtenu: (json['earned'] as num?)?.toDouble() ?? 0,
        sur: (json['outOf'] as num?)?.toDouble() ?? 0,
        professeur: _texte(json['teacherName']),
      );

  final String eleveId;
  final String nom;
  final List<NoteObtenue> notes;

  /// Sur vingt, calculée par le serveur. `null` sans aucune note.
  final double? moyenne;

  /// Le détail du calcul, pour que l'écran puisse l'expliquer : « 19 points
  /// sur 25 ». Une moyenne qu'on ne peut pas vérifier est une moyenne qu'on
  /// conteste.
  final double obtenu;
  final double sur;

  final String? professeur;
}

/// Une note obtenue, avec son barème.
class NoteObtenue {
  const NoteObtenue({
    required this.devoirId,
    required this.titre,
    required this.note,
    required this.bareme,
    this.matiere,
    this.appreciation,
    this.obtenueLe,
    this.exercice,
  });

  factory NoteObtenue.fromJson(Map<String, dynamic> json) => NoteObtenue(
    devoirId: (json['assignmentId'] ?? '').toString(),
    titre: (json['title'] ?? 'Devoir').toString(),
    note: (json['score'] as num?)?.toDouble() ?? 0,
    // Le barème part avec la note, toujours : un écran qui affiche « 15 »
    // sans « /20 » ne dit rien — 15 sur 20 et 15 sur 100 ne sont pas la même
    // copie.
    bareme: (json['maxScore'] as num?)?.toInt() ?? 20,
    matiere: _texte(json['subject']),
    appreciation: _texte(json['comment']),
    obtenueLe: DateTime.tryParse((json['gradedAt'] ?? '').toString()),
    exercice: (json['kind'] ?? 'NOTE').toString() == 'EXERCISE',
  );

  final String devoirId;
  final String titre;
  final double note;
  final int bareme;
  final String? matiere;
  final String? appreciation;
  final DateTime? obtenueLe;
  final bool? exercice;
}

/// Une chaîne, ou `null` si elle est vide.
///
/// Le serveur rend `null` pour ce qui n'est pas renseigné, mais une chaîne
/// vide traverse les formulaires. Les deux doivent se lire pareil, sinon un
/// écran affiche un libellé au-dessus de rien.
String? _texte(Object? brut) {
  if (brut == null) return null;
  final valeur = brut.toString().trim();
  return valeur.isEmpty ? null : valeur;
}
