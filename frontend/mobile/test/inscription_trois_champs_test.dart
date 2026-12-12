import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/domain/entities/onboarding_spec.dart';

/// L'inscription à trois informations, et ce qui vient juste après.
///
/// Choix du propriétaire du 08/12, option 1 :
///
/// ```
/// inscription (3 infos) → écrans essentiels → pop-up → accueil
///                              (ou rien)
/// ```
///
/// --- Ce que cette épreuve protège --------------------------------------
///
/// Deux choses, et la seconde est celle qui coûte.
///
/// La première est la demande elle-même : trois informations, pas quatre.
/// Elle se voit, donc elle se corrige.
///
/// La seconde ne se voit pas. Les questions repoussées alimentent
/// `attachTeacherProfile` et `attachLearner`, qui lisent les réponses du
/// parcours. Déplacer une question sans déplacer l'écriture lui donne des
/// réponses vides : elle n'écrit rien, et **rien ne lève**. C'est le défaut
/// du 04/10 — un professeur sans matières s'affiche chez les familles, son
/// onglet d'offres reste vide, aucune recherche par matière ne le trouve.
/// Inscrit, visible, introuvable.
void main() {
  OnboardingFlowSpec lire(String nom) => OnboardingFlowSpec.fromJson(
    jsonDecode(File('assets/onboarding/${nom}_onboarding.json').readAsStringSync())
        as Map<String, dynamic>,
  );

  group('L’inscription demande trois informations', () {
    test('ET PAS UNE DE PLUS', () {
      for (final nom in ['student', 'teacher', 'institution']) {
        final spec = lire(nom);
        final champs = [
          for (final etape in spec.etapesInscription(const {}))
            for (final champ in etape.fields) champ.id,
        ];

        // Le mot de passe n'est pas une information sur la personne : c'est de
        // quoi revenir. Les trois autres sont le nom, le prénom et le numéro —
        // ou, pour une école, son nom et celui de son responsable.
        final infos = champs.where((id) => id != 'password').toList();
        expect(
          infos.length,
          lessThanOrEqualTo(4),
          reason: '$nom demande ${infos.length} informations : $infos',
        );

        expect(champs, contains('phone'), reason: nom);
        expect(champs, contains('password'), reason: nom);
      }
    });

    test('et le téléphone s’arrête au même endroit que le site', () {
      /*
       * La frontière vit dans `shared/onboarding/<parcours>.json`, pas dans les
       * clients. Avant la v2, chacun portait sa copie du parcours et les deux
       * avaient déjà divergé : le web affichait une illustration que le mobile
       * ignorait, une question ajoutée d'un côté manquait de l'autre.
       *
       * Les deux fichiers comparés ici sont des copies générées par
       * `sync.mjs` depuis la même source. S'ils diffèrent, c'est que l'une des
       * deux a été éditée à la main.
       */
      for (final nom in ['student', 'teacher', 'institution']) {
        final mobile = File(
          'assets/onboarding/${nom}_onboarding.json',
        ).readAsStringSync();
        final web = File(
          '../web/public/data/${nom}_onboarding.json',
        ).readAsStringSync();

        final a = jsonDecode(mobile) as Map<String, dynamic>;
        final b = jsonDecode(web) as Map<String, dynamic>;
        expect(a['inscription'], b['inscription'], reason: nom);
        expect(a['essentiel'], b['essentiel'], reason: nom);
      }
    });
  });

  group('Les écrans essentiels', () {
    test('LE PROFESSEUR DÉCLARE SES MATIÈRES AVANT SON PREMIER ÉCRAN', () {
      /*
       * Le cas qui a motivé le choix du propriétaire. `offersInSubjects` rend
       * une liste vide sans matière : son écran est vide et personne ne le
       * trouve.
       *
       * Les classes avec, parce que les matières sont filtrées par elles
       * (`optionsFilter.field = level_ids`) : une liste de matières sans
       * classes choisies est vide. Et le niveau avant, parce que les classes
       * sont filtrées par lui. C'est la cascade du référentiel, pas une
       * préférence de mise en page — c'est aussi la raison pour laquelle il y
       * a trois écrans et non un.
       */
      final essentiels = lire('teacher').essentiel;
      expect(
        essentiels,
        containsAll(['cycles', 'levels', 'subjects']),
        reason: 'le professeur arrivera sur une liste d’offres vide',
      );
    });

    test('l’élève déclare sa classe', () {
      // Sans elle, le catalogue n'est pas filtré : il voit tout, mal trié.
      // Moins grave que le professeur introuvable, assez pour être posé tout
      // de suite.
      expect(lire('student').essentiel, contains('level_class'));
    });

    test('ET UNE ÉCOLE N’A AUCUNE QUESTION IMPOSÉE', () {
      /*
       * Zéro, et c'est un choix et non un oubli. Son type a un défaut côté
       * serveur (`type: entree.institutionType ?? 'SCHOOL'`) et son premier
       * écran ne dépend d'aucune réponse. Lui imposer une question ajouterait
       * une friction pour un problème qu'elle n'a pas.
       */
      expect(lire('institution').essentiel, isEmpty);
    });

    test('ils ne sont jamais aussi dans la complétion', () {
      // Une question posée deux fois se répond une fois, et la seconde écrase
      // la première — avec une réponse vide, si on a sauté le second écran.
      for (final nom in ['student', 'teacher', 'institution']) {
        final spec = lire(nom);
        final profil = spec.etapesProfil(const {}).map((e) => e.id).toSet();
        expect(
          profil.intersection(spec.essentiel.toSet()),
          isEmpty,
          reason: nom,
        );
      }
    });

    test('et ils viennent après l’inscription, jamais avant', () {
      // Une étape essentielle posée avant celle qui la filtre afficherait une
      // liste vide.
      for (final nom in ['student', 'teacher']) {
        final spec = lire(nom);
        final ordre = spec.steps.map((e) => e.id).toList();
        final dernierDeLInscription = spec.inscription
            .map(ordre.indexOf)
            .reduce((a, b) => a > b ? a : b);
        for (final e in spec.essentiel) {
          expect(
            ordre.indexOf(e),
            greaterThan(dernierDeLInscription),
            reason: '$nom : $e est posé avant la fin de l’inscription',
          );
        }
      }
    });
  });

  group('LES ÉCRITURES ONT SUIVI LES QUESTIONS', () {
    /*
     * L'épreuve qui compte. Déplacer une question sans déplacer l'écriture lui
     * donne des réponses vides : elle n'écrit rien, et rien ne lève.
     */
    test('la route d’inscription n’écrit plus que le compte', () {
      final routeur = File(
        'lib/presentation/router/app_router.dart',
      ).readAsStringSync();

      for (final appel in [
        'attachLearner',
        'attachTeacherProfile',
        'attachInstitutionNeeds',
        'attachDocuments',
      ]) {
        expect(
          routeur.contains('completion.$appel'),
          isFalse,
          reason:
              'la route d’inscription appelle $appel avec des réponses vides : '
              'il n’écrira rien, et rien ne lèvera',
        );
      }

      // Elle crée bien le compte, elle.
      expect(routeur, contains('completion.create(role, answers)'));
    });

    test('et les deux écrans qui les reçoivent les écrivent', () {
      final ecrans = File(
        'lib/presentation/screens/onboarding/completer_screen.dart',
      ).readAsStringSync();

      // L'écran essentiel écrit ce qu'il vient de collecter : la classe d'un
      // élève, les matières d'un professeur.
      expect(ecrans, contains('completion.attachLearner'));
      expect(ecrans, contains('completion.attachTeacherProfile'));
      // La complétion écrit le reste, dont les documents.
      expect(ecrans, contains('completion.attachDocuments'));
      expect(ecrans, contains('completion.attachInstitutionNeeds'));
    });
  });
}
