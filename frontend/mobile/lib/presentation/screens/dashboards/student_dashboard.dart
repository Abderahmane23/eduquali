import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../domain/usecases/tutoring_rules.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/formatters.dart';
import '../quiz/quiz_catalogue_page.dart';
import '../../providers/feature_providers.dart';
import '../../providers/core_providers.dart';
import '../../../data/remote/points_api.dart' show ClassementDesEleves;
import '../../providers/session_providers.dart';
import '../../router/app_router.dart';
import '../catalog/fil_extraits_section.dart';
import '../../../core/notifications/relances_locales.dart';
import '../progres/ma_semaine.dart';
import '../progres/progres_providers.dart';
import '../../widgets/common.dart';
import '../../widgets/hero.dart';
import '../../widgets/coeur_cours.dart';
import '../../widgets/kit.dart';
import '../contests/contests_page.dart' show pointsBalanceProvider;
import '../contests/shop_page.dart' show favoritesProvider;
import '../live/live_presence_strip.dart';
import '../live/live_now_section.dart';
import '../shared/promotion_slot.dart';
import '../teacher/invitations_section.dart';

/// L'accueil d'un compte universitaire — quelqu'un qui suit sa propre scolarité.
///
/// --- Pourquoi un écran distinct de celui du parent ----------------------
///
/// Les deux partageaient `ParentDashboard`, qui masquait ses sections
/// « enfants » selon le rôle. Cela suffisait tant que le reste se ressemblait.
/// Ce n'est plus le cas : un universitaire veut voir **ses** cours, **ses**
/// professeurs et **ses** points, là où un parent veut voir ses enfants et ce
/// qu'ils coûtent. Continuer à empiler des conditions dans un seul écran aurait
/// fini par rendre les deux illisibles.
///
/// --- L'ordre des sections n'est pas décoratif ---------------------------
///
/// Mes cours, mes professeurs, mes favoris : du plus utilisé au moins utilisé.
/// On ouvre l'application pour reprendre un cours, parfois pour écrire à un
/// professeur, rarement pour rêver devant un lot. Chaque section porte son
/// propre bouton d'ajout, parce qu'une liste vide sans porte de sortie est un
/// cul-de-sac.
///
/// --- Le contraste ---------------------------------------------------------
///
/// Un seul aplat fort : l'en-tête dégradé. Tout le reste vit sur la surface
/// claire, et les seules couleurs saturées sont celles qui portent une
/// information — un cœur allumé, un solde. Les pastilles de l'en-tête utilisent
/// `onHeroSurface`, le blanc à 15 % prévu par le thème pour ce cas : lisible
/// sans ajouter une seconde zone criarde.
class StudentDashboard extends ConsumerWidget {
  const StudentDashboard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(currentSessionProvider);
    final nom = session?.displayName;

    // Les relances posées sur le téléphone (20/12) : à chaque progression
    // lue, la relance d'absence est repoussée et celle de la série posée.
    ref.listen(progressionProvider, (_, suivant) {
      final p = suivant.valueOrNull;
      if (p == null) return;
      ref.read(rappelSeanceProvider).accorderRelances(
        relancesLocales(
          maintenant: DateTime.now(),
          semainesDeSerie: p.semaines,
          serieEnDanger: p.enDanger,
        ),
      );
    });

