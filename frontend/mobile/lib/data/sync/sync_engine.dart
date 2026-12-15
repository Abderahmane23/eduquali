// ignore_for_file: prefer_initializing_formals

import 'dart:async';
import 'dart:convert';

import 'package:drift/drift.dart';

import '../../core/constants/app_constants.dart';
import '../../core/constants/app_enums.dart';
import '../../core/network/network_status_service.dart';
import '../local/database/app_database.dart';
import '../remote/sync_api.dart';

/// État de la synchronisation, expose a l'interface.
class SyncState {
  const SyncState({
    this.running = false,
    this.pending = 0,
    this.conflicts = 0,
    this.failed = 0,
    this.abandoned = 0,
    this.lastSyncAt,
    this.lastError,
  });

  final bool running;
  final int pending;
  final int conflicts;
  final int failed;

  /// Ce qui ne repartira plus sans un geste de l'utilisateur.
  ///
  /// Compte a part de [failed] **a dessein** : les deux meritaient deux
  /// phrases, et les confondre a produit un bandeau permanent.
  final int abandoned;

  final DateTime? lastSyncAt;
  final String? lastError;

  /// Du travail qui va effectivement repartir.
  ///
  /// [abandoned] n'en fait pas partie : une operation qui a epuise ses
  /// reessais n'est pas « a synchroniser », elle est arretee. Elle se dit,
  /// mais pas avec le mot d'une attente.
  bool get hasPendingWork => pending > 0 || failed > 0;

  /// Quelque chose a montrer a l'utilisateur, attente ou arret.
  bool get hasAnything => hasPendingWork || abandoned > 0 || conflicts > 0;

  SyncState copyWith({
    bool? running,
    int? pending,
    int? conflicts,
    int? failed,
    int? abandoned,
    DateTime? lastSyncAt,
    String? lastError,
    bool clearError = false,
  }) => SyncState(
    running: running ?? this.running,
    pending: pending ?? this.pending,
    conflicts: conflicts ?? this.conflicts,
    failed: failed ?? this.failed,
    abandoned: abandoned ?? this.abandoned,
    lastSyncAt: lastSyncAt ?? this.lastSyncAt,
    lastError: clearError ? null : (lastError ?? this.lastError),
  );
}

/// File de synchronisation, et moteur de montee (§43, §44).
///
/// Il n'y a **pas** de descente : voir le bloc qui l'explique, plus bas.
///
/// Principe appliqué : « Local first → Sync later » (§41). Toute action
/// utilisateur est écrite en base locale puis empilee ici ; la
/// synchronisation n'a lieu que lorsque le serveur est reellement joignable
/// (§42).
class SyncEngine {
  SyncEngine({
    required AppDatabase database,
    required NetworkStatusService network,
    required SyncApi api,
    required String deviceId,
  }) : _db = database,
       _network = network,
       _api = api,
       _deviceId = deviceId;

  final AppDatabase _db;
  final NetworkStatusService _network;
  final SyncApi _api;
  final String _deviceId;

  static const _lastSyncKey = 'sync_last_at';

  final _stateController = StreamController<SyncState>.broadcast();
  SyncState _state = const SyncState();
  Timer? _timer;
  StreamSubscription<NetworkState>? _networkSub;
  bool _busy = false;

  SyncState get state => _state;
  Stream<SyncState> get stream => _stateController.stream;

  Future<void> start() async {
    await _refreshCounters();
    _networkSub = _network.stream.listen((state) {
      // Une reprise de connexion declenche immediatement un cycle (§44).
      if (state.canSync) unawaited(synchronize());
    });
    _timer = Timer.periodic(
      AppConstants.syncInterval,
      (_) => unawaited(synchronize()),
    );
  }

  /// Empile une operation locale (§43).
  Future<void> enqueue({
    required String entity,
    required String entityId,
    required SyncOperation operation,
    required Map<String, dynamic> payload,
  }) async {
    await _db
        .into(_db.syncQueue)
        .insert(
          SyncQueueCompanion.insert(
            entity: entity,
            entityId: entityId,
            operation: operation.code,
            payload: jsonEncode({
              ...payload,
              'deviceId': _deviceId,
              'clientUpdatedAt': DateTime.now().toIso8601String(),
            }),
          ),
        );
    await _refreshCounters();

    // Tentative opportuniste : sans serveur, l'operation reste en attente.
    if (_network.state.canSync) unawaited(synchronize());
  }

