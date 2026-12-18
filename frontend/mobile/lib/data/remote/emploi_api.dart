import 'package:dio/dio.dart';

import '../../core/constants/app_enums.dart';
import '../../core/network/api_client.dart';
import '../../domain/entities/job_models.dart';
import '../../domain/entities/teacher_profile.dart';
import '../../domain/usecases/profile_completion.dart';
import '../../domain/usecases/trust_score.dart';

/// L'espace emploi, sur le serveur (18/12).
///
/// --- Ce qui était là avant ------------------------------------------------
///
/// Les offres, les candidatures, les candidats d'une école et le salon de
/// recrutement vivaient dans la base du téléphone. Elle reçoit ce que le
/// téléphone écrit, jamais ce que les autres écrivent : un professeur ne
/// voyait pas les vraies offres, une école pas ses vrais candidats, et une
/// notification de recrutement ouvrait un salon vide. Le site, lui, lisait
/// le serveur. Les deux disaient deux choses.
///
/// Les routes sont celles du site, sans exception : un seul serveur, une
/// seule vérité. Point de sortie unique : si une route change, ce fichier
/// seul bouge.
class EmploiApi {
  EmploiApi(this._dio);

  final Dio _dio;

  /// Y a-t-il une adresse à appeler ? Lu sur le client qu'on tient (voir
  /// `ClasseApi.isConfigured`).
  bool get isConfigured => _dio.options.baseUrl.isNotEmpty;

  // --- Le professeur -------------------------------------------------------

  /// Les offres publiées et publiques, les plus récentes d'abord.
  Future<List<JobOffer>> offres() async {
    final liste = await _appel<List<dynamic>>(
      () => _dio.get<List<dynamic>>('/jobs'),
    );
    return [for (final o in liste) offreDepuisJson(_objet(o))];
  }

  /// Une offre, ou `null` si elle n'existe pas (plus).
  Future<JobOffer?> offre(String id) async {
    try {
      final corps = await _appel<Map<String, dynamic>>(
        () => _dio.get<Map<String, dynamic>>('/jobs/${Uri.encodeComponent(id)}'),
      );
      return offreDepuisJson(corps);
    } on EmploiApiException catch (e) {
      if (e.introuvable) return null;
      rethrow;
    }
  }

  /// Les candidatures du professeur connecté, les plus récentes d'abord.
  Future<List<CandidatureEnvoyee>> mesCandidatures() async {
    final liste = await _appel<List<dynamic>>(
      () => _dio.get<List<dynamic>>('/applications'),
    );
    return [
      for (final l in liste)
        if (_objet(l)['job'] != null) CandidatureEnvoyee.fromJson(_objet(l)),
    ];
  }

