import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../data/local/database/app_database.dart';

import '../../core/constants/app_constants.dart';
import '../../core/constants/app_enums.dart';
import 'package:path_provider/path_provider.dart';

import '../../data/ai/ai_gateway.dart';
import '../../data/ai/demo_ai_gateway.dart';
import '../../data/ai/serveur_ai_gateway.dart';
import '../../data/repositories/tutoring_repository.dart';
import '../../data/repositories/contracts_repository.dart';
import '../../data/repositories/course_content_repository.dart';
import '../../data/repositories/payment_methods_repository.dart';
import '../../data/repositories/conversations_repository.dart';
import '../../data/repositories/stats_repository.dart';
import '../../data/remote/catalogue_api.dart';
import '../../data/remote/professeurs_api.dart';
import '../../data/remote/devoirs_api.dart';
import '../../data/remote/revenus_api.dart';
import '../../data/remote/vitrine_api.dart';
import '../../data/remote/promotions_api.dart';
import '../../data/remote/compteurs_api.dart';
import '../../data/repositories/video_courses_repository.dart';
import '../../data/repositories/tutoring_sessions_repository.dart';
import '../../core/curriculum/stages.dart';
import '../../domain/usecases/classement.dart';
import '../../domain/usecases/pagination.dart';
import '../../domain/usecases/course_relevance.dart';
import '../../domain/usecases/cycle_match.dart';
import '../../domain/usecases/tutoring_rules.dart';
import '../../data/repositories/verification_repository.dart';
import '../../domain/entities/job_models.dart';
import '../../domain/entities/recruitment_models.dart';
import '../../domain/entities/test_models.dart';
import '../../domain/usecases/test_scoring.dart';
import 'core_providers.dart';
import 'session_providers.dart';

// --- Assistant IA.

/// L'assistant disponible pour le compte connecté.
///
/// Une seule implémentation aujourd'hui : celle qui fabrique tout sur
/// l'appareil, sans modèle. La vraie passera par le serveur — la clé Gemini
/// n'a rien à faire dans l'APK (docs/AI_ASSISTANT.md, §3).
/// L'assistant.
///
/// --- Ce qui etait ecrit ici, et pourquoi c'etait grave (27/10) ----------
///
/// `DemoAiGateway`, toujours. Un assistant qui tourne sur l'appareil, sans
/// modele, et dont la reponse au chat etait une phrase ecrite en dur :
/// « Les reponses ecrites arriveront avec la connexion au serveur. »
///
/// **Aucune implementation n'appelait `/ai/chat`.** Le site parlait a Gemini
/// par le Worker depuis des semaines ; le telephone, jamais — et c'est le
/// telephone que les familles guineennes ont. Le serveur etait pret depuis
/// longtemps : il manquait le client.
///
/// --- Pourquoi la demonstration RESTE, et quand elle sert ---------------
///
/// Quand aucune adresse d'API n'est configuree, c'est-a-dire sur un
/// `flutter run` sans `--dart-define`. Un APK construit par
/// `tools/build_release.py` en a toujours une : le script **verifie que les
/// quatre valeurs sont dans le binaire** et refuse de livrer sinon.
///
/// La demonstration n'est donc plus ce que recoit un usager. Elle est ce que
/// voit un developpeur sans serveur, et son `isDemo` le dit a l'ecran.
final aiGatewayProvider = Provider<AiGateway?>((ref) {
  final userId = ref.watch(currentSessionProvider)?.userId;
  if (userId == null) return null;

  final local = DemoAiGateway(
    database: ref.watch(databaseProvider),
    ownerId: userId,
    documentsDirectory: getApplicationDocumentsDirectory,
  );

  final dio = ref.watch(dioProvider);
  if (dio.options.baseUrl.isEmpty) return local;

  /*
   * Le vrai assistant, avec le generateur local en second.
   *
   * `secours` ne sert **pas** au chat : c'est la construction d'un cours qui
   * lui est deleguee, parce qu'elle fonctionne, qu'elle ecrit de vrais
   * fichiers Word et Excel, et qu'elle marche **sans reseau** — une promesse
   * du produit dans un pays ou la connexion tombe.
   *
   * Les routes serveur qui la remplaceraient n'existent pas (feuille de
   * route, §5 item 2).
   */
  return ServeurAiGateway(dio: dio, secours: local);
});

/// Ce qu'il reste de messages d'assistant aujourd'hui.
///
/// `null` quand l'assistant est local : il ne compte rien, et afficher une
/// limite inventee serait pire que de n'en afficher aucune.
final quotaAssistantProvider = FutureProvider<QuotaAssistant?>((ref) async {
  final ai = ref.watch(aiGatewayProvider);
  if (ai is! ServeurAiGateway) return null;
  return ai.quota();
});

/// Cours construits, dernière version de chacun.
final myCoursesProvider = FutureProvider<List<SavedCourse>>((ref) async {
  final ai = ref.watch(aiGatewayProvider);
  return ai == null ? const [] : ai.courses();
});

/// Après une construction ou une amélioration : la liste se recharge.
void refreshAi(WidgetRef ref) => ref.invalidate(myCoursesProvider);

// --- Cours à domicile.

/// Offres de cours du professeur connecté, actives ou en pause.
final myTutoringOffersProvider = FutureProvider<List<TutoringOffer>>((
  ref,
) async {
  final teacherId = ref.watch(currentTeacherIdProvider);
  if (teacherId == null) return const [];
  return ref.watch(tutoringRepositoryProvider).offersOf(teacherId);
});

/// Disponibilité du professeur connecté pour les cours à domicile.
final tutoringAvailabilityProvider =
    FutureProvider<({Set<Weekday> days, Set<DaySlot> slots})>((ref) async {
      final teacherId = ref.watch(currentTeacherIdProvider);
      if (teacherId == null) {
        return (days: <Weekday>{}, slots: <DaySlot>{});
      }
      return ref.watch(tutoringRepositoryProvider).availabilityOf(teacherId);
    });

/// Toutes les offres de cours a domicile en ligne.
final allTutoringOffersProvider = FutureProvider<List<TutoringOffer>>(
  (ref) async => ref.watch(tutoringRepositoryProvider).allActiveOffers(),
);

