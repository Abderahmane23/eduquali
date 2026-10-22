import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/core/utils/tarif.dart';

/// Le tarif horaire, éprouvé contre la fixture que le site relit aussi.
///
/// `shared/tarifs/intervalles.json` est la seule source : une formule écrite
/// deux fois diverge deux fois, et un professeur qui voit un intervalle sur
/// son téléphone et un prix unique sur le site ne sait plus ce que les
/// familles lisent — ni comment le découvrir.
///
/// Les caractères comptent et ne se voient pas : le séparateur des milliers
/// est une espace **fine insécable** (U+202F), le tiret un demi-cadratin
/// (U+2013). Tapés à la main on écrit une espace ordinaire sans s'en
/// apercevoir, et deux chaînes qui se ressemblent ne sont pas la même.
void main() {
  final fixture =
      jsonDecode(
            File('../../shared/tarifs/intervalles.json').readAsStringSync(),
          )
          as Map<String, dynamic>;
  final cas = (fixture['cas'] as List).cast<Map<String, dynamic>>();

  test('la fixture a vraiment été lue', () {
    // Deux ensembles vides passeraient sans rien prouver.
    expect(cas.length, greaterThanOrEqualTo(8));
  });

  for (final c in cas) {
    test('${c['min']} / ${c['max']} → ${c['attendu'] ?? "rien"}', () {
      expect(
        Tarif.horaire(c['min'] as int?, c['max'] as int?),
        c['attendu'] as String?,
        reason: c['_lire'] as String?,
      );
    });
  }

  test('les caractères invisibles sont les bons', () {
    // Une épreuve qui compare deux chaînes venues du même endroit passerait
    // même si les deux portaient une espace ordinaire. Celle-ci nomme les
    // points de code.
    final rendu = Tarif.horaire(50000, 80000)!;
    expect(
      rendu.contains(' '),
      isTrue,
      reason: 'le séparateur des milliers doit être une espace fine insécable',
    );
    expect(
      rendu.contains('–'),
      isTrue,
      reason: 'le tiret doit être un demi-cadratin, comme Fmt.salaryRange',
    );
    expect(
      rendu.contains('  '),
      isFalse,
      reason: 'aucune double espace ne doit traîner',
    );
  });

  test('l’unité n’est écrite qu’une fois', () {
    // « 50 000 GNF – 80 000 GNF / h » répète une unité qui n'a pas changé
    // entre les deux nombres.
    expect('GNF'.allMatches(Tarif.horaire(50000, 80000)!).length, 1);
  });
}
