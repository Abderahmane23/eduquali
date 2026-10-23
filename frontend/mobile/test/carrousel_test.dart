import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/presentation/theme/app_theme.dart';
import 'package:veriprof/presentation/widgets/kit.dart';

/// La carte suivante doit dépasser — et de la même façon partout.
///
/// --- Pourquoi cette épreuve -----------------------------------------------
///
/// On ne fait pas défiler une rangée dont on ne voit pas qu'elle continue.
/// C'est ce que YouTube fait et que nous ne faisions qu'à moitié : la carte
/// mesurait 230 points, quel que soit le téléphone. Sur 360 points la
/// suivante se montrait sur 37 % d'elle-même ; sur 412, sur 60 %.
///
/// Trop peu, on ne voit pas qu'il y a une suite. Trop, on croit lire deux
/// cartes côte à côte et on n'en fait défiler aucune.
///
/// Aucun des deux ne lève. Ils se voient en tenant deux téléphones l'un à
/// côté de l'autre — ce que personne ne fait.
void main() {
  /// Rend un carrousel à une largeur donnée et rend la largeur d'une carte.
  Future<double> largeurDeCarte(WidgetTester tester, double ecran) async {
    tester.view.physicalSize = Size(ecran, 600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        home: Scaffold(
          body: KitCarousel(
            title: 'Cours',
            children: [
              for (var i = 0; i < 6; i++)
                Container(key: ValueKey('c$i'), color: Colors.blue),
            ],
          ),
        ),
      ),
    );
    await tester.pump();

    return tester.getSize(find.byKey(const ValueKey('c0'))).width;
  }

  testWidgets('la carte suivante dépasse, sur un téléphone étroit', (
    tester,
  ) async {
    // 360 points : le plus étroit que l'APK rencontre.
    final carte = await largeurDeCarte(tester, 360);
    const dispo = 360 - 16 * 2; // la page a ses marges

    expect(
      carte,
      lessThan(dispo),
      reason: 'la carte prend toute la rangée : rien ne dit qu’elle continue',
    );
    final depasse = dispo - carte;
    expect(
      depasse / carte,
      greaterThan(0.1),
      reason: 'la carte suivante dépasse trop peu pour se voir',
    );
  });

  testWidgets('elle dépasse de la même façon sur un grand téléphone', (
    tester,
  ) async {
    /*
     * C'est tout l'intérêt d'une fraction. Avec une largeur fixe, un grand
     * téléphone montrait plus de la moitié de la carte suivante — et deux
     * demi-cartes se lisent comme deux cartes, pas comme une rangée qui
     * continue.
     */
    final etroit = await largeurDeCarte(tester, 360);
    final large = await largeurDeCarte(tester, 412);

    final partEtroit = etroit / (360 - 32);
    final partLarge = large / (412 - 32);

    /*
     * 0,05 et non 0,12. Le premier seuil etait trop large pour distinguer :
     * une largeur fixe de 230 donnait un ecart de 0,096, et passait donc.
     * Une epreuve qui accepte le defaut qu'elle vise ne garde rien.
     *
     * En le serrant, elle a trouve autre chose : la borne de la carte etait
     * posee a 340, donc un telephone de 412 points etait deja bride — et la
     * part de l'ecran y redevenait differente.
     */
    expect(
      (partEtroit - partLarge).abs(),
      lessThan(0.05),
      reason:
          'la carte occupe une part très différente de l’écran selon le '
          'téléphone : le dépassement ne veut plus rien dire',
    );
  });

  testWidgets('sur une tablette, une carte reste une carte', (tester) async {
    // Sans borne, une carte de 600 points de large ne se lit plus comme une
    // carte — elle se lit comme une page.
    final carte = await largeurDeCarte(tester, 900);
    expect(carte, lessThan(360));
  });

  testWidgets('une largeur donnée reste respectée', (tester) async {
    // Les appelants qui ont une raison de fixer la largeur la gardent : la
    // fraction est un défaut, pas une règle.
    tester.view.physicalSize = const Size(360, 600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        home: Scaffold(
          body: KitCarousel(
            title: 'Cours',
            itemWidth: 120,
            children: [
              Container(key: const ValueKey('c0'), color: Colors.blue),
              Container(color: Colors.blue),
            ],
          ),
        ),
      ),
    );
    await tester.pump();

    expect(tester.getSize(find.byKey(const ValueKey('c0'))).width, 120);
  });
}
