import 'dart:io';

import 'package:dio/dio.dart';

import '../../core/network/api_client.dart';

/// Les quiz : création par étapes, passage chronométré.
///
/// --- Pourquoi tout passe par le serveur, sans rattrapage hors ligne ------
///
/// `quiz_steps` et `quiz_answers` n'ont **aucune politique de lecture**
/// (migration 0062), et ce n'est pas un oubli.
///
/// `quiz_answers.correcte` est la correction. Si elle arrivait sur le
/// téléphone, le quiz ne mesurerait plus rien : il suffirait de lire la
/// réponse de l'API. Et cet APK circule par Bluetooth — il se décompile en
/// quelques minutes, donc « personne ne regardera » n'est pas une hypothèse
/// tenable.
///
/// Conséquence directe, et elle est dite plutôt que contournée : **on ne peut
/// pas passer un quiz hors ligne.** Corriger demande le serveur, puisque
/// c'est lui seul qui sait. Une copie locale des réponses rendrait le
/// passage possible sans réseau et le quiz inutile — c'est l'un ou l'autre.
///
/// La saisie, elle, n'est pas perdue pour autant : chaque étape est
/// enregistrée dès « Continuer », donc une coupure en milieu de saisie laisse
/// un brouillon complet jusqu'à l'étape précédente.
class QuizApi {
  QuizApi(this._dio);

  final Dio _dio;

  /// Y a-t-il une adresse a appeler ?
  ///
  /// On interroge **le client qu'on tient**, et non `AppConstants.hasBackend` :
  /// la constante de compilation est vide dans une epreuve, donc chaque appel
  /// echouerait avant d'atteindre le faux serveur et cette classe serait
  /// ineprouvable.
  bool get isConfigured => _dio.options.baseUrl.isNotEmpty;

