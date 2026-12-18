import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/constants/app_constants.dart';
import '../../core/constants/app_enums.dart';
import '../../core/network/api_client.dart';
import '../../core/network/network_status_service.dart';
import '../../core/security/identity_checks.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';

import '../../core/notifications/rappel_seance.dart';
import '../../core/security/secure_store.dart';
import '../../core/storage/document_pipeline.dart';
import '../../data/local/database/app_database.dart';
import '../../data/remote/account_api.dart';
import '../../data/remote/chat_api.dart';
import '../../data/remote/classe_api.dart';
import '../../data/remote/emploi_api.dart';
import '../../data/remote/bandes_annonces_api.dart';
import '../../data/remote/abonnement_api.dart';
import '../../data/remote/achats_api.dart';
import '../../data/remote/telechargements_api.dart';
import '../../data/remote/catalogue_api.dart';
import '../../data/remote/etablissements_api.dart';
import '../../data/remote/professeurs_api.dart';
import '../../data/remote/cours_video_api.dart';
import '../../data/remote/devoirs_api.dart';
import '../../data/remote/revenus_api.dart';
import '../../data/repositories/chat_cache_repository.dart';
import '../../data/remote/vitrine_api.dart';
import '../../data/remote/compteurs_api.dart';
import '../../data/remote/live_api.dart';
import '../../data/remote/mot_de_passe_api.dart';
import '../../data/remote/promotions_api.dart';
import '../../data/remote/points_api.dart';
import '../../data/remote/quiz_api.dart';
import '../../data/remote/appareils_api.dart';
import '../../data/remote/numero_api.dart';
import '../../data/remote/sync_api.dart';
import '../../data/remote/supabase_auth_api.dart';
import '../../data/repositories/auth_repository.dart';
import '../../data/repositories/contracts_repository.dart';
import '../../data/repositories/conversations_repository.dart';
import '../../data/repositories/favourites_repository.dart';
import '../../data/repositories/payment_methods_repository.dart';
import '../../data/repositories/promotions_repository.dart';
import '../../data/repositories/stats_repository.dart';
import '../../data/repositories/video_courses_repository.dart';
import '../../data/repositories/tutoring_sessions_repository.dart';
import '../../data/repositories/catalog_repository.dart';
import '../../data/repositories/student_repository.dart';
import '../../data/repositories/course_content_repository.dart';
import '../../data/repositories/job_repository.dart';
import '../../data/repositories/notification_repository.dart';
import '../../data/repositories/teacher_repository.dart';
import '../../data/repositories/test_repository.dart';
import '../../data/repositories/tutoring_repository.dart';
import '../../data/repositories/verification_repository.dart';
import '../../data/repositories/video_likes_repository.dart';
import '../../data/sync/sync_engine.dart';

/// Injection des dependances (§38, §39).
///
/// Les services longue durée — base, réseau, synchronisation — sont
/// initialises une seule fois au demarrage puis injectes via `overrideWithValue`.

final databaseProvider = Provider<AppDatabase>(
  (ref) => throw UnimplementedError('databaseProvider doit etre surcharge'),
);

final secureStoreProvider = Provider<SecureStore>((ref) => SecureStore());

/// Le rappel d'une séance, une heure avant.
///
/// Un seul pour toute l'application : le plugin tient une table de rappels
/// programmés, et deux instances se marcheraient dessus — la seconde
/// réinitialiserait ce que la première a posé.
final rappelSeanceProvider = Provider<RappelSeance>(
  (ref) => RappelSeance(FlutterLocalNotificationsPlugin()),
);

final networkServiceProvider = Provider<NetworkStatusService>(
  (ref) =>
      throw UnimplementedError('networkServiceProvider doit etre surcharge'),
);

final syncEngineProvider = Provider<SyncEngine>(
  (ref) => throw UnimplementedError('syncEngineProvider doit etre surcharge'),
);

final dioProvider = Provider<Dio>(
  (ref) => buildApiClient(() => ref.read(secureStoreProvider).accessToken),
);

final syncApiProvider = Provider<SyncApi>(
  (ref) => SyncApi(ref.watch(dioProvider)),
);

/// La verification « ce numero a-t-il deja un compte ? ».
///
/// Pose ici et non dans le controleur du parcours : il sert la premiere page
/// des quatre parcours, et un client construit a la volee dans un ecran
/// perdrait le `Dio` configure — donc l'adresse du serveur et les reglages de
/// delai, qui sont ce qui fait tenir l'application sur un reseau guineen.
final numeroApiProvider = Provider<NumeroApi>(
  (ref) => NumeroApi(ref.watch(dioProvider)),
);

