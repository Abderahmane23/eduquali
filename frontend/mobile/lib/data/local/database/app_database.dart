import 'package:drift/drift.dart';
import 'package:drift_flutter/drift_flutter.dart';

import 'tables.dart';

part 'app_database.g.dart';

/// Base locale SQLite (§40).
///
/// Elle porte l'integralite des données necessaires au fonctionnement hors
/// ligne (§41) : profil, referentiel, offres telechargees, candidatures,
/// sessions de test, réponses, messages et file de synchronisation.
@DriftDatabase(
  tables: [
    Users,
    Teachers,
    Subjects,
    Levels,
    TeacherSubjects,
    TeacherLevels,
    TeacherDocuments,
    TeacherDiplomas,
    TeacherExperiences,
    TeacherCertifications,
    Institutions,
    Tests,
    TestQuestions,
    TestSessions,
    TestAnswers,
    Jobs,
    JobInvitations,
    Applications,
    RecruitmentRooms,
    Messages,
    // Les groupes : un cours en direct, un contrat. Les fils a deux restent
    // `Messages` ; le groupe s'ajoute a cote, il ne les remplace pas.
    ChatGroups,
    ChatMessages,
    Interviews,
    RecruitmentOffers,
    Contracts,
    Recruitments,
    TeacherReviews,
    RecruitmentEvents,
    Notifications,
    SyncQueue,
    AuditLogs,
    AppMeta,
    Students,
    TutoringServices,
    TutoringRequests,
    Favourites,
    CourseChapters,
    CourseItems,
    CourseComments,
    AiCourses,
    Filieres,
    TutoringSessions,
    WorkContracts,
    ContractPayments,
    VideoCourses,
    VideoLikes,
    CoursePurchases,
    Promotions,
    PaymentMethods,
  ],
)
class AppDatabase extends _$AppDatabase {
  AppDatabase() : super(_open());

  AppDatabase.forTesting(super.executor);

  @override
  int get schemaVersion => 33;

