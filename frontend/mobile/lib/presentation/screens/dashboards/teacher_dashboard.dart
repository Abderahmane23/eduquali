import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/utils/formatters.dart';
import '../../../data/repositories/contracts_repository.dart';
import '../../../domain/entities/job_models.dart';
import '../../../data/repositories/stats_repository.dart';
import '../../providers/feature_providers.dart';
import '../../providers/session_providers.dart';
import '../../router/app_router.dart';
import '../quiz/quiz_miens_page.dart' show mesQuizProvider;
import '../../../data/repositories/video_courses_repository.dart';
import '../../theme/app_theme.dart';
import '../teacher/invitations_section.dart';
import '../../widgets/common.dart';
import '../../widgets/hero.dart';
import '../../widgets/kit.dart';
import '../../widgets/mini_chart.dart';
import '../live/live_now_section.dart';
import '../live/start_live_button.dart';

/// L'accueil du professeur, d'après les maquettes du 23/09.
///
/// L'en-tête dit qui il est et ce que vaut son mois ; dessous, ce qu'il peut
/// faire, ce qu'il a reçu, et la forme de sa semaine. Rien d'autre : les
/// détails vivent au bout d'un lien, pas sur la page d'accueil.
///
/// Aucun chiffre n'est décoratif. Là où la maquette montrait une note moyenne
/// — que l'application ne mesure pas — on affiche les vues du profil, qui
/// existent vraiment.
class TeacherDashboard extends ConsumerWidget {
  const TeacherDashboard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profile = ref.watch(currentTeacherProfileProvider).valueOrNull;
    // L'audience reste lue : elle sert plus bas dans la page. Ce qui change
    // est le BANDEAU, qui portait trois chiffres d'audience sur quatre.
    final stats = ref.watch(teacherMetricsProvider).valueOrNull;

    // Les chiffres de ses cours : ce qu'il a publie, ce qui s'est vendu, ce
    // qui lui revient. C'est ce qu'un professeur ouvre son application pour
    // savoir — son audience, il la consulte une fois par mois.
    final mesCours =
        ref.watch(teacherVideoCoursesProvider).valueOrNull ??
        const <VideoCourseItem>[];
    final ventes = mesCours.fold<int>(0, (total, c) => total + c.purchaseCount);
    /*
     * Le total des **trois** origines, calculé par le serveur.
     *
     * Il lisait la table locale des achats de cours vidéo : une origine sur
     * trois, et seulement ce que cet appareil avait enregistré. Le bandeau
     * annonçait donc « GNF gagnés » avec un chiffre **plus bas que la
     * réalité**.
     *
     * Le sens de l'erreur compte : un chiffre trop bas sur ce qu'on doit à
     * quelqu'un n'est pas une imprécision, c'est une raison de ne plus faire
     * confiance au produit — et il n'a aucun moyen de vérifier.
     */
    final revenus = ref.watch(revenusDuProfesseurProvider).valueOrNull;
    final gains = revenus?.total ?? 0;
    final payments = ref.watch(teacherPaymentsProvider).valueOrNull ?? const [];
    final week = ref.watch(teacherWeeklyIncomeProvider).valueOrNull;

    // Les offres d'abord : c'est ce qu'un professeur vient chercher. S'il
    // n'y en a aucune, on montre les établissements — une liste vide ne dit
    // rien, une liste d'écoles dit au moins vers qui se tourner.
    final offres = (ref.watch(opportunitiesProvider).valueOrNull ?? const [])
        .take(5)
        .toList();
    final ecoles = offres.isNotEmpty
        ? const <InstitutionSummary>[]
        : (ref.watch(institutionProfilesProvider(null)).valueOrNull ??
                  const <InstitutionSummary>[])
              .take(5)
              .toList();

