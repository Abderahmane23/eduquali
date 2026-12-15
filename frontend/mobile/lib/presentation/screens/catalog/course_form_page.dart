import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/constants/app_constants.dart';
import '../../../core/storage/document_pipeline.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/remote/cours_video_api.dart';
import '../../../data/repositories/course_content_repository.dart';
import '../../../data/repositories/video_courses_repository.dart';
import '../../providers/core_providers.dart';
import '../../providers/feature_providers.dart';
import '../../providers/session_providers.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';
import '../../widgets/picker_sheet.dart';
import '../../widgets/type_ahead.dart';

/// Créer un cours vidéo (note du 21/09, chapitres le 02/10).
///
/// Le cours se construit en chapitres : chacun porte un titre, ce qu'il
/// traite, ses vidéos et ses ressources. C'est la forme sous laquelle l'élève
/// le lira, et la saisir autrement obligerait à deviner le découpage après
/// coup.
///
/// La commission est affichée **avant** la publication, avec ce qui reste au
/// professeur : découvrir la retenue au moment du premier virement est la
/// meilleure façon de perdre quelqu'un.
///
/// Le taux n'est pas écrit ici — il vient de `AppConstants`, et une épreuve
/// le compare à `shared/formules/formules.json`. Il valait 20 % jusqu'au
/// 22/10 ; l'écrire en toutes lettres dans un commentaire est ce qui l'a
/// laissé mentir pendant que la valeur bougeait.
class CourseFormPage extends ConsumerStatefulWidget {
  const CourseFormPage({super.key});

  @override
  ConsumerState<CourseFormPage> createState() => _CourseFormPageState();
}

/// Un fichier ou un lien posé dans un chapitre, avant publication.
class _Element {
  _Element({required this.kind, required this.title, this.path, this.fichier});

  final CourseItemKind kind;

  /// Ce que l'élève lira. **Jamais le nom du fichier.**
  ///
  /// Il l'était jusqu'au 22/10 : choisir une vidéo posait
  /// `title: fichier.name`, et le lecteur affichait donc
  /// « VID_20260912_143052.mp4 » en tête de l'écran d'un cours payé. Un nom
  /// de fichier dit ce qu'un appareil a enregistré, pas ce qu'on va
  /// apprendre.
  String title;

  /// Le fichier sur l'appareil — nul pour un lien.
  final String? path;

  // L'adresse d'un lien vivait ici. Le bouton qui la posait est parti le
  // 24/10 — voir la rangee des boutons d'un chapitre — et plus rien ne la
  // remplissait. Un champ toujours nul se lit comme un champ qu'on a oublie
  // de brancher, et quelqu'un finit par le rebrancher.

  /// Le nom du fichier choisi, gardé pour le professeur seul.
  ///
  /// Il le voit sous le titre pendant qu'il construit son cours — c'est ce
  /// qui lui dit quelle vidéo il vient de poser. L'élève ne le voit jamais.
  final String? fichier;
}

/// Un chapitre en cours de saisie.
///
/// Porte ses propres contrôleurs : partager un contrôleur entre chapitres
/// ferait que taper dans l'un écrirait dans l'autre.
class _Chapitre {
  _Chapitre();

  final titre = TextEditingController();
  final description = TextEditingController();
  final List<_Element> elements = [];

  /// Ouvert à la création : un chapitre replié à la seconde où on l'ajoute
  /// donne l'impression que le bouton n'a rien fait.
  bool ouvert = true;

  List<_Element> get videos =>
      elements.where((e) => e.kind == CourseItemKind.video).toList();

  List<_Element> get ressources =>
      elements.where((e) => e.kind != CourseItemKind.video).toList();

  void dispose() {
    titre.dispose();
    description.dispose();
  }
}

class _CourseFormPageState extends ConsumerState<CourseFormPage> {
  final _title = TextEditingController();
  final _description = TextEditingController();
  final _price = TextEditingController();

