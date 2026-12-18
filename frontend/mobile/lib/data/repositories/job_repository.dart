import '../../core/constants/app_enums.dart';
import '../../domain/entities/job_models.dart';
import '../../domain/entities/teacher_profile.dart';
import '../../domain/usecases/matching_engine.dart';
import '../../domain/usecases/offer_visibility.dart';
import '../../domain/usecases/profile_completion.dart';
import '../../domain/usecases/trust_score.dart';
import '../remote/emploi_api.dart';
import 'teacher_repository.dart';

/// Les offres et les candidatures, lues et écrites sur le serveur (18/12).
///
/// --- Ce qui a changé ------------------------------------------------------
///
/// Ce dépôt lisait la base du téléphone. Elle ne reçoit que ce que le
/// téléphone écrit : un professeur ne voyait pas les offres des écoles, une
/// école pas les candidatures des professeurs. Les méthodes gardent leur nom
/// et leur forme — les écrans ne changent presque pas —, mais chacune passe
/// par [EmploiApi], avec les routes du site.
///
/// --- Ce qui reste sur le téléphone ----------------------------------------
///
/// La compatibilité d'une offre avec **le professeur qui la lit**. Le moteur
/// tourne ici, sur son propre profil, comme avant : c'est ce qui range ses
/// offres et explique le score. Le score figé au dépôt, lui, vient du serveur.
class JobRepository {
  JobRepository(this._teachers, this._api);

  final TeacherRepository _teachers;
  final EmploiApi _api;

  // --- Le professeur (§17, §18) ---------------------------------------------

  /// Les offres de ses matières, les plus compatibles d'abord.
  Future<List<JobOffer>> opportunities({required String teacherId}) async {
    final resultats = await Future.wait([_api.offres(), _dejaPostule()]);
    final offres = resultats[0] as List<JobOffer>;
    final deja = resultats[1] as Set<String>;
    final candidate = await _candidateFor(teacherId);

    final inSubjects = offersInSubjects(
      offres,
      teacherSubjectIds: {...?candidate?.subjectIds},
      subjectOf: (offer) => offer.subject.id,
    );

    final offers = [
      for (final offer in inSubjects)
        _avec(
          offer,
          score: candidate == null
              ? null
              : MatchingEngine.score(offer.requirement, candidate),
          dejaPostule: deja.contains(offer.id),
        ),
    ];

    // Sans profil exploitable, on conserve l'ordre chronologique.
    if (candidate != null) {
      offers.sort((a, b) {
        final byScore = (b.matchScore?.value ?? 0).compareTo(
          a.matchScore?.value ?? 0,
        );
        return byScore != 0 ? byScore : b.publishedAt.compareTo(a.publishedAt);
      });
    }
    return offers;
  }

  Future<JobOffer?> job(String jobId, {String? teacherId}) async {
    final offer = await _api.offre(jobId);
    if (offer == null || teacherId == null) return offer;

    final resultats = await Future.wait([
      _dejaPostule(),
      _candidateFor(teacherId),
    ]);
    final candidate = resultats[1] as MatchCandidate?;
    return _avec(
      offer,
      score: candidate == null
          ? null
          : MatchingEngine.score(offer.requirement, candidate),
      dejaPostule: (resultats[0] as Set<String>).contains(offer.id),
    );
  }

  /// Postuler : le serveur refuse une offre clôturée et un second dépôt.
  Future<String> apply({
    required String jobId,
    required String teacherId,
    String? coverNote,
  }) => _api.postuler(jobId, note: coverNote);

  Future<void> withdraw(String applicationId) => _api.retirer(applicationId);

  /// Ses candidatures, et le salon de chacune quand l'école l'a ouvert.
  Stream<List<ApplicationItem>> watchApplications(String teacherId) =>
      Stream.fromFuture(_mesCandidatures());

