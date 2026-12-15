import 'dart:convert';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../data/remote/cours_video_api.dart';
import '../../providers/core_providers.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';
import 'cours_miens_page.dart';

/// Un cours vidéo et ce qu'on peut en faire.
///
/// =========================================================================
/// Pourquoi l'état de chaque vidéo s'affiche ici
/// =========================================================================
///
/// Une vidéo déposée passe par `PENDING_UPLOAD`, `TRANSFERRING`, puis
/// `READY`. C'est `READY` qui autorise la mise en vente : le serveur refuse
/// de publier un cours dont aucune vidéo n'est prête, et il a raison — un
/// cours en vente et vide est pire qu'un cours absent.
///
/// Sans cet écran, un professeur n'avait aucun moyen de savoir où en était
/// son dépôt. Le bouton « Mettre en vente » aurait échoué sans dire pourquoi,
/// ou aurait été absent sans dire pourquoi.
///
/// --- Le défaut que cet écran rend visible (15/11) ----------------------
///
/// Jusqu'au 15/11, **rien n'écrivait jamais `READY`** : pas de webhook
/// Cloudflare, pas de passage de cron, et les trois lectures d'état
/// servaient la rediffusion d'une séance, l'extrait et l'aperçu d'un direct.
/// Une vidéo restait donc « en préparation » pour toujours, derrière un
/// message qui annonçait « quelques minutes ».
///
/// Le serveur demande maintenant son état à l'hébergeur à chaque lecture de
/// `/courses/:id/content` — c'est-à-dire à chaque ouverture de cet écran.
/// Tirer pour rafraîchir suffit donc à débloquer un dépôt.
final contenuDeMonCoursProvider =
    FutureProvider.family<ContenuDeMonCours, String>(
      (ref, coursId) => ref.watch(coursVideoApiProvider).contenu(coursId),
    );

class CoursGererPage extends ConsumerStatefulWidget {
  const CoursGererPage({required this.coursId, super.key});

  final String coursId;

  @override
  ConsumerState<CoursGererPage> createState() => _CoursGererPageState();
}

class _CoursGererPageState extends ConsumerState<CoursGererPage> {
  String? _envoi;
  String? _erreur;

  /*
   * --- A8 : les sous-titres, deposes ici et pas ailleurs ----------------
   *
   * C'est l'ecran ou le professeur voit l'etat de chaque video — « Prete »,
   * « En preparation », « Echouee ». Les sous-titres sont un etat de plus de
   * la meme video, et les mettre sur un autre ecran obligerait a chercher.
   *
   * Reserve aux videos pretes : Stream n'accepte des sous-titres que sur une
   * video qu'il a finie de transcoder. Proposer le depot avant donnerait un
   * refus que le professeur lirait comme un refus de SON fichier.
   */
  Future<void> _sousTitres(ElementDeMonCours element) async {
    if (element.estSousTitree) {
      final retirer = await showModalBottomSheet<bool>(
        context: context,
        builder: (feuille) => SafeArea(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ListTile(
                leading: const Icon(Icons.upload_file_outlined),
                title: const Text('Remplacer les sous-titres'),
                subtitle: const Text('Un fichier .vtt'),
                onTap: () => Navigator.pop(feuille, false),
              ),
              ListTile(
                leading: const Icon(Icons.delete_outline),
                title: const Text('Retirer les sous-titres'),
                onTap: () => Navigator.pop(feuille, true),
              ),
            ],
          ),
        ),
      );
      if (retirer == null || !mounted) return;
      if (retirer) {
        await _appeler(
          element.id,
          () async {
            await ref.read(coursVideoApiProvider).retirerSousTitres(element.id);
            return 'Sous-titres retirés.';
          },
        );
        return;
      }
    }

    final choix = await FilePicker.platform.pickFiles(
      // `.vtt` n'est pas dans les types connus de l'outil : on passe par
      // l'extension. Le serveur refuse de toute facon ce qui n'est pas du
      // WebVTT, avec une phrase qui dit quoi faire.
      type: FileType.custom,
      allowedExtensions: const ['vtt'],
      withData: true,
    );
    final fichier = choix?.files.singleOrNull;
    if (fichier == null || !mounted) return;

    final octets = fichier.bytes;
    if (octets == null) {
      setState(() => _erreur = 'Ce fichier n’a pas pu être lu.');
      return;
    }

    await _appeler(element.id, () async {
      final compte = await ref
          .read(coursVideoApiProvider)
          .deposerSousTitres(element.id, utf8.decode(octets));
      // Un nombre, parce que « déposé » ne se vérifie pas : c'est la seule
      // chose que le professeur peut comparer à ce qu'il attendait.
      return '$compte ${compte == 1 ? 'sous-titre déposé' : 'sous-titres déposés'}.';
    });
  }

  /// Fait l'appel, dit ce qui s'est passé, et redemande le contenu.
  Future<void> _appeler(String quoi, Future<String> Function() faire) async {
    setState(() {
      _envoi = quoi;
      _erreur = null;
    });
    try {
      final mot = await faire();
      if (!mounted) return;
      ref.invalidate(contenuDeMonCoursProvider(widget.coursId));
      ScaffoldMessenger.of(context)
        ..clearSnackBars()
        ..showSnackBar(SnackBar(content: Text(mot)));
    } on DepotImpossible catch (erreur) {
      if (mounted) setState(() => _erreur = erreur.message);
    } finally {
      if (mounted) setState(() => _envoi = null);
    }
  }

  Future<void> _agir(String quoi) async {
    setState(() {
      _envoi = quoi;
      _erreur = null;
    });

    final api = ref.read(coursVideoApiProvider);
    try {
      if (quoi == 'publier') {
        await api.publier(widget.coursId);
      } else {
        await api.retirer(widget.coursId);
      }
      if (!mounted) return;
      ref.invalidate(contenuDeMonCoursProvider(widget.coursId));
      ref.invalidate(mesCoursVideoProvider);
    } on DepotImpossible catch (erreur) {
      if (mounted) setState(() => _erreur = erreur.message);
    } finally {
      if (mounted) setState(() => _envoi = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final etat = ref.watch(contenuDeMonCoursProvider(widget.coursId));

    return Scaffold(
      appBar: AppBar(leading: const BackButton(), title: const Text('Cours')),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () async =>
              ref.invalidate(contenuDeMonCoursProvider(widget.coursId)),
          child: etat.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (erreur, _) => ListView(
              padding: AppSpacing.page,
              children: [
                InfoBanner(
                  tone: StatusTone.warning,
                  message: erreur is DepotImpossible
                      ? erreur.message
                      : 'Ce cours n’a pas pu être chargé.',
                ),
              ],
            ),
            data: (cours) => _Corps(
              cours: cours,
              envoi: _envoi,
              erreur: _erreur,
              onAgir: _agir,
              onSousTitres: _sousTitres,
            ),
          ),
        ),
      ),
    );
  }
}

