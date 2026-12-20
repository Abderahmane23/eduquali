import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/constants/app_enums.dart';
import '../providers/core_providers.dart';
import '../providers/session_providers.dart';
import '../screens/catalog/cours_gerer_page.dart';
import '../screens/catalog/cours_miens_page.dart';
import '../screens/progres/examens_page.dart';
import '../screens/progres/olympiades_page.dart';
import '../screens/progres/demande_de_groupe_page.dart';
import '../screens/progres/rapport_page.dart';
import '../screens/quiz/quiz_catalogue_page.dart';
import '../screens/quiz/quiz_form_page.dart';
import '../screens/quiz/quiz_gerer_page.dart';
import '../screens/quiz/quiz_lancer_page.dart';
import '../screens/quiz/quiz_miens_page.dart';
import '../screens/quiz/quiz_passage_page.dart';
import '../screens/quiz/quiz_resultats_page.dart';
import '../screens/quiz/quiz_types_page.dart';
import '../screens/auth/landing_screen.dart';
import '../screens/auth/login_screen.dart';
import '../screens/auth/otp_screen.dart';
import '../screens/assistant/assistant_screen.dart';
import '../screens/auth/splash_screen.dart';
import '../screens/institution/institution_shell.dart';
import '../screens/institution/classe_page.dart';
import '../screens/institution/recruter_professeur_page.dart';
import '../screens/kyc/kyc_flow_screen.dart';
import '../controllers/onboarding_flow_controller.dart'
    show OnboardingAudience, onboardingSpecProvider;
import '../screens/onboarding/completer_screen.dart';
import '../screens/onboarding/onboarding_flow_screen.dart';
import '../screens/messages/messages_screen.dart';
import '../screens/onboarding/presentation_screen.dart';
import '../screens/onboarding/signup_completion.dart';
import '../screens/onboarding/signup_flow_screen.dart';
import '../screens/eleve/institution_detail_screen.dart';
import '../screens/contests/contests_page.dart';
import '../screens/notes/bulletin_page.dart';
import '../screens/notes/correction_page.dart';
import '../screens/notes/devoirs_page.dart';
import '../screens/contests/shop_page.dart';
import '../screens/eleve/eleve_shell.dart';
import '../screens/institution/job_applicants_screen.dart';
import '../screens/institution/publish_job_screen.dart';
import '../screens/institution/teacher_search_screen.dart';
import '../screens/recruitment/salon_page.dart';
import '../screens/shared/notifications_screen.dart';
import '../screens/eleve/espace_page.dart';
import '../screens/shared/sync_screen.dart';
import '../screens/shared/teacher_public_profile_screen.dart';
import '../screens/teacher/applications_screen.dart';
import '../screens/teacher/availability_screen.dart';
import '../screens/teacher/certifications_screen.dart';
import '../screens/teacher/diploma_form_screen.dart';
import '../screens/teacher/diplomas_screen.dart';
import '../screens/teacher/experience_screen.dart';
import '../screens/teacher/identity_screen.dart';
import '../screens/teacher/job_detail_screen.dart';
import '../screens/teacher/profile_completion_screen.dart';
import '../screens/teacher/profile_edit_screen.dart';
import '../screens/teacher/subjects_screen.dart';
import '../screens/teacher/teacher_levels_screen.dart';
import '../screens/teacher/teacher_offers_tab.dart';
import '../screens/teacher/teacher_shell.dart';
import '../screens/teacher/test_intro_screen.dart';
import '../screens/teacher/test_result_screen.dart';
import '../screens/teacher/test_review_screen.dart';
import '../screens/teacher/test_runner_screen.dart';
import '../screens/teacher/tests_screen.dart';
import '../screens/tutoring/teacher_tutoring_screen.dart';
import '../screens/auth/password_reset_screen.dart';
import '../screens/billing/payment_methods_page.dart';
import '../screens/shared/contact_screen.dart';
import '../screens/catalog/catalog_page.dart';
import '../screens/catalog/course_form_page.dart';
import '../screens/catalog/course_detail_page.dart';
import '../screens/catalog/achat_page.dart';
import '../screens/catalog/ressource_form_page.dart';
import '../screens/live/rattrapage_page.dart';
import '../screens/catalog/course_player_page.dart';
import '../screens/catalog/fil_court_page.dart';
import '../screens/live/live_grid_page.dart';
import '../screens/live/live_room_page.dart';
import '../screens/chat/chat_groups_page.dart';
import '../screens/chat/chat_room_page.dart';
import '../screens/live/publish_course_page.dart';
import '../screens/live/presence_proof_page.dart';
import '../screens/live/session_replay_page.dart';
import '../screens/live/teacher_live_page.dart';
import '../screens/catalog/promotion_form_page.dart';
import '../screens/institution/home_teachers_screen.dart';
import '../screens/institution/institution_promotions_tab.dart';
import '../screens/dashboards/calendar_page.dart';
import '../screens/dashboards/contract_detail_screen.dart';
import '../screens/dashboards/contracts_screen.dart';
import '../screens/dashboards/institution_dashboard.dart';
import '../screens/dashboards/payments_screen.dart';
import '../screens/dashboards/teacher_dashboard.dart';
import '../screens/dashboards/teacher_profile_page.dart';
import '../screens/tutoring/tutoring_availability_screen.dart';
import '../screens/tutoring/tutoring_setup_screen.dart';
import '../screens/tutoring/tutoring_offer_form_screen.dart';

/// Routes de l'application (§55, §56).
abstract final class Routes {
  static const splash = '/';
  static const login = '/login';
  static const otp = '/otp';

  /// Écrans de présentation, après la création du compte.
  static const presentation = '/bienvenue';

  /// Compléter son profil, après l’inscription à trois informations.
  ///
  /// Atteignable à tout moment, et pas seulement depuis le pop-up : les
  /// questions repoussées restent utiles une semaine plus tard.
  static const completerLeProfil = '/profil/completer';

  /// Ce qui decide du premier ecran, pose juste apres la creation du
  /// compte. Vide pour une ecole : elle va droit au pop-up.
  static const essentiel = '/profil/essentiel';

  /// Le pop-up « votre compte est pret ». Une adresse et non un etat : les
  /// ecrans essentiels passent entre l’inscription et lui.
  static const comptePret = '/profil/compte-pret';

  /// Écran du code pour un compte donné.
  ///
  /// Construit ici et nulle part ailleurs : écrire l'URL à la main a déjà
  /// produit un `\$userId` échappé, qui envoyait le texte « $userId » au lieu
  /// de l'identifiant — et chaque inscription finissait sur « Compte
  /// introuvable ».
  static String otpFor(String userId) =>
      Uri(path: otp, queryParameters: {'userId': userId}).toString();

