import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/remote/classe_api.dart';
import '../../providers/core_providers.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';

import '../chat/chat_groups_page.dart' show chatGroupsProvider;

/// Les invitations reçues d'établissements.
///
/// =========================================================================
/// Pourquoi cet écran existe, et pourquoi il manquait
/// =========================================================================
///
/// L'écran de l'école dit au directeur, en toutes lettres : *« Il verra votre
/// invitation dans son application et décide lui-même. »*
///
/// **C'était faux.** La route existait, la ligne `institution_teachers`
/// passait bien en `INVITED`, et le professeur ne voyait rien — jamais. Le
/// directeur, lui, voyait son invitation partie : il aurait attendu une
/// réponse qui ne pouvait pas venir, et conclu que le professeur l'ignore.
///
/// Aucune erreur, nulle part. Une promesse écrite à l'écran, et rien derrière.
///
/// --- Pourquoi la section disparaît quand il n'y a rien ---------------
///
/// Un professeur reçoit une invitation deux fois par an au plus. Un bloc
/// « aucune invitation » serait affiché toute l'année pour un cas qui
/// n'arrive presque jamais, et il pousserait vers le bas ce qu'il vient
/// vraiment faire.
///
/// --- Pourquoi c'est LUI qui décide, et que ça se voit ----------------
///
/// C'est le fond de la chose : une école ne s'approprie pas quelqu'un en
/// tapant son numéro. Les deux boutons ont donc le même poids visuel —
/// « Refuser » n'est pas une sortie discrète en petit gris, c'est une réponse
/// aussi normale que l'autre.
class InvitationsSection extends ConsumerWidget {
  const InvitationsSection({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final liste = ref.watch(invitationsRecuesProvider).valueOrNull ?? const [];
    if (liste.isEmpty) return const SizedBox.shrink();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        KitSectionTitle(
          title: liste.length == 1
              ? 'Une école vous invite'
              : '${liste.length} écoles vous invitent',
        ),
        for (final invitation in liste)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.md),
            child: _Carte(invitation: invitation),
          ),
      ],
    );
  }
}

class _Carte extends ConsumerStatefulWidget {
  const _Carte({required this.invitation});

  final Invitation invitation;

  @override
  ConsumerState<_Carte> createState() => _CarteState();
}

class _CarteState extends ConsumerState<_Carte> {
  bool _occupe = false;
  String? _erreur;

  Future<void> _repondre({required bool accepte}) async {
    setState(() {
      _occupe = true;
      _erreur = null;
    });

    try {
      await ref
          .read(classeApiProvider)
          .repondre(widget.invitation.id, accepte: accepte);
      if (!mounted) return;
      /*
       * On relit la liste plutôt que de retirer la carte sur place.
       *
       * Le serveur est seul à savoir ce qu'il reste : une invitation peut
       * avoir été retirée par l'école entre-temps, et une liste tenue en
       * mémoire afficherait alors une carte morte qu'on toucherait pour rien.
       */
      ref.invalidate(invitationsRecuesProvider);
      // Les groupes de l'école arrivent avec l'acceptation : sans cette
      // relecture, le professeur accepte et ne voit apparaître ses classes
      // qu'au prochain lancement de l'application.
      if (accepte) ref.invalidate(chatGroupsProvider);
    } on ClasseApiException catch (erreur) {
      if (!mounted) return;
      setState(() {
        _occupe = false;
        _erreur = erreur.message;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final invitation = widget.invitation;

    return KitCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const IconTile(
                icon: Icons.school_outlined,
                size: 44,
                tone: StatusTone.info,
              ),
              const Gap(AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      invitation.ecoleNom,
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    if (invitation.ecoleVille.isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text(
                        invitation.ecoleVille,
                        style: const TextStyle(
                          fontSize: 14,
                          color: AppColors.textSecondary,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              if (invitation.recueLe != null)
                MetaText(Fmt.relative(invitation.recueLe!)),
            ],
          ),
          const Gap(AppSpacing.md),

          /*
           * Ce que l'acceptation change, dit avant de la toucher.
           *
           * Rejoindre une école donne accès aux groupes de ses classes — donc
           * à des discussions avec des mineurs. Ce n'est pas un détail
           * administratif, et quelqu'un doit pouvoir refuser en sachant ce
           * qu'il refuse.
           */
          const Text(
            'En acceptant, vous rejoignez cet établissement : vous verrez les '
            'groupes des classes où vous enseignez, et l’école pourra vous '
            'attribuer des matières.',
            style: TextStyle(fontSize: 14, color: AppColors.textSecondary),
          ),

          if (_erreur != null) ...[
            const Gap(AppSpacing.md),
            InfoBanner(tone: StatusTone.warning, message: _erreur!),
          ],

          const Gap(AppSpacing.md),

          // Même poids pour les deux : refuser est une réponse, pas une
          // sortie de secours.
          Row(
            children: [
              Expanded(
                child: FilledButton(
                  onPressed: _occupe ? null : () => _repondre(accepte: true),
                  child: const Text('Accepter'),
                ),
              ),
              const Gap(AppSpacing.md),
              Expanded(
                child: OutlinedButton(
                  onPressed: _occupe ? null : () => _repondre(accepte: false),
                  child: const Text('Refuser'),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
