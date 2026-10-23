import 'dart:convert';
import 'dart:math';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/domain/usecases/subscription_rules.dart';
import 'package:veriprof/presentation/screens/auth/landing_screen.dart';
import 'package:veriprof/presentation/widgets/app_logo.dart';
import 'package:veriprof/presentation/theme/app_theme.dart';
import 'package:veriprof/presentation/widgets/fond_couvertures.dart';

/// L'arrivée : des couvertures floutées, et la porte du compte.
///
/// --- Ce que ces épreuves gardent -----------------------------------------
///
/// Trois choses, et aucune ne lève d'elle-même.
///
/// Un chemin d'asset qui n'existe pas, ou dont le dossier n'est pas déclaré
/// dans `pubspec.yaml`, compile parfaitement et lève **à l'exécution** — sur
/// le premier écran, chez quelqu'un qui vient d'installer l'APK. Le dépôt a
/// déjà connu ce défaut avec `assets/scheduling/`.
///
/// Une promesse tapée à la main survit à un changement de quota : l'écran
/// annoncerait un cours par mois en en accordant zéro.
///
/// Et une feuille qui monte trop haut cache les couvertures, c'est-à-dire la
/// seule raison qu'un visiteur a de s'inscrire.
void main() {
  /// Rend l'arrivée à la taille d'un téléphone.
  Future<void> poser(WidgetTester tester, {Size taille = const Size(360, 640)}) async {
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

  group('Les couvertures par défaut', () {
    test('chaque fichier existe', () {
      /*
       * Un chemin faux ne lève qu'à l'affichage. `FondCouvertures` n'a pas
       * d'`errorBuilder` qui dessine quelque chose — une couverture manquante
       * laisse voir l'aplat — donc le défaut serait un écran violet que rien
       * ne signale, exactement la forme de panne que ce projet produit.
       */
      for (final chemin in LandingScreen.couverturesParDefaut) {
        expect(
          File(chemin).existsSync(),
          isTrue,
          reason: '$chemin n’est pas dans le dépôt',
        );
      }
    });

    test('leur dossier est déclaré dans pubspec.yaml', () {
      /*
       * Le défaut déjà vu : `assets/scheduling/` existait depuis le 02/10 et
       * n'était pas déclaré. Le fichier était écrit à chaque synchronisation
       * et jamais embarqué dans l'APK.
       *
       * `assets/illustrations/` est dans ce cas aujourd'hui — trois fichiers,
       * aucune déclaration, aucun lecteur. D'où le choix de `assets/img/`.
       */
      final pubspec = File('pubspec.yaml').readAsStringSync();
      final declares = [
        for (final m in RegExp(
          r'^\s*- (assets/[\w-]+/)$',
          multiLine: true,
        ).allMatches(pubspec))
          m.group(1)!,
      ];
      expect(declares, isNotEmpty, reason: 'aucun dossier d’assets déclaré');

      for (final chemin in LandingScreen.couverturesParDefaut) {
        final dossier = '${chemin.substring(0, chemin.lastIndexOf('/'))}/';
        expect(
          declares,
          contains(dossier),
          reason:
              '$dossier n’est pas déclaré : le fichier ne part pas dans '
              'l’APK, et la lecture lèvera sur le premier écran',
        );
      }
    });

    test('elles sont entre trois et six', () {
      // Trois : en dessous, une mosaïque ne se lit pas comme plusieurs
      // choses. Six : au-delà, chaque case est trop petite pour qu'on y
      // devine quoi que ce soit, et on paie des octets pour du bruit.
      expect(
        LandingScreen.couverturesParDefaut.length,
        inInclusiveRange(FondCouvertures.minimum, FondCouvertures.maximum),
      );
    });

    test('un chemin inutilisable est écarté, pas affiché', () {
      // Un fichier absent ne se demande pas : `FileImage` lèverait à chaque
      // reconstruction.
      expect(
        couverturesAffichables([
          null,
          '',
          '   ',
          '/introuvable/nulle-part.webp',
        ]),
        isEmpty,
      );
      expect(
        couverturesAffichables(LandingScreen.couverturesParDefaut),
        hasLength(LandingScreen.couverturesParDefaut.length),
      );
    });

    test('la mosaïque s’arrête à six, quoi qu’on lui donne', () {
      final trop = [for (var i = 0; i < 40; i++) 'assets/img/teacher.webp'];
      expect(
        couverturesAffichables(trop),
        hasLength(FondCouvertures.maximum),
        reason: 'quarante vignettes coûteraient des octets pour du flou',
      );
    });
  });

  group('La promesse du compte gratuit', () {
    final fixture =
        jsonDecode(File('../../shared/formules/formules.json').readAsStringSync())
            as Map<String, dynamic>;

    Map<String, dynamic> quotaFree(String ressource) {
      final formules = fixture['formules'] as List<dynamic>;
      final free =
          formules.firstWhere((f) => (f as Map)['code'] == 'FREE') as Map;
      return (free['quotas'] as Map)[ressource] as Map<String, dynamic>;
    }

    test('elle cite les nombres du fichier partagé', () {
      /*
       * C'est une promesse faite avant tout compte, sur le seul écran que voit
       * quelqu'un qui vient de recevoir l'APK par Bluetooth. Elle est composée
       * à partir de `quotasDe(free)`, donc elle ne peut pas annoncer ce que
       * les règles n'accordent pas — et cette épreuve relie les règles au
       * fichier que lisent aussi le site et le serveur.
       */
      final phrase = promesseDuGratuit();

      expect(phrase, contains('$joursEssai jours'));
      expect(fixture['joursEssai'], joursEssai);

      expect(phrase, contains('${quotaFree('cours')['max']} cours vidéo'));
      expect(phrase, contains('${quotaFree('direct')['max']} cours en direct'));
    });

    test('elle dit la période, et pas seulement le nombre', () {
      // « 1 cours vidéo » sans « par mois » se lit comme « un seul, jamais
      // plus » — ce qui est faux, et dans le sens qui fait renoncer.
      final phrase = promesseDuGratuit();
      expect(phrase, contains('par mois'));
      expect(phrase, contains('tous les quinze jours'));
    });

    test('chaque période a ses mots', () {
      // `Periode.quinzaine` ne se lisait nulle part : l'énumération existait
      // depuis le 18/10 sans qu'aucun écran n'ait à l'écrire.
      for (final periode in Periode.values) {
        expect(periodeEnMots(periode), isNotEmpty, reason: '$periode');
      }
    });
  });

  group('Ce que l’écran montre, et ce qu’il ne montre plus', () {
    testWidgets('aucun champ de recherche', (tester) async {
      /*
       * La porte se ferme : un compte est demandé à l'arrivée. Le champ
       * « Quelle matière cherchez-vous ? » et sa bascule
       * « À domicile / Recruter » partent avec la promesse qu'ils servaient.
       */
      await poser(tester);
      expect(find.byType(TextField), findsNothing);
    });

    testWidgets('aucun indicateur de chargement', (tester) async {
      /*
       * Netflix peut faire attendre : on sait ce qu'on vient y chercher. Ici,
       * une animation avant le contenu se lit comme une application qui rame
       * — un faux temps d'attente ajouté à un vrai, sur des téléphones où le
       * vrai est déjà long.
       */
      await poser(tester);
      expect(find.byType(CircularProgressIndicator), findsNothing);
      expect(find.byType(LinearProgressIndicator), findsNothing);
    });

    testWidgets('les deux portes du compte, et une action', (tester) async {
      await poser(tester);
      expect(find.text('Connexion'), findsOne);
      expect(find.text('Inscription'), findsOne);
      expect(find.text('CRÉER MON COMPTE GRATUIT'), findsOne);
    });

    testWidgets('le bouton principal ne déborde pas à 360 points', (
      tester,
    ) async {
      /*
       * « CRÉER MON COMPTE GRATUIT » fait vingt-cinq caractères en capitales
       * espacées. À 360 points moins deux marges, il reste 328 points — et un
       * débordement ne lève pas, il coupe le mot « GRATUIT », c'est-à-dire
       * celui qui lève l'objection.
       */
      await poser(tester);
      final texte = tester.getSize(find.text('CRÉER MON COMPTE GRATUIT'));
      expect(texte.width, lessThanOrEqualTo(360 - AppSpacing.lg * 2));
      /*
       * Et sur une seule ligne : deux lignes dans un bouton en pastille
       * débordent par le haut sans avertissement.
       *
       * Trente points, soit deux fois les quinze de la police : c'est une
       * ligne. Le seuil est donc à quarante — en dessous de deux lignes, et
       * au-dessus d'une, sans dépendre du centième près.
       */
      expect(texte.height, lessThan(40));
    });
  });

  group('La feuille laisse voir ce qu’on rate', () {
    testWidgets('elle ne monte pas plus haut que la mi-hauteur', (
      tester,
    ) async {
      /*
       * C'est toute la décision : « la feuille monte à mi-hauteur et laisse
       * voir le catalogue derrière ». Une feuille pleine hauteur serait un
       * formulaire posé sur rien, et le visiteur ne saurait pas ce qu'il rate.
       *
       * Mesuré sur le rendu, parce qu'une hauteur ne se lit pas dans le
       * source : elle vient du texte, de la police et de la largeur.
       */
      await poser(tester);
      final ecran = tester.view.physicalSize.height;
      final feuille = tester.getRect(find.byType(FilledButton));
      // Le haut de la feuille est au-dessus du bouton ; on mesure par le
      // haut du bouton, qui est dedans, avec la marge de la feuille.
      expect(
        feuille.top,
        greaterThan(ecran * 0.45),
        reason:
            'la feuille couvre plus de la moitié de l’écran : les '
            'couvertures ne se voient plus, et avec elles la seule raison '
            'de s’inscrire',
      );
    });

    testWidgets('la marque reste au-dessus du plancher de 18 points', (
      tester,
    ) async {
      /*
       * La charte : en dessous de 18 points de haut, on passe au symbole.
       *
       * Deux defauts se sont caches ici, l'un derriere l'autre.
       *
       * Le premier : le logo vivait dans un `Flexible` a cote d'un `Spacer`.
       * Un `Spacer` est un `Expanded`, donc les deux se partageaient le
       * reliquat et `scaleDown` reduisait toujours.
       *
       * Le second, et c'est le plus instructif : cette epreuve mesurait
       * `getSize`, qui rend la taille de **mise en page**. Sous un
       * `FittedBox` elle reste 96 x 22 pendant que l'ecran peint 67 x 15.
       * L'epreuve passait donc sur le defaut qu'elle visait — et l'assertion
       * qu'[AppLogo] porte deja sur ce plancher etait desarmee par la meme
       * enveloppe, parce qu'elle juge la largeur demandee.
       *
       * `getRect` mesure ce qui est peint. C'est la seule mesure qui dit
       * quelque chose quand une transformation est dans le chemin.
       */
      /*
       * De 320 a 412 points, et pas en dessous.
       *
       * A 240 l en-tete deborde de 43 points : les deux portes en veulent 221
       * a elles seules. Ce n est pas un defaut a corriger — c est un ecran qui
       * n existe pas. Le plus petit Android encore en service fait 320 points
       * de large, et c est le plancher que ce depot se donne ailleurs.
       *
       * Le dire ici plutot que l etendre : une epreuve qui exige 240 ferait
       * retrecir les deux portes pour un telephone que personne n a.
       */
      for (final largeur in [320.0, 360.0, 412.0]) {
        await poser(tester, taille: Size(largeur, largeur * 1.8));
        final peint = tester.getRect(find.byType(AppLogo)).size;
        expect(
          peint.height,
          greaterThanOrEqualTo(18),
          reason:
              'a $largeur points, la marque est peinte sur '
              '${peint.height.toStringAsFixed(1)} points de haut : sous le '
              'plancher de la charte',
        );
        expect(
          peint.width,
          greaterThan(0),
          reason: 'a $largeur points, la marque a disparu',
        );
      }
    });

    testWidgets('sous le seuil, c’est le symbole et non un logotype écrasé', (
      tester,
    ) async {
      // Le choix est franc : le logotype entier, ou le symbole. Rien entre
      // les deux — c'est « entre les deux » qui passait sous le plancher.
      await poser(tester, taille: const Size(320, 576));
      final etroit = tester.getRect(find.byType(AppLogo)).size;
      await poser(tester, taille: const Size(360, 640));
      final large = tester.getRect(find.byType(AppLogo)).size;

      expect(
        large.width / large.height,
        greaterThan(3),
        reason: 'a 360 points on attend le logotype, qui est allonge',
      );
      expect(
        etroit.width / etroit.height,
        lessThan(2),
        reason:
            'a 320 points on attend le symbole, qui est a peu pres carre : '
            'un rapport allonge veut dire un logotype reduit',
      );
    });

    testWidgets('la mosaïque occupe tout l’écran derrière', (tester) async {
      await poser(tester);
      final fond = tester.getRect(find.byType(FondCouvertures));
      expect(fond.width, 360);
      expect(fond.height, 640);
      // Et la feuille lui laisse au moins le quart : c'est la seule raison
      // qu'un visiteur a de s'inscrire.
      final feuille = 640 - tester.getRect(find.byType(FilledButton)).top + 40;
      expect(
        feuille / 640,
        lessThan(0.75),
        reason: 'la feuille mange les couvertures',
      );
    });

    testWidgets('elle tient sur un petit téléphone', (tester) async {
      // 320 × 480 : le plus petit que l'APK rencontre encore. Le test
      // échouerait sur un débordement de rendu.
      await poser(tester, taille: const Size(320, 480));
      expect(find.text('CRÉER MON COMPTE GRATUIT'), findsOne);
      expect(tester.takeException(), isNull);
    });
  });

  group('Le voile se mesure', () {
    /// Le contraste de deux couleurs, par la formule WCAG 2.1.
    double contraste(Color a, Color b) {
      double canal(double c) =>
          c <= 0.03928 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4) as double;
      double lum(Color c) =>
          0.2126 * canal(c.r) + 0.7152 * canal(c.g) + 0.0722 * canal(c.b);
      final la = lum(a);
      final lb = lum(b);
      return (max(la, lb) + 0.05) / (min(la, lb) + 0.05);
    }

    test('le blanc tient sur une couverture blanche', () {
      /*
       * Le pire cas est une couverture blanche : le voile y éclaircit au lieu
       * d'assombrir. Le flou aide à la lisibilité mais ne se mesure pas ;
       * l'opacité, si.
       *
       * Ce qui se pose sur le voile : le logo (un graphique, plancher 3:1) et
       * les deux portes, qui ont leur propre fond. Aucun texte de corps — il
       * vit sur la feuille. On vise quand même 4,5.
       */
      final voile = AppColors.voileSurPhoto;
      final compose = Color.from(
        alpha: 1,
        red: voile.a * voile.r + (1 - voile.a),
        green: voile.a * voile.g + (1 - voile.a),
        blue: voile.a * voile.b + (1 - voile.a),
      );
      expect(
        contraste(const Color(0xFFFFFFFF), compose),
        greaterThanOrEqualTo(4.5),
        reason:
            'le logo blanc et les portes du compte passent sous le plancher '
            'du texte de corps sur une couverture claire',
      );
    });

    test('il n’est pas si opaque qu’il cache les couvertures', () {
      // À 92 % il atteindrait les 7:1 visés en plein soleil et les
      // couvertures ne se devineraient plus. L'écran s'en sort parce
      // qu'aucun texte de corps n'est posé sur la photo.
      expect(AppColors.voileSurPhoto.a, lessThan(0.9));
    });
  });
}