  /// Accueil d'un profil connecté.
  ///
  /// Une seule table pour les trois écrans qui ouvrent une session (splash,
  /// connexion, code) : chacun la réécrivait, et deux sur trois oubliaient
  /// le parent, envoyé alors dans l'espace enseignant.
  static String homeFor(UserRole role) => switch (role) {
    UserRole.institution => institutionHome,
    // L'etudiant majeur partage l'espace du parent : meme scolarite suivie,
    // memes contrats, meme calendrier. Lui en construire un second ne
    // changerait que le mot « enfant ».
    UserRole.student => eleveHome,
    _ => teacherHome,
  };

  static const teacherHome = '/teacher';
  static const teacherOffers = '/teacher/offers';
  static const teacherApplications = '/teacher/applications';
  static const teacherAssistant = '/teacher/assistant';
  static const teacherMessages = '/teacher/messages';
  static const teacherProfile = '/teacher/profile';
  static const teacherIdentityFlow = '/teacher/identity/flow';
  static const teacherProfileEdit = '/teacher/profile/edit';

  /// L'agenda du professeur.
  ///
  /// Quitte la barre du bas le 28/10 et quitte la coquille avec elle : il
  /// s'ouvre depuis le profil, donc il lui faut sa propre barre de titre et
  /// sa fleche de retour. [CalendarPage] n'a pas de `Scaffold` a elle — la
  /// coquille du parent l'affiche comme onglet — donc c'est la route qui
  /// l'habille.
  static const teacherCalendar = '/teacher/calendrier';

  /// Les cours en direct, **cote professeur**, dans la barre du bas.
  ///
  /// La meme page que [live], que le site sert deja sous l'onglet « Direct ».
  /// Un chemin a part, et non [live] directement, pour une raison de
  /// navigation : `/direct` est une route publique posee **hors** de la
  /// coquille, et y mener depuis un onglet ferait disparaitre la barre du
  /// bas. Un onglet qui fait disparaitre les autres onglets ressemble a une
  /// sortie de l'application.
  static const teacherDirect = '/teacher/direct';
  static const teacherCatalog = '/teacher/catalogue';

  /// Les tests de competence. Ils vivaient au fond du profil ; un test passe
  /// est ce qui fait remonter une fiche, donc il se rejoint depuis le profil.
  static const teacherTests = '/teacher/tests';
  static const eleveCatalog = '/eleve/catalogue';

  /// Creation d'un cours video (note du 21/09).
  static const courseNew = '/cours/nouveau';

  /// Mes cours video, brouillons compris. Le chemin de retour qui
  /// manquait : le depot se fait en un seul passage, et sans cette liste
  /// un cours depose ne se revoyait jamais.
  static const coursMiens = '/cours/mes-cours';

  /// Un cours et l'etat de ses videos : c'est `READY` qui autorise la
  /// mise en vente.
  static String coursGerer(String coursId) =>
      '/cours/$coursId/gerer';

  /// Les quiz (lot 13, 30/10).
  ///
  /// `/quiz` est la liste publique — la section « quiz gratuits ». Les trois
  /// autres sont ecrits ici et non en clair a chaque appel : le chemin d'un
  /// quiz se compose d'un identifiant, et une faute de frappe dans l'un des
  /// quatre appels ne se verrait qu'a l'execution.
  // La série du 20/12 : examens blancs, Olympiades, rapport aux parents.
  static const examens = '/examens';
  static String examenPasser(String id) => '/examens/$id';
  static const olympiades = '/olympiades';
  static const rapport = '/rapport';

  /// Une demande pour rejoindre une classe (20/12) : le chemin des
  /// notifications `DEMANDE_GROUPE`.
  static String demandeDeGroupe(String id) => '/demandes-groupe/$id';

  static const quizList = '/quiz';
  static const quizTypes = '/quiz/types';
  static const quizNew = '/quiz/nouveau';

  /// L'ecran d'apres « Terminer » : tester, ou lancer.
  static String quizLancer(String quizId, {int etapes = 0}) =>
      '/quiz/$quizId/lancer?etapes=$etapes';

  /// L'essai de l'auteur sur son propre brouillon.
  static String quizEssai(String quizId) => '/quiz/$quizId/essai';

  /// Passer un quiz publie.
  static String quizPasser(String quizId) => '/quiz/$quizId';

  /// Les quiz du professeur, brouillons compris. C'est le chemin de retour
  /// vers une saisie interrompue — sans lui, ecrire le brouillon en base
  /// n'aurait servi a rien.
  static const quizMiens = '/teacher/quiz';

  /// Reprendre un brouillon, a l'etape suivante.
  static String quizSaisie(String quizId, {required int depart}) =>
      '/quiz/$quizId/saisie?depart=$depart';

  /// L'ecran d'un quiz : modifier, essayer, resultats, publier, retirer,
  /// supprimer.
  ///
  /// Un appui dans « Mes quiz » menait droit dans la saisie pour un
  /// brouillon et droit dans le passage pour un quiz en ligne : deux
  /// gestes choisis a la place de l'auteur, dont le plus engageant des
  /// deux — regarder son quiz y ajoutait une etape.
  static String quizGerer(String quizId) => '/quiz/$quizId/gerer';

  /// Qui a passe ce quiz, et ce qu'il a obtenu (migration 0066).
  static String quizResultats(String quizId) =>
      '/quiz/$quizId/resultats';

  /// La grille des cours en direct.
  ///
  /// Publique, comme sur le site : on consulte un emploi du temps avant
  /// d'ouvrir un compte. La rediffusion, elle, exige une place payee — le
  /// serveur refuse de signer l'adresse autrement.
  static const live = '/direct';

  /// La salle d'une séance. Le chemin était écrit en clair à chaque endroit
  /// qui l'ouvre ; une faute de frappe dans l'un n'aurait été vue qu'à
  /// l'exécution.
  static String liveRoom(String sessionId) => '/direct/$sessionId/salle';

  /// La rediffusion d'une séance. Rassemblée ici pour la même raison, et
  /// parce qu'un des trois appels partait vers `Navigator.pushReplacementNamed`
  /// — qui attend un *nom* de route, pas un chemin, et qu'aucune route d'ici
  /// ne porte. Le bouton « Voir la rediffusion » plantait donc à la fin de
  /// chaque séance.
  /// La preuve de presence d'une seance passee.
  ///
  /// « Votre enfant etait la. Vous le voyez. » Reservee a la famille qui
  /// detient la place et au professeur du cours : le serveur rend le meme
  /// 404 a tout autre compte qu'a une seance inexistante.
  static String presenceProof(String sessionId) =>
      '/direct/$sessionId/presence';

