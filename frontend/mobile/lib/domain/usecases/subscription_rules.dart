/// Abonnement mensuel — formules et ce qu'elles ouvrent.
///
/// Remplace le système de crédits du 19/09 (24/09). Les crédits demandaient
/// à chacun de convertir une action en monnaie interne, puis cette monnaie
/// en francs : deux conversions avant de savoir si l'on peut se permettre de
/// publier une annonce. Un abonnement mensuel répond une fois pour toutes.
///
/// Même prix pour tous les profils : un professeur, un établissement, un
/// parent et un étudiant paient la même chose. Une grille par profil oblige
/// à justifier chaque écart, et personne n'a ces chiffres.
///
/// Toutes les valeurs vivent ici et nulle part ailleurs : un écran qui
/// affiche « 100 000 GNF » lit ce fichier, il ne l'écrit pas en dur.
library;

/// Les trois niveaux de compte.
enum SubscriptionPlan {
  /// Sans abonnement. On regarde, on est vu, mais on ne prend pas contact.
  ///
  /// Nomme « Basic » et non « Gratuit » : le mot apparait sur l'ecran de
  /// l'assistant, a cote du titre, et « Gratuit » s'y lisait comme la
  /// promesse que l'assistant l'etait.
  free('FREE', 'Basic', 0),

  /// Quatre cours et deux directs par mois.
  ///
  /// 100 000 GNF jusqu'au 18/10, et « Pro ». Le prix et le nom viennent
  /// desormais de `shared/formules/formules.json`, que lisent aussi le
  /// serveur et ses epreuves : un ecran qui annonce un prix pendant que le
  /// serveur en demande un autre est pire qu'un ecran sans prix.
  pro('PRO', 'Découverte', 50000),

  /// Cours et directs sans limite, assistant sans limite, questions
  /// pendant les directs, exercices corriges.
  master('MASTER', 'Illimité', 200000);

  const SubscriptionPlan(this.code, this.label, this.monthlyPriceGnf);

  final String code;
  final String label;

  /// Prix mensuel en francs guinéens.
  final int monthlyPriceGnf;

  static SubscriptionPlan fromCode(String? code) => SubscriptionPlan.values
      .firstWhere((p) => p.code == code, orElse: () => SubscriptionPlan.free);

  /// La formule mise en avant : celle qui débloque le geste que tout le
  /// monde vient faire — prendre contact.
  static const recommended = SubscriptionPlan.pro;

  /// Ce niveau couvre-t-il [other] ?
  bool covers(SubscriptionPlan other) => index >= other.index;
}

/// Ce que chaque fonction exige.
///
/// Le nom dit la fonction, pas le prix : quand une fonction change de
/// niveau, on modifie une ligne ici et aucun écran.
enum PaidFeature {
  /// Voir les coordonnées d'un professeur et lui écrire.
  contact(SubscriptionPlan.pro),

  /// Mettre un professeur en favori.
  favourites(SubscriptionPlan.pro),

  /// L'assistant : discussion et construction de cours.
  assistant(SubscriptionPlan.pro),

  /// Mettre son établissement en avant dans les listes.
  promotion(SubscriptionPlan.master),

  /// Vendre des cours vidéo.
  sellCourses(SubscriptionPlan.master);

  const PaidFeature(this.requires);

  /// La formule minimale qui l'ouvre.
  final SubscriptionPlan requires;
}

/// La formule courante ouvre-t-elle cette fonction ?
bool allows(SubscriptionPlan plan, PaidFeature feature) =>
    plan.covers(feature.requires);

