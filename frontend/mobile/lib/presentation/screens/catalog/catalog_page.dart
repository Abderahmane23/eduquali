import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/constants/app_constants.dart';
import '../../../core/constants/app_enums.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/repositories/video_courses_repository.dart';
import '../quiz/quiz_catalogue_page.dart';
import '../../providers/core_providers.dart';
import '../../providers/feature_providers.dart';
import '../../providers/session_providers.dart';
import '../../router/app_router.dart';
import '../../../domain/usecases/pagination.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/hero.dart';
import '../../widgets/interactions.dart';
import '../../widgets/kit.dart';

/// Le catalogue de cours vidéo, d'après la maquette du 23/09.
///
/// Le même écran des deux côtés : le professeur y voit son atelier et ce
/// qu'il a gagné, la famille y voit ce qu'elle peut acheter. Deux écrans
/// auraient fini par ne plus afficher le même prix.
///
/// La maquette montrait des vignettes, des notes et des durées. Rien de tout
/// cela n'existe encore dans le modèle ; plutôt que d'inventer des étoiles,
/// chaque carte porte ce qu'on sait vraiment : la matière, le nombre de
/// vidéos, le prix, et — côté professeur — le nombre de ventes.
class CatalogPage extends ConsumerStatefulWidget {
  const CatalogPage({super.key});

  @override
  ConsumerState<CatalogPage> createState() => _CatalogPageState();
}

class _CatalogPageState extends ConsumerState<CatalogPage> {
  final _search = TextEditingController();
  String _query = '';
  String? _subject;

  /// La classe choisie. Elle manquait : on ne pouvait filtrer que par
  /// matière, donc une famille de 6ème lisait les cours de Terminale pour
  /// trouver les siens.
  String? _levelId;

  /// La page lue. Remise à 1 quand un filtre change — pas par la règle de
  /// pagination, qui garde la dernière page valide, mais ici : changer de
  /// filtre est une nouvelle recherche, et on en lit le début.
  int _page = 1;

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  /// Remet la lecture au début : un filtre qui change est une nouvelle
  /// recherche.
  void _filtrer(void Function() changement) => setState(() {
    changement();
    _page = 1;
  });

  bool _matches(VideoCourseItem course) {
    if (_subject != null && course.subjectName != _subject) return false;
    if (_levelId != null && !course.levelIds.contains(_levelId)) return false;
    if (_query.isEmpty) return true;
    final q = _query.toLowerCase();
    return course.title.toLowerCase().contains(q) ||
        (course.subjectName ?? '').toLowerCase().contains(q) ||
        course.teacherName.toLowerCase().contains(q);
  }

