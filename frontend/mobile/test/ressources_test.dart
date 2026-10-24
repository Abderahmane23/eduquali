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

  group('Aucun bouton de téléchargement', () {
    test('le lecteur n’en porte aucun', () {
      for (final mot in [
        'Télécharger',
        'Telecharger',
        'télécharger',
        'download',
        'Download',
      ]) {
        expect(
          lecteur.contains(mot),
          isFalse,
          reason:
              '« $mot » est apparu dans le lecteur : la décision du lot 3 '
              'était de ne pas en avoir',
        );
      }
    });

    test('et aucun écran du catalogue non plus', () {
      for (final fichier in Directory(
        'lib/presentation/screens/catalog',
      ).listSync().whereType<File>().where((f) => f.path.endsWith('.dart'))) {
        final source = code(fichier.path);
        expect(
          RegExp(r'Télécharger|download').hasMatch(source),
          isFalse,
          reason: '${fichier.path.split(RegExp(r"[/\\]")).last} : bouton revenu',
        );
      }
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
      expect(route.contains("eq('parent_id'"), isTrue);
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
