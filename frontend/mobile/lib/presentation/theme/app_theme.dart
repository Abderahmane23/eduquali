import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';

/// Direction artistique (§54) : minimaliste, professionnel, premium.
///
/// **La palette ne vit pas ici.** Elle vivait ici *aussi*, en copie, et les
/// deux ont diverge : les corrections de contraste etaient appliquees a
/// `core/theme/app_colors.dart` pendant que soixante fichiers affichaient
/// cette copie restee a `textTertiary` #9A9AAB, soit 2,7:1 sur blanc. Le
/// test WCAG passait, l'ecran non.
///
/// Ce fichier la re-exporte desormais : un seul endroit ou changer une
/// couleur, et le test protege ce qui s'affiche vraiment.
export '../../core/theme/app_colors.dart' show AppColors;

/// Les espaces et les formes ne vivent pas ici non plus.
///
/// Meme histoire que la palette, et meme reponse : ils existaient en double —
/// ici et dans `core/theme/app_spacing.dart` — avec des valeurs differentes
/// pour les memes noms. `md` valait 12 d'un cote et 16 de l'autre, `lg` 16 et
/// 20. Dix-huit fichiers lisaient l'un, soixante-dix l'autre.
///
/// Une seule source, dans `core`, et ce fichier la re-exporte.
export '../../core/theme/app_spacing.dart' show AppSpacing, AppRadius;

/// Les deux epaisseurs de contour de la charte.
///
/// **Pas d'ombre, pas de degrade.** C'est le trait qui pose un element, et il
/// se voit en plein soleil la ou une ombre de 12 px disparait — precisement
/// la condition dans laquelle ce produit sert.
abstract final class AppTrait {
  /// Contour des cartes, des champs, des places libres.
  static const double fin = 1.5;

  /// Contour de la carte du prochain cours, d'un choix selectionne, anneau
  /// de focus.
  static const double fort = 2.5;

  /// Le contour au repos.
  static const BorderSide repos = BorderSide(
    color: AppColors.ligne,
    width: fin,
  );

  /// Le contour de ce qui compte : la carte du prochain cours, le point de
  /// controle, un choix selectionne.
  static const BorderSide marque = BorderSide(
    color: AppColors.encre,
    width: fort,
  );
}

/// Les seize couleurs qui changent entre les deux themes de la charte.
///
/// --- Pourquoi un objet plutot que deux themes ecrits a la main ----------
///
/// La charte tient deux themes : Cahier, clair, par defaut ; Tableau, sombre,
/// au choix de l'utilisateur. Les ecrire tous les deux donnerait trois cents
/// lignes en double, et ce code a deja paye cette derive : la palette vivait
/// en deux exemplaires, et les corrections de contraste etaient appliquees a
/// l'une pendant que soixante fichiers affichaient l'autre.
///
/// Ce qui n'est **pas** ici ne change pas de theme, et c'est leur definition :
/// le `surligneur` et les quatre couleurs `marque*`. Un
/// surligneur reste un surligneur sur un tableau noir.
class Palette {
  const Palette({
    required this.papier,
    required this.feuille,
    required this.encre,
    required this.crayon,
    required this.ligne,
    required this.violette,
    required this.surViolette,
    required this.violettePale,
    required this.violetteAppuyee,
    required this.surligneurPale,
    required this.vertFonce,
    required this.rouge,
    required this.surRouge,
    required this.rougePale,
    required this.rougeFonce,
  });

  final Color papier;
  final Color feuille;
  final Color encre;
  final Color crayon;
  final Color ligne;
  final Color violette;
  final Color surViolette;
  final Color violettePale;
  final Color violetteAppuyee;
  final Color surligneurPale;
  final Color vertFonce;
  final Color rouge;
  final Color surRouge;
  final Color rougePale;
  final Color rougeFonce;