class _Corps extends StatelessWidget {
  const _Corps({
    required this.cours,
    required this.envoi,
    required this.erreur,
    required this.onAgir,
    required this.onSousTitres,
  });

  final ContenuDeMonCours cours;
  final String? envoi;
  final String? erreur;
  final Future<void> Function(String) onAgir;
  final Future<void> Function(ElementDeMonCours) onSousTitres;

  @override
  Widget build(BuildContext context) {
    final enVente = cours.statut == 'PUBLISHED';
    final occupe = envoi != null;

    return ListView(
      padding: AppSpacing.page.copyWith(
            top: AppSpacing.lg,
            bottom: AppSpacing.xxl,
          ),
      children: [
        Text(
          cours.titre,
          style: const TextStyle(
            fontSize: 20,
            fontWeight: FontWeight.w700,
            color: AppColors.textPrimary,
          ),
        ),
        const Gap(AppSpacing.sm),
        MetaText(
          '${cours.pretes} '
          '${cours.pretes == 1 ? 'vidéo prête' : 'vidéos prêtes'}'
          '${cours.enPreparation > 0 ? ' · ${cours.enPreparation} en préparation' : ''}',
        ),
        const Gap(AppSpacing.lg),

        if (erreur != null) ...[
          InfoBanner(tone: StatusTone.warning, message: erreur!),
          const Gap(AppSpacing.lg),
        ],

        for (final chapitre in cours.chapitres) ...[
          KitSectionTitle(title: chapitre.titre),
          for (final element in chapitre.elements)
            _LigneVideo(
              element: element,
              occupe: envoi == element.id,
              onSousTitres: onSousTitres,
            ),
          const Gap(AppSpacing.md),
        ],

        /*
         * La peur à laquelle ce texte répond : « est-ce que je perds mon
         * travail si le réseau coupe ? »
         *
         * Elle ne se dit pas, elle fait refermer l'application et refilmer le
         * cours. Un fichier choisi et pas encore parti est la SEULE copie du
         * travail du professeur — c'est pourquoi la purge du septième jour ne
         * le touche jamais (`purge_hors_ligne.dart`). Le dire ici, à côté de
         * l'étiquette « En attente d'envoi », est la seule façon de le savoir.
         */
        if (cours.chapitres.any(
          (chapitre) => chapitre.elements.any(_attendLeReseau),
        )) ...[
          const InfoBanner(
            tone: StatusTone.neutral,
            message: 'Gardé dans le téléphone. Envoi dès qu’il y a du réseau.',
          ),
          const Gap(AppSpacing.lg),
        ],

        const Gap(AppSpacing.md),

        /*
         * La mise en vente n'est proposée qu'avec une vidéo prête.
         *
         * Le serveur la refuse de toute façon, et un bouton qui échoue vaut
         * moins qu'un bouton absent accompagné de la raison. Tirer pour
         * rafraîchir redemande l'état à l'hébergeur : c'est le geste qui
         * débloque, et il faut qu'il soit dit.
         */
        if (cours.pretes == 0)
          InfoBanner(
            tone: StatusTone.neutral,
            message: cours.enPreparation > 0
                ? 'Une vidéo est en préparation chez l’hébergeur. Tirez pour '
                      'rafraîchir : son état est redemandé à chaque lecture.'
                : 'Déposez au moins une vidéo pour mettre ce cours en vente.',
          )
        else if (enVente)
          OutlinedButton(
            onPressed: occupe ? null : () => onAgir('retirer'),
            child: Text(envoi == 'retirer' ? 'Retrait…' : 'Retirer de la vente'),
          )
        else
          FilledButton(
            onPressed: occupe ? null : () => onAgir('publier'),
            child: Text(
              envoi == 'publier' ? 'Mise en vente…' : 'Mettre en vente',
            ),
          ),
      ],
    );
  }
}

