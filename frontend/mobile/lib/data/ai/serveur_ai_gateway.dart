import 'package:dio/dio.dart';

import '../../core/network/api_client.dart';
import '../../domain/entities/course_models.dart';
import 'ai_gateway.dart';

/// L'assistant, pour de vrai : les réponses viennent du serveur.
///
/// =========================================================================
/// Ce qui existait avant, et pourquoi c'était grave
/// =========================================================================
///
/// `aiGatewayProvider` construisait un **`DemoAiGateway`** — un assistant qui
/// tourne sur l'appareil, sans modèle. Sa réponse au chat était une phrase
/// écrite en dur :
///
/// > « Les réponses écrites arriveront avec la connexion au serveur. »
///
/// **Aucune implémentation n'appelait `/ai/chat`.** Le site parlait à Gemini
/// par le Worker depuis des semaines ; le téléphone, jamais. Et c'est le
/// téléphone que les familles guinéennes ont.
///
/// Le serveur était prêt : `/ai/chat`, `/ai/quota`, les trois usages, la
/// pièce jointe photo, le plafond de dépense, le journal des appels. Il
/// manquait ce fichier.
///
/// =========================================================================
/// Ce que cette classe fait, et ce qu'elle délègue
/// =========================================================================
///
/// **Le chat passe par le serveur.** C'est la moitié qui n'existait pas.
///
/// **La construction d'un cours reste locale**, déléguée au générateur
/// déterministe. Et ce n'est pas un renoncement : il **fonctionne**, il écrit
/// de vrais fichiers Word et Excel, et il marche **sans réseau** — ce qui est
/// une promesse du produit dans un pays où la connexion tombe.
///
/// ⚠ **Correction du 30/10 :** ce commentaire disait que les routes serveur
/// (`/ai/course/outline`, `/ai/course/build`) « n'existent pas ». **Elles
/// existent**, et avec elles `/ai/courses`, `/ai/courses/:id` et
/// `/ai/course/:id/improve` — tout l'atelier, depuis la migration `0052`.
///
/// La phrase était fausse, et pas inoffensive : quelqu'un la lisant aurait
/// reconstruit un contrat qui est déjà écrit. Elle a aussi trompé une épreuve,
/// qui comptait cette route comme appelée parce qu'un commentaire en parlait
/// (`routes-appelees.test.ts`, qui retire désormais la prose des clients).
///
/// Le choix, lui, ne change pas : **la construction reste locale ici**, et
/// pour ses propres raisons — elle marche **sans réseau** et produit de vrais
/// fichiers Word et Excel. C'est une promesse du produit dans un pays où la
/// connexion tombe, et un appel serveur la casserait.
///
/// C'est donc le **site** qui devrait s'en servir : il n'a pas la contrainte
/// hors ligne, et il parle déjà à Gemini par `/ai/chat`. Le trou est inscrit
/// sous le dossier « cours construits » dans `routes-appelees.test.ts`.
///
/// =========================================================================
/// Le fil de conversation, et pourquoi il compte
/// =========================================================================
///
/// Le serveur accepte un `conversationId` et garde l'historique. Sans lui,
/// **chaque message ouvrirait un fil neuf** et l'assistant n'aurait aucune
/// mémoire : « et pour la question 2 ? » répondrait à côté.
///
/// Ce serait une seconde version, plus subtile, du défaut qu'on corrige — un
/// assistant qui répond sans comprendre de quoi on parle. Le fil est donc
/// gardé ici, pour la durée de l'écran.
class ServeurAiGateway implements AiGateway {
  ServeurAiGateway({required Dio dio, required AiGateway secours})
    // ignore: prefer_initializing_formals
    : _dio = dio,
      // ignore: prefer_initializing_formals
      _secours = secours;

  final Dio _dio;

  /// Le générateur local, pour la construction de cours.
  ///
  /// Composition et non héritage : les deux moitiés n'ont rien en commun, et
  /// hériter laisserait croire que `chat` pourrait retomber sur la version
  /// locale — ce qui réintroduirait la phrase écrite en dur.
  final AiGateway _secours;

  /// Faux : les réponses viennent du serveur.
  @override
  bool get isDemo => false;

  /// Le fil courant. Posé par la première réponse, et gardé ensuite.
  String? _filId;

  @override
  Future<String> chat(String message) async {
    if (_dio.options.baseUrl.isEmpty) {
      // L'état hors ligne, demandé au §5 : un message clair, et **aucun
      // débit**. Rien n'est parti, donc rien n'est compté.
      throw const AiException(
        'L’assistant a besoin du serveur. Rien ne vous a été débité — '
        'réessayez quand la connexion revient.',
      );
    }

    try {
      final reponse = await _dio.post<Map<String, dynamic>>(
        '/ai/chat',
        data: {
          'message': message,
          // `GENERAL` : la discussion libre. Les deux autres usages —
          // `HOMEWORK` et `COURSE` — existent côté serveur avec leurs propres
          // consignes système, et l'écran ne les propose pas encore. Les
          // câbler demande un sélecteur d'usage, pas une route de plus.
          'feature': 'GENERAL',
          'conversationId': ?_filId,
        },
      );

      final corps = reponse.data ?? const {};
      // Le fil, gardé pour que la suite de la conversation ait un contexte.
      final fil = corps['conversationId'];
      if (fil is String && fil.isNotEmpty) _filId = fil;

      final texte = (corps['body'] ?? '').toString().trim();
      if (texte.isEmpty) {
        // Une réponse vide n'est pas une réponse. Le dire plutôt que
        // d'afficher une bulle blanche, qui se lit comme un plantage.
        throw const AiException(
          'L’assistant n’a rien répondu. Reformulez votre question.',
        );
      }
      return texte;
    } on DioException catch (erreur) {
      throw AiException(_raison(erreur));
    }
  }