    return RefreshIndicator(
      onRefresh: () async {
        refreshContracts(ref);
        refreshMetrics(ref);
      },
      child: ListView(
        padding: EdgeInsets.zero,
        children: [
          GradientHero(
            eyebrow: 'Bonjour',
            title: profile?.firstName ?? 'Professeur',
            /*
             * Les chiffres de ses COURS, et non ceux de son profil.
             *
             * Le bandeau annonçait « Cours donnés », « Élèves actifs »,
             * « Vues du profil » et « GNF reçus ». Trois des quatre
             * mesuraient son audience : combien de gens l'ont regardé. Ce
             * n'est pas ce qu'on ouvre son application pour savoir — c'est
             * ce qu'on consulte une fois par mois, et c'est une vanité les
             * autres jours.
             *
             * Ce qu'un professeur veut voir en ouvrant : ce qu'il a publié,
             * ce qui s'est vendu, et ce qui lui revient. Trois chiffres qui
             * portent une suite — publier un cours de plus, en vendre un de
             * plus.
             */
            bottom: HeroStatStrip(
              items: [
                (value: '${mesCours.length}', label: 'Cours publiés'),
                (value: '$ventes', label: 'Ventes'),
                (value: Fmt.compactMoney(gains), label: 'GNF gagnés'),
              ],
            ),
          ),

          // Le geste principal du professeur, avant tout le reste : la
          // carte ouvre la classe du jour — qui a paye, qui est entre, qui
          // reste a prevenir. Au-dessus des bandes, parce qu'un cours se
          // commence a l'heure et non apres avoir fait defiler la page.
          const StartLiveButton(),

          /*
           * --- Ses cours et ses quiz, en haut (30/10) -----------------
           *
           * « Le tableau de bord des professeurs doit montrer les cours
           * reels ; une section pour ca et une autre pour les quiz, en
           * haut. Le contenu doit venir a l'utilisateur en premier. »
           *
           * Le professeur voyait d'abord des **chiffres** : ses vues, ses
           * gains, ses invitations. Ce qu'il a fabrique — ses cours, ses
           * quiz — n'apparaissait nulle part sur cet ecran ; il fallait
           * passer par une action rapide pour le retrouver.
           *
           * Les deux sections ne rendent rien tant que la reponse n'est pas
           * la, et rien non plus quand il n'a encore rien publie : voir
           * `SectionChargee`.
           */
          const _MesCoursVideo(),
          const _MesQuiz(),

          // Ce qu'on voit de lui, demande le 25/10. Pose **sous** le
          // bandeau et le bouton de direct, pas dedans : voir le commentaire
          // de la classe, qui explique l'arbitrage.
          const _CeQuOnVoitDeVous(),

          // Ce qu'il a gagne, par origine. Le web a cet ecran depuis le
          // debut (`/revenus`) ; le telephone n'avait qu'un total, et il
          // etait faux.
          const _CeQueVousAvezGagne(),

          /*
           * Les invitations d'ecoles, AVANT tout le reste.
           *
           * Une invitation attend une reponse, et elle attend celle d'une
           * seule personne. Tout ce qui suit sur cette page est de
           * l'information — des chiffres, un agenda, des actions qu'on fera
           * quand on voudra.
           *
           * La section disparait quand il n'y a rien : un professeur recoit
           * une invitation deux fois par an au plus, et un bloc « aucune
           * invitation » affiche toute l'annee pousserait vers le bas ce
           * qu'il vient vraiment faire.
           */
          const InvitationsSection(),

          const LiveNowSection(),
          const Gap(AppSpacing.md),

          // Trois bandes pleine largeur qui alternent : une page longue
          // s'ordonne par ses fonds, pas par des lignes de separation. Une
          // idee par bande — deux, et l'alternance ne dit plus rien.
          /*
           * --- Des rangees, et non des cartes (30/10) -------------------
           *
           * C'etaient quatre `ActionCard` dans une grille a deux colonnes,
           * plus une pleine largeur : trois formes pour une seule liste.
           *
           * Ce que cela coutait : a deux colonnes, un libelle de plus de
           * seize caracteres passe a la ligne ou se rogne, donc les titres
           * etaient ecrits court — « Cours a domicile » — et le sous-titre
           * devait rattraper ce que le titre ne disait plus. Deux lignes
           * pour nommer une action.
           *
           * Le site les met en rangees pleine largeur, une par ligne, et
           * ecrit la note en toutes lettres : « des rangees et non des
           * cartes : six actions en cartes font six objets a comparer, alors
           * qu'il s'agit d'une liste ».
           *
           * [ActionRow] est l'equivalent exact de son `RowItem` —
           * meme lisere, meme rayon, meme fond, icone a gauche et
           * titre a droite, 8 points entre deux rangees.
           *
           * Les libelles sont ceux du site la ou l'action existe des
           * deux cotes. « Cours a domicile » redevient « Donner des
           * cours a domicile » : le titre dit le geste, et non plus
           * seulement son objet.
           *
           * Mesure, et non intuition : « Proposer des cours a
           * domicile » avait d'abord ete ecrit, et passait a deux
           * lignes a 360 points. Une rangee pleine largeur tient
           * environ 27 caracteres de titre, pas davantage — voir
           * `test/rangee_sur_une_ligne_test.dart`.
           *
           * --- Plus aucun sous-titre ici (15/11) ------------------
           *
           * Deux etaient deja partis parce qu'ils redisaient leur
           * titre. Les trois derniers — « Il se vend sans toi », « Tu
           * fixes ton tarif », « Les ecoles qui recrutent » —
           * portaient bien un fait de plus, mais c'etait un argument :
           * ils vendaient la fonctionnalite a quelqu'un qui avait
           * deja ouvert son tableau de bord pour la trouver.
           *
           * Retires sur demande du proprietaire, le meme jour que ceux
           * du site. Ce qui reste porte une donnee, jamais une
           * description.
           */
          Band(
            title: 'Développer ',
            accented: 'mon activité',
            children: [
              ActionRow(
                icon: Icons.videocam_outlined,
                tone: StatusTone.success,
                title: 'Déposer un cours vidéo',
                onTap: () => context.push(Routes.courseNew),
              ),
              // « Mes cours », juste apres le depot.
              //
              // `/cours/mes-cours` n'existait pas du tout dans l'APK : le depot
              // se fait en un seul passage, et un cours depose ne se revoyait
              // jamais. C'est aussi le seul ecran qui montre l'etat des videos
              // chez l'hebergeur, et c'est cet etat qui autorise la mise en
              // vente.
              ActionRow(
                icon: Icons.video_library_outlined,
                tone: StatusTone.info,
                title: 'Mes cours',
                onTap: () => context.push(Routes.coursMiens),
              ),
              ActionRow(
                icon: Icons.pin_drop_outlined,
                tone: StatusTone.warning,
                title: 'Donner des cours à domicile',
                onTap: () => context.push('/teacher/tutoring'),
              ),
              ActionRow(
                icon: Icons.quiz_outlined,
                title: 'Créer un quiz',
                onTap: () => context.push(Routes.quizTypes),
              ),
              ActionRow(
                icon: Icons.folder_open_outlined,
                tone: StatusTone.info,
                title: 'Mes quiz',
                onTap: () => context.push(Routes.quizMiens),
              ),
              ActionRow(
                icon: Icons.work_outline,
                tone: StatusTone.neutral,
                title: 'Chercher un poste',
                onTap: () => context.go(Routes.teacherOffers),
              ),
            ],
          ),

          Band(
            tone: BandTone.soft,
            title: 'Paiements',
            children: [
              const Gap(AppSpacing.xl),
              KitCard(
                padding: EdgeInsets.zero,
                child: Column(
                  children: [
                    Padding(
                      padding: const EdgeInsets.all(AppSpacing.lg),
                      child: IntrinsicHeight(
                        child: Row(
                          children: [
                            Expanded(
                              child: _Somme(
                                label: 'Reçus ce mois',
                                amount: stats?.monthlyIncome ?? 0,
                                tone: StatusTone.success,
                              ),
                            ),
                            const VerticalDivider(
                              width: AppSpacing.lg,
                              thickness: 1,
                              color: AppColors.border,
                            ),
                            Expanded(
                              child: _Somme(
                                label: 'À venir',
                                amount: stats?.pendingIncome ?? 0,
                                tone: StatusTone.warning,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    if (payments.isEmpty)
                      const Padding(
                        padding: EdgeInsets.fromLTRB(
                          AppSpacing.lg,
                          0,
                          AppSpacing.lg,
                          AppSpacing.lg,
                        ),
                        child: Text(
                          'Aucune échéance. Elles apparaîtront dès qu’un '
                          'contrat démarre.',
                          style: TextStyle(
                            fontSize: 15,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      )
                    else ...[
                      for (final payment in payments.take(4))
                        _LignePaiement(payment: payment),
                      const Divider(height: 1, color: AppColors.border),
                      TextButton(
                        onPressed: () => context.push(Routes.payments),
                        style: TextButton.styleFrom(
                          minimumSize: const Size.fromHeight(
                            AppSpacing.touchTarget + 4,
                          ),
                        ),
                        child: const Text('Voir tous les paiements'),
                      ),
                    ],
                  ],
                ),
              ),

              // --- Ce qui bouge d'un mois sur l'autre --------------------,
            ],
          ),

          Band(
            children: [
              if (stats != null) ...[
                const Gap(AppSpacing.xl),
                KitGrid(
                  children: [
                    MetricCard(
                      compact: true,
                      icon: Icons.groups_outlined,
                      value: '${stats.activeStudents}',
                      label: 'Élèves actifs',
                    ),
                    MetricCard(
                      compact: true,
                      icon: Icons.play_circle_outline,
                      value: '${stats.videoSalesThisMonth}',
                      label: 'Ventes vidéos',
                      tone: StatusTone.success,
                      delta: TeacherStats.delta(
                        stats.videoSalesThisMonth,
                        stats.videoSalesLastMonth,
                      ),
                      onTap: () => context.go(Routes.teacherCatalog),
                    ),
                    MetricCard(
                      compact: true,
                      icon: Icons.visibility_outlined,
                      value: '${stats.profileViews}',
                      label: 'Vues du profil',
                      tone: StatusTone.info,
                    ),
                    MetricCard(
                      compact: true,
                      icon: Icons.event_available_outlined,
                      value: '${stats.lessonsThisMonth}',
                      label: 'Cours ce mois',
                      tone: StatusTone.warning,
                      delta: TeacherStats.delta(
                        stats.lessonsThisMonth,
                        stats.lessonsLastMonth,
                      ),
                      onTap: () => context.go(Routes.teacherCalendar),
                    ),
                  ],
                ),
              ],

              if (week != null && week.isNotEmpty)
                WeeklyIncomeChart(
                  title: 'Revenus – 7 derniers jours',
                  firstLabel: 'Domicile',
                  secondLabel: 'Vidéos',
                  days: [
                    for (final day in week)
                      (
                        label: Fmt.weekdayShort(day.day),
                        first: day.tutoring,
                        second: day.videos,
                      ),
                  ],
                ),
            ],
          ),

          /*
           * Les offres d'emploi, en bas.
           *
           * Elles ouvraient la page, juste sous son nom. Un professeur qui
           * ouvre son application le matin vient voir sa classe du jour —
           * pas chercher un autre employeur. Les mettre en tête disait, à
           * chaque ouverture, que ce qui compte est ailleurs.
           *
           * Elles restent, parce qu'elles servent : simplement après ce
           * qu'il est venu faire.
           */
          if (offres.isNotEmpty)
            KitCarousel(
              title: 'Offres pour vous',
              actionLabel: 'Voir tout',
              onAction: () => context.go(Routes.teacherOffers),
              children: [
                for (final o in offres)
                  TeacherMiniCard(
                    name: o.title,
                    subtitle: o.institution.name,
                    city: o.city,
                    onTap: () => context.push('/teacher/jobs/${o.id}'),
                  ),
              ],
            )
          else
            KitCarousel(
              title: 'Établissements de Guinée',
              children: [
                for (final e in ecoles)
                  TeacherMiniCard(
                    name: e.name,
                    subtitle: e.type.label,
                    city: e.city,
                    onTap: () => context.push(Routes.institutionFor(e.id)),
                  ),
              ],
            ),
        ],
      ),
    );
  }
}

/// « Reçus ce mois / 320 000 GNF », dans la carte des paiements.
class _Somme extends StatelessWidget {
  const _Somme({required this.label, required this.amount, required this.tone});

  final String label;
  final int amount;
  final StatusTone tone;

  @override
  Widget build(BuildContext context) {
    final (surface: _, :ink) = tonePair(tone);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(fontSize: 14, color: AppColors.textSecondary),
        ),
        const SizedBox(height: AppSpacing.xs),
        FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.centerLeft,
          child: Text(
            Fmt.money(amount),
            maxLines: 1,
            style: TextStyle(
              fontSize: 19,
              fontWeight: FontWeight.w800,
              color: ink,
            ),
          ),
        ),
      ],
    );
  }
}

/// Une échéance, dans la carte des paiements.
class _LignePaiement extends StatelessWidget {
  const _LignePaiement({required this.payment});

  final ContractPaymentItem payment;

  @override
  Widget build(BuildContext context) {
    final regle = payment.status == ContractPaymentStatus.paid;
    return Column(
      children: [
        const Divider(height: 1, color: AppColors.border),
        Padding(
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.lg,
            vertical: AppSpacing.md,
          ),
          child: Row(
            children: [
              IconTile(
                icon: regle
                    ? Icons.check_circle_outline
                    : Icons.schedule_outlined,
                tone: regle ? StatusTone.success : StatusTone.warning,
                size: 40,
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      payment.contractLabel,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    Text(
                      Fmt.date(payment.dueOn),
                      style: const TextStyle(
                        fontSize: 14,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              MoneyText(
                Fmt.money(payment.amount),
                tone: regle ? StatusTone.success : StatusTone.warning,
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// Ce qu'on voit d'un professeur : sa fiche, et ses cours.
///
/// --- Pourquoi cette section revient, et pourquoi pas dans l'en-tete -----
///
/// Le bandeau de cet ecran portait « Vues du profil » et l'a perdu, avec une
/// raison ecrite juste au-dessus : « trois des quatre mesuraient son
/// audience […] c'est une vanite les autres jours ». Le raisonnement tient
/// toujours — ce qu'on ouvre son application pour savoir, c'est ce qui s'est
/// vendu.
///
/// Le proprietaire du produit a tranche autrement le 25/10 : un professeur
/// **doit** voir combien on le consulte. La demande se defend : une fiche
/// consultee est ce qui precede une reservation, et un professeur qui ne
/// vend rien a besoin de savoir si c'est faute d'etre vu ou faute de
/// convaincre. Ce sont deux problemes differents, et deux remedes.
///
/// Les deux decisions se concilient par la **place** : l'en-tete garde ses
/// trois chiffres qui portent une suite — publier, vendre, encaisser — et
/// l'audience vit dans sa propre section, plus bas. Cinq chiffres dans le
/// bandeau ne tiendraient pas de toute facon : soixante-trois points par
/// colonne sur un ecran de 360, et « Vues de vos cours » y serait tronque.
///
/// --- Et pas de zeros par defaut -----------------------------------------
///
/// Un professeur est paye a la vue. Afficher zero parce que la lecture a
/// echoue lui dirait que personne ne regarde ses cours — le pire message
/// possible, et faux. Trois etats, trois phrases.
/// Ses cours video, tels qu'ils sont en ligne.
///
/// Demandee le 30/10 : « le tableau de bord doit montrer les cours reels ».
/// Le professeur voyait ses vues et ses gains, mais pas ce qui les produit.
class _MesCoursVideo extends ConsumerWidget {
  const _MesCoursVideo();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.screenH,
        AppSpacing.section,
        AppSpacing.screenH,
        0,
      ),
      child: SectionChargee(
        valeur: ref.watch(teacherVideoCoursesProvider),
        // Pas d'etat vide : le professeur qui n'a rien depose a deja
        // « Deposer un cours video » dans ses actions rapides, et un
        // deuxieme appel au meme geste n'ajoute rien.
        enfant: (cours) => Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            KitSectionTitle(
              title: 'Mes cours vid\u00e9o',
              actionLabel: 'Ajouter',
              onAction: () => context.push(Routes.courseNew),
            ),
            for (final item in cours.take(4))
              ListItemCard(
                leading: const IconTile(
                  icon: Icons.play_circle_outline,
                  tone: StatusTone.success,
                ),
                title: item.title,
                subtitle: item.subjectName,
                onTap: () => context.push(Routes.courseDetail(item.id)),
              ),
          ],
        ),
      ),
    );
  }
}

/// Ses quiz, publies ou en brouillon.
class _MesQuiz extends ConsumerWidget {
  const _MesQuiz();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.screenH,
        AppSpacing.section,
        AppSpacing.screenH,
        0,
      ),
      child: SectionChargee(
        valeur: ref.watch(mesQuizProvider),
        enfant: (quiz) => Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            KitSectionTitle(
              title: 'Mes quiz',
              actionLabel: quiz.length > 3 ? 'Tous' : null,
              onAction: quiz.length > 3
                  ? () => context.push(Routes.quizMiens)
                  : null,
            ),
            for (final item in quiz.take(3))
              ListItemCard(
                leading: const IconTile(icon: Icons.quiz_outlined),
                title: item.titre,
                subtitle: item.estBrouillon
                    ? 'Brouillon · ${item.etapes} question(s)'
                    : '${item.etapes} question(s)',
                onTap: () => context.push(Routes.quizMiens),
              ),
          ],
        ),
      ),
    );
  }
}

class _CeQuOnVoitDeVous extends ConsumerWidget {
  const _CeQuOnVoitDeVous();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final chiffres = ref.watch(chiffresDuProfesseurProvider);
    final lus = chiffres.valueOrNull;

    // Rien du tout pendant le chargement : cet ecran porte deja un squelette
    // plus haut, et un second ferait clignoter la page a chaque ouverture.
    if (lus == null && !chiffres.hasError) return const SizedBox.shrink();

    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.lg,
        AppSpacing.lg,
        AppSpacing.lg,
        0,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const KitSectionTitle(title: 'Ce qu’on voit de vous'),
          if (lus != null)
            KitGrid(
              children: [
                MetricCard(
                  icon: Icons.visibility_outlined,
                  value: Fmt.compte(lus.vuesDuProfil),
                  label: 'Vues de votre fiche',
                ),
                MetricCard(
                  icon: Icons.play_circle_outline,
                  value: Fmt.compte(lus.vuesDesCours),
                  label: 'Vues de vos cours',
                  tone: StatusTone.success,
                  onTap: () => context.push(Routes.teacherCatalog),
                ),
              ],
            )
          else
            KitEmpty(
              icon: Icons.cloud_off_outlined,
              message:
                  'Vos chiffres n’ont pas pu être lus. Ils ne sont pas à '
                  'zéro — ils sont indisponibles.',
              actionLabel: 'Réessayer',
              onAction: () => ref.invalidate(chiffresDuProfesseurProvider),
            ),
        ],
      ),
    );
  }
}

