import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/utils/formatters.dart';
import '../../providers/feature_providers.dart';
import '../../providers/session_providers.dart';
import '../../router/app_router.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/hero.dart';
import '../../widgets/interactions.dart';
import '../../widgets/kit.dart';
import '../live/live_now_section.dart';

/// L'accueil de l'établissement, d'après les maquettes du 23/09.
///
/// Ses chiffres, ses professeurs, trois actions. La coche dit qui a commencé,
/// l'ondulation qui attend encore — c'est la première question que pose un
/// directeur en ouvrant l'application.
///
/// Les actions rapides sont passées de sept à trois. Sept liens empilés font
/// de l'accueil un menu, et l'accueil doit être l'écran le plus utile, pas
/// une table des matières. « Résilier un contrat » vit dans le contrat
/// concerné — une action destructrice n'a pas sa place à un doigt d'écart
/// d'actions sûres, là où l'on ne sait même pas lequel on résilie.
class InstitutionDashboard extends ConsumerWidget {
  const InstitutionDashboard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Les contrats ne se lisent plus ici : le carrousel qui les affichait a
    // ete retire le 25/10, et « Mes contrats » est devenu une action rapide.
    // `refreshContracts` reste dans le tirage pour en bas : la page des
    // contrats, ouverte juste apres, montre alors des donnees fraiches.
    final stats = ref.watch(institutionMetricsProvider).valueOrNull;
    final name = ref.watch(currentSessionProvider)?.displayName;

    return RefreshIndicator(
      onRefresh: () async {
        refreshContracts(ref);
        refreshMetrics(ref);
      },
      child: ListView(
        padding: EdgeInsets.zero,
        children: [
          /*
           * --- Les trois chiffres du bandeau sont partis le 25/10 --------
           *
           * « Postes pourvus », « En attente », « GNF par mois ». Retires a
           * la demande du proprietaire du produit, et la demande est juste :
           * un directeur qui ouvre son application le matin ne cherche pas
           * ce que ses contrats lui coutent — il le sait, il les a signes.
           *
           * Ce qu'il ne sait pas, c'est si on le voit : vues du profil, vues
           * et clics de ses mises en avant, eleves et professeurs arrives ce
           * mois-ci. **Deux de ces cinq chiffres n'existent dans aucune
           * table** — les vues du profil et les clics sur une mise en avant.
           * Les inventer ici afficherait des zeros eternels, et un chiffre
           * qui ne bouge pas dit que personne ne regarde.
           *
           * Le bandeau reste donc nu en attendant la migration 0046, plutot
           * que de porter trois chiffres dont on vient de dire qu'ils ne
           * servent pas. Le cout mensuel n'est pas perdu : il garde sa carte
           * `MetricCard`, plus bas, ou il mene aux contrats.
           */
          GradientHero(
            eyebrow: 'Bonjour',
            title: name == null || name.isEmpty ? 'Établissement' : name,
          ),

          // La premiere section, et c'est voulu : c'est ce qu'un directeur
          // vient chercher le matin.
          const _CeQuOnVoitDeVous(),

          // Les Olympiades EduQuali (20/12) : vos classes contre les autres.
          Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.lg,
              AppSpacing.lg,
              AppSpacing.lg,
              0,
            ),
            child: KitCard(
              onTap: () => context.push(Routes.olympiades),
              child: const Row(
                children: [
                  Expanded(
                    child: Text(
                      'Olympiades EduQuali',
                      style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16),
                    ),
                  ),
                  Text('Inscrire mes classes'),
                  Icon(Icons.chevron_right),
                ],
              ),
            ),
          ),

