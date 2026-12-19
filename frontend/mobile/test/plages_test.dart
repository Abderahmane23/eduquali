import 'package:flutter_test/flutter_test.dart';

import 'package:veriprof/core/scheduling/plages.dart';

/// Les heures libres du professeur (19/12) : la même règle que le site et le
/// serveur.
void main() {
  test('UNE PLAGE COMPLÈTE ET DANS L’ORDRE EST VALIDE', () {
    expect(creneauValide('08:00-12:00'), isTrue);
    expect(creneauValide('18:00-24:00'), isTrue);
    expect(creneauValide('MORNING'), isTrue, reason: 'les anciens moments restent lisibles');
  });

  test('une plage incomplète, inversée ou mal écrite retient le parcours', () {
    for (final faux in ['-', '08:00-', '-12:00', '12:00-08:00', '08:70-09:00', 'matin', null]) {
      expect(creneauValide(faux), isFalse, reason: '$faux');
    }
  });

  test('LES MOMENTS COUVERTS PAR UNE PLAGE', () {
    expect(momentsDe('08:00-12:00'), ['MORNING']);
    expect(momentsDe('11:00-13:00'), ['MORNING', 'AFTERNOON']);
    expect(momentsDe('14:00-20:00'), ['AFTERNOON', 'EVENING']);
    expect(momentsDe('EVENING'), ['EVENING']);
  });

  test('les bornes d’une plage partielle', () {
    expect(bornesDe('08:00-'), ('08:00', ''));
    expect(bornesDe('-'), ('', ''));
    expect(bornesDe(null), ('', ''));
  });
}
