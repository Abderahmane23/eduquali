import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Les ressources se consultent sans se télécharger.
///
/// --- Ce que la décision dit, et ce qu'elle ne prétend pas ----------------
///
/// Tranché : **décourager la copie facile**, et rien de plus. Pas de bouton
/// de téléchargement, une adresse qui expire. On n'empêche ni la photo
/// d'écran ni le fichier que le lecteur du téléphone garde — et on ne
/// prétend pas le faire.
///
/// C'est ce qui sépare cette décision de celle de la bande-annonce. Un
/// lecteur vidéo qui s'arrêterait à quinze secondes se contourne en avançant
/// la barre, et ce qu'on y gagnerait serait le cours entier : il fallait un
/// vrai découpage. Ici, ce qu'on gagnerait en forçant la copie est un
/// exercice **qu'on a payé**.
///
/// --- Pourquoi des épreuves de source -------------------------------------
///
/// Le bouton « Télécharger » est exactement le genre de bouton qu'on ajoute
/// en croyant rendre service. Il ne lève rien, il rend même l'écran plus
/// commode — et il annule la décision. Un `OpenFilex.open` sur un chemin
/// local non plus ne lève rien : le fichier est déjà là, il y reste, et
/// personne ne vérifie l'achat à l'ouverture.
void main() {
  /// Le source sans ses commentaires : la prose explique la règle, elle ne
  /// l'enfreint pas.
  String code(String chemin) => File(chemin)
      .readAsStringSync()
      .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
      .replaceAll(RegExp(r'^\s*///?.*$', multiLine: true), '');

  final lecteur = code(
    'lib/presentation/screens/catalog/course_player_page.dart',
  );
  final worker = File(
    '../../backend/api/[[...route]].ts',
  ).readAsStringSync().replaceAll('\r\n', '\n');

  /*
   * --- Ce que cette regle protege, et ce qu'elle ne protege pas (11/12) ---
   *
   * Elle interdisait le mot `download` partout dans le lecteur et dans les
   * ecrans du catalogue. A7 a montre que la regle etait plus large que sa
   * raison.
   *
   * La decision du lot 3 porte sur les **ressources** — exercices, corriges,
   * documents : « ce qu'on gagnerait en forcant la copie est un exercice
   * qu'on a paye ». Elle ne portait pas sur les **videos**, et pour une
   * raison qui vaut plus que la copie : en Guinee, un cours qu'on ne peut
   * pas garder est un cours qu'on ne voit pas quand le reseau tombe.
   *
   * A7 ouvre donc la garde d'une video — derriere une porte serveur, reservee
   * aux eleves d'un etablissement abonne — et laisse la ressource fermee.
   *
   * Ce qui reste interdit, et c'est l'essentiel :
   *
   *   * le **mot** « Telecharger » a l'ecran. C'est le bouton qu'on ajoute en
   *     croyant rendre service, et c'est ce que la personne lit. « Garder sur
   *     le telephone » dit autre chose : un cours garde se purge, s'efface
   *     depuis les reglages, et disparait sept jours apres l'abonnement ;
   *   * `OpenFilex` sur un chemin local, qui remet au telephone un fichier
   *     deja present sans verifier l'achat (voir le groupe suivant) ;
   *   * toute garde de ressource : la route `/videos/:itemId/telechargement`
   *     ne sert que les videos, et `onRessource` n'enregistre rien.
   */
  /// Le texte que la personne lit, et lui seul.
  ///
  /// La regle porte sur un MOT A L'ECRAN, pas sur un identifiant : le type
  /// `DroitDeTelecharger` porte le mot sans qu'aucun ecran ne l'affiche, et
  /// le refuser obligerait a nommer les choses de travers pour contenter une
  /// epreuve. Ce qui compte est ce qui se lit.
  List<String> textes(String source) => RegExp(r"'([^'\\\n]|\\.)*'")
      .allMatches(source)
      .map((m) => m.group(0)!)
      .toList();

  group('Le mot « Télécharger » ne revient pas', () {
    test('ni dans le lecteur', () {
      for (final texte in textes(lecteur)) {
        expect(
          RegExp('[Tt]élécharger|Telecharger').hasMatch(texte),
          isFalse,
          reason:
              '$texte : A7 garde une vidéo, et le mot de la charte est '
              '« Garder sur le téléphone » — un cours gardé s’efface depuis '
              'les réglages et part avec l’abonnement',
        );
      }
    });

    test('ni dans un écran du catalogue', () {
      for (final fichier in Directory(
        'lib/presentation/screens/catalog',
      ).listSync().whereType<File>().where((f) => f.path.endsWith('.dart'))) {
        for (final texte in textes(code(fichier.path))) {
          expect(
            RegExp('[Tt]élécharger|Telecharger').hasMatch(texte),
            isFalse,
            reason:
                '${fichier.path.split(RegExp(r"[/\\]")).last} : $texte',
          );
        }
      }
    });

    test('ET L’ÉPREUVE VOIT ENCORE LE BOUTON QU’ELLE REFUSE', () {
      /*
       * Une garde qu'on vient de retrecir doit prouver qu'elle mord encore.
       * Sans ceci, « ne cherche que les chaînes » pourrait devenir « ne
       * cherche nulle part » sans que personne ne s'en aperçoive.
       */
      expect(
        textes("FilledButton(child: Text('Télécharger la vidéo'))").any(
          (t) => RegExp('[Tt]élécharger').hasMatch(t),
        ),
        isTrue,
      );
      // Et un identifiant ne la déclenche pas.
      expect(
        textes('DroitDeTelecharger? _droit;').any(
          (t) => RegExp('Telecharger').hasMatch(t),
        ),
        isFalse,
      );
    });

    test('ET UNE RESSOURCE NE SE GARDE TOUJOURS PAS', () {
      /*
       * La porte d'A7 ne vaut que pour une vidéo. Si quelqu'un branchait la
       * garde sur `onRessource`, un exercice payé partirait sur l'appareil —
       * exactement ce que le lot 3 a refusé, et rien ne le signalerait :
       * l'écran serait plus commode.
       */
      final garde = lecteur.substring(lecteur.indexOf('Future<void> _garder('));
      final corps = garde.substring(0, garde.indexOf('\n  }'));
      expect(
        corps.contains('onRessource') || corps.contains('CourseItemKind.document'),
        isFalse,
        reason: 'la garde hors ligne touche une ressource',
      );

      // Et le bouton n'apparaît que sur une vidéo.
      expect(
        lecteur.contains('element.kind == CourseItemKind.video'),
        isTrue,
        reason: 'le bouton « garder » ne vérifie plus qu’il s’agit d’une vidéo',
      );
    });

    test('et la garde reste derrière la porte du serveur', () {
      /*
       * `onGarder` est nul quand l'établissement n'est pas abonné, et c'est
       * le serveur qui le dit. Un `true` écrit ici ouvrirait A7 à tout le
       * monde sans que rien ne lève : le bouton marcherait.
       */
      expect(
        lecteur.contains('_droit?.autorise'),
        isTrue,
        reason: 'le bouton « garder » ne consulte plus le droit du serveur',
      );
      expect(
        worker.contains("app.post('/videos/:itemId/telechargement'"),
        isTrue,
        reason: 'la route qui garde la porte a disparu',
      );
    });
  });

  group('L’adresse vient du serveur, et elle expire', () {
    test('le lecteur ne lit plus un chemin local', () {
      /*
       * `OpenFilex.open(source)` remettait au téléphone un fichier **déjà
       * présent** : rien n'expirait, et l'achat n'était pas vérifié au
       * moment de l'ouverture. Un cours remboursé restait lisible.
       */
      expect(
        lecteur.contains('OpenFilex'),
        isFalse,
        reason:
            'le lecteur ouvre un fichier local : il est déjà sur le '
            'téléphone, et il y reste',
      );
      expect(lecteur.contains('.ressource('), isTrue);
    });

    test('le serveur signe pour cinq minutes', () {
      /*
       * Assez pour ouvrir un PDF de deux mégas sur une connexion guinéenne,
       * trop peu pour qu'une adresse partagée dans un groupe serve à
       * quelqu'un d'autre.
       */
      final constante = RegExp(
        r'const RESSOURCE_SECONDES = (\d+)',
      ).firstMatch(worker);
      expect(constante, isNotNull, reason: 'la durée de validité a disparu');
      expect(int.parse(constante!.group(1)!), 300);
    });

    test('la durée est annoncée à qui colle l’adresse', () {
      // Une adresse collée trois minutes plus tard a pu mourir, et
      // l'apprendre après coup se lit comme une panne.
      expect(lecteur.contains('minutes'), isTrue);
    });
  });

  group('Le serveur vérifie l’achat, pas l’écran', () {
    final route = worker.substring(
      worker.indexOf("app.get('/courses/items/:id/resource'"),
      worker.indexOf("app.post('/courses/items/:id/uploaded'"),
    );

    test('la route existe', () {
      expect(route, isNotEmpty);
    });

    test('elle lit course_purchases', () {
      /*
       * Et non `has_bought_course`, qui est une aide de RLS : cette route
       * passe par la clé de service, donc RLS ne l'arrête pas. La
       * vérification doit être écrite ici.
       */
      expect(route.contains("from('course_purchases')"), isTrue);
      expect(route.contains("eq('student_id'"), isTrue);
    });

    test('l’auteur du cours y a droit aussi', () {
      // Il relit ses propres exercices, et il n'a rien acheté.
      expect(route.contains('estLAuteur'), isTrue);
    });

    test('un non-acheteur reçoit 403, et une raison d’acheter', () {
      /*
       * 403 et non 404 : la ressource existe, et le dire est utile — c'est
       * une raison d'acheter. Un 404 laisserait croire à une panne.
       */
      expect(route.contains('403'), isTrue);
      expect(route.contains('Achetez-le'), isTrue);
    });

    test('une vidéo ne passe pas par cette adresse', () {
      /*
       * Elle a son propre chemin, signé par l'hébergeur. Servir son fichier
       * d'origine donnerait le master — et c'est précisément ce que la
       * bande-annonce existe pour éviter.
       */
      expect(route.contains("kind === 'VIDEO'"), isTrue);
      expect(route.contains('409'), isTrue);
    });
  });
}
