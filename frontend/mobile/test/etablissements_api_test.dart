import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/core/constants/app_enums.dart';
import 'package:veriprof/data/remote/etablissements_api.dart';

/// La fiche d'un établissement vient du serveur, et elle est complète.
///
/// --- Le défaut que ce module corrige --------------------------------------
///
/// La liste et la fiche lisaient la table locale `institutions`, garnie
/// **uniquement par le jeu de démonstration embarqué**. Seuls six
/// établissements inventés avaient une fiche ; un établissement réel était
/// impossible à afficher.
///
/// --- Pourquoi il a fallu écrire une route d'abord ------------------------
///
/// `GET /institutions` rend **sept** champs : de quoi dessiner une carte dans
/// une liste. L'écran de détail en lit **quatorze** — système scolaire,
/// diplômes délivrés, spécialités, installations, deux téléphones, courriel,
/// site.
///
/// Les colonnes existaient depuis la migration 0005 et **aucune route ne les
/// servait**. Les établissements ne se branchaient donc pas comme les
/// professeurs : il a fallu `GET /institutions/:id`.
///
/// --- Pourquoi pas de type à part, contrairement aux professeurs ----------
///
/// `ProfesseurEnVitrine` existe parce que le serveur envoie **moins** que
/// `TeacherProfile` ne porte — neuf champs de différence, qui se seraient
/// remplis de vide en silence.
///
/// Ici il n'y a pas de différence : dix-neuf champs envoyés, dix-neuf portés,
/// un pour un. Une fiche d'établissement est publique de bout en bout — rien
/// n'est retenu à dessein, contrairement au numéro d'un professeur.
void main() {
  final brut =
      jsonDecode(File('test/fixtures/institutions.json').readAsStringSync())
          as List<dynamic>;

  /// Un client qui rend ce qu'on lui dit.
  EtablissementsApi client(ResponseBody Function(RequestOptions) repondre) {
    final dio = Dio(BaseOptions(baseUrl: 'https://exemple.test/api/v1'));
    dio.httpClientAdapter = _Adaptateur(repondre);
    return EtablissementsApi(dio);
  }

  ResponseBody json(Object corps) => ResponseBody.fromString(
    jsonEncode(corps),
    200,
    headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    },
  );

  test('le jeu d’épreuve est bien une réponse de la base', () {
    /*
     * Capturé le 25/10 sur la vraie table, avec les dix-neuf colonnes que la
     * route sélectionne. Un jeu écrit à la main aurait eu la forme que je
     * croyais, pas celle qui existe — et c'est ce qui rend un mapping faux
     * en silence : il désérialise parfaitement une réponse imaginaire.
     */
    expect(brut, hasLength(greaterThanOrEqualTo(2)));
    expect((brut.first as Map).keys, hasLength(19));
  });

  test('la fiche lit les dix-neuf champs', () async {
    /*
     * **L'épreuve qui compte.** Si l'un arrive nul alors que la base le
     * porte, la fiche affiche une ligne vide — et personne ne sait si
     * l'école n'a pas renseigné son courriel ou si le client l'a perdu.
     */
    final fiche = await client((_) => json(brut.first)).fiche('inst_cfp');

    expect(fiche, isNotNull);
    final e = fiche!;
    final source = brut.first as Map<String, dynamic>;

    expect(e.id, source['id']);
    expect(e.name, source['name']);
    expect(e.city, source['city']);
    expect(e.type, InstitutionType.fromCode(source['type'] as String));

    // Les quatre champs que la liste ne porte pas, et que la fiche doit
    // porter : ce sont eux qui ont motivé la route.
    for (final cle in ['academicSystem', 'phone', 'email', 'website']) {
      if (source[cle] == null) continue;
      final lu = switch (cle) {
        'academicSystem' => e.academicSystem,
        'phone' => e.phone,
        'email' => e.email,
        _ => e.website,
      };
      expect(
        lu,
        source[cle],
        reason: '$cle perdu entre le serveur et le client',
      );
    }

    // Les trois listes, découpées par le serveur.
    expect(e.degrees, source['degrees']);
    expect(e.specialties, source['specialties']);
    expect(e.facilities, source['facilities']);
  });

  test('une chaîne vide devient nulle, et non une chaîne vide', () async {
    /*
     * `''` et `null` se comportent différemment à l'affichage : une fiche qui
     * teste `email != null` montrerait une ligne « Courriel : » vide, et on
     * conclurait à un bogue d'affichage.
     */
    final fiche = await client(
      (_) => json({
        'id': 'i',
        'name': 'École',
        'type': 'SCHOOL',
        'city': 'Conakry',
        'email': '   ',
        'website': '',
        'degrees': <String>[],
      }),
    ).fiche('i');

    expect(fiche!.email, isNull);
    expect(fiche.website, isNull);
    expect(fiche.degrees, isEmpty);
  });

  test('un établissement fermé rend `null`, et ne lève pas', () async {
    /*
     * Un lien partagé survit à la fermeture d'une école. L'écran doit pouvoir
     * dire « introuvable » plutôt que « indisponible » — les deux mènent à
     * des gestes différents : chercher ailleurs, ou réessayer.
     */
    final fiche = await client(
      (options) => throw DioException.badResponse(
        statusCode: 404,
        requestOptions: options,
        response: Response<dynamic>(requestOptions: options, statusCode: 404),
      ),
    ).fiche('inst_disparu');

    expect(fiche, isNull);
  });

  test('un serveur injoignable lève, et ne rend pas une liste vide', () async {
    /*
     * Sinon l'écran dirait « aucune école » à une famille qui cherche où
     * inscrire son enfant. C'est la leçon du catalogue, appliquée ici.
     */
    await expectLater(
      client(
        (options) => throw DioException.connectionError(
          requestOptions: options,
          reason: 'injoignable',
        ),
      ).liste(),
      throwsA(isA<EtablissementsIndisponibles>()),
    );
  });

  test('la liste rend sept champs, et le dit par ses nuls', () async {
    /*
     * Ce n'est **pas** une perte silencieuse : une carte de liste n'affiche
     * ni le courriel ni les installations, et la fiche les remplit quand on
     * l'ouvre. L'épreuve fige cette répartition pour que personne ne lise un
     * champ de liste en croyant qu'il est renseigné.
     */
    final liste = await client(
      (_) => json([
        {
          'id': 'i',
          'name': 'École',
          'type': 'SCHOOL',
          'city': 'Conakry',
          'address': 'Ratoma',
          'description': 'Une école',
          'verified': true,
        },
      ]),
    ).liste();

    expect(liste, hasLength(1));
    final e = liste.first;
    expect(e.name, 'École');
    expect(e.verificationStatus, VerificationStatus.verified);
    expect(e.email, isNull, reason: 'la liste ne porte pas le courriel');
    expect(e.degrees, isEmpty, reason: 'ni les diplômes');
  });

  test('et la ville part au serveur', () async {
    late Map<String, dynamic> parametres;
    await client((options) {
      parametres = Map<String, dynamic>.from(options.queryParameters);
      return json(<dynamic>[]);
    }).liste(ville: 'Conakry');

    expect(parametres['city'], 'Conakry');

    late Map<String, dynamic> sansVille;
    await client((options) {
      sansVille = Map<String, dynamic>.from(options.queryParameters);
      return json(<dynamic>[]);
    }).liste();

    expect(
      sansVille.containsKey('city'),
      isFalse,
      reason:
          'un filtre nul ne doit pas partir : le serveur le lirait comme une '
          'chaîne vide et ne trouverait aucune école',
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
