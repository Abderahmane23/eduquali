import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/domain/usecases/telechargement.dart';

/*
 * --- Pourquoi ces épreuves -------------------------------------------------
 *
 * A7. Deux choses se trompent ici sans rien lever, et les deux coûtent cher :
 *
 *   * un chiffre d'espace faux fait effacer un cours qu'on voulait garder ;
 *   * un effacement trop large emporte le fichier qu'un professeur vient de
 *     filmer et qui n'est pas encore parti au serveur — la seule copie de
 *     son travail.
 */
void main() {
  group('La place, écrite comme on la lit', () {
    test('en méga-octets de un million, comme les forfaits', () {
      /*
       * « Mo » et non « Mio ». C'est l'unité des forfaits de données, la
       * seule que la personne compare à quelque chose. Annoncer 36 Mio pour
       * un fichier que son opérateur facture 38 Mo lui fait croire qu'on
       * compte autrement — et sur ce sujet, elle a raison de s'en inquiéter.
       */
      expect(octetsParMo, 1000 * 1000);
      expect(placeLisible(38 * octetsParMo), '38 Mo');
    });

    test('SOUS UN MÉGA, ON NE DIT PAS ZÉRO', () {
      /*
       * « 0 Mo » fait croire que rien n'est gardé, et on part chercher le
       * fichier manquant.
       */
      expect(placeLisible(1), 'moins de 1 Mo');
      expect(placeLisible(999), 'moins de 1 Mo');
      // Rien de gardé, en revanche, se dit bien zéro.
      expect(placeLisible(0), '0 Mo');
    });

    test('et au-delà de mille, on passe au giga', () {
      // « 1,4 Go » se lit ; « 1432 Mo » se compte.
      expect(placeLisible(1432 * octetsParMo), '1,4 Go');
      expect(placeLisible(999 * octetsParMo), '999 Mo');
    });

    test('l’étiquette dit le mot avant le chiffre', () {
      // Un état se dit avec un mot : la couleur et l'icône ne le portent
      // jamais seules.
      expect(etiquetteGardee(38 * octetsParMo), 'Gardé · 38 Mo');
    });
  });

  group('Ce qu’on peut libérer', () {
    final fichiers = [
      const FichierGarde(
        itemId: 'a',
        titre: 'Les fonctions affines',
        octets: 300 * octetsParMo,
        recuperable: true,
      ),
      const FichierGarde(
        itemId: 'b',
        titre: 'Le cours que je viens de filmer',
        octets: 120 * octetsParMo,
        recuperable: false,
      ),
    ];

    test('la place occupée compte tout', () {
      expect(placeOccupee(fichiers), 420 * octetsParMo);
    });

    test('MAIS CE QU’ON LIBÈRE N’EST PAS LE TOTAL', () {
      /*
       * Annoncer « libérer 420 Mo » puis en rendre 300, parce que le reste
       * n'était pas effaçable, fait croire à une panne — ou fait recommencer
       * en cherchant ce qui a résisté.
       */
      expect(placeLiberable(fichiers), 300 * octetsParMo);
      expect(placeLiberable(fichiers), lessThan(placeOccupee(fichiers)));
    });

    test('LE FICHIER SANS COPIE DISTANTE N’EST JAMAIS COMPTÉ', () {
      /*
       * C'est le fichier qu'un professeur vient de choisir et qui n'est pas
       * encore parti : la seule copie de son travail. Même règle que la
       * purge du septième jour.
       */
      const seul = [
        FichierGarde(
          itemId: 'b',
          titre: 'Pas encore envoyé',
          octets: 120 * octetsParMo,
          recuperable: false,
        ),
      ];
      expect(placeLiberable(seul), 0);
      expect(placeOccupee(seul), 120 * octetsParMo);
    });

    test('et une taille absurde ne fait pas un total négatif', () {
      // Une taille négative viendrait d'un fichier disparu entre deux
      // lectures. Un total négatif donnerait « -3 Mo gardés ».
      const abime = [
        FichierGarde(itemId: 'x', titre: 'x', octets: -5, recuperable: true),
      ];
      expect(placeOccupee(abime), 0);
      expect(placeLiberable(abime), 0);
    });
  });

  group('Le refus', () {
    test('DEUX REFUS, DEUX GESTES', () {
      /*
       * Un seul message pour les deux enverrait la moitié des gens au
       * mauvais endroit : dire « rejoignez une classe » à quelqu'un qui est
       * déjà dans celle d'une école non abonnée le fait tourner en rond.
       */
      final sansEcole = motDuRefus(RefusDeTelechargement.sansEcole);
      final nonAbonnee = motDuRefus(RefusDeTelechargement.ecoleNonAbonnee);

      expect(sansEcole, contains('Rejoignez'));
      expect(nonAbonnee, contains('votre école'));
      expect(sansEcole, isNot(nonAbonnee));
    });

    test('les codes sont ceux du serveur', () {
      expect(
        DroitDeTelecharger.refusDepuisLeCode('SANS_ECOLE'),
        RefusDeTelechargement.sansEcole,
      );
      expect(
        DroitDeTelecharger.refusDepuisLeCode('ECOLE_NON_ABONNEE'),
        RefusDeTelechargement.ecoleNonAbonnee,
      );
      expect(DroitDeTelecharger.refusDepuisLeCode('AUTRE'), isNull);
      expect(DroitDeTelecharger.refusDepuisLeCode(null), isNull);
    });
  });
}