/// Les trois appareils d'un compte.
///
/// Pose ici pour la meme raison que `numeroApiProvider` : il sert a
/// l'ouverture de session, et un client construit a la volee perdrait le
/// `Dio` configure — donc l'adresse du serveur, le jeton et les delais.
final appareilsApiProvider = Provider<AppareilsApi>(
  (ref) => AppareilsApi(ref.watch(dioProvider)),
);

/// Les cours en direct : grille, inscription, rediffusion, presence.
///
/// Le seul point de sortie vers le serveur pour cette fonction. Elle ne passe
/// pas par Drift et ne se synchronise pas : une place se prend au serveur, un
/// jeton de salle expire, et une adresse de rediffusion est signee pour
/// quelques heures. Les trois perdent leur sens en differe.
final liveApiProvider = Provider<LiveApi>(
  (ref) => LiveApi(ref.watch(dioProvider)),
);

/// Les promotions d'etablissement, telles que le serveur les choisit.
///
/// Serveur uniquement, et pour deux raisons : la formule decide qui en voit
/// (payer, c'est ne plus voir de publicite) et l'ordre est une regle produit
/// — la moins vue d'abord. Les deux, recopiees dans le client, seraient
/// contournables ou divergeraient.
final promotionsApiProvider = Provider<PromotionsApi>(
  (ref) => PromotionsApi(ref.watch(dioProvider)),
);

/// Les groupes de discussion : un cours en direct, un contrat.
///
/// Serveur uniquement pour la lecture et l'envoi. L'appartenance est calculee
/// par Postgres (`est_membre_groupe`) et non par le telephone : un client qui
/// deciderait lui-meme de ce qu'il peut lire deciderait d'entrer dans un
/// groupe d'enfants. Et un message doit arriver aux autres — une file qui
/// rattrape dans une heure fait repondre a une question oubliee.
final chatApiProvider = Provider<ChatApi>(
  (ref) => ChatApi(ref.watch(dioProvider)),
);

/// L'ecole, ses professeurs, ses eleves.
///
/// Serveur uniquement, et sans file de rattrapage : `institution_teachers`
/// et `teacher_students` n'ont aucune politique d'ecriture, parce que c'est
/// de ces lignes que se deduit l'appartenance a un groupe d'enfants. Une
/// file qui creerait des comptes professeur depuis un telephone deconnecte
/// est exactement ce qu'on ne veut pas.
final classeApiProvider = Provider<ClasseApi>(
  (ref) => ClasseApi(ref.watch(dioProvider)),
);

/// L'espace emploi : offres, candidatures, candidats, salon de recrutement.
///
/// Serveur uniquement depuis le 18/12 : la base du téléphone ne recevait que
/// ce que le téléphone écrivait, et le recrutement d'une école sur le site et
/// d'un professeur sur le téléphone ne se rencontraient jamais.
final emploiApiProvider = Provider<EmploiApi>(
  (ref) => EmploiApi(ref.watch(dioProvider)),
);

/// Les compteurs d'une video : vues, j'aime, partages, questions.
///
/// Serveur uniquement, pour la meme raison : `course_views` et
/// `course_likes` n'ont aucune politique d'ecriture. Une vue vaut au moins
/// trente secondes, et c'est le serveur qui le verifie — un client qui
/// insererait lui-meme choisirait son propre nombre de secondes, et le lot 6
/// paie 10 000 GNF pour mille vues.
final compteursApiProvider = Provider<CompteursApi>(
  (ref) => CompteursApi(ref.watch(dioProvider)),
);

/// Les bandes-annonces : quinze secondes du debut d'un cours.
///
/// Serveur uniquement, et sans rattrapage hors ligne : l'adresse de lecture
/// est signee pour quelques minutes. La garder pour plus tard donnerait une
/// adresse expiree, c'est-a-dire un lecteur qui ne demarre pas sans dire
/// pourquoi.
final bandesAnnoncesApiProvider = Provider<BandesAnnoncesApi>(
  (ref) => BandesAnnoncesApi(ref.watch(dioProvider)),
);

