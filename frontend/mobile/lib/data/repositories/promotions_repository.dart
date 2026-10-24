import 'package:drift/drift.dart';

import '../../core/constants/app_enums.dart';
import '../../domain/usecases/subscription_rules.dart';
import '../local/database/app_database.dart';
import '../sync/sync_engine.dart';

/// Où en est une promotion.
enum PromotionStatus {
  draft('DRAFT', 'Brouillon'),
  active('ACTIVE', 'En ligne'),
  ended('ENDED', 'Terminée');

  const PromotionStatus(this.code, this.label);
  final String code;
  final String label;

  static PromotionStatus fromCode(String? code) => PromotionStatus.values
      .firstWhere((s) => s.code == code, orElse: () => draft);
}

class PromotionException implements Exception {
  const PromotionException(this.message);
  final String message;

  @override
  String toString() => message;
}

/// La formule en cours n'ouvre pas la mise en avant.
///
/// Distincte d'un refus ordinaire : celui-ci se rattrape en s'abonnant, et
/// l'ecran doit pouvoir proposer la formule plutot que d'afficher une phrase
/// et s'arreter la. Reconnaitre le cas au texte du message aurait tenu
/// jusqu'a la premiere reformulation.
class PromotionNeedsPlan extends PromotionException {
  const PromotionNeedsPlan(this.required)
    : super('La mise en avant fait partie de la formule Master.');

  /// La formule minimale qui l'ouvre.
  final SubscriptionPlan required;
}

/// Une promotion prête à afficher.
class PromotionItem {
  const PromotionItem({required this.row, required this.institutionName});

  final PromotionRow row;
  final String institutionName;

  String get id => row.id;
  String get title => row.title;
  PromotionStatus get status => PromotionStatus.fromCode(row.status);
  bool get isActive => status == PromotionStatus.active;

  List<String> get media => [
    for (final p in row.mediaPaths.split(','))
      if (p.trim().isNotEmpty) p.trim(),
  ];
}

// --- Ce que la publication a emporte avec elle (24/10) -------------------
//
// `_uuid` et `_planOf` ne servaient qu'a `publish()`. L'identifiant est
// desormais tire par le serveur, et la formule est jugee par lui : c'est
// l'autorite, et l'APK se decompile en quelques minutes.
//
// Le controle local gardait son utilite — refuser sans aller-retour — mais il
// vivait ici pour une ecriture qui n'existe plus. Le remettre demanderait de
// repondre a « que fait-on quand les deux ne sont pas d'accord ? ».

/// Les promotions d'établissement.
///
/// Un établissement est montré aux familles qui cherchent une école. C'était
/// facturé en crédits jusqu'au 25/09 ; c'est désormais ouvert par la formule
/// Master, comme le reste du produit.
class PromotionsRepository {
  PromotionsRepository(this._db, this._sync);

  final AppDatabase _db;
  final SyncEngine _sync;

  Future<List<PromotionItem>> ofInstitution(String institutionId) =>
      _read('p.institution_id = ?1', institutionId);

  /// Les promotions visibles par une famille.
  Future<List<PromotionItem>> active() => _read("p.status = 'ACTIVE'", null);

  /// [value] est nul quand la condition ne porte aucun parametre : lier une
  /// variable qu'aucun `?1` n'attend fait echouer la requete.
  Future<List<PromotionItem>> _read(String where, String? value) async {
    final rows = await _db
        .customSelect(
          '''
      SELECT p.*, i.name AS institution_name
      FROM promotions p
      JOIN institutions i ON i.id = p.institution_id
      WHERE $where
      ORDER BY p.created_at DESC
      ''',
          variables: [if (value != null) Variable<String>(value)],
          readsFrom: {_db.promotions, _db.institutions},
        )
        .get();

    return [
      for (final row in rows)
        PromotionItem(
          row: PromotionRow(
            id: row.read<String>('id'),
            institutionId: row.read<String>('institution_id'),
            title: row.read<String>('title'),
            message: row.read<String?>('message'),
            mediaPaths: row.read<String>('media_paths'),
            status: row.read<String>('status'),
            startsAt: row.read<DateTime?>('starts_at'),
            endsAt: row.read<DateTime?>('ends_at'),
            views: row.read<int>('views'),
            createdAt: row.read<DateTime>('created_at'),
            updatedAt: row.read<DateTime>('updated_at'),
            version: row.read<int>('version'),
            deviceId: row.read<String?>('device_id'),
            dirty: row.read<bool>('dirty'),
          ),
          institutionName: row.read<String>('institution_name'),
        ),
    ];
  }

  // --- La publication a quitte ce depot (24/10) --------------------------
  //
  // `publish()` ecrivait ici, en local, et nulle part ailleurs. `promotions`
  // n'est pas dans le `WRITABLE` du serveur, et le Worker n'avait aucune route
  // de publication : une ecole qui publiait depuis son telephone voyait la
  // formule verifiee, la ligne ecrite, le compteur « Affichages » a zero — et
  // aucune famille ne voyait jamais rien.
  //
  // Une fonction **payante** qui ne faisait rien. Trouvee par l'epreuve de
  // `SOURCES.md`, qui demande une raison ecrite a chaque depot local.
  //
  // Elle vit maintenant dans `PromotionsApi.publier`, et la regle de
  // `SOURCES.md` est respectee : une promotion est servie par le serveur, qui
  // compte ses affichages. Il n'y a aucune raison d'en garder une copie ici —
  // c'est cette copie qui a produit la divergence.
  //
  // La validation locale, elle, reste utile : refuser un titre vide sans
  // aller-retour est une politesse, pas une regle. La regle est au serveur.
  //
  // Voir `lib/data/SOURCES.md`.

  Future<void> end(String promotionId) async {
    await (_db.update(
      _db.promotions,
    )..where((t) => t.id.equals(promotionId))).write(
      PromotionsCompanion(
        status: Value(PromotionStatus.ended.code),
        endsAt: Value(DateTime.now()),
        updatedAt: Value(DateTime.now()),
        dirty: const Value(true),
      ),
    );
    await _sync.enqueue(
      entity: 'promotion',
      entityId: promotionId,
      operation: SyncOperation.update,
      payload: {'status': PromotionStatus.ended.code},
    );
  }

  /// Un affichage de plus. C'est ce que l'établissement a acheté.
}
