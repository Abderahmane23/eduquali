import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Pas de sous-titre écrit à la main sous une fonctionnalité.
///
/// --- Ce que cette règle dit, et ce qu'elle ne dit pas -------------------
///
/// Demande du 15/11, après la même coupe sur le site : les sous-titres qui
/// expliquent ou qui vantent partent. Son exemple nommait « Il se vend sans
/// toi », sous « Déposer un cours vidéo ».
///
/// La coupure n'est pas « plus aucun sous-titre ». Le nombre de vidéos d'un
/// cours, le prix, la date du dernier passage, « 4 justes sur 7 » : ce sont
/// des données, et les retirer enlèverait de l'information à l'écran. Ce qui
/// part, c'est la phrase — et une phrase pareille est **toujours écrite à la
/// main**, donc un littéral.
///
/// Neuf sont partis : trois au tableau de bord du professeur (« Il se vend
/// sans toi », « Tu fixes ton tarif », « Les écoles qui recrutent »), deux
/// fois « 20 % de vues en plus » sur son profil — une promesse chiffrée que
/// rien ne mesure — et quatre bandeaux de page (« Tes groupes de cours et
/// tes échanges », « Un professeur, quinze élèves, à heure fixe », « Trouve
/// ton prochain poste », « Facultatif. Tes élèves le trouveront avec la
/// séance. »).
///
/// --- Les deux qui restent, et pourquoi ---------------------------------
///
/// Ils ne décrivent pas, ils distinguent. Chacun est nommé avec sa raison :
/// une exception qu'on ajoute sans la justifier transforme ce garde en
/// commentaire.
void main() {
  /// Sous-titre littéral toléré → la raison de l'être.
  const gardes = <String, String>{
    'Indisponible':
        'un état, pas une description : le CV ne se modifie pas encore, et '
        'la rangée doit le dire plutôt que de rester muette.',
    'Mes séances à domicile':
        'distingue DEUX agendas sous le titre « Mon agenda » : sans elle, on '
        'ne sait pas lequel on ouvre.',
    'Aucun de tes quiz n’est encore en ligne.':
        'un état de SES données, pas une description : il a des brouillons '
        'et rien en ligne, et sans cette ligne la section « Quiz » serait '
        'un titre au-dessus de rien.',
  };

  /// Le code sans ses commentaires.
  ///
  /// Ce dépôt **cite** dans ses commentaires ce qu'il retire du code : le
  /// commentaire qui explique quelle phrase est partie contient cette
  /// phrase. Cinq contrôles s'y sont trompés avant celui-ci.
  String sansCommentaires(String code) => code
      .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
      .replaceAll(RegExp(r'^\s*///.*$', multiLine: true), '')
      .replaceAll(RegExp(r'(?<!:)//.*$', multiLine: true), '');

  final fichiers = Directory('lib')
      .listSync(recursive: true)
      .whereType<File>()
      .where((f) => f.path.endsWith('.dart'))
      .toList();

  test('il y en a, et la lecture a bien eu lieu', () {
    expect(fichiers.length, greaterThan(100));
  });

  test('aucun sous-titre n’est écrit à la main', () {
    final fautifs = <String>[];

    for (final fichier in fichiers) {
      final code = sansCommentaires(fichier.readAsStringSync());
      for (final m in RegExp("subtitle: '([^']{4,})'").allMatches(code)) {
        final texte = m.group(1)!;
        // Une interpolation n'est pas une phrase écrite : `'${n} vidéos'`
        // porte une donnée.
        if (texte.contains(r'$')) continue;
        if (gardes.containsKey(texte)) continue;
        fautifs.add('${fichier.path.split(Platform.pathSeparator).last} : '
            '« $texte »');
      }
    }

    expect(
      fautifs,
      isEmpty,
      reason:
          'un sous-titre écrit à la main est une phrase qui explique ou qui '
          'vante. Si c’est une donnée, elle se calcule.',
    );
  });

  test('et les sous-titres qui portent une donnée sont restés', () {
    /*
     * Le contrôle inverse, et il compte autant. Une relecture trop zélée qui
     * supprimerait **tous** les sous-titres enlèverait le nombre de vidéos
     * d'un cours, son prix, et « 4 justes sur 7 » sous le nom d'un élève.
     * L'écran paraîtrait plus propre et dirait moins.
     */
    var calcules = 0;
    for (final fichier in fichiers) {
      final code = sansCommentaires(fichier.readAsStringSync());
      calcules += RegExp(r'subtitle:').allMatches(code).length;
    }
    expect(
      calcules,
      greaterThanOrEqualTo(30),
      reason: 'les sous-titres ont disparu en bloc : l’écran a perdu des '
          'données, pas de la prose',
    );
  });

  test('chaque exception porte sa raison', () {
    expect(gardes.length, lessThanOrEqualTo(3));
    for (final raison in gardes.values) {
      expect(raison.length, greaterThan(30));
    }
  });
}
