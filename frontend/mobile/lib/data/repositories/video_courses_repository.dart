import 'package:drift/drift.dart';
import 'package:uuid/uuid.dart';

import '../../core/constants/app_constants.dart';
import '../../core/constants/app_enums.dart';
import '../local/database/app_database.dart';
import '../remote/catalogue_api.dart';
import '../sync/sync_engine.dart';

/// Où en est un cours vidéo.
enum VideoCourseStatus {
  draft('DRAFT', 'Brouillon'),
  published('PUBLISHED', 'En vente'),
  hidden('HIDDEN', 'Retiré');

  const VideoCourseStatus(this.code, this.label);
  final String code;
  final String label;

  static VideoCourseStatus fromCode(String? code) => VideoCourseStatus.values
      .firstWhere((s) => s.code == code, orElse: () => draft);
}

class VideoCourseException implements Exception {
  const VideoCourseException(this.message);
  final String message;

  @override
  String toString() => message;
}

/// Un cours vidéo prêt à afficher, d'où qu'il vienne.
///
/// --- Pourquoi il ne porte plus seulement une ligne Drift ------------------
///
/// Il enveloppait une `VideoCourseRow` et exposait `row` à toute la couche
/// d'affichage, qui lisait `row.purchaseCount`, `row.coverPath`,
/// `row.createdAt`. C'était commode tant qu'il n'existait qu'une source.
///
/// Depuis le 23/10 il y en a deux, et elles ne se mélangent pas :
///
///   * **la vitrine** vient du serveur (`/courses`), parce que la copie
///     locale ne recevait jamais rien de lui — voir `lib/data/SOURCES.md` ;
///   * **l'atelier** d'un professeur reste local : il construit son cours sur
///     plusieurs jours, et ses vidéos sont des fichiers de cet appareil.
///
/// Les champs sont donc explicites, et [row] n'existe que pour la seconde.
/// Un écran qui lisait `row.x` lit maintenant `x`, et il marche des deux
/// côtés.
class VideoCourseItem {
  const VideoCourseItem({
    required this.id,
    required this.teacherId,
    required this.title,
    required this.price,
    required this.net,
    required this.status,
    required this.teacherName,
    required this.createdAt,
    this.description,
    this.subjectId,
    this.subjectName,
    this.levelIds = const [],
    this.coverPath,
    this.videoCount = 0,
    this.purchaseCount = 0,
    this.viewCount = 0,
    this.purchased = false,
    this.trailerReady = false,
    this.privee = false,
    this.verrouille = false,
    this.row,
  });

  /// Depuis la base locale : l'atelier d'un professeur.
  factory VideoCourseItem.locale({
    required VideoCourseRow row,
    required String teacherName,
    String? subjectName,
    bool purchased = false,
  }) {
    final videos = [
      for (final chemin in row.videoPaths.split(','))
        if (chemin.trim().isNotEmpty) chemin.trim(),
    ];
    return VideoCourseItem(
      id: row.id,
      teacherId: row.teacherId,
      title: row.title,
      description: row.description,
      price: row.price,
      net: AppConstants.videoCourseNet(row.price),
      status: VideoCourseStatus.fromCode(row.status),
      teacherName: teacherName,
      subjectId: row.subjectId,
      subjectName: subjectName,
      levelIds: [
        for (final l in row.levelIds.split(','))
          if (l.trim().isNotEmpty) l.trim(),
      ],
      coverPath: row.coverPath,
      videoCount: videos.length,
      purchaseCount: row.purchaseCount,
      viewCount: row.viewCount,
      createdAt: row.createdAt,
      purchased: purchased,
      row: row,
    );
  }

