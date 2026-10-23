@Tags(['captures'])
library;

import 'dart:io';

import 'package:dio/dio.dart';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/data/remote/classe_api.dart';
import 'package:veriprof/presentation/providers/core_providers.dart';
import 'package:veriprof/presentation/screens/institution/classe_page.dart';
import 'package:veriprof/presentation/theme/app_theme.dart';

/// Les deux écrans du lot 4, rendus et regardés.
///
/// Du code neuf qui porte deux choses fragiles : un mot de passe affiché une
/// seule fois, et la distinction entre un élève inscrit et un élève invité.
/// Si la seconde ne se voit pas, un professeur écrit dans le vide en croyant
/// parler à quinze personnes.
final _cadre = GlobalKey();

/// Une classe de démonstration : trois inscrits, deux invités.
class _FausseApi extends ClasseApi {
  _FausseApi() : super(Dio());

  @override
  Future<List<EleveDeLaClasse>> eleves(String teacherId) async => const [
    EleveDeLaClasse(
      id: '1',
      nom: 'Mariama Diallo',
      inscrit: true,
      telephone: '620000101',
    ),
    EleveDeLaClasse(
      id: '2',
      nom: 'Kadiatou Bah',
      inscrit: true,
      telephone: '620000142',
    ),
    EleveDeLaClasse(
      id: '3',
      nom: 'Ousmane Camara',
      inscrit: false,
      telephone: '620000199',
    ),
  ];
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('la classe d’un professeur', (tester) async {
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

    tester.view.physicalSize = const Size(390, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      RepaintBoundary(
        key: _cadre,
        child: ProviderScope(
          overrides: [classeApiProvider.overrideWithValue(_FausseApi())],
          child: MaterialApp(
            debugShowCheckedModeBanner: false,
            theme: AppTheme.light,
            home: const ClassePage(
              teacherId: 't1',
              nomDuProfesseur: 'Mamadou Barry',
            ),
          ),
        ),
      ),
    );
    await tester.pump(const Duration(milliseconds: 400));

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
      'test/captures/_classe.png',
    ).writeAsBytesSync(octets!.buffer.asUint8List());
  });
}
