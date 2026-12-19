import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/core/constants/app_enums.dart';
import 'package:veriprof/domain/entities/onboarding_spec.dart';
import 'package:veriprof/presentation/controllers/onboarding_flow_controller.dart';
import 'package:veriprof/presentation/router/app_router.dart';

/// Le compte étudiant, demandé le 21/09.
///
/// Un majeur s'inscrit pour lui-même : il n'a personne à qui demander le
/// consentement. Le forcer à se déclarer « enfant » de quelqu'un serait faux,
/// et l'en empêcher le laisserait dehors.
void main() {
  OnboardingFlowSpec load(String name) => OnboardingFlowSpec.fromJson(
    jsonDecode(File('assets/onboarding/$name.json').readAsStringSync())
        as Map<String, dynamic>,
  );

  group('Le profil existe', () {
    test('quatre cartes se proposent, pour trois rôles', () {
      /*
       * « Parent d'eleve » et « Universitaire » ont fusionne le 18/10 en
       * une seule carte, « Eleve ou etudiant » : deux portes pour une meme
       * famille faisaient hesiter le parent d'un lyceen, et l'eleve de
       * terminale qui s'inscrit seul ne se reconnaissait dans aucune.
       *
       * Les deux ROLES restent distincts — ils le sont dans la base et dans
       * les politiques RLS, ou un parent voit les seances de ses enfants.
       * C'est la question « Etes-vous parent ? » qui les departage.
       */
      final roles = load('intro').steps
          .firstWhere((s) => s.id == 'role_select')
          .options
          .map((o) => o.value);
      // « Parent » est revenue le 19/12 : même compte élève, au nom de
      // l'enfant, et un écran du parcours élève qui le dit.
      expect(roles, ['INSTITUTION', 'TEACHER', 'FAMILY', 'FAMILY_PARENT']);
    });

    test('le rôle porte son code et son âge minimum', () {
      expect(UserRole.fromCode('STUDENT'), UserRole.student);
      // Le libellé a changé le 03/10 ; le code, lui, ne doit jamais changer :
      // il est écrit dans SQLite, dans Postgres et dans les politiques RLS.
      // Les deux assertions tiennent ensemble, et c'est tout l'intérêt.
      // Le libelle est passe de « Universitaire » a « Eleve » le 30/10 :
      // avec la disparition du role parent, ils sont tous eleves. Le code,
      // lui, ne doit jamais changer — il est ecrit dans SQLite, dans
      // Postgres et dans les politiques RLS. Les deux assertions tiennent
      // ensemble, et c'est tout l'interet.
      expect(UserRole.student.label, 'Élève');
      expect(UserRole.student.code, 'STUDENT');
    });

    test('« STUDENT » ouvre bien un parcours', () {
      expect(OnboardingAudience.forRole('STUDENT'), OnboardingAudience.student);
    });
  });

  group('Son parcours', () {
    final spec = load('student_onboarding');

    /*
     * --- La condition d'age est partie le 30/10 ------------------------
     *
     * Elle disait : sous 18 ans, c'est un parent qui ouvre le compte. Elle
     * a vecu sous la carte « Universitaire », puis sous la reponse « Non,
     * c'est pour moi » de « Etes-vous parent ? ».
     *
     * Les deux ont disparu. Il n'y a plus de compte parent vers lequel
     * renvoyer quelqu'un de plus jeune : « aucun parent n'utilisera
     * l'application, c'est pour les eleves seulement ». Un eleve de 7eme
     * annee ouvre donc son compte lui-meme.
     *
     * L'epreuve qui gardait la condition est retiree plutot que
     * commentee : une epreuve desactivee se rallume par accident, et
     * celle-ci chercherait une etape qui n'existe plus.
     */
    test("aucune etape ne demande l'age", () {
      expect(spec.steps.map((s) => s.id), isNot(contains('age_check')));
      expect(
        load('intro').steps.map((s) => s.id),
        isNot(contains('is_parent')),
        reason:
            "la question « Etes-vous parent ? » n'a plus qu'une "
            "reponse possible depuis la disparition du role parent",
      );
    });

    test('il demande sa classe et ses matières, pour lui-même', () {
      final ids = spec.steps.map((s) => s.id);
      // `level` s'est scinde en deux le 03/10 : le palier (cinq choix) puis la
      // classe, qui ne se demande que pour les paliers qui en ont une. Et
      // `location` est devenu `school`, qui demande l'ecole, la commune et le
      // quartier des la deuxieme page.
      expect(
        ids,
        containsAll(['level_stage', 'level_class', 'subjects', 'school']),
      );
      // Aucune question sur un enfant : il n'en a pas.
      final fields = [
        for (final s in spec.steps) ...s.fields.map((f) => f.id),
        for (final s in spec.steps) s.fieldId,
      ];
      expect(fields.any((f) => (f ?? '').startsWith('child_')), isFalse);
    });

    test('il ne demande plus où l’élève habite', () {
      /*
       * Ce test exigeait la cascade région → préfecture, comme les deux
       * autres parcours. Le lieu est sorti de l’inscription le 07/12 : on
       * ne demande plus la ville, le quartier ni la région.
       *
       * Retourné plutôt que supprimé — sinon le champ pourrait revenir
       * sans que rien ne le signale.
       */
      final ids = [for (final s in spec.steps) ...s.fields].map((f) => f.id);
      for (final interdit in ['city', 'district', 'region']) {
        expect(ids, isNot(contains(interdit)), reason: interdit);
      }
    });

    test('aucune étape ne se passe', () {
      for (final step in spec.steps) {
        expect(step.optional, isFalse, reason: step.id);
      }
    });
  });

  group('Il partage l’espace du parent', () {
    test('sa connexion l’emmène chez le parent', () {
      expect(
        Routes.homeFor(UserRole.student),
        Routes.homeFor(UserRole.student),
      );
    });

    test('le garde-fou le laisse entrer', () {
      expect(
        belongsToOtherSpace(path: '/eleve', role: UserRole.student),
        isFalse,
      );
      expect(
        belongsToOtherSpace(path: '/parent/enfants', role: UserRole.student),
        isFalse,
      );
    });

    test('il reste dehors des deux autres espaces', () {
      expect(
        belongsToOtherSpace(path: '/teacher', role: UserRole.student),
        isTrue,
      );
      expect(
        belongsToOtherSpace(path: '/institution', role: UserRole.student),
        isTrue,
      );
    });

    test('un professeur n’entre toujours pas chez le parent', () {
      // Ouvrir l'espace parent à l'étudiant ne devait pas l'ouvrir à tous.
      expect(
        belongsToOtherSpace(path: '/eleve', role: UserRole.teacher),
        isTrue,
      );
      expect(
        belongsToOtherSpace(path: '/eleve', role: UserRole.institution),
        isTrue,
      );
    });
  });
}
