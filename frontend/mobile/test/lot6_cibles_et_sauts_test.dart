import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Lot 5 et lot 6 (26/12), la part mobile : des cibles de 48 points, et dix
/// secondes en arrière ou en avant dans le lecteur d'un cours payé.
void main() {
  test('LE COURS PAYÉ RECULE ET AVANCE DE DIX SECONDES, COMME LA REDIFFUSION', () {
    final lecteur = File(
      'lib/presentation/screens/catalog/course_player_page.dart',
    ).readAsStringSync();
    expect(lecteur, contains('icon: Icons.replay_10'));
    expect(lecteur, contains("tooltip: 'Reculer de 10 secondes'"));
    expect(lecteur, contains('icon: Icons.forward_10'));
    expect(lecteur, contains("tooltip: 'Avancer de 10 secondes'"));
  });

  test('AUCUN BOUTON-ICÔNE RÉDUIT SOUS 48 POINTS', () {
    // Un bouton-icône compact descend à 40 points : un pouce le manque.
    final fautifs = <String>[];
    for (final f in Directory('lib').listSync(recursive: true).whereType<File>()) {
      if (!f.path.endsWith('.dart')) continue;
      final code = f.readAsStringSync();
      final boutons = RegExp(r'IconButton\(([\s\S]*?)\n\s*\),').allMatches(code);
      for (final b in boutons) {
        if (b.group(1)!.contains('VisualDensity.compact')) fautifs.add(f.path);
      }
    }
    expect(fautifs, isEmpty);
  });
}
