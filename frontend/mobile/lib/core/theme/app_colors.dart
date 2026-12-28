import 'package:flutter/material.dart';

/// La trousse d'EduQuali.
///
/// Source : le système de design EduQuali, version 1, versionné dans
/// `design/charte/tokens.json`. Les valeurs sont recopiées, pas
/// réinterprétées, et les noms sont les siens — `papier`, `encre`, `crayon`,
/// `violette`, `surligneur`, `rouge` pour le stylo rouge.
///
/// **Chaque couleur garde un seul rôle**, écrit à côté d'elle. C'est la règle
/// qui a le plus de valeur ici : l'application portait trois violets
/// différents — un dans le logo, un à la connexion, un sur le profil — et
/// « une couleur de marque ne se reconnaît que si elle est la même partout ».
///
/// --- Ce qui change par rapport au 24/09 -----------------------------------
///
/// Le bleu #1E40AF devient `violette` #3A2FC9 ; le jaune de mise en avant
/// devient `surligneur`, un vert, qui ne sert plus qu'à **montrer** ; et il
/// n'y a plus ni dégradé ni ombre — le relief vient du contour.
///
/// --- Les anciens noms --------------------------------------------------
///
/// Ils sont conservés en bas du fichier, comme alias. 816 usages les
/// nomment ; les renommer d'un bloc ferait un diff illisible et ne dirait
/// rien de plus. Ils sont marqués `@Deprecated` : l'analyseur signale chaque
/// emploi, et le fichier se vide à mesure que les écrans sont reprise.
abstract final class AppColors {
  // =========================================================================
  // La trousse
  // =========================================================================

  /// Fond des écrans et des documents. Un blanc à peine violet, comme une
  /// page de cahier.
  // Un gris lavande clair (27/12) : les cartes blanches s'en détachent.
  static const Color papier = Color(0xFFEFEDF7);

  /// Surface des cartes, des champs et des feuilles posées sur [papier].
  static const Color feuille = Color(0xFFFFFFFF);

  /// Texte courant, titres et trait des icônes. Toujours sur [papier],
  /// [feuille] ou un fond pâle. 15,8:1 sur [papier].
  static const Color encre = Color(0xFF1E1A3A);

  /// Texte secondaire, couleur de crayon à papier : précisions, dates,
  /// légendes. **Jamais sous 14 px.**
  static const Color crayon = Color(0xFF5E5873);

  /// Contour des cartes et des champs, places libres, fond de la ligne du
  /// temps. Au moins 3:1 sur [papier] et [feuille].
  static const Color ligne = Color(0xFF8F89A6);

  /// L'encre violette de la marque : bouton principal, lien, onglet actif,
  /// place prise. **Un seul bouton [violette] par écran.** 8:1 sur [papier].
  static const Color violette = Color(0xFF3A2FC9);

  /// Texte et icône posés sur [violette].
  static const Color surViolette = Color(0xFFFFFFFF);

  /// Fond de ce qui est choisi ou en attente : tuile sélectionnée, bloc
  /// d'information, statut « En attente ».
  static const Color violettePale = Color(0xFFECE9FB);

  /// Le violet d'un bouton pressé.
  ///
  /// Il n'est pas dans la trousse : la charte en tient un seul, et interdit
  /// « trois violets différents d'un écran à l'autre ». Celui-ci n'est pas un
  /// second violet de marque — c'est le même, assombri de 12 %, et il
  /// n'apparaît que sous le doigt. Sans lui, un bouton ne répond pas au
  /// toucher, et l'on appuie deux fois.
  static const Color violetteAppuyee = Color(0xFF2A2196);

  /// Le surligneur : ce qui compte. Minutes de présence, place à vous, mot
  /// clé d'une phrase, coup de surligneur des icônes.
  ///
  /// **Jamais un bouton. Jamais du texte.** S'il devient une couleur de
  /// bouton, il cesse de dire « voici ce qui compte » et dit « appuyez ici ».
  static const Color surligneur = Color(0xFFFFE066);

