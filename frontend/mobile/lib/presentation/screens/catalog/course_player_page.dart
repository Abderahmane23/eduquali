import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:video_player/video_player.dart';

import '../../../core/constants/app_constants.dart';
import '../../../core/storage/garde_hors_ligne.dart';
import '../../../data/remote/catalogue_api.dart';
import '../../../data/remote/telechargements_api.dart';
import '../../../domain/usecases/telechargement.dart';
import '../../../data/remote/compteurs_api.dart';
import '../../../data/repositories/course_content_repository.dart';
import '../../../domain/usecases/subscription_rules.dart';
import '../../../data/local/positions_de_lecture.dart';
import '../../../domain/usecases/reprise_lecture.dart';
import '../../../domain/usecases/vue_comptee.dart';
import '../billing/subscription_sheet.dart';
import '../../../data/repositories/video_courses_repository.dart';
import '../../providers/core_providers.dart';
import '../../providers/feature_providers.dart';
import '../../providers/session_providers.dart';
import '../../theme/app_theme.dart';
import '../../widgets/barre_de_lecture.dart';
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

  /// Le droit de garder un cours sur l'appareil (A7).
  ///
  /// Demandé une fois à l'ouverture, et non à chaque vidéo : la réponse ne
  /// change pas pendant qu'on regarde un cours, et la redemander coûterait
  /// un aller-retour par ligne du sommaire.
  DroitDeTelecharger? _droit;

  /// L'identifiant de la vidéo en cours de garde, s'il y en a une.
  ///
  /// Une à la fois : deux téléchargements de 300 Mo en parallèle sur une
  /// ligne guinéenne ne vont pas deux fois plus vite, ils échouent deux fois.
  String? _garde;

  /// Cette vidéo a-t-elle des sous-titres ? (A8)
  ///
  /// Remis à faux à chaque vidéo ouverte : une bibliothèque où un cours sur
  /// dix est sous-titré, et un bouton qui resterait d'une vidéo à l'autre,
  /// promettrait un texte qui n'arrive jamais.
  bool _aDesSousTitres = false;

  /// Sont-ils affichés ?
  ///
  /// Gardé entre deux vidéos du même cours, comme la vitesse : quelqu'un qui
  /// lit les sous-titres les lit pour tout le cours. Les recacher au chapitre
  /// suivant l'oblige à les rallumer six fois.
  bool _sousTitresVisibles = true;

  /// Les compteurs affichés par la colonne latérale.
  ///
  /// Tenus ici plutôt que relus du serveur après chaque geste : un j'aime
  /// doit se voir au doigt, pas au retour du réseau. Le serveur tranche
  /// quand sa réponse arrive, et c'est elle qui est gardée.
  Compteurs _compteurs = const Compteurs();

  /// La vitesse de lecture, gardée entre deux vidéos du même cours.
  ///
  /// Gardée, parce que quelqu’un qui écoute à 1,5× le fait pour tout le
  /// cours, pas pour une vidéo. La remettre à 1× au chapitre suivant
  /// l’oblige à la rechoisir six fois.
  ///
  /// Pas retenue entre deux ouvertures de l’application, en revanche :
  /// une vitesse choisie la semaine dernière surprend, et on cherche
  /// pourquoi la voix est bizarre.
  double _vitesse = 1.0;

  /// Où chaque vidéo s’est arrêtée.
  ///
  /// Nul tant que `SharedPreferences` n’est pas ouvert — il l’est en
  /// `initState`, par un `Future`. Un lecteur ouvert dans la seconde qui
  /// suit ne reprend donc pas ; c’est préférable à une attente devant un
  /// écran noir pour gagner cinq secondes de vidéo.
  PositionsDeLecture? _positions;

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
      ref.read(currentSessionProvider)?.studentId != null &&
      ref.read(videoCourseProvider(widget.courseId)).valueOrNull != null;

  /// La section des questions, pour que le bouton de la colonne y mène.
  final _ancreQuestions = GlobalKey();

  @override
  void initState() {
    super.initState();
    _charger();
    _lireLesCompteurs();
  
    /*
     * Les positions de lecture, ouvertes sans attendre.
     *
     * `SharedPreferences.getInstance()` est un `Future` : l'attendre ici
     * retarderait le premier rendu, et ce que l’on gagnerait est une
     * reprise cinq secondes plus loin. L’écran s’ouvre, le lecteur part,
     * et la reprise marche à partir de la vidéo suivante si le fournisseur
     * n’était pas prêt.
     */
    SharedPreferences.getInstance().then((prefs) {
      if (mounted) setState(() => _positions = PositionsDeLecture(prefs));
    });}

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
    /*
     * La position est retenue à chaque battement, en secondes.
     *
     * `retenir` efface au lieu d’écrire quand la position ne vaut pas
     * la peine — sous dix secondes, ou à la fin. C’est ce qui fait
     * qu’un cours revu repart du début, et la règle vit dans
     * `reprise_lecture.dart` plutôt qu’ici : deux endroits qui
     * décideraient finiraient par ne plus dire la même chose.
     */
    final element = _element;
    if (element != null) {
      _positions?.retenir(
        itemId: element.id,
        position: lecteur.value.position,
        duree: lecteur.value.duration,
      );
    }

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

    /*
     * Le droit de garder (A7), demandé une fois.
     *
     * Sans `await` bloquant la suite : le sommaire doit s'afficher même si
     * le serveur est lent, et un bouton qui apparaît une seconde plus tard
     * vaut mieux qu'un écran vide pendant cette seconde.
     */
    if (_droit == null) {
      unawaited(
        ref.read(telechargementsApiProvider).droit().then((droit) {
          if (mounted) setState(() => _droit = droit);
        }),
      );
    }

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
    final studentId = ref.read(currentSessionProvider)?.studentId;

    // Sans compte famille, il n'y a pas de fil à ouvrir. Le bouton n'est
    // affiché que dans le cas contraire ; ceci garde le geste si l'état
    // change entre l'affichage et le doigt.
    if (cours == null || studentId == null) return;

    final filId = await ref
        .read(conversationsRepositoryProvider)
        .openForTeacher(teacherId: cours.teacherId, studentId: studentId);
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
    /*
     * Deux refus, deux phrases — depuis le 25/10.
     *
     * `ressource()` rendait `null` pour tout, et ce bloc disait donc
     * « vérifiez votre connexion » même quand la connexion allait bien et
     * que le document n'existait pas. Envoyer quelqu'un vérifier son réseau
     * pour un fichier absent, c'est le faire chercher là où il n'y a rien.
     *
     * `null` ne veut plus dire qu'une chose : le serveur a répondu que ça
     * n'existe pas. Le reste lève, avec une phrase qui dit laquelle.
     */
    AdresseDeRessource? adresse;
    try {
      adresse = await ref.read(catalogueApiProvider).ressource(element.id);
    } on CatalogueIndisponible catch (souci) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
        ..clearSnackBars()
        ..showSnackBar(SnackBar(content: Text('$souci Réessayez.')));
      return;
    }
    if (!mounted) return;

    if (adresse == null) {
      ScaffoldMessenger.of(context)
        ..clearSnackBars()
        ..showSnackBar(
          const SnackBar(content: Text('Ce document n’est plus disponible.')),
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
      // Une autre vidéo, d'autres sous-titres — ou aucun.
      _aDesSousTitres = false;
    });

    try {
      await lecteur.initialize();
      if (!mounted) return;
      lecteur.addListener(_battement);
      await lecteur.setVolume(_muet ? 0 : 1);

      /*
       * --- A8 : la reprise ----------------------------------------
       *
       * Après `initialize`, parce que la durée n’est connue qu’à ce
       * moment — et c’est elle qui décide si l’on reprend : une
       * position à trente secondes du bout veut dire « déjà vue ».
       *
       * Avant `play`, parce qu’un `seekTo` posé après fait entendre
       * deux secondes du début avant de sauter. Sur un cours, ces deux
       * secondes sont le bonjour du professeur, et on l’entend deux
       * fois.
       */
      final reprise = reprendreA(
        derniere: _positions?.derniere(element.id),
        duree: lecteur.value.duration,
      );
      if (reprise != null) await lecteur.seekTo(reprise);

      await lecteur.setPlaybackSpeed(_vitesse);
      setState(() {});
      await lecteur.play();

      /*
       * --- A8 : les sous-titres --------------------------------------
       *
       * APRÈS `play`, et c'est voulu : la lecture ne doit pas attendre un
       * aller-retour qui, neuf fois sur dix, rendra « pas de sous-titres ».
       * Sur une ligne guinéenne, ce serait trois secondes de cadre noir
       * avant chaque vidéo, payées par tout le monde pour le confort de
       * quelques-uns.
       *
       * Ils apparaissent donc en cours de route quand il y en a. C'est le
       * bon compromis : un sous-titre en retard d'une seconde se rattrape,
       * une vidéo en retard de trois ne se rattrape pas.
       */
      await _chargerLesSousTitres(lecteur, element.id);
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

  /// Garde une vidéo sur le téléphone (A7).
  ///
  /// Deux étapes, et la première n'est pas instantanée : Cloudflare fabrique
  /// le MP4 à la demande. Tant qu'il n'est pas prêt, **ce n'est pas un
  /// échec** — on le dit avec l'avancement, et on laisse réessayer.
  Future<void> _garder(CourseItem element) async {
    setState(() => _garde = element.id);
    try {
      final etat = await ref
          .read(telechargementsApiProvider)
          .preparer(element.id);

      if (!etat.pret || etat.url == null) {
        if (!mounted) return;
        _dire(
          etat.enEchec
              ? 'La préparation du fichier a échoué. Réessayez dans un '
                    'instant.'
              : 'Le fichier se prépare (${etat.avancement.round()} %). '
                    'Réessayez dans un instant.',
        );
        return;
      }

      final chemin = await GardeHorsLigne().garder(
        itemId: element.id,
        url: etat.url!,
      );
      if (!mounted) return;
      await ref
          .read(courseContentRepositoryProvider)
          .marquerGarde(element.id, chemin);
      if (!mounted) return;
      _dire('Gardé sur le téléphone. Vous pouvez le revoir sans réseau.');
      await _charger();
    } on TelechargementImpossible catch (erreur) {
      if (!mounted) return;
      // Quand c'est la porte d'A7 qui refuse, la phrase dit quoi faire —
      // et les deux refus ne demandent pas le même geste.
      _dire(
        erreur.refus != null ? motDuRefus(erreur.refus!) : erreur.message,
      );
    } on GardeImpossible catch (erreur) {
      if (mounted) _dire(erreur.message);
    } catch (erreur) {
      if (mounted) {
        _dire('Le téléchargement s’est interrompu. Réessayez : rien n’est '
            'perdu.');
      }
    } finally {
      if (mounted) setState(() => _garde = null);
    }
  }

  void _dire(String mot) {
    ScaffoldMessenger.of(context)
      ..clearSnackBars()
      ..showSnackBar(SnackBar(content: Text(mot)));
  }

  /// Va chercher les sous-titres et les pose, s'il y en a.
  ///
  /// Le contrôleur est passé plutôt que relu de `_lecteur` : entre le départ
  /// de la requête et son retour, l'élève a pu ouvrir une autre vidéo. Poser
  /// les sous-titres de la précédente sur celle-ci donnerait un texte qui ne
  /// correspond à rien — et personne ne saurait d'où il vient.
  Future<void> _chargerLesSousTitres(
    VideoPlayerController lecteur,
    String itemId,
  ) async {
    final vtt = await ref.read(catalogueApiProvider).sousTitres(itemId);
    if (!mounted || vtt == null || _lecteur != lecteur) return;

    await lecteur.setClosedCaptionFile(
      Future<ClosedCaptionFile>.value(WebVTTCaptionFile(vtt)),
    );
    if (!mounted || _lecteur != lecteur) return;
    setState(() => _aDesSousTitres = true);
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
      duration: AppMouvement.moyenne,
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

  /// Coupe la vidéo dès que la lecture se ferme.
  ///
  /// `pause` et non `dispose` : un renouvellement pendant que l’écran est
  /// ouvert doit redonner la vidéo là où elle était, et non rouvrir un
  /// lecteur vide.
  void _arreterSiBloque() {
    if (!ref.read(sursisProvider).bloquee) return;
    final lecteur = _lecteur;
    if (lecteur != null && lecteur.value.isPlaying) lecteur.pause();
    if (_pleinEcran) _basculerLePleinEcran();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _arreterSiBloque();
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
            sousTitres: _aDesSousTitres && _sousTitresVisibles,
          ),
        ),
      );
    }

    final cours = ref.watch(videoCourseProvider(widget.courseId)).valueOrNull;
    final sursis = ref.watch(sursisProvider);

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: Text(cours?.title ?? 'Cours'),
      ),
      body: SafeArea(
        /*
         * --- Le mur de fin d’abonnement (07/12) ------------------------
         *
         * Il remplace la vidéo, il ne se superpose pas à elle : un
         * dialogue par-dessus un lecteur qui tourne laisse le son passer,
         * et il se ferme d’un appui à côté. Ici il n’y a rien derrière.
         *
         * Le lecteur a déjà été arrêté par `_arreterSiBloque`, appelé
         * depuis `didChangeDependencies` : couper la vidéo depuis la
         * méthode de construction serait un effet de bord au milieu d’un
         * rendu, rejoué à chaque image.
         */
        child: sursis.bloquee
            ? _MurDeFinDAbonnement(jours: sursis.jours)
            : _chargement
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
    /*
      La vitesse (A8).

      Gardée dans l’état de l’écran et réappliquée à chaque vidéo ouverte
      (`_ouvrir`) : quelqu’un qui écoute à 1,5× le fait pour tout le cours,
      pas pour une vidéo. La remettre à 1× au chapitre suivant l’oblige à
      la rechoisir six fois.
    */
    vitesse: _vitesse,
    onVitesse: (v) async {
      setState(() => _vitesse = v);
      await _lecteur?.setPlaybackSpeed(v);
    },
    sousTitres: _sousTitresVisibles,
    onSousTitres: _aDesSousTitres
        ? () => setState(() => _sousTitresVisibles = !_sousTitresVisibles)
        : null,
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
        sousTitres: _aDesSousTitres && _sousTitresVisibles,
      ),
      _SousLaVideo(
        cours: ref.watch(videoCourseProvider(widget.courseId)).valueOrNull,
        chapitre: _chapitre,
        element: _element,
        onEcrire: _peutEcrire ? _ecrireAuProfesseur : null,
      ),
      const Divider(height: 1, color: AppColors.ligne),
      Padding(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: _Sommaire(
          chapitres: _chapitres,
          courant: _element,
          onChoisir: _ouvrir,
          onRessource: _ouvrirLaRessource,
          onGarder: _droit?.autorise ?? false ? _garder : null,
          enCoursDeGarde: _garde,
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
              onGarder: _droit?.autorise ?? false ? _garder : null,
              enCoursDeGarde: _garde,
            ),
          ],
        ),
      ),
      const VerticalDivider(width: 1, color: AppColors.ligne),
      Expanded(
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            _Video(
              controller: _lecteur,
              onFullscreen: _basculerLePleinEcran,
              fullscreen: false,
              colonne: _colonne(),
              sousTitres: _aDesSousTitres && _sousTitresVisibles,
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
    this.sousTitres = false,
  });

  final VideoPlayerController? controller;
  final VoidCallback onFullscreen;
  final bool fullscreen;

  /// Les sous-titres sont-ils à montrer ? (A8)
  final bool sousTitres;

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
              /*
               * Le surligneur, et c'est son emploi : « montrer les minutes
               * de presence, votre place, les mots a retenir ». La portion
               * vue d'une video est de la meme famille que la ligne du
               * temps d'une seance — ce qu'on a suivi. Les couleurs sont
               * celles par defaut de [BarreDeLecture].
               *
               * Aucun repere : un cours depose par un professeur n'a pas de
               * decoupage. Une barre sans repere est la bonne barre pour
               * lui — pas une barre avec un repere invente.
               */
              child: BarreDeLecture(controller: lecteur),
            ),

            /*
             * Les sous-titres (A8), au-dessus de la barre et non dessus.
             *
             * `ClosedCaption` les pose en bas de son parent ; sans ce
             * décalage, la dernière ligne passerait sous le fil de lecture,
             * qui est jaune — et un texte blanc sur un surligneur ne se lit
             * pas.
             */
            if (sousTitres)
              Positioned(
                left: AppSpacing.md,
                right: AppSpacing.xl,
                bottom: AppSpacing.lg,
                child: ValueListenableBuilder(
                  valueListenable: lecteur,
                  builder: (context, valeur, _) =>
                      ClosedCaption(text: valeur.caption.text),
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
                  // Dix secondes en arrière, dix en avant (lot 6, 26/12) :
                  // le geste qu'on fait quand une phrase n'est pas passée.
                  // La rediffusion les avait déjà ; le cours payé, non.
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      _Commande(
                        icon: Icons.replay_10,
                        tooltip: 'Reculer de 10 secondes',
                        onTap: () => lecteur.seekTo(
                          valeur.position - const Duration(seconds: 10),
                        ),
                      ),
                      _Commande(
                        icon: Icons.forward_10,
                        tooltip: 'Avancer de 10 secondes',
                        onTap: () => lecteur.seekTo(
                          valeur.position + const Duration(seconds: 10),
                        ),
                      ),
                    ],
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
              color: AppColors.encre,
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
                color: AppColors.crayon,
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
    required this.onGarder,
    required this.enCoursDeGarde,
  });

  final List<CourseChapter> chapitres;
  final CourseItem? courant;
  final void Function(CourseChapter, CourseItem) onChoisir;

  /// Ouvrir un exercice ou un lien. Separe de [onChoisir] : une ressource ne
  /// remplace pas la video a l'ecran, elle s'ouvre a cote.
  final void Function(CourseItem) onRessource;

  /// Garder la video sur le telephone (A7).
  ///
  /// Nul quand l'etablissement n'est pas abonne — et le bouton disparait
  /// alors, plutot que de rester gris. Un bouton desactive promet une action
  /// qui arrivera ; celle-ci n'arrivera pas pour ce compte.
  final void Function(CourseItem)? onGarder;

  /// L'identifiant de la video en cours de garde, s'il y en a une.
  final String? enCoursDeGarde;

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
                color: AppColors.encre,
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
                color: AppColors.crayon,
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
                        ? AppColors.violette
                        : AppColors.crayon,
                  ),
                  title: Text(
                    element.title,
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: element.id == courant?.id
                          ? FontWeight.w700
                          : FontWeight.w500,
                      color: element.id == courant?.id
                          ? AppColors.violette
                          : AppColors.encre,
                    ),
                  ),
                  // Une ligne grisee sans raison se lit comme une panne.
                  // « Indisponible » dit l'etat present : le professeur n'a
                  // pas encore depose ce fichier. « Bientot » promettait une
                  // date que personne ne tient (30/10).
                  subtitle: element.source == null
                      ? Text(
                          element.durationSeconds == null
                              ? 'Indisponible'
                              : '${_duree(element.durationSeconds!)} · '
                                    'Indisponible',
                        )
                      : element.durationSeconds == null
                      ? null
                      : Text(_duree(element.durationSeconds!)),
                  /*
                   * Garder sur le telephone (A7).
                   *
                   * Seulement sur une video, seulement si elle est lisible,
                   * et seulement si elle n'est pas deja gardee : `localPath`
                   * non nul veut dire que le fichier est la, et proposer de
                   * le reprendre ferait payer deux fois la meme ligne.
                   */
                  trailing:
                      onGarder != null &&
                          element.kind == CourseItemKind.video &&
                          element.isPlayable
                      ? (element.localPath != null
                            ? const Icon(
                                Icons.download_done_outlined,
                                size: 20,
                                color: AppColors.vertFonce,
                              )
                            : enCoursDeGarde == element.id
                            ? const SizedBox(
                                width: 20,
                                height: 20,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              )
                            : IconButton(
                                tooltip: 'Garder sur le téléphone',
                                icon: const Icon(Icons.download_outlined),
                                onPressed: enCoursDeGarde != null
                                    ? null
                                    : () => onGarder!(element),
                              ))
                      : null,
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
              style: TextStyle(fontSize: 15, color: AppColors.crayon),
            ),

          for (final commentaire in commentaires)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.md),
              child: KitCard(
                // La réponse du professeur se distingue : sur une question de
                // cours, qui répond change tout.
                color: commentaire.fromTeacher
                    ? AppColors.violettePale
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
                              color: AppColors.encre,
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
                        color: AppColors.crayon,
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

/// Ce qui s’affiche à la place du cours quand l’abonnement est fini.
///
/// --- Les trois choses qu’un état fermé doit dire ---------------------
///
/// La charte les nomme dans cet ordre : le **statut**, le **repère**, le
/// **chemin**. Un écran qui dit seulement « abonnement expiré » laisse la
/// personne deviner les deux autres.
///
///   * statut  : la lecture est fermée ;
///   * repère  : les fichiers déjà sur le téléphone partent dans N jours ;
///   * chemin  : un bouton qui mène au renouvellement.
///
/// Le délai est le fait qui décide : sans lui, personne ne sait s’il a une
/// heure ou un mois, et une famille qui a payé un cours apprendrait sa
/// disparition en l’ouvrant. Le dire est la contrepartie du blocage.
class _MurDeFinDAbonnement extends StatelessWidget {
  const _MurDeFinDAbonnement({required this.jours});

  /// Les jours qui restent avant que les fichiers soient effacés.
  ///
  /// Nul quand il n’y a rien en sursis : le repère disparaît alors, plutôt
  /// que d’annoncer « dans null jours ».
  final int? jours;

  @override
  Widget build(BuildContext context) {
    final restants = jours;

    return EtatFerme(
      icone: Icons.lock_clock,
      // Le statut, au présent, et sans le mot « expiré » : ce qui intéresse
      // la personne est ce qu’elle ne peut plus faire.
      statut: 'Vos cours sont en pause',
      explication:
          'Votre abonnement est arrivé à son terme. La lecture reprend dès '
          'que vous renouvelez.',
      // Le repère : le seul chiffre de cet écran, et le seul qui compte.
      // Pluriel juste à un jour près — « 1 jour », pas « 1 jours ».
      repere: restants == null
          ? null
          : restants == 0
          ? 'Les cours téléchargés ont été retirés de ce téléphone. Ils '
                'reviennent au renouvellement.'
          : 'Les cours déjà téléchargés restent sur ce téléphone encore '
                '$restants ${restants == 1 ? 'jour' : 'jours'}.',
      iconeDuRepere: Icons.sd_storage_outlined,
      actionLabel: 'Renouveler mon abonnement',
      // La feuille d’abonnement, celle que l’assistant ouvre déjà : un
      // second écran de formules divergerait sur le prix le jour où l’un
      // des deux change.
      onAction: () => showSubscriptionSheet(
        context,
        required: SubscriptionPlan.recommended,
        because:
            'Votre abonnement est arrivé à son terme. Il rouvre la lecture de '
            'tous vos cours, y compris ceux que vous avez déjà payés.',
      ),
    );
  }
}
