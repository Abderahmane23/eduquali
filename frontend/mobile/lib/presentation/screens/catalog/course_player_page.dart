import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:video_player/video_player.dart';

import '../../../core/constants/app_constants.dart';
import '../../../data/remote/compteurs_api.dart';
import '../../../data/repositories/course_content_repository.dart';
import '../../../domain/usecases/vue_comptee.dart';
import '../../../data/repositories/video_courses_repository.dart';
import '../../providers/core_providers.dart';
import '../../providers/feature_providers.dart';
import '../../providers/session_providers.dart';
import '../../theme/app_theme.dart';
import '../../widgets/colonne_laterale.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';

/// Le lecteur d'un cours vidéo (02/10).
///
/// Un cours était une liste plate de fichiers : six vidéos les unes sous les
/// autres, sans titre ni ordre, et rien pour dire ce que chacune traite. Un
/// élève qui reprenait le cours la semaine suivante ne retrouvait pas où il
/// s'était arrêté.
///
/// Trois choses à l'écran : le sommaire par chapitres, la vidéo, et ce qu'on
/// en dit. La description du chapitre vit sous la vidéo, là où l'on regarde.
///
/// **La disposition suit la largeur, pas le support.** Côte à côte demandé le
/// 02/10, et côte à côte sur un téléphone en portrait donnerait une vidéo de
/// cent soixante-dix points de large — moins qu'une vignette. Le sommaire
/// passe donc sous la vidéo en dessous de [_largeurPourDeuxColonnes], et à
/// gauche au-delà : tablette, téléphone couché, et le plein écran dans les
/// deux cas.
class CoursePlayerPage extends ConsumerStatefulWidget {
  const CoursePlayerPage({super.key, required this.courseId});

  final String courseId;

  @override
  ConsumerState<CoursePlayerPage> createState() => _CoursePlayerPageState();
}

/// En dessous, une colonne ; au-delà, deux.
///
/// 600 points est la largeur d'un téléphone couché et d'une petite tablette.
/// En dessous, la moitié de l'écran ne suffit pas à une vidéo.
const double _largeurPourDeuxColonnes = 600;

class _CoursePlayerPageState extends ConsumerState<CoursePlayerPage> {
  List<CourseChapter> _chapitres = const [];
  CourseChapter? _chapitre;
  CourseItem? _element;
  bool _chargement = true;

  VideoPlayerController? _lecteur;
  bool _pleinEcran = false;

  /// Les compteurs affichés par la colonne latérale.
  ///
  /// Tenus ici plutôt que relus du serveur après chaque geste : un j'aime
  /// doit se voir au doigt, pas au retour du réseau. Le serveur tranche
  /// quand sa réponse arrive, et c'est elle qui est gardée.
  Compteurs _compteurs = const Compteurs();

  /// Le son est coupé.
  ///
  /// Faux ici : on a ouvert ce cours exprès, et une vidéo achetée qui démarre
  /// muette se lit comme une vidéo cassée. C'est le **fil** qui démarre muet
  /// — une vidéo qui se lance seule avec le son dans un taxi, c'est
  /// l'application qu'on referme.
  bool _muet = false;

  /// Le compteur de la vue en cours : trente secondes réellement passées.
  final _vue = VueComptee();

  /// Vrai quand il y a quelqu'un à qui écrire : un compte famille, et un
  /// cours dont on connaît l'auteur.
  bool get _peutEcrire =>
      ref.read(currentSessionProvider)?.parentId != null &&
      ref.read(videoCourseProvider(widget.courseId)).valueOrNull != null;

  /// La section des questions, pour que le bouton de la colonne y mène.
  final _ancreQuestions = GlobalKey();

  @override
  void initState() {
    super.initState();
    _charger();
    _lireLesCompteurs();
  }

  Future<void> _lireLesCompteurs() async {
    final lus = await ref.read(compteursApiProvider).lire(widget.courseId);
    // Nul = hors ligne, ou serveur absent. On garde ce qu'on a : la colonne
    // montre des zéros plutôt qu'un gabarit vide à la place des boutons.
    if (lus != null && mounted) setState(() => _compteurs = lus);
  }

