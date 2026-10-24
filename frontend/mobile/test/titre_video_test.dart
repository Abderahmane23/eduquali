import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Le nom d'un fichier ne devient jamais le titre d'une vidéo.
///
/// --- Pourquoi ce fichier existe -------------------------------------------
///
/// Signalé : « dans l'interface vidéo, montrer d'abord le nom du cours puis
/// sa durée, pas le nom du fichier ».
///
/// Choisir une vidéo posait `title: fichier.name`. L'écran d'un cours payé
/// s'ouvrait donc sur « VID_20260912_143052.mp4 » — ce que l'appareil du
/// professeur avait écrit, et non ce que l'élève allait apprendre. Rien ne
/// levait : un titre moche est un titre.
///
/// Ces épreuves lisent les deux écrans plutôt que de les rendre. C'est une
/// garde plus faible, et c'est assumé : la forme fautive est une ligne
/// précise, elle se reconnaît, et la rendre demanderait tout un cours en
/// base — un prix qui achèterait peu de certitude en plus.
void main() {
  String sansCommentaires(String chemin) => File(chemin)
      .readAsStringSync()
      .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
      .replaceAll(RegExp(r'^[ \t]*//.*$', multiLine: true), '');

  const formulaire =
      'lib/presentation/screens/catalog/course_form_page.dart';
  const lecteur = 'lib/presentation/screens/catalog/course_player_page.dart';

  test('choisir un fichier ne le prend pas pour un titre', () {
    final code = sansCommentaires(formulaire);
    expect(
      code.contains('title: fichier.name'),
      isFalse,
      reason:
          'le nom du fichier redevient le titre : un élève ouvrira son cours '
          'sur « VID_20260912_143052.mp4 »',
    );
    expect(
      code,
      contains('_titreParDefaut('),
      reason: 'un titre lisible doit être proposé à la place',
    );
  });

  test('le nom du fichier reste visible, pour le professeur seul', () {
    // Le retirer complètement serait pire : pendant qu'il construit son
    // cours, c'est la seule chose qui lui dit quelle vidéo il vient de
    // poser.
    final code = sansCommentaires(formulaire);
    expect(code, contains('element.fichier'));

    // Mais il ne part pas avec le cours : le lecteur ne connaît pas ce
    // champ. On cherche l'accès au champ, et non le mot — « fichier » est
    // un mot français ordinaire, et le lecteur a de bonnes raisons de
    // l'écrire (« Aucune application ne peut ouvrir ce fichier »).
    expect(
      RegExp(r'\.fichier').hasMatch(sansCommentaires(lecteur)),
      isFalse,
      reason: 'le nom du fichier est reparti jusqu’à l’élève',
    );
  });

  test('l’en-tête annonce le cours, et non l’élément', () {
    // L'ordre demandé : le cours, puis la durée. Le titre de l'élément
    // descend dans la ligne de détail.
    final code = sansCommentaires(lecteur);
    expect(
      code,
      contains('cours?.title ?? ch.title'),
      reason: 'l’en-tête doit porter le nom du cours',
    );
    expect(
      code.contains('element?.title ?? ch.title'),
      isFalse,
      reason:
          'l’en-tête est revenue au titre de l’élément — c’est par là que le '
          'nom du fichier remontait',
    );
  });

  test('la durée se met en forme à un seul endroit', () {
    /*
     * Elle était écrite dans le sommaire ; l'en-tête l'affiche aussi. Deux
     * copies d'une même mise en forme finissent par dire deux choses —
     * « 7 min 30 » ici, « 7:30 » là.
     *
     * Elle cherchait `secondes ~/ 60`, et c'était trop large : la validité
     * d'une adresse de ressource se dit aussi en minutes, et ce n'est pas une
     * durée de vidéo. La garde a levé le 24/10 sur un calcul parfaitement
     * légitime.
     *
     * On cherche donc la **mise en forme** elle-même, qui est ce que la règle
     * protège : une seule fabrique de « 7 min 30 ».
     */
    final code = sansCommentaires(lecteur);
    expect(code, contains('String dureeLisible('));
    expect(
      RegExp(r' min ').allMatches(code).length,
      1,
      reason: 'la durée se met en forme à deux endroits',
    );
  });
}