  static String sessionReplay(String sessionId) =>
      '/direct/$sessionId/rediffusion';

  /// Le cours en direct **côté professeur** : qui est attendu, qui est entré,
  /// et de quoi les faire venir. Distinct de [live], qui est la grille vue par
  /// le public.
  static const teacherLive = '/direct/animer';

  /// Le lecteur d'un cours : chapitres, videos, commentaires (02/10).
  /// La fiche d'un cours : prix, programme, bande-annonce.
  ///
  /// C'est la que menent le catalogue, l'accueil et le fil. Le telephone n'en
  /// avait pas : `/cours/<id>` ouvrait directement le lecteur, et un visiteur
  /// qui n'avait pas achete y lisait « ce cours n'a pas encore de chapitre ».
  /// C'etait faux, et cela le faisait renoncer.
  ///
  /// Le site a la meme paire — `/cours/:id` et `/cours/:id/lecture` — depuis
  /// le debut.
  static String courseDetail(String id) => '/cours/$id';

  /// Le lecteur, pour qui a achete. La fiche y mene.
  static String coursePlayer(String id) => '/cours/$id/lecture';

  /// La fiche d'une ressource : video, document ou lien (A3, D2).
  ///
  /// Sans chapitre, elle va dans la bibliotheque de son auteur — ce qu'A1 a
  /// rendu possible, et ce dont A4 a besoin pour poser une ressource
  /// existante sur une seance.
  static String ressourceNouvelle({String? chapitreId}) => chapitreId == null
      ? '/ressource/nouvelle'
      : '/ressource/nouvelle?chapitre=$chapitreId';

  /// L'achat (A6). La fiche y mene quand le cours n'est pas encore paye.
  ///
  /// Le titre et le prix passent en parametres de requete : ils sont deja a
  /// l'ecran d'ou l'on vient, et les relire ferait attendre devant une page
  /// vide pour une information qu'on avait.
  static String courseBuy(String id, {required String titre, required int prix}) =>
      '/cours/$id/achat?titre=${Uri.encodeComponent(titre)}&prix=$prix';

  /// Configuration d'une promotion d'etablissement (note du 21/09).
  static const promotionNew = '/promotion/nouvelle';

  /// Moyens de paiement et factures, communs aux quatre profils (21/09).
  static const paymentMethods = '/paiement/moyens';

  /// L'espace pris par les cours gardes sur l'appareil (A7).
  static const espace = '/espace';

  /// Le rattrapage : les seances passees et l'etat de leur rediffusion (B3).
  static const rattrapage = '/rattrapage';

  /// Joindre Eduquali, commun aux quatre profils.
  static const contact = '/contact';

  /// Les groupes de discussion : un par cours en direct suivi.
  ///
  /// Un seul ecran pour les quatre profils : la liste ne montre que les
  /// groupes dont on est membre, et l'appartenance se deduit de la relation.
  static const chatGroups = '/discussions';

  /// Publier un cours en direct. Le parcours manquait entierement : sans lui,
  /// aucun cours n'existait, donc aucune seance, aucune place, aucun groupe.
  static const publishCourse = '/direct/publier';

  /// Un groupe ouvert.
  static String chatGroup(String id) => '/discussions/$id';

  /// La boite de messages d'un etablissement.
  ///
  /// Le professeur et la famille ont la leur dans un onglet ; l'etablissement
  /// en a cinq deja, et un sixieme rendrait la barre illisible. Elle se
  /// rejoint donc par une action rapide et par la cloche.
  static const institutionMessages = '/institution/messages';

  /// Les professeurs de cours a domicile, page separee (note du 21/09).
  static const institutionHomeTeachers = '/institution/repetiteurs';

  /// Creation du compte professeur, en une page (maquette du 21/09).

  /// Mot de passe oublie : recuperation par numero ou par courriel.
  static const passwordReset = '/mot-de-passe-oublie';
  static const eleveCalendar = '/eleve/calendrier';

  // --- Contrats et echeances (maquette du 21/09), partages par les trois
  // roles : chacun voit le meme contrat de son cote.
  static const contracts = '/contrats';
  static const payments = '/paiements';
  static String contract(String id) => '/contrats/$id';

  /// Inscription complete : decouverte, choix du profil, parcours du profil.
  static const signup = '/inscription';
  static const teacherOnboarding = '/onboarding/teacher';
  static const institutionOnboarding = '/onboarding/institution';

  /// L'ecran d'entree : on cherche d'abord, on ouvre un compte ensuite.
  static const notifications = '/notifications';

  static const landing = '/decouvrir';

  // --- La recherche publique a quitte le routeur (23/10) -----------------
  //
  // `/recherche` et `discoverFor(query)` servaient l'ecran de resultats
  // ouvert a tous : on cherchait « maths », on voyait des professeurs, et le
  // compte n'etait reclame qu'au moment d'en contacter un.
  //
  // La porte se ferme. Un compte est demande a l'arrivee, et le gratuit le
  // remplace. Le chemin part avec l'ecran plutot que de rester dans
  // `publicPaths` : une route publique sans entree est un lien profond que
  // personne ne surveille.
  //
  // Pour la rouvrir : ce bloc, l'entree de `publicPaths`, la `GoRoute`, et
  // un bouton sur l'arrivee. Rien d'autre n'en dependait.

  static const eleveOnboarding = '/onboarding/eleve';

  static const eleveHome = '/eleve';
  static const eleveTeachers = '/eleve/professeurs';
  static const eleveProfile = '/eleve/profil';

  /// L'assistant, cote famille.
  ///
  /// La constante manquait alors que l'onglet existe depuis son ajout : une
  /// action rapide ne pouvait donc pas y mener, seulement la barre du bas.
  /// Meme defaut que `eleveCatalog`, qui a vecu sans route du 21/09 au
  /// 25/10 — un lien vers elle renvoyait sur l'accueil sans rien dire.
  static const eleveAssistant = '/eleve/assistant';

  /// Concours hebdomadaires, classement et points de fidelite.
  ///
  /// Un seul ecran pour les deux : on y vient pour voir ou l'on se situe, et
  /// pour verifier ce qu'on a gagne. Deux routes separees auraient demande de
  /// deviner laquelle ouvrir depuis l'accueil.
  static const contests = '/concours';

