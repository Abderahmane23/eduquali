import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/presentation/theme/app_theme.dart';

/// Ce que partagent les captures de la présentation et celles du site.

/// La frontiere de repeinte qui enferme l'ecran capture.
final _cadre = GlobalKey();

/// Les vraies polices du projet.
///
/// Sans cela, un test rend tout en « Ahem » — des rectangles noirs. Le golden
/// serait techniquement juste et illisible.
Future<void> chargerPolices() async {
  const familles = {
    'Gabarito': [
      'assets/fonts/Gabarito-600.ttf',
      'assets/fonts/Gabarito-700.ttf',
      'assets/fonts/Gabarito-800.ttf',
    ],
    'Lexend': [
      'assets/fonts/Lexend-400.ttf',
      'assets/fonts/Lexend-500.ttf',
      'assets/fonts/Lexend-600.ttf',
    ],
    'Playwrite FR Moderne': ['assets/fonts/PlaywriteFRModerne-400.ttf'],
  };

  // Les icones. Sans cette police, chaque `Icon` sort en carre vide : le
  // golden serait techniquement juste et donnerait une application cassee.
  final icones = policeIcones();
  if (!icones.existsSync()) {
    throw StateError('Police d’icônes introuvable : ${icones.path}');
  }
  final chargeurIcones = FontLoader('MaterialIcons');
  chargeurIcones.addFont(
    Future<ByteData>.value(ByteData.view(icones.readAsBytesSync().buffer)),
  );
  await chargeurIcones.load();

  for (final entree in familles.entries) {
    final chargeur = FontLoader(entree.key);
    for (final chemin in entree.value) {
      final fichier = File(chemin);
      if (!fichier.existsSync()) {
        throw StateError('Police introuvable : $chemin');
      }
      chargeur.addFont(
        Future<ByteData>.value(ByteData.view(fichier.readAsBytesSync().buffer)),
      );
    }
    await chargeur.load();
  }
}

/// Le fichier de la police d'icones, dans le cache du SDK.
///
/// `flutter test` pose `FLUTTER_ROOT` dans l'environnement ; c'est la source
/// la plus sure. Deduire la racine de `Platform.resolvedExecutable` donnait
/// `<flutter>/bin` — l'executable du lanceur de tests n'est pas celui du
/// SDK Dart, et le chemin doublait « bin ».
File policeIcones() {
  final racine = Platform.environment['FLUTTER_ROOT'];
  if (racine == null) {
    throw StateError('FLUTTER_ROOT absent : lancez par `flutter test`.');
  }
  return File(
    '$racine/bin/cache/artifacts/material_fonts/materialicons-regular.otf',
  );
}

