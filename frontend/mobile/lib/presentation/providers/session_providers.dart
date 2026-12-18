import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/constants/app_enums.dart';
import '../../core/security/secure_store.dart';
import '../../data/remote/abonnement_api.dart';
import '../../data/remote/achats_api.dart';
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
  String toString() => 'Ce compte est déjà ouvert sur $max appareils.';
}

/// Session utilisateur courante (§39).
class SessionController extends StateNotifier<AsyncValue<AuthSession?>> {
  SessionController(
    this._auth,
    this._appareils,
    this._store, {
    // Un parametre nomme ne peut pas commencer par un souligne : les deux
    // champs prives se remplissent dans la liste d'initialisation.
    // ignore_for_file: prefer_initializing_formals
    AbonnementApi? abonnement,
    void Function(DroitsDuCompte? droits)? surLesDroits,
  }) : _abonnement = abonnement,
       _surLesDroits = surLesDroits,
       super(const AsyncValue.loading()) {
    _restore();
  }

  final AuthRepository _auth;
  final AppareilsApi _appareils;
  final SecureStore _store;

  /// Nul dans les epreuves qui n'ont pas de serveur : la session s'ouvre
  /// alors sur la copie locale, comme elle le fait hors ligne.
  final AbonnementApi? _abonnement;

  /// A qui remettre la reponse du serveur — l'ecran qui rappelle la fin de
  /// l'essai la lit, et une seule lecture sert aux deux.
  final void Function(DroitsDuCompte? droits)? _surLesDroits;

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

  /// Ouvre la session par l'une des portes, puis demande au serveur ce qu'il
  /// sait du compte.
  ///
  /// La lecture du serveur part **apres** l'ouverture et ne la retient pas :
  /// sans reseau, l'application doit s'ouvrir aussi vite sur sa copie locale.
  Future<void> _ouvrir(Future<AuthSession?> Function() porte) async {
    state = await AsyncValue.guard(() async => _annoncer(await porte()));
    unawaited(rafraichirLaFormule());
  }

  Future<void> _restore() => _ouvrir(_auth.restore);

  Future<void> setSession(AuthSession session) => _ouvrir(() async => session);

  Future<void> login(String phone, String password) async {
    state = const AsyncValue.loading();
    await _ouvrir(() => _auth.login(phone, password));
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

  /// Recopie la formule que le serveur connait, et rafraichit la session.
  ///
  /// --- Ce que cela remplace ----------------------------------------------
  ///
  /// `subscribe`, qui posait la formule **en local, sans paiement**. La
  /// session porte la formule ; elle la tient desormais du serveur, qui la
  /// tient lui-meme d'un paiement confirme par l'operateur.
  ///
  /// Appelee a chaque ouverture de session, et par l'ecran de paiement des
  /// que la formule est posee — sans quoi l'ecran continuerait de refuser ce
  /// qu'on vient de payer.
  ///
  /// --- Et quand le serveur ne repond pas ---------------------------------
  ///
  /// On ne touche a rien. Hors ligne, un compte de demonstration, un serveur
  /// plus ancien qui ne dit pas la formule : dans les trois cas la copie
  /// locale reste ce qu'elle etait. Conclure « gratuit » d'un silence
  /// retirerait sa formule a quelqu'un qui l'a payee.
  Future<void> rafraichirLaFormule() async {
    final api = _abonnement;
    final userId = state.valueOrNull?.userId;
    if (api == null || userId == null || !api.isConfigured) return;

    final DroitsDuCompte droits;
    try {
      droits = await api.droits();
    } on AchatImpossible {
      return;
    }

    // La session a pu changer pendant l'aller-retour : on ne pose pas la
    // formule d'un compte sur l'ecran d'un autre.
    if (!mounted || state.valueOrNull?.userId != userId) return;
    _surLesDroits?.call(droits);

    final plan = droits.plan;
    if (plan == null) return;
    final session = await _auth.poserLaFormuleDuServeur(
      userId,
      plan: plan,
      renouvelleLe: droits.renouvelleLe,
      creeLe: droits.creeLe,
    );
    // Une session nulle voudrait dire que le compte a disparu pendant
    // l'operation : on ne remplace pas l'etat courant par du vide.
    if (session != null && mounted && state.valueOrNull?.userId == userId) {
      state = AsyncValue.data(session);
    }
  }

  Future<void> logout() async {
    await _auth.logout();
    // Les droits du compte qui part ne doivent pas rappeler la fin de son
    // essai a celui qui arrive.
    _surLesDroits?.call(null);
    state = const AsyncValue.data(null);
  }
}

final sessionProvider =
    StateNotifierProvider<SessionController, AsyncValue<AuthSession?>>(
      (ref) => SessionController(
        ref.watch(authRepositoryProvider),
        ref.watch(appareilsApiProvider),
        ref.watch(secureStoreProvider),
        abonnement: ref.watch(abonnementApiProvider),
        surLesDroits: (droits) =>
            ref.read(droitsDuCompteProvider.notifier).state = droits,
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

/// Statistiques du tableau de bord établissement (§20), lues sur le serveur
/// (18/12) : ses offres et ses salons de recrutement.
final institutionStatsProvider = FutureProvider<Map<String, int>>((ref) async {
  final institutionId = ref.watch(currentInstitutionIdProvider);
  if (institutionId == null) return const {};
  final api = ref.watch(emploiApiProvider);
  final offres = await api.offresDeLEcole();
  final salons = await api.salons();
  return {
    'activeJobs': offres.where((o) => o.status == JobStatus.published).length,
    'applications': offres.fold(0, (n, o) => n + o.applicationCount),
    'ongoing': salons.where((s) => s.etape != RecruitmentStage.hired).length,
    'completed': salons.where((s) => s.etape == RecruitmentStage.hired).length,
  };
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
