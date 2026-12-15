import 'dart:io';

import 'package:dio/dio.dart';
import 'package:drift/native.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/core/constants/app_constants.dart';
import 'package:veriprof/core/constants/app_enums.dart';
import 'package:veriprof/core/security/secure_store.dart';
import 'package:veriprof/data/local/database/app_database.dart';
import 'package:veriprof/data/remote/abonnement_api.dart';
import 'package:veriprof/data/remote/mot_de_passe_api.dart';
import 'package:veriprof/data/repositories/auth_repository.dart';
import 'package:veriprof/domain/usecases/achat.dart';
import 'package:veriprof/domain/usecases/subscription_rules.dart';
import 'package:veriprof/presentation/screens/billing/formule_page.dart';
import 'package:veriprof/presentation/screens/billing/subscription_sheet.dart';

/*
 * --- Pourquoi ces épreuves -------------------------------------------------
 *
 * Trois choses que le téléphone décidait seul, et qu'il ne décide plus.
 *
 *   1. **Sa formule.** Toucher « Illimité » dans la feuille d'abonnement
 *      l'écrivait dans la base locale, avec une échéance à un mois, sans
 *      paiement. Et rien ne lisait jamais le compte : une formule payée sur
 *      le site n'arrivait pas ici.
 *   2. **Qu'une formule est ouverte.** L'écran de paiement attend qu'elle
 *      soit posée sur le compte, pas que le paiement soit constaté.
 *   3. **Qui est le titulaire d'un compte.** « Mot de passe oublié » ouvrait
 *      la session du numéro tapé, sans preuve.
 *
 * Aucune des trois ne levait d'erreur. La première se lisait comme un
 * abonnement réussi.
 */

String _lire(String chemin) => File(chemin).readAsStringSync();

/// Le code sans ses commentaires : une épreuve qui cherche un nom ne doit pas
/// le trouver dans la phrase qui explique pourquoi il a été retiré.
String _sansCommentaires(String source) => source
    .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
    .replaceAll(RegExp(r'//[^\n]*'), '');

Iterable<File> _lesSources() => Directory('lib')
    .listSync(recursive: true)
    .whereType<File>()
    .where((f) => f.path.endsWith('.dart') && !f.path.endsWith('.g.dart'));

