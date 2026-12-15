import 'dart:math';

import 'dart:convert';

import 'package:drift/drift.dart';
import 'package:uuid/uuid.dart';

import '../../core/constants/app_constants.dart';
import '../../core/constants/app_enums.dart';
import '../../core/security/secure_store.dart';
import '../../core/utils/validators.dart';
import '../../domain/usecases/otp_check.dart';
import '../local/database/app_database.dart';
import '../remote/account_api.dart';
import '../remote/supabase_auth_api.dart';

/// Session authentifiee courante.
class AuthSession {
  const AuthSession({
    required this.userId,
    required this.role,
    required this.phone,
    this.teacherId,
    this.institutionId,
    this.studentId,
    this.firstName,
    this.lastName,
    this.plan = 'FREE',
    this.planRenewsAt,
    this.creeLe,
    this.essentielRepondu = true,
  });

  final String userId;
  final UserRole role;
  final String phone;

  /// Formule d'abonnement — `FREE`, `PRO` ou `MASTER`.
  ///
  /// Le code brut plutot que l'enum : la session traverse la couche donnees,
  /// qui n'a pas a connaitre les regles de facturation. L'ecran convertit.
  final String plan;

  /// Fin du mois paye. Nulle tant que rien n'a ete souscrit.
  final DateTime? planRenewsAt;

  /// Quand le compte est arrive sur CET appareil.
  ///
  /// --- Ce que cette date est, et ce qu'elle n'est pas -----------------
  ///
  /// C'est la date de la ligne locale, pas celle de la creation du compte sur
  /// le serveur. Pour un compte cree sur ce telephone, les deux coincident.
  /// Pour un compte arrive par synchronisation — un second appareil — elle
  /// vaut le jour ou la fiche est descendue, donc **plus tard** que la vraie
  /// creation, jamais plus tot.
  ///
  /// Elle sert a une seule chose : savoir si l'essai de soixante jours court,
  /// pour ne pas afficher une feuille d'abonnement a quelqu'un qui a droit a
  /// tout. Son erreur ne peut donc qu'allonger l'essai A L'AFFICHAGE sur un
  /// second appareil — et le serveur, qui est l'autorite et lit la vraie
  /// date, refusera quand meme ce qui doit l'etre.
  final DateTime? creeLe;

  /// Les ecrans essentiels sont-ils repondus ?
  ///
  /// --- Pourquoi deduit et non stocke ---------------------------------
  ///
  /// Une colonne `essentials_done` aurait suffi. Elle aurait aussi pu
  /// MENTIR : posee a vrai le jour de l'inscription, elle resterait vraie
  /// apres qu'un professeur a supprime sa derniere matiere. Un drapeau
  /// qui mente sur l'etat d'un compte envoie quelqu'un sur un ecran vide
  /// en lui disant que tout va bien.
  ///
  /// Il est donc deduit de ce qui existe :
  ///
  ///   * professeur : au moins une ligne dans `teacher_subjects` ;
  ///   * eleve      : `students.level_id` renseigne ;
  ///   * ecole      : toujours vrai, elle n'a aucun ecran essentiel ;
  ///   * admin      : toujours vrai, il n'a pas de parcours.
  ///
  /// **Vrai par defaut**, et c'est voulu : une session construite sans
  /// cette information ne doit pas barrer la route. Un barrage pose par
  /// erreur enferme quelqu'un dehors de son propre compte ; un barrage
  /// manquant le laisse passer, et le pop-up reste la pour le rattraper.
  final bool essentielRepondu;
  final String? teacherId;
  final String? institutionId;

  /// Fiche eleve, presente pour un compte STUDENT.
  final String? studentId;

  final String? firstName;
  final String? lastName;

  /// Le nom du titulaire, tel qu'on l'ecrit sur une facture. Retombe sur le
  /// numero quand le compte n'a pas encore de nom.
  String get displayName {
    final parts = [
      firstName ?? '',
      lastName ?? '',
    ].where((p) => p.trim().isNotEmpty);
    return parts.isEmpty ? phone : parts.join(' ');
  }

  bool get isTeacher => role == UserRole.teacher;
  bool get isInstitution => role == UserRole.institution;

  /// Vrai pour un parent **et** pour un etudiant majeur : les deux suivent
  /// une scolarite et partagent le meme espace.
  bool get isParent => role.followsAStudent;
}

class AuthException implements Exception {
  const AuthException(this.message);
  final String message;

  @override
  String toString() => message;
}

/// Inscription et connexion (§5.1).
///
/// L'authentification definitive est assuree par le serveur (§51) ; cette
/// implementation gere le compte localement afin que le parcours reste
/// utilisable hors ligne, et empile les operations pour synchronisation.
///
/// **Le code de confirmation a ete retire le 25/09.** Il ne verifiait rien :
/// sans serveur aucun SMS ne part, et l'ecran affichait « Saisissez le code
/// 123456 ». `_issueOtp`, `verifyOtp` et `resendOtp` restent ecrits — ils
/// reviendront tels quels le jour ou un fournisseur SMS sera branche — mais
/// aucun parcours ne les appelle aujourd'hui.
class AuthRepository {
  AuthRepository(
    this._db,
    this._store, {
    bool Function()? isServerReachable,
    SupabaseAuthApi? identity,
    AccountApi? account,
    // Un parametre nomme ne peut pas commencer par un souligne en Dart : le
    // champ prive se remplit donc dans la liste d'initialisation, et la regle
    // `prefer_initializing_formals` ne s'applique pas ici.
    // ignore_for_file: prefer_initializing_formals
  }) : _identity = identity,
       _account = account,
       _isServerReachable = isServerReachable ?? (() => false);

