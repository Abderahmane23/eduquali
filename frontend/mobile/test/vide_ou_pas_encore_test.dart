// « Vide » et « pas encore chargé » ne se disent pas pareil.
//
// =========================================================================
// Le défaut (30/10)
// =========================================================================
//
// Une section d'accueil s'écrivait ainsi :
//
//     final cours = ref.watch(mesCoursProvider).valueOrNull ?? const [];
//     if (cours.isEmpty) return KitEmpty(message: 'Aucun cours…');
//
// `valueOrNull` vaut `null` **tant que la réponse n'est pas arrivée**. Le
// `?? const []` la transforme en liste vide, et l'écran affiche l'état vide
// — à quelqu'un qui a cinq cours.
//
// Une fraction de seconde en Wi-Fi. Plusieurs secondes sur une connexion
// guinéenne. **Indéfiniment** quand la lecture échoue, parce qu'une erreur
// prend aussi le chemin du `??`.
//
// Et c'est la forme de panne que ce dépôt traque : l'échec ressemble à un
// état normal. « Aucun cours pour le moment » est une phrase crédible, et
// personne ne la signale.
//
// Demandé le 30/10 : « l'application ne doit jamais montrer de donnée
// indisponible ; privilégier ce qui marche hors ligne et charger
// progressivement ».
//
// --- Ce que ce test interdit, et ce qu'il laisse passer ------------------
//
// Il refuse la **combinaison** : `valueOrNull ?? const []` dans le même
// `build` qu'un `KitEmpty`. C'est elle qui ment.
//
// `valueOrNull ?? const []` seul reste permis : une liste vide qui ne
// produit **rien** à l'écran ne raconte rien de faux. C'est le cas des
// sections qui disparaissent (`if (x.isEmpty) return SizedBox.shrink()`),
// et elles sont nombreuses.
//
// Pour les autres, `SectionChargee` existe : elle rend `SizedBox.shrink()`
// tant que la réponse n'est pas là, l'état vide une fois qu'on en est sûr.
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Le corps de chaque méthode `build` du fichier, avec sa ligne de départ.
///
/// On découpe par `build` plutôt que de lire le fichier entier : un écran
/// peut tout à fait contenir un `KitEmpty` dans un widget et un
/// `valueOrNull ?? const []` inoffensif dans un autre. Les juger ensemble
/// accuserait à tort.
List<(int, String)> _builds(String src) {
  final out = <(int, String)>[];
  for (final m in RegExp(r'Widget build\(').allMatches(src)) {
    final ouvre = src.indexOf('{', m.end);
    if (ouvre < 0) continue;
    var i = ouvre;
    var n = 0;
    while (i < src.length) {
      if (src[i] == '{') n++;
      if (src[i] == '}') {
        n--;
        if (n == 0) break;
      }
      i++;
    }
    final ligne = '\n'.allMatches(src.substring(0, m.start)).length + 1;
    out.add((ligne, src.substring(ouvre, i.clamp(ouvre, src.length))));
  }
  return out;
}

void main() {
  final fichiers = <String, String>{};
  for (final f in Directory('lib/presentation').listSync(recursive: true)) {
    if (f is File && f.path.endsWith('.dart')) {
      fichiers[f.path.replaceAll(r'\', '/')] = f.readAsStringSync();
    }
  }

  test('aucun état vide ne s’affiche pendant un chargement', () {
    final fautes = <String>[];
    var lus = 0;

    for (final e in fichiers.entries) {
      // Le composant qui porte la solution cite forcément les deux dans sa
      // documentation.
      if (e.key.endsWith('widgets/kit.dart')) continue;

      for (final (ligne, corps) in _builds(e.value)) {
        lus++;
        // Les commentaires citent le motif pour l'expliquer : on les retire
        // avant de juger, sinon une explication vaut condamnation.
        final code = corps
            .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), ' ')
            .replaceAll(RegExp(r'//[^\n]*'), ' ');

        if (!code.contains('KitEmpty')) continue;

        // La variable tiree du `??`, et non la simple presence du motif :
        // un ecran peut tenir une liste de filtres dans cette forme et un
        // etat vide qui n'a rien a voir avec elle. Ce qui ment, c'est
        // qu'une MEME variable commande les deux.
        for (final m in RegExp(
          r'final (\w+) =[^;]*valueOrNull \?\? const \[',
        ).allMatches(code)) {
          final nom = m.group(1)!;
          if (code.contains('$nom.isEmpty')) {
            fautes.add('${e.key}:$ligne  (« $nom »)');
          }
        }
      }
    }

    // Le compte protège le test : s'il ne lit plus de `build`, il ne juge
    // plus rien et passe.
    expect(lus, greaterThan(150), reason: 'les écrans n’ont pas été lus');

    expect(
      fautes,
      isEmpty,
      reason:
          'ces écrans affichent un état vide pendant le chargement, donc ils '
          'annoncent « rien » à quelqu’un qui a quelque chose. Utiliser '
          '`SectionChargee` :\n${fautes.join('\n')}',
    );
  });

  test('le garde-fou voit la combinaison fautive', () {
    // Une règle qu'on n'a pas vue refuser ne protège de rien.
    const fautif = '''
      Widget build(BuildContext context, WidgetRef ref) {
        final cours = ref.watch(p).valueOrNull ?? const [];
        if (cours.isEmpty) return KitEmpty(message: 'rien');
        return Text('ok');
      }
    ''';
    final corps = _builds(fautif).single.$2;
    expect(corps.contains('KitEmpty'), isTrue);
    expect(corps.contains('valueOrNull ?? const ['), isTrue);

    // Et la forme sans état vide reste permise : elle ne dit rien de faux.
    const permis = '''
      Widget build(BuildContext context, WidgetRef ref) {
        final cours = ref.watch(p).valueOrNull ?? const [];
        if (cours.isEmpty) return const SizedBox.shrink();
        return Text('ok');
      }
    ''';
    expect(_builds(permis).single.$2.contains('KitEmpty'), isFalse);
  });
}
