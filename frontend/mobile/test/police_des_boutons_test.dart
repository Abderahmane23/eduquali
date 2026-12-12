// Un `textStyle` de bouton nomme sa famille, ou il perd la police.
//
// =========================================================================
// Le défaut, trouvé deux fois (31/10)
// =========================================================================
//
// `FilledButton.styleFrom(textStyle: TextStyle(fontSize: 18))` **remplace**
// le style du thème au lieu de le compléter. Sans `fontFamily`, le libellé
// retombe sur la police par défaut du système — Roboto sur Android — au
// milieu d'un écran écrit en Gabarito.
//
// Le thème porte déjà la note, écrite la première fois que c'est arrivé :
//
// > « Gabarito, nommée : le 800 n'existe que dans cette famille, et sans la
// >   nommer le libellé retombait sur la police du système. »
//
// Et c'est revenu quand même, par un style posé à la main sur le bouton de
// connexion — le premier bouton que voit quelqu'un qui installe l'APK.
//
// --- Pourquoi personne ne le voyait -------------------------------------
//
// Sur le téléphone, Roboto est une vraie police : le bouton s'affiche,
// lisible, juste pas dans la bonne typographie. Rien ne lève, rien ne
// manque. Il a fallu **rendre l'écran en image**
// (`test/apercu/apercu.dart`) pour le remarquer — en épreuve, la police
// absente est dessinée en carrés, et deux rectangles blancs au milieu d'un
// bouton violet, ça se voit.
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  final fichiers = <String, String>{};
  for (final f in Directory('lib').listSync(recursive: true)) {
    if (f is File && f.path.endsWith('.dart') && !f.path.endsWith('.g.dart')) {
      fichiers[f.path.replaceAll(r'\', '/')] = f.readAsStringSync();
    }
  }

  test('chaque textStyle de bouton nomme sa police', () {
    final sans = <String>[];
    var vus = 0;

    for (final e in fichiers.entries) {
      final src = e.value;
      for (final m in RegExp(
        r'textStyle:\s*(?:const\s+)?TextStyle\(',
      ).allMatches(src)) {
        // Le corps du `TextStyle(...)`, parenthèses comptées : une valeur
        // peut en contenir (`Color(0x…)`), et s'arrêter à la première
        // fermante lirait la moitié du style.
        var i = src.indexOf('(', m.end - 1);
        var n = 0;
        while (i < src.length) {
          if (src[i] == '(') n++;
          if (src[i] == ')') {
            n--;
            if (n == 0) break;
          }
          i++;
        }
        final corps = src.substring(m.end, i);
        vus++;
        if (!corps.contains('fontFamily')) {
          final ligne = '\n'.allMatches(src.substring(0, m.start)).length + 1;
          sans.add('${e.key}:$ligne');
        }
      }
    }

    // Le compte protège le test : s'il n'en trouve plus, il ne juge rien.
    expect(vus, greaterThan(2), reason: 'aucun textStyle de bouton lu');

    expect(
      sans,
      isEmpty,
      reason:
          'ces styles de bouton ne nomment pas leur police : ils remplacent '
          'celui du thème, donc le libellé retombe sur la police du '
          'système.\n${sans.join('\n')}',
    );
  });
}