/// Un écran, à la taille d'un téléphone, dans le thème de la charte.
Future<void> poser(
  WidgetTester tester, {
  required Size taille,
  required Widget ecran,
  List<Override> overrides = const [],
}) async {
  tester.view.physicalSize = taille * 3;
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);

  /*
   * La frontiere de repeinte enferme l'application entiere, et non le seul
   * ecran.
   *
   * Une feuille modale — la reservation — n'est pas posee dans la page :
   * c'est une route, montee dans la couche superposee du navigateur,
   * au-dessus de `home`. Une frontiere placee autour de l'ecran la laissait
   * donc dehors : la capture rendait l'ecran du dessous, un bouton seul au
   * milieu du vide, et le fichier sortait identique a l'essai precedent —
   * de quoi croire que le geste n'avait pas eu lieu.
   *
   * Au-dessus de `MaterialApp`, tout est pris : feuilles, fenetres de
   * dialogue, bandeaux.
   */
  await tester.pumpWidget(
    RepaintBoundary(
      key: _cadre,
      child: ProviderScope(
        overrides: overrides,
        child: MaterialApp(
          // Le ruban rouge « DEBUG » du coin superieur droit.
          //
          // Il restait hors de la frontiere de repeinte tant qu'elle
          // entourait le seul ecran ; elle entoure maintenant l'application
          // entiere, et il est entre dans l'image. Un ruban de deboguage sur
          // une diapositive d'investisseurs est exactement le detail qui se
          // remarque.
          debugShowCheckedModeBanner: false,
          theme: AppTheme.light,
          locale: const Locale('fr', 'FR'),
          /*
         * Les animations sont coupees, et c'est ce qui rend la capture
         * possible.
         *
         * `SkeletonBox` pulse sans fin tant qu'une lecture n'est pas posee.
         * `pumpAndSettle` attend que plus rien ne bouge : devant une
         * pulsation perpetuelle il tournait douze minutes avant d'abandonner,
         * et la capture ne sortait pas.
         *
         * `disableAnimations` est le drapeau que l'application ecoute deja,
         * par `prefersLessMotion` : le squelette s'arrete alors sur un
         * rectangle fixe. On ne desactive donc rien de special pour le test,
         * on emprunte le chemin prevu pour qui demande moins de mouvement.
         */
          builder: (context, enfant) => MediaQuery(
            data: MediaQuery.of(context).copyWith(disableAnimations: true),
            child: enfant!,
          ),
          /*
         * L'ecran est pose sur un `Material`, et sans lui rien ne se lit.
         *
         * Plusieurs ecrans rendent une liste nue : `StudentDashboard` est un
         * `RefreshIndicator` sur un `ListView`, sans `Scaffold`. Dans
         * l'application ils vivent dans une coquille qui apporte le
         * `Material` ; poses directement en `home`, ils n'en ont aucun.
         *
         * Or c'est le `Material` qui installe le `DefaultTextStyle` du
         * theme. Sans lui, `DefaultTextStyle.fallback()` s'applique : aucune
         * famille de police, et le moteur de test dessine **un rectangle par
         * glyphe**. La capture sortait couverte de pavés gris, avec juste
         * assez de texte lisible — le titre de l'en-tete, le libelle d'un
         * bouton, qui portent leur propre style — pour avoir l'air d'un
         * ecran en cours de chargement.
         *
         * Trois pistes ont ete ecartees avant celle-ci, et chacune par une
         * mesure : les polices se chargent bien (les cinq graisses de Lexend
         * rendent des lettres), Poppins n'est plus reference nulle part, et
         * `runAsync` ne change rien. C'est le contenant qui manquait, pas le
         * contenu.
         */
          home: Material(
            color: AppTheme.light.scaffoldBackgroundColor,
            child: ecran,
          ),
        ),
      ),
    ),
  );
  /*
   * Des passes comptees, et non `pumpAndSettle`.
   *
   * `pumpAndSettle` attend que plus rien ne bouge — sans borne utile. Trois
   * des cinq ecrans l'ont fait tourner dix minutes avant d'abandonner, sans
   * produire d'image ni nommer ce qui bougeait encore. Une capture qui peut
   * ne jamais sortir n'est pas un outil.
   *
   * Huit passes de 300 ms laissent les lectures de la base se poser et les
   * ouvertures de chapitre s'achever. Ce qui n'a pas fini a ce moment-la se
   * voit sur l'image — ce qui est le but : une capture doit montrer l'ecran
   * tel qu'il arrive, pas tel qu'on l'espere.
   */
  /*
   * `runAsync` d'abord, les passes ensuite — et l'ordre n'est pas un detail.
   *
   * `pump` avance l'horloge **du test**. Il ne laisse pas la base de donnees
   * repondre : Drift travaille sur un vrai isolat, et une requete reelle
   * demande du temps reel. Sans ce `runAsync`, les lectures restaient en
   * vol et les ecrans se capturaient sur leurs squelettes de chargement —
   * des rectangles gris, a la place de tout le contenu.
   *
   * Et comme les squelettes ne clignotaient plus (les animations sont
   * coupees), l'image avait l'air d'un ecran fini. C'est la forme que
   * prennent les pannes de ce projet : rien ne proteste, et le resultat est
   * vide.
   */
  await tester.runAsync(
    () => Future<void>.delayed(const Duration(milliseconds: 900)),
  );
  for (var passe = 0; passe < 8; passe++) {
    await tester.pump(const Duration(milliseconds: 300));
  }
}

/// Ecrit l'ecran dans un fichier, a trois fois sa taille logique.
///
/// --- Pourquoi pas `matchesGoldenFile` ----------------------------------
///
/// Un golden est rendu a un pixel par point logique : l'image sortait en
/// 390 x 844, et posee sur une diapositive de 1 080 points elle etait floue.
/// `toImage(pixelRatio: 3)` repeint le **meme** arbre dans une image trois
/// fois plus fine — c'est la densite d'un telephone courant, et de quoi
/// imprimer la presentation.
Future<void> enregistrer(
  WidgetTester tester,
  String nom, {
  String dossier = 'test/captures',
}) async {
  final frontiere =
      _cadre.currentContext!.findRenderObject()! as RenderRepaintBoundary;

  late final ui.Image image;
  await tester.runAsync(() async {
    image = await frontiere.toImage(pixelRatio: 3);
  });

  final octets = await tester.runAsync(
    () => image.toByteData(format: ui.ImageByteFormat.png),
  );

  final sortie = Directory(dossier);
  if (!sortie.existsSync()) sortie.createSync(recursive: true);
  File('${sortie.path}/$nom').writeAsBytesSync(octets!.buffer.asUint8List());

  /*
   * L'ecran est demonte avant la fin de l'epreuve.
   *
   * Plusieurs ecrans arment un minuteur — un anti-rebond de recherche, un
   * rafraichissement. Laisses en place, ils font echouer l'epreuve sur
   * « A Timer is still pending even after the widget tree was disposed »,
   * alors que l'image, elle, est deja ecrite. Le demontage appelle les
   * `dispose` qui les annulent.
   */
  await tester.pumpWidget(const SizedBox.shrink());
  await tester.pump(const Duration(milliseconds: 50));
}
