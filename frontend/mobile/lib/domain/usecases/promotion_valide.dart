/// Ce qu'une mise en avant doit porter avant de partir.
///
/// --- Pourquoi une règle ici alors que le serveur tranche ----------------
///
/// Le serveur refuse un titre vide par un 422, et c'est lui l'autorité : l'APK
/// circule par Bluetooth et se décompile en quelques minutes.
///
/// Mais sur une connexion guinéenne, un aller-retour pour apprendre qu'on a
/// oublié le titre, c'est dix secondes devant un écran qui tourne. Refuser
/// tout de suite est une politesse, pas une règle — et c'est la différence
/// entre les deux endroits.
///
/// --- Pourquoi une fonction pure -----------------------------------------
///
/// Ces règles vivaient dans `PromotionsRepository.publish`, qui écrivait en
/// base. Les éprouver demandait donc une base, un moteur de synchronisation et
/// un compte — pour vérifier qu'un titre vide est refusé.
///
/// Et quand la publication a quitté le dépôt pour le serveur (24/10), les
/// épreuves sont parties avec, alors que les règles, elles, restaient vraies.
library;

/// Pourquoi une promotion ne peut pas partir, ou `null` si elle peut.
///
/// Le message est écrit pour être affiché tel quel : c'est ce que l'école
/// lit, et « champ invalide » ne dit pas quoi faire.
String? pourquoiPasEnLigne({
  required String titre,
  required List<String> images,
  String? message,
}) {
  if (titre.trim().isEmpty) {
    return 'Donnez un titre à votre promotion.';
  }
  // Cent vingt : la limite du serveur. La dire ici évite un refus après
  // l'envoi des images, qui est le moment le plus coûteux.
  if (titre.trim().length > titreMax) {
    return 'Le titre ne doit pas dépasser $titreMax caractères.';
  }

  // Sans image ni vidéo, il n'y a rien à montrer : la promotion coûterait une
  // mise en avant pour une ligne de texte.
  if (images.isEmpty) {
    return 'Ajoutez au moins une image ou vidéo.';
  }
  if (images.length > imagesMax) {
    return 'Quatre images au maximum.';
  }

  if (message != null && message.trim().length > messageMax) {
    return 'Le message ne doit pas dépasser $messageMax caractères.';
  }

  return null;
}

/// Les trois bornes, les mêmes que celles du serveur.
///
/// Elles y sont écrites dans un schéma Zod. Deux copies, donc — et une
/// épreuve du serveur les compare, parce qu'un plafond plus généreux ici
/// ferait envoyer des images avant d'apprendre le refus.
const titreMax = 120;
const messageMax = 400;
const imagesMax = 4;

/// Combien de jours une promotion reste en ligne, par défaut.
///
/// Trente : un mois d'affichage pour une formule mensuelle. Le serveur accepte
/// de sept à quatre-vingt-dix.
const joursParDefaut = 30;
const joursMin = 7;
const joursMax = 90;
