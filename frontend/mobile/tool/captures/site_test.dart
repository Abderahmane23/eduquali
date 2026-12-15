@Tags(['captures'])
library;

import 'package:dio/dio.dart';
import 'package:drift/native.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:veriprof/core/constants/app_enums.dart';
import 'package:veriprof/core/network/api_client.dart';
import 'package:veriprof/core/network/network_status_service.dart';
import 'package:veriprof/core/security/secure_store.dart';
import 'package:veriprof/data/ai/ai_gateway.dart';
import 'package:veriprof/data/local/database/app_database.dart';
import 'package:veriprof/data/remote/catalogue_api.dart';
import 'package:veriprof/data/remote/classe_api.dart';
import 'package:veriprof/data/remote/cours_video_api.dart';
import 'package:veriprof/data/remote/live_api.dart';
import 'package:veriprof/data/remote/promotions_api.dart';
import 'package:veriprof/data/remote/sync_api.dart';
import 'package:veriprof/data/repositories/auth_repository.dart';
import 'package:veriprof/data/sync/sync_engine.dart';
import 'package:veriprof/domain/entities/job_models.dart';
import 'package:veriprof/domain/entities/live_models.dart';
import 'package:veriprof/domain/entities/teacher_profile.dart';
import 'package:veriprof/domain/usecases/matching_engine.dart';
import 'package:veriprof/domain/usecases/profile_completion.dart';
import 'package:veriprof/domain/usecases/trust_score.dart';
import 'package:veriprof/presentation/providers/core_providers.dart';
import 'package:veriprof/presentation/providers/feature_providers.dart';
import 'package:veriprof/presentation/providers/session_providers.dart';
import 'package:veriprof/presentation/screens/assistant/assistant_controller.dart';
import 'package:veriprof/presentation/screens/assistant/assistant_messages.dart';
import 'package:veriprof/presentation/screens/assistant/assistant_screen.dart';
import 'package:veriprof/presentation/screens/catalog/cours_gerer_page.dart';
import 'package:veriprof/presentation/screens/catalog/course_detail_page.dart';
import 'package:veriprof/presentation/screens/institution/classe_page.dart';
import 'package:veriprof/presentation/screens/institution/institution_promotions_tab.dart';
import 'package:veriprof/presentation/screens/institution/job_applicants_screen.dart';
import 'package:veriprof/presentation/screens/live/live_grid_page.dart';
import 'package:veriprof/presentation/screens/live/presence_proof_page.dart';
import 'package:veriprof/presentation/screens/live/teacher_live_page.dart';
import 'package:veriprof/presentation/screens/shared/teacher_public_profile_screen.dart';
import 'package:veriprof/presentation/screens/teacher/teacher_offers_tab.dart';

import 'banc.dart';

