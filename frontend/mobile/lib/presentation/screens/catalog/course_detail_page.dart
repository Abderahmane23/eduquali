import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:video_player/video_player.dart';

import '../../../core/utils/formatters.dart';
import '../../../data/remote/catalogue_api.dart';
import '../../providers/core_providers.dart';
import '../../providers/feature_providers.dart';
import '../../router/app_router.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/interactions.dart';
import '../../widgets/kit.dart';
import '../../widgets/vignette_cours.dart';
import 'fil_extraits_section.dart' show couvertureDe;

/// La fiche d'un cours : de quoi décider de l'acheter.
///
/// --- Ce que cet écran corrige -------------------------------------------
///
/// Le téléphone n'en avait pas. `/cours/<id>` ouvrait **le lecteur**, et un
/// visiteur qui n'avait pas acheté y lisait :
///
///     « Ce cours n'a pas encore de chapitre. Le professeur est en train de
///       le construire. »
///
/// C'est faux. Le cours est complet ; c'est le visiteur qui n'a pas le droit
/// de le lire. Et c'est le pire genre de faux : il en conclut que le cours
/// est vide, et il ne l'achète pas.
///
/// Le site, lui, n'avait pas ce défaut : il a une fiche depuis le début, et
/// elle lit la vue publique `course_item_titles` (migration 0010). C'est le
/// téléphone qui n'avait pas de fiche du tout.
///
/// La fiche montre donc la **table des matières** : les titres et les durées,
/// servis par la clé de service, sans aucune source lisible. Plus la
/// bande-annonce, qui est le point resté ouvert du lot 3.
///
/// --- Pourquoi la bande-annonce ne démarre pas seule ---------------------
///
/// Les données se paient au mégaoctet. Quinze secondes de vidéo lancées à
/// chaque ouverture de fiche, sur un catalogue qu'on parcourt, coûtent de
/// l'argent à quelqu'un qui n'a encore rien acheté — et le son part dans le
/// taxi. On montre la couverture et un triangle ; le reste se demande.
class CourseDetailPage extends ConsumerStatefulWidget {
  const CourseDetailPage({super.key, required this.courseId});

  final String courseId;

  @override
  ConsumerState<CourseDetailPage> createState() => _CourseDetailPageState();
}

class _CourseDetailPageState extends ConsumerState<CourseDetailPage> {
  VideoPlayerController? _lecteur;
  bool _demande = false;

  @override
  void dispose() {
    _lecteur?.dispose();
    super.dispose();
  }

  /// Demande l'extrait et le joue. Une seule fois par ouverture.
  Future<void> _voirLExtrait() async {
    if (_demande) return;
    setState(() => _demande = true);

    final extrait = await ref
        .read(bandesAnnoncesApiProvider)
        .lire(widget.courseId);
    if (!mounted) return;
    if (extrait == null) {
      setState(() => _demande = false);
      ScaffoldMessenger.of(context)
        ..clearSnackBars()
        ..showSnackBar(
          const SnackBar(
            content: Text('L’extrait n’est pas disponible pour l’instant.'),
          ),
        );
      return;
    }

    final lecteur = VideoPlayerController.networkUrl(Uri.parse(extrait.url));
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
      if (mounted) setState(() => _demande = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final fiche = ref.watch(ficheDeCoursProvider(widget.courseId));

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: Text(fiche.valueOrNull?.cours.titre ?? 'Cours'),
      ),
      body: fiche.when(
        // Un gabarit, et non un rond qui tourne : on sait déjà ce qui va
        // s'afficher, et sa forme rassure plus qu'une animation.
        loading: () => Padding(
          padding: const EdgeInsets.all(AppSpacing.lg),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              SkeletonBox(height: 180),
              const Gap(AppSpacing.lg),
              SkeletonBox(height: 28),
              const Gap(AppSpacing.sm),
              SkeletonBox(height: 64),
            ],
          ),
        ),
        error: (erreur, _) => KitEmpty(
          icon: Icons.cloud_off_outlined,
          message:
              'La fiche de ce cours n’a pas pu être lue. Vérifiez votre '
              'connexion.\n\n$erreur',
        ),
        data: (donnees) => donnees == null
            ? const KitEmpty(
                icon: Icons.search_off_outlined,
                message: 'Ce cours n’est plus en vente.',
              )
            : _Corps(
                fiche: donnees,
                lecteur: _lecteur,
                onExtrait: _voirLExtrait,
                extraitDemande: _demande,
              ),
      ),
    );
  }
}

class _Corps extends ConsumerWidget {
  const _Corps({
    required this.fiche,
    required this.lecteur,
    required this.onExtrait,
    required this.extraitDemande,
  });

