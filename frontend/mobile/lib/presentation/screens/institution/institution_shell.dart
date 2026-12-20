import 'package:flutter/material.dart';
import 'package:phosphor_icons/phosphor_icons.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/constants/app_enums.dart';
import '../../../core/utils/formatters.dart';
import '../../../domain/entities/job_models.dart';
import '../../providers/core_providers.dart';
import '../../providers/session_providers.dart';
import '../../router/app_router.dart';
import '../../widgets/ajout_rapide.dart';
import '../../theme/app_theme.dart';
import '../../widgets/hero.dart';
import '../../widgets/kit.dart';
import '../../widgets/common.dart';
import '../../widgets/network_banner.dart';
import '../auth/changer_mot_de_passe_page.dart';

/// Coquille de navigation de l'espace établissement (§56).
class InstitutionShell extends ConsumerWidget {
  const InstitutionShell({
    super.key,
    required this.location,
    required this.child,
  });

  final String location;
  final Widget child;

  static const _tabs = [
    (
      path: Routes.institutionHome,
      icon: PhosphorIconsRegular.gauge,
      active: PhosphorIconsFill.gauge,
      label: 'Tableau de bord',
    ),
    (
      path: Routes.institutionSearch,
      icon: PhosphorIconsRegular.users,
      active: PhosphorIconsFill.users,
      label: 'Enseignants',
    ),
    /*
     * --- « Offres » a cede sa place a « Groupes » le 25/10 --------------
     *
     * Demande du proprietaire du produit : la barre du bas doit porter les
     * conversations des professeurs que l'ecole a ajoutes, pas le formulaire
     * de publication d'offre.
     *
     * Et le choix se defend par l'usage : une offre se publie quelques fois
     * par an, une conversation s'ouvre plusieurs fois par jour. La barre du
     * bas compte cinq places — c'est la limite de lisibilite — donc elle
     * doit porter ce qu'on ouvre souvent.
     *
     * **Les offres ne deviennent pas inatteignables**, et c'est la seule
     * chose qui pouvait mal tourner ici : `Routes.institutionJobs` est
     * desormais un sous-onglet de l'ecran « Enseignants », pose en meme
     * temps que ce changement. Retirer l'onglet sans poser le sous-onglet
     * aurait laisse une route vivante que plus aucun bouton n'atteint —
     * `chemins_declares_test.dart` garde exactement ca.
     */
    (
      path: Routes.institutionMessages,
      icon: PhosphorIconsRegular.chatsCircle,
      active: PhosphorIconsFill.chatsCircle,
      label: 'Groupes',
    ),
    // La mise en avant est le seul poste de depense recurrent d'un
    // etablissement : elle a son onglet, pas un lien au fond du profil.
    (
      path: Routes.institutionPromotions,
      icon: PhosphorIconsRegular.megaphone,
      active: PhosphorIconsFill.megaphone,
      label: 'Annonces',
    ),
    (
      path: Routes.institutionProfile,
      icon: PhosphorIconsRegular.user,
      active: PhosphorIconsFill.user,
      label: 'Profil',
    ),
  ];

  int get _currentIndex {
    final index = _tabs.indexWhere((t) => t.path == location);
    return index < 0 ? 0 : index;
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      body: Column(
        children: [
          const NetworkBanner(),
          Expanded(child: child),
        ],
      ),
      /*
       * Le bouton (+), demande du 07/12.
       *
       * Pose dans la coquille parce que c’est elle qui porte le `Scaffold`,
       * et **sur l’accueil seulement** : « sur l’ecran principal du
       * dashboard ». Sur les autres onglets il recouvrirait leurs propres
       * actions.
       */
      floatingActionButton: location == Routes.institutionHome
          ? AjoutRapide(role: ref.watch(currentSessionProvider)?.role)
          : null,
      bottomNavigationBar: KitBottomNav(
        currentIndex: _currentIndex,
        onTap: (index) => context.go(_tabs[index].path),
        items: [
          for (final tab in _tabs)
            (icon: tab.icon, active: tab.active, label: tab.label),
        ],
      ),
    );
  }
}

/// Écran 10 établissement — Offres publiées (§56).
class InstitutionJobsTab extends ConsumerWidget {
  const InstitutionJobsTab({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final jobsAsync = ref.watch(institutionJobsProvider);

    return Scaffold(
      body: Column(
        children: [
          // Le « + » rejoint l'en-tete, comme sur le catalogue et sur la
          // promotion. Il y etait en bouton flottant, donc a un endroit que
          // ces deux onglets n'avaient pas, et il couvrait la derniere carte.
          GradientHero(
            title: 'Mes offres',
            actions: [
              HeroIconButton(
                icon: Icons.add,
                tooltip: 'Publier une offre',
                onPressed: () => context.push(Routes.institutionJobsNew),
              ),
            ],
          ),
          Expanded(child: _Offres(jobsAsync: jobsAsync)),
        ],
      ),
    );
  }
}

class _Offres extends StatelessWidget {
  const _Offres({required this.jobsAsync});

  final AsyncValue<List<JobOffer>> jobsAsync;

  @override
  Widget build(BuildContext context) {
    return jobsAsync.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (error, _) => EmptyState(
        icon: Icons.error_outline,
        title: 'Chargement impossible',
        message: '$error',
      ),
      data: (jobs) {
        if (jobs.isEmpty) {
          return EmptyState(
            icon: Icons.work_off_outlined,
            title: 'Aucune offre',
            message:
                'Publiez une offre pour recevoir des candidatures '
                'd’enseignants vérifiés et evalues.',
            actionLabel: 'Publier une offre',
            onAction: () => context.push(Routes.institutionJobsNew),
          );
        }

        return ListView.separated(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
          itemCount: jobs.length,
          separatorBuilder: (_, _) => const Gap(AppSpacing.md),
          itemBuilder: (_, index) =>
              _InstitutionJobCard(job: jobs[index], showActions: true),
        );
      },
    );
  }
}

