import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../progres/reussite.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../data/remote/quiz_api.dart';
import '../../providers/core_providers.dart';
import '../../widgets/common.dart';
import '../../widgets/interactions.dart';
import '../../widgets/kit.dart';

/// Passer un quiz (lot 13, d'après le troisième croquis).
///
/// =========================================================================
/// Ce que « le temps est écoulé » veut dire — et pourquoi c'est « non
/// répondue » et non « fausse »
/// =========================================================================
///
/// Les croquis donnent un compte à rebours et n'en disent pas la fin. Deux
/// réponses étaient possibles, et elles donnent deux produits différents :
/// compter faux fait un examen, laisser répondre fait un exercice.
///
/// **Choix fait : à zéro, l'étape se ferme et compte comme NON RÉPONDUE.**
///
/// Elle n'est pas comptée juste — ce serait absurde. Mais elle n'est pas
/// comptée fausse non plus, et la différence n'est pas cosmétique : « vous
/// avez eu 3 sur 10 » et « vous avez eu 3 sur 10, et 5 fois le temps a
/// manqué » ne disent pas la même chose à un élève. Le premier dit qu'il ne
/// sait pas, le second qu'il est trop lent — et le remède n'est pas le même.
///
/// Les deux restent donc distincts à l'écran. Et **rien n'est encore
/// enregistré** : voir l'en-tête de `corriger_etape` côté serveur. Écrire des
/// notes avant que ce barème soit tranché mettrait la décision dans des
/// données, et une donnée fausse est la chose la plus chère à corriger.
///
/// =========================================================================
/// La correction vient du serveur, à chaque étape
/// =========================================================================
///
/// Le téléphone ne reçoit jamais quelle réponse est la bonne — `quiz_answers`
/// n'a aucune politique de lecture, et `quiz_a_passer` n'émet pas la colonne.
/// Il envoie donc ce qui a été coché et reçoit « juste » ou « faux », plus les
/// bonnes réponses **en retour de la tentative**.
///
/// Cela coûte un aller-retour par étape, et ce n'est pas gratuit sur une
/// connexion guinéenne. C'est le prix d'un quiz qui mesure quelque chose : la
/// seule façon de l'éviter serait d'envoyer la correction avec la question, et
/// alors il suffirait de lire la réponse de l'API.
class QuizPassagePage extends ConsumerStatefulWidget {
  const QuizPassagePage({super.key, required this.quizId, this.essai = false});

  final String quizId;

  /// Vrai pour « Tester le quiz » : l'auteur passe son propre brouillon.
  final bool essai;

  @override
  ConsumerState<QuizPassagePage> createState() => _QuizPassagePageState();
}

class _QuizPassagePageState extends ConsumerState<QuizPassagePage> {
  QuizAPasser? _quiz;
  String? _erreur;

  int _index = 0;

  /// Les réponses cochées à l'étape en cours. Un ensemble : plusieurs
  /// réponses peuvent être vraies.
  ///
  /// Employé par `QA` et `TF`. Les deux autres types ne se cochent pas : ils
  /// s'arrangent (`ORDER`) ou s'apparient (`MATCH`), et leur réponse est
  /// ordonnée — ce qu'un ensemble ne sait pas dire.
  final Set<String> _cochees = {};

  /// L'arrangement de l'élève, pour un quiz `ORDER`.
  ///
  /// Les identifiants dans l'ordre où il les a mis. Le serveur reçoit cette
  /// suite et la compare à celle des `position` : c'est elle, la réponse.
  final List<String> _ordre = [];

  /// Les appariements de l'élève, pour un quiz `MATCH` : identifiant du mot
  /// vers le vis-à-vis choisi.
  ///
  /// Des mots et non des identifiants, parce que c'est ce que le serveur a
  /// envoyé — les deux côtés d'un couple vivant sur la même ligne, lui rendre
  /// un identifiant reviendrait à lui rendre l'appariement.
  final Map<String, String> _couples = {};

  /// Le type du quiz, ramené à l'un des quatre.
  String get _forme {
    final code = _quiz?.kind ?? 'QA';
    return const {'QA', 'TF', 'ORDER', 'MATCH'}.contains(code) ? code : 'QA';
  }

