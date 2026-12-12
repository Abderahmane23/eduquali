/// Découper une liste en pages.
///
/// --- Pourquoi une règle, et pas deux `sublist` dans l'écran -------------
///
/// La pagination est faite de bords, et chaque bord est une façon de montrer
/// une page vide : une page au-delà de la derniere, un filtre qui réduit la
/// liste pendant qu'on est en page 4, une liste exactement divisible par la
/// taille de page.
///
/// Aucun de ces cas ne lève. Ils se voient à l'écran, sous la forme d'une
/// liste blanche avec « page 4 sur 2 » en dessous — et personne ne les
/// cherche parce que personne ne va en page 4 en testant.
///
/// --- Pourquoi dix --------------------------------------------------------
///
/// C'est ce que le lot demande. Dix cartes de cours tiennent dans deux
/// hauteurs d'écran sur un téléphone d'entrée de gamme : assez pour qu'on
/// compare, assez peu pour qu'on atteigne la pagination sans se lasser.
abstract final class Pagination {
  /// Le nombre de résultats par page.
  static const int parPage = 10;

  /// Le nombre de pages d'une liste de [total] éléments.
  ///
  /// **Au moins une**, même vide : « page 1 sur 0 » ne veut rien dire, et un
  /// écran qui affiche « aucun résultat » est toujours sur sa première page.
  static int pages(int total, {int parPage = Pagination.parPage}) =>
      total <= 0 ? 1 : (total + parPage - 1) ~/ parPage;

  /// La page demandée, ramenée dans les bornes.
  ///
  /// C'est le cœur de la règle : un filtre qui réduit la liste pendant qu'on
  /// est en page 4 ne doit pas laisser une page blanche. On ne remet pas non
  /// plus en page 1 — qui lisait la fin d'une liste de cent veut la fin de
  /// la liste de trente, pas son début.
  static int pageValide(
    int demandee,
    int total, {
    int parPage = Pagination.parPage,
  }) {
    final derniere = pages(total, parPage: parPage);
    if (demandee < 1) return 1;
    return demandee > derniere ? derniere : demandee;
  }

  /// Les éléments de la page [page], bornes comprises.
  static List<T> tranche<T>(
    List<T> tout,
    int page, {
    int parPage = Pagination.parPage,
  }) {
    final p = pageValide(page, tout.length, parPage: parPage);
    final debut = (p - 1) * parPage;
    if (debut >= tout.length) return const [];
    final fin = debut + parPage;
    return tout.sublist(debut, fin > tout.length ? tout.length : fin);
  }

  /// « 11–20 sur 34 », ou `null` quand il n'y a rien à situer.
  ///
  /// Les bornes et non le numéro de page : « page 2 sur 4 » ne dit pas si
  /// l'on a déjà vu ce cours, « 11–20 sur 34 » le dit.
  static String? reperes(
    int page,
    int total, {
    int parPage = Pagination.parPage,
  }) {
    if (total <= 0) return null;
    final p = pageValide(page, total, parPage: parPage);
    final debut = (p - 1) * parPage + 1;
    final fin = debut + parPage - 1;
    return '$debut–${fin > total ? total : fin} sur $total';
  }
}