  @override
  MigrationStrategy get migration => MigrationStrategy(
    onCreate: (m) async {
      await m.createAll();
      await _createIndexes();
    },
    onUpgrade: (m, from, to) async {
      /*
       * v2 — module parent/élève et cours a domicile.
       *
       * `parents` et `children` sont ecrites en SQL litteral depuis le
       * 30/10 : leurs objets Drift ont disparu en v32, ou elles ont
       * fusionne en `students`. Un telephone encore en v1 doit pouvoir
       * monter jusqu'a v32, donc l'etape qui les cree doit survivre a la
       * disparition du code qui les decrivait.
       *
       * Le SQL est celui que Drift produisait alors. Il n'a pas a suivre
       * la forme d'aujourd'hui : v32 lit ces tables puis les supprime.
       */
      if (from < 2) {
        await customStatement(
          'CREATE TABLE IF NOT EXISTS parents ('
          'id TEXT NOT NULL PRIMARY KEY, '
          'user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE, '
          'city TEXT NULL, district TEXT NULL, address_line TEXT NULL, '
          'landmark TEXT NULL, notes TEXT NULL)',
        );
        await customStatement(
          'CREATE TABLE IF NOT EXISTS children ('
          'id TEXT NOT NULL PRIMARY KEY, '
          'parent_id TEXT NOT NULL REFERENCES parents (id) ON DELETE CASCADE, '
          'first_name TEXT NOT NULL, level_id TEXT NULL REFERENCES levels (id), '
          'school_name TEXT NULL, notes TEXT NULL)',
        );
        await m.createTable(tutoringServices);
        await m.createTable(tutoringRequests);
      }
      // v3 — fiche detaillee d'un etablissement (§19). Colonnes ajoutees une
      // par une : `addColumn` est la seule operation sure sur une base qui
      // contient deja des donnees.
      if (from < 3) {
        for (final column in [
          institutions.phoneAlt,
          institutions.website,
          institutions.foundedYear,
          institutions.ownership,
          institutions.academicSystem,
          institutions.degrees,
          institutions.specialties,
          institutions.facilities,
        ]) {
          await m.addColumn(institutions, column);
        }
      }
      // v4 — assistant IA : crédits et cours construits. Tables nouvelles,
      // donc sans risque pour les données existantes.
      if (from < 4) {
        await m.createTable(aiCourses);
      }
      // v5 — cycles scolaires : ne proposer que les matières du niveau
      // enseigné. Colonnes additives, sans risque sur des données existantes.
      if (from < 5) {
        await m.addColumn(subjects, subjects.cycles);
        await m.addColumn(levels, levels.cycle);
      }
      // v6 — disponibilite pour les cours a domicile.
      if (from < 6) {
        await m.addColumn(teachers, teachers.tutoringDays);
        await m.addColumn(teachers, teachers.tutoringSlots);
      }
      // v7 — fiche enfant complete : nom et matieres a soutenir.
      // SQL litteral : voir v2.
      if (from < 7) {
        await customStatement('ALTER TABLE children ADD COLUMN last_name TEXT');
        await customStatement(
          "ALTER TABLE children ADD COLUMN subject_ids TEXT NOT NULL DEFAULT ''",
        );
      }
      // v8 — export Word du cours, en plus de l'Excel deja enregistre.
      if (from < 8) {
        await m.addColumn(aiCourses, aiCourses.docxPath);
      }
      // v9 — localisation en cascade : region administrative et quartier.
      // La ville existante devient la prefecture (ou la commune a Conakry),
      // ce qui ne change rien aux donnees deja saisies.
      if (from < 9) {
        await m.addColumn(teachers, teachers.region);
        await m.addColumn(teachers, teachers.district);
        await m.addColumn(institutions, institutions.region);
        await m.addColumn(institutions, institutions.district);
        await customStatement('ALTER TABLE parents ADD COLUMN region TEXT');
      }
      // v10 — programme guineen : les en-tetes de cycle ne sont plus des
      // classes, et le lycee se decline en trois profils.
      if (from < 10) {
        await m.addColumn(levels, levels.grouping);
        await m.createTable(filieres);
        await customStatement(
          'ALTER TABLE children ADD COLUMN filiere_id TEXT REFERENCES filieres (id)',
        );
      }
      // v11 — seances de cours a domicile : l'accueil du parent montre la
      // derniere et les prochaines.
      if (from < 11) {
        await m.createTable(tutoringSessions);
      }
      // v12 — contrats et echeances : ce que chaque tableau de bord affiche.
      if (from < 12) {
        await m.createTable(workContracts);
        await m.createTable(contractPayments);
      }
      // v13 — catalogue de cours video et leurs achats.
      if (from < 13) {
        await m.createTable(videoCourses);
        await m.createTable(coursePurchases);
      }
      // v14 — promotions d'etablissement.
      if (from < 14) {
        await m.createTable(promotions);
      }
      // v15 — moyens de paiement enregistres, sans aucun secret.
      if (from < 15) {
        await m.createTable(paymentMethods);
      }
      // v16 — vues d'une fiche professeur, pour mesurer l'effet du boost.
      if (from < 16) {
        await m.addColumn(teachers, teachers.profileViews);
      }
      // v17 — conversations entre une famille et un professeur.
      //
      // `roomId` devient facultatif et `conversationId` apparait : un
      // message appartient desormais a l'un ou a l'autre. Rendre une colonne
      // facultative demande a SQLite de reecrire la table, ce que
      // `TableMigration` fait en conservant les lignes.
      if (from < 17) {
        await m.createTable(conversations);
        await m.alterTable(TableMigration(messages));
      }
      // v18 — l'abonnement mensuel. Il a remplace les credits en v20.
      if (from < 18) {
        await m.addColumn(users, users.plan);
        await m.addColumn(users, users.planRenewsAt);
      }
      // v19 — favoris. Table nouvelle, sans risque sur l'existant.
      if (from < 19) {
        await m.createTable(favourites);
      }
      // v20 — fin des credits (25/09).
      //
      // L'assistant, la mise en avant et la messagerie sont ouverts par
      // l'abonnement : il n'y a plus rien a decompter, donc plus rien a
      // tenir en grand livre. La table part, et avec elle la colonne de
      // cout sur les promotions.
      //
      // Retirer une colonne dans SQLite reecrit la table : `TableMigration`
      // le fait en conservant les lignes, ce qu'un `DROP` suivi d'un
      // `CREATE` ne ferait pas — les promotions deja en ligne doivent le
      // rester.
      //
      // Les deux operations sont du menage, et rien d'autre : le code ne
      // lit plus le grand livre, et `credit_cost` est `NOT NULL DEFAULT 0`,
      // donc une colonne qui resterait en place ne generait aucune
      // ecriture. Elles ne doivent donc jamais pouvoir couter un
      // demarrage — c'est exactement ce qu'on a vu le 25/09, un telephone
      // bloque sur le logo du lanceur. Le rattrapage est ici, au plus pres
      // de ce qu'on accepte de perdre.
      if (from < 20) {
        try {
          // La table n'existe plus dans le schema : on la nomme donc en SQL
          // plutot que par sa classe, qui a ete supprimee avec le reste.
          await customStatement('DROP TABLE IF EXISTS credit_ledger');
          await m.alterTable(TableMigration(promotions));
        } catch (_) {
          // Tant pis pour le menage : l'application s'ouvre.
        }
      }
      // v21 — de qui joindre pour verifier une experience (02/10).
      //
      // Deux colonnes facultatives, donc `addColumn` : aucune reecriture de
      // table, aucun risque sur les lignes existantes. C'est la seule
      // operation sure sur une base qui contient deja des donnees, et apres
      // la v20 je prefere ne pas toucher a une table en place.
      if (from < 21) {
        await m.addColumn(teacherExperiences, teacherExperiences.contactPhone);
        await m.addColumn(teacherExperiences, teacherExperiences.contactEmail);
      }
      // v22 — un etablissement peut ecrire a un professeur (02/10).
      //
      // `studentId` devient facultatif et `institutionId` apparait : un fil
      // appartient desormais a une famille **ou** a un etablissement. Rendre
      // une colonne facultative demande a SQLite de reecrire la table, ce que
      // `TableMigration` fait en conservant les lignes.
      //
      // Contrairement au menage de la v20, cette reecriture n'est pas
      // cosmetique : sans elle le code lit une colonne qui n'existe pas. Elle
      // n'est donc pas rattrapee — un echec ici doit se voir, et l'ecran de
      // demarrage le nommera.
      if (from < 22) {
        /*
         * La reecriture de `conversations` est partie d'ici le 31/10.
         *
         * Meme raison qu'en v31 : `TableMigration` recree a la forme
         * **d'aujourd'hui**, et `parent_id` y est devenue `student_id` en
         * v32. Un telephone venant d'avant la v22 demandait donc
         * `SELECT student_id` sur une table qui porte `parent_id`.
         *
         * Ce que cette etape apportait — `institution_id`, et un
         * `student_id` facultatif — la v32 l'apporte aussi, puisqu'elle
         * recree la meme table a la meme forme. Rien ne se perd, et plus
         * rien ne se casse en chemin.
         */
      }
      // v23 — chapitres, elements et commentaires d'un cours (02/10).
      //
      // Trois tables nouvelles : aucune reecriture, aucun risque sur
      // l'existant. Les cours deja enregistres gardent leur liste plate de
      // chemins dans `video_paths` : le depot de contenu s'en sert pour leur
      // reconstruire un chapitre a la premiere ouverture, faute de quoi un
      // eleve qui a paye trouverait un ecran vide.
      if (from < 23) {
        await m.createTable(courseChapters);
        await m.createTable(courseItems);
        await m.createTable(courseComments);
      }
      // v24 — l'inscription cesse de jeter ce qu'elle demande (04/10).
      //
      // Le parcours professeur exploitait 7 reponses sur 15, celui de
      // l'etablissement 8 sur 17. Ces colonnes sont les destinations qui
      // manquaient. Toutes additives et toutes avec un defaut vide : les
      // comptes deja crees restent valides, simplement sans ces reponses —
      // qu'ils n'avaient de toute facon jamais pu enregistrer.
      if (from < 24) {
        await m.addColumn(teachers, teachers.tutoringHours);
        await m.addColumn(teachers, teachers.workHours);
        await m.addColumn(teachers, teachers.serviceTypes);
        await m.addColumn(teachers, teachers.mobility);
        await m.addColumn(institutions, institutions.managerRole);
        await m.addColumn(institutions, institutions.neededSubjectIds);
        await m.addColumn(institutions, institutions.priorities);
        await m.addColumn(institutions, institutions.teacherLocation);
        await m.addColumn(institutions, institutions.workDays);
        await m.addColumn(institutions, institutions.workStart);
        await m.addColumn(institutions, institutions.workEnd);
        await m.addColumn(institutions, institutions.maxDistance);
        await m.addColumn(users, users.pendingPlan);
      }
      // v25 — les groupes de discussion (04/10).
      //
      // Deux tables nouvelles : aucune reecriture, aucun risque sur
      // l'existant. Les fils a deux (`conversations`) restent intacts et
      // continuent de servir — le premier contact, une question qui ne
      // regarde qu'une famille. Le groupe s'ajoute a cote.
      if (from < 25) {
        await m.createTable(chatGroups);
        await m.createTable(chatMessages);
      }
      // v26 — les directs d'un professeur (22/10).
      //
      // Deux colonnes facultatives sur une table en place, donc `addColumn` :
      // aucune reecriture, aucun risque sur les lignes existantes. C'est la
      // seule operation sure sur une base qui contient deja des donnees, et
      // c'est ce que la v21 avait deja retenu de la v20.
      //
      // Un professeur deja inscrit garde une fiche sans directs — il n'a
      // jamais pu repondre a la question. `liveSessionsPerWeek` reste `null`
      // chez lui, ce qui est bien « non repondu » et non « aucun direct ».
      if (from < 26) {
        await m.addColumn(teachers, teachers.liveDays);
        await m.addColumn(teachers, teachers.liveSessionsPerWeek);
      }
      // v27 — le tarif d'une offre devient un intervalle (22/10).
      //
      // Une colonne facultative de plus, donc `addColumn` : `hourly_rate`
      // reste et devient le plancher. Renommer reecrirait la table, ce que
      // la v20 a appris a ne plus faire.
      //
      // Une offre deja publiee garde son prix unique — c'est ce que veut
      // dire un plafond absent, et c'est une reponse valable pour qui ne
      // negocie pas. Rien a rattraper.
      if (from < 27) {
        await m.addColumn(tutoringServices, tutoringServices.hourlyRateMax);
      }
      // v28 — les compteurs d'une video (23/10).
      //
      // Quatre colonnes facultatives, toutes a zero : un cours deja
      // telecharge les prend a zero et la synchronisation les remplit. Rien
      // a rattraper, et rien a reecrire.
      //
      // `created_at`, dont le classement a besoin, n'est PAS la : le mixin
      // `SyncableTable` le pose sur toutes les tables depuis toujours, et la
      // requete du catalogue l'ordonne deja dessus. L'ajouter ici l'aurait
      // declare deux fois, nullable d'un cote et non nul de l'autre.
      if (from < 28) {
        for (final column in [
          videoCourses.viewCount,
          videoCourses.likeCount,
          videoCourses.shareCount,
          videoCourses.commentCount,
        ]) {
          await m.addColumn(videoCourses, column);
        }
      }
      // v29 — le cache des messages de groupe (27/10).
      //
      // `chatMessages` existait depuis la v25 et **personne n'ecrivait
      // dedans** : l'ecran de groupe gardait ses messages dans un tableau en
      // memoire, rempli par l'API. On quittait l'ecran, tout etait perdu ; on
      // revenait, cinquante messages repartaient sur le reseau.
      //
      // Deux colonnes facultatives, donc `addColumn` : aucune reecriture,
      // aucun risque sur les lignes existantes — et il n'y en avait aucune.
      if (from < 29) {
        await _ajouterSiAbsente(m, chatMessages, chatMessages.clientId);
        await _ajouterSiAbsente(m, chatMessages, chatMessages.assignmentId);
      }
      // v30 — le curseur de lecture en delta (27/10).
      //
      // `seq` par defaut a zero, donc les lignes deja en cache repartent d'un
      // curseur nul : le premier tour relit la conversation une fois, puis
      // tous les suivants sont des deltas. C'est le bon compromis — renumeroter
      // du cache local n'aurait aucun sens, les numeros viennent du serveur.
      if (from < 30) {
        await _ajouterSiAbsente(m, chatMessages, chatMessages.seq);
      }
      /*
       * =================================================================
       * v31 — les suppressions se comportent comme celles du serveur
       * =================================================================
       *
       * Les cinquante-six cles etrangeres ci-dessous n'avaient **aucune
       * action de suppression**, la ou Postgres porte `on delete cascade` ou
       * `on delete set null`.
       *
       * Ce que cela donnait, et qui est arrive : supprimer un cours video
       * emportait ses chapitres sur le serveur et **levait
       * `SQLITE_CONSTRAINT_FOREIGNKEY` (787) au lancement** sur le telephone.
       * Le nettoyage du contenu de demonstration tournait dans la
       * transaction du semis, donc l'echec annulait tout le referentiel, le
       * drapeau n'etait jamais ecrit, et le lancement suivant refaisait la
       * meme chose. Un etat qui ne se repare pas tout seul.
       *
       * `npm run check:cascades` compare desormais les deux schemas colonne
       * par colonne, et dit zero.
       *
       * --- Pourquoi une reecriture de table, et pourquoi c'est sur ------
       *
       * Une action de suppression fait partie de la **definition** de la
       * table en SQLite : aucun `ALTER TABLE` ne la change. Drift recree donc
       * la table depuis la definition Dart courante et recopie les lignes
       * — c'est ce que fait `TableMigration`.
       *
       * Les cles etrangeres sont **inactives** pendant `onUpgrade` : SQLite
       * les laisse a OFF par connexion, et c'est `beforeOpen` qui les allume,
       * apres. Les trente-six reecritures peuvent donc se faire dans
       * n'importe quel ordre sans qu'une reference intermediaire bloque.
       *
       * ⚠ Une reecriture ratee ne leve pas : elle rend une table **vide**.
       * C'est pourquoi `migration_v31_test.dart` part d'une base v30 remplie
       * et verifie que les lignes sont encore la — un test sur une base
       * neuve passerait quoi qu'il arrive, puisqu'il n'y a rien a perdre.
       */
      if (from < 31) {
        /*
         * --- Cinq tables ne sont PAS dans cette liste (31/10) -------
         *
         * `students`, `conversations`, `tutoring_requests`,
         * `course_purchases` et `work_contracts` en sont sorties, et il
         * faut qu'elles y restent.
         *
         * `TableMigration` recree une table **a la forme d'aujourd'hui**,
         * puis recopie colonne par colonne **par nom**. Ces cinq-la ont
         * change de forme en v32 : `parents` est devenue `students`, et
         * `parent_id` est devenue `student_id` sur les quatre autres.
         *
         * Les recreer ici demandait donc :
         *
         *     SELECT "student_id" FROM "conversations"
         *
         * sur une table qui porte encore `parent_id`. C'est l'erreur qui a
         * empeche l'APK 1.24.0+29 de s'ouvrir, et elle ne frappait que les
         * telephones venant d'une version **anterieure a la v31** : une
         * base deja en v31 saute cette etape, donc la suite d'epreuves,
         * qui partait de la v31, ne la voyait pas.
         *
         * Ce qu'elles perdent a sortir d'ici : rien. La v32 les recree
         * juste apres, a la meme forme d'aujourd'hui — donc avec les
         * memes actions de suppression — et avec le `columnTransformer`
         * qui sait d'ou vient `student_id`.
         */
        for (final table in <TableInfo<Table, dynamic>>[
          teachers,
          teacherSubjects,
          teacherLevels,
          teacherDocuments,
          teacherDiplomas,
          teacherExperiences,
          teacherCertifications,
          testQuestions,
          testSessions,
          testAnswers,
          jobs,
          jobInvitations,
          applications,
          recruitmentRooms,
          // Ajoutee apres coup : `messages.room_id` et
          // `messages.conversation_id` etaient deja coupees sur deux lignes
          // avant la correction, donc la lecture ligne-par-ligne de
          // `check:cascades` ne les avait pas vues. C'est son plancher de
          // lecture — « 14 references au lieu de 70 » — qui l'a dit.
          messages,
          interviews,
          recruitmentOffers,
          contracts,
          recruitments,
          teacherReviews,
          tutoringServices,
          favourites,
          aiCourses,
          chatMessages,
          paymentMethods,
          promotions,
          videoCourses,
          courseChapters,
          courseComments,
          contractPayments,
          tutoringSessions,
        ]) {
          await m.alterTable(TableMigration(table));
        }
      }

      /*
       * --- v32 : l'eleve a son compte -------------------------------
       *
       * `parents` devient `students` et recoit ce que `children` portait ;
       * `children` disparait. Cote serveur, c'est 0064.
       *
       * --- Pourquoi une recreation et pas un `ALTER TABLE RENAME` ------
       *
       * Les deux auraient marche pour la table elle-meme. Ce qui ne marche
       * pas, c'est le reste : quatre tables pointent vers elle
       * (`conversations`, `tutoring_requests`, `course_purchases`,
       * `work_contracts`), et une cle etrangere SQLite fait partie de la
       * **definition de la table qui la porte**. Aucun `ALTER TABLE` ne la
       * change — il faut recreer chacune d'elles.
       *
       * `TableMigration` recree a la forme d'aujourd'hui et recopie ce qui
       * existe, colonne par colonne, par nom. C'est pour cela que
       * `parent_id` -> `student_id` est donne en `columnTransformer` : sans
       * lui, la colonne nouvelle est nommee differemment de l'ancienne,
       * donc Drift la laisse vide et **les achats perdent leur acheteur**
       * en silence.
       *
       * --- Ce que ce telephone perd -----------------------------------
       *
       * Les prenoms des enfants declares localement. Ils n'ont plus de
       * place : l'eleve porte le nom de son compte. Un seul telephone
       * utilise l'application aujourd'hui, et c'est le telephone d'essai.
       */
      if (from < 32) {
        /// Une table existe-t-elle dans cette base ?
        ///
        /// `parents` et `children` devraient etre la depuis la v2. Mais une
        /// base peut arriver ici sans elles — un instantane d'epreuve monte
        /// a la main, une v2 qui n'a jamais tourne. Sans ce controle, la
        /// migration echouait sur `no such table: parents` et
        /// **l'application ne s'ouvrait plus**.
        Future<bool> existe(String nom) async {
          final r = await customSelect(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1",
            variables: [Variable<String>(nom)],
          ).get();
          return r.isNotEmpty;
        }

        final avaitParents = await existe('parents');
        final avaitChildren = await existe('children');

        // 1. La table du compte, sous son nouveau nom, avec ce que la
        //    fiche enfant portait. Les colonnes venues de `children`
        //    restent vides : elles etaient sur une autre ligne.
        await m.createTable(students);
        if (avaitParents) {
          await customStatement(
            'INSERT INTO students (id, user_id, region, city, district, '
            'address_line, landmark, notes, subject_ids) '
            'SELECT id, user_id, region, city, district, address_line, '
            "landmark, notes, '' FROM parents",
          );
        }

        // 2. Ce que l'unique enfant d'un compte portait monte sur l'eleve.
        //    Le premier par `rowid` et non un choix au hasard : la
        //    migration doit rendre le meme resultat si on la rejoue.
        if (avaitChildren) {
          await customStatement(
            'UPDATE students SET '
            'level_id = (SELECT c.level_id FROM children c '
            '  WHERE c.parent_id = students.id '
            '  ORDER BY c.rowid LIMIT 1), '
            'filiere_id = (SELECT c.filiere_id FROM children c '
            '  WHERE c.parent_id = students.id '
            '  ORDER BY c.rowid LIMIT 1), '
            'school_name = (SELECT c.school_name FROM children c '
            '  WHERE c.parent_id = students.id '
            '  ORDER BY c.rowid LIMIT 1), '
            "subject_ids = COALESCE((SELECT c.subject_ids FROM children c "
            '  WHERE c.parent_id = students.id '
            "  ORDER BY c.rowid LIMIT 1), '')",
          );
        }

        // 3. Les quatre tables qui pointaient vers `parents`. Recreees
        //    pour que leur cle etrangere vise `students`, et leur colonne
        //    renommee au passage.
        for (final table in <TableInfo<Table, dynamic>>[
          conversations,
          tutoringRequests,
          coursePurchases,
          workContracts,
        ]) {
          // `parent_id` n'est pas sur toutes ces tables a toutes les
          // versions : `conversations` ne l'a recue qu'en v22. Demander sa
          // copie sans regarder produisait un `SELECT parent_id` sur une
          // table qui ne l'a pas, la migration echouait, et l'application
          // ne s'ouvrait plus.
          final colonnes = await customSelect(
            'PRAGMA table_info(${table.actualTableName})',
          ).get();
          final avaitParentId = colonnes.any(
            (c) => c.read<String>('name') == 'parent_id',
          );

          await m.alterTable(
            TableMigration(
              table,
              columnTransformer: avaitParentId
                  ? {
                      table.columnsByName['student_id']!:
                          const CustomExpression<String>('parent_id'),
                    }
                  : const {},
            ),
          );
        }

        // 4. Et les deux tables d'avant s'en vont.
        await customStatement('DROP TABLE IF EXISTS children');
        await customStatement('DROP TABLE IF EXISTS parents');
      }

      // v33 — les coeurs sur les cours video (08/11).
      //
      // Table nouvelle : `createTable` ne touche rien de ce qui existe,
      // et aucune etape anterieure ne la recree — c'est la regle que
      // `migration_formes_test.dart` garde depuis le plantage du 31/10.
      if (from < 33) {
        await m.createTable(videoLikes);
      }

      await _createIndexes();
    },
    beforeOpen: (details) async {
      // Les cles etrangeres ne sont pas actives par defaut dans SQLite.
      await customStatement('PRAGMA foreign_keys = ON');
    },
  );

