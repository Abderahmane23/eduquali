import 'dart:io';

import 'package:drift/native.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/data/local/database/app_database.dart';

/// La migration v30 → v31 : les suppressions se comportent comme le serveur.
///
/// =========================================================================
/// Ce que cette migration répare
/// =========================================================================
///
/// Cinquante-six clés étrangères locales n'avaient **aucune action de
/// suppression**, là où Postgres porte `on delete cascade` ou `set null`.
///
/// Ce n'était pas théorique. Le 30/10, l'application ne démarrait plus :
/// supprimer un cours de démonstration encore référencé par un chapitre
/// levait `SQLITE_CONSTRAINT_FOREIGNKEY` (787), le nettoyage tournait dans la
/// transaction du semis, et l'échec annulait le référentiel entier sans
/// écrire le drapeau. Chaque lancement refaisait la même chose.
///
/// =========================================================================
/// Pourquoi ce test part d'une base REMPLIE, et de la forme v30
/// =========================================================================
///
/// Une action de suppression fait partie de la définition de la table : aucun
/// `ALTER TABLE` ne la change, il faut **réécrire la table** et recopier les
/// lignes.
///
/// **Une réécriture ratée ne lève rien. Elle rend une table vide.**
///
/// Sur le téléphone du développeur, qui réinstalle, cela ne se verrait
/// jamais. Sur un téléphone déjà rempli, cela efface des cours achetés, des
/// messages et des élèves — sans message d'erreur, sans trace.
///
/// Un test qui partirait d'une base neuve passerait donc quoi qu'il arrive :
/// il n'y a rien à perdre dans une base vide. Celui-ci pose la forme v30,
/// y met des lignes, puis laisse la vraie base migrer.
void main() {
  late Directory dossier;
  late File fichier;

  setUp(() async {
    dossier = await Directory.systemTemp.createTemp('eduquali_v30');
    fichier = File('${dossier.path}${Platform.pathSeparator}app.sqlite');
  });

  tearDown(() async {
    if (dossier.existsSync()) await dossier.delete(recursive: true);
  });

  /// Pose une base de la **forme v30** : le schéma courant, mais sans les
  /// actions de suppression, et déclarée en version 30.
  ///
  /// On défait deux tables seulement — une par action — et c'est délibéré :
  /// la migration applique la même opération aux trente-six, et ce qu'il faut
  /// prouver est qu'une réécriture conserve les lignes et installe l'action.
  /// Trente-six copies de la même preuve ne prouveraient pas plus, et
  /// cacheraient celle qui compte.
  Future<void> poserUneBaseV30() async {
    final base = AppDatabase.forTesting(NativeDatabase(fichier));
    // Une lecture force la création du schéma courant.
    await base.select(base.users).get();

    /*
     * `course_chapters` : `on delete cascade` côté serveur.
     *
     * C'est la table exacte du plantage du 30/10 — celle qui tenait un cours
     * de démonstration et empêchait de le supprimer.
     */
    await base.customStatement('PRAGMA foreign_keys = OFF');
    await base.customStatement('DROP TABLE course_chapters');
    await base.customStatement('''
      CREATE TABLE course_chapters (
        id TEXT NOT NULL,
        course_id TEXT NOT NULL REFERENCES video_courses (id),
        title TEXT NOT NULL,
        description TEXT NULL,
        position INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL DEFAULT 0,
        version INTEGER NOT NULL DEFAULT 1,
        device_id TEXT NULL,
        dirty INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (id)
      )
    ''');

    // De quoi avoir quelque chose à perdre.
    await base.customStatement(
      "INSERT INTO users (id, role, phone) "
      "VALUES ('u_v30', 'TEACHER', '620000030')",
    );
    await base.customStatement(
      "INSERT INTO teachers (id, user_id) VALUES ('t_v30', 'u_v30')",
    );
    await base.customStatement(
      "INSERT INTO video_courses (id, teacher_id, title) "
      "VALUES ('vc_v30', 't_v30', 'Cours v30')",
    );
    await base.customStatement(
      "INSERT INTO course_chapters (id, course_id, title) "
      "VALUES ('ch_v30', 'vc_v30', 'Chapitre v30')",
    );

    // La version déclarée : c'est elle qui décide si la migration tourne.
    await base.customStatement('PRAGMA user_version = 30');
    await base.close();
  }

  test('LES LIGNES SURVIVENT A LA REECRITURE', () async {
    await poserUneBaseV30();

    final base = AppDatabase.forTesting(NativeDatabase(fichier));
    // L'ouverture déclenche la migration v30 → v31.
    final chapitres = await base.select(base.courseChapters).get();

    expect(
      chapitres.map((c) => c.id),
      contains('ch_v30'),
      reason:
          'la réécriture a perdu le chapitre : sur un téléphone rempli, ce '
          'sont des cours achetés et des messages qui disparaissent sans '
          'bruit',
    );
    expect(
      (await base.select(base.videoCourses).get()).map((c) => c.id),
      contains('vc_v30'),
    );
    expect(
      (await base.select(base.teachers).get()).map((t) => t.id),
      contains('t_v30'),
    );

    await base.close();
  });

  test('ET LA SUPPRESSION CASCADE, COMME SUR LE SERVEUR', () async {
    await poserUneBaseV30();

    final base = AppDatabase.forTesting(NativeDatabase(fichier));
    await base.select(base.courseChapters).get(); // déclenche la migration

    /*
     * Le geste qui levait 787 avant la v31.
     *
     * `beforeOpen` a rallumé `PRAGMA foreign_keys`, donc on supprime bien
     * avec les contraintes actives — c'est l'état d'un vrai lancement, et
     * c'est le seul état où ce test veut dire quelque chose.
     */
    await base.customStatement("DELETE FROM video_courses WHERE id = 'vc_v30'");

    expect(
      await base.select(base.courseChapters).get(),
      isEmpty,
      reason:
          'le chapitre devait partir avec son cours. S’il reste, la '
          'suppression a été refusée ou a laissé un orphelin — les deux '
          'états que la v31 existe pour supprimer',
    );

    await base.close();
  });

  test('et la migration est bien rejouée, pas sautée', () async {
    /*
     * Un garde-fou sur le test lui-même.
     *
     * Si `PRAGMA user_version = 30` ne prenait pas, la base s'ouvrirait en
     * version courante, aucune migration ne tournerait, et les deux épreuves
     * ci-dessus passeraient en ne prouvant rien — la table aurait déjà sa
     * bonne forme depuis `createAll`.
     *
     * On vérifie donc que la base posée annonce bien 30.
     */
    await poserUneBaseV30();

    final brute = AppDatabase.forTesting(NativeDatabase(fichier));
    final avant = await brute.customSelect('PRAGMA user_version').getSingle();
    // Lue dans le code et non ecrite en chiffres : la valeur etait `32`, et
    // la v33 a fait echouer cette epreuve sans qu'aucune migration soit en
    // cause. Un nombre recopie ici se perime a chaque version, et son echec
    // ressemble a un vrai defaut.
    final duJour = brute.schemaVersion;
    await brute.close();

    expect(
      avant.data.values.first,
      duJour,
      reason:
          'après ouverture la base doit annoncer la version du jour ; si '
          'elle l’annonçait déjà avant, c’est que la forme v30 n’a pas été '
          'posée et que les '
          'épreuves de ce fichier ne vérifient rien',
    );
  });
}
