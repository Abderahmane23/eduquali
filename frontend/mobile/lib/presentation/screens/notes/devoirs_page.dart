import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../data/remote/devoirs_api.dart';
import '../../providers/core_providers.dart';
import '../../providers/feature_providers.dart';
import '../../router/app_router.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';
import 'exercice_apercu.dart';

/// Les devoirs d'un professeur, et ses exercices.
///
/// --- Ce que cet écran répond ---------------------------------------------
///
/// *Qu'est-ce qu'il me reste à corriger ?* C'est la seule question qui demande
/// un geste, donc le nombre de copies non corrigées est ce qui se lit sur
/// chaque ligne — pas la date, pas la matière.
///
/// --- Un devoir et un exercice sur la même liste --------------------------
///
/// Parce qu'un exercice **est** un devoir : il porte un barème et il se
/// corrige. Deux listes auraient dédoublé la question « qu'est-ce qu'il me
/// reste à corriger », et c'est exactement celle qu'on ne veut pas poser deux
/// fois. La pastille dit lequel est lequel.
class DevoirsPage extends ConsumerWidget {
  const DevoirsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final etat = ref.watch(mesDevoirsProvider);

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: const Text('Devoirs et exercices'),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _ouvrirLaCreation(context, ref),
        icon: const Icon(Icons.add),
        label: const Text('Nouveau'),
      ),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () async => ref.invalidate(mesDevoirsProvider),
          child: switch (etat) {
            AsyncLoading() => const Center(child: CircularProgressIndicator()),
            AsyncError(:final error) => ListView(
              padding: const EdgeInsets.all(AppSpacing.screenH),
              children: [
                EmptyState(
                  icon: Icons.cloud_off_outlined,
                  title: 'Liste indisponible',
                  // Ne pas dire « aucun devoir » : il en a peut-être trente.
                  message:
                      '$error\n\nVos devoirs n’ont pas pu être lus. Ils ne '
                      'sont pas perdus — ils sont indisponibles.',
                  actionLabel: 'Réessayer',
                  onAction: () => ref.invalidate(mesDevoirsProvider),
                ),
              ],
            ),
            AsyncValue(:final value) when (value ?? const []).isEmpty =>
              ListView(
                padding: const EdgeInsets.all(AppSpacing.screenH),
                children: [
                  EmptyState(
                    icon: Icons.assignment_outlined,
                    title: 'Aucun devoir',
                    message:
                        'Créez un devoir pour noter votre classe, ou un '
                        'exercice à partager dans votre groupe.',
                    actionLabel: 'Créer un devoir',
                    onAction: () => _ouvrirLaCreation(context, ref),
                  ),
                ],
              ),
            AsyncValue(:final value) => ListView(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.screenH,
                AppSpacing.lg,
                AppSpacing.screenH,
                // De la place pour le bouton flottant : sans elle, il couvre
                // la dernière ligne, qui est celle du devoir le plus ancien —
                // donc celui qu'on cherche à corriger en retard.
                96,
              ),
              children: [for (final devoir in value!) _Ligne(devoir: devoir)],
            ),
          },
        ),
      ),
    );
  }

  void _ouvrirLaCreation(BuildContext context, WidgetRef ref) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => const _Creation(),
    );
  }
}

/// Un devoir sur la liste, et ce qu'il reste à en faire.
class _Ligne extends ConsumerWidget {
  const _Ligne({required this.devoir});

  final Devoir devoir;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Les copies, pour dire combien restent. Lues par devoir : un seul appel
    // pour toute la liste n'existe pas côté serveur, et l'inventer pour
    // trente devoirs serait une route de plus pour un écran de plus.
    final copies = ref.watch(copiesDuDevoirProvider(devoir.id)).valueOrNull;

    return ListItemCard(
      // Un seul geste par ligne : ouvrir. Le partage vit dans l'écran
      // d'ouverture, où il a une barre pour lui — un second bouton ici ferait
      // quatre cibles de 48 points sur une largeur de téléphone, et la
      // destination principale d'une ligne doit rester évidente.
      onTap: () => context.push(Routes.correction(devoir.id)),
      leading: IconTile(
        icon: devoir.estUnExercice
            ? Icons.extension_outlined
            : Icons.assignment_outlined,
        tone: devoir.estUnExercice ? StatusTone.primary : StatusTone.info,
        size: 42,
      ),
      title: devoir.titre,
      subtitle: [
        ?devoir.matiere,
        ?devoir.niveau,
        'sur ${devoir.bareme}',
      ].join(' · '),
      chips: [
        if (devoir.exercice case final forme?)
          TagChip(label: forme.libelle, tone: StatusTone.primary),
        /*
         * Ce qu'il reste à corriger, et seulement quand il en reste.
         *
         * « 0 à corriger » est du bruit : un professeur qui a fini n'a rien à
         * faire de cette ligne. Tant que les copies chargent, rien ne
         * s'affiche — annoncer « 0 » en attendant dirait « c'est fait » à
         * quelqu'un qui a douze copies en retard.
         */
        if (copies != null && copies.aCorriger > 0)
          TagChip(
            label: '${copies.aCorriger} à corriger',
            tone: StatusTone.warning,
          ),
      ],
    );
  }
}