  @override
  Widget build(BuildContext context) {
    final teacher = ref.watch(currentSessionProvider)?.role == UserRole.teacher;
    // Côté famille, le catalogue arrive classé : la classe et les matières
    // déclarées à l'inscription remontent ce qui correspond. Un tri, pas un
    // filtre — un cours d'une autre classe sert à réviser l'année passée, et
    // une liste qui rétrécit en silence fait croire qu'il n'y a que trois
    // cours. L'atelier du professeur garde son propre ordre.
    final catalog = teacher
        ? ref.watch(teacherVideoCoursesProvider)
        : ref.watch(sortedCatalogProvider);
    final tousLesNiveaux = ref.watch(levelsProvider).valueOrNull ?? const [];

    return RefreshIndicator(
      onRefresh: () async => refreshVideoCourses(ref),
      child: AsyncGate(
        value: catalog,
        placeholder: const SkeletonDashboard(cards: [2, 4]),
        error: (_) => const EmptyState(
          icon: Icons.error_outline,
          title: 'Catalogue indisponible',
          message: 'Réessayez dans un instant.',
        ),
        data: (all) {
          // Les matières présentes, et elles seules : une puce « Chimie »
          // sans un seul cours de chimie ne mène qu'à une page vide.
          // Les classes présentes dans le catalogue, et elles seules : une
          // entrée « Terminale » sans un seul cours de Terminale ne mène
          // qu'à une page vide. Même règle que les matières.
          final idsPresents = <String>{for (final c in all) ...c.levelIds};
          final niveaux = [
            for (final n in tousLesNiveaux)
              if (idsPresents.contains(n.id)) n,
          ];

          final subjects = <String>{
            for (final c in all)
              if (c.subjectName != null) c.subjectName!,
          }.toList()..sort();

          final shown = [
            for (final c in all)
              if (_matches(c)) c,
          ];
          final mine = [
            for (final c in shown)
              if (c.purchased) c,
          ];
          final rest = [
            for (final c in shown)
              if (!c.purchased) c,
          ];

          return ListView(
            padding: EdgeInsets.zero,
            children: [
              GradientHero(
                title: 'Catalogue',
                subtitle: teacher
                    ? 'Vos cours vidéo en vente'
                    : 'Cours vidéo par nos professeurs',
                actions: [
                  if (teacher)
                    HeroPillButton(
                      icon: Icons.add,
                      label: 'Créer',
                      onPressed: () => context.push(Routes.courseNew),
                    ),
                ],
                search: HeroSearchField(
                  hint: 'Rechercher un cours…',
                  controller: _search,
                  onChanged: (value) => setState(() => _query = value),
                ),
              ),

              // Deux déroulantes plutôt qu'une rangée de puces.
              //
              // Les puces ne portaient que la matière, et elles tenaient
              // tant qu'il y en avait cinq. Avec vingt-quatre matières et
              // vingt-deux classes, une rangée qui défile horizontalement
              // cache la moitié de ses choix — on ne cherche pas ce qu'on
              // ne voit pas.
              const Gap(AppSpacing.lg),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg),
                child: Row(
                  children: [
                    Expanded(
                      child: _Deroulante(
                        etiquette: 'Classe',
                        valeur: _levelId,
                        choix: [
                          for (final n in niveaux)
                            (valeur: n.id, libelle: n.name),
                        ],
                        onChange: (v) => _filtrer(() => _levelId = v),
                      ),
                    ),
                    const SizedBox(width: AppSpacing.md),
                    Expanded(
                      child: _Deroulante(
                        etiquette: 'Matière',
                        valeur: _subject,
                        choix: [
                          for (final m in subjects) (valeur: m, libelle: m),
                        ],
                        onChange: (v) => _filtrer(() => _subject = v),
                      ),
                    ),
                  ],
                ),
              ),
              const Gap(AppSpacing.xl),

              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.lg,
                  0,
                  AppSpacing.lg,
                  AppSpacing.xxl,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (teacher) ...[
                      PromoCard(
                        icon: Icons.videocam_outlined,
                        title: 'Créer un cours',
                        subtitle:
                            'Une vidéo se vend une fois et se regarde autant '
                            'de fois qu’on veut',
                        onTap: () => context.push(Routes.courseNew),
                      ),
                      _Earnings(),
                    ],

                    if (!teacher && mine.isNotEmpty) ...[
                      const KitSectionTitle(title: 'Mes cours'),
                      for (final course in mine)
                        _CourseCard(
                          course: course,
                          owned: true,
                          onTap: () => _watch(course),
                        ),
                      const Gap(AppSpacing.lg),
                    ],

                    /*
                     * Les quiz gratuits, AVANT les cours payants (30/10).
                     *
                     * C'est la section demandee, et sa place n'est pas
                     * neutre : ce catalogue vend des cours. Une liste
                     * gratuite placee apres eux ne serait jamais atteinte
                     * par quelqu'un qui n'a pas d'argent — or c'est
                     * exactement la personne a qui elle sert.
                     *
                     * Elle disparait quand il n'y a aucun quiz, plutot que
                     * d'afficher un vide au-dessus de ce qu'on est venu
                     * voir.
                     */
                    const _QuizGratuitsSection(),

                    KitSectionTitle(
                      title: teacher ? 'Mes cours' : 'Cours disponibles',
                    ),
                    if (all.isEmpty)
                      KitEmpty(
                        icon: Icons.play_circle_outline,
                        message: teacher
                            ? 'Aucun cours en vente. Une vidéo atteint un '
                                  'élève de Nzérékoré sans bouger de Conakry.'
                            : 'Aucun cours en vente pour le moment. Les '
                                  'professeurs en publient régulièrement.',
                        actionLabel: teacher ? 'Créer un cours' : null,
                        onAction: teacher
                            ? () => context.push(Routes.courseNew)
                            : null,
                      )
                    else if (rest.isEmpty)
                      KitEmpty(
                        icon: Icons.search_off,
                        message: 'Rien ne correspond à cette recherche.',
                        actionLabel: 'Tout afficher',
                        onAction: () => _filtrer(() {
                          _subject = null;
                          _levelId = null;
                          _query = '';
                          _search.clear();
                        }),
                      )
                    else ...[
                      for (final course in Pagination.tranche(rest, _page))
                        _CourseCard(
                          course: course,
                          owned: false,
                          teacherSide: teacher,
                          onTap: () => teacher ? _manage(course) : _buy(course),
                        ),
                      // La pagination en bas, et seulement quand il y a
                      // plus d'une page : des flèches grises sous dix
                      // résultats se lisent comme une panne.
                      if (Pagination.pages(rest.length) > 1)
                        _Pagination(
                          page: Pagination.pageValide(_page, rest.length),
                          total: rest.length,
                          onPage: (p) => setState(() => _page = p),
                        ),
                    ],
                  ],
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  /// Ouvre le lecteur.
  ///
  /// L'ecran repondait « la lecture arrive bientot » : un cours achete ne se
  /// regardait pas. Elle est branchee depuis le 02/10.
  void _watch(VideoCourseItem course) =>
      context.push(Routes.coursePlayer(course.id));

  Future<void> _manage(VideoCourseItem course) async {
    final enVente = course.status == VideoCourseStatus.published;
    final retirer = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: Text(course.title),
        content: Text(
          '${Fmt.money(course.price)} — il vous revient '
          '${Fmt.money(course.net)}.\n'
          '${course.videoCount} vidéo'
          '${course.videoCount > 1 ? "s" : ""}, '
          '${course.purchaseCount} vente'
          '${course.purchaseCount > 1 ? "s" : ""}.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog),
            child: const Text('Fermer'),
          ),
          // Regarder son propre cours est la seule facon de verifier qu'il se
          // lit comme chez l'eleve.
          TextButton(
            onPressed: () {
              Navigator.pop(dialog);
              _watch(course);
            },
            child: const Text('Voir le cours'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialog, true),
            child: Text(enVente ? 'Retirer de la vente' : 'Remettre en vente'),
          ),
        ],
      ),
    );
    if (retirer != true) return;

    await ref
        .read(videoCoursesRepositoryProvider)
        .setStatus(
          course.id,
          enVente ? VideoCourseStatus.hidden : VideoCourseStatus.published,
        );
    refreshVideoCourses(ref);
  }

