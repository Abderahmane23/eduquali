import 'package:flutter/material.dart';

import '../../../core/utils/formatters.dart';
import '../../../domain/usecases/subscription_rules.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';
import 'formule_page.dart';

/// Propose l'abonnement au moment où il manque.
///
/// Demandé là où le geste est refusé, et non à l'avance : une personne qui
/// vient d'essayer de contacter un professeur sait exactement ce qu'elle
/// achète. La même feuille demandée sur un écran d'accueil ne répond à
/// aucune question qu'on se pose encore.
///
/// [required] est la formule minimale qui ouvre la fonction ; [because] dit
/// en une ligne pourquoi on la propose maintenant.
///
/// --- Choisir n'est pas payer -------------------------------------------
///
/// Jusqu'au 14/12, toucher une formule ici l'écrivait dans la base du
/// téléphone, sans paiement, et la feuille rendait « souscrit ». Elle ne fait
/// plus que le choix : le paiement se passe sur [FormulePage], et c'est son
/// résultat — la formule **posée par le serveur** — que cette fonction rend.
Future<bool> showSubscriptionSheet(
  BuildContext context, {
  required SubscriptionPlan required,
  required String because,
}) async {
  final choisie = await showModalBottomSheet<SubscriptionPlan>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (_) => _SubscriptionSheet(required: required, because: because),
  );
  if (choisie == null || !context.mounted) return false;

  final posee = await Navigator.of(context).push<bool>(
    MaterialPageRoute(builder: (_) => FormulePage(formule: choisie)),
  );
  return posee ?? false;
}

/// Ce qu'une formule ouvre, en une ligne, **lu dans les règles**.
///
/// La feuille portait « Tout Pro, plus la mise en avant » et « Contact direct,
/// messagerie et favoris » : l'offre du 24/09, sous des noms qui n'existent
/// plus. On vendait Découverte avec la description d'autre chose. Composer la
/// ligne depuis les quotas empêche que cela revienne — un quota qui change ici
/// change la phrase.
String ceQuOuvre(SubscriptionPlan plan) {
  final quotas = quotasDe(plan);
  final cours = quotas[Ressource.cours]!;
  final direct = quotas[Ressource.direct]!;
  if (cours.max == null && direct.max == null) {
    return 'Cours, directs et assistant sans limite';
  }
  return '${cours.max} cours enregistrés et ${direct.max} cours en direct '
      '${periodeEnMots(cours.periode)}';
}

class _SubscriptionSheet extends StatelessWidget {
  const _SubscriptionSheet({required this.required, required this.because});

  final SubscriptionPlan required;
  final String because;

  /// Les formules qui ouvrent la fonction : inutile de proposer celles qui
  /// ne la débloquent pas — elles feraient payer pour rien.
  List<SubscriptionPlan> get _offres => [
    for (final p in SubscriptionPlan.values)
      if (p != SubscriptionPlan.free && p.covers(required)) p,
  ];

  @override
  Widget build(BuildContext context) => SafeArea(
    child: Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.lg,
        0,
        AppSpacing.lg,
        AppSpacing.lg,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const SheetHeader(title: 'Choisir un abonnement'),
          Text(
            because,
            style: const TextStyle(
              fontSize: 16,
              height: 1.5,
              color: AppColors.textSecondary,
            ),
          ),
          const Gap(AppSpacing.lg),

          for (final plan in _offres) ...[
            KitCard(
              onTap: () => Navigator.of(context).pop(plan),
              child: Row(
                children: [
                  IconTile(
                    icon: plan == SubscriptionPlan.master
                        ? Icons.workspace_premium_outlined
                        : Icons.verified_outlined,
                    tone: plan == SubscriptionPlan.master
                        ? StatusTone.warning
                        : StatusTone.primary,
                    size: 44,
                  ),
                  const SizedBox(width: AppSpacing.md),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Text(
                              plan.label,
                              style: const TextStyle(
                                fontSize: 17,
                                fontWeight: FontWeight.w700,
                                color: AppColors.textPrimary,
                              ),
                            ),
                            if (plan == SubscriptionPlan.recommended) ...[
                              const SizedBox(width: AppSpacing.sm),
                              const StatusPill(
                                label: 'Le plus choisi',
                                tone: StatusTone.primary,
                              ),
                            ],
                          ],
                        ),
                        const SizedBox(height: 2),
                        Text(
                          ceQuOuvre(plan),
                          style: const TextStyle(
                            fontSize: 14,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  MoneyText(
                    Fmt.money(plan.monthlyPriceGnf),
                    suffix: '/$joursParAchat j',
                  ),
                ],
              ),
            ),
            const Gap(AppSpacing.md),
          ],

          const Gap(AppSpacing.xs),
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Plus tard'),
          ),
        ],
      ),
    ),
  );
}