  /// Depuis le serveur : la vitrine.
  ///
  /// `videoCount` vaut zéro ici, et c'est exact : la liste de la vitrine ne
  /// porte pas le programme. Un écran qui veut le nombre de vidéos ouvre la
  /// fiche, qui le rend — plutôt que d'afficher un zéro qui ressemble à un
  /// cours vide.
  factory VideoCourseItem.distante(
    CoursEnVitrine cours, {
    int videoCount = 0,
  }) => VideoCourseItem(
    id: cours.id,
    teacherId: cours.professeurId,
    title: cours.titre,
    description: cours.description,
    price: cours.prix,
    net: cours.net,
    // Le serveur ne rend que les cours en vente : il n'y a pas d'autre état
    // possible dans une vitrine.
    status: VideoCourseStatus.published,
    teacherName: cours.professeur,
    subjectId: cours.matiereId,
    subjectName: cours.matiere,
    levelIds: cours.classeIds,
    coverPath: cours.couverture,
    videoCount: videoCount,
    purchaseCount: cours.ventes,
    viewCount: cours.vues,
    createdAt: cours.creeLe,
    purchased: cours.achete,
    trailerReady: cours.extraitPret,
    // Public ou prive, et verrouille ou non. Les deux viennent du serveur :
    // un telephone qui decide seul s'il a le droit d'ouvrir une video n'est
    // pas une autorisation, c'est une suggestion.
    privee: cours.privee,
    verrouille: cours.verrouille,
  );

  final String id;

  /// L'auteur du cours.
  ///
  /// Sert à ouvrir le fil avec lui depuis le lecteur : les messages quittent
  /// l'écran du cours pour l'onglet Messages, et il faut savoir à qui écrire.
  final String teacherId;

  final String title;
  final String? description;
  final int price;

  /// Ce que touche le professeur, commission déduite.
  ///
  /// Calculé par le serveur sur un cours distant, par `AppConstants` sur un
  /// cours local — et une épreuve compare les deux taux au fichier partagé.
  final int net;

  final VideoCourseStatus status;
  final String teacherName;
  final String? subjectId;
  final String? subjectName;

  /// Les classes auxquelles le cours s'adresse.
  ///
  /// Vide pour un cours publie avant le 22/10 : l'ecran de creation ne les
  /// demandait pas. Un cours sans classe n'est ecarte par aucun filtre —
  /// mieux vaut le montrer a tout le monde que de le faire disparaitre du
  /// catalogue de son auteur.
  final List<String> levelIds;

  final String? coverPath;

  /// Combien de vidéos il contient. Zéro quand la source ne le dit pas.
  final int videoCount;

  final int purchaseCount;
  final int viewCount;
  final DateTime createdAt;

  /// Vrai quand l'élève qui regarde l'a déjà acheté.
  final bool purchased;

  /// Vrai quand la bande-annonce est découpée et lisible. Toujours faux sur
  /// un cours local : l'état vit sur le serveur.
  final bool trailerReady;

  /// Vrai pour un cours prive : reserve aux eleves de son professeur.
  ///
  /// **Il reste dans la liste**, floute et verrouille. Un cours local n'est
  /// jamais prive — la base locale ne porte que les brouillons de son
  /// proprietaire, qui les voit tous.
  final bool privee;

  /// Vrai quand ce compte ne peut pas l'ouvrir. **Calcule par le serveur.**
  final bool verrouille;

  /// La ligne locale, **seulement** pour un cours de l'atelier.
  ///
  /// Nulle sur un cours de la vitrine. C'est ce qui empêche un écran de
  /// chercher un chemin de fichier dans un cours qui n'en a pas sur cet
  /// appareil.
  final VideoCourseRow? row;

  /// Les fichiers vidéo posés sur cet appareil. Vide pour la vitrine.
  List<String> get videos => [
    for (final chemin in (row?.videoPaths ?? '').split(','))
      if (chemin.trim().isNotEmpty) chemin.trim(),
  ];
}

/// Le catalogue de cours vidéo.
///
/// Un cours vidéo se vend une fois et se regarde autant de fois qu'on veut,
/// sans que le professeur se déplace : c'est ce qui permet à un professeur de
/// Conakry d'atteindre un élève de Nzérékoré.
class VideoCoursesRepository {
  VideoCoursesRepository(this._db, this._sync);

  final AppDatabase _db;
  final SyncEngine _sync;
  static const _uuid = Uuid();

  /// Les cours d'un professeur, brouillons compris — c'est son atelier.
  Future<List<VideoCourseItem>> ofTeacher(String teacherId) =>
      _read('c.teacher_id = ?1', teacherId);