  /// Ajoute une colonne, **sauf si elle est deja la**.
  ///
  /// --- Pourquoi ce detour, qui n'est pas un contournement -------------
  ///
  /// `createTable` dans une migration cree la forme **d'aujourd'hui**, pas
  /// celle du jour ou l'etape a ete ecrite. Donc :
  ///
  ///   * un appareil qui a tourne en v25 a un `chat_messages` **sans**
  ///     `client_id` : la v29 doit l'ajouter ;
  ///   * un rejeu de toutes les migrations depuis la v19 — ce que fait
  ///     `migration_v20_test` — passe par la v25, qui recree la table avec
  ///     **toutes** ses colonnes d'aujourd'hui : la v29 n'a plus rien a
  ///     ajouter, et `addColumn` leve `duplicate column name`.
  ///
  /// Les deux situations sont legitimes, et la condition est la seule reponse
  /// correcte aux deux. Sans elle, il faudrait choisir entre une migration
  /// qui casse sur un vrai telephone et une epreuve qu'on desactive.
  Future<void> _ajouterSiAbsente(
    Migrator m,
    TableInfo<Table, dynamic> table,
    GeneratedColumn<Object> colonne,
  ) async {
    final lignes = await customSelect(
      "SELECT 1 FROM pragma_table_info('${table.actualTableName}') "
      'WHERE name = ?',
      variables: [Variable<String>(colonne.name)],
    ).get();
    if (lignes.isEmpty) await m.addColumn(table, colonne);
  }

