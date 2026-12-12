import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/domain/usecases/pagination.dart';

/// Les bords de la pagination.
///
/// Chaque bord est une façon de montrer une page vide, et aucun ne lève :
/// ils se voient à l'écran, sous la forme d'une liste blanche avec
/// « page 4 sur 2 » en dessous. Personne ne les cherche, parce que personne
/// ne va en page 4 en testant à la main.
void main() {
  List<int> liste(int n) => [for (var i = 1; i <= n; i++) i];

  group('Le nombre de pages', () {
    test('une liste vide a quand même une page', () {
      // « Page 1 sur 0 » ne veut rien dire, et un écran qui affiche « aucun
      // résultat » est toujours sur sa première page.
      expect(Pagination.pages(0), 1);
    });

    test('dix résultats tiennent sur une page, onze en demandent deux', () {
      // Le bord exact : une liste divisible par la taille de page ne doit
      // pas créer une page de plus, vide.
      expect(Pagination.pages(10), 1);
      expect(Pagination.pages(11), 2);
      expect(Pagination.pages(20), 2);
      expect(Pagination.pages(21), 3);
    });
  });

  group('La page demandée, ramenée dans les bornes', () {
    test('un filtre qui réduit la liste ne laisse pas de page blanche', () {
      /*
       * Le cas qui compte. On lit la page 4 d'une liste de cent, on coche un
       * filtre, il reste trente cours — donc trois pages. Sans cette règle,
       * l'écran reste en page 4 et affiche du vide.
       */
      expect(Pagination.pageValide(4, 30), 3);
    });

    test('on ne renvoie pas en page 1', () {
      // Qui lisait la fin d'une liste de cent veut la fin de la liste de
      // trente, pas son début.
      expect(Pagination.pageValide(10, 30), 3);
      expect(Pagination.pageValide(3, 30), 3);
    });

    test('une page avant la première est la première', () {
      expect(Pagination.pageValide(0, 30), 1);
      expect(Pagination.pageValide(-5, 30), 1);
    });

    test('une liste vide garde la page 1', () {
      expect(Pagination.pageValide(7, 0), 1);
    });
  });

  group('La tranche', () {
    test('la première page prend les dix premiers', () {
      expect(Pagination.tranche(liste(34), 1), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    });

    test('la dernière page prend ce qui reste, et pas plus', () {
      // `sublist` lève si la fin dépasse. C'est la seule erreur de cette
      // famille qui se verrait — les autres donnent une page blanche.
      expect(Pagination.tranche(liste(34), 4), [31, 32, 33, 34]);
    });

    test('une page hors bornes rend la dernière, jamais une erreur', () {
      expect(Pagination.tranche(liste(34), 9), [31, 32, 33, 34]);
    });

    test('une liste vide rend une tranche vide', () {
      expect(Pagination.tranche(<int>[], 1), isEmpty);
      expect(Pagination.tranche(<int>[], 5), isEmpty);
    });

    test(
      'toutes les pages réunies redonnent la liste, sans trou ni doublon',
      () {
        // La propriété qui tient l'ensemble : quelle que soit la taille, on ne
        // perd rien et on ne montre rien deux fois.
        for (final n in [0, 1, 9, 10, 11, 34, 100]) {
          final tout = liste(n);
          final reunies = [
            for (var p = 1; p <= Pagination.pages(n); p++)
              ...Pagination.tranche(tout, p),
          ];
          expect(reunies, tout, reason: 'liste de $n');
        }
      },
    );
  });

  group('Les repères', () {
    test('ils donnent les bornes, pas le numéro de page', () {
      // « Page 2 sur 4 » ne dit pas si l'on a déjà vu ce cours ;
      // « 11–20 sur 34 » le dit.
      expect(Pagination.reperes(2, 34), '11–20 sur 34');
    });

    test('la dernière page s’arrête au total', () {
      expect(Pagination.reperes(4, 34), '31–34 sur 34');
    });

    test('un seul résultat se lit comme un seul', () {
      expect(Pagination.reperes(1, 1), '1–1 sur 1');
    });

    test('sans résultat, il n’y a rien à situer', () {
      expect(Pagination.reperes(1, 0), isNull);
    });
  });
}
