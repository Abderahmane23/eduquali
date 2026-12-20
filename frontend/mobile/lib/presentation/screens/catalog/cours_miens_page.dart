import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/remote/cours_video_api.dart';
import '../../providers/core_providers.dart';
import '../../router/app_router.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';

/// Mes cours vidéo, brouillons compris.
///
/// =========================================================================
/// Le chemin de retour qui n'existait pas
/// =========================================================================
///
/// Le dépôt d'un cours se fait en un seul passage : on crée, on téléverse,
/// on met en vente. Après quoi le cours **n'existait plus pour l'APK** —
/// aucune méthode ne listait ses cours, aucun écran ne les montrait, aucune
/// route n'y menait.
///
/// Un professeur qui déposait un cours depuis son téléphone ne le revoyait
/// donc jamais. Et depuis le 15/11 cela compte doublement : c'est l'état de
/// la vidéo chez l'hébergeur qui autorise la mise en vente, et sans écran
/// pour le lire, un cours dont la vidéo était prête restait en brouillon
/// sans que rien ne le dise.
///
/// Le site avait le même trou — `/cours/mes-cours` existait sans aucune
/// porte — et il a été corrigé le même jour.
final mesCoursVideoProvider = FutureProvider<List<MonCoursVideo>>(
  (ref) => ref.watch(coursVideoApiProvider).miens(),
);

class CoursMiensPage extends ConsumerWidget {
  const CoursMiensPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final liste = ref.watch(mesCoursVideoProvider);

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: const Text('Mes cours'),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push(Routes.courseNew),
        icon: const Icon(Icons.add),
        label: const Text('Déposer un cours'),
      ),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () async => ref.invalidate(mesCoursVideoProvider),
          child: liste.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (erreur, _) => ListView(
              padding: AppSpacing.page,
              children: [
                InfoBanner(
                  tone: StatusTone.warning,
                  message: erreur is DepotImpossible
                      ? erreur.message
                      : 'Vos cours n’ont pas pu être chargés.',
                ),
              ],
            ),
            data: (cours) => cours.isEmpty
                ? ListView(
                    padding: AppSpacing.page,
                    children: [
                      const Gap(AppSpacing.xxl),
                      EmptyState(
                        icon: Icons.video_library_outlined,
                        title: 'Aucun cours vidéo',
                        actionLabel: 'Créer un cours vidéo',
                        onAction: () => context.push(Routes.courseNew),
                      ),
                    ],
                  )
                : ListView(
                    padding: AppSpacing.page,
                    children: [
                      for (final c in cours) _Ligne(cours: c),
                    ],
                  ),
          ),
        ),
      ),
    );
  }
}

class _Ligne extends StatelessWidget {
  const _Ligne({required this.cours});

  final MonCoursVideo cours;

  @override
  Widget build(BuildContext context) {
    /*
     * Trois états, parce qu'il y en a trois.
     *
     * Un libellé qui ne teste que `DRAFT` annoncerait « En vente » pour un
     * cours retiré — le même défaut que la liste des quiz portait, et qui ne
     * se voit qu'une fois le retrait devenu possible.
     */
    final (String etat, StatusTone ton) = switch (cours.statut) {
      'PUBLISHED' => ('En vente', StatusTone.success),
      'HIDDEN' => ('Retiré', StatusTone.neutral),
      _ => ('Brouillon', StatusTone.warning),
    };

    return ListItemCard(
      leading: const IconTile(icon: Icons.play_circle_outline, size: 44),
      title: cours.titre,
      subtitle:
          '${cours.elements} '
          '${cours.elements == 1 ? 'vidéo' : 'vidéos'} · '
          '${cours.chapitres} '
          '${cours.chapitres == 1 ? 'chapitre' : 'chapitres'}',
      // Sous le titre, pour la même raison : un titre de cours réel
      // — « Trigonométrie, de zéro au baccalauréat » — ne tient pas à
      // côté d’une étiquette.
      chips: [StatusPill(label: etat, tone: ton)],
      meta: [
        if (cours.achats > 0)
          MetaText(
            '${cours.achats} ${cours.achats == 1 ? 'achat' : 'achats'}',
            icon: Icons.shopping_bag_outlined,
          ),
        MetaText(Fmt.money(cours.prix)),
      ],
      onTap: () => context.push(Routes.coursGerer(cours.id)),
    );
  }
}
