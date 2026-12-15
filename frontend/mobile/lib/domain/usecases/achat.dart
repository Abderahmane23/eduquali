/// L'achat d'un cours vidéo, et ce que l'écran en dit.
///
/// A6 de la liste du 07/12 : « achat Orange Money, reçu, accès immédiat ».
/// Le serveur et le site le faisaient depuis le 23/10 ; le téléphone, non —
/// son bouton « Acheter · 25 000 GNF » ouvrait le lecteur, qui répondait
/// « vidéo indisponible » parce que le cours n'était pas payé.
///
/// --- Pourquoi un module pour quatre états et un compte à rebours --------
///
/// Parce que **rien ici ne décide qu'un cours est payé**. L'état vient du
/// serveur, qui le tient d'un webhook signé par l'opérateur. Un écran qui
/// conclurait lui-même ouvrirait un cours que personne n'a réglé.
///
/// Ce qui se décide ici, en revanche, se décide mal dans un widget : combien
/// de temps on interroge, ce qu'on dit à chaque état, et quand on s'arrête.
library;

/// Le portefeuille qui paie.
enum Portefeuille {
  orangeMoney('OM', 'Orange Money'),
  mtnMoMo('MOMO', 'MTN MoMo');

  const Portefeuille(this.code, this.nom);

  /// Ce que le serveur attend dans `method`.
  final String code;

  /// Ce que l'écran affiche. Les deux noms sont ceux des opérateurs, écrits
  /// comme ils s'écrivent sur leurs propres affiches.
  final String nom;

  static Portefeuille? depuisLeCode(String? code) => switch (code) {
    'OM' => Portefeuille.orangeMoney,
    'MOMO' => Portefeuille.mtnMoMo,
    _ => null,
  };
}

/// L'intervalle entre deux relectures de l'état.
///
/// Cinq secondes. Moins serait du gaspillage de forfait pour une
/// confirmation qui dépend d'un geste humain — le payeur doit sortir son
/// téléphone, lire la demande et taper son code.
const Duration intervalleDeRelecture = Duration(seconds: 5);

/// Combien de relectures au plus.
///
/// Trente, soit deux minutes et demie. Au-delà, le payeur n'a pas confirmé,
/// et continuer à interroger ne consomme plus que ses données.
///
/// **L'arrêt n'est pas un échec.** Le paiement peut encore aboutir : le
/// webhook arrivera, et le cours s'ouvrira à la prochaine ouverture de la
/// fiche. C'est ce que l'écran doit dire, et c'est pourquoi ce nombre vit
/// ici plutôt que dans une boucle.
const int relecturesMaximum = 30;

/// L'état d'une demande d'achat, tel que l'écran le traite.
enum EtatDeLAchat {
  /// La demande est enregistrée, le paiement n'est pas confirmé.
  enAttente,

  /// Payé. Le cours s'ouvre.
  paye,

  /// Refusé, annulé, ou expiré. **Rien n'a été débité.**
  echoue,
}

/// L'état, lu depuis ce que rend le serveur.
///
/// Tout ce qui n'est ni `PAID` ni un échec connu compte comme « en
/// attente » : un état inconnu venu d'un opérateur ne doit ni ouvrir le
/// cours, ni annoncer un échec qui n'a pas eu lieu.
EtatDeLAchat etatDeLAchat(String? statut) => switch (statut) {
  'PAID' => EtatDeLAchat.paye,
  'FAILED' || 'CANCELLED' || 'EXPIRED' => EtatDeLAchat.echoue,
  _ => EtatDeLAchat.enAttente,
};

/// L'état d'une demande de **formule**.
///
/// Même lecture que pour un cours, à une différence près, et c'est toute la
/// raison de cette fonction : `PAID` ne suffit pas. Le serveur constate le
/// paiement, PUIS pose la formule sur le compte ; tant que [posee] est faux,
/// le compte n'a rien de plus, et annoncer « c'est ouvert » ferait rouvrir un
/// cours qui se refuserait. On attend donc, et l'écran le dit.
///
/// Un échec reste un échec, que la formule soit posée ou non — elle ne peut
/// pas l'être.
EtatDeLAchat etatDeLaFormule({required String? statut, required bool posee}) {
  if (posee) return EtatDeLAchat.paye;
  final lu = etatDeLAchat(statut);
  return lu == EtatDeLAchat.echoue ? lu : EtatDeLAchat.enAttente;
}

/// Faut-il continuer à interroger le serveur ?
///
/// Non dès que l'état est tranché, et non au-delà de [relecturesMaximum].
bool continuerADemander({required EtatDeLAchat etat, required int tours}) =>
    etat == EtatDeLAchat.enAttente && tours < relecturesMaximum;

/// Ce que l'écran dit pendant l'attente.
///
/// Deux phrases différentes, parce que les deux situations demandent deux
/// gestes différents :
///
///   * **le téléphone a sonné** — il faut valider la demande de l'opérateur,
///     sur l'appareil du payeur, qui n'est pas forcément celui-ci ;
///   * **aucune confirmation n'est partie** — l'opérateur n'a pas été
///     joint ; la demande est enregistrée et se règlera autrement.
String motDAttente({
  required bool confirmationAttendue,
  required Portefeuille? portefeuille,
  required String montant,
}) {
  if (!confirmationAttendue) {
    return 'Demande enregistrée. Il reste à régler $montant.';
  }
  final nom = portefeuille?.nom ?? 'L’opérateur';
  return 'Validez le paiement de $montant sur votre téléphone. '
      '$nom vous a envoyé une demande de confirmation.';
}

/// Le reçu d'un achat payé.
///
/// --- Pourquoi la référence y figure -------------------------------------
///
/// Parce que c'est la seule chose qu'on peut donner au support d'un
/// opérateur, et la seule qu'une famille puisse opposer à « nous n'avons
/// rien reçu ». Un reçu qui ne porte que le montant et la date ne prouve
/// rien : il se retape.
class Recu {
  const Recu({
    required this.titreDuCours,
    required this.montant,
    required this.portefeuille,
    required this.paye,
    required this.reference,
    required this.essai,
  });

  final String titreDuCours;
  final int montant;
  final Portefeuille? portefeuille;

  /// Quand le paiement a été confirmé. Nul tant qu'il ne l'est pas.
  final DateTime? paye;

  /// La référence de l'opération chez l'opérateur, ou l'identifiant de la
  /// demande à défaut. Jamais vide : c'est ce qu'on dicte au téléphone.
  final String reference;

  /// Un paiement de bac à sable.
  ///
  /// **Il doit se voir, y compris quand il « réussit ».** Sans mention, une
  /// démonstration passe pour une vente, et on ne cherche l'argent que des
  /// semaines plus tard.
  final bool essai;
}