  /// Index alignes sur les filtres de recherche les plus frequents (§21).
  Future<void> _createIndexes() async {
    const statements = [
      'CREATE INDEX IF NOT EXISTS idx_teacher_subjects_subject '
          'ON teacher_subjects (subject_id)',
      'CREATE INDEX IF NOT EXISTS idx_teacher_levels_lookup '
          'ON teacher_levels (subject_id, level_id)',
      'CREATE INDEX IF NOT EXISTS idx_certifications_lookup '
          'ON teacher_certifications (subject_id, level_id, score)',
      'CREATE INDEX IF NOT EXISTS idx_jobs_status '
          'ON jobs (status, published_at)',
      'CREATE INDEX IF NOT EXISTS idx_jobs_subject ON jobs (subject_id, city)',
      'CREATE INDEX IF NOT EXISTS idx_tutoring_lookup '
          'ON tutoring_services (active, subject_id, city)',
      'CREATE INDEX IF NOT EXISTS idx_tutoring_teacher '
          'ON tutoring_services (teacher_id)',
      'CREATE INDEX IF NOT EXISTS idx_applications_teacher '
          'ON applications (teacher_id, status)',
      'CREATE INDEX IF NOT EXISTS idx_applications_job '
          'ON applications (job_id, status)',
      'CREATE INDEX IF NOT EXISTS idx_messages_room ON messages (room_id, sent_at)',
      'CREATE INDEX IF NOT EXISTS idx_answers_session ON test_answers (session_id)',
      'CREATE INDEX IF NOT EXISTS idx_sync_status ON sync_queue (status, created_at)',
      'CREATE INDEX IF NOT EXISTS idx_notifications_user '
          'ON notifications (user_id, read, created_at)',
    ];
    for (final statement in statements) {
      await customStatement(statement);
    }
  }

