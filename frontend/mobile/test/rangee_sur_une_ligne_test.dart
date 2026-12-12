// Une action rapide tient sur une ligne, sur un téléphone de 360 points.
//
// =========================================================================
// Pourquoi (30/10)
// =========================================================================
//
// Les actions rapides sont passées des cartes à deux colonnes aux rangées
// pleine largeur. La place a doublé, donc les libellés se sont allongés —
// c'était le but : « Cours à domicile » redevient « Proposer des cours à
// domicile ».
//
// Sauf que la place n'est pas infinie. Rendu à 360 points — le téléphone
// d'entrée de gamme, pas celui du bureau — il reste environ 230 points de
// texte une fois retirées la gouttière, la tuile d'icône et le chevron.
// Trois rangées du profil professeur passaient à deux lignes, et la rangée
// montait de 70 points à 97.
//
// Ce n'est pas une panne : c'est une page dont le rythme se casse trois fois
// sur neuf, et personne ne le voit en lisant le code. Il a fallu rendre
// l'écran en image (`test/apercu/apercu.dart`) pour le constater.
//
// Ce test lit les libellés **dans la source**, les pose dans une vraie
// `ActionRow` à 360 points, et mesure. Un libellé rallongé d'un mot échoue
// ici, et non sur le téléphone de quelqu'un.
//
// --- Deux pièges rencontrés en l'écrivant --------------------------------
//
// **Le thème.** Un `MaterialApp` sans `theme: AppTheme.light` ne trouve pas
// Lexend et retombe sur la police d'épreuve, dont chaque glyphe est un carré
// d'un cadratin. « Mes notes » y mesurait 137 points de large au lieu de 60,
// et les 28 rangées de l'application paraissaient toutes fautives.
//
// **La référence.** Elle avait d'abord été posée à 68 « de tête » — 60 de
// rangée plus 8 d'écart. La vraie vaut 70 : la hauteur de ligne de Lexend
// dépasse la tuile d'icône de deux points. Un garde-fou qui accuse tout le
// monde ne se lit plus, donc la référence **se mesure** au lieu de
// s'écrire.
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/presentation/theme/app_theme.dart';
import 'package:veriprof/presentation/widgets/kit.dart';