  Future<List<ApplicationItem>> _mesCandidatures() async {
    final resultats = await Future.wait([
      _api.mesCandidatures(),
      // Un salon qui ne se lit pas ne doit pas cacher les candidatures.
      _api.salons().catchError((Object _) => const <SalonResume>[]),
    ]);
    final candidatures = resultats[0] as List<CandidatureEnvoyee>;
    final salons = {
      for (final s in resultats[1] as List<SalonResume>)
        if (s.candidatureId != null) s.candidatureId!: s.id,
    };
    return [
      for (final c in candidatures)
        ApplicationItem(
          id: c.id,
          job: c.offre,
          status: c.statut,
          appliedAt: c.envoyeeLe,
          statusChangedAt: c.envoyeeLe,
          matchScore: c.score,
          roomId: salons[c.id],
        ),
    ];
  }

  // --- L'école (§20, §22) ---------------------------------------------------

  /// Publie une offre publique. Une offre privée sur invitation n'existe pas
  /// sur le serveur (ni sur le site) : elle n'est plus proposée (18/12).
  Future<String> publishJob({
    required String title,
    required String subjectId,
    required List<String> levelIds,
    required String city,
    required ContractType contractType,
    String? description,
    int? salaryMin,
    int? salaryMax,
    bool salaryPublished = false,
    int minExperience = 0,
    bool requiresCertification = false,
    DateTime? startDate,
  }) => _api.publier(
    titre: title,
    matiereId: subjectId,
    niveauIds: levelIds,
    ville: city,
    contrat: contractType,
    description: description,
    salaireMin: salaryMin,
    salaireMax: salaryMax,
    salairePublie: salaryPublished,
    experienceMin: minExperience,
    certificationExigee: requiresCertification,
    debut: startDate,
  );

  /// Clôturer une offre : elle ne reçoit plus de candidatures.
  Future<void> closeJob(String jobId) => _api.cloturer(jobId);

  /// Ses offres, avec le nombre de candidatures de chacune.
  Stream<List<JobOffer>> watchInstitutionJobs(String institutionId) =>
      Stream.fromFuture(_api.offresDeLEcole());

  /// Les candidatures reçues sur une offre, les plus compatibles d'abord.
  ///
  /// La fiche de chaque candidat est lue sur le serveur ; la compatibilité
  /// se recalcule ici avec ses facteurs, pour que la fiche explique le
  /// chiffre. Sans fiche lisible, c'est le score figé au dépôt qui compte.
  Future<List<RankedCandidate>> applicantsFor(String jobId) async {
    final resultats = await Future.wait([_api.candidatures(), _api.offre(jobId)]);
    final recues = [
      for (final c in resultats[0] as List<CandidatureRecue>)
        if (c.offreId == jobId) c,
    ];
    final offer = resultats[1] as JobOffer?;

    final fiches = await Future.wait([
      for (final c in recues)
        _api.professeur(c.teacherId).catchError((Object _) => null),
    ]);

    final results = <RankedCandidate>[];
    for (var i = 0; i < recues.length; i++) {
      final c = recues[i];
      final profile = fiches[i] ?? _ficheMinimale(c);
      results.add(
        RankedCandidate(
          profile: profile,
          match: offer != null && fiches[i] != null
              ? MatchingEngine.score(offer.requirement, _toCandidate(profile))
              : MatchScore(value: c.score ?? 0, factors: const []),
          applicationId: c.id,
          applicationStatus: c.statut,
          shortlisted: c.statut == ApplicationStatus.shortlisted,
        ),
      );
    }
    results.sort((a, b) => b.match.value.compareTo(a.match.value));
    return results;
  }

  /// Une candidature ouverte passe à « Vue », et seulement depuis « Envoyée » :
  /// relire une candidature retenue ne doit pas la faire redescendre.
  Future<void> markApplicationViewed(
    String applicationId, {
    required ApplicationStatus current,
  }) async {
    if (current != ApplicationStatus.sent) return;
    await _api.repondre(applicationId, ApplicationStatus.viewed);
  }

  Future<void> setShortlisted(String applicationId, bool shortlisted) =>
      _api.repondre(
        applicationId,
        shortlisted ? ApplicationStatus.shortlisted : ApplicationStatus.viewed,
      );

  Future<void> rejectApplication(String applicationId) =>
      _api.repondre(applicationId, ApplicationStatus.rejected);

