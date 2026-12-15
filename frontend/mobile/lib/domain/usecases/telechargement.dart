/// Les cours gardés sur l'appareil, et la place qu'ils prennent (A7).
///
/// A7 du 07/12 : « téléchargement réservé aux établissements abonnés,
/// fichier chiffré, "Gardé · 38 Mo", espace dans les réglages ».
///
/// --- Où vivent les fichiers, et ce que cela protège ---------------------
///
/// Dans le **dossier privé de l'application**. Sur Android, aucune autre
/// application ni aucun gestionnaire de fichiers n'y accède sans *root* ;
/// le fichier n'apparaît ni dans la galerie, ni dans « Téléchargements »,
/// et une désinstallation l'emporte.
///
/// Ce n'est pas du chiffrement, et il ne faut pas le présenter comme tel.
/// Un vrai chiffrement demanderait de déchiffrer **à la volée** — le
/// lecteur Flutter lit un chemin de fichier, il ne sait pas déchiffrer — ce
/// qui veut dire un petit serveur HTTP local dans l'application, de la
/// batterie, et des saccades sur les téléphones lents. Décision du 11/12 :
/// dossier privé, et on ne prétend pas faire plus.
///
/// --- Pourquoi un module pour deux divisions -----------------------------
///
/// Parce que **la place se dit mal**, et qu'un chiffre d'espace faux fait
/// effacer un cours qu'on voulait garder. Trois choses se décident ici :
/// l'unité, l'arrondi, et surtout ce qui peut être effacé.
library;

/// Un million d'octets, et non 1 048 576.
///
/// « Mo » et non « Mio » : c'est l'unité des forfaits de données, la seule
/// que la personne qui lit cet écran compare à quelque chose. Lui annoncer
/// 36 Mio pour un fichier que son opérateur facture 38 Mo, c'est lui faire
/// croire qu'on compte autrement — et sur ce sujet-là, elle a raison de s'en
/// inquiéter.
const int octetsParMo = 1000 * 1000;

/// La place, écrite comme on la lit.
///
/// Sous un méga-octet, on écrit « moins de 1 Mo » plutôt que « 0 Mo » : un
/// zéro fait croire que rien n'est gardé, et on cherche le fichier manquant.
/// Au-delà de mille, on passe au giga, avec une décimale — « 1,4 Go » se
/// lit, « 1432 Mo » se compte.
String placeLisible(int octets) {
  if (octets <= 0) return '0 Mo';
  final mo = octets / octetsParMo;
  if (mo < 1) return 'moins de 1 Mo';
  if (mo < 1000) return '${mo.round()} Mo';
  final go = mo / 1000;
  return '${go.toStringAsFixed(1).replaceAll('.', ',')} Go';
}

/// L'étiquette d'un élément gardé : « Gardé · 38 Mo ».
///
/// Le mot d'abord, le chiffre ensuite. Un état se dit avec un mot — la
/// couleur et l'icône ne le portent jamais seules — et le point médian est
/// le séparateur de la charte.
String etiquetteGardee(int octets) => 'Gardé · ${placeLisible(octets)}';

/// Un fichier posé sur l'appareil, tel que les réglages le voient.
class FichierGarde {
  const FichierGarde({
    required this.itemId,
    required this.titre,
    required this.octets,
    required this.recuperable,
  });

  final String itemId;
  final String titre;
  final int octets;

  /// Vrai quand le fichier existe aussi chez l'hébergeur.
  ///
  /// C'est la **seule** question qui décide d'un effacement, et c'est la
  /// même règle que la purge du septième jour (`purge_hors_ligne.dart`) :
  /// un chemin sans adresse distante est le fichier qu'un professeur vient
  /// de choisir et qui n'est pas encore parti. C'est la seule copie de son
  /// travail.
  final bool recuperable;
}

/// La place totale occupée.
int placeOccupee(List<FichierGarde> fichiers) =>
    fichiers.fold(0, (total, f) => total + (f.octets < 0 ? 0 : f.octets));

/// La place que « Libérer l'espace » rendrait vraiment.
///
/// **Pas le total.** Annoncer « libérer 420 Mo » puis en rendre 380 parce
/// que le reste n'était pas effaçable fait croire à une panne — ou pire,
/// fait recommencer en cherchant ce qui a résisté.
int placeLiberable(List<FichierGarde> fichiers) => fichiers
    .where((f) => f.recuperable)
    .fold(0, (total, f) => total + (f.octets < 0 ? 0 : f.octets));

/// Ce que les réglages disent quand il n'y a rien.
///
/// « Jeudi est vide » plutôt que « aucune donnée » : on dit l'état, pas
/// l'absence de lignes dans une table.
const String rienDeGarde =
    'Aucun cours n’est gardé sur ce téléphone pour l’instant.';

/// Pourquoi le téléchargement est refusé.
enum RefusDeTelechargement {
  /// Le compte n'est dans la classe d'aucun établissement.
  sansEcole,

  /// L'établissement existe, son abonnement est fermé.
  ecoleNonAbonnee,
}

/// Le verdict du serveur, et la phrase qui va avec.
class DroitDeTelecharger {
  const DroitDeTelecharger({required this.autorise, this.refus, this.finitLe});

  final bool autorise;
  final RefusDeTelechargement? refus;

  /// Jusqu'à quand l'accès est ouvert. Nul si jamais souscrit.
  final DateTime? finitLe;

  static RefusDeTelechargement? refusDepuisLeCode(String? code) =>
      switch (code) {
        'SANS_ECOLE' => RefusDeTelechargement.sansEcole,
        'ECOLE_NON_ABONNEE' => RefusDeTelechargement.ecoleNonAbonnee,
        _ => null,
      };
}

/// Ce qu'on dit à qui ne peut pas télécharger.
///
/// Deux phrases, parce que les deux refus demandent deux gestes différents,
/// et qu'un seul message enverrait la moitié des gens au mauvais endroit :
///
///   * **sans école** — il faut rejoindre une classe, et l'élève peut le
///     faire ; c'est de loin le cas le plus fréquent, la plupart des élèves
///     ne passant par aucune école ;
///   * **école non abonnée** — l'élève n'y peut rien lui-même, et lui dire
///     « rejoins une classe » le ferait tourner en rond dans celle où il
///     est déjà.
String motDuRefus(RefusDeTelechargement refus) => switch (refus) {
  RefusDeTelechargement.sansEcole =>
    'Garder un cours sur le téléphone est réservé aux élèves d’un '
        'établissement abonné. Rejoignez la classe de votre école pour l’ouvrir.',
  RefusDeTelechargement.ecoleNonAbonnee =>
    'L’abonnement de votre établissement est arrivé à son terme. Parlez-en à '
        'votre école : les cours gardés reviennent au renouvellement.',
};
