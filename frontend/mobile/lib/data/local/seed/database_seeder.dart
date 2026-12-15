import 'dart:convert';

import 'package:drift/drift.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart' show rootBundle;

import '../../../core/constants/app_constants.dart';
import '../database/app_database.dart';

/// Charge le référentiel dans la base locale.
///
/// --- Ce qu'il reste, après le 25/10 ---------------------------------------
///
/// **Le référentiel seul** : matières, niveaux, cycles, villes, tests
/// d'orientation. Ce qui ne change pas d'un jour à l'autre et dont
/// l'application a besoin à la première ouverture, avant la moindre requête.
///
/// Les cours, les promotions, les professeurs, les offres de soutien, les
/// établissements et les offres d'emploi **ne sont plus semés**. Ils
/// l'étaient, et une famille de Conakry voyait trente professeurs inventés
/// qu'elle pouvait ouvrir et ne pouvait pas réserver. Ces données viennent du
/// serveur, et leurs méthodes de semis ont été **supprimées** plutôt que
/// laissées inertes : six méthodes mortes qui insèrent du contenu feint sont
/// six occasions de les rebrancher par mégarde.
///
/// `_retirerLeContenuFeint` les efface des installations qui les avaient déjà.
///
/// Note : il n'y a plus de `GET /sync/pull`. La route lisait `sync_events`, que
/// rien n'alimente, et la descente était donc un bouchon ouvert —
/// `sources_test.dart` le garde.
class DatabaseSeeder {
  DatabaseSeeder(this._db);

  final AppDatabase _db;
  static const _seedFlag = 'seed_version';

  /// Version du jeu de donnees embarque.
  ///
  /// A incrementer des qu'un element du catalogue change : le seed ne
  /// repasse que si cette valeur differe de celle enregistree. Sans cela,
  /// une classe ajoutee n'apparait jamais sur une installation existante.
  ///
  /// v2 — Terminale, fiche detaillee des etablissements, Universite Nongo
  /// Conakry.
  /// v3 — offres de cours a domicile des professeurs de demonstration.
  /// v4 — cycles scolaires, Biologie et Geologie.
  /// v5 — programme guineen : classes accentuees, en-tetes de cycle retires
  /// de la liste des classes, matieres manquantes (philosophie, EPS,
  /// education civique, facultes universitaires) et les trois profils de
  /// lycee.
  /// v6 — cours video de demonstration, avec leurs chapitres.
  /// v7 — mises en avant d'etablissements.
  /// v8 — les six annees du primaire (1ere a 6eme). Elles etaient dans
  /// `assets/seed/catalog.json` depuis le 11/10 **sans** que cette version
  /// bouge : le seed ne repassait donc pas, et une installation existante
  /// gardait son referentiel d'avant. C'est le signalement « Primaire : les
  /// classes de 1ere a 6eme annee ne s'affichent pas » — la liste etait
  /// vide, et rien ne disait pourquoi.
  ///
  /// Le web n'avait pas le probleme : il lit `catalog.json` a chaque
  /// chargement. Seul le mobile le recopie dans SQLite, donc seul le mobile
  /// peut servir une copie perimee.
  ///
  /// `test/seed_version_test.dart` compare desormais l'empreinte du
  /// catalogue a cette version : changer l'un sans l'autre fait echouer la
  /// suite au lieu de vider une liste sur le telephone.
  ///
  /// v12 — six matieres ont retrouve leurs accents.
  static const seedVersion = '12';

