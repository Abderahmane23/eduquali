import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/data/ai/ai_gateway.dart';
import 'package:veriprof/data/ai/serveur_ai_gateway.dart';
import 'package:veriprof/domain/entities/course_models.dart';

/// L'assistant parle au serveur.
///
/// --- Le défaut, et sa durée ----------------------------------------------
///
/// `aiGatewayProvider` construisait un `DemoAiGateway` — un assistant qui
/// tourne sur l'appareil, sans modèle. Sa réponse au chat était une phrase
/// écrite en dur : « Les réponses écrites arriveront avec la connexion au
/// serveur. »
///
/// **Aucune implémentation n'appelait `/ai/chat`.** Le site parlait à Gemini
/// par le Worker depuis des semaines ; le téléphone, jamais — et c'est le
/// téléphone que les familles guinéennes ont.
///
/// Ce fichier garde les trois choses qui rendent le client utilisable, et la
/// quatrième qui empêche le retour en arrière.
void main() {
  ServeurAiGateway client(ResponseBody Function(RequestOptions) repondre) {
    final dio = Dio(BaseOptions(baseUrl: 'https://exemple.test/api/v1'));
    dio.httpClientAdapter = _Adaptateur(repondre);
    return ServeurAiGateway(dio: dio, secours: _FauxLocal());
  }

  ResponseBody json(Object corps, [int statut = 200]) =>
      ResponseBody.fromString(
        jsonEncode(corps),
        statut,
        headers: {
          Headers.contentTypeHeader: [Headers.jsonContentType],
        },
      );

  group('Le chat', () {
    test(
      'la réponse vient du serveur, et elle est rendue telle quelle',
      () async {
        final texte = await client(
          (_) => json({
            'conversationId': 'f1',
            'id': 'm1',
            'body': 'La dérivée de x² est 2x.',
            'createdAt': '2026-10-27T10:00:00Z',
          }),
        ).chat('Quelle est la dérivée de x² ?');

        expect(texte, 'La dérivée de x² est 2x.');
      },
    );

    test('LE FIL EST GARDÉ, sinon l’assistant n’a aucune mémoire', () async {
      /*
       * **L'épreuve qui décide si l'assistant sert à quelque chose.**
       *
       * Le serveur accepte un `conversationId` et garde l'historique. Sans
       * lui, chaque message ouvre un fil neuf : « et pour la question 2 ? »
       * répond à côté, parce que le modèle n'a jamais vu la question 1.
       *
       * Ce serait une seconde version, plus subtile, du défaut qu'on corrige
       * — un assistant qui répond sans comprendre de quoi on parle.
       */
      final envoyes = <Map<String, dynamic>>[];
      final gateway = client((options) {
        envoyes.add(options.data as Map<String, dynamic>);
        return json({'conversationId': 'f1', 'body': 'réponse'});
      });

      await gateway.chat('premier');
      await gateway.chat('second');

      expect(envoyes.length, 2);
      expect(
        envoyes[0].containsKey('conversationId'),
        isFalse,
        reason: 'le premier message ouvre le fil, il ne peut pas en citer un',
      );
      expect(
        envoyes[1]['conversationId'],
        'f1',
        reason:
            'le second message n’envoie pas le fil : l’assistant repart de '
            'zéro à chaque question et ne comprend aucune suite',
      );
    });

    test('une réponse vide est dite, pas affichée', () async {
      // Une bulle blanche se lit comme un plantage. Et c'est arrivé : une
      // réponse tronquée par le modèle rend une chaîne vide.
      await expectLater(
        client((_) => json({'conversationId': 'f1', 'body': '   '})).chat('x'),
        throwsA(isA<AiException>()),
      );
    });
  });

  group('Les refus, et la question « ai-je été débité ? »', () {
    test('le message du serveur passe mot pour mot', () async {
      /*
       * Les trois refus du serveur sont précis et écrits pour être lus :
       * le plafond mensuel, la limite du jour, l'absence de clé. Deux disent
       * explicitement que rien n'a été débité — ce qui est la première
       * question qu'on se pose. « Échec » ferait réessayer le même geste.
       */
      try {
        await client(
          (options) => throw DioException.badResponse(
            statusCode: 429,
            requestOptions: options,
            response: Response<dynamic>(
              requestOptions: options,
              statusCode: 429,
              data: {
                'error':
                    'Vous avez atteint 3 messages aujourd’hui. '
                    'Le compteur repart demain.',
              },
            ),
          ),
        ).chat('x');
        fail('un refus doit lever');
      } on AiException catch (souci) {
        expect(souci.message, contains('Le compteur repart demain'));
      }
    });

    test('hors ligne : un message clair, et AUCUN débit annoncé', () async {
      /*
       * Demandé au §5 de la feuille de route : « État hors ligne : bouton
       * désactivé, message clair, **aucun débit** ». Rien n'est parti, donc
       * rien n'est compté, et il faut le dire — sinon on n'ose pas réessayer.
       */
      final sansServeur = ServeurAiGateway(
        dio: Dio(BaseOptions(baseUrl: '')),
        secours: _FauxLocal(),
      );

      try {
        await sansServeur.chat('x');
        fail('sans serveur, le chat doit lever');
      } on AiException catch (souci) {
        expect(souci.message, contains('débité'));
      }
    });

    test(
      'un délai de RÉCEPTION ne promet pas qu’il n’y a pas eu de débit',
      () async {
        /*
       * La distinction compte. Un délai à l'**envoi** veut dire que rien
       * n'est parti. Un délai à la **réception** veut dire que la question
       * est partie et que l'appel sera peut-être compté.
       *
       * Promettre « rien ne vous a été débité » dans le second cas serait un
       * mensonge sur de l'argent — exactement le genre dont on ne revient
       * pas.
       */
        try {
          await client(
            (options) => throw DioException.receiveTimeout(
              timeout: const Duration(seconds: 1),
              requestOptions: options,
            ),
          ).chat('x');
          fail('un délai doit lever');
        } on AiException catch (souci) {
          expect(souci.message, isNot(contains('débité')));
          expect(souci.message, contains('trop de temps'));
        }
      },
    );
  });

  group('Le quota', () {
    test('il vient du serveur, et ses chiffres ne sont pas retapés', () async {
      final quota = await client(
        (_) => json({'available': true, 'used': 1, 'limit': 3, 'remaining': 2}),
      ).quota();

      expect(quota.disponible, isTrue);
      expect(quota.restants, 2);
      expect(quota.limite, 3);
      expect(quota.ouvert, isTrue);
    });

    test('UN QUOTA ILLISIBLE NE FERME PAS l’assistant', () async {
      /*
       * Le sens de l'erreur décide. Fermer sur un quota qu'on n'a pas pu lire
       * empêcherait de poser une question à quelqu'un qui en a le droit.
       * Laisser passer fait au pire partir un appel que le serveur refusera
       * lui-même — et c'est lui qui tient la règle.
       *
       * `-1` veut dire « inconnu », et non « zéro ». Les confondre est
       * précisément la faute.
       */
      final quota = await client(
        (options) => throw DioException.connectionError(
          requestOptions: options,
          reason: 'injoignable',
        ),
      ).quota();

      expect(quota.restants, -1);
      expect(
        quota.ouvert,
        isTrue,
        reason:
            'un quota illisible ferme l’assistant : personne ne peut plus '
            'poser de question quand le réseau hésite',
      );
    });

    test('et zéro restant ferme, lui', () async {
      final quota = await client(
        (_) => json({'available': true, 'limit': 3, 'remaining': 0}),
      ).quota();
      expect(quota.ouvert, isFalse);
    });
  });

  group('Ce qui ne doit pas revenir', () {
    test('LA PHRASE ÉCRITE EN DUR N’EST PLUS CE QU’ON REÇOIT', () {
      /*
       * **L'épreuve la plus importante du fichier.**
       *
       * `DemoAiGateway.chat` rend « Les réponses écrites arriveront avec la
       * connexion au serveur ». Elle reste dans le dépôt — elle sert au
       * `flutter run` sans serveur — mais le fournisseur ne doit plus la
       * choisir quand une adresse d'API existe.
       */
      final providers = File(
        'lib/presentation/providers/feature_providers.dart',
      ).readAsStringSync();

      expect(providers, contains('ServeurAiGateway(dio: dio, secours: local)'));
      expect(
        providers,
        contains('if (dio.options.baseUrl.isEmpty) return local;'),
        reason:
            'la demonstration est choisie sans condition : l’assistant du '
            'telephone redevient simule, et sa reponse est une phrase ecrite '
            'en dur',
      );
    });

    test('et l’écran dit quand l’assistant est local', () {
      // `isDemo` etait declare dans l'interface et **jamais lu**. L'assistant
      // simule ne s'annoncait que dans sa propre reponse, a chaque message.
      final ecran = File(
        'lib/presentation/screens/assistant/assistant_screen.dart',
      ).readAsStringSync();
      expect(ecran, contains('ai?.isDemo ?? false'));
      expect(ecran, contains('les réponses sont fabriquées'));
    });

    test('la construction d’un cours reste locale, et c’est assumé', () {
      /*
       * Ce n'est pas un renoncement : le generateur fonctionne, il ecrit de
       * vrais fichiers Word et Excel, et il marche **sans reseau** — une
       * promesse du produit. Les routes serveur qui le remplaceraient
       * n'existent pas (feuille de route, §5 item 2).
       */
      final client = File(
        'lib/data/ai/serveur_ai_gateway.dart',
      ).readAsStringSync();
      expect(client, contains('_secours.buildCourse(brief, plan)'));
      expect(client, contains('_secours.outline(brief)'));
    });
  });
}

/// Un générateur local qui ne fait rien : seule la délégation est vérifiée.
class _FauxLocal implements AiGateway {
  @override
  bool get isDemo => true;

  @override
  Future<String> chat(String message) async =>
      throw StateError('le chat ne doit JAMAIS retomber sur le local');

  @override
  Future<CourseOutline> outline(CourseBrief brief) async =>
      throw UnimplementedError();

  @override
  Future<SavedCourse> buildCourse(
    CourseBrief brief,
    CourseOutline plan,
  ) async => throw UnimplementedError();

  @override
  Future<SavedCourse> improveCourse(
    String courseId,
    String instruction,
  ) async => throw UnimplementedError();

  @override
  Future<List<SavedCourse>> courses() async => const [];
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