/// Les quiz.
///
/// Serveur uniquement, et sans rattrapage hors ligne. Ce n'est pas une
/// facilite : `quiz_answers` n'a aucune politique de lecture, donc la
/// correction n'existe que sur le serveur. Une copie locale rendrait le
/// passage possible sans reseau et le quiz inutile — il suffirait de lire la
/// reponse dans la base du telephone.
///
/// Voir `lib/data/SOURCES.md` pour la regle, et l'en-tete de `quiz_api.dart`
/// pour le raisonnement complet.
final quizApiProvider = Provider<QuizApi>(
  (ref) => QuizApi(ref.watch(dioProvider)),
);

/// La vitrine des cours video.
///
/// Serveur, et c'est la correction du 23/10 : la copie locale de
/// `video_courses` ne recevait JAMAIS rien du serveur — la descente de la
/// synchronisation est un bouchon, et la table n'est pas poussable. Les deux
/// catalogues etaient disjoints, et chacun avait l'air complet.
///
/// Voir `lib/data/SOURCES.md` pour la regle, et `sources_test.dart` qui la
/// garde.
final catalogueApiProvider = Provider<CatalogueApi>(
  (ref) => CatalogueApi(ref.watch(dioProvider)),
);

/// Ce qu'une ecole et un professeur voient de leur vitrine.
final vitrineApiProvider = Provider<VitrineApi>(
  (ref) => VitrineApi(ref.watch(dioProvider)),
);

/// Les professeurs, lus sur le serveur et non dans la base locale.
final professeursApiProvider = Provider<ProfesseursApi>(
  (ref) => ProfesseursApi(ref.watch(dioProvider)),
);

/// Les etablissements, lus sur le serveur et non dans la base locale.
final etablissementsApiProvider = Provider<EtablissementsApi>(
  (ref) => EtablissementsApi(ref.watch(dioProvider)),
);

/// Ce qu'un professeur a gagne, calcule par le serveur.
final revenusApiProvider = Provider<RevenusApi>(
  (ref) => RevenusApi(ref.watch(dioProvider)),
);

/// Les devoirs, les notes et les exercices.
final devoirsApiProvider = Provider<DevoirsApi>(
  (ref) => DevoirsApi(ref.watch(dioProvider)),
);

/// Publier un cours video **sur le serveur**, et y deposer ses videos.
///
/// Jusqu'au 27/10, le telephone ecrivait ses cours dans la seule base locale :
/// un cours publie depuis l'application n'existait que sur cet appareil, et
/// son auteur lui-meme ne le retrouvait pas — son catalogue lit le serveur.
final coursVideoApiProvider = Provider<CoursVideoApi>(
  (ref) => CoursVideoApi(ref.watch(dioProvider)),
);

/// L'achat d'un cours video (A6).
final achatsApiProvider = Provider<AchatsApi>(
  (ref) => AchatsApi(ref.watch(dioProvider)),
);

/// La formule du compte : l'acheter, et lire ce que le serveur en sait.
final abonnementApiProvider = Provider<AbonnementApi>(
  (ref) => AbonnementApi(ref.watch(dioProvider)),
);

/// Le mot de passe : le retrouver avec un code, et le changer.
final motDePasseApiProvider = Provider<MotDePasseApi>(
  (ref) => MotDePasseApi(ref.watch(dioProvider)),
);

/// La derniere reponse du serveur sur le compte ouvert, ou nul.
///
/// Ecrite par la session a chaque ouverture — une seule lecture du serveur
/// sert a la fois a recopier la formule et a savoir s'il faut rappeler la fin
/// de l'essai. Deux lectures pour un seul ecran, ce serait du forfait depense
/// pour rien.
final droitsDuCompteProvider = StateProvider<DroitsDuCompte?>((ref) => null);

/// Garder un cours sur l'appareil (A7).
final telechargementsApiProvider = Provider<TelechargementsApi>(
  (ref) => TelechargementsApi(ref.watch(dioProvider)),
);

/// Les messages d'un groupe, gardes sur l'appareil.
///
/// C'est **le seul** chemin par lequel l'ecran de groupe lit ses messages :
/// le reseau ecrit dans Drift, Drift notifie, l'ecran se redessine. Voir le
/// commentaire du depot, qui explique d'ou vient ce choix et ce qu'il coutait
/// de ne pas l'avoir.
final chatCacheProvider = Provider<ChatCacheRepository>(
  (ref) => ChatCacheRepository(
    ref.watch(databaseProvider),
    ref.watch(chatApiProvider),
  ),
);

