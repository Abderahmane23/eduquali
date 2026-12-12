import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:drift/native.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/data/local/database/app_database.dart';
import 'package:veriprof/data/remote/chat_api.dart';
import 'package:veriprof/data/repositories/chat_cache_repository.dart';

/// La messagerie : le cache, l'idempotence, le delta.
///
/// --- Les trois défauts que ce fichier garde ------------------------------
///
///   1. **Le double envoi.** Sur un réseau guinéen, un délai dépassé est le
///      cas courant. Le téléphone croyait l'envoi échoué, la personne
///      appuyait encore, et quinze familles lisaient la consigne en double.
///   2. **L'appariement par le texte.** L'écran décidait qu'un message était
///      arrivé en comparant son **corps**. Deux « ok » dans la minute, et
///      l'un des deux disparaissait alors qu'il était bien parti.
///   3. **Le message sauté en silence.** Un curseur de delta sur
///      `created_at` saute un message quand deux portent la même
///      milliseconde — définitivement, et sans qu'aucune erreur ne le dise.
///      C'est le pire des trois, et c'est pour lui que la migration 0050
///      existe.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late AppDatabase db;
  late _FauxServeur serveur;
  late ChatCacheRepository depot;

  setUp(() {
    db = AppDatabase.forTesting(NativeDatabase.memory());
    serveur = _FauxServeur();
    depot = ChatCacheRepository(db, serveur.api);
  });

  tearDown(() => db.close());

  group('Le cache est l’écran', () {
    test('ce que le serveur rend est gardé, et se relit sans réseau', () async {
      serveur.messages = [
        _m(id: 's1', seq: 1, body: 'Bonjour la classe'),
        _m(id: 's2', seq: 2, body: 'Le devoir est pour jeudi'),
      ];

      await depot.relire('g1');
      expect(await depot.combien('g1'), 2);

      /*
       * **L'épreuve qui compte pour cet item.** Le serveur tombe, et la
       * conversation reste lisible. Avant, l'écran gardait ses messages dans
       * un tableau en mémoire : un échec au premier tour laissait un écran
       * blanc, et quitter l'écran effaçait tout.
       */
      serveur.enPanne = true;
      await expectLater(depot.relire('g1'), throwsA(isA<ChatApiException>()));

      final gardes = await depot.veille('g1').first;
      expect(gardes.length, 2);
      expect(gardes.first.body, 'Bonjour la classe');
    });

    test('le flux est ordonné du plus ancien au plus récent', () async {
      // Une discussion se lit par le bas. Le serveur rend par date
      // décroissante au premier appel ; c'est SQLite qui remet l'ordre.
      serveur.messages = [
        _m(id: 's2', seq: 2, body: 'second', minutes: 0),
        _m(id: 's1', seq: 1, body: 'premier', minutes: -5),
      ];
      await depot.relire('g1');

      final liste = await depot.veille('g1').first;
      expect(liste.map((m) => m.body).toList(), ['premier', 'second']);
    });
  });

  group('L’envoi est idempotent', () {
    test('le message part avec un identifiant de ce téléphone', () async {
      await depot.envoyer(groupId: 'g1', texte: 'Bonsoir', authorId: 'u1');

      expect(serveur.envois.length, 1);
      final clientId = serveur.envois.single['clientId'] as String?;
      expect(
        clientId,
        isNotNull,
        reason:
            'l’envoi part sans identifiant : un réessai après un délai '
            'dépassé écrira une seconde ligne, et le groupe lira le message '
            'en double',
      );
      expect(clientId!.length, greaterThanOrEqualTo(8));
    });

    test('UN ENVOI QUI ÉCHOUE GARDE LE MESSAGE, en attente', () async {
      /*
       * Avant, un échec retirait le message de la liste et rendait le texte
       * au champ. Perdre ce qu'on vient d'écrire parce que le réseau a hésité
       * est la pire façon d'annoncer un échec — et on ne pouvait pas
       * réessayer, puisque le message n'existait plus.
       */
      serveur.enPanne = true;
      await expectLater(
        depot.envoyer(groupId: 'g1', texte: 'Perdu ?', authorId: 'u1'),
        throwsA(isA<ChatApiException>()),
      );

      final liste = await depot.veille('g1').first;
      expect(liste.length, 1);
      expect(liste.single.body, 'Perdu ?');
      expect(
        liste.single.pending,
        isTrue,
        reason: 'le message est marqué comme parti alors qu’il ne l’est pas',
      );
      expect(await depot.enAttente('g1'), 1);
    });

    test('et le réessai repart avec LE MÊME identifiant', () async {
      /*
       * C'est ce qui rend le bouton « Réessayer » sûr. Avec un identifiant
       * neuf, ce bouton serait un bouton « envoyer en double » : si la
       * première tentative avait en fait abouti, on écrirait deux lignes.
       */
      serveur.enPanne = true;
      await expectLater(
        depot.envoyer(groupId: 'g1', texte: 'Deux fois ?', authorId: 'u1'),
        throwsA(isA<ChatApiException>()),
      );
      final premier = serveur.envois.single['clientId'];

      serveur.enPanne = false;
      final local = (await depot.veille('g1').first).single.id;
      await depot.reessayer(local);

      expect(serveur.envois.length, 2);
      expect(
        serveur.envois[1]['clientId'],
        premier,
        reason:
            'le réessai tire un nouvel identifiant : le serveur ne peut plus '
            'reconnaître la reprise, et le message partira deux fois',
      );
      expect((await depot.veille('g1').first).single.pending, isFalse);
    });

    test('deux messages au même texte ne se confondent plus', () async {
      /*
       * **L'épreuve du défaut n° 2.** L'écran gardait ses messages en attente
       * avec `!liste.any((s) => s.body == m.body)` : il comparait les
       * **textes**. Deux « ok » et l'un disparaissait.
       *
       * Ici les deux partent, le serveur en confirme **un seul**, et l'autre
       * doit rester en attente — pas disparaître.
       */
      await depot.envoyer(groupId: 'g1', texte: 'ok', authorId: 'u1');
      serveur.enPanne = true;
      await expectLater(
        depot.envoyer(groupId: 'g1', texte: 'ok', authorId: 'u1'),
        throwsA(isA<ChatApiException>()),
      );

      final liste = await depot.veille('g1').first;
      expect(liste.length, 2, reason: 'un des deux « ok » a disparu');
      expect(liste.where((m) => m.pending).length, 1);
      expect(liste.where((m) => !m.pending).length, 1);
    });
  });

  group('Le delta', () {
    test('le second tour ne demande que la suite', () async {
      serveur.messages = [_m(id: 's1', seq: 7, body: 'un')];
      await depot.relire('g1');
      expect(serveur.curseursDemandes, [0]);

      serveur.messages = [_m(id: 's2', seq: 8, body: 'deux')];
      await depot.relire('g1');

      expect(
        serveur.curseursDemandes,
        [0, 7],
        reason:
            'le second tour redemande tout depuis zéro : c’est 14,5 Ko '
            'toutes les dix secondes pour transporter la même chose',
      );
      expect(await depot.combien('g1'), 2);
    });

    test('un message pas encore parti ne tire PAS le curseur', () async {
      /*
       * Il n'existe pas côté serveur, donc il ne dit rien de ce qu'on a déjà
       * lu. S'il comptait, le curseur avancerait au-delà de messages jamais
       * reçus — et ceux-là ne seraient **jamais** redemandés.
       */
      serveur.messages = [_m(id: 's1', seq: 4, body: 'un')];
      await depot.relire('g1');

      serveur.enPanne = true;
      await expectLater(
        depot.envoyer(groupId: 'g1', texte: 'en attente', authorId: 'u1'),
        throwsA(isA<ChatApiException>()),
      );

      serveur.enPanne = false;
      serveur.messages = [];
      await depot.relire('g1');

      expect(serveur.curseursDemandes.last, 4);
    });
  });

  group('Ce qui ne doit pas revenir', () {
    test('l’écran ne compare plus les textes', () {
      final ecran = File(
        'lib/presentation/screens/chat/chat_room_page.dart',
      ).readAsStringSync();

      expect(
        ecran,
        isNot(contains('s.body == m.body')),
        reason:
            'l’appariement par le texte est de retour : deux messages '
            'identiques se confondent, et l’un disparaît de l’écran',
      );
      // Et il lit le flux, pas la réponse HTTP.
      expect(ecran, contains('messagesDuGroupeProvider(widget.groupId)'));
    });

    test('la route lit le delta sur `seq`, et jamais sur une date', () {
      /*
       * **Le défaut n° 3, et le plus grave.** `created_at` a des égalités :
       * deux messages dans la même milliseconde portent la même date, et un
       * curseur `created_at > X` en saute un définitivement — il ne sera
       * jamais redemandé, puisque le curseur a dépassé sa date.
       *
       * Un message perdu qu'aucune erreur ne signale, dans un groupe où un
       * professeur donne des consignes.
       */
      final route = File(
        '../../backend/api/[[...route]].ts',
      ).readAsStringSync();

      final bloc = route.substring(
        route.indexOf("app.get('/chat/groups/:id/messages'"),
        route.indexOf("app.post('/chat/groups/:id/messages'"),
      );
      expect(bloc, contains(".gt('seq', depuis)"));
      expect(
        bloc,
        isNot(contains(".gt('created_at'")),
        reason:
            'le delta est revenu sur une date : deux messages dans la même '
            'milliseconde et l’un est sauté, sans message d’erreur',
      );
    });

    test('et le réessai du serveur relit au lieu de refuser', () {
      // Un réessai doit être indiscernable d'une réussite. Rendre un 409
      // ferait réessayer encore, et afficher une erreur sur un message qui
      // est bien arrivé est la pire des deux fautes possibles.
      final route = File(
        '../../backend/api/[[...route]].ts',
      ).readAsStringSync();
      expect(route, contains("error?.code === '23505' && corps.data.clientId"));
      expect(route, contains('repris: true'));
    });
  });
}

