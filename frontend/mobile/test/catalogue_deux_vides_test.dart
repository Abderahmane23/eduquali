import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/data/remote/catalogue_api.dart';

/// Une étagère vide et une requête qui a échoué ne sont pas la même chose.
///
/// --- Le défaut, et ce qui le rend exemplaire ------------------------------
///
/// `CatalogueApi._get` rendait `null` pour **tout** : serveur absent, hors
/// ligne, délai dépassé, 500, 404. `vitrine()` en faisait une liste vide, et
/// l'écran affichait « aucun cours » — mot pour mot ce qu'il affiche quand le
/// serveur répond qu'il n'y en a pas.
///
/// Signalé le 24/10 : « no videos appears in the catalogue ». Pendant ce
/// temps, `GET /courses` rendait trois cours, titres et prix compris.
///
/// Ce qui coûtait le plus n'était pas le bogue. `catalog_page.dart` portait
/// **déjà** la bonne phrase — une branche `error:` qui dit « Catalogue
/// indisponible — Réessayez dans un instant ». Elle ne pouvait jamais
/// s'afficher, parce que l'information avait été jetée trois couches plus
/// bas. Le `catch (_) { return null; }` d'une fonction utilitaire a rendu
/// muet un écran qui savait parler.
///
/// C'est la forme de panne que ce dépôt produit le plus souvent : **un échec
/// qui ressemble à un état normal.** Un 200 qui rend `index.html`, un
/// `PENDING` qui n'avance pas, un compteur bloqué à zéro, et maintenant une
/// étagère vide qui a l'air complète.
void main() {
  /// Un client dont on choisit la réponse.
  CatalogueApi client(ResponseBody Function(RequestOptions) repondre) {
    final dio = Dio(BaseOptions(baseUrl: 'https://exemple.test/api/v1'));
    dio.httpClientAdapter = _Adaptateur(repondre);
    return CatalogueApi(dio);
  }

  test(
    'le serveur répond « aucun cours » : la liste est vide, sans erreur',
    () async {
      final vitrine = await client(
        (_) => ResponseBody.fromString(
          '{"courses":[]}',
          200,
          headers: {
            Headers.contentTypeHeader: [Headers.jsonContentType],
          },
        ),
      ).vitrine();

      expect(vitrine, isEmpty);
    },
  );

  test(
    'le serveur est injoignable : ça lève, et ça ne rend pas une liste vide',
    () async {
      /*
     * **L'épreuve qui compte.** Avant le 25/10, cet appel rendait `[]` et
     * l'écran disait « aucun cours » à quelqu'un dont le catalogue était
     * plein.
     */
      await expectLater(
        client(
          (options) => throw DioException.connectionError(
            requestOptions: options,
            reason: 'injoignable',
          ),
        ).vitrine(),
        throwsA(isA<CatalogueIndisponible>()),
        reason:
            'un serveur injoignable redonne une liste vide : l’écran affirmera '
            'de nouveau qu’il n’y a aucun cours',
      );
    },
  );

  test('un délai dépassé le dit autrement qu’un refus', () async {
    /*
     * Deux phrases, parce que les deux ne mènent pas au même geste :
     * patienter, ou vérifier son réseau. Une exception sans message aurait
     * forcé l'écran à en inventer une seule.
     */
    try {
      await client(
        (options) => throw DioException.receiveTimeout(
          timeout: const Duration(seconds: 3),
          requestOptions: options,
        ),
      ).vitrine();
      fail('un délai dépassé doit lever');
    } on CatalogueIndisponible catch (souci) {
      expect(souci.message, contains('temps'));
    }
  });

  test('un 404 reste un `null`, et c’est le seul', () async {
    /*
     * La fiche d'un cours supprimé n'est pas une panne : l'écran dit
     * « introuvable » et propose le catalogue. Confondre ce cas avec les
     * autres aurait juste déplacé le défaut d'un cran.
     */
    final fiche = await client(
      (options) => throw DioException.badResponse(
        statusCode: 404,
        requestOptions: options,
        response: Response<dynamic>(requestOptions: options, statusCode: 404),
      ),
    ).fiche('vc_inexistant');

    expect(fiche, isNull);
  });

  verifierLaPage();

  test('et sans serveur configuré, ça lève aussi', () async {
    /*
     * Le cas d'un APK construit sans `--dart-define=ACALIA_API`. Il rendait
     * `null`, donc une liste vide, donc « aucun cours » : c'est exactement
     * comment les APK 1.13.0 et 1.14.0 ont été livrés et annoncés comme
     * courants alors qu'ils ne parlaient à aucun serveur.
     */
    final nu = CatalogueApi(Dio(BaseOptions(baseUrl: '')));
    await expectLater(
      nu.vitrine(),
      throwsA(isA<CatalogueIndisponible>()),
      reason: 'un APK sans serveur affiche un catalogue vide en silence',
    );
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

/// Le client demande une page, et il dit laquelle.
///
/// `GET /courses` rend vingt cours quand on ne demande rien. L'écran les
/// affiche tous dans une liste sans défilement paginé : un client muet
/// perdrait donc le vingt-et-unième cours **en silence**, et un professeur
/// qui a payé et publié ne figurerait nulle part.
///
/// C'est le piège que la pagination vient de créer, et il se garde ici parce
/// que c'est le client qui en porte la contrepartie.
void verifierLaPage() {
  test('la vitrine demande explicitement sa taille de page', () async {
    late Map<String, dynamic> parametres;

    final dio = Dio(BaseOptions(baseUrl: 'https://exemple.test/api/v1'));
    dio.httpClientAdapter = _Adaptateur((options) {
      parametres = Map<String, dynamic>.from(options.queryParameters);
      return ResponseBody.fromString(
        '{"courses":[],"nextBefore":null}',
        200,
        headers: {
          Headers.contentTypeHeader: [Headers.jsonContentType],
        },
      );
    });

    await CatalogueApi(dio).vitrine();

    expect(
      parametres['limit'],
      CatalogueApi.pageDeLaVitrine,
      reason:
          'la vitrine ne demande plus de taille de page : le serveur en rend '
          'vingt, et les cours suivants disparaissent sans un mot',
    );
    expect(
      CatalogueApi.pageDeLaVitrine,
      lessThanOrEqualTo(100),
      reason:
          'au-dela du plafond du serveur (PAGE_MAX), il rogne sans le dire — '
          'ce qui ramene exactement le defaut',
    );
  });
}
