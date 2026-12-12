import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/domain/usecases/reprise_lecture.dart';

/// Où reprendre une vidéo, et quand ne pas la reprendre.
///
/// A8 de la liste du 07/12.
///
/// --- Pourquoi ces règles sont éprouvées -------------------------------
///
/// Parce qu'une reprise au mauvais endroit ne se signale pas. Elle ne lève
/// rien, elle ne casse rien : elle agace. Et on n'écrit pas au support pour
/// dire « ça reprend trois secondes trop loin » — on referme.
void main() {
  const uneHeure = Duration(hours: 1);

  group('OÙ REPRENDRE', () {
    test('un peu avant, parce qu’on perd le fil', () {
      /*
       * Cinq secondes de recul. Reprendre exactement là où le son s'est
       * arrêté coupe une phrase au milieu, et oblige à revenir à la main —
       * ce que tout le monde fait, et que personne ne devrait avoir à faire.
       */
      expect(
        reprendreA(derniere: const Duration(minutes: 12), duree: uneHeure),
        const Duration(minutes: 11, seconds: 55),
      );
    });

    test('et jamais avant le début', () {
      // Onze secondes moins cinq fait six, pas moins quatre : une position
      // négative renvoie le lecteur à la fin sur certains décodeurs.
      expect(
        reprendreA(derniere: const Duration(seconds: 11), duree: uneHeure),
        const Duration(seconds: 6),
      );
    });
  });

  group('QUAND NE PAS REPRENDRE', () {
    test('rien d’enregistré : première ouverture', () {
      expect(reprendreA(derniere: null, duree: uneHeure), isNull);
    });

    test('MOINS DE DIX SECONDES : ON N’A RIEN VU', () {
      /*
       * Quelqu'un qui a regardé huit secondes a ouvert puis refermé. Lui
       * proposer « reprendre à 0:08 » met un choix devant une non-décision.
       */
      expect(
        reprendreA(derniere: const Duration(seconds: 8), duree: uneHeure),
        isNull,
      );
      // Dix exactement reprend : le seuil est atteint.
      expect(
        reprendreA(derniere: const Duration(seconds: 10), duree: uneHeure),
        const Duration(seconds: 5),
      );
    });

    test('À LA FIN : ON L’A FINIE', () {
      /*
       * Trente secondes avant le bout, c'est le générique et la phrase de
       * conclusion. Reprendre là donne l'impression que la vidéo est cassée —
       * elle se termine aussitôt.
       *
       * Elle repart donc de zéro, ce qui est ce qu'on veut quand on rouvre un
       * cours déjà vu.
       */
      expect(
        reprendreA(
          derniere: const Duration(minutes: 59, seconds: 40),
          duree: uneHeure,
        ),
        isNull,
      );
      // Et 29 min 20 s sur une heure reprend normalement.
      expect(
        reprendreA(
          derniere: const Duration(minutes: 29, seconds: 20),
          duree: uneHeure,
        ),
        isNotNull,
      );
    });

    test('mais une durée inconnue reprend quand même', () {
      /*
       * Le choix du risque. Sans durée, on ne peut pas dire si c'est la fin.
       *
       * Reprendre risque de rejouer un générique ; ne pas reprendre risque de
       * faire perdre une heure de cours. Le second coûte beaucoup plus cher,
       * donc on reprend.
       */
      expect(
        reprendreA(
          derniere: const Duration(minutes: 40),
          duree: Duration.zero,
        ),
        const Duration(minutes: 39, seconds: 55),
      );
    });
  });

  group('Ce qu’on retient', () {
    test('rien sous le seuil, rien à la fin', () {
      // Retenir une position qu'on ne reprendra jamais remplit la base de
      // lignes qui ne servent à rien.
      expect(
        vautLaPeineDeRetenir(
          position: const Duration(seconds: 3),
          duree: uneHeure,
        ),
        isFalse,
      );
      expect(
        vautLaPeineDeRetenir(
          position: const Duration(minutes: 59, seconds: 50),
          duree: uneHeure,
        ),
        isFalse,
      );
    });

    test('ET LES DEUX RÈGLES SONT LES MÊMES QUE CELLES DE LA REPRISE', () {
      /*
       * L'épreuve qui compte ici. Si les seuils divergeaient, on retiendrait
       * des positions jamais reprises — ou, pire, on reprendrait une position
       * qu'on n'a pas retenue, c'est-à-dire la précédente.
       *
       * On le vérifie sur une trentaine de points plutôt que sur deux : un
       * écart d'une seconde entre les deux règles ne se voit pas autrement.
       */
      for (var s = 0; s <= 3600; s += 120) {
        final position = Duration(seconds: s);
        expect(
          vautLaPeineDeRetenir(position: position, duree: uneHeure),
          reprendreA(derniere: position, duree: uneHeure) != null,
          reason: 'à $s s, retenir et reprendre ne disent pas la même chose',
        );
      }
    });
  });

  group('Les vitesses', () {
    test('cinq, et 1× au milieu', () {
      expect(vitessesDeLecture, hasLength(5));
      expect(vitessesDeLecture[2], 1.0);
      // Deux en dessous pour ce qu'on ne comprend pas, deux au-dessus pour
      // réviser.
      expect(vitessesDeLecture.where((v) => v < 1), hasLength(2));
      expect(vitessesDeLecture.where((v) => v > 1), hasLength(2));
    });

    test('aucune en dessous de 0,5 ni au-delà de 2', () {
      // À 0,25× la parole devient inintelligible ; à 3× aussi. Ce sont des
      // options qu'on essaie une fois.
      expect(vitessesDeLecture.first, greaterThanOrEqualTo(0.5));
      expect(vitessesDeLecture.last, lessThanOrEqualTo(2.0));
    });

    test('ET LA VIRGULE EST FRANÇAISE', () {
      // « 0.75x » se lit comme un identifiant.
      expect(vitesseLisible(1.0), '1×');
      expect(vitesseLisible(2.0), '2×');
      expect(vitesseLisible(0.75), '0,75×');
      expect(vitesseLisible(1.5), '1,5×');
      expect(vitesseLisible(0.75), isNot(contains('.')));
    });
  });

  group('Les repères sur la barre', () {
    test('ils se posent en proportion de la durée', () {
      const repere = Repere(a: Duration(minutes: 15), label: 'Module 2');
      expect(partDuRepere(repere, uneHeure), closeTo(0.25, 0.001));
    });

    test('UNE DURÉE INCONNUE N’EN MONTRE AUCUN', () {
      /*
       * Les poser à 0 les empilerait tous à gauche, et la barre deviendrait
       * illisible — pire que vide, parce qu'elle annoncerait des repères qui
       * ne sont pas là.
       */
      const repere = Repere(a: Duration(minutes: 15), label: 'Module 2');
      expect(partDuRepere(repere, Duration.zero), isNull);
    });

    test('et un repère hors bornes est ramené dans la barre', () {
      /*
       * Il vient d'une durée qui a changé — un transcodage qui a recoupé la
       * vidéo. Le laisser sortir le dessinerait à côté de la barre.
       */
      const trop = Repere(a: Duration(hours: 2), label: 'Module 9');
      expect(partDuRepere(trop, uneHeure), 1);
    });

    test('un point de contrôle dit s’il est répondu', () {
      /*
       * Un repère qui ne le dit pas oblige à y aller pour le savoir, et c'est
       * exactement ce qu'un élève qui révise ne veut pas faire.
       */
      const fait = Repere(
        a: Duration(minutes: 15),
        label: 'Point de contrôle',
        repondu: true,
      );
      expect(fait.repondu, isTrue);

      const manque = Repere(
        a: Duration(minutes: 30),
        label: 'Point de contrôle',
        repondu: false,
      );
      expect(manque.repondu, isFalse);
      expect(manque.estUnChapitre, isFalse);
    });

    test('UN CHAPITRE N’EST PAS UN POINT DE CONTRÔLE MANQUÉ', () {
      /*
       * Les deux sont des repères, et c'est tout ce qu'ils partagent. Un
       * chapitre est un endroit où aller ; il n'y a rien à y répondre.
       *
       * Sans ce troisième état, la barre d'une rediffusion — qui n'a que des
       * chapitres — dessinerait quatre cases vides, et l'élève lirait
       * « quatre questions manquées » là où il n'y en a aucune.
       */
      const chapitre = Repere(a: Duration(minutes: 15), label: 'Module 2');
      expect(chapitre.repondu, isNull);
      expect(chapitre.estUnChapitre, isTrue);
    });
  });
}
