import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'flutter_test_config.dart' show policesDuProjet;

/// Les polices que les épreuves de rendu chargent.
///
/// --- Pourquoi cette épreuve existe ---------------------------------------
///
/// `flutter_test_config.dart` charge les vraies polices avant chaque épreuve,
/// pour que les mesures de texte soient celles du téléphone et non celles de
/// la police d'épreuve du moteur, dont chaque glyphe est un carré d'un
/// cadratin — presque le double de large.
///
/// Son chargement est **silencieux en cas d'échec**, et c'est volontaire : un
/// fichier absent ne doit pas empêcher les six cents épreuves qui ne
/// dessinent rien de tourner. Mais la conséquence est qu'un fichier renommé
/// remettrait toutes les épreuves de rendu sur la police carrée, sans que
/// rien ne le dise — et chaque mesure de largeur redeviendrait fausse de
/// près du double.
///
/// C'est exactement la forme de panne que ce dépôt produit : un défaut qui
/// ressemble à un état normal. D'où cette épreuve, qui est la seule à relier
/// la liste au `pubspec`.
void main() {
  final pubspec = File('pubspec.yaml').readAsStringSync();

  test('chaque fichier de la liste existe', () {
    for (final (famille, fichiers) in policesDuProjet) {
      for (final fichier in fichiers) {
        expect(
          File('assets/fonts/$fichier').existsSync(),
          isTrue,
          reason:
              '$famille : $fichier est introuvable, donc les épreuves de '
              'rendu mesurent du texte à la police carrée',
        );
      }
    }
  });

  test('la liste couvre tout ce que pubspec.yaml déclare', () {
    /*
     * Dans ce sens : une police ajoutée au produit et oubliée ici ferait que
     * les écrans qui l'emploient se mesurent faux, et eux seuls — le pire
     * cas, parce que les autres épreuves continuent de passer.
     */
    final declares = [
      for (final m in RegExp(
        r'- asset: assets/fonts/([\w.-]+)',
      ).allMatches(pubspec))
        m.group(1)!,
    ];
    expect(
      declares,
      isNotEmpty,
      reason: 'aucune police déclarée : motif changé',
    );

    final charges = {for (final (_, fichiers) in policesDuProjet) ...fichiers};
    expect(
      declares.where((f) => !charges.contains(f)),
      isEmpty,
      reason:
          'ces polices sont dans l’APK et pas dans les épreuves : les écrans '
          'qui les emploient se mesurent à la police carrée',
    );
  });

  test('et rien de plus', () {
    // Dans l'autre sens : un fichier charge qui n'est plus dans le produit
    // ferait mesurer les epreuves avec une police que l'usager n'a pas.
    final declares = {
      for (final m in RegExp(
        r'- asset: assets/fonts/([\w.-]+)',
      ).allMatches(pubspec))
        m.group(1)!,
    };
    for (final (famille, fichiers) in policesDuProjet) {
      for (final fichier in fichiers) {
        expect(
          declares,
          contains(fichier),
          reason: '$famille : $fichier n’est plus declare dans pubspec.yaml',
        );
      }
    }
  });

  test('les familles portent les noms du pubspec', () {
    // `FontLoader` prend le nom de famille, pas le fichier : « Playwrite FR
    // Moderne » ecrit « PlaywriteFRModerne » chargerait sans erreur et ne
    // s'appliquerait a rien.
    final familles = [
      for (final m in RegExp(r'- family: (.+)').allMatches(pubspec))
        m.group(1)!.trim(),
    ];
    for (final (famille, _) in policesDuProjet) {
      expect(familles, contains(famille));
    }
  });
}