  final AppDatabase _db;
  final SecureStore _store;
  // Le moteur de synchronisation a quitte ce depot le 06/10.
  //
  // Les trois inscriptions y mettaient `user`, `institution` et `parent`. Les
  // deux premieres sont refusees par la file — un profil porte le role, une
  // fiche d'etablissement se modifie depuis son espace — et la troisieme ne
  // pouvait pas aboutir : `parents.user_id` est obligatoire et la charge ne le
  // portait pas. Un compte cree depuis le telephone n'arrivait donc jamais au
  // serveur.
  //
  // Tout passe desormais par `POST /account`, qui lit l'identite dans le
  // jeton. Ce depot n'a plus rien a mettre en file.

  /// L'autorite sur l'identite, quand un projet Supabase est configure.
  ///
  /// **Elle decide de l'identifiant du compte, et la base locale le recopie.**
  /// C'est ce qui fait qu'un compte cree sur le site se retrouve sur le
  /// telephone : les deux portent le meme `users.id`. Sans elle — aucune
  /// configuration a la compilation — l'application fonctionne exactement comme
  /// avant, entierement en local.
  final SupabaseAuthApi? _identity;

  /// Déclare le compte au serveur. Nul quand aucun serveur n'est configuré à
  /// la compilation — l'application reste alors entièrement locale.
  final AccountApi? _account;

  /// Le jeton obtenu à l'inscription, le temps de déclarer le compte.
  ///
  /// Aucune session n'est encore ouverte à cet instant : `_reserveAccountId`
  /// vient de créer l'identité, et c'est le seul moment où ce jeton est
  /// disponible sans redemander le mot de passe.
  String? _jetonInscription;

  /// Les comptes créés localement dont le serveur n'a pas encore été informé.
  ///
  /// Une inscription réussit hors ligne — c'est tout l'intérêt de la base
  /// locale — mais le serveur doit l'apprendre. La clé est relue à chaque
  /// ouverture de session, et l'appel se reprend.
  static const _aDeclarer = 'compte_a_declarer';

  /// Vrai quand l'identite est partagee avec le site.
  bool get sharesIdentity => _identity != null && SupabaseAuthApi.isConfigured;

  /// Le serveur répond-il ? Tant qu'il ne répond pas, aucun SMS ne peut
  /// partir et le code unique hors ligne est accepté.
  final bool Function() _isServerReachable;

  /// Vrai quand le code unique hors ligne ouvrira la session : l'écran le
  /// dit alors à l'utilisateur au lieu de le laisser attendre un SMS.
  bool get offlineOtpApplies =>
      AppConstants.offlineOtpEnabled && !_isServerReachable();
  static const _uuid = Uuid();
  static const _pendingOtpKey = 'pending_otp';
  static const _pendingUserKey = 'pending_otp_user';

  /// Restaure la session au demarrage.
  Future<AuthSession?> restore() async {
    final userId = await _store.sessionUserId;
    if (userId == null) return null;
    return _sessionFor(userId);
  }

  /// Session d'un compte donne, sans l'ouvrir.
  ///
  /// Utilisee juste apres une inscription, quand il faut lire les
  /// identifiants derives (fiche enseignant, etablissement ou parent) avant
  /// que l'utilisateur n'ait valide son code.
  Future<AuthSession?> sessionForUser(String userId) => _sessionFor(userId);

  Future<AuthSession?> _sessionFor(String userId) async {
    final user = await (_db.select(
      _db.users,
    )..where((t) => t.id.equals(userId))).getSingleOrNull();
    if (user == null || user.suspended) return null;

    final teacher = await (_db.select(
      _db.teachers,
    )..where((t) => t.userId.equals(userId))).getSingleOrNull();
    final institution = await (_db.select(
      _db.institutions,
    )..where((t) => t.userId.equals(userId))).getSingleOrNull();
    final parent = await (_db.select(
      _db.students,
    )..where((t) => t.userId.equals(userId))).getSingleOrNull();

    /*
     * --- Les ecrans essentiels sont-ils repondus ? --------------------
     *
     * Deduit de ce qui existe, et non lu dans un drapeau : un drapeau
     * pose a l'inscription resterait vrai apres qu'un professeur a
     * supprime sa derniere matiere, et il enverrait quelqu'un sur un
     * ecran vide en lui disant que tout va bien.
     *
     * Deux lectures locales de plus par ouverture de session, sur une
     * base SQLite posee sur le telephone. Moins cher qu'un ecran vide.
     */
    final essentielRepondu = switch (UserRole.fromCode(user.role)) {
      // Sans matiere declaree, `offersInSubjects` rend une liste vide :
      // son ecran est vide et aucune recherche par matiere ne le trouve.
      UserRole.teacher => teacher != null && await _aUneMatiere(teacher.id),

      // Sans classe, le catalogue n'est pas filtre : il voit tout, mal
      // trie. Moins grave, assez pour etre demande.
      UserRole.student => parent?.levelId != null,

      // Une ecole n'a aucun ecran essentiel, un administrateur n'a pas
      // de parcours.
      UserRole.institution || UserRole.admin => true,
    };

    return AuthSession(
      userId: user.id,
      role: UserRole.fromCode(user.role),
      phone: user.phone,
      teacherId: teacher?.id,
      institutionId: institution?.id,
      studentId: parent?.id,
      firstName: user.firstName,
      lastName: user.lastName,
      plan: user.plan,
      planRenewsAt: user.planRenewsAt,
      creeLe: user.createdAt,
      essentielRepondu: essentielRepondu,
    );
  }

  /// Le professeur a-t-il declare au moins une matiere ?
  ///
  /// `limit(1)` : la question est « y en a-t-il », pas « combien ». Un
  /// professeur de douze matieres ne doit pas en lire douze lignes a
  /// chaque ouverture de session.
  Future<bool> _aUneMatiere(String teacherId) async {
    final ligne =
        await (_db.select(_db.teacherSubjects)
              ..where((t) => t.teacherId.equals(teacherId))
              ..limit(1))
            .getSingleOrNull();
    return ligne != null;
  }

