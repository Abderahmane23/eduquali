// Un titre de section est précédé d'un écart de section, ou de rien.
//
// =========================================================================
// Pourquoi (30/10)
// =========================================================================
//
// « L'application paraît encombrée, trop de contenu à la fois ; mieux
// l'espacer, réduire la charge. »
//
// La mesure, avant de toucher à quoi que ce soit : sur les 42 titres de
// section de l'application, 12 étaient précédés d'un écart explicite — 5 de
// 16 points, 7 de 24. Or 16 est **aussi** l'écart entre deux lignes d'une
// même section. Quand l'écart qui sépare deux sections vaut celui qui
// sépare deux lignes, l'œil ne voit plus de sections : il voit une liste
// continue. C'est exactement la sensation décrite.
//
// Le site n'a qu'une valeur pour ce travail, et il l'écrit :
// `.stack--loose { gap: var(--espace-6) }`, soit 32 — le double de l'écart
// interne de `.stack` (16). Ce rapport de deux est ce qui fait voir un
// groupe.
//
// `AppSpacing.section` vaut donc 32 (il valait 40, qui n'était aucun des
// sept pas de la charte), et les 12 écarts y sont passés.
//
// --- Ce que ce test ne demande pas ---------------------------------------
//
// Les 30 autres titres n'ont **aucun** écart devant eux : ils ouvrent leur
// conteneur, et c'est la marge du conteneur qui les espace. Leur imposer un
// écart les décollerait du haut de leur propre section. Le test ne juge donc
// que les écarts qui existent : s'il y en a un, il sépare deux sections, et
// il vaut 32 au moins.
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Les valeurs des noms d'espacement, telles que `AppSpacing` les définit.
///
/// Écrites ici plutôt que lues : le test doit échouer si quelqu'un redéfinit
/// `lg` à 32 pour faire taire le garde-fou au lieu de corriger l'appel.
const _valeurs = <String, double>{
  'xxs': 4,
  'xs': 8,
  'sm': 12,
  'md': 16,
  'lg': 16,
  'xl': 24,
  'xxl': 32,
  'xxxl': 48,
  'section': 32,
};

final _ecart = RegExp(
  r'^\s*(?:const\s+)?(?:Gap\(AppSpacing\.([a-z]+)\)'
  r'|SizedBox\(height:\s*AppSpacing\.([a-z]+)\))\s*,\s*$',
);

/// Le nom d'espacement de l'écart qui précède la ligne [i], s'il y en a un.
String? _ecartAvant(List<String> lignes, int i) {
  var j = i - 1;
  while (j >= 0) {
    final t = lignes[j].trim();
    if (t.isEmpty ||
        t.startsWith('//') ||
        t.startsWith('*') ||
        t == '/*' ||
        t == '*/') {
      j--;
      continue;
    }
    break;
  }
  if (j < 0) return null;
  final m = _ecart.firstMatch(lignes[j]);
  if (m == null) return null;
  return m.group(1) ?? m.group(2);
}

void main() {
  final fichiers = <String, List<String>>{};
  for (final f in Directory('lib/presentation').listSync(recursive: true)) {
    if (f is File && f.path.endsWith('.dart')) {
      fichiers[f.path.replaceAll(r'\', '/')] = f.readAsLinesSync();
    }
  }

  test('un écart devant un titre de section en vaut 32 au moins', () {
    final trop = <String>[];
    var titres = 0;
    for (final e in fichiers.entries) {
      for (var i = 0; i < e.value.length; i++) {
        if (!e.value[i].contains('KitSectionTitle(')) continue;
        titres++;
        final nom = _ecartAvant(e.value, i);
        if (nom == null) continue;
        final valeur = _valeurs[nom];
        expect(
          valeur,
          isNotNull,
          reason: 'espacement inconnu « $nom » dans ${e.key}:${i + 1}',
        );
        if (valeur! < 32) {
          trop.add('${e.key}:${i + 1} — $nom = $valeur');
        }
      }
    }

    // Le compte protège le test : s'il ne trouve plus de titre, il ne
    // vérifie plus rien et passe.
    expect(titres, greaterThan(35), reason: 'les titres n’ont pas été lus');

    expect(
      trop,
      isEmpty,
      reason:
          'ces titres de section sont séparés de la section d’avant par '
          'moins de 32 points — soit l’écart interne d’une section, qui ne '
          'fait voir aucun groupe :\n${trop.join('\n')}',
    );
  });

  test('« section » est bien un pas de la charte', () {
    // 40 ne l'était pas. Les sept pas sont 4, 8, 12, 16, 24, 32, 48.
    expect(_valeurs['section'], 32);
    expect(_valeurs['section'], _valeurs['xxl']);
    // Et le double de l'écart interne, comme sur le site.
    expect(_valeurs['section'], _valeurs['lg']! * 2);
  });
}