/// Créer un devoir, ou un exercice.
///
/// --- Pourquoi la forme décide du type -----------------------------------
///
/// Il n'y a pas de bascule « devoir / exercice ». On choisit une **forme** :
/// aucune, et c'est un devoir fait sur papier qu'on vient noter ; des cartes à
/// relier ou des questions à choix, et c'est un exercice dans l'application.
///
/// Une bascule séparée permettrait les deux incohérences que le serveur et la
/// base refusent déjà — un exercice sans forme, un devoir qui en porte une —
/// et le professeur découvrirait le refus après avoir tout rempli.
class _Creation extends ConsumerStatefulWidget {
  const _Creation();

  @override
  ConsumerState<_Creation> createState() => _CreationState();
}

class _CreationState extends ConsumerState<_Creation> {
  final _titre = TextEditingController();
  final _consignes = TextEditingController();
  final _bareme = TextEditingController(text: '20');

  String? _matiereId;
  String? _niveauId;
  TypeDExercice? _forme;
  bool _envoi = false;
  String? _refus;

  @override
  void dispose() {
    _titre.dispose();
    _consignes.dispose();
    _bareme.dispose();
    super.dispose();
  }

  /// Ce qui manque, ou `null`.
  ///
  /// Nommé, pas deviné : un bouton gris sans phrase laisse chercher lequel
  /// des trois champs retient la création.
  String? get _manque {
    if (_titre.text.trim().isEmpty) return 'Donnez un titre à ce devoir.';
    final bareme = int.tryParse(_bareme.text.trim());
    if (bareme == null || bareme < 1 || bareme > 100) {
      return 'Le barème est un nombre entre 1 et 100.';
    }
    return null;
  }