  /// Cahier : le theme par defaut.
  static const Palette cahier = Palette(
    papier: AppColors.papier,
    feuille: AppColors.feuille,
    encre: AppColors.encre,
    crayon: AppColors.crayon,
    ligne: AppColors.ligne,
    violette: AppColors.violette,
    surViolette: AppColors.surViolette,
    violettePale: AppColors.violettePale,
    violetteAppuyee: AppColors.violetteAppuyee,
    surligneurPale: AppColors.surligneurPale,
    vertFonce: AppColors.vertFonce,
    rouge: AppColors.rouge,
    surRouge: AppColors.surRouge,
    rougePale: AppColors.rougePale,
    rougeFonce: AppColors.rougeFonce,
  );
}

abstract final class AppTheme {
  /// Le theme Cahier, clair : **le seul**.
  ///
  /// --- Pourquoi il n'y en a plus qu'un ---------------------------------
  ///
  /// `AppTheme.dark` existait, bati sur `Palette.tableau`, et il suivait le
  /// reglage du telephone. Il a produit trois signalements le 21/10 — « les
  /// champs ont un fond noir », « le texte dedans est invisible », « le fond
  /// des pages est noir » — parce que la palette Tableau n'a jamais eu son
  /// travail de contraste : rendue cote a cote avec la claire, elle montre un
  /// champ ou le texte tape est a peine distinct du fond. On ecrit sans voir
  /// ce qu'on ecrit.
  ///
  /// La correction du 21/10 forcait `ThemeMode.light` et **gardait**
  /// `AppTheme.dark` « au cas ou le contraste serait repris ». Le defaut a
  /// tenu quand meme, parce que sa vraie cause etait cote Android
  /// (`values-night/styles.xml`, et `forceDarkAllowed` jamais declare).
  ///
  /// Garder un theme inatteignable a donc coute deux fois : il n'a servi a
  /// personne, et il a fait croire que la cause etait trouvee. Retire le
  /// 24/10, a la demande explicite du proprietaire du produit : la charte
  /// EduQuali est une charte de papier — encre sur papier, surligneur,
  /// marges — et le sombre n'en est pas une variante, c'est un autre travail.
  ///
  /// `theme_clair_test.dart` garde cette decision, des deux cotes.
  static ThemeData get light => _construire(Palette.cahier);

