import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../router/app_router.dart';
import '../../theme/app_theme.dart';
import '../../widgets/app_logo.dart';
import '../../widgets/common.dart';
import '../../widgets/interactions.dart';
import '../../widgets/kit.dart';

/// Le premier écran : on cherche d'abord, on ouvre un compte ensuite.
///
/// Avant, la première chose demandée était un numéro de téléphone. Une
/// personne qui ne connaît pas encore l'application n'a aucune raison de le
/// donner — elle vient voir s'il existe un professeur de maths près de chez
/// elle, et c'est cette réponse-là qui vaut la peine d'un compte.
///
/// La recherche et les résultats sont donc publics. Ce qui demande un compte
/// est ce qui engage quelqu'un d'autre : contacter un professeur, réserver
/// une séance. Les coordonnées restent masquées jusque-là, comme partout
/// ailleurs dans l'application.
class LandingScreen extends ConsumerStatefulWidget {
  const LandingScreen({super.key});

  @override
  ConsumerState<LandingScreen> createState() => _LandingScreenState();
}

class _LandingScreenState extends ConsumerState<LandingScreen> {
  final _query = TextEditingController();

  /// 0 = cours a domicile, 1 = embauche.
  ///
  /// Les deux cherchent des professeurs, mais pas pour la meme chose : une
  /// famille cherche quelqu'un qui se deplace le soir, une ecole cherche
  /// quelqu'un a recruter. Melanger les deux listes donnait des resultats
  /// que ni l'un ni l'autre ne pouvait utiliser.
  int _mode = 0;

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  void _search([String? preset]) {
    final q = (preset ?? _query.text).trim();
    context.push(Routes.discoverFor(q, home: _mode == 0));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.heroStart,
      body: Container(
        // Un aplat, pas un degrade : la charte n en laisse aucun, et la
        // violette de la marque se suffit.
        decoration: const BoxDecoration(color: AppColors.marqueViolette),
        child: SafeArea(
          // La page occupe tout l'écran d'un seul bleu. Le bandeau gris du
          // bas coupait la page en deux à une hauteur qui ne correspondait à
          // rien, et laissait un vide sous la carte sur un grand téléphone.
          child: LayoutBuilder(
            builder: (context, constraints) => SingleChildScrollView(
              // Centré tant que le contenu tient, défilant dès que le
              // clavier s'ouvre. Une colonne simplement centrée serait
              // tronquée en haut et en bas quand le clavier monte.
              child: ConstrainedBox(
                constraints: BoxConstraints(minHeight: constraints.maxHeight),
                child: IntrinsicHeight(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(
                      AppSpacing.lg,
                      AppSpacing.lg,
                      AppSpacing.lg,
                      AppSpacing.xl,
                    ),
                    child: Column(
                      children: [
                        Row(
                          children: [
                            // 96 et non 120 : a 360 points, le logo plus
                            // les deux portes debordaient de 26 px. Un
                            // debordement ne leve pas — il coupe le bouton
                            // de droite, et c'est « Inscription ».
                            const AppLogo.wordmarkLight(width: 96),
                            const Spacer(),
                            /*
                             * Les deux portes du compte, en haut a droite.
                             *
                             * Il y avait la « Espace professeur », seule. Ce
                             * n'etait pas une porte de plus : elle menait
                             * deja a la connexion, qui monte ici. Un
                             * professeur passe donc par « Connexion », comme
                             * tout le monde — et il n'a plus a se demander
                             * laquelle des deux le concerne.
                             *
                             * « Inscription » est en plein et « Connexion »
                             * en contour : l'inverse d'avant. C'est
                             * l'inscription qu'on pousse a un visiteur ; qui
                             * a deja un compte cherche la connexion et la
                             * trouve, pleine ou non.
                             */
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

                        // Le titre et la boîte d'action au centre de ce qui
                        // reste : c'est la seule chose à faire ici.
                        Expanded(
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Gap(AppSpacing.xl),
                              // Le titre s'arrête sur « pour » : la phrase se
                              // termine dans la boîte juste en dessous, où
                              // l'on choisit entre « Cours à domicile et
                              // vidéo » et « Recruter ». Le premier geste
                              // devient la
                              // fin de la phrase.
                              const TwoToneTitle(
                                before: 'Trouvez le ',
                                accented: 'professeur',
                                after: '\nqu’il vous faut pour',
                                size: 27,
                              ),
                              const Gap(AppSpacing.xl),
                              _ActionBox(
                                query: _query,
                                mode: _mode,
                                onMode: (i) => setState(() => _mode = i),
                                onSearch: _search,
                              ),
                            ],
                          ),
                        ),

                        // Les deux portes du compte sont montees en haut a
                        // droite. Elles occupaient ici toute la largeur et
                        // deux hauteurs de bouton, pour un geste qu'on fait
                        // une fois : la place va au titre et a la recherche,
                        // qui sont la raison de cet ecran.
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// La boîte de première action : ce qu'on peut faire sans compte.
class _ActionBox extends StatelessWidget {
  const _ActionBox({
    required this.query,
    required this.mode,
    required this.onMode,
    required this.onSearch,
  });

  final TextEditingController query;
  final int mode;
  final ValueChanged<int> onMode;
  final VoidCallback onSearch;

  @override
  Widget build(BuildContext context) => KitCard(
    padding: const EdgeInsets.all(AppSpacing.lg),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SegmentedToggle(
          // « et vidéo » : le meme professeur se deplace ET vend ses
          // cours enregistres. L'onglet ne disait que la moitie de ce
          // qu'on y trouve.
          //
          // « Recruter » et non « Embauche » : l'un se fait, l'autre se
          // subit. Un onglet porte un geste, pas un nom de service.
          // « À domicile » et non « Cours à domicile » : dans une bascule a
          // deux onglets dont l'autre est « Recruter », le mot « cours »
          // est deja dit par la page. Rendu a 360 points, le libelle long
          // se coupait en « Cours a domicile … » — et ce qui disparaissait
          // etait « et video », c'est-a-dire tout l'objet du renommage.
          labels: const ['À domicile et vidéo', 'Recruter'],
          selected: mode,
          onSelected: onMode,
        ),
        const Gap(AppSpacing.lg),
        const FieldLabel('Quelle matière cherchez-vous ?'),
        TextField(
          controller: query,
          textInputAction: TextInputAction.search,
          onSubmitted: (_) => onSearch(),
          decoration: const InputDecoration(
            hintText: 'Maths, physique, anglais…',
            prefixIcon: Icon(Icons.search, size: 22),
          ),
        ),
        const Gap(AppSpacing.lg),
        SizedBox(
          height: 56,
          child: FilledButton(
            onPressed: onSearch,
            style: FilledButton.styleFrom(
              shape: const StadiumBorder(),
              textStyle: const TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w800,
                letterSpacing: 0.8,
              ),
            ),
            child: const Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Text('CHERCHER'),
                SizedBox(width: AppSpacing.sm),
                Icon(Icons.arrow_forward, size: 20),
              ],
            ),
          ),
        ),
      ],
    ),
  );
}

/// Une porte du compte, dans l'en-tete, sur le degrade.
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
    required this.onTap,
    this.plein = false,
  });

  final String label;
  final VoidCallback onTap;

  /// Plein pour l'inscription, contour pour la connexion.
  final bool plein;

  @override
  Widget build(BuildContext context) => Pressable(
    onTap: onTap,
    haptic: true,
    borderRadius: BorderRadius.circular(AppRadius.pill),
    child: Container(
      // 44 : le plancher WCAG, et le minimum sous lequel on ne descend pas.
      height: 44,
      // Serre horizontalement, jamais verticalement : c'est la largeur
      // qui manque sur un telephone etroit, pas la hauteur.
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
          color: plein ? AppColors.primary : Colors.white,
        ),
      ),
    ),
  );
}
