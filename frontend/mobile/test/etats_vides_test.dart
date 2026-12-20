import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Aucun écran vide sans action (20/12, piste 7).
///
/// Décision du propriétaire : « a screen should never appear empty ». Sur le
/// site, chaque `EmptyState` porte une action. Sur le téléphone, 79 n'en
/// avaient pas le 20/12 : beaucoup sont des cas « introuvable » ou des écrans
/// du professeur, et les listes les plus vues ont reçu la leur.
///
/// Ce test est un cliquet : le nombre d'écrans vides sans action ne peut que
/// descendre. Un nouvel écran vide arrive avec son action, ou le plafond se
/// baisse quand on en corrige un.
const plafond = 72;

void main() {
  test('LE NOMBRE D’ÉCRANS VIDES SANS ACTION NE MONTE PAS', () {
    var sans = 0;
    final appel = RegExp(r'\b(EmptyState|KitEmpty)\(');
    for (final f in Directory('lib').listSync(recursive: true)) {
      if (f is! File || !f.path.endsWith('.dart')) continue;
      final s = f.readAsStringSync();
      for (final m in appel.allMatches(s)) {
        if (s.substring(m.start > 30 ? m.start - 30 : 0, m.start).contains('class ')) continue;
        var i = m.end;
        var profondeur = 1;
        while (profondeur > 0 && i < s.length) {
          if (s[i] == '(') profondeur++;
          if (s[i] == ')') profondeur--;
          i++;
        }
        final corps = s.substring(m.start, i);
        if (!corps.contains('onAction') && !corps.contains('action:')) sans++;
      }
    }
    expect(sans, lessThanOrEqualTo(plafond),
        reason: 'Un écran vide sans action : donnez-lui la sienne.');
  });
}
