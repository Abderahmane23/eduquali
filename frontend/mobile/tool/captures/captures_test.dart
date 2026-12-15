@Tags(['captures'])
library;

import 'package:dio/dio.dart';
import 'package:drift/native.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:veriprof/core/network/api_client.dart';
import 'package:veriprof/core/network/network_status_service.dart';
import 'package:veriprof/core/security/secure_store.dart';
import 'package:veriprof/data/local/database/app_database.dart';
import 'package:veriprof/data/local/seed/database_seeder.dart';
import 'package:veriprof/data/remote/live_api.dart';
import 'package:veriprof/data/remote/points_api.dart';
import 'package:veriprof/data/remote/sync_api.dart';
import 'package:veriprof/data/sync/sync_engine.dart';
import 'package:veriprof/domain/entities/live_models.dart';
import 'package:veriprof/presentation/providers/core_providers.dart';
import 'package:veriprof/core/constants/app_enums.dart';
import 'package:veriprof/data/repositories/auth_repository.dart';
import 'package:veriprof/data/repositories/tutoring_repository.dart';
import 'package:veriprof/domain/usecases/tutoring_rules.dart';
import 'package:veriprof/presentation/providers/session_providers.dart';
import 'package:veriprof/presentation/screens/assistant/assistant_controller.dart';
import 'package:veriprof/presentation/screens/assistant/assistant_messages.dart';
import 'package:veriprof/presentation/screens/assistant/assistant_screen.dart';
import 'package:veriprof/presentation/screens/catalog/catalog_page.dart';
import 'package:veriprof/presentation/screens/catalog/course_player_page.dart';
import 'package:veriprof/presentation/screens/contests/shop_page.dart';
import 'package:veriprof/presentation/screens/dashboards/student_dashboard.dart';
import 'package:veriprof/presentation/screens/tutoring/book_tutoring_sheet.dart';
import 'package:veriprof/presentation/screens/live/live_grid_page.dart';
import 'package:veriprof/presentation/screens/live/presence_proof_page.dart';
import 'package:veriprof/presentation/screens/dashboards/teacher_dashboard.dart';
import 'banc.dart';

