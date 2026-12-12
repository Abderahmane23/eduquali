import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:video_player/video_player.dart';

import '../../../data/remote/compteurs_api.dart';
import '../../../data/repositories/video_courses_repository.dart';
import '../../providers/core_providers.dart';
import '../../providers/feature_providers.dart';
import '../../router/app_router.dart';
import '../../theme/app_theme.dart';
import '../../widgets/colonne_laterale.dart';
import '../../widgets/common.dart';

/// Le fil de bandes-annonces : quinze secondes par cours, en plein écran.
///
/// --- Pourquoi les extraits, et pas un nouveau format --------------------
///
/// Décidé le 23/10 : **les « shorts » réutilisent les bandes-annonces**.
/// Elles existent déjà, durent quinze secondes et sont servies à qui n'a pas
/// acheté. Il n'y a donc ni nouveau type de contenu à produire, ni découpage
/// de plus à payer chez Cloudflare, ni écran de dépôt à construire pour les
/// professeurs.
///
/// --- Le fil démarre muet -------------------------------------------------
///
/// Une vidéo qui se lance avec le son dans un taxi, c'est l'application qu'on
/// referme. Mais une vidéo muette dont rien ne dit qu'elle l'est, c'est une
/// application qu'on croit cassée : le bouton du son est donc dans l'image,
/// dans la colonne latérale, avec son état.
///
/// --- Pourquoi le fil ne compte aucune vue --------------------------------
///
/// Une vue vaut au moins trente secondes (migration 0042), et un extrait en
/// dure quinze. Même en boucle, un fil ne doit **jamais** signaler de vue :
/// sinon un téléphone posé sur une table en fabriquerait une toutes les
/// trente secondes, et le lot 6 les paie 10 GNF l'unité.
///
/// Le rôle du fil n'est pas de compter : c'est de faire ouvrir le cours. Les
/// j'aime et les partages, eux, sont des gestes — ils comptent.
///
/// --- Un seul lecteur vivant ---------------------------------------------
///
/// Les téléphones visés ont un ou deux gigaoctets de mémoire. Six contrôleurs
/// vivants y jouent six bandes-son et saturent le décodeur matériel : la
/// page courante garde le sien, les autres sont libérés.
class FilCourtPage extends ConsumerStatefulWidget {
  const FilCourtPage({super.key, this.depart});

  /// Le cours sur lequel ouvrir le fil. Nul : on commence au premier.
  final String? depart;

  @override
  ConsumerState<FilCourtPage> createState() => _FilCourtPageState();
}

class _FilCourtPageState extends ConsumerState<FilCourtPage> {
  final _pages = PageController();

  /// Muet au départ, et c'est la décision.
  bool _muet = true;

  int _courante = 0;

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  void _basculerLeSon() => setState(() => _muet = !_muet);

  @override
  Widget build(BuildContext context) {
    final catalogue = ref.watch(videoCatalogProvider).valueOrNull ?? const [];

    if (catalogue.isEmpty) {
      return Scaffold(
        backgroundColor: AppColors.marqueEncre,
        appBar: AppBar(
          backgroundColor: Colors.transparent,
          foregroundColor: Colors.white,
          leading: const BackButton(),
        ),
        body: const Center(
          child: Padding(
            padding: EdgeInsets.all(AppSpacing.lg),
            child: Text(
              'Aucun extrait pour l’instant. Les professeurs sont en train de '
              'préparer leurs cours.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 16, color: Colors.white70),
            ),
          ),
        ),
      );
    }

    // Le cours demandé passe en tête : on a touché une vignette, et c'est
    // celle-là qu'on veut voir, pas la première du catalogue.
    final depart = widget.depart == null
        ? 0
        : catalogue.indexWhere((c) => c.id == widget.depart);

    return Scaffold(
      backgroundColor: AppColors.marqueEncre,
      body: Stack(
        children: [
          PageView.builder(
            controller: _pages,
            // Vertical : c'est le geste de ce format, et il laisse le
            // glissement horizontal libre pour revenir en arrière.
            scrollDirection: Axis.vertical,
            itemCount: catalogue.length,
            onPageChanged: (i) => setState(() => _courante = i),
            itemBuilder: (_, index) => _Extrait(
              cours:
                  catalogue[(index + (depart < 0 ? 0 : depart)) %
                      catalogue.length],
              actif: index == _courante,
              muet: _muet,
              onSon: _basculerLeSon,
            ),
          ),

          // Le retour, par-dessus la vidéo. Un fil en plein écran sans
          // sortie visible est un piège sur un téléphone sans bouton retour.
          Positioned(
            left: AppSpacing.xs,
            top: MediaQuery.paddingOf(context).top,
            child: IconButton(
              icon: const Icon(Icons.arrow_back),
              color: Colors.white,
              tooltip: 'Revenir',
              onPressed: () => context.pop(),
            ),
          ),
        ],
      ),
    );
  }
}

/// Une page du fil : un extrait, son titre, et la colonne latérale.
class _Extrait extends ConsumerStatefulWidget {
  const _Extrait({
    required this.cours,
    required this.actif,
    required this.muet,
    required this.onSon,
  });

  final VideoCourseItem cours;

  /// Vrai quand c'est la page qu'on regarde : elle seule a un lecteur.
  final bool actif;

  final bool muet;
  final VoidCallback onSon;

  @override
  ConsumerState<_Extrait> createState() => _ExtraitState();
}

class _ExtraitState extends ConsumerState<_Extrait> {
  VideoPlayerController? _lecteur;
  Compteurs _compteurs = const Compteurs();

  /// Vrai quand l'extrait a été demandé et qu'il n'y en a pas.
  bool _sansExtrait = false;