  /// A-t-on répondu quelque chose ?
  ///
  /// Ce que « quelque chose » veut dire change avec le type : une case cochée,
  /// un arrangement touché, ou tous les mots appariés. Un seul endroit le dit,
  /// parce que trois endroits le disaient et que le bouton « Valider » et le
  /// comptage des étapes manquées n'étaient alors plus d'accord.
  bool get _aRepondu => switch (_forme) {
    'ORDER' => _ordre.isNotEmpty,
    'MATCH' =>
      _couples.length == (_etape?.reponses.length ?? 0) &&
          _couples.isNotEmpty,
    _ => _cochees.isNotEmpty,
  };

  /// Ce qui part au serveur : un ensemble, une suite, ou des vis-à-vis.
  List<String> get _aEnvoyer => switch (_forme) {
    'ORDER' => [..._ordre],
    // Les vis-à-vis dans l'ordre des mots : `corriger_etape` compare le
    // choix de rang i au vis-à-vis de la réponse de rang i.
    'MATCH' => [
      for (final r in _etape?.reponses ?? const <QuizReponse>[])
        _couples[r.id] ?? '',
    ],
    _ => _cochees.toList(),
  };

  /// La correction de l'étape en cours, nulle avant de valider.
  Correction? _correction;

  /// Vrai quand c'est le compte à rebours qui a validé, pas la personne.
  bool _tempsEcoule = false;

  bool _envoi = false;

  Timer? _horloge;
  int _restant = 0;

  /// Le compte des étapes, par catégorie. Les trois sont distincts, et c'est
  /// le propos : voir l'en-tête.
  int _justes = 0;
  int _fausses = 0;
  int _manquees = 0;

  bool _fini = false;

  @override
  void initState() {
    super.initState();
    _charger();
  }

  @override
  void dispose() {
    _horloge?.cancel();
    super.dispose();
  }

  Future<void> _charger() async {
    final api = ref.read(quizApiProvider);
    try {
      final quiz = widget.essai
          ? await api.pourEssai(widget.quizId)
          : await api.aPasser(widget.quizId);
      if (!mounted) return;
      setState(() => _quiz = quiz);
      _demarrerEtape();
    } on QuizApiException catch (erreur) {
      if (!mounted) return;
      setState(() => _erreur = erreur.message);
    }
  }

  QuizEtape? get _etape {
    final quiz = _quiz;
    if (quiz == null || _index >= quiz.etapes.length) return null;
    return quiz.etapes[_index];
  }

