import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/core/constants/app_enums.dart';
import 'package:veriprof/presentation/widgets/ajout_rapide.dart';

/// Le bouton (+) du tableau de bord.
///
/// Demande du propriétaire du 07/12 : « bouton d'ajout (+) sur l'écran
/// principal du dashboard ».
///
/// --- Les trois façons de se tromper ici --------------------------------
///
///   1. une action qui mène à une route inexistante. Elle s'affiche très
///      bien, et c'est à l'appui qu'on tombe sur « Page introuvable » ;
///   2. un (+) posé là où il n'y a rien à créer — un bouton décoratif, que
///      la charte refuse ;
///   3. une action qui ramène à l'écran d'où l'on vient.
void main() {
  final routeur = File(
    'lib/presentation/router/app_router.dart',
  ).readAsStringSync();

  group('CHAQUE ACTION MÈNE QUELQUE PART', () {
    test('la route de chaque action est déclarée', () {
      /*
       * L'épreuve qui compte. Un `context.push('/cours/nouveau')` vers une
       * route absente ne lève pas à la construction : le bouton s'affiche,
       * la feuille s'ouvre, et c'est à l'appui qu'on arrive sur « Aucun
       * écran pour… ».
       *
       * On lit les chemins déclarés dans le routeur plutôt que de les
       * énumérer ici : une liste écrite deux fois finit par ne plus se
       * ressembler, et c'est justement le défaut que ce test surveille.
       */
      final declarees = RegExp(r"path:\s*(?:Routes\.(\w+)|'([^']+)')")
          .allMatches(routeur)
          .map((m) => m.group(1) ?? m.group(2))
          .whereType<String>()
          .toSet();

      // Les deux formes : une route déclarée par sa constante, et une route
      // déclarée par une chaîne. Les deux existent dans ce fichier.
      final valeurs = <String>{};
      for (final nom in declarees) {
        valeurs.add(nom);
        final trouve = RegExp(
          "static const $nom = '([^']+)'",
        ).firstMatch(routeur);
        if (trouve != null) valeurs.add(trouve.group(1)!);
      }

      final introuvables = <String>[];
      for (final entree in actionsParRole.entries) {
        for (final action in entree.value) {
          if (!valeurs.contains(action.route)) {
            introuvables.add(
              '${entree.key.code} → ${action.route} (${action.label})',
            );
          }
        }
      }

      expect(
        introuvables,
        isEmpty,
        reason:
            'une action du menu (+) mène à une route qui n’existe pas : la '
            'feuille s’ouvre, et c’est à l’appui qu’on tombe sur « Aucun '
            'écran pour… »\n${introuvables.join('\n')}',
      );
    });

    test('ET AUCUNE NE RAMÈNE À L’ÉCRAN D’OÙ L’ON VIENT', () {
      /*
       * Le bouton vit sur l'accueil de chaque rôle. Une entrée qui y renvoie
       * ferme la feuille et ne fait rien — et c'est le genre de défaut qui
       * passe une relecture, parce que « ça ne plante pas ».
       *
       * C'est arrivé en écrivant ce menu : « Une classe » pointait sur
       * `Routes.institutionHome`, le tableau de bord lui-même.
       */
      const accueils = {
        UserRole.teacher: '/teacher',
        UserRole.institution: '/institution',
      };

      for (final entree in actionsParRole.entries) {
        final accueil = accueils[entree.key];
        if (accueil == null) continue;
        for (final action in entree.value) {
          expect(
            action.route,
            isNot(accueil),
            reason:
                '${entree.key.code} : « ${action.label} » ramène au tableau '
                'de bord',
          );
        }
      }
    });
  });

  group('qui a un bouton, et qui n’en a pas', () {
    test('UN ÉLÈVE N’EN A PAS, ET C’EST UN CHOIX', () {
      /*
       * Il ne crée rien : il achète des cours, réserve des places, passe des
       * quiz. Un (+) sur son tableau serait un bouton décoratif, et la
       * charte les refuse.
       *
       * Écrit comme une épreuve et non comme une absence : sans elle,
       * quelqu'un ajouterait un jour trois entrées au hasard pour « remplir »
       * son tableau.
       */
      expect(
        actionsParRole[UserRole.student],
        isNull,
        reason: 'un élève s’est vu donner un bouton d’ajout : que crée-t-il ?',
      );
    });

    test('un compte d’exploitation non plus', () {
      expect(actionsParRole[UserRole.admin], isNull);
    });

    test('le professeur crée trois choses', () {
      expect(actionsParRole[UserRole.teacher], hasLength(3));
    });

    test('et le bouton ne paraît que sur l’accueil', () {
      /*
       * La demande dit « sur l'écran principal du dashboard ». Posé dans la
       * coquille sans condition, il recouvrirait le bouton d'envoi des
       * messages et celui de l'assistant — six onglets, un seul accueil.
       */
      for (final chemin in [
        'lib/presentation/screens/teacher/teacher_shell.dart',
        'lib/presentation/screens/institution/institution_shell.dart',
      ]) {
        final coquille = File(chemin).readAsStringSync();
        expect(
          coquille,
          contains('floatingActionButton: location =='),
          reason: '$chemin : le bouton paraît sur tous les onglets',
        );
      }
    });
  });

  group('ce que chaque entrée dit', () {
    test('un libellé, et ce que l’action produit', () {
      /*
       * « Un cours en direct » dit quoi ; « Quinze places, à une date » dit
       * ce qu'on obtient. Un menu d'actions sans cette seconde ligne force à
       * appuyer pour savoir, et on appuie sur la mauvaise.
       */
      for (final actions in actionsParRole.values) {
        for (final action in actions) {
          expect(action.label.length, greaterThan(3), reason: action.label);
          expect(action.detail.length, greaterThan(8), reason: action.label);

          // Un titre d'entrée tient sur une ligne de téléphone : au-delà de
          // 30 caractères il se coupe, et un libellé coupé ne dit plus rien.
          expect(
            action.label.length,
            lessThanOrEqualTo(30),
            reason: action.label,
          );
        }
      }
    });

    test('ET AUCUNE NE PROMET UN RÉSULTAT', () {
      /*
       * La règle de la charte : « promettre seulement ce qui est mesuré ».
       * Un menu de création ne peut promettre ni élève, ni vente, ni
       * réussite — il ne décide de rien de tout cela.
       */
      const interdits = [
        'gagne',
        'réussi',
        'facile',
        'rapide',
        'meilleur',
        'vendu',
      ];
      for (final actions in actionsParRole.values) {
        for (final action in actions) {
          final texte = '${action.label} ${action.detail}'.toLowerCase();
          for (final mot in interdits) {
            expect(
              texte,
              isNot(contains(mot)),
              reason: '« $mot » promet un résultat : ${action.label}',
            );
          }
        }
      }
    });
  });

  group('les deux clients', () {
    test('le téléphone ne propose rien que le site ignore pour un prof', () {
      /*
       * Les deux listes ne comptent PAS pareil, et c'est un fait du produit :
       * le site mène à `/configuration` pour créer une classe, et le
       * téléphone n'a aucun écran pour cela.
       *
       * Ce test constate donc l'écart au lieu de l'interdire, et il nomme la
       * seule chose qui doit rester vraie : les trois créations d'un
       * professeur sont les mêmes des deux côtés. C'est lui qui publie, et
       * c'est lui qui passerait d'un support à l'autre.
       */
      final site = File(
        '../web/src/components/AjoutRapide.tsx',
      ).readAsStringSync();

      for (final action in actionsParRole[UserRole.teacher]!) {
        // Le libellé, pas la route : les chemins diffèrent entre les deux
        // clients, les mots non.
        expect(
          site,
          contains(action.label),
          reason:
              'le site ne propose pas « ${action.label} » : les deux menus '
              'ont divergé',
        );
      }
    });
  });
}
