import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/presentation/theme/app_theme.dart';
import 'package:veriprof/presentation/widgets/colonne_laterale.dart';

/// La colonne de boutons posée à droite de la vidéo.
///
/// --- Pourquoi des épreuves de rendu --------------------------------------
///
/// Ce qui peut casser ici ne lève rien. Une cible de trente-deux points
/// compile ; un nombre qui déborde de son icône compile ; un cœur qui ne
/// change pas de forme compile. On s'en aperçoit sur un téléphone, en
/// ratant le bouton — et dans ce produit, la moitié des défauts trouvés
/// l'ont été comme ça.
void main() {
  /// Rend la colonne et laisse les épreuves la lire.
  Future<void> poser(
    WidgetTester tester, {
    int jaime = 0,
    bool aime = false,
    int questions = 0,
    int partages = 0,
    bool muet = false,
    List<String>? touches,
  }) async {
    tester.view.physicalSize = const Size(360, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    void noter(String quoi) => touches?.add(quoi);

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        home: Scaffold(
          backgroundColor: Colors.black,
          body: Center(
            child: ColonneLaterale(
              jaime: jaime,
              aime: aime,
              questions: questions,
              partages: partages,
              muet: muet,
              onJaime: () => noter('jaime'),
              onQuestions: () => noter('questions'),
              onPartager: () => noter('partager'),
              onSon: () => noter('son'),
            ),
          ),
        ),
      ),
    );
    await tester.pump();
  }

  group('Les quatre gestes', () {
    testWidgets('chacun est là, et chacun appelle le sien', (tester) async {
      final touches = <String>[];
      await poser(tester, touches: touches);

      for (final (icone, attendu) in [
        (Icons.favorite_border, 'jaime'),
        (Icons.chat_bubble_outline, 'questions'),
        (Icons.share_outlined, 'partager'),
        (Icons.volume_up, 'son'),
      ]) {
        await tester.tap(find.byIcon(icone));
        expect(touches.last, attendu, reason: 'l’icône $icone mène ailleurs');
      }
      expect(touches, hasLength(4));
    });

    testWidgets('chaque cible fait quarante-huit points', (tester) async {
      /*
       * La charte : quarante-huit points pour une application de tous les
       * jours. En dessous de quarante-quatre on rate la cible une fois sur
       * cinq — et ici, rater « J'aime » tape « Questions ».
       */
      await poser(tester, jaime: 12, questions: 3, partages: 1);

      for (final icone in [
        Icons.favorite_border,
        Icons.chat_bubble_outline,
        Icons.share_outlined,
        Icons.volume_up,
      ]) {
        final cible = tester.getSize(
          find.ancestor(
            of: find.byIcon(icone),
            matching: find.byType(SizedBox),
          ).first,
        );
        expect(cible.width, greaterThanOrEqualTo(48), reason: '$icone');
        expect(cible.height, greaterThanOrEqualTo(48), reason: '$icone');
      }
    });
  });

  group('Les nombres', () {
    testWidgets('un zéro s’affiche, il ne se cache pas', (tester) async {
      /*
       * Une icône seule ne dit pas si personne n'a aimé ou si le compteur est
       * cassé. « 0 » dit que personne n'a aimé, et c'est une information.
       */
      await poser(tester);
      expect(find.text('0'), findsNWidgets(3));
    });

    testWidgets('le son n’a pas de nombre', (tester) async {
      // Il porte un état, pas un compte. Un zéro dessous ne voudrait rien
      // dire — zéro quoi ?
      await poser(tester, jaime: 5, questions: 5, partages: 5);
      expect(find.text('5'), findsNWidgets(3));
    });

    testWidgets('ils tiennent sous l’icône', (tester) async {
      /*
       * `Fmt.compactMoney` garde quatre chiffres jusqu'à dix mille : « 9 999 »
       * sous une icône de vingt-six points déborde. D'où `nombreCourt`.
       */
      await poser(tester, jaime: 9999, questions: 1250, partages: 2400000);

      expect(find.text('9,9k'), findsOne);
      // 1 250 et non 1 300 : il tronque. Voir `nombreCourt`.
      expect(find.text('1,2k'), findsOne);
      expect(find.text('2,4M'), findsOne);

      // Et rien ne dépasse de sa colonne.
      final largeur = tester
          .getSize(find.byType(ColonneLaterale))
          .width;
      for (final texte in ['9,9k', '1,2k', '2,4M']) {
        expect(
          tester.getSize(find.text(texte)).width,
          lessThanOrEqualTo(largeur),
          reason: '« $texte » dépasse de la colonne',
        );
      }
    });

    test('nombreCourt, aux bornes', () {
      expect(nombreCourt(0), '0');
      expect(nombreCourt(999), '999');
      expect(nombreCourt(1000), '1,0k');
      expect(nombreCourt(1249), '1,2k');

      /*
       * Il tronque, il n'arrondit pas. 1 250 s'écrit « 1,2 k ».
       *
       * La différence paraît nulle et ne l'est pas : le lot 6 paie 10 000 GNF
       * pour 1 000 vues, donc ce nombre est une unité de compte. Arrondir vers
       * le haut annonce un chiffre que la base n'a pas, dans le sens qui coûte
       * de l'argent à celui qui paie.
       */
      expect(nombreCourt(1250), '1,2k');
      expect(nombreCourt(1999), '1,9k');

      // À partir de dix mille, la décimale ne dit plus rien d'utile et
      // prend la place d'un chiffre qui compte.
      expect(nombreCourt(9999), '9,9k');
      expect(nombreCourt(10000), '10k');
      expect(nombreCourt(999999), '999k');
      expect(nombreCourt(1000000), '1,0M');
      expect(nombreCourt(12300000), '12M');
    });
  });

  group('Les deux états', () {
    testWidgets('le cœur change de FORME, pas de couleur', (tester) async {
      /*
       * Beaucoup de gens confondent deux teintes, et le soleil les lave
       * toutes les deux. La charte le dit : un état est une couleur, une
       * forme et un mot. Ici la forme se remplit et le mot est dans le
       * libellé du lecteur d'écran.
       */
      await poser(tester, aime: false);
      expect(find.byIcon(Icons.favorite_border), findsOne);
      expect(find.byIcon(Icons.favorite), findsNothing);

      await poser(tester, aime: true);
      expect(find.byIcon(Icons.favorite), findsOne);
      expect(find.byIcon(Icons.favorite_border), findsNothing);
    });

    testWidgets('le libellé dit ce que le geste FERA', (tester) async {
      // C'est ce qu'un lecteur d'écran annonce avant le tapotement : « Retirer
      // mon j'aime » se décide, « Aimé » se constate.
      await poser(tester, aime: true, jaime: 4);
      expect(find.bySemanticsLabel('Retirer mon j’aime, 4'), findsOne);

      await poser(tester, aime: false, jaime: 4);
      expect(find.bySemanticsLabel('J’aime, 4'), findsOne);
    });

    testWidgets('le son muet se voit', (tester) async {
      /*
       * Le fil démarre muet : une vidéo qui se lance avec le son dans un taxi,
       * c'est l'application qu'on referme. Mais si rien ne dit qu'elle est
       * muette, c'est une application qu'on croit cassée.
       */
      await poser(tester, muet: true);
      expect(find.byIcon(Icons.volume_off), findsOne);
      expect(find.bySemanticsLabel('Rétablir le son'), findsOne);

      await poser(tester, muet: false);
      expect(find.byIcon(Icons.volume_up), findsOne);
      expect(find.bySemanticsLabel('Couper le son'), findsOne);
    });
  });
}