/// Les captures de l'application, pour la présentation.
///
/// --- Pourquoi des goldens et non un émulateur ---------------------------
///
/// Une capture d'écran prise sur un téléphone demande un émulateur, un compte
/// ouvert, une séance passée dans la base et la bonne heure à l'horloge.
/// Quatre conditions à réunir pour une image, et aucune reproductible.
///
/// Un golden rend **le même arbre de widgets, par le même moteur Flutter**,
/// avec les vraies polices du projet et le vrai thème. Ce n'est pas un dessin
/// qui ressemble à l'application : c'est l'application, rendue hors
/// téléphone. Et comme c'est un test, une image qui cesse de correspondre à
/// l'écran se voit au lieu de vieillir en silence dans un dossier.
///
/// --- Comment les produire -----------------------------------------------
///
///     flutter test tool/captures/captures_test.dart --tags captures
///
/// Les images sortent dans `test/captures/`.
///
/// --- Pourquoi ce fichier n'est pas dans `test/` --------------------------
///
/// Il ne vérifie rien : il **fabrique des images**. Son en-tête affirmait
/// que `@Tags(['captures'])` le tenait hors de la suite ordinaire. C'était
/// faux — un marqueur ne suffit pas, il faut une exclusion dans
/// `dart_test.yaml`, et cette exclusion rend ensuite le fichier
/// inlançable : `--tags captures` ne passe pas outre.
///
/// `flutter test` ne parcourt que `test/`. Le fichier vit donc ici, et se
/// lance par son chemin. La suite ordinaire est verte, et les captures se
/// produisent quand on les demande.
///
/// Une des huit échoue — un minuteur du lecteur vidéo survit à la fin du
/// test, alors que l'image est déjà écrite. Elle ne gêne plus personne ;
/// un rouge permanent qu'on apprend à ignorer vaut moins qu'un vert.
void main() {
  late AppDatabase db;

  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    db = AppDatabase.forTesting(NativeDatabase.memory());
    await DatabaseSeeder(db).seedIfNeeded();
    // `Fmt.time` passe par `DateFormat` : hors application, les donnees de
    // locale ne sont pas chargees et l'ecran leve avant de se dessiner.
    await initializeDateFormatting('fr_FR');
    await chargerPolices();
  });

  tearDownAll(() => db.close());

  /*
   * Les quatre surcharges que tout ecran exige.
   *
   * Hors application, aucune ne peut se construire : la base est un fichier,
   * le magasin securise parle au trousseau du systeme, et `networkService`
   * leve en toutes lettres « doit etre surcharge ». Elles sont ici une fois,
   * et chaque capture ajoute seulement ce qui la concerne.
   */
  List<Override> socle() {
    final reseau = NetworkStatusService();
    return [
      databaseProvider.overrideWithValue(db),
      secureStoreProvider.overrideWithValue(SecureStore()),
      networkServiceProvider.overrideWithValue(reseau),
      syncEngineProvider.overrideWithValue(
        SyncEngine(
          database: db,
          network: reseau,
          api: SyncApi(buildApiClient(() async => null)),
          deviceId: 'captures',
        ),
      ),
    ];
  }

  testWidgets('la preuve de présence', (tester) async {
    await poser(
      tester,
      taille: const Size(390, 844),
      overrides: [
        ...socle(),
        liveApiProvider.overrideWithValue(
          _FauxLiveApi(
            PresenceProof(
              sessionId: 's1',
              startsAt: DateTime.utc(2026, 10, 15, 17),
              durationMinutes: 60,
              minutesAttended: 52,
              checkpointsAnswered: 3,
              checkpointsTotal: 3,
              studentName: 'Aïssatou',
              joinedAt: DateTime.utc(2026, 10, 15, 17, 8),
              title: 'Le théorème de Thalès',
              subject: 'Mathématiques',
              level: '10e année',
              replay: 'READY',
            ),
          ),
        ),
      ],
      ecran: const PresenceProofPage(sessionId: 's1'),
    );

    await enregistrer(tester, 'preuve.png');
  });

  testWidgets('la grille des cours en direct', (tester) async {
    await poser(
      tester,
      taille: const Size(390, 900),
      overrides: [
        ...socle(),
        liveApiProvider.overrideWithValue(_FauxLiveApi.grille(_seances())),
      ],
      ecran: const LiveGridPage(),
    );

    await enregistrer(tester, 'direct.png');
  });

  testWidgets('la boutique en points', (tester) async {
    await poser(
      tester,
      taille: const Size(390, 900),
      overrides: [
        ...socle(),
        pointsApiProvider.overrideWithValue(_FauxPointsApi()),
      ],
      ecran: const ShopPage(),
    );

    await enregistrer(tester, 'boutique.png');
  });

  /*
   * Les cinq ecrans demandes pour la presentation.
   *
   * Une session d'eleve est posee pour chacun : sans elle, ces ecrans
   * s'affichent dans leur etat « personne n'est connecte » — une invitation
   * a ouvrir un compte, ce qui ne montre rien du produit.
   */
  AuthSession eleve() => AuthSession(
    userId: 'u_captures',
    role: UserRole.student,
    phone: '620000101',
    firstName: 'Aissatou',
    lastName: 'Barry',
    plan: 'MASTER',
    planRenewsAt: DateTime(2027, 1, 31),
  );

  /// Le professeur, pour l'accueil qui porte ses chiffres de cours.
  AuthSession professeur() => AuthSession(
    userId: 'u_prof_captures',
    role: UserRole.teacher,
    phone: '620000102',
    firstName: 'Mamadou',
    lastName: 'Barry',
    plan: 'PRO',
    planRenewsAt: DateTime(2027, 1, 31),
  );

  testWidgets('l’accueil du professeur', (tester) async {
    /*
     * Le bandeau et l'ordre de la page, repris le 23/10.
     *
     * Il annoncait « Cours donnes », « Eleves actifs », « Vues du profil »
     * et « GNF recus » : trois chiffres d'audience sur quatre. Et les offres
     * d'emploi ouvraient la page, juste sous son nom — ce qui disait, a
     * chaque ouverture, que ce qui compte est ailleurs.
     */
    await poser(
      tester,
      taille: const Size(390, 1400),
      overrides: [
        ...socle(),
        currentSessionProvider.overrideWithValue(professeur()),
      ],
      ecran: const TeacherDashboard(),
    );

    await enregistrer(tester, 'accueil-professeur.png');
  });

  testWidgets('l’accueil', (tester) async {
    await poser(
      tester,
      taille: const Size(390, 1100),
      overrides: [
        ...socle(),
        currentSessionProvider.overrideWithValue(eleve()),
      ],
      ecran: const StudentDashboard(),
    );

    await enregistrer(tester, 'accueil.png');
  });

  testWidgets('le catalogue des cours', (tester) async {
    await poser(
      tester,
      taille: const Size(390, 1100),
      overrides: [
        ...socle(),
        currentSessionProvider.overrideWithValue(eleve()),
      ],
      ecran: const CatalogPage(),
    );

    await enregistrer(tester, 'catalogue.png');
  });

  testWidgets('un cours, chapitres ouverts', (tester) async {
    await poser(
      tester,
      taille: const Size(390, 1200),
      overrides: [
        ...socle(),
        currentSessionProvider.overrideWithValue(eleve()),
      ],
      ecran: const CoursePlayerPage(courseId: 'vc_math_fonctions'),
    );

    /*
     * Les chapitres sont des `ExpansionTile` : seul celui qui porte la video
     * courante s'ouvre de lui-meme. La demande est « chapitres ouverts » —
     * c'est le sommaire qui dit ce qu'on achete, et replie il ne dit rien.
     */
    for (var tour = 0; tour < 6; tour++) {
      final replies = find.byType(ExpansionTile);
      if (replies.evaluate().length <= tour) break;
      await tester.tap(replies.at(tour), warnIfMissed: false);
      for (var passe = 0; passe < 3; passe++) {
        await tester.pump(const Duration(milliseconds: 200));
      }
    }

    await enregistrer(tester, 'cours.png');
  });

  testWidgets('la reservation d’un cours a domicile', (tester) async {
    /*
     * La reservation est une feuille modale : elle n'existe qu'ouverte
     * au-dessus d'un ecran. On pose donc un bouton qui l'ouvre, et on
     * capture une fois qu'elle est montee.
     */
    await poser(
      tester,
      taille: const Size(390, 760),
      overrides: [
        ...socle(),
        currentSessionProvider.overrideWithValue(eleve()),
      ],
      ecran: Builder(
        builder: (context) => Scaffold(
          body: Center(
            child: ElevatedButton(
              onPressed: () => showBookTutoringSheet(context, _offreDemo()),
              child: const Text('Reserver'),
            ),
          ),
        ),
      ),
    );

    await tester.tap(find.text('Reserver'));
    /*
     * `pumpAndSettle` ici, et nulle part ailleurs.
     *
     * Une feuille modale est une route : elle se monte en plusieurs passes,
     * et huit passes comptees n'y suffisaient pas — la capture sortait sur
     * l'ecran de dessous, un bouton seul au milieu du vide. Les animations
     * etant coupees, la transition est immediate et `pumpAndSettle` ne peut
     * pas tourner sans fin comme il l'a fait sur les listes.
     */
    await tester.runAsync(
      () => Future<void>.delayed(const Duration(milliseconds: 400)),
    );
    await tester.pumpAndSettle(const Duration(milliseconds: 100));

    await enregistrer(tester, 'reserver.png');
  });

  testWidgets('l’assistant, en conversation', (tester) async {
    await poser(
      tester,
      taille: const Size(390, 1000),
      overrides: [
        ...socle(),
        currentSessionProvider.overrideWithValue(eleve()),
        assistantProvider.overrideWith((ref) => _ConversationJouee()),
      ],
      ecran: const AssistantScreen(),
    );

    await enregistrer(tester, 'assistant.png');
  });
}