void main() {
  group('La formule ne se pose plus depuis le téléphone', () {
    test('UNE SEULE ÉCRITURE DE `plan`, ET C’EST LA COPIE DU SERVEUR', () {
      /*
       * La garde qui compte. `plan: Value(` est la forme sous laquelle Drift
       * écrit la formule d'un compte ; il n'y en a qu'une dans tout `lib/`,
       * dans la fonction qui recopie ce que le serveur a dit. Une seconde
       * écriture, où qu'elle soit, est un téléphone qui s'accorde une formule.
       */
      final ecritures = <String>[];
      for (final fichier in _lesSources()) {
        final code = _sansCommentaires(fichier.readAsStringSync());
        final combien = RegExp(r'\bplan: Value\(').allMatches(code).length;
        for (var i = 0; i < combien; i++) {
          ecritures.add(fichier.path.replaceAll(r'\', '/'));
        }
      }
      expect(ecritures, ['lib/data/repositories/auth_repository.dart']);

      final depot = _sansCommentaires(
        _lire('lib/data/repositories/auth_repository.dart'),
      );
      final copie = depot.substring(
        depot.indexOf('poserLaFormuleDuServeur('),
        depot.indexOf('Future<void> logout()'),
      );
      expect(copie, contains('plan: Value(plan)'));
      // Ce n'est pas un changement local à pousser.
      expect(copie, isNot(contains('dirty')));
    });

    test('`subscribe` a disparu, du dépôt comme de la session', () {
      final depot = _sansCommentaires(
        _lire('lib/data/repositories/auth_repository.dart'),
      );
      final session = _sansCommentaires(
        _lire('lib/presentation/providers/session_providers.dart'),
      );
      expect(depot, isNot(contains('subscribe(')));
      expect(session, isNot(contains('subscribe(')));
    });

    test('la feuille choisit, la page paie', () {
      final feuille = _sansCommentaires(
        _lire('lib/presentation/screens/billing/subscription_sheet.dart'),
      );
      // Elle rend la formule choisie, puis ouvre la page de paiement…
      expect(feuille, contains('showModalBottomSheet<SubscriptionPlan>'));
      expect(feuille, contains('FormulePage(formule: choisie)'));
      // …et ne parle plus à la session.
      expect(feuille, isNot(contains('sessionProvider')));

      final page = _sansCommentaires(
        _lire('lib/presentation/screens/billing/formule_page.dart'),
      );
      expect(page, contains('abonnementApiProvider'));
      // Le montant est DANS le bouton.
      expect(page, contains(r"'Payer ${Fmt.money(_prix)} par "));
      // Le prix n'est pas envoyé : le serveur le lit dans ses propres règles.
      final client = _sansCommentaires(
        _lire('lib/data/remote/abonnement_api.dart'),
      );
      final achat = client.substring(
        client.indexOf("'/abonnement'"),
        client.indexOf('Future<EtatDeLaFormule> etat'),
      );
      expect(achat, isNot(contains('amount')));
      expect(achat, isNot(contains('prix')));
    });

    test('la durée dite à l’écran est celle que le serveur pose', () {
      final serveur = _lire('../../backend/api/[[...route]].ts');
      final lu = RegExp(
        r'const JOURS_PAR_ACHAT = (\d+)',
      ).firstMatch(serveur)?.group(1);
      expect(lu, isNotNull, reason: 'JOURS_PAR_ACHAT introuvable');
      expect(joursParAchat, int.parse(lu!));
    });

    test('la ligne d’une formule se lit dans ses quotas', () {
      /*
       * La feuille vendait Découverte sous « Contact direct, messagerie et
       * favoris » : l'offre du 24/09. Composée depuis les quotas, la phrase
       * ne peut plus décrire autre chose que ce qui est vendu.
       */
      final decouverte = quotasDe(SubscriptionPlan.pro);
      final ligne = ceQuOuvre(SubscriptionPlan.pro);
      expect(ligne, contains('${decouverte[Ressource.cours]!.max} cours'));
      expect(ligne, contains('${decouverte[Ressource.direct]!.max} cours en'));
      expect(ligne, endsWith('par mois'));
      expect(ceQuOuvre(SubscriptionPlan.master), contains('sans limite'));
    });
  });

  group('Payé n’est pas posé', () {
    test('`PAID` SANS FORMULE POSÉE RESTE UNE ATTENTE', () {
      /*
       * Le serveur constate le paiement, PUIS pose la formule. Entre les
       * deux, le compte n'a rien de plus : annoncer « c'est ouvert » ferait
       * rouvrir un cours qui se refuserait.
       */
      expect(
        etatDeLaFormule(statut: 'PAID', posee: false),
        EtatDeLAchat.enAttente,
      );
      expect(etatDeLaFormule(statut: 'PAID', posee: true), EtatDeLAchat.paye);
      expect(
        etatDeLaFormule(statut: 'PENDING', posee: false),
        EtatDeLAchat.enAttente,
      );
    });

    test('un échec reste un échec', () {
      expect(
        etatDeLaFormule(statut: 'FAILED', posee: false),
        EtatDeLAchat.echoue,
      );
      expect(
        etatDeLaFormule(statut: 'CANCELLED', posee: false),
        EtatDeLAchat.echoue,
      );
    });

    test('l’état relu porte la date de fin', () {
      final etat = EtatDeLaFormule.fromJson({
        'id': 'a1',
        'status': 'PAID',
        'amount': 50000,
        'active': true,
        'paidAt': '2026-12-14T10:00:00.000Z',
        'renouvelleLe': '2027-01-13T10:00:00.000Z',
      });
      expect(etat.posee, isTrue);
      expect(etat.montant, 50000);
      expect(etat.renouvelleLe!.toUtc().day, 13);
      // Sans référence d'opérateur, l'identifiant de la demande en tient lieu.
      expect(etat.reference, 'a1');
    });
  });

  group('Ce que le serveur sait du compte', () {
    test('la formule écrite sur le compte, brute', () {
      final droits = DroitsDuCompte.fromJson({
        'formule': {'code': 'FREE'},
        'essai': {'enCours': false, 'joursRestants': 4, 'relance': true},
        'souscription': {
          'plan': 'PRO',
          'renouvelleLe': '2026-12-01T00:00:00.000Z',
          'creeLe': '2026-09-01T00:00:00.000Z',
        },
      });
      // `formule.code` dit FREE — la formule est échue — mais c'est la valeur
      // BRUTE qu'on recopie : « ta formule a pris fin le 1er » se calcule
      // dessus.
      expect(droits.plan, 'PRO');
      expect(droits.renouvelleLe!.toUtc().month, 12);
      expect(droits.creeLe!.toUtc().month, 9);
      expect(droits.joursDEssaiRestants, 4);
      expect(droits.relance, isTrue);
    });

    test('UN SERVEUR QUI NE DIT PAS LA FORMULE NE LA RETIRE PAS', () {
      /*
       * Un serveur plus ancien que l'application ne rend pas `souscription`.
       * Y lire « FREE » par défaut retirerait sa formule à quelqu'un qui l'a
       * payée, à chaque ouverture. Nul veut dire « garde ce que tu avais ».
       */
      final droits = DroitsDuCompte.fromJson({
        'formule': {'code': 'PRO'},
        'essai': {'joursRestants': 0, 'relance': false},
      });
      expect(droits.plan, isNull);

      final session = _sansCommentaires(
        _lire('lib/presentation/providers/session_providers.dart'),
      );
      expect(session, contains('if (plan == null) return;'));
    });

    test('la copie écrit la formule et la vraie date de création', () async {
      final db = AppDatabase.forTesting(NativeDatabase.memory());
      addTearDown(db.close);
      final depot = AuthRepository(db, SecureStore());

      await db
          .into(db.users)
          .insert(
            UsersCompanion.insert(
              id: 'u1',
              role: UserRole.institution.code,
              phone: '+224620000001',
            ),
          );

      final fin = DateTime(2027, 1, 13);
      final cree = DateTime(2026, 9, 1);
      final session = await depot.poserLaFormuleDuServeur(
        'u1',
        plan: 'MASTER',
        renouvelleLe: fin,
        creeLe: cree,
      );

      expect(session!.plan, 'MASTER');
      expect(session.planRenewsAt, fin);
      // La date du téléphone — aujourd'hui — est remplacée par la vraie.
      expect(session.creeLe, cree);

      final ligne = await (db.select(
        db.users,
      )..where((t) => t.id.equals('u1'))).getSingle();
      // Rien à pousser : la valeur vient d'en haut.
      expect(ligne.dirty, isFalse);

      // Et une formule échue redescend telle quelle : c'est le serveur qui
      // sait, y compris quand il retire.
      final apres = await depot.poserLaFormuleDuServeur(
        'u1',
        plan: 'FREE',
        renouvelleLe: null,
      );
      expect(apres!.plan, 'FREE');
      expect(apres.planRenewsAt, isNull);
      // Sans date fournie, celle qu'on avait reste.
      expect(apres.creeLe, cree);
    });

    test('la session demande la formule à chaque ouverture', () {
      final session = _sansCommentaires(
        _lire('lib/presentation/providers/session_providers.dart'),
      );
      // Les trois portes passent par `_ouvrir`, qui lance la lecture…
      expect(session, contains('unawaited(rafraichirLaFormule())'));
      expect(session, contains('_restore() => _ouvrir('));
      expect(session, contains('setSession(AuthSession session) => _ouvrir('));
      expect(session, contains('await _ouvrir(() => _auth.login('));
      // …sans la faire attendre : hors ligne, l'application s'ouvre aussi
      // vite sur sa copie locale.
      expect(session, isNot(contains('await rafraichirLaFormule()')));
    });

    test('le client lit ce que la route rend', () {
      /*
       * Les trois clés que le téléphone recopie doivent exister dans la
       * réponse du serveur. Une clé renommée d'un seul côté ne lèverait
       * rien : la formule resterait nulle, et « garde ce que tu avais »
       * s'appliquerait pour toujours.
       */
      final serveur = _lire('../../backend/api/[[...route]].ts');
      final route = serveur.substring(
        serveur.indexOf("app.get('/entitlements'"),
        serveur.indexOf("app.post('/entitlements/relance-vue'"),
      );
      expect(route, contains('souscription: {'));
      for (final cle in ['plan:', 'renouvelleLe:', 'creeLe:']) {
        expect(
          route.substring(route.indexOf('souscription: {')),
          contains(cle),
        );
      }
      final client = _lire('lib/data/remote/abonnement_api.dart');
      for (final cle in [
        "json['souscription']",
        "compte['plan']",
        "compte['renouvelleLe']",
        "compte['creeLe']",
        "periode['joursRestants']",
        "periode['relance']",
      ]) {
        expect(client, contains(cle));
      }
    });
  });

  group('Le rappel de fin d’essai', () {
    test('le titre dit le nombre de jours', () {
      expect(titreDeLaRelance(10), 'Votre essai se termine dans 10 jours');
      expect(titreDeLaRelance(2), 'Votre essai se termine dans 2 jours');
      // « dans 1 jours » se voit, et « 1 jour » en promet un entier.
      expect(titreDeLaRelance(1), 'Dernier jour de votre essai');
      expect(titreDeLaRelance(0), 'Dernier jour de votre essai');
    });

    test('la même phrase que sur le site', () {
      final site = _lire(
        '../web/src/components/RelanceEssai.tsx',
      ).replaceAll(RegExp(r'\s+'), ' ');
      expect(site, contains(phraseDeLaRelance));
    });

    test('il est monté à la racine, et dit qu’il a été vu', () {
      final racine = _sansCommentaires(_lire('lib/presentation/app.dart'));
      expect(racine, contains('ref.listen(droitsDuCompteProvider'));
      expect(racine, contains('montrerLaRelance('));
      // Une seconde réponse, partie avant que « vu » soit arrivé, ne le
      // remontre pas.
      expect(racine, contains('if (avant?.relance ?? false) return;'));

      final feuille = _sansCommentaires(
        _lire('lib/presentation/screens/billing/relance_essai.dart'),
      );
      // « vu » est dit quelle que soit la sortie : les deux boutons, et le
      // geste de fermer la feuille.
      expect('await vu();'.allMatches(feuille).length, 1);
      expect(
        feuille.indexOf('await vu();'),
        lessThan(feuille.indexOf('if (voir != true')),
      );
      // Deux réponses aimables.
      expect(feuille, contains("'Plus tard'"));
      expect(feuille, isNot(contains("'Non'")));
    });

    test('`relanceVue` ne lève jamais', () async {
      // Un rappel qui ne se marque pas vu reparaît une fois de plus : ce
      // n'est pas une erreur à montrer.
      final api = AbonnementApi(Dio(BaseOptions(baseUrl: '')));
      await expectLater(api.relanceVue(), completes);
    });
  });

  group('Une session ne s’ouvre plus sur un numéro', () {
    test('« MOT DE PASSE OUBLIÉ » N’OUVRE AUCUNE SESSION SANS PREUVE', () {
      /*
       * L'écran cherchait le numéro dans la base du téléphone et passait
       * l'identifiant trouvé à `openSessionFor`. Taper le numéro de quelqu'un
       * ouvrait son compte sur cet appareil.
       */
      final ecran = _sansCommentaires(
        _lire('lib/presentation/screens/auth/password_reset_screen.dart'),
      );
      expect(ecran, isNot(contains('openSessionFor')));
      expect(ecran, isNot(contains('setSession')));
      // Il demande un code, puis entre par la porte de tout le monde.
      expect(ecran, contains('.oublie('));
      expect(ecran, contains('.reinitialiser('));
      expect(ecran, contains('controleur.login('));

      final depot = _sansCommentaires(
        _lire('lib/data/repositories/auth_repository.dart'),
      );
      expect(depot, isNot(contains('requestPasswordReset')));
    });

    test('`openSessionFor` ne sert qu’à l’inscription', () {
      final appelants = <String>[];
      for (final fichier in _lesSources()) {
        final chemin = fichier.path.replaceAll(r'\', '/');
        if (chemin.endsWith('auth_repository.dart')) continue;
        if (_sansCommentaires(
          fichier.readAsStringSync(),
        ).contains('openSessionFor(')) {
          appelants.add(chemin);
        }
      }
      expect(appelants, ['lib/presentation/router/app_router.dart']);
    });

    test('un état inconnu ne promet pas de code', () {
      expect(CodeDemande.depuis('envoye'), CodeDemande.envoye);
      expect(CodeDemande.depuis('aucun-courriel'), CodeDemande.aucunCourriel);
      expect(CodeDemande.depuis('non-configure'), CodeDemande.nonConfigure);
      expect(CodeDemande.depuis('envoi-echoue'), CodeDemande.envoiEchoue);
      // Annoncer un code qui n'est pas parti fait attendre devant une boîte
      // vide.
      expect(CodeDemande.depuis(null), CodeDemande.envoiEchoue);
      expect(CodeDemande.depuis('autre'), CodeDemande.envoiEchoue);
      // Et l'échec dit que rien n'a changé.
      expect(
        CodeDemande.envoiEchoue.phrase,
        contains('Votre mot de passe n’a pas changé'),
      );
    });

    test('LES NUMÉROS À APPELER SONT LES VRAIS, ET CEUX DU SITE', () {
      /*
       * L'application portait « +224 000 00 00 00 » et une adresse en `.gn` :
       * des espaces réservés, dans une version déjà distribuée. Sans adresse
       * de secours, ces numéros sont la seule sortie d'un mot de passe oublié.
       */
      final site = _lire('../web/src/lib/contact.ts');
      for (final numero in AppConstants.supportPhones) {
        final national = numero.replaceAll(RegExp(r'\D'), '').substring(3);
        expect(national, matches(r'^6\d{8}$'));
        expect(site, contains("'$national'"));
      }
      expect(AppConstants.supportPhones.length, 3);
      expect(site, contains("'${AppConstants.supportEmail}'"));

      final connexion = _lire('../web/src/screens/Auth.tsx')
          .replaceAll(RegExp(r"'\s*\+\s*'"), '');
      for (final etat in [CodeDemande.aucunCourriel, CodeDemande.nonConfigure]) {
        expect(connexion, contains(etat.phrase));
      }
    });

    test('changer son mot de passe passe par le serveur d’abord', () {
      final page = _sansCommentaires(
        _lire('lib/presentation/screens/auth/changer_mot_de_passe_page.dart'),
      );
      final serveur = page.indexOf('.changer(actuel:');
      final local = page.indexOf('.setPassword(');
      expect(serveur, greaterThan(0));
      // L'empreinte locale ne suit qu'APRÈS : l'écrire seule donnerait deux
      // mots de passe pour un compte.
      expect(local, greaterThan(serveur));

      // Et la porte existe dans les trois profils.
      for (final profil in [
        'lib/presentation/screens/dashboards/teacher_profile_page.dart',
        'lib/presentation/screens/eleve/eleve_shell.dart',
        'lib/presentation/screens/institution/institution_shell.dart',
      ]) {
        expect(_lire(profil), contains('ChangerMotDePassePage()'));
      }
    });
  });
}