  /// Ouvre un brouillon, et rend son identifiant.
  ///
  /// Appelé **avant** la première étape : c'est ce qui fait que la saisie
  /// vit en base et non dans la mémoire du téléphone.
  Future<String> creer({
    required String titre,
    String kind = 'QA',
    String? matiereId,
    List<String> niveauIds = const [],
  }) async {
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.post<Map<String, dynamic>>(
        '/quiz',
        data: {
          'titre': titre,
          'kind': kind,
          'matiereId': ?matiereId,
          'niveauIds': niveauIds,
        },
      ),
    );
    final id = corps['quizId'];
    if (id is! String || id.isEmpty) {
      throw const QuizApiException('Le serveur n’a pas rendu le quiz créé.');
    }
    return id;
  }

  /// Dépose l'image d'une étape, et rend la **clé** à poser sur l'étape.
  ///
  /// --- Deux étapes, et pourquoi pas une ----------------------------------
  ///
  /// Le serveur rend une adresse signée dix minutes, et les octets partent
  /// **directement** au stockage sans traverser le Worker. Une image de deux
  /// méga qui traverserait un Worker coûterait du temps de calcul facturé
  /// pour rien, et la bande passante deux fois.
  ///
  /// Il n'y a pas de troisième étape de confirmation ici, contrairement aux
  /// vidéos de cours : rien n'est à découper côté serveur, et la clé n'est
  /// posée sur l'étape qu'au moment du « Continuer » — donc une image déposée
  /// puis abandonnée reste un objet orphelin dans le stockage, et rien de
  /// plus. C'est le bon sens du compromis : l'inverse — enregistrer la clé
  /// avant l'envoi — donnerait une étape qui pointe vers un fichier absent.
  Future<String> deposerImage(File fichier) async {
    final taille = await fichier.length();
    final type = _typeImage(fichier.path);
    if (type == null) {
      throw const QuizApiException('Choisissez une image JPEG, PNG ou WebP.');
    }

    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.post<Map<String, dynamic>>(
        '/quiz/images',
        data: {'contentType': type, 'sizeBytes': taille},
      ),
    );

    final cle = corps['key'];
    final adresse = corps['uploadUrl'];
    if (cle is! String ||
        cle.isEmpty ||
        adresse is! String ||
        adresse.isEmpty) {
      throw const QuizApiException(
        'Le serveur n’a pas donné d’adresse de dépôt.',
      );
    }

    try {
      /*
       * Un `Dio` neuf, et **sans** les intercepteurs de l'application.
       *
       * L'adresse est signée : elle porte son autorisation dans ses
       * paramètres. Y ajouter notre en-tête `Authorization` fait refuser la
       * requête par le stockage, qui calcule sa signature **sur les
       * en-têtes** — et le 403 rendu ressemble à un problème de droits.
       */
      await Dio().put<void>(
        adresse,
        data: fichier.openRead(),
        options: Options(
          headers: {
            Headers.contentTypeHeader: type,
            Headers.contentLengthHeader: taille,
          },
          sendTimeout: const Duration(minutes: 5),
        ),
      );
    } on DioException {
      throw const QuizApiException(
        'L’image n’a pas pu être envoyée. Réessayez — le reste de votre '
        'étape est intact.',
      );
    }

    return cle;
  }

  static String? _typeImage(String chemin) {
    final bas = chemin.toLowerCase();
    if (bas.endsWith('.jpg') || bas.endsWith('.jpeg')) return 'image/jpeg';
    if (bas.endsWith('.png')) return 'image/png';
    if (bas.endsWith('.webp')) return 'image/webp';
    return null;
  }

  /// Enregistre une étape et ses réponses.
  ///
  /// Le `position` vient de nous parce que c'est nous qui affichons « 2/2 », et
  /// que revenir corriger l'étape 1 doit **réécrire** l'étape 1 — pas en
  /// ajouter une troisième. Renvoyer deux fois la même position donne le même
  /// état.
  Future<void> enregistrerEtape({
    required String quizId,
    required int position,
    required int secondes,
    required String question,
    required List<ReponseSaisie> reponses,
    String? imagePath,
  }) async {
    await _appel<Map<String, dynamic>>(
      () => _dio.post<Map<String, dynamic>>(
        '/quiz/$quizId/etapes',
        data: {
          'position': position,
          'secondes': secondes,
          'question': question,
          'imagePath': ?imagePath,
          'reponses': [
            for (final r in reponses)
              {
                'libelle': r.libelle,
                'correcte': r.correcte,
                if ((r.paire ?? '').trim().isNotEmpty) 'paire': r.paire,
              },
          ],
        },
      ),
    );
  }

  /// « Lancer le quiz » : le publier.
  ///
  /// Les refus arrivent en 400 avec le **rang** de l'étape fautive, parce que
  /// c'est « 3/5 » que le professeur a sous les yeux. On le remonte tel quel :
  /// « il manque quelque chose » n'aide personne à le trouver.
  Future<int> publier(String quizId) async {
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.post<Map<String, dynamic>>('/quiz/$quizId/publier'),
    );
    final etapes = corps['etapes'];
    return etapes is int ? etapes : int.tryParse('$etapes') ?? 0;
  }

  /// « Retirer du catalogue » : le quiz sort de la liste des élèves.
  ///
  /// Rien n'est détruit — ses étapes et les notes déjà obtenues restent, et
  /// [publier] le remet en ligne tel quel. C’est le geste à proposer quand
  /// la suppression est refusée.
  Future<void> retirer(String quizId) async {
    await _appel<Map<String, dynamic>>(
      () => _dio.post<Map<String, dynamic>>('/quiz/\$quizId/retirer'),
    );
  }

  /// Supprimer un quiz que personne n’a passé.
  ///
  /// Le serveur refuse par un `409` dès qu’une tentative existe :
  /// `quiz_attempts` cascade sur `quizzes`, donc la suppression effacerait
  /// la note de chaque élève — les seules traces qu’un professeur ait de ce
  /// que sa classe a répondu.
  ///
  /// Le message rendu dit **combien** l’ont passé, et propose le retrait.
  /// On le remonte tel quel : c’est la réponse à la question qui suit.
  Future<void> supprimer(String quizId) async {
    await _appel<Map<String, dynamic>>(
      () => _dio.delete<Map<String, dynamic>>('/quiz/\$quizId'),
    );
  }

  /// Qui a passé ce quiz, et comment il s’en est sorti.
  ///
  /// Les étapes sans réponse se déduisent : `etapes - repondues`. Elles
  /// n’ont pas de ligne, par choix — dix absences à l’étape 9 disent que
  /// son chrono est trop court, pas que la classe a une lacune.
  Future<ResultatsDuQuiz> resultats(String quizId) async {
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.get<Map<String, dynamic>>('/quiz/\$quizId/resultats'),
    );
    return ResultatsDuQuiz.fromJson(corps);
  }

  /// Un quiz publié, tel qu'un élève le reçoit.
  Future<QuizAPasser> aPasser(String quizId) async {
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.get<Map<String, dynamic>>('/quiz/$quizId'),
    );
    return QuizAPasser.fromJson(corps);
  }

  /// « Tester le quiz » : le même quiz, servi à son auteur quel que soit son
  /// état — et **sans la correction non plus**.
  ///
  /// Tester sert à voir ce qu'un élève verra. Si l'essai recevait la
  /// correction, il n'exercerait pas le même chemin que le passage réel, et un
  /// défaut de ce chemin ne se montrerait qu'en production.
  Future<QuizAPasser> pourEssai(String quizId) async {
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.get<Map<String, dynamic>>('/quiz/$quizId/essai'),
    );
    return QuizAPasser.fromJson(corps);
  }

  /// Corrige une étape. **C'est le serveur qui sait**, pas nous.
  ///
  /// Il rend aussi les bonnes réponses — mais seulement là, en retour d'une
  /// tentative. Un quiz qui donne une note sans dire la bonne réponse
  /// n'apprend rien, et c'est tout le propos.
  /// --- Ce que les deux drapeaux changent (08/11) ------------------------
  ///
  /// Depuis 0066 le serveur **inscrit** le résultat : un professeur voit qui
  /// a passé son quiz. Deux cas ne doivent rien inscrire, et le serveur ne
  /// peut pas les deviner.
  ///
  /// [essai] : l'auteur relit son propre quiz. Sans ce drapeau, il figurerait
  /// dans ses propres résultats.
  ///
  /// [expire] : le chrono est tombé sans que rien ne soit coché. Sans ce
  /// drapeau, l'étape s'inscrirait **fausse** — et dix fausses à l'étape 9
  /// disent que la classe a une lacune, là où dix expirées disent que son
  /// chrono est trop court. Le professeur corrigerait le mauvais défaut.
  ///
  /// On corrige quand même dans les deux cas : l'élève doit voir les bonnes
  /// réponses, c'est tout le propos.
  Future<Correction> corriger({
    required String etapeId,
    required List<String> cochees,
    bool essai = false,
    bool expire = false,
  }) async {
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.post<Map<String, dynamic>>(
        '/quiz/etapes/$etapeId/corriger',
        data: {'cochees': cochees, 'essai': essai, 'expire': expire},
      ),
    );
    return Correction.fromJson(corps);
  }

  /// Le catalogue : les quiz publiés et publics.
  Future<List<QuizDuCatalogue>> catalogue({
    String? matiereId,
    String? niveauId,
  }) async {
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.get<Map<String, dynamic>>(
        '/quiz',
        queryParameters: {'subjectId': ?matiereId, 'levelId': ?niveauId},
      ),
    );
    final liste = corps['quizzes'] as List<dynamic>? ?? const [];
    return [
      for (final q in liste)
        QuizDuCatalogue.fromJson(q as Map<String, dynamic>),
    ];
  }

  /// Les quiz du professeur connecté, brouillons compris.
  ///
  /// C'est le chemin de retour vers une saisie interrompue. Sans lui, écrire
  /// le brouillon en base n'aurait servi à rien.
  Future<List<QuizDuProfesseur>> miens() async {
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.get<Map<String, dynamic>>('/teacher/quiz'),
    );
    final liste = corps['quizzes'] as List<dynamic>? ?? const [];
    return [
      for (final q in liste)
        QuizDuProfesseur.fromJson(q as Map<String, dynamic>),
    ];
  }

  Future<T> _appel<T>(Future<Response<T>> Function() requete) async {
    try {
      final reponse = await requete();
      final corps = reponse.data;
      if (corps == null) {
        throw const QuizApiException('Le serveur a répondu sans contenu.');
      }
      return corps;
    } on DioException catch (erreur) {
      if (erreur.error is BackendUnavailable) {
        throw const QuizApiException('Indisponible.', horsLigne: true);
      }
      final corps = erreur.response?.data;
      final message = corps is Map<String, dynamic>
          ? corps['error'] as String?
          : null;
      // Le rang de l'étape fautive, quand le serveur le donne : il permet d'y
      // renvoyer le professeur au lieu de lui faire relire les cinq.
      final etape = corps is Map<String, dynamic> ? corps['etape'] : null;
      throw QuizApiException(
        message ?? 'La demande n’a pas abouti.',
        etape: etape is int ? etape : null,
        horsLigne:
            erreur.type == DioExceptionType.connectionError ||
            erreur.type == DioExceptionType.connectionTimeout,
      );
    }
  }
}