/// Cette fonction est-elle ouverte, **essai compris** ?
///
/// --- Ce que [allows] ne savait pas -------------------------------------
///
/// [allows] ne reçoit qu'une formule et une fonction : il ne connaît ni la
/// date de création du compte, ni l'échéance. Or [effectivePlan] rend
/// [SubscriptionPlan.free] pendant l'essai — un compte en essai n'a rien
/// payé — et `allows(free, …)` est faux pour les cinq fonctions payantes.
///
/// Résultat, **dès le premier jour des soixante** : l'assistant ouvrait sa
/// feuille d'abonnement, écrire à un professeur répondait « fait partie du
/// compte Pro », les favoris aussi, la mise en avant et la vente de cours
/// également. L'essai ne servait à rien sur le téléphone.
///
/// Cette fonction a la même forme que [quotasEffectifs] et
/// [nomDeLaFormule], qui savaient déjà compter l'essai.
///
/// --- Sur la date, et dans quel sens elle peut se tromper ---------------
///
/// [creeLe] vient de la ligne locale, dont la date est posée par l'appareil.
/// Sur un second téléphone, elle vaut le jour où la fiche est descendue, donc
/// **plus tard** que la vraie création — jamais plus tôt. L'erreur ne peut
/// donc qu'ALLONGER l'essai à l'affichage : sur ce téléphone-là, l'écran
/// croit l'essai encore ouvert quand le serveur le dit fini.
///
/// Ce n'est pas une fuite — le serveur est l'autorité, il lit la vraie date
/// et refuse ce qui doit l'être — mais le refus arrivait alors du serveur, en
/// erreur, au lieu de la feuille d'abonnement.
///
/// Corrigé le 14/12 pour qui a du réseau : à chaque ouverture de session le
/// téléphone lit `GET /entitlements` et recopie la vraie date de création
/// (`poserLaFormuleDuServeur`). L'écart ne subsiste que sur un appareil qui
/// n'a jamais joint le serveur depuis que la fiche y est descendue.
bool droitOuvert({
  required SubscriptionPlan plan,
  required DateTime? renouvelleLe,
  required DateTime creeLe,
  required DateTime maintenant,
  required PaidFeature feature,
}) {
  if (plan != SubscriptionPlan.free &&
      isActive(plan, renouvelleLe, maintenant)) {
    return allows(plan, feature);
  }
  // L'essai ouvre tout — c'est sa définition, et `quotasEssai` le dit déjà
  // pour les quotas.
  return dansLEssai(creeLe, maintenant);
}

/// Ce qu'il manque pour y accéder, essai compris, ou `null` si c'est ouvert.
SubscriptionPlan? formuleManquante({
  required SubscriptionPlan plan,
  required DateTime? renouvelleLe,
  required DateTime creeLe,
  required DateTime maintenant,
  required PaidFeature feature,
}) =>
    droitOuvert(
      plan: plan,
      renouvelleLe: renouvelleLe,
      creeLe: creeLe,
      maintenant: maintenant,
      feature: feature,
    )
    ? null
    : feature.requires;

/// Ce qu'il manque pour y accéder, ou `null` si c'est déjà ouvert.
///
/// Rendre la formule attendue plutôt qu'un simple faux permet à l'écran de
/// dire *laquelle* prendre, au lieu de proposer la liste entière.
SubscriptionPlan? missingPlan(SubscriptionPlan plan, PaidFeature feature) =>
    allows(plan, feature) ? null : feature.requires;

/// Un abonnement reste valable jusqu'à la fin du mois payé.
///
/// Le jour même de l'échéance compte encore : couper à l'heure près punirait
/// un décalage de fuseau ou un paiement enregistré avec quelques minutes de
/// retard.
bool isActive(SubscriptionPlan plan, DateTime? renewsAt, DateTime now) {
  if (plan == SubscriptionPlan.free) return true;
  if (renewsAt == null) return false;
  final fin = DateTime(renewsAt.year, renewsAt.month, renewsAt.day + 1);
  return now.isBefore(fin);
}

/// La formule effective : celle qu'on a payée si elle court encore, sinon
/// le gratuit.
///
/// Un abonnement expiré ne retire rien de ce qui a été créé ; il referme
/// seulement ce qui se paie.
SubscriptionPlan effectivePlan(
  SubscriptionPlan plan,
  DateTime? renewsAt,
  DateTime now,
) => isActive(plan, renewsAt, now) ? plan : SubscriptionPlan.free;

// --- La fin de l’abonnement -----------------------------------------------
//
// Decision du proprietaire, 07/12 : « blocage immediat, 7 jours pour
// renouveler ».
//
// Ce qui precede ne fermait que ce qui se paie : `effectivePlan` retombait
// sur le gratuit et le compte gardait ses cours. Ce qui suit va plus loin,
// et il faut le dire franchement : **un cours achete et deja telecharge
// cesse de se lire** le lendemain de l’echeance, et son fichier est efface
// du telephone au septieme jour.
//
// C’est un choix commercial, pas une contrainte technique. Il se defend --
// l’abonnement paie l’hebergement et la bande passante d’un catalogue, pas
// un fichier -- mais il se retourne contre le produit si personne ne
// l’annonce : une famille qui a paye 45 000 GNF un cours et ne peut plus
// l’ouvrir sans le dire a l’avance ne renouvelle pas, elle se plaint.
//
// D’ou les deux regles ci-dessous, qui existent pour etre AFFICHEES :
// le jour ou la lecture s’arrete, et le jour ou le fichier part.

