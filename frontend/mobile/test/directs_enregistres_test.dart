import 'package:dio/dio.dart';
import 'package:drift/drift.dart' hide isNull;
import 'package:drift/native.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/core/network/network_status_service.dart';
import 'package:veriprof/data/local/database/app_database.dart';
import 'package:veriprof/data/local/seed/database_seeder.dart';
import 'package:veriprof/data/remote/sync_api.dart';
import 'package:veriprof/data/repositories/teacher_repository.dart';
import 'package:veriprof/data/sync/sync_engine.dart';

/// Les directs déclarés à l'inscription arrivent-ils jusqu'à la colonne ?
///
/// --- Pourquoi ce fichier existe -------------------------------------------
///
/// C'est le trajet que ce projet perd le plus souvent. Le 04/10, le parcours
/// professeur exploitait 7 réponses sur 15 et celui de l'établissement 8 sur
/// 17 : les questions étaient posées, les réponses jetées. Rien ne le
/// signalait — un écran répondu est un écran répondu, et la colonne vide ne
/// se voit qu'en ouvrant la base.
///
/// Deux écrans séparent la réponse de sa colonne : `setDeclaredProfile` et la
/// file de synchronisation. Les deux sont vérifiés ici, parce qu'une réponse
/// écrite en local et jamais envoyée tient sur un seul téléphone — celui du
/// professeur, qui est précisément celui qui ne regarde pas sa propre fiche.
void main() {
  // Le seed lit un asset : sans liaison initialisee, rootBundle leve.
  TestWidgetsFlutterBinding.ensureInitialized();

  late AppDatabase db;
  late TeacherRepository teachers;

  setUp(() async {
    db = AppDatabase.forTesting(NativeDatabase.memory());
    await DatabaseSeeder(db).seedIfNeeded();
    teachers = TeacherRepository(
      db,
      SyncEngine(
        database: db,
        network: NetworkStatusService(),
        api: SyncApi(Dio()),
        deviceId: 'test',
      ),
    );

    await db
        .into(db.users)
        .insert(
          UsersCompanion.insert(
            id: 'u_prof',
            role: 'TEACHER',
            phone: '+224620000901',
            firstName: const Value('Fatoumata'),
            lastName: const Value('Diallo'),
          ),
        );
    await db
        .into(db.teachers)
        .insert(TeachersCompanion.insert(id: 't_1', userId: 'u_prof'));
  });

  tearDown(() => db.close());

  Future<TeacherRow> ligne() => (db.select(
    db.teachers,
  )..where((t) => t.id.equals('t_1'))).getSingle();

  test('les jours de direct arrivent dans la colonne', () async {
    await teachers.setDeclaredProfile(
      teacherId: 't_1',
      subjectIds: const [],
      levelIds: const [],
      serviceTypes: const [],
      liveDays: const ['MON', 'WED', 'SAT'],
      liveSessionsPerWeek: 3,
    );

    final row = await ligne();
    expect(row.liveDays, 'MON,WED,SAT');
    expect(row.liveSessionsPerWeek, 3);
  });

  test('les directs seuls suffisent à déclencher l’écriture', () async {
    // `setDeclaredProfile` sort tôt quand il n'a rien à écrire. Oublier les
    // deux nouveaux champs dans ce test-là est l'erreur qui jetterait la
    // réponse en silence : l'écran répond, la méthode est appelée, et elle
    // ne fait rien.
    await teachers.setDeclaredProfile(
      teacherId: 't_1',
      subjectIds: const [],
      levelIds: const [],
      serviceTypes: const [],
      liveDays: const ['FRI'],
    );

    expect((await ligne()).liveDays, 'FRI');
  });

  test('la file de synchronisation porte les noms des colonnes', () async {
    // Le serveur n'accepte d'une charge utile que les clés qui correspondent
    // à une colonne autorisée, et **écarte en silence** celles dont il ne
    // reste rien. Un `liveDays` en camel aurait été jeté sans un mot : la
    // réponse resterait sur le téléphone du professeur, c'est-à-dire sur le
    // seul appareil qui ne regarde pas sa fiche publique.
    await teachers.setDeclaredProfile(
      teacherId: 't_1',
      subjectIds: const [],
      levelIds: const [],
      serviceTypes: const [],
      liveDays: const ['TUE'],
      liveSessionsPerWeek: 2,
    );

    final envois = await db.select(db.syncQueue).get();
    final charge = envois
        .map((e) => e.payload)
        .firstWhere((p) => p.contains('live_'), orElse: () => '');

    expect(charge, contains('"live_days":"TUE"'));
    expect(charge, contains('"live_sessions_per_week":2'));
    expect(
      charge,
      isNot(contains('liveDays')),
      reason: 'le serveur écarte une clé qui n’est pas un nom de colonne',
    );
  });

  test('sans réponse, la colonne reste nulle et non zéro', () async {
    // L'étape est facultative. « Je n'ai pas répondu » et « je ne fais aucun
    // direct » ne se disent pas pareil, et une fiche qui annoncerait
    // « 0 séance par semaine » serait pire qu'une fiche qui n'en parle pas.
    await teachers.setDeclaredProfile(
      teacherId: 't_1',
      subjectIds: const [],
      levelIds: const [],
      serviceTypes: const ['HOME'],
    );

    final row = await ligne();
    expect(row.liveSessionsPerWeek, isNull);
    expect(row.liveDays, '');
  });
}
