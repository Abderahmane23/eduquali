import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../router/app_router.dart';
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
      icon: Icons.home_outlined,
      active: Icons.home,
      label: 'Accueil',
    ),
    (
      path: Routes.teacherOffers,
      icon: Icons.work_outline,
      active: Icons.work,
      label: 'Offres',
    ),
    (
      path: Routes.teacherCalendar,
      icon: Icons.calendar_month_outlined,
      active: Icons.calendar_month,
      label: 'Agenda',
    ),
    // Le catalogue quitte la barre : six onglets etaient deja la limite, et
    // un professeur y va une fois par mois quand il ouvre ses messages tous
    // les jours. Il reste a un doigt — la tuile « Ventes videos » de
    // l'accueil y mene.
    (
      path: Routes.teacherMessages,
      icon: Icons.forum_outlined,
      active: Icons.forum,
      label: 'Messages',
    ),
    (
      path: Routes.teacherAssistant,
      icon: Icons.auto_awesome_outlined,
      active: Icons.auto_awesome,
      label: 'Assistant',
    ),
    (
      path: Routes.teacherProfile,
      icon: Icons.person_outline,
      active: Icons.person,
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

