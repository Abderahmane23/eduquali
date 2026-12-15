import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../data/remote/quiz_api.dart';
import '../../providers/core_providers.dart';
import '../../router/app_router.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';
import 'quiz_miens_page.dart';

/// Un quiz et ce qu'on peut en faire.
///
/// =========================================================================
/// Pourquoi un appui n'ouvre plus la saisie
/// =========================================================================
///
/// « Mes quiz » menait droit dans l'éditeur d'étapes pour un brouillon, et
/// droit dans le passage pour un quiz en ligne. Les deux sont des gestes,
/// choisis à la place de l'auteur par la seule lecture de `status` — et celui
/// du brouillon était le plus engageant des deux : ouvrir un quiz pour le
/// regarder y ajoutait une étape.
///
/// Le site a été corrigé le 15/11 ; l'APK portait le même défaut, et c'est
/// l'APK que les professeurs utilisent. Il manquait en plus trois gestes que
/// le serveur sait faire depuis la migration 0068 : retirer du catalogue,
/// supprimer, et voir qui a passé le quiz.
///
/// --- Pourquoi la liste de ses quiz, et non une route par quiz -----------
///
/// `GET /quiz/:id` ne rend que les quiz **publiés** : un brouillon y est
/// invisible, et c'est voulu — sans ce filtre, connaître un identifiant
/// suffirait à lire le quiz de quelqu'un avant qu'il le publie. Lire
/// `miens()` et y chercher celui-là demande un appel de plus mais aucune
/// porte de plus, et une porte est ce qui coûte cher.
class QuizGererPage extends ConsumerStatefulWidget {
  const QuizGererPage({required this.quizId, super.key});

  final String quizId;

  @override
  ConsumerState<QuizGererPage> createState() => _QuizGererPageState();
}

class _QuizGererPageState extends ConsumerState<QuizGererPage> {
  /// Le geste en cours, pour n'en laisser partir qu'un.
  String? _envoi;
  String? _erreur;

  /// La suppression se confirme sur place.
  ///
  /// Une boîte de dialogue se tape sans la lire. Le bouton qui change de mot
  /// oblige à viser deux fois le même endroit, et la phrase dit ce qui part.
  bool _confirme = false;

  Future<void> _agir(String quoi) async {
    setState(() {
      _envoi = quoi;
      _erreur = null;
    });

    final api = ref.read(quizApiProvider);
    try {
      switch (quoi) {
        case 'publier':
          await api.publier(widget.quizId);
        case 'retirer':
          await api.retirer(widget.quizId);
        case 'supprimer':
          await api.supprimer(widget.quizId);
      }

      if (!mounted) return;

      // La liste est relue dans les trois cas : le statut a changé, ou la
      // ligne a disparu.
      ref.invalidate(mesQuizProvider);

      if (quoi == 'supprimer') {
        context.pop();
        return;
      }
      setState(() => _confirme = false);
    } on QuizApiException catch (erreur) {
      /*
       * Le message du serveur, tel quel.
       *
       * Sur un refus de suppression il dit combien d'élèves ont passé le quiz
       * et propose le retrait. Le réécrire ici ferait vivre ce compte à deux
       * endroits, et l'un des deux finirait par mentir.
       */
      if (mounted) setState(() => _erreur = erreur.message);
    } finally {
      if (mounted) setState(() => _envoi = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final liste = ref.watch(mesQuizProvider);

    return Scaffold(
      appBar: AppBar(leading: const BackButton(), title: const Text('Quiz')),
      body: SafeArea(
        child: liste.when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (erreur, _) => ListView(
            padding: AppSpacing.page,
            children: [
              InfoBanner(
                tone: StatusTone.warning,
                message: erreur is QuizApiException
                    ? erreur.message
                    : 'Ce quiz n’a pas pu être chargé.',
              ),
            ],
          ),
          data: (quizzes) {
            final quiz = quizzes.where((q) => q.id == widget.quizId).firstOrNull;
            if (quiz == null) {
              return ListView(
                padding: AppSpacing.page,
                children: const [
                  InfoBanner(
                    tone: StatusTone.warning,
                    message: 'Ce quiz n’est pas dans vos quiz.',
                  ),
                ],
              );
            }
            return _Corps(
              quiz: quiz,
              envoi: _envoi,
              erreur: _erreur,
              confirme: _confirme,
              onConfirmer: (valeur) => setState(() => _confirme = valeur),
              onAgir: _agir,
            );
          },
        ),
      ),
    );
  }
}

class _Corps extends StatelessWidget {
  const _Corps({
    required this.quiz,
    required this.envoi,
    required this.erreur,
    required this.confirme,
    required this.onConfirmer,
    required this.onAgir,
  });