/// Offres actives d'un professeur, telles qu'un parent les voit.
final teacherTutoringOffersProvider =
    FutureProvider.family<List<TutoringOffer>, String>(
      (ref, teacherId) => ref
          .watch(tutoringRepositoryProvider)
          .offersOf(teacherId, onlyActive: true),
    );

/// Demandes reçues par le professeur connecté.
final teacherTutoringRequestsProvider =
    FutureProvider<List<TutoringRequestItem>>((ref) async {
      final teacherId = ref.watch(currentTeacherIdProvider);
      if (teacherId == null) return const [];
      return ref.watch(tutoringRepositoryProvider).requestsOfTeacher(teacherId);
    });

/// Demandes envoyées par le parent connecté.
// --- Chiffres des tableaux de bord.

final teacherMetricsProvider = FutureProvider<TeacherStats?>((ref) async {
  final id = ref.watch(currentTeacherIdProvider);
  if (id == null) return null;
  return ref.watch(statsRepositoryProvider).ofTeacher(id);
});

/// Les cinq chiffres qu'une ecole voit de sa vitrine.
///
/// Pas de `valueOrNull ?? zero` chez l'appelant : l'ecran lit l'`AsyncValue`
/// entier. Des zeros a la place de chiffres illisibles diraient a une ecole
/// qui paie que **personne ne la regarde** — c'est la faute du catalogue,
/// corrigee le meme jour, et elle couterait plus cher ici.
final chiffresDeLEcoleProvider = FutureProvider<ChiffresEcole>(
  (ref) => ref.watch(vitrineApiProvider).ecole(),
);

/// Les deux chiffres qu'un professeur voit de sa vitrine.
final chiffresDuProfesseurProvider = FutureProvider<ChiffresProfesseur>(
  (ref) => ref.watch(vitrineApiProvider).professeur(),
);

/// Apres une publication ou un arret : les chiffres se relisent.
void refreshChiffres(Ref ref) {
  ref
    ..invalidate(chiffresDeLEcoleProvider)
    ..invalidate(chiffresDuProfesseurProvider);
}

final institutionMetricsProvider = FutureProvider<InstitutionStats?>((
  ref,
) async {
  final id = ref.watch(currentSessionProvider)?.institutionId;
  if (id == null) return null;
  return ref.watch(statsRepositoryProvider).ofInstitution(id);
});

final familyMetricsProvider = FutureProvider<FamilyStats?>((ref) async {
  final id = ref.watch(currentSessionProvider)?.studentId;
  if (id == null) return null;
  return ref.watch(statsRepositoryProvider).ofParent(id);
});

/// Les chiffres derivent de tout le reste : ils se rafraichissent avec.
/// Les revenus du professeur, jour par jour, sur la semaine ecoulee.
final teacherWeeklyIncomeProvider = FutureProvider<List<DailyIncome>>((
  ref,
) async {
  final id = ref.watch(currentTeacherIdProvider);
  if (id == null) return const [];
  return ref.watch(statsRepositoryProvider).weeklyIncome(id);
});

/// Les fils de discussion de la personne connectee.
final conversationsProvider = FutureProvider<List<ConversationItem>>((
  ref,
) async {
  final session = ref.watch(currentSessionProvider);
  if (session == null) return const [];
  return ref
      .watch(conversationsRepositoryProvider)
      .of(
        teacherId: session.role == UserRole.teacher ? session.teacherId : null,
        studentId: session.role.followsAStudent ? session.studentId : null,
        // Un etablissement aussi ecrit aux professeurs depuis le 02/10 :
        // sans cette ligne il ouvrait un fil puis ne le retrouvait plus.
        institutionId: session.isInstitution ? session.institutionId : null,
        readerId: session.userId,
      );
});

/// Les messages d'un fil.
final conversationMessagesProvider =
    FutureProvider.family<List<ConversationMessage>, String>(
      (ref, id) async =>
          ref.watch(conversationsRepositoryProvider).messages(id),
    );

/// Les professeurs mis de cote par le compte connecte.
final favouritesProvider = FutureProvider<Set<String>>((ref) async {
  final userId = ref.watch(currentSessionProvider)?.userId;
  if (userId == null) return const {};
  return ref.watch(favouritesRepositoryProvider).of(userId);
});

void refreshConversations(WidgetRef ref) {
  ref
    ..invalidate(conversationsProvider)
    ..invalidate(conversationMessagesProvider);
}

void refreshMetrics(WidgetRef ref) {
  ref
    ..invalidate(teacherMetricsProvider)
    ..invalidate(teacherWeeklyIncomeProvider)
    ..invalidate(institutionMetricsProvider)
    ..invalidate(familyMetricsProvider);
}

// --- Moyens de paiement (note du 21/09), communs aux quatre profils.

final paymentMethodsProvider = FutureProvider<List<PaymentMethodItem>>((
  ref,
) async {
  final userId = ref.watch(currentSessionProvider)?.userId;
  if (userId == null) return const [];
  return ref.watch(paymentMethodsRepositoryProvider).of(userId);
});

// --- Promotions d'etablissement (note du 21/09).

/// Les promotions de l'etablissement connecte, et leurs affichages.
///
/// --- Pourquoi du serveur, depuis le 24/10 --------------------------------
///
/// Elles venaient de la base locale, et « Affichages » y restait a **zero
/// pour toujours** : c'est le serveur qui compte une vue par personne et par
/// jour, et cette table ne recoit jamais rien de lui.
///
/// « Affichages » est ce qu'une ecole achete. Un chiffre qui ne bouge pas vaut
/// moins qu'aucun chiffre : il dit que personne ne regarde.
///
/// Et la publication elle-meme n'arrivait jamais au serveur — voir
/// `PromotionsApi.publier` et `lib/data/SOURCES.md`.
final institutionPromotionsProvider = FutureProvider<List<MaPromotion>>(
  (ref) => ref.watch(promotionsApiProvider).miennes(),
);

/// Apres une publication ou un arret : la liste de l'etablissement se relit.
///
/// Le flux d'une famille vit dans `promotion_slot.dart`, a cote du composant
/// qui le lit. On ne l'invalide pas d'ici : une ecole qui publie n'a pas le
/// flux d'une famille a l'ecran, et l'importer pour cela creerait une
/// dependance a l'envers.
void refreshPromotions(WidgetRef ref) {
  ref.invalidate(institutionPromotionsProvider);
}

