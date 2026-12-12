import 'package:dio/dio.dart';
import 'package:drift/native.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/data/local/database/app_database.dart';
import 'package:veriprof/data/remote/cours_video_api.dart';
import 'package:veriprof/data/repositories/video_likes_repository.dart';

/// Le cœur posé sur un cours vidéo.
///
/// =========================================================================
/// Qui décide, et ce que ces épreuves tiennent
/// =========================================================================
///
/// Le serveur décide de la bascule — `POST /courses/:id/like` sait si la
/// ligne existe déjà. La table locale se souvient, pour que les cœurs
/// s'affichent sans réseau.
///
/// La propriété qui compte le plus est donc la dernière : **un refus du
/// serveur ne doit rien écrire dans le cache**. Un cœur allumé localement
/// sans que le serveur le sache réapparaîtrait éteint au redémarrage, et
/// l'écran aurait menti une fois dans chaque sens.
void main() {
  late AppDatabase db;

  setUp(() {
    db = AppDatabase.forTesting(NativeDatabase.memory());
  });

  tearDown(() => db.close());

  /// Un compte, parce que `ownerId` pointe vers `Users`.
  Future<void> creerCompte(String id) async {
    await db.customStatement(
      'INSERT INTO users (id, phone, role, created_at, updated_at) '
      "VALUES (?, ?, 'STUDENT', ?, ?)",
      [id, '62000000$id', 0, 0],
    );
  }

  test('le serveur dit « aimé » : le cache le garde', () async {
    await creerCompte('1');
    final api = _ApiFeinte(reponse: (aime: true, jaime: 7));
    final depot = VideoLikesRepository(db, api);

    final verdict = await depot.toggle('1', 'cours-a');

    expect(verdict.aime, isTrue);
    expect(verdict.jaime, 7);
    expect(await depot.watch('1').first, {'cours-a'});
    // L'appel porte bien le cours demandé.
    expect(api.vus, ['cours-a']);
  });

  test('le serveur dit « plus aimé » : le cache l’oublie', () async {
    await creerCompte('1');

    // D'abord aimé…
    var depot = VideoLikesRepository(db, _ApiFeinte(reponse: (aime: true, jaime: 1)));
    await depot.toggle('1', 'cours-a');
    expect(await depot.watch('1').first, {'cours-a'});

    // …puis le serveur rend l'état inverse.
    depot = VideoLikesRepository(db, _ApiFeinte(reponse: (aime: false, jaime: 0)));
    await depot.toggle('1', 'cours-a');
    expect(await depot.watch('1').first, isEmpty);
  });

  test('un refus du serveur n’écrit rien dans le cache', () async {
    await creerCompte('1');
    final depot = VideoLikesRepository(
      db,
      _ApiFeinte(erreur: const DepotImpossible('Serveur injoignable.')),
    );

    await expectLater(
      depot.toggle('1', 'cours-a'),
      throwsA(isA<DepotImpossible>()),
    );

    // C'est la propriété centrale : rien n'a été pose.
    expect(await depot.watch('1').first, isEmpty);
    expect(await db.select(db.videoLikes).get(), isEmpty);
  });

  test('deux appels pour le même cours ne font qu’une ligne', () async {
    await creerCompte('1');
    final depot = VideoLikesRepository(db, _ApiFeinte(reponse: (aime: true, jaime: 1)));

    // Deux appuis rapprochés, ou deux widgets sur la même vignette. Sans
    // l'identifiant composé, la seconde écriture passerait la contrainte
    // d'unicité avec un `id` différent.
    await depot.toggle('1', 'cours-a');
    await depot.toggle('1', 'cours-a');

    expect((await db.select(db.videoLikes).get()).length, 1);
  });

  test('les cœurs d’un compte ne sont pas ceux de l’autre', () async {
    await creerCompte('1');
    await creerCompte('2');
    final depot = VideoLikesRepository(db, _ApiFeinte(reponse: (aime: true, jaime: 1)));

    await depot.toggle('1', 'cours-a');
    await depot.toggle('2', 'cours-b');

    expect(await depot.watch('1').first, {'cours-a'});
    expect(await depot.watch('2').first, {'cours-b'});
  });

  test('le flux rend la nouvelle valeur après un changement', () async {
    await creerCompte('1');
    final depot = VideoLikesRepository(db, _ApiFeinte(reponse: (aime: true, jaime: 1)));

    // Ce que l'écran observe : sans cela, le cœur ne s'allumerait qu'au
    // prochain rendu, c'est-à-dire plus tard, c'est-à-dire pas du tout.
    final vues = <Set<String>>[];
    final sub = depot.watch('1').listen(vues.add);
    await Future<void>.delayed(Duration.zero);

    await depot.toggle('1', 'cours-a');
    await Future<void>.delayed(const Duration(milliseconds: 50));

    await sub.cancel();
    expect(vues.last, {'cours-a'});
  });

  test('un compte absent de la table locale ne fait pas echouer le geste', () async {
    // Pas de `creerCompte` ici : c'est le cas du vrai telephone. La session
    // vient de Supabase, la table locale se remplit a la synchronisation, et
    // le coeur peut se toucher avant.
    //
    // La premiere version de `VideoLikes` pointait vers `Users` avec une
    // cascade : ce geste levait `SqliteException(787)` — et il levait APRES
    // que le serveur ait enregistre le j'aime, donc l'ecran montrait un refus
    // pour un geste reussi.
    final api = _ApiFeinte(reponse: (aime: true, jaime: 3));
    final depot = VideoLikesRepository(db, api);

    final verdict = await depot.toggle('compte-jamais-synchronise', 'cours-a');

    expect(verdict.aime, isTrue);
    expect(verdict.jaime, 3);
    expect(api.vus, ['cours-a']);
    // Et le cache a bien ete ecrit : plus de cle etrangere pour l'en empecher.
    expect(await depot.watch('compte-jamais-synchronise').first, {'cours-a'});
  });

  test('rafraichir aligne le cache sur le serveur', () async {
    await creerCompte('1');
    final depot = VideoLikesRepository(
      db,
      _ApiFeinte(coeurs: {'cours-b', 'cours-c'}, coeursPoses: true),
    );

    // Deux coeurs poses depuis un autre telephone : ils doivent apparaitre.
    await depot.rafraichir('1');

    expect(await depot.watch('1').first, {'cours-b', 'cours-c'});
  });

  test('sans reponse du serveur, rafraichir ne touche a rien', () async {
    await creerCompte('1');

    // Un coeur deja en cache.
    var depot = VideoLikesRepository(db, _ApiFeinte(reponse: (aime: true, jaime: 1)));
    await depot.toggle('1', 'cours-a');
    expect(await depot.watch('1').first, {'cours-a'});

    // Serveur muet : `mesCoeurs()` rend `null`.
    //
    // C'est l'epreuve centrale de ce bloc. Si la methode rendait un ensemble
    // vide au lieu de `null`, ouvrir l'application sans reseau effacerait
    // tous les coeurs de quelqu'un — une panne qui ressemble a un etat
    // normal, le defaut le plus courant de ce depot.
    depot = VideoLikesRepository(db, _ApiFeinte(coeursPoses: false));
    await depot.rafraichir('1');

    expect(await depot.watch('1').first, {'cours-a'});
  });

  test('un serveur qui dit « aucun » vide bien le cache', () async {
    await creerCompte('1');

    var depot = VideoLikesRepository(db, _ApiFeinte(reponse: (aime: true, jaime: 1)));
    await depot.toggle('1', 'cours-a');

    // Le compte a retire ses coeurs ailleurs : zero est une vraie reponse,
    // et le cache doit la suivre. C'est le pendant de l'epreuve ci-dessus —
    // ensemble vide et `null` ne font pas la meme chose.
    depot = VideoLikesRepository(db, _ApiFeinte(coeurs: const {}, coeursPoses: true));
    await depot.rafraichir('1');

    expect(await depot.watch('1').first, isEmpty);
  });

  test('le cache se remplace par ce que le serveur dit', () async {
    await creerCompte('1');
    final depot = VideoLikesRepository(db, _ApiFeinte(reponse: (aime: true, jaime: 1)));
    await depot.toggle('1', 'cours-a');

    // Un cœur posé depuis un autre téléphone : le cache suit, et ce qui n'y
    // est plus s'en va.
    await depot.remplacerCache('1', {'cours-b', 'cours-c'});

    expect(await depot.watch('1').first, {'cours-b', 'cours-c'});
  });
}

/// Un `CoursVideoApi` qui répond ce qu'on lui dit, sans réseau.
///
/// Une sous-classe plutôt qu'un adaptateur Dio simulé : c'est `aimer` qu'on
/// veut maîtriser, pas la couche HTTP, et un faux adaptateur ferait dépendre
/// ces épreuves de la forme des en-têtes.
class _ApiFeinte extends CoursVideoApi {
  _ApiFeinte({this.reponse, this.erreur, this.coeurs, this.coeursPoses = false})
    : super(Dio());

  final ({bool aime, int jaime})? reponse;
  final DepotImpossible? erreur;

  /// Ce que `mesCoeurs()` rendra. `null` = le serveur n'a pas repondu.
  final Set<String>? coeurs;

  /// `true` quand on veut distinguer « rendu vide » de « pas pose ».
  final bool coeursPoses;

  @override
  Future<Set<String>?> mesCoeurs() async => coeursPoses ? coeurs : null;

  /// Les cours pour lesquels on a appelé, dans l'ordre.
  final List<String> vus = [];

  @override
  Future<({bool aime, int jaime})> aimer(String coursId) async {
    vus.add(coursId);
    if (erreur case final e?) throw e;
    return reponse!;
  }
}