          /*
           * --- « Professeurs disponibles » est parti le 25/10 ------------
           *
           * Un carrousel de cinq professeurs, avec cette justification :
           * « un directeur ouvre l'application pour savoir qui est
           * disponible ». Retire a la demande du proprietaire du produit.
           *
           * Et il y avait une raison technique de plus, qu'il faut ecrire
           * ici : ces cinq cartes venaient de `availableTeachersProvider`,
           * qui lit **la base locale**. Elle n'est garnie que par le jeu de
           * demonstration embarque — trente professeurs inventes. Un
           * directeur de Conakry voyait donc cinq noms qui n'existent pas,
           * pouvait ouvrir leur fiche, et ne pouvait rien en faire.
           *
           * « Trouver un professeur » reste, en action rapide, et mene a la
           * recherche — qui est l'ecran fait pour ca.
           */
          const LiveNowSection(),

          Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.lg,
              AppSpacing.xl,
              AppSpacing.lg,
              AppSpacing.xxl,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const KitSectionTitle(title: 'Actions rapides'),
                /*
                 * --- Cinq actions, et ce qu'elles remplacent (25/10) ------
                 *
                 * Il y en avait trois : trouver un professeur, mes messages,
                 * nous faire connaitre. Les cinq demandees par le
                 * proprietaire du produit couvrent ce qu'une ecole fait
                 * vraiment, et deux choix meritent d'etre ecrits.
                 *
                 * **« Mes messages » a quitte cette grille** et n'est pas
                 * perdu : la fournee 3 en fait un onglet de la barre du bas,
                 * « Groupes », a la place de « Offres ». Une porte dans la
                 * barre vaut mieux qu'une carte dans une grille, pour
                 * quelque chose qu'on ouvre plusieurs fois par jour.
                 *
                 * **« Mise en avant » et « Partager un evenement » menent au
                 * meme ecran**, et c'est voulu : la fournee 4 fait de cet
                 * ecran les deux a la fois, avec une bascule prive/public.
                 * La difference n'est pas dans le formulaire, elle est dans
                 * l'intention — une mise en avant est payante et publique,
                 * un evenement est prive par defaut. L'ecran lit `evenement`
                 * pour poser la bascule du bon cote, et c'est tout ce qui
                 * les separe.
                 *
                 * **« Classes virtuelles » mene a la grille des directs.**
                 * L'expression n'est pas dans le code : elle pouvait designer
                 * les groupes de discussion ou les seances en direct. Les
                 * groupes ont deja leur onglet, donc c'est l'autre. Si c'est
                 * l'inverse, c'est une ligne.
                 */
                // Des rangees, une par ligne, et non une grille de cartes :
                // voir [ActionRow]. La premiere action etait une carte
                // pleine largeur au milieu de quatre demi-cartes — trois
                // formes pour une seule liste. Son rang suffit a la dire
                // premiere.
                ActionRow(
                  icon: Icons.campaign_outlined,
                  title: 'Créer une annonce',
                  tone: StatusTone.warning,
                  onTap: () => context.push(Routes.promotionNew),
                ),
                ActionRow(
                  icon: Icons.search_outlined,
                  title: 'Trouver un professeur',
                  onTap: () => context.push(Routes.institutionSearch),
                ),
                ActionRow(
                  icon: Icons.event_outlined,
                  title: 'Partager un événement',
                  tone: StatusTone.info,
                  onTap: () =>
                      context.push('${Routes.promotionNew}?evenement=1'),
                ),
                ActionRow(
                  icon: Icons.person_add_outlined,
                  title: 'Ajouter un professeur',
                  onTap: () => context.push(Routes.recruterProfesseur),
                ),
                ActionRow(
                  icon: Icons.cast_for_education_outlined,
                  title: 'Classes virtuelles',
                  onTap: () => context.push(Routes.live),
                ),

                // --- Ce qui coûte, et ce que ça met de temps ---------------
                if (stats != null) ...[
                  const Gap(AppSpacing.lg),
                  KitGrid(
                    children: [
                      MetricCard(
                        icon: Icons.payments_outlined,
                        value: Fmt.compactMoney(stats.monthlyCost),
                        label: 'Coût mensuel (GNF)',
                        tone: StatusTone.success,
                        onTap: () => context.push(Routes.contracts),
                      ),
                      // Le delai moyen : personne ne le mesure, et c'est lui
                      // qui dit le plus. Trente jours sans demarrage, ce sont
                      // des exigences hors marche.
                      MetricCard(
                        icon: Icons.timer_outlined,
                        value: stats.averageHiringDays == null
                            ? '—'
                            : '${stats.averageHiringDays} j',
                        label: 'Délai moyen de recrutement',
                        tone: StatusTone.info,
                      ),
                    ],
                  ),
                ],

