import 'dart:convert';
import 'dart:io';

import 'package:drift/native.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/core/network/network_status_service.dart';
import 'package:veriprof/core/security/secure_store.dart';
import 'package:veriprof/data/local/database/app_database.dart';
import 'package:veriprof/data/local/seed/database_seeder.dart';
import 'package:veriprof/core/network/api_client.dart';
import 'package:veriprof/data/remote/sync_api.dart';
import 'package:veriprof/data/sync/sync_engine.dart';
import 'package:veriprof/domain/entities/onboarding_spec.dart';
import 'package:veriprof/presentation/controllers/onboarding_flow_controller.dart';
import 'package:veriprof/presentation/providers/core_providers.dart';
import 'package:veriprof/presentation/screens/onboarding/signup_completion.dart';

/// L'inscription, de bout en bout, comme sur l'APK.
///
/// Le testeur du 20/09 rapporte « l'inscription ne marche pas du tout ». Les
/// tests existants vérifiaient les morceaux ; celui-ci refait le trajet
/// complet — parcourir le JSON, répondre à chaque question obligatoire,
/// créer le compte — sur la base réellement semée.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late AppDatabase db;
  late ProviderContainer container;

  setUp(() async {
    db = AppDatabase.forTesting(NativeDatabase.memory());
    await DatabaseSeeder(db).seedIfNeeded();

    final network = NetworkStatusService();
    container = ProviderContainer(
      overrides: [
        databaseProvider.overrideWithValue(db),
        secureStoreProvider.overrideWithValue(SecureStore()),
        networkServiceProvider.overrideWithValue(network),
        syncEngineProvider.overrideWithValue(
          SyncEngine(
            database: db,
            network: network,
            api: SyncApi(buildApiClient(() async => null)),
            deviceId: 'test',
          ),
        ),
      ],
    );
  });

  tearDown(() async {
    container.dispose();
    await db.close();
  });

  OnboardingFlowSpec load(String name) => OnboardingFlowSpec.fromJson(
    jsonDecode(File('assets/onboarding/$name.json').readAsStringSync())
        as Map<String, dynamic>,
  );

  void answerSteps(
    List<OnboardingStep> steps,
    Map<String, dynamic> answers,
    List<Map<String, dynamic>> regions,
    List<LevelRow> levels,
    List<SubjectRow> subjects,
    List<FiliereRow> filieres,
  ) {
    /*
     * Une vraie classe, et le palier qui va avec.
     *
     * Le palier était répondu « OUI » — la branche par défaut, faute de savoir
     * quoi faire d'`optionsSource: 'stages'`. Or l'étape « En quelle classe ? »
     * ne s'affiche que si le palier vaut COLLEGE, LYCEE ou SUPERIEUR : elle
     * restait donc invisible, la classe n'était jamais répondue, et le parcours
     * passait quand même puisqu'une étape cachée n'a rien à valider.
     *
     * Les deux réponses doivent s'accorder, sinon `optionsFilter` ne propose
     * aucune classe du palier choisi.
     */
    final classe = levels.firstWhere(
      (l) => !l.grouping && l.cycle.isNotEmpty,
      orElse: () => levels.first,
    );

    for (final step in steps) {
      switch (step.type) {
        case StepType.form:
          for (final field in step.fields) {
            if (!field.required) continue;
            // Un champ de cases cochées rend une **liste**, et c'est tout
            // l'écart qu'il faut imiter : lui écrire la valeur seule — ce
            // que faisait la branche suivante, les sept jours portant leurs
            // options — donnait une chaîne là où l'écran produit une liste,
            // et le contrôle levait au lieu de refuser.
            if (field.type == FieldType.days) {
              answers[field.id] = [field.options.first.value];
              continue;
            }
            // Un champ qui porte ses propres options est une liste
            // déroulante : y écrire « Valeur work_days » n'est pas une
            // réponse qu'on puisse donner à l'écran, et le code qui la relit
            // a raison de la refuser. On choisit donc la première option,
            // comme le ferait un doigt.
            if (field.options.isNotEmpty) {
              answers[field.id] = field.options.first.value;
              continue;
            }
            answers[field.id] = switch (field.id) {
              'region' => regions.first['code'],
              'city' => (regions.first['divisions'] as List).first['name'],
              'country' => 'GN',
              'phone' => '620000001',
              // Les heures sont lues telles quelles : un texte quelconque
              // passerait, mais ne ressemblerait pas à ce qui sera stocké.
              'work_start' => '08:00',
              'work_end' => '17:00',
              _ => 'Valeur ${field.id}',
            };
          }
        case StepType.singleChoice:
          answers[step.fieldId!] = switch (step.optionsSource) {
            'stages' => classe.cycle,
            'levels' => classe.id,
            'subjects' => subjects.first.id,
            'filieres' => filieres.first.id,
            _ => step.options.isNotEmpty ? step.options.first.value : 'OUI',
          };
        case StepType.multiChoice:
          answers[step.fieldId!] = switch (step.optionsSource) {
            'levels' => [levels.first.id],
            'subjects' => [subjects.first.id],
            _ => [
              if (step.options.isNotEmpty)
                step.options.first.value
              else
                'LYCEE',
            ],
          };
        case StepType.boolean:
          answers[step.fieldId!] = true;
        case StepType.range:
          answers[step.fieldId!] = step.min;
        case StepType.upload:
          // Depot facultatif : on depose quand meme, pour que le parcours
          // soit parcouru tel qu'un professeur equipe le vivrait.
          for (final upload in step.uploads) {
            answers[upload.id] = '${upload.id}.pdf';
          }
        case StepType.dayHours:
          // Des heures libres (19/12), comme sur le site : plus de minimum
          // de trois jours.
          answers[step.fieldId!] = {
            'MON': ['17:00-19:00'],
            'SAT': ['08:00-12:00'],
          };
        default:
          break;
      }
    }
  }

  /// Les réponses qu'un utilisateur donnerait en parcourant l'écran.
  ///
  /// On ne devine pas : chaque valeur vient du référentiel réellement semé,
  /// comme la liste déroulante l'aurait proposée.
  Future<Map<String, dynamic>> answerEverything(
    OnboardingFlowSpec spec, {
    Map<String, dynamic> seed = const {},
  }) async {
    final answers = <String, dynamic>{...seed};
    final geography =
        jsonDecode(File('assets/geography/guinea.json').readAsStringSync())
            as Map<String, dynamic>;
    final regions = (geography['regions'] as List).cast<Map<String, dynamic>>();

    final levels = await db.select(db.levels).get();
    final subjects = await db.select(db.subjects).get();
    final filieres = await db.select(db.filieres).get();

    // Repondre fait apparaitre de nouvelles etapes : « Dans quel
    // etablissement ? » n'existe qu'une fois « il a deja une ecole » coche.
    // On recommence donc tant que la liste bouge.
    var seen = <String>{};
    for (var tour = 0; tour < 10; tour++) {
      final steps = spec.visibleSteps(answers);
      final ids = steps.map((s) => s.id).toSet();
      if (ids.difference(seen).isEmpty) break;
      seen = ids;
      answerSteps(steps, answers, regions, levels, subjects, filieres);
    }
    return answers;
  }

  // STUDENT manquait à cette liste, et c'est ce qui a laissé passer tout le
  // reste : son parcours n'était jamais joué de bout en bout.
  // Trois roles depuis le 30/10 : PARENT a disparu, et son parcours avec.
  for (final role in ['TEACHER', 'INSTITUTION', 'STUDENT']) {
    final asset = switch (role) {
      'TEACHER' => 'teacher_onboarding',
      'INSTITUTION' => 'institution_onboarding',
      _ => 'student_onboarding',
    };

    test('$role : chaque question obligatoire est répondable', () async {
      final spec = load(asset);
      final answers = await answerEverything(spec);

      // `canContinue` est ce qui active le bouton « Continuer ». Si une
      // question reste bloquée, l'inscription s'arrête là, sans message.
      for (var i = 0; i < spec.visibleSteps(answers).length; i++) {
        final state = OnboardingFlowState(
          spec: spec,
          index: i,
          answers: answers,
        );
        expect(
          state.canContinue,
          isTrue,
          reason:
              '« ${state.step.title} » (${state.step.id}) refuse de '
              'continuer alors que tout est répondu',
        );
      }
    });

    test('$role : le compte se crée vraiment', () async {
      final spec = load(asset);
      final answers = await answerEverything(spec);

      final userId = await SignupCompletion(
        container.read(refProvider),
      ).create(role, answers);

      final user = await (db.select(
        db.users,
      )..where((t) => t.id.equals(userId))).getSingleOrNull();
      expect(user, isNotNull, reason: 'aucun compte créé pour $role');
      expect(user!.role, role);
      expect(user.phone, startsWith('+224'));
    });
  }

  /// L'apprenant enregistré porte-t-il ce qu'on vient de demander ?
  ///
  /// L'ancienne version ne vérifiait que `firstName.isNotEmpty`, et c'est pour
  /// cela qu'elle ne disait rien : le niveau, le profil et les matières
  /// pouvaient tous être nuls, la ligne existait quand même. Un contrôle qui
  /// passe pour une raison plus faible que celle qu'on croit.
  // Un seul parcours depuis le 30/10 : `parent_onboarding` demandait les
  // memes choses avec un prefixe `child_`, et il a disparu avec le role.
  for (final (role, asset) in [('STUDENT', 'student_onboarding')]) {
    test(
      '$role : l’apprenant déclaré porte son niveau et ses matières',
      () async {
        final spec = load(asset);
        final answers = await answerEverything(spec);

        final completion = SignupCompletion(container.read(refProvider));
        final userId = await completion.create(role, answers);
        await completion.attachLearner(role, userId, answers);

        final learners = await db.select(db.students).get();
        expect(
          learners,
          hasLength(1),
          reason:
              'l’élève est le titulaire du compte : il lui faut sa fiche, '
              'sinon il sort de l’inscription sans classe ni matière',
        );

        final learner = learners.single;
        expect(
          learner.levelId,
          isNotNull,
          reason:
              'sans niveau, aucun écran ne peut filtrer les professeurs par '
              'cycle — c’est ce qui fait proposer un professeur d’université à '
              'un élève de 7ème',
        );
        expect(
          learner.subjectIds,
          isNotEmpty,
          reason: 'les matières choisies décident des professeurs proposés',
        );
      },
    );
  }

  /// Le professeur garde-t-il ce qu'il vient de déclarer ?
  ///
  /// --- Pourquoi ce contrôle manquait ---------------------------------------
  ///
  /// Le bloc ci-dessus vérifie l'apprenant — le chemin parent/universitaire,
  /// qui fonctionnait. **Rien n'examinait le chemin professeur**, et c'est ce
  /// qui a laissé passer le défaut relevé le 04/10 : `registerTeacher` ne
  /// retenait que l'identité et l'adresse, et sept écrans du parcours
  /// n'étaient lus par personne.
  ///
  /// Le professeur arrivait sur un compte qui ne connaissait ni ses matières
  /// ni ses niveaux. Sa fiche s'affichait sans aucune matière dans la liste
  /// des familles, et il devait ressaisir les mêmes faits dans deux autres
  /// écrans puis dans son offre.
  test('TEACHER : les matières et niveaux déclarés sont enregistrés', () async {
    final spec = load('teacher_onboarding');
    final answers = await answerEverything(spec);

    final completion = SignupCompletion(container.read(refProvider));
    final userId = await completion.create('TEACHER', answers);
    await completion.attachTeacherProfile('TEACHER', userId, answers);

    // La base semée porte déjà des professeurs de démonstration : on ne
    // regarde que la fiche qu'on vient de créer.
    final teacher = (await db.select(db.teachers).get())
        .where((t) => t.userId == userId)
        .single;

    final subjects = await (db.select(
      db.teacherSubjects,
    )..where((t) => t.teacherId.equals(teacher.id))).get();
    expect(
      subjects,
      isNotEmpty,
      reason:
          'sans matière, sa fiche s’affiche avec une ligne de matières vide '
          'dans la liste des familles',
    );

    final levels = await (db.select(
      db.teacherLevels,
    )..where((t) => t.teacherId.equals(teacher.id))).get();
    expect(
      levels,
      isNotEmpty,
      reason:
          'sans niveau déclaré, le filtre par palier le laisse passer pour '
          'tout le monde : il est proposé à un CE2 comme à un étudiant',
    );
    // Les niveaux se déclarent par matière : chacune doit porter les siens.
    expect(
      levels.map((l) => l.subjectId).toSet(),
      subjects.map((s) => s.subjectId).toSet(),
    );

    expect(
      teacher.serviceTypes,
      isNotEmpty,
      reason:
          'ce qu’il cherche — cours à domicile ou poste — oriente tout le '
          'reste de son expérience',
    );
    expect(
      teacher.tutoringHours,
      isNot('{}'),
      reason:
          'l’étape `day_hours` relie un jour à ses créneaux ; c’est pour cela '
          'qu’elle a remplacé deux étapes séparées',
    );
    expect(
      teacher.tutoringDays,
      isNotEmpty,
      reason: 'les colonnes à plat restent dérivées : les offres les lisent',
    );
    if (teacher.tutoringSlots.isNotEmpty) {
      expect(
        teacher.tutoringSlots.split(','),
        everyElement(isIn(['MORNING', 'AFTERNOON', 'EVENING'])),
        reason: 'une plage « 08:00-12:00 » devient le moment qu’elle couvre',
      );
    }
  });

  /// L'établissement garde-t-il ses critères de recrutement ?
  ///
  /// Neuf de ses dix-sept réponses étaient jetées, dont la totalité de ses
  /// critères. Conséquence : à chaque offre publiée, le formulaire redemandait
  /// la matière, les niveaux et jusqu'à la ville — pourtant obligatoire et
  /// déjà connue.
  test('INSTITUTION : les critères de recrutement sont enregistrés', () async {
    final spec = load('institution_onboarding');
    final answers = await answerEverything(spec);

    final completion = SignupCompletion(container.read(refProvider));
    final userId = await completion.create('INSTITUTION', answers);
    await completion.attachInstitutionNeeds('INSTITUTION', userId, answers);

    final institution = (await db.select(db.institutions).get())
        .where((i) => i.userId == userId)
        .single;

    expect(
      institution.neededSubjectIds,
      isNotEmpty,
      reason: 'les matières cherchées préremplissent la prochaine offre',
    );
    expect(institution.priorities, isNotEmpty);
    expect(
      institution.teacherLocation,
      isNotNull,
      reason:
          'accepter quelqu’un prêt à se rapprocher est la moitié du '
          'rapprochement avec `teachers.mobility`',
    );
    expect(institution.workDays, isNotEmpty);
    expect(institution.maxDistance, isNotNull);
  });

  /// Un professeur du primaire enseigne tout — et la base doit le savoir.
  ///
  /// --- Le trou que ce contrôle garde ---------------------------------
  ///
  /// Depuis le 28/10, le primaire seul ne voit plus l'étape des matières.
  /// « Sauter l'étape » et « n'avoir aucune matière » sont alors la même
  /// chose pour la base, et ce n'est pas la même chose du tout : sans
  /// matière, sa fiche affiche une ligne vide, son onglet d'offres reste
  /// vide, et **aucune recherche par matière ne le trouve**.
  ///
  /// Trois pannes, aucune erreur. Il serait inscrit, visible, introuvable.
  test(
    'PRIMAIRE SEUL : les matières sont remplies sans qu’on les demande',
    () async {
      final spec = load('teacher_onboarding');
      final answers = await answerEverything(spec);

      // On force le cas : primaire seul, et aucune matière déclarée — ce qui
      // est exactement l'état dans lequel le parcours laisse ces réponses,
      // puisqu'il ne pose plus la question.
      answers['cycles'] = ['PRIMAIRE'];
      answers.remove('subject_ids');

      final completion = SignupCompletion(container.read(refProvider));
      final userId = await completion.create('TEACHER', answers);
      await completion.attachTeacherProfile('TEACHER', userId, answers);

      final teacher = (await db.select(db.teachers).get())
          .where((t) => t.userId == userId)
          .single;

      final subjects = await (db.select(
        db.teacherSubjects,
      )..where((t) => t.teacherId.equals(teacher.id))).get();

      expect(
        subjects,
        isNotEmpty,
        reason:
            'l’étape n’est plus posée : si personne ne remplit à sa place, le '
            'professeur du primaire devient introuvable par matière',
      );
    },
  );

  /// Un compte neuf est gratuit, et rien ne lui est facturé.
  ///
  /// --- Ce que cette épreuve vérifiait avant le 28/10 -------------------
  ///
  /// « la formule choisie est retenue, mais pas accordée » : le dernier écran
  /// du parcours proposait PRO ou MASTER, la réponse allait dans
  /// `pending_plan`, et `plan` restait `FREE` — parce que rien n'est encaissé
  /// à l'inscription.
  ///
  /// L'écran a été retiré des quatre parcours, pour cette raison même : il
  /// demandait un choix entre 50 000 et 200 000 GNF qu'il ne pouvait pas
  /// honorer.
  ///
  /// **Ce qui comptait reste vérifié, et par le chemin réel** : on inscrit un
  /// professeur de bout en bout, sans toucher à aucune clé de formule, et on
  /// regarde ce que le compte vaut. `plan` doit être `FREE`, et
  /// `pending_plan` vide — plus personne ne l'écrit.
  test(
    'UN COMPTE NEUF EST GRATUIT, ET N’A AUCUNE FORMULE EN ATTENTE',
    () async {
      final spec = load('teacher_onboarding');
      final answers = await answerEverything(spec);

      // Aucune réponse de formule n'est posée : le parcours n'en demande plus.
      expect(
        answers.containsKey('subscription'),
        isFalse,
        reason: 'une page de formule est revenue dans le parcours',
      );

      final completion = SignupCompletion(container.read(refProvider));
      final userId = await completion.create('TEACHER', answers);

      final user = await (db.select(
        db.users,
      )..where((t) => t.id.equals(userId))).getSingle();

      expect(user.plan, 'FREE', reason: 'rien n’est encaissé à l’inscription');
      expect(
        user.pendingPlan,
        anyOf(isNull, ''),
        reason:
            'plus rien n’écrit `pending_plan` : une valeur ici voudrait dire '
            'qu’un écran de formule est revenu quelque part',
      );
    },
  );
}

/// Un `Ref` utilisable depuis un test.
final refProvider = Provider<Ref>((ref) => ref);