// --- Catalogue de cours video (note du 21/09).

/// Les cours du professeur connecte, brouillons compris — c'est son atelier.
final teacherVideoCoursesProvider = FutureProvider<List<VideoCourseItem>>((
  ref,
) async {
  final id = ref.watch(currentTeacherIdProvider);
  if (id == null) return const [];
  return ref.watch(videoCoursesRepositoryProvider).ofTeacher(id);
});

/// Le catalogue vu par une famille : uniquement ce qui est en vente.
/// Les chapitres d'un cours, avec leurs videos et leurs ressources.
final courseChaptersProvider =
    FutureProvider.family<List<CourseChapter>, String>(
      (ref, courseId) =>
          ref.watch(courseContentRepositoryProvider).chaptersOf(courseId),
    );

/// Les commentaires d'une video.
final courseCommentsProvider =
    FutureProvider.family<List<CourseComment>, String>(
      (ref, itemId) =>
          ref.watch(courseContentRepositoryProvider).commentsOf(itemId),
    );

/// Un cours, retrouve dans la liste deja chargee.
///
/// Le depot n'expose pas de lecture par identifiant, et en ajouter une pour
/// un titre d'en-tete ferait une requete de plus a chaque ouverture : le
/// catalogue est deja en memoire.
final videoCourseProvider = FutureProvider.family<VideoCourseItem?, String>((
  ref,
  courseId,
) async {
  for (final source in [teacherVideoCoursesProvider, videoCatalogProvider]) {
    final liste = await ref.watch(source.future);
    final trouve = liste.where((c) => c.id == courseId).firstOrNull;
    if (trouve != null) return trouve;
  }
  return null;
});

/// La vitrine des cours en vente.
///
/// --- Pourquoi le serveur, depuis le 23/10 ---------------------------------
///
/// Elle lisait `published()` sur la base locale. Or cette table ne recoit
/// jamais rien du serveur : la descente de la synchronisation est un bouchon
/// — `sync_events` n'est ecrit par personne — et `video_courses` n'est pas
/// dans le `WRITABLE`, donc rien ne remonte non plus.
///
/// Un cours publie depuis le site n'arrivait donc **jamais** sur un
/// telephone, et l'inverse non plus. Les seuls cours qu'une famille voyait
/// etaient ceux du jeu de demonstration embarque. Rien ne le signalait : la
/// liste avait l'air complete.
///
/// Hors ligne, la liste est vide, et c'est l'ecran qui dit quoi. Une vitrine
/// n'est pas ce qu'on consulte dans un taxi — les seances, les contrats et
/// les preuves de presence le sont, et eux restent locaux.
///
/// Voir `lib/data/SOURCES.md`.
final videoCatalogProvider = FutureProvider<List<VideoCourseItem>>((ref) async {
  final vitrine = await ref.watch(catalogueApiProvider).vitrine();
  return [for (final cours in vitrine) VideoCourseItem.distante(cours)];
});

/// La fiche d'un cours : la vitrine, plus le programme annonce.
///
/// Le programme vient du serveur par la cle de service, **titres et durees
/// seulement**. Les deux clients le lisaient a travers RLS et affichaient
/// donc « le professeur n'a pas encore publie le programme » a qui n'avait
/// pas paye — ce qui est faux, et fait renoncer.
final ficheDeCoursProvider = FutureProvider.family<FicheDeCours?, String>(
  (ref, courseId) => ref.watch(catalogueApiProvider).fiche(courseId),
);

/// Ce que le professeur a gagne sur ses cours, commission deduite.
/// Ce qu'un professeur a gagne, **calcule par le serveur**.
///
/// --- Ce qui etait ecrit ici, et pourquoi c'etait faux --------------------
///
/// `videoCoursesRepository.earningsOf(id)` : la table locale des achats de
/// cours video. Deux manques, et les deux vont dans le meme sens.
///
///   * **Une origine sur trois.** Le serveur additionne les directs, les
///     cours video et les contrats avec un etablissement
///     (`revenus_enseignant`, migration 0031). Le local ne connait que la
///     deuxieme.
///   * **Seulement cet appareil.** Un achat enregistre hors reseau, ou fait
///     depuis le site, n'y figure pas.
///
/// Le professeur voyait donc **moins que ce qu'il avait gagne**. Le sens de
/// l'erreur compte : un chiffre trop bas sur ce qu'on doit a quelqu'un n'est
/// pas une imprecision, c'est une raison de ne plus faire confiance au
/// produit — et il n'a aucun moyen de verifier.
final revenusDuProfesseurProvider = FutureProvider<Revenus>(
  (ref) => ref.watch(revenusApiProvider).lire(),
);

/// Apres une demande de retrait : les revenus se relisent.
void refreshRevenus(Ref ref) => ref.invalidate(revenusDuProfesseurProvider);

/// Les notes des eleves que ce compte represente.
///
/// Pour un universitaire, les siennes. Pour un parent, celles de ses enfants
/// — le numero inscrit dans la classe du professeur est le sien, c'est lui
/// qui a le telephone.
///
/// **Leve plutot que de rendre une liste vide.** Une liste vide se dessine
/// « aucune note », et un parent ne saurait pas s'il doit s'inquieter du
/// travail de son enfant ou de son reseau.
final bulletinsProvider = FutureProvider<List<BulletinDUnEleve>>(
  (ref) => ref.watch(devoirsApiProvider).bulletins(),
);

/// Les devoirs et exercices du professeur connecte.
final mesDevoirsProvider = FutureProvider<List<Devoir>>(
  (ref) => ref.watch(devoirsApiProvider).mesDevoirs(),
);

/// Les copies d'un devoir : chaque eleve, note ou non.
final copiesDuDevoirProvider = FutureProvider.family<CopiesDUnDevoir, String>(
  (ref, devoirId) => ref.watch(devoirsApiProvider).copies(devoirId),
);

/// Apres une correction : les deux listes se relisent.
void refreshDevoirs(WidgetRef ref) {
  ref
    ..invalidate(mesDevoirsProvider)
    ..invalidate(copiesDuDevoirProvider);
}