/// Les écrans de l'application montrés sur le site public.
///
///     flutter test tool/captures/site_test.dart
///     python frontend/web/scripts/ecrans_du_site.py
///
/// --- Ce que ces images ont le droit de montrer ---------------------------
///
/// Le propriétaire ne veut ni prix, ni numéro de téléphone réel, ni
/// tutoiement sur le site. Les données sont donc des exemples choisis pour
/// cela — et le site écrit « Exemple » sous chaque écran.
///
/// Les écrans, eux, sont ceux de l'APK : même code, mêmes polices, même
/// moteur. Refaire ces images après tout changement d'écran : une capture
/// périmée montre un produit qui n'existe plus.
void main() {
  const dossier = 'build/captures-site';
  const telephone = Size(390, 844);
  late AppDatabase db;

  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    db = AppDatabase.forTesting(NativeDatabase.memory());
    await initializeDateFormatting('fr_FR');
    await chargerPolices();
  });

  tearDownAll(() => db.close());

  List<Override> socle(AuthSession? session) {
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
      if (session != null) ...[
        currentSessionProvider.overrideWithValue(session),
        sessionProvider.overrideWith((ref) => _Session(session)),
      ],
    ];
  }

  AuthSession compte(UserRole role, String prenom, String nom) => AuthSession(
    userId: 'u_site',
    role: role,
    phone: '',
    firstName: prenom,
    lastName: nom,
    plan: 'MASTER',
    planRenewsAt: DateTime(2027, 1, 31),
  );

  Future<void> photo(
    WidgetTester tester,
    String nom,
    Widget ecran, {
    AuthSession? session,
    List<Override> donnees = const [],
    double defiler = 0,
  }) async {
    await poser(
      tester,
      taille: telephone,
      overrides: [...socle(session), ...donnees],
      ecran: ecran,
    );
    if (defiler > 0) {
      await tester.drag(
        find.byType(Scrollable).first,
        Offset(0, -defiler),
        warnIfMissed: false,
      );
      await tester.pump(const Duration(milliseconds: 400));
    }
    await enregistrer(tester, '$nom.png', dossier: dossier);
  }

  testWidgets('preuve', (tester) async {
    await photo(
      tester,
      'preuve',
      const PresenceProofPage(sessionId: 's1'),
      donnees: [liveApiProvider.overrideWithValue(_Direct())],
    );
  });

  testWidgets('classe', (tester) async {
    await photo(
      tester,
      'classe',
      const ClassePage(teacherId: 't1', nomDuProfesseur: 'Mamadou Diallo'),
      donnees: [
        elevesDeLaClasseProvider('t1').overrideWith((ref) => _eleves),
      ],
    );
  });

  testWidgets('direct, côté élève', (tester) async {
    await photo(
      tester,
      'direct-eleve',
      const LiveGridPage(),
      session: compte(UserRole.student, 'Aïssatou', 'Bah'),
      donnees: [liveApiProvider.overrideWithValue(_Direct())],
    );
  });

  testWidgets('direct, côté professeur', (tester) async {
    await photo(
      tester,
      'direct-prof',
      const TeacherLivePage(),
      session: compte(UserRole.teacher, 'Mamadou', 'Diallo'),
      donnees: [
        liveApiProvider.overrideWithValue(_Direct()),
        currentTeacherProfileProvider.overrideWith(
          (ref) => Stream.value(_mariama),
        ),
      ],
    );
  });

  testWidgets('candidatures', (tester) async {
    await photo(
      tester,
      'candidatures',
      const JobApplicantsScreen(jobId: 'j1'),
      session: compte(UserRole.institution, 'Groupe scolaire', 'Exemple'),
      donnees: [
        applicantsProvider('j1').overrideWith((ref) async => _candidats),
        jobDetailProvider('j1').overrideWith((ref) async => _offres.first),
      ],
    );
  });

  testWidgets('offres', (tester) async {
    await photo(
      tester,
      'offres',
      const TeacherOffersTab(),
      session: compte(UserRole.teacher, 'Mariama', 'Condé'),
      donnees: [opportunitiesProvider.overrideWith((ref) async => _offres)],
    );
  });

  testWidgets('fiche', (tester) async {
    await photo(
      tester,
      'fiche',
      const TeacherPublicProfileScreen(teacherId: 't1'),
      donnees: [
        teacherProfileByIdProvider('t1').overrideWith((ref) async => _mariama),
      ],
    );
  });

  testWidgets('annonces', (tester) async {
    await photo(
      tester,
      'annonces',
      const InstitutionPromotionsTab(),
      session: compte(UserRole.institution, 'Groupe scolaire', 'Exemple'),
      donnees: [
        institutionPromotionsProvider.overrideWith((ref) async => _annonces),
      ],
    );
  });

  testWidgets('cours', (tester) async {
    await photo(
      tester,
      'cours',
      const CourseDetailPage(courseId: 'c1'),
      session: compte(UserRole.student, 'Aïssatou', 'Bah'),
      donnees: [ficheDeCoursProvider('c1').overrideWith((ref) async => _cours)],
      // Sans bande-annonce, le haut est un aplat : on montre le programme.
      defiler: 230,
    );
  });

  testWidgets('cours, côté professeur', (tester) async {
    await photo(
      tester,
      'cours-prof',
      const CoursGererPage(coursId: 'c1'),
      session: compte(UserRole.teacher, 'Mamadou', 'Diallo'),
      donnees: [
        contenuDeMonCoursProvider('c1').overrideWith((ref) async => _monCours),
      ],
    );
  });

  testWidgets('assistant', (tester) async {
    await photo(
      tester,
      'assistant',
      const AssistantScreen(),
      session: compte(UserRole.student, 'Aïssatou', 'Bah'),
      donnees: [
        assistantProvider.overrideWith((ref) => _Conversation()),
        // En ligne, l'assistant vient du serveur : sans ceci l'écran porte le
        // bandeau « Aucun serveur configuré », que personne ne voit jamais.
        aiGatewayProvider.overrideWithValue(const _EnLigne()),
        quotaAssistantProvider.overrideWith((ref) async => null),
      ],
    );
  });
}

