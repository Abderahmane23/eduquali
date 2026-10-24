import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:video_player/video_player.dart';

import '../../../data/remote/live_api.dart';
import '../../providers/core_providers.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';

/// L'aperçu d'un cours en direct : ses quinze premières minutes.
///
/// --- Ce qu'on a décidé, et ce qu'on a refusé ----------------------------
///
/// Le lot 3 demandait « direct public 15 min ». Lu au pied de la lettre, cela
/// fait entrer un compte gratuit **dans la salle** pendant un quart d'heure —
/// avec les prénoms des élèves inscrits à l'écran et leur fil de questions.
///
/// Refusé le 23/10. Ce sont les quinze premières minutes de
/// l'**enregistrement** qui deviennent publiques, après la séance. Personne
/// d'inconnu n'est jamais dans la salle, et ce qu'un visiteur voit est ce que
/// le professeur a enseigné.
///
/// --- Pourquoi l'extrait d'une autre séance ------------------------------
///
/// Celle qu'on s'apprête à réserver n'a pas eu lieu : elle n'a aucun
/// enregistrement. L'extrait vient donc de la dernière séance terminée du
/// même cours, et **l'écran le dit** — « extrait d'une séance précédente ».
/// Le laisser croire qu'il s'agit de mardi prochain serait une petite
/// tromperie, et c'est la première qu'une famille rencontrerait.
///
/// --- Pourquoi rien ne se charge avant qu'on le demande -----------------
///
/// Les données se paient au mégaoctet, et la grille des directs liste dix
/// séances. Un aperçu lancé par carte coûterait de l'argent à quelqu'un qui
/// n'a encore rien réservé. Le bouton dit ce qu'il va chercher ; c'est le
/// doigt qui déclenche.
class ApercuDuDirectBouton extends ConsumerStatefulWidget {
  const ApercuDuDirectBouton({super.key, required this.courseId});

  final String courseId;

  @override
  ConsumerState<ApercuDuDirectBouton> createState() =>
      _ApercuDuDirectBoutonState();
}

class _ApercuDuDirectBoutonState extends ConsumerState<ApercuDuDirectBouton> {
  bool _cherche = false;

  Future<void> _ouvrir() async {
    if (_cherche) return;
    setState(() => _cherche = true);

    final apercu = await ref
        .read(liveApiProvider)
        .apercuDuCours(widget.courseId);
    if (!mounted) return;
    setState(() => _cherche = false);

    if (apercu == null) {
      /*
       * Trois raisons mènent ici, et aucune n'est une panne : le cours n'a
       * pas encore de séance enregistrée, le découpage est en cours, ou le
       * réseau a coupé. Les distinguer demanderait au serveur de dire
       * laquelle, et aucune des trois ne change ce qu'on peut faire.
       */
      ScaffoldMessenger.of(context)
        ..clearSnackBars()
        ..showSnackBar(
          const SnackBar(
            content: Text(
              'Aucun aperçu pour ce cours pour l’instant. Il en aura un '
              'après la prochaine séance.',
            ),
          ),
        );
      return;
    }

    if (!mounted) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.papier,
      builder: (feuille) => _Feuille(apercu: apercu),
    );
  }

  @override
  Widget build(BuildContext context) => OutlinedButton.icon(
    onPressed: _ouvrir,
    icon: Icon(
      _cherche ? Icons.hourglass_empty : Icons.play_circle_outline,
      size: 18,
    ),
    // La durée est annoncée : quinze minutes de vidéo se décident, surtout
    // quand elles se paient au mégaoctet.
    label: Text(_cherche ? 'Chargement' : 'Aperçu · 15 min'),
  );
}

/// La feuille qui joue l'extrait.
class _Feuille extends StatefulWidget {
  const _Feuille({required this.apercu});

  final ApercuDuDirect apercu;

  @override
  State<_Feuille> createState() => _FeuilleState();
}

class _FeuilleState extends State<_Feuille> {
  VideoPlayerController? _lecteur;

  @override
  void initState() {
    super.initState();
    _demarrer();
  }

  @override
  void dispose() {
    _lecteur?.dispose();
    super.dispose();
  }

  Future<void> _demarrer() async {
    final lecteur = VideoPlayerController.networkUrl(
      Uri.parse(widget.apercu.url),
    );
    try {
      await lecteur.initialize();
      if (!mounted) {
        await lecteur.dispose();
        return;
      }
      setState(() => _lecteur = lecteur);
      await lecteur.play();
    } catch (_) {
      await lecteur.dispose();
      if (mounted) Navigator.of(context).pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    final lecteur = _lecteur;

    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ClipRRect(
              borderRadius: AppRadius.card,
              child: AspectRatio(
                aspectRatio: 16 / 9,
                child: ColoredBox(
                  color: Colors.black,
                  child: lecteur != null && lecteur.value.isInitialized
                      ? Stack(
                          alignment: Alignment.center,
                          children: [
                            Center(
                              child: AspectRatio(
                                aspectRatio: lecteur.value.aspectRatio,
                                child: VideoPlayer(lecteur),
                              ),
                            ),
                            Positioned(
                              left: 0,
                              right: 0,
                              bottom: 0,
                              child: VideoProgressIndicator(
                                lecteur,
                                allowScrubbing: true,
                                colors: const VideoProgressColors(
                                  playedColor: AppColors.surligneur,
                                  bufferedColor: Colors.white24,
                                  backgroundColor: Colors.white12,
                                ),
                              ),
                            ),
                          ],
                        )
                      // Pas d'animation d'attente : la feuille vient de
                      // s'ouvrir, et une roue qui tourne par-dessus un cadre
                      // noir se lit comme une application qui rame.
                      : const SizedBox.shrink(),
                ),
              ),
            ),

            const Gap(AppSpacing.md),
            /*
             * Ce qu'on regarde, dit en une ligne.
             *
             * L'extrait vient d'une séance **déjà passée** : celle qu'on
             * s'apprête à réserver n'a pas eu lieu. Le laisser croire serait
             * une petite tromperie, et c'est la première qu'une famille
             * rencontrerait.
             */
            Text(
              'Extrait d’une séance précédente de ce cours · '
              '${widget.apercu.secondes ~/ 60} minutes',
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
        ),
      ),
    );
  }
}
