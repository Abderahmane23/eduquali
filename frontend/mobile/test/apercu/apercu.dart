// Des images de l'application, pour la regarder au lieu de la deviner.
//
// =========================================================================
// À quoi sert ce fichier
// =========================================================================
//
// `flutter test` dessine vraiment : il a un moteur de rendu, et
// `test/flutter_test_config.dart` y charge les vraies polices du projet.
// Une épreuve peut donc produire un PNG de l'écran tel qu'il sortira du
// téléphone — fonte, graisse, césures, hauteurs de rangée comprises.
//
// Ce fichier ne **vérifie** rien. Il photographie. C'est pour cela qu'il ne
// s'appelle pas `*_test.dart` : `flutter test` sans argument ne le ramasse
// pas, et la suite reste une suite de garde-fous.
//
//     APERCU_DOSSIER=../captures flutter test test/apercu/apercu.dart \
//         --update-goldens
//
// Les images partent dans le dossier de travail de la session, hors du
// dépôt : ce sont des brouillons, pas des références à comparer.
//
// --- Le chemin se compte depuis CE fichier, pas depuis la racine ---------
//
// `matchesGoldenFile` résout son chemin **relativement au fichier
// d'épreuve**, et non au dossier d'où part `flutter test`. Un
// `APERCU_DOSSIER=test/captures`, qui se lit juste, écrit donc dans
// `test/apercu/test/captures/` : les images existent, à un endroit que
// personne ne regarde, et rien ne le signale. D'où le `../captures`.
//
// --- Pourquoi pas un émulateur -------------------------------------------
//
// `flutter devices` ne propose ici que Windows et deux navigateurs.
// L'application tient sur Drift/sqlite et sur des canaux de plateforme
// Android ; la lancer en navigateur ne montrerait pas la même disposition,
// et un émulateur Android demande une AVD, l'hyperviseur, et quelques
// minutes par démarrage. Le moteur de rendu des épreuves donne la même
// géométrie, tout de suite.
//
// --- La limite à connaître -----------------------------------------------
//
// Une image rendue ici n'est pas une preuve que l'écran marche sur le
// téléphone : elle ne dit rien du réseau, du cycle de vie, ni des canaux de
// plateforme. Elle dit la **disposition**, et c'est ce qu'on lui demande.
import 'dart:io';

import 'package:flutter/services.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:veriprof/data/remote/cours_video_api.dart';
import 'package:veriprof/data/remote/quiz_api.dart';
import 'package:veriprof/presentation/router/app_router.dart';
import 'package:veriprof/presentation/screens/auth/landing_screen.dart';
import 'package:veriprof/presentation/screens/auth/login_screen.dart';
import 'package:veriprof/presentation/screens/catalog/cours_gerer_page.dart';
import 'package:veriprof/presentation/screens/catalog/cours_miens_page.dart';
import 'package:veriprof/presentation/screens/quiz/quiz_gerer_page.dart';
import 'package:veriprof/presentation/screens/quiz/quiz_miens_page.dart';
import 'package:veriprof/presentation/screens/quiz/quiz_resultats_page.dart';
import 'package:veriprof/presentation/widgets/common.dart';
import 'package:veriprof/presentation/theme/app_theme.dart';
import 'package:veriprof/presentation/widgets/kit.dart';

/// Où déposer les images.
///
/// Dans le dossier de travail de la session s'il est connu, sinon à côté du
/// fichier. Les images ne sont pas des références : rien ne les compare, et
/// rien ne doit les versionner.
String get _dossier {
  const bac = String.fromEnvironment('APERCU_DOSSIER');
  if (bac.isNotEmpty) return bac;
  final tmp = Platform.environment['APERCU_DOSSIER'];
  if (tmp != null && tmp.isNotEmpty) return tmp;
  return 'images';
}

