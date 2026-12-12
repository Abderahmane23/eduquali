import 'package:drift/drift.dart';
import 'package:flutter/foundation.dart' show debugPrint;

import '../local/database/app_database.dart';
import '../remote/cours_video_api.dart';

/// Les cœurs posés sur les cours vidéo.
///
/// =========================================================================
/// Qui décide, et qui se souvient (corrigé le 08/11)
/// =========================================================================
///
/// La première version de ce dépôt écrivait **seulement** dans la table
/// locale, et je l'avais justifié en disant qu'aucune table serveur
/// n'existait pour les cours. C'était faux : `course_likes`,
/// `POST /courses/:id/like` et le compteur `video_courses.like_count` étaient
/// en place et en service. J'avais cherché « favori » ; la fonction s'appelle
/// « like », et j'ai conclu de l'absence au lieu de chercher l'autre mot.
///
/// Le partage des rôles est donc :
///
///   * **le serveur décide.** Lui seul sait si la ligne existe déjà, et la
///     bascule faite ici poserait un doublon depuis le second appareil de la
///     même personne. C'est aussi lui qui tient le compte public.
///   * **la table locale se souvient.** Elle existe pour que les cœurs
///     s'affichent sans réseau, et elle est écrite à partir de ce que le
///     serveur a répondu — jamais l'inverse.
///
/// --- Ce qui n'est pas possible hors ligne, et c'est assumé --------------
///
/// Sans réseau, les cœurs déjà posés s'affichent, et en poser un nouveau
/// échoue avec une phrase. On ne met pas de file d'attente : un cœur n'est
/// pas une donnée qu'on perd gravement, et une file demande un sens de
/// résolution — deux appareils qui basculent le même cours hors ligne
/// arrivent avec deux vérités et une seule ligne en base.
class VideoLikesRepository {
  VideoLikesRepository(this._db, this._api);

  final AppDatabase _db;
  final CoursVideoApi _api;

  /// Les cours aimés par [ownerId], au fil de l'eau, depuis le cache local.
  ///
  /// Un `Set` et non une liste : l'écran pose la question « celui-ci est-il
  /// aimé ? » une fois par vignette, et sur une rangée de vingt cela ferait
  /// vingt parcours de liste.
  Stream<Set<String>> watch(String ownerId) {
    final q = _db.select(_db.videoLikes)
      ..where((t) => t.ownerId.equals(ownerId));
    return q.watch().map((lignes) => {for (final l in lignes) l.courseId});
  }

  /// Aime ou n'aime plus [courseId]. Rend l'état et le compte du serveur.
  ///
  /// Lève `DepotImpossible` quand le serveur n'est pas joignable, et **le
  /// cache n'est pas touché** dans ce cas : un cœur qui s'allume localement
  /// sans que le serveur le sache réapparaîtrait éteint au prochain
  /// démarrage, et c'est pire que de ne pas s'allumer.
  Future<({bool aime, int jaime})> toggle(
    String ownerId,
    String courseId,
  ) async {
    final verdict = await _api.aimer(courseId);

    // --- L'ordre compte, et le cache ne peut plus annuler le serveur -------
    //
    // L'appel part en premier : au moment ou l'on arrive ici, le j'aime
    // **est enregistre**. Si l'ecriture du cache echouait et qu'on laissait
    // l'erreur monter, l'ecran eteindrait le coeur et montrerait un refus
    // pour un geste qui a reussi. C'est exactement ce qui se passait avec la
    // cle etrangere vers `users` : `SqliteException(787)` sur un compte pas
    // encore synchronise en local.
    //
    // Le cache est donc best-effort. Une ecriture ratee se rattrape au
    // prochain `remplacerCache` ; un verdict perdu ne se rattrape pas.
    try {
      await _ecrireCache(ownerId, courseId, aime: verdict.aime);
    } catch (erreur) {
      // Pas d'avalement muet : on dit ce qui n'a pas ete garde, et pourquoi
      // ce n'est pas fatal.
      debugPrint(
        '[j aime] verdict du serveur garde, cache local non ecrit : $erreur',
      );
    }

    return verdict;
  }

  Future<void> _ecrireCache(
    String ownerId,
    String courseId, {
    required bool aime,
  }) async {
    if (!aime) {
      await (_db.delete(_db.videoLikes)..where(
            (t) => t.ownerId.equals(ownerId) & t.courseId.equals(courseId),
          ))
          .go();
      return;
    }

    await _db
        .into(_db.videoLikes)
        .insert(
          VideoLikesCompanion.insert(
            // L'identifiant porte les deux clés : la contrainte d'unicité
            // porte sur `(ownerId, courseId)`, et un identifiant tiré au
            // hasard rendrait un doublon possible le temps d'un aller-retour.
            id: '$ownerId:$courseId',
            ownerId: ownerId,
            courseId: courseId,
            likedAt: DateTime.now(),
          ),
          mode: InsertMode.insertOrReplace,
        );
  }

  /// Aligne le cache de [ownerId] sur le serveur, s'il répond.
  ///
  /// C'est ce qui fait qu'un cœur posé depuis un autre téléphone s'allume
  /// ici. Appelée à l'ouverture de la session, une fois.
  ///
  /// **Ne touche à rien quand le serveur ne répond pas.** `mesCoeurs()` rend
  /// `null` dans ce cas, et c'est volontairement différent d'un ensemble
  /// vide : remplacer par du vide effacerait tous les cœurs de quelqu'un qui
  /// ouvre l'application sans réseau.
  Future<void> rafraichir(String ownerId) async {
    final aimes = await _api.mesCoeurs();
    if (aimes == null) return;
    await remplacerCache(ownerId, aimes);
  }

  /// Remplace le cache de [ownerId] par ce que le serveur dit.
  ///
  /// Appelée quand une liste de cours arrive avec son champ `aime` : le cache
  /// suit la vérité du serveur, y compris pour un cœur posé depuis un autre
  /// téléphone.
  Future<void> remplacerCache(String ownerId, Set<String> aimes) async {
    await _db.transaction(() async {
      await (_db.delete(_db.videoLikes)
            ..where((t) => t.ownerId.equals(ownerId)))
          .go();
      for (final courseId in aimes) {
        await _ecrireCache(ownerId, courseId, aime: true);
      }
    });
  }
}