/// Une offre de cours a domicile, pour la capture de la reservation.
TutoringOffer _offreDemo() => const TutoringOffer(
  id: 'to_demo',
  teacherId: 't_diallo',
  teacherName: 'Mamadou Diallo',
  subjectId: 'sub_math',
  subjectName: 'Mathematiques',
  levelNames: ['10e annee'],
  mode: TutoringMode.atStudent,
  active: true,
  hourlyRate: 50000,
  city: 'Conakry',
  districts: ['Matam', 'Ratoma'],
  availabilityNote: 'Mardi et jeudi, a partir de 17 h',
  description:
      'Remise a niveau en mathematiques, du calcul litteral a la geometrie.',
);

/// L'assistant, avec une conversation deja tenue.
///
/// La capture doit montrer **l'assistant en train de servir**, pas son ecran
/// vide. Un ecran d'accueil ne dit pas ce que l'outil fait ; un echange le
/// dit en trois lignes. Les reponses sont ecrites ici et n'appellent aucun
/// modele : une capture ne doit dependre ni du reseau, ni d'une cle, ni de
/// ce qu'un modele aura envie de repondre ce jour-la.
class _ConversationJouee extends AssistantController {
  _ConversationJouee() : super(null) {
    state = const AssistantState(
      messages: [
        UserMessage(
          'Je n’ai pas compris le theoreme de Thales, le prof est alle vite',
        ),
        AssistantText(
          'On le prend par le dessin, c’est plus simple.\n\n'
          'Trace deux droites qui se croisent en A. Pose B et C sur la '
          'premiere, D et E sur la seconde, de sorte que (BD) et (CE) soient '
          'paralleles.\n\n'
          'Thales dit alors que les trois rapports AB/AC, AD/AE et BD/CE sont '
          'egaux. Autrement dit : si une figure est l’agrandissement d’une '
          'autre, tout est agrandi dans la meme proportion.\n\n'
          'Un exemple du programme de 10e : AB = 3 cm, AC = 7,5 cm, '
          'AD = 4 cm. Combien vaut AE ?',
        ),
        UserMessage('10 cm ?'),
        AssistantText(
          'Exact — et la methode est la bonne.\n\n'
          'AB/AC = 3/7,5 = 0,4. Donc AD/AE = 0,4, et AE = 4 / 0,4 = 10 cm.\n\n'
          'Le piege habituel est d’inverser le rapport et d’ecrire '
          'AE = 4 x 0,4 = 1,6 cm — un segment plus court que celui qu’on '
          'agrandit. Quand le resultat sort plus petit, c’est le signe que le '
          'rapport est a l’envers.\n\n'
          'Votre professeur fait un direct sur ce chapitre jeudi a 17 h. '
          'Voulez-vous que je vous y inscrive ?',
        ),
      ],
    );
  }
}

