import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';

import '../../core/theme/app_colors.dart';
import '../../domain/usecases/reprise_lecture.dart';

/// La barre de lecture d'une vidéo, et les repères posés dessus.
///
/// A8 de la liste du 07/12 : « lecteur : reprise, vitesse, sous-titres,
/// chapitres, points de contrôle ». La reprise et la vitesse vivent dans
/// `reprise_lecture.dart` ; **les repères se voient ici**.
///
/// --- Pourquoi les repères sont sur la barre, et pas seulement dessous ----
///
/// La rediffusion montrait déjà ses modules, en boutons sous la vidéo :
/// « Module 2 », « Module 3 ». C'est ce qui permet d'y **aller**, et ça
/// reste. Mais ça ne dit pas *où l'on en est par rapport à eux* : un élève
/// qui regarde ne sait pas s'il approche du module suivant, ni combien il a
/// déjà passé de points de contrôle.
///
/// Un repère sur la barre répond à cette question sans qu'on la pose, et
/// c'est tout ce qu'il fait.
///
/// --- Pourquoi on ne peut pas appuyer dessus -----------------------------
///
/// Un trait de 2 px sur une barre de 4 px n'est pas une cible. Le rendre
/// tapable demanderait une zone de 44 px — qui recouvrirait la barre
/// elle-même et volerait le glissement, c'est-à-dire le geste principal.
///
/// Les boutons « Reprendre à » restent donc le chemin pour sauter, et ils
/// portent le même texte. Le repère **montre** ; le bouton **emmène**.
///
/// --- La couleur ne porte rien toute seule -------------------------------
///
/// Un point de contrôle répondu et un point de contrôle manqué se
/// distinguent par un disque **plein ou creux**, pas par deux teintes. Et
/// chaque repère porte son libellé en toutes lettres dans la couche
/// d'accessibilité : « Module 2, à 15 minutes, répondu ».
class BarreDeLecture extends StatelessWidget {
  const BarreDeLecture({
    super.key,
    required this.controller,
    this.reperes = const [],
    this.couleurs = const VideoProgressColors(
      playedColor: AppColors.surligneur,
      bufferedColor: Colors.white24,
      backgroundColor: Colors.white12,
    ),
  });

  final VideoPlayerController controller;

  /// Les chapitres et les points de contrôle de cette vidéo.
  ///
  /// Vide par défaut : un cours vidéo déposé par un professeur n'a pas
  /// encore de découpage, et une barre sans repère est la bonne barre pour
  /// lui — pas une barre avec un repère inventé à 0.
  final List<Repere> reperes;

  final VideoProgressColors couleurs;

  /// La hauteur de la zone : la barre en bas, les disques au-dessus.
  static const double hauteur = 16;

  /// La hauteur de la barre elle-même, celle que `VideoProgressIndicator`
  /// prend quand on ne la contraint pas.
  static const double _barre = 4;

  static const double _disque = 7;

  @override
  Widget build(BuildContext context) => SizedBox(
    height: hauteur,
    child: ValueListenableBuilder<VideoPlayerValue>(
      valueListenable: controller,
      builder: (context, valeur, _) => LayoutBuilder(
        builder: (context, contraintes) {
          final largeur = contraintes.maxWidth;
          final posables = <(Repere, double)>[];
          for (final repere in reperes) {
            final part = partDuRepere(repere, valeur.duration);
            // `null` quand la durée est inconnue : tous les repères
            // s'empileraient à gauche, et la barre deviendrait illisible.
            if (part != null) posables.add((repere, part));
          }

          return Stack(
            clipBehavior: Clip.none,
            children: [
              Positioned(
                left: 0,
                right: 0,
                bottom: 0,
                child: VideoProgressIndicator(
                  controller,
                  allowScrubbing: true,
                  colors: couleurs,
                ),
              ),

              for (final (repere, part) in posables)
                Positioned(
                  // Le trait est centré sur sa position : posé par son bord
                  // gauche, un repère à 100 % sortirait de la barre.
                  left: (part * largeur - 1).clamp(0.0, largeur - 2),
                  bottom: 0,
                  child: _Trait(repere: repere),
                ),

              // Le disque est réservé aux points de contrôle. Un chapitre
              // n'a rien à quoi répondre, et lui en dessiner un ferait lire
              // « quatre questions manquées » sur une rediffusion qui n'en
              // pose aucune.
              for (final (repere, part) in posables)
                if (!repere.estUnChapitre)
                  Positioned(
                    left: (part * largeur - _disque / 2).clamp(
                      0.0,
                      largeur - _disque,
                    ),
                    bottom: _barre + 2,
                    child: _Disque(repondu: repere.repondu!),
                  ),
            ],
          );
        },
      ),
    ),
  );
}

class _Trait extends StatelessWidget {
  const _Trait({required this.repere});

  final Repere repere;

  @override
  Widget build(BuildContext context) => Semantics(
    label: _dire(repere),
    child: Container(
      width: 2,
      height: BarreDeLecture._barre,
      color: AppColors.papier,
    ),
  );
}

class _Disque extends StatelessWidget {
  const _Disque({required this.repondu});

  /// Plein quand c'est fait, creux quand ça reste à faire. **Pas deux
  /// couleurs** : un élève qui distingue mal les teintes lit quand même la
  /// différence entre un disque rempli et un cercle vide.
  final bool repondu;

  @override
  Widget build(BuildContext context) => Container(
    width: BarreDeLecture._disque,
    height: BarreDeLecture._disque,
    decoration: BoxDecoration(
      shape: BoxShape.circle,
      color: repondu ? AppColors.papier : Colors.transparent,
      border: Border.all(color: AppColors.papier, width: 1.5),
    ),
  );
}

/// Le repère, dit comme on le dirait à voix haute.
///
/// « Module 2, à 15 minutes, répondu. » Jamais « repère 2/4 » : un numéro de
/// repère n'existe que dans le code.
String _dire(Repere repere) {
  final minutes = repere.a.inMinutes;
  final quand = minutes < 1
      ? 'au début'
      : 'à $minutes ${minutes == 1 ? 'minute' : 'minutes'}';
  return switch (repere.repondu) {
    null => '${repere.label}, $quand',
    true => '${repere.label}, $quand, répondu',
    false => '${repere.label}, $quand, pas de réponse',
  };
}
