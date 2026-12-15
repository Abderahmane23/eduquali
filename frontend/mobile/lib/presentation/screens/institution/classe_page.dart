import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/constants/app_constants.dart';
import '../../../core/utils/validators.dart';
import '../../../data/remote/classe_api.dart';
import '../../providers/core_providers.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/interactions.dart';
import '../../widgets/kit.dart';

/// La classe d'un professeur : qui en fait partie, et qui reste à inviter.
///
/// --- Deux appelants, un seul écran ---------------------------------------
///
/// Le professeur y arrive depuis son tableau de bord, l'école depuis la
/// fiche d'un de ses professeurs. C'est le même écran, parce que c'est la
/// même liste : la différence n'est pas dans ce qu'on voit, elle est dans
/// `added_by`, que le serveur garde.
///
/// --- Pourquoi « invité » est un état visible ------------------------------
///
/// En Guinée, un élève saisi n'a presque jamais de compte au moment où on le
/// saisit. Masquer la différence ferait croire à une classe de quinze alors
/// que trois seulement peuvent lire le groupe — et le professeur
/// écrirait dans le vide sans le savoir.
class ClassePage extends ConsumerStatefulWidget {
  const ClassePage({super.key, required this.teacherId, this.nomDuProfesseur});

  final String teacherId;
  final String? nomDuProfesseur;

  @override
  ConsumerState<ClassePage> createState() => _ClasseState();
}

class _ClasseState extends ConsumerState<ClassePage> {
  final _nom = TextEditingController();
  final _telephone = TextEditingController();

  bool _envoi = false;
  String? _erreur;

  @override
  void dispose() {
    _nom.dispose();
    _telephone.dispose();
    super.dispose();
  }

  String? get _manque {
    if (_nom.text.trim().isEmpty) return 'Indiquez son nom.';
    return Validators.phone(_telephone.text.trim());
  }

  Future<void> _ajouter() async {
    setState(() {
      _envoi = true;
      _erreur = null;
    });
    try {
      final ajoute = await ref
          .read(classeApiProvider)
          .ajouterEleve(
            teacherId: widget.teacherId,
            nom: _nom.text.trim(),
            telephone: _telephone.text.trim(),
          );
      ref.invalidate(elevesDeLaClasseProvider(widget.teacherId));
      if (!mounted) return;

      _nom.clear();
      _telephone.clear();
      setState(() {});

      // L'invitation est proposée tout de suite, et seulement quand elle
      // sert : un élève déjà inscrit n'a rien à recevoir.
      if (!ajoute.inscrit) _proposerLInvitation(ajoute.sms);
    } on ClasseApiException catch (refus) {
      if (!mounted) return;
      setState(() => _erreur = refus.message);
    } finally {
      if (mounted) setState(() => _envoi = false);
    }
  }

