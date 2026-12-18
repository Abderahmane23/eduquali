import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/core/constants/app_enums.dart';
import 'package:veriprof/data/remote/emploi_api.dart';

/// L'espace emploi, branché sur le serveur (18/12).
///
/// Les offres, les candidatures, les candidats et le salon de recrutement
/// vivaient dans la base du téléphone : un professeur ne voyait pas les
/// vraies offres, une école pas ses vrais candidats, et une notification de
/// recrutement ouvrait un salon vide. Ces épreuves lisent les réponses du
/// serveur telles que le Worker les écrit (mêmes clés que le site), et
/// vérifient ce que le client envoie.
void main() {
  /// Les réponses du faux serveur, par « MÉTHODE chemin ».
  final reponses = <String, (int, Object)>{
    'GET /jobs': (200, [_offre]),
    'GET /jobs/o1': (200, _offre),
    'GET /jobs/absente': (404, {'error': 'Offre introuvable.'}),
    'GET /applications': (
      200,
      [
        {'id': 'k1', 'status': 'SHORTLISTED', 'appliedAt': '2026-12-10T09:00:00Z', 'matchScore': 82, 'job': _offre},
      ],
    ),
    'POST /applications': (409, {'error': 'Vous avez déjà postulé à cette offre.'}),
    'POST /applications/k1/retirer': (200, {'id': 'k1', 'status': 'WITHDRAWN'}),
    'GET /institution/jobs': (
      200,
      {
        'offres': [
          {..._offre, 'status': 'CLOSED', 'applicationCount': 4, 'aTraiter': 1},
        ],
      },
    ),
    'GET /institution/candidatures': (
      200,
      {
        'candidatures': [
          {
            'id': 'k1',
            'status': 'SENT',
            'appliedAt': '2026-12-10T09:00:00Z',
            'score': 74,
            'offre': {'id': 'o1', 'titre': 'Professeur de mathématiques'},
            'professeur': {'id': 't9', 'nom': 'Fatoumata Dioubaté', 'titre': 'Professeure de maths', 'ville': 'Conakry', 'identiteVerifiee': true, 'diplomeVerifie': false},
          },
        ],
      },
    ),
    'POST /institution/candidatures/k1': (200, {'id': 'k1', 'status': 'VIEWED'}),
    'POST /institution/candidatures/k1/salon': (201, {'id': 's1'}),
    'GET /recrutement/salons': (
      200,
      {
        'salons': [
          {'id': 's1', 'candidatureId': 'k1', 'etape': 'OFFER_SENT', 'misAJour': '2026-12-12T10:00:00Z', 'poste': 'Professeur de mathématiques', 'avec': 'Groupe scolaire Exemple'},
        ],
      },
    ),
    'GET /recrutement/salons/s1': (200, _salon),
    'GET /teachers/t9': (200, _fiche),
  };
  final envoyes = <String, Object?>{};

  EmploiApi client() {
    final dio = Dio(BaseOptions(baseUrl: 'https://exemple.test/api/v1'));
    dio.httpClientAdapter = _Adaptateur((options) {
      final cle = '${options.method} ${options.path}';
      envoyes[cle] = options.data;
      final (statut, corps) = reponses[cle] ?? (404, {'error': 'absente : $cle'});
      return ResponseBody.fromString(
        jsonEncode(corps),
        statut,
        headers: {
          Headers.contentTypeHeader: [Headers.jsonContentType],
        },
      );
    });
    return EmploiApi(dio);
  }

  group('le professeur', () {
    test('une offre du serveur se lit en entier', () async {
      final offres = await client().offres();
      expect(offres, hasLength(1));
      final o = offres.single;
      expect(o.title, 'Professeur de mathématiques');
      expect(o.subject.name, 'Mathématiques');
      expect(o.levels.map((l) => l.name), ['Terminale']);
      expect(o.contractType, ContractType.hourly);
      expect(o.institution.name, 'Groupe scolaire Exemple');
      expect(o.institution.isVerified, isTrue);
      // `/jobs` ne rend que des offres publiées : sans statut, elle l'est.
      expect(o.status, JobStatus.published);
      expect(o.isOpen, isTrue);
    });

    test('une offre disparue rend null, pas une erreur', () async {
      expect(await client().offre('absente'), isNull);
    });

    test('ses candidatures arrivent avec leur offre et leur score figé', () async {
      final mes = await client().mesCandidatures();
      expect(mes.single.statut, ApplicationStatus.shortlisted);
      expect(mes.single.offre.id, 'o1');
      expect(mes.single.score, 82);
    });

    test('un second dépôt est refusé, et la phrase du serveur est gardée', () async {
      await expectLater(
        client().postuler('o1'),
        throwsA(
          isA<EmploiApiException>().having(
            (e) => e.message,
            'message',
            'Vous avez déjà postulé à cette offre.',
          ),
        ),
      );
      expect(envoyes['POST /applications'], {'jobId': 'o1'});
    });

    test('retirer sa candidature passe par le serveur', () async {
      await client().retirer('k1');
      expect(envoyes.containsKey('POST /applications/k1/retirer'), isTrue);
    });
  });

  group('l’école', () {
    test('ses offres disent leur statut et leurs candidatures', () async {
      final offres = await client().offresDeLEcole();
      expect(offres.single.status, JobStatus.closed);
      expect(offres.single.applicationCount, 4);
    });

    test('une candidature reçue ne porte ni numéro ni courriel', () async {
      final recue = (await client().candidatures()).single;
      expect(recue.nom, 'Fatoumata Dioubaté');
      expect(recue.offreId, 'o1');
      expect(recue.score, 74);
      expect(recue.identiteVerifiee, isTrue);
      expect(recue.diplomeVerifie, isFalse);
    });

    test('« Vue » et « Retenir » envoient le statut attendu par le serveur', () async {
      await client().repondre('k1', ApplicationStatus.viewed);
      expect(envoyes['POST /institution/candidatures/k1'], {'statut': 'VIEWED'});
    });

    test('« Contacter » rend le salon ouvert sur le serveur', () async {
      expect(await client().contacter('k1'), 's1');
    });

    test('la fiche d’un candidat se reconstruit : matières, classes, badges', () async {
      final fiche = (await client().professeur('t9'))!;
      expect(fiche.fullName, 'Fatoumata Dioubaté');
      expect(fiche.phone, isEmpty, reason: 'la fiche publique ne porte pas le numéro');
      expect(fiche.capabilities.single.subject.name, 'Mathématiques');
      expect(fiche.capabilities.single.levels.map((l) => l.name), ['Terminale']);
      expect(fiche.capabilities.single.certifiedScores, {'tle': 88});
      expect(fiche.badges, {TrustBadge.identity, TrustBadge.competency});
      expect(fiche.experiences.single.institutionName, 'Lycée Donka');
      expect(fiche.completion.rate, 80);
    });
  });

  group('le salon', () {
    test('un salon dit de quelle candidature il vient', () async {
      final s = (await client().salons()).single;
      expect(s.candidatureId, 'k1');
      expect(s.etape, RecruitmentStage.offerSent);
    });

    test('un salon se lit en entier, vu de l’école', () async {
      final salon = await client().salon('s1');
      expect(salon.parLEcole, isTrue);
      expect(salon.messages.map((m) => m.deMoi), [true, false]);
      expect(salon.entretiens.single.enLigne, isFalse);
      expect(salon.proposition!.salaireMensuel, 2500000);
      expect(salon.proposition!.contrat, ContractType.fixedTerm);
      expect(salon.contrat!.signataireEcole, 'Mamadou Diallo');
      expect(salon.contrat!.signeParLeProfesseur, isNull);
    });
  });
}