  /// Un theme, a partir d'une palette.
  ///
  /// Le parametre `brightness` est parti avec le theme sombre : il n'avait
  /// plus qu'une valeur possible, et un parametre a une valeur est un
  /// interrupteur que quelqu'un rebranchera.
  static ThemeData _construire(Palette p) {
    const brightness = Brightness.light;

    /*
     * La police par defaut, et pourquoi elle manquait.
     *
     * `ThemeData` n'en declarait aucune : tout texte dont le style ne nomme
     * pas sa famille tombait donc sur la police du systeme — Roboto sur
     * Android. Les **libelles de boutons** en faisaient partie : le bouton
     * principal de chaque ecran, celui qu'on regarde avant de taper, etait
     * dans une quatrieme police que la charte ne contient pas.
     *
     * Rien ne le signalait. Roboto et Lexend sont toutes deux des linéales
     * sans empattement, et la difference ne saute aux yeux que posees cote a
     * cote — ce qu'une capture de l'ecran a fini par faire.
     */
    final base = ThemeData(
      useMaterial3: true,
      brightness: brightness,
      fontFamily: fontTexte,
    );
    final scheme =
        ColorScheme.fromSeed(
          seedColor: p.violette,
          brightness: brightness,
        ).copyWith(
          primary: p.violette,
          onPrimary: Colors.white,
          surface: p.feuille,
          onSurface: p.encre,
          error: p.rouge,
          outlineVariant: p.ligne,
        );

    return base.copyWith(
      colorScheme: scheme,
      scaffoldBackgroundColor: p.papier,
      textTheme: _textTheme(base.textTheme),
      // La barre des pages de detail et de formulaire.
      //
      // Violette, comme l'en-tete des onglets, mais sans degrade ni hauteur :
      // c'est la meme famille, en version compacte. Deux cents pixels de
      // degrade au-dessus de « Ajouter un diplome » mangeraient un tiers de
      // l'ecran sans rien apprendre — la couleur suffit a dire qu'on est
      // toujours dans la meme application.
      appBarTheme: AppBarTheme(
        backgroundColor: p.violette,
        surfaceTintColor: Colors.transparent,
        foregroundColor: Colors.white,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        titleTextStyle: TextStyle(
          fontFamily: headingFont,
          fontSize: 20,
          fontWeight: FontWeight.w800,
          color: Colors.white,
          letterSpacing: -0.2,
        ),
        systemOverlayStyle: SystemUiOverlayStyle(
          statusBarColor: Colors.transparent,
          // Icones claires : la barre est desormais sombre.
          statusBarIconBrightness: Brightness.light,
          statusBarBrightness: Brightness.dark,
        ),
      ),
      // Les onglets vivent sous la barre de titre, qui est violette : leurs
      // libelles sont donc blancs. Pose ici et non ecran par ecran, sinon la
      // prochaine `TabBar` ajoutee naitra illisible.
      tabBarTheme: TabBarThemeData(
        labelColor: Colors.white,
        unselectedLabelColor: AppColors.onHeroMuted,
        indicatorColor: Colors.white,
        dividerColor: Colors.transparent,
        labelStyle: TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
        unselectedLabelStyle: TextStyle(
          fontSize: 14,
          fontWeight: FontWeight.w500,
        ),
      ),
      cardTheme: CardThemeData(
        color: p.feuille,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.rayonCarte),
          side: AppTrait.repos,
        ),
      ),
      dividerTheme: DividerThemeData(
        color: p.ligne,
        thickness: AppTrait.fin,
        space: AppTrait.fin,
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: p.violette,
          foregroundColor: Colors.white,
          disabledBackgroundColor: p.ligne,
          disabledForegroundColor: p.crayon,
          // Zero : la charte ne laisse aucune ombre, et un bouton plein
          // en violette sur du papier n'en a pas besoin pour se voir.
          elevation: 0,
          minimumSize: const Size.fromHeight(AppSpacing.ciblePrincipale),
          // En pastille : c'est la forme du bouton principal des maquettes,
          // et un bord entierement arrondi se distingue mieux d'un champ de
          // saisie, qui reste a coins doux.
          shape: const StadiumBorder(),
          // Majuscules espacees, comme les maquettes : a cote d'un titre en
          // 800, un libelle en casse normale se lit comme du texte et non
          // comme une action.
          textStyle: TextStyle(
            // Gabarito, nommee : le 800 n'existe que dans cette famille, et
            // sans la nommer le libelle retombait sur la police du systeme.
            fontFamily: fontTitre,
            fontSize: 15,
            fontWeight: FontWeight.w800,
            letterSpacing: 0.8,
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: p.encre,
          minimumSize: const Size.fromHeight(AppSpacing.cible),
          // Cerne d'encre, pas de gris : c'est le bouton second de la charte,
          // et un contour gris sur du papier gris ne se voit pas.
          side: AppTrait.marque,
          shape: const StadiumBorder(),
          textStyle: TextStyle(
            fontFamily: fontTitre,
            fontSize: 17,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: p.violette,
          textStyle: TextStyle(
            fontFamily: fontTexte,
            fontSize: 15,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: p.feuille,
        contentPadding: EdgeInsets.symmetric(horizontal: 16, vertical: 16),
        border: _fieldBorder(p.ligne, width: AppTrait.fin),
        enabledBorder: _fieldBorder(p.ligne, width: AppTrait.fin),
        focusedBorder: _fieldBorder(p.violette, width: AppTrait.fort),
        errorBorder: _fieldBorder(p.rouge, width: AppTrait.fin),
        focusedErrorBorder: _fieldBorder(p.rouge, width: AppTrait.fort),
        hintStyle: TextStyle(color: p.crayon, fontSize: 15),
        // L'unite collee au chiffre, dans le champ : « GNF » dans une
        // etiquette au-dessus se perd des qu'on regarde le montant.
        suffixStyle: TextStyle(
          color: p.crayon,
          fontSize: 15,
          fontWeight: FontWeight.w700,
        ),
        labelStyle: TextStyle(color: p.crayon, fontSize: 15),
        floatingLabelStyle: TextStyle(
          color: p.violette,
          fontWeight: FontWeight.w600,
        ),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: p.papier,
        selectedColor: p.violettePale,
        side: BorderSide(color: p.ligne),
        labelStyle: TextStyle(
          fontSize: 13,
          fontWeight: FontWeight.w500,
          color: p.encre,
        ),
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.all(Radius.circular(AppRadius.sm)),
        ),
        padding: EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      ),
      bottomNavigationBarTheme: BottomNavigationBarThemeData(
        backgroundColor: p.feuille,
        selectedItemColor: p.violette,
        unselectedItemColor: p.crayon,
        type: BottomNavigationBarType.fixed,
        elevation: 0,
        selectedLabelStyle: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w600,
        ),
        unselectedLabelStyle: TextStyle(fontSize: 11),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: p.feuille,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(borderRadius: AppRadius.sheet),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: p.feuille,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.rayonCarte),
          side: AppTrait.repos,
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: p.encre,
        contentTextStyle: TextStyle(color: Colors.white, fontSize: 14),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.sm),
        ),
      ),
      progressIndicatorTheme: ProgressIndicatorThemeData(
        color: p.violette,
        linearTrackColor: p.ligne,
        circularTrackColor: p.ligne,
      ),
      switchTheme: SwitchThemeData(
        thumbColor: WidgetStateProperty.resolveWith(
          (states) => states.contains(WidgetState.selected)
              ? Colors.white
              : Colors.white,
        ),
        trackColor: WidgetStateProperty.resolveWith(
          (states) =>
              states.contains(WidgetState.selected) ? p.violette : p.ligne,
        ),
        trackOutlineColor: WidgetStatePropertyAll(Colors.transparent),
      ),
      listTileTheme: ListTileThemeData(
        contentPadding: EdgeInsets.symmetric(horizontal: 16, vertical: 4),
        iconColor: p.crayon,
      ),
    );
  }

  static OutlineInputBorder _fieldBorder(Color color, {double width = 1}) =>
      OutlineInputBorder(
        // Le rayon de champ de la charte, 12 : il doit rester visiblement
        // different du bouton qui le suit, qui est en pastille.
        borderRadius: BorderRadius.circular(AppRadius.rayonChamp),
        borderSide: BorderSide(color: color, width: width),
      );

  /// Le nom de la famille des titres.
  ///
  /// Titres, chiffres et prix.
  ///
  /// Gabarito, dessinee par Naipe Foundry pour une plateforme bresilienne de
  /// cours en ligne — son nom designe, en portugais du Bresil, la grille de
  /// reponses d'un examen. Ronde, ferme, et ses chiffres se lisent de loin,
  /// ce qui compte pour un montant et pour un decompte de minutes.
  ///
  /// Remplace Poppins, « la police de tres nombreuses applications ».
  static const String fontTitre = 'Gabarito';

  /// Tout le reste : textes, boutons, libelles.
  ///
  /// Lexend, concue par Bonnie Shaver-Troup, therapeute de l'education, pour
  /// rendre la lecture plus facile : des lettres larges, bien espacees. Elle
  /// remplace Inter et la police du systeme.
  static const String fontTexte = 'Lexend';

  /// Un mot ou deux, comme une annotation dans la marge.
  ///
  /// Playwrite FR Moderne, de TypeTogether, reprend l'ecriture enseignee a
  /// l'ecole primaire en France. « Present ! », « Vu », « Bravo » — jamais
  /// une phrase, jamais un bouton, une seule fois par ecran.
  static const String fontAnnotation = 'Playwrite FR Moderne';

  @Deprecated('Charte EduQuali : utiliser `fontTitre`.')
  static const String headingFont = fontTitre;

  /// L'echelle de la charte EduQuali.
  ///
  /// Deux groupes et une exception. Les titres, les chiffres et les prix sont
  /// en Gabarito ; tout le reste est en Lexend ; un mot par ecran peut passer
  /// en Playwrite, et il se pose a la main par le widget `Annotation`.
  ///
  /// **Le texte courant ne descend jamais sous 16 px, le secondaire sous
  /// 14.** C'est la regle de la charte, et c'est la raison d'etre de Lexend :
  /// des lettres larges et bien espacees ne servent a rien a 12 px.
  ///
  /// Les noms Material sont conserves — `displaySmall`, `bodyMedium` — parce
  /// que `Theme.of(context).textTheme` les nomme dans 163 endroits. Le
  /// commentaire de chacun donne son nom de charte.
  static TextTheme _textTheme(TextTheme base) => base.copyWith(
    // `affiche` — affiches, couvertures, ecran d'accueil. Une phrase courte,
    // un seul mot surligne.
    displaySmall: const TextStyle(
      fontFamily: fontTitre,
      fontSize: 44,
      height: 1.05,
      fontWeight: FontWeight.w800,
      color: AppColors.encre,
      letterSpacing: -0.01 * 44,
    ),
    // `chiffre` — le nombre que l'on lit d'abord : minutes de presence,
    // revenu du mois.
    displayMedium: const TextStyle(
      fontFamily: fontTitre,
      fontSize: 56,
      height: 1,
      fontWeight: FontWeight.w800,
      color: AppColors.encre,
    ),
    // `prix` — toujours avec « GNF » et une espace entre les milliers.
    headlineLarge: const TextStyle(
      fontFamily: fontTitre,
      fontSize: 28,
      height: 1.1,
      fontWeight: FontWeight.w700,
      color: AppColors.encre,
    ),
    // `titre-ecran`
    headlineMedium: const TextStyle(
      fontFamily: fontTitre,
      fontSize: 26,
      height: 1.15,
      fontWeight: FontWeight.w700,
      color: AppColors.encre,
    ),
    // `titre-carte` — titre d'un cours, d'une carte, d'une section.
    headlineSmall: const TextStyle(
      fontFamily: fontTitre,
      fontSize: 20,
      height: 1.2,
      fontWeight: FontWeight.w700,
      color: AppColors.encre,
    ),
    titleLarge: const TextStyle(
      fontFamily: fontTitre,
      fontSize: 20,
      height: 1.2,
      fontWeight: FontWeight.w700,
      color: AppColors.encre,
    ),
    // `corps-fort` — libelle d'une ligne, matiere et classe, mot cle.
    titleMedium: const TextStyle(
      fontFamily: fontTexte,
      fontSize: 16,
      height: 1.5,
      fontWeight: FontWeight.w600,
      color: AppColors.encre,
    ),
    titleSmall: const TextStyle(
      fontFamily: fontTexte,
      fontSize: 16,
      height: 1.5,
      fontWeight: FontWeight.w600,
      color: AppColors.encre,
    ),
    // `corps` — texte courant. Jamais sous 16 px.
    bodyLarge: const TextStyle(
      fontFamily: fontTexte,
      fontSize: 16,
      height: 1.5,
      color: AppColors.encre,
    ),
    bodyMedium: const TextStyle(
      fontFamily: fontTexte,
      fontSize: 16,
      height: 1.5,
      color: AppColors.crayon,
    ),
    // `secondaire` — dates, precisions, legendes. Jamais plus petit.
    bodySmall: const TextStyle(
      fontFamily: fontTexte,
      fontSize: 14,
      height: 1.45,
      color: AppColors.crayon,
    ),
    // `bouton` — un verbe, puis l'objet.
    labelLarge: const TextStyle(
      fontFamily: fontTexte,
      fontSize: 17,
      height: 1.2,
      fontWeight: FontWeight.w600,
      color: AppColors.encre,
    ),
    labelMedium: const TextStyle(
      fontFamily: fontTexte,
      fontSize: 14,
      height: 1.45,
      fontWeight: FontWeight.w500,
      color: AppColors.crayon,
    ),
    // `etiquette` — sur-titre en capitales, quatre mots au plus. Le seul
    // style autorise sous 14 px, et le seul en capitales continues.
    labelSmall: const TextStyle(
      fontFamily: fontTexte,
      fontSize: 12,
      height: 1.3,
      fontWeight: FontWeight.w600,
      color: AppColors.crayon,
      letterSpacing: 0.07 * 12,
    ),
  );
}

