import 'dart:io';

import 'package:drift/drift.dart' show Value;
import 'package:drift/native.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/core/network/api_client.dart';
import 'package:veriprof/core/network/network_status_service.dart';
import 'package:veriprof/core/security/secure_store.dart';
import 'package:veriprof/data/local/database/app_database.dart';
import 'package:veriprof/data/local/seed/database_seeder.dart';
import 'package:veriprof/data/remote/sync_api.dart';
import 'package:veriprof/data/sync/sync_engine.dart';
import 'package:veriprof/domain/usecases/cycle_match.dart';
import 'package:veriprof/presentation/providers/core_providers.dart';
import 'package:veriprof/presentation/providers/feature_providers.dart';
import 'package:dio/dio.dart';
import 'package:veriprof/data/remote/professeurs_api.dart';

/// Ce qu'une famille voit d'un professeur, et ce qu'elle peut en faire.
///
/// Demandé le 26/09 : une famille ne contacte pas, elle réserve. Deux portes
/// pour le même geste envoyaient des « bonjour » dans un fil de discussion
/// pendant que le professeur attendait une demande datée, avec une matière
/// et une classe — et personne ne savait plus ce qui avait été convenu.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late AppDatabase db;

  setUp(() async {
    db = AppDatabase.forTesting(NativeDatabase.memory());
    await DatabaseSeeder(db).seedIfNeeded();

    /*
     * --- Les offres de cours à domicile, posées ici (25/10) -------------
     *
     * `homeTeachersProvider` croise les professeurs **du serveur** avec les
     * offres de cours à domicile **de la base locale** : seuls ceux qui en
     * proposent une sont réservables par une famille, et c'est la règle du
     * 26/09 — « la liste lui promettait quelque chose qu'elle ne pouvait pas
     * obtenir ».
     *
     * Les offres venaient du semis, avec les trente professeurs de
     * démonstration. Les deux sont partis le 25/10, donc l'épreuve pose les
     * offres de ses trois professeurs — un par cas du filtre.
     *
     * `tch_sans_offre` n'en a **pas**, et c'est volontaire : c'est lui qui
     * prouve que le croisement sert à quelque chose.
     */
    for (final id in ['tch_lycee', 'tch_superieur', 'tch_sans_cycle']) {
      await db
          .into(db.users)
          .insert(
            UsersCompanion.insert(
              id: 'u_$id',
              role: 'TEACHER',
              phone: '+2246200${id.hashCode.abs() % 100000}',
            ),
          );
      await db
          .into(db.teachers)
          .insert(TeachersCompanion.insert(id: id, userId: 'u_$id'));
      await db
          .into(db.tutoringServices)
          .insert(
            TutoringServicesCompanion.insert(
              id: 'svc_$id',
              teacherId: id,
              subjectId: 'sub_math',
              levelIds: const Value('lvl_terminale'),
              hourlyRate: const Value(50000),
            ),
          );
    }
  });

  tearDown(() => db.close());

  ProviderContainer container() {
    final network = NetworkStatusService();
    return ProviderContainer(
      overrides: [
        databaseProvider.overrideWithValue(db),
        secureStoreProvider.overrideWithValue(SecureStore()),
        networkServiceProvider.overrideWithValue(network),
        syncEngineProvider.overrideWithValue(
          SyncEngine(
            database: db,
            network: network,
            api: SyncApi(buildApiClient(() async => null)),
            deviceId: 'test',
          ),
        ),
        /*
         * --- Les professeurs viennent d'ici depuis le 25/10 -------------
         *
         * Ils venaient du semis, lu par `jobRepository.searchTeachers()`. La
         * recherche lit le serveur depuis le 25/10 — et un `ProviderContainer`
         * de test n'a pas d'adresse, donc le vrai client lève « Aucun
         * serveur configuré ».
         *
         * L'épreuve fournit donc les siens, et c'est mieux ainsi : ce qu'elle
         * teste est le **filtre par palier**, pas la provenance des
         * professeurs. Elle dépendait du jeu de démonstration pour une raison
         * qui n'a jamais été la sienne, et elle tombait chaque fois qu'on y
         * touchait.
         *
         * Trois professeurs, et chacun répond à une assertion du groupe : un
         * de lycée, un du supérieur, un sans cycle déclaré.
         */
        professeursApiProvider.overrideWithValue(_FauxProfesseurs()),
      ],
    );
  }

  group('Les professeurs proposés à une famille', () {
    test('ont tous une offre de cours à domicile en ligne', () async {
      final c = container();
      addTearDown(c.dispose);

      final domicile = await c.read(homeTeachersProvider(null).future);
      final offres = await c.read(allTutoringOffersProvider.future);
      final proposent = {for (final offer in offres) offer.teacherId};

      expect(domicile, isNotEmpty, reason: 'le seed en contient');
      expect(
        [for (final t in domicile) t.teacherId],
        everyElement(isIn(proposent)),
        reason: 'un professeur sans offre ouvre une fiche sans rien à réserver',
      );
    });

    test('excluent celui qui ne se déplace pas', () async {
      /*
       * --- La prémisse a changé deux fois ------------------------------
       *
       * D'abord le test reposait sur le semis : il contenait des professeurs
       * sans offre, et l'écart suffisait. Depuis le 02/10 les trente en
       * proposaient tous, donc l'écart a disparu — et le test fabriquait son
       * cas en insérant un professeur dans la base locale.
       *
       * Le 25/10, la liste large est passée **au serveur**. Insérer dans la
       * base locale ne peut donc plus l'y faire apparaître, et le test
       * échouait en annonçant que le filtre avait cessé de filtrer — alors
       * que c'était sa propre construction qui ne tenait plus.
       *
       * Le cas se fabrique maintenant là où il doit l'être : `tch_sans_offre`
       * est dans le stub du serveur, et **aucune offre locale ne porte son
       * identifiant**. C'est exactement la situation réelle — un professeur
       * inscrit qui n'a pas déclaré de cours à domicile.
       *
       * La règle testée, elle, n'a pas bougé depuis le 26/09 : une famille
       * qui ouvre sa fiche n'y trouverait rien à réserver, et « la liste lui
       * promettait quelque chose qu'elle ne pouvait pas obtenir ».
       */
      final c = container();
      addTearDown(c.dispose);

      final tous = await c.read(availableTeachersProvider(null).future);
      final domicile = await c.read(homeTeachersProvider(null).future);

      expect(
        tous.map((t) => t.teacherId),
        contains('tch_sans_offre'),
        reason: 'il est disponible, donc il figure dans la liste large',
      );
      expect(
        domicile.map((t) => t.teacherId),
        isNot(contains('tch_sans_offre')),
        reason: 'sans offre, sa fiche n’offre rien à réserver',
      );
      // Et les trois autres restent : un filtre qui viderait tout passerait
      // l'assertion ci-dessus sans rien garder.
      expect(domicile, hasLength(tous.length - 1));
    });

    test('n’en perd aucun qui propose du cours à domicile', () async {
      // L'erreur symétrique : un filtre trop strict viderait la liste sans
      // rien signaler, et une famille conclurait qu'il n'y a personne.
      final c = container();
      addTearDown(c.dispose);

      final tous = await c.read(availableTeachersProvider(null).future);
      final domicile = await c.read(homeTeachersProvider(null).future);
      final offres = await c.read(allTutoringOffersProvider.future);
      final proposent = {for (final offer in offres) offer.teacherId};

      final attendus = [
        for (final t in tous)
          if (proposent.contains(t.teacherId)) t.teacherId,
      ];
      expect(
        [for (final t in domicile) t.teacherId],
        attendus,
        reason: 'même ordre, mêmes professeurs — le classement est conservé',
      );
    });
  });

  group('La fiche du professeur', () {
    final fiche = File(
      'lib/presentation/screens/shared/teacher_public_profile_screen.dart',
    ).readAsStringSync();

    // Ces vérifications lisent la source : la question posée est « qui peut
    // atteindre ce bouton », et monter la fiche avec une session de chaque
    // rôle répondrait plus lentement à la même chose.
    test('ne montre « Contacter » qu’à un établissement', () {
      final barre = fiche.indexOf('StickyActionBar');
      expect(barre, greaterThan(0));

      // La garde doit être juste avant la barre. La chercher dans tout le
      // fichier passerait si elle protégeait n'importe quoi d'autre ; les
      // 200 caractères qui précèdent ne contiennent que le commentaire et
      // la condition.
      expect(
        fiche.substring(barre - 200, barre),
        contains('if (session?.isInstitution ?? false)'),
        reason: 'sans garde, une famille retrouve le bouton de contact',
      );
    });

    test('verrouille la réservation tant que la demande est sans réponse', () {
      expect(fiche.contains('Ce professeur vous répondra bientôt'), isTrue);
      expect(
        fiche.contains('TutoringStatus.sent'),
        isTrue,
        reason:
            'le verrou suit l’état réel de la demande, pas un drapeau local',
      );
      // Désactivé, pas masqué. L'indentation n'entre pas dans le test :
      // `dart format` la réécrit à chaque changement de la ligne au-dessus.
      expect(
        fiche.replaceAll(RegExp(r'\s+'), ' '),
        contains('onPressed: enAttente ? null'),
        reason: 'le bouton reste visible et désactivé, il ne disparaît pas',
      );
    });
  });

  group('Le tableau de bord de la famille', () {
    final accueil = File(
      'lib/presentation/screens/dashboards/student_dashboard.dart',
    ).readAsStringSync();

    test('nomme le professeur attendu et le dit en bleu', () {
      expect(accueil.contains('Demandes envoyées'), isTrue);
      expect(accueil.contains('En attente de confirmation'), isTrue);
      expect(accueil.contains('demande.offer.teacherName'), isTrue);
      // StatusTone.info est le bleu de la palette (#2563EB) ; success est
      // vert et warning orange — l'attente n'est ni l'un ni l'autre.
      //
      // Le ton est cherché dans ce qui suit immédiatement l'étiquette, et
      // non dans tout le fichier : `StatusTone.info` y apparaît aussi pour
      // la pastille du professeur, et le test passerait sans que
      // l'étiquette soit bleue.
      final etiquette = accueil.indexOf('En attente de confirmation');
      expect(etiquette, greaterThan(0));
      expect(
        accueil.substring(etiquette, etiquette + 120),
        contains('StatusTone.info'),
      );
    });
  });

  group('L’assistant', () {
    final ecran = File(
      'lib/presentation/screens/assistant/assistant_screen.dart',
    ).readAsStringSync();

    test('ne compte plus de crédits', () {
      // Passé du crédit à l'abonnement le 26/09. Le solde en haut de
      // l'écran et la feuille d'achat faisaient surveiller un compteur à
      // quelqu'un qui paie déjà tous les mois.
      expect(ecran.contains('showCreditsSheet'), isFalse);
      expect(ecran.contains('aiBalanceProvider'), isFalse);
      expect(ecran.contains('NeedsCredits'), isFalse);
    });

    test('affiche la formule et demande l’abonnement au geste', () {
      expect(ecran.contains('plan.label'), isTrue);
      expect(ecran.contains('showSubscriptionSheet'), isTrue);
      expect(
        ecran.contains('PaidFeature.assistant'),
        isTrue,
        reason: 'la règle vit dans subscription_rules, pas dans l’écran',
      );
      // La garde est dans `_guard`, par où passent l'envoi, la création de
      // cours et l'amélioration : la brancher sur le seul bouton d'envoi
      // laisserait les deux autres ouvertes.
      expect(
        ecran.replaceAll(RegExp(r'\s+'), ' '),
        contains('if (!await _ouvert()) return;'),
      );
    });

    test('le plan gratuit s’appelle Basic', () {
      final regles = File(
        'lib/domain/usecases/subscription_rules.dart',
      ).readAsStringSync();
      expect(regles.contains("free('FREE', 'Basic', 0)"), isTrue);
    });
  });

  group('Ce qui doit rester atteignable', () {
    final router = File(
      'lib/presentation/router/app_router.dart',
    ).readAsStringSync();
    final profil = File(
      'lib/presentation/screens/dashboards/teacher_profile_page.dart',
    ).readAsStringSync();
    final coquille = File(
      'lib/presentation/screens/institution/institution_shell.dart',
    ).readAsStringSync();
    final promotion = File(
      'lib/presentation/screens/catalog/promotion_form_page.dart',
    ).readAsStringSync();

    test('le catalogue côté famille a enfin une route', () {
      // La constante existait depuis le 21/09 sans route derrière : un lien
      // vers elle renvoyait sur l'accueil sans rien dire.
      expect(router.contains('path: Routes.eleveCatalog'), isTrue);
    });

    test('les deux gestes qui font des vues mènent quelque part', () {
      expect(profil.contains('Ajouter une photo de profil'), isTrue);
      expect(profil.contains('Routes.teacherProfileEdit'), isTrue);
      // Le libelle a perdu son verbe le 30/10 : « Passer un test de
      // competence » passait a deux lignes a 360 points. Ce que cette
      // epreuve garde est inchange — la rangee existe, et elle mene a
      // `Routes.teacherTests`.
      expect(profil.contains('Test de compétence'), isTrue);
      expect(profil.contains('Routes.teacherTests'), isTrue);
      expect(router.contains('path: Routes.teacherTests'), isTrue);
    });

    test('la facturation et le contact se joignent depuis le profil', () {
      expect(profil.contains('Routes.paymentMethods'), isTrue);
      expect(profil.contains('Routes.contact'), isTrue);
      expect(router.contains('path: Routes.contact'), isTrue);
    });

    test('l’établissement a un onglet Promotion', () {
      expect(coquille.contains('Routes.institutionPromotions'), isTrue);
      expect(coquille.contains("label: 'Promotion'"), isTrue);
      expect(router.contains('path: Routes.institutionPromotions'), isTrue);
    });

    test('« votre promotion est en ligne » mène à ses chiffres', () {
      // Le formulaire revenait en arrière : la phrase était le dernier mot
      // de l'application sur ce que la mise en avant rapporte.
      expect(promotion.contains('Votre promotion est en ligne.'), isTrue);
      expect(
        promotion.contains('context.go(Routes.institutionPromotions)'),
        isTrue,
      );
      expect(
        promotion.contains('context.pop();'),
        isFalse,
        reason: 'le retour arrière laissait le directeur sans ses chiffres',
      );
    });

    test('« Faire ma promotion » propose la formule, pas des crédits', () {
      // Signalé le 25/09 : la page montrait encore la feuille d'achat de
      // crédits alors que le produit était passé aux trois formules.
      expect(promotion.contains('showCreditsSheet'), isFalse);
      expect(promotion.contains('PromotionNeedsCredits'), isFalse);
      expect(promotion.contains('showSubscriptionSheet'), isTrue);
      /*
       * `formuleRequise` et non `PromotionNeedsPlan` : depuis le 24/10, c'est
       * le **serveur** qui refuse, par un 402 — l'APK se decompile en
       * quelques minutes, et une regle de formule qui ne vit que dans un
       * client n'est pas une regle.
       *
       * Ce que cette garde protege n'a pas change : le refus propose la
       * formule, et jamais des credits.
       */
      expect(promotion.contains('formuleRequise'), isTrue);
    });

    test('le système de crédits n’existe plus nulle part', () {
      // Un retrait a moitié fait est pire que les deux modèles : le solde
      // est caché mais le débit continue, et la fonction s'arrête a zéro
      // pour quelqu'un qui paie, sans que rien ne l'explique.
      for (final chemin in [
        'lib/domain/usecases/credit_rules.dart',
        'lib/presentation/screens/assistant/credits_sheet.dart',
      ]) {
        expect(
          File(chemin).existsSync(),
          isFalse,
          reason: '$chemin devait partir avec les crédits',
        );
      }
      // Et le routage de modèle, lui, reste : ce que coûte un appel ne
      // disparaît pas avec ce qu'on facture, il passe sur notre marge.
      final regles = File(
        'lib/domain/usecases/ai_rules.dart',
      ).readAsStringSync();
      expect(regles.contains('gemini-2.5-flash'), isTrue);
      expect(regles.contains('gemini-3.1-pro'), isTrue);
      expect(regles.contains('cost'), isFalse);
    });

    test('les deux portes du compte sont en haut, et mènent où il faut', () {
      /*
       * « Espace professeur » a disparu le 23/10, et cette épreuve le suit.
       *
       * Ce n'était pas une porte de plus : elle menait déjà à la connexion,
       * qui est montée à sa place. Un professeur passe donc par
       * « Connexion », comme tout le monde — et il n'a plus à se demander
       * laquelle des deux le concerne.
       *
       * Ce qui compte et ne change pas : les deux portes existent, en haut,
       * et chacune mène à la sienne. Une inscription qui ouvrirait la
       * connexion renverrait un visiteur sans compte vers un formulaire
       * qu'il ne peut pas remplir.
       */
      // Les commentaires retirés : celui qui explique ce retrait nomme
      // forcément « Espace professeur », et une garde qui échoue sur sa
      // propre justification apprend à ne plus écrire la justification.
      final landing = File(
        'lib/presentation/screens/auth/landing_screen.dart',
      ).readAsStringSync();
      final code = landing
          .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
          .replaceAll(RegExp(r'^[ 	]*//.*$', multiLine: true), '');

      expect(
        code.contains('Espace professeur'),
        isFalse,
        reason: 'la porte en double est revenue',
      );

      /*
       * Les libelles sont ceux du site depuis le 30/10 — « Me connecter » et
       * « Creer mon compte » — et ils sont descendus en bas de page avec lui.
       * L'intention de cette epreuve ne change pas : deux portes, chacune
       * vers la sienne.
       */
      for (final (libelle, route) in [
        ('Me connecter', 'Routes.login'),
        ('Créer mon compte', 'Routes.signup'),
      ]) {
        final bouton = code.indexOf("label: '$libelle'");
        expect(bouton, greaterThan(0), reason: '« $libelle » a disparu');
        expect(
          code.substring(bouton, bouton + 200).contains(route),
          isTrue,
          reason: '« $libelle » ne mène pas à $route',
        );
      }
    });
  });

  /// « Pas de professeur d'université pour un élève de 7ème » (note du 02/10).
  ///
  /// La règle elle-même est éprouvée dans `cycle_match_test.dart`, sur des
  /// données inventées. Ici on éprouve le **chemin des données**, qui est le
  /// vrai risque : si `RefItem.cycles` arrive vide de la base, la règle retient
  /// tout le monde et le filtre ne fait rien — en passant pour un succès.
  group('Le filtre par palier', () {
    test('le cycle du professeur vient réellement de la base', () async {
      final c = container();
      addTearDown(c.dispose);

      final domicile = await c.read(homeTeachersProvider(null).future);
      expect(domicile, isNotEmpty, reason: 'semis sans professeur à domicile');

      final avecCycle = [
        for (final t in domicile)
          if (cyclesOfCandidate(t).isNotEmpty) t,
      ];
      expect(
        avecCycle,
        isNotEmpty,
        reason:
            'aucun professeur ne déclare de cycle : la requête des capacités ne '
            'remonte pas `l.cycle`, et tout filtre par palier retiendrait '
            'silencieusement TOUT LE MONDE',
      );
    });

    test('ne garde que ceux du palier, ou ceux qui n’en déclarent aucun', () {
      // Joué sur chaque cycle réellement présent dans le semis, plutôt que sur
      // un cycle choisi d'avance : le semis change, l'invariant tient.
      final c = container();
      addTearDown(c.dispose);

      return c.read(homeTeachersProvider(null).future).then((domicile) {
        final cycles = {for (final t in domicile) ...cyclesOfCandidate(t)};
        expect(cycles, isNotEmpty);

        for (final cycle in cycles) {
          final gardes = teachersForCycle(
            domicile,
            learnerCycle: cycle,
            cyclesOf: cyclesOfCandidate,
          );
          for (final garde in gardes) {
            final siens = cyclesOfCandidate(garde);
            expect(
              siens.isEmpty || siens.contains(cycle),
              isTrue,
              reason:
                  '${garde.fullName} enseigne ${siens.join('/')} et '
                  'reste proposé pour « $cycle »',
            );
          }
          expect(
            gardes.length,
            lessThanOrEqualTo(domicile.length),
            reason: 'un filtre n’ajoute jamais personne',
          );
        }
      });
    });

    test('sans apprenant connu, la liste n’est pas filtrée', () async {
      /*
       * Le cas le plus facile à casser en voulant bien faire.
       *
       * Sans session, il n'y a pas d'apprenant, donc pas de palier. Un filtre
       * qui se déclencherait quand même rendrait une liste vide, et la famille
       * en conclurait qu'il n'y a aucun professeur dans sa ville — alors que
       * c'est le produit qui ne sait pas encore à qui il parle.
       */
      final c = container();
      addTearDown(c.dispose);

      final domicile = await c.read(homeTeachersProvider(null).future);
      final reservables = await c.read(bookableTeachersProvider(null).future);
      expect(
        reservables.map((t) => t.teacherId),
        domicile.map((t) => t.teacherId),
        reason: 'aucun palier connu : rien ne doit disparaître',
      );
    });
  });
}