/// Charge la police des icones Material, livree avec Flutter.
///
/// `test/flutter_test_config.dart` charge Gabarito et Lexend, les
/// polices du projet. Les icones viennent d'ailleurs : du cache de
/// Flutter lui-meme. Sans ce chargement, chaque icone se dessine en
/// **carre vide** sur l'apercu, et l'on croit l'application cassee
/// alors que c'est l'epreuve qui ne sait pas dessiner.
///
/// Le chemin se deduit de l'executable Dart qui fait tourner
/// l'epreuve : il vit dans `bin/cache/dart-sdk` du meme Flutter.
/// Introuvable, on continue sans : des carres valent mieux que pas
/// d'image du tout, et le message le dit.
Future<void> _chargerLesIcones() async {
  final dart = File(Platform.resolvedExecutable).parent;
  final cache = dart.parent.parent.parent; // bin/cache
  final police = File(
    '${cache.path}/artifacts/material_fonts/materialicons-regular.otf',
  );
  if (!police.existsSync()) {
    debugPrint('APERCU : police des icones introuvable, carres vides');
    return;
  }
  final chargeur = FontLoader('MaterialIcons')
    ..addFont(police.readAsBytes().then((o) => ByteData.view(o.buffer)));
  await chargeur.load();
}

void main() {
  // Les dates en français, comme `main.dart` les initialise au démarrage.
  //
  // Sans cet appel, `Fmt.date` lève `LocaleDataException` et l'écran des
  // résultats ne rend pas du tout : chaque ligne d'élève porte la date de
  // son dernier passage. Ce n'est pas un défaut de l'écran, c'est une
  // initialisation que l'application fait et que l'épreuve doit refaire.
  initializeDateFormatting('fr');

  setUpAll(_chargerLesIcones);

  /// Photographie [quoi] à la taille d'un téléphone, sous le nom [nom].
  ///
  /// 360 points de large : le téléphone d'entrée de gamme, pas celui du
  /// bureau. Si la disposition tient là, elle tient partout ; l'inverse est
  /// faux, et c'est le sens du choix.
  ///
  /// [donnees] remplace les `FutureProvider` que l'écran lit au réseau. Sans
  /// elles, un écran branché sur l'API ne photographie que son indicateur de
  /// chargement, puis son bandeau d'erreur : c'est-à-dire rien de ce qu'on
  /// voulait regarder.
  Future<void> photo(
    WidgetTester tester,
    String nom,
    Widget quoi, {
    List<Override> donnees = const [],
    double largeur = 360,
    double hauteur = 800,
    double densite = 2,
  }) async {
    tester.view.physicalSize = Size(largeur * densite, hauteur * densite);
    tester.view.devicePixelRatio = densite;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      ProviderScope(
        overrides: donnees,
        child: MaterialApp(
          theme: AppTheme.light,
          // Sinon la diagonale rouge du mode debug mange le coin
          // superieur droit de chaque image.
          debugShowCheckedModeBanner: false,
          home: quoi,
        ),
      ),
    );
    // Deux passes : la première monte l'arbre, la seconde laisse les
    // `FutureProvider` retomber sur leur état vide plutôt que de laisser un
    // indicateur de chargement sur l'image.
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));

    await expectLater(
      find.byType(MaterialApp),
      matchesGoldenFile('$_dossier/$nom.png'),
    );
  }

  testWidgets('arrivée', (tester) async {
    await photo(tester, 'arrivee', const LandingScreen());
  });

  testWidgets('connexion', (tester) async {
    await photo(tester, 'connexion', const LoginScreen());
  });

  testWidgets('actions rapides, en rangées', (tester) async {
    // Les sept actions du tableau de bord de l'élève, avec leurs vrais
    // libellés : c'est la longueur des libellés qui décide si une rangée
    // tient sur une ligne.
    await photo(
      tester,
      'actions-rangees',
      Scaffold(
        backgroundColor: AppColors.papier,
        body: ListView(
          padding: const EdgeInsets.all(AppSpacing.screenH),
          children: [
            const KitSectionTitle(title: 'Actions rapides'),
            ActionRow(
              icon: Icons.play_circle_outline,
              title: 'Voir les cours vidéo',
              tone: StatusTone.success,
              onTap: () {},
            ),
            ActionRow(
              icon: Icons.search_outlined,
              title: 'Trouver un professeur',
              onTap: () {},
            ),
            ActionRow(
              icon: Icons.event_available_outlined,
              title: 'Séances prévues',
              tone: StatusTone.info,
              onTap: () {},
            ),
            ActionRow(
              icon: Icons.fact_check_outlined,
              title: 'Mes notes',
              tone: StatusTone.info,
              onTap: () {},
            ),
            ActionRow(
              icon: Icons.auto_awesome_outlined,
              title: 'Assistant IA',
              onTap: () {},
            ),
            ActionRow(
              icon: Icons.sensors,
              title: 'Cours en direct',
              onTap: () {},
            ),
            ActionRow(
              icon: Icons.emoji_events_outlined,
              title: 'Concours et points',
              tone: StatusTone.warning,
              onTap: () {},
            ),
          ],
        ),
      ),
    );
  });

  testWidgets('deux sections, et l’écart entre elles', (tester) async {
    // Ce que l'écart de section change : au-dessus, 32 points séparent deux
    // sections et 8 séparent deux rangées d'une même section. C'est ce
    // rapport de quatre qui fait voir deux groupes au lieu d'une liste.
    await photo(
      tester,
      'ecart-de-section',
      Scaffold(
        backgroundColor: AppColors.papier,
        body: ListView(
          padding: const EdgeInsets.all(AppSpacing.screenH),
          children: [
            const KitSectionTitle(title: 'Mes cours'),
            ListItemCard(
              leading: const IconTile(icon: Icons.auto_stories_outlined),
              title: 'Mathématiques — 11e année',
              subtitle: 'M. Diallo · 4 chapitres',
              onTap: () {},
            ),
            ListItemCard(
              leading: const IconTile(icon: Icons.auto_stories_outlined),
              title: 'Physique — 11e année',
              subtitle: 'Mme Bah · 6 chapitres',
              onTap: () {},
            ),
            const Gap(AppSpacing.section),
            const KitSectionTitle(title: 'Mes professeurs'),
            ListItemCard(
              leading: const InitialsTile(name: 'Mamadou Diallo'),
              title: 'Mamadou Diallo',
              subtitle: 'Mathématiques',
              onTap: () {},
            ),
            ListItemCard(
              leading: const InitialsTile(name: 'Aissatou Bah'),
              title: 'Aïssatou Bah',
              subtitle: 'Physique',
              onTap: () {},
            ),
          ],
        ),
      ),
    );
  });

  testWidgets('le profil du professeur, neuf actions', (tester) async {
    // L'écran le plus chargé en actions : il en compte neuf. C'est là que le
    // passage de 76 points par rangée à 60 se voit.
    await photo(
      tester,
      'profil-professeur-actions',
      Scaffold(
        backgroundColor: AppColors.papier,
        body: ListView(
          padding: const EdgeInsets.all(AppSpacing.screenH),
          children: [
            const KitSectionTitle(title: 'Actions rapides'),
            ActionRow(
              icon: Icons.work_outline,
              tone: StatusTone.warning,
              title: 'Déclarer une expérience',
              subtitle: 'Ce qu’une école regarde',
              onTap: () {},
            ),
            ActionRow(
              icon: Icons.school_outlined,
              tone: StatusTone.warning,
              title: 'Déposer un diplôme',
              onTap: () {},
            ),
            ActionRow(
              icon: Icons.add_a_photo_outlined,
              tone: StatusTone.warning,
              title: 'Ajouter une photo de profil',
              subtitle: '20 % de vues en plus',
              onTap: () {},
            ),
            ActionRow(
              icon: Icons.note_add_outlined,
              tone: StatusTone.info,
              title: 'Ajouter des documents',
              onTap: () {},
            ),
            ActionRow(
              icon: Icons.description_outlined,
              tone: StatusTone.neutral,
              title: 'Modifier mon CV',
              subtitle: 'Indisponible',
              onTap: () {},
            ),
            ActionRow(
              icon: Icons.calendar_month_outlined,
              tone: StatusTone.info,
              title: 'Mon agenda',
              subtitle: 'Mes séances à domicile',
              onTap: () {},
            ),
            ActionRow(
              icon: Icons.credit_card_outlined,
              tone: StatusTone.success,
              title: 'Facturation et paiement',
              onTap: () {},
            ),
            ActionRow(
              icon: Icons.support_agent_outlined,
              tone: StatusTone.neutral,
              title: 'Nous contacter',
              onTap: () {},
            ),
          ],
        ),
      ),
    );
  });

  // =======================================================================
  // Les quatre écrans du 15/11, jamais vus rendus
  // =======================================================================
  //
  // Tous les quatre lisent au réseau par un `FutureProvider`. On remplace
  // donc le provider, et non le client HTTP : la famille `.family` se
  // remplace pour **l'argument demandé**, ce qui tient la fausse donnée au
  // plus près de l'écran et laisse `quizApiProvider` et
  // `coursVideoApiProvider` hors du montage — ils ne sont jamais lus.

  testWidgets('gérer un quiz en ligne', (tester) async {
    await photo(
      tester,
      'quiz-gerer-en-ligne',
      const QuizGererPage(quizId: 'qz-fractions'),
      donnees: [mesQuizProvider.overrideWith((ref) => _mesQuiz)],
    );
  });

  testWidgets('gérer un quiz, brouillon', (tester) async {
    // Le brouillon n'a pas de rangée « Résultats » et porte « Mettre en
    // ligne » : c'est l'autre moitié de l'écran, et elle ne se voit pas sur
    // la photo du quiz publié.
    await photo(
      tester,
      'quiz-gerer-brouillon',
      const QuizGererPage(quizId: 'qz-equations'),
      donnees: [mesQuizProvider.overrideWith((ref) => _mesQuiz)],
    );
  });

  testWidgets('gérer un quiz, suppression confirmée', (tester) async {
    // Le second temps de la suppression. Il naît d'un appui, donc il faut
    // l'appui : sans lui la photo ne montre que « Supprimer ce quiz », et
    // c'est la paire de boutons qu'on veut regarder.
    tester.view.physicalSize = const Size(720, 1600);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [mesQuizProvider.overrideWith((ref) => _mesQuiz)],
        child: MaterialApp(
          theme: AppTheme.light,
          debugShowCheckedModeBanner: false,
          home: const QuizGererPage(quizId: 'qz-fractions'),
        ),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));
    await tester.tap(find.text('Supprimer ce quiz'));
    await tester.pump();

    await expectLater(
      find.byType(MaterialApp),
      matchesGoldenFile('$_dossier/quiz-gerer-suppression.png'),
    );
  });

  testWidgets('les résultats d’un quiz', (tester) async {
    await photo(
      tester,
      'quiz-resultats',
      const QuizResultatsPage(quizId: 'qz-fractions'),
      donnees: [
        resultatsQuizProvider(
          'qz-fractions',
        ).overrideWith((ref) => _resultats),
      ],
    );
  });

  testWidgets('mes cours vidéo', (tester) async {
    await photo(
      tester,
      'cours-miens',
      const CoursMiensPage(),
      donnees: [mesCoursVideoProvider.overrideWith((ref) => _mesCours)],
    );
  });

  testWidgets('gérer un cours vidéo', (tester) async {
    // Les quatre états d'une vidéo sur une seule image : prête, en
    // préparation, échouée, en attente d'envoi.
    await photo(
      tester,
      'cours-gerer',
      const CoursGererPage(coursId: 'cv-trigonometrie'),
      donnees: [
        contenuDeMonCoursProvider(
          'cv-trigonometrie',
        ).overrideWith((ref) => _contenuDuCours),
      ],
    );
  });

  test('les routes existent toujours', () {
    // Une photo d'un écran qui n'est plus servi ne sert à rien. Ce contrôle
    // coûte une ligne et dit que les deux portes de l'arrivée sont encore
    // là.
    expect(Routes.login, isNotEmpty);
    expect(Routes.signup, isNotEmpty);
  });
}

