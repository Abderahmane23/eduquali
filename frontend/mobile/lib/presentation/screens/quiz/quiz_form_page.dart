import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/constants/app_enums.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../data/remote/quiz_api.dart';
import '../../providers/core_providers.dart';
import '../../widgets/common.dart';
import '../../widgets/interactions.dart';
import '../../widgets/kit.dart';

/// Saisir un quiz, étape par étape (lot 13, d'après les croquis du 30/10).
///
/// =========================================================================
/// Le brouillon vit en base, pas dans cet écran
/// =========================================================================
///
/// Chaque « Continuer » **envoie l'étape au serveur** avant d'en ouvrir une
/// neuve. Garder les huit étapes en mémoire jusqu'à « Terminer » aurait été
/// plus simple à écrire, et aurait tout perdu à la première fermeture de
/// l'application — une saisie de huit étapes perdue ne se refait pas, on
/// renonce.
///
/// Conséquence visible : il faut le réseau pour passer à l'étape suivante.
/// C'est dit à l'écran quand l'envoi échoue, avec la seule chose vraie et
/// utile : l'étape affichée n'est pas perdue, les précédentes sont en
/// sécurité.
///
/// =========================================================================
/// Ce que cet écran refuse, et pourquoi il le refuse ICI
/// =========================================================================
///
/// Une étape sans réponse marquée vraie ne peut être réussie par personne, et
/// **cela ne se voit qu'en passant le quiz**. L'auteur, lui, voit un écran
/// complet : question remplie, quatre réponses, rien qui clignote.
///
/// Le serveur refuse à la publication (`publier_quiz`), et c'est la barrière
/// qui compte. Mais refuser dès « Continuer » change ce que la personne vit :
/// elle corrige l'étape qu'elle a sous les yeux, au lieu d'apprendre vingt
/// minutes plus tard que la troisième d'entre huit est à reprendre.
///
/// Les deux contrôles existent donc, et ce n'est pas une duplication inutile :
/// l'un est une barrière, l'autre est le moment où on peut encore agir.
class QuizFormPage extends ConsumerStatefulWidget {
  const QuizFormPage({
    super.key,
    this.type = 'QA',
    this.quizId,
    this.depart = 1,
  });

  /// Le type choisi à l'écran précédent : `QA`, `TF`, `ORDER` ou `MATCH`.
  final String type;

  /// Non nul quand on **reprend** un brouillon : le quiz existe déjà, et son
  /// titre avec. Nul pour une création, où le premier « Continuer » le crée.
  final String? quizId;

  /// L'étape à laquelle on reprend. Un brouillon de trois étapes reprend à la
  /// quatrième : on ne réécrit pas les trois premières, on continue.
  ///
  /// Ce choix est dit à l'écran d'où l'on vient (`QuizMiensPage`), parce qu'il
  /// se remarque : revenir corriger l'étape 2 n'est pas possible par ce
  /// chemin, et un bouton qui en aurait l'air serait pire que son absence.
  final int depart;

  @override
  ConsumerState<QuizFormPage> createState() => _QuizFormPageState();
}

class _QuizFormPageState extends ConsumerState<QuizFormPage> {
  final _titre = TextEditingController();
  final _question = TextEditingController();
  final _secondes = TextEditingController(text: '6');

  /// Les réponses de l'étape en cours. Deux au départ : une seule réponse
  /// n'est pas une question, et commencer à une ferait croire que c'est
  /// suffisant.
  late final List<_Reponse> _reponses = switch (widget.type) {
    /*
     * Un vrai ou faux a ses deux réponses d'avance.
     *
     * Les faire taper serait demander au professeur d'écrire « Vrai » et
     * « Faux » à chaque étape — et laisser la porte ouverte à « vrai » et
     * « VRAI », qui s'afficheraient tels quels à l'élève. Il ne reste qu'à
     * dire laquelle des deux est vraie.
     */
    'TF' => [_Reponse(libelle: 'Vrai'), _Reponse(libelle: 'Faux')],
    _ => [_Reponse(), _Reponse()],
  };

  /// Le type, ramené à l'un des quatre. Un code inconnu vaut `QA`.
  String get _forme =>
      const {'QA', 'TF', 'ORDER', 'MATCH'}.contains(widget.type)
      ? widget.type
      : 'QA';

