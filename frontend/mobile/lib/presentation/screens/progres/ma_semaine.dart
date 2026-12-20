import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:phosphor_icons/phosphor_icons.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../router/app_router.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';
import 'progres_providers.dart';

/// « Votre semaine », sur l'accueil de l'élève (20/12).
///
/// La série en SEMAINES (Khan Academy) : un élève qui paie ses données ne la
/// perd pas pour un jour sans réseau. L'objectif de la semaine, séparé de la
/// série (Duolingo). Huit badges en icônes, et une phrase pour le prochain.
///
/// Hors ligne, la carte disparaît : la série se calcule sur le serveur, et un
/// zéro affiché ressemblerait à une réponse.
class MaSemaineCard extends ConsumerWidget {
  const MaSemaineCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final p = ref.watch(progressionProvider).valueOrNull;
    if (p == null) return const SizedBox.shrink();
    final texte = Theme.of(context).textTheme;
    final obtenus = p.badges.where((b) => b.obtenu).length;
    final prochain = p.badges.where((b) => !b.obtenu).firstOrNull;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const KitSectionTitle(title: 'Votre semaine'),
        KitCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  PhosphorIcon(
                    PhosphorIconsDuotone.fire,
                    size: 40,
                    color: p.semaines > 0 ? AppColors.rouge : AppColors.crayon,
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${p.semaines} semaine${p.semaines > 1 ? 's' : ''}',
                          style: texte.titleMedium?.copyWith(
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        Text(
                          p.enDanger
                              ? 'Un quiz d’ici dimanche, et la série continue.'
                              : p.semaines > 0
                              ? 'de travail d’affilée'
                              : 'Un quiz ou une séance cette semaine lance votre série.',
                          style: texte.bodySmall,
                        ),
                      ],
                    ),
                  ),
                  ProgressRing(
                    value: p.cible == 0 ? 0 : p.fait / p.cible,
                    size: 56,
                    child: Text(
                      '${p.fait}/${p.cible}',
                      style: texte.labelLarge?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.sm),
              Text(
                p.objectifAtteint
                    ? 'Objectif de la semaine atteint.'
                    : 'Objectif : deux activités cette semaine.',
                style: texte.bodySmall,
              ),
              const SizedBox(height: AppSpacing.md),
              Semantics(
                label: 'Badges : $obtenus sur ${p.badges.length}',
                child: Wrap(
                  spacing: AppSpacing.xs,
                  runSpacing: AppSpacing.xs,
                  children: [
                    for (final b in p.badges)
                      Tooltip(
                        message: b.obtenu ? b.titre : b.pourLObtenir,
                        child: Container(
                          width: 36,
                          height: 36,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: b.obtenu
                                ? AppColors.violettePale
                                : Colors.transparent,
                            border: Border.all(
                              color: b.obtenu
                                  ? AppColors.violettePale
                                  : AppColors.filet,
                            ),
                          ),
                          child: PhosphorIcon(
                            b.obtenu
                                ? PhosphorIconsDuotone.medal
                                : PhosphorIconsDuotone.lock,
                            size: 20,
                            color: b.obtenu
                                ? AppColors.violette
                                : AppColors.crayon,
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: AppSpacing.xs),
              Text(
                '$obtenus badge${obtenus > 1 ? 's' : ''} sur ${p.badges.length}.'
                '${prochain == null ? ' Vous les avez tous.' : ' Prochain : ${prochain.pourLObtenir}'}',
                style: texte.bodySmall,
              ),
              const SizedBox(height: AppSpacing.md),
              Wrap(
                spacing: AppSpacing.sm,
                runSpacing: AppSpacing.xs,
                children: [
                  FilledButton(
                    onPressed: () => context.push(Routes.examens),
                    child: const Text('Passer un examen blanc'),
                  ),
                  TextButton(
                    onPressed: () => context.push(Routes.rapport),
                    child: const Text('Envoyer à mes parents'),
                  ),
                ],
              ),
            ],
          ),
        ),
        const Gap(AppSpacing.section),
      ],
    );
  }
}
