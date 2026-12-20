import 'package:flutter/material.dart';
import 'package:phosphor_icons/phosphor_icons.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../router/app_router.dart';
import '../../providers/session_providers.dart';
import '../../widgets/ajout_rapide.dart';
import '../../widgets/kit.dart';
import '../../widgets/network_banner.dart';

/// Coquille de navigation de l'espace enseignant (§55).
class TeacherShell extends ConsumerWidget {
  const TeacherShell({super.key, required this.location, required this.child});

  final String location;
  final Widget child;

  // Six onglets, donc des libelles courts : « Calendrier » et « Catalogue »
  // se coupaient a soixante points de large. « Agenda » et « Videos » disent
  // la meme chose et tiennent.
  static const _tabs = [
    (
      path: Routes.teacherHome,
      icon: PhosphorIconsRegular.house,
      active: PhosphorIconsFill.house,
      label: 'Accueil',
    ),
    (
      path: Routes.teacherOffers,
      icon: PhosphorIconsRegular.briefcase,
      active: PhosphorIconsFill.briefcase,
      label: 'Offres',
    ),
    /*
     * --- « Direct » a pris la place d'« Agenda » le 28/10 ---------------
     *
     * Les deux montrent des seances, et c'est ce qui rendait le choix
     * difficile. Ils ne montrent pas les memes :
     *
     *   * l'**agenda** liste les cours a domicile deja vendus — un rendez-vous
     *     par eleve, qu'on consulte pour savoir ou aller ;
     *   * le **direct** est la grille des cours en ligne : ses propres seances
     *     a venir, et celles des autres. C'est la que le professeur ouvre sa
     *     salle, et c'est de la qu'il vend des places.
     *
     * Le second se regarde tous les jours, le premier quand on a un
     * rendez-vous. L'agenda rejoint donc le profil, d'ou il reste a un doigt.
     *
     * La page est celle que le site sert deja sous ce nom : `LiveGridPage`,
     * avec sa section « Mes seances » en tete.
     */
    (
      path: Routes.teacherDirect,
      icon: PhosphorIconsRegular.monitorPlay,
      active: PhosphorIconsFill.monitorPlay,
      label: 'Direct',
    ),
    // Le catalogue quitte la barre : six onglets etaient deja la limite, et
    // un professeur y va une fois par mois quand il ouvre ses messages tous
    // les jours. Il reste a un doigt — la tuile « Ventes videos » de
    // l'accueil y mene.
    (
      path: Routes.teacherMessages,
      icon: PhosphorIconsRegular.chatsCircle,
      active: PhosphorIconsFill.chatsCircle,
      label: 'Messages',
    ),
    (
      path: Routes.teacherAssistant,
      icon: PhosphorIconsRegular.sparkle,
      active: PhosphorIconsFill.sparkle,
      label: 'Assistant',
    ),
    (
      path: Routes.teacherProfile,
      icon: PhosphorIconsRegular.user,
      active: PhosphorIconsFill.user,
      label: 'Profil',
    ),
  ];

  int get _currentIndex {
    final index = _tabs.indexWhere((t) => t.path == location);
    return index < 0 ? 0 : index;
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      body: Column(
        children: [
          const NetworkBanner(),
          Expanded(child: child),
        ],
      ),
      /*
       * Le bouton (+), demande du 07/12.
       *
       * Pose dans la coquille et non dans le tableau, parce que c’est la
       * coquille qui porte le `Scaffold` — un `FloatingActionButton` a
       * besoin de lui pour se placer au-dessus de la barre d’onglets.
       *
       * **Sur l’accueil seulement**, et c’est la demande : « sur l’ecran
       * principal du dashboard ». Sur les six onglets, il recouvrirait
       * le bouton d’envoi des messages et celui de l’assistant.
       */
      floatingActionButton: location == Routes.teacherHome
          ? AjoutRapide(role: ref.watch(currentSessionProvider)?.role)
          : null,
      bottomNavigationBar: KitBottomNav(
        currentIndex: _currentIndex,
        onTap: (index) => context.go(_tabs[index].path),
        items: [
          for (final tab in _tabs)
            (icon: tab.icon, active: tab.active, label: tab.label),
        ],
      ),
    );
  }
}