/// Ce qu'un professeur a gagné, par origine.
///
/// --- Pourquoi par origine, et non un total ------------------------------
///
/// Le bandeau de l'en-tête porte le total. Celui-ci le découpe, et c'est tout
/// son intérêt : « 1 200 000 » sans dire d'où il vient ne permet pas de
/// décider quoi faire de plus. Un professeur qui voit que ses directs
/// rapportent trois fois ses vidéos en programme un quatrième ; celui qui ne
/// voit qu'un total ne change rien.
///
/// --- Pourquoi le serveur calcule ----------------------------------------
///
/// Les trois origines sont les directs, les cours vidéo et les contrats avec
/// un établissement. `revenus_enseignant` (migration 0031) les additionne en
/// une requête, sous la clé de service, parce que les tables de contrats et
/// de places n'ont aucune politique de lecture pour un professeur.
///
/// Le téléphone en voyait **une sur trois**, et seulement ce que cet appareil
/// avait enregistré. Le total annoncé était donc plus bas que la réalité.
///
/// --- Et surtout : jamais zéro par défaut --------------------------------
///
/// Un échec de lecture ne doit pas afficher « 0 GNF gagnés ». C'est le pire
/// message possible — il dit à quelqu'un qu'il n'a rien gagné — et il est
/// faux. Trois états, trois phrases.
class _CeQueVousAvezGagne extends ConsumerWidget {
  const _CeQueVousAvezGagne();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final etat = ref.watch(revenusDuProfesseurProvider);
    final lus = etat.valueOrNull;