  /// Texte posé sur [surligneur]. Fixe dans les deux thèmes : l'encre
  /// s'éclaircit sur le thème Tableau et deviendrait illisible sur le vert.
  static const Color surSurligneur = Color(0xFF1E1A3A);

  /// Fond des statuts favorables : « Présent », « Payé », « Disponible ».
  static const Color surligneurPale = Color(0xFFFFF5CC);

  /// Texte et icône des statuts favorables, sur [surligneurPale], [papier]
  /// ou [feuille].
  static const Color vertFonce = Color(0xFF1E7A4C);

  /// Le stylo rouge : pastille « En direct », erreur, absence.
  /// **Jamais décoratif.**
  static const Color rouge = Color(0xFFCE2D3B);
  static const Color surRouge = Color(0xFFFFFFFF);

  /// Fond des statuts « Absent » et des messages d'erreur.
  static const Color rougePale = Color(0xFFFBE1E3);

  /// Texte et icône sur [rougePale].
  static const Color rougeFonce = Color(0xFF93192A);

  // =========================================================================
  // Les couleurs fixes de la marque
  //
  // Logo, icône de l'application, affiches, supports imprimés. Elles ne
  // changent pas avec le thème : une affiche reste la même sur un tableau
  // noir, et un logo imprimé ne connaît pas le réglage du téléphone.
  // =========================================================================

  /// Séparateur fin entre deux lignes, bord d’un tableau de données, et
  /// contour des cartes dans le thème Tableau, où l’ombre ne se voit pas.
  static const Color filet = Color(0xFFE8E4F0);

  /// Le bord inférieur de 4 px du bouton principal, et son fond enfoncé.
  static const Color violetteFonce = Color(0xFF2A2196);

  /// Statut favorable : « Présent », « Payé », « Disponible ». Texte et
  /// icône seulement — jamais un fond plein, jamais un bouton.
  static const Color vert = Color(0xFF1E7A4C);

  /// Fond des pastilles de statut favorable, sous [vert].
  static const Color vertPale = Color(0xFFE3F5E8);

  /// Le voile derrière une feuille ou un dialogue.
  static const Color voile = Color(0x731E1A3A);

  static const Color marqueViolette = Color(0xFF3A2FC9);
  static const Color marqueSurligneur = Color(0xFFFFE066);
  static const Color marqueEncre = Color(0xFF1E1A3A);
  static const Color marquePapier = Color(0xFFFAF7F2);

  // Une couleur par matière (28/12) : le bord d'une ligne d'agenda, le point
  // d'une matière. Jamais sous du texte : le nom de la matière est écrit à côté.
  static const Color matiereMaths = Color(0xFF3A2FC9);
  static const Color matierePhysique = Color(0xFF2563EB);
  static const Color matiereChimie = Color(0xFFE0A100);
  static const Color matiereSvt = Color(0xFF1E7A4C);
  static const Color matiereHistoire = Color(0xFFB8723C);
  static const Color matiereLangues = Color(0xFF0891B2);
  static const Color matiereFrancais = Color(0xFFC2255C);

  // =========================================================================
  // Le thème Tableau
  //
  // Le second thème de la charte, au choix de l'utilisateur. Cahier reste le
  // thème par défaut. Les quatre couleurs `marque*` et le [surligneur]
  // n'y figurent pas : ils ne changent pas.
  // =========================================================================

  // =========================================================================
  // Les anciens noms
  //
  // 816 usages les nomment. Les garder en alias laisse les 90 écrans
  // compiler et s'afficher dans la nouvelle charte dès ce fichier-ci ; les
  // renommer d'un bloc aurait fait un diff de 816 lignes qui ne dit rien de
  // plus qu'un `sed`.
  //
  // Chacun pointe vers son équivalent de la charte. Deux n'en ont pas, et
  // c'est voulu :
  //
  //   * `heroStart` et `heroEnd` servaient aux dégradés d'en-tête. La charte
  //     n'en laisse aucun : les deux rendent la violette fixe, donc un
  //     dégradé qui les emploie encore est un aplat — visuellement correct,
  //     et l'avertissement dit où le retirer.
  //   * `accent` était le jaune de mise en avant. Il rend le [surligneur],
  //     mais **la règle a changé avec la valeur** : le surligneur est un fond
  //     avec du texte sombre dessus, jamais une couleur de texte. Un
  //     `color: AppColors.accent` qui compilait hier donne aujourd'hui du
  //     vert clair sur du clair. Ces emplois sont repris un par un.
  // =========================================================================

