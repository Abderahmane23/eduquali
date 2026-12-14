import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Les quiz, côté téléphone : ce qui se casserait sans bruit.
///
/// --- Les deux pannes que ce fichier garde ------------------------------
///
/// **Un : la correction qui descend sur le téléphone.**
///
/// Si l'application sait quelle réponse est la bonne, le quiz ne mesure plus
/// rien — il suffit de lire la base locale, et cet APK circule par Bluetooth.
/// Le serveur ne l'envoie pas (`quiz_answers` n'a aucune politique de
/// lecture), mais rien n'empêcherait d'ajouter un jour un cache « pour que ça
/// marche hors ligne ». Ce serait écrit de bonne foi, et ça annulerait le
/// produit.
///
/// **Deux : le temps écoulé compté comme une erreur.**
///
/// « 3 sur 10 » et « 3 sur 10, dont 5 fois le temps a manqué » ne disent pas
/// la même chose à un élève : le premier dit qu'il ne sait pas, le second
/// qu'il est trop lent. Fondre les deux est une ligne de moins et un conseil
/// faux.
void main() {
  /// Sans commentaires.
  ///
  /// Les en-têtes de ces fichiers parlent longuement de la correction, du
  /// hors ligne et du barème — pour expliquer ce qu'on ne fait PAS. Un garde
  /// qui lirait le source brut trouverait chaque mot qu'il interdit dans sa
  /// propre justification.
  ///
  /// Douzième fois dans ce dépôt.
  String sansCommentaires(String chemin) => File(chemin)
      .readAsStringSync()
      .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
      .replaceAll(RegExp(r'^\s*///.*$', multiLine: true), '')
      .replaceAll(RegExp(r'//[^\n]*'), '');

  final api = sansCommentaires('lib/data/remote/quiz_api.dart');
  final passage = sansCommentaires(
    'lib/presentation/screens/quiz/quiz_passage_page.dart',
  );
  final saisie = sansCommentaires(
    'lib/presentation/screens/quiz/quiz_form_page.dart',
  );

  group('la correction ne descend jamais sur le téléphone', () {
    test('LE MODÈLE D’UNE RÉPONSE NE PORTE PAS DE MARQUE', () {
      /*
       * `QuizReponse` a un identifiant et un libellé. Ajouter un `correcte`
       * serait une ligne, elle passerait toute revue parce qu'elle ressemble
       * à de la complétude, et elle rendrait tous les quiz inutiles.
       *
       * `ReponseSaisie` en porte un, et c'est normal : c'est ce que le
       * professeur ÉCRIT. On ne garde donc que la classe de lecture.
       */
      final debut = api.indexOf('class QuizReponse');
      expect(debut, greaterThan(0), reason: 'QuizReponse a disparu');
      final corps = api.substring(
        debut,
        api.indexOf('}', api.indexOf('factory QuizReponse')),
      );

      expect(
        corps.contains('correcte'),
        isFalse,
        reason:
            'une réponse reçue porte sa marque vrai/faux : le quiz ne mesure '
            'plus rien, et aucun écran ne le montrera',
      );
    });

    test('c’est le serveur qui corrige, à chaque étape', () {
      // L'écran envoie ce qui est coché et attend le verdict. Il ne compare
      // rien lui-même, parce qu'il n'a rien à quoi comparer.
      expect(passage, contains('.corriger('));

      /*
       * Et il envoie CE QUI EST COCHÉ.
       *
       * `contains('cochees:')` ne suffisait pas : remplacer la valeur par une
       * liste vide gardait le nom du paramètre, l'épreuve restait verte, et
       * toutes les réponses devenaient fausses — sans erreur, sans message,
       * juste un quiz qu'on ne réussit jamais.
       */
      /*
       * `_aEnvoyer` depuis le 14/12 : ce qui part depend du type. Un
       * ensemble pour `QA` et `TF`, une suite pour `ORDER`, les vis-a-vis de
       * chaque rang pour `MATCH`. Le nom du getter est epingle pour la meme
       * raison que la valeur l'etait : le remplacer par une liste vide
       * garderait le nom du parametre, l'epreuve resterait verte, et toutes
       * les reponses deviendraient fausses sans message.
       */
      expect(passage, contains('cochees: _aEnvoyer'));
      // Et les trois formes sont bien distinguees, pas reduites a une.
      for (final forme in ["'ORDER' =>", "'MATCH' =>"]) {
        expect(
          passage,
          contains(forme),
          reason:
              'le type $forme n’a plus sa forme de reponse : il enverrait '
              'un ensemble la ou le serveur attend une suite',
        );
      }
    });

    test('et rien ne met une correction en cache', () {
      /*
       * Le détour tentant : « on garde les réponses pour que le quiz marche
       * hors ligne ». C'est l'un ou l'autre — un quiz jouable sans réseau est
       * un quiz dont la correction est sur l'appareil.
       *
       * Le garde est grossier exprès : il cherche la table et le dépôt local
       * dans tout ce qui touche aux quiz.
       */
      for (final chemin
          in Directory('lib')
              .listSync(recursive: true)
              .whereType<File>()
              .where((f) => f.path.endsWith('.dart'))
              .where((f) => f.path.contains('quiz'))) {
        final source = sansCommentaires(chemin.path);
        for (final interdit in [
          'quiz_answers',
          'quizAnswers',
          'into quiz_steps',
        ]) {
          expect(
            source.contains(interdit),
            isFalse,
            reason:
                '${chemin.path} touche à « $interdit » : la correction '
                'n’existe que sur le serveur, et une copie locale rendrait '
                'le quiz inutile',
          );
        }
      }
    });

    test('les bonnes réponses ne s’affichent qu’après la tentative', () {
      /*
       * `_correction` est nul avant de valider, et la mise en vert en dépend.
       * Sans cette condition, la bonne réponse serait verte **avant** qu'on
       * réponde — et l'écran aurait l'air parfaitement normal pour qui écrit
       * le code.
       */
      /*
       * La mise en forme a coupe l'expression sur plusieurs lignes le 14/12 :
       * on cherche donc ses deux moities, et non la chaine entiere. Ce qui
       * compte n'a pas change — la mise en vert depend de `corrige`, qui
       * depend de `_correction`, nul avant de valider.
       */
      expect(passage, contains('corrige &&'));
      expect(passage, contains('_correction!.correctes.contains(reponse.id)'));
    });
  });

  group('le temps écoulé n’est pas une erreur', () {
    test('TROIS COMPTES, ET NON DEUX', () {
      for (final compteur in ['_justes', '_fausses', '_manquees']) {
        expect(
          passage,
          contains(compteur),
          reason:
              '$compteur a disparu : « il ne sait pas » et « il est trop '
              'lent » se confondent, et le conseil qu’on en tire est faux',
        );
      }
    });

    test('une étape sans réponse au temps écoulé compte comme manquée', () {
      /*
       * `!_aRepondu` depuis le 14/12, et non `_cochees.isEmpty` : « avoir
       * repondu » ne veut pas la meme chose selon le type — une case cochee,
       * un arrangement touche, ou TOUS les mots apparies. Un seul endroit le
       * dit, parce que trois endroits le disaient et que le bouton
       * « Valider » et ce comptage n'etaient alors plus d'accord.
       */
      expect(passage, contains('parLeTemps && !_aRepondu'));
      expect(passage, contains('_manquees += 1'));
      expect(
        passage,
        contains('bool get _aRepondu'),
        reason:
            'sans ce getter, chaque endroit juge « a-t-il repondu ? » a sa '
            'facon, et un appariement a moitie fait compte comme repondu',
      );
    });

    test('et une correction qui n’aboutit pas ne compte rien', () {
      /*
       * Compter faux une étape dont la correction n'est pas revenue donnerait
       * une note qui dépend du réseau. Le compte à rebours est déjà arrêté :
       * on le dit, et on laisse réessayer.
       */
      /*
       * Le `catch` de `_valider`, et pas le premier du fichier.
       *
       * `_charger` en a un aussi, et il vient avant. Une tranche prise au
       * premier `on QuizApiException` contenait donc tout le corps de
       * `_valider` — dont le `_fausses += 1` de son chemin normal — et
       * l'épreuve accusait du code correct.
       */
      final debutValider = passage.indexOf('Future<void> _valider(');
      expect(debutValider, greaterThan(0), reason: '_valider a disparu');
      final attrape = passage.substring(
        passage.indexOf('on QuizApiException', debutValider),
      );
      expect(
        attrape.contains('_fausses += 1'),
        isFalse,
        reason: 'une panne de réseau est comptée comme une mauvaise réponse',
      );
    });
  });

  group('ce que les croquis demandent', () {
    test('six secondes par défaut', () {
      expect(saisie, contains("TextEditingController(text: '6')"));
      // Et après un « Continuer » : l'étape neuve repart à six, elle
      // n'hérite pas du temps de la précédente.
      expect(saisie, contains("_secondes.text = '6'"));
    });

    test('sans image, un « ? » — et le même des deux côtés', () {
      /*
       * Le troisième croquis : *« If no Img showing splash »*.
       *
       * Les deux écrans doivent le montrer : celui de saisie pour que le
       * professeur voie ce qu'il publie, celui de passage parce que c'est là
       * que ça compte. Si seul l'un des deux l'avait, le professeur
       * croirait avoir déposé une image.
       */
      expect(passage, contains("'?'"));
      expect(saisie, contains("'?'"));
    });

    test('l’étape part au serveur avant d’ouvrir la suivante', () {
      /*
       * Le brouillon vit en base, pas dans l'écran. Garder les huit étapes en
       * mémoire jusqu'à « Terminer » perdrait tout à la première fermeture —
       * et une saisie de huit étapes perdue ne se refait pas.
       */
      final continuer = saisie.substring(
        saisie.indexOf('Future<void> _continuer()'),
      );
      expect(
        continuer.indexOf('await _enregistrer()'),
        lessThan(continuer.indexOf('_position += 1')),
        reason:
            'le rang avance avant que l’étape soit partie : une coupure '
            'laisserait un trou dans la numérotation',
      );
    });

    test('une étape incomplète est refusée avant « Continuer »', () {
      /*
       * Une étape sans réponse marquée vraie ne peut être réussie par
       * personne, et **cela ne se voit qu'en passant le quiz**.
       *
       * Le serveur refuse à la publication, et c'est la barrière. Mais
       * refuser ici est le moment où la personne peut encore corriger
       * l'étape qu'elle a sous les yeux.
       */
      /*
       * Le contrôle lui-même, et non le mot `correcte`.
       *
       * `contains('r.correcte')` passait au vert sur un contrôle neutralisé :
       * le même texte apparaît dans la liste envoyée au serveur
       * (`correcte: r.correcte`), qui n'est pas un contrôle du tout.
       */
      expect(saisie, contains('!remplies.any((r) => r.correcte)'));
      expect(saisie, contains('remplies.length < 2'));
    });
  });

  group('le brouillon a un chemin de retour', () {
    test('MES QUIZ EST ATTEIGNABLE DEPUIS LE TABLEAU DE BORD', () {
      /*
       * C'est ce qui justifie d'écrire le brouillon en base.
       *
       * Sans cet écran, on aurait pris la peine de ne rien perdre et perdu le
       * moyen d'y revenir : le brouillon serait en sécurité dans une table
       * que personne ne peut ouvrir, et la précaution passerait pour une
       * fuite.
       */
      final bord = sansCommentaires(
        'lib/presentation/screens/dashboards/teacher_dashboard.dart',
      );
      expect(bord, contains('Routes.quizTypes'));
      expect(
        bord,
        contains('Routes.quizMiens'),
        reason:
            'plus aucun chemin vers les brouillons : les enregistrer ne sert '
            'plus à rien',
      );
    });

    test('et une reprise continue à l’étape suivante', () {
      /*
       * Le lien a change d'ecran le 15/11, pas de sens.
       *
       * Il vivait dans le `onTap` de la liste, qui ouvrait l'editeur
       * directement. Il vit maintenant sur « Modifier les etapes » dans
       * `quiz_gerer_page`, ou il est nomme — un appui sur un quiz ne doit
       * plus y ajouter une etape.
       */
      final gerer = sansCommentaires(
        'lib/presentation/screens/quiz/quiz_gerer_page.dart',
      );
      expect(gerer, contains('depart: quiz.etapes + 1'));
    });

    test('et la liste n’ouvre plus l’editeur directement', () {
      final miens = sansCommentaires(
        'lib/presentation/screens/quiz/quiz_miens_page.dart',
      );
      expect(
        miens.contains('quizSaisie'),
        isFalse,
        reason:
            'la liste repart droit dans l editeur : ouvrir un quiz pour le '
            'regarder ajoute une etape',
      );
      expect(miens, contains('Routes.quizGerer'));
    });
  });

  group('les quiz s’affichent aux deux endroits demandés', () {
    test('dans le compte de l’élève, et au catalogue', () {
      for (final chemin in [
        'lib/presentation/screens/dashboards/student_dashboard.dart',
        'lib/presentation/screens/catalog/catalog_page.dart',
      ]) {
        expect(
          sansCommentaires(chemin),
          contains('quizCatalogueProvider'),
          reason: '$chemin n’affiche plus de quiz',
        );
      }
    });

    test('et la même vignette des deux côtés', () {
      // Une seule forme, pour qu'un quiz se reconnaisse d'un écran à l'autre.
      for (final chemin in [
        'lib/presentation/screens/dashboards/student_dashboard.dart',
        'lib/presentation/screens/catalog/catalog_page.dart',
      ]) {
        expect(sansCommentaires(chemin), contains('QuizCarte('));
      }
    });
  });
}