  Future<void> _buy(VideoCourseItem course) async {
    /*
     * --- Un cours reserve ne s'achete pas (26/10) -------------------
     *
     * Le serveur le refuserait de toute facon — et c'est lui qui decide.
     * Mais le laisser essayer voudrait dire : ouvrir Djomy, saisir un numero,
     * attendre, et recevoir un refus. On le dit avant.
     *
     * Et on dit **comment** en sortir. Un refus sans porte de sortie fait
     * ecrire au support ; celui-la dit a qui s'adresser.
     */
    if (course.verrouille) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            '« ${course.title} » est réservé aux élèves de '
            '${course.teacherName}. Demandez-lui de vous ajouter à sa classe.',
          ),
        ),
      );
      return;
    }

    final studentId = ref.read(currentSessionProvider)?.studentId;
    if (studentId == null) return;

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: Text(course.title),
        content: Text(
          'Par ${course.teacherName}\n'
          '${course.videoCount} vidéo'
          '${course.videoCount > 1 ? "s" : ""}\n\n'
          '${Fmt.money(course.price)}',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: const Text('Annuler'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialog, true),
            child: const Text('Acheter'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;

    final messenger = ScaffoldMessenger.of(context);
    try {
      await ref
          .read(videoCoursesRepositoryProvider)
          .purchase(courseId: course.id, studentId: studentId);
      refreshVideoCourses(ref);
      messenger.showSnackBar(
        const SnackBar(content: Text('Cours ajouté à vos cours.')),
      );
    } on VideoCourseException catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(error.message)));
    }
  }
}