  /// Postuler. Le serveur calcule et fige le score au dépôt.
  Future<String> postuler(String jobId, {String? note}) async {
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.post<Map<String, dynamic>>(
        '/applications',
        data: {
          'jobId': jobId,
          if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
        },
      ),
    );
    return '${corps['id']}';
  }

  /// Retirer sa candidature. Refusé une fois embauché.
  Future<void> retirer(String candidatureId) => _appel<Map<String, dynamic>>(
    () => _dio.post<Map<String, dynamic>>(
      '/applications/${Uri.encodeComponent(candidatureId)}/retirer',
    ),
  );

  // --- L'école -------------------------------------------------------------

  /// Les offres de l'établissement connecté, avec leurs candidatures.
  Future<List<JobOffer>> offresDeLEcole() async {
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.get<Map<String, dynamic>>('/institution/jobs'),
    );
    final liste = corps['offres'] as List<dynamic>? ?? const [];
    return [for (final o in liste) offreDepuisJson(_objet(o))];
  }

  /// Publie une offre. Une école dont l'abonnement est échu reçoit un refus
  /// qui le dit.
  Future<String> publier({
    required String titre,
    required String matiereId,
    required List<String> niveauIds,
    required String ville,
    required ContractType contrat,
    String? description,
    int? salaireMin,
    int? salaireMax,
    bool salairePublie = false,
    int experienceMin = 0,
    bool certificationExigee = false,
    DateTime? debut,
  }) async {
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.post<Map<String, dynamic>>(
        '/jobs',
        data: {
          'title': titre,
          'subjectId': matiereId,
          'levelIds': niveauIds,
          'city': ville,
          'contractType': contrat.code,
          if (description != null && description.trim().isNotEmpty)
            'description': description.trim(),
          'salaryMin': ?salaireMin,
          'salaryMax': ?salaireMax,
          'salaryPublished': salairePublie,
          'minExperience': experienceMin,
          'requiresCertification': certificationExigee,
          if (debut != null) 'startDate': _jour(debut),
        },
      ),
    );
    return '${corps['id']}';
  }

  /// Clôturer une offre : elle ne reçoit plus de candidatures.
  Future<void> cloturer(String jobId) => _appel<Map<String, dynamic>>(
    () => _dio.post<Map<String, dynamic>>(
      '/jobs/${Uri.encodeComponent(jobId)}/cloturer',
    ),
  );

  /// Toutes les candidatures reçues par l'établissement.
  Future<List<CandidatureRecue>> candidatures() async {
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.get<Map<String, dynamic>>('/institution/candidatures'),
    );
    final liste = corps['candidatures'] as List<dynamic>? ?? const [];
    return [for (final c in liste) CandidatureRecue.fromJson(_objet(c))];
  }

  /// Vue, retenue ou écartée.
  Future<void> repondre(String candidatureId, ApplicationStatus statut) =>
      _appel<Map<String, dynamic>>(
        () => _dio.post<Map<String, dynamic>>(
          '/institution/candidatures/${Uri.encodeComponent(candidatureId)}',
          data: {'statut': statut.code},
        ),
      );

  /// « Contacter » un candidat : ouvre le salon, ou rend celui qui existe.
  Future<String> contacter(String candidatureId) async {
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.post<Map<String, dynamic>>(
        '/institution/candidatures/${Uri.encodeComponent(candidatureId)}/salon',
      ),
    );
    return '${corps['id']}';
  }

  // --- La fiche d'un professeur -------------------------------------------

  /// La fiche publique d'un professeur, telle que le site la lit.
  Future<TeacherProfile?> professeur(String teacherId) async {
    try {
      final corps = await _appel<Map<String, dynamic>>(
        () => _dio.get<Map<String, dynamic>>(
          '/teachers/${Uri.encodeComponent(teacherId)}',
        ),
      );
      return profilDepuisJson(corps);
    } on EmploiApiException catch (e) {
      if (e.introuvable) return null;
      rethrow;
    }
  }

  // --- Le salon de recrutement --------------------------------------------

  Future<List<SalonResume>> salons() async {
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.get<Map<String, dynamic>>('/recrutement/salons'),
    );
    final liste = corps['salons'] as List<dynamic>? ?? const [];
    return [for (final s in liste) SalonResume.fromJson(_objet(s))];
  }

  Future<Salon> salon(String id) async => Salon.fromJson(
    await _appel<Map<String, dynamic>>(
      () => _dio.get<Map<String, dynamic>>(
        '/recrutement/salons/${Uri.encodeComponent(id)}',
      ),
    ),
  );

  Future<void> ecrire(String salonId, String texte) =>
      _appel<Map<String, dynamic>>(
        () => _dio.post<Map<String, dynamic>>(
          '/recrutement/salons/${Uri.encodeComponent(salonId)}/messages',
          data: {'body': texte},
        ),
      );

  Future<void> proposerEntretien(
    String salonId, {
    required DateTime le,
    required bool enLigne,
    String? lieu,
  }) => _appel<Map<String, dynamic>>(
    () => _dio.post<Map<String, dynamic>>(
      '/recrutement/salons/${Uri.encodeComponent(salonId)}/entretiens',
      data: {
        'scheduledAt': le.toUtc().toIso8601String(),
        'mode': enLigne ? 'ONLINE' : 'ON_SITE',
        if (lieu != null && lieu.trim().isNotEmpty)
          (enLigne ? 'meetingLink' : 'location'): lieu.trim(),
      },
    ),
  );

  Future<void> repondreEntretien(String entretienId, {required bool accepter}) =>
      _appel<Map<String, dynamic>>(
        () => _dio.post<Map<String, dynamic>>(
          '/recrutement/entretiens/${Uri.encodeComponent(entretienId)}/reponse',
          data: {'accepter': accepter},
        ),
      );

  Future<void> proposer(
    String salonId, {
    required String poste,
    required ContractType contrat,
    required int salaireMensuel,
    required DateTime debut,
    int? dureeMois,
  }) => _appel<Map<String, dynamic>>(
    () => _dio.post<Map<String, dynamic>>(
      '/recrutement/salons/${Uri.encodeComponent(salonId)}/proposition',
      data: {
        'position': poste,
        'contractType': contrat.code,
        'monthlySalary': salaireMensuel,
        'startDate': _jour(debut),
        'durationMonths': ?dureeMois,
      },
    ),
  );

  /// `ACCEPTED`, `CHANGES_REQUESTED` (avec la demande) ou `DECLINED`.
  Future<void> repondreProposition(
    String propositionId,
    String reponse, {
    String? note,
  }) => _appel<Map<String, dynamic>>(
    () => _dio.post<Map<String, dynamic>>(
      '/recrutement/propositions/${Uri.encodeComponent(propositionId)}/reponse',
      data: {
        'reponse': reponse,
        if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
      },
    ),
  );

  Future<void> preparerContrat(String salonId) => _appel<Map<String, dynamic>>(
    () => _dio.post<Map<String, dynamic>>(
      '/recrutement/salons/${Uri.encodeComponent(salonId)}/contrat',
    ),
  );

  /// Signer, du nom complet tapé : le serveur le garde comme signature.
  Future<void> signer(String contratId, String nomComplet) =>
      _appel<Map<String, dynamic>>(
        () => _dio.post<Map<String, dynamic>>(
          '/recrutement/contrats/${Uri.encodeComponent(contratId)}/signer',
          data: {'nomComplet': nomComplet.trim()},
        ),
      );

  Future<void> embaucher(String salonId) => _appel<Map<String, dynamic>>(
    () => _dio.post<Map<String, dynamic>>(
      '/recrutement/salons/${Uri.encodeComponent(salonId)}/embauche',
    ),
  );

  // --- La plomberie --------------------------------------------------------

  static String _jour(DateTime d) =>
      '${d.year.toString().padLeft(4, '0')}-'
      '${d.month.toString().padLeft(2, '0')}-'
      '${d.day.toString().padLeft(2, '0')}';

  static Map<String, dynamic> _objet(Object? o) =>
      o is Map<String, dynamic> ? o : <String, dynamic>{};

  Future<T> _appel<T>(Future<Response<T>> Function() requete) async {
    try {
      final reponse = await requete();
      final corps = reponse.data;
      if (corps == null) {
        throw const EmploiApiException('Le serveur a répondu sans contenu.');
      }
      return corps;
    } on DioException catch (erreur) {
      if (erreur.error is BackendUnavailable) {
        throw const EmploiApiException(
          'L’espace emploi a besoin du serveur, qui n’est pas joignable.',
          horsLigne: true,
        );
      }
      final corps = erreur.response?.data;
      final message = corps is Map && corps['error'] is String
          ? corps['error'] as String
          : switch (erreur.type) {
              DioExceptionType.connectionTimeout ||
              DioExceptionType.sendTimeout ||
              DioExceptionType.receiveTimeout => 'Délai dépassé. Réessayez.',
              DioExceptionType.connectionError =>
                'Serveur injoignable. Vérifiez votre connexion.',
              _ => 'Le serveur n’a pas pu traiter la demande.',
            };
      throw EmploiApiException(
        message,
        statut: erreur.response?.statusCode,
        horsLigne:
            erreur.type == DioExceptionType.connectionError ||
            erreur.type == DioExceptionType.connectionTimeout,
      );
    }
  }
}

