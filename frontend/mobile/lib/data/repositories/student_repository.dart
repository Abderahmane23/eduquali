import 'package:drift/drift.dart';

import '../../core/constants/app_enums.dart';
import '../local/database/app_database.dart';
import '../sync/sync_engine.dart';

class StudentException implements Exception {
  const StudentException(this.message);
  final String message;

  @override
  String toString() => message;
}

/// La scolarité de l'élève : sa classe, son profil, son établissement et
/// les matières où il veut de l'aide.
///
/// =========================================================================
/// Ce fichier remplace `children_repository.dart` (30/10)
/// =========================================================================
///
/// Il gérait les enfants qu'un compte déclarait : en ajouter, les modifier,
/// en retirer un, le remettre. Demande du 30/10 : « enlève le comportement
/// d'ajouter tes enfants, c'est directement l'élève qui a un compte ».
///
/// Ce qui disparaît avec les enfants :
///
///   * **`add`**. On n'ajoute pas un élève à un compte : le compte *est*
///     l'élève. Sa ligne naît à l'inscription, avec le compte.
///   * **`remove` et `restore`**. On ne retire pas l'élève de son propre
///     compte. La vérification « annule d'abord les demandes en cours » part
///     avec elles — elle protégeait une suppression qui n'existe plus.
///   * **le prénom**. Il est dans `Users`, qui est la fiche du titulaire.
///     Le garder ici en ferait une seconde source, et les deux
///     divergeraient au premier changement de nom.
///
/// Ce qui reste : lire sa scolarité, et l'écrire. Seul point d'écriture de
/// ces colonnes — l'inscription et le profil passent tous deux par ici,
/// sinon la fiche créée à l'inscription et celle modifiée plus tard
/// finiraient par ne pas avoir la même forme.
class StudentRepository {
  StudentRepository(this._db, this._sync);

  final AppDatabase _db;
  final SyncEngine _sync;

  /// La fiche de l'élève connecté, ou `null` s'il n'en a pas encore.
  Future<StudentRow?> of(String userId) => (_db.select(
    _db.students,
  )..where((t) => t.userId.equals(userId))).getSingleOrNull();

  /// Sa fiche par son identifiant de fiche, et non de compte.
  Future<StudentRow?> byId(String studentId) => (_db.select(
    _db.students,
  )..where((t) => t.id.equals(studentId))).getSingleOrNull();

  /// Enregistre sa scolarité.
  ///
  /// `levelId` à `null` est une valeur, pas une absence : quelqu'un peut
  /// retirer sa classe. C'est pourquoi chaque champ est écrit tel quel
  /// plutôt que fusionné avec l'existant.
  Future<void> saveSchooling({
    required String studentId,
    String? levelId,
    String? filiereId,
    String? schoolName,
    List<String> subjectIds = const [],
  }) async {
    final touchee =
        await (_db.update(
          _db.students,
        )..where((t) => t.id.equals(studentId))).write(
          StudentsCompanion(
            levelId: Value(levelId),
            filiereId: Value(filiereId),
            schoolName: Value(_clean(schoolName)),
            subjectIds: Value(subjectIds.join(',')),
            updatedAt: Value(DateTime.now()),
            dirty: const Value(true),
          ),
        );

    if (touchee == 0) {
      throw const StudentException('Ce compte n’a pas encore de fiche élève.');
    }

    await _sync.enqueue(
      entity: 'student',
      entityId: studentId,
      operation: SyncOperation.update,
      payload: {
        'levelId': levelId,
        'filiereId': filiereId,
        'schoolName': schoolName,
        'subjectIds': subjectIds,
      },
    );
  }

  /// Les identifiants d'une liste stockée en une seule colonne.
  ///
  /// Séparés par des virgules, comme côté serveur. La fonction reste
  /// `static` parce que des écrans la lisent sans avoir le dépôt sous la
  /// main — c'était déjà le cas avant le 30/10.
  static List<String> split(String raw) => [
    for (final part in raw.split(','))
      if (part.trim().isNotEmpty) part.trim(),
  ];

  static String? _clean(String? value) {
    final text = value?.trim();
    return text == null || text.isEmpty ? null : text;
  }
}
