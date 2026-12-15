import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../domain/usecases/ressource.dart';
import '../../providers/core_providers.dart';
import '../../widgets/picker_sheet.dart';
import '../../widgets/type_ahead.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';

/// La fiche d'une ressource : vidéo, document ou lien (A3, D2).
///
/// --- Pourquoi cet écran n'existait pas ----------------------------------
///
/// A3 a été fait en décembre comme **des règles pures** — `ressource.dart`,
/// son jumeau TypeScript et leurs épreuves — sans l'écran qui s'en sert. Le
/// formulaire de cours vidéo existait, mais il dépose une vidéo *dans un
/// cours* : il ne sait pas créer une ressource qui vit seule dans la
/// bibliothèque de son auteur, ce qu'A1 a rendu possible et ce dont A4 a
/// besoin pour poser une ressource existante sur une séance.
///
/// --- Ce que l'écran ne décide pas ---------------------------------------
///
/// Rien. Les champs obligatoires, les phrases de refus, le prix nul contre
/// le prix zéro : tout vient de `ressource.dart`, que le site lit à
/// l'identique. Un `if` écrit ici serait une quatrième vérité — après le
/// téléphone, le site et le serveur.
///
/// --- La validation au dépôt, et non à chaque frappe ----------------------
///
/// Un champ qui rougit pendant qu'on écrit dedans accuse avant qu'on ait
/// fini. Les phrases n'apparaissent qu'au premier appui sur « Déposer », et
/// elles sont posées **sous le champ concerné** — un message global oblige à
/// chercher lequel des six est en cause.
class RessourceFormPage extends ConsumerStatefulWidget {
  const RessourceFormPage({super.key, this.chapterId});

  /// Le chapitre d'accueil, quand on arrive depuis un cours.
  ///
  /// Nul = la ressource ira dans la bibliothèque. C'est ce qu'A1 a ouvert, et
  /// c'est le cas le plus utile : une annale se range plus tard.
  final String? chapterId;

  @override
  ConsumerState<RessourceFormPage> createState() => _RessourceFormPageState();
}

class _RessourceFormPageState extends ConsumerState<RessourceFormPage> {
  final _titre = TextEditingController();
  final _description = TextEditingController();
  final _adresse = TextEditingController();
  final _prix = TextEditingController();

  GenreRessource _genre = GenreRessource.video;
  String? _matiereId;
  String? _niveauId;
  String? _fichier;
  String? _nomDuFichier;

  /// Les refus se taisent tant qu'on n'a pas essayé de déposer.
  bool _essaye = false;

  @override
  void dispose() {
    _titre.dispose();
    _description.dispose();
    _adresse.dispose();
    _prix.dispose();
    super.dispose();
  }

  BrouillonRessource get _brouillon => BrouillonRessource(
    titre: _titre.text,
    description: _description.text,
    subjectId: _matiereId,
    levelId: _niveauId,
    chapterId: widget.chapterId,
    genre: _genre,
    cheminLocal: _fichier,
    adresse: _adresse.text,
    prix: int.tryParse(_prix.text.trim()),
  );

  Map<String, String> get _manques => ceQuiManque(_brouillon);

  Future<void> _choisirLeFichier() async {
    final choix = await FilePicker.platform.pickFiles(
      type: _genre == GenreRessource.video ? FileType.video : FileType.any,
    );
    final fichier = choix?.files.singleOrNull;
    if (fichier?.path == null || !mounted) return;
    setState(() {
      _fichier = fichier!.path;
      _nomDuFichier = fichier.name;
    });
  }

  void _deposer() {
    setState(() => _essaye = true);
    if (!peutDeposer(_brouillon)) return;

    /*
     * Le dépôt lui-même reste à brancher : il passe par l'envoi en parties
     * (A2), qui attend une route de création de ressource hors cours. La
     * poser ici sans elle donnerait un bouton qui échoue — et c'est
     * exactement le défaut qu'A6 vient de corriger ailleurs.
     */
    ScaffoldMessenger.of(context)
      ..clearSnackBars()
      ..showSnackBar(
        const SnackBar(
          content: Text(
            'La fiche est complète. Le dépôt arrive avec la bibliothèque.',
          ),
        ),
      );
  }

