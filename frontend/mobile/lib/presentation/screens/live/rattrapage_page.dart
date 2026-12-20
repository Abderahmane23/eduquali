import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/remote/live_api.dart';
import '../../providers/core_providers.dart';
import '../../router/app_router.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';

/// Le rattrapage : les séances passées, et où en est leur rediffusion (B3).
///
/// --- Pourquoi cet écran existe -----------------------------------------
///
/// Une coupure de courant pendant le cours est la première raison de rater
/// une séance en Guinée, et elle n'a rien à voir avec l'élève. La
/// rediffusion existait déjà — elle coûte un encodage et du stockage — mais
/// on n'y arrivait que par la preuve de présence d'une séance précise, ou
/// par la grille. Il n'y avait **aucun endroit** où voir ce qu'on avait à
/// rattraper.
///
/// --- Les trois états, et pourquoi on les montre tous --------------------
///
/// Une liste qui ne montrerait que les rediffusions prêtes serait vide juste
/// après le cours — c'est-à-dire au moment où on la consulte. L'élève
/// conclurait qu'il n'y en a pas, et ne reviendrait pas.
class RattrapagePage extends ConsumerStatefulWidget {
  const RattrapagePage({super.key});

  @override
  ConsumerState<RattrapagePage> createState() => _RattrapagePageState();
}

class _RattrapagePageState extends ConsumerState<RattrapagePage> {
  List<SeanceARattraper>? _seances;
  String? _erreur;

  @override
  void initState() {
    super.initState();
    _charger();
  }

  Future<void> _charger() async {
    setState(() => _erreur = null);
    try {
      final seances = await ref.read(liveApiProvider).rattrapage();
      if (!mounted) return;
      setState(() => _seances = seances);
    } catch (erreur) {
      if (!mounted) return;
      // L'écran dit ce qu'il remplaçait : une liste vide et une requête qui
      // a échoué ne se ressemblent pas, et les confondre ferait croire qu'il
      // n'y a rien à rattraper.
      setState(() => _erreur = 'La liste n’a pas pu être lue.');
    }
  }

  @override
  Widget build(BuildContext context) {
    final seances = _seances;

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: const Text('Rattrapage'),
      ),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: _charger,
          child: seances == null && _erreur == null
              ? const Center(child: CircularProgressIndicator())
              : ListView(
                  padding: AppSpacing.page,
                  children: [
                    if (_erreur != null)
                      InfoBanner(
                        tone: StatusTone.warning,
                        message: _erreur!,
                        actionLabel: 'Réessayer',
                        onAction: _charger,
                      )
                    else if (seances!.isEmpty)
                      KitEmpty(
                        icon: Icons.history,
                        message:
                            'Rien à rattraper. Les séances auxquelles vous avez '
                            'une place apparaîtront ici après le cours.',
                        actionLabel: 'Voir les cours en direct',
                        onAction: () => context.push(Routes.live),
                      )
                    else
                      for (final seance in seances) _Ligne(seance: seance),
                  ],
                ),
        ),
      ),
    );
  }
}

class _Ligne extends StatelessWidget {
  const _Ligne({required this.seance});

  final SeanceARattraper seance;

  @override
  Widget build(BuildContext context) {
    /*
     * Trois états, dits en mots.
     *
     * « En préparation » n'est pas « pas de rediffusion », et la couleur
     * seule ne porte jamais le sens : un élève qui voit du gris doit lire
     * pourquoi, et savoir s'il doit revenir.
     */
    final (String etat, StatusTone ton) = switch (seance.etatRediffusion) {
      'READY' => ('Prête', StatusTone.success),
      'RECORDING' || 'TRANSFERRING' => ('En préparation', StatusTone.warning),
      _ => ('Pas d’enregistrement', StatusTone.neutral),
    };

    return ListItemCard(
      leading: const IconTile(icon: Icons.replay_outlined, size: 44),
      title: seance.titre ?? seance.matiere ?? 'Séance',
      subtitle: [
        if (seance.debut != null) Fmt.date(seance.debut!),
        if (seance.niveau != null) seance.niveau!,
      ].join(' · '),
      chips: [StatusPill(label: etat, tone: ton)],
      // Seule une rediffusion prête s'ouvre. Une ligne qui ne fait rien au
      // doigt se lit comme une panne : elle reste donc inerte, et
      // l'étiquette dit pourquoi.
      onTap: seance.disponible
          ? () => context.push(Routes.sessionReplay(seance.id))
          : null,
    );
  }
}