/// Les messages d'un groupe, en flux.
final messagesDuGroupeProvider =
    StreamProvider.family<List<ChatMessage>, String>(
      (ref, groupId) => ref.watch(chatCacheProvider).veille(groupId),
    );

/// Les compteurs d'un cours, relus a l'ouverture du lecteur.
///
/// Nul quand la lecture a echoue — hors ligne, ou serveur absent. La colonne
/// laterale montre alors les nombres de la base locale, qui sont ceux de la
/// derniere synchronisation : un chiffre un peu vieux vaut mieux qu'un
/// gabarit vide a la place d'un bouton.
final compteursProvider = FutureProvider.family<Compteurs?, String>(
  (ref, courseId) => ref.watch(compteursApiProvider).lire(courseId),
);

/// Les professeurs de l'etablissement connecte.
final professeursDeLEcoleProvider = FutureProvider(
  (ref) => ref.watch(classeApiProvider).professeurs(),
);

/// Les invitations qu'un professeur a recues d'ecoles.
///
/// Rend une liste vide sans serveur, et non une erreur : la section du
/// tableau de bord disparait alors, au lieu d'afficher un bandeau d'echec
/// pour quelque chose qu'on n'a probablement pas.
final invitationsRecuesProvider = FutureProvider<List<Invitation>>(
  (ref) => ref.watch(classeApiProvider).invitations(),
);

/// Les classes ou une ecole a inscrit cet eleve, et qui attendent sa reponse.
final invitationsEleveProvider = FutureProvider<List<Invitation>>(
  (ref) => ref.watch(classeApiProvider).invitations(eleve: true),
);

/// Les eleves d'une classe.
final elevesDeLaClasseProvider =
    FutureProvider.family<List<EleveDeLaClasse>, String>(
      (ref, teacherId) => ref.watch(classeApiProvider).eleves(teacherId),
    );

/// Points de fidelite et concours.
///
/// Serveur uniquement, et pour une raison de fond : le solde est la somme d'un
/// journal que le serveur seul ecrit, et un rang se calcule sur les copies de
/// tous les autres. Les calculer ici donnerait deux chiffres pour la meme
/// question, et c'est celui du telephone qu'on croirait.
final pointsApiProvider = Provider<PointsApi>(
  (ref) => PointsApi(ref.watch(dioProvider)),
);

/// Le contenu d'un cours video : chapitres, elements, commentaires.
final courseContentRepositoryProvider = Provider<CourseContentRepository>(
  (ref) => CourseContentRepository(
    ref.watch(databaseProvider),
    ref.watch(syncEngineProvider),
  ),
);

final documentPipelineProvider = Provider<DocumentPipeline>(
  (ref) => DocumentPipeline(),
);

final identityCheckProvider = Provider<IdentityCheckService>(
  (ref) => const LocalIdentityCheckService(),
);

// --- Depots.

final catalogRepositoryProvider = Provider<CatalogRepository>(
  (ref) => CatalogRepository(ref.watch(databaseProvider)),
);

/// Les coeurs sur les cours video.
///
/// Le serveur decide (`POST /courses/:id/like`), la table locale se souvient
/// pour que les coeurs s'affichent sans reseau. Voir l'en-tete du depot.
final videoLikesRepositoryProvider = Provider<VideoLikesRepository>(
  (ref) => VideoLikesRepository(
    ref.watch(databaseProvider),
    ref.watch(coursVideoApiProvider),
  ),
);

final teacherRepositoryProvider = Provider<TeacherRepository>(
  (ref) => TeacherRepository(
    ref.watch(databaseProvider),
    ref.watch(syncEngineProvider),
    // Les competences passent par leur route : ce sont des ensembles, et la
    // file generique ecrit une ligne.
    account: AccountApi.isConfigured
        ? AccountApi(ref.watch(dioProvider))
        : null,
  ),
);

final jobRepositoryProvider = Provider<JobRepository>(
  (ref) => JobRepository(
    ref.watch(teacherRepositoryProvider),
    ref.watch(emploiApiProvider),
  ),
);

final studentRepositoryProvider = Provider<StudentRepository>(
  (ref) => StudentRepository(
    ref.watch(databaseProvider),
    ref.watch(syncEngineProvider),
  ),
);

final tutoringRepositoryProvider = Provider<TutoringRepository>(
  (ref) => TutoringRepository(
    ref.watch(databaseProvider),
    ref.watch(syncEngineProvider),
  ),
);