  /// Les rangées d'un « remettre dans l'ordre ».
  ///
  /// Deux flèches, et non un glisser-déposer : un glissement se rate au doigt
  /// sur une liste serrée, et il ne dit pas où l'élément ira. Le rang
  /// s'affiche en chiffre, parce que c'est lui qu'on lit.
  List<Widget> _rangeesOrdre(QuizEtape etape, bool corrige) {
    final parId = {for (final r in etape.reponses) r.id: r};
    final fige = corrige || _envoi;

    return [
      for (var i = 0; i < _ordre.length; i++) ...[
        Row(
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
                '${i + 1}',
                style: const TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textSecondary,
                ),
              ),
            ),
            const SizedBox(width: AppSpacing.xs),
            Expanded(
              child: Container(
                constraints: const BoxConstraints(minHeight: 48),
                alignment: Alignment.centerLeft,
                padding: const EdgeInsets.symmetric(
                  horizontal: AppSpacing.sm,
                  vertical: AppSpacing.xs,
                ),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  border: Border.all(color: AppColors.border),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(
                  parId[_ordre[i]]?.libelle ?? '',
                  style: const TextStyle(
                    fontSize: 16,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
            ),
            IconButton(
              onPressed: fige || i == 0
                  ? null
                  : () => setState(() {
                      final id = _ordre.removeAt(i);
                      _ordre.insert(i - 1, id);
                    }),
              icon: const Icon(Icons.arrow_upward, size: 20),
              color: AppColors.textTertiary,
              tooltip: 'Monter d’un rang',
            ),
            IconButton(
              onPressed: fige || i == _ordre.length - 1
                  ? null
                  : () => setState(() {
                      final id = _ordre.removeAt(i);
                      _ordre.insert(i + 1, id);
                    }),
              icon: const Icon(Icons.arrow_downward, size: 20),
              color: AppColors.textTertiary,
              tooltip: 'Descendre d’un rang',
            ),
          ],
        ),
        const Gap(AppSpacing.sm),
      ],
    ];
  }

  /// Les rangées d'un « associer deux colonnes ».
  ///
  /// Chaque mot porte son vis-à-vis choisi, et les mots encore libres se
  /// touchent dessous. Un menu déroulant aurait tenu moins de place ; il
  /// cache les choix restants, et c'est précisément ce qu'on veut voir pour
  /// apparier — on procède par élimination.
  List<Widget> _rangeesCouples(QuizEtape etape, bool corrige) {
    final fige = corrige || _envoi;
    final prises = _couples.values.toSet();

    return [
      for (final reponse in etape.reponses) ...[
        Container(
          padding: const EdgeInsets.all(AppSpacing.sm),
          decoration: BoxDecoration(
            color: AppColors.surface,
            border: Border.all(
              color: _couples.containsKey(reponse.id)
                  ? AppColors.violette
                  : AppColors.border,
            ),
            borderRadius: BorderRadius.circular(12),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                reponse.libelle,
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
              ),
              const Gap(AppSpacing.xs),
              Wrap(
                spacing: AppSpacing.xs,
                runSpacing: AppSpacing.xs,
                children: [
                  for (final mot in etape.droites)
                    if (_couples[reponse.id] == mot ||
                        !prises.contains(mot))
                      Pressable(
                        onTap: fige
                            ? null
                            : () => setState(() {
                                if (_couples[reponse.id] == mot) {
                                  // Le retoucher le défait : sans cela, un
                                  // mot posé par erreur est définitif.
                                  _couples.remove(reponse.id);
                                } else {
                                  _couples[reponse.id] = mot;
                                }
                              }),
                        child: Container(
                          constraints: const BoxConstraints(minHeight: 44),
                          alignment: Alignment.center,
                          padding: const EdgeInsets.symmetric(
                            horizontal: AppSpacing.sm,
                          ),
                          decoration: BoxDecoration(
                            color: _couples[reponse.id] == mot
                                ? AppColors.violettePale
                                : AppColors.background,
                            border: Border.all(
                              color: _couples[reponse.id] == mot
                                  ? AppColors.violette
                                  : AppColors.border,
                            ),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            mot,
                            style: TextStyle(
                              fontSize: 15,
                              fontWeight: _couples[reponse.id] == mot
                                  ? FontWeight.w700
                                  : FontWeight.w500,
                              color: AppColors.textPrimary,
                            ),
                          ),
                        ),
                      ),
                ],
              ),
            ],
          ),
        ),
        const Gap(AppSpacing.sm),
      ],
    ];
  }

  void _demarrerEtape() {
    final etape = _etape;
    _horloge?.cancel();
    if (etape == null) return;

    setState(() {
      _restant = etape.secondes;
      _cochees.clear();
      _ordre
        ..clear()
        /*
         * L'arrangement part de ce que le serveur a envoyé — déjà mélangé par
         * lui. Le remplir ici et non au premier rendu : une liste construite
         * pendant un `build` se reconstruirait à chaque reconstruction, donc
         * à chaque seconde du compte à rebours, et l'élève verrait son
         * arrangement se défaire sous ses doigts.
         */
        ..addAll(etape.reponses.map((r) => r.id));
      _couples.clear();
      _correction = null;
      _tempsEcoule = false;
    });

    _horloge = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      if (_restant <= 1) {
        /*
         * Zéro : on valide ce qui est coché, même rien.
         *
         * `_tempsEcoule` distingue ce passage de celui qu'on déclenche en
         * touchant « Valider » — sans ce drapeau, une étape où le temps a
         * manqué serait indiscernable d'une mauvaise réponse, et le compte
         * final mentirait sur ce qui s'est passé.
         */
        setState(() => _restant = 0);
        _horloge?.cancel();
        _valider(parLeTemps: true);
        return;
      }
      setState(() => _restant -= 1);
    });
  }

  Future<void> _valider({bool parLeTemps = false}) async {
    final etape = _etape;
    if (etape == null || _correction != null || _envoi) return;

    _horloge?.cancel();
    setState(() {
      _envoi = true;
      _tempsEcoule = parLeTemps;
    });

    try {
      final correction = await ref
          .read(quizApiProvider)
          .corriger(
            etapeId: etape.id,
            cochees: _aEnvoyer,
            essai: widget.essai,
            // Le meme test que le comptage local trois lignes plus bas : une
            // etape expiree sans rien de repondu est « manquee », pas fausse.
            expire: parLeTemps && !_aRepondu,
          );
      if (!mounted) return;
      setState(() {
        _envoi = false;
        _correction = correction;
        if (parLeTemps && !_aRepondu) {
          _manquees += 1;
        } else if (correction.juste) {
          _justes += 1;
        } else {
          _fausses += 1;
        }
      });
    } on QuizApiException catch (erreur) {
      if (!mounted) return;
      /*
       * On ne compte rien quand la correction n'a pas abouti.
       *
       * Compter faux une étape dont on n'a pas pu obtenir la correction
       * donnerait une note qui dépend du réseau. Mieux vaut le dire et
       * laisser réessayer : le compte à rebours, lui, est déjà arrêté.
       */
      setState(() {
        _envoi = false;
        _erreur = erreur.horsLigne
            ? '${erreur.message} Un quiz se corrige sur le serveur : sans '
                  'réseau, la bonne réponse n’est pas sur votre téléphone.'
            : erreur.message;
      });
    }
  }

  void _suivant() {
    final quiz = _quiz;
    if (quiz == null) return;
    if (_index + 1 >= quiz.etapes.length) {
      setState(() => _fini = true);
      return;
    }
    setState(() => _index += 1);
    _demarrerEtape();
  }

  @override
  Widget build(BuildContext context) {
    final quiz = _quiz;

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: Text(
          quiz == null
              ? 'Quiz'
              : _fini
              ? quiz.titre
              : '${_index + 1}/${quiz.etapes.length}',
        ),
        actions: [
          if (widget.essai)
            const Padding(
              padding: EdgeInsets.only(right: AppSpacing.md),
              child: Center(
                child: StatusPill(label: 'Essai', tone: StatusTone.info),
              ),
            ),
        ],
      ),
      body: SafeArea(
        child: _erreur != null && quiz == null
            ? Padding(
                padding: AppSpacing.page,
                child: InfoBanner(tone: StatusTone.warning, message: _erreur!),
              )
            : quiz == null
            ? const Center(child: CircularProgressIndicator())
            : _fini
            ? _Resultat(
                total: quiz.etapes.length,
                justes: _justes,
                fausses: _fausses,
                manquees: _manquees,
                essai: widget.essai,
              )
            : _etape == null
            ? Padding(
                padding: AppSpacing.page,
                child: const InfoBanner(
                  tone: StatusTone.warning,
                  message: 'Ce quiz n’a encore aucune étape.',
                ),
              )
            : _vueEtape(quiz),
      ),
    );
  }

  Widget _vueEtape(QuizAPasser quiz) {
    final etape = _etape!;
    final corrige = _correction != null;

    /*
     * Les bonnes réponses, en toutes lettres.
     *
     * Les bandeaux disaient « la bonne réponse est en vert ». Un élève qui
     * ne distingue pas ces teintes, ou qui lit avec un lecteur d’écran,
     * recevait une consigne inapplicable — au moment précis où le quiz est
     * censé enseigner quelque chose.
     *
     * La pastille porte déjà une icône en plus de la couleur ; ce qui
     * manquait, ce sont les mots.
     */
    /*
     * Ce qu'il fallait répondre, dit dans la forme du type.
     *
     * Pour `ORDER`, `correctes` est la SUITE attendue, pas un sous-ensemble :
     * la lire comme une liste de bonnes réponses donnerait « A et B et C et
     * D », ce qui ne dit rien de l'ordre — le seul point de ce type. Pour
     * `MATCH`, ce sont des couples, et c'est le couple qu'il faut lire.
     */
    final bonnes = !corrige
        ? ''
        : switch (_forme) {
            'ORDER' => _correction!.correctes
                .map(
                  (id) =>
                      '« ${etape.reponses.firstWhere((r) => r.id == id, orElse: () => const QuizReponse(id: '', libelle: '?')).libelle} »',
                )
                .join(', puis '),
            'MATCH' => _correction!.couples
                .map((c) => '« ${c.libelle} » va avec « ${c.paire} »')
                .join(', '),
            _ => etape.reponses
                .where((r) => _correction!.correctes.contains(r.id))
                .map((r) => '« ${r.libelle} »')
                .join(' et '),
          };

    return Column(
      children: [
        // --- Le compte à rebours ------------------------------------------
        _Rebours(
          restant: _restant,
          total: etape.secondes,
          arrete: corrige || _envoi,
        ),

        Expanded(
          child: ListView(
            padding: AppSpacing.page,
            children: [
              _ImageEtape(url: etape.imageUrl),
              const Gap(AppSpacing.lg),

              Text(
                etape.question,
                style: const TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
              ),
              const Gap(AppSpacing.lg),

              /*
               * La consigne, parce qu'elle change avec le type et qu'un
               * élève qui voit des flèches sans savoir pourquoi les touche
               * au hasard.
               */
              if (_forme == 'ORDER' || _forme == 'MATCH') ...[
                Text(
                  _forme == 'ORDER'
                      ? 'Remettez-les dans le bon ordre.'
                      : 'Touchez un mot, puis son vis-à-vis.',
                  style: const TextStyle(
                    fontSize: 15,
                    color: AppColors.textSecondary,
                  ),
                ),
                const Gap(AppSpacing.sm),
              ],

              if (_forme == 'ORDER')
                ..._rangeesOrdre(etape, corrige)
              else if (_forme == 'MATCH')
                ..._rangeesCouples(etape, corrige)
              else
                for (final reponse in etape.reponses) ...[
                  _BoutonReponse(
                    libelle: reponse.libelle,
                    cochee: _cochees.contains(reponse.id),
                    // Après correction seulement : avant, ce serait la
                    // réponse.
                    vraie:
                        corrige &&
                        _correction!.correctes.contains(reponse.id),
                    corrige: corrige,
                    onTap: corrige || _envoi
                        ? null
                        : () => setState(() {
                            /*
                             * Un vrai ou faux est exclusif : choisir l'une
                             * défait l'autre. Sans cela « les deux sont
                             * vraies » serait répondable, et la correction
                             * — qui exige l'ensemble exact — rendrait
                             * toujours faux sans dire pourquoi.
                             */
                            if (_forme == 'TF') {
                              _cochees
                                ..clear()
                                ..add(reponse.id);
                              return;
                            }
                            if (!_cochees.remove(reponse.id)) {
                              _cochees.add(reponse.id);
                            }
                          }),
                  ),
                  const Gap(AppSpacing.sm),
                ],

              if (corrige) ...[
                const Gap(AppSpacing.md),
                InfoBanner(
                  tone: _tempsEcoule && !_aRepondu
                      ? StatusTone.warning
                      : _correction!.juste
                      ? StatusTone.success
                      : StatusTone.danger,
                  message: _tempsEcoule && !_aRepondu
                      ? 'Le temps est écoulé. Cette étape compte comme non '
                            'répondue. La bonne réponse : $bonnes.'
                      : _correction!.juste
                      ? 'Juste.'
                      : 'Ce n’est pas ça. La bonne réponse : $bonnes.',
                ),
              ],

              if (_erreur != null && corrige == false) ...[
                const Gap(AppSpacing.md),
                InfoBanner(tone: StatusTone.warning, message: _erreur!),
              ],

              const Gap(AppSpacing.xxl),
            ],
          ),
        ),

        StickyActionBar(
          label: corrige
              ? (_index + 1 >= quiz.etapes.length
                    ? 'Voir le résultat'
                    : 'Suivant')
              : 'Valider',
          onPressed: _envoi
              ? null
              : corrige
              ? _suivant
              // Un bouton grisé plutôt qu'absent : on comprend qu'il faut
              // répondre quelque chose. Pour un appariement, « quelque
              // chose » veut dire TOUS les mots : en valider la moitié
              // donnerait faux sans que l'élève sache qu'il n'avait pas fini.
              : !_aRepondu
              ? null
              : _valider,
          busy: _envoi,
        ),
      ],
    );
  }
}

