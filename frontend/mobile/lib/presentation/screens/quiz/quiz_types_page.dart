import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../widgets/common.dart';
import '../../widgets/interactions.dart';
import '../../widgets/kit.dart';

/// Les types de quiz, en boutons empilés (lot 13, 30/10).
///
/// --- Pourquoi les types à venir sont AFFICHÉS, et grisés -----------------
///
/// Un seul type existe aujourd'hui : « Question – réponses ». Une liste à un
/// seul élément n'est pas une liste — c'est un bouton, et on se demande
/// pourquoi il a fallu un écran pour lui.
///
/// Les suivants sont donc nommés et inertes. Cela coûte deux lignes et dit
/// deux choses utiles : que ce n'est pas tout ce qu'il y aura, et à quoi
/// s'attendre. Un professeur qui cherche un vrai/faux voit qu'il arrive au
/// lieu de conclure qu'il n'existe pas.
///
/// Et c'est réversible sans dette : chacun devient actif en ôtant son
/// `disponible: false`.
class QuizTypesPage extends StatelessWidget {
  const QuizTypesPage({super.key});

  /// Le premier est celui qui marche. Les trois autres sont des intentions,
  /// pas des promesses datées — aucune n'affiche d'échéance, parce qu'une
  /// échéance manquée est pire qu'un silence.
  static const _types = <_TypeDeQuiz>[
    _TypeDeQuiz(
      code: 'QA',
      titre: 'Question – réponses',
      quoi: 'Une question, plusieurs réponses, une ou plusieurs vraies.',
      exemple: 'Quel est ce drapeau ? Combien font 7 × 8 ?',
      icone: Icons.quiz_outlined,
    ),
    _TypeDeQuiz(
      code: 'TF',
      titre: 'Vrai ou faux',
      quoi: 'Une affirmation, deux réponses.',
      icone: Icons.rule_outlined,
      disponible: false,
    ),
    _TypeDeQuiz(
      code: 'ORDER',
      titre: 'Remettre dans l’ordre',
      quoi: 'Des événements à replacer sur une frise.',
      icone: Icons.swap_vert_outlined,
      disponible: false,
    ),
    _TypeDeQuiz(
      code: 'MATCH',
      titre: 'Associer deux colonnes',
      quoi: 'Un mot, sa définition.',
      icone: Icons.compare_arrows_outlined,
      disponible: false,
    ),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: const Text('Créer un quiz'),
      ),
      body: SafeArea(
        child: ListView(
          padding: AppSpacing.page,
          children: [
            const Text(
              'Quel genre de quiz veux-tu créer ?',
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.w800,
                color: AppColors.textPrimary,
              ),
            ),
            const Gap(AppSpacing.xs),
            const Text(
              'Tes élèves le retrouveront dans leur compte, et au catalogue.',
              style: TextStyle(fontSize: 16, color: AppColors.textSecondary),
            ),
            const Gap(AppSpacing.xl),

            for (final type in _types) ...[
              _BoutonType(type: type),
              const Gap(AppSpacing.md),
            ],
          ],
        ),
      ),
    );
  }
}

class _TypeDeQuiz {
  const _TypeDeQuiz({
    required this.code,
    required this.titre,
    required this.quoi,
    required this.icone,
    this.exemple,
    this.disponible = true,
  });

  final String code;
  final String titre;
  final String quoi;
  final IconData icone;

  /// Un exemple concret, quand le nom du type ne suffit pas à se le
  /// représenter. « Question – réponses » est abstrait ; « Quel est ce
  /// drapeau ? » ne l'est pas.
  final String? exemple;

  final bool disponible;
}

class _BoutonType extends StatelessWidget {
  const _BoutonType({required this.type});

  final _TypeDeQuiz type;

  @override
  Widget build(BuildContext context) {
    final actif = type.disponible;

    return Semantics(
      button: actif,
      enabled: actif,
      label: actif ? type.titre : '${type.titre}, indisponible',
      child: Opacity(
        // On grise sans effacer : le nom doit rester lisible, c'est tout son
        // intérêt. 0.55 garde le titre au-dessus du contraste minimal de la
        // charte sur `papier`.
        opacity: actif ? 1 : 0.55,
        child: KitCard(
          child: Pressable(
            onTap: actif
                ? () => context.push('/quiz/nouveau?type=${type.code}')
                : null,
            child: Row(
              children: [
                IconTile(icon: type.icone, size: 44),
                const Gap(AppSpacing.md),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        type.titre,
                        style: const TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w700,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        type.quoi,
                        style: const TextStyle(
                          fontSize: 14,
                          color: AppColors.textSecondary,
                        ),
                      ),
                      if (type.exemple != null) ...[
                        const SizedBox(height: AppSpacing.xs),
                        Text(
                          type.exemple!,
                          style: const TextStyle(
                            fontSize: 14,
                            fontStyle: FontStyle.italic,
                            color: AppColors.textTertiary,
                          ),
                        ),
                      ],
                      if (!actif) ...[
                        const SizedBox(height: AppSpacing.xs),
                        const StatusPill(
                          label: 'Indisponible',
                          tone: StatusTone.neutral,
                        ),
                      ],
                    ],
                  ),
                ),
                if (actif)
                  const Icon(
                    Icons.chevron_right,
                    color: AppColors.textTertiary,
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
