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
  const InvitationsSection({super.key, this.eleve = false});

  /// Vrai sur l'accueil d'un élève : c'est une classe qu'il rejoint.
  final bool eleve;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final liste = ref
            .watch(eleve ? invitationsEleveProvider : invitationsRecuesProvider)
            .valueOrNull ?? const [];
    if (liste.isEmpty) return const SizedBox.shrink();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        KitSectionTitle(
          title: liste.length == 1
              ? 'Une école vous invite'
              : eleve
              ? '${liste.length} classes vous attendent'
              : '${liste.length} écoles vous invitent',
        ),
        for (final invitation in liste)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.md),
            child: _Carte(invitation: invitation, eleve: eleve),
          ),
      ],
    );
  }
}

class _Carte extends ConsumerStatefulWidget {
  const _Carte({required this.invitation, required this.eleve});

  final Invitation invitation;
  final bool eleve;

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
          .repondre(widget.invitation.id, accepte: accepte, eleve: widget.eleve);
      if (!mounted) return;
      /*
       * On relit la liste plutôt que de retirer la carte sur place.
       *
       * Le serveur est seul à savoir ce qu'il reste : une invitation peut
       * avoir été retirée par l'école entre-temps, et une liste tenue en
       * mémoire afficherait alors une carte morte qu'on toucherait pour rien.
       */
      ref.invalidate(
        widget.eleve ? invitationsEleveProvider : invitationsRecuesProvider,
      );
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

  /// « 10e année A · Conakry » : la classe d'abord, c'est elle qu'on rejoint.
  String _sousTitre(Invitation i) => [
    if (widget.eleve && i.classe.isNotEmpty) i.classe,
    if (i.ecoleVille.isNotEmpty) i.ecoleVille,
  ].join(' · ');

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
                    if (_sousTitre(invitation).isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text(
                        _sousTitre(invitation),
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
          Text(
            widget.eleve
                // La même phrase que sur le site : rejoindre donne à l'école
                // la présence de l'élève, et cela se dit avant d'accepter.
                ? 'En rejoignant la classe, vous entrez dans son groupe, et '
                      'votre école voit votre présence aux cours de ses '
                      'professeurs.'
                : 'En acceptant, vous rejoignez cet établissement : vous '
                      'verrez les groupes des classes où vous enseignez, et '
                      'l’école pourra vous attribuer des matières.',
            style: const TextStyle(
              fontSize: 14,
              color: AppColors.textSecondary,
            ),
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
                  child: Text(widget.eleve ? 'Rejoindre' : 'Accepter'),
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