/// Une réponse en cours de saisie, avec sa marque vrai/faux.
class ReponseSaisie {
  const ReponseSaisie({
    required this.libelle,
    required this.correcte,
    this.paire,
  });

  final String libelle;
  final bool correcte;

  /// Le vis-à-vis, pour un quiz `MATCH` : [libelle] est le mot, [paire] est
  /// sa définition. Nulle pour les trois autres types.
  final String? paire;
}

/// Une réponse telle qu'on la reçoit : libellé et rang, **jamais** de marque.
class QuizReponse {
  const QuizReponse({required this.id, required this.libelle});

  final String id;
  final String libelle;

  factory QuizReponse.fromJson(Map<String, dynamic> json) => QuizReponse(
    id: json['id'] as String? ?? '',
    libelle: json['libelle'] as String? ?? '',
  );
}

/// Une étape à passer.
class QuizEtape {
  const QuizEtape({
    required this.id,
    required this.position,
    required this.secondes,
    required this.question,
    required this.reponses,
    this.imageUrl,
    this.droites = const [],
  });

  final String id;
  final int position;
  final int secondes;
  final String question;
  final List<QuizReponse> reponses;

  /// L'adresse de lecture, **signée par le serveur** et valable un quart
  /// d'heure. Nulle : l'écran montre un « ? » à sa place — une vignette qui
  /// dit qu'il n'y a pas d'image, pas un trou.
  ///
  /// C'est bien une adresse et non la clé de stockage : le serveur signe
  /// chaque étape à la lecture. Sans cela le champ arriverait rempli et
  /// l'image ne s'afficherait jamais — un dépôt réussi se lirait exactement
  /// comme un dépôt qu'on n'a pas fait.
  final String? imageUrl;

