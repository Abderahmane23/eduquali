import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Le barrage de l'essentiel, et ses portes.
///
/// Demande du propriétaire du 08/12 : que l'écran essentiel soit un vrai
/// barrage et non seulement un passage. Quelqu'un qui fermait l'application
/// dessus arrivait sur un produit vide — liste d'offres vide pour un
/// professeur, catalogue non filtré pour un élève — sans rien qui lui dise
/// pourquoi.
///
/// --- Les deux façons de se tromper ici ---------------------------------
///
/// Elles sont symétriques, et la seconde est la pire.
///
///   * **Pas assez de barrage** : l'écran se saute, et on retombe sur le
///     produit vide. C'est l'état qu'on quitte.
///   * **Trop de barrage** : quelqu'un se retrouve enfermé dehors de son
///     propre compte. Il ne peut plus se déconnecter, ni lire son numéro, ni
///     payer. Il désinstalle.
///
/// Ce fichier tient les deux bords.
void main() {
  final routeur = File(
    'lib/presentation/router/app_router.dart',
  ).readAsStringSync();

  /// Le routeur, commentaires retirés.
  ///
  /// Sinon deux de ces épreuves seraient vertes en lisant leur propre
  /// justification : les commentaires du barrage nomment `essentielRepondu`,
  /// `Routes.essentiel` et les trois portes.
  final nu = routeur
      .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
      .replaceAll(RegExp(r'^\s*//.*$', multiLine: true), '');

  group('LE BARRAGE EXISTE', () {
    test('la redirection renvoie à l’écran essentiel', () {
      expect(
        nu,
        contains('!session.essentielRepondu'),
        reason:
            'l’écran essentiel n’est plus qu’un passage : quelqu’un qui le '
            'ferme arrive sur un produit vide',
      );
      expect(nu, contains('return Routes.essentiel;'));
    });

    test('et il se juge sur un fait, pas sur un drapeau', () {
      /*
       * `essentielRepondu` est déduit de ce qui existe — une matière
       * déclarée, une classe renseignée. Une colonne `essentials_done`
       * aurait suffi, et aurait pu mentir : posée à vrai le jour de
       * l'inscription, elle resterait vraie après qu'un professeur a
       * supprimé sa dernière matière, et elle l'enverrait sur un écran vide
       * en lui disant que tout va bien.
       */
      final auth = File(
        'lib/data/repositories/auth_repository.dart',
      ).readAsStringSync().replaceAll(RegExp(r'///.*$', multiLine: true), '');

      expect(auth, contains('_aUneMatiere'));
      expect(auth, contains('parent?.levelId != null'));
      expect(
        auth.contains('essentials_done') || auth.contains('essentialsDone'),
        isFalse,
        reason: 'un drapeau stocké est revenu : il mentira',
      );
    });
  });

  group('MAIS IL A DES PORTES', () {
    /*
     * L'épreuve qui protège contre moi-même. Un barrage sans porte enferme
     * quelqu'un dehors de son propre compte, et c'est une panne dont il ne
     * sort pas : il ne peut ni se déconnecter, ni vérifier qui il est, ni
     * payer.
     */
    /*
     * Sans `expect` ici : un `expect` pose dans le corps d’un `group`
     * s’execute a la DECLARATION, hors de tout test, et le fichier entier
     * echoue au chargement — « Some tests failed » sans qu’aucun test ait
     * tourne. L’absence de la liste se dit donc par une chaine vide, et
     * chaque epreuve tombe alors sur son propre message.
     */
    final debut = nu.indexOf('bool _passeLeBarrage(String path) =>');
    final garde = debut < 0
        ? ''
        : nu.substring(debut, nu.indexOf(';', debut));

    test('l’écran essentiel lui-même, sinon la redirection boucle', () {
      // Sans cette porte, la redirection renvoie à l'écran essentiel depuis
      // l'écran essentiel : la navigation tourne en rond et l'application se
      // fige.
      expect(garde, contains('Routes.essentiel'));
    });

    test('la suite du même parcours', () {
      expect(garde, contains('Routes.comptePret'));
      expect(garde, contains('Routes.completerLeProfil'));
    });

    test('LE PROFIL DES TROIS RÔLES', () {
      // On y lit son numéro, on y change son mot de passe, et on s'y
      // déconnecte. Un compte dont on ne veut plus doit se quitter.
      expect(garde, contains('Routes.teacherProfile'));
      expect(garde, contains('Routes.eleveProfile'));
      expect(garde, contains('Routes.institutionProfile'));
    });

    test('ET LE PAIEMENT, JAMAIS BLOQUÉ', () {
      expect(garde, contains('Routes.paymentMethods'));
      expect(garde, contains('Routes.payments'));
    });

    test('la liste reste courte', () {
      /*
       * Chaque entrée est une porte dans un barrage, et une porte de trop le
       * vide de son sens. Huit aujourd'hui ; au-delà de douze, c'est que le
       * barrage n'en est plus un et qu'il faut rouvrir la question plutôt
       * qu'ajouter une ligne.
       */
      final portes = RegExp(r'Routes\.\w+').allMatches(garde).length;
      expect(
        portes,
        lessThanOrEqualTo(12),
        reason: 'le barrage a $portes portes : ce n’est plus un barrage',
      );
    });
  });
}