// ===========================================================================
// La fausse donnée
// ===========================================================================
//
// Écrite à la main, et choisie pour **montrer les états intéressants**. Une
// donnée moyenne — trois quiz publiés, trois vidéos prêtes, des notes
// identiques — produit une image où tout va bien et ne dit rien. Chaque
// liste porte donc son cas limite : un quiz retiré, un élève sans prénom,
// une copie incomplète, une vidéo échouée.
//
// Les montants sont en GNF, dans l'ordre de grandeur réel d'un cours vidéo
// guinéen ; c'est la largeur du nombre rendu qui décide si la rangée tient.

/// Les quiz d'un professeur : un publié, un brouillon, un retiré.
final _mesQuiz = <QuizDuProfesseur>[
  const QuizDuProfesseur(
    id: 'qz-fractions',
    titre: 'Les fractions et les nombres décimaux',
    statut: 'PUBLISHED',
    etapes: 5,
  ),
  const QuizDuProfesseur(
    id: 'qz-equations',
    titre: 'Équations du premier degré',
    statut: 'DRAFT',
    etapes: 3,
  ),
  const QuizDuProfesseur(
    id: 'qz-geometrie',
    titre: 'Théorème de Thalès',
    statut: 'HIDDEN',
    etapes: 8,
  ),
];