  /// La colonne de droite d'un quiz `MATCH` : des mots mélangés, et rien
  /// d'autre.
  ///
  /// Des libellés et non des identifiants, et c'est le serveur qui mélange.
  /// Les deux côtés d'un couple vivent sur **la même ligne** en base : rendre
  /// l'identifiant du vis-à-vis reviendrait à rendre l'appariement, quelle
  /// que soit la mise en page. L'écran renvoie donc des mots.
  final List<String> droites;

  factory QuizEtape.fromJson(Map<String, dynamic> json) => QuizEtape(
    id: json['id'] as String? ?? '',
    position: json['position'] as int? ?? 1,
    secondes: json['secondes'] as int? ?? 6,
    question: json['question'] as String? ?? '',
    imageUrl: json['imageUrl'] as String?,
    reponses: [
      for (final r in json['answers'] as List<dynamic>? ?? const [])
        QuizReponse.fromJson(r as Map<String, dynamic>),
    ],
    droites: [
      for (final d in json['droites'] as List<dynamic>? ?? const [])
        d as String,
    ],
  );
}

class QuizAPasser {
  const QuizAPasser({
    required this.id,
    required this.titre,
    required this.etapes,
    this.kind = 'QA',
    this.essai = false,
  });

  final String id;
  final String titre;
  final List<QuizEtape> etapes;

  /// Le type : `QA`, `TF`, `ORDER` ou `MATCH`.
  ///
  /// L'écran de passage en dépend entièrement — on ne coche pas une
  /// affirmation comme on remet des événements dans l'ordre. Un type inconnu
  /// vaut `QA` : c'est le défaut de la colonne, et se tromper vers une liste
  /// de réponses n'abîme rien.
  final String kind;

  /// Vrai quand c'est l'auteur qui essaie son propre quiz.
  final bool essai;

  factory QuizAPasser.fromJson(Map<String, dynamic> json) => QuizAPasser(
    id: json['id'] as String? ?? '',
    titre: json['title'] as String? ?? '',
    kind: json['kind'] as String? ?? 'QA',
    essai: json['essai'] as bool? ?? false,
    etapes: [
      for (final e in json['steps'] as List<dynamic>? ?? const [])
        QuizEtape.fromJson(e as Map<String, dynamic>),
    ],
  );
}

/// Ce que le serveur répond à une tentative.
class Correction {
  const Correction({
    required this.juste,
    required this.correctes,
    this.couples = const [],
  });

  final bool juste;

  /// Ce qu'il fallait répondre, pour le montrer **après** coup.
  ///
  /// Sa forme suit le type, et c'est le serveur qui la choisit : les
  /// identifiants des bonnes réponses pour `QA` et `TF`, la suite attendue
  /// pour `ORDER`. Pour `MATCH`, ce sont des couples, et ils arrivent dans
  /// [couples].
  final List<String> correctes;

  /// Les couples attendus, pour un quiz `MATCH` : `(mot, vis-à-vis)`.
  ///
  /// Des mots et non des identifiants, comme tout le reste de ce type : les
  /// deux côtés vivent sur la même ligne en base, donc un identifiant dirait
  /// l'appariement.
  final List<({String libelle, String paire})> couples;