/// Trois professeurs, posés par l'épreuve.
///
/// Un par cas que le filtre du palier doit traiter : un de lycée, un du
/// supérieur, et un qui ne déclare aucun cycle — celui-là doit **rester**
/// dans la liste, parce qu'un professeur qui n'a pas renseigné ses niveaux
/// n'est pas un professeur qui enseigne à personne.
class _FauxProfesseurs extends ProfesseursApi {
  _FauxProfesseurs() : super(Dio());

  @override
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
  }) async => const [
    ProfesseurEnVitrine(
      teacherId: 'tch_lycee',
      firstName: 'Mamadou',
      lastName: 'Diallo',
      fullName: 'Mamadou Diallo',
      headline: 'Enseignant en Mathématiques',
      matieres: ['Mathématiques'],
      cycles: {'LYCEE'},
      score: 90,
      identiteVerifiee: true,
      anneesDExperience: 8,
      verifications: 3,
      misEnAvant: false,
      city: 'Conakry',
    ),
    ProfesseurEnVitrine(
      teacherId: 'tch_superieur',
      firstName: 'Binta',
      lastName: 'Sow',
      fullName: 'Binta Sow',
      headline: 'Enseignante en Pharmacie',
      matieres: ['Pharmacie'],
      cycles: {'SUPERIEUR'},
      score: 70,
      identiteVerifiee: false,
      anneesDExperience: 13,
      verifications: 1,
      misEnAvant: false,
      city: 'Conakry',
    ),
    /*
     * Celui qui ne propose **pas** de cours a domicile.
     *
     * Il est dans la liste large — le serveur le rend, il est disponible —
     * et doit disparaitre de la liste reservable, parce qu'aucune offre de
     * la base locale ne porte son identifiant. C'est lui qui prouve que le
     * croisement sert a quelque chose : sans lui, un filtre qui ne filtre
     * rien passerait toutes les epreuves de ce groupe.
     */
    ProfesseurEnVitrine(
      teacherId: 'tch_sans_offre',
      firstName: 'Sekou',
      lastName: 'Cisse',
      fullName: 'Sekou Cisse',
      headline: 'Enseignant en Chimie',
      matieres: ['Chimie'],
      cycles: {'LYCEE'},
      score: 60,
      identiteVerifiee: false,
      anneesDExperience: 5,
      verifications: 0,
      misEnAvant: false,
      city: 'Conakry',
    ),
    ProfesseurEnVitrine(
      teacherId: 'tch_sans_cycle',
      firstName: 'Aissatou',
      lastName: 'Bah',
      fullName: 'Aissatou Bah',
      headline: 'Enseignante',
      matieres: ['Histoire'],
      cycles: {},
      score: 50,
      identiteVerifiee: false,
      anneesDExperience: 2,
      verifications: 0,
      misEnAvant: false,
      city: 'Conakry',
    ),
  ];
}
