import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../data/remote/progres_api.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';
import 'progres_providers.dart';

/// Une demande pour rejoindre une classe (20/12, migration 0103).
///
/// Le professeur ou l'école y arrive depuis la notification : le profil de
/// l'élève (prénom et initiale, niveau, ville) et un geste, « Accepter dans
/// la classe ». Le numéro et l'adresse restent cachés, comme partout avant
/// une mise en relation.
final demandeDeGroupeProvider =
    FutureProvider.autoDispose.family<DemandeDeGroupe, String>(
      (ref, id) => ref.watch(progresApiProvider).demandeDeGroupe(id),
    );

class DemandeDeGroupePage extends ConsumerStatefulWidget {
  const DemandeDeGroupePage({super.key, required this.demandeId});

  final String demandeId;

  @override
  ConsumerState<DemandeDeGroupePage> createState() =>
      _DemandeDeGroupePageState();
}

class _DemandeDeGroupePageState extends ConsumerState<DemandeDeGroupePage> {
  bool _envoi = false;
  bool _acceptee = false;
  String? _erreur;

  Future<void> _accepter() async {
    setState(() {
      _envoi = true;
      _erreur = null;
    });
    try {
      await ref.read(progresApiProvider).accepterDemande(widget.demandeId);
      if (mounted) setState(() => _acceptee = true);
    } on ProgresApiException catch (e) {
      if (mounted) setState(() => _erreur = e.message);
    } finally {
      if (mounted) setState(() => _envoi = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final demande = ref.watch(demandeDeGroupeProvider(widget.demandeId));
    final texte = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: const Text('Demande pour rejoindre'),
      ),
      body: SafeArea(
        child: demande.when(
          loading: () => const KitSquelette(cartes: 1, hauteur: 180),
          error: (erreur, _) => ListView(
            padding: AppSpacing.page,
            children: [
              const Gap(AppSpacing.lg),
              InfoBanner(
                tone: StatusTone.warning,
                message: erreur is ProgresApiException
                    ? erreur.message
                    : 'La demande n’a pas pu être lue.',
              ),
            ],
          ),
          data: (d) {
            final acceptee = _acceptee || d.acceptee;
            return ListView(
              padding: AppSpacing.page,
              children: [
                const Gap(AppSpacing.lg),
                if (_erreur != null) ...[
                  InfoBanner(tone: StatusTone.danger, message: _erreur!),
                  const Gap(AppSpacing.md),
                ],
                KitCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(d.eleve, style: texte.titleMedium),
                          ),
                          StatusPill(
                            label: acceptee ? 'Acceptée' : 'En attente',
                            tone: acceptee
                                ? StatusTone.success
                                : StatusTone.warning,
                          ),
                        ],
                      ),
                      const Gap(AppSpacing.xs),
                      Text(
                        'Demande à rejoindre ${d.groupe}.',
                        style: texte.bodyMedium,
                      ),
                      const Gap(AppSpacing.md),
                      Text(
                        'Niveau : ${d.niveau ?? 'non renseigné'}',
                        style: texte.bodyMedium?.copyWith(
                          color: AppColors.textSecondary,
                        ),
                      ),
                      Text(
                        'Ville : ${d.ville ?? 'non renseignée'}',
                        style: texte.bodyMedium?.copyWith(
                          color: AppColors.textSecondary,
                        ),
                      ),
                      const Gap(AppSpacing.md),
                      if (!acceptee)
                        FilledButton(
                          onPressed: _envoi ? null : _accepter,
                          child: Text(
                            _envoi ? 'Un instant…' : 'Accepter dans la classe',
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}
