import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/remote/devoirs_api.dart';
import '../../providers/feature_providers.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';

/// Les notes des élèves d'une famille.
///
/// --- Ce que cet écran doit faire, et dans quel ordre ----------------------
///
/// Un parent l'ouvre pour une question : *est-ce que ça va ?* Donc la moyenne
/// d'abord, les devoirs ensuite, et l'appréciation du professeur en dernier —
/// c'est ce qu'on lit quand la réponse n'est pas celle qu'on espérait.
///
/// --- Les trois refus qui tiennent cet écran ------------------------------
///
/// **Jamais « 0 » à la place de rien.** Un élève sans aucune note n'a pas zéro
/// de moyenne : il n'a pas encore été noté. Les deux se dessinent
/// différemment, et la phrase le dit.
///
/// **Jamais une note sans son barème.** « 15 » ne dit rien : 15 sur 20 et 15
/// sur 100 ne sont pas la même copie. Chaque note porte son dénominateur, et
/// la moyenne affiche le détail de son calcul — « 19 points sur 25 » — pour
/// qu'une famille puisse recompter plutôt que de faire confiance.
///
/// **Jamais une liste vide pour une lecture qui a échoué.** Une page vide se
/// lit « aucune note », et un parent ne saurait pas s'il doit s'inquiéter du
/// travail de son enfant ou de son réseau.
class BulletinPage extends ConsumerWidget {
  const BulletinPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final etat = ref.watch(bulletinsProvider);

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: const Text('Notes des élèves'),
      ),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () async => ref.invalidate(bulletinsProvider),
          child: switch (etat) {
            AsyncLoading() => const Center(child: CircularProgressIndicator()),
            AsyncError(:final error) => _Echec(message: '$error', ref: ref),
            AsyncValue(:final value) when (value ?? const []).isEmpty =>
              const _AucunEleve(),
            AsyncValue(:final value) => ListView(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.screenH,
                AppSpacing.lg,
                AppSpacing.screenH,
                AppSpacing.xxl,
              ),
              children: [
                for (final bulletin in value!) _Bulletin(bulletin: bulletin),
              ],
            ),
          },
        ),
      ),
    );
  }
}

/// La lecture a échoué, et on le dit.
class _Echec extends StatelessWidget {
  const _Echec({required this.message, required this.ref});

  final String message;
  final WidgetRef ref;

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(AppSpacing.screenH),
    children: [
      EmptyState(
        icon: Icons.cloud_off_outlined,
        title: 'Notes indisponibles',
        // Le message du serveur, et la phrase qui lève l'ambiguïté. Sans
        // elle, « indisponible » se lit « il n'a pas de notes ».
        message:
            '$message\n\nCe n’est pas que votre enfant n’a aucune note : '
            'elles n’ont pas pu être lues.',
        actionLabel: 'Réessayer',
        onAction: () => ref.invalidate(bulletinsProvider),
      ),
    ],
  );
}

/// Personne à suivre depuis ce compte.
class _AucunEleve extends StatelessWidget {
  const _AucunEleve();

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(AppSpacing.screenH),
    children: const [
      EmptyState(
        icon: Icons.school_outlined,
        title: 'Aucun élève suivi',
        /*
         * Dire **comment** on entre dans la liste, et c'est le point de cet
         * état vide : un parent ne peut pas s'y ajouter lui-même. C'est le
         * professeur qui inscrit son numéro dans sa classe, et les notes
         * apparaissent ensuite toutes seules.
         *
         * Sans cette phrase, l'écran ressemble à une fonction en panne.
         */
        message:
            'Les notes apparaissent ici dès qu’un professeur vous ajoute à '
            'sa classe, avec le numéro de ce compte. C’est lui qui le fait — '
            'vous n’avez rien à saisir.',
      ),
    ],
  );
}

/// Un élève : sa moyenne, puis ses devoirs.
class _Bulletin extends StatelessWidget {
  const _Bulletin({required this.bulletin});

  final BulletinDUnEleve bulletin;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.xl),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          KitSectionTitle(title: bulletin.nom),
          if (bulletin.professeur case final nom?) ...[
            MetaText('Classe de $nom'),
            const Gap(AppSpacing.sm),
          ],

          _Moyenne(bulletin: bulletin),

          const Gap(AppSpacing.md),
          if (bulletin.notes.isEmpty)
            const KitEmpty(
              icon: Icons.assignment_outlined,
              // « Pas encore noté », et non « aucune note » : la première
              // phrase attend, la seconde constate.
              message: 'Aucun devoir corrigé pour le moment.',
            )
          else
            for (final note in bulletin.notes) _LigneDeNote(note: note),
        ],
      ),
    );
  }
}

