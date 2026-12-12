import 'dart:io';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/core/theme/app_colors.dart';

/// Les deux portes du compte se lisent, et on le mesure.
///
/// --- Le défaut qui a fait écrire ce fichier -------------------------------
///
/// « Connexion » portait `AppColors.onHeroSurface` comme fond — du blanc à
/// 14 % — avec un libellé blanc. Le fond réel était donc un empilement : le
/// voile violette à 80 %, les 20 % de photo qui passent à travers, puis ce
/// film blanc. **4,10:1**, sous le plancher WCAG de 4,5.
///
/// Signalé le 24/10 : « le titre est blanc sur un fond qui n'a pas un bon
/// contraste et cache le texte ». C'est la porte d'un usager qui revient.
///
/// --- Pourquoi aucune épreuve ne l'avait vu -------------------------------
///
/// Parce qu'il n'y avait pas d'épreuve. `charte_test.dart` vérifie que les
/// couleurs de la palette valent celles de `tokens.json` — et elles les
/// valaient. `onHeroSurface` est une couleur juste, employée à un endroit où
/// elle ne peut pas l'être : sous du texte.
///
/// Un jeton de couleur correct n'est pas un contraste correct. Le contraste
/// est une propriété de la **paire**, et il ne se vérifie qu'en la composant.
///
/// --- Pourquoi on ne pouvait pas s'en sortir avec le voile ----------------
///
/// En montant son opacité : 80 % → 4,10:1, 90 % → 5,06:1, 100 % → 6,26:1.
/// Même totalement opaque, le libellé n'atteignait pas les 7:1 que la charte
/// vise en plein soleil, parce que le film blanc éclaircit ce qui est juste
/// sous le texte. Le défaut était le fond translucide.
void main() {
  /// La luminance relative de WCAG 2.1.
  double luminance(Color c) {
    double canal(double v) =>
        v <= 0.04045 ? v / 12.92 : math.pow((v + 0.055) / 1.055, 2.4) as double;
    return 0.2126 * canal(c.r) + 0.7152 * canal(c.g) + 0.0722 * canal(c.b);
  }

  double contraste(Color a, Color b) {
    final la = luminance(a);
    final lb = luminance(b);
    final haut = la > lb ? la : lb;
    final bas = la > lb ? lb : la;
    return (haut + 0.05) / (bas + 0.05);
  }

  group('Les deux portes du compte', () {
    /*
     * 7:1 et non 4,5:1. La charte vise 7 pour le texte de corps, et la
     * raison est le pays : un téléphone se consulte dehors, en plein soleil,
     * et le plancher de 4,5 y disparaît. Ces deux boutons sont les seuls
     * mots lisibles de la moitié haute de l'écran.
     */
    const plancher = 7.0;

    test('« Créer mon compte » : libellé violette sur blanc', () {
      final r = contraste(Colors.white, AppColors.marqueViolette);
      expect(
        r,
        greaterThanOrEqualTo(plancher),
        reason: 'mesuré ${r.toStringAsFixed(2)}:1',
      );
    });

    test('« Me connecter » : libellé blanc sur violette opaque', () {
      final r = contraste(AppColors.marqueViolette, Colors.white);
      expect(
        r,
        greaterThanOrEqualTo(plancher),
        reason: 'mesuré ${r.toStringAsFixed(2)}:1',
      );
    });

    test('aucun fond translucide ne porte un libellé', () {
      /*
       * La garde qui aurait attrapé le défaut.
       *
       * `onHeroSurface` (0x24FFFFFF) et `onHeroBorder` (0x57FFFFFF) sont des
       * couleurs légitimes — pour un liseré, une pastille, une surface. Ce
       * qui ne l'est pas, c'est qu'une d'elles serve de `color:` à un
       * conteneur qui porte du texte : le contraste dépend alors de ce qu'il
       * y a derrière, c'est-à-dire d'une photo.
       *
       * On lit donc la source, sans les commentaires — celui juste au-dessus
       * de la correction **nomme** `onHeroSurface` pour expliquer pourquoi
       * elle est partie, et une garde qui lève sur sa propre justification
       * apprend à désactiver les gardes.
       */
      final source = File('lib/presentation/screens/auth/landing_screen.dart')
          .readAsStringSync()
          .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
          .replaceAll(RegExp(r'^[ \t]*//.*$', multiLine: true), '');

      final porte = source.substring(source.indexOf('class _PorteDuCompte'));

      expect(
        porte,
        isNot(
          contains('color: plein ? Colors.white : AppColors.onHeroSurface'),
        ),
        reason:
            'le fond de la porte cerclée est redevenu translucide : son '
            'contraste dépend de la photo derrière le voile, et il retombe '
            'à 4,10:1',
      );
      expect(
        porte,
        contains('AppColors.marqueViolette'),
        reason: 'la porte cerclée a perdu son fond opaque',
      );
    });

    test('et le voile reste un aplat, jamais un dégradé', () {
      // Un des quatre interdits de la charte, et il tient ici une raison
      // pratique : un dégradé garderait le contraste en bas et le perdrait
      // en haut, précisément là où ces deux portes se posent.
      final source = File(
        'lib/presentation/screens/auth/landing_screen.dart',
      ).readAsStringSync();
      expect(source, isNot(contains('LinearGradient')));
      expect(source, isNot(contains('RadialGradient')));
    });
  });
}