    return RefreshIndicator(
      onRefresh: () async {
        ref
          ..invalidate(myPurchasedCoursesProvider)
          ..invalidate(parentContractsProvider)
          ..invalidate(favoritesProvider)
          ..invalidate(pointsBalanceProvider)
          ..invalidate(progressionProvider)
          ..invalidate(invitationsEleveProvider);
      },
      child: ListView(
        padding: EdgeInsets.zero,
        children: [
          GradientHero(
            eyebrow: 'Bonjour',
            title: nom == null || nom.isEmpty ? 'Bienvenue' : nom,
            actions: [
              // Le solde en haut à droite, comme demandé — et avant la cloche,
              // parce qu'on le consulte plus souvent qu'on ne lit ses
              // notifications.
              const _SoldePastille(),
            ],
          ),

          const Gap(AppSpacing.lg),
          // Ce qui se passe maintenant, s'il se passe quelque chose : les deux
          // composants ne rendent rien quand il n'y a rien à dire.
          const LiveNowSection(),
          const LivePresenceStrip(),

          // Une école l'a inscrit dans une classe : rien ne s'ouvre tant qu'il
          // n'a pas répondu, donc avant tout le reste. Vide, elle disparaît.
          const Padding(
            padding: EdgeInsets.symmetric(horizontal: AppSpacing.screenH),
            child: InvitationsSection(eleve: true),
          ),

          /*
           * --- L'ordre de cet ecran (30/10) ---------------------------
           *
           * « Le tableau de bord de l'eleve doit montrer les cours reels,
           * une section pour ca et une autre pour les quiz, en haut. Le
           * contenu doit venir a l'utilisateur en premier. »
           *
           * Donc : ses cours, puis les quiz, avant tout le reste. Ce qui
           * etait en haut — les actions rapides, le temps d'etude, le fil
           * d'extraits — descend. Ce sont des gestes et des mesures, pas
           * du contenu : on les cherche, on ne tombe pas dessus.
           *
           * **Et l'ordre suit aussi la vitesse.** Les cours achetes et les
           * quiz se lisent dans SQLite, donc ils s'affichent hors ligne et
           * tout de suite. Ce qui vient du serveur — les recommandations,
           * l'annonce d'un etablissement — est plus bas, et son arrivee
           * tardive ne decale pas ce qu'on etait en train de lire.
           */
          Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.screenH,
              AppSpacing.xl,
              AppSpacing.screenH,
              0,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: const [
                // La série, l'objectif de la semaine, les badges (20/12).
                MaSemaineCard(),
                _MesCours(),
                _QuizGratuits(),
                _Classement(),
                _DemandesEnvoyees(),
              ],
            ),
          ),

          // Les actions rapides, demandees le 25/10 pour les comptes parent
          // **et eleve**. Cet ecran n'en avait aucune.
          const _ActionsRapides(),

          const WeeklyStudyCard(),
          // Le fil d'extraits : quinze secondes par cours, vignettes
          // debout. La rangee disparait quand aucun cours n'a d'extrait,
          // plutot que d'afficher un titre au-dessus du vide.
          const FilDExtraitsSection(),

          Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.screenH,
              AppSpacing.xl,
              AppSpacing.screenH,
              AppSpacing.xxl,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: const [
                _MesProfesseurs(),
                Gap(AppSpacing.section),
                _MesFavoris(),
                // L'annonce d'un etablissement : un eleve est exactement la
                // cible d'une ecole qui recrute.
                PromotionSlot(),
                Gap(AppSpacing.section),
                _PourVotreNiveau(),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Le solde, en haut à droite.
///
/// Discret par construction : il vient du serveur, et tant qu'il n'a pas
/// répondu **rien ne s'affiche**. Montrer « 0 » en attendant ferait croire à un
/// solde vide à chaque ouverture, ce qui est précisément le contraire de ce
/// qu'une monnaie de fidélité doit inspirer.
/// Le classement des élèves (19/12), comme sur le site.
///
/// Les points viennent du barème : 100 à l'inscription, 80 par quiz terminé,
/// 100 par séance suivie, 200 par cours acheté. Rien ne s'affiche hors ligne
/// ou en cas d'échec : un classement vide se lirait comme « personne ».
final classementDesElevesProvider = FutureProvider.autoDispose<ClassementDesEleves>(
  (ref) => ref.read(pointsApiProvider).classement(),
);

class _Classement extends ConsumerWidget {
  const _Classement();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final classement = ref.watch(classementDesElevesProvider).valueOrNull;
    if (classement == null || classement.tete.isEmpty) {
      return const SizedBox.shrink();
    }
    final text = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const KitSectionTitle(title: 'Classement'),
        KitCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Votre place d'abord : c'est la ligne que l'élève cherche.
              Text(
                classement.monRang == null
                    ? '${classement.mesPoints} points'
                    : 'Vous êtes ${classement.monRang}'
                          '${classement.monRang == 1 ? 'er' : 'e'}'
                          ' · ${classement.mesPoints} points',
                style: text.titleSmall?.copyWith(color: AppColors.primary),
              ),
              const Gap(AppSpacing.sm),
              for (final ligne in classement.tete.take(5))
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 4),
                  child: Row(
                    children: [
                      SizedBox(
                        width: 32,
                        child: Text(
                          '${ligne.rang}',
                          style: text.titleSmall?.copyWith(
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ),
                      Expanded(
                        child: Text(
                          ligne.moi ? '${ligne.nom} (vous)' : ligne.nom,
                          style: text.bodyMedium?.copyWith(
                            fontWeight: ligne.moi ? FontWeight.w700 : null,
                          ),
                        ),
                      ),
                      Text('${ligne.points} pts', style: text.titleSmall),
                    ],
                  ),
                ),
            ],
          ),
        ),
        const Gap(AppSpacing.section),
      ],
    );
  }
}