class EmploiApiException implements Exception {
  const EmploiApiException(this.message, {this.statut, this.horsLigne = false});

  final String message;
  final int? statut;
  final bool horsLigne;

  bool get introuvable => statut == 404;

  @override
  String toString() => message;
}

// --- Les formes du serveur, traduites ----------------------------------------

RefItem _ref(Object? o) {
  final m = EmploiApi._objet(o);
  return RefItem(id: '${m['id'] ?? ''}', name: '${m['name'] ?? ''}');
}

int? _entier(Object? o) => o is num ? o.toInt() : null;

DateTime _date(Object? o) => DateTime.tryParse('${o ?? ''}') ?? DateTime.now();

/// Une offre telle que `shapeJob` la rend.
JobOffer offreDepuisJson(Map<String, dynamic> j) {
  final ecole = EmploiApi._objet(j['institution']);
  return JobOffer(
    id: '${j['id']}',
    institution: InstitutionSummary(
      id: '${ecole['id'] ?? ''}',
      name: '${ecole['name'] ?? 'Établissement'}',
      type: InstitutionType.fromCode(ecole['type'] as String?),
      city: '${ecole['city'] ?? j['city'] ?? ''}',
      verificationStatus: ecole['verified'] == true
          ? VerificationStatus.verified
          : VerificationStatus.pending,
    ),
    title: '${j['title'] ?? ''}',
    subject: _ref(j['subject']),
    levels: [for (final l in (j['levels'] as List?) ?? const []) _ref(l)],
    city: '${j['city'] ?? ''}',
    contractType: ContractType.fromCode(j['contractType'] as String?),
    visibility: JobVisibility.fromCode(j['visibility'] as String?),
    // `/jobs` ne rend que des offres publiées ; `/institution/jobs` dit le statut.
    status: JobStatus.fromCode((j['status'] as String?) ?? 'PUBLISHED'),
    publishedAt: _date(j['publishedAt']),
    description: j['description'] as String?,
    salaryMin: _entier(j['salaryMin']),
    salaryMax: _entier(j['salaryMax']),
    salaryPublished: j['salaryPublished'] == true,
    minExperience: _entier(j['minExperience']) ?? 0,
    requiresCertification: j['requiresCertification'] == true,
    applicationCount: _entier(j['applicationCount']) ?? 0,
  );
}

