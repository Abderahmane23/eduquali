import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:veriprof/data/remote/emploi_api.dart';
import 'package:veriprof/presentation/providers/feature_providers.dart';
import 'package:veriprof/presentation/screens/recruitment/salon_page.dart';
import 'package:veriprof/presentation/theme/app_theme.dart';

/// Le salon de recrutement sur le téléphone (18/12) : le même que sur le
/// site, lu sur le serveur. Chacun n'a que ses gestes : l'école propose,
/// le professeur répond, et chacun signe de son nom.
void main() {
  // Les dates s'écrivent en français, comme dans l'application.
  setUpAll(() => initializeDateFormatting('fr'));

  Map<String, dynamic> salon({required String qui}) => {
    'id': 's1',
    'qui': qui,
    'etape': 'OFFER_SENT',
    'poste': 'Professeur de mathématiques',
    'ecole': 'Groupe scolaire Exemple',
    'professeur': 'Fatoumata Dioubaté',
    'teacherId': 't9',
    'messages': [
      {'id': 'm1', 'deMoi': false, 'texte': 'Bonjour', 'envoyeLe': '2026-12-11T09:00:00Z'},
    ],
    'entretiens': const [],
    'proposition': {
      'id': 'p1',
      'poste': 'Professeur de mathématiques',
      'typeContrat': 'FIXED_TERM',
      'salaireMensuel': 2500000,
      'debut': '2027-01-05',
      'dureeMois': 10,
      'statut': 'SENT',
    },
    'contrat': {
      'id': 'c1',
      'texte': 'Contrat de travail entre les parties.',
      'statut': 'DRAFT',
      'signeParLeProfesseur': null,
      'signeParLEcole': '2026-12-12T10:00:00Z',
      'signataireEcole': 'Mamadou Diallo',
    },
  };

  Future<void> ouvrir(WidgetTester tester, Map<String, dynamic> corps) async {
    tester.view.physicalSize = const Size(390 * 3, 2400 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          salonProvider.overrideWith((ref, id) async => Salon.fromJson(corps)),
        ],
        child: MaterialApp(
          theme: AppTheme.light,
          home: const SalonPage(salonId: 's1'),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('le professeur répond à la proposition et signe', (tester) async {
    await ouvrir(tester, salon(qui: 'PROF'));

    expect(find.text('Groupe scolaire Exemple'), findsOneWidget);
    expect(find.text('En attente de réponse'), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'Accepter'), findsOneWidget);
    expect(find.widgetWithText(OutlinedButton, 'Décliner'), findsOneWidget);
    // L'école a signé, pas lui : c'est à lui de le faire.
    expect(find.textContaining('signé par Mamadou Diallo'), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'Signer le contrat'), findsOneWidget);
    // Il ne propose rien : c'est le geste de l'école.
    expect(find.text('Proposer cet entretien'), findsNothing);
    expect(find.text('Envoyer la proposition'), findsNothing);
  });

  testWidgets('l’école propose l’entretien, et ne re-signe pas', (tester) async {
    await ouvrir(tester, salon(qui: 'ECOLE'));

    expect(find.text('Fatoumata Dioubaté'), findsOneWidget);
    expect(find.text('Voir la fiche'), findsOneWidget);
    expect(find.text('Proposer cet entretien'), findsOneWidget);
    // Sa proposition attend la réponse : pas de second envoi, ni de réponse.
    expect(find.text('Envoyer la proposition'), findsNothing);
    expect(find.widgetWithText(FilledButton, 'Accepter'), findsNothing);
    // Elle a déjà signé.
    expect(find.widgetWithText(FilledButton, 'Signer le contrat'), findsNothing);
  });
}