    // Rien pendant le chargement : cet écran porte déjà un squelette plus
    // haut, et un second ferait clignoter la page à chaque ouverture.
    if (lus == null && !etat.hasError) return const SizedBox.shrink();

    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.lg,
        AppSpacing.lg,
        AppSpacing.lg,
        0,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          KitSectionTitle(
            title: 'Ce que vous avez gagné',
            // Ce qu'il peut demander maintenant, dans le titre : c'est la
            // seule ligne qui mène à un geste.
            actionLabel: lus == null || lus.disponible <= 0
                ? null
                : '${Fmt.compactMoney(lus.disponible)} à retirer',
            onAction: lus == null || lus.disponible <= 0
                ? null
                : () => context.push(Routes.payments),
          ),
          if (lus != null)
            KitGrid(
              children: [
                MetricCard(
                  icon: Icons.sensors,
                  value: Fmt.compactMoney(lus.direct),
                  label: 'Cours en direct',
                  tone: StatusTone.primary,
                ),
                MetricCard(
                  icon: Icons.play_circle_outline,
                  value: Fmt.compactMoney(lus.videos),
                  label: 'Cours vidéo',
                  tone: StatusTone.success,
                ),
                MetricCard(
                  icon: Icons.apartment_outlined,
                  value: Fmt.compactMoney(lus.contrats),
                  label: 'Contrats en établissement',
                  tone: StatusTone.info,
                ),
                /*
                 * « En cours » et non « retiré ».
                 *
                 * Ce qui est déjà sur son téléphone ne lui apprend rien ; ce
                 * qui est parti et n'est pas arrivé, si. Une demande acceptée
                 * qui traîne est la seule chose de cet écran qui demande
                 * qu'on s'en occupe.
                 */
                if (lus.enCours > 0)
                  MetricCard(
                    icon: Icons.hourglass_top_outlined,
                    value: Fmt.compactMoney(lus.enCours),
                    label: 'Retrait en cours',
                    tone: StatusTone.warning,
                    onTap: () => context.push(Routes.payments),
                  ),
              ],
            )
          else
            KitEmpty(
              icon: Icons.cloud_off_outlined,
              message:
                  'Vos revenus n’ont pas pu être lus. Ils ne sont pas à '
                  'zéro — ils sont indisponibles.',
              actionLabel: 'Réessayer',
              onAction: () => ref.invalidate(revenusDuProfesseurProvider),
            ),
        ],
      ),
    );
  }
}