/// Apres toute ecriture : l'atelier et le catalogue lisent la meme table.
void refreshVideoCourses(WidgetRef ref) {
  ref
    ..invalidate(teacherVideoCoursesProvider)
    ..invalidate(videoCatalogProvider)
    // Les revenus aussi : une vente change le total, et c'est maintenant le
    // serveur qui le calcule.
    ..invalidate(revenusDuProfesseurProvider);
}

// --- Contrats et echeances (maquette du 21/09).

/// Les contrats du professeur connecté.
final teacherContractsProvider = FutureProvider<List<WorkContractItem>>((
  ref,
) async {
  final id = ref.watch(currentTeacherIdProvider);
  if (id == null) return const [];
  return ref.watch(contractsRepositoryProvider).ofTeacher(id);
});

/// Les échéances qui tombent chez le professeur.
final teacherPaymentsProvider = FutureProvider<List<ContractPaymentItem>>((
  ref,
) async {
  final id = ref.watch(currentTeacherIdProvider);
  if (id == null) return const [];
  return ref.watch(contractsRepositoryProvider).paymentsOfTeacher(id);
});

/// Les professeurs sous contrat avec l'établissement connecté.
final institutionContractsProvider = FutureProvider<List<WorkContractItem>>((
  ref,
) async {
  final id = ref.watch(currentSessionProvider)?.institutionId;
  if (id == null) return const [];
  return ref.watch(contractsRepositoryProvider).ofInstitution(id);
});

/// Les contrats de la famille connectée.
final parentContractsProvider = FutureProvider<List<WorkContractItem>>((
  ref,
) async {
  final id = ref.watch(currentSessionProvider)?.studentId;
  if (id == null) return const [];
  return ref.watch(contractsRepositoryProvider).ofParent(id);
});

/// Les échéances dues par la famille connectée.
final parentPaymentsProvider = FutureProvider<List<ContractPaymentItem>>((
  ref,
) async {
  final id = ref.watch(currentSessionProvider)?.studentId;
  if (id == null) return const [];
  return ref.watch(contractsRepositoryProvider).paymentsOfParent(id);
});

/// La prochaine échéance du parent. C'est la seule qu'il regarde.
final parentNextPaymentProvider = FutureProvider<ContractPaymentItem?>((
  ref,
) async {
  final id = ref.watch(currentSessionProvider)?.studentId;
  if (id == null) return null;
  return ref.watch(contractsRepositoryProvider).nextPaymentOfParent(id);
});

/// Après toute écriture sur un contrat : les trois tableaux de bord lisent
/// la même table, ils doivent se rafraîchir ensemble.
void refreshContracts(WidgetRef ref) {
  ref
    ..invalidate(teacherContractsProvider)
    ..invalidate(teacherPaymentsProvider)
    ..invalidate(institutionContractsProvider)
    ..invalidate(parentContractsProvider)
    ..invalidate(parentPaymentsProvider)
    ..invalidate(parentNextPaymentProvider)
    ..invalidate(teacherMetricsProvider)
    ..invalidate(institutionMetricsProvider)
    ..invalidate(familyMetricsProvider);
}

/// Les séances de cours à domicile du professeur, la plus proche en premier.
final teacherSessionsProvider = FutureProvider<List<TutoringSessionItem>>((
  ref,
) async {
  final id = ref.watch(currentTeacherIdProvider);
  if (id == null) return const [];
  return ref.watch(tutoringSessionsRepositoryProvider).ofTeacher(id);
});

/// Les séances de cours à domicile du parent, la plus proche en premier.
final parentSessionsProvider = FutureProvider<List<TutoringSessionItem>>((
  ref,
) async {
  final studentId = ref.watch(currentSessionProvider)?.studentId;
  if (studentId == null) return const [];
  return ref.watch(tutoringSessionsRepositoryProvider).ofParent(studentId);
});

final parentTutoringRequestsProvider =
    FutureProvider<List<TutoringRequestItem>>((ref) async {
      final studentId = ref.watch(currentSessionProvider)?.studentId;
      if (studentId == null) return const [];
      return ref.watch(tutoringRepositoryProvider).requestsOfParent(studentId);
    });

/// Après toute écriture : les quatre listes se rechargent ensemble, sinon le
/// professeur accepte et le parent voit encore « en attente ».
void refreshTutoring(WidgetRef ref) {
  ref
    ..invalidate(myTutoringOffersProvider)
    ..invalidate(teacherTutoringOffersProvider)
    ..invalidate(teacherTutoringRequestsProvider)
    ..invalidate(parentTutoringRequestsProvider)
    ..invalidate(parentSessionsProvider)
    ..invalidate(teacherSessionsProvider)
    ..invalidate(tutoringAvailabilityProvider)
    // Une séance en plus ou en moins change les heures de la semaine du
    // professeur et le compte « faites / prévues » de la famille.
    ..invalidate(teacherMetricsProvider)
    ..invalidate(familyMetricsProvider);
}

// --- Offres et candidatures (§17, §18).

/// Offres des matières du professeur, sans filtre à régler : la sélection est
/// faite d'office (§17).
final opportunitiesProvider = FutureProvider<List<JobOffer>>((ref) async {
  final teacherId = ref.watch(currentTeacherIdProvider);
  if (teacherId == null) return const [];
  return ref.watch(jobRepositoryProvider).opportunities(teacherId: teacherId);
});

final jobDetailProvider = FutureProvider.family<JobOffer?, String>((
  ref,
  jobId,
) async {
  final teacherId = ref.watch(currentTeacherIdProvider);
  return ref.watch(jobRepositoryProvider).job(jobId, teacherId: teacherId);
});

final myApplicationsProvider = StreamProvider<List<ApplicationItem>>((ref) {
  final teacherId = ref.watch(currentTeacherIdProvider);
  if (teacherId == null) return Stream.value(const []);
  return ref.watch(jobRepositoryProvider).watchApplications(teacherId);
});

// --- Recherche d'enseignants cote établissement (§21).

final teacherSearchFiltersProvider = StateProvider<TeacherSearchFilters>(
  (ref) => const TeacherSearchFilters(),
);

