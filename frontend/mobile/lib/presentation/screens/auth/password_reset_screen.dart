import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/constants/app_constants.dart';
import '../../../data/remote/mot_de_passe_api.dart';
import '../../../data/repositories/auth_repository.dart';
import '../../providers/core_providers.dart';
import '../../providers/session_providers.dart';
import '../../router/app_router.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';

/// Mot de passe oublié : un code, puis un nouveau mot de passe.
///
/// --- Ce que cet écran faisait jusqu'au 14/12 ---------------------------
///
/// Il cherchait le numéro — ou le courriel — dans la base **du téléphone**,
/// et ouvrait la session du compte trouvé. « Plus de code à saisir », disait
/// son commentaire : l'ancien affichait le chiffre à recopier et ne vérifiait
/// donc personne. Vrai. Mais le retirer sans le remplacer laissait une porte
/// qui s'ouvre à qui connaît un numéro : sur un téléphone partagé, taper
/// celui d'un frère ou d'un parent suffisait à entrer dans son compte.
///
/// --- Ce qu'il fait ------------------------------------------------------
///
/// Ce que fait le site, avec le même serveur : le code part à l'adresse du
/// compte, il vaut quinze minutes et cinq essais, et c'est lui — pas ce
/// téléphone — qui prouve qu'on est le titulaire. Ensuite on entre avec le
/// nouveau mot de passe, par la porte de tout le monde.
///
/// Le choix « par courriel » a disparu : le serveur ne connaît qu'un chemin,
/// le numéro, et envoie toujours à l'adresse du compte. Deux onglets pour un
/// seul chemin faisaient choisir entre deux choses identiques.
class PasswordResetScreen extends ConsumerStatefulWidget {
  const PasswordResetScreen({super.key});

  @override
  ConsumerState<PasswordResetScreen> createState() => _ResetState();
}

class _ResetState extends ConsumerState<PasswordResetScreen> {
  final _numero = TextEditingController();
  final _code = TextEditingController();
  final _nouveau = TextEditingController();

  /// Ce que le serveur a répondu à la demande de code. Nul avant.
  CodeDemande? _demande;
  bool _busy = false;
  bool _cache = true;
  String? _error;

  @override
  void dispose() {
    _numero.dispose();
    _code.dispose();
    _nouveau.dispose();
    super.dispose();
  }

  bool get _attendLeCode => _demande == CodeDemande.envoye;

  Future<void> _demander() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final demande = await ref
          .read(motDePasseApiProvider)
          .oublie(_numero.text);
      if (mounted) setState(() => _demande = demande);
    } on MotDePasseRefuse catch (refus) {
      if (mounted) setState(() => _error = refus.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _changer() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref
          .read(motDePasseApiProvider)
          .reinitialiser(
            numero: _numero.text,
            code: _code.text,
            nouveau: _nouveau.text,
          );

      // On entre par la porte de tout le monde, avec le mot de passe que le
      // serveur vient d'accepter. Aucune session n'est ouverte autrement.
      final controleur = ref.read(sessionProvider.notifier);
      await controleur.login(_numero.text, _nouveau.text);
      if (!mounted) return;

      final etat = ref.read(sessionProvider);
      final session = etat.valueOrNull;
      if (session != null) {
        context.go(Routes.homeFor(session.role));
        return;
      }
      // Le mot de passe est changé, mais l'entrée a été refusée — un compte
      // dont la fiche n'est pas sur cet appareil, par exemple. On le dit, et
      // on renvoie à la connexion plutôt que de laisser croire à un échec.
      setState(
        () => _error =
            'Votre mot de passe est changé. '
            '${etat.error ?? 'Connectez-vous avec le nouveau.'}',
      );
    } on MotDePasseRefuse catch (refus) {
      if (mounted) setState(() => _error = refus.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final demande = _demande;

    final nouveauValide =
        _nouveau.text.length >= AuthRepository.minPasswordLength;

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: const Text('Mot de passe oublié'),
      ),
      body: SafeArea(
        child: ListView(
          padding: AppSpacing.page,
          children: [
            Text(
              'On envoie un code à l’adresse de votre compte, puis vous choisissez '
              'un nouveau mot de passe.',
              style: text.bodyMedium,
            ),
            const Gap(AppSpacing.xl),

            TextField(
              controller: _numero,
              keyboardType: TextInputType.phone,
              // Le numéro ne se change plus une fois le code parti : le code
              // est celui de CE compte.
              enabled: !_attendLeCode,
              onChanged: (_) => setState(() {}),
              decoration: const InputDecoration(
                labelText: 'Numéro de téléphone',
                prefixText: '${AppConstants.phonePrefix} ',
              ),
            ),

            if (demande != null) ...[
              const Gap(AppSpacing.lg),
              InfoBanner(
                message: demande.phrase,
                tone: demande == CodeDemande.envoye
                    ? StatusTone.info
                    : StatusTone.warning,
              ),
            ],

            // Sans code possible, la sortie est un appel.
            if (demande != null && !_attendLeCode) ...[
              const Gap(AppSpacing.md),
              for (final numero in AppConstants.supportPhones)
                Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                  child: SelectableText(
                    numero,
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ),
            ],

            if (_attendLeCode) ...[
              const Gap(AppSpacing.lg),
              TextField(
                controller: _code,
                keyboardType: TextInputType.number,
                maxLength: 6,
                onChanged: (_) => setState(() {}),
                decoration: const InputDecoration(
                  labelText: 'Code reçu',
                  counterText: '',
                ),
              ),
              const Gap(AppSpacing.lg),
              TextField(
                controller: _nouveau,
                obscureText: _cache,
                onChanged: (_) => setState(() {}),
                decoration: InputDecoration(
                  labelText: 'Nouveau mot de passe',
                  suffixIcon: IconButton(
                    tooltip: _cache ? 'Afficher' : 'Masquer',
                    onPressed: () => setState(() => _cache = !_cache),
                    icon: Icon(
                      _cache
                          ? Icons.visibility_outlined
                          : Icons.visibility_off_outlined,
                    ),
                  ),
                ),
              ),
              const Gap(AppSpacing.sm),
              const MetaText(
                '${AuthRepository.minPasswordLength} caractères au moins.',
              ),
            ],

            if (_error != null) ...[
              const Gap(AppSpacing.lg),
              InfoBanner(
                message: _error!,
                tone: StatusTone.danger,
                icon: Icons.error_outline,
              ),
            ],

            const Gap(AppSpacing.xl),
            if (_attendLeCode)
              FilledButton(
                onPressed:
                    _busy || _code.text.trim().length != 6 || !nouveauValide
                    ? null
                    : _changer,
                child: Text(_busy ? 'Un instant…' : 'Changer mon mot de passe'),
              )
            else
              FilledButton(
                onPressed: _busy || _numero.text.trim().isEmpty
                    ? null
                    : _demander,
                child: Text(_busy ? 'Envoi…' : 'Recevoir mon code'),
              ),

            if (_attendLeCode) ...[
              const Gap(AppSpacing.sm),
              TextButton(
                onPressed: _busy
                    ? null
                    : () => setState(() {
                        _demande = null;
                        _code.clear();
                        _error = null;
                      }),
                child: const Text('Demander un autre code'),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