  // --- Plomberie --------------------------------------------------------------

  /// Les offres auxquelles le professeur a déjà postulé. Une liste illisible
  /// ne doit pas vider l'écran des offres : on la tient pour vide.
  Future<Set<String>> _dejaPostule() async {
    try {
      return {for (final c in await _api.mesCandidatures()) c.offre.id};
    } on Object {
      return const {};
    }
  }

  /// Ce que la candidature dit du professeur, quand sa fiche ne se lit pas.
  static TeacherProfile _ficheMinimale(CandidatureRecue c) {
    final morceaux = c.nom.split(' ');
    return TeacherProfile(
      teacherId: c.teacherId,
      userId: '',
      firstName: morceaux.first,
      lastName: morceaux.skip(1).join(' '),
      phone: '',
      city: c.ville,
      headline: c.titre,
      availability: Availability.fromCode(null),
      identityStatus: c.identiteVerifiee
          ? VerificationStatus.verified
          : VerificationStatus.pending,
      diplomaStatus: c.diplomeVerifie
          ? VerificationStatus.verified
          : VerificationStatus.pending,
      yearsExperience: 0,
      capabilities: const [],
      certifications: const [],
      experiences: const [],
      diplomas: const [],
      completion: const ProfileCompletion(rate: 0, steps: []),
      trust: const TrustScore(value: 0, dimensions: []),
      badges: {
        if (c.identiteVerifiee) TrustBadge.identity,
        if (c.diplomeVerifie) TrustBadge.diploma,
      },
      reputation: const ReputationStats(),
    );
  }

  JobOffer _avec(JobOffer offer, {MatchScore? score, bool? dejaPostule}) =>
      JobOffer(
        id: offer.id,
        institution: offer.institution,
        title: offer.title,
        subject: offer.subject,
        levels: offer.levels,
        city: offer.city,
        contractType: offer.contractType,
        visibility: offer.visibility,
        status: offer.status,
        publishedAt: offer.publishedAt,
        description: offer.description,
        salaryMin: offer.salaryMin,
        salaryMax: offer.salaryMax,
        salaryPublished: offer.salaryPublished,
        minExperience: offer.minExperience,
        requiresCertification: offer.requiresCertification,
        startDate: offer.startDate,
        closesAt: offer.closesAt,
        applicationCount: offer.applicationCount,
        matchScore: score ?? offer.matchScore,
        hasApplied: dejaPostule ?? offer.hasApplied,
      );

  Future<MatchCandidate?> _candidateFor(String teacherId) async {
    final profile = await _teachers.profile(teacherId);
    return profile == null ? null : _toCandidate(profile);
  }

  MatchCandidate _toCandidate(TeacherProfile profile) => MatchCandidate(
    teacherId: profile.teacherId,
    subjectIds: [for (final c in profile.capabilities) c.subject.id],
    levelPairs: [
      for (final c in profile.capabilities)
        for (final l in c.levels) '${c.subject.id}:${l.id}',
    ],
    certifications: profile.certificationMap,
    yearsExperience: profile.yearsExperience,
    city: profile.city,
    availability: profile.availability,
    preferredInstitutionTypes: [
      for (final t in profile.preferredInstitutionTypes) t.code,
    ],
    identityVerified: profile.identityStatus.isVerified,
    diplomaVerified: profile.diplomaStatus.isVerified,
    highestDiploma: _highestDiploma(profile),
  );

  /// Le plus haut diplome declare, normalise pour le bareme du 21/09.
  ///
  /// Un professeur qui declare une licence **et** un master doit etre
  /// classe sur le master : prendre le premier de la liste dependrait de
  /// l'ordre de saisie.
  static String _highestDiploma(TeacherProfile profile) {
    const ranks = {'DOCTORAT': 3, 'MASTER': 2, 'LICENCE': 1};
    var best = '';
    var bestRank = 0;
    for (final diploma in profile.diplomas) {
      final code = diploma.diplomaType.trim().toUpperCase();
      final rank = ranks[code] ?? 0;
      if (rank > bestRank) {
        bestRank = rank;
        best = code;
      }
    }
    return best;
  }
}
