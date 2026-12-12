import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'interactions.dart';
import '../../domain/usecases/reprise_lecture.dart';

/// La colonne de boutons posée à droite de la vidéo.
///
/// --- Pourquoi à droite, dans l'image ------------------------------------
///
/// C'est la maquette, et c'est aussi la seule place qui marche : le pouce
/// d'une main droite y arrive sans lâcher le téléphone, et la vidéo garde
/// toute sa hauteur. Posés sous la vidéo, ces boutons descendraient hors
/// de l'écran dès qu'un sommaire s'ouvre.
///
/// --- Le nombre sous l'icône, et jamais à la place ------------------------
///
/// La charte l'impose pour le motif ; la raison vaut ici : « 1,2 k » se lit,
/// une icône seule ne dit pas si personne n'a aimé ou si le compteur est
/// cassé. Un zéro s'affiche donc, il ne se cache pas.
///
/// --- Pourquoi le son est dans cette colonne ------------------------------
///
/// Parce que le fil démarre muet. Une vidéo qui se lance avec le son dans un
/// taxi, c'est l'application qu'on referme — mais si rien ne dit qu'elle est
/// muette, c'est une application qu'on croit cassée. Le bouton porte donc
/// l'état, dans l'image, au même endroit que les trois autres gestes.
class ColonneLaterale extends StatelessWidget {
  const ColonneLaterale({
    super.key,
    required this.jaime,
    required this.aime,
    required this.questions,
    required this.partages,
    required this.muet,
    this.sousTitres = false,
    this.onSousTitres,
    required this.onJaime,
    required this.onQuestions,
    required this.onPartager,
    required this.onSon,
    this.vitesse = 1.0,
    this.onVitesse,
  });

  final int jaime;

  /// Vrai si la personne qui regarde a déjà aimé ce cours.
  final bool aime;

  final int questions;
  final int partages;

  /// Vrai quand le son est coupé.
  final bool muet;

  final VoidCallback onJaime;
  final VoidCallback onQuestions;
  final VoidCallback onPartager;
  final VoidCallback onSon;

  /// La vitesse de lecture courante (A8).
  final double vitesse;

  /// Les sous-titres sont-ils affichés ?
  final bool sousTitres;

  /// Appelé pour les montrer ou les cacher.
  ///
  /// Nul quand la vidéo n'en a pas, et le bouton disparaît alors. Il ne
  /// devient pas gris : un bouton désactivé promet une action qui arrivera,
  /// et celle-ci n'arrivera pas — rien ne va apparaître sur ce cours.
  final VoidCallback? onSousTitres;

  /// Appelé avec la vitesse choisie.
  ///
  /// Nul sur un écran où la vitesse n’a pas de sens — un direct se
  /// regarde à la vitesse où il a lieu. Le bouton disparaît alors,
  /// plutôt que d’être grisé : un bouton désactivé promet une action
  /// qui arrivera, et celle-ci n’arrivera pas.
  final void Function(double)? onVitesse;

  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    children: [
      _Bouton(
        // Le cœur se remplit : c'est un changement de FORME, et non de
        // couleur seule. Beaucoup de gens confondent deux teintes, et le
        // soleil les lave toutes les deux.
        icon: aime ? Icons.favorite : Icons.favorite_border,
        valeur: jaime,
        // Le libellé dit ce que le geste FERA, pas ce qu'il montre : c'est ce
        // qu'un lecteur d'écran annonce avant le tapotement.
        libelle: aime ? 'Retirer mon j’aime' : 'J’aime',
        onTap: onJaime,
      ),
      _Bouton(
        icon: Icons.chat_bubble_outline,
        valeur: questions,
        libelle: 'Questions',
        onTap: onQuestions,
      ),
      _Bouton(
        icon: Icons.share_outlined,
        valeur: partages,
        libelle: 'Partager',
        onTap: onPartager,
      ),
      // Le son n'a pas de nombre : il a un état. Rien dessous, donc, plutôt
      // qu'un zéro qui ne voudrait rien dire.
      _Bouton(
        icon: muet ? Icons.volume_off : Icons.volume_up,
        libelle: muet ? 'Rétablir le son' : 'Couper le son',
        onTap: onSon,
      ),

      /*
        La vitesse (A8).

        Elle porte son chiffre, et non une icône seule : « 1,5× » dit
        l’état là où un compteur de vitesse demanderait d’ouvrir le menu
        pour savoir. C’est la règle de la charte — un état se dit avec un
        mot, jamais par la seule forme.

        Absente quand `onVitesse` est nul : un direct se regarde à la
        vitesse où il a lieu.
      */
      if (onVitesse != null)
        _Bouton(
          icon: Icons.speed,
          libelle: vitesseLisible(vitesse),
          onTap: () => _choisirLaVitesse(context),
        ),

      /*
        Les sous-titres (A8).

        Le libellé dit ce que le geste FERA — « Afficher les sous-titres »,
        « Cacher les sous-titres » — et non l'état courant. L'état, lui, se
        voit : le texte est à l'écran ou il n'y est pas. Mettre l'état dans
        le libellé donnerait « Sous-titres » dans les deux cas, et il
        faudrait appuyer pour savoir.

        Absent quand la vidéo n'a pas de sous-titres : la plupart n'en ont
        pas, et un bouton gris sur chaque cours ferait promettre à toute la
        bibliothèque quelque chose qu'elle n'a pas.
      */
      if (onSousTitres != null)
        _Bouton(
          icon: sousTitres
              ? Icons.closed_caption
              : Icons.closed_caption_off_outlined,
          libelle: sousTitres
              ? 'Cacher les sous-titres'
              : 'Afficher les sous-titres',
          onTap: onSousTitres!,
        ),
    ],
  );

  /// La feuille des vitesses.
  ///
  /// Une feuille et non un menu ancré : c'est la forme du téléphone selon la
  /// charte, et elle arrive à portée du pouce — un menu posé sur une colonne
  /// de droite s'ouvrirait là où la main ne va pas.
  ///
  /// La vitesse courante est cochée. Sans cela, on ouvre la feuille pour
  /// savoir où l'on en est, on ne reconnaît rien, et on rechoisit 1× par
  /// prudence.
  Future<void> _choisirLaVitesse(BuildContext context) async {
    final choisie = await showModalBottomSheet<double>(
      context: context,
      showDragHandle: true,
      builder: (feuille) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (final v in vitessesDeLecture)
              ListTile(
                title: Text(vitesseLisible(v)),
                trailing: v == vitesse
                    ? const Icon(Icons.check, color: AppColors.primary)
                    : null,
                // `selected` double la coche pour les lecteurs d'écran : la
                // charte refuse qu'un état soit porté par la seule forme.
                selected: v == vitesse,
                onTap: () => Navigator.of(feuille).pop(v),
              ),
          ],
        ),
      ),
    );

    if (choisie != null) onVitesse?.call(choisie);
  }
}

