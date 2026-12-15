import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/data/remote/classe_api.dart';
import 'package:veriprof/presentation/providers/core_providers.dart';
import 'package:veriprof/presentation/screens/teacher/invitations_section.dart';
import 'package:veriprof/presentation/theme/app_theme.dart';

/// L'élève rejoint la classe où son école l'a inscrit (16/12).
///
/// La route existait, le site la montrait, l'application non : un élève qui
/// n'a que l'APK restait « Invité » pour toujours, et l'école attendait une
/// réponse qui ne pouvait pas venir.
class _Serveur implements HttpClientAdapter {
  final appels = <String>[];
  bool repondu = false;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    appels.add('${options.method} ${options.path} ${options.data ?? ''}'.trim());
    final corps = options.method == 'POST'
        ? {'etat': 'acceptee'}
        : {
            'invitations': repondu
                ? <Object>[]
                : [
                    {
                      'id': 'i1',
                      'classe': '10e année A',
                      'ecole': {'id': 'e1', 'nom': 'Lycée Excellence', 'ville': 'Kankan'},
                    },
                  ],
          };
    if (options.method == 'POST') repondu = true;
    return ResponseBody.fromString(
      jsonEncode(corps),
      200,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  late _Serveur serveur;

  Future<void> poser(WidgetTester tester, {required bool eleve}) async {
    serveur = _Serveur();
    final dio = Dio(BaseOptions(baseUrl: 'https://exemple.test'))
      ..httpClientAdapter = serveur;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [classeApiProvider.overrideWithValue(ClasseApi(dio))],
        child: MaterialApp(
          theme: AppTheme.light,
          home: Scaffold(
            body: SingleChildScrollView(child: InvitationsSection(eleve: eleve)),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('L’ÉLÈVE VOIT SA CLASSE, et ce qu’il accepte', (tester) async {
    await poser(tester, eleve: true);

    expect(serveur.appels.single, startsWith('GET /eleve/invitations'));
    expect(find.text('Lycée Excellence'), findsOneWidget);
    expect(find.text('10e année A · Kankan'), findsOneWidget);
    // Rejoindre donne à l'école la présence de l'élève : cela se dit avant.
    expect(find.textContaining('votre école voit votre présence'), findsOneWidget);
    expect(find.text('Refuser'), findsOneWidget);
  });

  testWidgets('REJOINDRE RÉPOND AU SERVEUR, puis la carte disparaît', (
    tester,
  ) async {
    await poser(tester, eleve: true);
    await tester.tap(find.text('Rejoindre'));
    await tester.pumpAndSettle();

    expect(serveur.appels[1], 'POST /eleve/invitations/i1 {accepte: true}');
    expect(find.text('Lycée Excellence'), findsNothing);
  });

  testWidgets('le professeur garde sa route et ses mots', (tester) async {
    await poser(tester, eleve: false);
    expect(serveur.appels.single, startsWith('GET /teacher/invitations'));
    expect(find.text('Accepter'), findsOneWidget);
    expect(find.textContaining('votre école voit'), findsNothing);
  });
}
