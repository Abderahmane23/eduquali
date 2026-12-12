import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Un formulaire qui n'a aucun moyen d'être envoyé.
///
/// --- Le défaut, et pourquoi il a tenu une journée -------------------------
///
/// En retirant la carte « Présentation (facultatif) » de `publish_course_page`,
/// le 25/10, mon remplacement a emporté **la barre de validation** qui la
/// suivait : le bandeau qui nomme ce qui manque, et le bouton « Publier le
/// cours ».
///
/// Un professeur pouvait donc choisir sa matière, sa classe, son prix, ses
/// places et ses quatre créneaux — et n'avait aucun moyen de publier. L'écran
/// n'était pas en panne. Il se terminait, simplement, sur un formulaire complet
/// et sans sortie.
///
/// --- Ce qui l'a laissé passer ---------------------------------------------
///
/// `flutter analyze` **le signalait** : « `_publier` isn't referenced ». Mais
/// `lib/` portait alors seize autres avertissements — des imports morts, six
/// méthodes de semis devenues inutiles — et le dix-septième s'est perdu dedans.
///
/// C'est la vraie leçon, et elle n'est pas « lire les avertissements » : c'est
/// qu'un avertissement se lit une fois, puis se fond dans le bruit. Alors le
/// bruit a été supprimé — `lib/` n'en porte plus aucun — et l'épreuve ci-dessous
/// tient la règle, parce qu'une épreuve rouge ne se fond dans rien.
void main() {
  /// Les noms qu'un gestionnaire de soumission porte dans ce dépôt.
  ///
  /// **Les deux langues.** Ce dépôt écrit ses commentaires en français et a
  /// gardé des noms anglais de ses premiers écrans : `_save` y est sept fois,
  /// `_send` quatre, `_publish` quatre. Une liste française seule laissait
  /// passer un `_save` orphelin — soit la majorité des formulaires.
  ///
  /// Pas une liste de tous les verbes possibles : ceux-là, relevés dans les
  /// écrans existants. Un nouveau verbe s'ajoute ici le jour où il apparaît —
  /// et la dernière épreuve du fichier vérifie que la liste attrape encore
  /// quelque chose, pour qu'elle ne devienne pas silencieusement vide.
  ///
  /// `_charger`, `_lire`, `_ouvrir` n'y sont **pas** : ce sont des lectures.
  /// Un chargement sans appelant est du code mort, pas un formulaire muré.
  const verbes = [
    // Français
    'publier',
    'envoyer',
    'valider',
    'enregistrer',
    'soumettre',
    'creer',
    'confirmer',
    'reserver',
    'payer',
    // Anglais, hérités
    'save',
    'send',
    'publish',
    'submit',
    'sign',
    'verify',
    'create',
    'confirm',
    'book',
  ];

  /// Tous les fichiers d'écran, du plus profond au plus plat.
  List<File> ecrans() {
    final racine = Directory('lib/presentation/screens');
    expect(racine.existsSync(), isTrue, reason: 'le dossier des écrans');
    return [
      for (final entree in racine.listSync(recursive: true))
        if (entree is File && entree.path.endsWith('.dart')) entree,
    ];
  }

  /// Le fichier privé de ses commentaires : une mention dans une explication
  /// n'est pas un appel, et ce fichier-ci en est la preuve vivante.
  String sansCommentaires(String source) => source
      .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
      .split('\n')
      .map((ligne) {
        final coupe = ligne.indexOf('//');
        return coupe < 0 ? ligne : ligne.substring(0, coupe);
      })
      .join('\n');

  /// Les gestionnaires déclarés dans un fichier, et leur nombre d'occurrences.
  Map<String, int> gestionnaires(String code) {
    final trouves = <String, int>{};
    for (final verbe in verbes) {
      /*
       * `_publier`, `_publierLeCours`, `_envoyerLaDemande`… La déclaration
       * porte un type de retour et une parenthèse ouvrante.
       *
       * Les morceaux bruts sont **concaténés** autour du verbe, et non
       * interpolés : une chaîne `r'…'` n'interpole rien, donc `$verbe` y
       * serait pris au pied de la lettre. Écrit comme ça, le motif ne
       * trouvait **aucun** gestionnaire — et la première épreuve passait au
       * vert en ne regardant rien. C'est la dernière épreuve du fichier qui
       * l'a dit, et c'est pour ce genre de minute qu'elle existe.
       */
      // ignore: prefer_interpolation_to_compose_strings
      final declaration = RegExp(
        r'(?:Future<[^>]*>|void|bool)\s+(_' + verbe + r'[A-Za-z]*)\s*\(',
      );
      for (final trouve in declaration.allMatches(code)) {
        final nom = trouve.group(1)!;
        trouves[nom] = RegExp(
          '(?<![A-Za-z0-9_])$nom(?![A-Za-z0-9_])',
        ).allMatches(code).length;
      }
    }
    return trouves;
  }

  test('chaque gestionnaire de soumission a un appelant', () {
    /*
     * Deux occurrences au moins : la déclaration, et quelque chose qui
     * l'appelle. Une seule veut dire qu'aucun bouton n'y mène — et un
     * formulaire sans bouton ressemble à une page qui finit.
     */
    final orphelins = <String>[];

    for (final fichier in ecrans()) {
      final code = sansCommentaires(fichier.readAsStringSync());
      gestionnaires(code).forEach((nom, combien) {
        if (combien < 2) {
          orphelins.add(
            '${fichier.path.replaceAll(r'\', '/')} : $nom n’est appelé par rien',
          );
        }
      });
    }

    expect(
      orphelins,
      isEmpty,
      reason:
          'ces écrans portent un gestionnaire que rien n’appelle. Si c’est un '
          'formulaire, il n’a plus de bouton : on peut tout remplir et rien '
          'envoyer, et l’écran n’a pas l’air cassé.\n'
          '${orphelins.join('\n')}',
    );
  });

  test('et le formulaire de publication a bien sa sortie', () {
    /*
     * Nommément, parce que c'est celui qui l'avait perdue. Le garde général
     * suffirait, mais il resterait vert si quelqu'un retirait `_publier` **et**
     * son bouton : l'écran serait alors aussi inutilisable, sans orphelin.
     */
    final page = File(
      'lib/presentation/screens/live/publish_course_page.dart',
    ).readAsStringSync();

    expect(page, contains('Publier le cours'));
    expect(
      page,
      contains('onPressed: _envoi || _manque != null ? null : _publier'),
    );
    expect(
      page,
      contains('InfoBanner(message: probleme, tone: StatusTone.warning)'),
      reason:
          'le bandeau qui nomme ce qui manque est parti : le bouton reste '
          'gris et personne ne sait lequel des cinq champs le retient',
    );
  });

  test('la liste des verbes attrape encore quelque chose', () {
    /*
     * L'épreuve du garde. Si le dépôt renommait tous ses gestionnaires, la
     * boucle ne trouverait plus rien et resterait verte — vert parce qu'elle
     * ne regarde plus rien, ce qui est le pire état d'une épreuve.
     */
    var combien = 0;
    for (final fichier in ecrans()) {
      combien += gestionnaires(
        sansCommentaires(fichier.readAsStringSync()),
      ).length;
    }

    // Trente-et-un aujourd'hui, sur seize noms distincts. Le plancher est
    // pose nettement en dessous : une epreuve qui se casse au premier
    // renommage se fait supprimer, pas corriger.
    expect(
      combien,
      greaterThanOrEqualTo(25),
      reason:
          'la liste de verbes ne reconnaît plus les gestionnaires de ce '
          'dépôt : l’épreuve précédente est verte parce qu’elle ne voit rien',
    );
  });
}
