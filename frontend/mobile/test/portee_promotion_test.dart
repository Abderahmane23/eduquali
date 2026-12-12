import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/data/remote/promotions_api.dart';

/// Privé par défaut, des trois côtés.
///
/// --- Pourquoi ce défaut-là, et pas l'autre --------------------------------
///
/// Un défaut qui publie se découvre toujours trop tard. Une école qui partage
/// un conseil de classe à ses parents n'a pas demandé que la ville entière le
/// lise — et une fois lu, c'est lu. Un défaut qui cache se découvre tout de
/// suite — « pourquoi personne ne le voit ? » — et se corrige d'un geste.
///
/// --- Pourquoi trois épreuves pour un booléen -----------------------------
///
/// Parce que trois endroits portent ce défaut, et qu'**un seul qui se
/// tromperait suffirait à publier** :
///
///   1. la colonne, `default 'PRIVATE'` (migration 0046) ;
///   2. le schéma de la route, `.default('PRIVATE')` ;
///   3. cet écran, `_publique = false`.
///
/// Les trois sont redondants à dessein. Une valeur sûre répétée coûte trois
/// lignes ; une valeur sûre supposée coûte une fuite.
void main() {
  /// Ce que le client envoie réellement, capté sur le fil.
  Future<Map<String, dynamic>> corpsEnvoye({bool? publique}) async {
    late Map<String, dynamic> vu;

    final dio = Dio(BaseOptions(baseUrl: 'https://exemple.test/api/v1'));
    dio.httpClientAdapter = _Adaptateur((options) {
      vu = Map<String, dynamic>.from(options.data as Map);
      return ResponseBody.fromString(
        '{"id":"promo_1"}',
        200,
        headers: {
          Headers.contentTypeHeader: [Headers.jsonContentType],
        },
      );
    });

    final api = PromotionsApi(dio);
    if (publique == null) {
      await api.publier(titre: 'Rentrée', cles: ['k1']);
    } else {
      await api.publier(titre: 'Rentrée', cles: ['k1'], publique: publique);
    }
    return vu;
  }

  test('sans rien demander, c’est privé', () async {
    /*
     * **L'épreuve qui compte.** Un appelant qui oublie le paramètre ne doit
     * pas publier. C'est le cas le plus probable : un troisième écran qui
     * réutilisera `publier()` dans six mois.
     */
    final corps = await corpsEnvoye();
    expect(
      corps['visibility'],
      'PRIVATE',
      reason:
          'un appel qui ne précise rien publie : tout code qui réutilisera '
          'cette méthode exposera l’événement sans l’avoir voulu',
    );
  });

  test('et la portée demandée est bien celle qui part', () async {
    expect((await corpsEnvoye(publique: true))['visibility'], 'PUBLIC');
    expect((await corpsEnvoye(publique: false))['visibility'], 'PRIVATE');
  });

  test('l’écran part de privé, lui aussi', () {
    /*
     * Lu dans la source : l'état initial d'un `StatefulWidget` ne se rend pas
     * sans monter l'écran entier, qui demande un établissement connecté et
     * des images déposées. Ce qu'on garde ici, c'est la valeur du champ — la
     * seule chose qui décide.
     */
    final ecran = File(
      'lib/presentation/screens/catalog/promotion_form_page.dart',
    ).readAsStringSync();

    expect(ecran, contains('bool _publique = false;'));
    expect(ecran, contains('publique: _publique,'));
    expect(
      ecran,
      isNot(contains('bool _publique = true')),
      reason: 'l’écran part de public : un clic distrait suffit à exposer',
    );
  });

  test('et la conséquence est écrite en clair, des deux côtés', () {
    /*
     * « Public » ne dit rien à personne. Ce qui compte, c'est **qui** le
     * verra : des élèves et des professeurs qui ne connaissent pas l'école.
     * Et côté privé, qui exactement — sinon « réservé » laisse croire à
     * « invisible », et l'école n'ose plus rien partager.
     */
    final ecran = File(
      'lib/presentation/screens/catalog/promotion_form_page.dart',
    ).readAsStringSync();

    expect(ecran, contains('ne connaissent pas'));
    expect(ecran, contains('sous contrat'));
    expect(ecran, contains('enfant est inscrit'));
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