/// Une vidéo choisie, pas encore partie : ni prête, ni chez l'hébergeur, ni
/// en échec. C'est le seul état où le fichier n'existe que dans le téléphone.
bool _attendLeReseau(ElementDeMonCours element) =>
    element.statut != 'READY' &&
    element.statut != 'TRANSFERRING' &&
    element.statut != 'FAILED';

class _LigneVideo extends StatelessWidget {
  const _LigneVideo({
    required this.element,
    required this.occupe,
    required this.onSousTitres,
  });

  final ElementDeMonCours element;
  final bool occupe;
  final Future<void> Function(ElementDeMonCours) onSousTitres;

  @override
  Widget build(BuildContext context) {
    /*
     * Quatre états, dits en mots.
     *
     * « En préparation » n'est pas « Échouée », et la couleur seule ne porte
     * jamais le sens : un professeur qui voit du gris doit lire pourquoi.
     */
    final (String etat, StatusTone ton, IconData icone) = switch (element
        .statut) {
      'READY' => ('Prête', StatusTone.success, Icons.check_circle_outline),
      'TRANSFERRING' => (
        'En préparation',
        StatusTone.warning,
        Icons.hourglass_empty,
      ),
      'FAILED' => ('Échouée', StatusTone.danger, Icons.error_outline),
      _ => ('En attente d’envoi', StatusTone.neutral, Icons.upload_outlined),
    };

    return ListItemCard(
      leading: IconTile(icon: icone, size: 44),
      title: element.titre,
      subtitle: element.secondes != null
          ? '${(element.secondes! / 60).ceil()} min'
          : null,
      /*
       * L'état sous le titre, et non à côté.
       *
       * `trailing` prend sa largeur en premier : « En attente d’envoi »,
       * la plus large des quatre étiquettes, laissait sept caractères au
       * titre — « Résoudr… » pour « Résoudre un triangle rectangle ». Et
       * `ListItemCard` coupe à une ligne, règle partagée par toutes les
       * listes de l’application.
       *
       * `chips` passe à la ligne sous le titre : le titre garde la largeur
       * entière, et l’étiquette garde ses mots.
       */
      chips: [
        StatusPill(label: etat, tone: ton),
        // L'etat des sous-titres est un mot, pas une icone seule : « une
        // couleur ni une forme ne portent jamais le sens toutes seules ».
        if (element.estSousTitree)
          const StatusPill(label: 'Sous-titrée', tone: StatusTone.success),
      ],
      /*
       * Reserve aux videos pretes.
       *
       * Stream n'accepte des sous-titres que sur une video transcodee.
       * Proposer le depot avant donnerait un refus que le professeur lirait
       * comme un refus de SON fichier — et il recommencerait.
       */
      trailing: element.statut == 'READY'
          ? IconButton(
              tooltip: element.estSousTitree
                  ? 'Changer les sous-titres'
                  : 'Déposer des sous-titres',
              icon: Icon(
                element.estSousTitree
                    ? Icons.closed_caption
                    : Icons.closed_caption_off_outlined,
              ),
              onPressed: occupe ? null : () => onSousTitres(element),
            )
          : null,
    );
  }
}
