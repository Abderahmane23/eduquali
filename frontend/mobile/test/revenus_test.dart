import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/data/remote/revenus_api.dart';

/// Ce qu'un professeur a gagné vient du serveur, et les trois origines.
///
/// --- Le défaut, et le sens de son erreur ---------------------------------
///
/// Le tableau de bord lisait `videoCoursesRepository.earningsOf(id)` — la
/// table locale des achats de cours vidéo. Deux manques, et **les deux vont
/// dans le même sens** :
///
///   * une origine sur trois : les directs et les contrats avec un
///     établissement n'y figurent pas ;
///   * seulement cet appareil : un achat enregistré hors réseau, ou fait
///     depuis le site, non plus.
///
/// Le bandeau annonçait donc « GNF gagnés » avec un chiffre **plus bas que la
/// réalité**. Le sens compte : un chiffre trop bas sur ce qu'on doit à
/// quelqu'un n'est pas une imprécision, c'est une raison de ne plus faire
/// confiance au produit — et il n'a aucun moyen de vérifier.
void main() {
  /// Un client qui rend ce qu'on lui dit.
  RevenusApi client(ResponseBody Function(RequestOptions) repondre) {
    final dio = Dio(BaseOptions(baseUrl: 'https://exemple.test/api/v1'));
    dio.httpClientAdapter = _Adaptateur(repondre);
    return RevenusApi(dio);
  }

  ResponseBody json(Object corps, [int statut = 200]) =>
      ResponseBody.fromString(
        jsonEncode(corps),
        statut,
        headers: {
          Headers.contentTypeHeader: [Headers.jsonContentType],
        },
      );

  /// La forme que `GET /teacher/revenue` rend.
  Map<String, dynamic> reponse({
    int direct = 900000,
    int videos = 300000,
    int contrats = 1500000,
    int retire = 500000,
    int enCours = 200000,
    List<Map<String, dynamic>> retraits = const [],
  }) => {
    'earned': {
      'live': direct,
      'videos': videos,
      'contracts': contrats,
      'total': direct + videos + contrats,
    },
    'seats': 42,
    'purchases': 7,
    'paidOut': retire,
    'pending': enCours,
    'available': direct + videos + contrats - retire - enCours,
    'minimum': 50000,
    'payouts': retraits,
  };

  test('les trois origines sont lues, et leur somme', () async {
    final r = await client((_) => json(reponse())).lire();

    expect(r.direct, 900000);
    expect(r.videos, 300000);
    expect(r.contrats, 1500000);
    expect(r.total, 2700000);
    expect(
      r.total,
      r.direct + r.videos + r.contrats,
      reason:
          'le total ne correspond pas à ses parts : l’écran afficherait '
          'quatre chiffres dont un contredit les trois autres',
    );
  });

  test('un montant en virgule flottante ne lève pas', () async {
    /*
     * Un montant passé par JSON peut arriver en `double` — `50000.0`. Un
     * `as int` lèverait sur un chiffre parfaitement valable, et l'écran
     * afficherait « indisponible » pour un revenu qui existe.
     */
    final r = await client(
      (_) => json({
        'earned': {
          'live': 50000.0,
          'videos': 0,
          'contracts': 0,
          'total': 50000.0,
        },
        'available': 50000.0,
        'minimum': 50000,
      }),
    ).lire();

    expect(r.direct, 50000);
    expect(r.disponible, 50000);
  });

  test('un échec de lecture lève, et ne rend pas zéro', () async {
    /*
     * **L'épreuve qui compte.** Rendre zéro dirait à un professeur qu'il n'a
     * rien gagné. C'est le pire message possible, et il est faux.
     */
    await expectLater(
      client(
        (options) => throw DioException.connectionError(
          requestOptions: options,
          reason: 'injoignable',
        ),
      ).lire(),
      throwsA(isA<RevenusIndisponibles>()),
      reason:
          'un serveur injoignable rend zéro : l’écran annonce « 0 GNF gagnés » '
          'à quelqu’un qui a travaillé',
    );
  });

  test('le minimum vient du serveur, et n’est pas retapé', () async {
    /*
     * L'écran écrit « minimum N GNF » à partir de ce chiffre. Le retaper
     * ferait mentir la phrase le jour où le serveur change sa règle — et une
     * règle affichée qui ne vaut plus fait réessayer indéfiniment.
     */
    final r = await client((_) => json(reponse())).lire();
    expect(r.minimum, 50000);
  });

  test('une demande en cours se reconnaît, pour fermer le bouton', () async {
    /*
     * Une seule demande est permise à la fois, et c'est un index partiel en
     * base qui le tient. L'écran le lit pour désactiver le bouton plutôt que
     * de laisser quelqu'un appuyer et recevoir un refus.
     */
    final avec = await client(
      (_) => json(
        reponse(
          retraits: [
            {
              'id': 'p1',
              'amount': 100000,
              'method': 'ORANGE',
              'status': 'PENDING',
            },
          ],
        ),
      ),
    ).lire();
    expect(avec.uneDemandeEnCours, isTrue);

    final sans = await client(
      (_) => json(
        reponse(
          retraits: [
            {
              'id': 'p0',
              'amount': 100000,
              'method': 'ORANGE',
              'status': 'PAID',
            },
          ],
        ),
      ),
    ).lire();
    expect(sans.uneDemandeEnCours, isFalse);
  });

  test('la note d’un refus est transmise, pas avalée', () async {
    /*
     * « numéro introuvable », « compte non vérifié ». Sans elle, un refus est
     * un mur — et le professeur rappelle.
     */
    final r = await client(
      (_) => json(
        reponse(
          retraits: [
            {
              'id': 'p2',
              'amount': 100000,
              'method': 'MTN',
              'status': 'REJECTED',
              'note': 'Numéro introuvable chez MTN.',
            },
          ],
        ),
      ),
    ).lire();

    expect(r.retraits.single.note, 'Numéro introuvable chez MTN.');
  });

  test('le refus d’un retrait transmet la raison du serveur', () async {
    /*
     * Le serveur refuse pour une raison précise — solde insuffisant, demande
     * déjà en cours, minimum non atteint. « Demande impossible » ferait
     * réessayer le même geste.
     */
    try {
      await client(
        (options) => throw DioException.badResponse(
          statusCode: 409,
          requestOptions: options,
          response: Response<dynamic>(
            requestOptions: options,
            statusCode: 409,
            data: {'error': 'Une demande est déjà en cours.'},
          ),
        ),
      ).demanderUnRetrait(montant: 100000, methode: 'ORANGE');
      fail('un refus doit lever');
    } on RevenusIndisponibles catch (souci) {
      expect(souci.message, 'Une demande est déjà en cours.');
    }
  });

  group('Ce qui ne doit pas revenir', () {
    final providers = File(
      'lib/presentation/providers/feature_providers.dart',
    ).readAsStringSync();

    test('les gains ne se lisent plus dans la base locale', () {
      /*
       * `earningsOf` existe toujours sur le dépôt — l'atelier d'un professeur
       * s'en servait — mais **aucun fournisseur ne doit l'appeler** : il ne
       * voit qu'une origine sur trois, et seulement cet appareil.
       *
       * On lit le fichier **sans ses commentaires**, et c'est le point : le
       * commentaire qui explique ce retrait nomme la méthode retirée. Un garde
       * qui cherche le mot dans le fichier entier accuse donc sa propre
       * explication — et la seule façon de le calmer serait d'effacer
       * l'explication. Ce qu'on interdit, c'est un **appel**.
       */
      expect(
        sansCommentaires(providers),
        isNot(contains('.earningsOf(')),
        reason:
            'un fournisseur lit de nouveau les gains en local : le total '
            'affiché sera plus bas que la réalité, et personne ne le verra',
      );
      expect(providers, contains('revenusApiProvider).lire()'));
    });

    test('et le dépouillement des commentaires ne cache pas le code', () {
      /*
       * L'épreuve du garde précédent. S'il effaçait tout, il serait vert quel
       * que soit le code — exactement le genre de fausse sécurité que ce
       * fichier existe pour empêcher.
       */
      final depouille = sansCommentaires('''
// un appel en commentaire de ligne : a.earningsOf(x)
/// et en commentaire de documentation : b.earningsOf(x)
/* et en bloc : c.earningsOf(x) */
final vrai = d.earningsOf(id);
''');

      expect(depouille, contains('d.earningsOf(id)'));
      expect(depouille, isNot(contains('a.earningsOf')));
      expect(depouille, isNot(contains('b.earningsOf')));
      expect(depouille, isNot(contains('c.earningsOf')));
    });

    test('et le tableau de bord lit le total, pas une part', () {
      final ecran = File(
        'lib/presentation/screens/dashboards/teacher_dashboard.dart',
      ).readAsStringSync();

      expect(ecran, contains('revenus?.total ?? 0'));
      // L'atelier, lui, lit bien les ventes de cours vidéo seules : cette
      // carte répond à « combien mes cours m'ont rapporté », pas au total.
      final atelier = File(
        'lib/presentation/screens/catalog/catalog_page.dart',
      ).readAsStringSync();
      expect(atelier, contains('valueOrNull?.videos ?? 0'));
    });
  });
}

/// Un fichier Dart privé de ses commentaires.
///
/// Les blocs d'abord : un `/* … */` peut contenir un `//`, l'inverse non.
/// Pas de gestion des chaînes — aucun fichier de ce dépôt n'écrit `//` dans un
/// littéral, et un garde qui en avalerait un rendrait un faux négatif, pas un
/// faux positif.
String sansCommentaires(String source) => source
    .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
    .split('\n')
    .map((ligne) {
      final coupe = ligne.indexOf('//');
      return coupe < 0 ? ligne : ligne.substring(0, coupe);
    })
    .join('\n');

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