  /// Reserve l'identifiant d'un nouveau compte.
  ///
  /// Avec un projet configure, c'est Supabase qui le donne : le compte existe
  /// alors des deux cotes sous le meme identifiant, et la personne pourra se
  /// connecter depuis le site comme depuis le telephone.
  ///
  /// **Creer un compte demande du reseau, et c'est assume.** On pourrait
  /// l'ouvrir en local et le rattacher plus tard, mais il faudrait alors
  /// reconcilier deux identifiants pour la meme personne — et un conflit
  /// d'identite se decouvre le jour ou elle change d'appareil, c'est-a-dire au
  /// pire moment. Ouvrir un compte est un acte unique ; l'application
  /// fonctionne hors ligne ensuite.
  Future<String> _reserveAccountId(String phone, String password) async {
    final identity = _identity;
    if (identity == null || !SupabaseAuthApi.isConfigured) {
      // Aucun projet configure : le fonctionnement local d'avant.
      return _uuid.v4();
    }
    try {
      final compte = await identity.signUp(phone: phone, password: password);
      // Gardé pour déclarer le compte juste après : c'est le seul instant où
      // ce jeton existe sans redemander le mot de passe.
      _jetonInscription = compte.accessToken;
      return compte.userId;
    } on RemoteAuthException catch (erreur) {
      throw AuthException(
        erreur.offline
            ? 'Creer un compte demande une connexion. Réessayez des que vous '
                  'avez du reseau — ensuite l\'application fonctionne hors ligne.'
            : erreur.message,
      );
    }
  }

  /// Déclare au serveur un compte qui vient d'être créé localement.
  ///
  /// Silencieux à dessein : le compte existe déjà sur le téléphone quand on
  /// arrive ici, et faire échouer une inscription réussie parce que le réseau
  /// a coupé serait absurde. On note qu'il reste à déclarer, et
  /// [rattraperDeclaration] s'en charge à la prochaine ouverture de session.
  Future<void> _declarerAuServeur({
    required String userId,
    required String role,
    required String phone,
    String? firstName,
    String? lastName,
    String? city,
    String? region,
    String? district,
    String? institutionName,
    String? institutionType,
    String? roleId,
  }) async {
    final account = _account;
    final jeton = _jetonInscription;
    final charge = {
      'userId': userId,
      'role': role,
      'phone': phone,
      'firstName': firstName,
      'lastName': lastName,
      'city': city,
      'region': region,
      'district': district,
      'institutionName': institutionName,
      'institutionType': institutionType,
      'roleId': roleId,
    };

    if (account == null || jeton == null) {
      // Aucun serveur configuré à la compilation, ou inscription hors ligne :
      // on garde la demande pour plus tard plutôt que de la perdre.
      if (account != null) await _db.writeMeta(_aDeclarer, jsonEncode(charge));
      return;
    }

    try {
      await account.provision(
        accessToken: jeton,
        role: role,
        phone: phone,
        firstName: firstName,
        lastName: lastName,
        city: city,
        region: region,
        district: district,
        institutionName: institutionName,
        institutionType: institutionType,
        roleId: roleId,
      );
      await _db.writeMeta(_aDeclarer, '');
    } on AccountApiException catch (cause) {
      // Noté, pas perdu. Sans cette ligne, un compte créé dans une zone sans
      // réseau n'existerait jamais côté serveur — et rien ne le dirait.
      await _db.writeMeta(_aDeclarer, jsonEncode(charge));
      // ignore: avoid_print
      print('[compte] déclaration différée : ${cause.message}');
    }
  }

  /// Reprend une déclaration de compte restée en attente.
  ///
  /// Appelée à chaque ouverture de session : c'est le moment où un jeton
  /// valide existe de nouveau, et où le réseau est souvent revenu.
  Future<void> rattraperDeclaration() async {
    final account = _account;
    if (account == null) return;

    final brut = await _db.readMeta(_aDeclarer);
    if (brut == null || brut.isEmpty) return;

    final jeton = await _store.accessToken;
    if (jeton == null || jeton.isEmpty) return;

    try {
      final charge = jsonDecode(brut) as Map<String, dynamic>;
      await account.provision(
        accessToken: jeton,
        role: (charge['role'] ?? '').toString(),
        phone: (charge['phone'] ?? '').toString(),
        firstName: charge['firstName'] as String?,
        lastName: charge['lastName'] as String?,
        city: charge['city'] as String?,
        region: charge['region'] as String?,
        district: charge['district'] as String?,
        institutionName: charge['institutionName'] as String?,
        institutionType: charge['institutionType'] as String?,
        roleId: charge['roleId'] as String?,
      );
      await _db.writeMeta(_aDeclarer, '');
    } on AccountApiException catch (cause) {
      // Toujours pas : on réessaiera. Ce n'est pas une erreur à montrer.
      // ignore: avoid_print
      print('[compte] déclaration toujours en attente : ${cause.message}');
    } catch (cause) {
      // Charge illisible : la jeter vaut mieux que de réessayer sans fin.
      await _db.writeMeta(_aDeclarer, '');
      // ignore: avoid_print
      print('[compte] déclaration abandonnée : $cause');
    }
  }