/// Le compte à rebours.
///
/// Un nombre ET une barre. Le nombre dit combien il reste, la barre le dit
/// sans qu'on lise — et sur six secondes, lire est déjà du temps perdu.
class _Rebours extends StatelessWidget {
  const _Rebours({
    required this.restant,
    required this.total,
    required this.arrete,
  });

  final int restant;
  final int total;
  final bool arrete;

  @override
  Widget build(BuildContext context) {
    final part = total == 0 ? 0.0 : restant / total;
    // Les trois dernières secondes passent au rouge : c'est le moment où
    // l'information change de nature — ce n'est plus « il reste », c'est
    // « décidez ».
    final urgence = !arrete && restant <= 3;

    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.lg,
        AppSpacing.md,
        AppSpacing.lg,
        0,
      ),
      child: Row(
        children: [
          SizedBox(
            width: 44,
            child: Text(
              arrete ? '—' : '$restant',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.w800,
                color: urgence ? AppColors.danger : AppColors.textPrimary,
              ),
            ),
          ),
          const Gap(AppSpacing.sm),
          Expanded(
            child: ClipRRect(
              borderRadius: BorderRadius.circular(3),
              child: LinearProgressIndicator(
                value: arrete ? 0 : part,
                minHeight: 6,
                backgroundColor: AppColors.primarySurface,
                valueColor: AlwaysStoppedAnimation(
                  urgence ? AppColors.danger : AppColors.primary,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// L'image de l'étape, ou le « ? » quand il n'y en a pas.
///
/// C'est le troisième croquis : *« If no Img showing splash »*. Un cadre vide
/// se lirait comme un chargement qui n'aboutit pas ; le « ? » dit qu'il n'y a
/// pas d'image, et que c'est normal.
///
/// Et il sert une seconde fois : une adresse signée qui a expiré, ou un dépôt
/// qui n'est jamais arrivé, retombent ici. Ce n'est alors PAS normal — mais
/// l'étape reste passable, et c'est ce qui compte au milieu d'un quiz.
class _ImageEtape extends StatelessWidget {
  const _ImageEtape({required this.url});

  final String? url;

  @override
  Widget build(BuildContext context) {
    return AspectRatio(
      aspectRatio: 16 / 10,
      child: Container(
        decoration: BoxDecoration(
          color: AppColors.primarySurface,
          border: Border.all(color: AppColors.border),
          borderRadius: BorderRadius.circular(14),
        ),
        clipBehavior: Clip.antiAlias,
        child: url == null
            ? const Center(child: _Splash())
            : Image.network(
                url!,
                fit: BoxFit.contain,
                errorBuilder: (_, _, _) => const Center(child: _Splash()),
                loadingBuilder: (context, enfant, avancement) =>
                    avancement == null
                    ? enfant
                    : const Center(child: CircularProgressIndicator()),
              ),
      ),
    );
  }
}

class _Splash extends StatelessWidget {
  const _Splash();

  @override
  Widget build(BuildContext context) => const Text(
    '?',
    style: TextStyle(
      fontSize: 64,
      fontWeight: FontWeight.w800,
      color: AppColors.primary,
    ),
  );
}

/// Une réponse, en bouton pleine largeur.
///
/// Empilées, comme sur le croquis : sur un téléphone étroit, deux colonnes
/// coupent les réponses longues, et « Guinée-Bissau » devient « Guinée- ».
class _BoutonReponse extends StatelessWidget {
  const _BoutonReponse({
    required this.libelle,
    required this.cochee,
    required this.vraie,
    required this.corrige,
    required this.onTap,
  });

  final String libelle;
  final bool cochee;

  /// Vrai seulement **après** correction : avant, ce serait la réponse.
  final bool vraie;

  final bool corrige;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    /*
     * Trois états après correction, et non deux.
     *
     *   * vraie          → vert, qu'on l'ait cochée ou non. C'est ce qu'il
     *                      fallait répondre, et c'est ce qu'on vient
     *                      apprendre ;
     *   * cochée et pas vraie → rouge : voilà l'erreur ;
     *   * ni l'une ni l'autre → neutre.
     *
     * Ne montrer que « juste / faux » sur ce qu'on a coché laisserait
     * l'élève sans la bonne réponse quand il s'est trompé — et un quiz qui
     * donne une note sans dire la réponse n'apprend rien.
     */
    final Color fond;
    final Color bord;
    final IconData? icone;

    if (corrige && vraie) {
      fond = AppColors.successSurface;
      bord = AppColors.success;
      icone = Icons.check_circle;
    } else if (corrige && cochee) {
      fond = AppColors.dangerSurface;
      bord = AppColors.danger;
      icone = Icons.cancel;
    } else if (!corrige && cochee) {
      fond = AppColors.primarySurface;
      bord = AppColors.primary;
      icone = Icons.radio_button_checked;
    } else {
      fond = AppColors.surface;
      bord = AppColors.border;
      icone = corrige ? null : Icons.radio_button_unchecked;
    }

    return Semantics(
      button: onTap != null,
      selected: cochee,
      child: Pressable(
        onTap: onTap,
        child: Container(
          width: double.infinity,
          constraints: const BoxConstraints(minHeight: 56),
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.md,
            vertical: AppSpacing.sm,
          ),
          decoration: BoxDecoration(
            color: fond,
            border: Border.all(color: bord),
            borderRadius: BorderRadius.circular(12),
          ),
          child: Row(
            children: [
              if (icone != null) ...[
                Icon(icone, size: 22, color: bord),
                const Gap(AppSpacing.sm),
              ],
              Expanded(
                child: Text(
                  libelle,
                  style: const TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w600,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Le résultat.
///
/// Trois nombres et non un : justes, fausses, et **non répondues**. Voir
/// l'en-tête du fichier — « 3 sur 10 » et « 3 sur 10, dont 5 fois le temps a
/// manqué » appellent deux remèdes différents.
class _Resultat extends StatelessWidget {
  const _Resultat({
    required this.total,
    required this.justes,
    required this.fausses,
    required this.manquees,
    required this.essai,
  });

  final int total;
  final int justes;
  final int fausses;
  final int manquees;
  final bool essai;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: AppSpacing.page,
      children: [
        const Gap(AppSpacing.xl),
        // Le moment de réussite (20/12) : la fête quand la moitié au moins
        // est juste, jamais pour un essai de l'auteur.
        if (essai)
          Center(
            child: Text(
              '$justes / $total',
              style: const TextStyle(
                fontSize: 48,
                fontWeight: FontWeight.w800,
                color: AppColors.primary,
              ),
            ),
          )
        else
          MomentDeReussite(
            titre: 'Quiz terminé',
            chiffre: '$justes sur $total',
            detail: justes * 2 >= total
                ? 'Bien joué. La correction est dans le détail ci-dessous.'
                : 'Relisez les questions manquées, puis tentez un autre quiz.',
            fete: total > 0 && justes * 2 >= total,
          ),
        const Gap(AppSpacing.lg),

        KitCard(
          child: Column(
            children: [
              InfoRow(label: 'Justes', value: '$justes'),
              InfoRow(label: 'Fausses', value: '$fausses'),
              if (manquees > 0)
                InfoRow(label: 'Temps écoulé', value: '$manquees'),
            ],
          ),
        ),

        if (manquees > 0) ...[
          const Gap(AppSpacing.md),
          InfoBanner(
            tone: StatusTone.info,
            message: manquees == 1
                ? 'Une étape est passée sans réponse, faute de temps. Elle '
                      'n’est pas comptée fausse.'
                : '$manquees étapes sont passées sans réponse, faute de '
                      'temps. Elles ne sont pas comptées fausses.',
          ),
        ],

        if (essai) ...[
          const Gap(AppSpacing.md),
          const InfoBanner(
            tone: StatusTone.neutral,
            message:
                'C’était un essai : rien n’a été enregistré, et aucun '
                'élève ne l’a vu.',
          ),
        ],

        const Gap(AppSpacing.xl),
      ],
    );
  }
}
