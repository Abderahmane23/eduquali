import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/security/secure_store.dart';
import '../../data/remote/appareils_api.dart';
import '../../data/repositories/auth_repository.dart';
import '../../domain/usecases/subscription_rules.dart';
import '../../data/repositories/notification_repository.dart';
import '../../domain/entities/job_models.dart';
import '../../domain/entities/teacher_profile.dart';
import 'core_providers.dart';

/// Session utilisateur courante (§39).
/// Un appareil de trop.
///
/// Une classe a elle, et non une chaine : l'ecran de connexion doit pouvoir
/// la reconnaitre pour afficher le bon message. Un `Exception('...')` obligerait
/// a comparer du texte, ce qui se casse a la premiere reformulation.
class TropDAppareils implements Exception {
  const TropDAppareils(this.max);

  final int max;

  @override
  String toString() => 'Ce compte est deja ouvert sur $max appareils.';
}

/// Session utilisateur courante (§39).
class SessionController extends StateNotifier<AsyncValue<AuthSession?>> {
  SessionController(this._auth, this._appareils, this._store)
    : super(const AsyncValue.loading()) {
    _restore();
  }

  final AuthRepository _auth;
  final AppareilsApi _appareils;
  final SecureStore _store;

  /*
   * --- Trois appareils, verifies a chaque ouverture (28/10) -------------
   *
   * L'annonce passe par **toutes** les portes : la restauration au lancement
   * et les quatre connexions. Ne la poser que sur `login` laisserait un
   * appareil evince continuer a servir indefiniment, puisqu'un telephone
   * deja connecte ne repasse jamais par la connexion.
   *
   * --- Ce qui se passe quand la place est perdue -------------------------
   *
   * On deconnecte, et on **dit pourquoi**. Un ecran qui renvoie à la
   * connexion sans explication se lit comme une panne, et la personne
   * reessaie trois fois avant de renoncer — en concluant que l'application
   * ne marche pas.
   *
   * --- Et quand on ne sait pas -------------------------------------------
   *
   * On laisse entrer. `PlaceAppareil.inconnu` porte `garde: true`, et le
   * sens de ce defaut est l'inverse de celui du limiteur de debit : la-bas
   * une panne ouvrait une porte, ici elle fermerait l'application a
   * quelqu'un qui a paye.
   */
  Future<AuthSession?> _annoncer(AuthSession? session) async {
    if (session == null) return null;
    if (!AppareilsApi.isConfigured) return session;

    final place = await _appareils.annoncer(await _store.deviceId());
    if (place.garde) return session;

    // La place est perdue : la session locale ne doit pas survivre, sans quoi
    // l'application se rouvrirait connectee au prochain lancement.
    await _auth.logout();
    throw TropDAppareils(place.max);
  }

  Future<void> _restore() async {
    state = await AsyncValue.guard(
      () async => _annoncer(await _auth.restore()),
    );
  }

  Future<void> setSession(AuthSession session) async {
    state = await AsyncValue.guard(() async => _annoncer(session));
  }

  Future<void> login(String phone, String password) async {
    state = const AsyncValue.loading();
    state = await AsyncValue.guard(
      () async => _annoncer(await _auth.login(phone, password)),
    );
  }

  Future<void> loginAsDemoTeacher() async {
    state = const AsyncValue.loading();
    state = await AsyncValue.guard(_auth.loginAsDemoTeacher);
  }

  Future<void> loginAsDemoInstitution() async {
    state = const AsyncValue.loading();
    state = await AsyncValue.guard(_auth.loginAsDemoInstitution);
  }

  Future<void> loginAsDemoParent() async {
    state = const AsyncValue.loading();
    state = await AsyncValue.guard(_auth.loginAsDemoParent);
  }