  /// Inscription enseignant — cree le compte. La session s'ouvre ensuite
  /// sans code : la session s'ouvre par [openSessionFor], le compte venant
  /// d'etre cree sur cet appareil par la personne qui le tient.
  Future<String> registerTeacher({
    required String firstName,
    required String lastName,
    required String phone,
    required String password,
    String? email,
    String? region,
    String? city,
    String? district,
  }) async {
    _checkPassword(password);
    final normalized = Validators.normalizePhone(phone);
    final existing = await (_db.select(
      _db.users,
    )..where((t) => t.phone.equals(normalized))).getSingleOrNull();
    if (existing != null) {
      throw const AuthException('Un compte existe déjà avec ce numéro.');
    }

    final userId = await _reserveAccountId(phone, password);
    final teacherId = _uuid.v4();

    await _db.transaction(() async {
      await _db
          .into(_db.users)
          .insert(
            UsersCompanion.insert(
              id: userId,
              role: UserRole.teacher.code,
              phone: normalized,
              email: Value(email),
              firstName: Value(firstName),
              lastName: Value(lastName),
              city: Value(city),
              passwordHash: Value(SecureStore.hashSecret(password)),
              dirty: const Value(true),
            ),
          );
      await _db
          .into(_db.teachers)
          .insert(
            TeachersCompanion.insert(
              id: teacherId,
              userId: userId,
              region: Value(region),
              city: Value(city),
              district: Value(district),
              dirty: const Value(true),
            ),
          );
    });

    // La file refuse l'entite `user`, et pour une bonne raison : `profiles`
    // porte le role. Le compte se declare donc par sa route, qui lit
    // l'identite dans le jeton.
    await _declarerAuServeur(
      userId: userId,
      role: UserRole.teacher.code,
      phone: normalized,
      firstName: firstName,
      lastName: lastName,
      city: city,
      region: region,
      district: district,
      roleId: teacherId,
    );

    return userId;
  }

  /// Inscription établissement (§19.1).
  Future<String> registerInstitution({
    required String name,
    required InstitutionType type,
    required String city,
    required String phone,
    required String password,
    required String managerName,
    String? email,
    String? region,
    String? district,
    String? address,
    String? description,
  }) async {
    _checkPassword(password);
    final normalized = Validators.normalizePhone(phone);
    final existing = await (_db.select(
      _db.users,
    )..where((t) => t.phone.equals(normalized))).getSingleOrNull();
    if (existing != null) {
      throw const AuthException('Un compte existe déjà avec ce numéro.');
    }

    final userId = await _reserveAccountId(phone, password);
    final institutionId = _uuid.v4();

    await _db.transaction(() async {
      await _db
          .into(_db.users)
          .insert(
            UsersCompanion.insert(
              id: userId,
              role: UserRole.institution.code,
              phone: normalized,
              email: Value(email),
              firstName: Value(managerName),
              city: Value(city),
              passwordHash: Value(SecureStore.hashSecret(password)),
              dirty: const Value(true),
            ),
          );
      await _db
          .into(_db.institutions)
          .insert(
            InstitutionsCompanion.insert(
              id: institutionId,
              userId: Value(userId),
              name: name,
              type: type.code,
              region: Value(region),
              city: city,
              district: Value(district),
              address: Value(address),
              phone: Value(normalized),
              email: Value(email),
              managerName: Value(managerName),
              description: Value(description),
              // Le compte est soumis a validation administrative (§19.1).
              verificationStatus: Value(VerificationStatus.pending.code),
              dirty: const Value(true),
            ),
          );
    });

    // `institution` est refusee par la file : une fiche d'etablissement se
    // modifie depuis son espace. Le compte, lui, se declare par sa route —
    // qui cree aussi la fiche, avec le nom de l'etablissement et non celui de
    // son responsable.
    await _declarerAuServeur(
      userId: userId,
      role: UserRole.institution.code,
      phone: normalized,
      firstName: managerName,
      city: city,
      region: region,
      district: district,
      institutionName: name,
      institutionType: type.code,
      roleId: institutionId,
    );

    return userId;
  }

  /// Inscription parent (§55-bis).
  ///
  /// Le compte appartient a l'adulte : un eleve de college ou de lycee est
  /// mineur, lui faire ouvrir un compte deplacerait le consentement sur un
  /// enfant. Les enfants sont declares sur la fiche du parent.
  /// Ouvre un compte qui suit une scolarité : un parent, ou un majeur pour
  /// lui-même.
  ///
  /// [role] décide de ce qui est **écrit** dans `users.role`. Il valait
  /// `PARENT` en dur, et un universitaire était donc enregistré comme parent :
  /// `UserRole.student` n'apparaissait dans aucune session, le libellé
  /// « Universitaire » ne s'affichait jamais, et les deux écrans qui s'adaptent
  /// au rôle — `student_dashboard.dart` et `eleve_shell.dart`, tous deux sur
  /// `role == UserRole.parent` — montraient « Mes enfants » à quelqu'un qui est
  /// lui-même l'élève. Du code de branchement correct, rendu mort par la ligne
  /// qui l'alimente.
  ///
  /// Les deux rôles partagent la même mécanique et la même table `parents` :
  /// quelqu'un qui suit une scolarité. Seul le rôle inscrit diffère.
  Future<String> registerParent({
    required String firstName,
    required String lastName,
    required String phone,
    required String password,
    UserRole role = UserRole.student,
    String? email,
    String? region,
    String? city,
    String? district,
  }) async {
    assert(
      role == UserRole.student,
      'registerStudent n ouvre que des comptes eleve ; '
      '« ${role.code} » passerait a cote de sa propre inscription.',
    );
    _checkPassword(password);
    final normalized = Validators.normalizePhone(phone);
    final existing = await (_db.select(
      _db.users,
    )..where((t) => t.phone.equals(normalized))).getSingleOrNull();
    if (existing != null) {
      throw const AuthException('Un compte existe deja avec ce numero.');
    }

    final userId = await _reserveAccountId(phone, password);
    final studentId = _uuid.v4();

    await _db.transaction(() async {
      await _db
          .into(_db.users)
          .insert(
            UsersCompanion.insert(
              id: userId,
              role: role.code,
              phone: normalized,
              email: Value(email),
              firstName: Value(firstName),
              lastName: Value(lastName),
              city: Value(city),
              // Absent jusqu'au 02/10 : un compte parent se creait sans
              // empreinte de mot de passe, et `login` comparait donc toujours
              // a `null`. Le compte existait et ne pouvait plus s'ouvrir.
              passwordHash: Value(SecureStore.hashSecret(password)),
              dirty: const Value(true),
            ),
          );
      await _db
          .into(_db.students)
          .insert(
            StudentsCompanion.insert(
              id: studentId,
              userId: userId,
              region: Value(region),
              city: Value(city),
              district: Value(district),
              dirty: const Value(true),
            ),
          );
    });

    // Cet envoi ne pouvait pas aboutir : `parents.user_id` est obligatoire et
    // la charge ne le portait pas — seules `region` et `city` correspondaient
    // a une colonne. La route de compte cree la fiche avec le bon compte, et
    // avec **le meme identifiant** que celui pose ici.
    await _declarerAuServeur(
      userId: userId,
      role: role.code,
      phone: normalized,
      firstName: firstName,
      lastName: lastName,
      city: city,
      region: region,
      district: district,
      roleId: studentId,
    );

    return userId;
  }

