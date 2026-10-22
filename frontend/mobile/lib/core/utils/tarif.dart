import 'formatters.dart';

/// Le tarif horaire d'une offre de cours à domicile, tel qu'il s'affiche.
///
/// --- Pourquoi un intervalle -----------------------------------------------
///
/// Jusqu'au 22/10 une offre portait **un** prix. En Guinée le tarif se
/// négocie — le site l'écrit lui-même sur la page des répétiteurs : « Les
/// tarifs affichés sont un point de départ : on négocie toujours avec les
/// parents. » Un nombre unique disait donc le contraire de ce que tout le
/// monde fait, et chaque famille devait écrire pour savoir si c'était
/// discutable.
///
/// --- Pourquoi une fonction, et pas une ligne dans chaque écran -----------
///
/// Le tarif se lit à quatre endroits : la liste des répétiteurs d'un
/// établissement, la fiche publique du professeur, la carte d'offre et la
/// feuille de réservation. Écrite quatre fois, la règle diverge quatre fois —
/// et c'est exactement ce qui est arrivé à l'heure, affichée « 17 h 00 » sur
/// le site et « 17:00 » dans l'application pour la même séance.
///
/// Les cas sont figés dans `shared/tarifs/intervalles.json`, que les épreuves
/// des **deux** clients relisent.
abstract final class Tarif {
  /// « 50 000 – 80 000 GNF / h », ou « 50 000 GNF / h », ou `null`.
  ///
  /// Rend `null` quand il n'y a rien d'affichable : pas de plancher, un
  /// plancher à zéro — une heure gratuite se dit en toutes lettres, pas avec
  /// un zéro dans une grille de tarifs — ou un plafond **sous** le plancher.
  ///
  /// Ce dernier cas n'est pas corrigé en silence en inversant les deux
  /// bornes : inverser ferait annoncer un tarif que le professeur n'a jamais
  /// écrit. La saisie le refuse en amont ; ici, on se tait.
  static String? horaire(int? min, int? max) {
    if (min == null || min <= 0) return null;
    if (max != null && max < min) return null;

    if (max == null || max == min) {
      return '${Fmt.money(min)} / h';
    }
    // `withCurrency: false` sur la borne basse : « 50 000 GNF – 80 000 GNF »
    // répète une unité qui n'a pas changé entre les deux nombres.
    return '${Fmt.money(min, withCurrency: false)} – ${Fmt.money(max)} / h';
  }
}
