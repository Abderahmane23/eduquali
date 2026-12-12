import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/remote/quiz_api.dart';
import '../../providers/core_providers.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';

/// Qui a passé ce quiz, et comment il s'en est sorti.
///
/// =========================================================================
/// Pourquoi cet écran existe
/// =========================================================================
///
/// Avant la migration 0066, rien n'enregistrait une tentative :
/// `corriger_etape` est `stable`, elle corrige et ne garde rien. La note
/// s'affichait sur l'écran de l'élève et disparaissait. Un professeur ne
/// savait donc pas qui avait passé son quiz, ni ce que sa classe avait
/// répondu — et c'est la première chose qu'on demande après l'avoir publié.
///
/// Le site a cet écran depuis le 08/11. L'APK ne l'avait pas, et c'est l'APK
/// que les professeurs ouvrent.
///
/// --- Les étapes sans réponse n'ont pas de ligne -------------------------
///
/// Elles se déduisent : `etapes - repondues`. Ce n'est pas une économie,
/// c'est une distinction qui compte. Dix élèves qui se trompent à l'étape 9
/// disent que la classe a une lacune ; dix élèves qui n'y répondent pas
/// disent que le chrono est trop court. Les confondre ferait corriger le
/// mauvais défaut.
final resultatsQuizProvider =
    FutureProvider.family<ResultatsDuQuiz, String>(
      (ref, quizId) => ref.watch(quizApiProvider).resultats(quizId),
    );

class QuizResultatsPage extends ConsumerWidget {
  const QuizResultatsPage({required this.quizId, super.key});

  final String quizId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final etat = ref.watch(resultatsQuizProvider(quizId));

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: const Text('Résultats'),
      ),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () async => ref.invalidate(resultatsQuizProvider(quizId)),
          child: etat.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (erreur, _) => ListView(
              padding: AppSpacing.page,
              children: [
                InfoBanner(
                  tone: StatusTone.warning,
                  message: erreur is QuizApiException
                      ? erreur.message
                      : 'Les résultats n’ont pas pu être lus.',
                ),
              ],
            ),
            data: (resultats) => resultats.eleves.isEmpty
                ? ListView(
                    padding: AppSpacing.page,
                    children: const [
                      Gap(AppSpacing.xxl),
                      EmptyState(
                        icon: Icons.insights_outlined,
                        title: 'Personne ne l’a encore passé',
                      ),
                    ],
                  )
                : ListView(
                    padding: AppSpacing.page,
                    children: [
                      Text(
                        resultats.titre,
                        style: const TextStyle(
                          fontSize: 20,
                          fontWeight: FontWeight.w700,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const Gap(AppSpacing.sm),
                      MetaText(
                        '${resultats.eleves.length} '
                        '${resultats.eleves.length == 1 ? 'élève' : 'élèves'} · '
                        '${resultats.etapes} '
                        '${resultats.etapes == 1 ? 'étape' : 'étapes'}',
                      ),
                      const Gap(AppSpacing.lg),
                      for (final eleve in resultats.eleves)
                        _LigneEleve(eleve: eleve, etapes: resultats.etapes),
                    ],
                  ),
          ),
        ),
      ),
    );
  }
}

class _LigneEleve extends StatelessWidget {
  const _LigneEleve({required this.eleve, required this.etapes});

  final EleveDuQuiz eleve;
  final int etapes;

  @override
  Widget build(BuildContext context) {
    final sans = etapes - eleve.repondues;

    return ListItemCard(
      leading: InitialsTile(name: eleve.nom ?? 'Élève', size: 44),
      title: eleve.nom ?? 'Élève',
      /*
       * Les justes sur le total du quiz, et non sur ce qu'il a répondu.
       *
       * « 4 sur 5 » quand le quiz en compte sept flatte une copie
       * incomplète : deux étapes sautées par manque de temps compteraient
       * comme si elles n'avaient jamais existé. Le dénominateur est donc le
       * quiz, et les étapes sans réponse sont dites à côté.
       */
      subtitle:
          '${eleve.justes} ${eleve.justes == 1 ? 'juste' : 'justes'} '
          'sur $etapes'
          '${sans > 0 ? ' · $sans sans réponse' : ''}',
      meta: [
        if (eleve.dernierPassage != null)
          MetaText(Fmt.date(eleve.dernierPassage!), icon: Icons.schedule),
      ],
    );
  }
}
