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
    final creation = publish.indexOf('.create(');

    expect(
      porte,
      greaterThan(-1),
      reason: 'la mise en vente ne demande plus son accord au professeur',
    );
    expect(
      porte,
      lessThan(creation),
      reason:
          'le contrat est demandé APRÈS la création : le cours serait déjà '
          'en vente quand le professeur refuse',
    );
  });

  test('refuser ne perd pas le cours', () {
    // Tout est saisi, les chapitres sont là. La feuille se ferme, le
    // formulaire reste. « Annuler » laisserait croire qu'on jette.
    expect(sansCommentaires, contains('Plus tard'));
    expect(
      sansCommentaires.contains("child: const Text('Annuler')"),
      isTrue,
      reason:
          'le dialogue d’ajout de lien garde son « Annuler » — c’est bien '
          'celui-là qui annule',
    );

    // Un refus sort avant toute écriture.
    expect(sansCommentaires, contains('if (!await _contratAccepte()) return;'));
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

  test('il annonce ce que le professeur touche, pas seulement ce qu’il perd', () {
    // « EduQuali retient 30 % » tout seul se lit comme une perte.
    // « Sur 50 000, il vous revient 35 000 » se lit comme un gain.
    final contrat = sansCommentaires.substring(
      sansCommentaires.indexOf('Future<bool> _contratAccepte()'),
    );
    expect(contrat, contains('il vous revient'));
    expect(AppConstants.videoCourseNet(50000), 35000);
  });
}