  /// Le catalogue vu par une famille : uniquement ce qui est en vente.
  Future<List<VideoCourseItem>> published({String? studentId}) =>
      _read("c.status = 'PUBLISHED'", null, studentId: studentId);

  Future<List<VideoCourseItem>> _read(
    String where,
    String? value, {
    String? studentId,
  }) async {
    final rows = await _db
        .customSelect(
          '''
      SELECT c.*,
             u.first_name AS teacher_first, u.last_name AS teacher_last,
             s.name AS subject_name,
             (SELECT COUNT(*) FROM course_purchases p
               WHERE p.course_id = c.id AND p.student_id = ?2) AS bought
      FROM video_courses c
      JOIN teachers t ON t.id = c.teacher_id
      JOIN users u    ON u.id = t.user_id
      LEFT JOIN subjects s ON s.id = c.subject_id
      WHERE $where
      ORDER BY c.created_at DESC
      ''',
          variables: [
            Variable<String>(value ?? ''),
            Variable<String>(studentId ?? ''),
          ],
          readsFrom: {
            _db.videoCourses,
            _db.teachers,
            _db.users,
            _db.subjects,
            _db.coursePurchases,
          },
        )
        .get();

    return [
      for (final row in rows)
        VideoCourseItem.locale(
          row: VideoCourseRow(
            id: row.read<String>('id'),
            teacherId: row.read<String>('teacher_id'),
            title: row.read<String>('title'),
            description: row.read<String?>('description'),
            subjectId: row.read<String?>('subject_id'),
            levelIds: row.read<String>('level_ids'),
            price: row.read<int>('price'),
            videoPaths: row.read<String>('video_paths'),
            coverPath: row.read<String?>('cover_path'),
            status: row.read<String>('status'),
            purchaseCount: row.read<int>('purchase_count'),
            // Le SELECT prend `c.*` : les compteurs arrivent avec la ligne.
            viewCount: row.read<int>('view_count'),
            likeCount: row.read<int>('like_count'),
            shareCount: row.read<int>('share_count'),
            commentCount: row.read<int>('comment_count'),
            createdAt: row.read<DateTime>('created_at'),
            updatedAt: row.read<DateTime>('updated_at'),
            version: row.read<int>('version'),
            deviceId: row.read<String?>('device_id'),
            dirty: row.read<bool>('dirty'),
          ),
          teacherName: [
            row.read<String?>('teacher_first') ?? '',
            row.read<String?>('teacher_last') ?? '',
          ].where((p) => p.isNotEmpty).join(' '),
          subjectName: row.read<String?>('subject_name'),
          purchased: row.read<int>('bought') > 0,
        ),
    ];
  }

  /// Écrit un cours **dans la base locale seulement**.
  ///
  /// --- Ce n'est PAS le chemin de publication (27/10) -------------------
  ///
  /// Elle l'était, et c'était le défaut le plus coûteux du produit : un cours
  /// publié depuis le téléphone n'existait **que sur ce téléphone**. Aucune
  /// famille ne le voyait, personne ne pouvait l'acheter, et son auteur ne le
  /// retrouvait pas — son catalogue lit le serveur.
  ///
  /// La publication passe par `CoursVideoApi` : le cours et ses chapitres, les
  /// vidéos déposées une par une, puis la mise en vente. Dans cet ordre, parce
  /// que publier avant le dépôt mettrait un cours **en vente et vide**.
  ///
  /// Cette méthode reste pour la couche locale — le lecteur et le cache lisent
  /// ces tables — et `publication_sur_le_serveur_test.dart` garde que l'écran
  /// de publication ne l'appelle plus. Sans ce garde, quelqu'un la rebranche
  /// et le défaut revient sans qu'aucune erreur ne le dise.
  Future<String> create({
    required String teacherId,
    required String title,
    required int price,
    String? description,
    String? subjectId,
    List<String> levelIds = const [],
    List<String> videoPaths = const [],
  }) async {
    if (title.trim().isEmpty) {
      throw const VideoCourseException('Donnez un titre à votre cours.');
    }
    if (price <= 0) {
      throw const VideoCourseException('Indiquez le prix de votre cours.');
    }
    // Un cours sans vidéo n'est pas un cours : le publier ferait payer un
    // élève pour une page vide.
    if (videoPaths.isEmpty) {
      throw const VideoCourseException('Ajoutez au moins une vidéo.');
    }

    final id = _uuid.v4();
    await _db
        .into(_db.videoCourses)
        .insert(
          VideoCoursesCompanion.insert(
            id: id,
            teacherId: teacherId,
            title: title.trim(),
            description: Value(description?.trim()),
            subjectId: Value(subjectId),
            levelIds: Value(levelIds.join(',')),
            price: Value(price),
            videoPaths: Value(videoPaths.join(',')),
            status: Value(VideoCourseStatus.published.code),
            dirty: const Value(true),
          ),
        );

    await _sync.enqueue(
      entity: 'video_course',
      entityId: id,
      operation: SyncOperation.create,
      payload: {
        'teacherId': teacherId,
        'title': title.trim(),
        'price': price,
        'subjectId': subjectId,
        'levelIds': levelIds,
      },
    );
    return id;
  }