/// Une candidature du professeur, avec son offre.
class CandidatureEnvoyee {
  const CandidatureEnvoyee({
    required this.id,
    required this.statut,
    required this.envoyeeLe,
    required this.offre,
    this.score,
  });

  factory CandidatureEnvoyee.fromJson(Map<String, dynamic> j) =>
      CandidatureEnvoyee(
        id: '${j['id']}',
        statut: ApplicationStatus.fromCode(j['status'] as String?),
        envoyeeLe: _date(j['appliedAt']),
        offre: offreDepuisJson(EmploiApi._objet(j['job'])),
        score: _entier(j['matchScore']),
      );

  final String id;
  final ApplicationStatus statut;
  final DateTime envoyeeLe;
  final JobOffer offre;
  final int? score;
}

/// Une candidature reçue par l'école : ce que la fiche publique montre déjà,
/// ni numéro ni courriel.
class CandidatureRecue {
  const CandidatureRecue({
    required this.id,
    required this.statut,
    required this.recueLe,
    required this.offreId,
    required this.offreTitre,
    required this.teacherId,
    required this.nom,
    this.titre,
    this.ville,
    this.identiteVerifiee = false,
    this.diplomeVerifie = false,
    this.score,
  });

  factory CandidatureRecue.fromJson(Map<String, dynamic> j) {
    final offre = EmploiApi._objet(j['offre']);
    final prof = EmploiApi._objet(j['professeur']);
    return CandidatureRecue(
      id: '${j['id']}',
      statut: ApplicationStatus.fromCode(j['status'] as String?),
      recueLe: _date(j['appliedAt']),
      offreId: '${offre['id'] ?? ''}',
      offreTitre: '${offre['titre'] ?? ''}',
      teacherId: '${prof['id'] ?? ''}',
      nom: '${prof['nom'] ?? ''}'.trim().isEmpty ? 'Professeur' : '${prof['nom']}',
      titre: prof['titre'] as String?,
      ville: prof['ville'] as String?,
      identiteVerifiee: prof['identiteVerifiee'] == true,
      diplomeVerifie: prof['diplomeVerifie'] == true,
      score: _entier(j['score']),
    );
  }

  final String id;
  final ApplicationStatus statut;
  final DateTime recueLe;
  final String offreId;
  final String offreTitre;
  final String teacherId;
  final String nom;
  final String? titre;
  final String? ville;
  final bool identiteVerifiee;
  final bool diplomeVerifie;

  /// Le score figé au dépôt, de 0 à 100. Nul pour une candidature ancienne.
  final int? score;
}

