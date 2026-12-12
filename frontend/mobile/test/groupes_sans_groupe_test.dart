// La page des groupes s'ouvre, qu'il y ait des groupes ou non.
//
// =========================================================================
// Ce que cette page a coûté (30/10, puis 31/10)
// =========================================================================
//
// **Le 30/10** : écran noir. Elle rendait un `RefreshIndicator` nu, sans
// `Scaffold`. Servie comme onglet d'une coquille, elle héritait du fond de
// la coquille ; servie par ses deux routes de premier niveau, elle n'avait
// pas d'ancêtre `Material`, donc pas de fond — et on voyait le noir du
// moteur de rendu. Rien ne levait.
//
// **Le 31/10** : toujours pas de sortie. Le fond était revenu, mais par
// `/chat/groups` ou `/institution/messages` il n'y avait ni barre du bas ni
// flèche : on entrait et on ne pouvait plus sortir qu'en fermant
// l'application.
//
// Et les trois états mentaient chacun à leur façon : « Chargement… » dans
// un cadre d'état vide, l'exception Dart recopiée telle quelle, et un vide
// expliqué en trois lignes.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/data/remote/chat_api.dart';
import 'package:veriprof/presentation/providers/feature_providers.dart';
import 'package:veriprof/presentation/screens/chat/chat_groups_page.dart';
import 'package:veriprof/presentation/theme/app_theme.dart';

void main() {
  /// La page, avec la liste de groupes qu'on lui donne.
  Future<void> poser(
    WidgetTester tester, {
    required AsyncValue<List<ChatGroup>> groupes,
    bool empilee = false,
  }) async {
    tester.view.physicalSize = const Size(360, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    final page = ProviderScope(
      overrides: [
        chatGroupsProvider.overrideWith((ref) => groupes.valueOrNull ?? []),
        conversationsProvider.overrideWith((ref) => []),
      ],
      child: MaterialApp(
        theme: AppTheme.light,
        home: empilee
            // Empilee : il y a quelque chose derriere, donc une sortie.
            ? const _AvecUnePageDessous()
            : const ChatGroupsPage(),
      ),
    );

    await tester.pumpWidget(page);
    await tester.pump(const Duration(milliseconds: 300));
  }

  testWidgets('sans aucun groupe, elle dit qu’il n’y en a pas', (tester) async {
    await poser(tester, groupes: const AsyncValue.data([]));

    // Un fond, donc pas d'ecran noir.
    expect(find.byType(Scaffold), findsWidgets);
    // Et le vide se dit, court.
    expect(find.textContaining('Aucun groupe'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('empilée, elle a une sortie', (tester) async {
    await poser(
      tester,
      groupes: const AsyncValue.data([]),
      empilee: true,
    );

    await tester.tap(find.text('ouvrir'));
    await tester.pumpAndSettle();

    expect(find.textContaining('Aucun groupe'), findsOneWidget);
    // La fleche de retour : sans elle, on reste enferme sur cette page.
    final retour = find.byIcon(Icons.arrow_back);
    expect(
      retour,
      findsOneWidget,
      reason: 'servie par une route de premier niveau, elle n’a pas de '
          'barre du bas : sans flèche on ne peut plus en sortir',
    );

    await tester.tap(retour);
    await tester.pumpAndSettle();
    expect(find.text('ouvrir'), findsOneWidget, reason: 'le retour n’a pas eu lieu');
  });

  testWidgets('en onglet, elle n’affiche pas de flèche', (tester) async {
    // Elle proposerait de quitter une coquille qu'on n'a pas ouverte.
    await poser(tester, groupes: const AsyncValue.data([]));
    expect(find.byIcon(Icons.arrow_back), findsNothing);
  });
}

/// Une page qui en ouvre une autre : de quoi avoir un retour possible.
class _AvecUnePageDessous extends StatelessWidget {
  const _AvecUnePageDessous();

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Center(
      child: TextButton(
        onPressed: () => Navigator.of(context).push(
          MaterialPageRoute<void>(builder: (_) => const ChatGroupsPage()),
        ),
        child: const Text('ouvrir'),
      ),
    ),
  );
}