  /// Le battement du lecteur : c'est lui qui décide d'une vue.
  ///
  /// `VueComptee` ne rend vrai qu'une fois, au franchissement du seuil. Rien
  /// à tenir ici — et surtout pas un registre de ce qui a déjà été signalé,
  /// qui est exactement ce qui dérive.
  void _battement() {
    final lecteur = _lecteur;
    if (lecteur == null || !lecteur.value.isInitialized) return;
    if (!_vue.battement(lecteur.value.position)) return;

    ref
        .read(compteursApiProvider)
        .signalerVue(widget.courseId, secondes: _vue.cumul.inSeconds);
  }

  @override
  void dispose() {
    _lecteur?.removeListener(_battement);
    _lecteur?.dispose();
    // Le plein écran change l'orientation et masque les barres du système :
    // quitter l'écran sans les rendre laisserait le reste de l'application
    // couché et sans barre d'état.
    if (_pleinEcran) _quitterLePleinEcran(rebuild: false);
    super.dispose();
  }

  Future<void> _charger() async {
    final chapitres = await ref
        .read(courseContentRepositoryProvider)
        .chaptersOf(widget.courseId);
    if (!mounted) return;

    final premier = chapitres.firstOrNull;
    setState(() {
      _chapitres = chapitres;
      _chapitre = premier;
      _chargement = false;
    });

    final video = premier?.videos.firstOrNull;
    if (video != null) await _ouvrir(premier!, video);
  }

  /// Ouvre le fil avec le professeur, dans l'onglet Messages.
  ///
  /// --- Pourquoi le fil part, et pourquoi les Questions restent -----------
  ///
  /// Décision du lot 3 : les messages quittent l'écran du cours.
  ///
  /// Les deux ne sont pas la même chose, et c'est ce qui a été tranché. Les
  /// **Questions** restent sous la vidéo : publiques, rattachées au chapitre,
  /// et utiles au prochain élève qui bute au même endroit — « pourquoi -b/2a
  /// à 7:30 ? » se pose une fois et se lit cent fois. Le **fil à deux**, lui,
  /// n'a rien à faire au milieu d'un cours : on l'ouvre une fois, on y répond
  /// deux jours plus tard, et personne ne le retrouve dans un lecteur vidéo.
  ///
  /// Il va donc là où vivent tous les autres fils, et le lecteur n'en garde
  /// qu'une porte.
  Future<void> _ecrireAuProfesseur() async {
    final cours = ref.read(videoCourseProvider(widget.courseId)).valueOrNull;
    final parentId = ref.read(currentSessionProvider)?.parentId;

    // Sans compte famille, il n'y a pas de fil à ouvrir. Le bouton n'est
    // affiché que dans le cas contraire ; ceci garde le geste si l'état
    // change entre l'affichage et le doigt.
    if (cours == null || parentId == null) return;

    final filId = await ref
        .read(conversationsRepositoryProvider)
        .openForTeacher(teacherId: cours.teacherId, parentId: parentId);
    if (!mounted) return;
    await context.push('/messages/$filId');
  }

