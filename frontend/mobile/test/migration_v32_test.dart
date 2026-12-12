// La migration v31 → v32 : `parent_id` devient `student_id`.
//
// =========================================================================
// Le plantage au lancement (31/10)
// =========================================================================
//
// L'APK 1.24.0+29 ne s'ouvrait pas. Les deux messages, base de données et
// synchronisation, disaient la même chose :
//
//     no such column: "student_id"
//     INSERT INTO tmp_for_copy_conversations (…, "student_id", …)
//       SELECT …, "student_id", … FROM "conversations"
//
// `conversations` portait encore `parent_id` ; la table recréée attend
// `student_id` ; et la copie demandait `student_id` **des deux côtés**.
// C'est la forme sans `columnTransformer` — donc le test d'existence de la
// colonne avait répondu « non » sur une table qui la portait.
//
// --- Pourquoi aucune épreuve ne l'avait vu ------------------------------
//
// `migration_v31_test.dart` part d'une base v30 et vérifie la v31.
// **Rien ne partait d'une v31 pour vérifier la v32.** La suite passait à
// 1084, et le seul chemin que prend un téléphone déjà installé n'était
// parcouru par personne.
//
// Et une base de test neuve ne le montre pas davantage : elle est créée
// par `onCreate`, à la forme d'aujourd'hui, donc elle a déjà `student_id`
// et la migration ne tourne pas.
//
// Ce fichier pose donc la forme v31 à la main — `parent_id`, `parents`,
// `children` — et exige que l'ouverture aboutisse **et** garde les lignes.
import 'dart:io';

import 'package:drift/native.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/data/local/database/app_database.dart';

