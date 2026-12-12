// Tout écran servi seul par une route doit peindre un fond.
//
// =========================================================================
// Ce que ce test a coûté (30/10)
// =========================================================================
//
// `ChatGroupsPage` ne construisait pas de `Scaffold`. Elle est servie par
// deux routes de premier niveau — `Routes.chatGroups` et
// `Routes.institutionMessages` — donc rien ne se trouvait au-dessus d'elle
// pour poser une surface. Le noir du moteur de rendu passait à travers, et
// la page des groupes s'ouvrait entièrement noire : pas une erreur, pas une
// trace, pas un message. Un écran noir.
//
// C'est la forme même des pannes de ce projet : **l'échec ressemble à un
// état normal**. Un écran noir se prend pour un écran qui charge.
//
// Pourquoi un test et pas une relecture : l'écran noir ne se voit qu'en
// ouvrant la route sur un téléphone, et il y a 82 routes de premier niveau.
// `flutter analyze` ne dit rien — une page sans `Scaffold` est du Dart
// parfaitement valide.
//
// --- Ce que « servi seul » veut dire -------------------------------------
//
// Une route posée dans une coquille (`ShellRoute`) reçoit le `Scaffold` de
// la coquille, et n'a donc rien à prouver. C'est pour cela que le test
// **compte les crochets** au lieu de lire l'indentation : une première
// version jugeait sur les espaces en début de ligne et déclarait fautifs
// `TeacherDashboard` et `InstitutionDashboard`, qui sont des branches de
// coquille. Deux faux positifs rendent un garde-fou inutile aussi sûrement
// qu'un faux négatif : on cesse de le croire.
//
// --- Et ce que « peindre un fond » veut dire -----------------------------
//
// Un écran satisfait la règle s'il construit lui-même un `Scaffold`, **ou**
// s'il délègue à un écran qui en construit un. `SignupFlowScreen` n'en a
// pas : ses deux branches renvoient `OnboardingFlowScreen`, qui en a trois.
// Elle est correcte, et une règle qui la refuserait serait réécrite pour la
// taire.
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

const _echap = r'\';

/// La fin de l'appel ouvert à [debut], parenthèses comptées.
///
/// On ne cherche pas la fermeture à l'expression régulière : les écrans de
/// ce projet contiennent des parenthèses dans leurs chaînes et dans leurs
/// commentaires en français, et une recherche « la prochaine `)` » tombe
/// systématiquement au mauvais endroit.
int _finDeLappel(String s, int debut, String ouvrant, String fermant) {
  var i = s.indexOf(ouvrant, debut);
  var niveau = 0;
  while (i < s.length) {
    if (s.startsWith('//', i)) {
      i = s.indexOf('\n', i);
      if (i < 0) break;
      continue;
    }
    if (s.startsWith('/*', i)) {
      i = s.indexOf('*/', i) + 2;
      continue;
    }
    final c = s[i];
    if (c == "'" || c == '"') {
      final guillemet = c;
      i++;
      while (i < s.length && s[i] != guillemet) {
        if (s[i] == _echap) i++;
        i++;
      }
    } else if (c == ouvrant) {
      niveau++;
    } else if (c == fermant) {
      niveau--;
      if (niveau == 0) return i + 1;
    }
    i++;
  }
  throw StateError('appel non fermé à $debut');
}

/// Les `GoRoute(` qui sont des enfants **directs** de la liste du routeur.
List<int> _routesDePremierNiveau(String s) {
  var i = s.indexOf('[', s.indexOf('routes:', s.indexOf('GoRouter('))) + 1;
  var prof = 0;
  final trouves = <int>[];
  while (i < s.length) {
    if (s.startsWith('//', i)) {
      i = s.indexOf('\n', i);
      if (i < 0) break;
      continue;
    }
    if (s.startsWith('/*', i)) {
      i = s.indexOf('*/', i) + 2;
      continue;
    }
    final c = s[i];
    if (c == "'" || c == '"') {
      final guillemet = c;
      i++;
      while (i < s.length && s[i] != guillemet) {
        if (s[i] == _echap) i++;
        i++;
      }
      // Passer **par-dessus** le guillemet fermant. Sans ce pas, il est relu
      // comme un guillemet ouvrant au tour suivant, et tout ce qui vient
      // après est lu en décalage : la première version du test trouvait 5
      // routes sur 82, et passait.
      i++;
      continue;
    }
    if (c == '[') {
      prof++;
    } else if (c == ']') {
      if (prof == 0) break;
      prof--;
    } else if (s.startsWith('GoRoute(', i) && prof == 0) {
      trouves.add(i);
    }
    i++;
  }
  return trouves;
}