  Future<void> seedIfNeeded() async {
    final current = await _db.readMeta(_seedFlag);
    if (current == seedVersion) return;

    final catalog =
        jsonDecode(await rootBundle.loadString('assets/seed/catalog.json'))
            as Map<String, dynamic>;

    // Le programme national vient de `shared/curriculum/` : c'est un fait
    // fixe que les deux clients lisent, pas une donnee de back-office.
    final curriculum =
        jsonDecode(await rootBundle.loadString('assets/curriculum/guinea.json'))
            as Map<String, dynamic>;

    await _db.transaction(() async {
      await _seedSubjects(catalog['subjects'] as List<dynamic>);
      await _seedLevels(catalog['levels'] as List<dynamic>);
      await _seedFilieres(curriculum['filieres'] as List<dynamic>? ?? const []);
      await _seedTests(catalog['tests'] as List<dynamic>);
      /*
       * --- Etablissements et offres d'emploi, retires du semis (26/10) ----
       *
       * Six etablissements inventes et dix-sept offres.
       *
       * **Pourquoi c'est sur maintenant.** La liste et la fiche lisaient
       * cette table locale, et seuls ces six-la avaient donc une fiche — un
       * etablissement reel etait impossible a afficher. Les deux lisent le
       * serveur depuis aujourd'hui : `GET /institutions` pour la liste, et
       * `GET /institutions/:id` pour la fiche, ecrite le 25/10 parce que la
       * liste ne rend que sept des dix-neuf champs dont l'ecran a besoin.
       *
       * **La connexion de demonstration d'une ecole en dependait.**
       * `loginAsDemoInstitution` lisait `inst_gamal` pour en deriver son
       * compte. Elle cree desormais les deux, comme celle du professeur
       * depuis le 25/10 — et l'etablissement cree n'apparait dans aucune
       * liste, puisqu'elles lisent le serveur.
       *
       * Les offres partent avec : elles referencent un etablissement, et une
       * offre orpheline ne se candidate pas.
       */
      /*
       * --- Les professeurs de demonstration ne sont plus semes (25/10) ---
       *
       * Trente professeurs inventes, et leurs offres de cours a domicile.
       *
       * **Pourquoi c est sur maintenant.** La recherche lisait
       * `jobRepository.searchTeachers()` — une requete SQL locale sur cette
       * table. Elle lit le serveur depuis aujourd hui : `GET /teachers`,
       * quarante-quatre professeurs reels, avec le classement que le serveur
       * calcule. Les trois ecrans qui montraient des resultats de recherche
       * sont adaptes, et les deux carrousels d accueil qui en affichaient
       * cinq sont partis le meme jour.
       *
       * **Ce qu il fallait pour en arriver la**, et qui explique le delai :
       * `TeacherProfile` porte vingt-quatre champs quand le serveur en
       * envoie vingt-et-un, et neuf ne correspondent pas — dont le numero de
       * telephone et les diplomes, absents a dessein. Un mapping dans ce
       * type aurait rempli neuf champs de vide, en silence.
       *
       * Un type a part — `ProfesseurEnVitrine` — porte les onze champs que
       * les ecrans lisent vraiment, et rien d autre. Le compilateur en a
       * trouve six que mon comptage avait manques.
       *
       * **Ce qui reste seme** : les etablissements, les offres d emploi et le
       * referentiel. Les deux premiers attendent le meme travail ; le
       * troisieme reste par principe — `SOURCES.md` : « matieres, classes,
       * villes : ca ne change pas ».
       */
      /*
       * --- Les cours et promotions feints ne sont plus semes (25/10) -----
       *
       * Trois cours video inventes (`vc_math_fonctions`, `vc_phys_meca`,
       * `vc_fran_dissertation`) et leurs promotions. Retires a la demande du
       * proprietaire du produit : « verify the videos and dummy data in the
       * APK, remove them all ».
       *
       * **Pourquoi ces deux-la et pas tout le jeu.** Le referentiel reste :
       * matieres, classes, villes, programmes, filieres. `SOURCES.md` le dit
       * — « ca ne change pas » — et le retirer reproduirait le defaut du
       * lot 2, ou les classes du primaire ne s'affichaient pas. Un jeu de
       * demonstration n'est pas la meme chose qu'un referentiel : l'un
       * invente des gens, l'autre nomme des matieres.
       *
       * **Pourquoi c'est sur maintenant, et pas avant.** Les deux ecrans qui
       * les affichaient lisent desormais le serveur : la vitrine par
       * `catalogueApiProvider.vitrine()` depuis le 23/10, et les mises en
       * avant d'une ecole par `promotionsApiProvider.miennes()` depuis le
       * 24/10. Retirer le semis avant ces deux deplacements aurait vide les
       * ecrans au lieu de les corriger.
       *
       * **Ce qui reste a faire, et pourquoi ca attend.** Les professeurs, les
       * etablissements, les offres et les cours a domicile de demonstration
       * sont encore semes, parce que la recherche de professeurs lit toujours
       * `jobRepository.searchTeachers()` — une requete SQL locale avec son
       * propre classement. Le serveur rend exactement la forme attendue
       * (`GET /teachers` → `{profile, match}`, 44 professeurs reels), mais
       * `TeacherProfile` porte vingt-quatre champs dont cinq collections
       * imbriquees : un mapping bacle perdrait des donnees en silence, ce qui
       * est precisement la famille de pannes que ce depot produit. A faire
       * avec ses epreuves, pas en passant.
       *
       * Les deux carrousels qui montraient ces professeurs inventes en tete
       * d'accueil — cote ecole et cote famille — sont partis le 25/10. Une
       * famille ne voit donc plus cinq noms qu'elle ne peut pas reserver ;
       * il reste la recherche, ou ils figurent encore.
       */
    });

    /*
     * --- Le nettoyage, HORS de la transaction et non fatal (30/10) -----
     *
     * Il etait dedans, et c'est ce qui a empeche l'application de demarrer.
     *
     * Une suppression refusee par une cle etrangere levait
     * `SQLITE_CONSTRAINT_FOREIGNKEY` (787). Dans la transaction, cela
     * annulait **tout le semis** — y compris le referentiel, dont
     * l'application a besoin a la premiere ouverture — et `_seedFlag`
     * n'etait jamais ecrit. Donc au lancement suivant : meme semis, meme
     * refus, meme echec. Un etat qui ne se repare pas tout seul.
     *
     * Deux changements, et ils repondent a deux questions differentes :
     *
     *   * **hors transaction** — le referentiel est commis, et le drapeau
     *     ecrit. Le semis a fait son travail meme si le menage echoue ;
     *   * **non fatal** — retirer du contenu de demonstration est du menage,
     *     pas de la correction. Echouer a l'enlever montre un cours
     *     invente ; echouer a demarrer ne montre rien du tout. Entre les
     *     deux, le choix est simple.
     *
     * On journalise, parce qu'un menage qui echoue en silence pendant des
     * mois laisserait croire que le contenu feint est parti.
     */
    try {
      await _retirerLeContenuFeint(catalog);
    } catch (erreur, trace) {
      debugPrint('[semis] nettoyage du contenu feint impossible : $erreur');
      debugPrintStack(stackTrace: trace, label: '[semis]');
    }

    await _db.writeMeta(_seedFlag, seedVersion);
  }

