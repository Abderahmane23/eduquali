import 'package:dio/dio.dart';

/// Les professeurs, lus sur le serveur.
///
/// --- Pourquoi ce module existe --------------------------------------------
///
/// La recherche lisait `jobRepository.searchTeachers()` — une requête SQL
/// locale avec son propre classement, sur une table garnie **uniquement par
/// le jeu de démonstration embarqué**. Une famille de Conakry voyait donc
/// trente professeurs inventés, pouvait ouvrir leur fiche, et ne pouvait
/// réserver personne. Le serveur en a quarante-quatre, réels.
///
/// --- Pourquoi un type à part, et non `TeacherProfile` --------------------
///
/// `TeacherProfile` porte vingt-quatre champs. Le serveur en envoie
/// vingt-et-un, et **neuf ne correspondent pas** — dont trois absents à
/// dessein : `phone`, `email` et les diplômes. Un résultat de recherche ne
/// doit pas transporter le numéro d'un professeur ni ses documents, et c'est
/// le serveur qui a raison de ne pas les envoyer.
///
/// Mapper la réponse dans `TeacherProfile` aurait rempli ces neuf champs de
/// valeurs vides, et chaque écran qui les lit aurait affiché du néant **sans
/// que rien ne le dise**. C'est la famille de pannes que ce dépôt produit le
/// plus souvent.
///
/// Alors on a compté ce que les écrans lisent vraiment d'un résultat de
/// recherche : `teacherId`, `fullName`, `displayHeadline`, `capabilities`,
/// `city`. **Cinq champs**, tous envoyés par le serveur. Le type ci-dessous
/// les porte, et rien d'autre — donc il ne peut mentir sur rien.
///
/// Un résultat de recherche n'est pas un profil complet. Le faire ressembler
/// à un profil complet était le vrai risque.
class ProfesseursApi {
  ProfesseursApi(this._dio);

  final Dio _dio;

  /// Y a-t-il une adresse à appeler ?
  bool get isConfigured => _dio.options.baseUrl.isNotEmpty;

  /// Les professeurs, filtrés par le serveur.
  ///
  /// Les filtres sont ceux que `GET /teachers` accepte. Ils s'appliquent
  /// **là-bas** et non ici : filtrer après avoir tout reçu ferait voyager
  /// quarante profils avec leurs certifications pour en afficher cinq, sur
  /// une connexion guinéenne.
  /// Les filtres que `GET /teachers` comprend, et eux seuls.
  ///
  /// --- Ce que le serveur n'accepte pas, et ce qu'on en fait -------------
  ///
  /// `TeacherSearchFilters` porte douze champs ; la route en lit **huit** :
  /// `subjectId`, `levelId`, `stage`, `mode`, `city`, `certifiedOnly`,
  /// `minExperience`, `minScore`.
  ///
  /// Quatre restent donc sans effet : `identityVerifiedOnly`,
  /// `diplomaVerifiedOnly`, `institutionType`, `contractType`. Ils sont
  /// **nommes ici en commentaire** plutot que passes dans l'espoir qu'ils
  /// servent : un parametre qu'un serveur ignore est une case a cocher qui
  /// ne fait rien, et l'usager coche, recoit la meme liste, et conclut que
  /// la recherche est cassee.
  ///
  /// L'ecran doit donc les masquer, ou le serveur les apprendre. La seconde
  /// est la bonne — ce sont des filtres utiles a une ecole qui recrute — et
  /// c'est une ligne de plus dans la route.
  Future<List<ProfesseurEnVitrine>> chercher({
    String? ville,
    String? matiereId,
    String? niveauId,
    String? palier,
    String? mode,
    bool? disponible,
    bool certifiesSeulement = false,
    int? experienceMinimale,
    int? scoreMinimal,
  }) async {
    if (!isConfigured) {
      throw const ProfesseursIndisponibles('Indisponible.');
    }

    try {
      final reponse = await _dio.get<List<dynamic>>(
        '/teachers',
        queryParameters: {
          'city': ?ville,
          'subjectId': ?matiereId,
          'levelId': ?niveauId,
          'stage': ?palier,
          'mode': ?mode,
          if (disponible == true) 'availability': 'AVAILABLE',
          if (certifiesSeulement) 'certifiedOnly': 'true',
          'minExperience': ?experienceMinimale?.toString(),
          'minScore': ?scoreMinimal?.toString(),
        },
      );
      return [
        for (final brut in reponse.data ?? const [])
          if (brut is Map<String, dynamic>) ProfesseurEnVitrine.fromJson(brut),
      ];
    } on DioException catch (erreur) {
      /*
       * On lève plutôt que de rendre une liste vide.
       *
       * C'est la leçon du catalogue, corrigée le 25/10 : `_get` y rendait
       * `null` pour tout, et l'écran affichait « aucun cours » à quelqu'un
       * dont le catalogue était plein. Une liste vide et une requête ratée
       * étaient indistinguables.
       *
       * Ici ce serait « aucun professeur disponible » à une famille qui
       * cherche quelqu'un pour son enfant — le pire moment pour se tromper.
       */
      throw ProfesseursIndisponibles(_dire(erreur));
    }
  }

