import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:phosphor_icons/phosphor_icons.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../data/remote/progres_api.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';
import 'progres_providers.dart';

/// Le rapport de la semaine, à envoyer aux parents (20/12), façon uLesson.
///
/// Le parent n'a pas de compte : il reçoit un lien. Le message se copie et se
/// colle dans WhatsApp — la convention de l'application, qui n'embarque ni
/// `url_launcher` ni `share_plus`. Le SMS viendra quand Nimba sera branché.
class RapportPage extends ConsumerWidget {
  const RapportPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final rapport = ref.watch(rapportProvider);
    final texte = Theme.of(context).textTheme;

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: const Text('Le rapport de la semaine'),
      ),
      body: SafeArea(
        child: rapport.when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (erreur, _) => ListView(
            padding: AppSpacing.page,
            children: [
              const Gap(AppSpacing.lg),
              InfoBanner(
                tone: StatusTone.warning,
                message: erreur is ProgresApiException
                    ? erreur.message
                    : 'Le rapport n’a pas pu être préparé.',
              ),
            ],
          ),
          data: (r) => ListView(
            padding: AppSpacing.page,
            children: [
              const Gap(AppSpacing.lg),
              KitCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'SEMAINE ${r.periode.toUpperCase()}',
                      style: texte.labelMedium?.copyWith(
                        color: AppColors.crayon,
                        letterSpacing: 0.8,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    for (final ligne in r.lignes)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 6),
                        child: Text('• $ligne', style: texte.bodyLarge),
                      ),
                  ],
                ),
              ),
              const Gap(AppSpacing.lg),
              FilledButton.icon(
                icon: const PhosphorIcon(PhosphorIconsDuotone.copy, size: 20),
                label: const Text('Copier le message pour WhatsApp'),
                onPressed: () async {
                  await Clipboard.setData(ClipboardData(text: r.message));
                  if (!context.mounted) return;
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text(
                        'Message copié : collez-le dans WhatsApp pour vos parents.',
                      ),
                    ),
                  );
                },
              ),
              const Gap(AppSpacing.md),
              Text(
                'Vos parents voient ce rapport sans compte, par le lien du message.',
                style: texte.bodySmall,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
