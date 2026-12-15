import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../router/app_router.dart';
import '../../theme/app_theme.dart';
import '../../widgets/app_logo.dart';
import '../../widgets/common.dart';
import '../../widgets/interactions.dart';
import '../../widgets/kit.dart';

/// L'arrivée, alignée sur celle du site (30/10).
///
/// =========================================================================
/// Ce qui change, et pourquoi
/// =========================================================================
///
/// Demandé : « la même page principale que le webapp », et « enlever l'image
/// floutée ».
///
/// **La mosaïque de couvertures floutées part.** Elle défendait un argument
/// réel — « un écran qui demande un compte sans rien montrer demande de
/// s'inscrire pour savoir s'il y a une raison de s'inscrire » — mais elle
/// n'existe pas sur le site, et c'est le site qui fait désormais référence.
///
/// Le fond devient l'aplat `marqueViolette`, qui est **exactement** ce que le
/// site peint : `.hero-page { background: var(--marque-violette) }`. Les deux
/// côtés tiennent donc le même jeton, et la charte est respectée sans effort —
/// elle interdit le dégradé, et il n'y en a pas.
///
/// =========================================================================
/// ⚠ Ce que le site a et que cet écran n'a PAS
/// =========================================================================
///
/// Le site place au centre une **recherche publique** — bascule « À domicile
/// et vidéo / Recruter », champ matière, quatre pastilles, bouton
/// « Chercher », et la ligne « Aucun compte nécessaire pour regarder » — puis
/// une rangée de liens vers les listes publiques.
///
/// **Rien de cela ne peut être copié ici en l'état.** La recherche publique du
/// téléphone a été retirée le 23/10, par décision : `/recherche` et son écran
/// de résultats sont partis, et `publicPaths` ne contient plus que l'arrivée,
/// la connexion, l'inscription, le mot de passe et le code. Sur le téléphone,
/// aucune liste ne s'ouvre sans compte.
///
/// Recopier la boîte de recherche donnerait donc un formulaire qui ne mène
/// nulle part, et la ligne « aucun compte nécessaire » serait **fausse**.
///
/// Pour rouvrir cette porte il faut quatre gestes, et ils sont déjà écrits
/// dans `app_router.dart` : le bloc de `/recherche`, son entrée dans
/// `publicPaths`, sa `GoRoute`, et un bouton ici. C'est une décision de
/// produit — la même qui a été prise dans l'autre sens le 23/10 — et elle ne
/// se prend pas en recopiant une mise en page.
///
/// Ce qui est aligné : le fond, le titre, le sous-titre, la place de la
/// marque, la porte du professeur en haut, et les deux portes du compte en
/// bas, avec les libellés du site.
class LandingScreen extends ConsumerWidget {
  const LandingScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      // L'aplat de la marque, comme `.hero-page` sur le site.
      backgroundColor: AppColors.marqueViolette,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.lg),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const _Entete(),

              /*
               * Le milieu défile, et ce n'est pas une précaution de principe.
               *
               * Le titre, le sous-titre et la ligne du gratuit font une
               * quinzaine de lignes à la taille de texte la plus grande du
               * système. Sur un écran de 640 points, une `Column` rigide
               * déborde — et un débordement Flutter ne casse rien en
               * production : il rogne le texte et peint des hachures jaunes
               * invisibles dans l'APK.
               */
              /*
               * --- Et le milieu se centre quand il reste de la place ----
               *
               * Rendu à 360 × 800, le texte s'arrêtait à 650 points du bas
               * et les portes attendaient tout en bas : un vide de la moitié
               * de l'écran entre les deux, sur le premier écran que voit
               * quelqu'un qui vient de recevoir l'APK.
               *
               * Le site remplit ce milieu avec une recherche et des liens
               * publics ; ils ont été retirés ici le 23/10 (voir `_Entete`),
               * donc il n'y a rien à y mettre. Le vide se partage alors en
               * deux au lieu de s'accumuler d'un seul côté.
               *
               * `ConstrainedBox(minHeight:)` garde le défilement : quand le
               * texte dépasse la hauteur disponible — quinze lignes à la
               * plus grande taille système — il défile comme avant, et
               * `mainAxisAlignment` n'a plus d'effet.
               */
              Expanded(
                child: LayoutBuilder(
                  builder: (context, contraintes) => SingleChildScrollView(
                    child: ConstrainedBox(
                      constraints: BoxConstraints(
                        minHeight: contraintes.maxHeight,
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          const Gap(AppSpacing.xxl),

                          /*
                       * Le slogan du site, mot pour mot.
                       *
                       * Un seul mot surligné, et c'est « réussir » : des deux
                       * promesses, c'est celle qu'on achète. « Apprendre »
                       * est le moyen.
                       *
                       * Il remplace « Trouvez le professeur qu'il vous
                       * faut. », qui promettait une **recherche** — ce que
                       * cet écran ne fait plus.
                       */
                          const TwoToneTitle(
                            before: 'Tout pour apprendre.\nTout pour ',
                            accented: 'réussir',
                            after: '.',
                            size: 30,
                            onDark: true,
                          ),
                          const Gap(AppSpacing.md),

                          /*
                       * Le sous-titre du site, mot pour mot.
                       *
                       * ⚠ **Il tutoie**, et tout le reste de l'application
                       * vouvoie. Le site porte déjà cette note en toutes
                       * lettres : « le tutoiement est celui du texte fourni,
                       * et il tranche avec le reste du site. À trancher dans
                       * un sens ou dans l'autre. »
                       *
                       * Il a été demandé d'appliquer la copie du site
                       * strictement, donc il est recopié tel quel — et la
                       * note voyage avec, parce que l'écart se remarque à la
                       * deuxième page, pas à la première.
                       */
                          const Text(
                            'Accédez à des cours en ligne, des vidéos pédagogiques '
                            'et des enseignants qualifiés pour préparer vos '
                            'examens sereinement.',
                            style: TextStyle(
                              fontSize: 16,
                              height: 1.45,
                              color: AppColors.onHeroMuted,
                            ),
                          ),
                         // La ligne « sept jours tout ouvert, ensuite
                         // gratuit : … » a ete retiree le 08/11. Un ecran
                         // d'arrivee annonce ce que le produit fait, pas
                         // ce qu'il coute : le prix se lit a la boutique,
                         // quand quelqu'un a trouve une raison d'y aller.
                       ],
                      ),
                    ),
                  ),
                ),
              ),

              const Gap(AppSpacing.lg),
              const _PortesDuCompte(),
            ],
          ),
        ),
      ),
    );
  }
}

