import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Le questionnaire ne barre plus la route.
///
/// --- Ce que ce fichier tenait, et pourquoi il a changé ------------------
///
/// Il tenait un **barrage** : tant que `essentielRepondu` valait faux, toute
/// navigation renvoyait à `Routes.essentiel`. Demande du 08/12, retirée le
/// 12/12 — « l'APK me bloque encore sur les questions d'inscription, que ce
/// soit avec le compte de démonstration ou avec un vrai compte ».
///
/// Le barrage faisait exactement ce qu'il promettait, et c'était le
/// problème. `essentielRepondu` est **déduit** de ce qui existe — une
/// matière déclarée, une classe renseignée — et non lu dans un drapeau. Pour
/// tout compte créé **avant** que ces écrans existent, et pour les comptes
/// de démonstration qui ne déclarent ni matière ni classe, il valait donc
/// faux et le resterait : à chaque ouverture, le questionnaire.
///
/// Et il n'y avait pas de sortie. Le pop-up « Plus tard » navigue vers
/// l'accueil ; le barrage le reprenait au vol. Les deux sorties menaient au
/// même endroit, et le compte était clos.
///
/// --- Ce que ce fichier tient maintenant --------------------------------
///
/// Que la porte reste ouverte. Un barrage qui revient par mégarde — une
/// condition sur `essentielRepondu` dans la redirection — enfermerait de
/// nouveau tout le monde, et ne lèverait rien : l'application marcherait,
/// elle ne mènerait simplement nulle part.
///
/// Et l'autre bord, qui compte autant : les écrans essentiels restent dans
/// le parcours d'inscription. Sans eux, un professeur s'inscrit sans aucune
/// matière — visible, introuvable dans toute recherche, et son onglet
/// d'offres reste vide. Trois pannes, aucune erreur.
void main() {
  final routeur = File(
    'lib/presentation/router/app_router.dart',
  ).readAsStringSync();

  /// Le routeur, commentaires retirés.
  ///
  /// Sinon ces épreuves seraient rouges en lisant la justification du
  /// retrait : les commentaires nomment `essentielRepondu` et
  /// `Routes.essentiel` pour expliquer ce qui a été enlevé.
  final nu = routeur
      .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
      .replaceAll(RegExp(r'^\s*//.*$', multiLine: true), '');

  /// Le corps de la redirection, sans le reste du fichier.
  String redirection() {
    final debut = nu.indexOf('redirect:');
    expect(debut, greaterThan(-1), reason: 'la redirection a disparu');
    final fin = nu.indexOf('errorBuilder:', debut);
    return nu.substring(debut, fin == -1 ? nu.length : fin);
  }

  group('LE QUESTIONNAIRE NE BARRE PLUS LA ROUTE', () {
    test('la redirection ne juge plus sur l’essentiel', () {
      /*
       * Le champ existe toujours — le pop-up s'en sert pour compter ce qui
       * reste — mais plus pour décider où quelqu'un a le droit d'aller.
       */
      expect(redirection(), isNot(contains('essentielRepondu')));
    });

    test('ET ELLE NE RENVOIE PLUS À L’ÉCRAN ESSENTIEL', () {
      expect(redirection(), isNot(contains('Routes.essentiel')));
    });

    test('la liste des portes a disparu avec le barrage', () {
      // Une liste de portes sans barrage est un reste qu'on finit par
      // recâbler sans s'en apercevoir.
      expect(nu, isNot(contains('_passeLeBarrage')));
    });
  });

  group('MAIS LE PARCOURS D’INSCRIPTION LES POSE ENCORE', () {
    test('l’écran essentiel reste déclaré', () {
      /*
       * C'est l'autre bord. Sans ces écrans à l'inscription, un professeur
       * s'inscrit sans aucune matière : visible, introuvable, et son onglet
       * d'offres reste vide.
       */
      expect(nu, contains('Routes.essentiel'));
      expect(nu, contains('EssentielScreen'));
    });

    test('ET LA COMPLÉTION RESTE ATTEIGNABLE', () {
      /*
       * C'est ce qui remplace le barrage : on peut y revenir, on n'y est
       * plus ramené. La route doit donc exister, sinon « Compléter mon
       * profil » mène à une page blanche.
       */
      expect(nu, contains('Routes.completerLeProfil'));
    });
  });
}
