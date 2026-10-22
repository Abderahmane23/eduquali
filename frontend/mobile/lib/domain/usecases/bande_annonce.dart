/// Où couper la bande-annonce d'un cours.
///
/// --- La décision ----------------------------------------------------------
///
/// Les **15 premières secondes** de la première vidéo. Tranché le 22/10 ; le
/// message du 18/10 — « coupe 15 secondes en début au lieu et à la fin » — se
/// lisait de trois façons, et deux d'entre elles donnaient un extrait pris au
/// milieu d'une phrase.
///
/// Le début, et non un passage choisi plus loin, pour une raison qui tient au
/// professeur plus qu'à l'élève : il **sait** ce qui sera vu, et peut le
/// soigner. Un extrait pris à 0:15 tombe sur ce qu'il n'a pas préparé, et il
/// découvre sa propre vitrine après l'avoir publiée.
///
/// --- Pourquoi une règle, et pas deux constantes dans un lecteur -----------
///
/// Trois endroits la liront : le lecteur qui joue l'extrait, l'écran qui
/// annonce sa durée, et le serveur le jour où il découpera le fichier. Trois
/// copies de « 15 » finiraient par ne plus dire la même chose — et un extrait
/// de 18 secondes ne lève rien, il se regarde.
abstract final class BandeAnnonce {
  /// La durée de l'extrait.
  static const Duration duree = Duration(seconds: 15);

  /// Où il commence. Zéro : le début de la première vidéo.
  static const Duration debut = Duration.zero;

  /// Où il s'arrête, pour une vidéo de [dureeVideo].
  ///
  /// Une vidéo plus courte que l'extrait s'arrête à sa propre fin : jouer
  /// 15 secondes d'une vidéo de 8 en laisserait 7 sur un cadre noir, ce qui
  /// se lit comme une vidéo cassée.
  static Duration fin(Duration dureeVideo) =>
      dureeVideo < duree ? dureeVideo : duree;

  /// Y a-t-il de quoi faire une bande-annonce ?
  ///
  /// Sous deux secondes, non : un extrait de ce format ne montre rien et
  /// donne l'impression d'un fichier abîmé. Mieux vaut ne rien proposer —
  /// une famille regarde alors la description, qui au moins est écrite.
  static bool possible(Duration? dureeVideo) =>
      dureeVideo != null && dureeVideo >= const Duration(seconds: 2);

  /// « 15 secondes », ou la durée réelle quand la vidéo est plus courte.
  ///
  /// Annoncé avant de lancer : on dit ce qu'on donne. Promettre quinze
  /// secondes et en servir huit est une petite trahison, mais c'est la
  /// première qu'une famille rencontre.
  static String annonce(Duration dureeVideo) {
    final secondes = fin(dureeVideo).inSeconds;
    return secondes <= 1 ? '1 seconde' : '$secondes secondes';
  }
}