class _SoldePastille extends ConsumerWidget {
  const _SoldePastille();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final solde = ref.watch(pointsBalanceProvider).valueOrNull;
    if (solde == null) return const SizedBox.shrink();

    return Padding(
      padding: const EdgeInsets.only(right: AppSpacing.sm),
      child: Material(
        color: AppColors.onHeroSurface,
        borderRadius: BorderRadius.circular(AppRadius.pill),
        child: InkWell(
          borderRadius: BorderRadius.circular(AppRadius.pill),
          onTap: () => context.push(Routes.contests),
          child: Padding(
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.md,
              vertical: AppSpacing.sm,
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.stars_outlined, size: 17, color: Colors.white),
                const SizedBox(width: 5),
                Text(
                  Fmt.money(solde.balance, withCurrency: false),
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Les demandes de cours a domicile parties, et sans reponse.
///
/// Venue de l'accueil parent, supprime le 30/10. Une demande envoyee
/// disparaissait de l'ecran : on revenait sur la fiche du professeur pour
/// voir si quelque chose avait bouge, et on n'y trouvait rien non plus. Le
/// nom du professeur attendu se lit ici, des l'accueil.
///
/// Elle ne rend rien quand il n'y a rien a dire : un titre au-dessus du
/// vide occupe la premiere place de l'ecran pour annoncer une absence.
class _DemandesEnvoyees extends ConsumerWidget {
  const _DemandesEnvoyees();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final enAttente = [
      for (final demande
          in ref.watch(parentTutoringRequestsProvider).valueOrNull ?? const [])
        if (demande.status == TutoringStatus.sent) demande,
    ];
    if (enAttente.isEmpty) return const SizedBox.shrink();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const KitSectionTitle(title: 'Demandes envoyées'),
        for (final demande in enAttente)
          ListItemCard(
            onTap: () => context.push('/teachers/${demande.offer.teacherId}'),
            leading: InitialsTile(
              name: demande.offer.teacherName,
              tone: StatusTone.info,
            ),
            title: demande.offer.teacherName,
            subtitle: demande.offer.subjectName,
            chips: const [
              TagChip(
                label: 'En attente de confirmation',
                tone: StatusTone.info,
              ),
            ],
          ),
        const Gap(AppSpacing.section),
      ],
    );
  }
}

class _MesCours extends ConsumerWidget {
  const _MesCours();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // `SectionChargee` et non `valueOrNull ?? const []` : ce dernier rendait
    // l'etat vide **pendant le chargement**, donc quelqu'un qui a cinq cours
    // lisait « aucun cours pour le moment ». Voir le composant.
    return SectionChargee(
      valeur: ref.watch(myPurchasedCoursesProvider),
      vide: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const KitSectionTitle(title: 'Mes cours'),
          KitEmpty(
            icon: Icons.play_circle_outline,
            message:
                'Aucun cours pour le moment. Le catalogue en propose en '
                'vidéo, à regarder hors ligne.',
            actionLabel: 'Voir le catalogue',
            onAction: () => context.go(Routes.eleveCatalog),
          ),
          const Gap(AppSpacing.section),
        ],
      ),
      enfant: (cours) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          KitSectionTitle(
            title: 'Mes cours',
            actionLabel: 'Ajouter',
            onAction: () => context.go(Routes.eleveCatalog),
          ),
          for (final item in cours.take(4))
            ListItemCard(
              leading: const IconTile(
                icon: Icons.play_circle_outline,
                tone: StatusTone.primary,
              ),
              title: item.title,
              subtitle: item.subjectName,
              // Le coeur a droite, hors du `onTap` de la carte : toucher
              // le coeur ne doit pas ouvrir le cours, et `trailing` est le
              // seul endroit de `ListItemCard` qui garde son propre geste.
              trailing: CoeurCours(courseId: item.id, titre: item.title),
              onTap: () => context.push(Routes.courseDetail(item.id)),
            ),
          const Gap(AppSpacing.section),
        ],
      ),
    );
  }
}