  final FicheDeCours fiche;
  final VideoPlayerController? lecteur;
  final VoidCallback onExtrait;
  final bool extraitDemande;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final cours = fiche.cours;
    final texte = Theme.of(context).textTheme;

    return ListView(
      padding: const EdgeInsets.fromLTRB(0, 0, 0, AppSpacing.xxl),
      children: [
        _Extrait(
          cours: cours,
          lecteur: lecteur,
          onExtrait: onExtrait,
          demande: extraitDemande,
        ),

        Padding(
          padding: const EdgeInsets.all(AppSpacing.lg),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(cours.titre, style: texte.headlineSmall),
              if (cours.professeur.isNotEmpty) ...[
                const Gap(AppSpacing.xs),
                Text('Par ${cours.professeur}', style: texte.bodySmall),
              ],

              const Gap(AppSpacing.md),
              Wrap(
                spacing: AppSpacing.sm,
                runSpacing: AppSpacing.sm,
                children: [
                  // Un cours achete ne redit pas son prix : il dit qu'il est a
                  // vous.
                  if (cours.achete)
                    const StatusPill(label: 'Acheté', tone: StatusTone.success)
                  else
                    StatusPill(
                      label: Fmt.money(cours.prix),
                      tone: StatusTone.primary,
                    ),
                  if (cours.matiere case final m?)
                    StatusPill(label: m, tone: StatusTone.neutral),
                  // La durée totale, quand le fournisseur l'a rendue. Un
                  // « 0 min » serait pire que rien : il dirait que le cours
                  // est vide alors qu'on ne sait pas.
                  if (fiche.duree > Duration.zero)
                    StatusPill(
                      label: dureeCourte(fiche.duree),
                      tone: StatusTone.neutral,
                    ),
                  if (fiche.nombreDeVideos > 0)
                    StatusPill(
                      label:
                          '${fiche.nombreDeVideos} vidéo'
                          '${fiche.nombreDeVideos > 1 ? "s" : ""}',
                      tone: StatusTone.neutral,
                    ),
                ],
              ),

              if (cours.description case final d?) ...[
                const Gap(AppSpacing.lg),
                Text(d, style: texte.bodyMedium),
              ],

              const Gap(AppSpacing.xl),
              _Action(cours: cours),

              const Gap(AppSpacing.section),
              KitSectionTitle(
                title: 'Programme',
                // Le nombre de chapitres dit tout de suite si le cours est
                // une leçon ou un trimestre.
                actionLabel: fiche.chapitres.isEmpty
                    ? null
                    : '${fiche.chapitres.length} chapitre'
                          '${fiche.chapitres.length > 1 ? "s" : ""}',
              ),

              if (fiche.chapitres.isEmpty)
                Text(
                  'Le professeur n’a pas encore découpé ce cours en '
                  'chapitres.',
                  style: texte.bodySmall,
                )
              else
                for (final chapitre in fiche.chapitres)
                  _Chapitre(chapitre: chapitre),
            ],
          ),
        ),
      ],
    );
  }
}

/// La bande-annonce, ou la couverture qui y mène.
class _Extrait extends StatelessWidget {
  const _Extrait({
    required this.cours,
    required this.lecteur,
    required this.onExtrait,
    required this.demande,
  });

  final CoursEnVitrine cours;
  final VideoPlayerController? lecteur;
  final VoidCallback onExtrait;
  final bool demande;

  @override
  Widget build(BuildContext context) {
    final vivant = lecteur;
    if (vivant != null && vivant.value.isInitialized) {
      return AspectRatio(
        aspectRatio: 16 / 9,
        child: ColoredBox(
          color: Colors.black,
          child: Stack(
            alignment: Alignment.center,
            children: [
              Center(
                child: AspectRatio(
                  aspectRatio: vivant.value.aspectRatio,
                  child: VideoPlayer(vivant),
                ),
              ),
              Positioned(
                left: 0,
                right: 0,
                bottom: 0,
                child: VideoProgressIndicator(
                  vivant,
                  allowScrubbing: false,
                  colors: const VideoProgressColors(
                    playedColor: AppColors.surligneur,
                    bufferedColor: Colors.white24,
                    backgroundColor: Colors.white12,
                  ),
                ),
              ),
            ],
          ),
        ),
      );
    }

    return AspectRatio(
      aspectRatio: 16 / 9,
      child: ColoredBox(
        color: AppColors.marqueViolette,
        child: Stack(
          fit: StackFit.expand,
          children: [
            // `couverture` : le nom du champ cote serveur est `coverPath`,
            // celui du modele est francais comme le reste du fichier.
            if (couvertureDe(cours.couverture) case final image?)
              Image(
                image: ResizeImage(image, width: 720),
                fit: BoxFit.cover,
                errorBuilder: (_, _, _) => const SizedBox.shrink(),
              ),

            // Le triangle, s'il y a quelque chose à jouer. Sans extrait, la
            // couverture seule — et aucun bouton qui ne mènerait nulle part.
            if (cours.extraitPret)
              Center(
                child: _BoutonExtrait(demande: demande, onTap: onExtrait),
              ),
          ],
        ),
      ),
    );
  }
}

