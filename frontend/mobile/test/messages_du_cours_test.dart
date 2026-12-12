import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Les messages quittent l'écran du cours, et les Questions y restent.
///
/// --- La décision, et pourquoi elle sépare deux choses --------------------
///
/// « Les messages quittent l'écran du cours pour l'onglet Messages, dans la
/// conversation avec ce professeur ou cet élève. »
///
/// Tranché : les Questions sous une vidéo et le fil à deux **ne sont pas la
/// même chose**.
///
/// Les **Questions** restent : publiques, rattachées au chapitre, et utiles
/// au prochain élève qui bute au même endroit. « Pourquoi -b/2a à 7:30 ? » se
/// pose une fois et se lit cent fois — et la même question posée en privé
/// trente fois reçoit trente réponses.
///
/// Le **fil à deux** part : on l'ouvre en regardant une vidéo, le professeur
/// répond deux jours plus tard, et personne ne le retrouve dans un lecteur.
///
/// Si les Questions disparaissaient, le compteur « Questions » de la colonne
/// latérale perdrait sa source, et `comment_count` avec lui. C'est la
/// conséquence que ces épreuves tiennent ensemble.
void main() {
  String code(String chemin) => File(chemin)
      .readAsStringSync()
      .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
      .replaceAll(RegExp(r'^\s*///?.*$', multiLine: true), '');

  final lecteur = code(
    'lib/presentation/screens/catalog/course_player_page.dart',
  );
  final depot = code('lib/data/repositories/conversations_repository.dart');

  group('Le fil à deux a une porte, et pas un champ', () {
    test('le lecteur mène à l’onglet Messages', () {
      expect(lecteur.contains('Écrire au professeur'), isTrue);
      expect(lecteur.contains("'/messages/"), isTrue);
    });

    test('le lecteur n’écrit aucun message lui-même', () {
      /*
       * C'est ce que la décision retire : un champ de message ici ouvre une
       * conversation que personne ne retrouve.
       *
       * Ce qu'on peut vérifier sur le source : le lecteur **ouvre** le fil
       * par le dépôt — une ligne, idempotente — et il n'envoie rien. Le seul
       * envoi qui reste est celui des Questions, qui passe par
       * `courseContentRepository.comment`.
       *
       * La première version de cette épreuve interdisait `openForTeacher`
       * dans le lecteur, ce qui contredisait l'épreuve suivante : c'est
       * justement par là qu'il doit passer.
       */
      expect(
        lecteur.contains('.openForTeacher('),
        isTrue,
        reason: 'le lecteur doit ouvrir le fil par le dépôt, qui dédoublonne',
      );
      expect(
        lecteur.contains('into(_db.conversations)'),
        isFalse,
        reason: 'le lecteur écrit un fil à la main : il contourne le dépôt',
      );

      // Le seul envoi du lecteur est celui d'une Question.
      final envois = RegExp(r'\.(comment|send)\(').allMatches(lecteur).length;
      expect(
        envois,
        1,
        reason:
            'le lecteur envoie $envois choses : la Question, et quoi '
            'd’autre ? Un message envoyé d’ici ne se retrouve pas.',
      );
    });

    test('le fil s’ouvre par le dépôt, qui est idempotent', () {
      /*
       * Deux fils entre les mêmes parties couperaient la conversation en
       * deux, et la moitié des messages deviendrait invisible.
       */
      expect(depot.contains('Future<String> openForTeacher('), isTrue);
      expect(
        depot.contains('if (existant != null) return existant.id;'),
        isTrue,
        reason: 'un second appel doit rendre le fil existant',
      );
    });

    test('il ne se confond pas avec un fil de cours à domicile', () {
      /*
       * Une famille peut avoir un fil lié à une demande de cours à domicile
       * avec le **même** professeur. Les mélanger ferait arriver une question
       * sur une vidéo au milieu d'une négociation de tarif.
       */
      final bloc = depot.substring(
        depot.indexOf('Future<String> openForTeacher('),
        depot.indexOf('Future<String> openForInstitution('),
      );
      expect(
        bloc.contains('requestId.isNull()'),
        isTrue,
        reason: 'le fil d’un cours vidéo doit être celui SANS demande derrière',
      );
    });
  });

  group('Les Questions restent sous la vidéo', () {
    test('la section et son champ sont toujours là', () {
      expect(lecteur.contains('_Commentaires'), isTrue);
      expect(lecteur.contains('courseCommentsProvider'), isTrue);
    });

    test('et le compteur de la colonne latérale garde sa source', () {
      /*
       * Si les Questions partaient, `comment_count` n'aurait plus de
       * déclencheur à nourrir, et le bouton « Questions » de la colonne
       * n'ouvrirait rien. Les trois tiennent ensemble.
       */
      final migration = File(
        '../../backend/supabase/migrations/0042_compteurs_video.sql',
      ).readAsStringSync();
      expect(migration.contains('course_comments_compte'), isTrue);
      expect(migration.contains('comment_count'), isTrue);

      final colonne = code('lib/presentation/widgets/colonne_laterale.dart');
      expect(colonne.contains('questions'), isTrue);
    });

    test(
      'le lecteur fait descendre jusqu’à elles, il n’ouvre pas de feuille',
      () {
        /*
       * Une feuille par-dessus montrerait les mêmes commentaires à un
       * deuxième endroit, et il faudrait tenir les deux.
       */
        expect(lecteur.contains('Scrollable.ensureVisible'), isTrue);
      },
    );
  });

  group('Le bouton n’apparaît qu’à qui a quelqu’un à qui écrire', () {
    test('pas à un professeur qui relit son propre cours', () {
      // Il n'a personne à qui écrire. Un bouton grisé ne dirait pas pourquoi.
      expect(lecteur.contains('_peutEcrire'), isTrue);
      expect(lecteur.contains('studentId != null'), isTrue);
    });
  });
}
