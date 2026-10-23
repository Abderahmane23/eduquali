import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import '../theme/app_theme.dart';

/// Le fond de couvertures floutées de l'écran d'arrivée.
///
/// --- Pourquoi des couvertures, et pas une illustration ------------------
///
/// La porte se ferme : on demande un compte à l'arrivée. Un écran qui demande
/// un compte sans rien montrer demande de s'inscrire pour savoir s'il y a une
/// raison de s'inscrire. Les couvertures derrière la feuille disent qu'il y a
/// un catalogue — **on sait ce qu'on rate**.
///
/// --- Pourquoi floutées, et pourquoi en très basse définition ------------
///
/// Les deux vont ensemble, et c'est tout l'intérêt.
///
/// Une grille de quinze vignettes nettes coûte environ 1,2 Mo à chaque
/// ouverture. En Guinée, les données se paient au mégaoctet : c'est un écran
/// d'accueil qui coûte de l'argent à quelqu'un qui ne s'est pas encore
/// inscrit.
///
/// Le flou cache la compression. Une image décodée à [_largeurDecodee] points
/// de large puis floutée à vingt-quatre de sigma est indiscernable de la même
/// image en pleine résolution floutée pareil — on ne regarde pas des
/// couvertures, on regarde une texture qui dit « il y a des cours ».
///
/// [ResizeImage] décode à cette largeur au lieu de décoder entier puis de
/// réduire : c'est la mémoire qui est épargnée, pas seulement l'affichage.
///
/// --- Pourquoi aucun indicateur de chargement ---------------------------
///
/// Netflix peut faire attendre : on sait ce qu'on vient y chercher. Ici, une
/// animation avant le contenu se lit comme une application qui rame — c'est
/// un faux temps d'attente ajouté à un vrai, sur des téléphones où le vrai
/// est déjà long.
///
/// Le fond est donc l'aplat de la marque, et chaque image se pose dessus
/// quand elle est prête. Rien ne tourne, rien ne clignote, et un écran sans
/// réseau reste un écran violet parfaitement utilisable.
class FondCouvertures extends StatelessWidget {
  const FondCouvertures({super.key, required this.images});

  /// Les couvertures à poser, trois à six.
  ///
  /// Trois est le minimum pour qu'une mosaïque se lise comme plusieurs
  /// choses ; au-delà de six, chaque case devient trop petite pour qu'on y
  /// devine quoi que ce soit, et on paie des octets pour du bruit.
  final List<ImageProvider> images;

  /// La largeur de décodage, en pixels.
  ///
  /// Quatre-vingt-seize : à vingt-quatre de sigma, le flou mange de toute
  /// façon tout détail plus fin. Monter à 512 multiplierait l'empreinte
  /// mémoire par vingt-huit pour un résultat identique à l'œil.
  static const int _largeurDecodee = 96;

  /// Le rayon du flou.
  static const double _sigma = 24;

  /// Combien de couvertures la mosaïque accepte.
  static const int minimum = 3;
  static const int maximum = 6;

  @override
  Widget build(BuildContext context) {
    final retenues = images.take(maximum).toList();

    // L'aplat d'abord, et toujours : c'est lui qu'on voit tant qu'aucune
    // image n'est décodée, et c'est lui qu'on voit pour toujours quand il
    // n'y en a aucune. Un écran violet est un écran, pas une panne.
    return ColoredBox(
      color: AppColors.marqueViolette,
      child: retenues.length < minimum
          ? null
          : ImageFiltered(
              imageFilter: ui.ImageFilter.blur(
                sigmaX: _sigma,
                sigmaY: _sigma,
                // Sans cela, les bords de la mosaïque se dégradent vers le
                // transparent et laissent une bande claire sur le pourtour
                // de l'écran.
                tileMode: TileMode.decal,
              ),
              child: GridView.count(
                // Une mosaïque, pas une liste : elle ne défile pas, elle ne
                // se touche pas. `NeverScrollable` et non `IgnorePointer`
                // seul — une grille qui défile sous une feuille qu'on tire
                // vole le geste.
                physics: const NeverScrollableScrollPhysics(),
                crossAxisCount: 2,
                childAspectRatio: 2 / 3,
                children: [
                  for (final image in retenues)
                    Image(
                      image: ResizeImage(image, width: _largeurDecodee),
                      fit: BoxFit.cover,
                      // Pas d'`errorBuilder` qui dessine quelque chose : une
                      // couverture manquante laisse voir l'aplat, et c'est
                      // exactement ce qu'il faut. Une icône de fichier cassé
                      // floutée serait une tache grise inexplicable.
                      errorBuilder: (_, _, _) => const SizedBox.shrink(),
                      // Ni `frameBuilder` qui fait apparaître en fondu :
                      // six fondus décalés sur un téléphone lent se lisent
                      // comme un écran qui clignote.
                      gaplessPlayback: true,
                    ),
                ],
              ),
            ),
    );
  }
}

/// Les couvertures d'un catalogue, telles qu'on peut les afficher.
///
/// Rend une liste vide quand aucun chemin n'est utilisable — et
/// [FondCouvertures] montre alors l'aplat, sans rien signaler. Une arrivée
/// qui annoncerait « couvertures indisponibles » serait pire que violette.
List<ImageProvider> couverturesAffichables(Iterable<String?> chemins) {
  final images = <ImageProvider>[];
  for (final chemin in chemins) {
    if (chemin == null || chemin.trim().isEmpty) continue;
    final propre = chemin.trim();

    if (propre.startsWith('http')) {
      // Une couverture distante est téléchargée : c'est le seul cas qui
      // coûte des données, et c'est pour lui que la largeur de décodage
      // existe.
      images.add(NetworkImage(propre));
    } else if (propre.startsWith('assets/')) {
      images.add(AssetImage(propre));
    } else if (File(propre).existsSync()) {
      // Un fichier absent ne se demande pas : le cours a pu être
      // téléchargé puis le fichier supprimé du téléphone, et `FileImage`
      // lèverait à chaque reconstruction.
      images.add(FileImage(File(propre)));
    }
    if (images.length >= FondCouvertures.maximum) break;
  }
  return images;
}
