import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// « Direct » a pris la place d'« Agenda » dans la barre du professeur.
///
/// --- Ce que cette épreuve garde, et ce n'est pas le choix des onglets ----
///
/// Un onglet qui change est une décision de produit, et une décision se
/// change. Ce qui ne doit pas changer, c'est qu'**aucune des deux pages ne
/// devienne introuvable**.
///
/// C'est le défaut le plus silencieux de ce dépôt, et il a déjà frappé deux
/// fois côté mobile : `Routes.eleveCatalog` a existé pendant des semaines
/// sans route derrière, et deux accueils ont poussé `/catalogue/<id>` qui
/// n'existait pas. Dans les deux cas, toucher ne faisait **rien** — ni
/// erreur, ni message, ni page blanche.
///
/// Retirer un onglet est exactement la même opération, avec le même risque :
/// la route survit, l'écran existe, et plus personne n'y arrive.
void main() {
  final routeur = File(
    'lib/presentation/router/app_router.dart',
  ).readAsStringSync();
  final coquille = File(
    'lib/presentation/screens/teacher/teacher_shell.dart',
  ).readAsStringSync();
  final profil = File(
    'lib/presentation/screens/dashboards/teacher_profile_page.dart',
  ).readAsStringSync();

  /// Les routes listées par la barre du bas du professeur.
  Set<String> ongletsDuProfesseur() {
    final liste = RegExp(
      r'static const _tabs = \[(.*?)\n  \];',
      dotAll: true,
    ).firstMatch(coquille);
    expect(liste, isNotNull, reason: 'la liste d’onglets est illisible');

    return {
      for (final m in RegExp(
        r'path: Routes\.(\w+),',
      ).allMatches(liste!.group(1)!))
        m.group(1)!,
    };
  }

  test('la barre du professeur porte Direct et non Agenda', () {
    final onglets = ongletsDuProfesseur();

    // Le garde-fou sur le garde-fou : si la forme de la liste change, la
    // lecture rend un ensemble vide et tout ce qui suit passe en ne
    // vérifiant rien.
    expect(
      onglets.length,
      greaterThan(4),
      reason: 'la liste d’onglets n’a pas été lue',
    );

    expect(onglets, contains('teacherDirect'));
    expect(
      onglets,
      isNot(contains('teacherCalendar')),
      reason: 'l’agenda est revenu dans la barre, qui en compte déjà six',
    );
  });

  test('L’AGENDA RESTE ATTEIGNABLE, DEPUIS LE PROFIL', () {
    /*
     * L'épreuve qui compte. Un onglet retiré sans porte de remplacement
     * laisse une route vivante que personne ne trouve — et rien ne le
     * signale, puisque la route répond toujours.
     */
    expect(
      profil,
      contains('Routes.teacherCalendar'),
      reason: 'l’agenda n’a plus ni onglet ni bouton : il est introuvable',
    );
  });

  test('les deux routes existent, et mènent chacune à son écran', () {
    /// L'écran construit par une route, par son chemin.
    String? ecranDe(String route) {
      final m = RegExp(
        'path: $route,\\s*builder: \\(_, _\\) => (?:const )?(\\w+)\\(',
        dotAll: true,
      ).firstMatch(routeur);
      return m?.group(1);
    }

    expect(
      ecranDe(r'Routes\.teacherDirect'),
      'LiveGridPage',
      reason: 'l’onglet Direct doit servir la même grille que le site',
    );
    expect(
      routeur,
      contains('path: Routes.teacherCalendar'),
      reason: 'la route de l’agenda a disparu avec son onglet',
    );
  });

  test('L’AGENDA SORTI DE LA COQUILLE A SA PROPRE BARRE DE TITRE', () {
    /*
     * `CalendarPage` n'a **pas** de `Scaffold` à elle : la coquille du
     * parent l'affiche comme onglet, et un `Scaffold` intérieur y
     * empilerait deux barres de titre.
     *
     * Hors de la coquille du professeur, elle n'en a donc plus aucune — ni
     * titre, ni flèche de retour. On y entre depuis le profil et on ne peut
     * plus en sortir autrement qu'avec le bouton du téléphone. C'est la
     * route qui l'habille, et cette épreuve le vérifie.
     */
    final bloc = RegExp(
      r'path: Routes\.teacherCalendar,(.*?)\n      \),',
      dotAll: true,
    ).firstMatch(routeur);
    expect(bloc, isNotNull, reason: 'la route de l’agenda est illisible');

    expect(bloc!.group(1), contains('Scaffold'));
    expect(bloc.group(1), contains('AppBar'));
    expect(bloc.group(1), contains('CalendarPage'));
  });

  test('et `CalendarPage` n’a toujours pas de `Scaffold` à elle', () {
    /*
     * L'autre moitié du garde. Si quelqu'un « range » en déplaçant le
     * `Scaffold` dans la page, l'onglet Agenda de la **famille** se
     * retrouve avec deux barres de titre empilées — et ce défaut-là ne se
     * voit pas depuis l'espace professeur.
     */
    final page = File(
      'lib/presentation/screens/dashboards/calendar_page.dart',
    ).readAsStringSync();

    expect(
      page,
      isNot(contains('return Scaffold(')),
      reason:
          'la coquille de la famille affiche cette page comme onglet : '
          'un Scaffold ici empile deux barres de titre',
    );
  });
}