  Future<void> _seedSubjects(List<dynamic> items) async {
    await _db.batch((batch) {
      batch.insertAllOnConflictUpdate(_db.subjects, [
        for (final raw in items.cast<Map<String, dynamic>>())
          SubjectsCompanion.insert(
            id: raw['id'] as String,
            name: raw['name'] as String,
            code: raw['code'] as String,
            cycles: Value(
              (raw['cycles'] as List<dynamic>? ?? const []).cast<String>().join(
                ',',
              ),
            ),
            sortOrder: Value(raw['order'] as int),
          ),
      ]);
    });
  }

  Future<void> _seedLevels(List<dynamic> items) async {
    await _db.batch((batch) {
      batch.insertAllOnConflictUpdate(_db.levels, [
        for (final raw in items.cast<Map<String, dynamic>>())
          LevelsCompanion.insert(
            id: raw['id'] as String,
            name: raw['name'] as String,
            code: raw['code'] as String,
            category: raw['category'] as String,
            cycle: Value(raw['cycle'] as String? ?? ''),
            grouping: Value(raw['grouping'] as bool? ?? false),
            sortOrder: Value(raw['order'] as int),
          ),
      ]);
    });
  }

  /// Les trois profils du second cycle.
  Future<void> _seedFilieres(List<dynamic> items) async {
    await _db.batch((batch) {
      batch.insertAllOnConflictUpdate(_db.filieres, [
        for (final raw in items.cast<Map<String, dynamic>>())
          FilieresCompanion.insert(
            id: raw['id'] as String,
            name: raw['name'] as String,
            code: raw['code'] as String,
            note: Value(raw['note'] as String? ?? ''),
            cycle: Value(raw['cycle'] as String? ?? 'LYCEE'),
            levelIds: Value(_joined(raw['levelIds'])),
            majorSubjectIds: Value(_joined(raw['majorSubjectIds'])),
            subjectIds: Value(_joined(raw['subjectIds'])),
            sortOrder: Value(raw['order'] as int? ?? 0),
          ),
      ]);
    });
  }

