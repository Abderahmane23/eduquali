import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/data/remote/cours_video_api.dart';

/// A2 : le dépôt d'une vidéo, en parties, qui reprend après une coupure.
///
/// --- Ce que cette épreuve tient, et pourquoi ---------------------------
///
/// Elle rejoue le dépôt contre un faux serveur et vérifie l'**ordre des
/// appels**. C'est là que tout se joue :
///
///   * une partie envoyée sans que son étiquette soit notée est une partie
///     perdue — le recollage échouera, et après vingt minutes de ligne ;
///   * une partie déjà confirmée et renvoyée quand même, c'est la reprise qui
///     ne reprend pas : on repaie le transfert complet ;
///   * un recollage appelé avant la dernière partie produit un fichier troué,
///     qui se lit jusqu'au trou.
///
/// Aucun de ces trois ne lève quoi que ce soit en production.
void main() {
  /// Un fichier de 12 Mio : trois parties, dont la dernière de 2 Mio.
  late File fichier;

  setUp(() {
    fichier = File(
      '${Directory.systemTemp.path}/eduquali-essai-12mio.mp4',
    );
    fichier.writeAsBytesSync(List.filled(12 * 1024 * 1024, 7));
  });

  tearDown(() {
    if (fichier.existsSync()) fichier.deleteSync();
  });

  /// Deux Dio qui notent les appels et répondent ce qu'on leur dit.
  ///
  /// Le premier parle au Worker, le second au stockage — et c'est pour
  /// pouvoir poser le second que `CoursVideoApi` le prend en paramètre.
  ///
  /// `done` est la liste des parties que le serveur annonce déjà confirmées :
  /// c'est le seul levier de la reprise.
  (CoursVideoApi, List<String>) faux({List<int> done = const []}) {
    final appels = <String>[];

    final worker = Dio(BaseOptions(baseUrl: 'https://essai.eduquali'));
    worker.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          appels.add('${options.method} ${options.path}');

          final Map<String, dynamic> corps;
          if (options.path.endsWith('/courses/items')) {
            corps = {'id': 'item-1', 'uploadUrl': 'https://r2.essai/bloc'};
          } else if (options.path.endsWith('/envoi')) {
            corps = {'uploadId': 'ENVOI-1', 'parts': 3, 'done': done};
          } else if (options.path.contains('/envoi/parties/')) {
            corps = {'url': 'https://r2.essai/partie'};
          } else {
            corps = {'ok': true};
          }

          handler.resolve(
            Response(requestOptions: options, statusCode: 200, data: corps),
          );
        },
      ),
    );

    final stockage = Dio();
    stockage.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          /*
           * Le flux est drainé avant de répondre.
           *
           * Sans cela, `openRead` reste ouvert et le fichier d'essai ne se
           * supprime pas sous Windows — le `tearDown` échoue, et l'erreur
           * parle d'un fichier verrouillé, pas de ce test.
           */
          final data = options.data;
          if (data is Stream<List<int>>) await data.drain<void>();

          handler.resolve(
            Response(
              requestOptions: options,
              statusCode: 200,
              // L'étiquette, guillemets compris : c'est la forme que R2 rend,
              // et c'est elle que le client doit transmettre telle quelle.
              headers: Headers.fromMap({
                'etag': ['"etiquette-${options.path}"'],
              }),
            ),
          );
        },
      ),
    );

    return (CoursVideoApi(worker, versLeStockage: stockage), appels);
  }

  group('L’ENVOI EN PARTIES', () {
    test('une partie envoyée est aussitôt notée', () async {
      /*
       * L'ordre qui compte. Une partie envoyée au stockage et non notée au
       * serveur est une partie perdue : son étiquette n'existe nulle part, et
       * le recollage échouera — après avoir payé le transfert.
       */
      final (api, appels) = faux();
      
      await api.deposerUneVideo(
        chapitreId: 'ch-1',
        titre: 'Les fonctions affines',
        fichier: fichier,
      );

      // Les trois parties, chacune suivie de sa confirmation.
      for (var n = 1; n <= 3; n++) {
        final demande = appels.indexOf(
          'GET /courses/items/item-1/envoi/parties/$n',
        );
        final note = appels.indexOf(
          'PUT /courses/items/item-1/envoi/parties/$n',
        );
        expect(demande, greaterThan(-1), reason: 'la partie $n n’est pas demandée');
        expect(
          note,
          greaterThan(demande),
          reason: 'la partie $n est envoyée mais jamais notée',
        );
      }
    });

    test('ET LE RECOLLAGE VIENT APRÈS LA DERNIÈRE', () async {
      /*
       * Un recollage appelé trop tôt produit un fichier troué. R2 recolle ce
       * qu'on lui donne : la vidéo se lit jusqu'au trou, et personne ne
       * s'aperçoit de rien avant qu'un élève la regarde.
       */
      final (api, appels) = faux();
      await api.deposerUneVideo(
        chapitreId: 'ch-1',
        titre: 'Les fonctions affines',
        fichier: fichier,
      );

      final fermeture = appels.indexOf(
        'POST /courses/items/item-1/envoi/fermer',
      );
      final derniereNote = appels.indexOf(
        'PUT /courses/items/item-1/envoi/parties/3',
      );

      expect(fermeture, greaterThan(-1), reason: 'le recollage n’est pas appelé');
      expect(
        fermeture,
        greaterThan(derniereNote),
        reason: 'le recollage part avant la dernière partie : fichier troué',
      );
    });
  });

  group('LA REPRISE', () {
    test('elle saute les parties déjà confirmées', () async {
      /*
       * Le cœur d'A2. Le serveur annonce que les parties 1 et 2 sont faites ;
       * seule la 3 doit repartir.
       *
       * Sans cela, la « reprise » renvoie tout : on repaie vingt minutes de
       * ligne, et le professeur conclut que l'application ne reprend pas.
       */
      final (api, appels) = faux(done: [1, 2]);
      await api.deposerUneVideo(
        chapitreId: 'ch-1',
        titre: 'Les fonctions affines',
        fichier: fichier,
      );

      expect(
        appels,
        isNot(contains('GET /courses/items/item-1/envoi/parties/1')),
        reason: 'la partie 1 est renvoyée alors qu’elle était confirmée',
      );
      expect(
        appels,
        isNot(contains('GET /courses/items/item-1/envoi/parties/2')),
      );
      expect(appels, contains('GET /courses/items/item-1/envoi/parties/3'));
    });

    test('et tout confirmé ne renvoie rien, mais recolle', () async {
      /*
       * Le cas de la coupure juste avant le recollage : tout est chez
       * l'hébergeur, rien n'est assemblé. Ne rien faire laisserait le fichier
       * payé et inutilisable ; renvoyer les parties doublerait la facture.
       */
      final (api, appels) = faux(done: [1, 2, 3]);
      await api.deposerUneVideo(
        chapitreId: 'ch-1',
        titre: 'Les fonctions affines',
        fichier: fichier,
      );

      expect(
        appels.where((a) => a.contains('/envoi/parties/')),
        isEmpty,
        reason: 'des parties déjà confirmées sont renvoyées',
      );
      expect(appels, contains('POST /courses/items/item-1/envoi/fermer'));
    });
  });

  group('L’avancement', () {
    test('il se compte en parties confirmées, pas en octets partis', () async {
      /*
       * Une partie en vol peut encore échouer. Compter les octets partis
       * ferait reculer la barre à chaque échec — et une barre qui recule est
       * pire qu'une barre qui attend : elle fait croire à une panne.
       */
      final (api, _) = faux();
      final vus = <double>[];

      await api.deposerUneVideo(
        chapitreId: 'ch-1',
        titre: 'Les fonctions affines',
        fichier: fichier,
        avancement: vus.add,
      );

      expect(vus, [closeTo(1 / 3, 0.001), closeTo(2 / 3, 0.001), 1.0]);

      // Et il ne recule jamais.
      for (var i = 1; i < vus.length; i++) {
        expect(vus[i], greaterThanOrEqualTo(vus[i - 1]));
      }
    });
  });
}
