import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/core/constants/app_enums.dart';
import 'package:veriprof/domain/entities/onboarding_spec.dart';
import 'package:veriprof/presentation/controllers/onboarding_flow_controller.dart';

/// Parcours d'inscription : découverte, choix du profil, étapes conditionnelles.
///
/// Ces règles décident ce qu'un utilisateur voit. Une condition mal évaluée
/// ne casse rien visiblement : elle fait disparaître un écran, et le profil
/// arrive incomplet à l'autre bout.
void main() {
  OnboardingFlowSpec load(String name) {
    final raw = File('assets/onboarding/$name.json').readAsStringSync();
    return OnboardingFlowSpec.fromJson(jsonDecode(raw) as Map<String, dynamic>);
  }

  /// Le choix du profil : premiere etape de `intro.json`, et plus la seule
  /// depuis le 24/09 — trois ecrans de valeur et l'offre Pro la suivent.
  OnboardingStep roleStepOf(OnboardingFlowSpec spec) =>
      spec.steps.firstWhere((s) => s.type == StepType.roleSelect);

  group('Choix du profil', () {
    test('l’inscription commence par le choix du profil', () {
      final spec = load('intro');
      expect(spec.audience, 'ANY');
      expect(spec.steps.first.type, StepType.roleSelect);
    });

    /*
     * --- « chaque parcours annonce sa propre valeur » est partie le 28/10 -
     *
     * Elle vérifiait que les trois profils ne lisaient pas le même argument
     * de vente : un professeur achète de la visibilité, une famille achète
     * de l'aide aux devoirs, un établissement achète du recrutement.
     *
     * Les trois textes vivaient dans le champ `highlight` de la page de
     * formule, qui a quitté les quatre parcours. L'épreuve n'a plus rien à
     * lire — et c'est une **perte de copie**, pas seulement de test : trois
     * arguments écrits profil par profil sont partis avec l'écran. Ils sont
     * récupérables dans l'historique si la page revient, ou s'ils servent
     * ailleurs (page d'accueil, facturation).
     */

    test('le parcours commence par une question, pas par une promesse', () {
      /*
       * Renversé deux fois, et l'histoire vaut d'être gardée.
       *
       * Le 24/09, les écrans de valeur sont passés AVANT la création du
       * compte : on demandait onze réponses à quelqu'un qui n'avait encore
       * rien vu du produit. C'était juste.
       *
       * Le 18/10, ils ont été retirés. Huit écrans vantaient le produit —
       * « Des profils vérifiés, pas des promesses », « Partout en Guinée,
       * même sans réseau » — à quelqu'un qui venait d'ouvrir le parcours
       * d'inscription, donc qui avait déjà décidé d'essayer. L'argument a
       * sa place avant, sur la page d'accueil, où il s'adresse à qui n'a
       * pas encore choisi.
       *
       * Ce que ce contrôle garde maintenant : qu'ils ne reviennent pas par
       * une resynchronisation du fichier partagé.
       */
      final spec = load('intro');
      final promesses = spec.steps
          .where((s) => s.type == StepType.statement)
          .map((s) => s.id)
          .toList();
      expect(
        promesses,
        isEmpty,
        reason: 'écrans de promesse revenus : ${promesses.join(', ')}',
      );
    });

    /*
     * --- Les deux épreuves de l'offre sont parties le 28/10 -------------
     *
     * « l'offre arrive en dernier » et « l'offre Pro se refuse » gardaient la
     * même règle sous deux angles : **s'inscrire ne coûte rien**. La
     * première la tenait par la position (après l'effort, jamais avant), la
     * seconde par le refus obligatoire (« Rester au gratuit »).
     *
     * La page de formule a quitté les quatre parcours — rien n'était
     * encaissé à l'inscription — donc il n'y a plus ni position ni refus à
     * vérifier.
     *
     * **La règle n'est pas abandonnée, elle est gardée ailleurs et plus
     * fort** : `onboarding_spec_test.dart`, « AUCUN PARCOURS NE DEMANDE
     * D'ARGENT POUR S'INSCRIRE », refuse toute étape `plan_select` dans les
     * quatre. Un seul garde, au lieu de trois qui se recouvraient.
     *
     * Ce que la seconde vérifiait en plus a disparu **avec son risque** :
     * elle comparait les prix du JSON à `subscription_rules.dart`, parce que
     * le parcours en portait une copie. La copie n'existe plus, et
     * `subscription_sheet.dart` — le seul écran qui affiche encore les
     * formules — lit `SubscriptionPlan` directement.
     */

    test('les écrans de présentation viennent après le compte', () {
      final spec = load('presentation');

      // Rien à saisir : ce sont des écrans qui expliquent, pas des questions.
      for (final step in spec.steps) {
        expect(
          step.type.collectsAnswer,
          isFalse,
          reason: '${step.id} ne devrait rien demander',
        );
      }

      // Un écran commun, puis trois variantes de chaque écran adapté au
      // profil : chacun n'en voit que trois.
      expect(spec.steps.length, 7);
      final visibleForTeacher = spec.visibleSteps({'role': 'TEACHER'});
      expect(visibleForTeacher, hasLength(3));
      expect(visibleForTeacher.first.id, 'social_proof');
    });

    test('chaque profil a sa version de la présentation', () {
      final spec = load('presentation');
      for (final role in ['TEACHER', 'INSTITUTION', 'PARENT']) {
        expect(
          spec.visibleSteps({'role': role}),
          hasLength(3),
          reason: '$role doit voir trois écrans',
        );
      }
    });

    test('le choix du profil est obligatoire', () {
      final spec = load('intro');
      final roleStep = roleStepOf(spec);

      expect(roleStep.required, isTrue);
      expect(roleStep.fieldId, 'role');

      final state = OnboardingFlowState(spec: spec);
      expect(
        state.canContinue,
        isFalse,
        reason: 'sans profil, le parcours suivant n’existe pas',
      );
    });

    test('chaque carte annoncée mène à un parcours', () {
      final spec = load('intro');
      final options = roleStepOf(spec).options;

      /*
       * Trois cartes depuis le 18/10, pour quatre profils.
       *
       * « Parent d'élève » et « Universitaire » étaient deux portes pour une
       * même famille : le parent d'un lycéen hésitait, et l'élève de
       * terminale qui s'inscrit seul ne se reconnaissait dans aucune. Elles
       * ont fusionné en « Élève ou étudiant », suivie de la question
       * « Êtes-vous parent ? ».
       *
       * `FAMILY` n'est donc pas un rôle : c'est une carte. Elle se traduit
       * en `PARENT` ou `STUDENT` avant que le parcours ne commence, et les
       * deux rôles restent distincts dans la base — ils le sont aussi dans
       * les politiques RLS, où un parent voit les séances de ses enfants.
       */
      // Quatre cartes depuis le 19/12 : « Parent » est revenue, sans rôle à
      // elle. Elle ouvre le même compte élève, au nom de l'enfant.
      expect(options.map((o) => o.value), [
        'INSTITUTION',
        'TEACHER',
        'FAMILY',
        'FAMILY_PARENT',
      ]);
      for (final option in options) {
        expect(
          OnboardingAudience.forRole(
            OnboardingAudience.roleReel({
              'role': option.value,
              'is_parent': 'no',
            }),
          ),
          isNotNull,
          reason: '${option.value} sans parcours',
        );
        expect(
          option.description,
          isNotNull,
          reason: '${option.value} sans phrase d’explication',
        );
      }
    });

    test('chaque profil proposé existe dans le modèle de compte', () {
      // Le test lisait `steps.last.options` : depuis que des écrans de
      // valeur suivent le choix du profil, la dernière étape est un écran
      // sans options, la boucle ne tournait pas, et le test passait sur
      // une liste vide.
      final spec = load('intro');
      final options = roleStepOf(spec).options;
      expect(options, isNotEmpty);
      for (final option in options) {
        /*
         * On compare le rôle RÉEL, pas la carte.
         *
         * `FAMILY` est une carte et n'existe pas dans `UserRole` : il n'est
         * écrit ni dans `profiles.role` ni dans les politiques RLS. Il ne
         * vit que le temps du choix.
         */
        final reel = OnboardingAudience.roleReel({
          'role': option.value,
          'is_parent': 'no',
        });
        expect(
          UserRole.values.map((r) => r.code),
          contains(reel),
          reason: '${option.value} donne « $reel », inconnu de UserRole',
        );
      }
    });
  });

  group('Étapes conditionnelles', () {
    test('un palier avec classes montre l’étape de la classe', () {
      final spec = load('student_onboarding');
      final ids = spec
          .visibleSteps({'level_stage': 'COLLEGE'})
          .map((s) => s.id);

      expect(ids, contains('level_class'));
      // Le profil ne s'ouvre qu'au lycée, à partir de la 12ème : au collège, il
      // ne filtrerait rien.
      expect(ids, isNot(contains('filiere')));
    });

    test('un palier sans classe masque l’étape de la classe', () {
      /*
       * « Diplômé » n'est dans aucune classe : poser la question obligerait à
       * inventer une réponse.
       *
       * Le primaire était dans le même cas jusqu'au 11/10, pour une autre
       * raison — le référentiel ne détaillait pas ses six années, donc la
       * question n'avait rien à proposer. Les six années existent maintenant
       * (1ère à 6ème, la numérotation guinéenne continue qui donne ensuite la
       * 7ème au collège), et la classe se demande comme ailleurs.
       */
      final spec = load('student_onboarding');

      final diplome = spec
          .visibleSteps({'level_stage': 'DIPLOME'})
          .map((s) => s.id);
      expect(
        diplome,
        isNot(contains('level_class')),
        reason: 'un diplômé n’est dans aucune classe',
      );
      expect(diplome, contains('subjects'));

      final primaire = spec
          .visibleSteps({'level_stage': 'PRIMAIRE'})
          .map((s) => s.id);
      expect(
        primaire,
        contains('level_class'),
        reason:
            'le primaire a ses six années depuis le 11/10 : sans cette étape, '
            'un parent de CE2 ne pouvait pas dire la classe de son enfant',
      );
      expect(primaire, contains('subjects'));
    });

    test('une condition sans réponse masque l’étape', () {
      final spec = load('student_onboarding');
      final ids = spec.visibleSteps(const {}).map((s) => s.id);

      expect(ids, isNot(contains('level_class')));
      expect(ids, isNot(contains('filiere')));
      // Les étapes inconditionnelles restent, elles. Le nom est dans la
      // première question depuis le 20/12 : l'étape `identity` n'existe plus.
      expect(ids, contains('phone'));
      expect(ids, contains('level_stage'));
      expect(ids, contains('school'));
    });

    test('la comparaison accepte un booléen comme une chaîne', () {
      // Le JSON écrit `"equals": true` ; le client stocke un vrai booléen,
      // et la comparaison se fait sur la forme texte des deux côtés.
      const condition = ShowIf(field: 'peu_importe', values: ['true']);
      expect(condition.matches(true), isTrue);
      expect(condition.matches('true'), isTrue);
      expect(condition.matches(false), isFalse);
      expect(condition.matches(null), isFalse);
    });

    test('une réponse multiple correspond dès qu’un élément correspond', () {
      // Le 26/09, « Vous donnez des cours à domicile ? » a été retirée : le
      // choix des services, deux écrans plus haut, le disait déjà. Les
      // disponibilités suivent donc une réponse multiple.
      //
      // Sans le `any`, la liste entière était comparée à « HOME » — jamais
      // égale — et l'écran des disponibilités disparaissait du parcours sans
      // que rien ne le signale.
      final spec = load('teacher_onboarding');

      final lesDeux = spec
          .visibleSteps({
            'service_types': ['HOME', 'FULL_TIME'],
          })
          .map((s) => s.id);
      expect(lesDeux, contains('home_availability'));
      expect(lesDeux, contains('availability'));

      final domicile = spec
          .visibleSteps({
            'service_types': ['HOME'],
          })
          .map((s) => s.id);
      expect(domicile, contains('home_availability'));
      expect(
        domicile,
        isNot(contains('availability')),
        reason: 'on ne demande pas ses horaires d’école à qui n’en veut pas',
      );

      final ecole = spec
          .visibleSteps({
            'service_types': ['FULL_TIME'],
          })
          .map((s) => s.id);
      expect(ecole, contains('availability'));
      expect(ecole, isNot(contains('home_availability')));
    });

    test('la question sur les cours à domicile a disparu', () {
      // Elle reposait la question à laquelle « Sélectionnez vos services »
      // venait de répondre.
      final ids = load('teacher_onboarding').steps.map((s) => s.id).toList();
      expect(ids, isNot(contains('home_courses')));
      expect(ids, contains('services'));
    });

    test('le compteur suit les étapes visibles, pas le fichier', () {
      final spec = load('student_onboarding');

      /*
       * --- Pourquoi deux moitiés et non une (08/12) --------------------
       *
       * Cette épreuve mesurait une seule liste, dont la longueur dépendait
       * du niveau. Depuis le choix de l’option 1, la cascade est à cheval :
       * le niveau et la classe sont `essentiel` — posés juste après la
       * création du compte — et la filière reste au profil.
       *
       * Le compteur doit suivre dans les deux, et c’est la raison d’être de
       * cette épreuve : annoncer « étape 4 sur 10 » à une famille qui n’en
       * verra que 9 fait douter d’avoir sauté quelque chose.
       */
      OnboardingFlowState etat(
        Map<String, dynamic> reponses,
        OnboardingPortion portion,
      ) => OnboardingFlowState(
        spec: spec,
        answers: reponses,
        portion: portion,
      );

      // --- Les écrans essentiels : la classe suit le niveau -------------
      const primaire = {'level_stage': 'PRIMAIRE'};
      const college = {'level_stage': 'COLLEGE'};

      for (final reponses in [primaire, college]) {
        final e = etat(reponses, OnboardingPortion.essentiel);
        expect(
          e.visible.map((s) => s.id),
          contains('level_class'),
          reason: 'la classe n’est pas demandée pour ${reponses.values.first}',
        );
      }

      /*
       * Le repère a changé le 11/10. Le primaire comptait un écran de moins
       * que le collège, faute de classes au référentiel ; il en a six
       * désormais, et les deux branches comptent pareil.
       */
      expect(
        etat(primaire, OnboardingPortion.essentiel).total,
        etat(college, OnboardingPortion.essentiel).total,
      );

      // Sans niveau, la classe ne paraît pas : c’est la cascade, et c’est
      // aussi la raison pour laquelle ces deux écrans ne peuvent pas être
      // fondus en un seul.
      expect(
        etat(const {}, OnboardingPortion.essentiel).visible.map((s) => s.id),
        isNot(contains('level_class')),
      );

      // --- Le profil : la filière allonge la branche du lycée ----------
      //
      // Elle est demandée en 12ème et en Terminale seulement, et elle
      // dépend de `level_id` — répondu à l’écran essentiel juste avant.
      final sansFiliere = etat(
        const {'level_stage': 'COLLEGE'},
        OnboardingPortion.profil,
      );
      final avecFiliere = etat(
        const {'level_stage': 'LYCEE', 'level_id': 'lvl_terminale'},
        OnboardingPortion.profil,
      );
      expect(avecFiliere.total, greaterThan(sansFiliere.total));

      // --- Et aucune moitié ne montre tout le fichier ------------------
      //
      // C’est tout l’intérêt des étapes conditionnelles, et la frontière
      // de l’inscription le rend encore plus vrai.
      for (final portion in OnboardingPortion.values) {
        expect(
          etat(primaire, portion).total,
          lessThan(spec.steps.length),
          reason: '$portion montre tout le fichier',
        );
      }
    });
    test('un rang au-delà de la liste ne sort jamais du tableau', () {
      final spec = load('student_onboarding');
      // Une reponse vient de retirer des etapes alors qu'on etait a la fin.
      final state = OnboardingFlowState(
        spec: spec,
        index: 99,
        answers: const {'status': 'ENROLLED'},
      );

      expect(state.position, state.total - 1);
      expect(() => state.step, returnsNormally);
      expect(state.isLast, isTrue);
    });

    test('toute condition vise un champ que le parcours renseigne', () {
      for (final name in [
        'intro',
        'teacher_onboarding',
        'institution_onboarding',
        'student_onboarding',
      ]) {
        final spec = load(name);
        final produced = <String>{
          // Ce qui arrive d'un écran précédent, déclaré dans le parcours.
          ...spec.externalFields,
          for (final step in spec.steps) ...[
            if (step.fieldId != null) step.fieldId!,
            for (final field in step.fields) field.id,
          ],
        };

        for (final step in spec.steps) {
          final condition = step.showIf;
          if (condition == null) continue;
          expect(
            produced,
            contains(condition.field),
            reason:
                '$name : "${step.id}" dépend de "${condition.field}", '
                'qu’aucune étape ne renseigne',
          );
        }
      }
    });
  });

  group('Illustrations', () {
    test('chaque illustration existe en deux densités', () {
      for (final name in [
        'intro',
        'teacher_onboarding',
        'institution_onboarding',
        'student_onboarding',
      ]) {
        for (final step in load(name).steps) {
          final image = step.image;
          if (image == null) continue;
          for (final density in ['', '@2x']) {
            final file = File('assets/img/${image.name}$density.webp');
            expect(
              file.existsSync(),
              isTrue,
              reason: '$name : "${step.id}" référence ${file.path}, absent',
            );
          }
        }
      }
    });

    test('aucune illustration sans alternative textuelle', () {
      // Une image sans `alt` est invisible pour un lecteur d'écran.
      for (final name in [
        'intro',
        'teacher_onboarding',
        'institution_onboarding',
        'student_onboarding',
      ]) {
        for (final step in load(name).steps) {
          final image = step.image;
          if (image == null) continue;
          expect(
            image.alt.trim(),
            isNotEmpty,
            reason: '$name : "${step.id}" a une image sans alt',
          );
        }
      }
    });
  });

  group('Prix', () {
    test('aucune formule ne reste libellée en devise étrangère', () {
      for (final name in [
        'teacher_onboarding',
        'institution_onboarding',
        'student_onboarding',
      ]) {
        final spec = load(name);
        expect(spec.currency, 'GNF', reason: name);
        for (final step in spec.steps) {
          for (final plan in step.plans) {
            // Le franc guinéen n'a pas de subdivision en usage : un prix à
            // décimales signale une valeur restée en dollars.
            expect(
              plan.price,
              plan.price.roundToDouble(),
              reason: '$name : ${plan.value} a un prix à décimales',
            );
          }
        }
      }
    });
  });

  group('Les jours de cours d’un établissement', () {
    /*
     * La question se posait en deux temps : un motif de semaine (`MON_FRI`,
     * `MON_SAT`, `OTHER`) dans une déroulante, puis une seconde page
     * « Quels jours, exactement ? » qui ne s'ouvrait que sur « Autre »,
     * c'est-à-dire sur la réponse qu'un établissement guinéen donne le plus
     * souvent : ses jours ne tombent presque jamais pile sur
     * lundi–vendredi.
     *
     * Le détour coûtait aussi une traduction : `signup_completion` devait
     * déplier les motifs, donc les connaître à deux endroits. Un motif
     * ajouté au parcours et pas là-bas donnait une semaine **vide** dans
     * l'offre d'emploi, sans erreur.
     */
    final spec = load('institution_onboarding');

    OnboardingStep ecran() => spec.steps.firstWhere((s) => s.id == 'work_days');

    OnboardingField champJours() =>
        ecran().fields.firstWhere((f) => f.id == 'work_days');

    test('les sept jours sont posés d’emblée', () {
      final champ = champJours();
      expect(champ.type, FieldType.days);
      expect(champ.options.map((o) => o.value), [
        'MON',
        'TUE',
        'WED',
        'THU',
        'FRI',
        'SAT',
        'SUN',
      ]);
    });

    test('la seconde page n’existe plus', () {
      final ids = spec.steps.map((s) => s.id);
      expect(ids, isNot(contains('work_days_custom')));
    });

    test('un jour au moins est exigé, et une liste vide n’en est pas un', () {
      // Une liste vide n'est pas `null` : sans la règle propre aux champs
      // `days`, l'écran se passerait sans qu'un seul jour soit désigné, et
      // l'offre partirait avec une semaine vide.
      expect(champJours().minSelected, 1);

      const heures = {'work_start': '08:00', 'work_end': '18:00'};

      /*
       * `portion: profil`, et un rang pris dans CETTE liste.
       *
       * Depuis le 08/12 l’inscription s’arrete a trois informations, et
       * `work_days` vit dans la moitie qui se complete ensuite. Un rang
       * pris dans `spec.steps` — la liste complete — depassait les trois
       * ecrans d’inscription : `position` le ramenait au dernier, et
       * l’epreuve examinait le mot de passe en croyant lire les jours.
       */
      bool passe(Map<String, dynamic> reponses) {
        final etat = OnboardingFlowState(
          spec: spec,
          answers: reponses,
          portion: OnboardingPortion.profil,
        );
        return OnboardingFlowState(
          spec: spec,
          answers: reponses,
          portion: OnboardingPortion.profil,
          index: etat.visible.indexWhere((e) => e.id == ecran().id),
        ).canContinue;
      }

      expect(passe({...heures, 'work_days': <String>[]}), isFalse);
      expect(
        passe({
          ...heures,
          'work_days': ['MON'],
        }),
        isTrue,
      );
      // Les heures restent obligatoires.
      expect(
        passe({
          'work_days': ['MON'],
        }),
        isFalse,
      );
    });

    test('une réponse d’avant le 22/10 ne fait pas lever l’écran', () {
      // Une inscription rejouée depuis la file porte encore « MON_FRI », une
      // chaîne. Un transtypage dur levait ici — et une exception ne vide pas
      // une liste, elle casse l'écran : le bouton ne répond plus et rien ne
      // s'affiche.
      expect(
        () => OnboardingFlowState(
          spec: spec,
          answers: const {
            'work_days': 'MON_FRI',
            'work_start': '08:00',
            'work_end': '18:00',
          },
          index: spec.steps.indexOf(ecran()),
        ).canContinue,
        returnsNormally,
      );
    });

    test('le raccourci remplit deux champs qui existent', () {
      final preset = ecran().presets.single;
      expect(preset.values, {'work_start': '08:00', 'work_end': '18:00'});

      // Un raccourci qui vise un champ absent ne se placerait nulle part :
      // il disparaîtrait de l'écran sans que rien ne le dise.
      final champs = ecran().fields.map((f) => f.id).toSet();
      for (final id in preset.values.keys) {
        expect(
          champs,
          contains(id),
          reason: 'le raccourci vise « $id », qui n’est pas sur l’écran',
        );
      }
    });
  });

  /*
   * --- Le groupe « Les directs du professeur » est parti le 28/10 --------
   *
   * Cinq épreuves sur l'étape `live_days` : un seul écran pour les jours et
   * le nombre, son caractère facultatif, la borne à sept séances par
   * semaine, le singulier de « 1 séance », et sa position après les
   * disponibilités.
   *
   * L'étape a été retirée du parcours — c'était « la page 11 » de la
   * demande du 28/10. Elles n'ont plus d'écran à lire.
   *
   * ⚠ **Une des cinq gardait autre chose, et ce quelque chose reste vrai** :
   * la borne « entre 1 et 7 séances » est posée **en base**
   * (`0038_directs_du_professeur.sql`, `between 1 and 7`) et pas seulement
   * dans l'écran — parce qu'une contrainte d'écran ne protège que l'écran,
   * et que la file de synchronisation écrit la même colonne sans le
   * traverser. Cette contrainte n'a pas bougé et continue de valoir pour
   * tout ce qui écrit `live_sessions_per_week`.
   *
   * Ce que le retrait coûte vraiment est écrit dans
   * `parcours-allege.test.ts` cóté site : plus personne n'écrit `live_days`,
   * donc la phrase « ses directs » d'une fiche publique restera vide.
   */
}