  @override
  Widget build(BuildContext context) {
    final matieres = ref.watch(subjectsProvider).valueOrNull ?? const [];
    final niveaux = ref.watch(levelsProvider).valueOrNull ?? const [];
    final manques = _essaye ? _manques : const <String, String>{};

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: const Text('Nouvelle ressource'),
      ),
      body: SafeArea(
        child: ListView(
          padding: AppSpacing.page,
          children: [
            // Le genre d'abord : il change ce que le reste du formulaire
            // demande — un fichier, ou une adresse.
            const FieldLabel('Ce que vous déposez'),
            SegmentedToggle(
              labels: [for (final genre in GenreRessource.values) genre.label],
              selected: GenreRessource.values.indexOf(_genre),
              onSelected: (index) =>
                  setState(() => _genre = GenreRessource.values[index]),
            ),
            const Gap(AppSpacing.lg),

            const FieldLabel('Titre', requis: true),
            TextField(
              controller: _titre,
              textCapitalization: TextCapitalization.sentences,
              onChanged: (_) => setState(() {}),
              decoration: const InputDecoration(
                hintText: 'Annales de mathématiques, 2024',
              ),
            ),
            _Manque(manques['titre']),
            const Gap(AppSpacing.lg),

            const FieldLabel('Matière', requis: true),
            TypeAheadTags(
              options: [
                for (final matiere in matieres)
                  PickerOption(value: matiere.id, label: matiere.name),
              ],
              selected: _matiereId == null ? const [] : [_matiereId!],
              hint: 'Tapez une matière…',
              emptyMessage: 'Aucune matière ne correspond',
              onToggle: (id) => setState(
                () => _matiereId = _matiereId == id ? null : id,
              ),
            ),
            _Manque(manques['matiere']),
            const Gap(AppSpacing.lg),

            const FieldLabel('Ce que l’élève y trouvera', requis: true),
            TextField(
              controller: _description,
              maxLines: 3,
              onChanged: (_) => setState(() {}),
              decoration: const InputDecoration(
                hintText: 'Quatre sujets corrigés, avec le barème.',
              ),
            ),
            _Manque(manques['description']),
            const Gap(AppSpacing.lg),

            // Le niveau est facultatif, et le dire évite de chercher :
            // une annale de mathématiques sert en 11e comme en 12e.
            const FieldLabel('Classe', optional: true),
            TypeAheadTags(
              options: [
                for (final niveau in niveaux)
                  PickerOption(value: niveau.id, label: niveau.name),
              ],
              selected: _niveauId == null ? const [] : [_niveauId!],
              hint: 'Tapez une classe…',
              emptyMessage: 'Aucune classe ne correspond',
              onToggle: (id) =>
                  setState(() => _niveauId = _niveauId == id ? null : id),
            ),
            const Gap(AppSpacing.lg),

            if (_genre.attendUnFichier) ...[
              const FieldLabel('Le fichier', requis: true),
              OutlinedButton.icon(
                onPressed: _choisirLeFichier,
                icon: const Icon(Icons.attach_file),
                label: Text(_nomDuFichier ?? 'Choisir un fichier'),
              ),
              if (_fichier != null) ...[
                const Gap(AppSpacing.sm),
                // La peur à laquelle cette ligne répond : « est-ce que je
                // perds mon travail si le réseau coupe ? »
                const MetaText(
                  'Gardé dans le téléphone. Envoi dès qu’il y a du réseau.',
                ),
              ],
              _Manque(manques['fichier']),
            ] else ...[
              const FieldLabel('L’adresse du lien', requis: true),
              TextField(
                controller: _adresse,
                keyboardType: TextInputType.url,
                onChanged: (_) => setState(() {}),
                decoration: const InputDecoration(
                  hintText: 'https://…',
                ),
              ),
              _Manque(manques['adresse']),
            ],
            const Gap(AppSpacing.lg),

            const FieldLabel('Prix de cette ressource seule', optional: true),
            TextField(
              controller: _prix,
              keyboardType: TextInputType.number,
              onChanged: (_) => setState(() {}),
              decoration: const InputDecoration(suffixText: 'GNF'),
            ),
            const Gap(AppSpacing.xs),
            // Nul et zéro ne disent pas la même chose, et on ne tape pas zéro
            // par hasard : c'est presque toujours un prix pas fini d'écrire.
            const MetaText(
              'Laissez vide si elle se vend avec son cours.',
            ),
            _Manque(manques['prix']),

            const Gap(AppSpacing.section),
            FilledButton(
              onPressed: _deposer,
              child: const Text('Déposer la ressource'),
            ),
            const Gap(AppSpacing.md),
            MetaText(
              widget.chapterId == null
                  ? 'Elle ira dans votre bibliothèque. Vous pourrez la poser sur '
                        'un cours ou sur une séance quand vous voudrez.'
                  : 'Elle sera rangée dans ce chapitre.',
            ),
          ],
        ),
      ),
    );
  }
}

/// La phrase qui dit ce qui manque, sous le champ concerné.
///
/// Rien quand il ne manque rien : un espace réservé ferait sauter la mise en
/// page au premier refus, et ce saut se lit comme une erreur de plus.
class _Manque extends StatelessWidget {
  const _Manque(this.mot);

  final String? mot;

  @override
  Widget build(BuildContext context) {
    final phrase = mot;
    if (phrase == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.xs),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.error_outline, size: 16, color: AppColors.rouge),
          const Gap(AppSpacing.xs),
          Expanded(
            child: Text(
              phrase,
              style: Theme.of(
                context,
              ).textTheme.bodySmall?.copyWith(color: AppColors.rougeFonce),
            ),
          ),
        ],
      ),
    );
  }
}