/// Un nombre tel qu'il tient sous une icône : « 1,2 k », « 340 ».
///
/// Pas `Fmt.compactMoney` : celui-là garde quatre chiffres jusqu'à dix mille
/// — « 9 999 » sous une icône de 24 points déborde. Ici on raccourcit dès
/// mille, parce que la place est de quarante points et pas davantage.
///
/// --- Il tronque, il n'arrondit pas --------------------------------------
///
/// 1 250 vues s'écrivent « 1,2 k » et non « 1,3 k ». La différence paraît
/// nulle, et ne l'est pas : le lot 6 paie 10 000 GNF pour 1 000 vues, donc ce
/// nombre est une unité de compte. Un affichage qui arrondit vers le haut
/// annonce un chiffre que la base n'a pas, et dans le sens qui coûte de
/// l'argent à celui qui paie. Un compteur ne promet jamais plus que ce qui
/// s'est passé.
String nombreCourt(int valeur) {
  /// Un chiffre après la virgule, tronqué, et la virgule française.
  String court(int valeur, int unite, String suffixe) {
    final entier = valeur ~/ unite;
    if (entier >= 10) return '$entier$suffixe';
    final dixieme = (valeur % unite) * 10 ~/ unite;
    return '$entier,$dixieme$suffixe';
  }

  if (valeur >= 1000000) return court(valeur, 1000000, 'M');
  if (valeur >= 1000) return court(valeur, 1000, 'k');
  return '$valeur';
}

class _Bouton extends StatelessWidget {
  const _Bouton({
    required this.icon,
    required this.libelle,
    required this.onTap,
    this.valeur,
  });

  final IconData icon;
  final String libelle;
  final VoidCallback onTap;

  /// Nul quand le bouton porte un état et non un compte.
  final int? valeur;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: valeur == null ? libelle : '$libelle, ${valeur!}',
    excludeSemantics: true,
    child: Tooltip(
      message: libelle,
      child: Pressable(
        onTap: onTap,
        haptic: true,
        borderRadius: BorderRadius.circular(AppRadius.pill),
        child: SizedBox(
          // La cible fait quarante-huit points de large comme ailleurs, et
          // sa hauteur porte l'icône plus le nombre.
          width: AppSpacing.touchTarget,
          height: valeur == null
              ? AppSpacing.touchTarget
              : AppSpacing.touchTarget + 14,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, color: Colors.white, size: 26),
              if (valeur case final n?) ...[
                const SizedBox(height: 2),
                Text(
                  nombreCourt(n),
                  maxLines: 1,
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: Colors.white,
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    ),
  );
}
