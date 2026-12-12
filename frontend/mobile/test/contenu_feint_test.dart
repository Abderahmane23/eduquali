import 'dart:convert';
import 'dart:io';

import 'package:drift/drift.dart' hide isNotNull, isNull;
import 'package:drift/native.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/data/local/database/app_database.dart';
import 'package:veriprof/data/local/seed/database_seeder.dart';

/// Le contenu de démonstration quitte l'appareil, et pas seulement le code.
///
/// --- Le piège que ce fichier garde ---------------------------------------
///
/// `seedIfNeeded` ne resème que si `seedVersion` a changé, et chaque `_seedX`
/// emploie `insertAllOnConflictUpdate` : il **insère ou met à jour**, jamais
/// ne supprime.
///
/// Donc retirer l'appel à `_seedVideoCourses` fait que les installations
/// **neuves** n'ont plus les faux cours, et que **les anciennes les gardent à
/// vie**. Or l'APK s'installe par-dessus le précédent — la base locale
/// survit, c'est tout son intérêt — donc le cas courant est précisément celui
/// qui ne serait pas corrigé.
///
/// C'est la forme de panne la plus coûteuse de ce dépôt : une correction qui
/// marche sur une installation neuve et pas sur celle de l'utilisateur. Rien
/// dans le code ne la montre, et une relecture ne l'attrape pas.
void main() {
  // Le semeur lit `assets/seed/catalog.json` par `rootBundle` : sans
  // l'amorce, l'appel echoue sur un chargeur d'actifs absent.
  TestWidgetsFlutterBinding.ensureInitialized();

  late AppDatabase db;

  setUp(() => db = AppDatabase.forTesting(NativeDatabase.memory()));
  tearDown(() => db.close());

  /// Les identifiants que `catalog.json` nomme comme étant de la
  /// démonstration.
  List<String> idsDe(String cle) {
    final brut =
        jsonDecode(File('assets/seed/catalog.json').readAsStringSync())
            as Map<String, dynamic>;
    return [
      for (final ligne in (brut[cle] as List<dynamic>? ?? const []))
        if (ligne is Map<String, dynamic> && ligne['id'] is String)
          ligne['id'] as String,
    ];
  }

  test('le fichier nomme toujours ce qui fut de la démonstration', () {
    /*
     * Le nettoyage supprime **par identifiant**, lus dans ce fichier. S'il
     * cessait de les nommer, le nettoyage ne supprimerait plus rien — en
     * silence, et sur les appareils de tous ceux qui ont déjà installé.
     */
    expect(
      idsDe('videoCourses'),
      isNotEmpty,
      reason:
          'catalog.json ne nomme plus aucun cours de démonstration : le '
          'nettoyage des appareils déjà semés ne supprime donc plus rien',
    );
  });

  test('le semis ne pose plus ni cours ni promotion', () async {
    /*
     * On sème pour de vrai, dans une base en mémoire, et on regarde ce qui
     * est dedans. Lire le code du semeur dirait seulement que l'appel a
     * disparu ; ça ne dirait pas qu'aucun autre chemin ne les insère.
     */
    await DatabaseSeeder(db).seedIfNeeded();

    expect(
      await db.select(db.videoCourses).get(),
      isEmpty,
      reason: 'un cours de démonstration est encore semé',
    );
    expect(
      await db.select(db.promotions).get(),
      isEmpty,
      reason: 'une promotion de démonstration est encore semée',
    );
  });

  test('le référentiel, lui, est toujours là', () async {
    /*
     * La moitié qui compte. « Retirer toutes les données de démonstration »
     * ne veut pas dire vider le jeu embarqué : matières, classes et villes
     * sont un **référentiel**, pas de la démonstration — `SOURCES.md` le dit,
     * « ça ne change pas ».
     *
     * Les retirer reproduirait le défaut du lot 2, où les six années du
     * primaire ne s'affichaient pas : un parent bloqué à l'inscription, sur
     * un écran qui a l'air de charger.
     */
    await DatabaseSeeder(db).seedIfNeeded();

    expect(await db.select(db.subjects).get(), isNotEmpty);
    expect(await db.select(db.levels).get(), isNotEmpty);
  });

  test(
    'un appareil déjà semé est nettoyé, et ses brouillons survivent',
    () async {
      /*
     * **L'épreuve qui compte**, et elle reproduit la vraie séquence : un
     * appareil qui tourne en version 8 — faux cours en base — reçoit l'APK
     * de la version 9.
     *
     * On ne peut pas poser les faux cours avant de semer : `video_courses`
     * référence `teachers`, et les professeurs arrivent avec le semis. La
     * première version de ce test le faisait et échouait sur une contrainte
     * de clé étrangère — l'état qu'elle construisait n'existe sur aucun
     * appareil.
     *
     * Donc : on sème, on repose les faux cours comme la version 8 les
     * avait, on remet le drapeau à « 8 », et on sème à nouveau. C'est
     * exactement ce que vit le téléphone de quelqu'un qui installe
     * par-dessus.
     */
      await DatabaseSeeder(db).seedIfNeeded();

      /*
     * Un professeur a nous, cree ici.
     *
     * Il venait du semis — « il existe, puisque les professeurs de
     * demonstration sont toujours semes ». Ils ne le sont plus depuis le
     * 25/10 : la recherche lit le serveur, et trente professeurs inventes
     * dans la base locale n ont plus de raison d etre.
     *
     * L epreuve cree donc le sien, et c est mieux ainsi — elle ne dependait
     * pas de ce professeur-la, elle dependait de l existence d un professeur
     * quelconque. Une epreuve qui s appuie sur le jeu de demonstration tombe
     * chaque fois qu on y touche.
     *
     * L utilisateur d abord : `teachers.user_id` le reference.
     */
      await db
          .into(db.users)
          .insert(
            UsersCompanion.insert(
              id: 'user_test',
              role: 'teacher',
              phone: '620000000',
            ),
          );
      await db
          .into(db.teachers)
          .insert(
            TeachersCompanion.insert(id: 'tch_test', userId: 'user_test'),
          );
      const unProf = 'tch_test';

      final feints = idsDe('videoCourses');
      expect(
        feints.length,
        greaterThanOrEqualTo(2),
        reason: 'trop peu pour ce test',
      );

      for (final id in [...feints, 'vc_le_mien']) {
        await db
            .into(db.videoCourses)
            .insert(
              VideoCoursesCompanion.insert(
                id: id,
                teacherId: unProf,
                title: 'Titre',
                levelIds: const Value(''),
                price: const Value(0),
                videoPaths: const Value(''),
              ),
            );
      }

      // L'appareil se croit en version 8 : c'est ce qui déclenche le semis, et
      // donc le nettoyage.
      await db.writeMeta('seed_version', '8');
      await DatabaseSeeder(db).seedIfNeeded();

      final restants = (await db.select(db.videoCourses).get())
          .map((c) => c.id)
          .toList();

      expect(
        restants,
        ['vc_le_mien'],
        reason:
            'soit les faux cours survivent au nettoyage — et ils resteraient '
            'sur l’appareil de tous ceux qui ont déjà installé — soit le '
            'nettoyage a emporté le brouillon du professeur, ce qui est pire',
      );
    },
  );
}