final testRepositoryProvider = Provider<TestRepository>(
  (ref) => TestRepository(
    ref.watch(databaseProvider),
    ref.watch(syncEngineProvider),
  ),
);

final verificationRepositoryProvider = Provider<VerificationRepository>(
  (ref) => VerificationRepository(
    ref.watch(databaseProvider),
    ref.watch(syncEngineProvider),
    ref.watch(documentPipelineProvider),
    ref.watch(identityCheckProvider),
  ),
);

final notificationRepositoryProvider = Provider<NotificationRepository>(
  (ref) => NotificationRepository(ref.watch(databaseProvider)),
);

final authRepositoryProvider = Provider<AuthRepository>((ref) {
  final network = ref.watch(networkServiceProvider);
  return AuthRepository(
    ref.watch(databaseProvider),
    ref.watch(secureStoreProvider),
    isServerReachable: () => network.state == NetworkState.serverAvailable,
    // Declare le compte au serveur juste apres l'inscription : sans elle, le
    // telephone creait une identite chez Supabase et aucune ligne `profiles`.
    account: AccountApi.isConfigured
        ? AccountApi(ref.watch(dioProvider))
        : null,
    // L'identite partagee avec le site, quand un projet Supabase a ete
    // configure a la compilation. Sinon `null`, et l'application reste
    // entierement locale comme avant.
    identity: SupabaseAuthApi.isConfigured
        ? SupabaseAuthApi(ref.watch(dioProvider))
        : null,
  );
});

// --- États transverses.

/// État réseau courant (§42).
final networkStateProvider = StreamProvider<NetworkState>((ref) {
  final service = ref.watch(networkServiceProvider);
  return service.stream;
});

/// État de la synchronisation (§44).
final syncStateProvider = StreamProvider<SyncState>((ref) {
  final engine = ref.watch(syncEngineProvider);
  return engine.stream;
});

/// Vrai lorsque l'application fonctionne en mode degrade.
final isOfflineProvider = Provider<bool>((ref) {
  final state = ref.watch(networkStateProvider).valueOrNull;
  final service = ref.watch(networkServiceProvider);
  return (state ?? service.state).isOffline;
});

// --- Referentiel.

final subjectsProvider = FutureProvider(
  (ref) async => ref.watch(catalogRepositoryProvider).subjects(),
);

final levelsProvider = FutureProvider(
  (ref) async => ref.watch(catalogRepositoryProvider).levels(),
);

final levelsByCategoryProvider = FutureProvider(
  (ref) async => ref.watch(catalogRepositoryProvider).levelsByCategory(),
);

/// Les trois profils du second cycle (sciences mathématiques, sciences
/// expérimentales, sciences sociales).
final paymentMethodsRepositoryProvider = Provider(
  (ref) => PaymentMethodsRepository(
    ref.watch(databaseProvider),
    ref.watch(syncEngineProvider),
  ),
);

final promotionsRepositoryProvider = Provider(
  (ref) => PromotionsRepository(
    ref.watch(databaseProvider),
    ref.watch(syncEngineProvider),
  ),
);

final videoCoursesRepositoryProvider = Provider(
  (ref) => VideoCoursesRepository(
    ref.watch(databaseProvider),
    ref.watch(syncEngineProvider),
  ),
);

final favouritesRepositoryProvider = Provider(
  (ref) => FavouritesRepository(
    ref.watch(databaseProvider),
    ref.watch(syncEngineProvider),
  ),
);

final conversationsRepositoryProvider = Provider(
  (ref) => ConversationsRepository(
    ref.watch(databaseProvider),
    ref.watch(syncEngineProvider),
  ),
);

final statsRepositoryProvider = Provider(
  (ref) => StatsRepository(ref.watch(databaseProvider)),
);

final contractsRepositoryProvider = Provider(
  (ref) => ContractsRepository(
    ref.watch(databaseProvider),
    ref.watch(syncEngineProvider),
  ),
);

final tutoringSessionsRepositoryProvider = Provider(
  (ref) => TutoringSessionsRepository(ref.watch(databaseProvider)),
);

final filieresProvider = FutureProvider(
  (ref) async => ref.watch(catalogRepositoryProvider).filieres(),
);

final citiesProvider = FutureProvider<List<String>>((ref) async {
  final fromData = await ref.watch(catalogRepositoryProvider).cities();
  // Les villes de référence restent proposees même sans donnée locale.
  return {...AppConstants.cities, ...fromData}.toList()..sort();
});