/// Le delai avant que les fichiers de l’appareil soient effaces.
///
/// Sept jours, comme l’essai : c’est le meme ordre de grandeur, et deux
/// delais differents dans la meme application obligeraient a expliquer
/// pourquoi.
const int joursAvantPurge = 7;

/// La lecture est-elle fermee ?
///
/// Vrai des le lendemain de l’echeance -- `isActive` donne le jour meme,
/// et cette regle ne fait que lire son contraire. Le gratuit n’est jamais
/// bloque : il n’a rien a renouveler.
bool lectureBloquee(SubscriptionPlan plan, DateTime? renewsAt, DateTime now) =>
    !isActive(plan, renewsAt, now);

/// Le jour ou les fichiers partent, ou `null` si rien n’est en sursis.
///
/// Compte a partir de l’echeance, pas du jour ou l’on s’en apercoit : un
/// compte rouvert le cinquieme jour doit lire le meme chiffre que celui qui
/// a regarde chaque matin.
DateTime? purgeLe(SubscriptionPlan plan, DateTime? renewsAt) {
  if (plan == SubscriptionPlan.free || renewsAt == null) return null;
  return DateTime(
    renewsAt.year,
    renewsAt.month,
    renewsAt.day + 1 + joursAvantPurge,
  );
}

/// Les jours qui restent avant la purge, arrondis vers le haut.
///
/// `null` quand il n’y a rien a purger ; `0` quand c’est fait. Arrondi vers
/// le haut parce que « 0 jour » se lit « c’est perdu » : tant qu’il reste
/// une heure, la phrase doit dire 1.
int? joursAvantEffacement(
  SubscriptionPlan plan,
  DateTime? renewsAt,
  DateTime now,
) {
  final jour = purgeLe(plan, renewsAt);
  if (jour == null) return null;
  final reste = jour.difference(now);
  if (reste.isNegative || reste == Duration.zero) return 0;
  return (reste.inMilliseconds / Duration.millisecondsPerDay).ceil();
}

/// Les fichiers telecharges doivent-ils etre effaces maintenant ?
///
/// ⚠ Ce que cette regle NE dit PAS : *quels* fichiers. Un `localPath` du
/// telephone est soit la copie d’un cours telecharge -- elle a un
/// `remoteUrl` a cote d’elle -- soit le fichier qu’un professeur vient de
/// choisir et qui n’est pas encore parti au serveur. Le second est la SEULE
/// copie de son travail. L’effacer serait une perte irreparable, et c’est
/// `purgerLesCopies` qui porte ce tri.
bool purgeDue(SubscriptionPlan plan, DateTime? renewsAt, DateTime now) {
  final jour = purgeLe(plan, renewsAt);
  if (jour == null) return false;
  return !now.isBefore(jour);
}

// --- Les quotas, et l'essai ------------------------------------------------
//
// Ce qui precede repond par oui ou par non : une fonction est ouverte ou
// fermee. Ce qui suit compte — « deux directs par mois » ne s'exprime pas
// autrement, et c'est ce qui est vendu depuis le 18/10.
//
// **Jumeau de `backend/api/_lib/formules.ts`.** Le serveur reste l'autorite :
// c'est lui qui accorde ou refuse, parce que l'APK circule par Bluetooth et
// se decompile en quelques minutes. Ce module sert a *afficher* — dire ce
// qu'il reste, et pourquoi une porte est fermee, sans attendre un aller-retour.

/// Ce qui se consomme.
enum Ressource { assistant, direct, cours }

/// La periode sur laquelle un quota se remet a zero.
enum Periode { jour, quinzaine, mois, jamais }

/// Une limite : `max` a `null` veut dire sans limite.
class Quota {
  const Quota(this.max, this.periode);
  final int? max;
  final Periode periode;
}

/// Sept jours, et ce qu'ils ouvrent.
const int joursEssai = 60;

/// Les derniers jours de l'essai, où l'on demande la souscription.
///
/// Dix, **une fois par jour**. Un rappel à chaque ouverture se ferme sans se
/// lire : on apprend à le fermer avant de l'avoir vu. Et un seul rappel la
/// veille arrive quand la décision ne se prend plus.
const int joursDeRelance = 10;