const _offre = {
  'id': 'o1',
  'title': 'Professeur de mathématiques',
  'subject': {'id': 'math', 'name': 'Mathématiques'},
  'levels': [
    {'id': 'tle', 'name': 'Terminale'},
  ],
  'city': 'Conakry',
  'contractType': 'HOURLY',
  'description': null,
  'salaryMin': 1500000,
  'salaryMax': 2500000,
  'salaryPublished': true,
  'minExperience': 2,
  'requiresCertification': false,
  'publishedAt': '2026-12-01T08:00:00Z',
  'applicationCount': 0,
  'institution': {'id': 'e1', 'name': 'Groupe scolaire Exemple', 'type': 'SCHOOL', 'city': 'Conakry', 'verified': true},
};

const _salon = {
  'id': 's1',
  'qui': 'ECOLE',
  'etape': 'OFFER_SENT',
  'poste': 'Professeur de mathématiques',
  'ecole': 'Groupe scolaire Exemple',
  'professeur': 'Fatoumata Dioubaté',
  'teacherId': 't9',
  'messages': [
    {'id': 'm1', 'deMoi': true, 'role': 'INSTITUTION', 'texte': 'Bonjour', 'envoyeLe': '2026-12-11T09:00:00Z'},
    {'id': 'm2', 'deMoi': false, 'role': 'TEACHER', 'texte': 'Bonjour, merci', 'envoyeLe': '2026-12-11T09:05:00Z'},
  ],
  'entretiens': [
    {'id': 'e1', 'le': '2026-12-15T10:00:00Z', 'mode': 'ON_SITE', 'statut': 'ACCEPTED', 'lieu': 'Kaloum', 'lien': null, 'commentaire': null},
  ],
  'proposition': {
    'id': 'p1',
    'poste': 'Professeur de mathématiques',
    'typeContrat': 'FIXED_TERM',
    'salaireMensuel': 2500000,
    'debut': '2027-01-05',
    'dureeMois': 10,
    'essaiJours': null,
    'horaires': null,
    'statut': 'SENT',
    'demande': null,
  },
  'contrat': {
    'id': 'c1',
    'reference': 'EQ-2026-001',
    'texte': 'Contrat de travail…',
    'statut': 'DRAFT',
    'signeParLeProfesseur': null,
    'signeParLEcole': '2026-12-12T10:00:00Z',
    'signataireProfesseur': null,
    'signataireEcole': 'Mamadou Diallo',
  },
};

