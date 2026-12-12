import 'dart:io';
import 'dart:convert';
import 'package:drift/drift.dart' show Value;
import 'package:drift/native.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/data/local/database/app_database.dart';
import 'package:veriprof/data/local/seed/database_seeder.dart';

/// Premier lancement sur un téléphone neuf.
///
/// L'APK circule par Bluetooth et Xender : chaque installation part d'une
/// base vide, sans serveur. Ce que le seed n'apporte pas, le testeur ne le
/// voit jamais.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late AppDatabase db;

  setUp(() async {
    db = AppDatabase.forTesting(NativeDatabase.memory());
    await DatabaseSeeder(db).seedIfNeeded();
  });

  tearDown(() => db.close());

  test('la Terminale est chargée', () async {
    final levels = await db.select(db.levels).get();
    expect(levels.map((l) => l.name), contains('Terminale'));
  });

  test('le semis ne pose plus de professeur de démonstration', () async {
    /*
     * --- Ce que ce test affirmait, et pourquoi ce n'est plus vrai -------
     *
     * « Un parent trouve des professeurs à réserver » : il vérifiait que
     * `tch_mamadou` avait une offre de cours à domicile, que les trente
     * professeurs de démonstration étaient semés, et que **chacun** avait au
     * moins une offre — « sans offre, il est invisible côté famille, et la
     * moitié de la liste manquerait là où elle compte le plus ».
     *
     * Le raisonnement était juste et sa prémisse a disparu. Le 25/10, la
     * recherche de professeurs est passée au serveur — `GET /teachers`,
     * quarante-quatre professeurs **réels** — et les trente inventés ont
     * cessé d'être semés. Une famille de Conakry voyait jusque-là des noms
     * qu'elle pouvait ouvrir et jamais contacter.
     *
     * Le test ne disparaît pas : il affirme maintenant le fait inverse, et
     * c'est ce fait qu'il faut garder. Un semis qui recommencerait à poser
     * des professeurs les ferait réapparaître à côté des vrais, dans la même
     * liste, sans aucun moyen de les distinguer.
     */
    final professeurs = await db.select(db.teachers).get();
    expect(
      professeurs,
      isEmpty,
      reason:
          'des professeurs de démonstration sont semés : ils apparaîtront à '
          'côté des vrais, dans la même liste, et une famille ne pourra pas '
          'les distinguer',
    );

    final offres = await db.select(db.tutoringServices).get();
    expect(
      offres,
      isEmpty,
      reason: 'des offres de cours à domicile sans professeur derrière',
    );

    // Le référentiel, lui, est toujours là : c'est la moitié qui compte.
    // `SOURCES.md` : « matières, classes, villes : ça ne change pas ».
    expect(await db.select(db.subjects).get(), isNotEmpty);
    expect(await db.select(db.levels).get(), isNotEmpty);
  });

  /*
   * =======================================================================
   * SQLITE 787 AU LANCEMENT — reproduit ici avant d'etre corrige
   * =======================================================================
   *
   * Le 30/10, l'application ne demarrait plus :
   *
   *     SqliteException(787): FOREIGN KEY constraint failed
   *     delete from video_courses where id in (…)
   *
   * Le nettoyage du contenu de demonstration supprimait `video_courses` **en
   * premier**, avec ce commentaire : « Pas de chapitres a supprimer :
   * `_seedVideoCourses` n'insere que dans `video_courses` ».
   *
   * C'etait vrai du SEMIS, et faux de la BASE. Un chapitre n'arrive pas que
   * par le semis — `course_content_repository` en ecrit en lisant le serveur,
   * et un achat arrive par la famille. Des qu'une de ces lignes pointait vers
   * un cours de demonstration, la suppression levait, la transaction du semis
   * annulait **tout** (y compris le referentiel), le drapeau n'etait pas
   * ecrit, et le lancement suivant refaisait exactement la meme chose.
   *
   * Un etat qui ne se repare pas tout seul, sur un APK qui circule par
   * Bluetooth.
   *
   * Cette epreuve recree la condition : un cours de demonstration avec un
   * chapitre et un achat accroches.
   */
  test(
    'UN COURS DE DEMONSTRATION ENCORE REFERENCE NE BLOQUE PAS LE SEMIS',
    () async {
      final demo = catalogue('videoCourses').first as Map<String, dynamic>;
      final coursId = demo['id'] as String;

      /*
     * La chaine entiere, parce que chaque maillon est une cle etrangere :
     * un cours exige un professeur, qui exige un compte. L'ecrire en entier
     * est aussi ce qui rend l'epreuve fidele — c'est l'etat d'un vrai
     * telephone, pas un cours en l'air.
     */
      await db
          .into(db.users)
          .insertOnConflictUpdate(
            UsersCompanion.insert(
              id: 'usr_essai_787',
              role: 'TEACHER',
              phone: '620000787',
            ),
          );
      await db
          .into(db.teachers)
          .insertOnConflictUpdate(
            TeachersCompanion.insert(
              id: 'tch_essai_787',
              userId: 'usr_essai_787',
            ),
          );

      // On remet le cours que le semis precedent a retire, et on l'accroche.
      await db
          .into(db.videoCourses)
          .insertOnConflictUpdate(
            VideoCoursesCompanion.insert(
              id: coursId,
              teacherId: 'tch_essai_787',
              title: 'Cours d’essai',
            ),
          );

      await db
          .into(db.courseChapters)
          .insertOnConflictUpdate(
            CourseChaptersCompanion.insert(
              id: 'ch_essai_787',
              courseId: coursId,
              title: 'Chapitre d’essai',
              position: const Value(1),
            ),
          );

      /*
     * Le drapeau est remis a zero pour que le semis retourne, nettoyage
     * compris. Sans cela `seedIfNeeded` sort tout de suite et l'epreuve ne
     * verifierait rien.
     */
      await db.writeMeta('seed_version', '0');

      // Avant la correction : SqliteException(787) ici meme.
      await DatabaseSeeder(db).seedIfNeeded();

      // Le cours est parti, et son chapitre avec.
      final cours = await (db.select(
        db.videoCourses,
      )..where((t) => t.id.equals(coursId))).get();
      expect(cours, isEmpty, reason: 'le cours de demonstration devait partir');

      final chapitres = await (db.select(
        db.courseChapters,
      )..where((t) => t.id.equals('ch_essai_787'))).get();
      expect(
        chapitres,
        isEmpty,
        reason: 'le chapitre devait partir avec son cours, pas rester orphelin',
      );

      /*
     * Et le referentiel est la : c'est la moitie qui compte.
     *
     * C'est ce qui disparaissait avant la correction — la transaction
     * annulait le semis entier a cause d'un menage facultatif.
     */
      expect(await db.select(db.subjects).get(), isNotEmpty);
      expect(await db.select(db.levels).get(), isNotEmpty);
    },
  );

  test('relancer le seed ne duplique rien', () async {
    final avant = (await db.select(db.tutoringServices).get()).length;
    await DatabaseSeeder(db).seedIfNeeded();
    expect(await db.select(db.tutoringServices).get(), hasLength(avant));
  });
}

/// Une liste du catalogue de demonstration, lue a la source.
///
/// Les tests comparent a ce fichier plutot qu'a des chiffres recopies : c'est
/// lui qui decide, et un litteral finit toujours par le contredire.
List<dynamic> catalogue(String cle) {
  final brut = File('assets/seed/catalog.json').readAsStringSync();
  return (jsonDecode(brut) as Map<String, dynamic>)[cle] as List<dynamic>;
}