/// Un message tel que le serveur le rend.
Map<String, dynamic> _m({
  required String id,
  required int seq,
  required String body,
  int minutes = 0,
}) => {
  'id': id,
  'groupId': 'g1',
  'authorId': 'autre',
  'authorName': 'Fatoumata',
  'authorRole': 'PARENT',
  'body': body,
  'sentAt': DateTime.now()
      .add(Duration(minutes: minutes))
      .toUtc()
      .toIso8601String(),
  'seq': seq,
};

/// Un serveur de messagerie qu'on commande.
class _FauxServeur {
  late final ChatApi api = ChatApi(_dio());

  List<Map<String, dynamic>> messages = [];
  bool enPanne = false;

  /// Les valeurs de `?since=` reçues, dans l'ordre.
  final List<int> curseursDemandes = [];

  /// Les corps des envois reçus, dans l'ordre.
  final List<Map<String, dynamic>> envois = [];

  int _prochainId = 100;

  Dio _dio() {
    final dio = Dio(BaseOptions(baseUrl: 'https://exemple.test/api/v1'));
    dio.httpClientAdapter = _Adaptateur((options) {
      /*
       * L'envoi est consigne **avant** la panne, et c'est fidele : un delai
       * depasse veut dire que la requete est partie et que la reponse s'est
       * perdue. C'est precisement le cas que l'idempotence couvre — et un
       * faux serveur qui n'enregistre pas la tentative ne permettrait pas de
       * verifier que le reessai repart avec le meme identifiant.
       */
      if (options.method == 'POST') {
        envois.add(options.data as Map<String, dynamic>);
      }

      if (enPanne) {
        throw DioException.connectionError(
          requestOptions: options,
          reason: 'injoignable',
        );
      }

      if (options.method == 'POST') {
        return _json({
          'id': 'srv-${_prochainId++}',
          'sentAt': DateTime.now().toUtc().toIso8601String(),
        });
      }

      curseursDemandes.add(
        int.tryParse('${options.queryParameters['since'] ?? 0}') ?? 0,
      );
      return _json({'messages': messages});
    });
    return dio;
  }

  ResponseBody _json(Object corps) => ResponseBody.fromString(
    jsonEncode(corps),
    200,
    headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    },
  );
}

class _Adaptateur implements HttpClientAdapter {
  _Adaptateur(this.repondre);

  final ResponseBody Function(RequestOptions) repondre;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStream,
    Future<void>? cancelFuture,
  ) async => repondre(options);

  @override
  void close({bool force = false}) {}
}
