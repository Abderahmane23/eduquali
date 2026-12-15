import 'dart:io';

import 'package:dio/dio.dart';

import '../../domain/usecases/envoi_reprenable.dart';

/// Publier un cours vidéo **sur le serveur**, et y déposer ses vidéos.
///
/// =========================================================================
/// Le défaut que ce module ferme
/// =========================================================================
///
/// `videoCoursesRepository.create()` écrit **uniquement dans la base locale**,
/// avec les chemins des fichiers sur l'appareil. Aucun appel réseau.
///
/// Conséquence, et elle est totale : **un cours publié depuis le téléphone
/// n'existe que sur ce téléphone.** Personne ne le voit, personne ne peut
/// l'acheter — et son auteur lui-même ne le retrouve pas, parce que son
/// catalogue lit le serveur.
///
/// Le site, lui, avait les trois appels depuis le début.
///
/// Mesuré en base avant ce module : **25 éléments de cours, aucun avec un
/// fichier. Trois cours publiés, aucune bande-annonce prête.** Les 25 venaient
/// du site ; le téléphone n'avait jamais rien envoyé.
///
/// Et c'est l'APK qui circule par Bluetooth, pas le site : les gens qui ont le
/// produit ne pouvaient pas le remplir.
///
/// =========================================================================
/// Les trois étapes, et pourquoi trois
/// =========================================================================
///
///   1. `POST /courses` — le cours et ses chapitres. Le serveur rend les
///      identifiants de chapitre, qu'on ne peut pas deviner ;
///   2. `POST /courses/items` — une adresse de dépôt pour un chapitre, valable
///      trente minutes. Le fichier part **directement** vers le stockage, sans
///      traverser le Worker : une heure de vidéo ne passe pas dans une requête
///      de Worker, et le faire coûterait la bande passante deux fois ;
///   3. `POST /courses/items/:id/uploaded` — « c'est arrivé ». C'est cette
///      confirmation qui lance le découpage de la bande-annonce côté serveur.
///
/// L'étape 3 est celle qu'on oublie, et son absence est silencieuse : le
/// fichier est dans le stockage, l'élément reste `PENDING_UPLOAD`, et le cours
/// se vend sans que rien ne soit lisible.
class CoursVideoApi {
  CoursVideoApi(this._dio, {Dio? versLeStockage})
    : _direct = versLeStockage ?? Dio();

  final Dio _dio;

  /// Le client qui parle au stockage, sans nos intercepteurs.
  ///
  /// --- Pourquoi un second client, et pourquoi il est injectable -------
  ///
  /// **Sans nos intercepteurs**, parce que l’adresse de dépôt est signée :
  /// elle porte déjà son autorisation dans ses paramètres. Y ajouter notre
  /// en-tête `Authorization` fait refuser la requête par le stockage, qui
  /// calcule sa signature **sur les en-têtes** — c’est l’erreur que tout le
  /// monde fait une fois, et elle rend un 403 qui ressemble à un problème
  /// de droits.
  ///
  /// **Injectable**, parce qu’il était créé dans la méthode : l’envoi des
  /// parties ne pouvait alors être éprouvé par aucun test, et c’est
  /// précisément là que se joue la reprise. Un `Dio()` neuf par défaut :
  /// la production ne change pas.
  final Dio _direct;

  bool get isConfigured => _dio.options.baseUrl.isNotEmpty;

  /// Les formats que le serveur accepte, et le poids maximal.
  ///
  /// Recopiés de `elementSchema` côté serveur — et c'est une duplication
  /// assumée, pour une raison : refuser **ici** permet de le dire avant que
  /// la personne attende la fin d'un envoi de 600 Mo pour s'entendre refuser.
  /// Le serveur refuse quand même ; c'est lui qui décide.
  static const formats = {'video/mp4', 'video/quicktime', 'video/webm'};

  /// Six cents mégaoctets : une heure de cours filmée au téléphone.
  static const poidsMax = 600 * 1024 * 1024;

