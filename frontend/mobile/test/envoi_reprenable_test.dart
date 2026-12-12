import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/domain/usecases/envoi_reprenable.dart';

/// Un envoi qui reprend là où il s'est arrêté.
///
/// A2 de la liste du 07/12. Ce qui est tenu ici est l'arithmétique, et c'est
/// elle qui décide de ce que l'écran annonce : la barre, le poids, le temps
/// restant, et la liste de ce qu'il faut refaire.
void main() {
  // 12 Mio : trois parties, dont la dernière de 2 Mio.
  const douzeMio = 12 * 1024 * 1024;

  group('Le découpage', () {
    test('une partie fait 5 Mio, le plancher du protocole', () {
      /*
       * Ce n'est pas un réglage. R2 suit S3 : toute partie sauf la dernière
       * fait au moins 5 Mio, et une partie plus petite est refusée **à la
       * confirmation** — donc après l'avoir envoyée.
       */
      expect(tailleDUnePartie, 5 * 1024 * 1024);
    });

    test('UN FICHIER VIDE A QUAND MÊME UNE PARTIE', () {
      // Un envoi sans partie n'a rien à confirmer, et la confirmation
      // échouerait sur une liste vide.
      expect(nombreDeParties(0), 1);
      expect(nombreDeParties(1), 1);
    });

    test('et la dernière partie est plus courte', () {
      expect(nombreDeParties(douzeMio), 3);

      final derniere = bornesDeLaPartie(3, douzeMio);
      expect(derniere.fin - derniere.debut, 2 * 1024 * 1024);

      // Et elle s'arrête exactement au bout du fichier : une borne qui
      // dépasse enverrait des octets qui n'existent pas.
      expect(derniere.fin, douzeMio);
    });

    test('les bornes se suivent sans trou ni recouvrement', () {
      /*
       * Un trou perd des octets au milieu du fichier — la vidéo se lit
       * jusqu'au trou puis s'arrête. Un recouvrement en envoie deux fois :
       * la confirmation passe, et le fichier est corrompu.
       *
       * Ni l'un ni l'autre ne lève quoi que ce soit : c'est à la lecture, des
       * jours plus tard, qu'on le découvre.
       */
      var attendu = 0;
      for (var n = 1; n <= nombreDeParties(douzeMio); n++) {
        final bornes = bornesDeLaPartie(n, douzeMio);
        expect(bornes.debut, attendu, reason: 'partie $n');
        attendu = bornes.fin;
      }
      expect(attendu, douzeMio);
    });
  });

  group('La barre', () {
    test('LE POURCENTAGE NE DÉPASSE JAMAIS 100', () {
      /*
       * Le piège exact : compter `partiesFaites.length * tailleDUnePartie`
       * donne 15 Mio pour un fichier de 12, et la barre finit à 125 %.
       * Les octets se comptent partie par partie, parce que la dernière est
       * plus courte.
       */
      const toutFait = EtatDeLEnvoi(
        octetsTotal: douzeMio,
        partiesFaites: {1, 2, 3},
        secondesEcoulees: 60,
      );
      expect(toutFait.octetsFaits, douzeMio);
      expect(toutFait.part, 1.0);
      expect(toutFait.fini, isTrue);
    });

    test('et elle suit ce qui est confirmé, pas ce qui est parti', () {
      const deuxTiers = EtatDeLEnvoi(
        octetsTotal: douzeMio,
        partiesFaites: {1, 2},
        secondesEcoulees: 40,
      );
      expect(deuxTiers.octetsFaits, 10 * 1024 * 1024);
      expect(deuxTiers.part, closeTo(10 / 12, 0.001));
      expect(deuxTiers.fini, isFalse);
    });

    test('un fichier vide est fini d’emblée', () {
      // Sinon la division par zéro donne `NaN`, et une barre à `NaN` ne
      // s'affiche pas — l'écran reste vide sans rien dire.
      const vide = EtatDeLEnvoi(
        octetsTotal: 0,
        partiesFaites: {},
        secondesEcoulees: 0,
      );
      expect(vide.part, 1.0);
    });
  });

  group('LA REPRISE', () {
    test('elle repart des parties qui manquent, dans l’ordre', () {
      /*
       * Le cœur d'A2. Après une coupure on recharge l'état et on repart
       * d'ici — rien à redemander à l'hébergeur, il a confirmé et on l'a
       * noté.
       */
      const coupe = EtatDeLEnvoi(
        octetsTotal: douzeMio,
        partiesFaites: {1, 3},
        secondesEcoulees: 50,
      );
      expect(coupe.partiesARefaire, [2]);
    });

    test('ET UN ENSEMBLE, PAS UN COMPTEUR', () {
      /*
       * Une reprise peut confirmer les parties dans un autre ordre — la 3
       * avant la 2, si la 2 a été relancée. Un compteur à 2 dirait « il reste
       * la 3 », et la partie 2 ne serait jamais renvoyée : le fichier aurait
       * un trou de 5 Mio en son milieu, et il se lirait jusque-là.
       */
      const desordre = EtatDeLEnvoi(
        octetsTotal: douzeMio,
        partiesFaites: {2, 3},
        secondesEcoulees: 50,
      );
      expect(desordre.partiesARefaire, [1]);
    });

    test('rien de fait veut dire tout à faire', () {
      const neuf = EtatDeLEnvoi(
        octetsTotal: douzeMio,
        partiesFaites: {},
        secondesEcoulees: 0,
      );
      expect(neuf.partiesARefaire, [1, 2, 3]);
      expect(neuf.part, 0);
    });
  });

  group('Le temps restant', () {
    test('IL NE S’AFFICHE PAS AVANT D’ÊTRE SÛR', () {
      /*
       * Un débit calculé sur deux secondes de transfert mobile est du bruit :
       * la première partie passe en rafale sur le Wi-Fi d'un cybercafé puis
       * la ligne retombe, et l'écran annonce « il reste 12 secondes » pendant
       * huit minutes.
       *
       * `null` fait disparaître la phrase. Rien vaut mieux qu'un chiffre
       * faux, parce qu'un chiffre faux fait refermer l'application.
       */
      const tropTot = EtatDeLEnvoi(
        octetsTotal: douzeMio,
        partiesFaites: {1},
        secondesEcoulees: 2,
      );
      expect(tropTot.tempsRestant, isNull);

      const rienDeFait = EtatDeLEnvoi(
        octetsTotal: douzeMio,
        partiesFaites: {},
        secondesEcoulees: 30,
      );
      expect(rienDeFait.tempsRestant, isNull);
    });

    test('et il se calcule dès qu’une partie est passée', () {
      // 5 Mio en 10 s → 512 Kio/s. Il reste 7 Mio, donc 14 s.
      const enCours = EtatDeLEnvoi(
        octetsTotal: douzeMio,
        partiesFaites: {1},
        secondesEcoulees: 10,
      );
      expect(enCours.tempsRestant, const Duration(seconds: 14));
    });

    test('fini veut dire zéro, pas « on ne sait pas »', () {
      const fini = EtatDeLEnvoi(
        octetsTotal: douzeMio,
        partiesFaites: {1, 2, 3},
        secondesEcoulees: 24,
      );
      expect(fini.tempsRestant, Duration.zero);
    });
  });

  group('Le poids', () {
    test('s’écrit comme on le lit', () {
      /*
       * « 38 Mo » et non « 39 845 888 octets ». A7 emploie exactement cette
       * forme — « Gardé · 38 Mo ».
       */
      expect(poidsLisible(0), '0 o');
      expect(poidsLisible(999), '999 o');
      expect(poidsLisible(1000), '1 Ko');
      expect(poidsLisible(7_400_000), '7,4 Mo');
      expect(poidsLisible(342_700_000), '343 Mo');
    });

    test('ET LA VIRGULE EST FRANÇAISE', () {
      // « 7.4 Mo » se lit comme un prix anglais. La charte le dit : virgule
      // décimale, espace entre les milliers.
      expect(poidsLisible(7_400_000), contains(','));
      expect(poidsLisible(7_400_000), isNot(contains('.')));
    });

    test('et une décimale disparaît au-delà de 100 Mo', () {
      // « 342,7 Mo » donne une précision que personne n'utilise.
      expect(poidsLisible(150_000_000), isNot(contains(',')));
    });
  });
}
