import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';
// `isNull` et `isNotNull` existent des deux cotes : ici ce sont les
// matchers de test qu'on veut, pas les operateurs SQL de Drift.
import 'package:drift/drift.dart' hide isNotNull, isNull;
import 'package:drift/native.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/data/local/database/app_database.dart';
import 'package:veriprof/data/local/seed/database_seeder.dart';
import 'package:veriprof/domain/entities/onboarding_spec.dart';
import 'package:veriprof/presentation/controllers/onboarding_flow_controller.dart';
import 'package:veriprof/presentation/providers/core_providers.dart';

/// Le catalogue embarqué change-t-il sans que la version du seed bouge ?
///
/// --- Pourquoi ce fichier existe -------------------------------------------
///
/// Signalé le 21/10 : « Primaire : les classes de 1ère à 6ème année ne
/// s'affichent pas durant la création de compte. »
///
/// Les six années étaient pourtant partout : dans `shared/seed/catalog.json`,
/// dans la copie embarquée de l'APK, dans la base en ligne, et la
/// spécification du parcours ouvrait bien l'étape de la classe pour le
/// primaire. Le web les affichait — vérifié écran par écran. Le mobile, non.
///
/// La différence est le seul endroit où les deux clients ne lisent pas la
/// même chose au même moment : le web relit `catalog.json` à chaque
/// chargement, le mobile le recopie **une fois** dans SQLite et ne recommence
/// que si `DatabaseSeeder.seedVersion` a changé. Le 11/10, les six classes
/// sont entrées dans l'asset ; la version est restée à `7`. Sur un téléphone
/// qui avait déjà ouvert l'application — c'est-à-dire sur tous les
/// téléphones de test, l'APK s'installant par-dessus le précédent — le seed
/// n'a pas repassé, et la liste est restée celle d'avant.
///
/// Le commentaire au-dessus de `seedVersion` annonçait déjà la panne mot pour
/// mot : « sans cela, une classe ajoutée n'apparaît jamais sur une
/// installation existante ». Une consigne écrite ne tient pas : elle demande
/// qu'on s'en souvienne au moment précis où on a la tête dans un fichier de
/// données de six mille lignes. Les deux épreuves ci-dessous ne demandent
/// rien à personne.
///
/// Pourquoi la suite ne l'a pas vu : chaque test de `seed_test.dart` part
/// d'une base vide, donc le verrou de version ne se déclenche jamais. Un seed
/// n'est jamais testé là où il casse — à la deuxième installation.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  /// Ce que le seed recopie dans SQLite, et rien d'autre.
  ///
  /// L'empreinte ne porte pas sur le fichier entier, et c'est voulu :
  /// `stages` y vit aussi, mais il est relu a chaque ouverture par
  /// `core/curriculum/stages.dart` et n'a jamais besoin d'un changement de
  /// version. Une empreinte du fichier complet reclamerait un numero de plus
  /// pour une virgule dans `stages` — et une epreuve qui crie au loup finit
  /// par etre contournee d'un coup de copier-coller, ce qui est exactement
  /// la facon dont ce verrou-ci echouerait.
  const copiesParLeSeed = {
    'assets/seed/catalog.json': [
      'demoTeachers',
      'institutions',
      'jobs',
      'levels',
      'promotions',
      'subjects',
      'tests',
      'tutoringServices',
      'videoCourses',
    ],
    'assets/curriculum/guinea.json': ['filieres'],
  };

  /// L'empreinte de ces parties, au dernier changement de version.
  ///
  /// A mettre a jour **en meme temps** que `seedVersion`, et uniquement comme
  /// ca : si la donnee change, l'empreinte change, et le seul moyen de
  /// refaire passer cette epreuve est de bouger la version — le geste qui
  /// manquait le 11/10.
  const empreintes = {
    // La 12 : six matieres ont retrouve leurs accents (« Mathématiques »).
    '12': {
      'assets/seed/catalog.json':
          'e1d257cb144b15c6eb88b960d34bab55b7899a3f1eb6b7ecb410c1ad6dff8648',
      'assets/curriculum/guinea.json':
          'bc3270af7af1d9cbf390ebcd80952179f7369b4fa90a0d85d6ea87e889149322',
    },
    // La 11 : les etablissements et les offres d emploi ont cesse d etre
    // semes le 26/10, et un nettoyage les retire des appareils deja semes.
    // Les fichiers de donnees n ont pas change.
    '11': {
      'assets/seed/catalog.json':
          'db1725470b08b61b11691ed102399a801be3fef2df399022385e28dc5ecbf41d',
      'assets/curriculum/guinea.json':
          'bc3270af7af1d9cbf390ebcd80952179f7369b4fa90a0d85d6ea87e889149322',
    },
    // La 10 aussi : le 25/10, les professeurs de demonstration ont cesse
    // d etre semes et un nettoyage les retire des appareils deja semes.
    // Aucun fichier de donnees n a change — seule la version monte, pour
    // declencher ce nettoyage.
    '10': {
      'assets/seed/catalog.json':
          'db1725470b08b61b11691ed102399a801be3fef2df399022385e28dc5ecbf41d',
      'assets/curriculum/guinea.json':
          'bc3270af7af1d9cbf390ebcd80952179f7369b4fa90a0d85d6ea87e889149322',
    },
    // La 9 porte les memes empreintes que la 8, et c'est juste : le 25/10 le
    // semeur a cesse de poser les cours et promotions de demonstration, mais
    // **aucun fichier de donnees n'a change**. La version monte pour une
    // autre raison — declencher le nettoyage des appareils deja semes, que
    // `seedIfNeeded` ne fait qu'au changement de version.
    //
    // C'est le seul cas ou deux versions partagent une empreinte : la borne
    // de cette table est la donnee embarquee, pas le code du semeur.
    '9': {
      'assets/seed/catalog.json':
          'db1725470b08b61b11691ed102399a801be3fef2df399022385e28dc5ecbf41d',
      'assets/curriculum/guinea.json':
          'bc3270af7af1d9cbf390ebcd80952179f7369b4fa90a0d85d6ea87e889149322',
    },
    '8': {
      'assets/seed/catalog.json':
          'db1725470b08b61b11691ed102399a801be3fef2df399022385e28dc5ecbf41d',
      'assets/curriculum/guinea.json':
          'bc3270af7af1d9cbf390ebcd80952179f7369b4fa90a0d85d6ea87e889149322',
    },
  };

  String empreinteDe(String chemin) {
    final contenu =
        jsonDecode(File(chemin).readAsStringSync()) as Map<String, dynamic>;
    // Les cles sont triees : reordonner le fichier sans en changer le fond ne
    // doit pas reclamer une version.
    final cles = [...copiesParLeSeed[chemin]!]..sort();
    final extrait = {for (final c in cles) c: contenu[c]};
    return sha256.convert(utf8.encode(jsonEncode(extrait))).toString();
  }

  test('la liste des parties suivies couvre tout ce que le seed lit', () {
    // Sans cette epreuve, ajouter `_seedContests(catalog['contests'])` au
    // seeder laisserait sa donnee hors de l'empreinte : le verrou tiendrait
    // sur neuf listes et laisserait passer la dixieme, en silence.
    final source = File(
      'lib/data/local/seed/database_seeder.dart',
    ).readAsStringSync();

    for (final entree in copiesParLeSeed.entries) {
      final variable = entree.key.contains('curriculum')
          ? 'curriculum'
          : 'catalog';
      final lues = RegExp(
        variable + r"\['([a-zA-Z]+)'\]",
      ).allMatches(source).map((m) => m.group(1)!).toSet();
      expect(
        lues.difference(entree.value.toSet()),
        isEmpty,
        reason:
            'le seed lit des parties de ${entree.key} que l’empreinte ne '
            'couvre pas : un changement dedans n’atteindrait aucune '
            'installation existante sans que rien ne le signale. '
            'Ajoutez-les a `copiesParLeSeed`, puis mettez l’empreinte a jour.',
      );
    }
  });

  test('la donnee embarquee correspond a la version du seed', () {
    final attendu = empreintes[DatabaseSeeder.seedVersion];
    expect(
      attendu,
      isNotNull,
      reason:
          'seedVersion vaut « ${DatabaseSeeder.seedVersion} » et aucune '
          'empreinte n’est enregistree pour cette version. Ajoutez-la dans '
          'test/seed_version_test.dart.',
    );

    for (final chemin in copiesParLeSeed.keys) {
      final empreinte = empreinteDe(chemin);
      expect(
        empreinte,
        attendu![chemin],
        reason:
            'ce que le seed recopie de $chemin a change depuis la version '
            '« ${DatabaseSeeder.seedVersion} ».\n'
            'Sans incrementer DatabaseSeeder.seedVersion, ce changement '
            'n’atteindra AUCUNE installation existante : la base locale garde '
            'son referentiel, et l’ecran affiche une liste d’avant sans rien '
            'signaler.\n'
            'Incrementez seedVersion, decrivez le changement dans son '
            'commentaire, puis enregistrez ici :\n'
            '  $chemin -> $empreinte',
      );
    }
  });

  test('une installation existante au référentiel périmé se répare', () async {
    final db = AppDatabase.forTesting(NativeDatabase.memory());
    addTearDown(db.close);

    // L'état d'un téléphone du 11/10 : le seed a déjà tourné, et le
    // référentiel qu'il a laissé ne connaît pas les six années du primaire.
    await DatabaseSeeder(db).seedIfNeeded();
    await (db.delete(db.levels)..where((t) => t.cycle.equals('PRIMAIRE'))).go();
    await db.writeMeta('seed_version', '7');

    final avant = await (db.select(
      db.levels,
    )..where((t) => t.cycle.equals('PRIMAIRE'))).get();
    expect(avant, isEmpty, reason: 'la mise en situation doit partir du vide');

    // Le lancement suivant, après mise à jour de l'APK.
    await DatabaseSeeder(db).seedIfNeeded();

    final apres =
        await (db.select(db.levels)..where(
              (t) => t.cycle.equals('PRIMAIRE') & t.grouping.equals(false),
            ))
            .get();
    expect(
      apres.map((l) => l.name),
      containsAll(<String>[
        '1ère année',
        '2ème année',
        '3ème année',
        '4ème année',
        '5ème année',
        '6ème année',
      ]),
      reason:
          'un parent d’élève de CE2 ne peut pas dire la classe de son enfant',
    );
  });

  test('le seed ne repasse pas quand la version est à jour', () async {
    // L'autre moitié du verrou : s'il repassait à chaque ouverture, il
    // écraserait à chaque fois ce que l'utilisateur a modifié localement.
    final db = AppDatabase.forTesting(NativeDatabase.memory());
    addTearDown(db.close);

    await DatabaseSeeder(db).seedIfNeeded();
    await (db.delete(db.levels)..where((t) => t.id.equals('lvl_1'))).go();
    await DatabaseSeeder(db).seedIfNeeded();

    final rangee = await (db.select(
      db.levels,
    )..where((t) => t.id.equals('lvl_1'))).getSingleOrNull();
    expect(
      rangee,
      isNull,
      reason:
          'le seed a repassé alors que la version n’avait pas changé — '
          'il écrasera les données locales à chaque ouverture',
    );
  });

  test('un parent du primaire se voit proposer les six annees', () async {
    /*
     * La chaîne complète, et non la base seule.
     *
     * L'épreuve précédente prouve que les six rangées arrivent dans SQLite.
     * Celle-ci les suit jusqu'à la liste que le parent voit, parce que trois
     * maillons séparent l'une de l'autre et que chacun a déjà été la cause
     * d'une liste vide sur ce projet :
     *
     *   1. `levels()` écarte les en-têtes de cycle — si « 1ère année » était
     *      marquée `grouping`, elle disparaîtrait ici ;
     *   2. le contrôleur pose `groups: l.cycles`, dérivé de la colonne
     *      `cycle` au singulier. Le site avait posé `group` au singulier et
     *      `category` au lieu du cycle : le filtre ne retirait rien, et un
     *      professeur de primaire se voyait proposer « Master 2 » ;
     *   3. `optionsFilter` compare ces `groups` au palier choisi. Une option
     *      sans `groups` passe toujours — donc une erreur à l'étape 2 se
     *      traduit par trop d'options, pas par zéro.
     *
     * Le symptôme du 21/10 était l'inverse : zéro option. Les deux bouts du
     * défaut sont donc tenus.
     */
    final db = AppDatabase.forTesting(NativeDatabase.memory());
    addTearDown(db.close);
    await DatabaseSeeder(db).seedIfNeeded();

    // Le vrai resolveur, et non une copie de ses trois lignes : un test qui
    // reimplemente ce qu'il verifie passe encore le jour ou le code change.
    final conteneur = ProviderContainer(
      overrides: [databaseProvider.overrideWithValue(db)],
    );
    addTearDown(conteneur.dispose);
    final options = await conteneur.read(
      onboardingOptionsProvider('levels').future,
    );

    final spec = OnboardingFlowSpec.fromJson(
      jsonDecode(
            File(
              'assets/onboarding/student_onboarding.json',
            ).readAsStringSync(),
          )
          as Map<String, dynamic>,
    );
    final champ = spec.steps.firstWhere((s) => s.id == 'level_class');
    expect(
      champ.optionsFilter,
      isNotNull,
      reason:
          'sans filtre, la question de la classe proposerait « Master 2 » a '
          'un eleve de 3eme annee',
    );

    final proposees = champ.optionsFilter!
        .apply(options, {'level_stage': 'PRIMAIRE'})
        .map((o) => o.label)
        .toList();

    expect(
      proposees,
      containsAllInOrder(<String>[
        '1ère année',
        '2ème année',
        '3ème année',
        '4ème année',
        '5ème année',
        '6ème année',
      ]),
      reason: 'c’est la liste que le parent voit après « Écolier »',
    );

    // Et rien d'un autre palier : une liste trop longue est l'autre facon
    // dont ce filtre a deja echoue.
    expect(proposees, isNot(contains('Terminale')));
    expect(proposees, isNot(contains('Master 2')));
    // « Primaire » est un en-tete de cycle, pas une classe a cocher.
    expect(proposees, isNot(contains('Primaire')));
  });
}