  @Deprecated('Charte EduQuali : utiliser `violette`.')
  static const Color primary = violette;

  @Deprecated('Charte EduQuali : utiliser `violetteAppuyee`.')
  static const Color primaryDark = violetteAppuyee;

  @Deprecated('Charte EduQuali : utiliser `violette`.')
  static const Color primaryLight = violette;

  @Deprecated('Charte EduQuali : utiliser `violettePale`.')
  static const Color primarySurface = violettePale;

  @Deprecated('Charte EduQuali : utiliser `violettePale`.')
  static const Color primarySurfaceStrong = violettePale;

  @Deprecated('Charte EduQuali : pas de degrade. Aplat `marqueViolette`.')
  static const Color heroStart = marqueViolette;

  @Deprecated('Charte EduQuali : pas de degrade. Aplat `marqueViolette`.')
  static const Color heroEnd = marqueViolette;

  @Deprecated(
    'Charte EduQuali : le surligneur est un FOND avec du texte sombre '
    'dessus, jamais une couleur de texte. Utiliser le widget Surlignage.',
  )
  static const Color accent = surligneur;

  @Deprecated('Charte EduQuali : utiliser `marqueEncre`.')
  static const Color surfaceDark = marqueEncre;

  @Deprecated('Charte EduQuali : utiliser `violettePale`.')
  static const Color bandSoft = violettePale;

  /// Les surfaces posées sur un en-tête. Du blanc transparent : elles
  /// suivaient le dégradé au lieu de le trancher, et elles suivent
  /// maintenant l'aplat.
  static const Color onHeroSurface = Color(0x24FFFFFF);
  static const Color onHeroBorder = Color(0x57FFFFFF);
  static const Color onHeroMuted = Color(0xD1FFFFFF);

  /// La violette de marque **éclaircie**, pour un lien posé sur du marine.
  ///
  /// --- Pourquoi elle porte ce nom depuis le 24/10 ------------------------
  ///
  /// Elle s'appelait `tableauViolette` et appartenait à la palette du thème
  /// sombre. Ce thème a été retiré, et sa suppression a cassé la compilation
  /// de `kit.dart` : le bandeau `BandTone.dark` — une bande à fond
  /// [marqueEncre] dans une application claire — l'empruntait pour son lien
  /// « voir tout ».
  ///
  /// L'emprunt était juste et le nom était faux. Un bandeau sombre dans une
  /// application claire n'est pas un thème sombre : c'est un composant, et il
  /// existe toujours. La couleur reste donc, dans la famille `onHero*` qui
  /// dit exactement cela — « posé sur une surface sombre ».
  ///
  /// Et elle n'est pas remplaçable par [violette] : mesuré, la violette de
  /// marque donne **2,09:1** sur [marqueEncre], ce qui ne se lit pas.
  /// Celle-ci donne **8,65:1**.
  ///
  /// Le surligneur avait été employé ici avant elle — ce que la charte
  /// interdit : un surligneur n'est jamais une couleur de texte.
  static const Color onHeroViolette = Color(0xFFB0AAFF);