/// Ce que la classe et les matières déclarées rendent possible.
///
/// Elles étaient demandées à l'inscription et lues par aucun écran de
/// contenu : le catalogue ne filtrait que le statut, donc un universitaire qui
/// venait de déclarer sa classe et cinq matières voyait exactement le même
/// catalogue qu'un élève de CE2 — et un compte neuf n'affichait que trois
/// sections vides.
class _PourVotreNiveau extends ConsumerWidget {
  const _PourVotreNiveau();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final cours = ref.watch(recommendedCoursesProvider).valueOrNull ?? const [];
    // Rien de pertinent : la section disparaît au lieu de se remplir de cours
    // d'un autre niveau, ce qui serait un titre qui ment.
    if (cours.isEmpty) return const SizedBox.shrink();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        KitSectionTitle(
          title: 'Pour votre niveau',
          actionLabel: 'Tout le catalogue',
          onAction: () => context.go(Routes.eleveCatalog),
        ),
        for (final item in cours)
          ListItemCard(
            leading: IconTile(
              icon: Icons.auto_stories_outlined,
              tone: StatusTone.success,
            ),
            title: item.title,
            subtitle: item.subjectName,
            onTap: () => context.push(Routes.courseDetail(item.id)),
          ),
      ],
    );
  }
}

/// Les quiz gratuits, dans le compte de l'eleve (lot 13, 30/10).
///
/// --- Trois, et un lien vers le reste ---------------------------------
///
/// La liste complete a son ecran. Ici on en montre trois : une section de
/// tableau de bord sert a dire qu'il y a quelque chose, pas a tout montrer —
/// et quinze quiz empiles pousseraient tout le reste hors de l'ecran.
///
/// --- Et elle disparait quand il n'y en a pas -------------------------
///
/// Pas de bloc « aucun quiz » : sur un compte neuf, trois sections sont deja
/// vides, et une quatrieme ligne de vide fait un tableau de bord qui ressemble
/// a une panne. La meme regle que « Pour votre niveau » juste au-dessus.
class _QuizGratuits extends ConsumerWidget {
  const _QuizGratuits();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final quizzes = ref.watch(quizCatalogueProvider).valueOrNull ?? const [];
    // Rien a montrer, ou pas encore de reponse : la section disparait. Un
    // titre « Quiz gratuits » au-dessus du vide occupe la deuxieme place
    // de l'ecran pour annoncer une absence.
    if (quizzes.isEmpty) return const SizedBox.shrink();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        KitSectionTitle(
          title: 'Quiz gratuits',
          actionLabel: quizzes.length > 3 ? 'Tous les quiz' : null,
          onAction: quizzes.length > 3
              ? () => context.push(Routes.quizList)
              : null,
        ),
        for (final quiz in quizzes.take(3))
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.md),
            child: QuizCarte(quiz: quiz),
          ),
      ],
    );
  }
}

class _MesProfesseurs extends ConsumerWidget {
  const _MesProfesseurs();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return SectionChargee(
      valeur: ref.watch(parentContractsProvider),
      vide: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const KitSectionTitle(title: 'Mes professeurs'),
          KitEmpty(
            icon: Icons.person_search_outlined,
            message:
                'Aucun professeur pour le moment. Ceux qui se déplacent près '
                'de chez vous apparaissent dans la recherche.',
            actionLabel: 'Chercher un professeur',
            onAction: () => context.push(Routes.eleveTeachers),
          ),
        ],
      ),
      enfant: (contrats) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          KitSectionTitle(
            title: 'Mes professeurs',
            actionLabel: 'Chercher',
            onAction: () => context.push(Routes.eleveTeachers),
          ),
          for (final contrat in contrats.take(4))
            ListItemCard(
              leading: InitialsTile(name: contrat.counterpartName),
              title: contrat.counterpartName,
              subtitle: contrat.subjectName,
              onTap: () => context.push(Routes.contracts),
            ),
        ],
      ),
    );
  }
}

/// Les lots mis de côté dans la boutique.
///
/// En dernier, et volontairement sobre : c'est une section de motivation, pas
/// une vitrine. Elle ne doit pas peser plus que les cours.
class _MesFavoris extends ConsumerWidget {
  const _MesFavoris();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final favoris = ref.watch(favoritesProvider);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        KitSectionTitle(
          title: 'Mes favoris',
          actionLabel: 'La boutique',
          onAction: () => context.push(Routes.shop),
        ),
        favoris.when(
          // Ni roue ni message pendant le chargement : cette section est la
          // moins importante de l'écran, et un bloc qui tourne en bas attire
          // l'œil exactement là où il ne faut pas.
          loading: () => const SizedBox.shrink(),
          // Une boutique injoignable ne doit pas afficher d'erreur ici :
          // l'écran reste utile sans elle.
          error: (_, _) => const SizedBox.shrink(),
          data: (lots) => lots.isEmpty
              ? KitEmpty(
                  icon: Icons.favorite_border,
                  message:
                      'Mettez un lot de côté dans la boutique : il apparaîtra '
                      'ici, avec ce qu’il vous reste à gagner.',
                  actionLabel: 'Voir les lots',
                  onAction: () => context.push(Routes.shop),
                )
              : Column(
                  children: [
                    for (final lot in lots.take(3))
                      ListItemCard(
                        leading: lot.hasImage
                            ? ClipRRect(
                                borderRadius: BorderRadius.circular(
                                  AppRadius.sm,
                                ),
                                child: Image.asset(
                                  lot.assetPath,
                                  width: 44,
                                  height: 44,
                                  fit: BoxFit.contain,
                                  errorBuilder: (_, _, _) => const IconTile(
                                    icon: Icons.card_giftcard_outlined,
                                    tone: StatusTone.warning,
                                  ),
                                ),
                              )
                            : const IconTile(
                                icon: Icons.redeem_outlined,
                                tone: StatusTone.primary,
                              ),
                        title: lot.name,
                        subtitle:
                            '${Fmt.money(lot.pointsPrice, withCurrency: false)} points',
                        onTap: () => context.push(Routes.shop),
                      ),
                  ],
                ),
        ),
      ],
    );
  }
}