  factory Correction.fromJson(Map<String, dynamic> json) {
    final brut = json['correctes'] as List<dynamic>? ?? const [];

    // `MATCH` rend des objets, les trois autres des chaînes. On lit la forme
    // plutôt que de la déduire du type, que cette réponse ne porte pas
    // toujours.
    final couples = [
      for (final c in brut)
        if (c is Map<String, dynamic>)
          (
            libelle: '${c['libelle'] ?? ''}',
            paire: '${c['paire'] ?? ''}',
          ),
    ];

    return Correction(
      juste: json['juste'] as bool? ?? false,
      correctes: [
        for (final id in brut)
          if (id is! Map) '$id',
      ],
      couples: couples,
    );
  }
}

class QuizDuCatalogue {
  const QuizDuCatalogue({
    required this.id,
    required this.titre,
    required this.etapes,
    required this.secondes,
    this.matiereId,
    this.justes,
  });

  final String id;
  final String titre;
  final int etapes;

  /// Les justes de l'élève s'il a déjà passé ce quiz (20/12) ; nul sinon.
  final int? justes;

  /// La somme des temps : c'est ce qui dit si on a trois minutes ou vingt.
  final int secondes;
  final String? matiereId;

  factory QuizDuCatalogue.fromJson(Map<String, dynamic> json) =>
      QuizDuCatalogue(
        id: json['id'] as String? ?? '',
        titre: json['title'] as String? ?? '',
        etapes: json['etapes'] as int? ?? 0,
        secondes: json['secondes'] as int? ?? 0,
        matiereId: json['subjectId'] as String?,
        justes: json['passe'] is Map<String, dynamic>
            ? ((json['passe'] as Map<String, dynamic>)['justes'] as num?)
                  ?.toInt()
            : null,
      );
}

class QuizDuProfesseur {
  const QuizDuProfesseur({
    required this.id,
    required this.titre,
    required this.statut,
    required this.etapes,
  });

  final String id;
  final String titre;

  /// `DRAFT`, `PUBLISHED` ou `HIDDEN`.
  final String statut;
  final int etapes;

  bool get estBrouillon => statut == 'DRAFT';

  factory QuizDuProfesseur.fromJson(Map<String, dynamic> json) =>
      QuizDuProfesseur(
        id: json['id'] as String? ?? '',
        titre: json['title'] as String? ?? '',
        statut: json['status'] as String? ?? 'DRAFT',
        etapes: json['etapes'] as int? ?? 0,
      );
}

class QuizApiException implements Exception {
  const QuizApiException(this.message, {this.etape, this.horsLigne = false});

  final String message;

  /// Le rang de l'étape fautive, quand le refus en vient d'une.
  final int? etape;
  final bool horsLigne;

  @override
  String toString() => message;
}

/// Les résultats d'un quiz, vus par son auteur.
class ResultatsDuQuiz {
  const ResultatsDuQuiz({
    required this.quizId,
    required this.titre,
    required this.etapes,
    required this.eleves,
  });

  final String quizId;
  final String titre;

  /// Le nombre d'étapes du quiz, pour lire « 4 justes sur 7 ».
  final int etapes;
  final List<EleveDuQuiz> eleves;

  factory ResultatsDuQuiz.fromJson(Map<String, dynamic> json) =>
      ResultatsDuQuiz(
        quizId: json['quizId'] as String? ?? '',
        titre: json['titre'] as String? ?? '',
        etapes: json['etapes'] as int? ?? 0,
        eleves: [
          for (final ligne in (json['eleves'] as List<dynamic>? ?? []))
            if (ligne is Map<String, dynamic>) EleveDuQuiz.fromJson(ligne),
        ],
      );
}

/// Un élève et ce qu’il a obtenu.
class EleveDuQuiz {
  const EleveDuQuiz({
    required this.userId,
    required this.nom,
    required this.repondues,
    required this.justes,
    required this.dernierPassage,
  });

  final String userId;

  /// Nul quand le profil ne porte pas de prénom : on affiche alors « Élève »
  /// plutôt qu’un identifiant, qui ne dit rien à personne.
  final String? nom;

  /// Les étapes auxquelles il a répondu. Les absentes n'ont pas de ligne.
  final int repondues;
  final int justes;
  final DateTime? dernierPassage;

  factory EleveDuQuiz.fromJson(Map<String, dynamic> json) => EleveDuQuiz(
    userId: json['userId'] as String? ?? '',
    nom: json['nom'] as String?,
    repondues: json['repondues'] as int? ?? 0,
    justes: json['justes'] as int? ?? 0,
    dernierPassage: DateTime.tryParse(
      json['dernierPassage'] as String? ?? '',
    ),
  );
}
