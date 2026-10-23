import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../providers/feature_providers.dart';
import '../../router/app_router.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';
import '../../widgets/vignette_cours.dart';

/// La rangée d'extraits sur l'accueil.
///
/// --- La forme suffit, aucune étiquette -----------------------------------
///
/// Les vignettes sont **debout**, et c'est tout ce qui dit qu'elles sont
/// courtes. Pas de « SHORT » dans un coin : une étiquette demande d'être lue,
/// doit tenir petit donc devient illisible au soleil, et un mot anglais sur
/// une vignette ne dit rien à une famille de Nzérékoré.
///
/// Les cours entiers gardent leur vignette couchée ailleurs dans le
/// catalogue. On apprend la différence en une fois, sans qu'on l'explique.
///
/// --- Pourquoi la rangée disparaît quand elle est vide --------------------
///
/// Tous les cours publiés avant le découpage n'ont pas d'extrait, et c'est la
/// majorité. Un titre « Extraits » au-dessus d'une rangée vide se lit comme
/// une panne ; l'absence de section ne se lit pas du tout, ce qui est exact.
class FilDExtraitsSection extends ConsumerWidget {
  const FilDExtraitsSection({super.key});

  /// Combien de vignettes la rangée montre.
  ///
  /// Huit : au-delà, personne ne fait défiler jusqu'au bout d'une rangée
  /// horizontale, et chaque vignette de plus est une couverture décodée pour
  /// rien.
  static const maximum = 8;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final extraits = ref.watch(filDExtraitsProvider).valueOrNull ?? const [];
    if (extraits.isEmpty) return const SizedBox.shrink();

    final montres = extraits.take(maximum).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Gap(AppSpacing.lg),
        KitCarousel(
          // « Extraits », et non « Shorts » : le mot anglais ne dit rien, et
          // « quinze secondes » dans un titre de section se lirait comme une
          // contrainte plutôt que comme une promesse.
          title: 'Extraits',
          actionLabel: 'Tout voir',
          onAction: () => context.push(Routes.filCourt()),
          // Debout, donc plus étroites qu'une carte : trois tiennent dans la
          // largeur d'un téléphone, et la quatrième dépasse.
          itemWidth: 118,
          children: [
            for (final cours in montres)
              VignetteCours(
                forme: FormeVignette.debout,
                titre: cours.title,
                matiere: cours.subjectName,
                couverture: couvertureDe(cours.row.coverPath),
                // Le fil s'ouvre SUR ce cours, et non au début : on a touché
                // celui-là.
                onTap: () => context.push(Routes.filCourt(depart: cours.id)),
              ),
          ],
        ),
      ],
    );
  }
}

/// La couverture d'un cours, telle qu'on peut l'afficher, ou `null`.
///
/// Un fichier absent ne se demande pas : le cours a pu être téléchargé puis
/// le fichier supprimé du téléphone, et `FileImage` lèverait à chaque
/// reconstruction de la rangée.
ImageProvider? couvertureDe(String? chemin) {
  if (chemin == null || chemin.trim().isEmpty) return null;
  final propre = chemin.trim();
  if (propre.startsWith('http')) return NetworkImage(propre);
  if (propre.startsWith('assets/')) return AssetImage(propre);
  return File(propre).existsSync() ? FileImage(File(propre)) : null;
}