  /// Ouvre un exercice, un corrigé ou un lien.
  ///
  /// --- Ce qui a changé le 24/10 -----------------------------------------
  ///
  /// La ressource s'ouvrait depuis un **chemin local** : le fichier était
  /// déjà sur le téléphone, et il y restait pour toujours. Rien n'expirait,
  /// et rien ne vérifiait l'achat au moment de l'ouverture.
  ///
  /// Elle passe maintenant par le serveur, qui vérifie l'achat et rend une
  /// adresse signée **cinq minutes**. Ce qui est découragé, c'est la copie
  /// facile : partager cette adresse dans un groupe ne sert à personne.
  ///
  /// **Aucun bouton de téléchargement**, et il n'y en a jamais eu : une
  /// épreuve garde cela, parce qu'il est exactement le genre de bouton qu'on
  /// ajoute en croyant rendre service.
  ///
  /// --- Pourquoi le presse-papiers, et non une ouverture directe ---------
  ///
  /// Parce que ce dépôt n'a pas `url_launcher`, et que c'est déjà sa
  /// convention : la fiche d'un établissement copie son site, et ce lecteur
  /// copiait déjà les liens. L'adresse est collée dans le navigateur, qui la
  /// remet au lecteur PDF du téléphone.
  ///
  /// La durée est **annoncée** : une adresse qu'on colle trois minutes plus
  /// tard a pu mourir, et l'apprendre après coup se lit comme une panne.
  Future<void> _ouvrirLaRessource(CourseItem element) async {
    final adresse = await ref.read(catalogueApiProvider).ressource(element.id);
    if (!mounted) return;

    if (adresse == null) {
      ScaffoldMessenger.of(context)
        ..clearSnackBars()
        ..showSnackBar(
          const SnackBar(
            content: Text(
              'Ce document n’a pas pu être ouvert. Vérifiez votre connexion.',
            ),
          ),
        );
      return;
    }

    await Clipboard.setData(ClipboardData(text: adresse.url));
    if (!mounted) return;

    final minutes = adresse.secondes ~/ 60;
    ScaffoldMessenger.of(context)
      ..clearSnackBars()
      ..showSnackBar(
        SnackBar(
          content: Text(
            adresse.estUnLien
                ? 'Lien copié. Collez-le dans votre navigateur.'
                : 'Adresse copiée, valable $minutes minutes. Collez-la dans '
                      'votre navigateur pour ouvrir le document.',
          ),
        ),
      );
  }

  /// Ouvre une vidéo. Le lecteur précédent est libéré avant, pas après : deux
  /// contrôleurs vivants jouent deux bandes-son en même temps.
  Future<void> _ouvrir(CourseChapter chapitre, CourseItem element) async {
    final source = element.source;
    if (source == null) return;

    _lecteur?.removeListener(_battement);
    await _lecteur?.dispose();
    // Une autre vidéo, une autre vue : le cumul repart de zéro.
    _vue.repartir();
    final lecteur = source.startsWith('http')
        ? VideoPlayerController.networkUrl(Uri.parse(source))
        : VideoPlayerController.file(File(source));

    setState(() {
      _chapitre = chapitre;
      _element = element;
      _lecteur = lecteur;
    });

    try {
      await lecteur.initialize();
      if (!mounted) return;
      lecteur.addListener(_battement);
      await lecteur.setVolume(_muet ? 0 : 1);
      setState(() {});
      await lecteur.play();
    } catch (erreur) {
      if (!mounted) return;
      // Un fichier absent ou illisible est fréquent : la vidéo a pu être
      // supprimée du téléphone depuis l'achat. On le dit au lieu de laisser
      // un cadre noir.
      setState(() => _lecteur = null);
      ScaffoldMessenger.of(context)
        ..clearSnackBars()
        ..showSnackBar(SnackBar(content: Text('Lecture impossible : $erreur')));
    }
  }