  /// Genere un code OTP a usage unique (§5.1).
  ///
  /// L'envoi du SMS releve du serveur ; en l'absence de connexion, le code est
  /// affiche a l'utilisateur pour ne pas bloquer le parcours de démonstration.
  Future<String> _issueOtp(String userId) async {
    final code = (Random.secure().nextInt(900000) + 100000).toString();
    await _db.writeMeta(_pendingOtpKey, code);
    await _db.writeMeta(_pendingUserKey, userId);
    await _db.writeMeta(
      '${_pendingOtpKey}_at',
      DateTime.now().toIso8601String(),
    );
    return code;
  }

  Future<String?> pendingOtp() => _db.readMeta(_pendingOtpKey);
  Future<String?> pendingOtpUser() => _db.readMeta(_pendingUserKey);

  Future<String> resendOtp(String userId) => _issueOtp(userId);

  /// Vérifié le code et ouvre la session.
  Future<AuthSession> verifyOtp(String userId, String code) async {
    // Le compte d'abord : un code juste pour un compte inexistant ne doit
    // pas passer pour une erreur de saisie.
    final exists = await (_db.select(
      _db.users,
    )..where((t) => t.id.equals(userId))).getSingleOrNull();
    if (exists == null) {
      throw const AuthException(
        'Compte introuvable. Recommencez l’inscription.',
      );
    }

    final issuedRaw = await _db.readMeta('${_pendingOtpKey}_at');
    final pendingUser = await _db.readMeta(_pendingUserKey);
    final outcome = checkOtp(
      entered: code,
      // Un code émis pour un autre compte ne vaut pas pour celui-ci.
      expected: pendingUser == userId
          ? await _db.readMeta(_pendingOtpKey)
          : null,
      issuedAt: issuedRaw == null ? null : DateTime.tryParse(issuedRaw),
      now: DateTime.now(),
      validity: AppConstants.otpValidity,
      offlineCodeEnabled: AppConstants.offlineOtpEnabled,
      offlineCode: AppConstants.offlineOtpCode,
      serverReachable: _isServerReachable(),
    );

    switch (outcome) {
      case OtpOutcome.noPending:
        throw const AuthException('Aucun code en attente. Renvoyez un code.');
      case OtpOutcome.expired:
        throw const AuthException('Code expiré. Demandez un nouveau code.');
      case OtpOutcome.wrong:
        throw const AuthException('Code incorrect. Vérifiez et réessayez.');
      case OtpOutcome.accepted:
      case OtpOutcome.acceptedOffline:
        break;
    }

    await (_db.update(_db.users)..where((t) => t.id.equals(userId))).write(
      UsersCompanion(
        phoneVerified: const Value(true),
        lastLoginAt: Value(DateTime.now()),
        updatedAt: Value(DateTime.now()),
        dirty: const Value(true),
      ),
    );
    await _db.deleteMeta(_pendingOtpKey);
    await _db.deleteMeta(_pendingUserKey);

    final session = await _sessionFor(userId);
    if (session == null) throw const AuthException('Compte introuvable.');
    await _openSession(session);
    return session;
  }
  // --- Connexion sur le numero seul : retiree le 02/10 --------------------
  //
  // `signInWithPhone` ouvrait une session a qui presentait un numero existant,
  // sans rien verifier. Elle remplacait un code OTP qui s'affichait lui-meme a
  // l'ecran, donc elle ne perdait aucune securite — mais elle n'en offrait
  // aucune, et elle restait appelee par l'ecran de connexion.
  //
  // Elle n'est pas conservee « au cas ou » : une fonction qui ouvre une session
  // sur un numero se recable en une ligne, et c'est exactement ce qu'il ne faut
  // pas pouvoir faire sans le decider. Le jour ou un fournisseur SMS existe,
  // c'est `verifyOtp` qu'il faudra ecrire, pas celle-ci.

  /// Ouvre la session d'un compte déjà identifié.
  ///
  /// Sert à l'inscription, et à elle seule : le compte vient d'être créé sur
  /// cet appareil, par la personne qui le tient.
  ///
  /// **Ne pas l'appeler avec un identifiant trouvé par un numéro.** C'est ce
  /// que faisait « Mot de passe oublié » jusqu'au 14/12, et cela ouvrait le
  /// compte de n'importe qui à qui connaissait son numéro.
  Future<AuthSession> openSessionFor(String userId) async {
    final session = await _sessionFor(userId);
    if (session == null) throw const AuthException('Compte introuvable.');
    await _openSession(session);
    return session;
  }

  // --- `requestPasswordReset` : retiree le 14/12 ---------------------------
  //
  // Elle cherchait un numero ou un courriel dans la base du telephone et
  // rendait l'identifiant du compte, que l'ecran passait a [openSessionFor].
  // Aucune preuve entre les deux : taper le numero de quelqu'un ouvrait son
  // compte sur cet appareil. C'est `signInWithPhone`, retiree le 02/10 pour
  // cette raison exacte, revenue par l'ecran « Mot de passe oublie ».
  //
  // La recuperation passe par le serveur (`MotDePasseApi`) : un code envoye a
  // l'adresse du compte, puis la connexion ordinaire.