  // --- Metadonnees internes (curseur de synchronisation, version du seed).

  Future<String?> readMeta(String key) async {
    final row = await (select(
      appMeta,
    )..where((t) => t.key.equals(key))).getSingleOrNull();
    return row?.value;
  }

  Future<void> writeMeta(String key, String value) => into(
    appMeta,
  ).insertOnConflictUpdate(AppMetaCompanion.insert(key: key, value: value));

  Future<void> deleteMeta(String key) =>
      (delete(appMeta)..where((t) => t.key.equals(key))).go();

  /// Journalise une action sans donnée sensible (§51).
  Future<void> audit({
    required String action,
    String? actorId,
    String? entity,
    String? entityId,
    String? metadata,
  }) => into(auditLogs).insert(
    AuditLogsCompanion.insert(
      action: action,
      actorId: Value(actorId),
      entity: Value(entity),
      entityId: Value(entityId),
      metadata: Value(metadata),
    ),
  );

  /// Efface les données de session sans toucher au referentiel embarque.
  Future<void> clearUserData() async {
    // L'ordre suit les dependances de cles etrangeres : les tables filles
    // sont videes avant leurs parents.
    const statements = [
      'DELETE FROM test_answers',
      'DELETE FROM test_sessions',
      'DELETE FROM messages',
      'DELETE FROM interviews',
      'DELETE FROM contracts',
      'DELETE FROM recruitment_offers',
      'DELETE FROM teacher_reviews',
      'DELETE FROM recruitments',
      'DELETE FROM recruitment_events',
      'DELETE FROM recruitment_rooms',
      'DELETE FROM applications',
      'DELETE FROM job_invitations',
      'DELETE FROM notifications',
      'DELETE FROM teacher_certifications',
      'DELETE FROM teacher_experiences',
      'DELETE FROM teacher_diplomas',
      'DELETE FROM teacher_documents',
      'DELETE FROM teacher_levels',
      'DELETE FROM teacher_subjects',
      'DELETE FROM sync_queue',
    ];

    await transaction(() async {
      for (final statement in statements) {
        await customStatement(statement);
      }
    });
  }
}

QueryExecutor _open() => driftDatabase(name: 'veriprof');