  static String _dire(DioException erreur) => switch (erreur.type) {
    DioExceptionType.connectionTimeout ||
    DioExceptionType.receiveTimeout ||
    DioExceptionType.sendTimeout => 'La connexion a mis trop de temps.',
    DioExceptionType.connectionError => 'Serveur injoignable.',
    _ => 'Le serveur n’a pas répondu correctement.',
  };
}

/// La liste n'a pas pu être demandée — ce qui n'est pas « elle est vide ».
class ProfesseursIndisponibles implements Exception {
  const ProfesseursIndisponibles(this.message);

  final String message;

  @override
  String toString() => message;
}

/// Un professeur tel qu'une liste le montre.
///
/// Sept champs, et c'est volontairement court : voir l'en-tête de
/// [ProfesseursApi] pour la raison. Ce type ne porte **ni numéro de
/// téléphone, ni courriel, ni diplôme** — un résultat de recherche n'a pas à
/// les transporter, et le serveur ne les envoie pas.
class ProfesseurEnVitrine {
  const ProfesseurEnVitrine({
    required this.teacherId,
    required this.firstName,
    required this.lastName,
    required this.fullName,
    required this.headline,
    required this.matieres,
    required this.cycles,
    required this.score,
    required this.identiteVerifiee,
    required this.anneesDExperience,
    required this.verifications,
    required this.misEnAvant,
    this.certification,
    this.city,
    this.photoPath,
  });