/// La recherche d'une ecole, **lue sur le serveur**.
///
/// --- Ce qui etait ecrit ici, et pourquoi c'etait faux --------------------
///
/// `jobRepository.searchTeachers(filters)` — une requete SQL locale avec son
/// propre classement, sur une table garnie **uniquement par le jeu de
/// demonstration embarque**. Un directeur de Conakry cherchait un professeur
/// de maths et recevait des noms inventes, qu'il pouvait ouvrir et jamais
/// contacter.
///
/// --- Les quatre filtres qui ne partent pas ------------------------------
///
/// `TeacherSearchFilters` en porte douze, la route en lit huit. Les quatre
/// qui restent — identite verifiee, diplome verifie, type d'etablissement,
/// type de contrat — ne sont **pas** passes : un parametre qu'un serveur
/// ignore est une case a cocher qui ne fait rien, et l'usager coche, recoit
/// la meme liste, et conclut que la recherche est cassee.
///
/// Il vaut mieux une case absente qu'une case morte. Le jour ou la route les
/// apprend, ils arrivent ici — voir la note de `ProfesseursApi.chercher`.
final teacherSearchProvider = FutureProvider<List<ProfesseurEnVitrine>>((
  ref,
) async {
  final filters = ref.watch(teacherSearchFiltersProvider);
  return ref
      .watch(professeursApiProvider)
      .chercher(
        ville: filters.city,
        matiereId: filters.subjectId,
        niveauId: filters.levelId,
        disponible: filters.availability == Availability.available,
        certifiesSeulement: filters.certifiedOnly,
        experienceMinimale: filters.minExperience,
        scoreMinimal: filters.minScore,
      );
});

final applicantsProvider = FutureProvider.family<List<RankedCandidate>, String>(
  (ref, jobId) async => ref.watch(jobRepositoryProvider).applicantsFor(jobId),
);

/// Fiche parent du compte courant.
final parentRecordProvider = FutureProvider((ref) async {
  final session = ref.watch(currentSessionProvider);
  final studentId = session?.studentId;
  if (studentId == null) return null;
  final db = ref.watch(databaseProvider);
  return (db.select(
    db.students,
  )..where((t) => t.id.equals(studentId))).getSingleOrNull();
});

/// La fiche de l'etablissement courant.
///
/// Elle porte sa ville — et, depuis le 04/10, ce qu'il cherche : matieres,
/// jours, distance acceptee. Deux ecrans en ont besoin : l'accueil, pour ne
/// pas lister les professeurs de toute la Guinee, et le formulaire d'offre,
/// qui redemandait la matiere, les niveaux et la ville deja connues.
final institutionRecordProvider = FutureProvider((ref) async {
  final id = ref.watch(currentSessionProvider)?.institutionId;
  if (id == null) return null;
  final db = ref.watch(databaseProvider);
  return (db.select(
    db.institutions,
  )..where((t) => t.id.equals(id))).getSingleOrNull();
});

/// La fiche de l'eleve connecte : sa classe, son profil, son etablissement.
///
/// Elle s'appelait `parentChildrenProvider` et rendait une **liste** : les
/// enfants declares par un compte famille. Depuis le 30/10, l'eleve est le
/// titulaire du compte — il n'y a qu'une fiche, la sienne.
final monProfilEleveProvider = FutureProvider<StudentRow?>((ref) async {
  final session = ref.watch(currentSessionProvider);
  final studentId = session?.studentId;
  if (studentId == null) return null;
  final db = ref.watch(databaseProvider);
  return (db.select(
    db.students,
  )..where((t) => t.id.equals(studentId))).getSingleOrNull();
});

/// Les professeurs disponibles dans une ville, **lus sur le serveur**.
///
/// --- Ce qui etait ecrit ici, et pourquoi c'etait faux --------------------
///
/// `jobRepository.searchTeachers()` — une requete SQL locale avec son propre
/// classement, sur une table garnie **uniquement par le jeu de demonstration
/// embarque**. Une famille de Conakry voyait donc trente professeurs
/// inventes, pouvait ouvrir leur fiche, et ne pouvait reserver personne. Le
/// serveur en a quarante-quatre, reels.
///
/// C'est le dixieme domaine a passer par HTTP, et le dernier des gros. La
/// regle de `SOURCES.md` le disait depuis le 23/10 : « le serveur est la
/// seule source de verite », et « rien ne se lit aux deux endroits ».
///
/// --- Pourquoi la ville part au serveur -----------------------------------
///
/// Un parent cherche quelqu'un qui peut venir chez lui : proposer un
/// professeur de Kankan a une famille de Conakry ne sert personne. Le filtre
/// s'applique **la-bas** — filtrer apres avoir tout recu ferait voyager
/// quarante profils avec leurs certifications pour en afficher cinq.
///
/// Sans ville renseignee, la liste reste large plutot que vide : une famille
/// qui n'a pas fini son profil doit quand meme voir des professeurs.
final availableTeachersProvider =
    FutureProvider.family<List<ProfesseurEnVitrine>, String?>(
      (ref, city) => ref
          .watch(professeursApiProvider)
          .chercher(ville: city, disponible: true),
    );

/// Les professeurs qu'une famille peut reellement reserver.
///
/// [availableTeachersProvider] rend tous les professeurs disponibles, y
/// compris ceux qui ne cherchent qu'un poste en etablissement. Une famille
/// qui ouvre leur fiche n'y trouve aucune offre et aucun bouton : la liste
/// lui promettait quelque chose qu'elle ne pouvait pas obtenir.
///
/// Le filtre vit ici et non dans l'ecran : trois ecrans cote famille listent
/// des professeurs, et un filtre recopie trois fois diverge a la premiere
/// correction.
final homeTeachersProvider =
    FutureProvider.family<List<ProfesseurEnVitrine>, String?>((
      ref,
      city,
    ) async {
      final teachers = await ref.watch(availableTeachersProvider(city).future);
      final offers = await ref.watch(allTutoringOffersProvider.future);
      final proposent = {for (final offer in offers) offer.teacherId};
      return [
        for (final candidate in teachers)
          if (proposent.contains(candidate.teacherId)) candidate,
      ];
    });

// --- Le palier de l'apprenant, et ce qu'il filtre ------------------------
//
// « Pas de professeur d'universite pour un eleve de 7eme. » La regle elle-meme
// est pure et vit dans `domain/usecases/cycle_match.dart` ; ici on lui fournit
// le palier et on expose le resultat.