/// Trois questions par jour, essai compris.
///
/// Chaque question part chez un fournisseur facture au jeton : offrir
/// l'assistant sans limite pendant sept jours reviendrait a payer la
/// curiosite de qui ne restera pas.
const int assistantParJour = 3;

const Map<Ressource, Quota> _quotasGratuit = {
  Ressource.assistant: Quota(assistantParJour, Periode.jour),
  Ressource.direct: Quota(1, Periode.quinzaine),
  Ressource.cours: Quota(1, Periode.mois),
};

const Map<Ressource, Quota> _quotasDecouverte = {
  Ressource.assistant: Quota(assistantParJour, Periode.jour),
  Ressource.direct: Quota(2, Periode.mois),
  Ressource.cours: Quota(4, Periode.mois),
};

const Map<Ressource, Quota> _quotasIllimite = {
  Ressource.assistant: Quota(null, Periode.jamais),
  Ressource.direct: Quota(null, Periode.jamais),
  Ressource.cours: Quota(null, Periode.jamais),
};

/// L'essai : **tout ouvert**, soixante jours.
///
/// --- Ce qui a changé le 12/12 -------------------------------------------
///
/// L'assistant gardait son plafond de trois questions par jour, parce que
/// chaque question part chez un fournisseur facturé au jeton. La décision
/// du propriétaire est sans exception : « toutes les features doivent être
/// disponibles sans jamais demander de paiement ».
///
/// Une règle qui souffre une exception n'est plus une règle : elle devient
/// une discussion au support, un compte à la fois, et le premier qui tombe
/// sur le plafond écrit pour demander pourquoi on lui a promis « tout ».
///
/// ⚠ Ce que cela coûte : soixante jours d'assistant sans plafond par compte
/// créé. La barrière restante est le budget mensuel du serveur, qui est
/// **global** — il protège la facture, pas le compte.
const Map<Ressource, Quota> quotasEssai = {
  Ressource.assistant: Quota(null, Periode.jamais),
  Ressource.direct: Quota(null, Periode.jamais),
  Ressource.cours: Quota(null, Periode.jamais),
};

/// Faut-il demander la souscription aujourd'hui ?
///
/// --- La règle, et ses deux bords ---------------------------------------
///
/// Les dix derniers jours de l'essai, **une fois par jour**.
///
///   * **pas à chaque ouverture** : un rappel qui revient cinq fois par jour
///     se ferme sans se lire, et on apprend le geste de le fermer avant même
///     de l'avoir vu. Il ne vend plus rien, il agace ;
///   * **pas une seule fois** non plus. Un rappel la veille arrive quand la
///     décision ne se prend plus : il faut dix jours pour trouver l'argent,
///     en parler à quelqu'un, aller au kiosque.
///
/// [derniereVue] est le jour du dernier rappel, en `AAAA-MM-JJ`, ou nul s'il
/// n'y en a jamais eu. Une **date** et non un horodatage : « une fois par
/// jour » se compare par jour, et deux ouvertures à 23 h 59 et 00 h 01 sont
/// deux jours — c'est ce qu'on veut.
bool relanceDue({
  required SubscriptionPlan plan,
  required DateTime creeLe,
  required DateTime maintenant,
  required String? derniereVue,
}) {
  // Un compte qui paie n'a rien à souscrire : lui demander de l'argent
  // serait en redemander à qui vient d'en donner.
  if (plan != SubscriptionPlan.free) return false;

  final restants = joursDEssaiRestants(creeLe, maintenant);

  // Zéro veut dire « l'essai est fini » : il n'y a plus rien à prolonger, et
  // l'écran de blocage dit déjà quoi faire. Continuer serait répéter à
  // quelqu'un qu'il est en retard.
  if (restants <= 0 || restants > joursDeRelance) return false;

  return derniereVue != jourDe(maintenant);
}

/// Le titre du rappel.
///
/// Le nombre de jours, parce que c'est la seule chose qui change d'un jour à
/// l'autre et la seule qui fasse lire le rappel. « Dernier jour » à 1 et non
/// « dans 1 jours » : la faute se voit, et « 1 jour » laisse croire qu'il en
/// reste un entier quand il reste des heures.
String titreDeLaRelance(int joursRestants) => joursRestants <= 1
    ? 'Dernier jour de votre essai'
    : 'Votre essai se termine dans $joursRestants jours';