  /// Crée le cours et ses chapitres, et rend les identifiants rendus.
  Future<CoursCree> creer({
    required String titre,
    required String matiereId,
    required List<String> niveauIds,
    required int prix,
    String? description,
    required List<({String titre, String? description})> chapitres,
  }) async {
    _exigeUnServeur();
    try {
      final reponse = await _dio.post<Map<String, dynamic>>(
        '/courses',
        data: {
          'title': titre.trim(),
          'description': ?description?.trim(),
          'subjectId': matiereId,
          'levelIds': niveauIds,
          'price': prix,
          'chapters': [
            for (final c in chapitres)
              {'title': c.titre.trim(), 'description': ?c.description?.trim()},
          ],
        },
      );
      return CoursCree.fromJson(reponse.data ?? const {});
    } on DioException catch (erreur) {
      throw DepotImpossible(_raison(erreur));
    }
  }

  /// Dépose une vidéo dans un chapitre, et confirme l'arrivée.
  ///
  /// [avancement] est appelé avec une fraction entre 0 et 1. Sans lui, un
  /// envoi de 400 Mo sur une connexion guinéenne ressemble à un écran figé, et
  /// la personne quitte l'application au bout de deux minutes.
  Future<String> deposerUneVideo({
    required String chapitreId,
    required String titre,
    required File fichier,
    void Function(double)? avancement,
  }) async {
    _exigeUnServeur();

    final taille = await fichier.length();
    if (taille <= 0) {
      throw const DepotImpossible('Ce fichier est vide.');
    }
    if (taille > poidsMax) {
      // Dit **avant** l'envoi. Le serveur refuserait aussi, mais après que la
      // personne a attendu.
      final mo = (taille / (1024 * 1024)).round();
      throw DepotImpossible(
        'Cette vidéo pèse $mo Mo, et la limite est de 600 Mo. '
        'Découpez-la en deux chapitres.',
      );
    }

    final type = _typeDe(fichier.path);
    if (type == null) {
      throw const DepotImpossible(
        'Format non accepté. Les vidéos doivent être en MP4, MOV ou WebM.',
      );
    }

    // --- 1. L'adresse de dépôt ---------------------------------------------
    final String elementId;
    final String adresse;
    try {
      final reponse = await _dio.post<Map<String, dynamic>>(
        '/courses/items',
        data: {
          'chapterId': chapitreId,
          'title': titre.trim(),
          'sizeBytes': taille,
          'contentType': type,
        },
      );
      final corps = reponse.data ?? const {};
      elementId = (corps['id'] ?? '').toString();
      adresse = (corps['uploadUrl'] ?? '').toString();
      if (elementId.isEmpty || adresse.isEmpty) {
        throw const DepotImpossible(
          'Le serveur n’a pas donné d’adresse de dépôt.',
        );
      }
    } on DioException catch (erreur) {
      throw DepotImpossible(_raison(erreur));
    }

    // --- 2. Les octets, en parties, directement au stockage ---------------
    //
    // A2 : « reprise apres coupure ». Le fichier partait d'un bloc : une
    // coupure a 90 % perdait les 90 %, et sur une ligne guineenne un fichier
    // de 300 Mo ne passe pas souvent d'un bloc.
    try {
      final envoi = await _dio.post<Map<String, dynamic>>(
        '/courses/items/$elementId/envoi',
        data: {'bytes': taille},
      );
      final corps = envoi.data ?? const {};
      final parties = (corps['parts'] as num?)?.toInt() ?? 1;

      /*
       * Les parties deja confirmees, rendues par le serveur.
       *
       * C'est toute la reprise, et elle ne coute rien au client : il ne garde
       * aucun etat. Le serveur sait, parce que c'est lui qui a note chaque
       * etiquette — gardees ici, une reinstallation les perdrait et les
       * parties deja payees deviendraient inassemblables.
       */
      final dejaFaites = {
        for (final n in (corps['done'] as List<dynamic>? ?? const []))
          (n as num).toInt(),
      };


      for (var numero = 1; numero <= parties; numero++) {
        if (dejaFaites.contains(numero)) continue;

        final bornes = bornesDeLaPartie(numero, taille);
        final adressePartie = await _dio.get<Map<String, dynamic>>(
          '/courses/items/$elementId/envoi/parties/$numero',
        );
        final url = (adressePartie.data?['url'] ?? '').toString();
        if (url.isEmpty) {
          throw const DepotImpossible(
            'Le serveur n’a pas donné d’adresse pour cette partie.',
          );
        }

        final reponse = await _direct.put<void>(
          url,
          // `openRead(debut, fin)` : seuls les octets de cette partie sont
          // lus du disque. Charger le fichier entier en memoire pour en
          // envoyer 5 Mio ferait tomber l'application sur un fichier de
          // 300 Mo.
          data: fichier.openRead(bornes.debut, bornes.fin),
          options: Options(
            headers: {
              Headers.contentTypeHeader: type,
              Headers.contentLengthHeader: bornes.fin - bornes.debut,
            },
            sendTimeout: const Duration(minutes: 10),
            receiveTimeout: const Duration(minutes: 2),
          ),
        );

        /*
         * L'etiquette, guillemets compris.
         *
         * R2 la rend dans l'en-tete `ETag` et la veut telle quelle au
         * recollage. Les retirer — reflexe naturel en lisant un en-tete —
         * fait echouer sur `InvalidPart`, apres que tout est envoye.
         */
        final etag = reponse.headers.value('etag');
        if (etag == null || etag.isEmpty) {
          throw const DepotImpossible(
            'Le stockage n’a pas confirmé cette partie. Réessayez : les '
            'parties déjà envoyées sont gardées.',
          );
        }

        await _dio.put<Map<String, dynamic>>(
          '/courses/items/$elementId/envoi/parties/$numero',
          data: {'etag': etag},
        );

        dejaFaites.add(numero);
        // L'avancement se compte en parties confirmees, et non en octets
        // partis : une partie en vol peut encore echouer, et une barre qui
        // recule est pire qu'une barre qui attend.
        avancement?.call(dejaFaites.length / parties);
      }

      // Le recollage, et l'ingestion avec : entre les deux, le fichier existe
      // chez l'hebergeur et n'est annonce a personne.
      await _dio.post<Map<String, dynamic>>(
        '/courses/items/$elementId/envoi/fermer',
      );
      return elementId;
    } on DepotImpossible {
      rethrow;
    } on DioException catch (erreur) {
      /*
       * Ce qui est deja envoye reste envoye, et c'est la difference avec
       * l'ancien depot. Le message le dit : sans cela, on recommence tout
       * par prudence — et on perd vingt minutes de ligne pour rien.
       */
      throw DepotImpossible(
        'L’envoi s’est interrompu. ${_raison(erreur)} '
        'Réessayez : les parties déjà envoyées sont gardées.',
      );
    }

    // --- 3. L'ancienne confirmation a disparu -----------------------------
    //
    // Elle appelait `POST /courses/items/:id/uploaded`, qui faisait ingerer
    // la video par Stream. `.../envoi/fermer` le fait maintenant, dans la
    // meme requete que le recollage — parce qu'entre les deux le fichier
    // existe chez l'hebergeur et n'est annonce a personne.
    //
    // La route `uploaded` reste : elle rejoue l'ingestion quand elle a
    // echoue apres un recollage reussi, et c'est le seul cas ou le fichier
    // est complet mais la video absente.
  }

