import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/core/constants/app_enums.dart';
import 'package:veriprof/data/sync/sync_engine.dart';

/// Un compteur qui ne descend jamais, et comment il est né.
///
/// --- Le défaut, dans l'ordre où il se produit -----------------------------
///
/// 1. `_push()` ne sélectionne que `retryCount < syncMaxRetries` (cinq).
/// 2. Chaque échec incrémente `retryCount` et met le statut à `FAILED`.
/// 3. Au sixième, l'opération n'est **plus jamais sélectionnée**.
/// 4. Mais `_refreshCounters()` comptait tous les `FAILED`, et
///    `hasPendingWork` en découlait.
///
/// Donc : « N opération(s) à synchroniser », téléphone connecté, serveur
/// joignable, **pour toujours**. Signalé le 24/10 — « même connecté après
/// 3 min il montre opération(s) à synchroniser ». Le bandeau accusait le
/// réseau de l'utilisateur pour une file que notre code avait arrêtée.
///
/// --- Pourquoi deux statuts et pas un compteur plus malin -----------------
///
/// Parce que les deux cas ne se disent pas pareil. « À synchroniser » est une
/// attente : ça veut dire « patientez ». L'employer pour quelque chose qui ne
/// repartira jamais fait patienter indéfiniment, et c'est la pire chose qu'une
/// interface puisse demander. Un état qui demande un geste doit le nommer.
void main() {
  group('Ce qui est arrêté ne se dit pas « en attente »', () {
    test('un abandon ne compte pas comme du travail à venir', () {
      const arrete = SyncState(abandoned: 3);

      expect(
        arrete.hasPendingWork,
        isFalse,
        reason:
            'trois opérations abandonnées rouvrent le bandeau « à '
            'synchroniser », qui ne descendra jamais',
      );
      // Mais elles se disent : les taire laisserait un professeur croire que
      // sa preuve de présence est partie.
      expect(arrete.hasAnything, isTrue);
    });

    test('une attente, elle, compte', () {
      expect(const SyncState(pending: 2).hasPendingWork, isTrue);
      expect(const SyncState(failed: 1).hasPendingWork, isTrue);
    });

    test('et rien du tout ne se dit pas', () {
      expect(const SyncState().hasPendingWork, isFalse);
      expect(const SyncState().hasAnything, isFalse);
    });

    test('le statut existe, et il est distinct de l’échec', () {
      // Un `FAILED` repart au cycle suivant ; un `ABANDONED` non. Les coder
      // pareil était exactement le défaut.
      expect(SyncItemStatus.abandoned.code, 'ABANDONED');
      expect(SyncItemStatus.abandoned.code, isNot(SyncItemStatus.failed.code));
    });
  });

  group('Le moteur passe la borne au bon moment', () {
    /*
     * Ces deux épreuves lisent la source. C'est un pis-aller assumé : faire
     * tourner `_push()` demande une base Drift, un faux serveur et une file
     * amorcée, et ça ne tiendrait pas dans ce fichier. Ce qu'on garde ici,
     * c'est que la borne soit **constatée au moment où on l'atteint** et non
     * déduite ailleurs — deux endroits qui ont un avis sur la même borne
     * finissent par en avoir deux différents.
     */
    final moteur = File('lib/data/sync/sync_engine.dart').readAsStringSync();

    test('l’épuisement se décide là où l’échec est écrit', () {
      expect(moteur, contains('final essais = row.retryCount + 1'));
      expect(
        moteur,
        contains('essais >= AppConstants.syncMaxRetries'),
        reason: 'la borne du plafond a changé de place ou de forme',
      );
      expect(moteur, contains('SyncItemStatus.abandoned.code'));
    });

    test('et le geste manuel reprend les abandonnés', () {
      /*
       * Sans eux, ce bouton ne servirait à rien : les `FAILED` repartent
       * d'eux-mêmes au cycle suivant. Ce que l'utilisateur veut débloquer,
       * c'est justement ce qui ne repart plus.
       */
      final geste = moteur.substring(
        moteur.indexOf('Future<void> retryFailed'),
      );
      final corps = geste.substring(0, geste.indexOf('await _refreshCounters'));
      expect(corps, contains('SyncItemStatus.abandoned.code'));
      expect(corps, contains('SyncItemStatus.failed.code'));
    });
  });

  group('Il n’y a pas de descente', () {
    final moteur = File('lib/data/sync/sync_engine.dart').readAsStringSync();
    final api = File('lib/data/remote/sync_api.dart').readAsStringSync();

    test('ni dans le moteur, ni dans le client', () {
      /*
       * `GET /sync/pull` lisait `sync_events`, qu'aucun déclencheur n'écrit :
       * elle rendait une liste vide depuis le premier jour. Et `_pull()` ne
       * faisait rien des changements reçus — son propre commentaire le
       * disait : « confiée aux dépôts concernés lorsque l'API sera
       * disponible ». Un bouchon aux deux bouts.
       *
       * Retirée le 25/10 non pas parce qu'elle ne marchait pas, mais parce
       * que son existence faisait mettre des données partagées dans la base
       * locale « en attendant la synchro ». Huit domaines l'ont fait ; le
       * neuvième, le catalogue, a montré le prix.
       *
       * On cherche la déclaration et l'appel, sans les commentaires — ceux
       * qui expliquent le retrait nomment forcément ce qui a été retiré, et
       * une garde qui lève sur sa propre justification apprend à désactiver
       * les gardes.
       */
      String sansCommentaires(String dart) => dart
          .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
          .replaceAll(RegExp(r'^[ \t]*///?.*$', multiLine: true), '');

      expect(sansCommentaires(moteur), isNot(contains('_pull(')));
      expect(sansCommentaires(api), isNot(contains("'/sync/pull'")));
      expect(sansCommentaires(api), isNot(contains('SyncPullResponse')));
    });

    test('mais la montée reste', () {
      // Elle marche, neuf entités. Supprimer la descente ne devait pas
      // l'emporter avec elle.
      expect(api, contains("'/sync/push'"));
      expect(moteur, contains('await _push()'));
    });
  });
}
