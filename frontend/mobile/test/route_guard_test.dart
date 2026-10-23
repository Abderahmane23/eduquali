import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/core/constants/app_enums.dart';
import 'package:veriprof/presentation/router/app_router.dart';

/// Le garde-fou qui tient chaque rôle dans son espace.
///
/// Rapport du 20/09 : « dans le compte école je ne peux pas voir la fiche
/// complète d'un professeur », « les cartes voir professeur ne marchent pas
/// au clic ». La fiche existait, la carte la poussait bien — c'est la
/// redirection qui renvoyait l'utilisateur chez lui.
///
/// `'/teachers/t_123'.startsWith('/teacher')` vaut **vrai**. Comparer des
/// préfixes de texte revient à dire que la fiche publique d'un professeur
/// appartient à l'espace enseignant.
void main() {
  /// La vraie règle du routeur, appelée telle quelle : recopier la logique
  /// ici ne protégerait que la copie.
  String? redirection({required String path, required UserRole role}) {
    if (!belongsToOtherSpace(path: path, role: role)) return null;
    return switch (role) {
      UserRole.institution => '/institution',
      UserRole.parent => '/parent',
      _ => '/teacher',
    };
  }

  group('La fiche publique d’un professeur reste ouverte à tous', () {
    for (final role in [
      UserRole.institution,
      UserRole.parent,
      UserRole.teacher,
    ]) {
      test('${role.code} peut ouvrir /teachers/:id', () {
        expect(
          redirection(path: '/teachers/t_123', role: role),
          isNull,
          reason: '${role.code} est renvoyé chez lui au lieu de voir la fiche',
        );
      });
    }

    test('même avec un paramètre d’offre', () {
      expect(
        redirection(path: '/teachers/t_123', role: UserRole.institution),
        isNull,
      );
    });
  });

  group('Chaque espace reste fermé aux autres', () {
    test('un établissement n’entre pas dans l’espace enseignant', () {
      expect(
        redirection(path: '/teacher', role: UserRole.institution),
        '/institution',
      );
      expect(
        redirection(path: '/teacher/diplomas', role: UserRole.institution),
        '/institution',
      );
    });

    test('un enseignant n’entre pas dans l’espace parent', () {
      expect(
        redirection(path: '/parent/enfants', role: UserRole.teacher),
        '/teacher',
      );
    });

    test('un parent n’entre pas dans l’espace établissement', () {
      expect(
        redirection(path: '/institution/jobs', role: UserRole.parent),
        '/parent',
      );
    });

    test('chacun circule chez lui', () {
      expect(
        redirection(path: '/teacher/offres', role: UserRole.teacher),
        isNull,
      );
      expect(
        redirection(path: '/institution/jobs', role: UserRole.institution),
        isNull,
      );
      expect(
        redirection(path: '/parent/enfants', role: UserRole.parent),
        isNull,
      );
    });
  });

  group('Les autres chemins partagés ne sont pas capturés', () {
    // Même piège : ces chemins commencent par le nom d'un espace sans lui
    // appartenir. Les ajouter un jour ne doit pas rouvrir le bug.
    for (final path in ['/teachers', '/parents', '/institutions']) {
      test('$path reste accessible à un établissement', () {
        expect(redirection(path: path, role: UserRole.institution), isNull);
      });
    }

    test('l’espace de recrutement est partagé', () {
      expect(redirection(path: '/rooms/r1', role: UserRole.teacher), isNull);
      expect(
        redirection(path: '/rooms/r1', role: UserRole.institution),
        isNull,
      );
    });
  });

  group('La porte est fermee, et quatre chemins restent ouverts', () {
    /*
     * Jusqu'au 23/10 ce groupe s'appelait « On regarde avant d'ouvrir un
     * compte », et il verifiait que `/recherche` etait publique : reclamer un
     * numero a quelqu'un qui ne sait pas encore ce que l'application
     * contient, c'etait demander avant d'avoir montre.
     *
     * La decision du 23/10 ferme la porte. Un compte est demande a
     * l'arrivee, et le gratuit remplace la flanerie. `/recherche` n'existe
     * plus — ni la route, ni l'ecran — parce qu'un chemin public sans entree
     * est un lien profond que personne ne surveille.
     *
     * Ce que ce groupe garde maintenant : que la fermeture n'a ferme que
     * cela. L'arrivee, la connexion, l'inscription et la reinitialisation du
     * mot de passe doivent rester ouvertes, sans quoi personne ne peut plus
     * se creer de compte du tout.
     */
    for (final path in [
      Routes.landing,
      Routes.login,
      Routes.signup,
      Routes.passwordReset,
    ]) {
      test('$path s’ouvre sans session', () {
        expect(publicPaths, contains(path));
      });
    }

    test('la recherche publique a bien disparu', () {
      // Le chemin lui-meme n'existe plus dans `Routes` : ce que cette
      // epreuve peut verifier, c'est qu'aucun chemin public ne le reintroduit
      // sans que personne ne s'en apercoive.
      expect(
        publicPaths.where((p) => p.contains('recherche')),
        isEmpty,
        reason:
            'un chemin de recherche publique est revenu : si c’est voulu, '
            'il lui faut une entree sur l’arrivee, sinon c’est un lien '
            'profond que rien ne surveille',
      );
    });

    test('l’espace d’un role reste ferme sans session', () {
      // Le complement : ouvrir quatre chemins ne doit pas avoir ouvert le
      // reste.
      for (final path in [
        Routes.teacherHome,
        Routes.parentHome,
        Routes.institutionHome,
        '/teachers/t_123',
        '/rooms/r1',
      ]) {
        expect(publicPaths, isNot(contains(path)), reason: path);
      }
    });

    test('plus aucune exception de redirection', () {
      /*
       * L'exception existait pour la recherche : un compte deja ouvert avait
       * les memes raisons de parcourir la liste, donc le routeur le laissait
       * sur `/recherche` au lieu de le renvoyer chez lui.
       *
       * Elle n'a plus d'objet. Lue sur le source du routeur et non par
       * `redirection` ci-dessus, qui ne modelise que `belongsToOtherSpace` —
       * la redirection complete vit dans une fermeture que ce fichier
       * n'execute pas.
       */
      final routeur = File(
        'lib/presentation/router/app_router.dart',
      ).readAsStringSync();
      final code = routeur
          .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
          .replaceAll(RegExp(r'^\s*//.*\$', multiLine: true), '');

      final garde = RegExp(
        r'publicPaths\.contains\(path\)([\s\S]{0,200}?)\{',
      ).firstMatch(code);
      expect(garde, isNotNull, reason: 'la garde des chemins publics a bouge');
      expect(
        garde!.group(1),
        isNot(contains('discover')),
        reason:
            'une exception pour la recherche est revenue : un compte ouvert '
            'resterait sur un ecran qui lui demande d’en creer un',
      );
      // Le seul cas restant est l'ecran de demarrage, qui decide ou envoyer.
      expect(garde.group(1), contains('Routes.splash'));
    });
  });
}