  factory ProfesseurEnVitrine.fromJson(Map<String, dynamic> json) {
    // La réponse est `{ profile, match }` : deux objets, et le second porte
    // le classement que le serveur a calculé.
    final profil = (json['profile'] as Map<String, dynamic>?) ?? const {};
    final accord = (json['match'] as Map<String, dynamic>?) ?? const {};

    /*
     * Les cycles que ce professeur enseigne — « SUPERIEUR », « LYCEE »…
     *
     * Le serveur les envoie dans `levels[].cycle`, et c'est le filtre du
     * palier qui en a besoin : « pas de prof universitaire pour des élèves »
     * (note du 02/10).
     *
     * **Le compilateur a réclamé ce champ**, et c'est tout l'intérêt d'un
     * type à part : en remplissant un `TeacherProfile`, les niveaux
     * seraient arrivés vides et le filtre aurait laissé passer tout le
     * monde — sans erreur, sans trace, et avec un résultat qui a l'air
     * parfaitement normal.
     */
    final cycles = <String>{
      for (final brut in (profil['levels'] as List<dynamic>? ?? const []))
        if (brut is Map<String, dynamic> && brut['cycle'] is String)
          brut['cycle'] as String,
    };

    final matieres = [
      for (final brut in (profil['subjects'] as List<dynamic>? ?? const []))
        if (brut is Map<String, dynamic> && brut['name'] is String)
          brut['name'] as String,
    ];

    final titre = (profil['headline'] as String? ?? '').trim();

    return ProfesseurEnVitrine(
      teacherId: (profil['id'] ?? '').toString(),
      /*
       * Le prénom et le nom séparément, en plus de `fullName`.
       *
       * `ProfileAvatar` compose les initiales à partir des deux : « Aissatou
       * Bah » devient « AB ». Les redécouper depuis `fullName` marcherait
       * neuf fois sur dix et raterait « Mamadou Yansané Diakité », où le
       * second mot n'est pas le nom.
       *
       * Troisième champ réclamé par le compilateur après coup. Mon comptage
       * initial en avait trouvé cinq et il en fallait huit — la recherche
       * `.profile.X` ne voyait pas les écrans qui passent par une variable
       * locale. Un type à part a donc attrapé ce que le comptage avait
       * manqué, et c'est exactement ce qu'on lui demande.
       */
      firstName: (profil['firstName'] ?? '').toString().trim(),
      lastName: (profil['lastName'] ?? '').toString().trim(),
      fullName: (profil['fullName'] ?? '').toString().trim(),
      /*
       * Le titre, ou les matières à défaut.
       *
       * `TeacherProfile.displayHeadline` fait ce calcul côté local, et
       * l'écran l'appelait. Il est refait ici plutôt que laissé à l'écran :
       * deux endroits qui déduisent le même libellé finissent par en déduire
       * deux différents, et le plus visité est rarement celui qu'on corrige.
       */
      headline: titre.isNotEmpty
          ? titre
          : matieres.isEmpty
          ? 'Enseignant'
          : 'Enseignant en ${matieres.first}',
      matieres: matieres,
      cycles: cycles,
      /*
       * L'identité vérifiée, et elle seule parmi les cinq badges.
       *
       * Les écrans de liste n'affichent que celui-là — c'est le seul qui dit
       * quelque chose à une famille qui confie son enfant. Porter les quatre
       * autres serait porter quatre champs que personne ne lit, et chacun
       * finirait par être affiché quelque part sans qu'on sache pourquoi.
       */
      /*
       * La premiere certification, en un libelle — « Mathématiques — Terminale ».
       *
       * Les deux cartes qui l'affichent n'en veulent que ca : la premiere de
       * la liste, composee en « matière — niveau ». Porter les quatre
       * certifications avec leurs scores donnerait trois champs imbriques
       * dont personne ne lit deux.
       *
       * Le serveur les rend deja triees, meilleure d'abord — donc « la
       * premiere » est « la meilleure », et on ne retrie pas : un tri local
       * sur ce qu'on a recu n'est pas le classement du serveur.
       */
      certification: _premiereCertification(profil),
      anneesDExperience: (profil['yearsExperience'] as num?)?.round() ?? 0,
      /*
       * Le **nombre** de vérifications, et non lesquelles.
       *
       * La carte de recherche affiche « 3 vérifications » : elle compte, elle
       * ne nomme pas. Porter les cinq drapeaux donnerait cinq champs dont un
       * seul est lu ailleurs — l'identité — et chacun finirait par être
       * affiché quelque part sans qu'on sache pourquoi.
       */
      verifications: _compterLesBadges(profil),
      // `boosted` est un booléen côté serveur, pas une date. Le modèle local
      // portait `boostedUntil` et calculait `hasBoost` : le serveur a déjà
      // fait ce calcul, et refaire une comparaison de dates sur un téléphone
      // dont l'horloge peut être fausse ajouterait un désaccord.
      misEnAvant: profil['boosted'] == true,
      identiteVerifiee:
          ((profil['badges'] as Map<String, dynamic>?) ??
              const {})['identity'] ==
          true,
      city: (profil['city'] as String?)?.trim().isEmpty ?? true
          ? null
          : profil['city'] as String,
      // `photoUrl` côté serveur, `photoPath` côté client : le nom diffère
      // depuis le début, et le renommer d'un côté casserait l'autre. On le
      // traduit ici, à l'unique endroit qui lit la réponse.
      photoPath: (profil['photoUrl'] as String?)?.trim().isEmpty ?? true
          ? null
          : profil['photoUrl'] as String,
      // Le classement vient du serveur, et n'est pas recalculé : lui seul
      // voit tous les professeurs, et un classement partiel n'est pas un
      // classement.
      score: (accord['value'] as num?)?.round() ?? 0,
    );
  }

