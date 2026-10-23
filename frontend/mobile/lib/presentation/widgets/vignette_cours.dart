import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'interactions.dart';

/// Ce que la vignette annonce : un extrait, ou le cours entier.
///
/// --- Pourquoi la forme, et pas une étiquette ----------------------------
///
/// C'est la décision du 23/10, et elle vaut d'être expliquée : **la forme
/// suffit, aucune étiquette**.
///
/// Une étiquette « SHORT » posée sur une vignette demande de la lire, de la
/// traduire, et de s'en souvenir. Elle doit tenir dans un coin, donc être
/// petite, donc illisible au soleil. Et dans un produit lu par des gens de
/// tous niveaux de lecture, un mot anglais sur une vignette ne dit rien.
///
/// La forme se voit sans se lire : debout, c'est court et vertical, comme
/// tout ce qui se regarde en tenant son téléphone d'une main. Couché, c'est
/// un cours, et il dure. On l'apprend en une fois, sans qu'on l'explique.
enum FormeVignette {
  /// Debout, 9:16 — un extrait de quinze secondes.
  debout(9 / 16),

  /// Couché, 16:9 — un cours entier.
  couche(16 / 9);

  const FormeVignette(this.rapport);

  /// Largeur sur hauteur.
  final double rapport;
}

/// La vignette d'un cours, dans une rangée.
class VignetteCours extends StatelessWidget {
  const VignetteCours({
    super.key,
    required this.forme,
    required this.titre,
    required this.onTap,
    this.couverture,
    this.duree,
    this.matiere,
  });

  final FormeVignette forme;
  final String titre;
  final VoidCallback onTap;

  /// La couverture, quand le cours en a une.
  final ImageProvider? couverture;

  /// La durée, **sur les vignettes couchées seulement**.
  ///
  /// Ce n'est pas une étiquette de genre : c'est le chiffre qui rend la forme
  /// concrète. Sur une vignette debout elle serait de trop — quinze secondes
  /// est ce que la forme annonce déjà, et l'écrire reviendrait à étiqueter.
  final Duration? duree;

  final String? matiere;

  @override
  Widget build(BuildContext context) {
    final texte = Theme.of(context).textTheme;

    return Semantics(
      button: true,
      // Le lecteur d'écran ne voit pas la forme : lui, il a besoin du mot.
      // C'est le seul endroit où l'étiquette existe, et c'est le bon.
      label: forme == FormeVignette.debout
          ? 'Extrait de $titre'
          : 'Cours : $titre',
      excludeSemantics: true,
      child: Pressable(
        onTap: onTap,
        borderRadius: AppRadius.card,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            ClipRRect(
              borderRadius: AppRadius.card,
              child: AspectRatio(
                aspectRatio: forme.rapport,
                child: _Image(
                  couverture: couverture,
                  forme: forme,
                  duree: forme == FormeVignette.couche ? duree : null,
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              titre,
              // Deux lignes, et pas trois : au-delà, les vignettes d'une
              // rangée n'ont plus la même hauteur et la rangée ondule.
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: texte.bodyMedium?.copyWith(fontWeight: FontWeight.w700),
            ),
            if (matiere case final m?)
              Text(
                m,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: texte.bodySmall,
              ),
          ],
        ),
      ),
    );
  }
}

/// La couverture, ou ce qui la remplace.
class _Image extends StatelessWidget {
  const _Image({required this.couverture, required this.forme, this.duree});

  final ImageProvider? couverture;
  final FormeVignette forme;
  final Duration? duree;

  /// La largeur de décodage, en pixels.
  ///
  /// Une vignette debout fait environ 120 points de large dans une rangée, et
  /// 240 sur un écran à deux pixels par point. On décode donc à 240 : plus
  /// grand ne se verrait pas et coûterait de la mémoire sur des téléphones
  /// qui en ont peu.
  static const int _largeurDecodee = 240;

  @override
  Widget build(BuildContext context) => ColoredBox(
    // La violette sous l'image : c'est ce qu'on voit tant qu'elle n'est pas
    // décodée, et pour toujours quand il n'y en a pas. Un cadre gris avec
    // une icône de fichier se lit comme une erreur.
    color: AppColors.marqueViolette,
    child: Stack(
      fit: StackFit.expand,
      children: [
        if (couverture case final image?)
          Image(
            image: ResizeImage(image, width: _largeurDecodee),
            fit: BoxFit.cover,
            // Une couverture manquante laisse voir la violette : c'est le
            // bon résultat, et il n'y a rien à annoncer.
            errorBuilder: (_, _, _) => const SizedBox.shrink(),
            gaplessPlayback: true,
          ),

        // Le triangle de lecture, au centre : c'est ce qui dit qu'on peut
        // toucher. Sans lui, une vignette violette sans couverture n'a l'air
        // de rien.
        Center(
          child: Icon(
            Icons.play_arrow_rounded,
            color: Colors.white,
            size: forme == FormeVignette.debout ? 34 : 40,
          ),
        ),

        if (duree case final d?)
          Positioned(
            right: AppSpacing.xs,
            bottom: AppSpacing.xs,
            child: _Duree(duree: d),
          ),
      ],
    ),
  );
}

/// La durée, en bas à droite de la vignette couchée.
class _Duree extends StatelessWidget {
  const _Duree({required this.duree});

  final Duration duree;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
    decoration: BoxDecoration(
      // Un aplat sombre, et non la violette : la durée se pose sur une
      // couverture dont on ne connaît pas les couleurs, et l'encre de la
      // marque y tient partout.
      color: AppColors.marqueEncre,
      borderRadius: BorderRadius.circular(AppRadius.sm),
    ),
    child: Text(
      dureeCourte(duree),
      style: const TextStyle(
        fontSize: 11,
        fontWeight: FontWeight.w700,
        color: Colors.white,
      ),
    ),
  );
}

/// Une durée telle qu'elle tient dans un coin de vignette : « 12 min »,
/// « 1 h 05 », « 45 s ».
///
/// Pas `Fmt.clock`, qui rend « 12:30 » : un chiffre à deux points se lit comme
/// une heure de la journée quand il est posé seul sur une image. Ici on écrit
/// l'unité.
String dureeCourte(Duration duree) {
  final secondes = duree.inSeconds;
  if (secondes < 60) return '$secondes s';
  if (secondes < 3600) return '${duree.inMinutes} min';
  final heures = duree.inHours;
  final minutes = duree.inMinutes % 60;
  return '$heures h ${minutes.toString().padLeft(2, '0')}';
}