// ===========================================================================
// Les exemples. Ni prix, ni numéro, ni établissement réel.
// ===========================================================================

const _maths = RefItem(id: 'math', name: 'Mathématiques', code: 'MATH');
const _physique = RefItem(id: 'phys', name: 'Physique', code: 'PHYS');
const _dixieme = RefItem(id: 'n10', name: '10e année', code: '10E');
const _onzieme = RefItem(id: 'n11', name: '11e année', code: '11E');
const _terminale = RefItem(id: 'nt', name: 'Terminale', code: 'TLE');

const _eleves = <EleveDeLaClasse>[
  EleveDeLaClasse(id: '1', nom: 'Mariama Diallo', inscrit: true),
  EleveDeLaClasse(id: '2', nom: 'Kadiatou Bah', inscrit: true),
  EleveDeLaClasse(id: '3', nom: 'Ibrahima Sow', inscrit: true),
  EleveDeLaClasse(id: '4', nom: 'Ousmane Camara', inscrit: false),
];

TeacherProfile _profil(
  String id,
  String prenom,
  String nom,
  int annees,
  VerificationStatus diplome,
) => TeacherProfile(
  teacherId: id,
  userId: 'u_$id',
  firstName: prenom,
  lastName: nom,
  phone: '',
  city: 'Conakry',
  headline: 'Professeur de mathématiques',
  bio:
      'J’enseigne les mathématiques et la physique au lycée. Je reprends '
      'chaque chapitre avec des exercices corrigés.',
  availability: Availability.available,
  identityStatus: VerificationStatus.verified,
  diplomaStatus: diplome,
  yearsExperience: annees,
  capabilities: const [
    TeachingCapability(
      subject: _maths,
      levels: [_dixieme, _onzieme, _terminale],
      certifiedScores: {'n10': 88, 'n11': 84, 'nt': 81},
    ),
    TeachingCapability(
      subject: _physique,
      levels: [_dixieme, _onzieme],
      certifiedScores: {'n10': 79, 'n11': 76},
    ),
  ],
  certifications: const [],
  experiences: const [],
  diplomas: [
    DiplomaItem(
      id: 'd_$id',
      diplomaType: 'Licence',
      institutionName: 'Université',
      graduationYear: 2018,
      status: diplome,
      field: 'Mathématiques',
    ),
  ],
  completion: const ProfileCompletion(rate: 100, steps: []),
  trust: const TrustScore(value: 82, dimensions: []),
  badges: {
    TrustBadge.identity,
    if (diplome == VerificationStatus.verified) ...[
      TrustBadge.diploma,
      TrustBadge.competency,
    ],
  },
  reputation: ReputationStats(yearsExperience: annees),
);

final _mariama = _profil(
  't1',
  'Mariama',
  'Condé',
  8,
  VerificationStatus.verified,
);

final _candidats = <RankedCandidate>[
  RankedCandidate(
    profile: _mariama,
    match: const MatchScore(value: 92, factors: []),
    applicationId: 'a1',
    applicationStatus: ApplicationStatus.shortlisted,
    shortlisted: true,
  ),
  RankedCandidate(
    profile: _profil('t2', 'Ousmane', 'Sylla', 5, VerificationStatus.verified),
    match: const MatchScore(value: 84, factors: []),
    applicationId: 'a2',
    applicationStatus: ApplicationStatus.sent,
  ),
  RankedCandidate(
    profile: _profil('t3', 'Kadiatou', 'Bah', 3, VerificationStatus.pending),
    match: const MatchScore(value: 71, factors: []),
    applicationId: 'a3',
    applicationStatus: ApplicationStatus.sent,
  ),
];