  final String teacherId;

  /// Le prénom et le nom séparément : `ProfileAvatar` en compose les
  /// initiales, et les redécouper depuis [fullName] raterait les noms
  /// composés.
  final String firstName;
  final String lastName;

  final String fullName;

  /// « Enseignant en Mathématiques » : le titre déclaré, ou les matières.
  final String headline;

  /// Les noms des matières, pour le sous-titre d'une carte.
  final List<String> matieres;

  /// Les cycles enseignés : « SUPERIEUR », « LYCEE », « COLLEGE »…
  ///
  /// Lus par le filtre du palier, qui écarte un professeur d'université des
  /// résultats d'une famille de collégien.
  final Set<String> cycles;

  /// Le score de compatibilité calculé par le serveur, de 0 à 100.
  final int score;

  /// L'identité a-t-elle été vérifiée ?
  ///
  /// Le seul badge que les listes affichent, et le seul qui dise quelque
  /// chose à une famille qui confie son enfant.
  final bool identiteVerifiee;

  /// Les années d'expérience déclarées.
  final int anneesDExperience;

  /// Combien de vérifications ce professeur a obtenues, de zéro à cinq.
  ///
  /// Un nombre et non la liste : la carte de recherche affiche
  /// « 3 vérifications » — elle compte, elle ne nomme pas.
  final int verifications;

  /// Sa fiche est-elle mise en avant ?
  ///
  /// Le serveur tranche. Le modèle local portait une date d'échéance et
  /// comparait à l'horloge du téléphone, qui peut être fausse — deux sources
  /// pour un fait, et la moins fiable gagnait.
  final bool misEnAvant;

  /// « Mathématiques — Terminale », ou nul si aucune certification.
  ///
  /// Un seul libellé et non la liste : les deux cartes qui l'affichent n'en
  /// montrent que la première, et le serveur les rend déjà triées.
  final String? certification;

  final String? city;
  final String? photoPath;

  /// « Mathématiques · Physique » : ce qu'une carte affiche sous le nom.
  String get resumeDesMatieres => matieres.join(' · ');
}

/// La premiere certification d un profil, en « matiere — niveau ».
///
/// Hors de la classe : c est une lecture de JSON, pas une propriete du
/// professeur. La garder dans `fromJson` aurait allonge un constructeur
/// deja long, et une fonction nommee dit ce qu elle fait.
String? _premiereCertification(Map<String, dynamic> profil) {
  for (final brut in (profil['certifications'] as List<dynamic>? ?? const [])) {
    if (brut is! Map<String, dynamic>) continue;
    final matiere = (brut['subject'] as Map<String, dynamic>?)?['name'];
    final niveau = (brut['level'] as Map<String, dynamic>?)?['name'];
    if (matiere is String && niveau is String) return '$matiere — $niveau';
  }
  return null;
}

/// Combien de vérifications un profil a obtenues.
///
/// Le serveur rend `badges: { identity, diploma, competency, experience,
/// profile }` — cinq drapeaux. On en compte les vrais.
int _compterLesBadges(Map<String, dynamic> profil) {
  final badges = (profil['badges'] as Map<String, dynamic>?) ?? const {};
  return badges.values.where((v) => v == true).length;
}
