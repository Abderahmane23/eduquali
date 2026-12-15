/// Une vidéo ou une ressource, et ce qu'il faut pour la déposer.
///
/// A1 et A3 de la liste du 07/12 :
///
///   * **A1** — modèle : matière, chapitre, titre, niveau, description,
///     fichiers, propriétaire, prix facultatif ;
///   * **A3** — formulaire : titre, matière et description obligatoires ;
///     chapitre et niveau facultatifs ; brouillon gardé.
///
/// --- Pourquoi un module pur, et pas des règles dans l'écran -------------
///
/// Parce que ces règles décident ce qui part au serveur, et que l'écran n'est
/// pas le seul à déposer : le site a son propre formulaire, et le serveur
/// revalide. Trois endroits, et une règle écrite dans un seul d'entre eux est
/// une règle que les deux autres contredisent.
///
/// Le jumeau du site est `frontend/web/src/lib/ressource.ts`, et
/// `ressource_test.dart` compare les deux listes de champs obligatoires.
library;

/// Ce qu'une ressource peut être.
///
/// Les trois mêmes codes qu'en base (`course_items.kind`), et c'est voulu : un
/// quatrième genre se déclare ici, en base et dans la contrainte `check`, ou
/// nulle part.
enum GenreRessource {
  video('VIDEO', 'Vidéo'),
  document('DOCUMENT', 'Document'),
  lien('LINK', 'Lien');

  const GenreRessource(this.code, this.label);

  final String code;
  final String label;

  static GenreRessource depuisCode(String? code) => GenreRessource.values
      .firstWhere((g) => g.code == code, orElse: () => GenreRessource.video);

  /// Ce genre attend-il un fichier ?
  ///
  /// Un lien n'en attend pas : le professeur l'a choisi public, et il n'y a
  /// rien à déposer. Exiger un fichier pour un lien bloquerait un dépôt
  /// valable ; ne pas l'exiger pour une vidéo laisserait publier un cours
  /// vide.
  bool get attendUnFichier => this != GenreRessource.lien;
}

/// Un brouillon de ressource, tel que le formulaire le tient.
///
/// Tout est facultatif ici, et c'est le point : un brouillon se garde
/// **incomplet**. C'est la validation qui dit ce qui manque, au moment du
/// dépôt et non à chaque frappe.
class BrouillonRessource {
  const BrouillonRessource({
    this.titre = '',
    this.description = '',
    this.subjectId,
    this.levelId,
    this.chapterId,
    this.genre = GenreRessource.video,
    this.cheminLocal,
    this.adresse,
    this.prix,
  });

  final String titre;
  final String description;

  /// La matière. Obligatoire au dépôt (A3) : c'est elle qui fait trouver la
  /// ressource, et une ressource sans matière n'est trouvée par personne.
  final String? subjectId;

  /// Le niveau. **Facultatif** (A3) : une annale de mathématiques sert en
  /// 11ème comme en 12ème, et forcer un choix fait choisir au hasard.
  final String? levelId;

  /// Le chapitre. **Facultatif** (A3) : nul veut dire « dans ma
  /// bibliothèque », pas encore rangée dans un cours.
  final String? chapterId;

  final GenreRessource genre;

  /// Le fichier sur l'appareil, ou l'adresse pour un lien.
  final String? cheminLocal;
  final String? adresse;

  /// Prix de la ressource seule, en GNF.
  ///
  /// Nul veut dire « ne se vend pas séparément » — elle suit le prix de son
  /// cours. Zéro voudrait dire « gratuite », ce qui n'est pas la même chose,
  /// et c'est pourquoi la validation refuse un zéro saisi à la main.
  final int? prix;