/// Carte d'offre cote établissement, avec le nombre de candidatures.
class _InstitutionJobCard extends ConsumerWidget {
  const _InstitutionJobCard({required this.job, this.showActions = false});

  final JobOffer job;
  final bool showActions;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final text = Theme.of(context).textTheme;

    return AppCard(
      onTap: () => context.push('/institution/jobs/${job.id}/applicants'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      job.title,
                      style: text.titleMedium,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                    ),
                    const SizedBox(height: 3),
                    Text(
                      '${job.subject.name} · ${job.levelLabel}',
                      style: text.bodySmall,
                    ),
                  ],
                ),
              ),
              StatusPill(
                label: job.status.label,
                tone: job.status == JobStatus.published
                    ? StatusTone.success
                    : StatusTone.neutral,
              ),
            ],
          ),

          const SizedBox(height: 12),
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 6,
                ),
                decoration: BoxDecoration(
                  color: AppColors.primarySurface,
                  borderRadius: BorderRadius.circular(AppRadius.sm),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(
                      Icons.people_outline,
                      size: 15,
                      color: AppColors.primary,
                    ),
                    const SizedBox(width: 5),
                    Text(
                      '${job.applicationCount} candidature(s)',
                      style: text.labelMedium?.copyWith(
                        color: AppColors.primary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
              const Spacer(),
              Text(Fmt.relative(job.publishedAt), style: text.labelSmall),
            ],
          ),

          if (showActions) ...[
            const SizedBox(height: 6),
            const Divider(height: 18),
            Row(
              children: [
                if (job.isPrivate)
                  const TagChip(
                    label: 'Offre privée',
                    icon: Icons.lock_outline,
                    tone: StatusTone.warning,
                  ),
                const Spacer(),
                // « Clôturer », comme sur le site (18/12) : suspendre et
                // republier n'existaient que dans la base du téléphone.
                if (job.status == JobStatus.published)
                  TextButton(
                    onPressed: () async {
                      try {
                        await ref.read(jobRepositoryProvider).closeJob(job.id);
                        ref.invalidate(institutionJobsProvider);
                      } on Object catch (erreur) {
                        if (!context.mounted) return;
                        ScaffoldMessenger.of(
                          context,
                        ).showSnackBar(SnackBar(content: Text('$erreur')));
                      }
                    },
                    child: const Text('Clôturer'),
                  ),
                TextButton(
                  onPressed: () =>
                      context.push('/institution/jobs/${job.id}/applicants'),
                  child: const Text('Candidatures'),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

/// Écran 5 établissement — Profil de l'établissement (§56).
class InstitutionProfileTab extends ConsumerWidget {
  const InstitutionProfileTab({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(currentSessionProvider);
    final stats = ref.watch(institutionStatsProvider).valueOrNull ?? const {};
    final text = Theme.of(context).textTheme;

    return Scaffold(
      body: ListView(
        padding: EdgeInsets.zero,
        children: [
          GradientHero(
            title: 'Profil établissement',
            actions: [
              HeroIconButton(
                icon: Icons.lock_outline,
                tooltip: 'Changer mon mot de passe',
                onPressed: () => Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => const ChangerMotDePassePage(),
                  ),
                ),
              ),
              HeroIconButton(
                icon: Icons.logout,
                tooltip: 'Se déconnecter',
                onPressed: () async {
                  await ref.read(sessionProvider.notifier).logout();
                  if (context.mounted) context.go(Routes.splash);
                },
              ),
            ],
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                AppCard(
                  child: Row(
                    children: [
                      Container(
                        width: 52,
                        height: 52,
                        decoration: BoxDecoration(
                          color: AppColors.primarySurface,
                          borderRadius: BorderRadius.circular(AppRadius.md),
                        ),
                        child: const Icon(
                          Icons.apartment,
                          color: AppColors.primary,
                          size: 26,
                        ),
                      ),
                      const SizedBox(width: AppSpacing.lg),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              session?.firstName ?? 'Établissement',
                              style: text.titleMedium,
                            ),
                            const SizedBox(height: 2),
                            Text(session?.phone ?? '', style: text.bodySmall),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),

                const Gap(AppSpacing.xl),

                Text('Recrutement', style: text.titleMedium),
                const Gap(AppSpacing.md),
                AppCard(
                  child: Column(
                    children: [
                      InfoRow(
                        label: 'Offres actives',
                        value: '${stats['activeJobs'] ?? 0}',
                      ),
                      const Divider(height: 20),
                      InfoRow(
                        label: 'Candidatures reçues',
                        value: '${stats['applications'] ?? 0}',
                      ),
                      const Divider(height: 20),
                      InfoRow(
                        label: 'Recrutements en cours',
                        value: '${stats['ongoing'] ?? 0}',
                      ),
                      const Divider(height: 20),
                      InfoRow(
                        label: 'Recrutements termines',
                        value: '${stats['completed'] ?? 0}',
                      ),
                    ],
                  ),
                ),

                const Gap(AppSpacing.xl),

                // Les conditions commerciales ont quitte le profil (24/09) :
                // la remuneration passe par l'abonnement mensuel, et un
                // encart sur « un mois de salaire » y contredisait le prix
                // affiche.
              ],
            ),
          ),
        ],
      ),
    );
  }
}