  /// Souscrit une formule et rafraichit la session.
  ///
  /// La session porte la formule : sans ce rafraichissement, l'ecran
  /// continuerait de refuser la fonction qu'on vient de payer.
  Future<void> subscribe(SubscriptionPlan plan) async {
    final userId = state.valueOrNull?.userId;
    if (userId == null) return;
    final session = await _auth.subscribe(userId, plan.code);
    // Une session nulle voudrait dire que le compte a disparu pendant
    // l'operation : on ne remplace pas l'etat courant par du vide.
    if (session != null) state = AsyncValue.data(session);
  }

  Future<void> logout() async {
    await _auth.logout();
    state = const AsyncValue.data(null);
  }
}

final sessionProvider =
    StateNotifierProvider<SessionController, AsyncValue<AuthSession?>>(
      (ref) => SessionController(
        ref.watch(authRepositoryProvider),
        ref.watch(appareilsApiProvider),
        ref.watch(secureStoreProvider),
      ),
    );

/// Session resolue, ou `null` si l'utilisateur n'est pas connecté.
final currentSessionProvider = Provider<AuthSession?>(
  (ref) => ref.watch(sessionProvider).valueOrNull,
);

/// La formule du compte, expiration comprise.
///
/// Trois ecrans ecrivaient ces quatre lignes a la main. Trois copies d'une
/// regle de facturation : celle qu'on oublie de corriger est celle qui
/// ouvre une porte fermee.
///
/// Le serveur reste l’autorite -- il accorde ou refuse, parce que l’APK
/// circule par Bluetooth et se decompile en quelques minutes. Ce
/// fournisseur sert a AFFICHER, sans attendre un aller-retour.
final planEffectifProvider = Provider<SubscriptionPlan>((ref) {
  final session = ref.watch(currentSessionProvider);
  return effectivePlan(
    SubscriptionPlan.fromCode(session?.plan),
    session?.planRenewsAt,
    DateTime.now(),
  );
});

/// Cette fonction est-elle ouverte a ce compte, **essai compris** ?
///
/// --- Pourquoi il existe a cote de [planEffectifProvider] ----------------
///
/// Quatre ecrans faisaient `allows(planEffectif, fonction)`. Or un compte en
/// essai n'a rien paye : sa formule effective est `free`, et `allows(free, …)`
/// est faux pour les cinq fonctions payantes. Des le premier des soixante
/// jours, l'assistant ouvrait donc sa feuille d'abonnement, ecrire a un
/// professeur repondait « fait partie du compte Pro », les favoris aussi.
/// L'essai ne servait a rien sur le telephone.
///
/// [planEffectifProvider] reste, et reste vrai : il dit ce qui est PAYE, et
/// c'est ce qu'un ecran de facturation doit afficher. Celui-ci dit ce qui est
/// OUVERT, et c'est ce qu'une porte doit demander. Les deux questions
/// n'avaient qu'une seule reponse, et c'etait le defaut.
///
/// Rend une fonction et non un booleen : un ecran interroge souvent deux
/// fonctions, et deux fournisseurs par fonction feraient cinq fournisseurs.
final droitOuvertProvider = Provider<bool Function(PaidFeature)>((ref) {
  final session = ref.watch(currentSessionProvider);
  final maintenant = DateTime.now();

  return (feature) => droitOuvert(
    plan: SubscriptionPlan.fromCode(session?.plan),
    renouvelleLe: session?.planRenewsAt,
    // Sans session, pas d'essai : une date ancienne ferme la porte, la ou
    // « maintenant » l'ouvrirait a quelqu'un qui n'a pas de compte.
    creeLe: session?.creeLe ?? DateTime(2000),
    maintenant: maintenant,
    feature: feature,
  );
});

