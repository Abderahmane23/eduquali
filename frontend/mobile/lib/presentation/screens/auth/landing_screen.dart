import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../domain/usecases/subscription_rules.dart';
import '../../providers/feature_providers.dart';
import '../../router/app_router.dart';
import '../../theme/app_theme.dart';
import '../../widgets/app_logo.dart';
import '../../widgets/common.dart';
import '../../widgets/fond_couvertures.dart';
import '../../widgets/interactions.dart';
import '../../widgets/kit.dart';

/// L'arrivée : des couvertures floutées, et la porte du compte.
///
/// --- Ce que cet écran faisait avant, et pourquoi il ne le fait plus ------
///
/// Il offrait une recherche publique : on tapait « maths », on voyait des
/// professeurs, et le compte n'était réclamé qu'au moment d'en contacter un.
/// C'était une promesse écrite en toutes lettres, et elle se défendait.
///
/// La décision du 23/10 la retire. **La porte se ferme, comme Netflix** : un
/// compte est demandé à l'arrivée, et le gratuit — qui existe et fonctionne —
/// remplace la flânerie. Le pari assumé : la première façon gagne des
/// curieux qui ne revenaient pas, la seconde gagne des comptes.
///
/// Une promesse qu'on ne tient plus coûte plus cher qu'une promesse qu'on n'a
/// jamais faite : la phrase part du code en même temps que la recherche, et
/// `DiscoverScreen` part avec elle plutôt que de rester sans entrée.
///
/// --- Pourquoi des couvertures derrière -----------------------------------
///
/// Un écran qui demande un compte sans rien montrer demande de s'inscrire
/// pour savoir s'il y a une raison de s'inscrire. La feuille monte à
/// mi-hauteur et laisse voir le catalogue derrière : **on sait ce qu'on
/// rate**.
///
/// Elles sont floutées et décodées à 96 points de large — voir
/// [FondCouvertures] pour les octets que cela épargne, et pour la raison
/// qu'il n'y a **aucun indicateur de chargement** ici.
class LandingScreen extends ConsumerWidget {
  const LandingScreen({super.key});

  /// Les images embarquées, quand le catalogue local n'a pas de couverture.
  ///
  /// C'est le cas de toute installation neuve, donc de la personne à qui cet
  /// écran s'adresse : le jeu de démonstration ne date ni ne couvre ses
  /// cours. Un fond violet y serait la règle plutôt que l'exception.
  ///
  /// Ce sont les illustrations de l'application, et non des couvertures de
  /// cours. Floutées à vingt-quatre de sigma elles ne sont plus des images
  /// mais une texture : elles ne prétendent donc à rien. Et elles sont déjà
  /// dans l'APK — ce fond ne coûte pas un octet de données.
  ///
  /// `assets/img/` et non `assets/illustrations/` : le second dossier existe
  /// dans le dépôt et **n'est pas déclaré dans `pubspec.yaml`**. Rien ne le
  /// lit, donc rien n'a jamais levé ; une lecture lèverait ici, sur le
  /// premier écran. Une épreuve vérifie les deux choses pour chacun de ces
  /// six chemins.
  static const couverturesParDefaut = [
    'assets/img/teacher.webp',
    'assets/img/school.webp',
    'assets/img/home-course.webp',
    'assets/img/teenager.webp',
    'assets/img/find-teacher.webp',
    'assets/img/welcome.webp',
  ];

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final catalogue = ref.watch(videoCatalogProvider).valueOrNull ?? const [];
    final duCatalogue = couverturesAffichables([
      for (final cours in catalogue) cours.row.coverPath,
    ]);
    final images = duCatalogue.length >= FondCouvertures.minimum
        ? duCatalogue
        : couverturesAffichables(couverturesParDefaut);

