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

/// Les quiz du professeur, brouillons compris (lot 13).
///
/// =========================================================================
/// Pourquoi cet écran existe
/// =========================================================================
///
/// Il n'est pas dans la demande. Il est la **conséquence** d'une décision
/// prise ailleurs : la saisie est enregistrée en base dès la première étape,
/// pour qu'une application fermée au milieu ne fasse pas perdre huit étapes.
///
/// Sans chemin de retour, cette décision n'aurait servi à rien. On aurait pris
/// la peine de ne rien perdre, et perdu le moyen d'y revenir — le brouillon
/// serait en sécurité dans une table que personne ne peut ouvrir.
///
/// C'est le genre d'écran qu'on n'écrit pas parce qu'il n'a pas été demandé,
/// et dont l'absence fait passer une précaution pour une fuite.
///
/// --- Ce qu'il ne fait PAS, et c'est dit à l'écran -----------------------
///
/// Reprendre un brouillon continue **à l'étape suivante**. Revenir corriger
/// l'étape 2 d'un brouillon de cinq n'est pas possible ici : il faudrait
/// relire les étapes déjà écrites et remplir le formulaire avec, et un
/// formulaire prérempli qui réécrit en place est un autre écran.
///
/// Le dire franchement vaut mieux qu'un bouton qui a l'air de le faire.
final mesQuizProvider = FutureProvider<List<QuizDuProfesseur>>(
  (ref) => ref.watch(quizApiProvider).miens(),
);

class QuizMiensPage extends ConsumerWidget {
  const QuizMiensPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final liste = ref.watch(mesQuizProvider);

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: const Text('Mes quiz'),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push(Routes.quizTypes),
        icon: const Icon(Icons.add),
        label: const Text('Nouveau quiz'),
      ),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () async => ref.invalidate(mesQuizProvider),
          child: liste.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (erreur, _) => ListView(
              padding: AppSpacing.page,
              children: [
                InfoBanner(
                  tone: StatusTone.warning,
                  message: erreur is QuizApiException
                      ? erreur.message
                      : 'Vos quiz n’ont pas pu être chargés.',
                ),
              ],
            ),
            data: (quizzes) => quizzes.isEmpty
                ? ListView(
                    padding: AppSpacing.page,
                    children: [
                      const Gap(AppSpacing.xxl),
                      EmptyState(
                        icon: Icons.quiz_outlined,
                        title: 'Aucun quiz',
                        message:
                            'Un quiz se crée en quelques étapes : une '
                            'question, des réponses, et celle qui est vraie.',
                        actionLabel: 'Créer un quiz',
                        onAction: () => context.push(Routes.quizTypes),
                      ),
                    ],
                  )
                : ListView.separated(
                    padding: AppSpacing.page,
                    itemCount: quizzes.length,
                    separatorBuilder: (_, _) => const Gap(AppSpacing.md),
                    itemBuilder: (_, i) => _Ligne(quiz: quizzes[i]),
                  ),
          ),
        ),
      ),
    );
  }
}

class _Ligne extends StatelessWidget {
  const _Ligne({required this.quiz});

  final QuizDuProfesseur quiz;

  @override
  Widget build(BuildContext context) {
    final brouillon = quiz.estBrouillon;

    return KitCard(
      child: Pressable(
        // Vers l’écran du quiz, et non vers un geste : un appui menait
        // droit dans l’éditeur d’étapes pour un brouillon — le plus
        // engageant des gestes possibles — et droit dans le passage pour
        // un quiz en ligne.
        onTap: () => context.push(Routes.quizGerer(quiz.id)),
        child: Row(
          children: [
            IconTile(
              icon: brouillon ? Icons.edit_outlined : Icons.quiz_outlined,
              size: 44,
            ),
            const Gap(AppSpacing.md),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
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
                    brouillon
                        ? quiz.etapes == 0
                              ? 'Commencé, aucune étape enregistrée'
                              : '${quiz.etapes} '
                                    '${quiz.etapes == 1 ? 'étape' : 'étapes'} '
                                    'enregistrées — reprendra à la '
                                    '${quiz.etapes + 1}e'
                        : '${quiz.etapes} '
                              '${quiz.etapes == 1 ? 'question' : 'questions'}',
                    style: const TextStyle(
                      fontSize: 14,
                      color: AppColors.textSecondary,
                    ),
                  ),
                ],
              ),
            ),
            StatusPill(
              label: brouillon ? 'Brouillon' : 'En ligne',
              tone: brouillon ? StatusTone.warning : StatusTone.success,
            ),
          ],
        ),
      ),
    );
  }
}
