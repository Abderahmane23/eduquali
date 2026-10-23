@Tags(['captures'])
library;

import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/presentation/screens/auth/landing_screen.dart';
import 'package:veriprof/presentation/theme/app_theme.dart';

/// L'accueil public, apres la reprise de son en-tete.
///
/// Deux boutons compacts a droite d'un logo de 120 px, sur un telephone de
/// 360 points : c'est serre, et c'est exactement ce qu'une analyse ne voit
/// pas. Un bouton qui deborde ne leve pas — il se coupe, ou il pousse le
/// logo hors du cadre.
final _cadre = GlobalKey();

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('l’accueil public', (tester) async {
    final racine = Platform.environment['FLUTTER_ROOT'];
    if (racine != null) {
      final icones = File(
        '$racine/bin/cache/artifacts/material_fonts/materialicons-regular.otf',
      );
      if (icones.existsSync()) {
        final ci = FontLoader('MaterialIcons');
        ci.addFont(
          Future<ByteData>.value(
            ByteData.view(icones.readAsBytesSync().buffer),
          ),
        );
        await ci.load();
      }
    }
    for (final entree in {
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
    }.entries) {
      final chargeur = FontLoader(entree.key);
      for (final c in entree.value) {
        chargeur.addFont(
          Future<ByteData>.value(
            ByteData.view(File(c).readAsBytesSync().buffer),
          ),
        );
      }
      await chargeur.load();
    }

    // 360 points : le plus etroit des telephones que l'APK rencontre.
    tester.view.physicalSize = const Size(360, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      RepaintBoundary(
        key: _cadre,
        child: ProviderScope(
          child: MaterialApp(
            debugShowCheckedModeBanner: false,
            theme: AppTheme.light,
            home: const LandingScreen(),
          ),
        ),
      ),
    );
    await tester.pump(const Duration(milliseconds: 300));

    final f =
        _cadre.currentContext!.findRenderObject()! as RenderRepaintBoundary;
    late final ui.Image image;
    await tester.runAsync(() async {
      image = await f.toImage(pixelRatio: 2);
    });
    final octets = await tester.runAsync(
      () => image.toByteData(format: ui.ImageByteFormat.png),
    );
    File(
      'test/captures/_accueil-public.png',
    ).writeAsBytesSync(octets!.buffer.asUint8List());
  });
}
