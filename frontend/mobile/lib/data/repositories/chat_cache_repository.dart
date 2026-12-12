import 'package:drift/drift.dart';
import 'package:uuid/uuid.dart';

import '../local/database/app_database.dart';
import '../remote/chat_api.dart';

/// Les messages d'un groupe, gardés sur l'appareil.
///
/// --- L'idée, et d'où elle vient ------------------------------------------
///
/// De *Project LightSpeed*, la réécriture de Messenger en 2020. Leur choix a
/// été de **supprimer** leur couche de cache maison et de laisser SQLite
/// faire le cache, le filtrage et les requêtes : l'interface ne fait que
/// refléter les tables. Ils en ont tiré un démarrage deux fois plus rapide,
/// le quart du poids, et 1,7 million de lignes ramenées à 360 000.
///
/// --- Ce que faisait cet écran, et ce que ça coûtait ---------------------
///
/// `chat_room_page` gardait ses messages dans un **tableau en mémoire**,
/// rempli par l'API toutes les dix secondes. Trois conséquences :
///
///   * on quittait l'écran, tout était perdu. On revenait, cinquante messages
///     repartaient sur le réseau — environ 14 Ko, puis 14 Ko toutes les dix
///     secondes, soit près de 90 Ko par minute pour transporter quinze fois
///     la même chose ;
///   * hors réseau, un groupe était **vide**, alors qu'on venait de le lire ;
///   * la fusion entre ce que le serveur renvoie et ce qui attend d'être
///     envoyé se faisait à la main, en comparant les **textes**.
///
/// La table `ChatMessages` existait depuis la v25 du schéma et **personne
/// n'écrivait dedans**.
///
/// --- Ce que ce dépôt garantit -------------------------------------------
///
/// L'écran lit `veille()` et rien d'autre. Le réseau écrit dans la table ;
/// SQLite notifie ; l'écran se redessine. Il n'y a plus un seul endroit où
/// l'affichage dépend d'une réponse HTTP.
class ChatCacheRepository {
  ChatCacheRepository(this._db, this._api, {Uuid uuid = const Uuid()})
    : _uuid = uuid; // ignore: prefer_initializing_formals

  final AppDatabase _db;
  final ChatApi _api;
  final Uuid _uuid;

  /// Les messages d'un groupe, du plus ancien au plus récent.
  ///
  /// Un flux, et non une lecture : c'est ce qui permet à l'écran de ne jamais
  /// toucher au réseau pour se dessiner.
  Stream<List<ChatMessage>> veille(String groupId) =>
      (_db.select(_db.chatMessages)
            ..where((m) => m.groupId.equals(groupId))
            ..orderBy([(m) => OrderingTerm.asc(m.sentAt)]))
          .watch()
          .map((lignes) => [for (final l in lignes) _versMessage(l)]);

  /// Relit le groupe sur le serveur et met le cache à jour.
  ///
  /// --- Pourquoi `insertOnConflictUpdate` et pas un vidage ---------------
  ///
  /// Effacer puis réécrire ferait disparaître les messages **en attente** —
  /// ceux que le serveur ne connaît pas encore — et l'écran clignoterait à
  /// chaque tour. On met à jour ligne par ligne, et les messages en attente
  /// restent jusqu'à ce que leur confirmation arrive.
  ///
  /// Lève si le serveur ne répond pas : l'appelant décide quoi en dire. Le
  /// cache, lui, garde ce qu'il avait — c'est tout l'intérêt.
  /// S'assure que le groupe existe en local, pour que ses messages puissent
  /// y entrer.
  ///
  /// --- Pourquoi cette methode existe, et ce qu'elle a revele ----------
  ///
  /// `ChatMessages.groupId` **reference** `ChatGroups` : un message ne peut
  /// pas entrer en cache si son groupe n'y est pas. Or les deux tables ont
  /// ete creees ensemble a la v25 du schema et **aucune des deux n'a jamais
  /// ete ecrite** — la contrainte n'avait donc jamais ete exercee.
  ///
  /// Elle a saute a la premiere epreuve du cache. C'est exactement l'ordre
  /// qu'on veut : une contrainte qui se decouvre en test, pas en production.
  ///
  /// [nom] vient de l'ecran, qui sait dans quel groupe il est. Sans lui on
  /// ecrirait un nom neutre, et la liste des groupes afficherait « Groupe » —
  /// ce qui serait pire que pas de cache.
  Future<void> memoriserLeGroupe({
    required String id,
    String? nom,
    String kind = 'CLASSE',
    String sourceId = '',
  }) async {
    final deja = await (_db.select(
      _db.chatGroups,
    )..where((g) => g.id.equals(id))).getSingleOrNull();
    if (deja != null) {
      // Le nom peut avoir change cote serveur, mais seulement s'il nous en
      // arrive un : ecraser un nom connu par `null` ferait reculer l'affichage.
      if (nom != null && nom != deja.name) {
        await (_db.update(_db.chatGroups)..where((g) => g.id.equals(id))).write(
          ChatGroupsCompanion(name: Value(nom)),
        );
      }
      return;
    }

    await _db
        .into(_db.chatGroups)
        .insert(
          ChatGroupsCompanion.insert(
            id: id,
            kind: kind,
            sourceId: sourceId,
            name: nom ?? 'Groupe',
          ),
        );
  }