/*
 * --- Le selecteur d'apprenant est parti le 30/10 ----------------------
 *
 * `selectedLearnerIdProvider` retenait lequel des enfants d'un compte
 * servait de filtre, et `selectedLearnerProvider` rendait sa fiche. Un
 * compte famille pouvait suivre plusieurs enfants a des paliers
 * differents, et le filtre n'avait de sens que rapporte a l'un d'eux.
 *
 * L'eleve a son propre compte : il n'y a plus qu'un apprenant, et c'est
 * lui. Choisir entre un seul element est une question qu'on pose pour
 * rien.
 */

/// L'apprenant retenu : le titulaire du compte, et lui seul.
final selectedLearnerProvider = FutureProvider<StudentRow?>(
  (ref) => ref.watch(monProfilEleveProvider.future),
);

/// Ce qu'on sait de l'apprenant retenu, pour classer le catalogue.
///
/// La classe et les matieres sont demandees a l'inscription et n'etaient lues
/// par aucun ecran de contenu : le catalogue video ne filtrait que le statut,
/// donc un universitaire voyait celui d'un eleve de CE2. Les deux cotes de la
/// jointure existaient pourtant — `video_courses` porte `subject_id` et
/// `level_ids`.
final learnerTasteProvider = FutureProvider<LearnerTaste>((ref) async {
  final apprenant = await ref.watch(selectedLearnerProvider.future);
  if (apprenant == null) return const LearnerTaste();
  return LearnerTaste(
    levelId: apprenant.levelId,
    subjectIds: {
      for (final id in apprenant.subjectIds.split(','))
        if (id.trim().isNotEmpty) id.trim(),
    },
  );
});

/// Les cours a mettre en avant sur l'accueil — vides si rien ne correspond.
final recommendedCoursesProvider = FutureProvider<List<VideoCourseItem>>((
  ref,
) async {
  final taste = await ref.watch(learnerTasteProvider.future);
  if (taste.isEmpty) return const [];
  final catalogue = await ref.watch(videoCatalogProvider.future);
  return recommendedCourses(
    catalogue,
    taste: taste,
    subjectOf: (c) => c.subjectId,
    levelsOf: (c) => c.levelIds,
  );
});

/// Le catalogue, ce qui parle a l'apprenant d'abord.
///
/// Un tri et non un filtre : un cours d'une autre classe sert a reviser
/// l'annee passee, et un catalogue qui retrecit en silence fait croire qu'il
/// n'y a que trois cours.
///
/// --- Ce qui tranche a affinite egale, depuis le 23/10 --------------------
///
/// `coursesByAffinity` gardait l'ordre du catalogue — la date, et rien
/// d'autre. Son propre commentaire annoncait « l'ordre d'origine est deja
/// choisi (nouveautes, ventes) », et seules les nouveautes y etaient.
///
/// Les vues valent de l'argent depuis le lot 6 : 10 000 GNF pour mille. Le
/// classement les prend donc en compte, mais en **second rang seulement**, et
/// avec une fenetre de sept jours pour les cours neufs. Sans elle, un cours
/// neuf entre a zero derriere tout le monde et n'a aucune facon d'obtenir sa
/// premiere vue — et la popularite se nourrit d'elle-meme.
///
/// L'affinite du depot sert de pertinence : elle vaut 0 a 3 — la matiere
/// compte double du niveau — et c'est exactement ce que `classer` attend.
final sortedCatalogProvider = FutureProvider<List<VideoCourseItem>>((
  ref,
) async {
  final catalogue = await ref.watch(videoCatalogProvider.future);
  final taste = await ref.watch(learnerTasteProvider.future);
  final compteurs = await ref.watch(compteursDuCatalogueProvider.future);

  /*
   * --- Les publiques d'abord, les privees ensuite (26/10, lot 6) ------
   *
   * Le serveur rend deja cet ordre. Mais ce fournisseur **retrie** par
   * pertinence et popularite, et un tri efface l'ordre de ce qu'il recoit :
   * un cours prive bien note du bon niveau remonterait devant les publiques.
   *
   * On classe donc chaque groupe separement, puis on les concatene. `classer`
   * n'a pas a connaitre la notion de verrou — elle ne regarde pas la
   * pertinence, elle decide **de quel cote** du catalogue un cours se trouve.
   *
   * Et le verrou, pas la visibilite : un cours prive qu'on a achete, ou dont
   * on est eleve, se range avec les publiques. C'est bien ce qu'il faut — il
   * est ouvert, donc il n'a rien a faire derriere les cadenas.
   */
  final ouverts = [
    for (final c in catalogue)
      if (!c.verrouille) c,
  ];
  final fermes = [
    for (final c in catalogue)
      if (c.verrouille) c,
  ];

  Classable selon(VideoCourseItem c) => Classable(
    pertinence: courseAffinity(
      taste: taste,
      subjectId: c.subjectId,
      levelIds: c.levelIds,
    ),
    // Les vues du serveur quand on les a, celles de la base locale
    // sinon. La table ne se synchronise pas, donc les locales valent zero
    // tant que la lecture groupee n'a pas repondu — et un classement par
    // des zeros retombe sur les ventes et la fenetre, ce qui est le bon
    // repli.
    vues: compteurs[c.id]?.vues ?? c.viewCount,
    ventes: c.purchaseCount,
    creeLe: c.createdAt,
  );

  // La page du catalogue, celle que `Pagination` decoupe : la part reservee
  // aux nouveautes doit se calculer sur les places qui existent vraiment,
  // pas sur un nombre choisi ici.
  return [
    ...classer(ouverts, selon: selon, parPage: Pagination.parPage),
    ...classer(fermes, selon: selon, parPage: Pagination.parPage),
  ];
});

/// Les compteurs du catalogue, lus en un appel.
///
/// Vide hors ligne ou sans serveur. Le classement retombe alors sur les
/// ventes locales et la fenetre de sept jours, qui ne dependent pas du
/// reseau — et c'est le bon repli : un catalogue non classe vaut mieux qu'un
/// catalogue classe par des zeros.
final compteursDuCatalogueProvider =
    FutureProvider<Map<String, CompteursDuCours>>((ref) async {
      final catalogue = await ref.watch(videoCatalogProvider.future);
      if (catalogue.isEmpty) return const {};
      return ref.watch(compteursApiProvider).lot([
        for (final c in catalogue) c.id,
      ]);
    });