  /// Un chapitre d'avance : un professeur qui vend une seule vidéo n'a pas à
  /// comprendre ce qu'est un chapitre avant de pouvoir commencer.
  final List<_Chapitre> _chapitres = [_Chapitre()];

  /// Ou en est la publication, pour le dire pendant qu'elle dure.
  ///
  /// Trois etapes, et la deuxieme peut durer des minutes. Un bouton
  /// « Publication… » sans rien d'autre laisse croire a un blocage, et on
  /// quitte l'ecran — ce qui interrompt l'envoi.
  String? _etape;

  /// La fraction envoyee de la video courante, ou `null` hors envoi.
  double? _avancement;

  String? _subjectId;

  /// Les classes auxquelles le cours s'adresse.
  ///
  /// Posées le 22/10. La colonne existait, `create()` les acceptait, et
  /// l'écran ne les demandait pas : **tout** cours partait sans classe. Le
  /// catalogue ne pouvait donc rien filtrer, et une famille de 6ème se
  /// voyait proposer un cours de Terminale.
  final Set<String> _levelIds = {};
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _title.dispose();
    _description.dispose();
    _price.dispose();
    for (final chapitre in _chapitres) {
      chapitre.dispose();
    }
    super.dispose();
  }

  int get _amount => int.tryParse(_price.text.trim()) ?? 0;

  int get _nombreDeVideos =>
      _chapitres.fold(0, (total, c) => total + c.videos.length);

  /// Ce qui manque, en une phrase. `null` = publiable.
  String? get _blocking {
    if (_title.text.trim().isEmpty) return 'Donnez un titre à votre cours.';
    if (_nombreDeVideos == 0) return 'Ajoutez au moins une vidéo.';
    for (var i = 0; i < _chapitres.length; i++) {
      if (_chapitres[i].titre.text.trim().isEmpty) {
        return 'Donnez un titre au chapitre ${i + 1}.';
      }
    }
    // Un chapitre vide s'afficherait dans le sommaire de l'élève comme une
    // ligne sur laquelle on ne peut pas cliquer.
    for (var i = 0; i < _chapitres.length; i++) {
      if (_chapitres[i].elements.isEmpty) {
        return 'Le chapitre ${i + 1} est vide : ajoutez une vidéo ou '
            'supprimez-le.';
      }
    }
    /*
     * A5 : les deux bornes, et le zéro permis.
     *
     * Le zéro l'est côté serveur depuis le début — « un cours offert fait
     * venir du monde sur les suivants » — et cet écran le refusait : un
     * cours gratuit était impossible depuis le téléphone, possible depuis le
     * site.
     *
     * Le maximum, lui, n'existait pas ici. On tapait 5 000 000, l'encadré
     * au-dessous annonçait « il te revient 4 000 000 GNF », et le serveur
     * refusait. Le chiffre rassurait au moment où il était faux.
     */
    if (_price.text.trim().isEmpty) {
      return 'Indiquez le prix de votre cours, ou 0 pour l’offrir.';
    }
    if (_amount < AppConstants.prixCoursVideoMin) {
      return 'Le prix ne peut pas être négatif.';
    }
    if (_amount > AppConstants.prixCoursVideoMax) {
      return 'Le prix maximum est de '
          '${Fmt.money(AppConstants.prixCoursVideoMax)}.';
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final subjects = ref.watch(subjectsProvider).valueOrNull ?? const [];
    final niveaux = ref.watch(levelsProvider).valueOrNull ?? const [];

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: const Text('Créer un cours'),
      ),
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: ListView(
                // `AppSpacing.page` ne borde que les côtés : le premier
                // champ collait à la barre de titre et le dernier à la
                // barre d'action, comme si le formulaire était tronqué.
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.lg,
                  AppSpacing.xl,
                  AppSpacing.lg,
                  AppSpacing.xxl,
                ),
                children: [
                  TextField(
                    controller: _title,
                    autofocus: true,
                    textCapitalization: TextCapitalization.sentences,
                    onChanged: (_) => setState(() {}),
                    decoration: const InputDecoration(
                      labelText: 'Titre · obligatoire',
                      hintText: 'Les fonctions affines, de A à Z',
                    ),
                  ),
                  const Gap(AppSpacing.lg),
                  TextField(
                    controller: _description,
                    maxLines: 3,
                    decoration: const InputDecoration(
                      labelText: 'Ce que l’élève va apprendre (facultatif)',
                    ),
                  ),

                  const Gap(AppSpacing.lg),
                  Text('Matière', style: text.titleSmall),
                  const Gap(AppSpacing.sm),
                  TypeAheadTags(
                    options: [
                      for (final subject in subjects)
                        PickerOption(value: subject.id, label: subject.name),
                    ],
                    // Une seule matière par cours : réappuyer sur
                    // l'étiquette la retire, c'est le seul moyen de revenir
                    // en arrière.
                    selected: _subjectId == null ? const [] : [_subjectId!],
                    hint: 'Tapez une matière…',
                    emptyMessage: 'Aucune matière ne correspond',
                    onToggle: (id) => setState(
                      () => _subjectId = _subjectId == id ? null : id,
                    ),
                  ),

                  const Gap(AppSpacing.lg),
                  Text('Classes', style: text.titleSmall),
                  const Gap(4),
                  Text(
                    'Celles à qui ce cours s’adresse. Il n’apparaîtra qu’à '
                    'elles dans le catalogue.',
                    style: text.bodySmall?.copyWith(
                      color: AppColors.crayon,
                    ),
                  ),
                  const Gap(AppSpacing.sm),
                  TypeAheadTags(
                    options: [
                      for (final niveau in niveaux)
                        PickerOption(value: niveau.id, label: niveau.name),
                    ],
                    // Plusieurs, contrairement à la matière : le même cours
                    // de proportionnalité sert la 8ème et la 9ème, et
                    // obliger à le publier deux fois ferait deux cours à
                    // tenir à jour.
                    selected: _levelIds.toList(),
                    hint: 'Tapez une classe…',
                    emptyMessage: 'Aucune classe ne correspond',
                    onToggle: (id) => setState(
                      () => _levelIds.contains(id)
                          ? _levelIds.remove(id)
                          : _levelIds.add(id),
                    ),
                  ),

                  const Gap(AppSpacing.xl),
                  Text('Programme du cours', style: text.titleSmall),
                  const Gap(4),
                  Text(
                    'Un chapitre par partie du cours. L’élève les voit dans '
                    'cet ordre.',
                    style: text.bodySmall?.copyWith(
                      color: AppColors.crayon,
                    ),
                  ),
                  const Gap(AppSpacing.md),
                  for (var i = 0; i < _chapitres.length; i++)
                    Padding(
                      padding: const EdgeInsets.only(bottom: AppSpacing.md),
                      child: _CarteChapitre(
                        chapitre: _chapitres[i],
                        rang: i + 1,
                        // Le seul chapitre ne se supprime pas : un cours sans
                        // chapitre n'aurait plus d'endroit où déposer une
                        // vidéo.
                        onSupprimer: _chapitres.length == 1
                            ? null
                            : () => _supprimerChapitre(i),
                        onVideo: () => _ajouterFichier(
                          _chapitres[i],
                          CourseItemKind.video,
                        ),
                        onRessource: () => _ajouterFichier(
                          _chapitres[i],
                          CourseItemKind.document,
                        ),
                        onRetirer: (element) => setState(
                          () => _chapitres[i].elements.remove(element),
                        ),
                        onChange: () => setState(() {}),
                      ),
                    ),
                  OutlinedButton.icon(
                    onPressed: _ajouterChapitre,
                    icon: const Icon(Icons.add, size: 18),
                    label: const Text('Ajouter un chapitre'),
                  ),

                  const Gap(AppSpacing.xl),
                  TextField(
                    controller: _price,
                    keyboardType: TextInputType.number,
                    onChanged: (_) => setState(() {}),
                    decoration: const InputDecoration(
                      labelText: 'Prix du cours',
                      suffixText: 'GNF',
                    ),
                  ),
                  if (_amount > 0) ...[
                    const Gap(AppSpacing.md),
                    _Commission(price: _amount),
                  ],

                  if (_error != null) ...[
                    const Gap(AppSpacing.lg),
                    InfoBanner(
                      message: _error!,
                      tone: StatusTone.danger,
                      icon: Icons.error_outline,
                    ),
                  ],
                ],
              ),
            ),

            // Le bouton ne defile plus avec le formulaire : sa raison
            // d'etre desactive — ce qui manque encore — s'affiche juste
            // au-dessus, la ou on la lira.
            /*
             * --- Ou en est la publication (27/10) ---------------------
             *
             * Elle a trois etapes, et la deuxieme peut durer des minutes :
             * un cours de quatre videos filmees au telephone, c'est plusieurs
             * centaines de megaoctets sur une connexion guineenne.
             *
             * Un bouton « Publication… » sans rien d'autre laisse croire a
             * un blocage. Et ce qu'on fait devant un ecran bloque, c'est le
             * quitter — ce qui **interrompt l'envoi**. La barre dit donc quelle
             * etape, et ou en est la video courante.
             */
            if (_etape case final etape?)
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.lg,
                  0,
                  AppSpacing.lg,
                  AppSpacing.sm,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    MetaText(etape),
                    const Gap(AppSpacing.xs),
                    // Indetermine hors envoi : une barre a zero pendant la
                    // creation du cours se lirait comme un envoi en panne.
                    LinearProgressIndicator(value: _avancement),
                    if (_avancement case final part?) ...[
                      const Gap(AppSpacing.xs),
                      MetaText('${(part * 100).round()} %'),
                    ],
                  ],
                ),
              ),
            StickyActionBar(
              label: 'Mettre en vente',
              busy: _busy,
              note: _blocking,
              onPressed: _blocking != null ? null : _publish,
            ),
          ],
        ),
      ),
    );
  }

  void _ajouterChapitre() {
    setState(() {
      // Les précédents se replient : dix chapitres ouverts font un formulaire
      // de trois écrans de haut, et on perd celui qu'on vient d'ajouter.
      for (final chapitre in _chapitres) {
        chapitre.ouvert = false;
      }
      _chapitres.add(_Chapitre());
    });
  }

  void _supprimerChapitre(int index) {
    setState(() => _chapitres.removeAt(index).dispose());
  }

  /// « Vidéo 2 », « Document 1 » — le rang dans son chapitre.
  ///
  /// La même forme que celle qu'emploie la reprise des anciens cours
  /// (`_materialiserLesAnciensChemins`), pour qu'un cours d'avant et un
  /// cours d'aujourd'hui se lisent pareil.
  static String _titreParDefaut(_Chapitre chapitre, CourseItemKind kind) {
    final mot = switch (kind) {
      CourseItemKind.video => 'Vidéo',
      CourseItemKind.document => 'Document',
      CourseItemKind.link => 'Lien',
    };
    final deja = chapitre.elements.where((e) => e.kind == kind).length;
    return '$mot ${deja + 1}';
  }

  /// Choisit une vidéo ou une ressource et la pose dans le chapitre.
  Future<void> _ajouterFichier(_Chapitre chapitre, CourseItemKind kind) async {
    final pipeline = ref.read(documentPipelineProvider);
    try {
      final fichier = kind == CourseItemKind.video
          ? await pipeline.pickCourseVideo()
          : await pipeline.pickCourseResource();
      if (fichier == null || !mounted) return;
      setState(
        () => chapitre.elements.add(
          _Element(
            kind: kind,
            // Un rang, et non le nom du fichier. Le professeur le renomme
            // d'un geste ; l'élève, lui, ne verra jamais
            // « VID_20260912_143052.mp4 » en tête d'un cours qu'il a payé.
            title: _titreParDefaut(chapitre, kind),
            path: fichier.path,
            fichier: fichier.name,
          ),
        ),
      );
    } on MediaTooLarge catch (refus) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('$refus')));
    }
  }

  /// Ajoute un lien — une vidéo déjà en ligne, un document partagé.
  ///
  /// Un professeur dont la vidéo est déjà sur Internet n'a pas à la
  /// retélécharger pour la redéposer, sur une connexion qui se paie au mégaoctet.

  /// Le contrat, avant la mise en vente.
  ///
  /// --- Pourquoi une porte, et pas un encadré de plus ---------------------
  ///
  /// La retenue s'affichait déjà sous le prix. La lire et l'accepter ne sont
  /// pas le même geste : un encadré se traverse du regard, et c'est
  /// précisément ce qu'on fait d'un encadré qui parle d'argent avant un
  /// bouton qu'on veut atteindre.
  ///
  /// Un professeur qui découvre la retenue au premier virement a raison de
  /// se sentir trompé — et il n'aura pas tort, puisque rien ne lui aura
  /// demandé son accord.
  ///
  /// --- Pourquoi « Plus tard » et non « Annuler » -------------------------
  ///
  /// Refuser ne doit pas perdre le cours. Tout est saisi, les chapitres sont
  /// là : la feuille se ferme, le formulaire reste, et il publie quand il
  /// veut. « Annuler » laisserait croire qu'on jette.
  Future<bool> _contratAccepte() async {
    final part = (AppConstants.videoCourseCommission * 100).round();
    final net = AppConstants.videoCourseNet(_amount);

    final accepte = await showModalBottomSheet<bool>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (feuille) => Padding(
        padding: AppSpacing.page,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Mettre ce cours en vente',
              style: Theme.of(feuille).textTheme.titleLarge,
            ),
            const Gap(AppSpacing.md),
            Text(
              'Vous ne payez rien pour publier. Sur chaque vente, EduQuali '
              'garde $part % — hébergement des vidéos et encaissement.',
            ),
            const Gap(AppSpacing.md),
            AppCard(
              color: AppColors.violettePale,
              borderColor: AppColors.violettePale,
              child: Text(
                'Sur ${Fmt.money(_amount)}, il vous revient '
                '${Fmt.money(net)}.',
                style: Theme.of(feuille).textTheme.titleSmall,
              ),
            ),
            const Gap(AppSpacing.md),
            const MetaText(
              'Le prix affiché à l’élève est celui que vous fixez. Vous '
              'pouvez retirer votre cours de la vente à tout moment ; les '
              'élèves qui l’ont déjà acheté le gardent.',
            ),
            const Gap(AppSpacing.lg),
            SizedBox(
              width: double.infinity,
              height: 52,
              child: FilledButton(
                onPressed: () => Navigator.pop(feuille, true),
                child: const Text('J’accepte et je publie'),
              ),
            ),
            const Gap(AppSpacing.sm),
            SizedBox(
              width: double.infinity,
              child: TextButton(
                // Refuser ne perd rien : le formulaire reste tel quel.
                onPressed: () => Navigator.pop(feuille, false),
                child: const Text('Plus tard'),
              ),
            ),
            const Gap(AppSpacing.lg),
          ],
        ),
      ),
    );
    return accepte == true;
  }

  /*
   * =====================================================================
   * Publier : sur le serveur, et dans cet ordre (27/10)
   * =====================================================================
   *
   * --- Ce que faisait cette methode, et pourquoi c'etait sans effet ----
   *
   * Elle ecrivait le cours et ses chapitres dans la **base locale**, avec les
   * chemins des fichiers sur l'appareil. Aucun appel reseau.
   *
   * Donc un cours publie depuis le telephone n'existait **que sur ce
   * telephone** : aucune famille ne le voyait, personne ne pouvait l'acheter,
   * et son auteur lui-meme ne le retrouvait pas — son catalogue lit le
   * serveur. Mesure en base avant ce changement : vingt-cinq elements de
   * cours, **aucun avec un fichier**, et les vingt-cinq venaient du site.
   *
   * Et c'est l'APK qui circule de main en main, pas le site : les gens qui
   * ont le produit ne pouvaient pas le remplir.
   *
   * --- L'ordre, et pourquoi il n'est pas interchangeable ---------------
   *
   *   1. **le cours et ses chapitres** — le serveur rend des identifiants de
   *      chapitre qu'on ne peut pas deviner, et le cours nait en `DRAFT` ;
   *   2. **les videos**, une par une, dans leur chapitre ;
   *   3. **la mise en vente**, en dernier.
   *
   * Publier avant le depot mettrait un cours **en vente et vide**. C'est
   * pourquoi le serveur le cree en brouillon et que la mise en vente est un
   * geste separe : l'ordre est tenu par le serveur, pas par cet ecran.
   */
  Future<void> _publish() async {
    final teacherId = ref.read(currentTeacherIdProvider);
    if (teacherId == null) return;

    // Le contrat d'abord. Un refus laisse le formulaire intact.
    if (!await _contratAccepte()) return;
    if (!mounted) return;

    final api = ref.read(coursVideoApiProvider);
    final matiereId = _subjectId;
    if (matiereId == null) {
      setState(() => _error = 'Choisissez la matière de votre cours.');
      return;
    }

    setState(() {
      _busy = true;
      _error = null;
      _etape = 'Création du cours…';
      _avancement = null;
    });

    try {
      // --- 1. Le cours et ses chapitres --------------------------------
      final cree = await api.creer(
        titre: _title.text,
        matiereId: matiereId,
        niveauIds: _levelIds.toList(),
        prix: _amount,
        description: _description.text,
        chapitres: [
          for (final chapitre in _chapitres)
            (
              titre: chapitre.titre.text,
              description: chapitre.description.text,
            ),
        ],
      );

      // --- 2. Les videos, dans leur chapitre ---------------------------
      //
      // Associees **par rang** : les chapitres reviennent dans l'ordre
      // envoye, et c'est le seul lien possible — les identifiants viennent
      // du serveur.
      final aDeposer = <({String chapitreId, _Element element})>[];
      for (var i = 0; i < _chapitres.length; i++) {
        if (i >= cree.chapitres.length) break;
        for (final video in _chapitres[i].videos) {
          if (video.path == null) continue;
          aDeposer.add((chapitreId: cree.chapitres[i].id, element: video));
        }
      }

      for (var i = 0; i < aDeposer.length; i++) {
        final quoi = aDeposer[i];
        if (!mounted) return;
        setState(() {
          _etape = 'Envoi de la vidéo ${i + 1} sur ${aDeposer.length}…';
          _avancement = 0;
        });

        await api.deposerUneVideo(
          chapitreId: quoi.chapitreId,
          titre: quoi.element.title,
          fichier: File(quoi.element.path!),
          // L'avancement, et il n'est pas decoratif : un envoi de 400 Mo sur
          // une connexion guineenne ressemble a un ecran fige, et la personne
          // quitte l'application au bout de deux minutes.
          avancement: (part) {
            if (mounted) setState(() => _avancement = part);
          },
        );
      }

      // --- 3. La mise en vente, en dernier ------------------------------
      if (!mounted) return;
      setState(() {
        _etape = 'Mise en vente…';
        _avancement = null;
      });
      await api.publier(cree.id);

      refreshVideoCourses(ref);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            aDeposer.isEmpty
                ? 'Votre cours est en vente.'
                : 'Votre cours est en vente, avec '
                      '${aDeposer.length} vidéo'
                      '${aDeposer.length > 1 ? "s" : ""}.',
          ),
        ),
      );
      context.pop();
    } on DepotImpossible catch (refus) {
      // Le message du serveur tel quel. Il dit quoi faire : « découpez-la en
      // deux chapitres », « redéposez-la », « matière inconnue ».
      setState(() => _error = refus.message);
    } on VideoCourseException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) {
        setState(() {
          _busy = false;
          _etape = null;
          _avancement = null;
        });
      }
    }
  }
}

