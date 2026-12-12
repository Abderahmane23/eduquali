import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:veriprof/presentation/providers/session_providers.dart';
import 'package:veriprof/presentation/theme/app_theme.dart';
import 'package:veriprof/presentation/widgets/hero.dart';

/// Le coin droit de l'en-tête ne bouge pas d'un onglet à l'autre.
///
/// --- Pourquoi cette épreuve -----------------------------------------------
///
/// La cloche était sur quatre des onglets des trois rôles — les trois accueils
/// et rien d'autre. Le catalogue, les discussions, le calendrier, les offres,
/// les messages et la promotion n'en avaient aucune. On apprend sur l'accueil
/// où vivent les notifications, puis de n'importe quel autre onglet il faut y
/// revenir pour les atteindre.
///
/// Pire : sur les profils, le même coin portait la sortie. Le geste appris sur
/// l'accueil déconnectait.
///
/// Rien de tout cela ne lève une erreur. Quatre écrans écrivaient la même
/// cloche à la main et six l'oubliaient, et les deux se lisent comme du code
/// normal.
void main() {
  // ------------------------------------------------------------------ 1/4
  // La cloche est posée par l'en-tête, au même endroit, quoi que porte
  // la page.

  /// Rend un en-tête et rend le bord droit de la cloche.
  Future<double> bordDeLaCloche(
    WidgetTester tester, {
    List<Widget> actions = const [],
    VoidCallback? onBack,
    int nonLues = 0,
  }) async {
    tester.view.physicalSize = const Size(360, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [unreadNotificationsProvider.overrideWithValue(nonLues)],
        child: MaterialApp(
          theme: AppTheme.light,
          home: Scaffold(
            body: GradientHero(
              title: 'Onglet',
              actions: actions,
              onBack: onBack,
            ),
          ),
        ),
      ),
    );
    await tester.pump();

    final cloche = find.byIcon(Icons.notifications_none);
    if (cloche.evaluate().isEmpty) return -1;
    final boite = tester.getRect(cloche);
    return boite.right;
  }

  testWidgets('la cloche est au même bord, avec ou sans actions propres', (
    tester,
  ) async {
    /*
     * Trois onglets réels : le calendrier n'a aucune action, le catalogue a
     * son « + », l'élève a sa pastille de solde puis son « + ». Si la cloche
     * venait avant elles, sa position dépendrait de leur nombre — donc du
     * nom de l'onglet, ce que personne n'apprend.
     */
    final nu = await bordDeLaCloche(tester);
    final une = await bordDeLaCloche(
      tester,
      actions: [
        HeroIconButton(icon: Icons.add, tooltip: 'Créer', onPressed: () {}),
      ],
    );
    final deux = await bordDeLaCloche(
      tester,
      actions: [
        HeroPillButton(icon: Icons.toll, label: '120', onPressed: () {}),
        HeroIconButton(icon: Icons.add, tooltip: 'Créer', onPressed: () {}),
      ],
    );

    expect(nu, greaterThan(0), reason: 'un onglet sans cloche');
    expect(une, nu, reason: 'une action propre déplace la cloche');
    expect(deux, nu, reason: 'deux actions propres déplacent la cloche');
  });

  testWidgets('la pastille suit le nombre de non-lues', (tester) async {
    // La pastille a déjà existé sans être branchée : la cloche était muette
    // et une demande de cours arrivait sans que personne ne le sache.
    for (final (nonLues, attendue) in [(0, false), (3, true)]) {
      await bordDeLaCloche(tester, nonLues: nonLues);
      expect(
        find.bySemanticsLabel('$nonLues notification(s) non lue(s)'),
        attendue ? findsOne : findsNothing,
      );
    }
  });

  testWidgets('la cloche ouvre les notifications', (tester) async {
    /*
     * Celle du professeur ouvrait « Paiements », et sa pastille suivait les
     * sommes à venir : elle promettait des nouvelles et menait à une facture.
     *
     * Une épreuve gardait cela en cherchant `Routes.notifications` dans les
     * trois fichiers d'accueil. Elle a levé le jour où la cloche a quitté ces
     * fichiers pour l'en-tête — alors que la cloche était toujours là, sur
     * trois onglets de plus qu'avant. Elle gardait un emplacement ; celle-ci
     * garde le geste.
     */
    tester.view.physicalSize = const Size(360, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    final routeur = GoRouter(
      routes: [
        GoRoute(
          path: '/',
          builder: (_, _) =>
              const Scaffold(body: GradientHero(title: 'Accueil')),
        ),
        GoRoute(
          path: '/notifications',
          builder: (_, _) => const Scaffold(body: Text('Les notifications')),
        ),
      ],
    );
    addTearDown(routeur.dispose);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [unreadNotificationsProvider.overrideWithValue(0)],
        child: MaterialApp.router(theme: AppTheme.light, routerConfig: routeur),
      ),
    );
    await tester.tap(find.byIcon(Icons.notifications_none));
    await tester.pumpAndSettle();

    expect(find.text('Les notifications'), findsOne);
  });

  testWidgets('une page de détail n’a pas de cloche', (tester) async {
    // On y lit une offre ou un contrat. La cloche y proposerait de partir.
    expect(await bordDeLaCloche(tester, onBack: () {}), -1);
  });

  // ------------------------------------------------------------------ 4/4
  // Et aucun onglet ne garde son propre en-tête.

  test('tous les onglets des trois rôles portent le même en-tête', () {
    final routeur = File(
      'lib/presentation/router/app_router.dart',
    ).readAsStringSync();

    /// `Routes.teacherHome` → `/teacher/home`.
    String chemin(String nom) {
      final m = RegExp("static const $nom = '([^']+)'").firstMatch(routeur);
      expect(m, isNotNull, reason: 'Routes.$nom introuvable');
      return m!.group(1)!;
    }

    /// Le widget que le routeur construit pour un chemin.
    String widgetDe(String route) {
      final m = RegExp(
        "path: $route,\\s*(?://[^\\n]*\\n\\s*)*"
        r'builder: \(_, _\) => const (\w+)\(',
      ).firstMatch(routeur);
      expect(m, isNotNull, reason: 'aucun écran pour $route');
      return m!.group(1)!;
    }

    final onglets = <String>{};

    // Le professeur et l'établissement : la coquille liste des routes.
    for (final coquille in [
      'lib/presentation/screens/teacher/teacher_shell.dart',
      'lib/presentation/screens/institution/institution_shell.dart',
    ]) {
      final source = File(coquille).readAsStringSync();
      final liste = RegExp(
        r'static const _tabs = \[(.*?)\n  \];',
        dotAll: true,
      ).firstMatch(source);
      expect(liste, isNotNull, reason: '$coquille : liste d’onglets illisible');

      for (final m in RegExp(
        r'path: Routes\.(\w+),',
      ).allMatches(liste!.group(1)!)) {
        onglets.add(widgetDe('Routes.${m.group(1)}'));
      }
    }
    // `chemin` sert la lisibilité du message d'erreur ci-dessous.
    expect(chemin('teacherHome'), startsWith('/'));

    // La famille : la coquille aiguille directement sur des widgets.
    final parent = File(
      'lib/presentation/screens/eleve/eleve_shell.dart',
    ).readAsStringSync();
    final aiguillage = RegExp(
      r'body: switch \(_tab\) \{(.*?)\n      \},',
      dotAll: true,
    ).firstMatch(parent);
    expect(aiguillage, isNotNull, reason: 'aiguillage de la famille illisible');
    for (final m in RegExp(
      r'const (\w+)\(\)',
    ).allMatches(aiguillage!.group(1)!)) {
      onglets.add(m.group(1)!);
    }

    expect(
      onglets.length,
      greaterThanOrEqualTo(12),
      reason:
          'la lecture des coquilles n’a presque rien trouvé : '
          'elle a cessé de dire quoi que ce soit',
    );

    /// Le fichier qui déclare une classe.
    File fichierDe(String classe) {
      final trouves = Directory('lib')
          .listSync(recursive: true)
          .whereType<File>()
          .where((f) => f.path.endsWith('.dart'))
          .where(
            (f) => RegExp(
              '^class $classe ',
              multiLine: true,
            ).hasMatch(f.readAsStringSync()),
          )
          .toList();
      expect(
        trouves,
        hasLength(1),
        reason: '$classe : un seul fichier attendu',
      );
      return trouves.single;
    }

    final sansEnTete = <String>[];
    final avecBarre = <String>[];

    /// Ce qu'un onglet rend : sa propre classe, et les classes privées de
    /// son fichier.
    ///
    /// Les deux bornes ont été trouvées par l'épreuve, dans cet ordre.
    ///
    /// Le fichier entier est trop large : `parent_shell.dart` porte l'onglet
    /// du profil **et** deux écrans de détail qui gardent leur barre compacte
    /// et leur bouton retour. L'épreuve réclamait un en-tête violet sur une
    /// page qu'on quitte.
    ///
    /// La seule classe de l'onglet est trop étroite : le catalogue, les
    /// offres, le calendrier et l'assistant délèguent leur corps — en-tête
    /// comprise — à une classe privée du même fichier. L'épreuve les disait
    /// sans en-tête alors qu'ils en ont une.
    ///
    /// Une classe **publique** du même fichier, elle, est un autre écran.
    String corpusDe(String source, String classe) {
      final bornes = [
        ...RegExp(r'^class (\w+)', multiLine: true).allMatches(source),
      ];
      expect(
        bornes.map((m) => m.group(1)),
        contains(classe),
        reason: '$classe introuvable',
      );

      final morceaux = <String>[];
      for (var i = 0; i < bornes.length; i++) {
        final nom = bornes[i].group(1)!;
        if (nom != classe && !nom.startsWith('_')) continue;
        final fin = i + 1 < bornes.length ? bornes[i + 1].start : source.length;
        morceaux.add(source.substring(bornes[i].start, fin));
      }
      return morceaux.join();
    }

    for (final onglet in onglets) {
      // Un onglet privé vit dans sa coquille ; `fichierDe` ne trouve que les
      // classes publiques, donc on cherche dans les deux sens.
      final source = onglet.startsWith('_')
          ? parent
          : fichierDe(onglet).readAsStringSync();
      // Les commentaires expliquent parfois ce qui a été retiré : les
      // chercher dedans ferait lever une épreuve sur sa propre justification.
      final code = corpusDe(source, onglet).replaceAll(RegExp(r'//[^\n]*'), '');

      if (!code.contains('GradientHero(')) sansEnTete.add(onglet);
      if (code.contains('appBar: AppBar(')) avecBarre.add(onglet);
    }

    expect(
      sansEnTete,
      isEmpty,
      reason:
          'ces onglets n’ont pas l’en-tête commun, donc ni son bandeau ni sa '
          'cloche : on n’y atteint pas ses notifications',
    );
    expect(
      avecBarre,
      isEmpty,
      reason:
          'ces onglets gardent une barre blanche par-dessus l’en-tête violet, '
          'et son coin droit porte autre chose que la cloche',
    );
  });
}