  /// Nul jusqu'au premier « Continuer » : c'est lui qui crée le brouillon.
  String? _quizId;

  /// Le rang de l'étape affichée, celui du compteur « 2/2 ».
  int _position = 1;

  /// Combien d'étapes sont **enregistrées**. Le compteur montre le plus grand
  /// des deux : revenir sur l'étape 2 d'un quiz de cinq doit afficher « 2/5 »,
  /// pas « 2/2 ».
  int _enregistrees = 0;

  File? _image;

  @override
  void initState() {
    super.initState();
    _quizId = widget.quizId;
    _position = widget.depart < 1 ? 1 : widget.depart;
    // Les étapes déjà écrites comptent dans le total affiché : reprendre un
    // brouillon de trois à la quatrième doit montrer « 4/4 », et non « 4/1 ».
    _enregistrees = _position - 1;
  }

  /// La clé rendue par le stockage après l'envoi. Distincte de [_image] : on
  /// n'envoie le fichier qu'une fois, même si l'étape est réenregistrée.
  String? _imageCle;

  bool _occupe = false;
  String? _erreur;

  @override
  void dispose() {
    _titre.dispose();
    _question.dispose();
    _secondes.dispose();
    for (final r in _reponses) {
      r.libelle.dispose();
      r.paire.dispose();
    }
    super.dispose();
  }

  int get _total => _position > _enregistrees ? _position : _enregistrees;

  /// Ce qui manque à l'étape affichée, ou `null` si elle est complète.
  ///
  /// Rend **une** phrase, la première qui bloque : énumérer trois manques à
  /// la fois donne un pavé qu'on ne lit pas.
  String? get _cequiManque {
    if (_quizId == null && _titre.text.trim().isEmpty) {
      return 'Donnez un titre à votre quiz — c’est ce que les élèves verront.';
    }
    if (_question.text.trim().isEmpty) {
      return 'Écrivez la question ou le contexte de cette étape.';
    }

    final remplies = _reponses
        .where((r) => r.libelle.text.trim().isNotEmpty)
        .toList();
    if (remplies.length < 2) {
      return 'Il faut au moins deux réponses : une seule n’est pas une '
          'question.';
    }

    /*
     * Ce qui manque dépend du type, et c'est la même règle que le serveur
     * applique — `refusDeLaSaisie`, dans `quiz-formes.ts`. Elle est écrite
     * deux fois, et c'est assumé : ici elle évite un aller-retour et nomme le
     * manque pendant qu'on le regarde ; là-bas elle tient, parce qu'un écran
     * n'est pas une garde.
     */
    switch (_forme) {
      case 'TF':
        if (remplies.where((r) => r.correcte).length != 1) {
          return 'Dites laquelle des deux est vraie.';
        }

      case 'ORDER':
        if (remplies.any((r) => r.correcte)) {
          return 'Ici, c’est l’ordre de saisie qui fait la réponse : rien '
              'à cocher.';
        }

      case 'MATCH':
        if (remplies.any((r) => r.paire.text.trim().isEmpty)) {
          return 'Chaque mot attend son vis-à-vis.';
        }
        final mots = [
          for (final r in remplies) r.paire.text.trim().toLowerCase(),
        ];
        if (mots.toSet().length != mots.length) {
          /*
           * La correction compare des mots, pas des identifiants — parce que
           * rendre l'identifiant du vis-à-vis donnerait l'appariement. Deux
           * « 1789 » à droite, et l'élève a raison des deux côtés.
           */
          return 'Deux vis-à-vis identiques : la correction ne saurait pas '
              'les départager.';
        }

      default:
        if (!remplies.any((r) => r.correcte)) {
          return 'Marquez au moins une réponse comme vraie. Sans cela, '
              'personne ne peut réussir cette étape — et rien ne le '
              'montrerait.';
        }
    }

    final secondes = int.tryParse(_secondes.text.trim()) ?? 0;
    if (secondes < 3 || secondes > 300) {
      return 'Le temps doit être entre 3 et 300 secondes.';
    }

    return null;
  }

