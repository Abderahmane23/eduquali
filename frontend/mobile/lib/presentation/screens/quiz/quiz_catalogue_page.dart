import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../data/remote/quiz_api.dart';
import '../../providers/core_providers.dart';
import '../../router/app_router.dart';
import '../../widgets/common.dart';
import '../../widgets/interactions.dart';
import '../../widgets/kit.dart';

/// Les quiz publiés et publics — la section « quiz gratuits » (lot 13).
///
/// --- Pourquoi « gratuits » est écrit, alors que tous le sont -------------
///
/// La demande dit « au catalogue dans une section quiz gratuits ». Aucun quiz
/// n'est payant aujourd'hui, et rien n'est prévu pour qu'il le devienne.
///
/// Le mot reste quand même, pour une raison qui n'est pas de vocabulaire : ce
/// catalogue vend des cours vidéo. Une liste non étiquetée, au milieu de
/// choses payantes, se lit comme payante — et on ne touche pas. « Gratuits »
/// ne promet pas qu'il existe une version payante : il dit qu'on n'a pas à
/// sortir sa carte, ce qui est la seule question que la personne se pose.
final quizCatalogueProvider = FutureProvider<List<QuizDuCatalogue>>(
  (ref) => ref.watch(quizApiProvider).catalogue(),
);

class QuizCataloguePage extends ConsumerWidget {
  const QuizCataloguePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final liste = ref.watch(quizCatalogueProvider);

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: const Text('Quiz gratuits'),
      ),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () async => ref.invalidate(quizCatalogueProvider),
          child: liste.when(
            loading: () => const KitSquelette(),
            error: (erreur, _) => ListView(
              padding: AppSpacing.page,
              children: [
                InfoBanner(
                  tone: StatusTone.warning,
                  message: erreur is QuizApiException
                      ? erreur.message
                      : 'Les quiz n’ont pas pu être chargés.',
                ),
              ],
            ),
            data: (quizzes) => quizzes.isEmpty
                ? ListView(
                    padding: AppSpacing.page,
                    children: [
                      const Gap(AppSpacing.lg),
                      const PortesDeLEntrainement(),
                      const Gap(AppSpacing.xl),
                      EmptyState(
                        icon: Icons.quiz_outlined,
                        title: 'Aucun quiz pour l’instant',
                        // On dit QUI en publie : « rien ici » laisse croire à
                        // une panne, « vos professeurs en publieront » dit que
                        // l'endroit est bon et qu'il faut revenir.
                        message:
                            'Vos professeurs en publieront. En attendant, '
                            'l’assistant vous pose des questions.',
                        actionLabel: 'S’entraîner avec l’assistant',
                        onAction: () => context.push(Routes.eleveAssistant),
                      ),
                    ],
                  )
                : ListView.separated(
                    padding: AppSpacing.page,
                    itemCount: quizzes.length + 1,
                    separatorBuilder: (_, _) => const Gap(AppSpacing.md),
                    // Les examens blancs et les Olympiades en tête (20/12).
                    itemBuilder: (_, i) => i == 0
                        ? const PortesDeLEntrainement()
                        : QuizCarte(quiz: quizzes[i - 1]),
                  ),
          ),
        ),
      ),
    );
  }
}

/// La vignette d'un quiz. Partagée avec la section du compte d'un élève : une
/// seule forme, pour qu'un quiz se reconnaisse d'un écran à l'autre.
class QuizCarte extends StatelessWidget {
  const QuizCarte({super.key, required this.quiz});

  final QuizDuCatalogue quiz;

  @override
  Widget build(BuildContext context) {
    return KitCard(
      child: Pressable(
        onTap: () => context.push(Routes.quizPasser(quiz.id)),
        child: Row(
          children: [
            const IconTile(icon: Icons.quiz_outlined, size: 44),
            const Gap(AppSpacing.md),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Déjà passé (20/12) : une pastille verte et le score, en
                  // tête de la carte. On voit ce qui reste à faire.
                  if (quiz.justes != null) ...[
                    StatusPill(
                      label: 'Fait · ${quiz.justes} sur ${quiz.etapes}',
                      tone: StatusTone.success,
                      icon: Icons.check,
                    ),
                    const SizedBox(height: 4),
                  ],
                  Text(
                    quiz.titre,
                    style: const TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    /*
                     * Le nombre d'étapes ET la durée.
                     *
                     * « 10 questions » ne dit pas si on a le temps : dix
                     * étapes à six secondes font une minute, dix à trente
                     * secondes en font cinq. C'est la durée qui décide si on
                     * commence maintenant.
                     */
                    '${quiz.etapes} '
                    '${quiz.etapes == 1 ? 'question' : 'questions'}'
                    '${quiz.secondes > 0 ? ' · ${_duree(quiz.secondes)}' : ''}',
                    style: const TextStyle(
                      fontSize: 14,
                      color: AppColors.textSecondary,
                    ),
                  ),
                ],
              ),
            ),
            const StatusPill(label: 'Gratuit', tone: StatusTone.success),
          ],
        ),
      ),
    );
  }

  /// « 1 min », « 4 min ». Jamais « 0 min » : un quiz court s'annonce en
  /// secondes, sinon il a l'air vide.
  static String _duree(int secondes) {
    if (secondes < 60) return '$secondes s';
    final minutes = (secondes / 60).ceil();
    return '$minutes min';
  }
}

/// Les deux portes de l'entraînement (20/12) : les examens blancs du BEPC et
/// du BAC, et les Olympiades EduQuali.
class PortesDeLEntrainement extends StatelessWidget {
  const PortesDeLEntrainement({super.key});

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: AppSpacing.md),
    child: Wrap(
      spacing: AppSpacing.sm,
      runSpacing: AppSpacing.xs,
      children: [
        OutlinedButton(
          onPressed: () => context.push(Routes.examens),
          child: const Text('Examens blancs'),
        ),
        OutlinedButton(
          onPressed: () => context.push(Routes.olympiades),
          child: const Text('Olympiades'),
        ),
      ],
    ),
  );
}
