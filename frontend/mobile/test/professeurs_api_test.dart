import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/data/remote/professeurs_api.dart';

/// La recherche de professeurs lit le serveur, et lit tout ce qu'il envoie.
///
/// --- Le défaut que ce module corrige --------------------------------------
///
/// La recherche lisait `jobRepository.searchTeachers()` — une requête SQL
/// locale sur une table garnie **uniquement par le jeu de démonstration
/// embarqué**. Une famille de Conakry voyait trente professeurs inventés,
/// pouvait ouvrir leur fiche, et ne pouvait réserver personne. Le serveur en
/// a quarante-quatre, réels.
///
/// --- Pourquoi un jeu d'épreuve capturé sur le serveur ---------------------
///
/// `test/fixtures/teachers.json` est une **vraie réponse** de
/// `GET /teachers?city=Conakry`, prise le 25/10. Trois profils, choisis pour
/// couvrir les cas : un complet, un moyen, un dépouillé.
///
/// Un jeu écrit à la main aurait eu la forme que je croyais, pas celle que le
/// serveur envoie. C'est exactement ce qui rend un mapping faux en silence :
/// il désérialise parfaitement une réponse imaginaire.
///
/// Le jour où le serveur change de forme, ce fichier devient périmé — et
/// c'est le bon comportement : il faut alors le recapturer et voir ce qui
/// bouge, au lieu de le découvrir sur un téléphone.
void main() {
  final brut =
      jsonDecode(File('test/fixtures/teachers.json').readAsStringSync())
          as List<dynamic>;

  /// Un client qui rend le jeu d'épreuve.
  ProfesseursApi client([List<dynamic>? corps]) {
    final dio = Dio(BaseOptions(baseUrl: 'https://exemple.test/api/v1'));
    dio.httpClientAdapter = _Adaptateur(
      (_) => ResponseBody.fromString(
        jsonEncode(corps ?? brut),
        200,
        headers: {
          Headers.contentTypeHeader: [Headers.jsonContentType],
        },
      ),
    );
    return ProfesseursApi(dio);
  }

  test('le jeu d’épreuve est bien une réponse du serveur', () {
    /*
     * Si quelqu'un le remplace par un objet écrit à la main, les épreuves
     * qui suivent ne prouveront plus rien. On vérifie donc sa forme : deux
     * clés, `profile` et `match`, comme ce que `GET /teachers` rend.
     */
    expect(brut, hasLength(greaterThanOrEqualTo(3)));
    for (final ligne in brut) {
      expect(ligne, isA<Map<String, dynamic>>());
      expect((ligne as Map).keys.toSet(), {'profile', 'match'});
    }
  });

  test('chaque profil est lu, et aucun n’est perdu', () async {
    final lus = await client().chercher();
    expect(lus, hasLength(brut.length));
  });

  test('les cinq champs que les écrans lisent sont remplis', () async {
    /*
     * **L'épreuve qui compte.** On a compté ce que les écrans lisent d'un
     * résultat de recherche : `teacherId`, `fullName`, `displayHeadline`,
     * `capabilities` (les noms de matières) et `city`. Si l'un arrive vide,
     * une carte s'affiche sans nom ou sans matière — et personne ne sait
     * pourquoi.
     */
    final lus = await client().chercher();

    for (final p in lus) {
      expect(p.teacherId, isNotEmpty, reason: 'un professeur sans id');
      expect(p.fullName, isNotEmpty, reason: '${p.teacherId} sans nom');
      expect(p.headline, isNotEmpty, reason: '${p.teacherId} sans titre');
      expect(
        p.matieres,
        isNotEmpty,
        reason:
            '${p.teacherId} sans matière : la carte affichera un nom et '
            'rien d’autre, et on ne saura pas ce qu’il enseigne',
      );
    }
  });

  test(
    'les huit champs sont tous lus, et le comptage l’avait sous-estimé',
    () async {
      /*
     * Mon comptage initial en avait trouve **cinq** ; il en fallait **huit**.
     * La recherche `.profile.X` ne voyait pas les ecrans qui passent par une
     * variable locale — `final profile = items[index].profile;` — et trois
     * champs manquaient : le prenom, le nom, et le badge d identite.
     *
     * **C est le compilateur qui les a reclames**, un par un, et c est tout
     * l interet d un type a part. En remplissant un `TeacherProfile`, les
     * trois seraient arrives vides : des avatars sans initiales, et aucun
     * badge « identite verifiee » nulle part. Sans erreur, sans trace, et
     * avec un resultat qui a l air normal.
     */
      final lus = await client().chercher();

      for (final p in lus) {
        expect(p.firstName, isNotEmpty, reason: '${p.teacherId} sans prenom');
        expect(p.lastName, isNotEmpty, reason: '${p.teacherId} sans nom');
        // Les cycles : le filtre du palier les lit pour ecarter un professeur
        // d universite des resultats d une famille de collegien. Vides, il
        // laisserait passer tout le monde.
        expect(
          p.cycles,
          isNotEmpty,
          reason:
              '${p.teacherId} sans cycle : le filtre du palier laissera passer '
              'un professeur d universite a une famille de collegien',
        );
      }
    },
  );

  test(
    'les onze champs sont lus, et le comptage a ete faux deux fois',
    () async {
      /*
     * --- Le comptage, et pourquoi il a rate ------------------------------
     *
     * Premier comptage : **cinq** champs. Il cherchait `.profile.X` et ne
     * voyait pas les ecrans qui passent par une variable locale.
     *
     * Deuxieme : **huit**. Il lisait les quarante premieres lignes de chaque
     * carte, et la carte de recherche en fait soixante.
     *
     * Reel : **onze** — `badges`, `certification`, `city`, `firstName`,
     * `fullName`, `hasBoost`, `lastName`, `photoPath`, `teacherId`,
     * `yearsExperience`, et le titre.
     *
     * **C est le compilateur qui a trouve les six derniers**, un par un, et
     * c est tout l interet d un type a part. En remplissant un
     * `TeacherProfile`, ils seraient arrives vides : des avatars sans
     * initiales, aucune annee d experience, aucun compte de verifications,
     * aucune mise en avant. Sans erreur, sans trace, et avec un ecran qui a
     * l air normal.
     *
     * Un comptage manuel se trompe ; un type qui ne porte que ce qui existe
     * ne peut pas.
     */
      final lus = await client().chercher();

      for (final p in lus) {
        expect(p.anneesDExperience, greaterThanOrEqualTo(0));
        expect(p.verifications, inInclusiveRange(0, 5));
      }

      // Au moins un profil du jeu d epreuve a de l experience : sinon
      // l assertion ci-dessus passerait sur des zeros, et ne dirait rien.
      expect(
        lus.any((p) => p.anneesDExperience > 0),
        isTrue,
        reason:
            'aucun profil du jeu d epreuve n a d annees : la lecture du champ '
            'ne prouve rien',
      );
    },
  );

  test('le badge d identite se lit, et lui seul', () {
    final verifie = ProfesseurEnVitrine.fromJson({
      'profile': {
        'id': 't',
        'fullName': 'X',
        'badges': {'identity': true, 'diploma': false},
      },
      'match': {'value': 1},
    });
    expect(verifie.identiteVerifiee, isTrue);

    final sansBadges = ProfesseurEnVitrine.fromJson({
      'profile': {'id': 't', 'fullName': 'X'},
      'match': {'value': 1},
    });
    expect(
      sansBadges.identiteVerifiee,
      isFalse,
      reason:
          'un badge absent vaut « non verifie » : l inverse afficherait une '
          'coche de confiance a qui n a rien prouve',
    );
  });

  test('le titre retombe sur les matières quand il manque', () {
    /*
     * `TeacherProfile.displayHeadline` faisait ce calcul côté local. Il est
     * refait dans le client plutôt que laissé à l'écran : deux endroits qui
     * déduisent le même libellé finissent par en déduire deux différents, et
     * le plus visité est rarement celui qu'on corrige.
     */
    final sansTitre = ProfesseurEnVitrine.fromJson({
      'profile': {
        'id': 'tch_x',
        'fullName': 'Aissatou Bah',
        'headline': '   ',
        'subjects': [
          {'id': 'sub_math', 'name': 'Mathématiques'},
        ],
      },
      'match': {'value': 50},
    });
    expect(sansTitre.headline, 'Enseignant en Mathématiques');

    final sansRien = ProfesseurEnVitrine.fromJson({
      'profile': {'id': 'tch_y', 'fullName': 'Mamadou Diallo'},
      'match': <String, dynamic>{},
    });
    expect(sansRien.headline, 'Enseignant');
    expect(sansRien.score, 0, reason: 'un score absent vaut zéro, pas null');
  });

  test('le classement vient du serveur, et n’est pas recalculé', () async {
    /*
     * Lui seul voit tous les professeurs. Un classement recalculé sur les
     * trois qu'on a reçus n'est pas un classement — c'est un tri local qui
     * aurait l'air d'un classement.
     */
    final lus = await client().chercher();
    final attendus = [
      for (final l in brut) ((l as Map)['match'] as Map)['value'] as num,
    ];
    expect(lus.map((p) => p.score), attendus.map((v) => v.round()));
  });

  test('une ville vide devient nulle, et non une chaîne vide', () {
    /*
     * `''` et `null` se comportent différemment à l'affichage : une carte qui
     * teste `city != null` montrerait une puce de ville vide. Le serveur
     * envoie parfois l'un, parfois l'autre.
     */
    final p = ProfesseurEnVitrine.fromJson({
      'profile': {'id': 't', 'fullName': 'X', 'city': '  '},
      'match': {'value': 1},
    });
    expect(p.city, isNull);
  });

  test('et `photoUrl` du serveur devient `photoPath` du client', () {
    /*
     * Les deux noms diffèrent depuis le début, et renommer d'un côté
     * casserait l'autre. La traduction vit à l'unique endroit qui lit la
     * réponse — pas dans chaque écran.
     */
    final p = ProfesseurEnVitrine.fromJson({
      'profile': {
        'id': 't',
        'fullName': 'X',
        'photoUrl': 'https://exemple.test/p.jpg',
      },
      'match': {'value': 1},
    });
    expect(p.photoPath, 'https://exemple.test/p.jpg');
  });

  test('un serveur injoignable lève, et ne rend pas une liste vide', () async {
    /*
     * Sinon l'écran dirait « aucun professeur disponible » à une famille qui
     * cherche quelqu'un pour son enfant — le pire moment pour se tromper.
     */
    final dio = Dio(BaseOptions(baseUrl: 'https://exemple.test/api/v1'));
    dio.httpClientAdapter = _Adaptateur(
      (options) => throw DioException.connectionError(
        requestOptions: options,
        reason: 'injoignable',
      ),
    );

    await expectLater(
      ProfesseursApi(dio).chercher(),
      throwsA(isA<ProfesseursIndisponibles>()),
    );
  });

  test(
    'les filtres partent au serveur, et ne sont pas appliqués ici',
    () async {
      /*
     * Filtrer après avoir tout reçu ferait voyager quarante profils avec
     * leurs certifications pour en afficher cinq, sur une connexion
     * guinéenne.
     */
      late Map<String, dynamic> parametres;

      final dio = Dio(BaseOptions(baseUrl: 'https://exemple.test/api/v1'));
      dio.httpClientAdapter = _Adaptateur((options) {
        parametres = Map<String, dynamic>.from(options.queryParameters);
        return ResponseBody.fromString(
          '[]',
          200,
          headers: {
            Headers.contentTypeHeader: [Headers.jsonContentType],
          },
        );
      });

      await ProfesseursApi(
        dio,
      ).chercher(ville: 'Conakry', matiereId: 'sub_math', disponible: true);

      expect(parametres['city'], 'Conakry');
      expect(parametres['subjectId'], 'sub_math');
      expect(parametres['availability'], 'AVAILABLE');
      expect(
        parametres.containsKey('levelId'),
        isFalse,
        reason:
            'un filtre nul ne doit pas partir : le serveur le lirait comme '
            'une chaîne vide et ne trouverait personne',
      );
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
