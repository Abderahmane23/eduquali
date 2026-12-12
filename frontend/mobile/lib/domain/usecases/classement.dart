/// L'ordre dans lequel les cours vidéo apparaissent.
///
/// Les mêmes règles que `frontend/web/src/lib/classement.ts`, et les deux
/// épreuves lisent `shared/classement/regles.json`.
///
/// --- Pourquoi pas simplement les vues ------------------------------------
///
/// Le lot 6 paie 10 000 GNF pour 1 000 vues. Classer par vues rend alors la
/// réserve du lot 6 vraie mécaniquement : le premier est vu parce qu'il est
/// premier, donc il reste premier, donc il est payé.
///
/// Trois règles, dans cet ordre :
///
///   1. la pertinence d'abord — la matière et la classe de l'élève ;
///   2. à pertinence égale, un quart de la première page est réservé aux
///      cours de moins de sept jours, du plus récent au plus ancien ;
///   3. le reste par popularité : vues, puis ventes, puis le plus récent.
library;

/// Ce qui suffit à classer un cours.
class Classable {
  const Classable({
    required this.vues,
    required this.ventes,
    required this.creeLe,
    this.pertinence = 0,
  });

  /// Ce que l'appelant juge pertinent pour qui regarde — la matière suivie,
  /// la classe de l'enfant. Il n'y a pas de colonne pour cela : la pertinence
  /// dépend de qui pose la question.
  final int pertinence;

  final int vues;
  final int ventes;
  final DateTime creeLe;
}

/// Sept jours, comme l'essai d'un compte.
const fenetreJours = 7;

/// Un quart de la première page, arrondi en bas, et au moins une place.
const partNeufs = 0.25;

/// Combien de places la première page réserve aux cours neufs.
int placesNeuves(int parPage) {
  final part = (parPage * partNeufs).floor();
  return part < 1 ? 1 : part;
}

/// Vrai si le cours est encore dans sa fenêtre de sept jours.
bool estNeuf(Classable cours, DateTime maintenant) {
  final age = maintenant.difference(cours.creeLe);
  // Un âge négatif — une date dans le futur — n'est pas une nouveauté :
  // c'est une horloge de travers, et elle donnerait la première page pour
  // toujours.
  return !age.isNegative && age.inDays < fenetreJours;
}

/// Du plus populaire au moins populaire, les ex æquo tranchés par la date.
int _parPopularite(Classable a, Classable b) {
  if (a.vues != b.vues) return b.vues - a.vues;
  // Un achat est un jugement plus coûteux qu'une vue : mille vues et zéro
  // vente ne disent pas la même chose que mille vues et dix ventes.
  if (a.ventes != b.ventes) return b.ventes - a.ventes;
  return b.creeLe.compareTo(a.creeLe);
}

/// Classe une liste de cours.
///
/// [parPage] ne coupe rien : il dit seulement sur combien de places la part
/// réservée aux nouveautés se calcule. L'appelant tranche ensuite.
List<T> classer<T>(
  Iterable<T> cours, {
  required Classable Function(T) selon,
  required int parPage,
  DateTime? maintenant,
}) {
  final jour = maintenant ?? DateTime.now();
  final places = placesNeuves(parPage);

  // Un paquet par niveau de pertinence, du plus pertinent au moins.
  final paquets = <int, List<T>>{};
  for (final c in cours) {
    paquets.putIfAbsent(selon(c).pertinence, () => []).add(c);
  }

  final sorti = <T>[];
  for (final cle in paquets.keys.toList()..sort((a, b) => b - a)) {
    final paquet = paquets[cle]!;
    final neufs = [
      for (final c in paquet)
        if (estNeuf(selon(c), jour)) c,
    ]..sort((a, b) => selon(b).creeLe.compareTo(selon(a).creeLe));
    final anciens = [
      for (final c in paquet)
        if (!estNeuf(selon(c), jour)) c,
    ]..sort((a, b) => _parPopularite(selon(a), selon(b)));

    /*
     * Les places réservées ne s'appliquent qu'au premier paquet, et qu'une
     * fois : elles existent pour qu'un cours neuf soit VU, et la première
     * page est le seul endroit où cela arrive. Les redistribuer à chaque
     * niveau de pertinence ferait d'un accueil de vingt cours une liste de
     * cinq nouveautés dispersées.
     */
    final reserve = sorti.isEmpty ? neufs.take(places).toList() : <T>[];
    final reste = [...neufs.skip(reserve.length), ...anciens]
      ..sort((a, b) => _parPopularite(selon(a), selon(b)));

    sorti
      ..addAll(reserve)
      ..addAll(reste);
  }
  return sorti;
}