  @override
  void initState() {
    super.initState();
    if (widget.actif) _ouvrir();
    _lireLesCompteurs();
  }

  @override
  void didUpdateWidget(_Extrait ancien) {
    super.didUpdateWidget(ancien);
    if (widget.actif && !ancien.actif) {
      _ouvrir();
    } else if (!widget.actif && ancien.actif) {
      _fermer();
    }
    if (widget.muet != ancien.muet) {
      _lecteur?.setVolume(widget.muet ? 0 : 1);
    }
  }

  @override
  void dispose() {
    _fermer();
    super.dispose();
  }

  void _fermer() {
    final ancien = _lecteur;
    _lecteur = null;
    // Libéré sans attendre : deux contrôleurs vivants jouent deux
    // bandes-son, et le décodeur matériel des téléphones visés n'en tient
    // pas six.
    ancien?.dispose();
  }

  Future<void> _lireLesCompteurs() async {
    final lus = await ref.read(compteursApiProvider).lire(widget.cours.id);
    if (lus != null && mounted) setState(() => _compteurs = lus);
  }

  Future<void> _ouvrir() async {
    final extrait = await ref
        .read(bandesAnnoncesApiProvider)
        .lire(widget.cours.id);
    if (!mounted) return;
    if (extrait == null) {
      // Pas d'extrait : la page montre la couverture et le titre. Elle ne
      // montre pas d'erreur — un cours sans extrait est un cours normal,
      // c'est le cas de tous ceux publiés avant le découpage.
      setState(() => _sansExtrait = true);
      return;
    }

    final lecteur = VideoPlayerController.networkUrl(Uri.parse(extrait.url));
    try {
      await lecteur.initialize();
      if (!mounted || !widget.actif) {
        await lecteur.dispose();
        return;
      }
      await lecteur.setVolume(widget.muet ? 0 : 1);
      // En boucle : quinze secondes passent vite, et un cadre noir au bout
      // se lit comme une vidéo cassée. La boucle ne compte aucune vue —
      // voir l'en-tête de ce fichier.
      await lecteur.setLooping(true);
      setState(() => _lecteur = lecteur);
      await lecteur.play();
    } catch (_) {
      await lecteur.dispose();
      if (mounted) setState(() => _sansExtrait = true);
    }
  }

  Future<void> _basculerJaime() async {
    final avant = _compteurs;
    setState(
      () => _compteurs = avant.copyWith(
        aime: !avant.aime,
        jaime: avant.aime
            ? (avant.jaime > 0 ? avant.jaime - 1 : 0)
            : avant.jaime + 1,
      ),
    );
    final obtenu = await ref
        .read(compteursApiProvider)
        .basculerJaime(widget.cours.id);
    if (!mounted) return;
    setState(
      () => _compteurs = obtenu == null
          ? avant
          : _compteurs.copyWith(aime: obtenu.aime, jaime: obtenu.jaime),
    );
  }

  @override
  Widget build(BuildContext context) {
    final lecteur = _lecteur;

    return Stack(
      fit: StackFit.expand,
      children: [
        if (lecteur != null && lecteur.value.isInitialized)
          FittedBox(
            fit: BoxFit.cover,
            child: SizedBox(
              width: lecteur.value.size.width,
              height: lecteur.value.size.height,
              child: VideoPlayer(lecteur),
            ),
          )
        else
          // Aucun indicateur de chargement, comme sur l'arrivée : une
          // animation avant le contenu se lit comme une application qui
          // rame. L'encre de la marque, et le titre qui dit où l'on est.
          const ColoredBox(color: AppColors.marqueEncre),

        // La colonne latérale, à droite, au-dessus du titre.
        Positioned(
          right: AppSpacing.xs,
          bottom: AppSpacing.xxl * 2,
          child: ColonneLaterale(
            jaime: _compteurs.jaime,
            aime: _compteurs.aime,
            questions: _compteurs.questions,
            partages: _compteurs.partages,
            muet: widget.muet,
            onJaime: _basculerJaime,
            // Les questions vivent sous la vidéo du cours, avec le champ
            // pour en poser une. Ici on ouvre le cours : poser une question
            // sur un extrait de quinze secondes n'aurait pas de réponse.
            onQuestions: () =>
                context.push(Routes.courseDetail(widget.cours.id)),
            onPartager: () =>
                context.push(Routes.courseDetail(widget.cours.id)),
            onSon: widget.onSon,
          ),
        ),

        // Le titre et la matière, en bas à gauche : ce qu'on vient de
        // regarder, et de quoi décider d'ouvrir le cours.
        Positioned(
          left: AppSpacing.lg,
          right: 80,
          bottom: AppSpacing.xl,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                widget.cours.title,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontFamily: AppTheme.headingFont,
                  fontSize: 20,
                  fontWeight: FontWeight.w800,
                  color: Colors.white,
                ),
              ),
              if (widget.cours.subjectName case final m?) ...[
                const SizedBox(height: 2),
                Text(
                  m,
                  style: const TextStyle(
                    fontSize: 14,
                    color: AppColors.onHeroMuted,
                  ),
                ),
              ],
              const Gap(AppSpacing.md),
              // L'action du fil : ouvrir le cours. C'est pour cela qu'il
              // existe, et c'est pour cela qu'il ne compte pas de vue.
              SizedBox(
                height: AppSpacing.touchTarget,
                child: FilledButton(
                  onPressed: () =>
                      context.push(Routes.courseDetail(widget.cours.id)),
                  style: FilledButton.styleFrom(
                    shape: const StadiumBorder(),
                    backgroundColor: Colors.white,
                    foregroundColor: AppColors.marqueViolette,
                  ),
                  child: Text(
                    _sansExtrait ? 'Voir le cours' : 'Voir le cours entier',
                  ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
