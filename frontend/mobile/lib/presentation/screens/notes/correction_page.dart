import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/remote/chat_api.dart';
import '../../../data/remote/devoirs_api.dart';
import '../../providers/core_providers.dart';
import '../../providers/feature_providers.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';

/// Corriger un devoir : toute la classe sur un écran.
///
/// --- Pourquoi toute la classe, et un seul envoi -------------------------
///
/// Un professeur corrige une **pile** de copies, pas une copie. Une page par
/// élève lui ferait quinze allers-retours, et quinze requêtes sur une
/// connexion guinéenne, c'est quinze occasions d'en perdre une sans le savoir.
///
/// Les élèves non notés sont dans la liste, en haut : un élève absent de
/// l'écran serait un élève qu'on oublie de noter sans jamais le remarquer.
///
/// --- Ce que l'écran refuse de faire -------------------------------------
///
/// **Il n'écrit jamais zéro à la place de rien.** Un champ laissé vide ne
/// part pas : « pas encore corrigé » et « a eu zéro » sont deux choses, et les
/// confondre accuse un enfant. C'est aussi pourquoi le bouton dit combien de
/// notes partent — pour qu'un professeur voie qu'il en a oublié une.
///
/// **Il ne borne pas la note lui-même, il affiche le barème.** Le refus vient
/// du serveur, et avant lui d'un déclencheur de la base : une note au-dessus
/// de son barème ne se voit pas dans une liste, et se voit dans une moyenne,
/// où elle est déjà mélangée aux autres.
class CorrectionPage extends ConsumerStatefulWidget {
  const CorrectionPage({required this.devoirId, super.key});

  final String devoirId;

  @override
  ConsumerState<CorrectionPage> createState() => _CorrectionPageState();
}

class _CorrectionPageState extends ConsumerState<CorrectionPage> {
  /// Ce qui a été saisi, par élève. Vide = non corrigé, et donc non envoyé.
  final _saisies = <String, String>{};
  final _mots = <String, String>{};

  bool _envoi = false;
  bool _partage = false;
  String? _refus;
  bool _prerempli = false;

  /// Les notes à envoyer : celles qui ont une valeur lisible.
  List<NoteAPoser> get _aEnvoyer => [
    for (final (eleveId, brut) in _saisies.entries.map((e) => (e.key, e.value)))
      if (double.tryParse(brut.trim().replaceAll(',', '.')) case final note?)
        NoteAPoser(eleveId: eleveId, note: note, appreciation: _mots[eleveId]),
  ];

  /// Une saisie présente mais illisible — « 12a », « — ».
  ///
  /// Comptée à part : la taire ferait partir onze notes sur douze, et le
  /// professeur verrait « 11 notes enregistrées » sans savoir laquelle manque.
  int get _illisibles => _saisies.entries
      .where(
        (e) =>
            e.value.trim().isNotEmpty &&
            double.tryParse(e.value.trim().replaceAll(',', '.')) == null,
      )
      .length;

  Future<void> _enregistrer() async {
    if (_envoi || _aEnvoyer.isEmpty) return;
    setState(() {
      _envoi = true;
      _refus = null;
    });
    final messenger = ScaffoldMessenger.of(context);
    try {
      final combien = await ref
          .read(devoirsApiProvider)
          .noter(widget.devoirId, _aEnvoyer);
      if (!mounted) return;
      refreshDevoirs(ref);
      messenger.showSnackBar(
        SnackBar(
          content: Text(
            '$combien note${combien > 1 ? 's' : ''} '
            'enregistrée${combien > 1 ? 's' : ''}.',
          ),
        ),
      );
    } on DevoirsIndisponibles catch (cause) {
      // Le refus du serveur, mot pour mot : « une note dépasse le barème »
      // dit quoi corriger, « échec » ne dit rien.
      if (mounted) setState(() => _refus = cause.message);
    } finally {
      if (mounted) setState(() => _envoi = false);
    }
  }

