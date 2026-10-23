import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/domain/usecases/course_relevance.dart';

/// Le catalogue parle-t-il de l'apprenant ?
///
/// Il ne le faisait pas : `published()` ne filtre que le statut, et quelqu'un
/// qui venait de déclarer sa classe et cinq matières voyait le catalogue d'un
/// élève de CE2. Ces règles sont pures, donc vérifiables sans base.
void main() {
  const cours = [
    (id: 'maths_12', subject: 'math', levels: ['lvl_12']),
    (id: 'maths_7', subject: 'math', levels: ['lvl_7']),
    (id: 'hist_12', subject: 'hist', levels: ['lvl_12']),
    (id: 'chim_l1', subject: 'chim', levels: ['lvl_l1']),
  ];

  List<String> ids(
    List<({String id, String subject, List<String> levels})> l,
  ) => [for (final c in l) c.id];

  int affinite(
    LearnerTaste taste,
    ({String id, String subject, List<String> levels}) c,
  ) => courseAffinity(
    taste: taste,
    subjectId: c.subject,
    levelIds: c.levels,
  );

  ({String id, String subject, List<String> levels}) parId(String id) =>
      cours.firstWhere((c) => c.id == id);

  group('le score d’affinité', () {
    /*
     * Le tri, lui, a quitté ce fichier : il vit dans `classement.dart`, avec
     * la fenêtre de sept jours et la popularité en second rang, et ses
     * épreuves sont dans `classement_test.dart`. Ici, le seul score — c'est
     * lui que `classer` prend comme pertinence.
     */
    test('la matière pèse plus que le niveau', () {
      // « Maths en 7ème » reste des maths ; « histoire en 12ème » est la
      // bonne classe dans une matière qu'on ne suit pas.
      final taste = LearnerTaste(levelId: 'lvl_12', subjectIds: {'math'});
      expect(affinite(taste, parId('maths_7')), 2);
      expect(affinite(taste, parId('hist_12')), 1);
      expect(
        affinite(taste, parId('maths_7')),
        greaterThan(affinite(taste, parId('hist_12'))),
      );
    });

    test('les deux ensemble valent plus que chacun', () {
      final taste = LearnerTaste(levelId: 'lvl_12', subjectIds: {'math'});
      expect(affinite(taste, parId('maths_12')), 3);
    });

    test('rien de déclaré ne préfère rien', () {
      // Le score est nul partout, donc `classer` ne fait qu'un paquet et
      // retombe sur la popularité et la fenêtre. C'est le bon défaut : on ne
      // sait rien de cet apprenant, on ne prétend pas savoir.
      for (final c in cours) {
        expect(affinite(const LearnerTaste(), c), 0);
      }
    });

    test('aucun rapport vaut zéro, et non une pénalité', () {
      // Zéro et non -1 : un cours sans rapport descend, il ne disparaît pas.
      // Un catalogue qui rétrécit en silence fait croire qu'il n'y a que
      // trois cours.
      final taste = LearnerTaste(levelId: 'lvl_12', subjectIds: {'math'});
      expect(affinite(taste, parId('chim_l1')), 0);
    });
  });

  group('la mise en avant sur l’accueil', () {
    List<({String id, String subject, List<String> levels})> avant(
      LearnerTaste taste, {
      int max = 4,
    }) => recommendedCourses(
      cours,
      taste: taste,
      subjectOf: (c) => c.subject,
      levelsOf: (c) => c.levels,
      max: max,
    );

    test('ne retient que ce qui correspond vraiment', () {
      final retenus = ids(
        avant(LearnerTaste(levelId: 'lvl_12', subjectIds: {'math'})),
      );
      expect(retenus, containsAll(['maths_12', 'maths_7', 'hist_12']));
      expect(
        retenus,
        isNot(contains('chim_l1')),
        reason: 'ni la matière ni la classe : la section mentirait',
      );
    });

    test('vide quand rien ne correspond, plutôt que remplie au hasard', () {
      expect(
        avant(LearnerTaste(levelId: 'lvl_x', subjectIds: {'angl'})),
        isEmpty,
      );
    });

    test('vide quand on ne sait rien de l’apprenant', () {
      expect(avant(const LearnerTaste()), isEmpty);
    });

    test('respecte le maximum demandé', () {
      expect(
        avant(LearnerTaste(levelId: 'lvl_12', subjectIds: {'math'}), max: 2),
        hasLength(2),
      );
    });
  });
}