/// La fin de l'appel ouvert à [debut], parenthèses comptées.
int _finDeLappel(String s, int debut) {
  var i = s.indexOf('(', debut);
  var n = 0;
  while (i < s.length) {
    if (s.startsWith('//', i)) {
      i = s.indexOf('\n', i);
      if (i < 0) break;
      continue;
    }
    if (s.startsWith('/*', i)) {
      i = s.indexOf('*/', i) + 2;
      continue;
    }
    final c = s[i];
    if (c == "'" || c == '"') {
      final g = c;
      i++;
      while (i < s.length && s[i] != g) {
        if (s[i] == r'\') i++;
        i++;
      }
    } else if (c == '(') {
      n++;
    } else if (c == ')') {
      n--;
      if (n == 0) return i + 1;
    }
    i++;
  }
  throw StateError('appel non fermé');
}

/// Les littéraux qui suivent `$champ:` dans [appel].
///
/// Une branche de ternaire compte comme un libellé : les deux s'affichent,
/// donc les deux doivent tenir.
List<String> _valeurs(String appel, String champ) {
  final debut = appel.indexOf('$champ:');
  if (debut < 0) return const [];
  var fin = appel.length;
  for (final autre in ['icon:', 'title:', 'subtitle:', 'tone:', 'onTap:']) {
    if (autre == '$champ:') continue;
    final i = appel.indexOf(autre, debut + champ.length + 1);
    if (i > 0 && i < fin) fin = i;
  }
  // Pas d'interpolation : une valeur calculée ne se mesure pas ici.
  return RegExp(
    r"'([^'$\\]{3,})'",
  ).allMatches(appel.substring(debut, fin)).map((m) => m.group(1)!).toList();
}

void main() {
  final appels = <(String, List<String>, List<String>)>[];
  for (final f in Directory('lib/presentation').listSync(recursive: true)) {
    if (f is! File || !f.path.endsWith('.dart')) continue;
    final src = f.readAsStringSync();
    var i = src.indexOf('ActionRow(');
    while (i >= 0) {
      // Ni la déclaration de la classe, ni son constructeur.
      final avant = src.substring((i - 10).clamp(0, i), i);
      if (!avant.contains('class ') && !avant.contains('const ')) {
        final appel = src.substring(i, _finDeLappel(src, i));
        final titres = _valeurs(appel, 'title');
        if (titres.isNotEmpty) {
          appels.add((
            f.path.replaceAll(r'\', '/').split('/').last,
            titres,
            _valeurs(appel, 'subtitle'),
          ));
        }
      }
      i = src.indexOf('ActionRow(', i + 1);
    }
  }

  testWidgets('aucune action rapide ne passe à deux lignes à 360 points', (
    tester,
  ) async {
    // Le compte protège le test : sans appel trouvé, il ne mesure rien.
    expect(
      appels.length,
      greaterThan(20),
      reason: 'les appels à ActionRow n’ont pas été lus',
    );

    tester.view.physicalSize = const Size(360, 3000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    /// La hauteur d'une rangée portant [titre] et [st], à 360 points.
    Future<double> hauteur(String titre, String? st) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: Scaffold(
            backgroundColor: AppColors.papier,
            body: Padding(
              padding: const EdgeInsets.all(AppSpacing.screenH),
              child: ActionRow(
                icon: Icons.circle_outlined,
                title: titre,
                subtitle: st,
                onTap: () {},
              ),
            ),
          ),
        ),
      );
      await tester.pump();
      return tester.getSize(find.byType(ActionRow)).height;
    }

    // --- D'abord : est-ce bien Lexend qui dessine ? ------------------
    //
    // Si `flutter_test_config.dart` n'a pas charge les polices, le
    // moteur retombe sur la police d'epreuve, dont chaque glyphe est un
    // carre d'un cadratin. Les 28 rangees paraissent alors fautives, et
    // le rapport d'echec ne dit pas pourquoi — c'est l'erreur qui a ete
    // faite en ecrivant ce test.
    //
    // « Mes notes » mesure environ 60 points en Lexend 15, et 137 en
    // police d'epreuve. Le seuil de 100 separe les deux sans ambiguite.
    await hauteur('Mes notes', null);
    expect(
      tester.getSize(find.text('Mes notes')).width,
      lessThan(100),
      reason:
          'les polices du projet ne sont pas chargees : ce test mesure '
          'la police d’epreuve, et tout ce qu’il dira sera faux. Voir '
          'test/flutter_test_config.dart.',
    );

    // Les deux références se mesurent : elles dépendent de la hauteur de
    // ligne de Lexend, de la tuile d'icône et des marges.
    final uneLigne = await hauteur('A', null);
    final deuxLignes = await hauteur('A', 'B');
    expect(deuxLignes, greaterThan(uneLigne));

    final trop = <String>[];
    for (final (fichier, titres, sous) in appels) {
      for (final titre in titres) {
        for (final st in <String?>[if (sous.isEmpty) null, ...sous]) {
          final h = await hauteur(titre, st);
          final plafond = st == null ? uneLigne : deuxLignes;
          if (h > plafond) {
            trop.add(
              '$fichier — « $titre »'
              '${st == null ? '' : ' / « $st »'} : '
              '$h points au lieu de $plafond',
            );
          }
        }
      }
    }

    expect(
      trop,
      isEmpty,
      reason:
          'ces libellés passent à deux lignes sur un téléphone de 360 '
          'points, et cassent le rythme de la liste. Les raccourcir :\n'
          '${trop.join('\n')}',
    );
  });

  testWidgets('le garde-fou voit un libellé trop long', (tester) async {
    // Une règle qu'on n'a pas vue refuser ne protège de rien.
    tester.view.physicalSize = const Size(360, 3000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    Future<double> h(String titre) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: Scaffold(
            body: Padding(
              padding: const EdgeInsets.all(AppSpacing.screenH),
              child: ActionRow(
                icon: Icons.circle_outlined,
                title: titre,
                onTap: () {},
              ),
            ),
          ),
        ),
      );
      await tester.pump();
      return tester.getSize(find.byType(ActionRow)).height;
    }

    // Le libellé raccourci le 30/10 : il passait à deux lignes, et c'est ce
    // que le test doit voir.
    expect(
      await h('Facturation et moyens de paiement'),
      greaterThan(await h('A')),
    );
  });
}