/// Ce que le professeur a encaissé sur ses ventes.
class _Earnings extends ConsumerWidget {
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    /*
     * Les ventes de **cours vidéo**, et elles seules.
     *
     * Cette carte vit dans l'atelier d'un professeur, sous sa liste de
     * cours : le chiffre qu'elle montre doit répondre à « combien mes cours
     * m'ont rapporté », pas à « combien j'ai gagné en tout ». Les directs et
     * les contrats n'ont rien à y faire.
     *
     * C'est pourquoi elle lit `videos` et non `total` : le total vit sur le
     * tableau de bord, où il a sa place.
     */
    final earnings =
        ref.watch(revenusDuProfesseurProvider).valueOrNull?.videos ?? 0;
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.xl),
      child: KitCard(
        child: Row(
          children: [
            const IconTile(
              icon: Icons.savings_outlined,
              tone: StatusTone.success,
              size: 46,
            ),
            const SizedBox(width: AppSpacing.md),
            const Expanded(
              child: Text(
                'Total encaissé sur les ventes',
                style: TextStyle(fontSize: 15, color: AppColors.textSecondary),
              ),
            ),
            MoneyText(Fmt.money(earnings), tone: StatusTone.success),
          ],
        ),
      ),
    );
  }
}

/// Un cours dans la liste.
class _CourseCard extends StatelessWidget {
  const _CourseCard({
    required this.course,
    required this.owned,
    required this.onTap,
    this.teacherSide = false,
  });

  final VideoCourseItem course;
  final bool owned;
  final bool teacherSide;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final gratuit = course.price == 0;
    final retire = course.status != VideoCourseStatus.published;

    return ListItemCard(
      onTap: onTap,
      /*
       * --- Un cadenas, et pas de flou (26/10, lot 6) ------------------
       *
       * Demande : les cours prives « verrouilles, sous un flou leger ». Le
       * flou est un dispositif de **couverture** — il s'applique a une image
       * dont on devine le sujet sans le voir.
       *
       * Cette liste n'a pas d'image : c'est une rangee de texte. Flouter du
       * texte le rend illisible, et la charte vise 7:1 en plein soleil. On
       * cacherait donc une information en pretendant la montrer, ce qui est
       * l'inverse de l'intention : « on voit qu'il existe davantage si l'on
       * appartient quelque part ».
       *
       * Le cadenas dit la meme chose, et se lit au soleil. Le flou reste
       * pertinent le jour ou cette liste portera des couvertures.
       */
      leading: _VignetteDuCours(
        coursId: course.id,
        verrouille: course.verrouille,
        repli: IconTile(
          icon: course.verrouille ? Icons.lock_outline : Icons.play_arrow_rounded,
          tone: course.verrouille ? StatusTone.neutral : StatusTone.primary,
          size: 52,
        ),
      ),
      title: course.title,
      subtitle: teacherSide ? null : course.teacherName,
      chips: [
        if (course.subjectName != null)
          TagChip(label: course.subjectName!, tone: StatusTone.primary),
        if (owned) const TagChip(label: 'Acheté', tone: StatusTone.success),
        // Le mot choisi : « Reserve » et non « Prive ». « Prive » decrit un
        // reglage du professeur ; « Reserve » dit a celui qui lit que la
        // porte existe et qu'elle n'est pas pour lui aujourd'hui.
        if (course.verrouille)
          const TagChip(label: 'Réservé', tone: StatusTone.neutral),
        if (teacherSide && retire)
          const TagChip(label: 'Retiré de la vente', tone: StatusTone.neutral),
      ],
      meta: [
        MetaText(
          '${course.videoCount} vidéo'
          '${course.videoCount > 1 ? "s" : ""}',
          icon: Icons.play_circle_outline,
        ),
        if (teacherSide)
          MetaText(
            '${course.purchaseCount} vendu'
            '${course.purchaseCount > 1 ? "s" : ""}',
          ),
        if (owned)
          const MetaText('Vous l’avez')
        /*
         * Un prix sur un cours qu'on ne peut pas acheter est une invitation
         * a essayer, puis un refus. On dit **pourquoi** a la place, et c'est
         * la seule phrase de cette carte qui mene a quelque chose : se faire
         * ajouter a la classe du professeur.
         */
        else if (course.verrouille)
          const MetaText(
            'Réservé aux élèves de ce professeur',
            icon: Icons.lock_outline,
          )
        else if (gratuit)
          const MoneyText('Gratuit', tone: StatusTone.success)
        else
          MoneyText(Fmt.money(course.price)),
      ],
    );
  }
}

/// La miniature d'un cours vidéo (19/12, comme sur le site).
///
/// Une image tirée de sa première vidéo prête, servie par
/// `/courses/:id/cover`. Rien ne se charge pour un cours réservé : le cadenas
/// dit déjà tout, et une image qu'on ne peut pas ouvrir coûterait des données
/// pour rien. Sans serveur, ou si l'image manque, l'icône d'avant reste.
class _VignetteDuCours extends StatelessWidget {
  const _VignetteDuCours({
    required this.coursId,
    required this.verrouille,
    required this.repli,
  });

