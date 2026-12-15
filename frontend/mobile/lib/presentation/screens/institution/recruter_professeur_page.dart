import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/constants/app_constants.dart';
import '../../../core/utils/validators.dart';
import '../../../data/remote/classe_api.dart';
import '../../providers/core_providers.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';

/// Une école inscrit un de ses professeurs.
///
/// --- Pourquoi le mot de passe s'affiche ----------------------------------
///
/// Le lot demandait « le professeur reçoit ses identifiants **par
/// courriel** ». L'envoi existe, mais il n'est pas le chemin principal, et
/// ce n'est pas une facilité : beaucoup de professeurs guinéens n'ont pas
/// d'adresse, et ceux qui en ont une la consultent rarement.
///
/// Un écran qui dirait « identifiants envoyés » et rien d'autre laisserait
/// un directeur devant un professeur qui ne recevra rien — et sans aucun
/// moyen de rattraper, puisque le mot de passe n'existe qu'une fois.
///
/// L'écran le montre donc **toujours**, même quand le courriel est parti :
/// il peut ne pas arriver.
class RecruterProfesseurPage extends ConsumerStatefulWidget {
  const RecruterProfesseurPage({super.key});

  @override
  ConsumerState<RecruterProfesseurPage> createState() => _RecruterState();
}

class _RecruterState extends ConsumerState<RecruterProfesseurPage> {
  final _prenom = TextEditingController();
  final _nom = TextEditingController();
  final _telephone = TextEditingController();
  final _courriel = TextEditingController();

  bool _envoi = false;
  String? _erreur;
  ProfesseurCree? _resultat;

  @override
  void dispose() {
    _prenom.dispose();
    _nom.dispose();
    _telephone.dispose();
    _courriel.dispose();
    super.dispose();
  }

  String? get _manque {
    if (_prenom.text.trim().isEmpty) return 'Indiquez son prénom.';
    if (_nom.text.trim().isEmpty) return 'Indiquez son nom.';
    final numero = Validators.phone(_telephone.text.trim());
    if (numero != null) return numero;
    final adresse = _courriel.text.trim();
    if (adresse.isNotEmpty && !adresse.contains('@')) {
      return 'Cette adresse ne ressemble pas à un courriel.';
    }
    return null;
  }

