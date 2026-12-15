import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../data/remote/mot_de_passe_api.dart';
import '../../../data/repositories/auth_repository.dart';
import '../../providers/core_providers.dart';
import '../../providers/session_providers.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';

/// Changer son mot de passe, depuis son profil.
///
/// --- Changer, et non voir ----------------------------------------------
///
/// Le mot de passe actuel ne peut pas s'afficher : le serveur n'en garde
/// qu'une empreinte que personne ne sait relire, et c'est voulu. L'écran le
/// fait donc **saisir**, et laisse voir ce qu'on tape.
///
/// Il est redemandé parce que la session prouve qu'un téléphone est connecté,
/// pas que la personne qui le tient est la titulaire. Un téléphone prêté cinq
/// minutes ne doit pas suffire à prendre un compte.
///
/// --- Avec du réseau seulement ------------------------------------------
///
/// C'est le serveur qui change le mot de passe. L'écrire seulement ici
/// donnerait deux mots de passe pour un compte : le nouveau sur ce téléphone,
/// l'ancien partout ailleurs.
class ChangerMotDePassePage extends ConsumerStatefulWidget {
  const ChangerMotDePassePage({super.key});

  @override
  ConsumerState<ChangerMotDePassePage> createState() => _EtatDeLaPage();
}

class _EtatDeLaPage extends ConsumerState<ChangerMotDePassePage> {
  final _actuel = TextEditingController();
  final _nouveau = TextEditingController();

  bool _cache = true;
  bool _busy = false;
  bool _change = false;
  String? _error;

  @override
  void dispose() {
    _actuel.dispose();
    _nouveau.dispose();
    super.dispose();
  }

  Future<void> _changer() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref
          .read(motDePasseApiProvider)
          .changer(actuel: _actuel.text, nouveau: _nouveau.text);

      // L'empreinte locale suit ce que le serveur vient d'accepter : sans
      // cela, la prochaine ouverture sans réseau demanderait l'ancien.
      final userId = ref.read(currentSessionProvider)?.userId;
      if (userId != null) {
        await ref
            .read(authRepositoryProvider)
            .setPassword(userId, _nouveau.text);
      }
      if (!mounted) return;
      setState(() {
        _change = true;
        _actuel.clear();
        _nouveau.clear();
      });
    } on MotDePasseRefuse catch (refus) {
      if (mounted) setState(() => _error = refus.message);
    } on AuthException catch (refus) {
      if (mounted) setState(() => _error = refus.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final pret =
        _actuel.text.isNotEmpty &&
        _nouveau.text.length >= AuthRepository.minPasswordLength;

    final voir = IconButton(
      tooltip: _cache ? 'Afficher' : 'Masquer',
      onPressed: () => setState(() => _cache = !_cache),
      icon: Icon(
        _cache ? Icons.visibility_outlined : Icons.visibility_off_outlined,
      ),
    );

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: const Text('Mot de passe'),
      ),
      body: SafeArea(
        child: ListView(
          padding: AppSpacing.page,
          children: [
            if (_change) ...[
              const InfoBanner(
                tone: StatusTone.success,
                message:
                    'Mot de passe changé. Vous entrez avec le nouveau, sur '
                    'tous vos appareils.',
              ),
              const Gap(AppSpacing.lg),
            ],

            TextField(
              controller: _actuel,
              obscureText: _cache,
              onChanged: (_) => setState(() {}),
              decoration: InputDecoration(
                labelText: 'Mot de passe actuel',
                suffixIcon: voir,
              ),
            ),
            const Gap(AppSpacing.lg),
            TextField(
              controller: _nouveau,
              obscureText: _cache,
              onChanged: (_) => setState(() {}),
              decoration: const InputDecoration(
                labelText: 'Nouveau mot de passe',
              ),
            ),
            const Gap(AppSpacing.sm),
            const MetaText(
              '${AuthRepository.minPasswordLength} caractères au moins.',
            ),

            if (_error != null) ...[
              const Gap(AppSpacing.lg),
              InfoBanner(
                message: _error!,
                tone: StatusTone.danger,
                icon: Icons.error_outline,
              ),
            ],

            const Gap(AppSpacing.xl),
            FilledButton(
              onPressed: _busy || !pret ? null : _changer,
              child: Text(_busy ? 'Un instant…' : 'Changer mon mot de passe'),
            ),
          ],
        ),
      ),
    );
  }
}