/// Les durees et les courbes de la charte.
///
/// --- Pourquoi une classe, et pas un nombre a chaque appel ------------
///
/// Il y avait dix-sept durees ecrites a la main dans ce dossier, de 90 a
/// 1 400 ms : 90 et 150 pour le meme appui, 220 et 250 pour la meme carte
/// qui se remplit. Personne ne pouvait dire si deux gestes passaient a la
/// meme vitesse, parce que personne ne les comparait a rien.
///
/// La charte en nomme quatre. Les reperes des praticiens : appui 100 a 160,
/// info-bulle 125 a 200, menu 150 a 250, feuille et dialogue 200 a 500 ;
/// Material compte 300 ms environ sur telephone, et au-dela de 400 « c'est
/// lent ».
///
/// --- Ce que cette classe ne couvre pas -------------------------------
///
/// Les BOUCLES : la pulsation d’un squelette (1,1 s), la respiration d’un
/// chargement. Ce ne sont pas des transitions d'etat, elles tournent sans
/// fin, et la charte ne leur donne pas de jeton. `prefersLessMotion` les
/// arrete.
///
/// Les ATTENTES simulees non plus (`Future.delayed`) : un ecran d'accueil
/// qui patiente 600 ms n'anime rien.
abstract final class AppMouvement {
  /// Appui, survol, couleur d’un onglet.
  ///
  /// « Appui partout en `duree-instant` » : le bouton principal perd son
  /// bord de 4 px et descend, les autres passent a `scale(0.97)`.
  static const Duration instant = Duration(milliseconds: 120);