  Future<void> _choisirImage() async {
    final pipeline = ref.read(documentPipelineProvider);
    try {
      final choisi = await pipeline.pickFromGallery(DocumentType.other);
      if (choisi == null || !mounted) return;
      setState(() {
        _image = File(choisi.path);
        // La clé d'une image précédente ne vaut plus rien : on renverra.
        _imageCle = null;
        _erreur = null;
      });
    } catch (erreur) {
      if (!mounted) return;
      setState(() => _erreur = '$erreur');
    }
  }

  /// Enregistre l'étape affichée. Rend vrai si elle est partie.
  Future<bool> _enregistrer() async {
    final manque = _cequiManque;
    if (manque != null) {
      setState(() => _erreur = manque);
      return false;
    }

    setState(() {
      _occupe = true;
      _erreur = null;
    });

    final api = ref.read(quizApiProvider);

    try {
      // Le brouillon d'abord, s'il n'existe pas encore.
      final quizId =
          _quizId ??
          await api.creer(titre: _titre.text.trim(), kind: widget.type);

      /*
       * L'image part AVANT l'étape, et sa clé n'est posée qu'une fois arrivée.
       *
       * L'inverse — enregistrer l'étape puis envoyer — donnerait une étape qui
       * pointe vers un fichier absent si l'envoi échoue, et l'écran de
       * passage montrerait le « ? » prévu pour l'absence d'image. Un envoi
       * raté se lirait comme une étape sans image.
       */
      final cle =
          _imageCle ??
          (_image == null ? null : await api.deposerImage(_image!));

      await api.enregistrerEtape(
        quizId: quizId,
        position: _position,
        secondes: int.parse(_secondes.text.trim()),
        question: _question.text.trim(),
        imagePath: cle,
        reponses: [
          for (final r in _reponses)
            if (r.libelle.text.trim().isNotEmpty)
              ReponseSaisie(
                libelle: r.libelle.text.trim(),
                correcte: r.correcte,
                paire: _forme == 'MATCH' ? r.paire.text.trim() : null,
              ),
        ],
      );

      if (!mounted) return false;
      setState(() {
        _quizId = quizId;
        _imageCle = cle;
        if (_position > _enregistrees) _enregistrees = _position;
        _occupe = false;
      });
      return true;
    } on QuizApiException catch (erreur) {
      if (!mounted) return false;
      setState(() {
        _occupe = false;
        _erreur = erreur.horsLigne
            ? 'Cette étape n’a pas pu être envoyée : ${erreur.message} '
                  'Ce que vous voyez n’est pas perdu, et les étapes '
                  'précédentes sont enregistrées.'
            : erreur.message;
      });
      return false;
    }
  }

  Future<void> _continuer() async {
    if (!await _enregistrer()) return;
    setState(() {
      _position += 1;
      // Une étape neuve, pas la précédente réécrite : vider les champs est ce
      // qui distingue « j'en ajoute une » de « je corrige celle-là ».
      _question.clear();
      _secondes.text = '6';
      _image = null;
      _imageCle = null;
      for (final r in _reponses) {
        r.libelle.dispose();
      }
      _reponses
        ..clear()
        ..addAll([_Reponse(), _Reponse()]);
    });
  }