  /// Met le cours en vente.
  ///
  /// Séparé de la création, parce que l'ordre compte : un cours publié avant
  /// que ses vidéos soient déposées serait **en vente et vide**. Le serveur le
  /// crée en `DRAFT`, et cet appel est le dernier geste.
  /// Dépose les sous-titres d'une vidéo. Rend le nombre de sous-titres lus.
  ///
  /// Un nombre et non un « c'est fait » : « déposé » ne se vérifie pas, alors
  /// que « 148 sous-titres » se compare à ce que le professeur attendait.
  Future<int> deposerSousTitres(String itemId, String vtt) async {
    _exigeUnServeur();
    try {
      final reponse = await _dio.put<Map<String, dynamic>>(
        '/videos/$itemId/sous-titres',
        data: vtt,
        options: Options(contentType: 'text/vtt; charset=utf-8'),
      );
      final compte = reponse.data?['sousTitres'];
      return compte is int ? compte : 0;
    } on DioException catch (erreur) {
      throw DepotImpossible(_raison(erreur));
    }
  }

  /// Retire les sous-titres d'une vidéo.
  ///
  /// La porte de sortie du mauvais fichier. Sans elle, un `.vtt` décalé d'une
  /// minute resterait sur le cours jusqu'à ce qu'on en redépose un — et on ne
  /// redépose pas ce qu'on n'a pas.
  Future<void> retirerSousTitres(String itemId) async {
    _exigeUnServeur();
    try {
      await _dio.delete<Map<String, dynamic>>('/videos/$itemId/sous-titres');
    } on DioException catch (erreur) {
      throw DepotImpossible(_raison(erreur));
    }
  }