  /// Les notes des eleves d'une famille. Demandee le 25/10 dans les actions
  /// rapides du parent, et posee le 26/10 avec la fonctionnalite.
  static const notes = '/notes';

  /// Les devoirs et exercices d'un professeur.
  static const devoirs = '/devoirs';

  /// La correction d'un devoir : toute la classe sur un ecran.
  static String correction(String devoirId) => '/devoirs/$devoirId';

  /// Ce que les points permettent d'obtenir.
  ///
  /// Separee des concours : on va voir la boutique pour se motiver, et le
  /// classement pour se situer. Les melanger noierait le solde entre deux
  /// podiums.
  static const shop = '/boutique';

  /// L'annuaire des etablissements. Il occupait un onglet ; il est devenu une
  /// action rapide, parce qu'un parent ouvre l'application pour savoir quand
  /// son enfant a cours, pas pour parcourir un annuaire.
  static const eleveSchools = '/eleve/ecoles';

  /// Le fil de bandes-annonces, en plein ecran.
  ///
  /// `?depart=` dit sur quel cours ouvrir : on a touche une vignette, et
  /// c'est celle-la qu'on veut voir. Un parametre de requete et non de
  /// chemin, parce qu'il est facultatif — `/fil` seul est une adresse
  /// valable, qui commence au premier.
  static const filCourtPath = '/fil';

  static String filCourt({String? depart}) => depart == null || depart.isEmpty
      ? filCourtPath
      : Uri(path: filCourtPath, queryParameters: {'depart': depart}).toString();

  /// La fiche publique d'un etablissement.
  ///
  /// Hors des espaces de role, comme `/teachers/:id` : une ecole se regarde
  /// depuis l'accueil d'un professeur comme depuis celui d'une famille.
  static const institutionDetail = '/etablissements/:id';

  /// Son adresse, pour un etablissement donne.
  static String institutionFor(String id) => '/etablissements/$id';

  static const institutionHome = '/institution';
  static const institutionSearch = '/institution/search';

  /// L'ecole inscrit un de ses professeurs (22/10).
  static const recruterProfesseur = '/institution/recruter';

  /// La classe d'un professeur : ses eleves, et ceux qui restent a inviter.
  /// Deux appelants, un seul ecran — le professeur et l'ecole qui l'emploie
  /// y voient la meme liste.
  static String classe(String teacherId) => '/classe/$teacherId';
  static const institutionJobs = '/institution/jobs';

  /// Publier une offre.
  ///
  /// Elle etait tapee a la main dans un `context.push` et dans la
  /// declaration de sa route : deux chaines pour un chemin, et la seconde
  /// qui ne bougerait pas avec la premiere.
  static const institutionJobsNew = '/institution/jobs/new';

  /// Les chiffres de la mise en avant. Un onglet et non une page enfouie :
  /// ce qui est paye tous les mois se consulte tous les mois.
  static const institutionPromotions = '/institution/promotions';
  static const institutionProfile = '/institution/profile';
}

/// Le chemin appartient-il a l'espace d'un **autre** role ?
///
/// La comparaison porte sur des segments entiers, jamais sur un simple
/// prefixe de texte. `'/teachers/t_123'.startsWith('/teacher')` vaut vrai :
/// la fiche publique d'un professeur etait donc prise pour l'espace
/// enseignant, et un etablissement qui l'ouvrait depuis sa recherche se
/// retrouvait renvoye a son accueil, sans un mot d'explication.
/// Les ecrans qui s'ouvrent sans session.
///
/// On regarde avant d'ouvrir un compte : l'ecran d'entree et les resultats
/// de recherche n'en demandent pas. Ce qu'ils montrent est ce qu'un
/// professeur publie de lui-meme ; les coordonnees restent masquees jusqu'au
/// recrutement (§30).
///
/// Sortie de la fermeture du routeur pour etre lisible et testable : une
/// regle d'acces recopiee dans un test ne protege que la copie.
const publicPaths = {
  Routes.splash,
  Routes.landing,
  Routes.login,
  Routes.signup,
  Routes.passwordReset,
  Routes.otp,
};

bool belongsToOtherSpace({required String path, required UserRole role}) {
  const spaces = {
    '/teacher': UserRole.teacher,
    '/institution': UserRole.institution,
    '/eleve': UserRole.student,
  };
  for (final entry in spaces.entries) {
    final inSpace = path == entry.key || path.startsWith('${entry.key}/');
    if (!inSpace) continue;
    if (role != entry.value) return true;
  }
  return false;
}

/*
 * `_passeLeBarrage` est partie avec le barrage, le 12/12.
 *
 * Elle listait les chemins atteignables alors que l'essentiel n'etait pas
 * repondu — l'ecran essentiel, le pop-up, le profil, l'abonnement. Une
 * liste de portes sans barrage est un reste qu'on finit par recabler sans
 * s'en apercevoir.
 */