                /*
                 * --- La section « Professeurs » est partie le 25/10 ------
                 *
                 * Elle listait les contrats de l etablissement, avec leur
                 * statut. Retiree a la demande du proprietaire du produit.
                 *
                 * **Verifie avant de la retirer** : contrairement au
                 * carrousel du haut, cette section montrait de vraies
                 * donnees. Il fallait donc s assurer qu elles restent
                 * atteignables, sinon la suppression aurait rendu invisible
                 * ce que l ecole paie. Deux chemins subsistent : la carte
                 * « Cout mensuel » juste au-dessus mene aux contrats, et
                 * l onglet « Enseignants » liste les professeurs.
                 *
                 * Supprimer un ecran est facile ; supprimer le dernier acces
                 * a une donnee se decouvre des semaines plus tard, quand
                 * quelqu un la cherche.
                 */
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Les cinq chiffres qu'une ecole voit de sa vitrine.
///
/// --- Pourquoi une grille et non le bandeau de l'en-tete -----------------
///
/// `HeroStatStrip` aurait ete le choix evident : il porte deja trois chiffres
/// sur d'autres ecrans. Mais **cinq colonnes ne tiennent pas**.
/// L'arithmetique, pour qu'on puisse la refaire : 360 points d'ecran, moins
/// deux marges de 20, moins quatre separateurs, divise par cinq — soixante-
/// trois points par colonne. « Nouveaux professeurs » en 12 points y tient
/// sur deux lignes tronquees, et un libelle tronque transforme un chiffre
/// juste en devinette.
///
/// Le bandeau reste donc nu, et les chiffres vivent dans une grille de
/// `MetricCard`, sur le papier, ou ils ont la place de porter leur nom.
///
/// --- Pourquoi ces cinq et pas les trois d'avant --------------------------
///
/// Le bandeau portait « postes pourvus », « en attente » et « GNF par mois ».
/// Un directeur sait ce que ses contrats lui coutent — il les a signes. Ce
/// qu'il ne sait pas, c'est **si on le voit**.
///
/// --- Trois etats, et surtout pas de zeros par defaut --------------------
///
/// Ni `valueOrNull ?? 0`, ni un squelette eternel. Des zeros a la place de
/// chiffres illisibles diraient a une ecole qui paie que **personne ne la
/// regarde**, et c'est le message qui fait resilier. C'est la faute du
/// catalogue — « une etagere vide et une requete ratee etaient
/// indistinguables » — et elle couterait plus cher ici.
class _CeQuOnVoitDeVous extends ConsumerWidget {
  const _CeQuOnVoitDeVous();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final chiffres = ref.watch(chiffresDeLEcoleProvider);
    final lus = chiffres.valueOrNull;

    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.lg,
        AppSpacing.xl,
        AppSpacing.lg,
        0,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          KitSectionTitle(
            title: 'Ce qu’on voit de vous',
            // La fenetre vient du serveur et n'est pas retapee ici : le jour
            // ou elle change, cette phrase suit. Une legende qui mentirait
            // sur un chiffre le rendrait inutilisable.
            actionLabel: lus == null ? null : 'sur ${lus.fenetreEnJours} jours',
          ),
          if (lus != null)
            KitGrid(
              children: [
                MetricCard(
                  icon: Icons.visibility_outlined,
                  value: Fmt.compte(lus.vuesDuProfil),
                  label: 'Vues de votre fiche',
                ),
                MetricCard(
                  icon: Icons.campaign_outlined,
                  value: Fmt.compte(lus.vuesDesMisesEnAvant),
                  label: 'Affichages de vos annonces',
                  tone: StatusTone.warning,
                  onTap: () => context.push(Routes.institutionPromotions),
                ),
                MetricCard(
                  icon: Icons.touch_app_outlined,
                  value: Fmt.compte(lus.clicsSurLesMisesEnAvant),
                  label: 'Clics sur vos annonces',
                  tone: StatusTone.warning,
                  onTap: () => context.push(Routes.institutionPromotions),
                ),
                MetricCard(
                  icon: Icons.person_add_outlined,
                  value: Fmt.compte(lus.nouveauxProfesseurs),
                  label: 'Nouveaux professeurs',
                  tone: StatusTone.success,
                ),
                MetricCard(
                  icon: Icons.school_outlined,
                  value: Fmt.compte(lus.nouveauxEleves),
                  label: 'Nouveaux élèves',
                  tone: StatusTone.success,
                ),
              ],
            )
          else if (chiffres.hasError)
            KitEmpty(
              icon: Icons.cloud_off_outlined,
              message:
                  'Vos chiffres n’ont pas pu être lus. Ils ne sont pas à '
                  'zéro — ils sont indisponibles.',
              actionLabel: 'Réessayer',
              onAction: () => ref.invalidate(chiffresDeLEcoleProvider),
            )
          else
            const SkeletonDashboard(cards: [2, 3]),
        ],
      ),
    );
  }
}
