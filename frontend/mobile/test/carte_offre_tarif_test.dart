import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/domain/usecases/tutoring_rules.dart';
import 'package:veriprof/data/repositories/tutoring_repository.dart';
import 'package:veriprof/presentation/theme/app_theme.dart';
import 'package:veriprof/presentation/widgets/tutoring_cards.dart';

/// Un tarif long ne doit pas casser la carte qui le porte.
///
/// --- Pourquoi ce fichier existe -------------------------------------------
///
/// Le 22/10, le tarif d'une offre est devenu un intervalle. Il vivait dans le
/// coin du titre, où la rangée lui donnait la largeur qu'il demandait et
/// laissait le reste au nom de la matière. « 50 000 GNF / h » tenait ;
/// « 50 000 – 80 000 GNF / h » ne tenait pas, et « Mathématiques » se coupait
/// en « Mathématiq / ues ». Avec « 1 000 000 – 5 000 000 GNF / h », le
/// maximum que la grille autorise, la carte entière se brisait — le nom du
/// professeur compris.
///
/// **Aucune épreuve ne pouvait le voir.** Les épreuves de la chaîne
/// vérifiaient que le bon nombre arrivait, et il arrivait. Un texte qui passe
/// à la ligne ne lève pas d'exception : ce n'est pas un débordement, c'est un
/// retour à la ligne, et `tester.takeException()` n'en sait rien. Il a fallu
/// rendre la carte et la regarder.
///
/// Celle-ci mesure au lieu de regarder : le titre doit occuper **la même
/// hauteur** quel que soit le tarif. Le repère se calibre tout seul — il ne
/// fige aucune hauteur de ligne, donc il survit à un changement de
/// typographie.
void main() {
  TutoringOffer offre(int? min, int? max) => TutoringOffer(
    id: 'o',
    teacherId: 't',
    teacherName: 'Fatoumata Diallo',
    subjectId: 's',
    subjectName: 'Mathématiques',
    levelNames: const ['11ème', '12ème', 'Terminale'],
    mode: TutoringMode.atStudent,
    active: true,
    hourlyRate: min,
    hourlyRateMax: max,
    city: 'Conakry',
  );

  /// Rend la carte sur le plus étroit des téléphones que l'APK rencontre, et
  /// rend la hauteur du nom de la matière.
  Future<double> hauteurDuTitre(WidgetTester tester, TutoringOffer o) async {
    // 360 points : en dessous, plus aucun Android courant.
    tester.view.physicalSize = const Size(360, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        home: Scaffold(
          body: SingleChildScrollView(
            padding: const EdgeInsets.all(16),
            child: TutoringOfferCard(offer: o, showTeacher: true),
          ),
        ),
      ),
    );
    await tester.pump();

    return tester.getSize(find.text('Mathématiques')).height;
  }

  testWidgets('un intervalle ne pousse pas le titre à la ligne', (
    tester,
  ) async {
    final avecPrixUnique = await hauteurDuTitre(tester, offre(50000, null));
    final avecIntervalle = await hauteurDuTitre(tester, offre(50000, 80000));

    expect(
      avecIntervalle,
      avecPrixUnique,
      reason:
          'le tarif vole la largeur du titre : « Mathématiques » se coupe. '
          'Le tarif ne doit pas partager sa rangée avec le nom de la matière.',
    );
  });

  testWidgets('le plus long tarif possible ne casse rien', (tester) async {
    // 1 000 000 – 5 000 000 : le maximum que la grille du serveur autorise
    // (`z.number().max(5_000_000)`). Si celui-là tient, tous tiennent.
    final avecPrixUnique = await hauteurDuTitre(tester, offre(50000, null));
    final auMaximum = await hauteurDuTitre(tester, offre(1000000, 5000000));

    expect(auMaximum, avecPrixUnique);
  });

  testWidgets('le nom du professeur tient aussi sur une ligne', (tester) async {
    // La version cassée brisait « Fatoumata Diallo » en trois morceaux : le
    // titre n'était pas le seul à perdre sa largeur.
    for (final o in [offre(50000, null), offre(1000000, 5000000)]) {
      await hauteurDuTitre(tester, o);
      final nom = find.text('Fatoumata Diallo');
      expect(tester.getSize(nom).height, lessThan(40));
    }
  });

  testWidgets('un plafond sous le plancher n’affiche aucun tarif', (
    tester,
  ) async {
    // La saisie le refuse et la base aussi. Si une ligne abîmée passe quand
    // même, la carte se tait — elle n'annonce pas un tarif inversé.
    await hauteurDuTitre(tester, offre(80000, 50000));
    expect(find.textContaining('GNF'), findsNothing);
  });
}
