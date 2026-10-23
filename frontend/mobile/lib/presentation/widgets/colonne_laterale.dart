import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'interactions.dart';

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
    required this.onJaime,
    required this.onQuestions,
    required this.onPartager,
    required this.onSon,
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
    ],
  );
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