  Future<void> publier(String coursId) async {
    _exigeUnServeur();
    try {
      await _dio.patch<Map<String, dynamic>>(
        '/courses/$coursId',
        data: {'status': 'PUBLISHED'},
      );
    } on DioException catch (erreur) {
      throw DepotImpossible(_raison(erreur));
    }
  }

  /// Retirer un cours de la vente.
  ///
  /// `HIDDEN` et non une suppression : un cours deja achete ne s'efface
  /// pas — les familles qui ont paye doivent garder ce qu’elles regardent.
  /// Le retrait le sort du catalogue et le laisse entier.
  Future<void> retirer(String coursId) async {
    _exigeUnServeur();
    try {
      await _dio.patch<Map<String, dynamic>>(
        '/courses/$coursId',
        data: {'status': 'HIDDEN'},
      );
    } on DioException catch (erreur) {
      throw DepotImpossible(_raison(erreur));
    }
  }

  /// Mes cours video, brouillons compris.
  ///
  /// C'est le chemin de retour qui manquait : le depot se fait en un seul
  /// passage, et sans cette liste un cours depose ne se revoyait jamais.
  Future<List<MonCoursVideo>> miens() async {
    _exigeUnServeur();
    try {
      final reponse = await _dio.get<Map<String, dynamic>>(
        '/courses/mine',
      );
      final brut = reponse.data?['courses'];
      return [
        for (final ligne in (brut as List<dynamic>? ?? []))
          if (ligne is Map<String, dynamic>) MonCoursVideo.fromJson(ligne),
      ];
    } on DioException catch (erreur) {
      throw DepotImpossible(_raison(erreur));
    }
  }

  /// Le detail d'un de mes cours : ses chapitres, et l'etat de chaque
  /// video.
  ///
  /// === Pourquoi cet etat compte ======================================
  ///
  /// Une video deposee passe par `PENDING_UPLOAD`, `TRANSFERRING`, puis
  /// `READY` — et c'est `READY` qui autorise la mise en vente. Tant que la
  /// video est en preparation, le serveur refuse de publier, et l'ecran
  /// doit le dire plutot que de proposer un bouton qui echoue.
  ///
  /// Le serveur demande son etat a Cloudflare a chaque lecture de cette
  /// route (corrige le 15/11) : avant cela, rien n’ecrivait jamais `READY`
  /// et une video restait « en preparation » pour toujours.
  Future<ContenuDeMonCours> contenu(String coursId) async {
    _exigeUnServeur();
    try {
      final reponse = await _dio.get<Map<String, dynamic>>(
        '/courses/$coursId/content',
      );
      final corps = reponse.data;
      if (corps == null) {
        throw const DepotImpossible('Le serveur a repondu sans contenu.');
      }
      return ContenuDeMonCours.fromJson(corps);
    } on DioException catch (erreur) {
      throw DepotImpossible(_raison(erreur));
    }
  }

  /// Aime, ou n'aime plus, un cours. Rend l'état d'après et le compte.
  ///
  /// =========================================================================
  /// Pourquoi cette méthode manquait, et ce que ça donnait
  /// =========================================================================
  ///
  /// `POST /courses/:id/like` existe côté serveur, avec sa table
  /// `course_likes`, sa tolérance au double appui et le compteur
  /// `video_courses.like_count` tenu par un déclencheur. **Aucun des deux
  /// clients ne l'appelait.** Le chemin était bâti d'un bout à l'autre et
  /// personne n'y entrait.
  ///
  /// La bascule est faite par le serveur, pas ici : lui seul sait si la ligne
  /// existe déjà. Un client qui déciderait « j'aime donc j'insère » poserait
  /// un doublon au second appareil de la même personne.
  Future<({bool aime, int jaime})> aimer(String coursId) async {
    if (!isConfigured) {
      throw const DepotImpossible(
        'Aimer un cours demande le serveur : c’est là que le compte se tient.',
      );
    }
    try {
      final reponse = await _dio.post<Map<String, dynamic>>(
        '/courses/$coursId/like',
      );
      final corps = reponse.data ?? const {};
      return (
        aime: corps['aime'] == true,
        // Le compte est relu en base par le serveur. S'il manque, on rend 0
        // plutôt que de deviner : un nombre inventé vaut moins que pas de
        // nombre, et l'écran sait ne rien afficher.
        jaime: corps['jaime'] is num ? (corps['jaime'] as num).toInt() : 0,
      );
    } on DioException catch (erreur) {
      throw DepotImpossible(_raison(erreur));
    }
  }