  /// Le voile posé sur les couvertures floutées de l'écran d'arrivée.
  ///
  /// **Où il va** : par-dessus une photo, et nulle part ailleurs. Jamais sur
  /// un aplat — il n'y aurait rien à voiler — et jamais sous du texte de
  /// corps.
  ///
  /// **Pourquoi un aplat transparent et non un dégradé** : la charte n'en
  /// laisse aucun. Un dégradé est d'ailleurs la mauvaise réponse ici : il
  /// garantit le contraste en bas et le perd en haut, donc le logo blanc
  /// tombe sur la zone claire d'une couverture claire. Un voile uniforme
  /// tient partout.
  ///
  /// **Pourquoi 0xCC, soit 80 %** : calculé contre le pire cas, qui est une
  /// couverture blanche. Le blanc posé dessus y garde **5,4:1**, et 11,0:1
  /// sur une couverture sombre. À 70 % il tombe à 4,2:1 — sous le plancher
  /// de 4,5 du texte de corps. Le flou aide à la lisibilité mais ne se
  /// mesure pas ; l'opacité, si, et c'est elle qu'une épreuve vérifie.
  ///
  /// Plus opaque serait plus sûr et montrerait moins : à 92 % il faudrait
  /// pour atteindre les 7:1 visés en plein soleil, et les couvertures ne se
  /// devineraient plus. L'écran d'arrivée s'en sort parce qu'**aucun texte
  /// de corps n'est posé sur la photo** : la moitié haute ne porte que le
  /// logo et les deux portes du compte, qui ont leur propre fond, et tout ce
  /// qui se lit vit sur la feuille en bas.
  static const Color voileSurPhoto = Color(0xCC3A2FC9);

  @Deprecated('Charte EduQuali : utiliser `feuille`.')
  static const Color background = feuille;

  @Deprecated('Charte EduQuali : utiliser `feuille`.')
  static const Color surface = feuille;

  @Deprecated('Charte EduQuali : utiliser `papier`.')
  static const Color surfaceMuted = papier;

  @Deprecated('Charte EduQuali : utiliser `papier`.')
  static const Color scaffoldAlt = papier;

  @Deprecated('Charte EduQuali : utiliser `encre`.')
  static const Color textPrimary = encre;

  @Deprecated('Charte EduQuali : utiliser `crayon`.')
  static const Color textSecondary = crayon;

  @Deprecated('Charte EduQuali : utiliser `crayon`.')
  static const Color textTertiary = crayon;

  @Deprecated('Charte EduQuali : utiliser `surViolette`.')
  static const Color textOnPrimary = surViolette;

  @Deprecated('Charte EduQuali : utiliser `ligne`.')
  static const Color border = ligne;

  @Deprecated('Charte EduQuali : utiliser `ligne`.')
  static const Color borderStrong = ligne;

  @Deprecated('Charte EduQuali : utiliser `vertFonce`.')
  static const Color success = vertFonce;

  @Deprecated('Charte EduQuali : utiliser `surligneurPale`.')
  static const Color successSurface = surligneurPale;

  @Deprecated('Charte EduQuali : utiliser `surSurligneur`.')
  static const Color warning = surSurligneur;

  @Deprecated('Charte EduQuali : utiliser `surligneurPale`.')
  static const Color warningSurface = surligneurPale;

  @Deprecated('Charte EduQuali : utiliser `rouge`.')
  static const Color danger = rouge;

  @Deprecated('Charte EduQuali : utiliser `rougePale`.')
  static const Color dangerSurface = rougePale;

  @Deprecated('Charte EduQuali : utiliser `violette`.')
  static const Color info = violette;

  @Deprecated('Charte EduQuali : utiliser `violettePale`.')
  static const Color infoSurface = violettePale;

  @Deprecated('Charte EduQuali : utiliser `papier`.')
  static const Color neutralSurface = papier;

  /// La barre d'un score, au repos.
  ///
  /// **Une seule teinte, pas une par catégorie.** Ces barres portent une
  /// *même* mesure — le score — répétée sur plusieurs domaines. Le nom du
  /// domaine est déjà écrit à côté : lui donner en plus une couleur propre
  /// n'ajoute aucune information et fait entrer cinq teintes en concurrence.
  static const Color chartBar = ligne;

  /// La barre du domaine qui mérite le regard — le plus faible.
  ///
  /// L'information n'est pas portée par la couleur seule : le pourcentage est
  /// écrit en toutes lettres au bout de chaque barre.
  static const Color chartHighlight = violette;

  /// Couleurs des états réseau (§42).
  static const Color networkOffline = crayon;
  static const Color networkPartial = surSurligneur;
  static const Color networkOnline = vertFonce;
}
