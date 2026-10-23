import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:video_player/video_player.dart';
import 'package:veriprof/core/utils/formatters.dart';
import 'package:veriprof/data/remote/catalogue_api.dart';
import 'package:veriprof/presentation/providers/feature_providers.dart';
import 'package:veriprof/presentation/screens/catalog/course_detail_page.dart';
import 'package:veriprof/presentation/theme/app_theme.dart';

/// La fiche d'un cours, et ce qu'un visiteur y lit.
///
/// --- Le défaut que cet écran corrige -------------------------------------
///
/// Le téléphone n'avait pas de fiche. `/cours/<id>` ouvrait **le lecteur**, et
/// un visiteur qui n'avait pas acheté y lisait :
///
///     « Ce cours n'a pas encore de chapitre. Le professeur est en train de
///       le construire. »
///
/// Le cours est complet. C'est le visiteur qui n'a pas le droit de le lire.
/// Et c'est le pire genre de faux : il en conclut que le cours est vide, et il
/// ne l'achète pas. Le site disait la même chose autrement — « le professeur
/// n'a pas encore publié le programme ».
///
/// Aucun des deux ne levait : les deux écrans affichaient une phrase polie
/// au-dessus d'une liste vide.
void main() {
  /// Un cours de la vitrine, décrit par ce qui compte ici.
  CoursEnVitrine cours({
    bool achete = false,
    bool extraitPret = true,
    int prix = 25000,
  }) => CoursEnVitrine(
    id: 'vc1',
    titre: 'Les fonctions affines, de A à Z',
    description: 'Tout ce qu’il faut pour le brevet.',
    professeur: 'Mariama Diallo',
    matiere: 'Mathématiques',
    prix: prix,
    net: (prix * 0.7).round(),
    creeLe: DateTime.utc(2026, 10, 1),
    extraitPret: extraitPret,
    achete: achete,
  );

  final programme = [
    const ChapitreAnnonce(
      id: 'ch1',
      titre: 'Lire une droite',
      description: 'Coefficient directeur et ordonnée à l’origine.',
      elements: [
        ElementAnnonce(
          id: 'it1',
          genre: 'VIDEO',
          titre: 'La pente, en dessin',
          secondes: 740,
        ),
        ElementAnnonce(
          id: 'it2',
          genre: 'DOCUMENT',
          titre: 'Exercices du chapitre',
        ),
      ],
    ),
    const ChapitreAnnonce(
      id: 'ch2',
      titre: 'Résoudre',
      elements: [
        ElementAnnonce(
          id: 'it3',
          genre: 'VIDEO',
          titre: 'Deux droites qui se croisent',
          secondes: 520,
        ),
      ],
    ),
  ];

  Future<void> poser(
    WidgetTester tester, {
    FicheDeCours? fiche,
    bool enChargement = false,
  }) async {
    tester.view.physicalSize = const Size(360, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          ficheDeCoursProvider('vc1').overrideWith(
            // Une attente qui ne finit JAMAIS, et non `Future.delayed` :
            // un minuteur encore en vol quand l'arbre est detruit fait
            // echouer l'epreuve sur « A Timer is still pending ».
            (ref) => enChargement
                ? Completer<FicheDeCours?>().future
                : Future.value(fiche),
          ),
        ],
        child: MaterialApp(
          theme: AppTheme.light,
          home: const CourseDetailPage(courseId: 'vc1'),
        ),
      ),
    );
    await tester.pump();
    if (!enChargement) await tester.pumpAndSettle();
  }

  group('Le programme se lit sans avoir payé', () {
    testWidgets('les titres des chapitres et des éléments sont là', (
      tester,
    ) async {
      await poser(
        tester,
        fiche: FicheDeCours(cours: cours(), chapitres: programme),
      );

      expect(find.text('Lire une droite'), findsOne);
      expect(find.text('Résoudre'), findsOne);
      expect(find.text('La pente, en dessin'), findsOne);
      expect(find.text('Exercices du chapitre'), findsOne);
    });

    testWidgets('et la phrase qui faisait renoncer a disparu', (tester) async {
      await poser(
        tester,
        fiche: FicheDeCours(cours: cours(), chapitres: programme),
      );

      for (final mensonge in [
        'n’a pas encore de chapitre',
        'en train de le construire',
        'n’a pas encore publié le programme',
      ]) {
        expect(
          find.textContaining(mensonge),
          findsNothing,
          reason: '« $mensonge » est revenu, et il fait renoncer',
        );
      }
    });

    testWidgets('les durées s’affichent avec leur unité', (tester) async {
      // 740 s = 12 min, 520 s = 8 min, total 1 260 s = 21 min.
      await poser(
        tester,
        fiche: FicheDeCours(cours: cours(), chapitres: programme),
      );
      expect(find.text('12 min'), findsOne);
      expect(find.text('8 min'), findsOne);
      expect(find.text('21 min'), findsOne);
    });

    testWidgets('un élément sans durée connue n’affiche pas « 0 s »', (
      tester,
    ) async {
      /*
       * Le fournisseur ne rend la durée qu'après transcodage. Un « 0 s » sous
       * un titre dirait que l'élément est vide, alors qu'on ne sait pas
       * encore.
       */
      await poser(
        tester,
        fiche: FicheDeCours(cours: cours(), chapitres: programme),
      );
      expect(find.text('0 s'), findsNothing);
      expect(find.text('0 min'), findsNothing);
    });

    testWidgets('un cours sans chapitre le dit sans mentir', (tester) async {
      /*
       * Le cas existe vraiment : un professeur qui a publié avant les
       * chapitres. La phrase doit dire ce qui est vrai — le découpage manque
       * — et non « le professeur est en train de le construire », qui est une
       * supposition.
       */
      await poser(tester, fiche: FicheDeCours(cours: cours()));
      expect(find.textContaining('pas encore découpé'), findsOne);
      expect(find.textContaining('en train de'), findsNothing);
    });
  });

  group('Le prix, et ce qu’on en fait', () {
    testWidgets('il est DANS le bouton', (tester) async {
      /*
       * La règle de la charte : quand un geste déplace de l'argent, le
       * montant est dans le bouton.
       *
       * `Fmt.money` et non « 25 000 GNF » écrit à la main : le séparateur de
       * milliers est une espace fine insécable (U+202F), comme la typographie
       * française le demande. Une épreuve qui recopie le rendu avec une
       * espace ordinaire échoue sur un écran parfaitement correct — elle l'a
       * fait.
       */
      await poser(
        tester,
        fiche: FicheDeCours(cours: cours(prix: 25000), chapitres: programme),
      );
      expect(
        find.widgetWithText(FilledButton, 'Acheter · ${Fmt.money(25000)}'),
        findsOne,
      );
    });

    testWidgets('un cours déjà acheté s’ouvre, il ne se revend pas', (
      tester,
    ) async {
      /*
       * La réponse vient du serveur, qui lit `course_purchases` — pas d'un
       * drapeau posé par l'écran. C'est la seule réponse qu'on ne peut pas
       * contourner depuis un téléphone.
       */
      await poser(
        tester,
        fiche: FicheDeCours(
          cours: cours(achete: true),
          chapitres: programme,
        ),
      );
      expect(find.text('Ouvrir le cours'), findsOne);
      expect(find.textContaining('Acheter'), findsNothing);
    });
  });

  group('La bande-annonce', () {
    testWidgets('elle ne démarre pas seule', (tester) async {
      /*
       * Les données se paient au mégaoctet. Quinze secondes lancées à chaque
       * ouverture de fiche, sur un catalogue qu'on parcourt, coûtent de
       * l'argent à quelqu'un qui n'a encore rien acheté — et le son part dans
       * le taxi.
       */
      await poser(
        tester,
        fiche: FicheDeCours(cours: cours(), chapitres: programme),
      );
      expect(find.text('Extrait · 15 s'), findsOne);
      // Rien ne joue : aucun lecteur n'a été construit.
      expect(find.byType(VideoProgressIndicator), findsNothing);
    });

    testWidgets('aucun bouton quand il n’y a pas d’extrait', (tester) async {
      // Un bouton qui ne mène nulle part est pire que pas de bouton : c'est
      // la majorité des cours, publiés avant le découpage.
      await poser(
        tester,
        fiche: FicheDeCours(
          cours: cours(extraitPret: false),
          chapitres: programme,
        ),
      );
      expect(find.text('Extrait · 15 s'), findsNothing);
    });

    testWidgets('la durée annoncée est celle de la règle', (tester) async {
      /*
       * Quinze secondes, comme `BandeAnnonce.duree`. Annoncer autre chose que
       * ce qu'on donne est une petite trahison, mais c'est la première qu'une
       * famille rencontre.
       */
      await poser(
        tester,
        fiche: FicheDeCours(cours: cours(), chapitres: programme),
      );
      expect(find.textContaining('15 s'), findsOne);
    });
  });

  group('Ce que l’écran dit quand il ne sait pas', () {
    testWidgets('un gabarit pendant la lecture, et aucun rond qui tourne', (
      tester,
    ) async {
      // La forme de ce qui va venir rassure plus qu'une animation, et on sait
      // déjà ce qui va s'afficher.
      await poser(tester, enChargement: true);
      expect(find.byType(CircularProgressIndicator), findsNothing);
    });

    testWidgets('un cours retiré de la vente le dit', (tester) async {
      await poser(tester, fiche: null);
      expect(find.textContaining('n’est plus en vente'), findsOne);
    });
  });
}