  Future<void> _terminer() async {
    if (!await _enregistrer()) return;
    if (!mounted) return;
    final id = _quizId;
    if (id == null) return;

    /*
     * `pushReplacement` : le bouton retour de l'écran suivant ne doit pas
     * ramener dans la saisie d'une étape déjà enregistrée. Y revenir
     * donnerait une étape vide à la position du total, et « Continuer »
     * l'ajouterait pour de vrai.
     */
    context.pushReplacement('/quiz/$id/lancer?etapes=$_enregistrees');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: Text('Étape $_position/$_total'),
      ),
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: ListView(
                padding: AppSpacing.page,
                children: [
                  // Le titre n'est demandé qu'à la création : un brouillon
                  // repris en a déjà un, et le redemander laisserait croire
                  // qu'on en commence un second.
                  if (_quizId == null) ...[
                    const FieldLabel('Titre du quiz'),
                    TextField(
                      controller: _titre,
                      textCapitalization: TextCapitalization.sentences,
                      maxLength: 120,
                      decoration: const InputDecoration(
                        hintText: 'Les drapeaux d’Afrique de l’Ouest',
                      ),
                      onChanged: (_) => setState(() {}),
                    ),
                    const Gap(AppSpacing.md),
                  ],

                  // --- Le temps -----------------------------------------
                  const FieldLabel('Temps de réponse'),
                  Row(
                    children: [
                      SizedBox(
                        width: 96,
                        child: TextField(
                          controller: _secondes,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(suffixText: 's'),
                        ),
                      ),
                      const Gap(AppSpacing.md),
                      const Expanded(
                        child: Text(
                          'Six secondes par défaut.',
                          style: TextStyle(
                            fontSize: 14,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const Gap(AppSpacing.lg),

                  // --- L'image, facultative -----------------------------
                  const FieldLabel('Image', optional: true),
                  _ChoixImage(
                    image: _image,
                    onChoisir: _occupe ? null : _choisirImage,
                    onRetirer: _occupe || _image == null
                        ? null
                        : () => setState(() {
                            _image = null;
                            _imageCle = null;
                          }),
                  ),
                  const Gap(AppSpacing.lg),

                  // --- La question --------------------------------------
                  const FieldLabel('Question ou contexte'),
                  TextField(
                    controller: _question,
                    textCapitalization: TextCapitalization.sentences,
                    maxLines: 3,
                    minLines: 2,
                    maxLength: 500,
                    decoration: const InputDecoration(
                      hintText: 'À quel pays appartient ce drapeau ?',
                    ),
                    onChanged: (_) => setState(() {}),
                  ),
                  const Gap(AppSpacing.md),

                  // --- Les réponses -------------------------------------
                  const FieldLabel('Réponses'),
                  /*
                   * Ce qu'on saisit dépend du type, et chacun dit sa règle
                   * en une phrase : un professeur qui ouvre « remettre dans
                   * l'ordre » ne doit pas chercher où cocher la bonne
                   * réponse — il n'y en a pas, l'ordre la porte.
                   */
                  Text(
                    switch (_forme) {
                      'TF' => 'Dites laquelle des deux est vraie.',
                      'ORDER' =>
                        'Écrivez-les dans le BON ordre. Vos élèves les '
                            'recevront mélangés.',
                      'MATCH' =>
                        'Un mot à gauche, son vis-à-vis à droite. Vos élèves '
                            'recevront la colonne de droite mélangée.',
                      _ =>
                        'Touchez la pastille pour marquer une réponse '
                            'vraie. Plusieurs peuvent l’être.',
                    },
                    style: const TextStyle(
                      fontSize: 14,
                      color: AppColors.textSecondary,
                    ),
                  ),
                  const Gap(AppSpacing.sm),

                  for (var i = 0; i < _reponses.length; i++) ...[
                    switch (_forme) {
                      'TF' => _ChoixVraiFaux(
                        reponse: _reponses[i],
                        onChoisir: () => setState(() {
                          // Une seule des deux : choisir l'une défait
                          // l'autre, sinon « les deux sont vraies » serait
                          // saisissable et la correction impossible.
                          for (final r in _reponses) {
                            r.correcte = identical(r, _reponses[i]);
                          }
                        }),
                      ),
                      'ORDER' => _LigneOrdre(
                        rang: i + 1,
                        reponse: _reponses[i],
                        onMonter: i == 0
                            ? null
                            : () => setState(() {
                                final r = _reponses.removeAt(i);
                                _reponses.insert(i - 1, r);
                              }),
                        onDescendre: i == _reponses.length - 1
                            ? null
                            : () => setState(() {
                                final r = _reponses.removeAt(i);
                                _reponses.insert(i + 1, r);
                              }),
                        onRetirer: _reponses.length <= 2
                            ? null
                            : () => setState(() {
                                final r = _reponses.removeAt(i);
                                r.libelle.dispose();
                                r.paire.dispose();
                              }),
                        onChange: () => setState(() {}),
                      ),
                      'MATCH' => _LigneCouple(
                        rang: i + 1,
                        reponse: _reponses[i],
                        onRetirer: _reponses.length <= 2
                            ? null
                            : () => setState(() {
                                final r = _reponses.removeAt(i);
                                r.libelle.dispose();
                                r.paire.dispose();
                              }),
                        onChange: () => setState(() {}),
                      ),
                      _ => _LigneReponse(
                        rang: i + 1,
                        reponse: _reponses[i],
                        onBascule: () => setState(
                          () =>
                              _reponses[i].correcte = !_reponses[i].correcte,
                        ),
                        onRetirer: _reponses.length <= 2
                            ? null
                            : () => setState(() {
                                final r = _reponses.removeAt(i);
                                r.libelle.dispose();
                                r.paire.dispose();
                              }),
                        onChange: () => setState(() {}),
                      ),
                    },
                    const Gap(AppSpacing.sm),
                  ],

                  // Un vrai ou faux en a deux, et c'est sa définition.
                  if (_forme != 'TF' && _reponses.length < 8)
                    AddPill(
                      label: switch (_forme) {
                        'ORDER' => 'Ajouter un élément',
                        'MATCH' => 'Ajouter un couple',
                        _ => 'Ajouter une réponse',
                      },
                      onTap: () => setState(() => _reponses.add(_Reponse())),
                    ),

                  if (_erreur != null) ...[
                    const Gap(AppSpacing.lg),
                    InfoBanner(tone: StatusTone.warning, message: _erreur!),
                  ],

                  const Gap(AppSpacing.xxl),
                ],
              ),
            ),

            /*
             * « Continuer » est l'action principale, et non « Terminer ».
             *
             * Sur un quiz de six étapes, « Continuer » est touché cinq fois et
             * « Terminer » une. Mettre en avant le geste rare ferait terminer
             * par mégarde des quiz d'une étape.
             */
            StickyActionBar(
              label: 'Continuer',
              onPressed: _occupe ? null : _continuer,
              secondaryLabel: 'Terminer',
              onSecondary: _occupe ? null : _terminer,
              busy: _occupe,
              note: _cequiManque == null
                  ? 'Étape $_position : « Continuer » l’enregistre et en ouvre '
                        'une nouvelle.'
                  : null,
            ),
          ],
        ),
      ),
    );
  }
}