  Future<void> relire(String groupId, {String? nom}) async {
    // Le groupe d'abord : sans lui, la cle etrangere refuse les messages.
    await memoriserLeGroupe(id: groupId, nom: nom);

    /*
     * --- Le curseur, lu dans le cache (27/10) -----------------------
     *
     * Le plus grand `seq` deja connu pour ce groupe. Le serveur n'envoie
     * alors que la suite : un tour sans rien de neuf passe de 14,5 Ko a une
     * vingtaine d'octets.
     *
     * Lu **dans la base** et non garde en memoire : un curseur perdu a la
     * fermeture de l'ecran ferait redemander la conversation entiere a
     * chaque ouverture, soit exactement le cout qu'on supprime.
     *
     * `0` au premier passage — le cache est vide, donc on prend les
     * cinquante derniers. C'est l'instantane ; tout le reste est du delta.
     */
    final curseur = await this.curseur(groupId);
    final distants = await _api.messages(groupId, depuis: curseur);

    await _db.batch((lot) {
      for (final m in distants) {
        lot.insert(
          _db.chatMessages,
          ChatMessagesCompanion.insert(
            id: m.id,
            groupId: groupId,
            authorId: m.authorId,
            authorName: Value(m.authorName),
            authorRole: Value(m.authorRole),
            body: m.body,
            sentAt: m.sentAt,
            delivered: const Value(true),
            clientId: Value(m.clientId),
            assignmentId: Value(m.exercice?.id),
            seq: Value(m.seq),
          ),
          onConflict: DoUpdate(
            (_) => ChatMessagesCompanion.custom(
              delivered: const Constant(true),
              seq: Constant(m.seq),
            ),
          ),
        );
      }
    });

    /*
     * Les doublons locaux, retirés.
     *
     * Un message posé en attente porte un identifiant local (`local-…`) et
     * son `clientId`. Quand le serveur le confirme, il revient avec **son**
     * identifiant et le même `clientId` : deux lignes pour un message.
     *
     * On supprime la ligne locale dont le `clientId` est maintenant confirmé.
     * C'est exact, contrairement à l'ancienne comparaison de textes — deux
     * « ok » dans la même minute ne se confondent plus.
     */
    final confirmes = [
      for (final m in distants)
        if (m.clientId != null) m.clientId!,
    ];
    if (confirmes.isNotEmpty) {
      await (_db.delete(_db.chatMessages)..where(
            (m) =>
                m.groupId.equals(groupId) &
                m.id.like('local-%') &
                m.clientId.isIn(confirmes),
          ))
          .go();
    }
  }

  /// Écrit un message : d'abord en local, puis sur le serveur.
  ///
  /// --- Pourquoi en local d'abord ----------------------------------------
  ///
  /// Sur une connexion lente, un champ qui se vide sans que rien n'apparaisse
  /// fait réécrire le même message. La ligne est donc posée tout de suite,
  /// avec `delivered: false`, et l'écran la montre en attente.
  ///
  /// --- L'identifiant du client, et ce qu'il achète ----------------------
  ///
  /// Il part avec le message. Si la réponse se perd — délai dépassé, ce qui
  /// est le cas **courant** sur un réseau guinéen, pas l'exception — le même
  /// envoi peut être rejoué à l'identique : l'index unique de la migration
  /// 0049 fait que le serveur rend la ligne déjà écrite au lieu d'en créer
  /// une seconde.
  ///
  /// Sans lui, la personne appuyait deux fois et quinze familles lisaient la
  /// consigne en double.
  Future<void> envoyer({
    required String groupId,
    required String texte,
    required String authorId,
    String? authorName,
    String? authorRole,
    String? exerciceId,
    String? nomDuGroupe,
  }) async {
    // Idem : un message ecrit dans un groupe jamais lu — ce qui arrive si
    // l'on ouvre un groupe hors reseau et qu'on y ecrit — a besoin que le
    // groupe existe en local.
    await memoriserLeGroupe(id: groupId, nom: nomDuGroupe);

    final clientId = _uuid.v4();
    final localId = 'local-$clientId';
    final quand = DateTime.now();

    await _db
        .into(_db.chatMessages)
        .insert(
          ChatMessagesCompanion.insert(
            id: localId,
            groupId: groupId,
            authorId: authorId,
            authorName: Value(authorName),
            authorRole: Value(authorRole),
            body: texte,
            sentAt: quand,
            delivered: const Value(false),
            clientId: Value(clientId),
            assignmentId: Value(exerciceId),
          ),
        );

    try {
      final envoye = await _api.send(
        groupId,
        texte,
        exerciceId: exerciceId,
        clientId: clientId,
      );

      // La ligne locale devient la ligne confirmée. On remplace plutôt que
      // d'écrire à côté : la clé primaire change, donc c'est une suppression
      // et une insertion, dans la même transaction pour que l'écran ne voie
      // jamais ni deux fois le message ni zéro fois.
      await _db.transaction(() async {
        await (_db.delete(
          _db.chatMessages,
        )..where((m) => m.id.equals(localId))).go();
        await _db
            .into(_db.chatMessages)
            .insertOnConflictUpdate(
              ChatMessagesCompanion.insert(
                id: envoye.id,
                groupId: groupId,
                authorId: authorId,
                authorName: Value(authorName),
                authorRole: Value(authorRole),
                body: texte,
                sentAt: envoye.sentAt,
                delivered: const Value(true),
                clientId: Value(clientId),
                assignmentId: Value(exerciceId),
                // Zero : la reponse d'envoi ne rend pas la sequence. Le prochain
                // delta la posera, et en attendant ce message ne tire pas le
                // curseur — donc il sera bien relu une fois, avec son numero.
                seq: const Value(0),
              ),
            );
      });
    } catch (_) {
      /*
       * La ligne locale **reste**, en attente.
       *
       * C'est le changement de comportement le plus visible : avant, un échec
       * retirait le message de la liste et rendait le texte au champ. Le
       * garder permet de réessayer plus tard avec le même `clientId`, donc
       * sans risque de doublon — et de ne pas perdre ce qu'on vient d'écrire
       * quand on a quitté l'écran entre-temps.
       */
      rethrow;
    }
  }