/// Un chapitre, replié ou ouvert.
///
/// Replié, l'en-tête dit ce qu'il contient : sans ce décompte, refermer un
/// chapitre reviendrait à le perdre de vue.
class _CarteChapitre extends StatelessWidget {
  const _CarteChapitre({
    required this.chapitre,
    required this.rang,
    required this.onVideo,
    required this.onRessource,
    required this.onRetirer,
    required this.onChange,
    this.onSupprimer,
  });

  final _Chapitre chapitre;
  final int rang;
  final VoidCallback onVideo;
  final VoidCallback onRessource;
  final ValueChanged<_Element> onRetirer;
  final VoidCallback onChange;
  final VoidCallback? onSupprimer;

  /// « 2 vidéos · 1 ressource », ou ce qui manque.
  String get _resume {
    final videos = chapitre.videos.length;
    final ressources = chapitre.ressources.length;
    if (videos == 0 && ressources == 0) return 'Aucun contenu';
    final parties = <String>[
      if (videos > 0) '$videos vidéo${videos > 1 ? 's' : ''}',
      if (ressources > 0) '$ressources ressource${ressources > 1 ? 's' : ''}',
    ];
    return parties.join(' · ');
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final titre = chapitre.titre.text.trim();

    return AppCard(
      padding: EdgeInsets.zero,
      child: Theme(
        // Le trait par défaut d'ExpansionTile coupe la carte en deux dans le
        // sens de la largeur, juste au-dessus de son propre bord.
        data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
        child: ExpansionTile(
          key: PageStorageKey(chapitre),
          initiallyExpanded: chapitre.ouvert,
          onExpansionChanged: (ouvert) => chapitre.ouvert = ouvert,
          tilePadding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.md,
            vertical: 2,
          ),
          childrenPadding: const EdgeInsets.fromLTRB(
            AppSpacing.md,
            0,
            AppSpacing.md,
            AppSpacing.md,
          ),
          title: Text(
            titre.isEmpty ? 'Chapitre $rang' : 'Chapitre $rang · $titre',
            style: text.titleSmall,
          ),
          subtitle: Text(
            _resume,
            style: text.bodySmall?.copyWith(color: AppColors.crayon),
          ),
          children: [
            TextField(
              controller: chapitre.titre,
              textCapitalization: TextCapitalization.sentences,
              onChanged: (_) => onChange(),
              decoration: const InputDecoration(
                labelText: 'Titre du chapitre · obligatoire',
                hintText: 'Reconnaître une fonction affine',
              ),
            ),
            const Gap(AppSpacing.md),
            TextField(
              controller: chapitre.description,
              maxLines: 2,
              decoration: const InputDecoration(
                labelText: 'De quoi parle ce chapitre (facultatif)',
                // Ce texte s'affiche sous la vidéo, dans le lecteur : le dire
                // ici évite d'y écrire un résumé du cours entier.
                helperText: 'Affiché sous la vidéo',
              ),
            ),

            const Gap(AppSpacing.md),
            for (final element in chapitre.elements)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                child: _LigneElement(
                  element: element,
                  onRetirer: () => onRetirer(element),
                ),
              ),

            const Gap(4),
            Wrap(
              spacing: AppSpacing.sm,
              runSpacing: AppSpacing.sm,
              children: [
                OutlinedButton.icon(
                  onPressed: onVideo,
                  icon: const Icon(Icons.videocam_outlined, size: 18),
                  label: const Text('Vidéo'),
                ),
                OutlinedButton.icon(
                  onPressed: onRessource,
                  icon: const Icon(Icons.description_outlined, size: 18),
                  label: const Text('Ressource'),
                ),
                /*
                 * Le bouton « Lien » a ete retire le 24/10.
                 *
                 * Il ajoutait une adresse exterieure a un chapitre, et c'etait
                 * le trou de la politique des ressources : un document depose
                 * est servi par une adresse signee cinq minutes, apres
                 * verification de l'achat ; un lien est rendu tel quel, parce
                 * qu'il n'y a rien a signer. Un professeur qui collait un lien
                 * Drive contournait donc toute la regle, et l'eleve pouvait le
                 * partager a volonte.
                 *
                 * Ce qu'on perd est reel : une activite GeoGebra, une page de
                 * reference. Le jour ou cela manquera, la reponse sera un
                 * element « lien » qui passe par le serveur comme les autres —
                 * pas ce bouton-ci.
                 *
                 * Les liens deja poses continuent de s'ouvrir : la route les
                 * sert, et un cours vendu ne doit pas perdre une ressource
                 * parce qu'on a change d'avis sur le formulaire.
                 */
                if (onSupprimer != null)
                  TextButton.icon(
                    onPressed: onSupprimer,
                    icon: const Icon(Icons.delete_outline, size: 18),
                    label: const Text('Supprimer'),
                    style: TextButton.styleFrom(
                      foregroundColor: AppColors.rouge,
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// Une ligne de contenu : son genre, son nom, et de quoi la retirer.
class _LigneElement extends StatelessWidget {
  const _LigneElement({required this.element, required this.onRetirer});

  final _Element element;
  final VoidCallback onRetirer;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final (icone, couleur) = switch (element.kind) {
      CourseItemKind.video => (Icons.videocam_outlined, AppColors.vertFonce),
      CourseItemKind.document => (
        Icons.description_outlined,
        AppColors.violette,
      ),
      CourseItemKind.link => (Icons.link, AppColors.violette),
    };

    return Row(
      children: [
        Icon(icone, size: 20, color: couleur),
        const SizedBox(width: AppSpacing.md),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                element.title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: text.bodyMedium,
              ),
              // Le nom du fichier, pour le professeur seul : c'est ce qui
              // lui dit quelle vidéo il vient de poser. Il ne part pas avec
              // le cours.
              if ((element.fichier ?? '').isNotEmpty)
                Text(
                  element.fichier!,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: text.bodySmall?.copyWith(
                    color: AppColors.crayon,
                  ),
                ),
            ],
          ),
        ),
        IconButton(
          onPressed: onRetirer,
          icon: const Icon(Icons.close, size: 18),
          tooltip: 'Retirer',
          visualDensity: VisualDensity.compact,
        ),
      ],
    );
  }
}

/// Ce que la plateforme retient, et ce qui reste au professeur.
class _Commission extends StatelessWidget {
  const _Commission({required this.price});

  final int price;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final net = AppConstants.videoCourseNet(price);
    final part = (AppConstants.videoCourseCommission * 100).round();

    return AppCard(
      color: AppColors.violettePale,
      borderColor: AppColors.violettePale,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Sur ${Fmt.money(price)}, il vous revient ${Fmt.money(net)}.',
            style: text.titleSmall,
          ),
          const SizedBox(height: 3),
          Text(
            // « Parler d'argent sans detour : le prix, la part du
            // professeur, la part d'EduQuali. » Une « plateforme » qui
            // garde de l'argent n'a pas de nom ; EduQuali en a un. Et
            // « garder » se dit ; « retenir » est un mot de bulletin de paie.
            'EduQuali garde $part % — hébergement des vidéos et '
            'encaissement. Le prix affiché à l’élève est celui que vous '
            'fixez.',
            style: text.bodySmall,
          ),
        ],
      ),
    );
  }
}