/// L’etat de la fin d’abonnement : lecture fermee, et jours de sursis.
///
/// Decision du proprietaire, 07/12 : blocage immediat, sept jours pour
/// renouveler avant que les fichiers de l’appareil partent.
///
/// `jours` est nul quand il n’y a rien en sursis (compte gratuit, ou
/// payant sans echeance connue). Rendu ensemble parce qu’un ecran qui
/// bloque doit dire dans la meme phrase combien de temps il reste : « tu ne
/// peux plus lire » sans la suite est une impasse.
final sursisProvider = Provider<({bool bloquee, int? jours})>((ref) {
  final session = ref.watch(currentSessionProvider);
  final demandee = SubscriptionPlan.fromCode(session?.plan);
  final echeance = session?.planRenewsAt;
  final maintenant = DateTime.now();

  return (
    bloquee: lectureBloquee(demandee, echeance, maintenant),
    jours: joursAvantEffacement(demandee, echeance, maintenant),
  );
});

/// Identifiant enseignant de la session — pratique pour les ecrans dedies.
final currentTeacherIdProvider = Provider<String?>(
  (ref) => ref.watch(currentSessionProvider)?.teacherId,
);

final currentInstitutionIdProvider = Provider<String?>(
  (ref) => ref.watch(currentSessionProvider)?.institutionId,
);

/// Profil enseignant connecté, reactualise a chaque écriture locale.
final currentTeacherProfileProvider = StreamProvider<TeacherProfile?>((ref) {
  final teacherId = ref.watch(currentTeacherIdProvider);
  if (teacherId == null) return Stream.value(null);
  return ref.watch(teacherRepositoryProvider).watchProfile(teacherId);
});

/// Statistiques du tableau de bord établissement (§20).
final institutionStatsProvider = StreamProvider<Map<String, int>>((ref) {
  final institutionId = ref.watch(currentInstitutionIdProvider);
  if (institutionId == null) return Stream.value(const {});
  return ref
      .watch(recruitmentRepositoryProvider)
      .watchInstitutionStats(institutionId);
});

/// Offres publiées par l'établissement connecté.
final institutionJobsProvider = StreamProvider<List<JobOffer>>((ref) {
  final institutionId = ref.watch(currentInstitutionIdProvider);
  if (institutionId == null) return Stream.value(const []);
  return ref.watch(jobRepositoryProvider).watchInstitutionJobs(institutionId);
});

/// Notifications de l'utilisateur connecté (§53).
final notificationsProvider = StreamProvider<List<NotificationItem>>((ref) {
  final session = ref.watch(currentSessionProvider);
  if (session == null) return Stream.value(const []);
  return ref.watch(notificationRepositoryProvider).watch(session.userId);
});

/// Les cours vidéo aimés sur cet appareil, pour le compte connecté.
///
/// Un `Set` : chaque vignette demande « celui-ci est-il aimé ? », et sur une
/// rangée de vingt une liste ferait vingt parcours.
///
/// Sans session, l'ensemble est vide plutôt qu'absent : un cœur suppose un
/// compte, et un visiteur ne doit pas voir des cœurs allumés par le compte
/// précédent sur un téléphone partagé.
final videoLikesProvider = StreamProvider<Set<String>>((ref) {
  final session = ref.watch(currentSessionProvider);
  if (session == null) return Stream.value(const <String>{});

  final depot = ref.watch(videoLikesRepositoryProvider);

  /*
   * Un alignement sur le serveur, lance et non attendu.
   *
   * Sans lui, un coeur pose depuis un autre telephone ne s'allumait jamais
   * ici : le serveur le savait, personne ne le lui demandait.
   *
   * Non attendu, parce que le flux local a deja de quoi peindre l'ecran. Si
   * le serveur repond, `remplacerCache` ecrit dans une transaction et le flux
   * emet une fois, apres validation — pas de clignotement. S'il ne repond
   * pas, rien ne bouge.
   *
   * Une fois par session : ce fournisseur est reconstruit quand la session
   * change, et pas a chaque vignette qui l'ecoute.
   */
  depot.rafraichir(session.userId);

  return depot.watch(session.userId);
});

/// Nombre de notifications non lues, pour la pastille de la barre d'onglets.
final unreadNotificationsProvider = Provider<int>((ref) {
  final items = ref.watch(notificationsProvider).valueOrNull ?? const [];
  return items.where((n) => !n.read).length;
});
