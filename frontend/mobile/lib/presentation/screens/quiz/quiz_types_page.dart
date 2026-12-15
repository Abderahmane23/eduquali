import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../widgets/common.dart';
import '../../widgets/interactions.dart';
import '../../widgets/kit.dart';

/// Les types de quiz, en boutons empilés (lot 13, 30/10).
///
/// --- Les quatre sont actifs depuis le 14/12 ------------------------------
///
/// Trois d'entre eux ont été nommés ici et grisés pendant six semaines, avec
/// cette note : « c'est réversible sans dette — chacun devient actif en ôtant
/// son `disponible: false` ». C'était vrai de cet écran, et de lui seul : il
/// a fallu élargir `quizzes.kind`, ajouter le vis-à-vis d'un appariement,
/// apprendre à `corriger_etape` que son tableau est parfois une suite, et
/// écrire la saisie et le passage des trois.
///
/// `disponible` a été retiré avec eux : un paramètre que rien ne passe est du
/// code mort, et l'analyseur le dit. Le prochain type le remettra en deux
/// lignes, et il reprendra le même état — nommé et inerte vaut mieux
/// qu'absent. Un professeur qui cherchait un vrai/faux voyait qu'il arrivait,
/// au lieu de conclure qu'il n'existait pas.
class QuizTypesPage extends StatelessWidget {
  const QuizTypesPage({super.key});

  /// Les quatre, et ce que chacun demande à l'élève.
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
      exemple: 'La Guinée a obtenu son indépendance en 1958.',
      icone: Icons.rule_outlined,
    ),
    _TypeDeQuiz(
      code: 'ORDER',
      titre: 'Remettre dans l’ordre',
      quoi: 'Des événements à replacer sur une frise.',
      exemple: 'Les étapes de la photosynthèse, dans l’ordre.',
      icone: Icons.swap_vert_outlined,
    ),
    _TypeDeQuiz(
      code: 'MATCH',
      titre: 'Associer deux colonnes',
      quoi: 'Un mot, sa définition.',
      exemple: 'Conakry – Guinée, Bamako – Mali.',
      icone: Icons.compare_arrows_outlined,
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
              'Quel genre de quiz voulez-vous créer ?',
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.w800,
                color: AppColors.textPrimary,
              ),
            ),
            const Gap(AppSpacing.xs),
            const Text(
              'Vos élèves le retrouveront dans leur compte, et au catalogue.',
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
  });

  final String code;
  final String titre;
  final String quoi;
  final IconData icone;

  /// Un exemple concret, quand le nom du type ne suffit pas à se le
  /// représenter. « Question – réponses » est abstrait ; « Quel est ce
  /// drapeau ? » ne l'est pas.
  final String? exemple;
}

class _BoutonType extends StatelessWidget {
  const _BoutonType({required this.type});

  final _TypeDeQuiz type;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: type.titre,
      child: KitCard(
        child: Pressable(
          onTap: () => context.push('/quiz/nouveau?type=${type.code}'),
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
                  ],
                ),
              ),
              const Icon(Icons.chevron_right, color: AppColors.textTertiary),
            ],
          ),
        ),
      ),
    );
  }
}