JobOffer _offre(
  String id,
  String titre,
  RefItem matiere,
  List<RefItem> classes,
  String ecole,
  InstitutionType type,
  ContractType contrat,
) => JobOffer(
  id: id,
  institution: InstitutionSummary(
    id: 'i_$id',
    name: ecole,
    type: type,
    city: 'Conakry',
  ),
  title: titre,
  subject: matiere,
  levels: classes,
  city: 'Conakry',
  contractType: contrat,
  visibility: JobVisibility.public,
  status: JobStatus.published,
  publishedAt: DateTime.now().subtract(const Duration(days: 2)),
);

final _offres = <JobOffer>[
  _offre(
    'o1',
    'Professeur de mathématiques',
    _maths,
    const [_onzieme, _terminale],
    'Groupe scolaire Exemple',
    InstitutionType.highSchool,
    ContractType.permanent,
  ),
  _offre(
    'o2',
    'Professeur de physique',
    _physique,
    const [_dixieme],
    'Centre de formation Exemple',
    InstitutionType.trainingCenter,
    ContractType.hourly,
  ),
];

final _annonces = <MaPromotion>[
  MaPromotion(
    id: 'p1',
    titre: 'Inscriptions ouvertes pour la rentrée',
    statut: 'ACTIVE',
    affichages: 142,
    message: 'De la 7e année à la Terminale. Visite de l’école le samedi.',
    finLe: DateTime.now().add(const Duration(days: 21)),
  ),
  MaPromotion(
    id: 'p2',
    titre: 'Journée portes ouvertes',
    statut: 'ACTIVE',
    affichages: 58,
    message: 'Rencontrez nos professeurs et visitez les salles.',
    finLe: DateTime.now().add(const Duration(days: 9)),
  ),
];

final _cours = FicheDeCours(
  cours: CoursEnVitrine(
    id: 'c1',
    titre: 'Les fonctions, chapitre par chapitre',
    description:
        'Lire une courbe, trouver le sens de variation, résoudre un problème. '
        'Chaque vidéo se termine par un exercice corrigé.',
    professeurId: 't1',
    professeur: 'Mariama Condé',
    matiereId: 'math',
    matiere: 'Mathématiques',
    prix: 0,
    net: 0,
    achete: true,
    creeLe: DateTime(2026, 11, 2),
  ),
  chapitres: const [
    ChapitreAnnonce(
      id: 'ch1',
      titre: 'Les fonctions affines',
      elements: [
        ElementAnnonce(
          id: 'e1',
          genre: 'VIDEO',
          titre: 'Lire une droite',
          secondes: 1080,
        ),
        ElementAnnonce(
          id: 'e2',
          genre: 'VIDEO',
          titre: 'Trouver l’équation',
          secondes: 900,
        ),
      ],
    ),
    ChapitreAnnonce(
      id: 'ch2',
      titre: 'Le sens de variation',
      elements: [
        ElementAnnonce(
          id: 'e3',
          genre: 'VIDEO',
          titre: 'Dresser un tableau de variation',
          secondes: 1320,
        ),
        ElementAnnonce(
          id: 'e4',
          genre: 'DOCUMENT',
          titre: 'La fiche d’exercices',
        ),
      ],
    ),
  ],
);

const _monCours = ContenuDeMonCours(
  id: 'c1',
  titre: 'Les fonctions, chapitre par chapitre',
  statut: 'PUBLISHED',
  chapitres: [
    ChapitreDeMonCours(
      id: 'ch1',
      titre: 'Les fonctions affines',
      elements: [
        ElementDeMonCours(
          id: 'e1',
          titre: 'Lire une droite',
          statut: 'READY',
          secondes: 1080,
        ),
        ElementDeMonCours(
          id: 'e2',
          titre: 'Trouver l’équation',
          statut: 'READY',
          secondes: 900,
        ),
      ],
    ),
    ChapitreDeMonCours(
      id: 'ch2',
      titre: 'Le sens de variation',
      elements: [
        ElementDeMonCours(
          id: 'e3',
          titre: 'Dresser un tableau de variation',
          statut: 'READY',
          secondes: 1320,
        ),
      ],
    ),
  ],
);