const _fiche = {
  'id': 't9',
  'firstName': 'Fatoumata',
  'lastName': 'Dioubaté',
  'fullName': 'Fatoumata Dioubaté',
  'headline': 'Professeure de maths',
  'bio': null,
  'city': 'Conakry',
  'yearsExperience': 6,
  'availability': 'AVAILABLE',
  'identityStatus': 'VERIFIED',
  'diplomaStatus': 'PENDING',
  'subjects': [
    {'id': 'math', 'name': 'Mathématiques'},
  ],
  'levels': [
    {'id': 'tle', 'name': 'Terminale'},
  ],
  'levelPairs': ['math:tle'],
  'certifications': [
    {
      'id': 'c1',
      'subject': {'id': 'math', 'name': 'Mathématiques'},
      'level': {'id': 'tle', 'name': 'Terminale'},
      'score': 88,
      'issuedAt': '2026-10-01T00:00:00Z',
    },
  ],
  'experiences': [
    {'id': 'x1', 'institutionName': 'Lycée Donka', 'position': 'Professeure', 'city': 'Conakry', 'startYear': 2019, 'endYear': null, 'verified': false},
  ],
  'badges': {'identity': true, 'diploma': false, 'competency': true, 'experience': false, 'profile': false},
  'trustScore': 61,
  'completionRate': 80,
};

class _Adaptateur implements HttpClientAdapter {
  _Adaptateur(this.repondre);

  final ResponseBody Function(RequestOptions) repondre;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStream,
    Future<void>? cancelFuture,
  ) async => repondre(options);

  @override
  void close({bool force = false}) {}
}