void main() {
  late File fichier;

  setUp(() {
    fichier = File(
      '${Directory.systemTemp.path}/eduquali_v32_${DateTime.now().microsecondsSinceEpoch}.sqlite',
    );
    if (fichier.existsSync()) fichier.deleteSync();
  });

  tearDown(() {
    if (fichier.existsSync()) fichier.deleteSync();
  });

  /// Une base à la forme v31 : l'état du téléphone avant cette version.
  Future<void> poserUneBaseV31({int version = 31}) async {
    final base = AppDatabase.forTesting(NativeDatabase(fichier));
    await base.select(base.users).get();

    await base.customStatement('PRAGMA foreign_keys = OFF');

    // Les deux tables que v32 fait disparaître, et la colonne qu'elle
    // renomme. On repose la forme d'avant, à la main.
    await base.customStatement('DROP TABLE IF EXISTS students');
    await base.customStatement('''
      CREATE TABLE parents (
        id TEXT NOT NULL PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        region TEXT NULL, city TEXT NULL, district TEXT NULL,
        address_line TEXT NULL, landmark TEXT NULL, notes TEXT NULL,
        created_at INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL DEFAULT 0,
        version INTEGER NOT NULL DEFAULT 1,
        device_id TEXT NULL, dirty INTEGER NOT NULL DEFAULT 0
      )
    ''');
    await base.customStatement('''
      CREATE TABLE children (
        id TEXT NOT NULL PRIMARY KEY,
        parent_id TEXT NOT NULL REFERENCES parents (id) ON DELETE CASCADE,
        first_name TEXT NOT NULL, last_name TEXT NULL,
        level_id TEXT NULL, filiere_id TEXT NULL, school_name TEXT NULL,
        subject_ids TEXT NOT NULL DEFAULT '', notes TEXT NULL,
        created_at INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL DEFAULT 0,
        version INTEGER NOT NULL DEFAULT 1,
        device_id TEXT NULL, dirty INTEGER NOT NULL DEFAULT 0
      )
    ''');

    await base.customStatement('DROP TABLE conversations');
    await base.customStatement('''
      CREATE TABLE conversations (
        id TEXT NOT NULL PRIMARY KEY,
        teacher_id TEXT NOT NULL,
        parent_id TEXT NULL REFERENCES parents (id) ON DELETE CASCADE,
        institution_id TEXT NULL,
        request_id TEXT NULL,
        created_at INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL DEFAULT 0,
        version INTEGER NOT NULL DEFAULT 1,
        device_id TEXT NULL, dirty INTEGER NOT NULL DEFAULT 0
      )
    ''');

    await base.customStatement('DROP TABLE course_purchases');
    await base.customStatement('''
      CREATE TABLE course_purchases (
        id TEXT NOT NULL PRIMARY KEY,
        course_id TEXT NOT NULL,
        parent_id TEXT NOT NULL REFERENCES parents (id) ON DELETE CASCADE,
        amount INTEGER NOT NULL DEFAULT 0,
        commission INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL DEFAULT 0,
        version INTEGER NOT NULL DEFAULT 1,
        device_id TEXT NULL, dirty INTEGER NOT NULL DEFAULT 0
      )
    ''');

    // De quoi avoir quelque chose à perdre.
    await base.customStatement(
      "INSERT INTO users (id, role, phone) VALUES ('u31', 'PARENT', '620000031')",
    );
    await base.customStatement(
      "INSERT INTO parents (id, user_id, city) VALUES ('p31', 'u31', 'Conakry')",
    );
    await base.customStatement(
      "INSERT INTO children (id, parent_id, first_name, level_id, school_name) "
      "VALUES ('c31', 'p31', 'Fatoumata', 'lvl_11', 'Lycée Kalou')",
    );
    await base.customStatement(
      "INSERT INTO conversations (id, teacher_id, parent_id) "
      "VALUES ('cv31', 't31', 'p31')",
    );
    await base.customStatement(
      "INSERT INTO course_purchases (id, course_id, parent_id, amount) "
      "VALUES ('a31', 'vc31', 'p31', 50000)",
    );

    await base.customStatement('PRAGMA user_version = $version');
    await base.close();
  }

  test('une base v31 s’ouvre, et c’est tout ce que demandait l’APK', () async {
    await poserUneBaseV31();

    final base = AppDatabase.forTesting(NativeDatabase(fichier));
    // L'ouverture déclenche v31 → v32. C'est exactement ce qui levait
    // « no such column: student_id » au lancement.
    await base.select(base.students).get();
    await base.close();
  });

  test('le compte, sa scolarité et ses lignes liées survivent', () async {
    await poserUneBaseV31();

    final base = AppDatabase.forTesting(NativeDatabase(fichier));

    final eleves = await base.select(base.students).get();
    expect(eleves, hasLength(1), reason: 'la fiche du compte a disparu');
    expect(eleves.single.id, 'p31');
    expect(eleves.single.city, 'Conakry');
    // Ce que la fiche enfant portait monte sur l'élève.
    expect(eleves.single.levelId, 'lvl_11');
    expect(eleves.single.schoolName, 'Lycée Kalou');

    // Et les lignes liées gardent leur acheteur : c'est le
    // `columnTransformer` qui le garantit. Sans lui, Drift laisse la
    // colonne vide **en silence**, et les achats perdent leur propriétaire.
    final achats = await base.select(base.coursePurchases).get();
    expect(achats, hasLength(1));
    expect(
      achats.single.studentId,
      'p31',
      reason: 'l’achat a perdu son acheteur dans la réécriture',
    );

    final fils = await base.select(base.conversations).get();
    expect(fils, hasLength(1));
    expect(fils.single.studentId, 'p31');

    await base.close();
  });

  test('une base v30 s’ouvre aussi — c’est le cas de l’APK', () async {
    /*
     * Le vrai chemin du telephone d'essai.
     *
     * L'etape v31 recree trente-sept tables **a la forme d'aujourd'hui**,
     * sans `columnTransformer`. Quatre d'entre elles ont vu `parent_id`
     * devenir `student_id` en v32 : les recreer en v31 demandait donc
     * `SELECT student_id FROM conversations` sur une table qui porte
     * encore `parent_id`.
     *
     * C'est l'erreur exacte du lancement :
     *     no such column: "student_id"
     */
    await poserUneBaseV31(version: 30);

    final base = AppDatabase.forTesting(NativeDatabase(fichier));
    await base.select(base.students).get();

    final achats = await base.select(base.coursePurchases).get();
    expect(achats, hasLength(1));
    expect(achats.single.studentId, 'p31');
    await base.close();
  });

  test('v32 vers v33 : la table des coeurs est posee et utilisable', () async {
    /*
     * La question qui compte avant de livrer un APK : un telephone qui tourne
     * en v32 s'ouvre-t-il encore ?
     *
     * La v33 ne fait qu'un `createTable` — l'operation la plus sure d'une
     * migration, celle qui ne touche rien de ce qui existe. Mais « sure » est
     * une opinion tant qu'une base d'avant ne l'a pas traversee, et le
     * plantage du 31/10 est venu exactement de la ou l'on ne regardait pas.
     *
     * On verifie donc les deux choses qui peuvent casser au lancement : la
     * table existe, et on peut y ecrire. Ecrire importe autant qu'exister —
     * la premiere version portait une cle etrangere vers `users` et levait
     * `SqliteException(787)` des le premier coeur.
     */
    await poserUneBaseV31(version: 32);

    final base = AppDatabase.forTesting(NativeDatabase(fichier));

    // Elle existe, et elle est vide.
    expect(await base.select(base.videoLikes).get(), isEmpty);

    // Et elle accepte une ligne pour un compte qui n'est PAS dans `users` :
    // c'est le cas du vrai telephone, ou la session precede la synchro.
    await base
        .into(base.videoLikes)
        .insert(
          VideoLikesCompanion.insert(
            id: 'jamais-synchronise:cours-a',
            ownerId: 'jamais-synchronise',
            courseId: 'cours-a',
            likedAt: DateTime.now(),
          ),
        );
    expect(await base.select(base.videoLikes).get(), hasLength(1));

    await base.close();
  });

  test('la version avance jusqu’à celle du code', () async {
    await poserUneBaseV31();

    final base = AppDatabase.forTesting(NativeDatabase(fichier));
    await base.select(base.users).get();
    final v = await base.customSelect('PRAGMA user_version').getSingle();
    expect(v.read<int>('user_version'), base.schemaVersion);
    await base.close();
  });
}