  static String _joined(Object? value) =>
      (value as List<dynamic>? ?? const []).cast<String>().join(',');

  /// Charge chaque banque de questions et cree le test correspondant (§10.1).
  Future<void> _seedTests(List<dynamic> items) async {
    for (final raw in items.cast<Map<String, dynamic>>()) {
      final bankFile = raw['bank'] as String;
      final bank =
          jsonDecode(await rootBundle.loadString('assets/seed/$bankFile'))
              as Map<String, dynamic>;

      final questions = (bank['questions'] as List<dynamic>)
          .cast<Map<String, dynamic>>();
      final testId = raw['id'] as String;

      await _db
          .into(_db.tests)
          .insertOnConflictUpdate(
            TestsCompanion.insert(
              id: testId,
              subjectId: raw['subjectId'] as String,
              levelId: raw['levelId'] as String,
              title: bank['title'] as String,
              // Le nombre annonce correspond au contenu reellement disponible.
              questionCount: questions.length,
              durationMinutes:
                  bank['durationMinutes'] as int? ??
                  AppConstants.testDurationMinutes,
              passingScore:
                  bank['passingScore'] as int? ?? AppConstants.testPassingScore,
              rules: Value(bank['rules'] as String?),
            ),
          );

      await _db.batch((batch) {
        batch.insertAllOnConflictUpdate(_db.testQuestions, [
          for (var i = 0; i < questions.length; i++)
            _questionCompanion(testId, questions[i], i),
        ]);
      });
    }
  }

  TestQuestionsCompanion _questionCompanion(
    String testId,
    Map<String, dynamic> raw,
    int index,
  ) {
    final options = (raw['o'] as List<dynamic>).cast<String>();
    // Les options sont stockees avec leur cle d'affichage : A, B, C, D.
    final encoded = jsonEncode([
      for (var i = 0; i < options.length; i++)
        {'key': String.fromCharCode(65 + i), 'text': options[i]},
    ]);

    return TestQuestionsCompanion.insert(
      id: '${testId}_q${index + 1}',
      testId: testId,
      statement: raw['q'] as String,
      optionsJson: encoded,
      correctKey: raw['a'] as String,
      domain: raw['d'] as String,
      position: index,
      difficulty: Value(raw['x'] as int? ?? 2),
      explanation: Value(raw['e'] as String?),
    );
  }

