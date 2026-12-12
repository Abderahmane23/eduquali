// Indisponible, et pas « bientôt disponible ».
//
// =========================================================================
// Pourquoi (30/10)
// =========================================================================
//
// « À l'intérieur de l'application vous expliquez trop quand quelque chose
// est indisponible ; dites juste indisponible. »
//
// « Bientôt » est une promesse de date, et aucune date n'est tenue par la
// phrase qui la porte. Un élève qui lit « Bientôt disponible » sur un
// chapitre revient le lendemain, puis la semaine suivante ; il a lu une
// promesse et reçu un état. L'état présent est le seul fait qu'on
// connaisse, et il se dit en un mot.
//
// Ce que ce test a trouvé le jour où il a été écrit : six endroits, dont un
// chapitre de cours vidéo, un type de quiz, et le déplacement d'une séance.
//
// --- Ce qui reste permis -------------------------------------------------
//
// « Bientôt » parlant d'une personne ou d'un créneau n'est pas une promesse
// de la plateforme : « Ce professeur vous répondra bientôt », « aucun
// créneau ouvert — revenez bientôt ». Le test ne refuse donc que le mot
// collé à « disponible », qui est la forme qui annonce une fonctionnalité.
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Les chaînes du fichier, commentaires exclus, adjacentes recollées.
///
/// Recollées parce qu'une phrase coupée sur deux lignes de code reste une
/// phrase : `'Le changement demande l’accord. '` suivi de
/// `'Bientôt disponible.'` est la forme exacte qui a été corrigée, et un
/// test qui lit les chaînes une à une ne la voit pas.
List<String> _chaines(String src) {
  const echap = r'\';
  final out = <String>[];
  var i = 0;
  final buf = StringBuffer();
  while (i < src.length) {
    if (src.startsWith('//', i)) {
      final j = src.indexOf('\n', i);
      i = j < 0 ? src.length : j;
      continue;
    }
    if (src.startsWith('/*', i)) {
      i = src.indexOf('*/', i) + 2;
      continue;
    }
    final c = src[i];
    if (c == "'" || c == '"') {
      if (src.startsWith(c * 3, i)) {
        i = src.indexOf(c * 3, i + 3) + 3;
        continue;
      }
      var j = i + 1;
      final morceau = StringBuffer();
      while (j < src.length && src[j] != c) {
        if (src[j] == echap) {
          j += 2;
          continue;
        }
        morceau.write(src[j]);
        j++;
      }
      buf.write(morceau);
      // Deux chaînes adjacentes ne sont séparées que par des blancs.
      var k = j + 1;
      while (k < src.length && (src[k] == ' ' || src[k] == '\n')) {
        k++;
      }
      if (k >= src.length || (src[k] != "'" && src[k] != '"')) {
        out.add(buf.toString());
        buf.clear();
      }
      i = j + 1;
      continue;
    }
    i++;
  }
  return out;
}

void main() {
  final sources = <String, String>{};
  for (final f in Directory('lib/presentation').listSync(recursive: true)) {
    if (f is File && f.path.endsWith('.dart')) {
      sources[f.path.replaceAll(r'\', '/')] = f.readAsStringSync();
    }
  }

  test('aucun écran ne promet une date', () {
    final fautes = <String>[];
    var lues = 0;
    for (final e in sources.entries) {
      for (final s in _chaines(e.value)) {
        lues++;
        final bas = s.toLowerCase();
        // « bientôt » collé à « disponible » : la forme qui annonce une
        // fonctionnalité au lieu de dire son état.
        if (bas.contains('bientôt disponible') ||
            bas.contains('bientôt dispo') ||
            bas.contains('prochainement disponible') ||
            bas.contains('arrive bientôt')) {
          fautes.add('${e.key} — « $s »');
        }
        // Et le mot seul en guise d'état, sur une pastille ou une puce.
        if (bas.trim() == 'bientôt' || bas.trim() == 'bientôt.') {
          fautes.add('${e.key} — « $s » (un état se dit « Indisponible »)');
        }
      }
    }

    // Le compte protège le test : s'il ne lit plus de chaîne, il passe sans
    // rien vérifier.
    expect(lues, greaterThan(2000), reason: 'les chaînes n’ont pas été lues');

    expect(
      fautes,
      isEmpty,
      reason:
          'ces textes promettent une date au lieu de dire l’état présent. '
          'Écrire « Indisponible » :\n${fautes.join('\n')}',
    );
  });

  test('le garde-fou voit la faute, y compris coupée en deux', () {
    // Une règle qu'on n'a pas vue refuser ne protège de rien.
    expect(
      _chaines(
        "Text('Le changement demande l’accord. '\n'Bientôt disponible.')",
      ),
      ['Le changement demande l’accord. Bientôt disponible.'],
    );
    // Et ce qui reste permis reste permis.
    expect(
      _chaines(
        "Text('Ce professeur vous répondra bientôt')",
      ).single.toLowerCase().contains('bientôt disponible'),
      isFalse,
    );
  });
}
