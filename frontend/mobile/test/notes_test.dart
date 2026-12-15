import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/data/remote/devoirs_api.dart';

/// Les devoirs, les notes et les exercices.
///
/// --- Ce que ce fichier protège ------------------------------------------
///
/// Une note est la seule donnée de ce produit qu'un enfant demandera à revoir
/// dans six mois, et la seule qu'une famille contestera. Les trois façons de
/// lui mentir, par ordre de gravité :
///
///   1. **afficher zéro pour un vide** — « 0/20 de moyenne » à un élève qui
///      n'a pas encore été noté ;
///   2. **afficher une liste vide pour une lecture qui a échoué** — « aucune
///      note », et le parent ne sait pas s'il doit s'inquiéter du travail de
///      son enfant ou de son réseau ;
///   3. **afficher une note sans son barème** — « 15 » ne dit rien.
///
/// Chacune a son épreuve ci-dessous, et chacune a été vérifiée en
/// réintroduisant le défaut.
void main() {
  DevoirsApi client(ResponseBody Function(RequestOptions) repondre) {
    final dio = Dio(BaseOptions(baseUrl: 'https://exemple.test/api/v1'));
    dio.httpClientAdapter = _Adaptateur(repondre);
    return DevoirsApi(dio);
  }

  ResponseBody json(Object corps, [int statut = 200]) =>
      ResponseBody.fromString(
        jsonEncode(corps),
        statut,
        headers: {
          Headers.contentTypeHeader: [Headers.jsonContentType],
        },
      );

  group('Le bulletin d’une famille', () {
    test('la moyenne vient du serveur, avec le détail du calcul', () async {
      /*
       * 18/20 et 1/5 : le cas qui sépare les deux formules. Le serveur rend
       * 15,2 — le rapport des sommes — et le téléphone **ne recalcule rien**.
       * S'il recalculait, il ne verrait que les devoirs reçus.
       */
      final bulletins = await client(
        (_) => json({
          'students': [
            {
              'studentId': 's1',
              'name': 'Fatoumata',
              'teacherName': 'Mamadou Barry',
              'average': 15.2,
              'earned': 19,
              'outOf': 25,
              'grades': [
                {
                  'assignmentId': 'd1',
                  'title': 'Devoir 1',
                  'score': 18,
                  'maxScore': 20,
                  'kind': 'NOTE',
                },
                {
                  'assignmentId': 'd2',
                  'title': 'Interrogation',
                  'score': 1,
                  'maxScore': 5,
                  'kind': 'NOTE',
                },
              ],
            },
          ],
        }),
      ).bulletins();

      final eleve = bulletins.single;
      expect(eleve.moyenne, 15.2);
      expect(eleve.obtenu, 19);
      expect(eleve.sur, 25);
      expect(eleve.notes.length, 2);
    });

    test('chaque note garde son barème', () async {
      /*
       * Un barème perdu en route rendrait toutes les notes « sur 20 », et un
       * 1/5 s'afficherait « 1/20 ». L'élève passerait pour pire qu'il est —
       * et c'est exactement le sens d'erreur qu'on refuse.
       */
      final bulletins = await client(
        (_) => json({
          'students': [
            {
              'studentId': 's1',
              'name': 'Fatoumata',
              'average': 20,
              'earned': 5,
              'outOf': 5,
              'grades': [
                {'title': 'Interrogation', 'score': 5, 'maxScore': 5},
              ],
            },
          ],
        }),
      ).bulletins();

      expect(bulletins.single.notes.single.bareme, 5);
      expect(
        bulletins.single.notes.single.bareme,
        isNot(20),
        reason:
            'le barème retombe sur 20 par défaut : un 5/5 s’afficherait '
            '5/20, et un excellent élève passerait pour mauvais',
      );
    });

    test('UNE MOYENNE ABSENTE EST NULL, ET JAMAIS ZÉRO', () async {
      /*
       * **L'épreuve la plus importante du fichier.**
       *
       * Un élève sans aucune note n'a pas zéro de moyenne : il n'a pas encore
       * été noté. Un parent qui lit « 0,00 » le lundi matin appelle le
       * professeur ; celui qui lit « pas encore de moyenne » attend le
       * premier devoir.
       */
      final bulletins = await client(
        (_) => json({
          'students': [
            {
              'studentId': 's1',
              'name': 'Mamadou',
              'average': null,
              'earned': 0,
              'outOf': 0,
              'grades': <Map<String, dynamic>>[],
            },
          ],
        }),
      ).bulletins();

      expect(
        bulletins.single.moyenne,
        isNull,
        reason:
            'une moyenne absente devient 0 : l’écran annonce « 0/20 » à '
            'quelqu’un qui n’a jamais été noté',
      );
    });

    test(
      'et une lecture qui échoue lève, au lieu de rendre une liste vide',
      () async {
        /*
       * Une liste vide se dessine « aucun élève suivi », qui est un état
       * normal de ce produit. Le parent conclurait que le professeur ne l'a
       * pas ajouté, et appellerait l'école pour un problème de réseau.
       */
        await expectLater(
          client(
            (options) => throw DioException.connectionError(
              requestOptions: options,
              reason: 'injoignable',
            ),
          ).bulletins(),
          throwsA(isA<DevoirsIndisponibles>()),
          reason:
              'un serveur injoignable rend une liste vide, indistinguable '
              'd’une famille qui n’a aucun élève suivi',
        );
      },
    );
  });

  group('La correction d’un devoir', () {
    test('une copie non corrigée vaut null, et non zéro', () async {
      final copies = await client(
        (_) => json({
          'assignment': {'id': 'd1', 'title': 'Devoir 1', 'maxScore': 20},
          'grades': [
            {'studentId': 's1', 'name': 'Fatoumata', 'score': 14},
            {'studentId': 's2', 'name': 'Mamadou', 'score': null},
          ],
        }),
      ).copies('d1');

      expect(copies.copies[0].note, 14);
      expect(
        copies.copies[1].note,
        isNull,
        reason:
            '« pas encore corrigée » devient « a eu zéro » : la liste accuse '
            'un enfant que le professeur n’a pas encore lu',
      );
      // Et c'est ce chiffre qui fait travailler : il reste une copie.
      expect(copies.aCorriger, 1);
    });

    test('toute la classe est rendue, notée ou non', () async {
      // Un élève absent de la réponse serait un élève qu'on oublie de noter
      // sans jamais le remarquer.
      final copies = await client(
        (_) => json({
          'assignment': {'id': 'd1', 'title': 'D', 'maxScore': 20},
          'grades': [
            {'studentId': 's1', 'name': 'A', 'score': null},
            {'studentId': 's2', 'name': 'B', 'score': null},
            {'studentId': 's3', 'name': 'C', 'score': 12},
          ],
        }),
      ).copies('d1');

      expect(copies.copies.length, 3);
      expect(copies.aCorriger, 2);
    });

    test('un envoi vide ne part pas', () async {
      // Sans cette sortie, une requête partirait avec `grades: []`, que le
      // serveur refuse — et le professeur verrait une erreur pour n'avoir
      // rien saisi.
      var appele = false;
      final combien = await client((options) {
        appele = true;
        return json({'saved': 0});
      }).noter('d1', const []);

      expect(combien, 0);
      expect(appele, isFalse);
    });

    test('le refus du serveur est transmis mot pour mot', () async {
      /*
       * « Une note dépasse le barème du devoir » dit quoi corriger. « Échec »
       * ne dit rien, et le professeur réessaie le même geste.
       */
      try {
        await client(
          (options) => throw DioException.badResponse(
            statusCode: 400,
            requestOptions: options,
            response: Response<dynamic>(
              requestOptions: options,
              statusCode: 400,
              data: {'error': 'Une note depasse le bareme du devoir.'},
            ),
          ),
        ).noter('d1', const [NoteAPoser(eleveId: 's1', note: 22)]);
        fail('un refus doit lever');
      } on DevoirsIndisponibles catch (souci) {
        expect(souci.message, 'Une note depasse le bareme du devoir.');
      }
    });
  });

  group('Un exercice', () {
    test('sa forme décide de son type, et le corps l’envoie ainsi', () async {
      /*
       * Il n'y a pas de bascule « devoir / exercice » : on choisit une forme.
       * Une bascule séparée permettrait les deux incohérences que le serveur
       * et la base refusent, et le professeur découvrirait le refus après
       * avoir tout rempli.
       */
      Map<String, dynamic>? envoye;
      await client((options) {
        envoye = options.data as Map<String, dynamic>;
        return json({'id': 'd1', 'title': 'Exo', 'maxScore': 10});
      }).creer(
        titre: 'Exo',
        bareme: 10,
        exercice: TypeDExercice.cartesAApparier,
      );

      expect(envoye!['kind'], 'EXERCISE');
      expect(envoye!['exerciseKind'], 'MATCH_CARDS');
      // Le gabarit part nommé, et non `{}` : un squelette anonyme ne dirait
      // pas ce qui manque le jour où quelqu'un reprend ce travail.
      expect((envoye!['content'] as Map)['pairs'], isEmpty);
      expect((envoye!['content'] as Map)['version'], 1);
    });

    test('sans forme, c’est un devoir, et aucune forme ne part', () async {
      Map<String, dynamic>? envoye;
      await client((options) {
        envoye = options.data as Map<String, dynamic>;
        return json({'id': 'd1', 'title': 'Devoir', 'maxScore': 20});
      }).creer(titre: 'Devoir');

      expect(envoye!['kind'], 'NOTE');
      expect(
        envoye!.containsKey('exerciseKind'),
        isFalse,
        reason:
            'un devoir ordinaire part avec une forme d’exercice : la base le '
            'refuse par contrainte, et le professeur verra un 500',
      );
    });

    test('et les deux formes demandées se relisent', () {
      expect(
        TypeDExercice.depuisLeCode('MATCH_CARDS'),
        TypeDExercice.cartesAApparier,
      );
      expect(
        TypeDExercice.depuisLeCode('MULTIPLE_CHOICE'),
        TypeDExercice.choixMultiple,
      );
      expect(TypeDExercice.depuisLeCode('AUTRE_CHOSE'), isNull);
      expect(TypeDExercice.depuisLeCode(null), isNull);
    });
  });

  group('Ce que les écrans doivent dire', () {
    final bulletin = File(
      'lib/presentation/screens/notes/bulletin_page.dart',
    ).readAsStringSync();
    final apercu = File(
      'lib/presentation/screens/notes/exercice_apercu.dart',
    ).readAsStringSync();

    test('le bulletin distingue « pas encore noté » de « zéro »', () {
      expect(bulletin, contains('Pas encore de moyenne'));
      expect(bulletin, contains('if (moyenne == null)'));
    });

    test('il affiche le dénominateur de la moyenne, et son calcul', () {
      // « 13,75 » seul invite à le lire sur 100 ; et une moyenne pondérée ne
      // tombe pas sur la moyenne des notes qu'un parent ferait de tête, donc
      // le détail explique l'écart au lieu de le laisser croire faux.
      expect(bulletin, contains("'/ 20'"));
      expect(bulletin, contains('points sur'));
    });

    test('un échec de lecture ne se lit pas « aucune note »', () {
      expect(
        bulletin,
        contains('elles n’ont pas pu être lues'),
        reason:
            'l’écran d’erreur ne lève pas l’ambiguïté : « indisponible » se '
            'lit « il n’a pas de notes »',
      );
    });

    test('l’état vide dit comment on entre dans la liste', () {
      // Une famille ne peut pas s'y ajouter elle-même : c'est le professeur
      // qui inscrit son numéro. Sans cette phrase, l'écran ressemble à une
      // fonction en panne.
      expect(bulletin, contains('dès qu’un professeur vous ajoute'));
    });

    test('le partage joint l’identifiant, et non une copie de l’énoncé', () {
      /*
       * Recopier l'énoncé dans le message en ferait deux versions, dont une
       * se figerait le jour où le professeur le corrige. L'élève travaillerait
       * sur l'ancienne, et personne ne saurait laquelle il a vue.
       */
      final chat = File('lib/data/remote/chat_api.dart').readAsStringSync();
      expect(chat, contains("'assignmentId': ?exerciceId"));
      expect(chat, contains('class ExerciceJoint'));

      final correction = File(
        'lib/presentation/screens/notes/correction_page.dart',
      ).readAsStringSync();
      expect(correction, contains('exerciceId: devoir.id'));
    });

    test('et on ne partage que pour un exercice', () {
      /*
       * Un devoir fait sur papier n'a rien à envoyer dans le groupe : le
       * bouton mènerait à un message qui annonce un exercice qui n'existe
       * pas, et quinze familles le recevraient.
       */
      final correction = File(
        'lib/presentation/screens/notes/correction_page.dart',
      ).readAsStringSync();
      expect(
        correction,
        contains('if (devoir?.estUnExercice ?? false)'),
        reason:
            'le bouton de partage s’affiche pour un devoir sur papier : il '
            'annoncerait à la classe un exercice qui n’existe pas',
      );
    });

    test('l’aperçu d’un exercice annonce qu’il est factice', () {
      /*
       * Sans cette bannière, un professeur partagerait l'exercice dans le
       * groupe, ses élèves ouvriraient une page qui ne fait rien, et il en
       * conclurait que le produit est cassé — devant sa classe.
       */
      expect(
        apercu,
        contains('Son contenu se saisira dans'),
        reason:
            'l’aperçu ne se présente plus comme un bouchon : il sera pris '
            'pour un exercice jouable',
      );
    });
  });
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
