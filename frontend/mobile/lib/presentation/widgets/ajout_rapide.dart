import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/constants/app_enums.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../router/app_router.dart';
import 'common.dart' show Gap;

/// Le bouton (+) du tableau de bord, et sa feuille.
///
/// Demande du propriétaire du 07/12 : « bouton d'ajout (+) sur l'écran
/// principal du dashboard ».
///
/// --- Ce qu'il y a derrière, et pour qui --------------------------------
///
/// Trois actions pour un professeur, deux pour une école, **aucune pour un
/// élève** : il ne crée rien — il achète des cours, réserve des places,
/// passe des quiz. Un (+) sur son tableau serait un bouton décoratif, et la
/// charte les refuse.
///
/// --- Une feuille et non un menu ancré ---------------------------------
///
/// C'est la forme du téléphone selon la charte : « Détail, filtres, reçu :
/// feuille qui monte sur téléphone, panneau ou dialogue sur ordinateur ».
/// Une feuille se ferme par Retour, elle porte sa poignée, et elle arrive à
/// portée du pouce — un menu ancré au bouton s'ouvre vers le haut, là où la
/// main ne va pas.

/// Une action du menu.
typedef ActionDAjout = ({
  String route,
  String label,
  IconData icon,
  /// Ce que l'action produit, en trois mots. Jamais une promesse.
  String detail,
});

/// Ce que chaque rôle peut créer.
///
/// Déclaré ici et nulle part ailleurs. Le site porte la même liste dans
/// `components/AjoutRapide.tsx` — deux langages, donc deux déclarations, et
/// `ajout_rapide_test.dart` vérifie qu'elles comptent pareil.
const Map<UserRole, List<ActionDAjout>> actionsParRole = {
  UserRole.teacher: [
    (
      route: Routes.publishCourse,
      label: 'Programmer un direct',
      icon: Icons.live_tv_outlined,
      detail: 'Quinze places, à une date',
    ),
    (
      route: Routes.courseNew,
      label: 'Déposer une vidéo',
      icon: Icons.play_circle_outline,
      detail: 'Des chapitres, au prix que vous fixez',
    ),
    (
      route: Routes.quizNew,
      label: 'Créer un quiz',
      icon: Icons.quiz_outlined,
      detail: 'Des questions chronométrées',
    ),
  ],
  UserRole.institution: [
    /*
     * Les deux que le telephone sait faire, et pas une de plus.
     *
     * Le site propose « Une classe » — `/configuration` y mene. Le
     * telephone n'a AUCUN ecran de creation de classe : l'ecrire ici
     * aurait donne une entree qui ramene au tableau de bord, ce qui est
     * exactement le defaut que `ajout-rapide.test.ts` surveille cote site.
     *
     * Les deux listes ne comptent donc pas pareil, et c’est un fait du
     * produit : `ajout_rapide_test.dart` le constate au lieu de l’exiger.
     */
    (
      route: Routes.institutionJobsNew,
      label: 'Publier une offre d’emploi',
      icon: Icons.work_outline,
      detail: 'Un poste, et ses candidatures',
    ),
    (
      route: Routes.recruterProfesseur,
      label: 'Recruter un professeur',
      icon: Icons.person_search_outlined,
      detail: 'Un contrat, sans passer par une offre',
    ),
  ],
  // `student` et `admin` n'y figurent pas, et c'est un choix : un élève ne
  // crée rien, un compte d'exploitation traite des files qu'il n'alimente pas.
};

/// Le bouton flottant.
///
/// Rend `null` quand le rôle n'a rien à créer. Pas un bouton grisé : un
/// bouton désactivé promet une action qui arrivera, et celle-ci n'arrivera
/// pas.
class AjoutRapide extends StatelessWidget {
  const AjoutRapide({super.key, required this.role});

  final UserRole? role;

  @override
  Widget build(BuildContext context) {
    final actions = role == null ? null : actionsParRole[role];
    if (actions == null || actions.isEmpty) {
      return const SizedBox.shrink();
    }

    return FloatingActionButton(
      backgroundColor: AppColors.primary,
      foregroundColor: Colors.white,
      /*
        Un libellé, et pas seulement un signe.

        « + » seul ne se lit pas : un lecteur d'écran annonce « plus », qui ne
        dit ni quoi ni où. La charte l'exige — jamais d'information portée par
        la seule icône.
      */
      tooltip: 'Ajouter',
      onPressed: () => _ouvrir(context, actions),
      child: const Icon(Icons.add, size: 28),
    );
  }

  Future<void> _ouvrir(
    BuildContext context,
    List<ActionDAjout> actions,
  ) async {
    final choisie = await showModalBottomSheet<String>(
      context: context,
      // La poignée est visible, et Retour ferme : les deux règles de la
      // charte pour une feuille.
      showDragHandle: true,
      builder: (feuille) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Padding(
              padding: EdgeInsets.fromLTRB(
                AppSpacing.lg,
                0,
                AppSpacing.lg,
                AppSpacing.sm,
              ),
              child: Text(
                'Créer',
                style: TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                  color: AppColors.textPrimary,
                ),
              ),
            ),
            for (final action in actions)
              ListTile(
                leading: Icon(action.icon, color: AppColors.primary),
                title: Text(
                  action.label,
                  style: const TextStyle(
                    fontWeight: FontWeight.w600,
                    color: AppColors.textPrimary,
                  ),
                ),
                // Ce que l'action produit, pas ce qu'elle promet. Sans cette
                // seconde ligne il faut cliquer pour savoir, et on clique sur
                // la mauvaise.
                subtitle: Text(
                  action.detail,
                  style: const TextStyle(color: AppColors.textSecondary),
                ),
                onTap: () => Navigator.of(feuille).pop(action.route),
              ),
            const Gap(AppSpacing.sm),
          ],
        ),
      ),
    );

    // `context.mounted` : la feuille a pu être fermée en quittant l'écran.
    if (choisie != null && context.mounted) context.push(choisie);
  }
}
