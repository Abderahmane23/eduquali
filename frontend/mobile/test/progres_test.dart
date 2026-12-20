import 'package:veriprof/core/notifications/relances_locales.dart';
import 'package:veriprof/data/remote/progres_api.dart';
import 'package:veriprof/presentation/screens/progres/examens_page.dart';
import 'package:veriprof/presentation/screens/progres/olympiades_page.dart';
import 'package:veriprof/presentation/screens/progres/reussite.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

/// La série du 20/12 sur le téléphone : progression, examens blancs,
/// relances posées sur l'appareil, Olympiades.
void main() {
  group('ce que le serveur rend', () {
    test('LA PROGRESSION : SÉRIE EN SEMAINES, OBJECTIF, BADGES, RANG', () {
      final p = Progression.fromJson({
        'serie': {'semaines': 3, 'actifCetteSemaine': false, 'enDanger': true, 'gels': []},
        'objectif': {'fait': 1, 'cible': 2, 'atteint': false},
        'badges': [
          {'id': 'premier-quiz', 'titre': 'Premier quiz terminé', 'pourLObtenir': 'Terminez un quiz.', 'obtenu': true},
          {'id': 'dix-quiz', 'titre': '10 quiz terminés', 'pourLObtenir': 'Terminez 10 quiz.', 'obtenu': false},
        ],
        'rang': 12,
        'points': 340,
      });
      expect(p.semaines, 3);
      expect(p.enDanger, isTrue);
      expect(p.fait, 1);
      expect(p.cible, 2);
      expect(p.objectifAtteint, isFalse);
      expect(p.badges.where((b) => b.obtenu).length, 1);
      expect(p.rang, 12);
    });

    test('un champ absent ne casse rien : zéro, et une cible de deux', () {
      final p = Progression.fromJson(const {});
      expect(p.semaines, 0);
      expect(p.cible, 2);
      expect(p.badges, isEmpty);
      expect(p.rang, isNull);
    });

    test('L’EXAMEN COMMENCÉ PORTE LE TEMPS DU SERVEUR ET LES QUESTIONS', () {
      final e = ExamenCommence.fromJson({
        'id': 'x1',
        'titre': 'Mathématiques · examen blanc du BAC',
        'examen': 'BAC',
        'secondesRestantes': 3540,
        'dejaRepondues': 2,
        'quiz': {
          'id': 'x1',
          'title': 'Mathématiques',
          'kind': 'QA',
          'steps': [
            {'id': 's1', 'position': 1, 'secondes': 60, 'question': '2 + 2 ?', 'answers': []},
          ],
        },
      });
      expect(e.secondesRestantes, 3540);
      expect(e.dejaRepondues, 2);
      expect(e.quiz.etapes, hasLength(1));
    });

    test('la note sur 20 se lit à la française', () {
      expect(sur20(13.5), '13,5 sur 20');
      expect(sur20(14), '14 sur 20');
    });
  });

  group('les relances posées sur le téléphone', () {
    // Mercredi 16 décembre 2026, 10 h.
    final mercredi = DateTime(2026, 12, 16, 10);

    test('L’ABSENCE : DANS TROIS JOURS À 18 H, REPOUSSÉE À CHAQUE OUVERTURE', () {
      final r = relancesLocales(maintenant: mercredi);
      expect(r, hasLength(1));
      expect(r.single.id, idRelanceAbsence);
      expect(r.single.quand, DateTime(2026, 12, 19, 18));
    });

    test('LA SÉRIE EN DANGER : LE SAMEDI À 9 H', () {
      final r = relancesLocales(maintenant: mercredi, semainesDeSerie: 3, serieEnDanger: true);
      final serie = r.firstWhere((x) => x.id == idRelanceSerie);
      expect(serie.quand, DateTime(2026, 12, 19, 9));
      expect(serie.titre, contains('3 semaines'));
    });

    test('le samedi après 9 h, la relance de série ne se pose plus', () {
      final r = relancesLocales(
        maintenant: DateTime(2026, 12, 19, 11),
        semainesDeSerie: 3,
        serieEnDanger: true,
      );
      expect(r.where((x) => x.id == idRelanceSerie), isEmpty);
    });
  });

  group('les écrans', () {
    testWidgets('LE MOMENT DE RÉUSSITE DIT LE CHIFFRE, SANS FÊTE SOUS LA MOYENNE', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: MomentDeReussite(titre: 'Quiz terminé', chiffre: '3 sur 10', fete: false),
          ),
        ),
      );
      expect(find.text('3 sur 10'), findsOneWidget);
      expect(find.text('QUIZ TERMINÉ'), findsOneWidget);
    });

    testWidgets('LE TOUR DE GUINÉE : VINGT VILLES, LA VILLE ATTEINTE SE DIT', (tester) async {
      const villes = [
        'Conakry', 'Dubréka', 'Coyah', 'Kindia', 'Mamou',
        'Dalaba', 'Pita', 'Labé', 'Tougué', 'Dinguiraye',
        'Dabola', 'Faranah', 'Kouroussa', 'Siguiri', 'Kankan',
        'Kérouané', 'Kissidougou', 'Guéckédou', 'Macenta', 'Nzérékoré',
      ];
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(child: TourDeGuinee(villes: villes, etapes: 3)),
          ),
        ),
      );
      expect(find.bySemanticsLabel('Votre équipe est à Kindia'), findsOneWidget);
    });
  });
}
