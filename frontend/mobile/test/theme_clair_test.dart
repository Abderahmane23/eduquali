import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/presentation/theme/app_theme.dart';

/// L'application ne peut pas devenir sombre, même sur un téléphone sombre.
///
/// --- Pourquoi ce fichier existe -------------------------------------------
///
/// Trois signalements du 21/10 : « le champ de saisie a un fond noir et le
/// texte écrit dedans est invisible », « le fond des pages est noir ». Une
/// seule cause : `MaterialApp` recevait `theme` **et** `darkTheme` sans
/// `themeMode`, dont la valeur par défaut est `ThemeMode.system`. Un
/// téléphone réglé en sombre obtenait donc `AppTheme.dark`, dont le contraste
/// n'a jamais été repris.
///
/// **Rien ne l'a vu pendant des semaines**, et pour une raison précise :
/// toutes les captures de la présentation passent `AppTheme.light`
/// explicitement. Le défaut ne vivait que dans `app.dart`, c'est-à-dire dans
/// la seule ligne que personne ne rendait.
///
/// Ces épreuves ne lisent pas le code : elles **rendent** l'arbre sous une
/// luminosité système sombre et regardent ce qui en sort. Une garde qui
/// cherche `ThemeMode.light` dans le fichier passerait encore le jour où
/// quelqu'un rebranche `darkTheme` juste à côté.
void main() {
  /// L'arbre posé par `app.dart`, sous la luminosité demandée.
  Future<ThemeData> themeRendu(WidgetTester tester, Brightness systeme) async {
    late ThemeData vu;

    await tester.pumpWidget(
      MediaQuery(
        data: MediaQueryData(platformBrightness: systeme),
        child: MaterialApp(
          // Exactement ce que pose `app.dart` : si l'une de ces deux lignes
          // change là-bas, cette épreuve ne le verra pas — c'est pourquoi la
          // dernière du fichier compare les deux.
          theme: AppTheme.light,
          themeMode: ThemeMode.light,
          home: Builder(
            builder: (context) {
              vu = Theme.of(context);
              return const Scaffold(body: TextField());
            },
          ),
        ),
      ),
    );
    await tester.pump();
    return vu;
  }

  testWidgets('un téléphone en sombre obtient quand même le papier', (
    tester,
  ) async {
    final theme = await themeRendu(tester, Brightness.dark);

    expect(
      theme.brightness,
      Brightness.light,
      reason: 'le thème suit le réglage du système : les champs redeviennent '
          'noirs sur un téléphone sombre',
    );
    expect(theme.scaffoldBackgroundColor, AppTheme.light.scaffoldBackgroundColor);
  });

  testWidgets('le texte saisi reste lisible sur son champ', (tester) async {
    // Le signalement nommait exactement cela : « fond noir, texte noir ».
    // On compare les deux couleurs plutôt que de nommer un code hexadécimal,
    // pour que l'épreuve survive à un ajustement de la palette.
    final theme = await themeRendu(tester, Brightness.dark);

    final fond = theme.inputDecorationTheme.fillColor ?? theme.colorScheme.surface;
    final encre = theme.textTheme.bodyLarge?.color ?? theme.colorScheme.onSurface;

    double luminance(Color c) => c.computeLuminance();

    expect(
      (luminance(fond) - luminance(encre)).abs(),
      greaterThan(0.3),
      reason:
          'le fond du champ et le texte qu’on y tape sont trop proches : '
          'c’est le signalement du 21/10, mot pour mot',
    );
  });

  test('`app.dart` pose bien ces deux lignes, et aucun thème sombre', () {
    /*
     * La seule épreuve qui lise le fichier, et elle est là pour une raison :
     * les deux ci-dessus rendent un arbre que ce test écrit lui-même. Elles
     * prouvent que `themeMode: ThemeMode.light` suffit ; elles ne prouvent
     * pas que l'application le pose.
     *
     * Le défaut d'origine était exactement cet écart : le thème était juste
     * partout où on le rendait, et faux dans la seule ligne que personne ne
     * rendait.
     */
    final source = File('lib/presentation/app.dart')
        .readAsStringSync()
        .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
        .replaceAll(RegExp(r'^[ \t]*//.*$', multiLine: true), '');

    expect(
      source,
      contains('themeMode: ThemeMode.light'),
      reason:
          'sans `themeMode`, la valeur par défaut est `ThemeMode.system` : '
          'un téléphone réglé en sombre retrouve des champs noirs',
    );
    expect(
      source,
      isNot(contains('darkTheme:')),
      reason:
          '`darkTheme` est rebranché. Le contraste de la palette Tableau n’a '
          'pas été repris — champ de saisie en premier. Reprenez-le avant de '
          'rouvrir cette porte.',
    );
  });
}
