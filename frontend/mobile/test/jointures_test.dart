// Deux littérales voisines ne collent pas deux mots.
//
// =========================================================================
// Les 22 mots soudés de l'APK 1.24.2+31 (30/10, trouvés le 06/11)
// =========================================================================
//
// Dart colle deux littérales adjacentes **sans rien entre elles**. L'espace
// de la jointure vit donc à la fin de la première :
//
//     'Reessayez des que vous '      → « Reessayez des que vous avez du
//     'avez du reseau.'                 reseau. »
//
// Le passage au tutoiement remplaçait « vous » **avec son espace de fin**
// par « tu » sans espace. La jointure est devenue :
//
//     'Réessaie des que tu'          → « Réessaie des que tuavez du reseau. »
//     'avez du reseau.'
//
// Vingt-deux phrases sont parties comme cela dans l'APK, et quatre jours ont
// passé avant qu'on les voie — par hasard, en auditant autre chose.
//
// --- Pourquoi rien ne l'a signalé ---------------------------------------
//
// Les deux littérales sont valides. La concaténation est valide. L'analyse
// statique est propre, les 1 094 épreuves passent, et la phrase ne devient
// fausse qu'au moment où un œil la lit sur un téléphone. Il n'existe aucune
// épreuve de comportement qui puisse attraper cela : il faudrait avoir prévu
// la phrase exacte.
//
// D'où une épreuve qui lit le code. Elle ne connaît pas les phrases ; elle
// connaît la **forme** de la faute, et la forme est toujours la même : une
// littérale qui finit par une lettre, la suivante qui commence par une
// lettre.
//
// --- Ce qu'elle laisse passer exprès ------------------------------------
//
// Une littérale qui finit par l'échappement `\n` ou `\t` porte déjà sa
// coupure. Dans la source, ces deux caractères sont un antislash suivi d'une
// lettre : sans ce test, `'…vocabulaire\n'` passerait pour un mot fini par
// « n ».
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Une littérale simple ou double, échappements compris, suivie d'une autre.
final _paireSimple = RegExp(r"'((?:[^'\\]|\\.)*)'\s*'((?:[^'\\]|\\.)*)'");
final _paireDouble = RegExp(r'"((?:[^"\\]|\\.)*)"\s*"((?:[^"\\]|\\.)*)"');

/// Une lettre, accents compris.
final _lettre = RegExp(r'[A-Za-zÀ-ÿ]');

/// Vrai pour une ligne de commentaire : ce dépôt y cite abondamment
/// l'ancienne copie entre guillemets pour expliquer pourquoi elle a changé.
bool _commentaire(String ligne) {
  final nu = ligne.trimLeft();
  return nu.startsWith('//') || nu.startsWith('*') || nu.startsWith('/*');
}

/// Les jointures fautives d'un fichier, sous la forme `ligne|fin|debut`.
List<String> _jointures(String source) {
  final fautes = <String>[];
  final lignes = source.split('\n');

  for (var i = 0; i < lignes.length - 1; i++) {
    final a = lignes[i];
    final b = lignes[i + 1];
    if (_commentaire(a) || _commentaire(b)) continue;

    final colle = '${a.trimRight()} ${b.trimLeft()}';
    for (final motif in [_paireSimple, _paireDouble]) {
      final m = motif.firstMatch(colle);
      if (m == null) continue;
      final fin = m.group(1) ?? '';
      final debut = m.group(2) ?? '';
      if (fin.isEmpty || debut.isEmpty) continue;

      // Une coupure déjà portée par un échappement.
      if (fin.endsWith(r'\n') || fin.endsWith(r'\t')) continue;

      if (_lettre.hasMatch(fin[fin.length - 1]) &&
          _lettre.hasMatch(debut[0])) {
        final queue = fin.length > 30 ? fin.substring(fin.length - 30) : fin;
        final tete = debut.length > 30 ? debut.substring(0, 30) : debut;
        fautes.add('${i + 1}  …$queue[]$tete…');
      }
    }
  }
  return fautes;
}

void main() {
  final fichiers = Directory('lib')
      .listSync(recursive: true)
      .whereType<File>()
      .where((f) => f.path.endsWith('.dart') && !f.path.endsWith('.g.dart'))
      .toList();

  test('les sources ont bien été lues', () {
    // Sans ce compte, un chemin faux rendrait zéro fichier et l'épreuve
    // passerait en ne vérifiant rien — la façon la plus discrète dont un
    // garde-fou cesse de garder.
    expect(fichiers.length, greaterThan(150));
  });

  test('aucune jointure ne colle deux mots', () {
    final fautes = <String>[];

    for (final f in fichiers) {
      for (final faute in _jointures(f.readAsStringSync())) {
        fautes.add('${f.path.replaceAll(r'\', '/')}:$faute');
      }
    }

    expect(
      fautes,
      isEmpty,
      reason:
          'ces deux littérales se collent sans espace : la phrase rendue '
          'soude deux mots. L\'espace de la jointure se met à la fin de la '
          'première littérale.\n${fautes.join('\n')}',
    );
  });
}