  /// Longueur minimale d'un mot de passe.
  ///
  /// Huit, et non six : au-dessous, un numero de telephone guineen se devine en
  /// quelques essais. La meme valeur figure dans l'etape `credentials` du
  /// parcours partage et dans le client web — c'est le meme compte des deux
  /// cotes, il ne peut pas avoir deux regles.
  static const minPasswordLength = 8;

  /// Refuse un mot de passe trop court, avec le meme message partout.
  ///
  /// Verifie ici et pas seulement dans le parcours : trois fonctions
  /// d'inscription appellent cette regle, et un ecran qui oublierait de la
  /// poser creerait un compte qu'on ne peut plus proteger.
  static void _checkPassword(String password) {
    if (password.length < minPasswordLength) {
      throw const AuthException(
        'Choisissez un mot de passe de $minPasswordLength caracteres au moins.',
      );
    }
  }

  /// Aligne l'empreinte locale sur un mot de passe que **le serveur vient
  /// d'accepter**.
  ///
  /// Ce n'est pas ce qui change le mot de passe : le serveur le fait, et
  /// l'appelant ne vient ici qu'ensuite. Sans cet alignement, la prochaine
  /// ouverture sans réseau demanderait encore l'ancien.
  ///
  /// Pas de `dirty` : rien à pousser, la valeur vient d'en haut.
  Future<void> setPassword(String userId, String password) async {
    _checkPassword(password);
    await (_db.update(_db.users)..where((t) => t.id.equals(userId))).write(
      UsersCompanion(passwordHash: Value(SecureStore.hashSecret(password))),
    );
  }

  /// Demande au serveur de valider le couple numero / mot de passe.
  ///
  /// Rend `null` quand il n'y a pas de serveur configure ou qu'il ne repond
  /// pas : l'appelant se replie alors sur l'empreinte locale. Un refus
  /// explicite du serveur, lui, leve — un mot de passe faux doit etre refuse
  /// meme si l'ancien tient encore en local.
  Future<RemoteAccount?> _loginRemotely(String phone, String password) async {
    final identity = _identity;
    if (identity == null || !SupabaseAuthApi.isConfigured) return null;
    try {
      return await identity.signIn(phone: phone, password: password);
    } on RemoteAuthException catch (erreur) {
      if (erreur.offline) return null;
      throw AuthException(erreur.message);
    }
  }

  /// Connexion par numéro et mot de passe.
  ///
  /// **Le serveur tranche quand il repond.** C'est ce qui permet de se
  /// connecter sur un telephone a un compte cree depuis le site : la base
  /// locale ne connait pas ce compte, le serveur si, et la fiche se
  /// reconstruira a la synchronisation.
  ///
  /// Quand le serveur ne repond pas, l'empreinte locale prend le relais : sans
  /// cela une coupure de reseau fermerait l'application a quelqu'un qui s'est
  /// deja connecte sur cet appareil, ce qui serait absurde pour un produit qui
  /// se revendique hors ligne. Un mot de passe change sur le site n'est alors
  /// pas encore connu ici — l'ancien ouvre la session locale jusqu'a la
  /// prochaine connexion reussie, et c'est le prix de pouvoir travailler sans
  /// reseau.
  Future<AuthSession> login(String phone, String password) async {
    final normalized = Validators.normalizePhone(phone);

    final distant = await _loginRemotely(normalized, password);

    var user = await (_db.select(
      _db.users,
    )..where((t) => t.phone.equals(normalized))).getSingleOrNull();

    // Le serveur a reconnu un compte que cet appareil ne connait pas : c'est le
    // cas d'une inscription faite sur le site. On aligne l'empreinte locale sur
    // le mot de passe qui vient d'etre accepte, pour que la prochaine ouverture
    // fonctionne hors ligne.
    if (distant != null && user != null && user.id == distant.userId) {
      await (_db.update(_db.users)..where((t) => t.id.equals(user!.id))).write(
        UsersCompanion(
          passwordHash: Value(SecureStore.hashSecret(password)),
          updatedAt: Value(DateTime.now()),
        ),
      );
      user = await (_db.select(
        _db.users,
      )..where((t) => t.id.equals(distant.userId))).getSingleOrNull();
    }

    if (user == null) {
      if (distant != null) {
        // Le compte existe, mais sa fiche n'est pas encore descendue sur cet
        // appareil. Le dire precisement vaut mieux que « numero inconnu », qui
        // enverrait creer un deuxieme compte sur le meme numero.
        throw const AuthException(
          'Ce compte existe mais ses donnees ne sont pas encore sur cet '
          'appareil. Lancez la synchronisation depuis un reseau, puis '
          'reessayez.',
        );
      }
      throw const AuthException('Aucun compte associé a ce numéro.');
    }
    if (user.suspended) {
      throw const AuthException('Ce compte est suspendu.');
    }
    // Fige la ligne : `user` est reassignable au-dessus — le compte peut venir
    // du serveur — et l'analyse de flot ne peut donc pas la supposer non nulle
    // a l'interieur des fermetures qui suivent.
    final compte = user;

    // Le serveur a deja tranche quand il a repondu : revoir l'empreinte locale
    // refuserait un mot de passe change sur le site.
    if (distant == null &&
        compte.passwordHash != SecureStore.hashSecret(password)) {
      throw const AuthException('Mot de passe incorrect.');
    }

    await (_db.update(_db.users)..where((t) => t.id.equals(compte.id))).write(
      UsersCompanion(lastLoginAt: Value(DateTime.now())),
    );

    final session = await _sessionFor(compte.id);
    if (session == null) throw const AuthException('Compte introuvable.');
    await _openSession(session);
    return session;
  }