  Future<void> _inscrire() async {
    setState(() {
      _envoi = true;
      _erreur = null;
    });
    try {
      final cree = await ref
          .read(classeApiProvider)
          .inscrireProfesseur(
            prenom: _prenom.text.trim(),
            nom: _nom.text.trim(),
            telephone: _telephone.text.trim(),
            courriel: _courriel.text.trim().isEmpty
                ? null
                : _courriel.text.trim(),
          );
      ref.invalidate(professeursDeLEcoleProvider);
      if (!mounted) return;
      setState(() => _resultat = cree);
    } on ClasseApiException catch (refus) {
      if (!mounted) return;
      setState(() => _erreur = refus.message);
    } finally {
      if (mounted) setState(() => _envoi = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: const Text('Recruter un professeur'),
      ),
      body: SafeArea(
        // Un seul ecran, deux etats : le formulaire, puis ce qu'il faut
        // transmettre. Pousser une page de plus ferait perdre le mot de
        // passe a qui appuie sur « retour » par reflexe.
        child: _resultat != null
            ? _Identifiants(cree: _resultat!)
            : ListView(
                padding: AppSpacing.page,
                children: [
                  Text(
                    'Il recevra ses identifiants et pourra se connecter tout de '
                    'suite.',
                    style: text.bodyMedium?.copyWith(
                      color: AppColors.textSecondary,
                    ),
                  ),
                  const Gap(AppSpacing.lg),

                  TextField(
                    controller: _prenom,
                    textCapitalization: TextCapitalization.words,
                    onChanged: (_) => setState(() {}),
                    decoration: const InputDecoration(labelText: 'Prénom'),
                  ),
                  const Gap(AppSpacing.md),
                  TextField(
                    controller: _nom,
                    textCapitalization: TextCapitalization.words,
                    onChanged: (_) => setState(() {}),
                    decoration: const InputDecoration(labelText: 'Nom'),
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
                      helperText: '9 chiffres. C’est son identifiant.',
                    ),
                  ),
                  const Gap(AppSpacing.md),
                  TextField(
                    controller: _courriel,
                    keyboardType: TextInputType.emailAddress,
                    onChanged: (_) => setState(() {}),
                    decoration: const InputDecoration(
                      labelText: 'Courriel (facultatif)',
                      helperText:
                          'S’il en a un, ses identifiants lui sont aussi envoyés.',
                    ),
                  ),

                  const Gap(AppSpacing.xl),
                  if (_erreur case final probleme?) ...[
                    InfoBanner(message: probleme, tone: StatusTone.warning),
                    const Gap(AppSpacing.sm),
                  ],
                  if (_manque case final probleme? when !_envoi) ...[
                    MetaText(probleme),
                    const Gap(AppSpacing.sm),
                  ],
                  SizedBox(
                    height: 52,
                    child: FilledButton.icon(
                      onPressed: _envoi || _manque != null ? null : _inscrire,
                      icon: const Icon(Icons.person_add_alt),
                      label: Text(
                        _envoi ? 'Inscription…' : 'Inscrire ce professeur',
                      ),
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}

/// Ce que l'école lit, et doit transmettre.
class _Identifiants extends StatelessWidget {
  const _Identifiants({required this.cree});

  final ProfesseurCree cree;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;

    return ListView(
      padding: AppSpacing.page,
      children: [
        const StatusPill(
          label: 'Professeur inscrit',
          tone: StatusTone.success,
          icon: Icons.check_circle_outline,
        ),
        const Gap(AppSpacing.lg),

        if (!cree.compteNouveau)
          const InfoBanner(
            // Un professeur peut enseigner dans deux écoles. On le rattache
            // plutôt que de refuser — mais on ne réinvente pas son mot de
            // passe, et il faut le dire : sans cela, le directeur attendrait
            // un mot de passe qui ne viendra pas.
            message:
                'Ce professeur avait déjà un compte EduQuali. Il est '
                'maintenant rattaché à votre établissement, et garde ses '
                'identifiants habituels.',
            tone: StatusTone.info,
          )
        else ...[
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Identifiant', style: text.labelLarge),
                SelectableText(cree.identifiant, style: text.titleMedium),
                const Gap(AppSpacing.md),
                Text('Mot de passe provisoire', style: text.labelLarge),
                SelectableText(
                  cree.motDePasse!,
                  style: text.titleMedium?.copyWith(
                    fontFeatures: const [FontFeature.tabularFigures()],
                  ),
                ),
              ],
            ),
          ),
          const Gap(AppSpacing.md),
          OutlinedButton.icon(
            onPressed: () => Clipboard.setData(
              ClipboardData(
                text:
                    'EduQuali — identifiant : ${cree.identifiant}, '
                    'mot de passe : ${cree.motDePasse}',
              ),
            ),
            icon: const Icon(Icons.copy_outlined),
            label: const Text('Copier pour les lui transmettre'),
          ),
          const Gap(AppSpacing.md),
          MetaText(
            cree.courrielParti
                ? 'Ses identifiants lui ont aussi été envoyés par courriel. '
                      'Transmettez-les-lui quand même : un courriel peut ne '
                      'pas arriver.'
                : 'Aucun courriel n’est parti. Transmettez-lui ces '
                      'identifiants : ce mot de passe ne s’affichera plus.',
          ),
        ],

        const Gap(AppSpacing.xl),
        FilledButton.icon(
          onPressed: () => Navigator.of(context).maybePop(),
          icon: const Icon(Icons.done),
          label: const Text('Terminé'),
        ),
      ],
    );
  }
}
