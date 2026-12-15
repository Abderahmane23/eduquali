import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../domain/entities/teacher_profile.dart';
import '../../providers/session_providers.dart';
import '../../router/app_router.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/hero.dart';
import '../../widgets/kit.dart';
import '../auth/changer_mot_de_passe_page.dart';

/// Le profil du professeur, d'après les maquettes du 23/09.
///
/// L'en-tête montre ce que les autres voient de lui — sa photo, son statut,
/// sa ville — et trois chiffres qui disent où en est sa fiche. Le corps ne
/// garde que ce qui se complète : expériences, diplômes, puis les actions.
///
/// La déconnexion vit dans l'en-tête, pas au fond de la page. Elle y était,
/// et il fallait faire défiler tout le profil pour l'atteindre ; un téléphone
/// se prête, et quitter son compte ne doit pas se mériter.
class TeacherProfilePage extends ConsumerWidget {
  const TeacherProfilePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profile = ref.watch(currentTeacherProfileProvider).valueOrNull;

    return ListView(
      padding: EdgeInsets.zero,
      children: [
        GradientHero(
          title: 'Mon profil',
          actions: [
            HeroIconButton(
              icon: Icons.edit_outlined,
              tooltip: 'Modifier mon profil',
              onPressed: () => context.push(Routes.teacherProfileEdit),
            ),
            HeroIconButton(
              icon: Icons.lock_outline,
              tooltip: 'Changer mon mot de passe',
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute(
                  builder: (_) => const ChangerMotDePassePage(),
                ),
              ),
            ),
            HeroIconButton(
              icon: Icons.logout,
              tooltip: 'Se déconnecter',
              onPressed: () async {
                await ref.read(sessionProvider.notifier).logout();
                if (context.mounted) context.go(Routes.splash);
              },
            ),
          ],
          bottom: profile == null ? null : _Identity(profile: profile),
        ),

        if (profile == null)
          const Padding(
            padding: EdgeInsets.all(AppSpacing.section),
            child: Center(child: CircularProgressIndicator()),
          )
        else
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
                /*
                 * --- Les deux listes sont devenues deux portes (25/10) ---
                 *
                 * « Expériences » et « Diplômes » occupaient le haut de cet
                 * écran avec leur contenu déplié : un professeur qui a six
                 * expériences et trois diplômes faisait défiler neuf lignes
                 * avant d'atteindre quoi que ce soit d'actionnable.
                 *
                 * Retirées à la demande du propriétaire du produit, et la
                 * demande se défend : ce profil n'est pas une fiche qu'on
                 * lit, c'est un écran depuis lequel on agit. Le contenu se
                 * consulte sur sa propre page, où il a la place.
                 *
                 * **Rien ne devient inatteignable**, et c'est la seule chose
                 * qui pouvait mal tourner : les deux actions rapides
                 * ci-dessous mènent aux mêmes pages — `/teacher/experience`
                 * et `/teacher/diplomas` — et elles portent le **compte**,
                 * ce que les anciens titres ne faisaient pas. « Voir mes
                 * 3 diplômes » dit à la fois où ça mène et s'il y a quelque
                 * chose à y voir.
                 *
                 * Le bandeau de l'en-tête garde d'ailleurs les deux
                 * chiffres, comme avant.
                 */

                // --- Actions -----------------------------------------------
                const Gap(AppSpacing.section),
                const KitSectionTitle(title: 'Actions rapides'),

                /*
                 * Les deux portes, en premier.
                 *
                 * Elles remplacent deux sections dépliées, et elles portent
                 * le compte : un professeur qui n'a rien déclaré lit « Aucune
                 * expérience déclarée » sur la carte même, au lieu de
                 * découvrir une page vide après l'avoir ouverte.
                 *
                 * Le ton suit l'état plutôt que la nature du geste : vide,
                 * c'est un avertissement — « c'est la première chose qu'une
                 * école regarde », disait l'ancien état vide, et c'est
                 * toujours vrai.
                 */
                ActionRow(
                  icon: Icons.work_outline,
                  tone: profile.experiences.isEmpty
                      ? StatusTone.warning
                      : StatusTone.neutral,
                  title: profile.experiences.isEmpty
                      ? 'Déclarer une expérience'
                      : 'Voir mes ${profile.experiences.length} expériences',
                  subtitle: profile.experiences.isEmpty
                      ? 'Ce qu’une école regarde'
                      : null,
                  onTap: () => context.push('/teacher/experience'),
                ),
                ActionRow(
                  icon: Icons.school_outlined,
                  tone: profile.diplomas.isEmpty
                      ? StatusTone.warning
                      : StatusTone.neutral,
                  title: profile.diplomas.isEmpty
                      ? 'Déposer un diplôme'
                      : 'Voir mes ${profile.diplomas.length} diplômes',
                  onTap: () => context.push('/teacher/diplomas'),
                ),

                // Les deux gestes qui rapportent le plus de vues, et
                // seulement tant qu'ils restent à faire : « Ajoute une
                // photo » proposé à quelqu'un qui en a déjà une fait douter
                // de tout le reste de l'écran.
                //
                // Ils remplacent « Booster mon compte », qui menait à la même
                // page de modification sans dire ce qu'il fallait y faire.
                if ((profile.photoPath ?? '').isEmpty)
                  ActionRow(
                    icon: Icons.add_a_photo_outlined,
                    tone: StatusTone.warning,
                    title: 'Ajouter une photo de profil',
                    onTap: () => context.push(Routes.teacherProfileEdit),
                  ),
                if (profile.certifications.isEmpty)
                  ActionRow(
                    icon: Icons.workspace_premium_outlined,
                    tone: StatusTone.primary,
                    // « Passer un test de compétence » passait à deux lignes à
                    // 360 points. Le verbe part, le mot du produit
                    // reste : « compétence » est le nom de la
                    // fonction partout ailleurs, et c'est par lui
                    // qu'on reconnaît où mène la rangée.
                    title: 'Test de compétence',
                    onTap: () => context.push(Routes.teacherTests),
                  ),
                ActionRow(
                  icon: Icons.note_add_outlined,
                  tone: StatusTone.info,
                  title: 'Ajouter des documents',
                  onTap: () => context.push('/teacher/diplomas'),
                ),
                // L'éditeur de CV n'existe pas encore : l'entrée est là,
                // et le dit. Un bouton qui n'a l'air de rien faire se
                // retente trois fois avant qu'on renonce ; celui-ci
                // répond.
                ActionRow(
                  icon: Icons.description_outlined,
                  tone: StatusTone.neutral,
                  title: 'Modifier mon CV',
                  subtitle: 'Indisponible',
                  onTap: () => ScaffoldMessenger.of(context)
                    ..clearSnackBars()
                    ..showSnackBar(
                      const SnackBar(
                        content: Text(
                          'Indisponible. Déposez votre CV dans '
                          '« Ajouter des documents ».',
                        ),
                      ),
                    ),
                ),
                /*
                 * L'agenda, depuis le 28/10.
                 *
                 * Il avait un onglet ; « Direct » l'a pris, parce qu'on
                 * regarde ses seances en ligne tous les jours et son agenda
                 * de cours a domicile quand on a un rendez-vous.
                 *
                 * `push` et non `go` : on y entre **depuis** le profil, et on
                 * en revient par la fleche. Avec `go`, la fleche n'existerait
                 * pas et il faudrait retrouver le profil dans la barre.
                 */
                ActionRow(
                  icon: Icons.calendar_month_outlined,
                  tone: StatusTone.info,
                  title: 'Mon agenda',
                  // 22 caractères au lieu de 34 : la rangée passait à deux
                  // lignes. Et « Mes », pas « Vos » : le titre au-dessus dit
                  // « Mon agenda ».
                  subtitle: 'Mes séances à domicile',
                  onTap: () => context.push(Routes.teacherCalendar),
                ),
                ActionRow(
                  icon: Icons.credit_card_outlined,
                  tone: StatusTone.success,
                  title: 'Facturation et paiement',
                  onTap: () => context.push(Routes.paymentMethods),
                ),
                ActionRow(
                  icon: Icons.support_agent_outlined,
                  tone: StatusTone.neutral,
                  title: 'Nous contacter',
                  onTap: () => context.push(Routes.contact),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

/// Qui il est, sur le dégradé : photo, nom, statut, ville, et trois chiffres.
class _Identity extends StatelessWidget {
  const _Identity({required this.profile});

  final TeacherProfile profile;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Row(
        children: [
          ProfileAvatar(
            firstName: profile.firstName,
            lastName: profile.lastName,
            photoPath: profile.photoPath,
            size: 74,
          ),
          const SizedBox(width: AppSpacing.lg),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  profile.fullName,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 22,
                    fontWeight: FontWeight.w800,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(height: AppSpacing.xs + 2),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: AppSpacing.md,
                    vertical: 5,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.onHeroSurface,
                    borderRadius: BorderRadius.circular(AppRadius.pill),
                    border: Border.all(color: AppColors.onHeroBorder),
                  ),
                  child: Text(
                    profile.availability.label,
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: Colors.white,
                    ),
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
                Row(
                  children: [
                    const Icon(
                      Icons.place_outlined,
                      size: 15,
                      color: AppColors.onHeroMuted,
                    ),
                    const SizedBox(width: AppSpacing.xs),
                    Expanded(
                      child: Text(
                        profile.city ?? 'Ville non renseignée',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 14,
                          color: AppColors.onHeroMuted,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
      const SizedBox(height: AppSpacing.lg),
      HeroStatStrip(
        items: [
          (value: '${profile.experiences.length}', label: 'Expériences'),
          (value: '${profile.diplomas.length}', label: 'Diplômes'),
          (value: '${profile.completion.rate} %', label: 'Complété'),
        ],
      ),
    ],
  );
}

/*
 * --- Deux classes privées parties d'ici ----------------------------------
 *
 * `_Row`, le 25/10 : elle dessinait une ligne des listes « Expériences » et
 * « Diplômes », qui sont devenues deux actions rapides. Plus aucun appelant.
 *
 * `_Action`, le 30/10 : elle dessinait exactement la rangée du kit, en plus
 * gros — icône de 46, titre de 17 points, 12 d'écart entre deux rangées.
 * `ActionRow` la remplace aux mesures du site : icône de 36, titre de 15, 8
 * d'écart. Sur les neuf actions de cet écran, cela retire 150 points de
 * défilement.
 *
 * Ce qui se perd : le sous-titre portait la couleur du ton — « C'est la
 * première chose qu'une école regarde » s'écrivait en orange. Il est
 * maintenant gris comme les autres, et c'est la tuile d'icône qui garde la
 * couleur. Une page où trois textes sur neuf sont colorés se lit moins bien
 * qu'une page où la couleur ne sert qu'aux icônes.
 *
 * Retirées plutôt que gardées « au cas où » : une classe privée sans
 * appelant ne se remarque pas, et la prochaine liste de ce genre sera écrite
 * avec le composant partagé du kit — pas avec une copie locale qui a
 * survécu.
 */