  /// Connexion de démonstration, sur un profil créé au premier appel.
  ///
  /// --- Ce qui l'a cassée, et pourquoi elle se répare comme ça ------------
  ///
  /// Elle lisait `user_tch_mamadou` — un compte créé par le semis, avec les
  /// trente professeurs de démonstration. Ceux-ci ont cessé d'être semés le
  /// 25/10 : la recherche lit le serveur, et une base locale garnie de noms
  /// inventés n'avait plus de raison d'être.
  ///
  /// **J'ai donc cassé cette fonction en retirant le semis**, et c'est
  /// `logout_reachable_test` qui l'a dit — elle se connectait en
  /// démonstration pour vérifier qu'un professeur peut quitter son compte.
  /// Sans elle, le défaut serait arrivé sur l'écran de connexion, où
  /// « Profil de démonstration indisponible » n'explique rien à personne.
  ///
  /// L'accès de démonstration compte : un APK qui circule par Bluetooth,
  /// aucun fournisseur SMS, et quelqu'un qui veut juste voir ce que
  /// l'application fait. Le retirer aurait fermé la seule porte d'entrée
  /// sans compte.
  ///
  /// Elle crée donc son compte au premier appel, comme
  /// [loginAsDemoInstitution] le fait depuis le début. Et le professeur
  /// créé ici **n'apparaît dans aucune liste** : toutes lisent le serveur
  /// désormais. Il n'existe que comme compte où entrer, ce qui est
  /// exactement son rôle.
  Future<AuthSession> loginAsDemoTeacher() async {
    const teacherId = 'tch_demo';
    const userId = 'user_$teacherId';

    final existant = await (_db.select(
      _db.users,
    )..where((t) => t.id.equals(userId))).getSingleOrNull();

    if (existant == null) {
      await _db.transaction(() async {
        await _db
            .into(_db.users)
            .insert(
              UsersCompanion.insert(
                id: userId,
                role: UserRole.teacher.code,
                phone: '+224600000002',
                firstName: const Value('Professeur'),
                lastName: const Value('de démonstration'),
                city: const Value('Conakry'),
                phoneVerified: const Value(true),
              ),
            );
        await _db
            .into(_db.teachers)
            .insert(
              TeachersCompanion.insert(
                id: teacherId,
                userId: userId,
                city: const Value('Conakry'),
                availability: const Value('AVAILABLE'),
              ),
            );
      });
    }

    final session = await _sessionFor(userId);
    if (session == null) throw const AuthException('Compte introuvable.');
    await _openSession(session);
    return session;
  }

  /// Ouvre une session établissement de démonstration (§56).
  /// Crée l'établissement de démonstration, et rend sa ligne.
  ///
  /// Les valeurs sont celles que le jeu de démonstration posait pour
  /// `inst_gamal` — un lycée public de Conakry. Elles vivent ici maintenant,
  /// et c'est la bonne place : c'est la seule fonction qui en a besoin, et
  /// les garder dans `catalog.json` ferait réapparaître l'établissement dans
  /// un semis que personne n'a demandé.
  Future<InstitutionRow> _creerLEtablissementDeDemo(String id) async {
    await _db
        .into(_db.institutions)
        .insert(
          InstitutionsCompanion.insert(
            id: id,
            name: 'Lycée de démonstration',
            type: 'HIGH_SCHOOL',
            city: 'Conakry',
            address: const Value('Kaloum'),
            description: const Value(
              'Un établissement de démonstration : il n’existe que pour '
              'faire visiter l’application.',
            ),
          ),
        );
    return (_db.select(
      _db.institutions,
    )..where((t) => t.id.equals(id))).getSingle();
  }

  Future<AuthSession> loginAsDemoInstitution() async {
    const institutionId = 'inst_gamal';
    const userId = 'user_$institutionId';

    final existing = await (_db.select(
      _db.users,
    )..where((t) => t.id.equals(userId))).getSingleOrNull();

    if (existing == null) {
      /*
       * --- L'établissement se crée aussi, depuis le 26/10 ---------------
       *
       * Cette fonction lisait `inst_gamal` dans la table locale, et levait
       * « Établissement de démonstration absent » s'il n'y était pas. Il y
       * était parce que le semis le posait.
       *
       * Les six établissements inventés ont cessé d'être semés le 26/10 : la
       * liste et la fiche lisent le serveur. `inst_gamal` est épargné par le
       * nettoyage **pour cette fonction précisément** — mais une
       * installation neuve ne l'a jamais eu, et elle aurait trouvé la porte
       * fermée.
       *
       * Même correction que pour le professeur de démonstration le 25/10 :
       * la connexion crée ce dont elle a besoin. Et l'établissement créé
       * n'apparaît dans aucune liste, puisqu'elles lisent le serveur.
       *
       * L'accès de démonstration compte : un APK qui circule par Bluetooth,
       * aucun fournisseur SMS, et quelqu'un qui veut voir ce que
       * l'application fait avant de s'inscrire.
       */
      final institution =
          await (_db.select(
            _db.institutions,
          )..where((t) => t.id.equals(institutionId))).getSingleOrNull() ??
          await _creerLEtablissementDeDemo(institutionId);

      await _db.transaction(() async {
        await _db
            .into(_db.users)
            .insert(
              UsersCompanion.insert(
                id: userId,
                role: UserRole.institution.code,
                phone: '+224600000001',
                firstName: const Value('Direction'),
                lastName: const Value('des ressources humaines'),
                city: Value(institution.city),
                phoneVerified: const Value(true),
              ),
            );
        await (_db.update(_db.institutions)
              ..where((t) => t.id.equals(institutionId)))
            .write(const InstitutionsCompanion(userId: Value(userId)));
      });
    }

    final session = await _sessionFor(userId);
    if (session == null) throw const AuthException('Compte introuvable.');
    await _openSession(session);
    return session;
  }

