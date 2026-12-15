import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Un seul mot par chose, le même que sur le site.
///
/// Choisi par le propriétaire le 15/12 : « annonce » et non « mise en avant »,
/// « abonnement » et non « formule », « enregistrement » et non
/// « rediffusion ». Deux erreurs ont été trouvées au passage : l'application
/// vendait une « formule Master » qui s'appelle « Illimité », et annonçait
/// « 60 % pour vous » à côté d'un montant calculé à 80 %.
void main() {
  /// Les chaînes de l'application, sans ses commentaires ni ses adresses.
  final chaines = <String>[];
  for (final fichier
      in Directory('lib')
          .listSync(recursive: true)
          .whereType<File>()
          .where((f) => f.path.endsWith('.dart') && !f.path.endsWith('.g.dart'))) {
    final code = fichier
        .readAsStringSync()
        .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
        .replaceAll(RegExp(r'^\s*//.*$', multiLine: true), '');
    for (final m in RegExp(r"'((?:[^'\\\n]|\\.)*)'").allMatches(code)) {
      final texte = m.group(1)!;
      // Une phrase ou un libellé, pas une clé, un import ni un chemin.
      if (texte.contains('package:') || texte.contains('.dart')) continue;
      if (texte.startsWith('/')) continue;
      if (RegExp(r'^[A-ZÀ-Ý]').hasMatch(texte) || texte.contains(' ')) {
        chaines.add('${fichier.path} : $texte');
      }
    }
  }

  List<String> fautives(String motif) {
    final re = RegExp(motif, caseSensitive: false);
    return chaines.where((c) => re.hasMatch(c.split(' : ').last)).toList();
  }

  test('les textes sont bien lus', () {
    expect(chaines.length, greaterThan(1500));
  });

  test('UN SEUL MOT PAR CHOSE, le même que sur le site', () {
    expect(fautives(r'mises? en avant'), isEmpty);
    expect(fautives(r'(^|[^a-zà-ÿ.{])formules?([^a-zà-ÿ.]|$)'), isEmpty);
    expect(fautives(r'rediffusion'), isEmpty);
  });

  test('l’abonnement porte le nom sous lequel il se vend', () {
    expect(fautives(r'formule master|abonnement master'), isEmpty);
  });

  test('la part du professeur se calcule, elle ne s’écrit pas', () {
    expect(fautives(r'dont \d+.% pour vous'), isEmpty);
  });

  test('aucun horaire promis sans avoir été confirmé', () {
    expect(fautives(r'du lundi au'), isEmpty);
  });
}