/// Les cours qui ont un extrait pret, pour le fil.
///
/// Classes comme le catalogue : la rangee du fil montre ce qu'on montrerait
/// de toute facon, dans l'ordre ou on le montrerait.
final filDExtraitsProvider = FutureProvider<List<VideoCourseItem>>((ref) async {
  final classes = await ref.watch(sortedCatalogProvider.future);
  final compteurs = await ref.watch(compteursDuCatalogueProvider.future);
  return [
    for (final cours in classes)
      if (compteurs[cours.id]?.extraitPret ?? false) cours,
  ];
});

/// Le cycle de l'apprenant retenu : `PRIMAIRE`, `COLLEGE`, `LYCEE`…
///
/// Nul quand aucun niveau n'est enregistre — et la regle ne filtre alors rien,
/// plutot que de rendre une liste vide.
final learnerCycleProvider = FutureProvider<String?>((ref) async {
  final apprenant = await ref.watch(selectedLearnerProvider.future);
  final levelId = apprenant?.levelId;
  if (levelId == null) return null;

  final db = ref.watch(databaseProvider);
  final niveau = await (db.select(
    db.levels,
  )..where((t) => t.id.equals(levelId))).getSingleOrNull();
  final cycle = niveau?.cycle ?? '';
  return cycle.isEmpty ? null : cycle;
});

/// Le filtre par palier est-il actif ?
///
/// Vrai par defaut : c'est ce qu'une famille veut dans la quasi-totalite des
/// cas. Mais un defaut, pas une prison — exactement comme la ville et comme le
/// « seulement a domicile » du site. Un parent peut chercher un professeur
/// d'universite pour son lyceen de Terminale, et il doit pouvoir.
final cycleFilterEnabledProvider = StateProvider<bool>((ref) => true);

/// Les cycles qu'un professeur declare enseigner.
///
/// Vide quand son profil ne declare aucun niveau : la regle garde alors le
/// professeur, voir `cycle_match.dart`.
Set<String> cyclesOfCandidate(ProfesseurEnVitrine professeur) =>
    professeur.cycles;

/// Les professeurs reservables ET qui enseignent au palier de l'apprenant.
///
/// Deux filtres empiles, et chacun repond a une phrase de la note du 02/10 :
/// « par defaut a domicile » ([homeTeachersProvider]) et « pas de prof
/// universitaire pour des eleves » (celui-ci).
final bookableTeachersProvider =
    FutureProvider.family<List<ProfesseurEnVitrine>, String?>((
      ref,
      city,
    ) async {
      final professeurs = await ref.watch(homeTeachersProvider(city).future);
      if (!ref.watch(cycleFilterEnabledProvider)) return professeurs;

      final cycle = await ref.watch(learnerCycleProvider.future);
      return teachersForCycle(
        professeurs,
        learnerCycle: cycle,
        cyclesOf: cyclesOfCandidate,
      );
    });

/// Le nom affichable d'un cycle : `COLLEGE` -> « Collégien ».
///
/// Les paliers nomment la personne, pas le cycle : la phrase affichee est
/// « Niveau : Collegien », reponse a « ou en est votre enfant ».
final stageNamesProvider = FutureProvider<Map<String, String>>((ref) async {
  final paliers = await loadStages();
  return {for (final palier in paliers) palier.id: palier.name};
});

/// Le filtre par palier retire-t-il quelqu'un ?
///
/// Pour n'afficher l'indication que lorsqu'elle dit quelque chose.
final cycleFilterBitesProvider = FutureProvider.family<bool, String?>((
  ref,
  city,
) async {
  final professeurs = await ref.watch(homeTeachersProvider(city).future);
  final cycle = await ref.watch(learnerCycleProvider.future);
  return cycleFilterBites(
    professeurs,
    learnerCycle: cycle,
    cyclesOf: cyclesOfCandidate,
  );
});

/// Fiche complete d'un etablissement (§19).
/// La fiche complete d'un etablissement, **lue sur le serveur**.
///
/// --- Ce qui etait ecrit ici, et pourquoi c'etait faux --------------------
///
/// `catalogRepository.institutionById()` lisait la table locale
/// `institutions`, garnie **uniquement par le jeu de demonstration**. Seuls
/// six etablissements inventes avaient une fiche ; un etablissement reel
/// etait impossible a afficher.
///
/// Et la route de detail n'existait pas : `GET /institutions` rend sept
/// champs, l'ecran en lit quatorze. Les colonnes etaient en base depuis la
/// migration 0005 et **aucune route ne les servait**.
/// `GET /institutions/:id` a ete ecrite le 25/10 pour ca.
final institutionByIdProvider = FutureProvider.family(
  (ref, String institutionId) async =>
      ref.watch(etablissementsApiProvider).fiche(institutionId),
);

/// Etablissements consultables, filtres par ville le cas echeant.
/// Les etablissements d'une ville, **lus sur le serveur**.
///
/// Le filtre part la-bas : filtrer apres avoir tout recu ferait voyager
/// toutes les ecoles du pays pour en afficher celles d'une ville.
final institutionProfilesProvider = FutureProvider.family(
  (ref, String? city) async =>
      ref.watch(etablissementsApiProvider).liste(ville: city),
);

final teacherProfileByIdProvider = FutureProvider.family(
  (ref, String teacherId) async =>
      ref.watch(teacherRepositoryProvider).profile(teacherId),
);

// --- Vérification (§6, §7).

final identityStateProvider = StreamProvider<IdentityVerificationState>((ref) {
  final teacherId = ref.watch(currentTeacherIdProvider);
  if (teacherId == null) {
    return Stream.value(
      const IdentityVerificationState(status: VerificationStatus.none),
    );
  }
  return ref
      .watch(verificationRepositoryProvider)
      .watchIdentityState(teacherId);
});

final documentsProvider = FutureProvider<List<DocumentItem>>((ref) async {
  final teacherId = ref.watch(currentTeacherIdProvider);
  if (teacherId == null) return const [];
  return ref.watch(verificationRepositoryProvider).documents(teacherId);
});

// --- Tests (§10 a §13).

