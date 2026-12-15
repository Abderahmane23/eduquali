import 'package:flutter/material.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../data/remote/devoirs_api.dart';
import '../../widgets/common.dart';

/// À quoi ressemble un exercice, avant qu'il ait du contenu.
///
/// --- Ce que c'est, et ce que ce n'est pas --------------------------------
///
/// Demandé le 25/10 : « visuel et placeholder à compléter plus tard ». Donc
/// **la forme, avec de faux contenus**, et rien de jouable : on ne relie pas
/// les cartes, on ne coche pas les réponses.
///
/// --- Pourquoi un aperçu factice plutôt qu'un cadre vide -----------------
///
/// Un cadre vide avec « à venir » ne permet pas de choisir. Un professeur
/// devant « cartes à relier » et « questions à choix » doit voir ce que son
/// élève verra, sinon il choisit au hasard et découvre son erreur une fois
/// l'exercice partagé dans le groupe.
///
/// --- Et pourquoi il DIT qu'il est factice --------------------------------
///
/// La bannière n'est pas un ornement. Sans elle, un professeur remplirait le
/// formulaire, partagerait l'exercice, et ses élèves ouvriraient une page qui
/// ne fait rien — lui en conclurait que le produit est cassé. Un bouchon qui
/// se présente comme un bouchon est honnête ; un bouchon qui ressemble au
/// produit fini est un mensonge qu'on découvre devant une classe.
///
/// Les contenus montrés viennent du programme guinéen, pas de « Lorem
/// ipsum » : un exemple reconnaissable se juge, un exemple abstrait non.
class ExerciceApercu extends StatelessWidget {
  const ExerciceApercu({required this.forme, super.key});

  final TypeDExercice forme;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const InfoBanner(
          message:
              'Aperçu : la forme de l’exercice. Son contenu se saisira dans '
              'une prochaine version — ces exemples ne sont pas modifiables.',
          tone: StatusTone.info,
          icon: Icons.visibility_outlined,
        ),
        const Gap(AppSpacing.sm),
        switch (forme) {
          TypeDExercice.cartesAApparier => const _CartesAApparier(),
          TypeDExercice.choixMultiple => const _ChoixMultiple(),
        },
      ],
    );
  }
}

/// Des paires à relier, en deux colonnes.
///
/// Deux colonnes et non une liste : relier suppose un geste d'un côté vers
/// l'autre, et une seule colonne ne le laisse pas deviner. Les cadres de
/// droite sont volontairement **dans un autre ordre** — alignés, l'exercice
/// n'aurait plus d'énigme et la forme ne se comprendrait pas.
class _CartesAApparier extends StatelessWidget {
  const _CartesAApparier();

  static const _gauche = ['Conakry', 'Kankan', 'Labé'];
  static const _droite = ['Moyenne-Guinée', 'Basse-Guinée', 'Haute-Guinée'];

  @override
  Widget build(BuildContext context) {
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Reliez chaque ville à sa région',
            style: Theme.of(context).textTheme.titleSmall?.copyWith(
              fontWeight: FontWeight.w700,
              color: AppColors.encre,
            ),
          ),
          const Gap(AppSpacing.md),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  children: [
                    for (final mot in _gauche) _Carte(label: mot, pleine: true),
                  ],
                ),
              ),
              const Gap(AppSpacing.lg),
              Expanded(
                child: Column(
                  children: [
                    for (final mot in _droite)
                      _Carte(label: mot, pleine: false),
                  ],
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// Une carte de l'exercice.
class _Carte extends StatelessWidget {
  const _Carte({required this.label, required this.pleine});

  final String label;

  /// Pleine à gauche, contour à droite : deux rôles, deux formes. En teintant
  /// les deux colonnes pareil, on ne verrait pas qu'il y a un sens.
  final bool pleine;

  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: AppSpacing.sm),
    // Quarante-huit, comme toute cible de la charte — même ici, où rien n'est
    // cliquable : l'aperçu doit montrer des tailles réelles, sinon il ment sur
    // la place que l'exercice prendra.
    height: 48,
    alignment: Alignment.center,
    padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm),
    decoration: BoxDecoration(
      color: pleine ? AppColors.primarySurface : AppColors.feuille,
      borderRadius: BorderRadius.circular(AppRadius.md),
      border: Border.all(color: pleine ? AppColors.violette : AppColors.ligne),
    ),
    child: Text(
      label,
      textAlign: TextAlign.center,
      maxLines: 2,
      overflow: TextOverflow.ellipsis,
      style: Theme.of(context).textTheme.bodySmall?.copyWith(
        fontWeight: FontWeight.w600,
        // Encre sur les deux fonds : 15,8:1 sur feuille, et la surface
        // violette claire reste au-dessus de 7:1.
        color: AppColors.encre,
      ),
    ),
  );
}

/// Une question, plusieurs réponses, une seule juste.
class _ChoixMultiple extends StatelessWidget {
  const _ChoixMultiple();

  static const _reponses = [
    ('Le Niger', false),
    ('Le Konkouré', false),
    ('Le fleuve Sénégal', false),
    ('Les trois', true),
  ];

  @override
  Widget build(BuildContext context) {
    final texte = Theme.of(context).textTheme;

    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Quel fleuve prend sa source en Guinée ?',
            style: texte.titleSmall?.copyWith(
              fontWeight: FontWeight.w700,
              color: AppColors.encre,
            ),
          ),
          const Gap(AppSpacing.md),
          for (final (label, juste) in _reponses)
            Container(
              margin: const EdgeInsets.only(bottom: AppSpacing.sm),
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.md,
                vertical: AppSpacing.sm,
              ),
              constraints: const BoxConstraints(minHeight: 48),
              decoration: BoxDecoration(
                color: AppColors.feuille,
                borderRadius: BorderRadius.circular(AppRadius.md),
                border: Border.all(
                  color: juste ? AppColors.violette : AppColors.ligne,
                  // La bonne réponse se distingue par un trait plus épais
                  // **et** par son icône. La couleur seule se perd sur un
                  // écran au soleil, et elle ne dit rien à qui ne la voit pas.
                  width: juste ? 2 : 1,
                ),
              ),
              child: Row(
                children: [
                  Icon(
                    juste
                        ? Icons.radio_button_checked
                        : Icons.radio_button_unchecked,
                    size: 20,
                    color: juste ? AppColors.violette : AppColors.crayon,
                  ),
                  const Gap(AppSpacing.sm),
                  Expanded(
                    child: Text(
                      label,
                      style: texte.bodyMedium?.copyWith(
                        fontWeight: juste ? FontWeight.w700 : FontWeight.w500,
                        color: AppColors.encre,
                      ),
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