  /// Info-bulle, interrupteur, place qui se remplit, menu.
  static const Duration courte = Duration(milliseconds: 200);

  /// Feuille, dialogue, point de controle, changement d’ecran, surlignage
  /// de la preuve.
  static const Duration moyenne = Duration(milliseconds: 320);

  /// « + 10 », coche du paiement. Rien ne dure plus.
  static const Duration celebration = Duration(milliseconds: 600);

  /// Entre deux cartes d’une liste, huit cartes au plus, puis tout d’un
  /// coup.
  static const Duration decalageListe = Duration(milliseconds: 40);

  /// Rien ne s’affiche pendant les 300 premieres millisecondes : en
  /// dessous, personne n’a eu le temps de se demander si ca marche.
  static const Duration delaiIndicateur = Duration(milliseconds: 300);

  /// Une fois affiche, un indicateur reste 500 ms : un clignotement est
  /// pire qu’aucun indicateur, il donne l’impression que quelque chose a
  /// rate.
  static const Duration minimumIndicateur = Duration(milliseconds: 500);

  /// Tout chargement finit : au bout de 12 s, « Reessayer ».
  static const Duration expiration = Duration(seconds: 12);

  /// Le temps qu'un message ephemere reste a l'ecran.
  ///
  /// Il etait a 5 s. La charte en veut 4 : assez pour lire une phrase et
  /// atteindre « Annuler », pas assez pour couvrir le bouton d'un ecran
  /// pendant que la personne veut continuer.
  static const Duration message = Duration(seconds: 4);