  /// Partager cet exercice dans le groupe de la classe.
  ///
  /// --- Pourquoi le groupe se cherche, et ne se choisit pas ------------
  ///
  /// Un professeur a **un** groupe de classe : `chat_groups` en cree un par
  /// professeur (`kind = 'CLASSE'`, `source_id` = son identifiant, migration
  /// 0040). Lui demander lequel serait une question a une seule reponse.
  ///
  /// S'il n'existe pas encore, on le dit **avec sa raison** : il se cree
  /// quand le premier eleve entre dans la classe. Un refus sans sa raison
  /// ressemble a une panne, et un professeur reessaie.
  Future<void> _partagerDansLeGroupe(Devoir devoir) async {
    if (_partage) return;
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _partage = true);
    try {
      final groupes = await ref.read(chatApiProvider).groups();
      final classe = groupes.where((g) => g.kind == 'CLASSE').firstOrNull;

      if (classe == null) {
        messenger.showSnackBar(
          const SnackBar(
            content: Text(
              'Votre groupe de classe n\u2019existe pas encore : il se cree '
              'quand votre premier eleve entre dans la classe.',
            ),
          ),
        );
        return;
      }

      await ref
          .read(chatApiProvider)
          .send(
            classe.id,
            // Le titre dans la phrase : une notification ne montre que le
            // texte du message, pas la piece jointe.
            'Nouvel exercice : ${devoir.titre}',
            exerciceId: devoir.id,
          );
      messenger.showSnackBar(
        SnackBar(content: Text('Partage dans \u00ab ${classe.name} \u00bb.')),
      );
    } on ChatApiException catch (cause) {
      // Le refus du serveur tel quel : \u00ab cet exercice n'est pas le votre \u00bb
      // dit quoi faire, \u00ab echec \u00bb ne dit rien.
      messenger.showSnackBar(SnackBar(content: Text(cause.message)));
    } finally {
      if (mounted) setState(() => _partage = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final etat = ref.watch(copiesDuDevoirProvider(widget.devoirId));
    final copies = etat.valueOrNull;

    /*
     * Le devoir lui-meme, pris dans la liste deja lue.
     *
     * `/assignments/:id/grades` ne rend que son titre et son bareme — ce dont
     * l'ecran de correction a besoin — pas sa forme. Plutot qu'une route de
     * plus, on le retrouve dans `mesDevoirsProvider`, que la liste a deja
     * charge juste avant d'ouvrir cet ecran.
     *
     * `null` si on arrive ici par un lien direct sans etre passe par la
     * liste : le bouton de partage ne s'affiche alors pas, ce qui est le bon
     * degrade — mieux vaut une action absente qu'une action qui echoue.
     */
    final devoir = ref
        .watch(mesDevoirsProvider)
        .valueOrNull
        ?.where((d) => d.id == widget.devoirId)
        .firstOrNull;

    /*
     * Les notes déjà posées remplissent les champs, une seule fois.
     *
     * Une seule fois, parce que relire la réponse écraserait ce que le
     * professeur est en train de taper — et le rafraîchissement arrive
     * pendant la saisie, pas avant.
     */
    if (copies != null && !_prerempli) {
      _prerempli = true;
      for (final copie in copies.copies) {
        if (copie.note case final note?) {
          _saisies[copie.eleveId] = Fmt.note(note);
        }
        if (copie.appreciation case final mot?) _mots[copie.eleveId] = mot;
      }
    }

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: Text(copies?.titre ?? 'Corriger'),
        actions: [
          // Partager, et **seulement pour un exercice**. Un devoir fait sur
          // papier n'a rien a envoyer dans le groupe : le bouton mene a un
          // message qui annonce un exercice qui n'existe pas.
          if (devoir?.estUnExercice ?? false)
            IconButton(
              onPressed: _partage ? null : () => _partagerDansLeGroupe(devoir!),
              icon: const Icon(Icons.send_outlined),
              tooltip: 'Partager dans le groupe de ma classe',
            ),
        ],
      ),
      body: SafeArea(
        child: switch (etat) {
          AsyncLoading() => const Center(child: CircularProgressIndicator()),
          AsyncError(:final error) => ListView(
            padding: const EdgeInsets.all(AppSpacing.screenH),
            children: [
              EmptyState(
                icon: Icons.cloud_off_outlined,
                title: 'Classe indisponible',
                message:
                    '$error\n\nLa liste de votre classe n’a pas pu être lue. '
                    'Ne corrigez pas de mémoire : les notes déjà posées ne '
                    'sont pas affichées non plus.',
                actionLabel: 'Réessayer',
                onAction: () =>
                    ref.invalidate(copiesDuDevoirProvider(widget.devoirId)),
              ),
            ],
          ),
          AsyncValue(:final value) when (value?.copies ?? const []).isEmpty =>
            const _ClasseVide(),
          AsyncValue(:final value) => _Liste(
            copies: value!,
            saisies: _saisies,
            mots: _mots,
            onChange: () => setState(() {}),
          ),
        },
      ),
      bottomNavigationBar: copies == null || copies.copies.isEmpty
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.lg),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (_refus case final message?) ...[
                      InfoBanner(message: message, tone: StatusTone.warning),
                      const Gap(AppSpacing.sm),
                    ],
                    if (_illisibles > 0) ...[
                      InfoBanner(
                        message:
                            '$_illisibles note${_illisibles > 1 ? 's' : ''} '
                            'ne ${_illisibles > 1 ? 'sont' : 'est'} pas '
                            'lisible${_illisibles > 1 ? 's' : ''} et ne '
                            'partira${_illisibles > 1 ? 'ont' : ''} pas. '
                            'Un nombre, par exemple 13,5.',
                        tone: StatusTone.warning,
                      ),
                      const Gap(AppSpacing.sm),
                    ],
                    SizedBox(
                      height: 52,
                      width: double.infinity,
                      child: FilledButton.icon(
                        onPressed: _envoi || _aEnvoyer.isEmpty
                            ? null
                            : _enregistrer,
                        icon: const Icon(Icons.save_outlined),
                        // Combien partent, dit sur le bouton : c'est ce qui
                        // fait remarquer qu'on en a oublié une.
                        label: Text(
                          _envoi
                              ? 'Enregistrement…'
                              : _aEnvoyer.isEmpty
                              ? 'Aucune note à enregistrer'
                              : 'Enregistrer ${_aEnvoyer.length} note'
                                    '${_aEnvoyer.length > 1 ? 's' : ''}',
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

/// Personne dans la classe.
class _ClasseVide extends StatelessWidget {
  const _ClasseVide();

  @override
  Widget build(BuildContext context) => const Padding(
    padding: EdgeInsets.all(AppSpacing.screenH),
    child: EmptyState(
      icon: Icons.groups_outlined,
      title: 'Aucun élève dans votre classe',
      // Dire où on les ajoute. Un état vide qui ne dit pas comment en sortir
      // est un cul-de-sac.
      message:
          'Ajoutez vos élèves depuis « Ma classe », avec leur numéro. Les '
          'notes que vous posez apparaissent alors sur le téléphone de leur '
          'famille.',
    ),
  );
}

/// La classe, non corrigés d'abord.
class _Liste extends StatelessWidget {
  const _Liste({
    required this.copies,
    required this.saisies,
    required this.mots,
    required this.onChange,
  });

  final CopiesDUnDevoir copies;
  final Map<String, String> saisies;
  final Map<String, String> mots;
  final VoidCallback onChange;

  @override
  Widget build(BuildContext context) {
    /*
     * Les non corrigés en haut.
     *
     * C'est le seul ordre qui fait du travail : un professeur ouvre cet écran
     * pour finir, pas pour relire. Et l'ordre est figé au chargement — trier
     * en direct ferait sauter une ligne hors de l'écran au moment où on la
     * remplit.
     */
    final rangees = [...copies.copies]
      ..sort((a, b) {
        if ((a.note == null) != (b.note == null)) {
          return a.note == null ? -1 : 1;
        }
        return a.nom.compareTo(b.nom);
      });

    return ListView(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.screenH,
        AppSpacing.lg,
        AppSpacing.screenH,
        AppSpacing.lg,
      ),
      children: [
        AppCard(
          color: AppColors.primarySurface,
          child: Row(
            children: [
              Expanded(
                child: Text(
                  // Le barème, en tête et en gros : c'est la seule chose que
                  // le professeur doit avoir en tête à chaque ligne.
                  'Noté sur ${copies.bareme}',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                    color: AppColors.encre,
                  ),
                ),
              ),
              if (copies.aCorriger > 0)
                StatusPill(
                  label: '${copies.aCorriger} à corriger',
                  tone: StatusTone.warning,
                ),
            ],
          ),
        ),
        const Gap(AppSpacing.md),
        for (final copie in rangees)
          _LigneDeSaisie(
            copie: copie,
            bareme: copies.bareme,
            saisies: saisies,
            mots: mots,
            onChange: onChange,
          ),
      ],
    );
  }
}

/// Un élève, sa note et son appréciation.
class _LigneDeSaisie extends StatelessWidget {
  const _LigneDeSaisie({
    required this.copie,
    required this.bareme,
    required this.saisies,
    required this.mots,
    required this.onChange,
  });

  final Copie copie;
  final int bareme;
  final Map<String, String> saisies;
  final Map<String, String> mots;
  final VoidCallback onChange;

  @override
  Widget build(BuildContext context) {
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              InitialsTile(name: copie.nom, tone: StatusTone.neutral),
              const Gap(AppSpacing.md),
              Expanded(
                child: Text(
                  copie.nom,
                  style: Theme.of(context).textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.w700,
                    color: AppColors.encre,
                  ),
                ),
              ),
              SizedBox(
                width: 110,
                child: TextFormField(
                  initialValue: saisies[copie.eleveId] ?? '',
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  textAlign: TextAlign.end,
                  decoration: InputDecoration(
                    // Le dénominateur dans le champ : un professeur qui tape
                    // « 85 » sur un devoir sur 20 doit le voir avant l'envoi.
                    suffixText: '/ $bareme',
                    hintText: '—',
                  ),
                  onChanged: (v) {
                    saisies[copie.eleveId] = v;
                    onChange();
                  },
                ),
              ),
            ],
          ),
          const Gap(AppSpacing.sm),
          TextFormField(
            initialValue: mots[copie.eleveId] ?? '',
            maxLength: 500,
            textCapitalization: TextCapitalization.sentences,
            decoration: const InputDecoration(
              // « Appréciation » et non « commentaire » : c'est le mot du
              // bulletin guinéen, et la famille le lira tel quel.
              labelText: 'Appréciation',
              hintText: 'Facultatif',
              counterText: '',
            ),
            onChanged: (v) {
              mots[copie.eleveId] = v;
              onChange();
            },
          ),
        ],
      ),
    );
  }
}
