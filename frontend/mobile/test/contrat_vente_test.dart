import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/core/constants/app_constants.dart';

/// Le contrat se signe, il ne se lit pas seulement.
///
/// --- Pourquoi ce fichier existe -------------------------------------------
///
/// La retenue s'affichait déjà sous le prix, dans un encadré. Lire et
/// accepter ne sont pas le même geste : un encadré se traverse du regard, et
/// c'est précisément ce qu'on fait d'un encadré qui parle d'argent juste
/// au-dessus du bouton qu'on veut atteindre.
///
/// Un professeur qui découvre la retenue au premier virement a raison de se
/// sentir trompé — et il n'aura pas tort, puisque rien ne lui aura demandé
/// son accord.
///
/// Ces épreuves lisent l'écran plutôt que de le rendre. C'est une garde plus
/// faible qu'un rendu, et c'est assumé : ce qu'on vérifie est l'ORDRE de
/// deux appels, qui se lit dans le code et qu'un rendu n'éprouverait qu'en
/// simulant un appui sur une feuille modale.
void main() {
  final source = File(
    'lib/presentation/screens/catalog/course_form_page.dart',
  ).readAsStringSync();

  final sansCommentaires = source
      .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
      .replaceAll(RegExp(r'^[ \t]*//.*$', multiLine: true), '');

  test('publier passe par le contrat, et avant toute écriture', () {
    final publish = sansCommentaires.substring(
      sansCommentaires.indexOf('Future<void> _publish()'),
    );
    final porte = publish.indexOf('_contratAccepte()');
    /*
     * --- `api.creer(` et non `.create(` depuis le 27/10 --------------
     *
     * La premiere ecriture n'est plus locale : elle part au **serveur**
     * (`POST /courses`). Cette epreuve cherchait `.create(`, la methode du
     * depot local, qui n'est plus appelee par cet ecran.
     *
     * Son intention est inchangee, et elle compte davantage : avant, un
     * refus apres coup laissait une ligne dans une base que personne ne lit.
     * Maintenant il laisserait un cours **sur le serveur**, visible par
     * l'equipe, cree sans que son auteur ait accepte le contrat de vente.
     */
    final creation = publish.indexOf('api.creer(');

    expect(
      porte,
      greaterThan(-1),
      reason: 'la mise en vente ne demande plus son accord au professeur',
    );
    expect(
      creation,
      greaterThan(-1),
      reason:
          'la publication ne cree plus le cours sur le serveur : il '
          'n’existera que sur ce telephone',
    );
    expect(
      porte,
      lessThan(creation),
      reason:
          'le contrat est demandé APRÈS la création : le cours serait déjà '
          'sur le serveur quand le professeur refuse',
    );
  });

  test('refuser ne perd pas le cours', () {
    /*
     * Tout est saisi, les chapitres sont là. La feuille se ferme, le
     * formulaire reste. « Annuler » laisserait croire qu'on jette.
     *
     * --- Pourquoi cette garde a changé le 24/10 -------------------------
     *
     * Elle vérifiait AUSSI qu'un « Annuler » subsistait dans le fichier, et
     * disait pourquoi : « c'est bien celui-là qui annule » — celui du
     * dialogue d'ajout de lien, qui, lui, annule vraiment quelque chose.
     *
     * Ce dialogue n'existe plus : le bouton « Lien » a été retiré, parce
     * qu'un lien extérieur échappait à l'adresse signée et au contrôle
     * d'achat. La garde cherchait donc un repère qui a disparu avec lui.
     *
     * Ce qu'elle protège vraiment tient en une ligne : le refus du contrat
     * dit « Plus tard », et jamais « Annuler ». On le vérifie sur la feuille
     * du contrat, et non sur le fichier entier.
     */
    expect(sansCommentaires, contains('Plus tard'));

    final feuille = sansCommentaires.substring(
      sansCommentaires.indexOf('_contratAccepte'),
    );
    final fin = feuille.indexOf('\n  }');
    expect(
      feuille
          .substring(0, fin == -1 ? feuille.length : fin)
          .contains("Text('Annuler')"),
      isFalse,
      reason:
          'la feuille du contrat dit « Annuler » : le professeur croit '
          'perdre ses chapitres, alors que rien n’est jeté',
    );
  });

  test('le contrat n’écrit pas le taux en toutes lettres', () {
    /*
     * Il valait 20 % jusqu'au 22/10, et le commentaire de cet écran
     * l'annonçait encore en toutes lettres pendant que la valeur bougeait.
     * Un contrat qui mentirait sur sa propre retenue serait pire qu'un
     * contrat absent.
     */
    final contrat = sansCommentaires.substring(
      sansCommentaires.indexOf('Future<bool> _contratAccepte()'),
      sansCommentaires.indexOf('Future<void> _publish()'),
    );
    expect(contrat, contains('AppConstants.videoCourseCommission'));
    expect(contrat, contains('AppConstants.videoCourseNet'));
    expect(
      RegExp(r'\b[0-9]{2} ?%').hasMatch(contrat),
      isFalse,
      reason: 'un taux écrit à la main finira par mentir',
    );
  });

  test(
    'il annonce ce que le professeur touche, pas seulement ce qu’il perd',
    () {
      // « EduQuali retient 20 % » tout seul se lit comme une perte.
      // « Sur 50 000, il te revient 40 000 » se lit comme un gain.
      //
      // Le taux a fait l’aller-retour : 0,20 jusqu’au 22/10, 0,30 ensuite,
      // 0,20 de nouveau depuis le 08/12, et il couvre désormais le direct
      // autant que la vidéo.
      final contrat = sansCommentaires.substring(
        sansCommentaires.indexOf('Future<bool> _contratAccepte()'),
      );
      expect(contrat, contains('il vous revient'));
      expect(AppConstants.videoCourseNet(50000), 40000);
    },
  );
}