  /// Montee des modifications locales. Il n'y a pas de descente.
  Future<void> synchronize() async {
    if (_busy) return;
    if (!_network.state.canSync) return;

    _busy = true;
    _emit(_state.copyWith(running: true, clearError: true));

    try {
      await _push();
      final now = DateTime.now();
      await _db.writeMeta(_lastSyncKey, now.toIso8601String());
      _emit(_state.copyWith(running: false, lastSyncAt: now));
    } catch (error) {
      _emit(_state.copyWith(running: false, lastError: _describe(error)));
    } finally {
      _busy = false;
      await _refreshCounters();
    }
  }

  Future<void> _push() async {
    final batch =
        await (_db.select(_db.syncQueue)
              ..where(
                (t) =>
                    t.status.equals(SyncItemStatus.pending.code) |
                    t.status.equals(SyncItemStatus.failed.code),
              )
              ..where(
                (t) => t.retryCount.isSmallerThanValue(
                  AppConstants.syncMaxRetries,
                ),
              )
              ..orderBy([(t) => OrderingTerm.asc(t.createdAt)])
              ..limit(AppConstants.syncBatchSize))
            .get();

    if (batch.isEmpty) return;

    await _mark(batch.map((e) => e.id), SyncItemStatus.inFlight);

    final results = await _api.push([
      for (final item in batch)
        SyncPushItem(
          localId: item.id,
          entity: item.entity,
          entityId: item.entityId,
          operation: item.operation,
          payload: jsonDecode(item.payload) as Map<String, dynamic>,
        ),
    ]);

    for (final result in results) {
      switch (result.outcome) {
        case SyncOutcome.applied:
          await (_db.update(
            _db.syncQueue,
          )..where((t) => t.id.equals(result.localId))).write(
            SyncQueueCompanion(
              status: Value(SyncItemStatus.done.code),
              updatedAt: Value(DateTime.now()),
            ),
          );
          await _clearDirtyFlag(result.entity, result.entityId);

        case SyncOutcome.conflict:
          // Le MVP signale le conflit plutot que d'ecraser une modification
          // silencieusement (§45).
          await (_db.update(
            _db.syncQueue,
          )..where((t) => t.id.equals(result.localId))).write(
            SyncQueueCompanion(
              status: Value(SyncItemStatus.conflict.code),
              lastError: const Value('CONFLICT'),
              updatedAt: Value(DateTime.now()),
            ),
          );

        case SyncOutcome.failed:
          final row = batch.firstWhere((e) => e.id == result.localId);
          /*
           * Le plafond se constate **ici**, au moment ou on l'atteint.
           *
           * `_push()` ne selectionne que `retryCount < syncMaxRetries` : un
           * element arrive au plafond n'etait donc plus jamais pris, tout en
           * restant marque `FAILED` et compte comme du travail en attente.
           * Le bandeau restait donc affiche a vie.
           *
           * Le compter ici plutot que de le deduire ailleurs evite que deux
           * endroits aient un avis sur la meme borne.
           */
          final essais = row.retryCount + 1;
          final epuise = essais >= AppConstants.syncMaxRetries;
          await (_db.update(
            _db.syncQueue,
          )..where((t) => t.id.equals(result.localId))).write(
            SyncQueueCompanion(
              status: Value(
                epuise
                    ? SyncItemStatus.abandoned.code
                    : SyncItemStatus.failed.code,
              ),
              retryCount: Value(essais),
              lastError: Value(result.message ?? 'Échec inconnu'),
              updatedAt: Value(DateTime.now()),
            ),
          );
      }
    }
  }

