import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/domain/usecases/classement.dart';

/// Le classement des cours vidéo.
///
/// --- Ce que ces épreuves gardent -----------------------------------------
///
/// Le classement d'avant, côté site : `liste.sort((a, b) => b.sales - a.sales)`.
/// Une ligne, et rien de faux dedans — tant que les vues ne valaient rien.
///
/// Le lot 6 paie 10 000 GNF pour 1 000 vues. À partir de là, un classement par
/// popularité se nourrit de lui-même : le premier est vu parce qu'il est
/// premier, donc il reste premier, donc il est payé. Et un cours neuf entre à
/// zéro derrière tout le monde, pour toujours.
///
/// Aucun des deux ne lève. Une liste ordonnée a l'air d'une liste ordonnée.
void main() {
  final leJour = DateTime.utc(2026, 10, 23, 12);

  /// Un cours, décrit par ce qui le classe et rien d'autre.
  ({String nom, Classable quoi}) cours(
    String nom, {
    int vues = 0,
    int ventes = 0,
    int pertinence = 0,
    int ageJours = 100,
  }) => (
    nom: nom,
    quoi: Classable(
      vues: vues,
      ventes: ventes,
      pertinence: pertinence,
      creeLe: leJour.subtract(Duration(days: ageJours)),
    ),
  );

  List<String> noms(List<({String nom, Classable quoi})> liste) => [
    for (final c in liste) c.nom,
  ];

  List<String> ordre(
    List<({String nom, Classable quoi})> liste, {
    int parPage = 8,
  }) => noms(
    classer(
      liste,
      selon: (c) => c.quoi,
      parPage: parPage,
      maintenant: leJour,
    ),
  );

  group('Les deux nombres viennent du fichier partagé', () {
    final fixture =
        jsonDecode(
              File(
                '../../shared/classement/regles.json',
              ).readAsStringSync(),
            )
            as Map<String, dynamic>;

    test('la fenêtre et la part sont celles du fichier', () {
      expect(fenetreJours, fixture['fenetreJours']);
      expect(partNeufs, fixture['partNeufs']);
    });

    test('le site applique les mêmes', () {
      final site = File(
        '../web/src/lib/classement.ts',
      ).readAsStringSync();
      expect(
        RegExp(r'FENETRE_JOURS = (\d+)').firstMatch(site)?.group(1),
        '${fixture['fenetreJours']}',
        reason:
            'le site et l’application classeraient le même catalogue '
            'différemment : deux produits pour un seul',
      );
      expect(
        RegExp(r'PART_NEUFS = ([0-9.]+)').firstMatch(site)?.group(1),
        '${fixture['partNeufs']}',
      );
    });
  });

  group('La pertinence passe avant la popularité', () {
    test('un cours très vu mais hors sujet reste derrière', () {
      /*
       * Le cas concret : une famille suit un enfant de CE1, et le cours le
       * plus vu du catalogue est un cours de terminale. Le lui montrer en
       * tête apprend que l'accueil ne sait pas à qui il parle.
       */
      expect(
        ordre([
          cours('terminale', vues: 9000),
          cours('ce1', vues: 3, pertinence: 1),
        ]),
        ['ce1', 'terminale'],
      );
    });

    test('à pertinence égale, la popularité tranche', () {
      expect(
        ordre([
          cours('peu', vues: 10, pertinence: 1),
          cours('beaucoup', vues: 900, pertinence: 1),
        ]),
        ['beaucoup', 'peu'],
      );
    });

    test('à vues égales, les ventes tranchent', () {
      // Un achat est un jugement plus coûteux qu'une vue.
      expect(
        ordre([
          cours('vu', vues: 500),
          cours('vendu', vues: 500, ventes: 4),
        ]),
        ['vendu', 'vu'],
      );
    });
  });

  group('La fenêtre de sept jours', () {
    test('un cours de six jours est neuf, un de huit ne l’est plus', () {
      expect(estNeuf(cours('six', ageJours: 6).quoi, leJour), isTrue);
      expect(estNeuf(cours('huit', ageJours: 8).quoi, leJour), isFalse);
    });

    test('une date dans le futur n’est pas une nouveauté', () {
      // Une horloge de travers donnerait la première page pour toujours.
      expect(estNeuf(cours('demain', ageJours: -1).quoi, leJour), isFalse);
    });

    test('deux places sur une page de huit, une seule sur une page de deux', () {
      expect(placesNeuves(8), 2);
      expect(placesNeuves(20), 5);
      // Au moins une : sinon la fenêtre est une politesse sans effet.
      expect(placesNeuves(2), 1);
      expect(placesNeuves(1), 1);
    });

    test('un cours neuf sans compteurs entre en première page', () {
      /*
       * Sans cette règle, « neuf » finit dernier et n'a aucune façon
       * d'obtenir sa première vue : il est à zéro derrière des cours qui sont
       * à mille parce qu'ils ont été montrés.
       */
      expect(
        ordre([
          cours('etabli1', vues: 5000),
          cours('etabli2', vues: 4000),
          cours('etabli3', vues: 3000),
          cours('neuf', ageJours: 1),
        ]).first,
        'neuf',
      );
    });

    test('la fenêtre ne donne pas toute la page aux nouveautés', () {
      // Trois cours neufs, deux places : le troisième attend son tour comme
      // les autres. La moitié d'une page de nouveautés rendrait la popularité
      // muette.
      expect(
        ordre([
          cours('etabli', vues: 5000),
          cours('neuf1', ageJours: 1),
          cours('neuf2', ageJours: 2),
          cours('neuf3', ageJours: 3),
        ]),
        ['neuf1', 'neuf2', 'etabli', 'neuf3'],
      );
    });

    test('les places réservées ne se redistribuent pas à chaque pertinence', () {
      /*
       * Un accueil de vingt cours sur quatre niveaux de pertinence aurait
       * autrement huit nouveautés dispersées dans la liste, et la pertinence
       * ne se lirait plus.
       */
      expect(
        ordre(
          [
            cours('pertinent-etabli', pertinence: 2, vues: 900),
            cours('pertinent-neuf', pertinence: 2, ageJours: 1),
            cours('autre-etabli', pertinence: 1, vues: 900),
            cours('autre-neuf', pertinence: 1, ageJours: 1),
          ],
          parPage: 4,
        ),
        ['pertinent-neuf', 'pertinent-etabli', 'autre-etabli', 'autre-neuf'],
      );
    });
  });

  group('Ce que le classement ne fait pas', () {
    test('il ne coupe pas la liste', () {
      // `parPage` dit sur combien de places la part réservée se calcule. Ce
      // que l'écran montre, c'est l'écran qui le tranche.
      expect(
        ordre([for (var i = 0; i < 30; i++) cours('c$i', vues: i)]),
        hasLength(30),
      );
    });

    test('une liste vide reste vide', () {
      expect(ordre([]), isEmpty);
    });
  });
}
