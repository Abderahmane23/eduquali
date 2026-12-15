import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../data/remote/quiz_api.dart';
import '../../providers/core_providers.dart';
import '../../widgets/common.dart';
import '../../widgets/interactions.dart';
import '../../widgets/kit.dart';

/// Après « Terminer » : tester, ou lancer (lot 13, d'après le croquis).
///
/// =========================================================================
/// Ce que « lancer » veut dire ici — et l'autre lecture possible
/// =========================================================================
///
/// La demande dit « un écran avec *tester le quiz* et *lancer le quiz* », sans
/// définir les deux mots. Deux lectures tenaient :
///
///   1. **lancer = publier.** Le quiz entre au catalogue et dans le compte
///      des élèves, et chacun le passe quand il veut ;
///   2. **lancer = une séance en direct**, à la manière d'un Kahoot : le
///      professeur ouvre une session, les élèves rejoignent, tout le monde
///      répond à la même étape en même temps, et un classement s'affiche.
///
/// **C'est (1) qui est fait**, pour deux raisons :
///
///   * la demande dit aussi « le quiz apparaît dans le compte des élèves, et
///     au catalogue dans une section quiz gratuits ». C'est une description de
///     publication : un quiz en direct ne vit pas dans un catalogue, il vit
///     pendant six minutes ;
///   * (2) est un autre produit — une table de sessions, un canal temps réel,
///     une synchronisation des étapes, un classement. L'inventer sur la base
///     d'un mot serait construire la moitié d'une chose que personne n'a
///     demandée.
///
/// Si c'était (2) qui était voulu, rien ici n'est à jeter : la création, le
/// passage et la correction servent dans les deux cas. Seul cet écran et une
/// table de séances s'ajouteraient.
class QuizLancerPage extends ConsumerStatefulWidget {
  const QuizLancerPage({super.key, required this.quizId, this.etapes = 0});

  final String quizId;

  /// Combien d'étapes ont été enregistrées, passé par l'écran de saisie. Zéro
  /// quand on arrive par un autre chemin — on ne l'affiche alors pas plutôt
  /// que d'afficher « 0 étape », qui serait faux.
  final int etapes;

  @override
  ConsumerState<QuizLancerPage> createState() => _QuizLancerPageState();
}

class _QuizLancerPageState extends ConsumerState<QuizLancerPage> {
  bool _occupe = false;
  bool _publie = false;
  String? _erreur;

  Future<void> _lancer() async {
    setState(() {
      _occupe = true;
      _erreur = null;
    });

    try {
      await ref.read(quizApiProvider).publier(widget.quizId);
      if (!mounted) return;
      setState(() {
        _occupe = false;
        _publie = true;
      });
    } on QuizApiException catch (erreur) {
      if (!mounted) return;
      setState(() {
        _occupe = false;
        /*
         * Le rang de l'étape fautive, quand le serveur le donne.
         *
         * `publier_quiz` refuse une étape qui n'a pas au moins deux réponses
         * dont une vraie — et c'est le défaut qu'un auteur ne peut pas voir
         * seul. Lui dire « l'étape 3 » plutôt que « quelque chose manque »
         * est la différence entre corriger et relire les huit.
         */
        _erreur = erreur.etape != null
            ? '${erreur.message} Revenez à l’étape ${erreur.etape}.'
            : erreur.message;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: const Text('Votre quiz'),
      ),
      body: SafeArea(
        child: ListView(
          padding: AppSpacing.page,
          children: [
            KitCard(
              color: _publie ? AppColors.successSurface : AppColors.infoSurface,
              child: Row(
                children: [
                  Icon(
                    _publie ? Icons.check_circle_outline : Icons.save_outlined,
                    color: _publie ? AppColors.success : AppColors.primary,
                  ),
                  const Gap(AppSpacing.md),
                  Expanded(
                    child: Text(
                      _publie
                          ? 'Votre quiz est en ligne. Il apparaît maintenant '
                                'dans le compte de vos élèves et au catalogue, '
                                'dans la section des quiz gratuits.'
                          : widget.etapes > 0
                          ? 'Enregistré : ${widget.etapes} '
                                '${widget.etapes == 1 ? 'étape' : 'étapes'}. '
                                'Rien n’est encore visible par vos élèves.'
                          : 'Enregistré. Rien n’est encore visible par vos '
                                'élèves.',
                      style: const TextStyle(
                        fontSize: 16,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const Gap(AppSpacing.xl),

            _GrosBouton(
              icone: Icons.play_circle_outline,
              titre: 'Tester le quiz',
              quoi:
                  'Passez-le comme un élève le passera. Rien n’est compté, '
                  'et personne d’autre ne le voit.',
              onTap: _occupe
                  ? null
                  : () => context.push('/quiz/${widget.quizId}/essai'),
            ),
            const Gap(AppSpacing.md),

            _GrosBouton(
              icone: _publie
                  ? Icons.visibility_outlined
                  : Icons.rocket_launch_outlined,
              titre: _publie ? 'Voir au catalogue' : 'Lancer le quiz',
              quoi: _publie
                  ? 'Il est déjà en ligne.'
                  // On dit ce que le bouton fait, et non « lancer » tout
                  // court : un mot qui peut vouloir dire « publier » ou
                  // « démarrer une séance » n'informe personne.
                  : 'Le publier : vos élèves le trouveront dans leur compte '
                        'et au catalogue, et le passeront quand ils veulent.',
              ton: StatusTone.success,
              onTap: _occupe
                  ? null
                  : _publie
                  ? () => context.push('/quiz')
                  : _lancer,
            ),

            if (_occupe) ...[
              const Gap(AppSpacing.lg),
              const Center(child: CircularProgressIndicator()),
            ],

            if (_erreur != null) ...[
              const Gap(AppSpacing.lg),
              InfoBanner(tone: StatusTone.warning, message: _erreur!),
            ],

            const Gap(AppSpacing.xl),
            const Text(
              'Un quiz publié reste modifiable : vos élèves verront la '
              'nouvelle version la prochaine fois qu’ils l’ouvriront.',
              style: TextStyle(fontSize: 14, color: AppColors.textSecondary),
            ),
          ],
        ),
      ),
    );
  }
}

/// Un bouton plein écran : une icône, un titre, et ce qu'il fait.
///
/// Les deux actions de cet écran sont irréversibles à des degrés différents —
/// l'une ne fait rien d'observable, l'autre rend le quiz public. Les écrire de
/// la même taille sans dire ce qu'elles font ferait toucher la seconde en
/// croyant toucher la première.
class _GrosBouton extends StatelessWidget {
  const _GrosBouton({
    required this.icone,
    required this.titre,
    required this.quoi,
    required this.onTap,
    this.ton = StatusTone.primary,
  });

  final IconData icone;
  final String titre;
  final String quoi;
  final VoidCallback? onTap;
  final StatusTone ton;

  @override
  Widget build(BuildContext context) {
    final actif = onTap != null;

    return Opacity(
      opacity: actif ? 1 : 0.55,
      child: KitCard(
        child: Pressable(
          onTap: onTap,
          child: Row(
            children: [
              IconTile(icon: icone, size: 48, tone: ton),
              const Gap(AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      titre,
                      style: const TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      quoi,
                      style: const TextStyle(
                        fontSize: 14,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