  final String coursId;
  final bool verrouille;
  final Widget repli;

  @override
  Widget build(BuildContext context) {
    if (verrouille || !AppConstants.hasBackend) return repli;
    final base = AppConstants.apiBaseUrl.replaceFirst(RegExp(r'/+$'), '');
    return ClipRRect(
      borderRadius: BorderRadius.circular(8),
      child: SizedBox(
        width: 92,
        height: 52,
        child: ColoredBox(
          color: AppColors.marqueViolette,
          child: Image.network(
            '$base/courses/$coursId/cover',
            fit: BoxFit.cover,
            // Décodée à la taille affichée : une vignette pleine résolution
            // par carte remplirait la mémoire d'un petit téléphone.
            cacheWidth: 184,
            errorBuilder: (_, _, _) => Center(child: repli),
          ),
        ),
      ),
    );
  }
}

/// Une liste déroulante de filtre, avec « Toutes » en tête.
///
/// Déroulante et non rangée de puces : les puces tenaient tant qu'il y avait
/// cinq matières. Avec vingt-quatre matières et vingt-deux classes, une
/// rangée qui défile horizontalement cache la moitié de ses choix — et on ne
/// cherche pas ce qu'on ne voit pas.
class _Deroulante extends StatelessWidget {
  const _Deroulante({
    required this.etiquette,
    required this.valeur,
    required this.choix,
    required this.onChange,
  });

  final String etiquette;
  final String? valeur;
  final List<({String valeur, String libelle})> choix;
  final ValueChanged<String?> onChange;

  @override
  Widget build(BuildContext context) {
    // Une valeur qui n'est plus dans la liste — la classe choisie, puis un
    // filtre de matière qui la fait disparaître — ferait lever le menu.
    final connue = choix.any((c) => c.valeur == valeur);

    return DropdownButtonFormField<String?>(
      initialValue: connue ? valeur : null,
      isExpanded: true,
      decoration: InputDecoration(
        labelText: etiquette,
        isDense: true,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.md,
          vertical: AppSpacing.sm,
        ),
      ),
      items: [
        // « Toutes » plutôt qu'une absence de choix : un champ vide se lit
        // comme une question à laquelle on n'a pas répondu.
        const DropdownMenuItem<String?>(value: null, child: Text('Toutes')),
        for (final c in choix)
          DropdownMenuItem<String?>(
            value: c.valeur,
            child: Text(c.libelle, overflow: TextOverflow.ellipsis),
          ),
      ],
      onChanged: onChange,
    );
  }
}

/// La pagination, en bas de la liste.
///
/// Elle annonce les bornes et non le numéro de page : « page 2 sur 4 » ne
/// dit pas si l'on a déjà vu ce cours, « 11–20 sur 34 » le dit.
class _Pagination extends StatelessWidget {
  const _Pagination({
    required this.page,
    required this.total,
    required this.onPage,
  });

  final int page;
  final int total;
  final ValueChanged<int> onPage;

  @override
  Widget build(BuildContext context) {
    final pages = Pagination.pages(total);

    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.lg),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          IconButton(
            // Désactivé plutôt que masqué : un bouton qui disparaît déplace
            // celui d'à côté, et on appuie sur le mauvais.
            onPressed: page > 1 ? () => onPage(page - 1) : null,
            icon: const Icon(Icons.chevron_left),
            tooltip: 'Page précédente',
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
            child: Text(
              Pagination.reperes(page, total) ?? '',
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ),
          IconButton(
            onPressed: page < pages ? () => onPage(page + 1) : null,
            icon: const Icon(Icons.chevron_right),
            tooltip: 'Page suivante',
          ),
        ],
      ),
    );
  }
}

/// La section « Quiz gratuits » du catalogue (lot 13, 30/10).
///
/// Trois au plus, et un lien vers la liste complete : une section de
/// catalogue annonce, elle n'enumere pas.
class _QuizGratuitsSection extends ConsumerWidget {
  const _QuizGratuitsSection();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final quizzes = ref.watch(quizCatalogueProvider).valueOrNull ?? const [];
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
        const Gap(AppSpacing.lg),
      ],
    );
  }
}