  /// Pose ou retire le j'aime.
  ///
  /// L'écran change d'abord, le serveur tranche ensuite. Un cœur qui attend
  /// le réseau pour se remplir, sur une connexion guinéenne, se lit comme un
  /// bouton mort — et on tape trois fois.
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
        .basculerJaime(widget.courseId);
    if (!mounted) return;
    if (obtenu == null) {
      // L'appel n'a pas abouti : on remet ce qui était affiché, plutôt que de
      // garder un cœur plein que la base ne connaît pas.
      setState(() => _compteurs = avant);
      ScaffoldMessenger.of(context)
        ..clearSnackBars()
        ..showSnackBar(
          const SnackBar(content: Text('Votre j’aime n’est pas parti.')),
        );
      return;
    }
    setState(
      () => _compteurs = _compteurs.copyWith(
        aime: obtenu.aime,
        jaime: obtenu.jaime,
      ),
    );
  }

  /// Fait descendre jusqu'aux questions.
  ///
  /// Et non ouvrir une feuille : les questions vivent déjà sous la vidéo,
  /// avec le champ pour en poser une. Une feuille par-dessus montrerait les
  /// mêmes commentaires à un deuxième endroit, et il faudrait tenir les deux.
  Future<void> _allerAuxQuestions() async {
    final cible = _ancreQuestions.currentContext;
    if (cible == null) return;
    await Scrollable.ensureVisible(
      cible,
      duration: const Duration(milliseconds: 250),
      alignment: 0.1,
    );
  }

  /// Copie le lien du cours, et compte le partage.
  ///
  /// Le presse-papiers et non une feuille de partage système : `share_plus`
  /// ajouterait une dépendance de plateforme pour un geste que cette
  /// application fait déjà au presse-papiers — c'est ce que fait un lien de
  /// ressource, et la fiche d'un établissement. À revoir le jour où le
  /// partage devient un chemin d'acquisition mesuré.
  Future<void> _partager() async {
    final cours = ref.read(videoCourseProvider(widget.courseId)).valueOrNull;
    final lien = AppConstants.lienDuCours(widget.courseId);
    await Clipboard.setData(
      ClipboardData(
        text: cours == null
            ? lien
            : '${cours.title} — un cours sur EduQuali : $lien',
      ),
    );
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..clearSnackBars()
      ..showSnackBar(
        const SnackBar(content: Text('Lien copié. Collez-le pour l’envoyer.')),
      );

    // Le compteur monte après la copie : c'est la copie qui est le partage.
    // Compter avant donnerait un partage de plus à chaque échec du réseau.
    final total = await ref
        .read(compteursApiProvider)
        .partager(widget.courseId);
    if (total != null && mounted) {
      setState(() => _compteurs = _compteurs.copyWith(partages: total));
    }
  }

  /// Coupe ou rétablit le son.
  Future<void> _basculerLeSon() async {
    setState(() => _muet = !_muet);
    await _lecteur?.setVolume(_muet ? 0 : 1);
  }

  void _basculerLePleinEcran() {
    if (_pleinEcran) {
      _quitterLePleinEcran();
    } else {
      setState(() => _pleinEcran = true);
      SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
      SystemChrome.setPreferredOrientations([
        DeviceOrientation.landscapeLeft,
        DeviceOrientation.landscapeRight,
      ]);
    }
  }

  void _quitterLePleinEcran({bool rebuild = true}) {
    if (rebuild) setState(() => _pleinEcran = false);
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    SystemChrome.setPreferredOrientations(DeviceOrientation.values);
  }

  @override
  Widget build(BuildContext context) {
    if (_pleinEcran) {
      return Scaffold(
        backgroundColor: Colors.black,
        body: Center(
          child: _Video(
            controller: _lecteur,
            onFullscreen: _basculerLePleinEcran,
            fullscreen: true,
            colonne: _colonne(),
          ),
        ),
      );
    }

    final cours = ref.watch(videoCourseProvider(widget.courseId)).valueOrNull;

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: Text(cours?.title ?? 'Cours'),
      ),
      body: SafeArea(
        child: _chargement
            ? const Center(child: CircularProgressIndicator())
            : _chapitres.isEmpty
            ? const Padding(
                padding: EdgeInsets.all(AppSpacing.lg),
                child: KitEmpty(
                  icon: Icons.play_circle_outline,
                  message:
                      'Ce cours n’a pas encore de chapitre. Le professeur est '
                      'en train de le construire.',
                ),
              )
            : LayoutBuilder(
                builder: (context, constraints) =>
                    constraints.maxWidth >= _largeurPourDeuxColonnes
                    ? _deuxColonnes()
                    : _uneColonne(),
              ),
      ),
    );
  }

  /// La colonne latérale, telle que les trois montages la posent.
  ///
  /// Le nombre de questions vient des compteurs du serveur et non de la liste
  /// chargée : la liste ne couvre que le chapitre en cours de lecture, et
  /// « 3 » sous l'icône voudrait alors dire trois choses différentes selon
  /// l'endroit où l'on est dans le cours.
  Widget _colonne() => ColonneLaterale(
    jaime: _compteurs.jaime,
    aime: _compteurs.aime,
    questions: _compteurs.questions,
    partages: _compteurs.partages,
    muet: _muet,
    onJaime: _basculerJaime,
    onQuestions: _allerAuxQuestions,
    onPartager: _partager,
    onSon: _basculerLeSon,
  );

  /// Téléphone debout : la vidéo d'abord, le sommaire dessous.
  Widget _uneColonne() => ListView(
    padding: EdgeInsets.zero,
    children: [
      _Video(
        controller: _lecteur,
        onFullscreen: _basculerLePleinEcran,
        fullscreen: false,
        colonne: _colonne(),
      ),
      _SousLaVideo(
        cours: ref.watch(videoCourseProvider(widget.courseId)).valueOrNull,
        chapitre: _chapitre,
        element: _element,
        onEcrire: _peutEcrire ? _ecrireAuProfesseur : null,
      ),
      const Divider(height: 1, color: AppColors.border),
      Padding(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: _Sommaire(
          chapitres: _chapitres,
          courant: _element,
          onChoisir: _ouvrir,
          onRessource: _ouvrirLaRessource,
        ),
      ),
      if (_element != null)
        _Commentaires(key: _ancreQuestions, item: _element!),
    ],
  );

  /// Écran large : le sommaire à gauche, la vidéo à droite.
  Widget _deuxColonnes() => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      SizedBox(
        width: 320,
        child: ListView(
          padding: const EdgeInsets.all(AppSpacing.lg),
          children: [
            _Sommaire(
              chapitres: _chapitres,
              courant: _element,
              onChoisir: _ouvrir,
              onRessource: _ouvrirLaRessource,
            ),
          ],
        ),
      ),
      const VerticalDivider(width: 1, color: AppColors.border),
      Expanded(
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            _Video(
              controller: _lecteur,
              onFullscreen: _basculerLePleinEcran,
              fullscreen: false,
              colonne: _colonne(),
            ),
            _SousLaVideo(
              cours: ref
                  .watch(videoCourseProvider(widget.courseId))
                  .valueOrNull,
              chapitre: _chapitre,
              element: _element,
              onEcrire: _peutEcrire ? _ecrireAuProfesseur : null,
            ),
            if (_element != null) _Commentaires(item: _element!),
          ],
        ),
      ),
    ],
  );
}

