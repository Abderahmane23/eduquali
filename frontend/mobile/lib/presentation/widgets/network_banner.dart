import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/constants/app_constants.dart';
import '../../core/constants/app_enums.dart';
import '../providers/core_providers.dart';
import '../theme/app_theme.dart';

/// Bandeau d'état réseau (§42).
///
/// Distingue les quatre états plutot que d'opposer « en ligne » et « hors
/// ligne » : l'utilisateur sait s'il n'a aucun réseau, un réseau sans
/// Internet, ou un Internet dont le serveur reste injoignable.
class NetworkBanner extends ConsumerWidget {
  const NetworkBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Cette version n'a pas de serveur : annoncer « serveur injoignable »
    // sur chaque ecran decrirait un incident, alors que c'est le
    // fonctionnement prevu. Tout vit sur l'appareil, et l'ecran de
    // synchronisation le dit une fois, en clair.
    if (!AppConstants.hasBackend) return const SizedBox.shrink();

    final state =
        ref.watch(networkStateProvider).valueOrNull ??
        ref.watch(networkServiceProvider).state;
    final sync = ref.watch(syncStateProvider).valueOrNull;

    // Serveur joignable et rien a dire : aucun bandeau a afficher.
    if (state == NetworkState.serverAvailable &&
        (sync == null || !sync.hasAnything)) {
      return const SizedBox.shrink();
    }

    final (message, tone, icon) = switch (state) {
      NetworkState.noNetwork => (
        'Aucun réseau — tes modifications sont enregistrees sur l’appareil.',
        _Tone.warning,
        Icons.signal_cellular_off,
      ),
      NetworkState.networkAvailable => (
        'Réseau sans acces Internet — synchronisation en attente.',
        _Tone.warning,
        Icons.wifi_off,
      ),
      NetworkState.internetReachable => (
        'Serveur injoignable — nouvelle tentative automatique.',
        _Tone.info,
        Icons.cloud_off_outlined,
      ),
      /*
       * Serveur joignable : deux phrases, et non une.
       *
       * --- Ce qui etait ecrit ici, et pourquoi c'etait faux -------------
       *
       * Une seule ligne : « N operation(s) a synchroniser ». Elle comptait
       * `pending + failed`, et `failed` contenait aussi les operations dont
       * le plafond de reessais etait epuise — que `_push()` ne reprend plus
       * jamais. Le chiffre ne descendait donc **pas**, telephone connecte,
       * serveur joignable, pour toujours.
       *
       * Signale le 24/10 : « meme connecte apres 3 min il montre
       * operation(s) a synchroniser ». Le bandeau accusait le reseau de
       * l'utilisateur pour une file que notre code avait arretee.
       *
       * « A synchroniser » est une attente : ca veut dire « patientez ».
       * L'employer pour quelque chose qui ne repartira jamais fait
       * patienter indefiniment, et c'est la pire chose qu'une interface
       * puisse demander. Les deux cas ont donc deux phrases, et celle de
       * l'arret nomme le geste qui le leve.
       */
      NetworkState.serverAvailable when sync!.running => (
        'Envoi en cours…',
        _Tone.info,
        Icons.sync,
      ),
      // L'arret passe devant l'attente : c'est le seul des deux qui demande
      // quelque chose a l'utilisateur.
      NetworkState.serverAvailable when sync!.abandoned > 0 => (
        '${sync.abandoned} modification(s) n’ont pas pu partir — '
            'touchez pour reessayer.',
        _Tone.warning,
        Icons.sync_problem,
      ),
      NetworkState.serverAvailable when sync!.conflicts > 0 => (
        '${sync.conflicts} modification(s) a trancher.',
        _Tone.warning,
        Icons.call_split,
      ),
      NetworkState.serverAvailable => (
        '${sync!.pending + sync.failed} operation(s) a synchroniser',
        _Tone.info,
        Icons.sync,
      ),
    };

    final (bg, fg) = switch (tone) {
      _Tone.warning => (AppColors.warningSurface, AppColors.warning),
      _Tone.info => (AppColors.infoSurface, AppColors.info),
    };

    return Material(
      color: bg,
      child: InkWell(
        onTap: () => context.push('/sync'),
        child: SizedBox(
          width: double.infinity,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 9),
            child: Row(
              children: [
                Icon(icon, size: 15, color: fg),
                const SizedBox(width: 9),
                Expanded(
                  child: Text(
                    message,
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w500,
                      color: fg,
                    ),
                  ),
                ),
                if (sync?.conflicts case final conflicts?
                    when conflicts > 0) ...[
                  const SizedBox(width: 8),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 7,
                      vertical: 2,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.dangerSurface,
                      borderRadius: BorderRadius.circular(AppRadius.sm),
                    ),
                    child: Text(
                      '$conflicts conflit(s)',
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                        color: AppColors.danger,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

enum _Tone { warning, info }
