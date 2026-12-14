import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/core/constants/app_constants.dart';
import 'package:veriprof/domain/usecases/subscription_rules.dart';

/// Les formules vendues, et ce qu'elles ouvrent.
///
/// Les valeurs viennent de `shared/formules/formules.json`, que lit aussi
/// l'epreuve jumelle du serveur (`backend/api/_lib/formules.test.ts`). Un
/// prix change d'un seul cote fait echouer l'autre : un ecran qui annonce
/// 100 000 GNF pendant que le serveur en demande 50 000 est pire qu'un
/// ecran sans prix — la personne decouvre l'ecart au moment de payer.
void main() {
  final partage =
      jsonDecode(File('../../shared/formules/formules.json').readAsStringSync())
          as Map<String, dynamic>;

  final formules = (partage['formules'] as List).cast<Map<String, dynamic>>();

  SubscriptionPlan parCode(String code) =>
      SubscriptionPlan.values.firstWhere((p) => p.code == code);

  Periode periodeDe(String nom) => switch (nom) {
    'jour' => Periode.jour,
    'quinzaine' => Periode.quinzaine,
    'mois' => Periode.mois,
    _ => Periode.jamais,
  };

  Ressource ressourceDe(String nom) => switch (nom) {
    'assistant' => Ressource.assistant,
    'direct' => Ressource.direct,
    _ => Ressource.cours,
  };

  test('les prix et les noms sont ceux du fichier partage', () {
    for (final attendue in formules) {
      final plan = parCode(attendue['code'] as String);
      // Le telephone peut porter un libelle a lui, et un seul le fait :
      // « Basic » pour le gratuit, parce que « Gratuit » a cote du titre de
      // l'assistant se lisait comme la promesse que l'assistant l'etait. La
      // difference est consignee dans le fichier partage, et elle ne porte
      // que sur un mot affiche — jamais sur un prix ni sur un quota.
      final attenduNom = attendue['nomMobile'] ?? attendue['nom'];
      expect(plan.label, attenduNom, reason: attendue['code'] as String);
      expect(
        plan.monthlyPriceGnf,
        attendue['prixGnf'],
        reason: attendue['code'] as String,
      );
    }
  });

  test('LES BORNES D’UN PRIX SAISI A LA MAIN', () {
    /*
     * A5. Elles vivaient a cinq endroits, et trois etaient faux : cet
     * ecran-ci ne posait aucun maximum sur un cours video, le site n'en
     * posait aucun sur une seance, et cet ecran-ci refusait le zero que le
     * serveur accepte.
     *
     * Ce que cela donnait : un professeur tape 5 000 000, l'ecran lui annonce
     * « il te revient 4 000 000 », puis le serveur refuse. Le chiffre affiche
     * etait faux au moment ou il rassurait.
     */
    final prix = partage['prix'] as Map<String, dynamic>;
    final video = prix['coursVideo'] as Map<String, dynamic>;
    final direct = prix['seanceEnDirect'] as Map<String, dynamic>;

    expect(AppConstants.prixCoursVideoMin, video['minGnf']);
    expect(AppConstants.prixCoursVideoMax, video['maxGnf']);
    expect(AppConstants.prixSeanceMin, direct['minGnf']);
    expect(AppConstants.prixSeanceMax, direct['maxGnf']);

    // Un cours offert fait venir du monde sur les suivants. Une seance en
    // direct coute une salle de visioconference a chaque fois.
    expect(AppConstants.prixCoursVideoMin, 0);
    expect(AppConstants.prixSeanceMin, greaterThan(0));
  });

  test('les quotas sont ceux du fichier partage', () {
    for (final attendue in formules) {
      final plan = parCode(attendue['code'] as String);
      final quotas = quotasDe(plan);
      final voulus = (attendue['quotas'] as Map).cast<String, dynamic>();

      for (final entree in voulus.entries) {
        final quota = quotas[ressourceDe(entree.key)]!;
        final voulu = (entree.value as Map).cast<String, dynamic>();
        expect(
          quota.max,
          voulu['max'],
          reason: '${attendue['code']}.${entree.key}.max',
        );
        expect(
          quota.periode,
          periodeDe(voulu['periode'] as String),
          reason: '${attendue['code']}.${entree.key}.periode',
        );
      }
    }
  });

  test('L’ESSAI OUVRE TOUT, ASSISTANT COMPRIS', () {
    /*
     * L'assistant gardait son plafond, parce que chaque question part chez
     * un fournisseur facturé au jeton. Le propriétaire a tranché le 12/12 :
     * « toutes les features doivent être disponibles sans jamais demander
     * de paiement ». Une règle qui souffre une exception n'est plus une
     * règle — elle devient une discussion au support, un compte à la fois.
     */
    expect(joursEssai, partage['joursEssai']);
    expect(joursDeRelance, partage['joursDeRelance']);
    expect(assistantParJour, partage['assistantParJour']);

    expect(quotasEssai[Ressource.assistant]!.max, isNull);
    expect(quotasEssai[Ressource.direct]!.max, isNull);
    expect(quotasEssai[Ressource.cours]!.max, isNull);

    // La relance doit tenir DANS l'essai : plus longue, elle demanderait de
    // souscrire dès le premier jour.
    expect(joursDeRelance, lessThan(joursEssai));
  });

  group('La relance des dix derniers jours', () {
    final creeLe = DateTime.utc(2026, 1, 1);
    // Cinq jours avant la fin des soixante.
    final dedans = DateTime.utc(2026, 2, 25, 10);

    test('elle part une fois, puis plus de la journée', () {
      /*
       * Un rappel qui revient à chaque ouverture se ferme sans se lire, et
       * on apprend le geste de le fermer avant même de l'avoir vu.
       */
      expect(
        relanceDue(
          plan: SubscriptionPlan.free,
          creeLe: creeLe,
          maintenant: dedans,
          derniereVue: null,
        ),
        isTrue,
      );
      expect(
        relanceDue(
          plan: SubscriptionPlan.free,
          creeLe: creeLe,
          maintenant: dedans,
          derniereVue: jourDe(dedans),
        ),
        isFalse,
      );
    });

    test('PAS AVANT LES DIX DERNIERS JOURS', () {
      // « Sans jamais demander de paiement » : cinquante jours sans rien.
      expect(
        relanceDue(
          plan: SubscriptionPlan.free,
          creeLe: creeLe,
          maintenant: DateTime.utc(2026, 1, 15),
          derniereVue: null,
        ),
        isFalse,
      );
    });

    test('ni après la fin, ni à quelqu’un qui paie', () {
      // Après : il n'y a plus rien à prolonger, et l'écran de blocage dit
      // déjà quoi faire. Qui paie : on en redemanderait à qui vient d'en
      // donner.
      expect(
        relanceDue(
          plan: SubscriptionPlan.free,
          creeLe: creeLe,
          maintenant: DateTime.utc(2026, 4, 1),
          derniereVue: null,
        ),
        isFalse,
      );
      expect(
        relanceDue(
          plan: SubscriptionPlan.pro,
          creeLe: creeLe,
          maintenant: dedans,
          derniereVue: null,
        ),
        isFalse,
      );
    });
  });

  group('L’essai', () {
    final inscription = DateTime.utc(2026, 10, 1, 10);

    test('dure soixante jours pleins', () {
      expect(dansLEssai(inscription, DateTime.utc(2026, 11, 29, 23)), isTrue);
      expect(dansLEssai(inscription, DateTime.utc(2026, 11, 30, 11)), isFalse);
    });

    test('un jour entame compte pour un jour entier', () {
      // Vingt-cinq heures restantes : deux jours, pas un.
      expect(
        joursDEssaiRestants(inscription, DateTime.utc(2026, 11, 29, 9)),
        2,
      );
      expect(
        joursDEssaiRestants(inscription, DateTime.utc(2026, 11, 29, 11)),
        1,
      );
      expect(joursDEssaiRestants(inscription, DateTime.utc(2026, 12, 20)), 0);
    });

    test('s’applique a un compte neuf, et cede ensuite au gratuit', () {
      final pendant = quotasEffectifs(
        plan: SubscriptionPlan.free,
        renouvelleLe: null,
        creeLe: inscription,
        maintenant: DateTime.utc(2026, 10, 3),
      );
      expect(pendant[Ressource.direct]!.max, isNull);

      final apres = quotasEffectifs(
        plan: SubscriptionPlan.free,
        renouvelleLe: null,
        creeLe: inscription,
        maintenant: DateTime.utc(2026, 12, 20),
      );
      expect(apres[Ressource.direct]!.max, 1);
      expect(apres[Ressource.cours]!.max, 1);
    });

    test('une formule payante sans echeance ne vaut rien', () {
      // Sinon il suffirait d'ecrire le plan dans la base locale du
      // telephone — qui est modifiable par qui tient l'appareil.
      final quotas = quotasEffectifs(
        plan: SubscriptionPlan.master,
        renouvelleLe: null,
        creeLe: DateTime.utc(2026, 1, 1),
        maintenant: DateTime.utc(2026, 10, 15),
      );
      expect(quotas[Ressource.direct]!.max, 1);
    });
  });

  test('un compteur absurde ne donne pas de quota en plus', () {
    expect(restantSur(const Quota(4, Periode.mois), -5), 4);
    expect(restantSur(const Quota(4, Periode.mois), 9), 0);
    expect(restantSur(const Quota(null, Periode.jamais), 9), isNull);
  });

  group('L’essai ouvre les fonctions payantes', () {
    /*
     * Quatre ecrans faisaient `allows(planEffectif, fonction)`. Or un compte
     * en essai n'a rien paye : sa formule effective est `free`, et
     * `allows(free, …)` est faux pour les cinq fonctions payantes. Des le
     * premier des soixante jours, l'assistant ouvrait sa feuille
     * d'abonnement, ecrire a un professeur repondait « fait partie du compte
     * Pro », les favoris aussi. L'essai ne servait a rien sur le telephone.
     */
    final creeLe = DateTime(2026, 10, 1, 8);
    final pendant = DateTime(2026, 10, 3, 10);
    final apres = DateTime(2026, 12, 20, 10);

    test('PENDANT L’ESSAI, LES CINQ FONCTIONS SONT OUVERTES', () {
      for (final fonction in PaidFeature.values) {
        expect(
          droitOuvert(
            plan: SubscriptionPlan.free,
            renouvelleLe: null,
            creeLe: creeLe,
            maintenant: pendant,
            feature: fonction,
          ),
          isTrue,
          reason: '$fonction est fermee pendant l’essai',
        );
        // Et c'est bien la difference avec l'ancienne porte.
        expect(allows(SubscriptionPlan.free, fonction), isFalse);
      }
    });

    test('et l’essai fini, elles se referment', () {
      for (final fonction in PaidFeature.values) {
        expect(
          droitOuvert(
            plan: SubscriptionPlan.free,
            renouvelleLe: null,
            creeLe: creeLe,
            maintenant: apres,
            feature: fonction,
          ),
          isFalse,
          reason: '$fonction reste ouverte apres l’essai',
        );
      }
    });

    test('une formule payee garde SES droits, pas ceux de l’essai', () {
      /*
       * Un compte Decouverte de deux jours est encore dans sa fenetre
       * d'essai. Il a pourtant CHOISI une formule : ce qu'il voit doit etre
       * ce qu'il a paye, sinon la mise en avant s'ouvrirait a lui pendant
       * soixante jours puis se refermerait sans qu'il ait rien change.
       */
      final echeance = DateTime(2026, 11, 1);
      expect(
        droitOuvert(
          plan: SubscriptionPlan.pro,
          renouvelleLe: echeance,
          creeLe: creeLe,
          maintenant: pendant,
          feature: PaidFeature.assistant,
        ),
        isTrue,
      );
      expect(
        droitOuvert(
          plan: SubscriptionPlan.pro,
          renouvelleLe: echeance,
          creeLe: creeLe,
          maintenant: pendant,
          feature: PaidFeature.promotion,
        ),
        isFalse,
      );
    });

    test('une formule expiree retombe sur l’essai s’il court encore', () {
      expect(
        droitOuvert(
          plan: SubscriptionPlan.pro,
          renouvelleLe: DateTime(2026, 10, 2),
          creeLe: creeLe,
          maintenant: DateTime(2026, 10, 20),
          feature: PaidFeature.promotion,
        ),
        isTrue,
      );
    });

    test('`formuleManquante` dit laquelle prendre, ou rien', () {
      expect(
        formuleManquante(
          plan: SubscriptionPlan.free,
          renouvelleLe: null,
          creeLe: creeLe,
          maintenant: pendant,
          feature: PaidFeature.promotion,
        ),
        isNull,
      );
      expect(
        formuleManquante(
          plan: SubscriptionPlan.free,
          renouvelleLe: null,
          creeLe: creeLe,
          maintenant: apres,
          feature: PaidFeature.promotion,
        ),
        SubscriptionPlan.master,
      );
    });
  });

  group('La commission sur la vente d’un cours', () {
    /*
     * Le taux vit à QUATRE endroits qui ne se parlent pas : ces constantes,
     * celles du Worker, et deux multiplications dans le site. Le 22/10,
     * trois disaient 0,20 et le quatrième portait un commentaire annonçant
     * « les constantes partagées » au-dessus d'un `* 0.8` tapé à la main.
     *
     * Rien ne les comparait. Un taux changé à un seul endroit donnerait un
     * professeur qui lit « il vous revient 35 000 » sur son téléphone et
     * « 40 000 » sur le site, pour la même vente — et c'est le serveur qui
     * tranche, donc les deux écrans peuvent avoir tort ensemble.
     */
    test('elle est celle du fichier partagé', () {
      expect(
        AppConstants.videoCourseCommission,
        partage['commissionVente'],
        reason:
            'le serveur tranche : si son taux diffère, les deux écrans '
            'peuvent avoir tort ensemble',
      );
    });

    test('le professeur touche ce que l’écran lui annonce', () {
      // 50 000 GNF à 20 % : 40 000 pour le professeur, 10 000 pour EduQuali.
      //
      // Écrit en clair plutôt que recalculé depuis la constante : une
      // épreuve qui refait le calcul avec la même constante ne vérifie rien.
      expect(AppConstants.videoCourseNet(50000), 40000);
    });

    test('la commission se prend SUR le prix, jamais en plus', () {
      // L'élève paie 50 000, pas 65 000. C'est la phrase que l'écran
      // affiche — « Le prix affiché à l'élève est celui que vous fixez » —
      // et elle doit rester vraie.
      for (final prix in [1, 7, 333, 12345, 99999, 50000]) {
        final net = AppConstants.videoCourseNet(prix);
        final part = prix - net;
        expect(net + part, prix, reason: 'prix $prix');
        expect(net, lessThanOrEqualTo(prix));
      }
    });
  });
}