/// La vidéo et ses commandes.
class _Video extends StatelessWidget {
  const _Video({
    required this.controller,
    required this.onFullscreen,
    required this.fullscreen,
    required this.colonne,
  });

  final VideoPlayerController? controller;
  final VoidCallback onFullscreen;
  final bool fullscreen;

  /// La [ColonneLaterale], posée dans l'image à droite.
  ///
  /// Passée plutôt que construite ici : ses quatre gestes touchent l'état du
  /// lecteur — le son, le défilement jusqu'aux questions — et ils vivent donc
  /// dans l'écran. Ce composant-ci ne sait que la poser.
  final Widget colonne;

  @override
  Widget build(BuildContext context) {
    final lecteur = controller;
    if (lecteur == null || !lecteur.value.isInitialized) {
      // La colonne est déjà là, et c'est voulu : apparue après la vidéo, elle
      // sauterait à l'œil au moment où l'on commence à regarder — et le son
      // ne se couperait pas avant la première seconde.
      return AspectRatio(
        aspectRatio: 16 / 9,
        child: ColoredBox(
          color: Colors.black,
          child: Stack(
            children: [
              const Center(
                child: Icon(
                  Icons.play_circle_outline,
                  size: 48,
                  color: Colors.white54,
                ),
              ),
              Positioned(
                right: AppSpacing.xs,
                top: 0,
                bottom: AppSpacing.lg,
                child: Center(child: colonne),
              ),
            ],
          ),
        ),
      );
    }

    return AspectRatio(
      aspectRatio: fullscreen ? lecteur.value.aspectRatio : 16 / 9,
      child: ColoredBox(
        color: Colors.black,
        child: Stack(
          alignment: Alignment.center,
          children: [
            Center(
              child: AspectRatio(
                aspectRatio: lecteur.value.aspectRatio,
                child: VideoPlayer(lecteur),
              ),
            ),

            // Le fil de lecture : c'est ce qu'on cherche en premier quand on
            // reprend une vidéo.
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: VideoProgressIndicator(
                lecteur,
                allowScrubbing: true,
                /*
                 * Le surligneur, et c'est son emploi : « montrer les minutes
                 * de presence, votre place, les mots a retenir ». La portion
                 * vue d'une video est de la meme famille que la ligne du
                 * temps d'une seance — ce qu'on a suivi.
                 *
                 * Un remplissage, pas du texte : la regle est respectee.
                 */
                colors: const VideoProgressColors(
                  playedColor: AppColors.surligneur,
                  bufferedColor: Colors.white24,
                  backgroundColor: Colors.white12,
                ),
              ),
            ),

            // À droite, dans l'image : le pouce d'une main droite y arrive
            // sans lâcher le téléphone, et la vidéo garde toute sa hauteur.
            // Le bas est laissé à la barre de lecture.
            Positioned(
              right: AppSpacing.xs,
              top: 0,
              bottom: AppSpacing.lg,
              child: Center(child: colonne),
            ),

            ValueListenableBuilder(
              valueListenable: lecteur,
              builder: (context, valeur, _) => Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  _Commande(
                    icon: valeur.isPlaying ? Icons.pause : Icons.play_arrow,
                    tooltip: valeur.isPlaying ? 'Pause' : 'Lire',
                    onTap: () =>
                        valeur.isPlaying ? lecteur.pause() : lecteur.play(),
                  ),
                  _Commande(
                    icon: fullscreen ? Icons.fullscreen_exit : Icons.fullscreen,
                    tooltip: fullscreen
                        ? 'Quitter le plein écran'
                        : 'Plein écran',
                    onTap: onFullscreen,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Commande extends StatelessWidget {
  const _Commande({
    required this.icon,
    required this.tooltip,
    required this.onTap,
  });

  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.all(AppSpacing.sm),
    // Le nom passe par `tooltip` et non par un `Tooltip` autour : c'est le
    // meme texte pour le lecteur d'ecran, et c'est celui que la regle
    // d'accessibilite sait verifier.
    child: IconButton(
      onPressed: onTap,
      tooltip: tooltip,
      icon: Icon(icon, color: Colors.white, size: 30),
      style: IconButton.styleFrom(
        backgroundColor: Colors.black38,
        // La cible reste à 48 points même quand l'icône est plus petite :
        // une commande de lecteur se touche d'un pouce, en mouvement.
        minimumSize: const Size(AppSpacing.touchTarget, AppSpacing.touchTarget),
      ),
    ),
  );
}

/// Le titre de la vidéo et la description du chapitre.
/// Ce qu'on lit sous la vidéo : le cours, sa durée, puis le chapitre.
///
/// --- Pourquoi cet ordre ---------------------------------------------------
///
/// Il annonçait le titre de l'élément, et jusqu'au 22/10 cet élément portait
/// le **nom du fichier** : choisir une vidéo posait `title: fichier.name`,
/// donc l'écran d'un cours payé s'ouvrait sur
/// « VID_20260912_143052.mp4 ». Un nom de fichier dit ce qu'un appareil a
/// enregistré, pas ce qu'on va apprendre.
///
/// Le cours d'abord — c'est ce qu'on a acheté et ce qu'on cherchait — puis
/// la durée, qui décide si on a le temps maintenant. Le chapitre vient
/// ensuite : il situe, il n'identifie pas.
class _SousLaVideo extends StatelessWidget {
  const _SousLaVideo({
    required this.cours,
    required this.chapitre,
    required this.element,
    this.onEcrire,
  });

  final VideoCourseItem? cours;
  final CourseChapter? chapitre;
  final CourseItem? element;

  /// Ouvrir le fil avec le professeur. Nul quand il n'y a personne à qui
  /// écrire — un professeur qui relit son propre cours.
  final VoidCallback? onEcrire;

  @override
  Widget build(BuildContext context) {
    final ch = chapitre;
    if (ch == null) return const SizedBox.shrink();

    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.lg,
        AppSpacing.lg,
        AppSpacing.lg,
        AppSpacing.md,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            cours?.title ?? ch.title,
            style: const TextStyle(
              fontSize: 19,
              fontWeight: FontWeight.w700,
              color: AppColors.textPrimary,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          MetaText(
            [
              // La durée en second, parce qu'elle décide si on a le temps
              // maintenant. Absente quand on ne la connaît pas : « 0 min »
              // serait une information fausse.
              if (element?.durationSeconds case final d?) dureeLisible(d),
              'Chapitre ${ch.position + 1} · ${ch.title}',
              // Le titre de l'élément vient en dernier, et seulement s'il
              // dit quelque chose de plus que son rang.
              if ((element?.title ?? '').isNotEmpty &&
                  element!.title != ch.title)
                element!.title,
            ].join(' · '),
          ),

          // La description du chapitre, sous la vidéo : demandée le 02/10, et
          // c'est le bon endroit — on la lit en regardant, pas dans un
          // sommaire qu'on a déjà quitté.
          if ((ch.description ?? '').isNotEmpty) ...[
            const Gap(AppSpacing.md),
            Text(
              ch.description!,
              style: const TextStyle(
                fontSize: 15,
                height: 1.5,
                color: AppColors.textSecondary,
              ),
            ),
          ],

          /*
           * La porte vers le fil à deux, et rien de plus.
           *
           * Un champ de saisie ici aurait ouvert une conversation que
           * personne ne retrouve : on écrit en regardant une vidéo, le
           * professeur répond deux jours plus tard, et le fil n'existe que
           * dans cet écran-là. Il vit maintenant dans l'onglet Messages, avec
           * les autres.
           *
           * Nul pour un professeur qui relit son propre cours : il n'a
           * personne à qui écrire.
           */
          if (onEcrire != null) ...[
            const Gap(AppSpacing.md),
            Align(
              alignment: Alignment.centerLeft,
              child: OutlinedButton.icon(
                onPressed: onEcrire,
                icon: const Icon(Icons.forum_outlined, size: 18),
                label: const Text('Écrire au professeur'),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Le sommaire : un chapitre par tiroir, vidéos et ressources dedans.
class _Sommaire extends StatelessWidget {
  const _Sommaire({
    required this.chapitres,
    required this.courant,
    required this.onChoisir,
    required this.onRessource,
  });

  final List<CourseChapter> chapitres;
  final CourseItem? courant;
  final void Function(CourseChapter, CourseItem) onChoisir;

  /// Ouvrir un exercice ou un lien. Separe de [onChoisir] : une ressource ne
  /// remplace pas la video a l'ecran, elle s'ouvre a cote.
  final void Function(CourseItem) onRessource;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      const KitSectionTitle(title: 'Sommaire'),
      for (final chapitre in chapitres)
        KitCard(
          padding: EdgeInsets.zero,
          child: ExpansionTile(
            // Le chapitre en cours s'ouvre seul : reprendre un cours ne doit
            // pas commencer par déplier dix tiroirs.
            initiallyExpanded: chapitre.items.any((i) => i.id == courant?.id),
            tilePadding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
            title: Text(
              '${chapitre.position + 1}. ${chapitre.title}',
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w700,
                color: AppColors.textPrimary,
              ),
            ),
            subtitle: Text(
              [
                if (chapitre.videos.isNotEmpty)
                  '${chapitre.videos.length} vidéo'
                      '${chapitre.videos.length > 1 ? 's' : ''}',
                if (chapitre.resources.isNotEmpty)
                  '${chapitre.resources.length} ressource'
                      '${chapitre.resources.length > 1 ? 's' : ''}',
              ].join(' · '),
              style: const TextStyle(
                fontSize: 13,
                color: AppColors.textSecondary,
              ),
            ),
            children: [
              for (final element in chapitre.items)
                ListTile(
                  leading: Icon(
                    switch (element.kind) {
                      CourseItemKind.video => Icons.play_circle_outline,
                      CourseItemKind.document => Icons.description_outlined,
                      CourseItemKind.link => Icons.link,
                    },
                    size: 22,
                    color: element.id == courant?.id
                        ? AppColors.primary
                        : AppColors.textTertiary,
                  ),
                  title: Text(
                    element.title,
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: element.id == courant?.id
                          ? FontWeight.w700
                          : FontWeight.w500,
                      color: element.id == courant?.id
                          ? AppColors.primary
                          : AppColors.textPrimary,
                    ),
                  ),
                  // Une ligne grisee sans raison se lit comme une panne. Dire
                  // « Bientot disponible » dit la verite : le professeur n'a
                  // pas encore depose ce fichier.
                  subtitle: element.source == null
                      ? Text(
                          element.durationSeconds == null
                              ? 'Bientôt disponible'
                              : '${_duree(element.durationSeconds!)} · '
                                    'Bientôt disponible',
                        )
                      : element.durationSeconds == null
                      ? null
                      : Text(_duree(element.durationSeconds!)),
                  // Une vidéo sans fichier ne se joue pas : le signaler par
                  // une ligne grisée vaut mieux qu'un cadre noir au clic.
                  enabled: element.source != null,
                  onTap: switch (element.kind) {
                    CourseItemKind.video =>
                      element.isPlayable
                          ? () => onChoisir(chapitre, element)
                          : null,
                    // Une ressource qui ne fait rien au clic se lit comme une
                    // panne : le professeur l'a deposee, elle doit s'ouvrir.
                    _ =>
                      element.source == null
                          ? null
                          : () => onRessource(element),
                  },
                ),
            ],
          ),
        ),
    ],
  );

  static String _duree(int secondes) => dureeLisible(secondes);
}

/// « 7 min 30 » — la durée d'une vidéo, telle qu'on la lit.
///
/// Hors des deux classes qui s'en servent : le sommaire l'affichait déjà,
/// l'en-tête la montre maintenant, et deux copies d'une même mise en forme
/// finissent par dire deux choses.
String dureeLisible(int secondes) {
  final m = secondes ~/ 60;
  final s = secondes % 60;
  return '$m min ${s.toString().padLeft(2, '0')}';
}

/// Les commentaires sous la vidéo.
class _Commentaires extends ConsumerStatefulWidget {
  const _Commentaires({super.key, required this.item});

  final CourseItem item;

  @override
  ConsumerState<_Commentaires> createState() => _CommentairesState();
}

class _CommentairesState extends ConsumerState<_Commentaires> {
  final _champ = TextEditingController();
  bool _envoi = false;

  @override
  void dispose() {
    _champ.dispose();
    super.dispose();
  }

  Future<void> _envoyer() async {
    final texte = _champ.text.trim();
    final session = ref.read(currentSessionProvider);
    if (texte.isEmpty || session == null) return;

    setState(() => _envoi = true);
    try {
      await ref
          .read(courseContentRepositoryProvider)
          .comment(
            itemId: widget.item.id,
            authorId: session.userId,
            body: texte,
          );
      _champ.clear();
      ref.invalidate(courseCommentsProvider(widget.item.id));
    } finally {
      if (mounted) setState(() => _envoi = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final commentaires =
        ref.watch(courseCommentsProvider(widget.item.id)).valueOrNull ??
        const [];
    final connecte = ref.watch(currentSessionProvider) != null;

    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.lg,
        0,
        AppSpacing.lg,
        AppSpacing.xxl,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          KitSectionTitle(
            title: commentaires.isEmpty
                ? 'Questions'
                : 'Questions (${commentaires.length})',
          ),

          if (commentaires.isEmpty)
            const Text(
              'Aucune question sur cette vidéo. Posez la première : le '
              'professeur reçoit la notification.',
              style: TextStyle(fontSize: 15, color: AppColors.textSecondary),
            ),

          for (final commentaire in commentaires)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.md),
              child: KitCard(
                // La réponse du professeur se distingue : sur une question de
                // cours, qui répond change tout.
                color: commentaire.fromTeacher
                    ? AppColors.primarySurface
                    : null,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            commentaire.authorName.isEmpty
                                ? 'Participant'
                                : commentaire.authorName,
                            style: const TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w700,
                              color: AppColors.textPrimary,
                            ),
                          ),
                        ),
                        if (commentaire.fromTeacher)
                          const StatusPill(
                            label: 'Professeur',
                            tone: StatusTone.primary,
                          ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      commentaire.body,
                      style: const TextStyle(
                        fontSize: 15,
                        height: 1.45,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
            ),

          if (connecte) ...[
            const Gap(AppSpacing.md),
            TextField(
              controller: _champ,
              minLines: 1,
              maxLines: 4,
              decoration: InputDecoration(
                hintText: 'Posez votre question…',
                suffixIcon: IconButton(
                  onPressed: _envoi ? null : _envoyer,
                  tooltip: 'Poser ma question',
                  icon: const Icon(Icons.send, size: 20),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