/// Une réponse en cours de saisie.
class _Reponse {
  _Reponse({String libelle = '', String paire = ''})
    : libelle = TextEditingController(text: libelle),
      paire = TextEditingController(text: paire);

  final TextEditingController libelle;
  bool correcte = false;

  /// Le vis-à-vis, pour un quiz `MATCH` : [libelle] est le mot, [paire] est
  /// sa définition. Vide pour les trois autres types.
  final TextEditingController paire;
}

class _LigneReponse extends StatelessWidget {
  const _LigneReponse({
    required this.rang,
    required this.reponse,
    required this.onBascule,
    required this.onChange,
    this.onRetirer,
  });

  final int rang;
  final _Reponse reponse;
  final VoidCallback onBascule;
  final VoidCallback onChange;
  final VoidCallback? onRetirer;

  @override
  Widget build(BuildContext context) {
    final vraie = reponse.correcte;

    return Row(
      children: [
        /*
         * La marque vrai/faux, en pastille touchable.
         *
         * Une case à cocher aurait suffi fonctionnellement. Elle ne dit pas
         * ce qu'elle coche : « vraie » écrit en toutes lettres évite
         * l'hésitation sur un écran où la question, elle aussi, se coche.
         */
        Semantics(
          button: true,
          selected: vraie,
          label: vraie
              ? 'Réponse $rang, marquée vraie'
              : 'Réponse $rang, marquée fausse',
          child: Pressable(
            onTap: onBascule,
            child: Container(
              // 48 de haut : la cible tactile de la charte.
              height: 48,
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm),
              decoration: BoxDecoration(
                color: vraie ? AppColors.successSurface : AppColors.surface,
                border: Border.all(
                  color: vraie ? AppColors.success : AppColors.border,
                ),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Row(
                children: [
                  Icon(
                    vraie ? Icons.check_circle : Icons.circle_outlined,
                    size: 20,
                    color: vraie ? AppColors.success : AppColors.textTertiary,
                  ),
                  const SizedBox(width: AppSpacing.xs),
                  Text(
                    vraie ? 'Vraie' : 'Fausse',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: vraie
                          ? AppColors.success
                          : AppColors.textSecondary,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        const Gap(AppSpacing.sm),
        Expanded(
          child: TextField(
            controller: reponse.libelle,
            textCapitalization: TextCapitalization.sentences,
            maxLength: 200,
            decoration: InputDecoration(
              hintText: 'Réponse $rang',
              counterText: '',
            ),
            onChanged: (_) => onChange(),
          ),
        ),
        if (onRetirer != null)
          IconButton(
            onPressed: onRetirer,
            icon: const Icon(Icons.close, size: 20),
            color: AppColors.textTertiary,
            tooltip: 'Retirer cette réponse',
          ),
      ],
    );
  }
}

/// Le choix de l'image, et le « ? » quand il n'y en a pas.
///
/// --- Pourquoi un « ? » et non un cadre vide ----------------------------
///
/// C'est ce que demande le troisième croquis : *« If no Img showing splash »*.
///
/// Un cadre vide se lit comme un chargement qui n'a pas abouti, ou comme une
/// image qui n'arrive pas. Le « ? » dit qu'il n'y en a pas, et que c'est
/// normal — et l'élève verra exactement la même vignette, donc le professeur
/// voit ici ce qu'il publie.
/// Le choix d'un vrai ou faux : deux grands boutons, un seul retenu.
///
/// Pas de champ de saisie : les deux libellés sont posés d'avance. Les faire
/// taper serait demander au professeur d'écrire « Vrai » et « Faux » à chaque
/// étape, et laisser passer « vrai » et « VRAI », qui s'afficheraient tels
/// quels à l'élève.
class _ChoixVraiFaux extends StatelessWidget {
  const _ChoixVraiFaux({required this.reponse, required this.onChoisir});

  final _Reponse reponse;
  final VoidCallback onChoisir;

  @override
  Widget build(BuildContext context) {
    final retenue = reponse.correcte;
    final mot = reponse.libelle.text;

    return Semantics(
      button: true,
      selected: retenue,
      label: retenue ? '$mot, c’est la réponse' : mot,
      child: Pressable(
        onTap: onChoisir,
        child: Container(
          width: double.infinity,
          // 56 de haut : plus qu'une cible, parce qu'il n'y en a que deux et
          // qu'ils portent toute l'étape.
          height: 56,
          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
          decoration: BoxDecoration(
            color: retenue ? AppColors.successSurface : AppColors.surface,
            border: Border.all(
              color: retenue ? AppColors.success : AppColors.border,
              width: retenue ? 2 : 1,
            ),
            borderRadius: BorderRadius.circular(12),
          ),
          child: Row(
            children: [
              Icon(
                retenue ? Icons.check_circle : Icons.circle_outlined,
                size: 24,
                color: retenue ? AppColors.success : AppColors.textTertiary,
              ),
              const SizedBox(width: AppSpacing.sm),
              Text(
                mot,
                style: TextStyle(
                  fontSize: 17,
                  fontWeight: retenue ? FontWeight.w700 : FontWeight.w500,
                  color: AppColors.textPrimary,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Un élément d'une suite à remettre dans l'ordre.
///
/// Son rang est la réponse : il n'y a donc rien à cocher, et deux flèches
/// pour le déplacer. Le rang s'affiche en chiffre, parce que c'est lui qu'on
/// lit — « 3 » dit la place, une poignée de glisser-déposer ne la dit pas, et
/// un glissement se rate au doigt sur une liste serrée.
class _LigneOrdre extends StatelessWidget {
  const _LigneOrdre({
    required this.rang,
    required this.reponse,
    required this.onChange,
    this.onMonter,
    this.onDescendre,
    this.onRetirer,
  });

  final int rang;
  final _Reponse reponse;
  final VoidCallback onChange;
  final VoidCallback? onMonter;
  final VoidCallback? onDescendre;
  final VoidCallback? onRetirer;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Container(
          width: 36,
          height: 48,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: AppColors.surface,
            border: Border.all(color: AppColors.border),
            borderRadius: BorderRadius.circular(10),
          ),
          child: Text(
            '$rang',
            style: const TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w700,
              color: AppColors.textSecondary,
            ),
          ),
        ),
        const SizedBox(width: AppSpacing.xs),
        Expanded(
          child: TextField(
            controller: reponse.libelle,
            textCapitalization: TextCapitalization.sentences,
            maxLength: 200,
            decoration: InputDecoration(
              hintText: 'Élément $rang',
              counterText: '',
            ),
            onChanged: (_) => onChange(),
          ),
        ),
        IconButton(
          onPressed: onMonter,
          icon: const Icon(Icons.arrow_upward, size: 20),
          color: AppColors.textTertiary,
          tooltip: 'Monter d’un rang',
        ),
        IconButton(
          onPressed: onDescendre,
          icon: const Icon(Icons.arrow_downward, size: 20),
          color: AppColors.textTertiary,
          tooltip: 'Descendre d’un rang',
        ),
        if (onRetirer != null)
          IconButton(
            onPressed: onRetirer,
            icon: const Icon(Icons.close, size: 20),
            color: AppColors.textTertiary,
            tooltip: 'Retirer cet élément',
          ),
      ],
    );
  }
}

/// Un couple : un mot, son vis-à-vis.
///
/// Les deux champs sont empilés et non côte à côte : une définition tient
/// rarement dans la moitié d'un écran de téléphone, et deux champs de
/// quarante pixels obligeraient à faire défiler chaque mot.
class _LigneCouple extends StatelessWidget {
  const _LigneCouple({
    required this.rang,
    required this.reponse,
    required this.onChange,
    this.onRetirer,
  });

  final int rang;
  final _Reponse reponse;
  final VoidCallback onChange;
  final VoidCallback? onRetirer;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(AppSpacing.sm),
      decoration: BoxDecoration(
        color: AppColors.surface,
        border: Border.all(color: AppColors.border),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(
                'Couple $rang',
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textSecondary,
                ),
              ),
              const Spacer(),
              if (onRetirer != null)
                IconButton(
                  onPressed: onRetirer,
                  icon: const Icon(Icons.close, size: 20),
                  color: AppColors.textTertiary,
                  tooltip: 'Retirer ce couple',
                  visualDensity: VisualDensity.compact,
                ),
            ],
          ),
          TextField(
            controller: reponse.libelle,
            textCapitalization: TextCapitalization.sentences,
            maxLength: 200,
            decoration: const InputDecoration(
              hintText: 'Le mot',
              counterText: '',
            ),
            onChanged: (_) => onChange(),
          ),
          const Gap(AppSpacing.xs),
          TextField(
            controller: reponse.paire,
            textCapitalization: TextCapitalization.sentences,
            maxLength: 200,
            decoration: const InputDecoration(
              hintText: 'Son vis-à-vis',
              counterText: '',
            ),
            onChanged: (_) => onChange(),
          ),
        ],
      ),
    );
  }
}

class _ChoixImage extends StatelessWidget {
  const _ChoixImage({
    required this.image,
    required this.onChoisir,
    required this.onRetirer,
  });

  final File? image;
  final VoidCallback? onChoisir;
  final VoidCallback? onRetirer;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Pressable(
          onTap: onChoisir,
          child: Container(
            width: 96,
            height: 96,
            decoration: BoxDecoration(
              color: image == null
                  ? AppColors.primarySurface
                  : AppColors.surface,
              border: Border.all(color: AppColors.border),
              borderRadius: BorderRadius.circular(12),
            ),
            clipBehavior: Clip.antiAlias,
            child: image == null
                ? const Center(
                    child: Text(
                      '?',
                      style: TextStyle(
                        fontSize: 40,
                        fontWeight: FontWeight.w800,
                        color: AppColors.primary,
                      ),
                    ),
                  )
                : Image.file(image!, fit: BoxFit.cover),
          ),
        ),
        const Gap(AppSpacing.md),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                image == null
                    ? 'Sans image, les élèves verront ce « ? ».'
                    : 'Image choisie.',
                style: const TextStyle(
                  fontSize: 14,
                  color: AppColors.textSecondary,
                ),
              ),
              const Gap(AppSpacing.xs),
              Wrap(
                spacing: AppSpacing.sm,
                children: [
                  TextButton.icon(
                    onPressed: onChoisir,
                    icon: const Icon(Icons.image_outlined, size: 18),
                    label: Text(image == null ? 'Choisir' : 'Remplacer'),
                  ),
                  if (onRetirer != null)
                    TextButton(
                      onPressed: onRetirer,
                      child: const Text('Retirer'),
                    ),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }
}