  /*
   * --- La descente a quitte ce fichier le 25/10 -----------------------
   *
   * `_pull()` lisait `GET /sync/pull`, qui lit la table `sync_events` —
   * **qu'aucun declencheur et aucune route n'ecrit**. Elle rendait donc une
   * liste vide depuis le premier jour. Et quand elle aurait rendu quelque
   * chose, son propre commentaire disait quoi en faire : « l'application des
   * changements serveur est confiee aux depots concernes lorsque l'API sera
   * disponible ». Un bouchon aux deux bouts.
   *
   * Elle n'est pas supprimee parce qu'elle ne marchait pas, mais parce que
   * **son existence coutait**. Huit domaines ont mis des donnees partagees
   * dans la base locale « en attendant la synchro », et le neuvieme — le
   * catalogue — a montre le prix : une etagere vide qui a l'air complete.
   * Tant que la descente figure dans le code, le dixieme fera pareil.
   *
   * La regle est maintenant sans ambiguite, et c'est celle de `SOURCES.md` :
   * **ca monte par `push`, ca descend par HTTP.** La base locale est un
   * tampon d'ecriture et un cache de lecture, jamais un miroir.
   *
   * Le jour ou une vraie descente se construit, il faudra des declencheurs
   * sur une dizaine de tables, une portee par compte, le traitement des
   * conflits et celui des suppressions. Ce jour-la, ce commentaire part avec
   * la decision — pas avant.
   */

  /// Retire le drapeau « modification locale non poussee ».
  Future<void> _clearDirtyFlag(String entity, String entityId) async {
    final statement = switch (entity) {
      'teacher' => 'UPDATE teachers SET dirty = 0 WHERE id = ?',
      'user' => 'UPDATE users SET dirty = 0 WHERE id = ?',
      'application' => 'UPDATE applications SET dirty = 0 WHERE id = ?',
      'test_session' => 'UPDATE test_sessions SET dirty = 0 WHERE id = ?',
      'document' => 'UPDATE teacher_documents SET dirty = 0 WHERE id = ?',
      'message' => 'UPDATE messages SET dirty = 0 WHERE id = ?',
      'job' => 'UPDATE jobs SET dirty = 0 WHERE id = ?',
      _ => null,
    };
    if (statement == null) return;
    await _db.customStatement(statement, [entityId]);
  }

  Future<void> _mark(Iterable<int> ids, SyncItemStatus status) async {
    for (final id in ids) {
      await (_db.update(_db.syncQueue)..where((t) => t.id.equals(id))).write(
        SyncQueueCompanion(
          status: Value(status.code),
          updatedAt: Value(DateTime.now()),
        ),
      );
    }
  }

  Future<void> _refreshCounters() async {
    final rows = await _db
        .customSelect(
          'SELECT status, COUNT(*) AS total FROM sync_queue GROUP BY status',
        )
        .get();

    var pending = 0;
    var conflicts = 0;
    var failed = 0;
    var abandoned = 0;
    for (final row in rows) {
      final status = row.read<String>('status');
      final total = row.read<int>('total');
      if (status == SyncItemStatus.pending.code ||
          status == SyncItemStatus.inFlight.code) {
        pending += total;
      } else if (status == SyncItemStatus.conflict.code) {
        conflicts += total;
      } else if (status == SyncItemStatus.failed.code) {
        failed += total;
      } else if (status == SyncItemStatus.abandoned.code) {
        abandoned += total;
      }
    }

    final lastRaw = await _db.readMeta(_lastSyncKey);
    _emit(
      _state.copyWith(
        pending: pending,
        conflicts: conflicts,
        failed: failed,
        abandoned: abandoned,
        lastSyncAt: lastRaw == null ? null : DateTime.tryParse(lastRaw),
      ),
    );
  }

  /// Remet en file ce qui a echoue, **abandonnes compris**.
  ///
  /// C'est tout l'objet de ce geste : les `failed` repartent d'eux-memes au
  /// cycle suivant, donc une action manuelle qui ne reprendrait qu'eux ne
  /// servirait a rien. Ce que l'utilisateur veut debloquer, c'est justement
  /// ce qui ne repart plus.
  Future<void> retryFailed() async {
    await (_db.update(_db.syncQueue)..where(
          (t) =>
              t.status.equals(SyncItemStatus.failed.code) |
              t.status.equals(SyncItemStatus.abandoned.code),
        ))
        .write(
          SyncQueueCompanion(
            status: Value(SyncItemStatus.pending.code),
            retryCount: const Value(0),
            updatedAt: Value(DateTime.now()),
          ),
        );
    await _refreshCounters();
    await synchronize();
  }

  void _emit(SyncState next) {
    _state = next;
    if (!_stateController.isClosed) _stateController.add(next);
  }

  String _describe(Object error) =>
      error is SyncApiException ? error.message : 'Synchronisation impossible';

  Future<void> dispose() async {
    _timer?.cancel();
    await _networkSub?.cancel();
    await _stateController.close();
  }
}
