import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/domain/entities/onboarding_spec.dart';

/// Le JSON des parcours est un contrat partage avec le futur front React.
/// Ces tests verifient qu'il reste lisible par les deux clients.
void main() {
  OnboardingFlowSpec load(String name) {
    final raw = File('assets/onboarding/$name.json').readAsStringSync();
    return OnboardingFlowSpec.fromJson(jsonDecode(raw) as Map<String, dynamic>);
  }

  group('Référentiel des niveaux', () {
    List<Map<String, dynamic>> levels() {
      final raw = File('assets/seed/catalog.json').readAsStringSync();
      return (jsonDecode(raw) as Map<String, dynamic>)['levels']
          .cast<Map<String, dynamic>>();
    }

    test('le lycée va jusqu’en Terminale', () {
      // En Guinee, le lycee se termine en Terminale : sans elle, un
      // professeur de lycee ne peut pas declarer la classe qu'il enseigne
      // le plus souvent.
      final names = levels().map((l) => l['name']);
      expect(names, contains('Terminale'));
    });

    test('Terminale est un niveau scolaire, pas universitaire', () {
      final terminale = levels().firstWhere((l) => l['name'] == 'Terminale');
      expect(terminale['category'], 'SECONDARY');
    });

    test('chaque niveau porte un rang d’affichage unique', () {
      final orders = [for (final l in levels()) l['order'] as int];
      expect(orders.toSet(), hasLength(orders.length));
      // Le rang doit suivre l'ordre du fichier, sinon l'affichage depend de
      // l'ordre d'insertion en base.
      final sorted = [...orders]..sort();
      expect(orders, sorted);
    });

    test('Terminale se place après la 12e et avant l’universitaire', () {
      final items = levels();
      int rank(String id) =>
          items.firstWhere((l) => l['id'] == id)['order'] as int;
      expect(rank('lvl_terminale'), greaterThan(rank('lvl_12')));
      expect(rank('lvl_terminale'), lessThan(rank('lvl_l1')));
    });
  });

  group('Description des parcours', () {
    test('aucune question d’etat civil', () {
      // « Etes-vous marie(e) ? » et « Avez-vous des enfants ? » : sans
      // rapport avec la competence, et c'est le type de donnee qui fonde une
      // discrimination a l'embauche. Retirees, elles ne doivent pas revenir.
      final ids = load('teacher_onboarding').steps.map((s) => s.id).toList();
      expect(ids, isNot(contains('married')));
      expect(ids, isNot(contains('children')));

      final fields = load(
        'teacher_onboarding',
      ).steps.map((s) => s.fieldId).whereType<String>();
      expect(fields, isNot(contains('married')));
      expect(fields, isNot(contains('has_children')));
    });

    test('le parcours enseignant ne pose que des questions', () {
      final spec = load('teacher_onboarding');

      expect(spec.audience, 'TEACHER');
      // Les ecrans de presentation sont passes apres la creation du compte
      // (presentation.json) : l'inscription ne contient plus que des
      // questions, et va donc droit au but.
      for (final step in spec.steps) {
        expect(
          step.type.collectsAnswer,
          isTrue,
          reason: '${step.id} n’est pas une question',
        );
      }
      expect(spec.steps.length, greaterThan(8));
    });

    test('le parcours etablissement demande qui inscrit', () {
      /*
       * L'etape ne vient plus en PREMIER depuis le 23/10 : le numero et le
       * mot de passe la precedent, parce qu'un compte se fait de ces deux
       * choses et que le reste est du profil.
       *
       * --- Ce qui a bouge le 08/12, et ce que cela coute ---------------
       *
       * « Simplifier les inscriptions : max 3 infos. » Pour une ecole, les
       * trois sont le nom de l’etablissement, le nom du responsable et le
       * numero. La FONCTION du responsable est la quatrieme : elle part
       * dans `institution_details`, a la completion.
       *
       * ⚠ **Elle reste obligatoire, mais la completion ne l’est pas.** Une
       * ecole qui appuie sur « Plus tard » garde donc un responsable sans
       * fonction declaree — ce qui n’etait pas possible avant. C’est la
       * consequence directe de la regle des trois informations, et elle est
       * ecrite ici plutot que decouverte plus tard : la fonction engage une
       * responsabilite, et on ne l’a plus au moment ou le compte s’ouvre.
       *
       * Ce qui ne change pas : elle est demandee, obligatoire dans son
       * ecran, et choisie dans une liste.
       */
      final spec = load('institution_onboarding');
      expect(spec.audience, 'INSTITUTION');

      // Le nom de l'etablissement des la premiere question (20/12) : il
      // s'affiche en tete du tableau de bord.
      final premiere = spec.steps.first;
      expect(premiere.fields.map((f) => f.id), ['institution_name', 'phone']);

      // Puis le nom du responsable.
      final identite = spec.steps.firstWhere(
        (s) => s.id == 'institution_identity',
      );
      expect(identite.type, StepType.form);
      expect(identite.fields.map((f) => f.id), ['manager_name']);

      // La fonction, repoussee mais toujours exigee.
      final details = spec.steps.firstWhere(
        (s) => s.id == 'institution_details',
      );
      final role = details.fields.firstWhere((f) => f.id == 'manager_role');
      expect(role.required, isTrue);
      expect(role.optionsSource, 'institution_roles');

      // Et elle est bien hors de l’inscription, pas seulement ailleurs
      // dans le fichier.
      expect(spec.inscription, isNot(contains('institution_details')));
      expect(spec.inscription, contains('institution_identity'));
    });

    test('chaque etape de saisie porte une cle de reponse', () {
      for (final name in ['teacher_onboarding', 'institution_onboarding']) {
        final spec = load(name);
        for (final step in spec.steps) {
          if (!step.type.collectsAnswer) continue;
          if (step.type == StepType.form) {
            expect(
              step.fields,
              isNotEmpty,
              reason: '${step.id} est un formulaire sans champ',
            );
            continue;
          }
          // Une etape de depot range chaque fichier sous son propre
          // identifiant : un `fieldId` unique ne suffirait pas a distinguer
          // le CV du diplome.
          if (step.type == StepType.upload) {
            expect(
              step.uploads,
              isNotEmpty,
              reason: '${step.id} est un depot sans fichier declare',
            );
            for (final upload in step.uploads) {
              expect(upload.id, isNotEmpty);
              expect(upload.label, isNotEmpty);
            }
            continue;
          }
          expect(
            step.fieldId,
            isNotNull,
            reason: '${step.id} ne sait pas ou ranger sa reponse',
          );
        }
      }
    });

    test('les cles de reponse sont uniques dans un parcours', () {
      for (final name in ['teacher_onboarding', 'institution_onboarding']) {
        final spec = load(name);
        final keys = <String>[];
        for (final step in spec.steps) {
          if (step.fieldId != null) keys.add(step.fieldId!);
          keys.addAll(step.fields.map((f) => f.id));
        }
        expect(
          keys.toSet().length,
          keys.length,
          reason:
              'cle dupliquee dans $name : une reponse en ecraserait '
              'une autre',
        );
      }
    });

    test('une liste dynamique reference le referentiel, jamais une copie', () {
      final spec = load('teacher_onboarding');
      final subjects = spec.steps.firstWhere((s) => s.id == 'subjects');

      // Les matieres viennent du back-office (§8) : les figer dans le JSON
      // ferait diverger les deux clients au premier ajout.
      expect(subjects.optionsSource, 'subjects');
      expect(subjects.options, isEmpty);
    });

    test('AUCUN PARCOURS NE DEMANDE D’ARGENT POUR S’INSCRIRE', () {
      /*
       * --- Trois états pour une même règle -----------------------------
       *
       * Ce qu'on protège n'a pas changé depuis le début : **s'inscrire ne
       * coûte rien**. Sa forme, si.
       *
       *   * avant le 24/09 : l'offre n'était pas dans le parcours ;
       *   * du 24/09 au 28/10 : elle y était, en **dernière** page, avec un
       *     « Rester au gratuit » obligatoire — on demande l'argent après
       *     l'effort, jamais avant, et le refus était ce qui empêchait le
       *     péage ;
       *   * depuis le 28/10 : elle n'y est plus du tout.
       *
       * La raison du retrait tient en une ligne : **rien n'était encaissé.**
       * `profiles.pending_plan` porte le commentaire « formule choisie à
       * l'inscription et pas encore payée », et les droits viennent de
       * `plan`, qu'aucun code n'écrit. L'écran demandait donc une décision
       * entre 50 000 et 200 000 GNF qu'il ne pouvait pas honorer, juste
       * avant d'entrer.
       *
       * L'épreuve est **plus forte** qu'avant : il n'y a plus de refus à
       * vérifier, puisqu'il n'y a plus rien à refuser.
       *
       * ⚠ Ce qui se perd : l'intention déclarée. On ne sait plus, à
       * l'inscription, quelle formule la personne aurait prise. C'était un
       * signal commercial, et le seul usage de `pending_plan`.
       */
      for (final name in [
        'teacher_onboarding',
        'institution_onboarding',
        'student_onboarding',
      ]) {
        final etapes = load(name).steps;

        // Un garde-fou sur le garde : une lecture qui rendrait zéro étape
        // ferait passer l'assertion suivante en ne regardant rien.
        expect(
          etapes.length,
          greaterThan(5),
          reason: '$name : parcours illisible',
        );

        expect(
          [for (final e in etapes) e.type],
          isNot(contains(StepType.planSelect)),
          reason: '$name : une page de formule est revenue dans l’inscription',
        );
      }
    });

    test('les classes suivent le cycle, les matieres suivent les classes', () {
      // Le cycle suffit pour les classes. Pour les matieres il ne suffit
      // plus : « LYCEE » proposait la philosophie a un professeur de 11eme,
      // ou elle ne s'enseigne pas encore.
      final spec = load('teacher_onboarding');
      expect(
        spec.steps.firstWhere((s) => s.id == 'levels').optionsFilter?.field,
        'cycles',
      );
      expect(
        spec.steps.firstWhere((s) => s.id == 'subjects').optionsFilter?.field,
        'level_ids',
      );
    });

    test('la section se deduit de l’indice de l’etape', () {
      final spec = load('teacher_onboarding');

      expect(spec.sectionOf(0).id, spec.sections.first.id);
      expect(spec.sectionOf(spec.steps.length - 1).id, spec.sections.last.id);
    });
  });

  group('Estimation de trajet', () {
    test('convertit une distance en duree lisible', () {
      const estimate = RangeEstimate(kind: 'travel_time', minutesPerUnit: 4);

      expect(estimate.describe(0), 'sur place');
      expect(estimate.describe(5), 'environ 20 min');
      expect(estimate.describe(15), 'environ 1h');
      expect(estimate.describe(20), 'environ 1h20');
    });
  });
}