  /// Ce qu'il reste de messages aujourd'hui, selon le serveur.
  ///
  /// Lu avant d'écrire, pour que l'écran puisse fermer le bouton et **dire
  /// pourquoi** — au lieu de laisser taper un message et rendre un refus.
  ///
  /// Les chiffres viennent du serveur et ne sont pas retapés ici : la limite
  /// est une règle de facturation, et une règle affichée qui ne vaut plus
  /// fait réessayer indéfiniment.
  Future<QuotaAssistant> quota() async {
    if (_dio.options.baseUrl.isEmpty) {
      return const QuotaAssistant(disponible: false, restants: 0, limite: 0);
    }
    try {
      final reponse = await _dio.get<Map<String, dynamic>>('/ai/quota');
      final corps = reponse.data ?? const {};
      return QuotaAssistant(
        disponible: corps['available'] == true,
        restants: (corps['remaining'] as num?)?.toInt() ?? 0,
        limite: (corps['limit'] as num?)?.toInt() ?? 0,
      );
    } on DioException {
      /*
       * Un quota illisible ne ferme **pas** l'assistant.
       *
       * C'est le sens de l'erreur qui décide : fermer sur un quota qu'on n'a
       * pas pu lire empêcherait de poser une question à quelqu'un qui en a le
       * droit. Laisser passer fait au pire partir un appel que le serveur
       * refusera lui-même — et c'est lui qui tient la règle, pas cet écran.
       */
      return const QuotaAssistant(disponible: true, restants: -1, limite: 0);
    }
  }

  // --- La construction de cours, locale -----------------------------------
  //
  // Déléguée telle quelle. Voir le commentaire de la classe : ce générateur
  // fonctionne, il écrit de vrais fichiers, et il marche sans réseau.

  @override
  Future<CourseOutline> outline(CourseBrief brief) => _secours.outline(brief);

  @override
  Future<SavedCourse> buildCourse(CourseBrief brief, CourseOutline plan) =>
      _secours.buildCourse(brief, plan);

  @override
  Future<SavedCourse> improveCourse(String courseId, String instruction) =>
      _secours.improveCourse(courseId, instruction);

  @override
  Future<List<SavedCourse>> courses() => _secours.courses();

  /// La raison d'un refus, telle que l'écran doit l'afficher.
  ///
  /// --- Pourquoi le message du serveur passe en premier ------------------
  ///
  /// Il est **précis**, et il est écrit pour être lu :
  ///
  ///   * « L'assistant est en pause jusqu'au mois prochain. Rien ne vous a
  ///     été débité. » — le plafond de dépense est atteint ;
  ///   * « Vous avez atteint N messages aujourd'hui. Le compteur repart
  ///     demain. » — la limite du jour ;
  ///   * « L'assistant n'est pas configuré sur ce serveur. » — pas de clé.
  ///
  /// Les remplacer par « Échec » ferait réessayer le même geste. Les trois
  /// disent quoi faire, et deux disent explicitement que rien n'a été débité
  /// — ce qui est la première question qu'on se pose.
  static String _raison(DioException erreur) {
    if (erreur.error is BackendUnavailable) {
      return 'L’assistant a besoin du serveur. Rien ne vous a été débité.';
    }

    final dit = erreur.response?.data;
    if (dit is Map && dit['error'] is String) return dit['error'] as String;

    return switch (erreur.type) {
      DioExceptionType.connectionTimeout || DioExceptionType.sendTimeout =>
        'La connexion a mis trop de temps. '
            'Rien ne vous a été débité.',
      // Le délai de **réception** est à part : la question est partie, donc
      // l'appel sera peut-être compté. On ne promet pas le contraire.
      DioExceptionType.receiveTimeout =>
        'L’assistant met trop de temps à répondre. Réessayez dans un moment.',
      DioExceptionType.connectionError => 'Serveur injoignable.',
      _ => 'L’assistant n’a pas répondu correctement.',
    };
  }
}

/// Ce qu'il reste de messages aujourd'hui.
class QuotaAssistant {
  const QuotaAssistant({
    required this.disponible,
    required this.restants,
    required this.limite,
  });

  /// Faux quand le plafond de dépense mensuel est atteint, ou qu'aucune clé
  /// n'est configurée sur le serveur.
  final bool disponible;

  /// Combien de messages il reste aujourd'hui. **`-1` veut dire « inconnu »**
  /// — le quota n'a pas pu être lu — et non « zéro ». Les confondre fermerait
  /// l'assistant à quelqu'un qui y a droit.
  final int restants;

  final int limite;

  /// Peut-on écrire maintenant ?
  bool get ouvert => disponible && restants != 0;
}
