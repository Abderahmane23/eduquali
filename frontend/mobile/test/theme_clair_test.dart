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
      reason:
          'le thème suit le réglage du système : les champs redeviennent '
          'noirs sur un téléphone sombre',
    );
    expect(
      theme.scaffoldBackgroundColor,
      AppTheme.light.scaffoldBackgroundColor,
    );
  });

  testWidgets('le texte saisi reste lisible sur son champ', (tester) async {
    // Le signalement nommait exactement cela : « fond noir, texte noir ».
    // On compare les deux couleurs plutôt que de nommer un code hexadécimal,
    // pour que l'épreuve survive à un ajustement de la palette.
    final theme = await themeRendu(tester, Brightness.dark);

    final fond =
        theme.inputDecorationTheme.fillColor ?? theme.colorScheme.surface;
    final encre =
        theme.textTheme.bodyLarge?.color ?? theme.colorScheme.onSurface;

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
          '`darkTheme` est rebranché. Le thème sombre a été **retiré** le '
          '24/10 : `AppTheme.dark` et `Palette.tableau` n’existent plus. '
          'Rouvrir cette porte demande de reprendre le contraste d’abord — '
          'champ de saisie en premier.',
    );
    expect(
      source,
      isNot(contains('AppTheme.dark')),
      reason: 'le thème sombre est revenu dans `app.dart`',
    );
  });

  group('Android : la fenêtre qui porte l’interface', () {
    /*
     * --- Pourquoi ce groupe arrive trois jours après les autres ----------
     *
     * Les épreuves de ce fichier passaient toutes, `themeMode:
     * ThemeMode.light` était bien posé, et **les trois signalements ont
     * tenu**. L’APK 1.19.0 n’a rien changé.
     *
     * La cause était un étage plus bas. `android/app/src/main/res/
     * values-night/styles.xml`, posé par le gabarit de Flutter, donnait aux
     * deux thèmes de fenêtre le parent `Theme.Black.NoTitleBar`. Le
     * commentaire du gabarit dit ce que ça fait :
     *
     *     « This theme determines the color of the Android Window while your
     *       Flutter UI initializes, as well as behind your Flutter UI while
     *       its running. »
     *
     * Et aucun thème ne déclarait `forceDarkAllowed`, qui vaut `true` par
     * défaut : Android, One UI et MIUI étaient libres d’inverser les
     * couleurs de l’application.
     *
     * Rien de tout cela n’est visible depuis Dart. L’inversion a lieu
     * **sous** Flutter : aucun `pumpWidget`, aucune capture, aucune lecture
     * de `app.dart` ne pouvait la voir. C’est pourquoi ces épreuves lisent
     * du XML — le seul endroit où la décision est écrite.
     */
    final valeurs = Directory('android/app/src/main/res');

    test('aucun jeu de ressources « night »', () {
      final nuit = valeurs
          .listSync()
          .whereType<Directory>()
          .where((d) => d.path.contains('-night'))
          .map((d) => d.path.split(RegExp(r'[\\/]')).last)
          .toList();

      expect(
        nuit,
        isEmpty,
        reason:
            'Android choisira ces ressources sur un téléphone réglé en '
            'sombre, et la fenêtre derrière l’interface redeviendra noire. '
            'C’est le défaut du 21/10, qui a survécu à trois corrections '
            'côté Dart.',
      );
    });

    test('les deux thèmes de fenêtre refusent l’inversion du système', () {
      final styles = File(
        '${valeurs.path}/values/styles.xml',
      ).readAsStringSync();

      // Les deux thèmes que le gabarit Flutter déclare, et qu’il faut tenir
      // tous les deux : l’un porte le démarrage, l’autre ce qu’on voit
      // derrière l’interface.
      for (final nom in ['LaunchTheme', 'NormalTheme']) {
        final debut = styles.indexOf('name="$nom"');
        expect(debut, greaterThan(-1), reason: '$nom a disparu de styles.xml');
        final bloc = styles.substring(debut, styles.indexOf('</style>', debut));

        expect(
          bloc,
          contains('android:forceDarkAllowed">false'),
          reason:
              '$nom laisse Android inverser les couleurs. One UI et MIUI '
              'le font sur demande de l’utilisateur, et ça produit des '
              'champs noirs à texte noir qu’aucun test Flutter ne voit.',
        );
        expect(
          bloc,
          isNot(contains('Theme.Black')),
          reason: '$nom hérite d’un thème sombre',
        );
      }
    });

    test('le fond de la fenêtre est nommé, pas déduit du système', () {
      /*
       * `?android:colorBackground` suit le réglage du téléphone — c’est-à-dire
       * exactement ce qu’on vient de retirer. Une couleur nommée ne suit
       * rien.
       */
      /*
       * Sans les commentaires. La première version de cette épreuve a levé
       * sur `styles.xml`, qui **cite** `?android:colorBackground` pour
       * expliquer pourquoi il a été retiré. Une garde qui échoue sur sa
       * propre justification apprend à désactiver les gardes — c'est la
       * troisième fois dans ce dépôt, après la sortie de `put-secrets` et
       * le mot interdit de l'écran famille.
       */
      String sansCommentaires(String xml) =>
          xml.replaceAll(RegExp(r'<!--[\s\S]*?-->'), '');

      final styles = sansCommentaires(
        File('${valeurs.path}/values/styles.xml').readAsStringSync(),
      );
      expect(styles, isNot(contains('?android:colorBackground')));

      for (final dossier in ['drawable', 'drawable-v21']) {
        final splash = File('${valeurs.path}/$dossier/launch_background.xml');
        if (!splash.existsSync()) continue;
        expect(
          sansCommentaires(splash.readAsStringSync()),
          isNot(contains('?android:colorBackground')),
          reason:
              '$dossier/launch_background.xml : le temps avant la première '
              'image de Flutter sera noir sur un téléphone sombre',
        );
      }
    });

    test('et le XML est du XML valide', () {
      /*
       * `--` est interdit dans un commentaire XML, et la convention de
       * commentaire de ce dépôt — `--- Un titre de section ---` — vient du
       * Dart, où elle est parfaitement légale.
       *
       * Posée dans `styles.xml`, elle a fait échouer `assembleRelease` au
       * bout de **2 min 22**, sur un message qui ne nomme pas le coupable :
       * « La chaîne "--" n'est pas autorisée dans les commentaires ». Deux
       * minutes pour une règle qui se vérifie en deux millisecondes, et le
       * même piège attend la prochaine section écrite ici.
       *
       * On ne regarde pas les délimiteurs `<!--` et `-->`, qui contiennent
       * légitimement la séquence : seulement le corps.
       */
      for (final chemin in [
        '${valeurs.path}/values/styles.xml',
        '${valeurs.path}/values/colors.xml',
        '${valeurs.path}/drawable/launch_background.xml',
        '${valeurs.path}/drawable-v21/launch_background.xml',
      ]) {
        final fichier = File(chemin);
        if (!fichier.existsSync()) continue;

        for (final bloc in RegExp(
          r'<!--([\s\S]*?)-->',
        ).allMatches(fichier.readAsStringSync()).map((m) => m.group(1)!)) {
          expect(
            bloc.contains('--'),
            isFalse,
            reason:
                '${chemin.split('/').last} : un commentaire contient `--`. '
                'Gradle refusera le fichier après deux minutes de '
                'compilation. Employez `===` pour les titres de section.',
          );
        }
      }
    });

    test('et ce fond est le papier de la charte', () {
      /*
       * Les deux moteurs ne lisent pas le même fichier : Flutter peint
       * l’interface, Android peint la fenêtre et le démarrage. S’ils
       * divergent, il y a un saut de couleur au lancement — visible, et
       * impossible à expliquer sans ouvrir les deux.
       */
      final couleurs = File(
        '${valeurs.path}/values/colors.xml',
      ).readAsStringSync();
      final trouve = RegExp(
        r'name="papier">#(\w{8})<',
      ).firstMatch(couleurs)?.group(1)?.toLowerCase();

      expect(trouve, isNotNull, reason: 'la couleur `papier` manque');

      final attendu = AppColors.papier
          .toARGB32()
          .toRadixString(16)
          .padLeft(8, '0');
      expect(
        trouve,
        attendu,
        reason:
            'Android et Flutter ne peignent pas le même papier : '
            'l’écran sautera de couleur au démarrage',
      );
    });
  });
}