/// Trois élèves, trois situations différentes.
///
/// Fatoumata a laissé deux étapes sans réponse : c'est la seule ligne qui
/// fait apparaître « · 2 sans réponse », et c'est la distinction que l'écran
/// existe pour porter. Le dernier n'a pas de prénom au profil, et doit se
/// lire « Élève » plutôt qu'un identifiant.
final _resultats = ResultatsDuQuiz(
  quizId: 'qz-fractions',
  titre: 'Les fractions et les nombres décimaux',
  etapes: 5,
  eleves: [
    EleveDuQuiz(
      userId: 'el-1',
      nom: 'Mariama Camara',
      repondues: 5,
      justes: 5,
      dernierPassage: DateTime(2026, 11, 12, 16, 40),
    ),
    EleveDuQuiz(
      userId: 'el-2',
      nom: 'Ibrahima Sow',
      repondues: 5,
      justes: 3,
      dernierPassage: DateTime(2026, 11, 11, 9, 15),
    ),
    EleveDuQuiz(
      userId: 'el-3',
      nom: 'Fatoumata Binta Barry',
      repondues: 3,
      justes: 2,
      dernierPassage: DateTime(2026, 11, 10, 20, 5),
    ),
    EleveDuQuiz(
      userId: 'el-4',
      nom: null,
      repondues: 1,
      justes: 0,
      dernierPassage: DateTime(2026, 11, 9, 7, 30),
    ),
  ],
);

