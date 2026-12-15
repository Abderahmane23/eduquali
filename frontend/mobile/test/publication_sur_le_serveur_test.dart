import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/data/remote/cours_video_api.dart';

/// Publier un cours vidéo : sur le serveur, et dans le bon ordre.
///
/// --- Le défaut, et son ampleur -------------------------------------------
///
/// `_publish()` écrivait le cours et ses chapitres dans la **base locale**,
/// avec les chemins des fichiers sur l'appareil. **Aucun appel réseau.**
///
/// Un cours publié depuis le téléphone n'existait donc que sur ce téléphone :
/// aucune famille ne le voyait, personne ne pouvait l'acheter, et son auteur
/// ne le retrouvait pas — son catalogue lit le serveur.
///
/// Mesuré en base avant la correction : **25 éléments de cours, aucun avec un
/// fichier**, et les 25 venaient du site. Le téléphone n'avait jamais rien
/// envoyé — alors que c'est l'APK qui circule de main en main.
void main() {
  late Directory dossier;

  setUp(() async {
    dossier = await Directory.systemTemp.createTemp('eduquali_video');
  });

  tearDown(() async {
    if (dossier.existsSync()) await dossier.delete(recursive: true);
  });

  /// Un faux serveur qui note tout ce qu'on lui envoie.
  ({CoursVideoApi api, List<String> appels, List<String> depots}) serveur({
    int statutDepot = 200,
    int statutConfirmation = 200,
  }) {
    final appels = <String>[];
    final depots = <String>[];

    final dio = Dio(BaseOptions(baseUrl: 'https://exemple.test/api/v1'));
    dio.httpClientAdapter = _Adaptateur((options) {
      appels.add('${options.method} ${options.path}');

      if (options.path == '/courses') {
        return _json({
          'id': 'c1',
          'status': 'DRAFT',
          'chapters': [
            {'id': 'ch1', 'title': 'Chapitre 1'},
            {'id': 'ch2', 'title': 'Chapitre 2'},
          ],
        });
      }
      if (options.path == '/courses/items') {
        final corps = options.data as Map<String, dynamic>;
        depots.add('${corps['chapterId']}:${corps['title']}');
        return _json({
          'id': 'it${depots.length}',
          'uploadUrl': 'https://stockage.test/depot/${depots.length}',
        });
      }
      if (options.path.endsWith('/uploaded')) {
        if (statutConfirmation != 200) {
          throw DioException.badResponse(
            statusCode: statutConfirmation,
            requestOptions: options,
            response: Response<dynamic>(
              requestOptions: options,
              statusCode: statutConfirmation,
              data: {'error': 'Element introuvable.'},
            ),
          );
        }
        return _json({'id': 'it1', 'status': 'READY'});
      }
      return _json({'ok': true});
    });

    return (api: CoursVideoApi(dio), appels: appels, depots: depots);
  }

  /// Le dépôt direct au stockage, qui n'est pas le `Dio` de l'application.
  ///
  /// `CoursVideoApi` en construit un neuf exprès : l'adresse de dépôt est
  /// signée et porte son autorisation dans ses paramètres. Y ajouter notre
  /// en-tête `Authorization` fait refuser la requête par le stockage, qui
  /// calcule sa signature sur les en-têtes.
  ///
  /// On ne peut donc pas l'intercepter ici — et c'est la preuve que la
  /// séparation existe. L'épreuve du dépôt lui-même se fait sur l'appareil.

  /// Un fichier de la taille voulue, **sans l'allouer en memoire**.
  ///
  /// `List.filled(600 * 1024 * 1024, 0)` demandait cinq gigaoctets au tas et
  /// tuait l'epreuve. On ouvre, on se place a la fin, on ecrit un octet : le
  /// systeme de fichiers fait le reste, et `length()` rend la bonne valeur —
  /// qui est la seule chose que le code mesure.
  Future<File> uneVideo({int octets = 1024}) async {
    final f = File('${dossier.path}/cours.mp4');
    final acces = await f.open(mode: FileMode.write);
    await acces.setPosition(octets - 1);
    await acces.writeByte(0);
    await acces.close();
    return f;
  }

  group('La création d’un cours', () {
    test(
      'elle part au serveur, et rend les identifiants de chapitre',
      () async {
        final s = serveur();
        final cree = await s.api.creer(
          titre: 'Les limites',
          matiereId: 'math',
          niveauIds: ['tle'],
          prix: 50000,
          chapitres: [
            (titre: 'Chapitre 1', description: null),
            (titre: 'Chapitre 2', description: 'La suite'),
          ],
        );

        expect(s.appels, contains('POST /courses'));
        expect(cree.id, 'c1');
        // `DRAFT`, et c'est le point : un cours ne naît pas en vente.
        expect(cree.statut, 'DRAFT');
        expect(
          cree.chapitres.map((c) => c.id).toList(),
          ['ch1', 'ch2'],
          reason:
              'les identifiants de chapitre viennent du serveur et ne peuvent '
              'pas être devinés : sans eux, aucune vidéo ne sait où aller',
        );
      },
    );

    test('sans serveur, elle refuse et dit pourquoi', () async {
      final sansRien = CoursVideoApi(Dio(BaseOptions(baseUrl: '')));
      await expectLater(
        sansRien.creer(
          titre: 'x',
          matiereId: 'math',
          niveauIds: ['tle'],
          prix: 1,
          chapitres: [(titre: 'c', description: null)],
        ),
        throwsA(
          isA<DepotImpossible>().having(
            (e) => e.message,
            'message',
            contains('vos élèves'),
          ),
        ),
      );
    });
  });

  group('Le dépôt d’une vidéo', () {
    test('un fichier trop lourd est refusé AVANT l’envoi', () async {
      /*
       * Le serveur refuse aussi — `sizeBytes` est borné à 600 Mo dans son
       * schéma. Mais il refuse **après** que la personne a attendu la fin
       * d'un envoi de 700 Mo sur une connexion guinéenne.
       *
       * Et le message dit quoi faire : découper en deux chapitres.
       */
      final s = serveur();
      final gros = await uneVideo(octets: CoursVideoApi.poidsMax + 1);

      try {
        await s.api.deposerUneVideo(
          chapitreId: 'ch1',
          titre: 'Vidéo 1',
          fichier: gros,
        );
        fail('un fichier trop lourd doit être refusé');
      } on DepotImpossible catch (refus) {
        expect(refus.message, contains('600 Mo'));
        expect(refus.message, contains('deux chapitres'));
      }

      expect(
        s.appels,
        isEmpty,
        reason: 'une requête est partie malgré le refus : l’attente a eu lieu',
      );
    });

    test('un format inconnu est refusé, et nommé', () async {
      final s = serveur();
      final mauvais = File('${dossier.path}/cours.avi');
      await mauvais.writeAsBytes([0, 1, 2]);

      await expectLater(
        s.api.deposerUneVideo(chapitreId: 'ch1', titre: 'x', fichier: mauvais),
        throwsA(
          isA<DepotImpossible>().having(
            (e) => e.message,
            'message',
            contains('MP4'),
          ),
        ),
      );
      expect(s.appels, isEmpty);
    });

    test('un fichier vide est refusé', () async {
      // Il arrive : un enregistrement interrompu laisse un fichier de zéro
      // octet, et le serveur le refuserait avec « sizeBytes must be positive ».
      final s = serveur();
      final vide = File('${dossier.path}/cours.mp4');
      await vide.writeAsBytes([]);

      await expectLater(
        s.api.deposerUneVideo(chapitreId: 'ch1', titre: 'x', fichier: vide),
        throwsA(isA<DepotImpossible>()),
      );
      expect(s.appels, isEmpty);
    });
  });

  group('Ce qui ne doit pas revenir', () {
    final ecran = File(
      'lib/presentation/screens/catalog/course_form_page.dart',
    ).readAsStringSync();

    /// Le fichier privé de ses commentaires : ceux-ci **nomment** la méthode
    /// retirée pour expliquer pourquoi elle l'est, et un garde qui cherche le
    /// mot accuserait sa propre explication.
    String sansCommentaires(String code) => code
        .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
        .split('\n')
        .map((l) {
          final c = l.indexOf('//');
          return c < 0 ? l : l.substring(0, c);
        })
        .join('\n');

    test('L’ÉCRAN NE PUBLIE PLUS DANS LA BASE LOCALE', () {
      /*
       * **L'épreuve qui compte.** `videoCoursesRepository.create()` existe
       * toujours — le lecteur et le cache lisent ces tables — mais l'écran de
       * publication ne doit plus l'appeler.
       *
       * Sans ce garde, quelqu'un la rebranche et le défaut revient : un cours
       * publié que personne ne voit, et **aucune erreur** pour le dire.
       */
      final code = sansCommentaires(ecran);
      expect(
        code,
        isNot(contains('videoCoursesRepositoryProvider)\n          .create(')),
        reason: 'la publication est repassée par la base locale',
      );
      expect(
        code,
        isNot(contains('.writeChapters(')),
        reason:
            'les chapitres sont réécrits en local : le serveur n’en saura rien',
      );
    });

    test('et elle passe par le serveur, dans l’ordre', () {
      final code = sansCommentaires(ecran);
      expect(code, contains('coursVideoApiProvider'));
      expect(code, contains('api.creer('));
      expect(code, contains('api.deposerUneVideo('));
      expect(code, contains('api.publier(cree.id)'));

      /*
       * L'ordre, vérifié par position. Publier avant le dépôt mettrait un
       * cours **en vente et vide** — et c'est l'erreur naturelle, parce que
       * « publier » se lit comme la dernière chose à coder.
       */
      expect(
        code.indexOf('api.deposerUneVideo('),
        lessThan(code.indexOf('api.publier(')),
        reason:
            'la mise en vente arrive avant le dépôt des vidéos : le cours '
            'sera en vente et vide',
      );
    });

    test('l’avancement est affiché pendant l’envoi', () {
      /*
       * Un envoi de 400 Mo sur une connexion guinéenne ressemble à un écran
       * figé. Et ce qu'on fait devant un écran figé, c'est le quitter — ce qui
       * **interrompt l'envoi**.
       */
      expect(ecran, contains('LinearProgressIndicator(value: _avancement)'));
      expect(ecran, contains('avancement: (part)'));
    });
  });
}

ResponseBody _json(Object corps) => ResponseBody.fromString(
  jsonEncode(corps),
  200,
  headers: {
    Headers.contentTypeHeader: [Headers.jsonContentType],
  },
);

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