/// Les cours vidéo déjà achetés.
///
/// Filtrés sur `purchased` plutôt que lus dans une table à part : le catalogue
/// porte déjà l'information, et une seconde source finirait par diverger de la
/// première.
final myPurchasedCoursesProvider = FutureProvider((ref) async {
  final catalogue = await ref.watch(videoCatalogProvider.future);
  return [
    for (final cours in catalogue)
      if (cours.purchased) cours,
  ];
});

/// Les actions rapides d'un élève.
///
/// --- Ce qui manquait ----------------------------------------------------
///
/// Demandé le 25/10 pour « parents **and students** accounts ». Le parent avait
/// sa grille ; cet écran n'en avait **aucune**. Un universitaire arrivait sur
/// ses cours, ses professeurs et ses favoris — trois listes vides sur un compte
/// neuf — sans une seule porte vers ce qu'il peut faire.
///
/// --- Les mêmes portes ---------------------------------------------------
///
/// Les cinq demandées — catalogue vidéo, trouver un prof, séances prévues,
/// notes, assistant IA — puis les deux qui ouvrent les fonctions payantes.
///
/// « Notes » avait été laissée de côté le 25/10 parce qu'aucune note n'existait
/// dans ce dépôt. Elle existe depuis la migration 0047, et la carte avec. Pour
/// un universitaire, c'est **son** bulletin : le numéro inscrit dans la classe
/// du professeur est le sien.
///
/// --- Et oui, trois d'entre elles doublent un onglet ---------------------
///
/// Vidéos, Agenda et Assistant sont déjà dans la barre du bas. Le doublon est
/// voulu : une barre d'onglets se parcourt quand on sait ce qu'on cherche, une
/// grille se lit quand on ne le sait pas. C'est le deuxième cas qui fait
/// découvrir une fonction.
class _ActionsRapides extends StatelessWidget {
  const _ActionsRapides();

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.screenH,
        AppSpacing.xl,
        AppSpacing.screenH,
        0,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const KitSectionTitle(title: 'Actions rapides'),
          // Des rangees, une par ligne, et non une grille de cartes : voir
          // [ActionRow].
          ActionRow(
            icon: Icons.play_circle_outline,
            title: 'Voir les cours vidéo',
            tone: StatusTone.success,
            onTap: () => context.go(Routes.eleveCatalog),
          ),
          ActionRow(
            icon: Icons.search_outlined,
            title: 'Trouver un professeur',
            onTap: () => context.push(Routes.eleveTeachers),
          ),
          ActionRow(
            icon: Icons.event_available_outlined,
            title: 'Séances prévues',
            tone: StatusTone.info,
            onTap: () => context.push(Routes.eleveCalendar),
          ),
          ActionRow(
            icon: Icons.fact_check_outlined,
            title: 'Mes notes',
            tone: StatusTone.info,
            onTap: () => context.push(Routes.notes),
          ),
          ActionRow(
            icon: Icons.auto_awesome_outlined,
            title: 'Assistant IA',
            tone: StatusTone.primary,
            onTap: () => context.go(Routes.eleveAssistant),
          ),
          ActionRow(
            icon: Icons.sensors,
            title: 'Cours en direct',
            tone: StatusTone.primary,
            onTap: () => context.push(Routes.live),
          ),
          ActionRow(
            icon: Icons.emoji_events_outlined,
            title: 'Concours et points',
            tone: StatusTone.warning,
            onTap: () => context.push(Routes.contests),
          ),
        ],
      ),
    );
  }
}