class _BoutonExtrait extends StatelessWidget {
  const _BoutonExtrait({required this.demande, required this.onTap});

  final bool demande;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: 'Voir l’extrait de quinze secondes',
    excludeSemantics: true,
    child: Pressable(
      onTap: demande ? () {} : onTap,
      borderRadius: BorderRadius.circular(AppRadius.pill),
      child: Container(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.lg,
          vertical: AppSpacing.sm,
        ),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(AppRadius.pill),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              demande ? Icons.hourglass_empty : Icons.play_arrow_rounded,
              color: AppColors.marqueViolette,
            ),
            const SizedBox(width: AppSpacing.xs),
            // « 15 secondes » annoncé avant de lancer : on dit ce qu'on
            // donne, et quinze secondes ne coûtent presque rien à charger.
            Text(
              demande ? 'Chargement' : 'Extrait · 15 s',
              style: const TextStyle(
                fontWeight: FontWeight.w700,
                color: AppColors.marqueViolette,
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

/// Acheter, ou ouvrir si c'est déjà payé.
class _Action extends StatelessWidget {
  const _Action({required this.cours});

  final CoursEnVitrine cours;

  @override
  Widget build(BuildContext context) {
    if (cours.achete) {
      // Déjà acheté ? On ouvre, on ne revend pas. La réponse vient du
      // serveur, qui lit `course_purchases` — pas d'un drapeau posé ici.
      return SizedBox(
        height: 56,
        child: FilledButton.icon(
          onPressed: () => context.push(Routes.coursePlayer(cours.id)),
          icon: const Icon(Icons.play_circle_outline),
          label: const Text('Ouvrir le cours'),
          style: FilledButton.styleFrom(shape: const StadiumBorder()),
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SizedBox(
          height: 56,
          child: FilledButton(
            /*
             * Le prix est DANS le bouton : la règle de la charte pour tout
             * geste qui déplace de l'argent.
             *
             * Et il mène à l'achat (A6). Il poussait vers le lecteur — la
             * MÊME destination que « Ouvrir le cours » — qui demandait
             * l'adresse de la vidéo, se la voyait refuser faute d'achat, et
             * affichait « Vidéo indisponible ». Le geste le plus important
             * du produit menait à un mur.
             */
            onPressed: () => context.push(
              Routes.courseBuy(
                cours.id,
                titre: cours.titre,
                prix: cours.prix,
              ),
            ),
            style: FilledButton.styleFrom(shape: const StadiumBorder()),
            child: Text('Acheter · ${Fmt.money(cours.prix)}'),
          ),
        ),
        const Gap(AppSpacing.sm),
        Text(
          'Une fois acheté, le cours reste à vous : vous le revoyez autant '
          'de fois que vous voulez.',
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.bodySmall,
        ),
      ],
    );
  }
}

/// Un chapitre du programme : titres et durées, rien de lisible.
class _Chapitre extends StatelessWidget {
  const _Chapitre({required this.chapitre});

  final ChapitreAnnonce chapitre;

  @override
  Widget build(BuildContext context) {
    final texte = Theme.of(context).textTheme;

    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.md),
      child: AppCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              chapitre.titre,
              style: texte.titleSmall?.copyWith(fontWeight: FontWeight.w700),
            ),
            if (chapitre.description case final d?) ...[
              const SizedBox(height: 2),
              Text(d, style: texte.bodySmall),
            ],
            for (final element in chapitre.elements) ...[
              const Gap(AppSpacing.sm),
              Row(
                children: [
                  Icon(
                    switch (element.genre) {
                      'DOCUMENT' => Icons.description_outlined,
                      'LINK' => Icons.link,
                      _ => Icons.play_circle_outline,
                    },
                    size: 18,
                    color: AppColors.textSecondary,
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Text(
                      element.titre,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: texte.bodyMedium,
                    ),
                  ),
                  if (element.secondes case final s? when s > 0)
                    Text(
                      dureeCourte(Duration(seconds: s)),
                      style: texte.bodySmall,
                    ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}