  /// Tout ce qui entre ou sort.
  ///
  /// Jamais d'`ease-in` sur une interface : l'element semble hesiter avant
  /// de partir.
  static const Cubic sortie = Cubic(0.23, 1, 0.32, 1);

  /// Ce qui se deplace d’un point a un autre : un defilement anime.
  static const Cubic deplacement = Cubic(0.77, 0, 0.175, 1);

  /// Le seul depassement de la charte : « + 10 » et la coche du paiement.
  /// Jamais sur un bouton, une feuille ou un dialogue.
  static const Cubic celebrationCourbe = Cubic(0.34, 1.56, 0.64, 1);

  /// Ligne du temps, barre de progression, compte a rebours.
  static const Curve lineaire = Curves.linear;
}
/// Les cinq ombres de la charte v2.
///
/// --- Ce que la v1 refusait, et pourquoi la v2 l'autorise --------------
///
/// La v1 disait « pas d'ombre, pas de degrade, pas de carte a bord
/// colore » : le relief venait du contour, et un trait se voit en plein
/// soleil la ou une ombre de 12 px disparait. La raison tenait — c'est la
/// condition dans laquelle ce produit sert.
///
/// La v2 tranche dans l'autre sens : « une carte posee sur `papier` porte
/// `ombre-repos` et aucun contour ». Le contour reste pour ce qui **se
/// remplit** : un champ, une place libre, une case a cocher.
///
/// Ce qui n'est pas revenu, c'est l'ombre libre. Il y en a CINQ, nommees,
/// teintees d'`encre` et jamais grises ni noires. `charte_test.dart` refuse
/// toute autre : sans cette garde on retrouverait « trois ombres
/// differentes d'un ecran a l'autre », ce que la charte reproche a l'etat
/// precedent.
///
/// --- Le theme Tableau -------------------------------------------------
///
/// Une ombre ne se voit pas sur un fond sombre. Dans le theme Tableau, la
/// charte la remplace par un contour `filet` d'un pixel — c'est pourquoi
/// les valeurs `tableau` ci-dessous sont des `BoxShadow` a flou nul et
/// `spreadRadius: 1`, qui dessinent un trait et non un halo.
abstract final class AppShadows {
  /// Carte posee sur `papier`, champ au repos, barre de navigation.
  ///
  /// Deux couches : une courte et dense au contact, une longue et diffuse
  /// dessous. Une seule couche large donne un halo flou qui grise le fond
  /// sans poser l'element.
  static const List<BoxShadow> repos = [
    BoxShadow(
      color: Color(0x0A1E1A3A),
      offset: Offset(0, 1),
      blurRadius: 2,
    ),
    BoxShadow(
      color: Color(0x0F1E1A3A),
      offset: Offset(0, 4),
      blurRadius: 12,
    ),
  ];