/// La moyenne, et le calcul qui la justifie.
class _Moyenne extends StatelessWidget {
  const _Moyenne({required this.bulletin});

  final BulletinDUnEleve bulletin;

  @override
  Widget build(BuildContext context) {
    final texte = Theme.of(context).textTheme;
    final moyenne = bulletin.moyenne;

    /*
     * Pas encore de moyenne : on le dit, et on ne dessine pas « 0,00 ».
     *
     * C'est la seule distinction qui compte sur cet écran. Un parent qui lit
     * « 0,00 » le lundi matin appelle le professeur ; celui qui lit « pas
     * encore de moyenne » attend le premier devoir.
     */
    if (moyenne == null) {
      return AppCard(
        child: Row(
          children: [
            const IconTile(
              icon: Icons.hourglass_empty_outlined,
              tone: StatusTone.neutral,
              size: 42,
            ),
            const Gap(AppSpacing.md),
            Expanded(
              child: Text(
                'Pas encore de moyenne : aucun devoir n’a été corrigé.',
                style: texte.bodyMedium?.copyWith(
                  color: AppColors.textSecondary,
                ),
              ),
            ),
          ],
        ),
      );
    }

    return AppCard(
      color: AppColors.primarySurface,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(
                Fmt.note(moyenne),
                style: texte.displaySmall?.copyWith(
                  fontWeight: FontWeight.w800,
                  color: AppColors.encre,
                ),
              ),
              const Gap(AppSpacing.xs),
              Padding(
                // Le dénominateur, collé au chiffre et non dans une phrase à
                // part : « 13,75 » seul invite à le lire sur 100.
                padding: const EdgeInsets.only(bottom: 6),
                child: Text(
                  '/ 20',
                  style: texte.titleMedium?.copyWith(
                    fontWeight: FontWeight.w700,
                    color: AppColors.textSecondary,
                  ),
                ),
              ),
              const Spacer(),
              Text(
                'Moyenne',
                style: texte.bodySmall?.copyWith(
                  color: AppColors.textSecondary,
                ),
              ),
            ],
          ),
          const Gap(AppSpacing.xs),
          /*
           * Le détail du calcul.
           *
           * Une moyenne qu'on ne peut pas vérifier est une moyenne qu'on
           * conteste — et celle-ci est **pondérée par le barème**, donc elle
           * ne tombe pas sur la moyenne des notes qu'un parent ferait de
           * tête. Afficher « 19 points sur 25 » permet de recompter, et
           * explique l'écart au lieu de le laisser croire faux.
           */
          MetaText(
            '${Fmt.note(bulletin.obtenu)} points sur ${Fmt.note(bulletin.sur)} '
            '— ${bulletin.notes.length} devoir'
            '${bulletin.notes.length > 1 ? 's' : ''}',
          ),
        ],
      ),
    );
  }
}

/// Une note, avec son barème et son appréciation.
class _LigneDeNote extends StatelessWidget {
  const _LigneDeNote({required this.note});

  final NoteObtenue note;

  @override
  Widget build(BuildContext context) {
    // La part obtenue, pour la teinte. Les seuils de l'école guinéenne :
    // la moyenne à 10, et « bien » à 14.
    final part = note.bareme > 0 ? note.note / note.bareme : 0;
    final tone = part >= 0.7
        ? StatusTone.success
        : part >= 0.5
        ? StatusTone.info
        : StatusTone.warning;

    final mot = note.appreciation;
    final appreciation = mot == null
        ? null
        : TagChip(label: mot, tone: StatusTone.neutral);

    final jour = note.obtenueLe;
    final quand = jour == null ? null : Fmt.dateShort(jour);

    return ListItemCard(
      leading: IconTile(
        icon: note.exercice == true
            ? Icons.extension_outlined
            : Icons.assignment_turned_in_outlined,
        tone: tone,
        size: 42,
      ),
      title: note.titre,
      subtitle: [?note.matiere, ?quand].join(' · '),
      // La note **et** son barème, dans la même étiquette : les séparer
      // laisserait un écran étroit couper le dénominateur.
      trailing: Text(
        '${Fmt.note(note.note)}/${note.bareme}',
        style: Theme.of(context).textTheme.titleMedium?.copyWith(
          fontWeight: FontWeight.w800,
          color: AppColors.encre,
        ),
      ),
      // L'appréciation du professeur, s'il en a laissé une. En dernier parce
      // que c'est ce qu'on lit quand la note n'est pas celle qu'on espérait.
      chips: [?appreciation],
    );
  }
}