  /// Mises en avant d'établissements (02/10).
  ///
  /// C'est ce qu'un établissement achète avec la formule Master, et l'onglet
  /// Promotion n'avait rien à montrer sur une installation neuve : ni
  /// l'établissement ni la famille ne pouvaient voir à quoi ressemble la page
  /// qu'on leur vend.
  ///
  /// Aucun média : une image de démonstration pèserait dans l'APK sans rien
  /// apprendre. Le titre et le message sont ce qui porte l'annonce.
  /// Supprime les lignes de demonstration deja posees sur l'appareil.
  ///
  /// --- Pourquoi cesser de semer ne suffit pas ---------------------------
  ///
  /// `seedIfNeeded` ne resseme que si la version a change, et chaque
  /// `_seedX` emploie `insertAllOnConflictUpdate` : il **insere ou met a
  /// jour**, jamais ne supprime. Retirer un appel a `_seedVideoCourses` fait
  /// donc que les nouvelles installations n'ont plus les faux cours, et que
  /// **les anciennes les gardent a vie**.
  ///
  /// C'est le piege exact de ce depot : une correction qui marche sur une
  /// installation neuve et pas sur celle de l'utilisateur, et personne ne
  /// peut le voir depuis le code. L'APK s'installe par-dessus l'ancien — la
  /// base locale survit, c'est tout son interet — donc le cas courant est
  /// celui qui ne serait pas corrige.
  ///
  /// --- Pourquoi supprimer par identifiant -------------------------------
  ///
  /// On relit `catalog.json` et on supprime **exactement** les lignes qu'il
  /// nomme. Vider la table entiere emporterait les brouillons d'un
  /// professeur, qui vivent dans la meme table et n'ont jamais ete semes.
  ///
  /// Le fichier reste donc la liste de ce qui fut de la demonstration, et le
  /// nettoyage se maintient tout seul : un identifiant retire du JSON cesse
  /// d'etre supprime, ce qui est le bon comportement.
  ///
  /// Idempotent : supprimer une ligne absente ne fait rien.
  Future<void> _retirerLeContenuFeint(Map<String, dynamic> catalog) async {
    Iterable<String> identifiants(String cle) => [
      for (final brut in (catalog[cle] as List<dynamic>? ?? const []))
        if (brut is Map<String, dynamic> && brut['id'] is String)
          brut['id'] as String,
    ];

    /*
     * --- SQLITE 787 AU LANCEMENT, corrige le 30/10 --------------------
     *
     * Le code precedent supprimait `video_courses` **en premier**, avec ce
     * commentaire : « Pas de chapitres a supprimer : `_seedVideoCourses`
     * n'insere que dans `video_courses` ».
     *
     * C'etait vrai du SEMIS, et faux de la BASE. Un chapitre n'arrive pas que
     * par le semis : `course_content_repository` en ecrit en lisant le
     * serveur, et un achat arrive par la famille. Des qu'une seule de ces
     * lignes pointait vers un cours de demonstration, la suppression levait
     * `SQLITE_CONSTRAINT_FOREIGNKEY` (787) — et comme ce nettoyage tourne au
     * **lancement**, l'application ne demarrait plus du tout.
     *
     * La lecon est dans le commentaire d'origine : il decrivait ce que le
     * semis ecrit, et en deduisait ce que la base contient. Les deux ne sont
     * pas la meme chose, et la difference est precisement ce qu'une
     * contrainte de cle etrangere existe pour attraper.
     *
     * --- L'ordre, et pourquoi il est entier ---------------------------
     *
     * Aucune de ces references ne porte `on delete cascade` dans le schema
     * local. Il faut donc descendre la chaine a la main, des feuilles vers la
     * racine :
     *
     *     video_courses <- course_chapters <- course_items <- course_comments
     *     video_courses <- course_purchases
     *
     * C'est le meme ordre que pour les professeurs et les etablissements
     * juste en dessous, et pour la meme raison.
     *
     * --- Et chaque `isIn` est garde contre le vide --------------------
     *
     * `isIn([])` rend `id IN ()`, que SQLite refuse comme une faute de
     * syntaxe. Les listes intermediaires sont vides la plupart du temps — un
     * cours de demonstration n'a en general aucun chapitre — donc le cas
     * vide est le cas NORMAL ici, pas le cas rare.
     */
    final cours = identifiants('videoCourses').toList();
    if (cours.isNotEmpty) {
      // 1. Les chapitres de ces cours, et ce qui pend a eux.
      final chapitres = await (_db.select(
        _db.courseChapters,
      )..where((t) => t.courseId.isIn(cours))).map((ligne) => ligne.id).get();

      if (chapitres.isNotEmpty) {
        final elements =
            await (_db.select(_db.courseItems)
                  ..where((t) => t.chapterId.isIn(chapitres)))
                .map((ligne) => ligne.id)
                .get();

        if (elements.isNotEmpty) {
          await (_db.delete(
            _db.courseComments,
          )..where((t) => t.itemId.isIn(elements))).go();
          await (_db.delete(
            _db.courseItems,
          )..where((t) => t.id.isIn(elements))).go();
        }

        await (_db.delete(
          _db.courseChapters,
        )..where((t) => t.id.isIn(chapitres))).go();
      }

      /*
       * 2. Les achats.
       *
       * Supprimer l'achat d'une famille est desagreable a ecrire, et c'est
       * pourtant le bon geste : le cours qu'il designe est un cours de
       * demonstration qui s'en va. Un achat qui survivrait pointerait vers
       * rien, et l'ecran « Mes cours » afficherait une ligne qu'on ne peut
       * pas ouvrir.
       */
      await (_db.delete(
        _db.coursePurchases,
      )..where((t) => t.courseId.isIn(cours))).go();

      // 3. Les cours eux-memes, maintenant qu'aucune ligne ne les tient.
      await (_db.delete(_db.videoCourses)..where((t) => t.id.isIn(cours))).go();
    }

    /*
     * Les professeurs de demonstration, et ce qui pend a eux.
     *
     * L ordre compte : une offre de cours a domicile reference son
     * professeur, et un contrat de travail aussi. Supprimer le professeur
     * d abord leverait sur la contrainte de cle etrangere — ou, pire,
     * laisserait des offres orphelines si la contrainte etait absente.
     *
     * On ne touche pas aux `users` : `_seedDemoTeachers` en creait un par
     * professeur (`user_$teacherId`), et c est la table ou vit aussi le
     * compte reel de l usager. Une ligne orpheline dans `users` ne
     * s affiche nulle part ; une ligne manquante dans `users` deconnecte
     * quelqu un.
     */
    final profs = identifiants('demoTeachers').toList();
    if (profs.isNotEmpty) {
      await (_db.delete(
        _db.tutoringServices,
      )..where((t) => t.teacherId.isIn(profs))).go();
      await (_db.delete(_db.teachers)..where((t) => t.id.isIn(profs))).go();
    }

    /*
     * Les etablissements, et ce qui pend a eux.
     *
     * L'ordre compte, comme pour les professeurs : une offre d'emploi
     * reference son etablissement. Supprimer l'etablissement d'abord
     * leverait sur la contrainte, ou laisserait des offres orphelines.
     *
     * `inst_gamal` est **epargne** : la connexion de demonstration d'une
     * ecole s'en sert, et le retirer casserait la seule porte d'entree sans
     * compte pour ce role. Il n'apparait dans aucune liste — elles lisent le
     * serveur — donc il ne derange personne.
     */
    final ecoles = identifiants(
      'institutions',
    ).where((id) => id != 'inst_gamal').toList();
    if (ecoles.isNotEmpty) {
      await (_db.delete(
        _db.jobs,
      )..where((t) => t.institutionId.isIn(ecoles))).go();
      await (_db.delete(
        _db.institutions,
      )..where((t) => t.id.isIn(ecoles))).go();
    }

    final promos = identifiants('promotions').toList();
    if (promos.isNotEmpty) {
      await (_db.delete(_db.promotions)..where((t) => t.id.isIn(promos))).go();
    }
  }
}