  /// Carte enfoncee au doigt, sur `AppMouvement.instant`.
  ///
  /// Il n'y a pas de survol sur un telephone : la carte descend aussi d'un
  /// pixel, et ce decalage est le seul retour qu'un doigt recoive.
  static const List<BoxShadow> survol = [
    BoxShadow(
      color: Color(0x1A1E1A3A),
      offset: Offset(0, 8),
      blurRadius: 24,
    ),
  ];

  /// Feuille montee du bas de l'ecran, au-dessus du `voile`.
  ///
  /// Le decalage est NEGATIF : la lumiere vient du haut, donc une feuille
  /// qui monte porte son ombre vers le haut, du cote du contenu qu'elle
  /// recouvre.
  static const List<BoxShadow> feuille = [
    BoxShadow(
      color: Color(0x1F1E1A3A),
      offset: Offset(0, -4),
      blurRadius: 24,
    ),
  ];

  /// Dialogue centre, menu deroulant, info-bulle.
  static const List<BoxShadow> dialogue = [
    BoxShadow(
      color: Color(0x2E1E1A3A),
      offset: Offset(0, 16),
      blurRadius: 48,
    ),
  ];

  /// Le bord inferieur du bouton principal — ce n'est pas une ombre portee.
  ///
  /// Quatre pixels de `violetteFonce`, sans flou : le bouton a une
  /// epaisseur. Enfonce, le bord disparait et le bouton descend de 4 px, au
  /// lieu de changer de teinte. La charte nomme celle-ci parce qu'elle
  /// porte un sens : ou appuyer.
  static const List<BoxShadow> bouton = [
    BoxShadow(
      color: AppColors.violetteFonce,
      offset: Offset(0, 4),
    ),
  ];
}