final routerProvider = Provider<GoRouter>((ref) {
  return GoRouter(
    initialLocation: Routes.splash,
    routes: [
      GoRoute(path: Routes.splash, builder: (_, _) => const SplashScreen()),
      GoRoute(path: Routes.login, builder: (_, _) => const LoginScreen()),
      GoRoute(path: Routes.landing, builder: (_, _) => const LandingScreen()),
      GoRoute(
        path: Routes.presentation,
        builder: (_, _) => const PresentationScreen(),
      ),
      GoRoute(
        path: Routes.otp,
        builder: (_, state) =>
            OtpScreen(userId: state.uri.queryParameters['userId'] ?? ''),
      ),

      // --- Espace enseignant (§55), navigation par onglets.
      ShellRoute(
        builder: (_, state, child) =>
            TeacherShell(location: state.uri.path, child: child),
        routes: [
          GoRoute(
            path: Routes.teacherHome,
            builder: (_, _) => const TeacherDashboard(),
          ),
          GoRoute(
            path: Routes.teacherOffers,
            builder: (_, _) => const TeacherOffersTab(),
          ),
          GoRoute(
            path: Routes.teacherApplications,
            builder: (_, _) => const ApplicationsScreen(),
          ),
          GoRoute(
            path: Routes.teacherAssistant,
            builder: (_, _) => const AssistantScreen(),
          ),
          GoRoute(
            path: Routes.teacherMessages,
            // La page combinee : les groupes de cours **et** les fils a deux.
            // Pas un onglet de plus — la barre du professeur en compte six, et
            // l'etablissement cinq. Les deux formes de discussion vivent au
            // meme endroit, comme dans n'importe quelle messagerie.
            builder: (_, _) => const ChatGroupsPage(),
          ),
          GoRoute(
            path: Routes.teacherCatalog,
            builder: (_, _) => const CatalogPage(),
          ),
          GoRoute(
            path: Routes.teacherDirect,
            builder: (_, _) => const LiveGridPage(),
          ),
          GoRoute(
            path: Routes.teacherProfile,
            builder: (_, _) => const TeacherProfilePage(),
          ),
        ],
      ),

      /*
       * L'agenda, hors de la coquille depuis le 28/10.
       *
       * Il s'ouvre depuis le profil, pas depuis la barre. Pose ici plutot que
       * dans la coquille pour deux raisons : la barre n'a plus d'onglet a
       * allumer pour lui — elle allumerait « Accueil », qui est faux — et il
       * lui faut une fleche de retour vers l'ecran d'ou l'on vient.
       *
       * Le `Scaffold` est **ici** et non dans [CalendarPage] : la coquille du
       * parent affiche la meme page comme onglet, et un `Scaffold` interieur
       * y empilerait deux barres de titre.
       */
      GoRoute(
        path: Routes.teacherCalendar,
        builder: (_, _) => Scaffold(
          appBar: AppBar(title: const Text('Mon agenda')),
          body: const CalendarPage(),
        ),
      ),

      // Parcours profil.
      GoRoute(
        path: '/teacher/profile/edit',
        builder: (_, _) => const ProfileEditScreen(),
      ),
      GoRoute(
        path: '/teacher/completion',
        builder: (_, _) => const ProfileCompletionScreen(),
      ),
      GoRoute(
        path: '/teacher/identity',
        builder: (_, _) => const IdentityScreen(),
      ),
      GoRoute(
        path: Routes.teacherIdentityFlow,
        builder: (_, _) => const KycFlowScreen(),
      ),
      GoRoute(
        path: Routes.teacherOnboarding,
        builder: (_, _) => const TeacherOnboardingScreen(),
      ),
      GoRoute(
        path: Routes.institutionOnboarding,
        builder: (_, _) => const InstitutionOnboardingScreen(),
      ),
      GoRoute(
        path: Routes.eleveOnboarding,
        builder: (_, _) => const EleveOnboardingScreen(),
      ),

      // Entree normale : la decouverte precede le choix du profil. Les trois
      // routes ci-dessus restent utilisables comme entrees directes.
      GoRoute(
        path: Routes.institutionHomeTeachers,
        builder: (_, _) => const HomeTeachersScreen(),
      ),
      GoRoute(
        path: Routes.paymentMethods,
        builder: (_, _) => const PaymentMethodsPage(),
      ),
      GoRoute(path: Routes.contact, builder: (_, _) => const ContactScreen()),
      // Les groupes. La liste avant le motif dynamique, pour la meme raison
      // que `/cours/nouveau` : go_router prend la premiere route qui
      // correspond.
      GoRoute(
        path: Routes.chatGroups,
        builder: (_, _) => const ChatGroupsPage(),
      ),
      GoRoute(
        path: '/discussions/:groupId',
        builder: (_, state) => ChatRoomPage(
          groupId: state.pathParameters['groupId']!,
          // Le nom voyage avec la navigation : l'en-tete s'affiche tout de
          // suite au lieu d'attendre une lecture du serveur pour se remplir.
          title: state.uri.queryParameters['nom'],
        ),
      ),
      // La boite de messages de l'etablissement.
      //
      // La constante existait avec sa justification ecrite, la tuile « Mes
      // messages » de son accueil la poussait, et **aucune route ne la
      // declarait** : depuis le 02/10, un etablissement pouvait ecrire a un
      // professeur et tombait sur l'ecran d'erreur de go_router en cherchant
      // la reponse. `MessagesPage` et `conversationsProvider` le servaient
      // pourtant deja tous les deux.
      GoRoute(
        path: Routes.institutionMessages,
        builder: (_, _) => const ChatGroupsPage(),
      ),
      GoRoute(
        path: Routes.promotionNew,
        builder: (_, _) => const PromotionFormPage(),
      ),
      GoRoute(
        path: Routes.courseNew,
        builder: (_, _) => const CourseFormPage(),
      ),
      /*
       * Mes cours, et un cours — AVANT `/cours/:courseId`.
       *
       * Meme regle que pour `/cours/nouveau`, et elle a deja servi deux
       * fois : go_router prend la premiere route qui correspond, donc un
       * motif dynamique place en tete prendrait « mes-cours » pour un
       * identifiant. L'ecran s'ouvrirait, demanderait un cours nomme
       * « mes-cours », et afficherait « introuvable ».
       */
      GoRoute(
        path: Routes.coursMiens,
        builder: (_, _) => const CoursMiensPage(),
      ),
      GoRoute(
        path: '/cours/:coursId/gerer',
        builder: (_, state) =>
            CoursGererPage(coursId: state.pathParameters['coursId']!),
      ),

      /*
       * Les quiz.
       *
       * L'ORDRE compte, et pas qu'un peu : go_router prend la premiere route
       * qui correspond. `/quiz/:quizId` place avant `/quiz/types` capturerait
       * « types » et « nouveau » comme identifiants de quiz — l'ecran
       * s'ouvrirait, demanderait un quiz nomme « nouveau », et afficherait
       * « Quiz introuvable ». Rien ne dirait que c'est le routage.
       *
       * C'est la meme note qu'au-dessus pour `/cours/nouveau`, et elle a deja
       * servi une fois.
       */
      GoRoute(path: Routes.examens, builder: (_, _) => const ExamensPage()),
      GoRoute(
        path: '/examens/:id',
        builder: (_, state) =>
            ExamenPassagePage(examenId: state.pathParameters['id']!),
      ),
      GoRoute(
        path: Routes.olympiades,
        builder: (_, _) => const OlympiadesPage(),
      ),
      GoRoute(path: Routes.rapport, builder: (_, _) => const RapportPage()),
      GoRoute(
        path: '/demandes-groupe/:id',
        builder: (_, state) =>
            DemandeDeGroupePage(demandeId: state.pathParameters['id']!),
      ),
      GoRoute(
        path: Routes.quizList,
        builder: (_, _) => const QuizCataloguePage(),
      ),
      GoRoute(path: Routes.quizTypes, builder: (_, _) => const QuizTypesPage()),
      GoRoute(
        path: Routes.quizNew,
        builder: (_, state) =>
            QuizFormPage(type: state.uri.queryParameters['type'] ?? 'QA'),
      ),
      GoRoute(
        path: '/quiz/:quizId/lancer',
        builder: (_, state) => QuizLancerPage(
          quizId: state.pathParameters['quizId']!,
          etapes: int.tryParse(state.uri.queryParameters['etapes'] ?? '') ?? 0,
        ),
      ),
      GoRoute(path: Routes.quizMiens, builder: (_, _) => const QuizMiensPage()),
      GoRoute(
        path: '/quiz/:quizId/saisie',
        builder: (_, state) => QuizFormPage(
          quizId: state.pathParameters['quizId'],
          depart: int.tryParse(state.uri.queryParameters['depart'] ?? '') ?? 1,
        ),
      ),
      GoRoute(
        path: '/quiz/:quizId/essai',
        builder: (_, state) => QuizPassagePage(
          quizId: state.pathParameters['quizId']!,
          essai: true,
        ),
      ),
      /*
       * L'ecran d'un quiz, et ses resultats — AVANT `/quiz/:quizId`.
       *
       * Deux segments de plus, donc deux motifs plus specifiques. Le
       * commentaire en tete de ce bloc dit pourquoi l ordre compte :
       * go_router prend la premiere route qui correspond.
       */
      GoRoute(
        path: '/quiz/:quizId/gerer',
        builder: (_, state) =>
            QuizGererPage(quizId: state.pathParameters['quizId']!),
      ),
      GoRoute(
        path: '/quiz/:quizId/resultats',
        builder: (_, state) =>
            QuizResultatsPage(quizId: state.pathParameters['quizId']!),
      ),
      GoRoute(
        path: '/quiz/:quizId',
        builder: (_, state) =>
            QuizPassagePage(quizId: state.pathParameters['quizId']!),
      ),
      // Apres `/cours/nouveau`, et non avant : go_router prend la
      // premiere route qui correspond, et un motif dynamique place en tete
      // aurait capture « nouveau » comme identifiant de cours.
      GoRoute(
        path: '/cours/:courseId',
        builder: (_, state) =>
            CourseDetailPage(courseId: state.pathParameters['courseId']!),
      ),
      GoRoute(
        path: '/cours/:courseId/lecture',
        builder: (_, state) =>
            CoursePlayerPage(courseId: state.pathParameters['courseId']!),
      ),
      GoRoute(
        path: '/cours/:courseId/achat',
        builder: (_, state) => AchatPage(
          coursId: state.pathParameters['courseId']!,
          titre: state.uri.queryParameters['titre'] ?? 'Ce cours',
          prix: int.tryParse(state.uri.queryParameters['prix'] ?? '') ?? 0,
        ),
      ),
      GoRoute(path: Routes.live, builder: (_, _) => const LiveGridPage()),
      // Le fil de bandes-annonces. Hors des espaces de role : une famille et
      // un professeur le lisent de la meme facon, comme la fiche d'un
      // professeur ou celle d'une ecole.
      GoRoute(
        path: Routes.filCourtPath,
        builder: (_, etat) =>
            FilCourtPage(depart: etat.uri.queryParameters['depart']),
      ),
      // Avant les motifs dynamiques, pour la meme raison que
      // `/cours/nouveau` ci-dessus : go_router prend la premiere route qui
      // correspond, et « animer » n'est pas un identifiant de seance.
      GoRoute(
        path: Routes.teacherLive,
        builder: (_, _) => const TeacherLivePage(),
      ),
      GoRoute(
        path: Routes.publishCourse,
        builder: (_, _) => const PublishCoursePage(),
      ),
      // Apres `/direct`, pour la meme raison que `/cours/nouveau` ci-dessus :
      // go_router prend la premiere route qui correspond.
      GoRoute(
        path: '/direct/:sessionId/salle',
        builder: (_, state) =>
            LiveRoomPage(sessionId: state.pathParameters['sessionId']!),
      ),
      GoRoute(
        path: '/direct/:sessionId/rediffusion',
        builder: (_, state) =>
            SessionReplayPage(sessionId: state.pathParameters['sessionId']!),
      ),
      GoRoute(
        path: '/direct/:sessionId/presence',
        builder: (_, state) =>
            PresenceProofPage(sessionId: state.pathParameters['sessionId']!),
      ),
      GoRoute(
        path: Routes.passwordReset,
        builder: (_, _) => const PasswordResetScreen(),
      ),
      GoRoute(
        path: Routes.essentiel,
        builder: (_, _) => const EssentielScreen(),
      ),
      GoRoute(
        path: Routes.comptePret,
        builder: (_, _) => const ComptePretScreen(),
      ),
      GoRoute(
        path: Routes.completerLeProfil,
        builder: (_, _) => const CompleterScreen(),
      ),
      GoRoute(
        path: Routes.signup,
        builder: (_, state) => Consumer(
          builder: (context, ref, _) => SignupFlowScreen(
            presetRole: state.uri.queryParameters['role'],
            // Fin de parcours : les reponses deviennent un compte, et la
            // session s'ouvre.
            //
            // Le code de confirmation a ete retire le 25/09. Il ne
            // verifiait rien — aucun SMS ne part, et l'ecran affichait le
            // chiffre a recopier — et il tombait au pire moment : juste
            // apres onze reponses, devant quelqu'un qui vient de creer le
            // compte sur cet appareil meme.
            onCompleted: (role, answers) async {
              /*
               * --- Les quatre `attach*` ont quitte cette route (08/12) ---
               *
               * `attachLearner`, `attachDocuments`, `attachTeacherProfile`
               * et `attachInstitutionNeeds` lisent les reponses du parcours.
               * Depuis que l’inscription s’arrete a trois informations, ces
               * reponses ne sont plus posees ici : les appeler leur donnerait
               * des reponses vides, et ils n’ecriraient rien.
               *
               * **Sans rien lever.** C’est exactement le defaut du 04/10 que
               * `attachTeacherProfile` a ete ecrit pour corriger : un
               * professeur inscrit sans matieres s’affiche chez les familles,
               * son onglet d’offres reste vide, aucune recherche par matiere
               * ne le trouve. Inscrit, visible, introuvable.
               *
               * Ils vivent dans `CompleterScreen`, ou les reponses arrivent
               * vraiment.
               */
              final completion = ref.read(signupCompletionProvider);
              final userId = await completion.create(role, answers);

              final auth = ref.read(authRepositoryProvider);
              final session = await auth.openSessionFor(userId);
              await ref.read(sessionProvider.notifier).setSession(session);
              if (!context.mounted) return;

              /*
               * --- Ou va-t-on, et dans quel ordre (08/12) ----------------
               *
               *   inscription  →  ecrans essentiels  →  pop-up  →  accueil
               *
               * Les ecrans essentiels d’abord, le pop-up ensuite : il annonce
               * ce qui RESTE, et compte donc apres eux. Annonce avant, son
               * nombre compterait des questions auxquelles on repond tout de
               * suite.
               *
               * Une ecole n’en declare aucun : elle va droit au pop-up. Son
               * premier ecran ne depend d’aucune reponse, et son type a un
               * defaut cote serveur.
               */
              var essentiels = 0;
              final audience = OnboardingAudience.forRole(role);
              if (audience != null) {
                try {
                  final spec = await ref.read(
                    onboardingSpecProvider(audience).future,
                  );
                  essentiels = spec.etapesEssentielles(answers).length;
                } catch (_) {
                  // Le parcours ne se charge pas : on passe au pop-up, qui
                  // dit « votre compte est pret » — ce qui reste vrai.
                }
              }

              if (!context.mounted) return;
              context.go(
                essentiels > 0 ? Routes.essentiel : Routes.comptePret,
              );
            },
          ),
        ),
      ),
      GoRoute(
        path: '/teacher/diplomas',
        builder: (_, _) => const DiplomasScreen(),
      ),
      GoRoute(
        path: '/teacher/diplomas/add',
        builder: (_, _) => const DiplomaFormScreen(),
      ),
      GoRoute(
        path: '/teacher/subjects',
        builder: (_, _) => const SubjectsScreen(),
      ),
      GoRoute(
        path: '/teacher/levels',
        builder: (_, state) => TeacherLevelsScreen(
          subjectId: state.uri.queryParameters['subjectId'],
        ),
      ),
      GoRoute(
        path: '/teacher/experience',
        builder: (_, _) => const ExperienceScreen(),
      ),
      GoRoute(
        path: '/teacher/availability',
        builder: (_, _) => const AvailabilityScreen(),
      ),

      // Compétences (§10 a §13).
      GoRoute(
        path: Routes.teacherTests,
        builder: (_, _) => const TestsScreen(),
      ),
      GoRoute(
        path: '/teacher/tests/:testId',
        builder: (_, state) =>
            TestIntroScreen(testId: state.pathParameters['testId']!),
      ),
      GoRoute(
        path: '/teacher/session/:sessionId',
        builder: (_, state) =>
            TestRunnerScreen(sessionId: state.pathParameters['sessionId']!),
      ),
      GoRoute(
        path: '/teacher/result/:sessionId',
        builder: (_, state) =>
            TestResultScreen(sessionId: state.pathParameters['sessionId']!),
      ),
      GoRoute(
        path: '/teacher/result/:sessionId/detail',
        builder: (_, state) =>
            TestReviewScreen(sessionId: state.pathParameters['sessionId']!),
      ),
      GoRoute(
        path: '/teacher/certifications',
        builder: (_, _) => const CertificationsScreen(),
      ),

      // --- Cours à domicile.
      GoRoute(
        path: '/teacher/tutoring',
        builder: (_, _) => const TeacherTutoringScreen(),
      ),
      GoRoute(path: Routes.payments, builder: (_, _) => const PaymentsScreen()),
      GoRoute(
        path: Routes.contracts,
        builder: (_, _) => const ContractsScreen(),
      ),
      GoRoute(
        path: '/contrats/:contractId',
        builder: (_, state) => ContractDetailScreen(
          contractId: state.pathParameters['contractId']!,
        ),
      ),
      GoRoute(
        path: Routes.eleveSchools,
        builder: (_, _) => const ParentSchoolsScreen(),
      ),
      GoRoute(
        // Mise en place guidee : jours, creneaux, matiere et classes,
        // conditions. Quatre etapes courtes plutot qu'un formulaire unique.
        path: '/teacher/tutoring/setup',
        builder: (_, _) => const TutoringSetupScreen(),
      ),
      GoRoute(
        path: '/teacher/tutoring/availability',
        builder: (_, _) => const TutoringAvailabilityScreen(),
      ),
      GoRoute(
        path: '/teacher/tutoring/new',
        builder: (_, _) => const TutoringOfferFormScreen(),
      ),

      // Emploi (§17, §18).
      GoRoute(
        path: '/teacher/jobs/:jobId',
        builder: (_, state) =>
            JobDetailScreen(jobId: state.pathParameters['jobId']!),
      ),

      // --- Espace établissement (§56).
      ShellRoute(
        builder: (_, state, child) =>
            InstitutionShell(location: state.uri.path, child: child),
        routes: [
          GoRoute(
            path: Routes.institutionHome,
            builder: (_, _) => const InstitutionDashboard(),
          ),
          GoRoute(
            path: Routes.institutionSearch,
            builder: (_, _) => const TeacherSearchScreen(),
          ),
          GoRoute(
            path: Routes.recruterProfesseur,
            builder: (_, _) => const RecruterProfesseurPage(),
          ),
          GoRoute(
            path: '/classe/:teacherId',
            builder: (_, etat) => ClassePage(
              teacherId: etat.pathParameters['teacherId']!,
              nomDuProfesseur: etat.uri.queryParameters['nom'],
            ),
          ),
          GoRoute(
            path: Routes.institutionJobs,
            builder: (_, _) => const InstitutionJobsTab(),
          ),
          GoRoute(
            path: Routes.institutionPromotions,
            builder: (_, _) => const InstitutionPromotionsTab(),
          ),
          GoRoute(
            path: Routes.institutionProfile,
            builder: (_, _) => const InstitutionProfileTab(),
          ),
        ],
      ),
      GoRoute(
        path: Routes.institutionJobsNew,
        builder: (_, _) => const PublishJobScreen(),
      ),
      GoRoute(
        path: '/institution/jobs/:jobId/applicants',
        builder: (_, state) =>
            JobApplicantsScreen(jobId: state.pathParameters['jobId']!),
      ),
      GoRoute(
        path: '/teachers/:teacherId',
        builder: (_, state) => TeacherPublicProfileScreen(
          teacherId: state.pathParameters['teacherId']!,
          jobId: state.uri.queryParameters['jobId'],
        ),
      ),

      // --- Le salon de recrutement, partagé par les deux rôles (§24), lu
      // sur le serveur depuis le 18/12. Le contrat et la signature y vivent :
      // leurs deux écrans à part lisaient la base du téléphone.
      GoRoute(
        path: '/rooms/:roomId',
        builder: (_, state) =>
            SalonPage(salonId: state.pathParameters['roomId']!),
      ),

      // --- Transverse.
      GoRoute(
        path: '/notifications',
        builder: (_, _) => const NotificationsScreen(),
      ),
      /*
       * La fiche d'un etablissement, ouverte a tous (23/10).
       *
       * Elle vivait imbriquee sous `/parent`, donc accessible au seul espace
       * famille. Un professeur qui touchait une ecole sur son accueil
       * poussait `/etablissements/<id>` — un chemin qu'aucune route ne
       * declarait. `go_router` ne trouvait rien, la redirection le renvoyait
       * chez lui, et son accueil se reaffichait : toucher ne faisait RIEN,
       * sans message.
       *
       * Elle rejoint `/teachers/:id`, qui est deja hors des espaces de role
       * pour la meme raison : une fiche publique n'appartient a personne.
       */
      GoRoute(
        path: Routes.institutionDetail,
        builder: (_, state) =>
            InstitutionDetailScreen(institutionId: state.pathParameters['id']!),
      ),
      // --- Espace parent (§55-bis) ---------------------------------------
      GoRoute(path: Routes.eleveHome, builder: (_, _) => const EleveShell()),
      GoRoute(
        path: Routes.eleveTeachers,
        builder: (_, _) => const ParentTeachersScreen(),
      ),
      GoRoute(path: Routes.contests, builder: (_, _) => const ContestsPage()),
      GoRoute(path: Routes.notes, builder: (_, _) => const BulletinPage()),
      // La liste **avant** le parametre : sinon `/devoirs/:id` avalerait
      // `/devoirs`, et le professeur atterrirait sur la correction d'un
      // devoir nomme « vide ». `chemins_declares_test` garde cet ordre.
      GoRoute(path: Routes.devoirs, builder: (_, _) => const DevoirsPage()),
      GoRoute(
        path: '/devoirs/:id',
        builder: (_, etat) =>
            CorrectionPage(devoirId: etat.pathParameters['id'] ?? ''),
      ),
      GoRoute(path: Routes.shop, builder: (_, _) => const ShopPage()),
      GoRoute(
        path: Routes.eleveProfile,
        // Le profil est le dernier onglet : son indice a suivi l'ajout de
        // l'assistant.
        builder: (_, _) => const EleveShell(initialTab: 5),
      ),
      // Le catalogue cote famille : la meme page que celle du professeur,
      // qui se sert elle-meme selon le role. La constante existait depuis
      // le 21/09 sans route derriere — un lien vers elle renvoyait sur
      // l'accueil sans rien dire.
      GoRoute(
        path: Routes.eleveCatalog,
        builder: (_, _) => const EleveShell(initialTab: 2),
      ),
      // L'assistant est le quatrieme onglet. Meme raison que le catalogue :
      // la constante existait sans route derriere.
      GoRoute(
        path: Routes.eleveAssistant,
        builder: (_, _) => const EleveShell(initialTab: 4),
      ),

      // Un fil se lit des deux cotes : il vit donc hors des espaces de role,
      // comme les salons de recrutement.
      GoRoute(
        path: '/messages/:id',
        builder: (_, state) =>
            ConversationScreen(conversationId: state.pathParameters['id']!),
      ),

      GoRoute(path: '/sync', builder: (_, _) => const SyncScreen()),
      GoRoute(path: Routes.espace, builder: (_, _) => const EspacePage()),
      GoRoute(
        path: Routes.rattrapage,
        builder: (_, _) => const RattrapagePage(),
      ),
      GoRoute(
        path: '/ressource/nouvelle',
        builder: (_, etat) => RessourceFormPage(
          chapterId: etat.uri.queryParameters['chapitre'],
        ),
      ),
    ],

    // Redirection selon l'état de session (§39).
    redirect: (context, state) {
      final session = ref.read(currentSessionProvider);
      final path = state.uri.path;

      if (session == null) {
        return publicPaths.contains(path) ? null : Routes.splash;
      }

      // L'accueil de chaque role. Un parent tombait jusqu'ici dans l'espace
      // enseignant, faute d'avoir le sien.
      final home = session.isInstitution
          ? Routes.institutionHome
          : session.isParent
          ? Routes.eleveHome
          : Routes.teacherHome;

      // Une session ouverte ne doit pas rester sur les ecrans d'accueil.
      //
      // La recherche publique en faisait exception — un compte deja ouvert
      // pouvait vouloir parcourir la meme liste. Elle n'existe plus, et il
      // ne reste donc qu'un seul cas : l'ecran de demarrage, qui decide
      // justement ou envoyer.
      if (publicPaths.contains(path) && path != Routes.splash) {
        return home;
      }

      /*
       * --- Le barrage de l'essentiel a ete retire (12/12) ---------------
       *
       * Il renvoyait a `Routes.essentiel` a CHAQUE navigation tant que
       * `essentielRepondu` valait faux. Signale par le proprietaire :
       * « l'APK me bloque encore sur les questions d'inscription, que ce
       * soit avec le compte de demonstration ou avec un vrai compte ».
       *
       * --- Ce qu'il faisait reellement ---------------------------------
       *
       * `essentielRepondu` est **deduit** de ce qui existe — une matiere
       * declaree, une classe renseignee — et non lu dans un drapeau. Pour
       * tout compte cree AVANT que ces ecrans existent, et pour les comptes
       * de demonstration qui ne declarent ni matiere ni classe, il valait
       * donc faux et le resterait : a chaque ouverture, le questionnaire.
       *
       * Et il n'y avait pas de sortie. Le pop-up « Plus tard » navigue vers
       * l'accueil ; ce barrage le reprenait au vol et le renvoyait au
       * questionnaire. Les deux sorties menaient au meme endroit.
       *
       * --- Ce qu'on perd, et ce qui le remplace -------------------------
       *
       * Il protegeait d'un vrai defaut : un professeur sans matiere
       * declaree est introuvable dans toute recherche, et son onglet
       * d'offres reste vide. Ce qui le remplace est moins : les ecrans
       * essentiels restent dans le parcours d'inscription, et
       * `Routes.completerLeProfil` reste atteignable depuis le profil.
       *
       * Un produit vide qu'on peut quitter vaut mieux qu'un produit complet
       * ou l'on est enferme. Le meme retrait a ete fait sur le site.
       */

      // Chaque role reste dans son espace.
      return belongsToOtherSpace(path: path, role: session.role) ? home : null;
    },

    errorBuilder: (context, state) => Scaffold(
      appBar: AppBar(title: const Text('Page introuvable')),
      body: Center(child: Text('Aucun écran pour « ${state.uri} »')),
    ),
  );
});