  Future<void> _creer() async {
    if (_envoi || _manque != null) return;
    setState(() {
      _envoi = true;
      _refus = null;
    });
    try {
      await ref
          .read(devoirsApiProvider)
          .creer(
            titre: _titre.text,
            consignes: _consignes.text,
            matiereId: _matiereId,
            niveauId: _niveauId,
            bareme: int.parse(_bareme.text.trim()),
            exercice: _forme,
          );
      if (!mounted) return;
      refreshDevoirs(ref);
      Navigator.of(context).pop();
    } on DevoirsIndisponibles catch (cause) {
      // Le refus du serveur, transmis tel quel : « Demande impossible »
      // ferait réessayer le même geste.
      if (mounted) setState(() => _refus = cause.message);
    } finally {
      if (mounted) setState(() => _envoi = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final matieres = ref.watch(subjectsProvider).valueOrNull ?? const [];
    final niveaux = ref.watch(levelsProvider).valueOrNull ?? const [];

    return Padding(
      padding: EdgeInsets.only(
        left: AppSpacing.lg,
        right: AppSpacing.lg,
        bottom: MediaQuery.of(context).viewInsets.bottom + AppSpacing.lg,
      ),
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const SheetHeader(title: 'Nouveau devoir'),

            const FieldLabel('Titre', requis: true),
            TextField(
              controller: _titre,
              maxLength: 120,
              textCapitalization: TextCapitalization.sentences,
              decoration: const InputDecoration(
                hintText: 'Devoir 3 — les fractions',
              ),
              onChanged: (_) => setState(() {}),
            ),

            const Gap(AppSpacing.sm),
            const FieldLabel('Matière'),
            DropdownButtonFormField<String>(
              initialValue: _matiereId,
              isExpanded: true,
              hint: const Text('Facultatif'),
              items: [
                for (final m in matieres)
                  DropdownMenuItem(value: m.id, child: Text(m.name)),
              ],
              onChanged: (v) => setState(() => _matiereId = v),
            ),

            const Gap(AppSpacing.md),
            const FieldLabel('Classe'),
            DropdownButtonFormField<String>(
              initialValue: _niveauId,
              isExpanded: true,
              hint: const Text('Facultatif'),
              items: [
                for (final n in niveaux)
                  DropdownMenuItem(value: n.id, child: Text(n.name)),
              ],
              onChanged: (v) => setState(() => _niveauId = v),
            ),

            const Gap(AppSpacing.md),
            const FieldLabel('Barème'),
            Row(
              children: [
                SizedBox(
                  width: 96,
                  child: TextField(
                    controller: _bareme,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(prefixText: '/ '),
                    onChanged: (_) => setState(() {}),
                  ),
                ),
                const Gap(AppSpacing.md),
                // Dire à quoi sert le barème. C'est la seule saisie de cet
                // écran dont la conséquence n'est pas évidente.
                const Expanded(
                  child: MetaText(
                    'Sur combien ce devoir est noté. Il sert à calculer la '
                    'moyenne : un devoir sur 40 pèse deux fois un devoir '
                    'sur 20.',
                  ),
                ),
              ],
            ),

            const Gap(AppSpacing.lg),
            const FieldLabel('Un exercice dans l’application ?'),
            MetaText(
              _forme == null
                  // Les deux cas, écrits : « aucun » n'est pas un défaut de
                  // saisie, c'est le cas le plus courant.
                  ? 'Non : vous noterez un devoir fait sur papier.'
                  : 'Oui : vos élèves le feront dans l’application, et vous '
                        'pourrez le partager dans le groupe de la classe.',
            ),
            const Gap(AppSpacing.sm),
            Wrap(
              spacing: AppSpacing.sm,
              runSpacing: AppSpacing.sm,
              children: [
                _Forme(
                  label: 'Aucun',
                  choisie: _forme == null,
                  onTap: () => setState(() => _forme = null),
                ),
                for (final forme in TypeDExercice.values)
                  _Forme(
                    label: forme.libelle,
                    choisie: _forme == forme,
                    onTap: () => setState(() => _forme = forme),
                  ),
              ],
            ),

            if (_forme case final forme?) ...[
              const Gap(AppSpacing.md),
              // L'aperçu, tout de suite : choisir « cartes à relier » sans
              // voir ce que c'est, c'est choisir au hasard.
              ExerciceApercu(forme: forme),
            ],

            const Gap(AppSpacing.lg),
            const FieldLabel('Consignes'),
            TextField(
              controller: _consignes,
              maxLength: 2000,
              maxLines: 4,
              textCapitalization: TextCapitalization.sentences,
              decoration: const InputDecoration(
                hintText: 'Facultatif — ce que l’élève doit faire.',
              ),
            ),

            const Gap(AppSpacing.md),
            if (_refus case final message?) ...[
              InfoBanner(message: message, tone: StatusTone.warning),
              const Gap(AppSpacing.sm),
            ],
            if (_manque case final probleme?) ...[
              InfoBanner(message: probleme, tone: StatusTone.warning),
              const Gap(AppSpacing.sm),
            ],
            SizedBox(
              height: 52,
              width: double.infinity,
              child: FilledButton.icon(
                onPressed: _envoi || _manque != null ? null : _creer,
                icon: const Icon(Icons.check),
                label: Text(_envoi ? 'Création…' : 'Créer'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Une forme d'exercice, choisie ou non.
class _Forme extends StatelessWidget {
  const _Forme({
    required this.label,
    required this.choisie,
    required this.onTap,
  });

  final String label;
  final bool choisie;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Material(
    color: choisie ? AppColors.violette : AppColors.feuille,
    borderRadius: BorderRadius.circular(AppRadius.pill),
    child: InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(AppRadius.pill),
      child: Container(
        // Quarante-huit : le plancher de la charte. Une puce de trente points
        // demande deux essais, et on ne sait pas si le premier a compté.
        height: 48,
        alignment: Alignment.center,
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(AppRadius.pill),
          border: Border.all(
            color: choisie ? AppColors.violette : AppColors.ligne,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            // Deux signaux pour un état : la charte vise 7:1 en plein soleil,
            // et un fond violette contre un fond blanc se distingue mal
            // derrière un reflet.
            if (choisie) ...[
              const Icon(Icons.check, size: 16, color: Colors.white),
              const Gap(AppSpacing.xs),
            ],
            Text(
              label,
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                fontWeight: choisie ? FontWeight.w700 : FontWeight.w500,
                // Blanc sur violette : 8,64:1.
                color: choisie ? Colors.white : AppColors.encre,
              ),
            ),
          ],
        ),
      ),
    ),
  );
}