  /// Ouvre une session parent de démonstration (§55-bis).
  ///
  /// Cree la fiche et un enfant au premier appel : un espace parent vide ne
  /// permet pas de juger l'ecran.
  Future<AuthSession> loginAsDemoParent() async {
    const userId = 'user_parent_demo';
    const studentId = 'student_demo';

    final existing = await (_db.select(
      _db.users,
    )..where((t) => t.id.equals(userId))).getSingleOrNull();

    if (existing == null) {
      await _db.transaction(() async {
        await _db
            .into(_db.users)
            .insert(
              UsersCompanion.insert(
                id: userId,
                role: UserRole.student.code,
                phone: '+224600000002',
                firstName: const Value('Aïssatou'),
                lastName: const Value('Barry'),
                city: const Value('Conakry'),
                phoneVerified: const Value(true),
              ),
            );
        await _db
            .into(_db.students)
            .insert(
              StudentsCompanion.insert(
                id: studentId,
                userId: userId,
                city: const Value('Conakry'),
                district: const Value('Ratoma'),
                // Sa scolarite, qui etait celle d'une fiche enfant avant le
                // 30/10 : l'eleve la porte lui-meme.
                levelId: const Value('lvl_lycee'),
                schoolName: const Value('Lycée Kalou'),
              ),
            );
      });
    }

    final session = await _sessionFor(userId);
    if (session == null) throw const AuthException('Compte introuvable.');
    await _openSession(session);
    return session;
  }

  Future<void> _openSession(AuthSession session) async {
    await _store.saveSessionUser(session.userId);
    await _db.audit(
      action: 'LOGIN',
      actorId: session.userId,
      entity: 'user',
      entityId: session.userId,
      metadata: session.role.code,
    );
  }

  /// Retient la formule choisie à l'inscription, sans l'accorder.
  ///
  /// Voir `Users.pendingPlan` : l'écrire dans `plan` offrirait l'abonnement,
  /// puisque rien n'est encaissé à l'inscription.
  Future<void> rememberPlanChoice(String userId, String planCode) async {
    await (_db.update(_db.users)..where((t) => t.id.equals(userId))).write(
      UsersCompanion(
        pendingPlan: Value(planCode),
        updatedAt: Value(DateTime.now()),
        dirty: const Value(true),
      ),
    );
  }

  /// Enregistre ce qu'un établissement cherche, tel qu'il l'a déclaré.
  ///
  /// Ces six réponses n'avaient aucune colonne : neuf des dix-sept questions
  /// du parcours établissement étaient jetées. Elles décrivent un besoin
  /// permanent — c'est ce qui préremplit la prochaine offre, et ce qui permet
  /// de classer les professeurs dès l'accueil.
  Future<void> setRecruitmentNeeds({
    required String institutionId,
    String? managerRole,
    List<String> neededSubjectIds = const [],
    List<String> priorities = const [],
    String? teacherLocation,
    List<String> workDays = const [],
    String? workStart,
    String? workEnd,
    String? maxDistance,
  }) async {
    await (_db.update(
      _db.institutions,
    )..where((t) => t.id.equals(institutionId))).write(
      InstitutionsCompanion(
        managerRole: Value(managerRole),
        neededSubjectIds: Value(neededSubjectIds.join(',')),
        priorities: Value(priorities.join(',')),
        teacherLocation: Value(teacherLocation),
        workDays: Value(workDays.join(',')),
        workStart: Value(workStart),
        workEnd: Value(workEnd),
        maxDistance: Value(maxDistance),
        updatedAt: Value(DateTime.now()),
        dirty: const Value(true),
      ),
    );

    // Pas de mise en file : `institution` est dans `REFUSED` côté serveur —
    // « une fiche d'établissement se modifie depuis son espace » — et la
    // pousser ici ne produirait qu'un refus dans le journal.
  }

  /// Recopie sur le téléphone la formule que le **serveur** connaît.
  ///
  /// --- Ce que cette fonction remplace ------------------------------------
  ///
  /// `subscribe`, qui écrivait `plan` et une échéance à un mois **sans
  /// paiement** : toucher une formule dans la feuille d'abonnement suffisait
  /// à ouvrir, sur cet appareil, tout ce que l'écran garde. Le serveur n'en
  /// savait rien — sa synchronisation refuse la table `user`, et sa base
  /// refuse qu'un compte s'écrive sa formule — donc il refusait ensuite ce
  /// que l'écran venait d'ouvrir.
  ///
  /// Le sens est désormais unique : le serveur écrit le compte quand
  /// l'opérateur confirme le paiement, et le téléphone **recopie**. D'où
  /// l'absence de `dirty` : ce n'est pas un changement local à pousser, c'est
  /// la copie d'une valeur qui vient d'en haut.
  ///
  /// [creeLe] corrige aussi la date de création. Celle du téléphone est le
  /// jour où la fiche y est descendue, donc plus tard que la vraie sur un
  /// second appareil : l'écran y croyait l'essai encore ouvert quand le
  /// serveur le disait fini.
  Future<AuthSession?> poserLaFormuleDuServeur(
    String userId, {
    required String plan,
    required DateTime? renouvelleLe,
    DateTime? creeLe,
  }) async {
    await (_db.update(_db.users)..where((t) => t.id.equals(userId))).write(
      UsersCompanion(
        plan: Value(plan),
        planRenewsAt: Value(renouvelleLe),
        createdAt: creeLe == null ? const Value.absent() : Value(creeLe),
      ),
    );
    return _sessionFor(userId);
  }

  Future<void> logout() async {
    final userId = await _store.sessionUserId;
    await _store.clearSession();
    if (userId != null) {
      await _db.audit(action: 'LOGOUT', actorId: userId);
    }
  }

  /// Suppression du compte local et de ses données (§52).
  Future<void> deleteLocalData() async {
    await _db.clearUserData();
    await _store.wipe();
  }
}