  Future<void> setStatus(String courseId, VideoCourseStatus status) async {
    await (_db.update(
      _db.videoCourses,
    )..where((t) => t.id.equals(courseId))).write(
      VideoCoursesCompanion(
        status: Value(status.code),
        updatedAt: Value(DateTime.now()),
        dirty: const Value(true),
      ),
    );
    await _sync.enqueue(
      entity: 'video_course',
      entityId: courseId,
      operation: SyncOperation.update,
      payload: {'status': status.code},
    );
  }

  /// Achat d'un cours. La commission est figée à cet instant.
  ///
  /// Le prix aussi : changer le tarif plus tard ne doit pas réécrire ce
  /// qu'un élève a déjà réglé.
  Future<String> purchase({
    required String courseId,
    required String studentId,
  }) async {
    final course = await (_db.select(
      _db.videoCourses,
    )..where((t) => t.id.equals(courseId))).getSingleOrNull();
    if (course == null) {
      throw const VideoCourseException('Ce cours n’existe plus.');
    }
    if (VideoCourseStatus.fromCode(course.status) !=
        VideoCourseStatus.published) {
      throw const VideoCourseException('Ce cours n’est plus en vente.');
    }

    final already =
        await (_db.select(_db.coursePurchases)..where(
              (t) =>
                  t.courseId.equals(courseId) & t.studentId.equals(studentId),
            ))
            .getSingleOrNull();
    if (already != null) {
      throw const VideoCourseException('Vous avez déjà ce cours.');
    }

    final id = _uuid.v4();
    final commission = course.price - AppConstants.videoCourseNet(course.price);

    await _db.transaction(() async {
      await _db
          .into(_db.coursePurchases)
          .insert(
            CoursePurchasesCompanion.insert(
              id: id,
              courseId: courseId,
              studentId: studentId,
              amount: course.price,
              commission: Value(commission),
              dirty: const Value(true),
            ),
          );
      await (_db.update(
        _db.videoCourses,
      )..where((t) => t.id.equals(courseId))).write(
        VideoCoursesCompanion(
          purchaseCount: Value(course.purchaseCount + 1),
          updatedAt: Value(DateTime.now()),
          dirty: const Value(true),
        ),
      );
    });

    await _sync.enqueue(
      entity: 'course_purchase',
      entityId: id,
      operation: SyncOperation.create,
      payload: {
        'courseId': courseId,
        'studentId': studentId,
        'amount': course.price,
        'commission': commission,
      },
    );
    return id;
  }

  /// Ce qu'un professeur a gagné, commission déduite.
  Future<int> earningsOf(String teacherId) async {
    final row = await _db
        .customSelect(
          '''
      SELECT COALESCE(SUM(p.amount - p.commission), 0) AS net
      FROM course_purchases p
      JOIN video_courses c ON c.id = p.course_id
      WHERE c.teacher_id = ?1
      ''',
          variables: [Variable<String>(teacherId)],
          readsFrom: {_db.coursePurchases, _db.videoCourses},
        )
        .getSingle();
    return row.read<int>('net');
  }
}