  final QuizDuProfesseur quiz;
  final String? envoi;
  final String? erreur;
  final bool confirme;
  final void Function(bool) onConfirmer;
  final Future<void> Function(String) onAgir;

  @override
  Widget build(BuildContext context) {
    final enLigne = quiz.statut == 'PUBLISHED';
    final brouillon = quiz.statut == 'DRAFT';
    final occupe = envoi != null;

    return ListView(
      padding: AppSpacing.page,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                quiz.titre,
                style: const TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
              ),
            ),
            const Gap(AppSpacing.md),
            /*
             * Trois états, parce qu'il y en a trois.
             *
             * « Mes quiz » n'en lisait que deux : tout ce qui n'était pas un
             * brouillon s'annonçait « En ligne ». C'était exact tant que
             * `HIDDEN` n'était écrit par personne — `retirer_quiz` (0068) le
             * rend atteignable, et un quiz retiré se serait présenté comme
             * publié.
             */
            StatusPill(
              label: brouillon
                  ? 'Brouillon'
                  : enLigne
                  ? 'En ligne'
                  : 'Retiré',
              tone: brouillon
                  ? StatusTone.warning
                  : enLigne
                  ? StatusTone.success
                  : StatusTone.neutral,
            ),
          ],
        ),
        const Gap(AppSpacing.sm),
        MetaText(
          '${quiz.etapes} ${quiz.etapes == 1 ? 'étape' : 'étapes'}',
        ),
        const Gap(AppSpacing.lg),

        if (erreur != null) ...[
          InfoBanner(tone: StatusTone.warning, message: erreur!),
          const Gap(AppSpacing.lg),
        ],

        ListItemCard(
          leading: const IconTile(icon: Icons.edit_outlined, size: 44),
          title: 'Modifier les étapes',
          subtitle: 'Reprend à la ${quiz.etapes + 1}e',
          onTap: occupe
              ? null
              : () => context.push(
                  Routes.quizSaisie(quiz.id, depart: quiz.etapes + 1),
                ),
        ),

        /*
         * L'essai avant la mise en ligne, et après : c'est le seul moyen de
         * relire ses propres étapes, puisque le quiz publié ne se lit que par
         * la porte des élèves — et qu'un auteur qui la passe apparaîtrait
         * dans ses propres résultats.
         */
        ListItemCard(
          leading: const IconTile(icon: Icons.play_arrow_outlined, size: 44),
          title: 'Essayer',
          onTap: occupe ? null : () => context.push(Routes.quizEssai(quiz.id)),
        ),

        if (!brouillon)
          ListItemCard(
            leading: const IconTile(icon: Icons.insights_outlined, size: 44),
            title: 'Résultats',
            onTap: occupe
                ? null
                : () => context.push(Routes.quizResultats(quiz.id)),
          ),

        const Gap(AppSpacing.md),

        if (enLigne)
          OutlinedButton(
            onPressed: occupe ? null : () => onAgir('retirer'),
            child: Text(
              envoi == 'retirer' ? 'Retrait…' : 'Retirer du catalogue',
            ),
          )
        else
          FilledButton(
            onPressed: occupe ? null : () => onAgir('publier'),
            child: Text(
              envoi == 'publier' ? 'Mise en ligne…' : 'Mettre en ligne',
            ),
          ),

        const Gap(AppSpacing.xl),

        /*
         * La suppression en dernier, et seule.
         *
         * Le serveur la refuse dès qu'un élève a passé le quiz : la cascade de
         * `quiz_attempts` effacerait sa note. Le message rendu dit combien et
         * propose le retrait — on ne devine donc pas ce compte ici.
         */
        if (confirme)
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: occupe ? null : () => onConfirmer(false),
                  child: const Text('Annuler'),
                ),
              ),
              const Gap(AppSpacing.md),
              Expanded(
                child: FilledButton(
                  onPressed: occupe ? null : () => onAgir('supprimer'),
                  child: Text(
                    envoi == 'supprimer' ? 'Suppression…' : 'Supprimer',
                  ),
                ),
              ),
            ],
          )
        else
          TextButton(
            onPressed: occupe ? null : () => onConfirmer(true),
            child: const Text('Supprimer ce quiz'),
          ),
      ],
    );
  }
}
