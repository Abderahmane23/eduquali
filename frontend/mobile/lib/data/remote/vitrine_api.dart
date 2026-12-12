import 'package:dio/dio.dart';

/// Ce qu'une école et un professeur voient de leur vitrine.
///
/// --- Pourquoi ce module existe --------------------------------------------
///
/// Le bandeau d'une école portait « postes pourvus », « en attente » et
/// « GNF par mois ». Retirés le 25/10 : un directeur sait ce que ses contrats
/// lui coûtent, il les a signés. Ce qu'il ne sait pas, c'est **si on le
/// voit**.
///
/// Et le même manque côté professeur : il voyait les vues de ses cours
/// (`video_courses.view_count`, migration 0042) mais pas les consultations de
/// sa fiche, qui sont pourtant ce qui précède une réservation.
///
/// --- Pourquoi le serveur, et pas la base locale --------------------------
///
/// Ces chiffres comptent des gens, et une base locale ne voit qu'un appareil.
/// Le compteur « Affichages » d'une école a d'ailleurs vécu ce défaut : il
/// était lu en local, où il restait à zéro pour toujours — et **un chiffre
/// qui ne bouge pas dit que personne ne regarde**, ce qui est exactement le
/// message qu'une école qui paie ne doit pas recevoir à tort.
///
/// Même raison pour la somme des vues de cours : le téléphone ne connaît que
/// les cours qu'il a en cache, donc un total calculé dessus serait plus bas
/// que la réalité — faux **au détriment du professeur**, qui est payé à la
/// vue. Le serveur somme.
class VitrineApi {
  VitrineApi(this._dio);

  final Dio _dio;

  /// Y a-t-il une adresse à appeler ?
  ///
  /// On interroge le client qu'on tient, et non une constante de compilation :
  /// c'est le défaut corrigé le 25/10 sur cinq autres modules, qui les rendait
  /// inéprouvables.
  bool get isConfigured => _dio.options.baseUrl.isNotEmpty;

  /// Les cinq chiffres d'un établissement.
  Future<ChiffresEcole> ecole() async {
    final corps = await _get('/institutions/stats');
    return ChiffresEcole.fromJson(corps);
  }

  /// Les deux chiffres d'un professeur.
  Future<ChiffresProfesseur> professeur() async {
    final corps = await _get('/teachers/stats');
    return ChiffresProfesseur.fromJson(corps);
  }

  /// Compte une visite de la fiche d'un établissement.
  ///
  /// Rend `true` quand elle a été comptée. `false` n'est pas une erreur : la
  /// personne l'avait déjà ouverte aujourd'hui — une par personne et par
  /// jour, décidé le 25/10.
  Future<bool> vueDEcole(String id) =>
      _compter('/institutions/${Uri.encodeComponent(id)}/profile-view');

  /// Compte une visite de la fiche d'un professeur.
  Future<bool> vueDeProfesseur(String id) =>
      _compter('/teachers/${Uri.encodeComponent(id)}/profile-view');

  /// Compte un clic sur une mise en avant.
  ///
  /// Un clic est l'**ouverture de la fiche** depuis l'affiche, pas son
  /// affichage — que `POST /promotions/:id/view` compte déjà. Les confondre
  /// donnerait un taux de clic de 100 %, qui ne dirait rien.
  Future<bool> clicDePromotion(String id) =>
      _compter('/promotions/${Uri.encodeComponent(id)}/click');

  /// Un comptage ne doit jamais faire échouer le geste qu'il accompagne.
  ///
  /// Ouvrir une fiche et compter la visite sont deux choses : si la seconde
  /// échoue, la première doit aboutir quand même. On avale donc l'erreur ici,
  /// et c'est le seul endroit de ce module où c'est juste — une lecture qui
  /// échoue doit se voir, un comptage non.
  Future<bool> _compter(String chemin) async {
    if (!isConfigured) return false;
    try {
      final reponse = await _dio.post<Map<String, dynamic>>(chemin);
      return reponse.data?['counted'] == true;
    } catch (_) {
      return false;
    }
  }

  Future<Map<String, dynamic>> _get(String chemin) async {
    if (!isConfigured) {
      throw const ChiffresIndisponibles('Indisponible.');
    }
    try {
      final reponse = await _dio.get<Map<String, dynamic>>(chemin);
      return reponse.data ?? const {};
    } on DioException catch (erreur) {
      /*
       * On lève plutôt que de rendre des zéros.
       *
       * C'est la leçon du catalogue, corrigé le même jour : `_get` y rendait
       * `null` pour tout, et l'écran affichait « aucun cours » à quelqu'un
       * dont le catalogue était plein. Une étagère vide et une requête ratée
       * étaient indistinguables.
       *
       * Ici ce serait pire : des zéros à la place de chiffres illisibles
       * diraient à une école qui paie que personne ne la regarde. Un écran
       * qui dit « indisponible » est désagréable ; un écran qui dit « zéro »
       * à tort fait résilier.
       */
      throw ChiffresIndisponibles(_dire(erreur));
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

/// Les chiffres n'ont pas pu être lus — ce qui n'est pas « ils valent zéro ».
class ChiffresIndisponibles implements Exception {
  const ChiffresIndisponibles(this.message);

  final String message;

  @override
  String toString() => message;
}

/// Ce qu'une école voit de sa vitrine.
class ChiffresEcole {
  const ChiffresEcole({
    required this.vuesDuProfil,
    required this.vuesDesMisesEnAvant,
    required this.clicsSurLesMisesEnAvant,
    required this.nouveauxProfesseurs,
    required this.nouveauxEleves,
    required this.fenetreEnJours,
  });

  factory ChiffresEcole.fromJson(Map<String, dynamic> json) => ChiffresEcole(
    vuesDuProfil: _entier(json['profileViews']),
    vuesDesMisesEnAvant: _entier(json['promotionViews']),
    clicsSurLesMisesEnAvant: _entier(json['promotionClicks']),
    nouveauxProfesseurs: _entier(json['newTeachers']),
    nouveauxEleves: _entier(json['newStudents']),
    // 30 par défaut, mais c'est le serveur qui tranche : l'écran écrit
    // « sur N jours » à partir de ce chiffre plutôt que de le retaper, donc
    // la légende suit le jour où la fenêtre change. Une légende qui mentirait
    // sur un chiffre le rendrait inutilisable.
    fenetreEnJours: _entier(json['windowDays'], defaut: 30),
  );

  final int vuesDuProfil;
  final int vuesDesMisesEnAvant;
  final int clicsSurLesMisesEnAvant;
  final int nouveauxProfesseurs;
  final int nouveauxEleves;
  final int fenetreEnJours;
}

/// Ce qu'un professeur voit de sa vitrine.
class ChiffresProfesseur {
  const ChiffresProfesseur({
    required this.vuesDuProfil,
    required this.vuesDesCours,
  });

  factory ChiffresProfesseur.fromJson(Map<String, dynamic> json) =>
      ChiffresProfesseur(
        vuesDuProfil: _entier(json['profileViews']),
        vuesDesCours: _entier(json['courseViews']),
      );

  final int vuesDuProfil;
  final int vuesDesCours;
}

/// Un entier, quelle que soit la forme reçue.
///
/// `num` et non `int` : un total passé par JSON peut arriver en `double`
/// — `12.0` — et un `as int` lèverait sur un chiffre parfaitement valable.
int _entier(Object? brut, {int defaut = 0}) =>
    brut is num ? brut.round() : defaut;