/// La marque, seule.
///
/// --- ⚠ Pourquoi « Espace professeur » du site n'est PAS ici -----------
///
/// Le site met ce lien en haut à droite, vers la connexion. Il a existé ici,
/// et il a été **retiré le 23/10** pour une raison qui tient toujours :
///
/// > « Ce n'était pas une porte de plus : elle menait déjà à la connexion. Un
/// > professeur passe donc par là, comme tout le monde — et il n'a plus à se
/// > demander laquelle des deux le concerne. »
///
/// Sur cette page, « Espace professeur » et « Me connecter » ouvriraient le
/// même écran. Deux portes pour une destination font hésiter au lieu de
/// choisir, et `family_view_test.dart` garde ce retrait depuis le 23/10 — la
/// remettre fait tomber une épreuve, ce qui est le comportement voulu.
///
/// Les deux portes du compte vivent en bas, comme sur le site.
class _Entete extends StatelessWidget {
  const _Entete();

  /// La largeur d'écran en dessous de laquelle le logotype ne tient plus.
  ///
  /// L'arithmétique, pour qu'on puisse la refaire : le logotype veut 96
  /// points et la page garde deux marges de 16. Soit 128.
  ///
  /// Le seuil était à 349 quand deux portes l'accompagnaient, puis 278 avec
  /// une seule. Il n'y en a plus : seule la marge se soustrait.
  ///
  /// En dessous, c'est le **symbole** qui s'affiche — ce que la charte
  /// prescrit sous 18 points de haut, et ce que l'assertion d'[AppLogo] dit
  /// déjà en toutes lettres.
  ///
  /// ⚠ Pas de `FittedBox` : en `scaleDown` il **réduit sans rien dire**, il
  /// passait sous le plancher de 18, et il contournait l'assertion d'[AppLogo]
  /// — qui juge la largeur demandée, pas la taille peinte. Le choix est
  /// franc : le logotype entier, ou le symbole.
  static const _seuilLogotype = 128.0;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisAlignment: MainAxisAlignment.spaceBetween,
    children: [
      if (MediaQuery.sizeOf(context).width >= _seuilLogotype)
        const AppLogo.wordmarkLight(width: 96)
      else
        const AppLogo.markLight(size: 28),
    ],
  );
}

