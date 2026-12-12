import 'package:shared_preferences/shared_preferences.dart';

import '../../domain/usecases/reprise_lecture.dart';

/// Où chaque vidéo s'est arrêtée.
///
/// A8 : « lecteur : reprise ».
///
/// --- Pourquoi pas dans la base locale -----------------------------------
///
/// Une table Drift demanderait un passage de `build_runner` et une étape de
/// migration de plus sur un schéma qui en compte trente-trois. Pour ce
/// qu'elle garde, c'est disproportionné :
///
///   * une position est **un entier par vidéo**, sans relation ;
///   * rien ne la lit en SQL — aucune requête ne joint une position ;
///   * et surtout, **la perdre ne coûte rien**. Une réinstallation fait
///     repartir les cours du début, ce qui est désagréable une fois.
///
/// C'est l'inverse des étiquettes d'envoi (A2), qui vivent au serveur
/// justement parce que les perdre rend des parties payées inassemblables. La
/// question est toujours la même : qu'est-ce qu'on perd ?
///
/// --- Ce que cela implique, et qui est assumé ---------------------------
///
/// Les positions ne suivent pas d'un appareil à l'autre. Un élève qui ouvre
/// le même cours sur le téléphone de son frère repart de zéro. Les porter au
/// serveur demanderait une route, une table et un appel à chaque battement de
/// lecture — sur une ligne guinéenne, pour reprendre une vidéo cinq secondes
/// plus loin.
class PositionsDeLecture {
  PositionsDeLecture(this._prefs);

  final SharedPreferences _prefs;

  /// Le préfixe des clés.
  ///
  /// Préfixé, parce que `SharedPreferences` est un seul espace partagé par
  /// toute l'application : une clé nue entrerait en collision avec le premier
  /// réglage qui porterait le même nom.
  static const _prefixe = 'lecture.position.';

  String _cle(String itemId) => '$_prefixe$itemId';

  /// La dernière position retenue, ou `null`.
  Duration? derniere(String itemId) {
    final secondes = _prefs.getInt(_cle(itemId));
    return secondes == null ? null : Duration(seconds: secondes);
  }

  /// Retient la position, ou l'oublie si elle ne vaut pas la peine.
  ///
  /// Les deux dans la même méthode, et c'est voulu : la règle qui décide est
  /// la même (`vautLaPeineDeRetenir`), et deux méthodes laisseraient
  /// l'appelant choisir — donc, un jour, se tromper. Une vidéo finie efface
  /// sa position, ce qui fait qu'un cours revu repart du début.
  Future<void> retenir({
    required String itemId,
    required Duration position,
    required Duration duree,
  }) async {
    if (vautLaPeineDeRetenir(position: position, duree: duree)) {
      // En secondes : la milliseconde ne sert à rien pour reprendre, et elle
      // ferait écrire à chaque battement de lecture.
      await _prefs.setInt(_cle(itemId), position.inSeconds);
    } else {
      await _prefs.remove(_cle(itemId));
    }
  }

  /// Oublie la position d'une vidéo.
  ///
  /// Appelée quand la copie locale est effacée — la purge du septième jour
  /// (lot 4). Sans cela, une reprise proposerait 42 minutes dans une vidéo
  /// qui n'est plus sur le téléphone.
  Future<void> oublier(String itemId) => _prefs.remove(_cle(itemId));

  /// Oublie tout.
  ///
  /// À la déconnexion : sur un téléphone partagé, les positions du compte
  /// précédent diraient au suivant où quelqu'un d'autre s'est arrêté.
  Future<void> toutOublier() async {
    for (final cle in _prefs.getKeys().where((k) => k.startsWith(_prefixe))) {
      await _prefs.remove(cle);
    }
  }
}