  /// Réessaie un message resté en attente.
  ///
  /// Le même `clientId` repart : si la tentative précédente avait en fait
  /// abouti côté serveur, celui-ci rend la ligne déjà écrite et le réessai ne
  /// crée rien. C'est ce que l'idempotence achète.
  Future<void> reessayer(String localId) async {
    final ligne = await (_db.select(
      _db.chatMessages,
    )..where((m) => m.id.equals(localId))).getSingleOrNull();
    if (ligne == null || ligne.clientId == null) return;

    final envoye = await _api.send(
      ligne.groupId,
      ligne.body,
      exerciceId: ligne.assignmentId,
      clientId: ligne.clientId,
    );

    await _db.transaction(() async {
      await (_db.delete(
        _db.chatMessages,
      )..where((m) => m.id.equals(localId))).go();
      await _db
          .into(_db.chatMessages)
          .insertOnConflictUpdate(
            ChatMessagesCompanion.insert(
              id: envoye.id,
              groupId: ligne.groupId,
              authorId: ligne.authorId,
              authorName: Value(ligne.authorName),
              authorRole: Value(ligne.authorRole),
              body: ligne.body,
              sentAt: envoye.sentAt,
              delivered: const Value(true),
              clientId: Value(ligne.clientId),
              assignmentId: Value(ligne.assignmentId),
              seq: const Value(0),
            ),
          );
    });
  }

  /// Combien de messages ce groupe contient, en tout.
  ///
  /// Sert de **signal d'activite** a l'ecran, qui regle sa cadence de sondage
  /// dessus. Le nombre de messages *en attente* ne conviendrait pas : il ne
  /// bouge pas quand c'est quelqu'un d'autre qui ecrit, ce qui est
  /// precisement le cas ou il faut rester vif.
  Future<int> combien(String groupId) async {
    final lignes = await (_db.select(
      _db.chatMessages,
    )..where((m) => m.groupId.equals(groupId))).get();
    return lignes.length;
  }

  /// Combien de messages attendent encore de partir, dans ce groupe.
  ///
  /// Sert à l'écran pour proposer un réessai plutôt qu'à l'attendre : un
  /// message en attente qui n'a aucun bouton se lit comme un message perdu.
  Future<int> enAttente(String groupId) async {
    final lignes =
        await (_db.select(_db.chatMessages)..where(
              (m) => m.groupId.equals(groupId) & m.delivered.equals(false),
            ))
            .get();
    return lignes.length;
  }

  /// Le plus grand `seq` connu pour ce groupe, ou `0`.
  ///
  /// Les messages pas encore partis portent `seq = 0`, donc ils ne tirent pas
  /// le curseur vers le haut — et c'est juste : ils n'existent pas encore
  /// cote serveur, donc ils ne disent rien de ce qu'on a deja lu.
  /// Rendu public le 30/10 : l'ecran en a besoin pour **poser** le curseur
  /// de lecture, et pas seulement pour demander le delta. Les deux usages
  /// veulent exactement le meme nombre — le plus grand `seq` recu — et en
  /// garder deux definitions les ferait diverger.
  Future<int> curseur(String groupId) async {
    final lignes =
        await (_db.select(_db.chatMessages)
              ..where((m) => m.groupId.equals(groupId))
              ..orderBy([(m) => OrderingTerm.desc(m.seq)])
              ..limit(1))
            .get();
    return lignes.isEmpty ? 0 : lignes.first.seq;
  }

  ChatMessage _versMessage(ChatMessageRow l) => ChatMessage(
    id: l.id,
    groupId: l.groupId,
    authorId: l.authorId,
    authorName: l.authorName ?? 'Quelqu’un',
    authorRole: l.authorRole ?? 'PARENT',
    body: l.body,
    sentAt: l.sentAt,
    pending: !l.delivered,
    clientId: l.clientId,
    seq: l.seq,
  );
}