final availableTestsProvider = StreamProvider<List<TestSummary>>((ref) {
  final teacherId = ref.watch(currentTeacherIdProvider);
  if (teacherId == null) return Stream.value(const []);
  return ref.watch(testRepositoryProvider).watchAvailableTests(teacherId);
});

final testSummaryProvider = FutureProvider.family<TestSummary?, String>((
  ref,
  testId,
) async {
  final teacherId = ref.watch(currentTeacherIdProvider);
  if (teacherId == null) return null;
  return ref.watch(testRepositoryProvider).test(testId, teacherId);
});

final testResultProvider = FutureProvider.family<TestResult?, String>(
  (ref, sessionId) async => ref.watch(testRepositoryProvider).result(sessionId),
);

final testReviewProvider = FutureProvider.family(
  (ref, String sessionId) async =>
      ref.watch(testRepositoryProvider).reviewAnswers(sessionId),
);

final testHistoryProvider = FutureProvider((ref) async {
  final teacherId = ref.watch(currentTeacherIdProvider);
  if (teacherId == null) return const [];
  return ref.watch(testRepositoryProvider).history(teacherId);
});

/// Session de test en cours — chronomètre, réponses et sauvegarde (§10.3, §11).
class TestSessionController
    extends StateNotifier<AsyncValue<TestSessionData?>> {
  TestSessionController(this._ref, this.sessionId)
    : super(const AsyncValue.loading()) {
    _load();
  }

  final Ref _ref;
  final String sessionId;
  Timer? _ticker;
  Timer? _autosave;
  int _questionElapsed = 0;

  Future<void> _load() async {
    state = await AsyncValue.guard(
      () => _ref.read(testRepositoryProvider).loadSession(sessionId),
    );
    final data = state.valueOrNull;
    if (data != null && data.status == TestSessionStatus.inProgress) {
      _startTimers();
    }
  }

  void _startTimers() {
    _ticker?.cancel();
    _autosave?.cancel();

    // Le chronomètre continue même sans connexion (§11).
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) {
      final data = state.valueOrNull;
      if (data == null) return;

      final remaining = data.remainingSeconds - 1;
      _questionElapsed++;

      if (remaining <= 0) {
        state = AsyncValue.data(data.copyWith(remainingSeconds: 0));
        unawaited(submit());
        return;
      }
      state = AsyncValue.data(data.copyWith(remainingSeconds: remaining));
    });

    _autosave = Timer.periodic(AppConstants.testAutosaveInterval, (_) {
      unawaited(_persistProgress());
    });
  }

  Future<void> _persistProgress() async {
    final data = state.valueOrNull;
    if (data == null) return;
    await _ref
        .read(testRepositoryProvider)
        .saveProgress(
          sessionId: sessionId,
          currentIndex: data.currentIndex,
          remainingSeconds: data.remainingSeconds,
        );
  }

  /// Selectionne une réponse — écrite immediatement en base locale (§11).
  Future<void> answer(String questionId, String answerKey) async {
    final data = state.valueOrNull;
    if (data == null || data.status != TestSessionStatus.inProgress) return;

    state = AsyncValue.data(
      data.copyWith(answers: {...data.answers, questionId: answerKey}),
    );

    await _ref
        .read(testRepositoryProvider)
        .saveAnswer(
          sessionId: sessionId,
          questionId: questionId,
          answerKey: answerKey,
          elapsedSeconds: _questionElapsed,
        );
  }

  Future<void> next() async {
    final data = state.valueOrNull;
    if (data == null || data.isLastQuestion) return;
    _questionElapsed = 0;
    state = AsyncValue.data(data.copyWith(currentIndex: data.currentIndex + 1));
    await _persistProgress();
  }

  Future<void> previous() async {
    final data = state.valueOrNull;
    if (data == null || data.currentIndex == 0) return;
    _questionElapsed = 0;
    state = AsyncValue.data(data.copyWith(currentIndex: data.currentIndex - 1));
    await _persistProgress();
  }

  Future<void> goTo(int index) async {
    final data = state.valueOrNull;
    if (data == null) return;
    if (index < 0 || index >= data.questions.length) return;
    _questionElapsed = 0;
    state = AsyncValue.data(data.copyWith(currentIndex: index));
    await _persistProgress();
  }

  /// Soumission definitive — les réponses ne sont plus modifiables (§10.3).
  Future<TestResult?> submit() async {
    final data = state.valueOrNull;
    if (data == null) return null;

    _ticker?.cancel();
    _autosave?.cancel();
    await _persistProgress();

    final result = await _ref.read(testRepositoryProvider).submit(sessionId);
    state = AsyncValue.data(data.copyWith(status: TestSessionStatus.scored));
    // Le profil evolue : nouvelle certification, completion, trust score.
    _ref.invalidate(availableTestsProvider);
    return result;
  }

  @override
  void dispose() {
    _ticker?.cancel();
    _autosave?.cancel();
    // La progression est conservée pour permettre la reprise (§10.3).
    unawaited(_persistProgress());
    super.dispose();
  }
}

final testSessionProvider =
    StateNotifierProvider.family<
      TestSessionController,
      AsyncValue<TestSessionData?>,
      String
    >((ref, sessionId) => TestSessionController(ref, sessionId));

// --- Espaces de recrutement (§24).

final recruitmentRoomProvider =
    StreamProvider.family<RecruitmentRoomView?, String>(
      (ref, roomId) =>
          ref.watch(recruitmentRepositoryProvider).watchRoom(roomId),
    );

final teacherRoomsProvider = FutureProvider<List<RecruitmentRoomView>>((
  ref,
) async {
  final teacherId = ref.watch(currentTeacherIdProvider);
  if (teacherId == null) return const [];
  return ref.watch(recruitmentRepositoryProvider).rooms(teacherId: teacherId);
});

final institutionRoomsProvider = FutureProvider<List<RecruitmentRoomView>>((
  ref,
) async {
  final institutionId = ref.watch(currentInstitutionIdProvider);
  if (institutionId == null) return const [];
  return ref
      .watch(recruitmentRepositoryProvider)
      .rooms(institutionId: institutionId);
});

final teacherRecruitmentsProvider = FutureProvider((ref) async {
  final teacherId = ref.watch(currentTeacherIdProvider);
  if (teacherId == null) return const [];
  return ref
      .watch(recruitmentRepositoryProvider)
      .teacherRecruitments(teacherId);
});
