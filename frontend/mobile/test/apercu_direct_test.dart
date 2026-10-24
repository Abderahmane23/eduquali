import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// L'aperçu d'un cours en direct, et ce qu'il ne fait pas.
///
/// --- La décision, et celle qu'elle refuse --------------------------------
///
/// Le lot 3 demandait « direct public 15 min, puis rediffusion privée
/// réservée aux inscrits ». Lu au pied de la lettre, cela fait entrer un
/// compte gratuit **dans la salle** pendant un quart d'heure — avec les
/// prénoms des élèves inscrits à l'écran et leur fil de questions.
///
/// Refusé le 23/10 : ce sont les quinze premières minutes de
/// l'**enregistrement** qui deviennent publiques, après la séance.
///
/// Ces épreuves tiennent les deux bouts : que la salle reste fermée, et que
/// l'aperçu ne mente pas sur ce qu'il montre.
void main() {
  String code(String chemin) => File(chemin)
      .readAsStringSync()
      .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
      .replaceAll(RegExp(r'^\s*///?.*$', multiLine: true), '');

  final apercu = code('lib/presentation/screens/live/apercu_du_direct.dart');
  final grille = code('lib/presentation/screens/live/live_grid_page.dart');
  final client = code('lib/data/remote/live_api.dart');

  group('L’aperçu dit ce qu’il montre', () {
    test('il annonce une séance précédente, et non celle qu’on réserve', () {
      /*
       * Celle qu'on s'apprête à réserver n'a pas eu lieu : elle n'a aucun
       * enregistrement. Laisser croire que l'extrait vient de mardi prochain
       * serait une petite tromperie, et c'est la première qu'une famille
       * rencontrerait.
       */
      expect(
        apercu.contains('séance précédente'),
        isTrue,
        reason:
            'l’écran ne dit plus d’où vient l’extrait : on croira qu’il '
            'vient de la séance qu’on réserve',
      );
    });

    test('et sa durée, avant de la charger', () {
      // Quinze minutes de vidéo se décident, surtout quand elles se paient
      // au mégaoctet.
      expect(apercu.contains('15 min'), isTrue);
    });
  });

  group('Rien ne se charge avant le doigt', () {
    test('la grille pose un bouton, elle ne joue pas', () {
      /*
       * La grille liste dix séances. Un aperçu lancé par carte, à quinze
       * minutes de vidéo chacun, coûterait de l'argent à quelqu'un qui n'a
       * encore rien réservé.
       */
      expect(grille.contains('ApercuDuDirectBouton'), isTrue);
      expect(
        grille.contains('VideoPlayerController'),
        isFalse,
        reason: 'la grille construit un lecteur : dix séances, dix lecteurs',
      );
    });

    test('le bouton ne demande rien à la construction', () {
      // L'appel part dans `_ouvrir`, et nulle part ailleurs.
      expect(apercu.contains('Future<void> _ouvrir()'), isTrue);
      expect(
        apercu.contains('initState'),
        isTrue,
        reason: 'la feuille démarre le lecteur, pas le bouton',
      );
      final avantLaFeuille = apercu.substring(
        0,
        apercu.indexOf('class _Feuille'),
      );
      expect(
        avantLaFeuille.contains('VideoPlayerController'),
        isFalse,
        reason: 'le bouton construit un lecteur avant qu’on le touche',
      );
    });
  });

  group('Le client passe par la primitive du serveur', () {
    test('il demande d’abord quelle séance, puis son extrait', () {
      /*
       * Et non un troisième état gardé sur le cours. Ce serait une copie à
       * tenir à jour quand une séance plus récente arrive — et celle qu'on
       * oublierait montrerait un extrait de l'an dernier.
       */
      expect(client.contains('/live/courses/'), isTrue);
      expect(client.contains('/preview'), isTrue);
      expect(client.contains('sessionId'), isTrue);
    });

    test('une absence n’est pas une panne', () {
      /*
       * Un cours qui vient d'être publié n'a aucune séance enregistrée, et
       * c'est le cas normal. Le serveur rend 204 ; le client rend `null` et
       * l'écran n'affiche pas de bouton mort.
       */
      expect(client.contains('_peutEchouer'), isTrue);
      expect(
        apercu.contains('Aucun aperçu pour ce cours'),
        isTrue,
        reason: 'l’écran doit dire quoi quand il n’y a rien à montrer',
      );
    });
  });

  group('La salle n’est pas l’aperçu', () {
    test('le serveur refuse un spectateur dans la salle', () {
      /*
       * Gardé en détail par `backend/api/_lib/apercu-direct.test.ts`. Ici on
       * vérifie le côté téléphone : rien n'y demande un jeton de salle pour
       * voir un aperçu.
       */
      expect(
        apercu.contains('roomToken'),
        isFalse,
        reason:
            'l’aperçu demande un jeton de salle : il ferait entrer un '
            'visiteur là où les prénoms des élèves s’affichent',
      );
      expect(apercu.contains('liveRoom'), isFalse);
    });
  });
}
