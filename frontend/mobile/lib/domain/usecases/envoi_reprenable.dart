/// Un envoi qui reprend là où il s'est arrêté.
///
/// A2 de la liste du 07/12 : « import multiple, barre déterminée, poids,
/// temps restant, **reprise après coupure** ».
///
/// --- Pourquoi le dépôt actuel ne reprend pas --------------------------
///
/// Il passe par une adresse présignée et un seul `PUT`. Le fichier part d'un
/// bloc : une coupure à 90 % perd les 90 %, et sur une ligne guinéenne un
/// fichier de 300 Mo ne passe pas souvent d'un bloc.
///
/// Un envoi en **parties** change cela. Chaque partie est confirmée par
/// l'hébergeur ; une coupure ne perd que la partie en vol, et la reprise
/// repart de la suivante.
///
/// --- La contrainte qui décide de la taille des parties ---------------
///
/// R2 suit le protocole S3 : **toute partie sauf la dernière fait au moins
/// 5 Mio**. Ce n'est pas un réglage, c'est le protocole — une partie plus
/// petite est refusée à la confirmation, donc après l'avoir envoyée.
///
/// Sur une ligne à 200 kbit/s, 5 Mio prennent trois minutes et demie. C'est
/// long, et c'est ce qu'on perd au pire. On ne peut pas faire mieux sans
/// quitter R2, et c'est écrit ici pour que personne ne cherche.
library;

/// La taille d'une partie.
///
/// 5 Mio, le plancher du protocole. Pas plus : chaque mégaoctet au-dessus est
/// du travail perdu en plus à chaque coupure.
const int tailleDUnePartie = 5 * 1024 * 1024;

/// Combien de parties pour un fichier de cette taille.
///
/// Au moins une, même pour un fichier vide : un envoi sans partie n'a rien à
/// confirmer, et la confirmation échouerait sur une liste vide.
int nombreDeParties(int octets) {
  if (octets <= tailleDUnePartie) return 1;
  return (octets / tailleDUnePartie).ceil();
}

/// Les octets d'une partie donnée, bornes comprises.
///
/// La dernière partie est plus courte, et c'est la seule que le protocole
/// autorise à l'être.
({int debut, int fin}) bornesDeLaPartie(int numero, int octets) {
  assert(numero >= 1, 'les parties sont numérotées à partir de 1');
  final debut = (numero - 1) * tailleDUnePartie;
  final fin = debut + tailleDUnePartie;
  return (debut: debut, fin: fin > octets ? octets : fin);
}

/// L'état d'un envoi, tel que l'écran l'affiche.
class EtatDeLEnvoi {
  const EtatDeLEnvoi({
    required this.octetsTotal,
    required this.partiesFaites,
    required this.secondesEcoulees,
  });

  /// Le poids du fichier. A2 demande qu'il soit affiché.
  final int octetsTotal;

  /// Les numéros de parties déjà confirmées par l'hébergeur.
  ///
  /// Un ensemble et non un compteur : une reprise peut confirmer les parties
  /// dans un autre ordre, et un compteur ne saurait pas laquelle manque.
  final Set<int> partiesFaites;

  final int secondesEcoulees;

  int get parties => nombreDeParties(octetsTotal);

  /// Les octets réellement confirmés.
  ///
  /// Comptés partie par partie, parce que la dernière est plus courte :
  /// `partiesFaites.length * tailleDUnePartie` dépasserait le poids du
  /// fichier, et la barre finirait à 103 %.
  int get octetsFaits {
    var total = 0;
    for (final numero in partiesFaites) {
      final bornes = bornesDeLaPartie(numero, octetsTotal);
      total += bornes.fin - bornes.debut;
    }
    return total;
  }

  /// La part faite, de 0 à 1.
  ///
  /// Une **barre déterminée** (A2) : on connaît le poids, donc on sait où on
  /// en est. C'est ce que la charte demande au-delà de 10 s — une roue
  /// indéterminée pour un envoi de cinq minutes ne dit pas s'il avance.
  double get part => octetsTotal == 0 ? 1 : octetsFaits / octetsTotal;

  bool get fini => partiesFaites.length >= parties;

  /// Les parties qui restent, dans l'ordre.
  ///
  /// C'est la liste de la reprise : après une coupure, on recharge l'état et
  /// on repart d'ici. Rien à redemander à l'hébergeur — il a confirmé, on l'a
  /// noté.
  List<int> get partiesARefaire => [
    for (var n = 1; n <= parties; n++)
      if (!partiesFaites.contains(n)) n,
  ];

  /// Le temps restant, ou `null` quand on ne peut pas le dire.
  ///
  /// --- Pourquoi `null` plutôt qu'une estimation ------------------------
  ///
  /// Un débit calculé sur deux secondes de transfert mobile est du bruit :
  /// la première partie passe en rafale sur le Wi-Fi d'un cybercafé puis la
  /// ligne retombe, et l'écran annonce « il reste 12 secondes » pendant huit
  /// minutes.
  ///
  /// Deux conditions avant de parler : **une partie confirmée au moins**, et
  /// **trois secondes écoulées**. En dessous, l'écran n'affiche rien — et
  /// rien vaut mieux qu'un chiffre faux, parce qu'un chiffre faux fait
  /// refermer l'application.
  Duration? get tempsRestant {
    if (fini) return Duration.zero;
    if (partiesFaites.isEmpty || secondesEcoulees < 3) return null;

    final debit = octetsFaits / secondesEcoulees;
    if (debit <= 0) return null;

    final reste = octetsTotal - octetsFaits;
    return Duration(seconds: (reste / debit).ceil());
  }
}

/// Le poids d'un fichier, écrit comme on le lit.
///
/// « 38 Mo » et non « 39 845 888 octets ». A7 emploie exactement cette forme
/// — « Gardé · 38 Mo » — et c'est la même règle partout : un nombre vient
/// avec son unité.
///
/// Mégaoctets décimaux (10⁶) et non mébioctets : c'est ce qu'affichent les
/// téléphones et ce qu'annoncent les forfaits, donc c'est ce que la personne
/// reconnaît. Les parties, elles, se comptent en mébioctets parce que c'est
/// le protocole qui le demande — les deux unités cohabitent, chacune là où
/// elle a un sens.
String poidsLisible(int octets) {
  if (octets < 1000) return '$octets o';
  if (octets < 1000 * 1000) return '${(octets / 1000).round()} Ko';

  final mo = octets / (1000 * 1000);
  // Une décimale sous 100 Mo, aucune au-dessus : « 7,4 Mo » se lit, « 342,7 Mo »
  // donne une précision que personne n'utilise.
  return mo < 100
      ? '${mo.toStringAsFixed(1).replaceAll('.', ',')} Mo'
      : '${mo.round()} Mo';
}
