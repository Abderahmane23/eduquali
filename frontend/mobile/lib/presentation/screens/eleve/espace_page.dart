import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/storage/garde_hors_ligne.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../domain/usecases/telechargement.dart';
import '../../providers/core_providers.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';

/// L'espace pris par les cours gardés sur le téléphone (A7).
///
/// --- Pourquoi cet écran existe -----------------------------------------
///
/// Parce qu'une application qui remplit un téléphone sans jamais dire
/// combien, ni comment reprendre la place, est une application qu'on
/// désinstalle. Sur un appareil de 16 Go — le plus répandu ici — trois
/// cours gardés pèsent plus que toutes les photos de l'année.
///
/// --- Ce que « Libérer l'espace » ne touche pas --------------------------
///
/// Les fichiers qu'un professeur a filmés et qui ne sont pas encore partis
/// au serveur : ce sont les **seules copies de son travail**. C'est la même
/// règle que la purge du septième jour, et c'est pourquoi le bouton annonce
/// la place vraiment libérable et non le total — promettre 420 Mo puis en
/// rendre 300 fait croire à une panne.
class EspacePage extends ConsumerStatefulWidget {
  const EspacePage({super.key});

  @override
  ConsumerState<EspacePage> createState() => _EspacePageState();
}

class _EspacePageState extends ConsumerState<EspacePage> {
  List<FichierGarde>? _fichiers;
  bool _occupe = false;
  String? _mot;

  @override
  void initState() {
    super.initState();
    _relire();
  }

  Future<void> _relire() async {
    final fichiers = await ref
        .read(courseContentRepositoryProvider)
        .fichiersGardes(GardeHorsLigne());
    if (!mounted) return;
    setState(() => _fichiers = fichiers);
  }

  Future<void> _liberer() async {
    setState(() {
      _occupe = true;
      _mot = null;
    });
    try {
      final bilan = await ref
          .read(courseContentRepositoryProvider)
          .purgerLesCopies();
      if (!mounted) return;
      setState(
        () => _mot = bilan.gardes > 0
            // Le dire, sinon le professeur croit que tout est parti et
            // refilme son cours.
            ? '${bilan.effaces} cours effacés. ${bilan.gardes} fichier'
                  '${bilan.gardes > 1 ? 's sont gardés' : ' est gardé'} : '
                  'il n’est pas encore parti au serveur.'
            : '${bilan.effaces} cours effacés.',
      );
      await _relire();
    } finally {
      if (mounted) setState(() => _occupe = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final fichiers = _fichiers;

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: const Text('Espace sur le téléphone'),
      ),
      body: SafeArea(
        child: fichiers == null
            ? const Center(child: CircularProgressIndicator())
            : RefreshIndicator(
                onRefresh: _relire,
                child: ListView(
                  padding: AppSpacing.page,
                  children: [
                    KitCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            placeLisible(placeOccupee(fichiers)),
                            style: Theme.of(context).textTheme.displaySmall,
                          ),
                          const Gap(AppSpacing.xs),
                          MetaText(
                            fichiers.isEmpty
                                ? rienDeGarde
                                : '${fichiers.length} cours gardé'
                                      '${fichiers.length > 1 ? 's' : ''} sur ce '
                                      'téléphone.',
                          ),
                        ],
                      ),
                    ),

                    if (_mot != null) ...[
                      const Gap(AppSpacing.lg),
                      InfoBanner(tone: StatusTone.neutral, message: _mot!),
                    ],

                    if (fichiers.isNotEmpty) ...[
                      const Gap(AppSpacing.section),
                      const KitSectionTitle(title: 'Ce qui est gardé'),
                      for (final fichier in fichiers)
                        ListItemCard(
                          leading: const IconTile(
                            icon: Icons.download_done_outlined,
                            size: 44,
                          ),
                          title: fichier.titre,
                          chips: [
                            StatusPill(
                              label: etiquetteGardee(fichier.octets),
                              tone: StatusTone.neutral,
                            ),
                            // Le dire ici, et pas seulement au moment où le
                            // bouton n'efface pas tout : sinon on appuie, on
                            // voit un fichier résister, et on recommence.
                            if (!fichier.recuperable)
                              const StatusPill(
                                label: 'Pas encore envoyé',
                                tone: StatusTone.warning,
                              ),
                          ],
                        ),

                      const Gap(AppSpacing.lg),
                      if (placeLiberable(fichiers) > 0)
                        FilledButton(
                          onPressed: _occupe ? null : _liberer,
                          child: Text(
                            _occupe
                                ? 'Effacement…'
                                : 'Libérer '
                                      '${placeLisible(placeLiberable(fichiers))}',
                          ),
                        )
                      else
                        const InfoBanner(
                          tone: StatusTone.neutral,
                          message:
                              'Rien à libérer : ces fichiers ne sont pas '
                              'encore partis au serveur, et ce sont les '
                              'seules copies.',
                        ),
                      const Gap(AppSpacing.md),
                      const MetaText(
                        'Un cours effacé se regarde toujours avec le réseau, '
                        'et se garde à nouveau quand vous voulez.',
                      ),
                    ],
                  ],
                ),
              ),
      ),
    );
  }
}
