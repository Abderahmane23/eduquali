/// Où reprendre une vidéo, et quand ne pas la reprendre.
///
/// A8 de la liste du 07/12 : « lecteur : reprise, vitesse, sous-titres,
/// chapitres, points de contrôle ».
///
/// --- Pourquoi un module pour trois règles -------------------------------
///
/// Parce qu'une reprise au mauvais endroit ne se signale pas. Elle ne lève
/// rien, elle ne casse rien : elle agace. Et on n'écrit pas au support pour
/// dire « ça reprend trois secondes trop loin » — on referme.
///
/// Les trois décisions sont donc écrites et éprouvées, plutôt que glissées
/// dans un `if` au milieu d'un widget.
library;

/// En dessous, on ne reprend pas : on recommence.
///
/// Dix secondes. Quelqu'un qui a regardé huit secondes n'a rien vu — il a
/// ouvert, puis refermé. Lui proposer « reprendre à 0:08 » met un choix
/// devant une non-décision.
const Duration seuilDeReprise = Duration(seconds: 10);

/// Au-dessus, on considère la vidéo finie.
///
/// Trente secondes avant la fin. C'est le générique, la phrase de conclusion,
/// le « à la prochaine séance » — et reprendre là donne l'impression que la
/// vidéo est cassée. Elle repart donc de zéro, ce qui est ce qu'on veut
/// quand on rouvre un cours déjà vu.
const Duration marqueDeFin = Duration(seconds: 30);

/// Le recul appliqué à la reprise.
///
/// Cinq secondes. On perd le fil d'une phrase coupée au milieu, et reprendre
/// exactement là où le son s'est arrêté oblige à revenir à la main — ce que
/// tout le monde fait, et que personne ne devrait avoir à faire.
const Duration reculDeReprise = Duration(seconds: 5);

/// Où reprendre, ou `null` pour recommencer.
///
/// `null` dans trois cas, et chacun pour sa raison :
///
///   * rien d'enregistré — première ouverture ;
///   * moins de [seuilDeReprise] — on n'a rien vu ;
///   * à moins de [marqueDeFin] du bout — on l'a finie.
Duration? reprendreA({
  required Duration? derniere,
  required Duration duree,
}) {
  if (derniere == null) return null;
  if (derniere < seuilDeReprise) return null;

  // Une durée inconnue ou nulle : on ne peut pas dire si c'est la fin. On
  // reprend, parce que le risque est d'oublier une heure de cours — et non de
  // rejouer un générique.
  if (duree > Duration.zero && derniere >= duree - marqueDeFin) return null;

  final cible = derniere - reculDeReprise;
  return cible < Duration.zero ? Duration.zero : cible;
}

/// La position vaut-elle la peine d'être retenue ?
///
/// Même seuil que la reprise, et c'est voulu : retenir une position qu'on ne
/// reprendra jamais remplit la base de lignes qui ne servent à rien.
///
/// Une vidéo finie l'efface plutôt que de l'écrire : c'est ce qui fait qu'un
/// cours revu repart du début.
bool vautLaPeineDeRetenir({
  required Duration position,
  required Duration duree,
}) {
  if (position < seuilDeReprise) return false;
  if (duree > Duration.zero && position >= duree - marqueDeFin) return false;
  return true;
}

/// Les vitesses de lecture proposées.
///
/// --- Pourquoi celles-là, et pas une de plus ---------------------------
///
/// Cinq, et 1× au milieu. Deux en dessous pour ce qu'on ne comprend pas du
/// premier coup — une démonstration, un énoncé dense — et deux au-dessus
/// pour réviser ce qu'on a déjà vu.
///
/// Pas de 0,25× : la parole y devient inintelligible, et c'est une option
/// qu'on essaie une fois. Pas de 3× non plus, pour la même raison dans
/// l'autre sens.
const List<double> vitessesDeLecture = [0.5, 0.75, 1.0, 1.5, 2.0];

/// La vitesse, telle qu'on l'écrit.
///
/// « 1× » et non « 1.0x » : c'est le signe de multiplication, et la virgule
/// décimale est française. « 0,75× » se lit ; « 0.75x » se lit comme un
/// identifiant.
String vitesseLisible(double vitesse) {
  if (vitesse == vitesse.roundToDouble()) return '${vitesse.round()}×';
  return '${vitesse.toString().replaceAll('.', ',')}×';
}

/// Un point de contrôle, tel que la barre le montre.
///
/// A8 demande les chapitres **et** les points de contrôle sur la barre. Les
/// deux sont des repères, mais ils ne disent pas la même chose : un chapitre
/// est un endroit où aller, un point de contrôle est un endroit où l'on a
/// répondu — ou pas.
class Repere {
  const Repere({required this.a, required this.label, this.repondu});

  final Duration a;
  final String label;

  /// Trois états, parce qu'il y a trois choses à dire.
  ///
  ///   * `null` — **un chapitre**. Un endroit où aller ; il n'y a rien à y
  ///     répondre, et lui dessiner une case à cocher vide ferait croire à un
  ///     devoir non fait.
  ///   * `false` — **un point de contrôle manqué**. C'est l'information la
  ///     plus utile de la barre : l'endroit où l'élève n'était plus là.
  ///   * `true` — **un point de contrôle répondu**.
  ///
  /// Un repère qui ne dit pas s'il est fait oblige à y aller pour le savoir,
  /// et c'est exactement ce qu'un élève qui révise ne veut pas faire.
  final bool? repondu;

  /// Vrai pour un chapitre, faux pour un point de contrôle.
  bool get estUnChapitre => repondu == null;
}

/// La position d'un repère sur la barre, de 0 à 1.
///
/// Rend `null` quand la durée est inconnue : poser un repère à 0 sur une
/// barre dont on ne connaît pas la longueur les empile tous à gauche, et la
/// barre devient illisible. Mieux vaut n'en montrer aucun.
double? partDuRepere(Repere repere, Duration duree) {
  if (duree <= Duration.zero) return null;
  final part = repere.a.inMilliseconds / duree.inMilliseconds;
  // Un repère hors bornes vient d'une durée qui a changé — un transcodage
  // qui a recoupé la vidéo. On le borne plutôt que de le laisser sortir de la
  // barre.
  if (part < 0) return 0;
  if (part > 1) return 1;
  return part;
}
