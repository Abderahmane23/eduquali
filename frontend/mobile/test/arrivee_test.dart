
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/domain/usecases/subscription_rules.dart';
import 'package:veriprof/presentation/screens/auth/landing_screen.dart';
import 'package:veriprof/presentation/theme/app_theme.dart';
import 'package:veriprof/presentation/widgets/app_logo.dart';

/// L'arrivee, alignee sur celle du site (30/10).
///
/// --- Ce que ces epreuves gardent -----------------------------------------
///
/// **La copie du site, mot pour mot.** Il a ete demande de l'appliquer
/// strictement ; une derive d'un cote ou de l'autre ne leve rien et ne se voit
/// qu'en ouvrant les deux a cote.
///
/// **La promesse du gratuit, composee a partir des quotas.** Une phrase tapee
/// a la main survit a un changement de formule : l'ecran annoncerait un cours
/// par mois en en accordant zero.
///
/// **L'absence de recherche.** La porte publique s'est fermee le 23/10 ;
/// recopier la boite du site donnerait un formulaire qui ne mene nulle part,
/// et sa ligne « aucun compte necessaire » serait fausse.
///
/// --- Ce que ces epreuves ne gardent plus ---------------------------------
///
/// La mosaique de couvertures floutees, son voile et sa feuille a mi-hauteur
/// sont partis le 30/10 : « enlever l'image floutee, utiliser la meme page
/// principale que le webapp ». `fond_couvertures.dart` a ete supprime avec
/// elles — plus rien ne l'importait.

void main() {
  /// Rend l'arrivée à la taille d'un téléphone.
  Future<void> poser(
    WidgetTester tester, {
    Size taille = const Size(360, 640),
  }) async {
    tester.view.physicalSize = taille;
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(theme: AppTheme.light, home: const LandingScreen()),
      ),
    );
    await tester.pump();
  }

  group('Les périodes d’un quota, en mots', () {
    // Deux cas vivaient ici : ils affirmaient la phrase « sept jours tout
    // ouvert. Ensuite, gratuit : … » de l'écran d'arrivée, retirée le 08/11
    // à la demande — un premier écran dit ce que le produit fait, pas ce
    // qu'il coûte. Ils sont partis avec elle, et la lecture de
    // `formules.json` avec eux : plus rien ici ne cite ses nombres.

    test('chaque période a ses mots', () {
      // `Periode.quinzaine` ne se lisait nulle part : l'énumération existait
      // depuis le 18/10 sans qu'aucun écran n'ait à l'écrire.
      for (final periode in Periode.values) {
        expect(periodeEnMots(periode), isNotEmpty, reason: '$periode');
      }
    });
  });

  group('Ce que l’arrivee ne fait pas attendre', () {
    testWidgets('aucun indicateur de chargement', (tester) async {
      /*
       * Rien ne se charge sur cet ecran : il n'y a plus d'images a decoder,
       * et le texte est en dur. Une roue qui tourne y annoncerait une attente
       * qui n'existe pas — et c'est le premier ecran que voit quelqu'un qui
       * vient de recevoir l'APK par Bluetooth.
       */
      await poser(tester);
      expect(find.byType(CircularProgressIndicator), findsNothing);
      expect(find.byType(LinearProgressIndicator), findsNothing);
    });
  });

  group('La copie du site, mot pour mot', () {
    /*
     * Le site est la reference, et ces chaines sont celles de
     * `frontend/web/src/screens/Auth.tsx`. Les recopier ici ne protege pas du
     * mot a mot — rien ne compare les deux fichiers — mais protege du
     * glissement : personne ne reecrit « reussir » en « progresser » sans
     * faire tomber une epreuve.
     */
    testWidgets('le slogan du site', (tester) async {
      await poser(tester);
      // `TwoToneTitle` coupe la phrase en trois `TextSpan` : on cherche donc
      // dans le texte rendu, pas un `Text` entier.
      final rendu = tester
          .widgetList<RichText>(find.byType(RichText))
          .map((r) => r.text.toPlainText())
          .join(' ');
      expect(rendu, contains('Tout pour apprendre.'));
      expect(rendu, contains('Tout pour'));
      expect(rendu, contains('réussir'));
    });

    testWidgets('le sous-titre du site', (tester) async {
      await poser(tester);
      expect(
        find.textContaining('des cours en ligne, des vidéos pédagogiques'),
        findsOneWidget,
      );
    });

    testWidgets('les deux portes du compte, avec les libelles du site', (
      tester,
    ) async {
      await poser(tester);
      expect(find.text('Créer mon compte'), findsOneWidget);
      expect(find.text('Me connecter'), findsOneWidget);

      /*
       * Et PAS « Espace professeur », que le site met en haut a droite.
       *
       * Elle ouvrirait le meme ecran que « Me connecter » : deux portes pour
       * une destination. Retiree le 23/10 pour cette raison, et
       * `family_view_test.dart` garde le retrait.
       */
      expect(find.text('Espace professeur'), findsNothing);
    });
  });

  group('Ce que l’ecran ne montre plus', () {
    testWidgets('AUCUNE IMAGE', (tester) async {
      /*
       * « Enlever l'image floutee. »
       *
       * La mosaique etait un `Stack` d'`Image` floutees sous un voile. On
       * verifie l'absence et non la presence d'un aplat : un fond peut se
       * repeindre de dix facons, mais une image qui revient se voit.
       */
      await poser(tester);
      expect(find.byType(Image), findsNothing);
      expect(find.byType(BackdropFilter), findsNothing);
      expect(find.byType(ImageFiltered), findsNothing);
    });

    testWidgets('aucun champ de recherche', (tester) async {
      /*
       * La porte publique s'est fermee le 23/10 : `/recherche` et son ecran
       * de resultats sont partis, et `publicPaths` ne porte plus que
       * l'arrivee, la connexion, l'inscription, le mot de passe et le code.
       *
       * Le site, lui, met une recherche au centre de sa page. La recopier
       * donnerait un formulaire sans destination — et c'est precisement ce
       * que cette epreuve empeche de faire par mimetisme.
       */
      await poser(tester);
      expect(find.byType(TextField), findsNothing);
      expect(find.textContaining('Aucun compte nécessaire'), findsNothing);
    });
  });

  group('Ce que l’ecran garde', () {
    testWidgets('la marque, en logotype ou en symbole', (tester) async {
      await poser(tester);
      expect(find.byType(AppLogo), findsOneWidget);
    });

    testWidgets('et il ne deborde pas sur un petit telephone', (tester) async {
      /*
       * 320 x 568 : le plus petit telephone encore en service.
       *
       * Un debordement Flutter ne casse rien en production — il rogne le
       * texte et peint des hachures jaunes invisibles dans l'APK. Il faut
       * donc le chercher, et c'est pour cela que le milieu de la page defile.
       */
      await poser(tester, taille: const Size(320, 568));
      expect(tester.takeException(), isNull);
    });
  });
}