/// Ce que le rappel dit, et ce qu'il ne dit pas.
///
/// Il ne liste pas ce qui se fermera : cela dépend du compte — un élève ne
/// perd pas la même chose qu'un professeur ou qu'une école — et une liste
/// fausse pour l'un des trois ferait plus de tort que pas de liste. La même
/// phrase que sur le site, mot pour mot : c'est le même compte.
const String phraseDeLaRelance =
    'Pendant l’essai, tout est ouvert. Ensuite, ce qui reste ouvert dépend '
    'de votre formule.';

/// Le jour, en `AAAA-MM-JJ`. C'est la clé du « une fois par jour ».
String jourDe(DateTime quand) =>
    quand.toUtc().toIso8601String().substring(0, 10);

/// Comment une periode se dit a quelqu'un.
///
/// `Periode.quinzaine` se lisait « quinzaine » nulle part : l'enumeration
/// existait depuis le 18/10 sans qu'aucun ecran n'ait a l'ecrire. L'ecran
/// d'arrivee l'ecrit, et il vaut mieux une traduction qu'une phrase tapee a
/// la main a cote d'un nombre lu dans les regles.
String periodeEnMots(Periode periode) => switch (periode) {
  Periode.jour => 'par jour',
  Periode.quinzaine => 'tous les quinze jours',
  Periode.mois => 'par mois',
  Periode.jamais => 'sans limite',
};

// `promesseDuGratuit()` a ete retiree le 08/11 avec la ligne qu'elle
// composait sur l'ecran d'arrivee. Elle annoncait « sept jours tout
// ouvert. Ensuite, gratuit : … » : une promesse de prix sur le premier
// ecran, la ou le produit doit dire ce qu'il fait.
//
// `periodeEnMots` reste : elle traduit une periode, et cela sert partout
// ou un quota se lit — la boutique, un plafond atteint.

/// Les quotas d'une formule.
Map<Ressource, Quota> quotasDe(SubscriptionPlan plan) => switch (plan) {
  SubscriptionPlan.free => _quotasGratuit,
  SubscriptionPlan.pro => _quotasDecouverte,
  SubscriptionPlan.master => _quotasIllimite,
};

/// Le compte est-il encore dans ses soixante premiers jours ?
bool dansLEssai(DateTime creeLe, DateTime maintenant) =>
    maintenant.isBefore(creeLe.add(const Duration(days: joursEssai)));

/// Ce qu'il reste d'essai, en jours entiers — 0 s'il est fini.
///
/// Un jour entame compte pour un jour entier : arrondir vers le bas dirait
/// « il reste 1 jour » a quelqu'un qui en a encore un et demi, et l'ecran
/// qui pousse a s'abonner mentirait dans le sens qui l'arrange.
int joursDEssaiRestants(DateTime creeLe, DateTime maintenant) {
  final reste = creeLe
      .add(const Duration(days: joursEssai))
      .difference(maintenant);
  if (reste.isNegative || reste == Duration.zero) return 0;
  return (reste.inMilliseconds / Duration.millisecondsPerDay).ceil();
}

/// Les quotas qui s'appliquent vraiment, essai compris.
Map<Ressource, Quota> quotasEffectifs({
  required SubscriptionPlan plan,
  required DateTime? renouvelleLe,
  required DateTime creeLe,
  required DateTime maintenant,
}) {
  if (plan != SubscriptionPlan.free &&
      isActive(plan, renouvelleLe, maintenant)) {
    return quotasDe(plan);
  }
  return dansLEssai(creeLe, maintenant) ? quotasEssai : _quotasGratuit;
}

/// Le nom a afficher, essai compris.
String nomDeLaFormule({
  required SubscriptionPlan plan,
  required DateTime? renouvelleLe,
  required DateTime creeLe,
  required DateTime maintenant,
}) {
  if (plan != SubscriptionPlan.free &&
      isActive(plan, renouvelleLe, maintenant)) {
    return plan.label;
  }
  return dansLEssai(creeLe, maintenant) ? 'Essai' : SubscriptionPlan.free.label;
}

/// Ce qu'il reste sur un quota, ou `null` s'il est sans limite.
int? restantSur(Quota quota, int consomme) {
  final max = quota.max;
  if (max == null) return null;
  final utilise = consomme < 0 ? 0 : consomme;
  final reste = max - utilise;
  return reste < 0 ? 0 : reste;
}
