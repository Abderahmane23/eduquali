@Tags(['captures'])
library;

import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:veriprof/domain/usecases/tutoring_rules.dart';
import 'package:veriprof/data/repositories/tutoring_repository.dart';
import 'package:veriprof/presentation/theme/app_theme.dart';
import 'package:veriprof/presentation/widgets/tutoring_cards.dart';
import 'package:flutter_test/flutter_test.dart';

/// Les trois formes d'un tarif, côte à côte.
///
/// Le tarif devient un intervalle, et l'intervalle est plus long qu'un
/// nombre. Sur un téléphone d'entrée de gamme à 360 points de large, un
/// tarif qui déborde ne lève rien : il se coupe, ou il pousse le nom du
/// professeur hors de la carte. C'est le genre de défaut qu'un test de
/// chaîne ne voit pas et qu'un écran montre en une seconde.
///
/// Les trois cas sont rendus ensemble : prix unique, intervalle ordinaire,
/// et le plus long que la grille autorise — 5 000 000 des deux côtés.
final _cadre = GlobalKey();

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  TutoringOffer offre(String nom, int? min, int? max) => TutoringOffer(
    id: nom,
    teacherId: 't1',
    teacherName: 'Fatoumata Diallo',
    subjectId: 's1',
    subjectName: 'Mathématiques',
    levelNames: const ['11ème', '12ème', 'Terminale'],
    mode: TutoringMode.atStudent,
    active: true,
    hourlyRate: min,
    hourlyRateMax: max,
    city: 'Conakry',
    availabilityNote: 'Samedi matin, mercredi après-midi',
  );

  testWidgets('les trois formes d’un tarif', (tester) async {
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
      ],
      'Lexend': ['assets/fonts/Lexend-400.ttf', 'assets/fonts/Lexend-500.ttf'],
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

    // 360 points : le plus étroit des téléphones que l'APK rencontre.
    tester.view.physicalSize = const Size(360, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      RepaintBoundary(
        key: _cadre,
        child: MaterialApp(
          debugShowCheckedModeBanner: false,
          theme: AppTheme.light,
          home: Scaffold(
            body: SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: Column(
                children: [
                  TutoringOfferCard(
                    offer: offre('unique', 50000, null),
                    showTeacher: true,
                  ),
                  const SizedBox(height: 12),
                  TutoringOfferCard(
                    offer: offre('intervalle', 50000, 80000),
                    showTeacher: true,
                  ),
                  const SizedBox(height: 12),
                  TutoringOfferCard(
                    offer: offre('long', 5000000, 5000000 - 1),
                    showTeacher: true,
                  ),
                  const SizedBox(height: 12),
                  // Le plus long que la grille autorise.
                  TutoringOfferCard(
                    offer: offre('max', 1000000, 5000000),
                    showTeacher: true,
                  ),
                ],
              ),
            ),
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
      'test/captures/_tarifs.png',
    ).writeAsBytesSync(octets!.buffer.asUint8List());
  });
}
