import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/presentation/theme/app_theme.dart';
import 'package:veriprof/presentation/widgets/kit.dart';

/*
 * --- Pourquoi ces épreuves -------------------------------------------------
 *
 * D2 : « écrans au DS … état non abonné ».
 *
 * Ce mur existait écrit à la main dans le lecteur, avec ses propres tailles
 * de police et ses propres couleurs. Le prochain écran fermé aurait eu les
 * siennes — une garde hors ligne sans abonnement d'école, un direct complet —
 * et aucune n'aurait été fausse séparément.
 *
 * Ce que ces épreuves tiennent n'est pas la mise en page : c'est que les
 * trois choses qu'un état fermé doit dire y soient, et qu'un repère absent
 * disparaisse au lieu de s'écrire.
 */
void main() {
  Future<void> poser(WidgetTester tester, Widget enfant) => tester.pumpWidget(
    MaterialApp(theme: AppTheme.light, home: Scaffold(body: enfant)),
  );

  testWidgets('LES TROIS CHOSES SONT DITES', (tester) async {
    /*
     * Le statut, le repère, le chemin — dans cet ordre, qui est celui où on
     * les lit. Un écran qui dit seulement « abonnement expiré » laisse la
     * personne deviner les deux autres.
     */
    var appuye = false;
    await poser(
      tester,
      EtatFerme(
        icone: Icons.lock_clock,
        statut: 'Vos cours sont en pause',
        explication: 'La lecture reprend dès que vous renouvelez.',
        repere: 'Encore 5 jours sur ce téléphone.',
        actionLabel: 'Renouveler mon abonnement',
        onAction: () => appuye = true,
      ),
    );

    expect(find.text('Vos cours sont en pause'), findsOneWidget);
    expect(find.text('Encore 5 jours sur ce téléphone.'), findsOneWidget);
    expect(find.text('Renouveler mon abonnement'), findsOneWidget);

    await tester.tap(find.text('Renouveler mon abonnement'));
    expect(appuye, isTrue, reason: 'le chemin ne mène nulle part');
  });

  testWidgets('UN REPÈRE ABSENT DISPARAÎT', (tester) async {
    /*
     * Et ne s'écrit pas « dans null jours ».
     *
     * C'est le défaut qu'un composant partagé rend impossible : chaque mur
     * écrit à la main devait y penser tout seul.
     */
    await poser(
      tester,
      const EtatFerme(
        icone: Icons.lock_clock,
        statut: 'Vos cours sont en pause',
        explication: 'La lecture reprend dès que vous renouvelez.',
      ),
    );

    expect(find.textContaining('null'), findsNothing);
    expect(find.byIcon(Icons.schedule), findsNothing);
  });

  testWidgets('et sans chemin, aucun bouton ne promet de sortie', (
    tester,
  ) async {
    // Un bouton sans geste est pire qu'un écran fermé : on appuie, rien ne
    // se passe, et on conclut que l'application est cassée.
    await poser(
      tester,
      const EtatFerme(
        icone: Icons.lock_clock,
        statut: 'Fermé',
        explication: 'Pour le moment.',
      ),
    );

    expect(find.byType(FilledButton), findsNothing);
  });

  testWidgets('LE TEXTE VIENT DU THÈME, PAS DE L’ÉCRAN', (tester) async {
    /*
     * C'est la raison d'être de D2. Le mur du lecteur portait `fontSize: 22`
     * et `fontSize: 15` écrits à la main : ils ne suivaient pas l'échelle,
     * et rien ne le signalait — un titre un peu trop grand ne lève pas.
     */
    await poser(
      tester,
      const EtatFerme(
        icone: Icons.lock_clock,
        statut: 'Vos cours sont en pause',
        explication: 'La lecture reprend dès que vous renouvelez.',
      ),
    );

    final titre = tester.widget<Text>(find.text('Vos cours sont en pause'));
    final attendu = AppTheme.light.textTheme.headlineSmall;
    expect(titre.style?.fontSize, attendu?.fontSize);
    expect(titre.style?.fontFamily, attendu?.fontFamily);
  });
}
