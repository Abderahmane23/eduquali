import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/core/constants/app_constants.dart';
import 'package:veriprof/core/utils/validators.dart';
import 'package:veriprof/domain/entities/onboarding_spec.dart';

/// L'inscription professeur telle que la note manuscrite du 21/09 la demande.
///
/// Chaque test porte une demande de la feuille. Ils échoueront le jour où
/// quelqu'un remettra ce qui vient d'être retiré.
void main() {
  OnboardingFlowSpec load(String name) => OnboardingFlowSpec.fromJson(
    jsonDecode(File('assets/onboarding/$name.json').readAsStringSync())
        as Map<String, dynamic>,
  );

  final teacher = load('teacher_onboarding');
  final steps = teacher.steps;
  OnboardingStep step(String id) => steps.firstWhere((s) => s.id == id);
  bool has(String id) => steps.any((s) => s.id == id);

  group('Ce que la note retire', () {
    test('la page « Kilomètres » a disparu', () {
      // Personne ne sait convertir son trajet en kilomètres : la zone se dit
      // en quartiers.
      expect(has('max_distance'), isFalse);
      expect(
        steps.any((s) => s.type == StepType.range),
        isFalse,
        reason: 'un curseur kilométrique est revenu',
      );
    });

    test('« Dernière expérience » a cédé la place au dépôt de documents', () {
      expect(has('past_experience'), isFalse);
      expect(has('documents'), isTrue);
      expect(step('documents').type, StepType.upload);
    });

    test('les deux étapes de disponibilité n’en font plus qu’une', () {
      expect(has('work_days'), isFalse);
      expect(has('work_hours'), isFalse);
      expect(step('availability').type, StepType.dayHours);
    });

    test('le choix du pays a disparu', () {
      // La Guinée est le seul pays servi : proposer le Sénégal laissait
      // croire qu'un numéro étranger passerait.
      final fields = [for (final s in steps) ...s.fields];
      expect(fields.any((f) => f.id == 'country'), isFalse);
      expect(fields.any((f) => f.optionsSource == 'countries'), isFalse);
    });
  });

  group('Ce que la note ajoute', () {
    test(
      '« Sélectionnez vos services » arrive avant tout le reste du métier',
      () {
        /*
       * Elle était en deuxième position. Depuis le 23/10, le numéro et le
       * mot de passe ouvrent le parcours : un compte se fait de ces deux
       * choses, et tout le reste est du profil.
       *
       * Ce qui compte n'était pas le rang mais l'ordre : cette réponse
       * décide de ce qu'on demande ensuite — cycles, classes, matières,
       * disponibilités. Posée après elles, elle rendrait caduques les
       * réponses déjà données.
       */
        final ids = steps.map((s) => s.id).toList();
        expect(ids, contains('services'));

        for (final apres in ['cycles', 'levels', 'subjects', 'availability']) {
          if (!ids.contains(apres)) continue;
          expect(
            ids.indexOf('services'),
            lessThan(ids.indexOf(apres)),
            reason: '« $apres » est demandé avant de savoir ce qu’il propose',
          );
        }

        expect(
          step('services').options.map((o) => o.value),
          containsAll(['HOME', 'FULL_TIME']),
        );
      },
    );

    test('le dépôt attend un CV et un diplôme', () {
      final ids = step('documents').uploads.map((u) => u.id);
      expect(ids, containsAll(['cv_path', 'diploma_path']));
    });

    test('plusieurs matières restent possibles', () {
      expect(step('subjects').type, StepType.multiChoice);
      expect(step('subjects').minSelected, greaterThanOrEqualTo(1));
    });
  });

  group('« Passer » se mérite, écran par écran', () {
    /*
     * Les seuls écrans qu'un professeur peut passer, et pourquoi.
     *
     * La règle était « aucun sauf le dépôt ». Elle visait juste — une étape
     * qu'on passe finit vide, et un profil vide ne se vend pas — mais elle
     * comparait un identifiant, pas une raison. Le jour où un écran mérite
     * vraiment d'être passé, elle ne laisse le choix qu'entre la contourner
     * et l'affaiblir, et les deux se font d'une ligne sans rien expliquer.
     *
     * La liste porte donc la raison. Y inscrire un écran demande d'écrire
     * pourquoi son absence de réponse **dit quelque chose** plutôt que de
     * perdre quelque chose — c'est la question à laquelle il faut savoir
     * répondre, et une ligne de code ne la pose pas.
     */
    const passables = <String, String>{
      'documents':
          'un candidat n’a pas toujours son diplôme sous la main ; le lui '
          'réclamer avant de l’inscrire le ferait abandonner',
      // « live_days » est parti de cette liste le 28/10, avec son écran.
      //
      // Sa justification tenait et mérite d'être rappelée : passer cet écran
      // était une **réponse** — un professeur qui ne tient aucun direct n'a
      // rien à y dire, et sa fiche se tait au lieu d'annoncer « 0 séance par
      // semaine ». Les autres écrans n'ont pas cette propriété : personne
      // n'enseigne « aucune matière ».
      //
      // Le garde ci-dessous refuse une ligne sans écran, et c'est lui qui a
      // signalé celle-ci : « la liste survit à sa raison d'être ».
    };

    test('les écrans passables sont ceux qu’on a déclarés', () {
      final declares = passables.keys.toSet();
      final reels = {
        for (final s in steps)
          if (s.optional) s.id,
      };

      expect(
        reels.difference(declares),
        isEmpty,
        reason:
            'ces écrans se passent sans raison écrite, et finiront vides. '
            'Inscrivez-les dans « passables » avec ce que leur silence dit.',
      );
      expect(
        declares.difference(reels),
        isEmpty,
        reason:
            'ces écrans ne se passent plus : retirez leur ligne, sinon la '
            'liste survit à sa raison d’être',
      );
    });

    test('le dépôt du CV et du diplôme se passe', () {
      expect(step('documents').optional, isTrue);
    });
  });

  group('Le numéro est guinéen, et verrouillé', () {
    test('neuf chiffres, soit treize caractères avec l’indicatif', () {
      expect(AppConstants.phonePrefix, '+224');
      expect(Validators.normalizePhone('620000001').length, 13);
    });

    test('huit ou dix chiffres sont refusés', () {
      expect(Validators.phone('62000000'), isNotNull);
      expect(Validators.phone('6200000012'), isNotNull);
      expect(Validators.phone('620000001'), isNull);
    });

    test('la saisie reste bornée à neuf chiffres', () {
      /*
       * --- Ce contrôle a changé de forme le 28/10 ----------------------
       *
       * Il lisait `maxLength: 9` et `FilteringTextInputFormatter.digitsOnly`
       * dans le source. Les deux ont disparu, et **la règle n'a pas bougé**.
       *
       * Le champ affiche désormais le numéro groupé — « 620 12 12 12 », la
       * seule forme autorisée — donc il accepte douze caractères à l'écran :
       * neuf chiffres et trois espaces. Borner à neuf aurait bloqué la
       * saisie au septième chiffre.
       *
       * Ce qui borne vraiment, c'est `ChampNumero._enForme`, qui tronque à
       * neuf chiffres quoi qu'on tape. **C'est `numero_en_forme_test.dart`
       * qui le vérifie**, et il le vérifie mieux : il tape treize chiffres
       * dans un vrai champ et compte ce qui reste, là où cette épreuve-ci
       * lisait une constante.
       *
       * Ce qui reste ici, c'est ce que l'autre fichier ne couvre pas :
       * l'indicatif fixe.
       */
      final source = File(
        'lib/presentation/screens/onboarding/onboarding_steps.dart',
      ).readAsStringSync();

      // L'indicatif n'est plus déduit d'un pays : il est fixe.
      expect(source.contains('_dialPrefix'), isFalse);
      expect(source.contains('AppConstants.phonePrefix'), isTrue);

      // Le champ dédié existe toujours : sans lui, le groupage disparaîtrait
      // sans que rien d'autre ne le signale.
      expect(source.contains('class ChampNumero'), isTrue);
    });
  });
}