  /// Les cours que ce compte a aimés, d'après le serveur.
  ///
  /// Sert à remplir le cache local au démarrage : un cœur posé depuis un
  /// autre téléphone ne s'allumait pas ici, faute de le demander.
  ///
  /// --- `null` et non un ensemble vide quand ça échoue -------------------
  ///
  /// La distinction porte tout le sens de cette méthode. L'appelant s'en sert
  /// pour **remplacer** le cache local : un ensemble vide veut dire « ce
  /// compte n'aime aucun cours », et il efface donc tout.
  ///
  /// Rendre un ensemble vide en cas de panne reviendrait à effacer tous les
  /// cœurs de quelqu'un dès qu'il ouvre l'application sans réseau — et c'est
  /// la forme exacte du défaut que ce dépôt rencontre le plus souvent : une
  /// panne qui ressemble à un état normal.
  ///
  /// `null` dit « je ne sais pas », et le cache ne bouge pas.
  Future<Set<String>?> mesCoeurs() async {
    if (!isConfigured) return null;
    try {
      final reponse = await _dio.get<Map<String, dynamic>>('/courses/likes');
      final liste = reponse.data?['courseIds'];
      // Une réponse illisible n'est pas une absence de cœurs : `null` aussi.
      if (liste is! List) return null;
      return {
        for (final x in liste)
          if (x is String && x.isNotEmpty) x,
      };
    } on DioException {
      return null;
    }
  }

  void _exigeUnServeur() {
    if (!isConfigured) {
      throw const DepotImpossible(
        'Publier un cours a besoin du serveur : c’est là que vos élèves le '
        'verront.',
      );
    }
  }

  /// Le type d'une vidéo, d'après son extension.
  ///
  /// D'après l'extension et non le contenu : lire les premiers octets d'un
  /// fichier pour deviner son format est plus juste, mais le serveur n'accepte
  /// que trois types et le sélecteur de fichiers ne propose que des vidéos.
  /// L'extension suffit, et une erreur ici est refusée par le serveur.
  static String? _typeDe(String chemin) {
    final bas = chemin.toLowerCase();
    if (bas.endsWith('.mp4') || bas.endsWith('.m4v')) return 'video/mp4';
    if (bas.endsWith('.mov')) return 'video/quicktime';
    if (bas.endsWith('.webm')) return 'video/webm';
    return null;
  }

  static String _raison(DioException erreur) {
    // Le refus du serveur mot pour mot : « Chapitre introuvable », « Le depot
    // video n'est pas configure », « Matiere inconnue ». Chacun dit quoi
    // faire ; « Échec » ferait réessayer le même geste.
    final dit = erreur.response?.data;
    if (dit is Map && dit['error'] is String) return dit['error'] as String;

    return switch (erreur.type) {
      DioExceptionType.sendTimeout =>
        'L’envoi a mis trop de temps. Essayez sur une meilleure connexion.',
      DioExceptionType.connectionTimeout ||
      DioExceptionType.receiveTimeout => 'La connexion a mis trop de temps.',
      DioExceptionType.connectionError => 'Serveur injoignable.',
      _ => 'Le serveur n’a pas répondu correctement.',
    };
  }
}

/// Le dépôt n'a pas abouti — avec une phrase à montrer telle quelle.
class DepotImpossible implements Exception {
  const DepotImpossible(this.message);

  final String message;

  @override
  String toString() => message;
}

/// Un cours créé sur le serveur, et les identifiants de ses chapitres.
class CoursCree {
  const CoursCree({
    required this.id,
    required this.statut,
    required this.chapitres,
  });

  factory CoursCree.fromJson(Map<String, dynamic> json) => CoursCree(
    id: (json['id'] ?? '').toString(),
    statut: (json['status'] ?? 'DRAFT').toString(),
    chapitres: [
      for (final brut in (json['chapters'] as List<dynamic>? ?? const []))
        if (brut is Map<String, dynamic>)
          (
            id: (brut['id'] ?? '').toString(),
            titre: (brut['title'] ?? '').toString(),
          ),
    ],
  );

  final String id;
  final String statut;

