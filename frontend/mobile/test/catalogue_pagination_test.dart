import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/domain/usecases/pagination.dart';

/// La vérification du lot 5, faite sur la règle plutôt que sur l'écran.
///
/// « Filtrer le catalogue sur une classe et une matière, et voir la
/// pagination tenir au-delà de dix cours. »
///
/// Rendre l'écran demanderait trente-quatre cours en base, un compte, et un
/// catalogue trié — beaucoup de montage pour éprouver deux soustractions.
/// Ce qui casse vraiment est ici : le filtre réduit la liste pendant qu'on
/// lit la page 4, et l'écran reste sur une page qui n'existe plus.
void main() {
  /// Un catalogue de trente-quatre cours : classe, matière, titre.
  final catalogue = [
    for (var i = 1; i <= 34; i++)
      (
        id: 'c$i',
        levelId: i % 3 == 0 ? 'lvl_terminale' : 'lvl_11',
        matiere: i % 2 == 0 ? 'Mathématiques' : 'Physique',
      ),
  ];

  List<dynamic> filtrer({String? classe, String? matiere}) => [
    for (final c in catalogue)
      if ((classe == null || c.levelId == classe) &&
          (matiere == null || c.matiere == matiere))
        c,
  ];

  test('sans filtre, trente-quatre cours tiennent en quatre pages', () {
    expect(filtrer().length, 34);
    expect(Pagination.pages(34), 4);
    expect(Pagination.tranche(filtrer(), 1).length, 10);
    expect(Pagination.tranche(filtrer(), 4).length, 4);
  });

  test('filtrer sur une classe réduit la liste et les pages', () {
    final terminale = filtrer(classe: 'lvl_terminale');
    expect(terminale.length, 11);
    expect(Pagination.pages(terminale.length), 2);
    expect(Pagination.tranche(terminale, 2).length, 1);
  });

  test('filtrer sur les deux réduit encore', () {
    final deux = filtrer(classe: 'lvl_11', matiere: 'Mathématiques');
    expect(deux.length, lessThan(34));
    expect(deux.isNotEmpty, isTrue);
    // Quelle que soit la taille, on ne perd rien et on ne répète rien.
    final reunies = [
      for (var p = 1; p <= Pagination.pages(deux.length); p++)
        ...Pagination.tranche(deux, p),
    ];
    expect(reunies.length, deux.length);
  });

  test('un filtre posé en page 4 ne laisse pas de page blanche', () {
    /*
     * Le cas qui casse. On lit la page 4 des trente-quatre, on coche
     * « Terminale », il en reste onze — donc deux pages. Sans la règle,
     * l'écran reste en page 4 et affiche du vide, avec une pagination qui
     * annonce une page qui n'existe pas.
     */
    final apres = filtrer(classe: 'lvl_terminale');
    expect(Pagination.pageValide(4, apres.length), 2);
    expect(Pagination.tranche(apres, 4), isNotEmpty);
  });

  test('un filtre qui ne rend rien se lit comme rien, pas comme une panne', () {
    final aucun = filtrer(classe: 'lvl_6', matiere: 'Mathématiques');
    expect(aucun, isEmpty);
    expect(Pagination.pages(0), 1);
    expect(Pagination.tranche(aucun, 1), isEmpty);
    // Rien à situer : la pagination ne s'affiche pas du tout.
    expect(Pagination.reperes(1, 0), isNull);
  });
}