/// La fiche d'un professeur telle que `assemblerProfesseur` la rend.
///
/// Ni numéro ni courriel : la fiche publique ne les porte pas, et le salon
/// les masque jusqu'à la signature du contrat.
TeacherProfile profilDepuisJson(Map<String, dynamic> j) {
  final matieres = [for (final s in (j['subjects'] as List?) ?? const []) _ref(s)];
  final niveaux = {
    for (final l in (j['levels'] as List?) ?? const []) _ref(l).id: _ref(l),
  };
  final paires = [
    for (final p in (j['levelPairs'] as List?) ?? const []) '$p'.split(':'),
  ];
  final certifications = [
    for (final c in (j['certifications'] as List?) ?? const [])
      CertificationItem(
        id: '${EmploiApi._objet(c)['id']}',
        subject: _ref(EmploiApi._objet(c)['subject']),
        level: _ref(EmploiApi._objet(c)['level']),
        score: _entier(EmploiApi._objet(c)['score']) ?? 0,
        issuedAt: _date(EmploiApi._objet(c)['issuedAt']),
      ),
  ];
  final badges = EmploiApi._objet(j['badges']);
  final annees = _entier(j['yearsExperience']) ?? 0;

  return TeacherProfile(
    teacherId: '${j['id']}',
    userId: '',
    firstName: '${j['firstName'] ?? ''}',
    lastName: '${j['lastName'] ?? ''}',
    phone: '',
    city: j['city'] as String?,
    photoPath: j['photoUrl'] as String?,
    headline: j['headline'] as String?,
    bio: j['bio'] as String?,
    availability: Availability.fromCode(j['availability'] as String?),
    identityStatus: VerificationStatus.fromCode(j['identityStatus'] as String?),
    diplomaStatus: VerificationStatus.fromCode(j['diplomaStatus'] as String?),
    yearsExperience: annees,
    capabilities: [
      for (final m in matieres)
        TeachingCapability(
          subject: m,
          levels: [
            for (final p in paires)
              if (p.length == 2 && p[0] == m.id && niveaux[p[1]] != null)
                niveaux[p[1]]!,
          ],
          certifiedScores: {
            for (final c in certifications)
              if (c.subject.id == m.id) c.level.id: c.score,
          },
        ),
    ],
    certifications: certifications,
    experiences: [
      for (final e in (j['experiences'] as List?) ?? const [])
        ExperienceItem(
          id: '${EmploiApi._objet(e)['id']}',
          institutionName: '${EmploiApi._objet(e)['institutionName'] ?? ''}',
          position: '${EmploiApi._objet(e)['position'] ?? ''}',
          city: EmploiApi._objet(e)['city'] as String?,
          startDate: DateTime(_entier(EmploiApi._objet(e)['startYear']) ?? 2000),
          endDate: _entier(EmploiApi._objet(e)['endYear']) == null
              ? null
              : DateTime(_entier(EmploiApi._objet(e)['endYear'])!),
          verificationStatus: EmploiApi._objet(e)['verified'] == true
              ? VerificationStatus.verified
              : VerificationStatus.pending,
        ),
    ],
    diplomas: const [],
    completion: ProfileCompletion(
      rate: _entier(j['completionRate']) ?? 0,
      steps: const [],
    ),
    trust: TrustScore(value: _entier(j['trustScore']) ?? 0, dimensions: const []),
    badges: {
      if (badges['identity'] == true) TrustBadge.identity,
      if (badges['diploma'] == true) TrustBadge.diploma,
      if (badges['competency'] == true) TrustBadge.competency,
      if (badges['experience'] == true) TrustBadge.experience,
      if (badges['profile'] == true) TrustBadge.profile,
    },
    reputation: ReputationStats(yearsExperience: annees),
  );
}

/// Un salon, dans une liste.
class SalonResume {
  const SalonResume({
    required this.id,
    required this.etape,
    required this.misAJour,
    required this.poste,
    required this.avec,
    this.candidatureId,
  });

  factory SalonResume.fromJson(Map<String, dynamic> j) => SalonResume(
    id: '${j['id']}',
    candidatureId: j['candidatureId'] as String?,
    etape: RecruitmentStage.fromCode(j['etape'] as String?),
    misAJour: _date(j['misAJour']),
    poste: '${j['poste'] ?? 'Recrutement'}',
    avec: '${j['avec'] ?? ''}',
  );

  final String id;
  final String? candidatureId;
  final RecruitmentStage etape;
  final DateTime misAJour;
  final String poste;

  /// Le professeur, vu de l'école ; l'établissement, vu du professeur.
  final String avec;
}

class MessageDuSalon {
  const MessageDuSalon({
    required this.id,
    required this.deMoi,
    required this.texte,
    required this.envoyeLe,
  });

  final String id;
  final bool deMoi;
  final String texte;
  final DateTime envoyeLe;
}

class EntretienDuSalon {
  const EntretienDuSalon({
    required this.id,
    required this.le,
    required this.enLigne,
    required this.statut,
    this.lieu,
    this.lien,
  });

  final String id;
  final DateTime le;
  final bool enLigne;

  /// `PROPOSED`, `ACCEPTED` ou `DECLINED`.
  final String statut;
  final String? lieu;
  final String? lien;
}

class PropositionDuSalon {
  const PropositionDuSalon({
    required this.id,
    required this.poste,
    required this.contrat,
    required this.salaireMensuel,
    required this.debut,
    required this.statut,
    this.dureeMois,
    this.demande,
  });

