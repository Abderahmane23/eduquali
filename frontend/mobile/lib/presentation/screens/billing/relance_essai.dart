import 'package:flutter/material.dart';

import '../../../domain/usecases/subscription_rules.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';
import 'subscription_sheet.dart';

/// Le rappel de fin d'essai : une fois par jour, les dix derniers jours.
///
/// --- Ce qui manquait ---------------------------------------------------
///
/// `relanceDue` existait, éprouvée ici comme sur le serveur, et n'avait aucun
/// appelant. Pendant les dix derniers jours de l'essai personne n'était
/// prévenu de rien, et le 61ᵉ jour arrivait comme une panne : un cours qui ne
/// s'ouvre plus, sans qu'on ait jamais lu le mot « essai ».
///
/// --- Pourquoi c'est le serveur qui décide ------------------------------
///
/// Le jour du dernier rappel vit en base. Trois appareils sont autorisés par
/// compte : retenu sur l'appareil, le rappel paraîtrait trois fois le même
/// jour, et un téléphone mal réglé le verrait deux fois ou jamais. Cet écran
/// affiche ce que le serveur a dit, puis lui dit qu'il a été vu.
///
/// --- Deux réponses, toutes deux aimables -------------------------------
///
/// « Voir les formules » et « Plus tard » — jamais « Non ». Les deux, comme
/// le geste de fermer la feuille, marquent le rappel vu pour aujourd'hui :
/// il revient demain, pas dans dix minutes.
///
/// [vu] est appelé une fois, quelle que soit la sortie.
Future<void> montrerLaRelance(
  BuildContext context, {
  required int jours,
  required Future<void> Function() vu,
}) async {
  final voir = await showModalBottomSheet<bool>(
    context: context,
    showDragHandle: true,
    builder: (feuille) => SafeArea(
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
            SheetHeader(title: titreDeLaRelance(jours)),
            const Text(
              phraseDeLaRelance,
              style: TextStyle(
                fontSize: 16,
                height: 1.5,
                color: AppColors.textSecondary,
              ),
            ),
            const Gap(AppSpacing.lg),
            SizedBox(
              height: 56,
              child: FilledButton(
                onPressed: () => Navigator.of(feuille).pop(true),
                style: FilledButton.styleFrom(shape: const StadiumBorder()),
                child: const Text('Voir les abonnements'),
              ),
            ),
            const Gap(AppSpacing.xs),
            TextButton(
              onPressed: () => Navigator.of(feuille).pop(false),
              child: const Text('Plus tard'),
            ),
          ],
        ),
      ),
    ),
  );

  // S'il se perd, le rappel reparaît une fois de plus aujourd'hui : c'est le
  // bon sens de l'erreur.
  await vu();

  if (voir != true || !context.mounted) return;
  await showSubscriptionSheet(
    context,
    // La moins chère d'abord : la feuille montre aussi celle du dessus.
    required: SubscriptionPlan.pro,
    because: phraseDeLaRelance,
  );
}