/// Les deux portes du compte, en bas, avec les libellés du site.
///
/// Le site les met en bas, « décollées du bord : sur le bleu elles se lisent
/// comme des boutons, pas comme du texte posé sur le fond ». Et c'est aussi là
/// que le pouce se repose sur un téléphone de 640 points.
///
/// « Créer mon compte » est en plein, « Me connecter » en contour : c'est
/// l'inscription qu'on pousse à un visiteur ; qui a déjà un compte cherche la
/// connexion et la trouve, pleine ou non.
class _PortesDuCompte extends StatelessWidget {
  const _PortesDuCompte();

  /*
   * --- Une porte par ligne (30/10) --------------------------------------
   *
   * Les deux portes étaient côte à côte, chacune dans un `Expanded`. Rendu
   * à 360 points — le téléphone d'entrée de gamme, pas celui du bureau —
   * cela donne 172 points par porte, et « Créer mon compte » s'y affichait
   * **« Créer mon co… »**.
   *
   * Le premier écran de quelqu'un qui vient de recevoir l'APK par Bluetooth
   * annonçait donc un bouton tronqué. C'est l'image d'une application
   * cassée, sur le seul écran dont on n'a pas de seconde chance.
   *
   * Le site les met côte à côte parce qu'il a 1 100 points de large. Ici, la
   * place manque : chaque porte prend la ligne entière.
   *
   * Et la hiérarchie y gagne : deux boutons de même largeur se valent, alors
   * que créer un compte et se connecter ne sont pas le même geste pour
   * quelqu'un qui arrive. Le premier est au-dessus, plein ; le second
   * dessous, cerclé.
   *
   * Constaté en regardant le rendu, pas en lisant le code :
   * `test/apercu/apercu.dart`.
   */
  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    children: [
      _PorteDuCompte(
        label: 'Créer mon compte',
        plein: true,
        onTap: () => context.push(Routes.signup),
      ),
      const SizedBox(height: AppSpacing.sm),
      _PorteDuCompte(
        label: 'Me connecter',
        plein: false,
        onTap: () => context.push(Routes.login),
      ),
    ],
  );
}

/// Une porte du compte, posée sur l'aplat de la marque.
///
/// --- Pourquoi 48 et pas moins -------------------------------------------
///
/// Sous 44, un pouce rate la cible environ une fois sur cinq, et ce qu'on rate
/// ici est la connexion. 48 est le plancher que la charte s'est choisi, au-
/// dessus des 44 du critère WCAG 2.5.5.
class _PorteDuCompte extends StatelessWidget {
  const _PorteDuCompte({
    required this.label,
    required this.plein,
    required this.onTap,
  });

  final String label;

  /// Vrai : rempli de blanc, texte violette. Faux : contour blanc, texte
  /// blanc sur violette **opaque**.
  final bool plein;

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Pressable(
    onTap: onTap,
    borderRadius: BorderRadius.circular(AppRadius.pill),
    child: Container(
      height: 48,
      // Pleine largeur : sans `Expanded` au-dessus (une porte par ligne
      // depuis le 30/10), le conteneur se serrerait sur son libellé, et les
      // deux portes n'auraient plus la même largeur.
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
      alignment: Alignment.center,
      decoration: BoxDecoration(
        /*
         * Opaque dans les deux cas, et c'est une correction du 24/10 qu'il
         * faut garder.
         *
         * « Connexion » portait `AppColors.onHeroSurface` — du blanc à 14 % —
         * avec un libellé blanc. Mesuré : **4,10:1**, sous le plancher de
         * 4,5. Monter l'opacité du voile ne suffisait pas : même à 100 % le
         * libellé plafonnait à 6,26:1, parce que le film blanc éclaircit ce
         * qui est juste sous le texte. Le défaut était le fond translucide.
         *
         * Violette opaque + libellé blanc : **8,64:1**, comme l'inverse en
         * blanc à libellé violette. Les deux portes atteignent les 7:1 que la
         * charte vise en plein soleil, et le liseré blanc garde la
         * hiérarchie — une pleine, une cerclée.
         *
         * `landing_contraste_test.dart` mesure les deux.
         */
        color: plein ? Colors.white : AppColors.marqueViolette,
        borderRadius: BorderRadius.circular(AppRadius.pill),
        border: Border.all(
          color: plein ? Colors.white : AppColors.onHeroBorder,
        ),
      ),
      child: Text(
        label,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        textAlign: TextAlign.center,
        style: TextStyle(
          fontSize: 15,
          fontWeight: FontWeight.w700,
          color: plein ? AppColors.marqueViolette : Colors.white,
        ),
      ),
    ),
  );
}