  final String id;
  final String poste;
  final ContractType contrat;
  final int salaireMensuel;
  final DateTime debut;

  /// `SENT`, `ACCEPTED`, `DECLINED` ou `CHANGES_REQUESTED`.
  final String statut;
  final int? dureeMois;
  final String? demande;
}

class ContratDuSalon {
  const ContratDuSalon({
    required this.id,
    required this.texte,
    required this.statut,
    this.reference,
    this.signeParLeProfesseur,
    this.signeParLEcole,
    this.signataireProfesseur,
    this.signataireEcole,
  });

  final String id;
  final String? reference;
  final String texte;

  /// `SIGNED` quand les deux ont signé.
  final String statut;
  final DateTime? signeParLeProfesseur;
  final DateTime? signeParLEcole;
  final String? signataireProfesseur;
  final String? signataireEcole;
}

/// Le salon : où en est le recrutement, et tout ce qui s'y est dit.
class Salon {
  const Salon({
    required this.id,
    required this.parLEcole,
    required this.etape,
    required this.poste,
    required this.ecole,
    required this.professeur,
    required this.teacherId,
    required this.messages,
    required this.entretiens,
    this.proposition,
    this.contrat,
  });

  factory Salon.fromJson(Map<String, dynamic> j) {
    final p = j['proposition'] is Map ? EmploiApi._objet(j['proposition']) : null;
    final c = j['contrat'] is Map ? EmploiApi._objet(j['contrat']) : null;
    DateTime? quand(Object? o) => o == null ? null : DateTime.tryParse('$o');
    return Salon(
      id: '${j['id']}',
      parLEcole: j['qui'] == 'ECOLE',
      etape: RecruitmentStage.fromCode(j['etape'] as String?),
      poste: '${j['poste'] ?? 'Recrutement'}',
      ecole: '${j['ecole'] ?? 'Établissement'}',
      professeur: '${j['professeur'] ?? 'Professeur'}',
      teacherId: '${j['teacherId'] ?? ''}',
      messages: [
        for (final m in (j['messages'] as List?) ?? const [])
          MessageDuSalon(
            id: '${EmploiApi._objet(m)['id']}',
            deMoi: EmploiApi._objet(m)['deMoi'] == true,
            texte: '${EmploiApi._objet(m)['texte'] ?? ''}',
            envoyeLe: _date(EmploiApi._objet(m)['envoyeLe']),
          ),
      ],
      entretiens: [
        for (final e in (j['entretiens'] as List?) ?? const [])
          EntretienDuSalon(
            id: '${EmploiApi._objet(e)['id']}',
            le: _date(EmploiApi._objet(e)['le']),
            enLigne: EmploiApi._objet(e)['mode'] == 'ONLINE',
            statut: '${EmploiApi._objet(e)['statut'] ?? 'PROPOSED'}',
            lieu: EmploiApi._objet(e)['lieu'] as String?,
            lien: EmploiApi._objet(e)['lien'] as String?,
          ),
      ],
      proposition: p == null
          ? null
          : PropositionDuSalon(
              id: '${p['id']}',
              poste: '${p['poste'] ?? ''}',
              contrat: ContractType.fromCode(p['typeContrat'] as String?),
              salaireMensuel: _entier(p['salaireMensuel']) ?? 0,
              debut: _date(p['debut']),
              statut: '${p['statut'] ?? 'SENT'}',
              dureeMois: _entier(p['dureeMois']),
              demande: p['demande'] as String?,
            ),
      contrat: c == null
          ? null
          : ContratDuSalon(
              id: '${c['id']}',
              reference: c['reference'] as String?,
              texte: '${c['texte'] ?? ''}',
              statut: '${c['statut'] ?? 'DRAFT'}',
              signeParLeProfesseur: quand(c['signeParLeProfesseur']),
              signeParLEcole: quand(c['signeParLEcole']),
              signataireProfesseur: c['signataireProfesseur'] as String?,
              signataireEcole: c['signataireEcole'] as String?,
            ),
    );
  }

  final String id;

  /// Vu par l'école (`true`) ou par le professeur (`false`).
  final bool parLEcole;
  final RecruitmentStage etape;
  final String poste;
  final String ecole;
  final String professeur;
  final String teacherId;
  final List<MessageDuSalon> messages;
  final List<EntretienDuSalon> entretiens;
  final PropositionDuSalon? proposition;
  final ContratDuSalon? contrat;
}