/// Le corps de la méthode `build` de [classe], ou `null` si elle n'en a pas.
String? _corpsDuBuild(String source, String classe) {
  final debutClasse = RegExp('class $classe\\b').firstMatch(source);
  if (debutClasse == null) return null;
  // La classe d'état d'un `StatefulWidget` porte le `build`, pas la classe
  // publique : on lit donc toute la suite du fichier depuis la déclaration.
  final suite = source.substring(debutClasse.start);
  final build = RegExp(r'Widget build\(').firstMatch(suite);
  if (build == null) return null;
  // Après la signature vient soit `{`, soit `=>`.
  final apres = suite.indexOf(')', build.start) + 1;
  final accolade = suite.indexOf('{', apres);
  final fleche = suite.indexOf('=>', apres);
  if (fleche >= 0 && (accolade < 0 || fleche < accolade)) {
    // `=> Widget(...)` : on prend l'appel qui suit.
    return suite.substring(fleche, _finDeLappel(suite, fleche, '(', ')'));
  }
  return suite.substring(accolade, _finDeLappel(suite, accolade, '{', '}'));
}

void main() {
  final racine = Directory('lib/presentation');
  final sources = <String, String>{};
  for (final f in racine.listSync(recursive: true)) {
    if (f is File && f.path.endsWith('.dart')) {
      sources[f.path.replaceAll(_echap, '/')] = f.readAsStringSync();
    }
  }

  final routeur = sources.entries
      .firstWhere((e) => e.key.endsWith('router/app_router.dart'))
      .value;

  /// Le fichier qui déclare [classe], s'il existe.
  String? fichierDe(String classe) {
    for (final e in sources.entries) {
      if (RegExp('class $classe\\b').hasMatch(e.value)) return e.key;
    }
    return null;
  }

  /// Cet écran finit-il par peindre un `Scaffold` ?
  ///
  /// Soit directement, soit par l'écran auquel il délègue. Une seule
  /// délégation suffit : au-delà, un écran qui ne peint rien lui-même et
  /// délègue deux fois est un écran qu'il faut lire, pas assouplir.
  bool peintUnFond(String classe, {bool suivreLaDelegation = true}) {
    final fichier = fichierDe(classe);
    if (fichier == null) return false;
    if (sources[fichier]!.contains('Scaffold(')) return true;
    if (!suivreLaDelegation) return false;
    final corps = _corpsDuBuild(sources[fichier]!, classe);
    if (corps == null) return false;
    for (final m in RegExp(
      r'(?:return|=>|child:)\s*(?:const\s+)?([A-Z][A-Za-z0-9_]*)\s*\(',
    ).allMatches(corps)) {
      if (peintUnFond(m.group(1)!, suivreLaDelegation: false)) return true;
    }
    return false;
  }

  test('tout écran servi par une route de premier niveau peint un fond', () {
    final racines = _routesDePremierNiveau(routeur);
    // Le compte protège le test lui-même : si l'analyse de la liste casse,
    // elle ne trouve plus rien, et un test qui ne vérifie rien passe.
    expect(
      racines.length,
      greaterThan(60),
      reason: 'la liste du routeur n’a pas été lue',
    );

    final ecrans = <String, String>{};
    for (final idx in racines) {
      final bloc = routeur.substring(idx, _finDeLappel(routeur, idx, '(', ')'));
      final tete = bloc.contains('routes:')
          ? bloc.substring(0, bloc.indexOf('routes:'))
          : bloc;
      final chemin = RegExp(r'path:\s*([^,\n]+)').firstMatch(tete);
      for (final m in RegExp(
        r'=>\s*(?:const\s+)?([A-Z][A-Za-z0-9_]*)\s*\(',
      ).allMatches(tete)) {
        ecrans.putIfAbsent(m.group(1)!, () => chemin?.group(1)?.trim() ?? '?');
      }
    }
    expect(ecrans.length, greaterThan(50));

    final noirs = <String>[];
    for (final e in ecrans.entries) {
      // `Scaffold` et `Consumer` ne sont pas des écrans : le premier EST la
      // surface, le second est l'enveloppe qui en sert un.
      if (e.key == 'Scaffold' || e.key == 'Consumer') continue;
      if (!peintUnFond(e.key)) noirs.add('${e.key} (${e.value})');
    }

    expect(
      noirs,
      isEmpty,
      reason:
          'ces écrans sont servis seuls et ne peignent aucun fond : le noir '
          'du moteur de rendu passera à travers.\n'
          '${noirs.join('\n')}',
    );
  });

  /// Ce qui compte comme une sortie visible.
  ///
  /// Le bouton materiel d'Android depile toujours : personne n'est
  /// **techniquement** prisonnier. Mais une page de premier niveau sans
  /// aucun repere a l'ecran se lit comme une impasse, et c'est le reproche
  /// qui a ete fait a la page des groupes le 31/10.
  const sorties = [
    'onBack',
    'AppBar(',
    'KitBottomNav',
    'PopScope',
    'SheetHeader',
    'StepHeader',
    'arrow_back',
    'context.pop',
    'Navigator.of(context).pop',
  ];

  /// Les quatre ecrans qui n'en ont pas besoin, et pourquoi.
  ///
  /// Ce ne sont pas des tolerances : derriere eux il n'y a rien a
  /// retrouver. Les nommer un par un oblige a justifier le prochain.
  const sansSortieLegitime = {
    // Le premier ecran : rien derriere.
    'SplashScreen',
    // L'arrivee : c'est elle, le derriere.
    'LandingScreen',
    // Empilee depuis l'arrivee : le geste systeme y revient, et un ecran
    // de connexion sans fleche est la forme attendue.
    'LoginScreen',
    // Elle gere le retour elle-meme : revenir depuis la premiere etape
    // ramene au choix du profil plutot que de quitter l'inscription.
    'SignupFlowScreen',
  };

  test('tout écran servi par une route de premier niveau offre une sortie', () {
    final racines = _routesDePremierNiveau(routeur);
    expect(racines.length, greaterThan(60));

    final ecrans = <String, String>{};
    for (final idx in racines) {
      final bloc = routeur.substring(idx, _finDeLappel(routeur, idx, '(', ')'));
      final tete = bloc.contains('routes:')
          ? bloc.substring(0, bloc.indexOf('routes:'))
          : bloc;
      final chemin = RegExp(r'path:\s*([^,\n]+)').firstMatch(tete);
      for (final m in RegExp(
        r'=>\s*(?:const\s+)?([A-Z][A-Za-z0-9_]*)\s*\(',
      ).allMatches(tete)) {
        ecrans.putIfAbsent(m.group(1)!, () => chemin?.group(1)?.trim() ?? '?');
      }
    }

    final enfermes = <String>[];
    for (final e in ecrans.entries) {
      if (e.key == 'Scaffold' || e.key == 'Consumer') continue;
      if (sansSortieLegitime.contains(e.key)) continue;
      final fichier = fichierDe(e.key);
      if (fichier == null) continue;
      final src = sources[fichier]!;
      if (!sorties.any(src.contains)) {
        enfermes.add('${e.key} (${e.value})');
      }
    }

    expect(
      enfermes,
      isEmpty,
      reason:
          'ces ecrans sont servis seuls, sans barre du bas ni fleche : on y '
          'entre et plus rien a l’ecran ne dit comment en sortir.\n'
          '${enfermes.join('\n')}',
    );
  });

  test('le garde-fou voit un écran sans Scaffold', () {
    // Une règle qu'on n'a pas vue refuser ne protège de rien. `_SoldePastille`
    // est une pastille du tableau de bord de l'élève : aucun Scaffold, et
    // aucune délégation vers un écran qui en a.
    expect(peintUnFond('_SoldePastille'), isFalse);
    // Et elle voit la délégation : `SignupFlowScreen` n'a pas de Scaffold,
    // mais `OnboardingFlowScreen`, à qui elle délègue, en a.
    expect(peintUnFond('SignupFlowScreen'), isTrue);
    expect(peintUnFond('SignupFlowScreen', suivreLaDelegation: false), isFalse);
  });
}
