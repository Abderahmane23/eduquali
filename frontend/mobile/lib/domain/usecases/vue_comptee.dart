/// Quand une lecture devient une vue.
///
/// --- Pourquoi une règle, et pas un appel au démarrage --------------------
///
/// Le lot 6 paie 10 000 GNF pour 1 000 vues. Une vue est donc une unité de
/// compte monétaire. Signalée à l'ouverture du lecteur, un fil qui défile en
/// fabriquerait une par vignette traversée — des francs payés pour des
/// vidéos que personne n'a regardées.
///
/// La décision du 23/10 : **au moins trente secondes, une vue par personne
/// et par jour**. Le serveur tient l'unicité (clé primaire de `course_views`)
/// et refuse en dessous de trente secondes (contrainte de colonne). Ce
/// fichier tient la troisième moitié du problème : savoir **quand** appeler.
///
/// --- Pourquoi un cumul, et non la position -------------------------------
///
/// « La position dépasse 30 s » se contourne en tirant la barre : une vue
/// gratuite par glissement du doigt. On accumule donc le temps réellement
/// écoulé — un saut en avant n'ajoute qu'un battement, quelle que soit sa
/// longueur. Trente secondes comptées demandent trente secondes passées.
///
/// --- Pourquoi un seul appel ---------------------------------------------
///
/// Le serveur est rejouable : rappeler ne compte pas deux fois. Mais les
/// données se paient au mégaoctet en Guinée, et une requête toutes les cinq
/// secondes pendant un cours d'une heure en ferait sept cents pour un seul
/// chiffre. On appelle une fois, au battement qui franchit le seuil.
library;

/// Le seuil d'une vue, en secondes. La même règle que le Worker.
const seuilSecondes = 30;

/// Ce qu'un saut en avant peut ajouter au cumul, au maximum.
///
/// Une seconde : le lecteur bat plus souvent que cela, donc un battement
/// normal passe entier, et un saut de dix minutes n'ajoute qu'une seconde.
const battementMax = Duration(seconds: 1);

/// Le compteur d'une lecture. Une instance par vidéo ouverte.
class VueComptee {
  Duration _cumul = Duration.zero;
  Duration? _precedente;
  bool _signalee = false;

  /// Le temps réellement écoulé devant la vidéo.
  Duration get cumul => _cumul;

  /// Vrai dès que la vue a été signalée.
  bool get signalee => _signalee;

  /// À appeler à chaque battement du lecteur.
  ///
  /// Rend `true` **une seule fois** : au battement qui franchit le seuil.
  /// L'appelant n'a donc aucun état à tenir — « si ça rend vrai, j'appelle le
  /// serveur » suffit, et c'est tout ce qu'on peut demander à un écran.
  bool battement(Duration position) {
    final avant = _precedente;
    _precedente = position;

    if (avant != null) {
      final ecart = position - avant;
      // Un retour en arrière n'enlève rien : on a bien passé ce temps
      // devant la vidéo. Il n'ajoute rien non plus.
      if (ecart > Duration.zero) {
        _cumul += ecart > battementMax ? battementMax : ecart;
      }
    }

    if (_signalee || _cumul.inSeconds < seuilSecondes) return false;
    _signalee = true;
    return true;
  }

  /// Repart de zéro : une autre vidéo, ou la même reprise plus tard.
  void repartir() {
    _cumul = Duration.zero;
    _precedente = null;
    _signalee = false;
  }
}
