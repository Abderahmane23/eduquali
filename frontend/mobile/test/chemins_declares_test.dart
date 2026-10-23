import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Tout chemin poussé par un écran correspond à une route du routeur.
///
/// --- Le défaut qui a fait écrire ce fichier ------------------------------
///
/// Deux accueils poussaient `/catalogue/<id>` pour ouvrir un cours. Cette
/// route **n'existe pas** : le vrai chemin est `/cours/<id>`.
///
/// Rien ne levait. `go_router` ne trouve pas la route, la redirection
/// renvoie chez soi, et l'écran d'accueil se réaffiche. Du point de vue de
/// la famille, toucher un cours ne fait rien — ni erreur, ni message, ni
/// page blanche. Juste rien.
///
/// Le dépôt avait déjà connu exactement cela : `Routes.parentCatalog`
/// existait depuis le 21/09 sans route derrière, et le commentaire qui le
/// corrige est encore dans le routeur. Deux fois le même défaut, et aucune
/// épreuve entre les deux.
///
/// --- Pourquoi une lecture du source ---------------------------------------
///
/// Monter le routeur et tenter chaque chemin demanderait une session, une
/// base et un rendu par chemin. Ici on compare deux listes de chaînes, ce qui
/// est grossier et suffit : la question est « ce motif existe-t-il », pas
/// « où mène-t-il ».
void main() {
  final routeur = File(
    'lib/presentation/router/app_router.dart',
  ).readAsStringSync();

  /// Les motifs déclarés, `:parametre` compris.
  ///
  /// Deux formes dans le routeur : `path: '/cours/:courseId'` en clair, et
  /// `path: Routes.quelqueChose` qui renvoie à une constante.
  Set<String> motifsDeclares() {
    final motifs = <String>{};

    for (final m in RegExp(r"path: '([^']+)'").allMatches(routeur)) {
      motifs.add(m.group(1)!);
    }
    for (final m in RegExp(r'path: Routes\.(\w+)').allMatches(routeur)) {
      final nom = m.group(1)!;
      final constante = RegExp(
        "static const $nom = '([^']+)'",
      ).firstMatch(routeur);
      if (constante != null) motifs.add(constante.group(1)!);
    }
    // Les constructeurs d'URL : `static String coursePlayer(String id) =>
    // '/cours/$id';`. Ils ne declarent pas de route — ils en fabriquent une
    // — mais leur gabarit doit correspondre a un motif declare, ce que le
    // second groupe d'epreuves verifie.
    return motifs;
  }

  /// Vrai si `chemin` correspond à l'un des motifs.
  bool correspond(String chemin, Set<String> motifs) {
    final morceauxChemin = chemin.split('/');
    for (final motif in motifs) {
      final morceauxMotif = motif.split('/');
      if (morceauxMotif.length != morceauxChemin.length) continue;
      var bon = true;
      for (var i = 0; i < morceauxMotif.length; i++) {
        final attendu = morceauxMotif[i];
        if (attendu.startsWith(':')) continue;
        if (attendu != morceauxChemin[i]) {
          bon = false;
          break;
        }
      }
      if (bon) return true;
    }
    return false;
  }

  final motifs = motifsDeclares();

  test('aucune route n’est déclarée en chemin relatif', () {
    /*
     * `go_router` accepte `path: 'etablissement/:id'` dans le `routes:` d'une
     * route parente, et compose alors `/parent/etablissement/:id`.
     *
     * Cette épreuve-ci lit des chaînes : elle ne compose rien, et prendrait un
     * chemin relatif pour un motif absolu — donc elle crierait au faux lien
     * sur une route parfaitement valable. Elle l'a fait une fois.
     *
     * Deux réponses possibles : composer les chemins, ou les interdire. On
     * les interdit, parce qu'un chemin absolu se cherche au grep et qu'un
     * chemin relatif demande de remonter l'arbre pour savoir où il mène. La
     * seule route imbriquée du dépôt a été remontée le 23/10, et elle était
     * justement imbriquée pour de mauvaises raisons.
     */
    final relatifs = [
      for (final m in RegExp(r"path: '([^/][^']*)'").allMatches(routeur))
        m.group(1)!,
    ];
    expect(
      relatifs,
      isEmpty,
      reason:
          'ces routes sont déclarées en relatif : cette épreuve ne les '
          'compose pas, et les dira fautives. Écrivez le chemin entier.',
    );
  });

  test('le routeur déclare bien des routes', () {
    // Sans cela, une épreuve qui ne trouve aucun motif déclarerait tous les
    // chemins invalides — ou, pire, tous valides selon le sens du test.
    expect(
      motifs.length,
      greaterThan(20),
      reason: 'la lecture du routeur n’a presque rien trouvé : motif changé',
    );
    expect(motifs, contains('/cours/:courseId'));
  });

  test('chaque chemin poussé par un écran existe', () {
    /*
     * On ne retient que les chaînes qui ressemblent à un chemin **écrit en
     * dur** : `context.push('/quelque/chose')`. Les appels qui passent par
     * `Routes.xxx` sont vérifiés par le compilateur, et les constructeurs
     * d'URL par le groupe suivant.
     */
    final fautifs = <String>[];

    for (final fichier in Directory('lib')
        .listSync(recursive: true)
        .whereType<File>()
        .where((f) => f.path.endsWith('.dart'))
        .where((f) => !f.path.endsWith('app_router.dart'))) {
      final source = fichier
          .readAsStringSync()
          // Un chemin cité dans un commentaire n'est pas un appel.
          .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
          .replaceAll(RegExp(r'^\s*//.*$', multiLine: true), '');

      for (final m in RegExp(
        r"""context\.(?:push|go|pushReplacement)\(\s*'(/[^']*)'""",
      ).allMatches(source)) {
        // Les interpolations : `'/cours/$id'` devient `/cours/:x` pour la
        // comparaison — ce qui compte est la FORME du chemin.
        final chemin = m
            .group(1)!
            .replaceAll(RegExp(r'\$\{[^}]*\}'), ':x')
            .replaceAll(RegExp(r'\$\w+'), ':x');
        if (!correspond(chemin, motifs)) {
          fautifs.add('${fichier.path.split(RegExp(r'[/\\]')).last} → $chemin');
        }
      }
    }

    expect(
      fautifs,
      isEmpty,
      reason:
          'ces chemins ne mènent nulle part. `go_router` ne trouve pas la '
          'route, la redirection renvoie chez soi, et l’écran se réaffiche : '
          'toucher le bouton ne fait rien, sans message',
    );
  });

  test('chaque constructeur d’URL fabrique un chemin qui existe', () {
    /*
     * `static String coursePlayer(String id) => '/cours/$id';` ne declare
     * aucune route. Un renommage de la route laisserait le constructeur
     * fabriquer l'ancien chemin, et le compilateur serait content.
     */
    final fautifs = <String>[];
    for (final m in RegExp(
      r"static String \w+\([^)]*\)\s*=>\s*'([^']+)'",
    ).allMatches(routeur)) {
      final chemin = m
          .group(1)!
          .replaceAll(RegExp(r'\$\{[^}]*\}'), ':x')
          .replaceAll(RegExp(r'\$\w+'), ':x');
      if (!correspond(chemin, motifs)) fautifs.add(chemin);
    }
    expect(fautifs, isEmpty);
  });
}
