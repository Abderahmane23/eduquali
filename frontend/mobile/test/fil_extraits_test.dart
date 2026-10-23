import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/presentation/theme/app_theme.dart';
import 'package:veriprof/presentation/widgets/vignette_cours.dart';

/// Le fil de bandes-annonces, et ce que sa forme dit.
///
/// --- La décision que ces épreuves gardent --------------------------------
///
/// « Vignette **verticale** pour les courts, **horizontale** pour les longs :
/// la forme suffit, aucune étiquette. »
///
/// Une étiquette revient toujours : elle paraît gratuite, elle rassure celui
/// qui l'ajoute, et rien ne lève quand elle apparaît. Ces épreuves sont là
/// pour que son retour soit une décision écrite.
void main() {
  Future<void> poser(
    WidgetTester tester, {
    required FormeVignette forme,
    Duration? duree,
    String titre = 'Les fonctions affines',
  }) async {
    tester.view.physicalSize = const Size(360, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        home: Scaffold(
          body: Center(
            child: SizedBox(
              width: forme == FormeVignette.debout ? 118 : 240,
              child: VignetteCours(
                forme: forme,
                titre: titre,
                duree: duree,
                matiere: 'Mathématiques',
                onTap: () {},
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pump();
  }

  group('Les deux formes', () {
    testWidgets('debout, c’est plus haut que large', (tester) async {
      await poser(tester, forme: FormeVignette.debout);
      final image = tester.getSize(find.byType(AspectRatio));
      expect(
        image.height,
        greaterThan(image.width),
        reason: 'un extrait doit se voir debout, comme tout ce qui est court',
      );
    });

    testWidgets('couché, c’est plus large que haut', (tester) async {
      await poser(tester, forme: FormeVignette.couche);
      final image = tester.getSize(find.byType(AspectRatio));
      expect(image.width, greaterThan(image.height));
    });

    test('les deux rapports sont ceux du format', () {
      // 9:16 et 16:9 : les formats que tournent les téléphones, et ceux que
      // les plateformes ont appris aux gens à reconnaître.
      expect(FormeVignette.debout.rapport, 9 / 16);
      expect(FormeVignette.couche.rapport, 16 / 9);
    });
  });

  group('Aucune étiquette', () {
    testWidgets('rien n’annonce le genre sur la vignette', (tester) async {
      /*
       * Les mots qui reviendront : « SHORT », « EXTRAIT », « COURT », « 15 s ».
       * Aucun ne doit être peint sur l'image — la forme le dit déjà, et une
       * étiquette assez petite pour tenir dans un coin est illisible au
       * soleil.
       */
      await poser(tester, forme: FormeVignette.debout);
      for (final mot in ['SHORT', 'Short', 'EXTRAIT', 'Extrait', 'COURT']) {
        expect(
          find.text(mot),
          findsNothing,
          reason: '« $mot » est revenu sur la vignette',
        );
      }
    });

    testWidgets('la durée ne s’affiche que sur la vignette couchée', (
      tester,
    ) async {
      /*
       * Ce n'est pas une étiquette de genre : c'est le chiffre qui rend la
       * forme concrète. Sur une vignette debout il serait de trop — quinze
       * secondes est ce que la forme annonce déjà, et l'écrire reviendrait à
       * étiqueter.
       */
      await poser(
        tester,
        forme: FormeVignette.couche,
        duree: const Duration(minutes: 12),
      );
      expect(find.text('12 min'), findsOne);

      await poser(
        tester,
        forme: FormeVignette.debout,
        duree: const Duration(seconds: 15),
      );
      expect(
        find.text('15 s'),
        findsNothing,
        reason: 'la durée sur une vignette debout est une étiquette déguisée',
      );
    });

    testWidgets('le lecteur d’écran, lui, a le mot', (tester) async {
      // Il ne voit pas la forme. C'est le seul endroit où l'étiquette existe,
      // et c'est le bon.
      await poser(tester, forme: FormeVignette.debout);
      expect(
        find.bySemanticsLabel('Extrait de Les fonctions affines'),
        findsOne,
      );

      await poser(tester, forme: FormeVignette.couche);
      expect(
        find.bySemanticsLabel('Cours : Les fonctions affines'),
        findsOne,
      );
    });
  });

  group('La durée telle qu’elle tient dans un coin', () {
    test('elle porte son unité', () {
      /*
       * Pas « 12:30 » : un chiffre à deux points posé seul sur une image se
       * lit comme une heure de la journée. « 12 min » ne se lit pas deux
       * façons.
       */
      expect(dureeCourte(const Duration(seconds: 45)), '45 s');
      expect(dureeCourte(const Duration(minutes: 12)), '12 min');
      expect(dureeCourte(const Duration(minutes: 12, seconds: 30)), '12 min');
      expect(dureeCourte(const Duration(hours: 1, minutes: 5)), '1 h 05');
      expect(dureeCourte(const Duration(hours: 2)), '2 h 00');
    });

    test('la minute pleine ne s’écrit pas en secondes', () {
      expect(dureeCourte(const Duration(seconds: 59)), '59 s');
      expect(dureeCourte(const Duration(seconds: 60)), '1 min');
    });
  });

  group('Le fil ne compte aucune vue', () {
    final fil = File(
      'lib/presentation/screens/catalog/fil_court_page.dart',
    ).readAsStringSync();
    final code = fil
        .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
        .replaceAll(RegExp(r'^\s*///?.*$', multiLine: true), '');

    test('il n’appelle jamais `signalerVue`', () {
      /*
       * Une vue vaut au moins trente secondes (migration 0042) et un extrait
       * en dure quinze — mais il tourne **en boucle**. Deux tours valent
       * trente secondes, donc un téléphone posé sur une table fabriquerait
       * une vue toutes les trente secondes, et le lot 6 les paie 10 GNF
       * l'unité.
       *
       * Le rôle du fil n'est pas de compter : c'est de faire ouvrir le cours.
       */
      expect(
        code.contains('signalerVue'),
        isFalse,
        reason:
            'le fil signale des vues : en boucle, un téléphone posé sur une '
            'table en fabrique une toutes les trente secondes, et elles sont '
            'payées',
      );
      expect(code.contains('VueComptee'), isFalse);
    });

    test('mais il compte les gestes', () {
      // Un j'aime est une décision, et il est rare. Il nourrit le classement,
      // donc il compte.
      expect(code.contains('basculerJaime'), isTrue);
    });

    test('il démarre muet', () {
      /*
       * Une vidéo qui se lance avec le son dans un taxi, c'est l'application
       * qu'on referme. Lu sur le source parce que l'état initial d'un champ
       * ne se rend pas : il se déclare.
       */
      expect(
        RegExp(r'bool _muet = true;').hasMatch(code),
        isTrue,
        reason: 'le fil ne démarre plus muet',
      );
    });

    test('un seul lecteur vivant à la fois', () {
      /*
       * Les téléphones visés ont un ou deux gigaoctets. Six contrôleurs
       * vivants jouent six bandes-son et saturent le décodeur matériel.
       */
      expect(code.contains('_fermer()'), isTrue);
      expect(code.contains('ancien?.dispose()'), isTrue);
    });

    test('aucun indicateur de chargement', () {
      // Comme sur l'arrivée : une animation avant le contenu se lit comme
      // une application qui rame.
      expect(code.contains('CircularProgressIndicator'), isFalse);
      expect(code.contains('LinearProgressIndicator'), isFalse);
    });
  });

  group('Une seule place publicitaire sur l’accueil', () {
    /*
     * La maquette en portait deux. Ce produit vend des cours à des familles
     * qui comptent leurs francs ; deux bandeaux dans un écran disent qu'on
     * vend de l'attention. Et une place rare vaut plus cher qu'une place
     * commune — y compris pour celui qui la facture 500 000 GNF.
     *
     * Le code n'en avait déjà qu'une par accueil, et `PromotionSlot` n'affiche
     * que `promotions.first`. Ces épreuves ne corrigent donc rien : elles
     * gardent un état correct contre la maquette, qui, elle, reste dans le
     * dossier et sera relue.
     */
    for (final accueil in [
      'parent_dashboard.dart',
      'student_dashboard.dart',
    ]) {
      test('$accueil n’en monte qu’une', () {
        final source = File(
          'lib/presentation/screens/dashboards/$accueil',
        ).readAsStringSync();
        final code = source
            .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
            .replaceAll(RegExp(r'^\s*//.*$', multiLine: true), '');
        expect(
          RegExp(r'PromotionSlot\(\)').allMatches(code).length,
          1,
          reason: 'deux bandeaux dans un écran disent qu’on vend l’attention',
        );
      });
    }

    test('le composant n’affiche qu’une promotion', () {
      final source = File(
        'lib/presentation/screens/shared/promotion_slot.dart',
      ).readAsStringSync();
      // `promotions.first` : une seule, même quand le serveur en sert
      // plusieurs. La deuxième place n'existe pas, donc elle ne se vend pas.
      expect(source.contains('promotions.first'), isTrue);
    });
  });
}
