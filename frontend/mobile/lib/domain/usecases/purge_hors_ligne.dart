/// Ce que la purge efface, et ce qu'elle ne touche jamais.
///
/// Décision du propriétaire, 07/12 : la lecture s'arrête dès la fin de
/// l'abonnement, et les fichiers de l'appareil partent au septième jour sans
/// renouvellement. Le *quand* vit dans `subscription_rules.dart` ; le *quoi*
/// vit ici.
///
/// --- Pourquoi un module séparé pour une liste de chemins ------------------
///
/// Parce que le tri est la seule chose qui empêche une perte irréparable, et
/// qu'un tri enfoui dans une requête SQL ne se teste pas.
///
/// Un `localPath` du téléphone recouvre deux choses :
///
///   * **la copie d'un cours téléchargé.** Le fichier existe aussi chez
///     Cloudflare, et `remoteUrl` le dit. L'effacer coûte un
///     re-téléchargement, rien de plus.
///   * **le fichier qu'un professeur vient de choisir** et qui n'est pas
///     encore parti au serveur. `remoteUrl` est nul. C'est la SEULE copie de
///     son travail — il a filmé son cours, il l'a déposé, il attend du
///     réseau. L'effacer détruit un cours.
///
/// La règle tient donc en une phrase : **on n'efface que ce qu'on sait
/// retrouver.** Un chemin sans adresse distante n'est jamais touché, quel que
/// soit l'état de l'abonnement, et quel que soit le rôle du compte — un
/// professeur peut être abonné et expiré comme les autres.
library;

/// Un fichier posé sur l'appareil, tel que la purge le voit.
///
/// Volontairement pauvre : un identifiant, un chemin, et l'adresse distante
/// s'il y en a une. La purge n'a pas besoin du titre, du chapitre ni de la
/// durée, et lui donner la ligne entière inviterait à décider sur autre
/// chose que ces trois champs.
class FichierLocal {
  const FichierLocal({
    required this.id,
    required this.localPath,
    this.remoteUrl,
  });

  final String id;
  final String localPath;

  /// L'adresse chez l'hébergeur. Nulle tant que le fichier n'est pas parti.
  final String? remoteUrl;

  /// Le fichier existe-t-il ailleurs que sur ce téléphone ?
  bool get retrouvable {
    final url = remoteUrl?.trim();
    return url != null && url.isNotEmpty;
  }
}

/// Ce que la purge efface : les copies, et rien d'autre.
///
/// Rend les fichiers à effacer plutôt qu'un booléen par fichier : l'appelant
/// a besoin de la liste pour supprimer les fichiers puis vider les colonnes
/// en une transaction, et la compter donne la phrase à afficher.
List<FichierLocal> copiesAEffacer(Iterable<FichierLocal> fichiers) => [
  for (final f in fichiers)
    if (f.retrouvable) f,
];

/// Ce que la purge laisse, et qui demande une phrase à part.
///
/// Un professeur dont l'abonnement expire garde ses dépôts en attente. Le
/// dire est utile : sans cela il croit que tout est parti, et il refilme.
List<FichierLocal> gardesCarIrremplacables(Iterable<FichierLocal> fichiers) => [
  for (final f in fichiers)
    if (!f.retrouvable) f,
];