/// Mes cours vidéo : en vente, brouillon, retiré.
final _mesCours = <MonCoursVideo>[
  const MonCoursVideo(
    id: 'cv-algebre',
    titre: 'Algèbre — 10e année, programme complet',
    statut: 'PUBLISHED',
    prix: 150000,
    chapitres: 6,
    elements: 18,
    achats: 23,
  ),
  const MonCoursVideo(
    id: 'cv-trigonometrie',
    titre: 'Trigonométrie, de zéro au baccalauréat',
    statut: 'DRAFT',
    prix: 85000,
    chapitres: 2,
    elements: 4,
    achats: 0,
  ),
  const MonCoursVideo(
    id: 'cv-physique',
    titre: 'Physique : forces et mouvement',
    statut: 'HIDDEN',
    prix: 120000,
    chapitres: 1,
    elements: 3,
    achats: 7,
  ),
];

/// Un cours en cours de dépôt, avec les quatre états de vidéo.
///
/// Une prête, donc « Mettre en vente » est proposé ; une en préparation,
/// donc le compte du sous-titre en parle ; une échouée et une en attente
/// d'envoi, pour voir les quatre pastilles côte à côte.
final _contenuDuCours = const ContenuDeMonCours(
  id: 'cv-trigonometrie',
  titre: 'Trigonométrie, de zéro au baccalauréat',
  statut: 'DRAFT',
  chapitres: [
    ChapitreDeMonCours(
      id: 'ch-1',
      titre: 'Le cercle trigonométrique',
      elements: [
        ElementDeMonCours(
          id: 'el-1',
          titre: 'Radians et degrés',
          statut: 'READY',
          secondes: 742,
        ),
        ElementDeMonCours(
          id: 'el-2',
          titre: 'Les angles remarquables',
          statut: 'TRANSFERRING',
          secondes: null,
        ),
      ],
    ),
    ChapitreDeMonCours(
      id: 'ch-2',
      titre: 'Sinus, cosinus et tangente',
      elements: [
        ElementDeMonCours(
          id: 'el-3',
          titre: 'Définir le sinus sur le cercle',
          statut: 'FAILED',
          secondes: null,
        ),
        ElementDeMonCours(
          id: 'el-4',
          titre: 'Résoudre un triangle rectangle',
          statut: 'PENDING_UPLOAD',
          secondes: null,
        ),
      ],
    ),
  ],
);