  BrouillonRessource copyWith({
    String? titre,
    String? description,
    String? subjectId,
    String? levelId,
    String? chapterId,
    GenreRessource? genre,
    String? cheminLocal,
    String? adresse,
    int? prix,
  }) => BrouillonRessource(
    titre: titre ?? this.titre,
    description: description ?? this.description,
    subjectId: subjectId ?? this.subjectId,
    levelId: levelId ?? this.levelId,
    chapterId: chapterId ?? this.chapterId,
    genre: genre ?? this.genre,
    cheminLocal: cheminLocal ?? this.cheminLocal,
    adresse: adresse ?? this.adresse,
    prix: prix ?? this.prix,
  );

  /// Le brouillon vaut-il la peine d'être gardé ?
  ///
  /// Un formulaire ouvert puis refermé sans rien taper ne doit pas laisser un
  /// brouillon derrière lui : la prochaine ouverture annoncerait « brouillon
  /// gardé » pour un écran vide, et on chercherait ce qu'on avait écrit.
  bool get vautLaPeine =>
      titre.trim().isNotEmpty ||
      description.trim().isNotEmpty ||
      subjectId != null ||
      cheminLocal != null ||
      (adresse ?? '').trim().isNotEmpty;
}

/// Les champs qu'A3 rend obligatoires, dans l'ordre du formulaire.
///
/// Déclarés comme une liste et non comme une suite de `if` : c'est cette
/// liste que le site doit porter à l'identique, et une liste se compare.
const List<String> champsObligatoires = ['titre', 'matiere', 'description'];

/// Ce qui manque pour déposer, champ par champ.
///
/// Rend une table `champ → phrase` plutôt qu'un seul message : le formulaire
/// pose la phrase **sous le champ concerné**, et un message global oblige à
/// chercher lequel des six est en cause.
///
/// Vide quand tout est là.
Map<String, String> ceQuiManque(BrouillonRessource b) {
  final manques = <String, String>{};

  // A3 : titre, matière, description. Les trois phrases disent ce qu'il faut
  // faire, et non ce qui est faux — « Le titre est obligatoire » accuse,
  // « Donne un titre » demande.
  if (b.titre.trim().isEmpty) {
    manques['titre'] = 'Donnez un titre : c’est ce que l’élève lira.';
  } else if (b.titre.trim().length < 3) {
    // Trois caractères : « TP » passe, un titre vide déguisé en « . » non.
    manques['titre'] = 'Un titre d’au moins trois lettres.';
  }

  if (b.subjectId == null) {
    manques['matiere'] =
        'Choisissez la matière : c’est elle qui fait trouver votre ressource.';
  }

  if (b.description.trim().isEmpty) {
    manques['description'] =
        'Dites en une phrase ce que l’élève y trouvera.';
  }

  /*
   * Le fichier, selon le genre.
   *
   * Ce n'est pas dans la liste d'A3 — elle parle des trois champs de texte —
   * mais une vidéo sans vidéo est un cours vide, et c'est le défaut qui se
   * voit le plus tard : à la publication, devant des élèves.
   */
  if (b.genre.attendUnFichier) {
    if ((b.cheminLocal ?? '').trim().isEmpty) {
      manques['fichier'] = b.genre == GenreRessource.video
          ? 'Choisissez la vidéo à déposer.'
          : 'Choisissez le document à déposer.';
    }
  } else if ((b.adresse ?? '').trim().isEmpty) {
    manques['adresse'] = 'Collez l’adresse du lien.';
  }

  /*
   * Le prix : nul est permis, zéro non.
   *
   * Nul veut dire « ne se vend pas séparément ». Zéro veut dire « gratuite ».
   * Les deux sont des choix valables, mais on ne tape pas zéro par hasard —
   * et un champ laissé vide arrive comme nul, pas comme zéro. Un zéro saisi
   * est donc presque toujours un prix qu'on n'a pas fini d'écrire.
   */
  final prix = b.prix;
  if (prix != null && prix <= 0) {
    manques['prix'] =
        'Laissez le prix vide si elle ne se vend pas à part, ou mettez un '
        'montant.';
  }

  return manques;
}

/// Le dépôt est-il complet ?
bool peutDeposer(BrouillonRessource b) => ceQuiManque(b).isEmpty;
