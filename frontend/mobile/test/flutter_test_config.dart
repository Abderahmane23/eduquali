import 'dart:async';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

/// Charge les vraies polices avant toute épreuve de rendu.
///
/// --- Pourquoi ce fichier existe -------------------------------------------
///
/// Sans lui, `flutter test` dessine chaque caractère avec la police d'épreuve
/// du moteur, dont chaque glyphe est un **carré d'un cadratin**. « Connexion »
/// en 14 points y mesure 128 points de large ; avec Lexend, 68. Soit presque
/// le double, pour tous les textes, dans toutes les épreuves.
///
/// Les conséquences vont dans les deux sens, et les deux sont mauvaises :
///
///   * une disposition parfaitement correcte échoue — l'en-tête de l'écran
///     d'arrivée débordait de 117 points dans l'épreuve et de zéro sur le
///     téléphone ;
///   * et une mesure qui passe de justesse ne prouve rien, parce que la
///     marge qu'elle constate n'est pas celle que l'usager aura.
///
/// Ce dépôt a appris plusieurs fois que ses défauts se voient en **regardant
/// le rendu**. Encore faut-il que le rendu soit celui de l'application.
///
/// --- Ce qui est chargé ----------------------------------------------------
///
/// Les familles de `pubspec.yaml`, lues depuis `assets/fonts/`. Une police
/// absente n'arrête rien : l'épreuve retombe sur la police d'épreuve, comme
/// avant ce fichier, et ses mesures de texte redeviennent fausses sans
/// qu'elle le dise. C'est pourquoi la liste est vérifiée par
/// `polices_test.dart`, qui la compare à `pubspec.yaml`.
Future<void> testExecutable(FutureOr<void> Function() testMain) async {
  TestWidgetsFlutterBinding.ensureInitialized();

  for (final (famille, fichiers) in policesDuProjet) {
    final chargeur = FontLoader(famille);
    var trouvee = false;
    for (final fichier in fichiers) {
      final chemin = File('assets/fonts/$fichier');
      if (!chemin.existsSync()) continue;
      trouvee = true;
      chargeur.addFont(
        chemin.readAsBytes().then((octets) => ByteData.view(octets.buffer)),
      );
    }
    if (trouvee) await chargeur.load();
  }

  await testMain();
}

/// Les familles du projet et leurs fichiers, dans l'ordre de `pubspec.yaml`.
///
/// Écrite ici plutôt que déduite du `pubspec` : ce fichier tourne avant
/// chaque épreuve, et y analyser du YAML à chaque fois coûterait plus que les
/// trois familles ne valent. `polices_test.dart` fait la comparaison une
/// fois.
const policesDuProjet = <(String, List<String>)>[
  ('Gabarito', [
    'Gabarito-600.ttf',
    'Gabarito-700.ttf',
    'Gabarito-800.ttf',
  ]),
  ('Lexend', ['Lexend-400.ttf', 'Lexend-500.ttf', 'Lexend-600.ttf']),
  ('Playwrite FR Moderne', ['PlaywriteFRModerne-400.ttf']),
];