  /// Le gabarit, à copier. **Aucun opérateur n'est raccordé** — c'est écrit
  /// tel quel dans le lot, et c'est dit à l'écran plutôt que caché derrière
  /// un bouton qui ne ferait rien.
  void _proposerLInvitation(String sms) {
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      builder: (feuille) => Padding(
        padding: AppSpacing.page,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Il n’a pas encore de compte',
              style: Theme.of(feuille).textTheme.titleMedium,
            ),
            const Gap(AppSpacing.sm),
            const Text(
              'Il rejoindra la classe dès qu’il s’inscrira avec ce numéro. '
              'Vous pouvez le lui dire :',
            ),
            const Gap(AppSpacing.md),
            AppCard(child: SelectableText(sms)),
            const Gap(AppSpacing.md),
            OutlinedButton.icon(
              onPressed: () {
                Clipboard.setData(ClipboardData(text: sms));
                Navigator.of(feuille).pop();
              },
              icon: const Icon(Icons.copy_outlined),
              label: const Text('Copier le message'),
            ),
            const Gap(AppSpacing.sm),
            MetaText(
              'EduQuali n’envoie pas encore de SMS : collez-le dans vos '
              'messages ou dans WhatsApp.',
            ),
            const Gap(AppSpacing.lg),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final eleves = ref.watch(elevesDeLaClasseProvider(widget.teacherId));
    final text = Theme.of(context).textTheme;

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: Text(
          widget.nomDuProfesseur == null
              ? 'Ma classe'
              : 'Classe de ${widget.nomDuProfesseur}',
        ),
      ),
      body: SafeArea(
        child: ListView(
          padding: AppSpacing.page.copyWith(
            top: AppSpacing.lg,
            bottom: AppSpacing.xxl,
          ),
          children: [
            Text('Ajouter un élève', style: text.titleSmall),
            const Gap(AppSpacing.sm),
            TextField(
              controller: _nom,
              textCapitalization: TextCapitalization.words,
              onChanged: (_) => setState(() {}),
              decoration: const InputDecoration(labelText: 'Nom de l’élève'),
            ),
            const Gap(AppSpacing.md),
            TextField(
              controller: _telephone,
              keyboardType: TextInputType.phone,
              maxLength: 9,
              onChanged: (_) => setState(() {}),
              decoration: const InputDecoration(
                labelText: 'Numéro',
                prefixText: '${AppConstants.phonePrefix} ',
                counterText: '',
                helperText: 'C’est par lui qu’il rejoindra la classe.',
              ),
            ),
            const Gap(AppSpacing.md),
            if (_erreur case final probleme?) ...[
              InfoBanner(message: probleme, tone: StatusTone.warning),
              const Gap(AppSpacing.sm),
            ],
            FilledButton.icon(
              onPressed: _envoi || _manque != null ? null : _ajouter,
              icon: const Icon(Icons.person_add_alt_1_outlined),
              label: Text(_envoi ? 'Ajout…' : 'Ajouter à la classe'),
            ),

            const Gap(AppSpacing.xl),
            eleves.when(
              // Des boites, et non `SkeletonDashboard` : celui-ci porte sa
              // propre `ListView`, et imbriquee dans celle-ci elle recoit
              // une hauteur infinie — l'ecran leve pendant le chargement,
              // c'est-a-dire a chaque ouverture.
              loading: () => const Column(
                children: [
                  SkeletonBox(height: 64),
                  Gap(AppSpacing.sm),
                  SkeletonBox(height: 64),
                  Gap(AppSpacing.sm),
                  SkeletonBox(height: 64),
                ],
              ),
              error: (_, _) => const KitEmpty(
                icon: Icons.error_outline,
                message: 'La liste n’a pas pu être lue.',
              ),
              data: (liste) => liste.isEmpty
                  ? const KitEmpty(
                      icon: Icons.groups_outlined,
                      message:
                          'Personne encore. Le groupe de discussion s’ouvrira '
                          'avec le premier élève.',
                    )
                  : Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          liste.length == 1
                              ? '1 élève'
                              : '${liste.length} élèves',
                          style: text.titleSmall,
                        ),
                        const Gap(AppSpacing.sm),
                        for (final eleve in liste)
                          ListItemCard(
                            // L'initiale plutot qu'une photo : un eleve
                            // qu'on vient de saisir n'en a pas, et un rond
                            // vide se lit comme un chargement qui n'aboutit
                            // pas.
                            leading: CircleAvatar(
                              backgroundColor: AppColors.violettePale,
                              child: Text(
                                eleve.nom.substring(0, 1).toUpperCase(),
                                style: const TextStyle(
                                  color: AppColors.violette,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                            title: eleve.nom,
                            subtitle: eleve.telephone,
                            trailing: StatusPill(
                              label: eleve.inscrit ? 'Inscrit' : 'Invité',
                              tone: eleve.inscrit
                                  ? StatusTone.success
                                  : StatusTone.neutral,
                            ),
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