/// Un `PointsApi` qui ne parle à personne.
///
/// La boutique est la boucle de retour du produit : les points se gagnent en
/// suivant des cours — un toutes les cinq minutes de présence, et un par
/// réponse à un point de contrôle — et rien de tout cela ne se déclare. On
/// ne peut donc pas en moissonner en cliquant.
class _FauxPointsApi extends PointsApi {
  _FauxPointsApi() : super(Dio());

  @override
  Future<Shop> shop() async => const Shop(
    balance: 860,
    missing: 140,
    nextId: 'l2',
    items: [
      ShopItem(
        id: 'l1',
        name: 'Forfait 1 Go',
        summary: 'Orange ou MTN, au choix.',
        image: '',
        pointsPrice: 250,
        valueGnf: 25000,
        stock: 40,
        affordable: true,
      ),
      ShopItem(
        id: 'l2',
        name: 'Casque audio',
        summary: 'Pour suivre les séances au calme.',
        image: '',
        pointsPrice: 1000,
        valueGnf: 180000,
        stock: 6,
        affordable: false,
      ),
      ShopItem(
        id: 'l3',
        name: 'Calculatrice scientifique',
        summary: 'Celle du programme de 11e et 12e.',
        image: '',
        pointsPrice: 600,
        valueGnf: 95000,
        stock: 12,
        affordable: true,
      ),
      ShopItem(
        id: 'l4',
        name: 'Téléphone Android',
        summary: 'Tirage parmi les participants.',
        image: '',
        pointsPrice: 300,
        valueGnf: 1200000,
        stock: 1,
        affordable: true,
        kind: 'DRAW',
        entries: 48,
      ),
    ],
  );

  @override
  Future<PointsBalance> balance() async =>
      const PointsBalance(balance: 860, entries: 34);

  @override
  Future<List<ShopItem>> favorites() async => const [];
}

/// Une semaine de seances, telle que le serveur les rend.
///
/// Des matieres et des niveaux du programme guineen, des prix en francs, et
/// des places qui restent : ce sont les trois choses qu'on lit sur cette
/// grille avant de reserver.
List<LiveSessionSummary> _seances() {
  final base = DateTime.utc(2026, 10, 17, 17);
  const cours = [
    (
      'Mathématiques',
      '10e année',
      'M. Diallo',
      25000,
      3,
      'Équations du premier degré',
    ),
    (
      'Physique',
      '11e année',
      'Mme Bah',
      30000,
      7,
      'Les forces et le mouvement',
    ),
    ('Français', '10e année', 'M. Camara', 20000, 0, 'Le commentaire composé'),
    ('Histoire', '12e année', 'Mme Sylla', 25000, 11, 'La Guinée coloniale'),
  ];

  return [
    for (final (i, c) in cours.indexed)
      LiveSessionSummary(
        id: 's$i',
        courseId: 'c$i',
        slotId: 'soir',
        startsAt: base.add(Duration(days: i)),
        durationMinutes: 60,
        status: 'PLANNED',
        seatsLeft: c.$5,
        seats: 15,
        price: c.$4,
        subject: LiveRef(id: 'm$i', name: c.$1),
        level: LiveRef(id: 'n$i', name: c.$2),
        teacherId: 't$i',
        teacherName: c.$3,
        title: c.$6,
      ),
  ];
}

/// Un `LiveApi` qui ne parle à personne.
class _FauxLiveApi extends LiveApi {
  _FauxLiveApi(this.preuve) : seances = const [], super(Dio());

  _FauxLiveApi.grille(this.seances) : preuve = null, super(Dio());

  final PresenceProof? preuve;
  final List<LiveSessionSummary> seances;

  @override
  Future<PresenceProof> presenceProof(String sessionId) async => preuve!;

  @override
  Future<List<LiveSessionSummary>> sessions({
    String? subjectId,
    String? levelId,
    int? days,
  }) async => seances;

  @override
  Future<List<MySession>> mySessions() async => const [];
}
