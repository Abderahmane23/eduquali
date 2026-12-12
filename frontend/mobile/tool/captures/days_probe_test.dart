@Tags(['captures'])
library;

import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
// Le theme de `presentation/`, celui que `app.dart` pose.
// Il en existe un second dans `core/theme/`, dont la typographie
// demande Roboto : rendu avec celui-la, tout sort en carres.
import 'package:veriprof/presentation/theme/app_theme.dart';
import 'package:veriprof/domain/entities/onboarding_spec.dart';
import 'package:veriprof/presentation/controllers/onboarding_flow_controller.dart';
import 'package:veriprof/presentation/screens/onboarding/onboarding_steps.dart';

/// Les deux écrans `days`, rendus et regardés.
///
/// Le champ `days` et les raccourcis d'un écran `form` sont du code neuf, et
/// le site les a confirmés — mais le site a son propre rendu. Le mobile a le
/// sien, et sur ce projet un rendu qu'on n'a pas regardé rend régulièrement
/// autre chose que ce qu'on croit : des carrés à la place des lettres faute
/// d'ancêtre `Material`, une feuille modale au-dessus de la capture, un thème
/// sombre là où la charte demande le papier.
///
/// Les deux écrans sont donc rendus ici tels que le parcours les décrit, et
/// non tels qu'on les a écrits.
final _cadre = GlobalKey();

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  OnboardingFlowSpec lire(String nom) => OnboardingFlowSpec.fromJson(
    jsonDecode(File('assets/onboarding/$nom.json').readAsStringSync())
        as Map<String, dynamic>,
  );

  testWidgets('les écrans de jours', (tester) async {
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

    for (final (nom, parcours, etape) in [
      ('ecole-jours', 'institution_onboarding', 'work_days'),
      ('prof-directs', 'teacher_onboarding', 'live_days'),
      // Le premier ecran de l'inscription, depuis le 23/10 : un seul champ.
      ('inscription-numero', 'student_onboarding', 'phone'),
      ('inscription-mdp', 'student_onboarding', 'password'),
    ]) {
      final spec = lire(parcours);
      final step = spec.steps.firstWhere((s) => s.id == etape);

      tester.view.physicalSize = const Size(390, 760);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);

      await tester.pumpWidget(
        // La frontière **au-dessus** de `MaterialApp` : une feuille modale
        // se monte dans le navigateur, donc au-dessus d'une frontière posée
        // plus bas, et la capture reviendrait vide.
        RepaintBoundary(
          key: _cadre,
          child: ProviderScope(
            child: MaterialApp(
              debugShowCheckedModeBanner: false,
              theme: AppTheme.light,
              home: Scaffold(
                body: SingleChildScrollView(
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Builder(
                        builder: (context) => Text(
                          step.title,
                          style: Theme.of(context).textTheme.headlineSmall,
                        ),
                      ),
                      const SizedBox(height: 8),
                      if (step.body != null) Text(step.body!),
                      const SizedBox(height: 20),
                                            FormStepView(
                        // La demande, et non la seule specification : le
                        // fournisseur est indexe par les deux depuis le 08/12.
                        demande: (
                          spec: spec,
                          portion: OnboardingPortion.profil,
                        ),
                        step: step,
                      ),
                    ],
                  ),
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
        'test/captures/_$nom.png',
      ).writeAsBytesSync(octets!.buffer.asUint8List());
    }
  });
}