    return Scaffold(
      // L'aplat de la marque sous la mosaïque : c'est ce qu'on voit tant
      // qu'aucune image n'est décodée, et il n'y a rien d'autre à voir.
      backgroundColor: AppColors.marqueViolette,
      body: Stack(
        fit: StackFit.expand,
        children: [
          FondCouvertures(images: images),

          // Un aplat transparent, pas un dégradé : la charte n'en laisse
          // aucun, et un dégradé serait d'ailleurs faux ici — il tiendrait le
          // contraste en bas et le perdrait en haut, là où le logo blanc se
          // pose. Voir `AppColors.voileSurPhoto` pour la mesure.
          const ColoredBox(color: AppColors.voileSurPhoto),

          SafeArea(
            child: Column(
              children: [
                const Padding(
                  padding: EdgeInsets.all(AppSpacing.lg),
                  child: _Entete(),
                ),
                const Spacer(),
                _Feuille(
                  onInscription: () => context.push(Routes.signup),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Le logo, et les deux portes du compte.
class _Entete extends StatelessWidget {
  const _Entete();

  /// La largeur d'écran en dessous de laquelle le logotype ne tient plus.
  ///
  /// L'arithmétique, pour qu'on puisse la refaire : les deux portes mesurent
  /// 221 points ensemble, le logotype en veut 96, et la page garde deux
  /// marges de 16. Soit 349.
  ///
  /// En dessous, c'est le **symbole** qui s'affiche — ce que la charte
  /// prescrit sous 18 points de haut, et ce que l'assertion d'[AppLogo] dit
  /// déjà en toutes lettres.
  static const _seuilLogotype = 349.0;

  @override
  Widget build(BuildContext context) => Row(
    /*
     * `spaceBetween` et non un `Spacer`.
     *
     * Un `Spacer` est un `Expanded` : il réclame tout le reste, et il se
     * partageait le reliquat avec le logo.
     */
    mainAxisAlignment: MainAxisAlignment.spaceBetween,
    children: [
      /*
       * Le logotype, ou le symbole quand il n'y a pas la place.
       *
       * --- Pourquoi pas un `FittedBox` ------------------------------------
       *
       * C'était la première réponse, et elle était silencieusement fausse. Un
       * `FittedBox` en `scaleDown` **réduit sans rien dire** : rendu, le
       * logotype faisait 15 points de haut à 320 et 6 à 280 — sous le
       * plancher de 18 de la charte — et il disparaissait tout à fait sous
       * 260.
       *
       * Pire : [AppLogo] porte une assertion sur ce plancher, et le
       * `FittedBox` la contournait. Elle juge la largeur *demandée*, pas la
       * taille peinte après transformation. Un garde-fou existant, désarmé
       * par la façon de l'envelopper.
       *
       * L'épreuve ne l'a pas vu non plus : `getSize` rend la taille de mise
       * en page, qui restait 96 × 22 pendant que l'écran en peignait 67 × 15.
       * Il a fallu mesurer `getRect`.
       *
       * Ici, le choix est franc : le logotype entier, ou le symbole. Rien
       * entre les deux.
       */
      if (MediaQuery.sizeOf(context).width >= _seuilLogotype)
        const AppLogo.wordmarkLight(width: 96)
      else
        const AppLogo.markLight(size: 28),
      /*
       * Les deux portes du compte, en haut a droite.
       *
       * Il y avait la « Espace professeur », seule. Ce n'etait pas une porte
       * de plus : elle menait deja a la connexion, qui monte ici. Un
       * professeur passe donc par « Connexion », comme tout le monde.
       *
       * « Inscription » est en plein et « Connexion » en contour : c'est
       * l'inscription qu'on pousse a un visiteur ; qui a deja un compte
       * cherche la connexion et la trouve, pleine ou non.
       *
       * Elle double le bouton de la feuille, et c'est voulu : a 640 points,
       * le haut de l'ecran ne s'atteint qu'en etirant le pouce, et l'action
       * d'un ecran d'arrivee doit etre la ou le pouce se repose. Celle d'en
       * haut sert a qui lit de haut en bas et decide avant d'avoir fini.
       */
      Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          _HeaderButton(
            label: 'Connexion',
            plein: false,
            onTap: () => context.push(Routes.login),
          ),
          const SizedBox(width: AppSpacing.sm),
          _HeaderButton(
            label: 'Inscription',
            plein: true,
            onTap: () => context.push(Routes.signup),
          ),
        ],
      ),
    ],
  );
}

/// La feuille qui monte à mi-hauteur.
///
/// Elle ne couvre pas tout l'écran, et c'est sa raison d'être : au-dessus
/// d'elle on voit qu'il y a un catalogue. Une feuille pleine hauteur serait
/// un formulaire posé sur rien.
class _Feuille extends StatelessWidget {
  const _Feuille({required this.onInscription});

  final VoidCallback onInscription;

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.fromLTRB(
      AppSpacing.lg,
      AppSpacing.xl,
      AppSpacing.lg,
      AppSpacing.xl,
    ),
    decoration: const BoxDecoration(
      color: AppColors.papier,
      // Arrondie en haut seulement : elle monte du bas, et deux coins
      // arrondis en bas laisseraient un liseré violet sous le pouce.
      borderRadius: BorderRadius.vertical(top: Radius.circular(AppRadius.lg)),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        // La phrase s'arrête net, et c'est le bouton qui la finit. Elle
        // disait « …qu'il vous faut pour », et la suite se choisissait dans
        // une bascule qui n'est plus là.
        const TwoToneTitle(
          before: 'Trouvez le ',
          accented: 'professeur',
          after: '\nqu’il vous faut.',
          size: 27,
        ),
        const Gap(AppSpacing.md),

        // Composée à partir des quotas, pas écrite : une phrase tapée à la
        // main survivrait à un changement de formule, et cet écran
        // annoncerait un cours par mois en en accordant zéro.
        Text(
          promesseDuGratuit(),
          style: const TextStyle(
            fontSize: 15,
            height: 1.4,
            color: AppColors.textSecondary,
          ),
        ),
        const Gap(AppSpacing.xl),

        SizedBox(
          // 56 : l'action principale d'un écran, au-dessus des 48 de la
          // charte. C'est le seul geste de cette page.
          height: 56,
          child: FilledButton(
            onPressed: onInscription,
            style: FilledButton.styleFrom(
              shape: const StadiumBorder(),
              textStyle: const TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w800,
                letterSpacing: 0.8,
              ),
            ),
            // Un verbe et son objet, et le mot qui lève l'objection : c'est
            // « gratuit » qu'on cherche sur cet écran, pas « commencer ».
            child: const Text('CRÉER MON COMPTE GRATUIT'),
          ),
        ),
      ],
    ),
  );
}

/// Une porte du compte, dans l'en-tete, sur le fond.
///
/// --- Pourquoi 44 et pas moins -------------------------------------------
///
/// Il a ete demande de les faire « plus petits ». Celui-ci mesurait
/// `touchTarget - 8`, soit **40 px** — deja sous le plancher de 44 du
/// critere WCAG 2.5.5, et sous les 48 que la charte s'est choisis.
///
/// Les rapetissant, on les **agrandit** donc. Ce n'est pas une desobeissance :
/// sous 44, un pouce rate la cible environ une fois sur cinq, et ce qu'on
/// rate ici est la connexion. Le gain de place vient de la largeur — deux
/// boutons compacts a droite au lieu de deux pleines largeurs en bas — pas
/// de la hauteur.
class _HeaderButton extends StatelessWidget {
  const _HeaderButton({
    required this.label,
    required this.plein,
    required this.onTap,
  });

  final String label;

  /// Vrai : rempli de blanc, texte violette. Faux : contour blanc, texte
  /// blanc.
  final bool plein;

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Pressable(
    onTap: onTap,
    borderRadius: BorderRadius.circular(AppRadius.pill),
    child: Container(
      height: 44,
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm),
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: plein ? Colors.white : AppColors.onHeroSurface,
        borderRadius: BorderRadius.circular(AppRadius.pill),
        border: Border.all(
          color: plein ? Colors.white : AppColors.onHeroBorder,
        ),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 14,
          fontWeight: FontWeight.w700,
          color: plein ? AppColors.marqueViolette : Colors.white,
        ),
      ),
    ),
  );
}
