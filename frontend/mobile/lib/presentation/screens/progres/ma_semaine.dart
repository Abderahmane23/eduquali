import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:phosphor_icons/phosphor_icons.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../data/remote/progres_api.dart' as api;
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
    final prochain = api.marcheLaPlusProche(p.badges);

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
                        message: '${b.titre}. ${b.pourLObtenir}',
                        child: BadgeANiveau(badge: b),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: AppSpacing.xs),
              Text(
                prochain == null
                    ? 'Tous vos badges sont au platine.'
                    : 'Prochain : ${prochain.pourLObtenir.replaceAll(RegExp(r'\.$'), '')}'
                          ' (${prochain.valeur} sur ${prochain.seuil}).',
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

/// Un badge à niveaux (20/12) : la couleur dit le niveau (bronze, argent,
/// or, platine), le pictogramme l'activité, la pastille le nombre atteint.
/// Les couleurs sont celles du site (`tokens.css`), des métaux.
class BadgeANiveau extends StatelessWidget {
  const BadgeANiveau({super.key, required this.badge});

  final api.Badge badge;

  static const _fonds = {
    'bronze': Color(0xFFB8723C),
    'argent': Color(0xFFC3CAD3),
    'or': Color(0xFFF2BD1D),
    'platine': Color(0xFF8FDCEC),
  };
  static const _anneaux = {
    'bronze': Color(0xFF7A4520),
    'argent': Color(0xFF6B7682),
    'or': Color(0xFF9A7200),
    'platine': Color(0xFF227F97),
  };
  static const _pictogrammes = {
    'seances': PhosphorIconsDuotone.broadcast,
    'quiz': PhosphorIconsDuotone.listChecks,
    'serie': PhosphorIconsDuotone.fire,
    'examens': PhosphorIconsDuotone.exam,
    'note': PhosphorIconsDuotone.sealCheck,
    'questions': PhosphorIconsDuotone.lightbulb,
    'labo': PhosphorIconsDuotone.flask,
  };

  @override
  Widget build(BuildContext context) {
    final niveau = badge.niveau ?? (badge.obtenu ? 'bronze' : null);
    final fond = _fonds[niveau] ?? Colors.transparent;
    final anneau = _anneaux[niveau] ?? AppColors.filet;
    final trait = niveau == 'bronze'
        ? Colors.white
        : niveau == null
        ? AppColors.crayon
        : AppColors.textPrimary;
    final nombre = badge.nombre;
    return SizedBox(
      width: 44,
      height: 44,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: fond,
              border: Border.all(color: anneau, width: 2),
            ),
            child: PhosphorIcon(
              _pictogrammes[badge.id] ?? PhosphorIconsDuotone.medal,
              size: 20,
              color: trait,
            ),
          ),
          if (nombre != null)
            Positioned(
              right: -2,
              bottom: -2,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 4),
                constraints: const BoxConstraints(minWidth: 18, minHeight: 18),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(9),
                  border: Border.all(
                    color: niveau == null ? AppColors.crayon : anneau,
                    width: 1.5,
                  ),
                ),
                alignment: Alignment.center,
                child: Text(
                  '$nombre',
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w800,
                    color: niveau == null
                        ? AppColors.crayon
                        : AppColors.textPrimary,
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