  /// Les chapitres, **dans l'ordre envoyé**. C'est ce qui permet d'associer
  /// chaque vidéo choisie au chapitre où elle doit aller : les identifiants
  /// viennent du serveur et ne peuvent pas être devinés.
  final List<({String id, String titre})> chapitres;
}

/// Un de mes cours video, tel que la liste le rend.
class MonCoursVideo {
  const MonCoursVideo({
    required this.id,
    required this.titre,
    required this.statut,
    required this.prix,
    required this.chapitres,
    required this.elements,
    required this.achats,
  });

  final String id;
  final String titre;

  /// `DRAFT`, `PUBLISHED` ou `HIDDEN`.
  final String statut;
  final int prix;
  final int chapitres;
  final int elements;
  final int achats;

  bool get estBrouillon => statut == 'DRAFT';
  bool get enVente => statut == 'PUBLISHED';

  factory MonCoursVideo.fromJson(Map<String, dynamic> json) =>
      MonCoursVideo(
        id: json['id'] as String? ?? '',
        titre: json['title'] as String? ?? '',
        statut: json['status'] as String? ?? 'DRAFT',
        prix: json['price'] as int? ?? 0,
        chapitres: json['chapters'] as int? ?? 0,
        elements: json['items'] as int? ?? 0,
        achats: json['purchaseCount'] as int? ?? 0,
      );
}

/// Le contenu d'un de mes cours : ses chapitres et leurs videos.
class ContenuDeMonCours {
  const ContenuDeMonCours({
    required this.id,
    required this.titre,
    required this.statut,
    required this.chapitres,
  });

  final String id;
  final String titre;
  final String statut;
  final List<ChapitreDeMonCours> chapitres;

  /// Les videos pretes, toutes chapitres confondus. Au moins une, et la
  /// mise en vente devient possible.
  int get pretes => chapitres.fold(
    0,
    (total, c) => total + c.elements.where((e) => e.statut == 'READY').length,
  );

  /// Celles qui sont encore chez l’hebergeur.
  int get enPreparation => chapitres.fold(
    0,
    (total, c) =>
        total + c.elements.where((e) => e.statut == 'TRANSFERRING').length,
  );

  factory ContenuDeMonCours.fromJson(Map<String, dynamic> json) =>
      ContenuDeMonCours(
        id: json['id'] as String? ?? '',
        titre: json['title'] as String? ?? '',
        statut: json['status'] as String? ?? 'DRAFT',
        chapitres: [
          for (final c in (json['chapters'] as List<dynamic>? ?? []))
            if (c is Map<String, dynamic>)
              ChapitreDeMonCours.fromJson(c),
        ],
      );
}

/// Un chapitre et ses videos.
class ChapitreDeMonCours {
  const ChapitreDeMonCours({
    required this.id,
    required this.titre,
    required this.elements,
  });

  final String id;
  final String titre;
  final List<ElementDeMonCours> elements;

  factory ChapitreDeMonCours.fromJson(Map<String, dynamic> json) =>
      ChapitreDeMonCours(
        id: json['id'] as String? ?? '',
        titre: json['title'] as String? ?? '',
        elements: [
          for (final e in (json['items'] as List<dynamic>? ?? []))
            if (e is Map<String, dynamic>)
              ElementDeMonCours.fromJson(e),
        ],
      );
}

/// Une video du cours, et son etat chez l’hebergeur.
class ElementDeMonCours {
  const ElementDeMonCours({
    required this.id,
    required this.titre,
    required this.statut,
    required this.secondes,
    this.langueDesSousTitres,
  });

  final String id;
  final String titre;

  /// `PENDING_UPLOAD`, `TRANSFERRING`, `READY` ou `FAILED`.
  final String statut;

  /// Nulle tant que l’hebergeur n’a pas fini : la duree vient de lui.
  final int? secondes;

  /// La langue des sous-titres deposes, ou nul s’il n’y en a pas (A8).
  final String? langueDesSousTitres;

  bool get estSousTitree => langueDesSousTitres != null;

  factory ElementDeMonCours.fromJson(Map<String, dynamic> json) =>
      ElementDeMonCours(
        id: json['id'] as String? ?? '',
        titre: json['title'] as String? ?? '',
        statut: json['status'] as String? ?? 'PENDING_UPLOAD',
        secondes: json['durationSeconds'] as int?,
        langueDesSousTitres: json['subtitlesLang'] as String?,
      );
}