class _Conversation extends AssistantController {
  _Conversation() : super(null) {
    state = const AssistantState(
      messages: [
        UserMessage('Je n’ai pas compris le théorème de Thalès.'),
        AssistantText(
          'On le prend par le dessin, c’est plus simple.\n\n'
          'Tracez deux droites qui se croisent en A. Placez B et C sur la '
          'première, D et E sur la seconde, avec (BD) parallèle à (CE).\n\n'
          'Essayez : AB = 3 cm, AC = 7,5 cm et AD = 4 cm. '
          'Quel rapport écririez-vous en premier ?',
        ),
        UserMessage('AB sur AC ?'),
        AssistantText(
          'Oui. Calculez-le, puis dites-moi à quel autre rapport il est égal.',
        ),
      ],
    );
  }
}

/// La session, posée d'avance : « Mes séances » ne se lit que connecté.
class _Session extends StateNotifier<AsyncValue<AuthSession?>>
    implements SessionController {
  _Session(AuthSession session) : super(AsyncValue.data(session));

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _EnLigne implements AiGateway {
  const _EnLigne();

  @override
  bool get isDemo => false;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// Le direct, sans serveur.
class _Direct extends LiveApi {
  _Direct() : super(Dio());

  static final _samedi = () {
    final j = DateTime.now();
    final ecart = (DateTime.saturday - j.weekday + 7) % 7;
    return DateTime(j.year, j.month, j.day + (ecart == 0 ? 7 : ecart), 16);
  }();

  @override
  Future<PresenceProof> presenceProof(String sessionId) async => PresenceProof(
    sessionId: 's1',
    startsAt: DateTime(2026, 12, 12, 16),
    durationMinutes: 60,
    minutesAttended: 52,
    checkpointsAnswered: 3,
    checkpointsTotal: 3,
    studentName: 'Aïssatou',
    joinedAt: DateTime(2026, 12, 12, 16, 4),
    title: 'Le théorème de Thalès',
    subject: 'Mathématiques',
    level: '10e année',
    replay: 'READY',
  );

  @override
  Future<List<LiveSessionSummary>> sessions({
    String? subjectId,
    String? levelId,
    int? days,
  }) async => const [];

  @override
  Future<List<MySession>> mySessions() async => [
    MySession(
      enrolmentId: 'e1',
      enrolmentStatus: 'CONFIRMED',
      sessionId: 's1',
      startsAt: _samedi,
      durationMinutes: 60,
      status: 'PLANNED',
      price: 0,
      subject: const LiveRef(id: 'math', name: 'Mathématiques'),
      level: const LiveRef(id: 'n10', name: '10e année'),
      title: 'Le théorème de Thalès',
    ),
    MySession(
      enrolmentId: 'e2',
      enrolmentStatus: 'CONFIRMED',
      sessionId: 's2',
      startsAt: _samedi.subtract(const Duration(days: 7)),
      durationMinutes: 60,
      status: 'ENDED',
      price: 0,
      minutesAttended: 52,
      replay: 'READY',
      subject: const LiveRef(id: 'phys', name: 'Physique'),
      level: const LiveRef(id: 'n10', name: '10e année'),
      title: 'Les forces et le mouvement',
    ),
  ];

  @override
  Future<List<TeacherSession>> teacherSessions() async => [
    for (final (i, t) in const [
      'Le théorème de Thalès',
      'Les équations',
      'Les fonctions',
    ].indexed)
      TeacherSession(
        id: 's$i',
        startsAt: i == 0
            ? DateTime.now().subtract(const Duration(minutes: 24))
            : _samedi.add(Duration(days: i * 2)),
        durationMinutes: 60,
        status: i == 0 ? 'LIVE' : 'PLANNED',
        seatsTaken: const [12, 9, 14][i],
        seats: 15,
        title: t,
        subject: 'Mathématiques',
      ),
  ];

  @override
  Future<Roster> roster(String sessionId) async => const Roster(
    expected: 12,
    present: 10,
    entries: [
      RosterEntry(enrolmentId: '1', name: 'Aïssatou', present: true, minutes: 24),
      RosterEntry(enrolmentId: '2', name: 'Mariama', present: true, minutes: 23),
      RosterEntry(enrolmentId: '3', name: 'Ibrahima', present: true, minutes: 21),
      RosterEntry(enrolmentId: '4', name: 'Kadiatou', present: true, minutes: 24),
      RosterEntry(enrolmentId: '5', name: 'Ousmane', present: false, minutes: 0),
    ],
  );
}
