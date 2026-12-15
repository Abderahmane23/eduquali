import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/domain/usecases/achat.dart';

/*
 * --- Pourquoi ces épreuves -------------------------------------------------
 *
 * A6. Rien dans le téléphone ne décide qu'un cours est payé — l'état vient du
 * serveur, qui le tient d'un webhook signé. Ce qui se décide ici, c'est
 * combien de temps on interroge et ce qu'on dit en attendant.
 *
 * Les deux se trompent sans rien lever : une boucle qui ne s'arrête pas vide
 * le forfait de quelqu'un en silence, et un état inconnu traité comme un
 * échec annonce « rien n'a été débité » sur un paiement qui a abouti.
 */
void main() {
  group('L’état, lu depuis le serveur', () {
    test('les trois états connus', () {
      expect(etatDeLAchat('PAID'), EtatDeLAchat.paye);
      expect(etatDeLAchat('PENDING'), EtatDeLAchat.enAttente);
      expect(etatDeLAchat('FAILED'), EtatDeLAchat.echoue);
      expect(etatDeLAchat('CANCELLED'), EtatDeLAchat.echoue);
    });

    test('UN ÉTAT INCONNU RESTE UNE ATTENTE', () {
      /*
       * Ni une ouverture, ni un échec.
       *
       * L'ouvrir donnerait un cours que personne n'a réglé. L'annoncer comme
       * échoué dirait « rien n'a été débité » à quelqu'un qui vient de taper
       * son code — et qui ne réessaierait pas.
       */
      expect(etatDeLAchat('AUTHORIZED'), EtatDeLAchat.enAttente);
      expect(etatDeLAchat(null), EtatDeLAchat.enAttente);
      expect(etatDeLAchat(''), EtatDeLAchat.enAttente);
    });
  });

  group('Combien de temps on interroge', () {
    test('on s’arrête dès que l’état est tranché', () {
      expect(
        continuerADemander(etat: EtatDeLAchat.paye, tours: 0),
        isFalse,
      );
      expect(
        continuerADemander(etat: EtatDeLAchat.echoue, tours: 0),
        isFalse,
      );
    });

    test('ET ON S’ARRÊTE AU BOUT DE DEUX MINUTES ET DEMIE', () {
      /*
       * Trente tours de cinq secondes. Au-delà, le payeur n'a pas confirmé, et
       * continuer n'use plus que ses données — sur un forfait guinéen, une
       * boucle oubliée est une facture.
       */
      expect(
        continuerADemander(
          etat: EtatDeLAchat.enAttente,
          tours: relecturesMaximum - 1,
        ),
        isTrue,
      );
      expect(
        continuerADemander(
          etat: EtatDeLAchat.enAttente,
          tours: relecturesMaximum,
        ),
        isFalse,
      );
      expect(
        intervalleDeRelecture * relecturesMaximum,
        const Duration(minutes: 2, seconds: 30),
      );
    });
  });

  group('Ce que l’écran dit en attendant', () {
    test('le téléphone a sonné : on dit où valider', () {
      final mot = motDAttente(
        confirmationAttendue: true,
        portefeuille: Portefeuille.orangeMoney,
        montant: '25 000 GNF',
      );
      expect(mot, contains('Orange Money'));
      expect(mot, contains('25 000 GNF'));
      // Le geste est sur l'appareil du payeur, qui n'est pas forcément
      // celui-ci : on paie souvent avec le portefeuille d'un proche.
      expect(mot, contains('votre téléphone'));
    });

    test('aucune confirmation n’est partie : on ne promet pas de sonnerie', () {
      /*
       * Dire « validez sur votre téléphone » quand rien n'est parti fait
       * attendre une sonnerie qui ne viendra pas — et on conclut que
       * l'application est cassée.
       */
      final mot = motDAttente(
        confirmationAttendue: false,
        portefeuille: null,
        montant: '25 000 GNF',
      );
      expect(mot, isNot(contains('confirmation')));
      expect(mot, contains('25 000 GNF'));
    });
  });

  group('Les portefeuilles', () {
    test('les codes sont ceux du serveur', () {
      expect(Portefeuille.orangeMoney.code, 'OM');
      expect(Portefeuille.mtnMoMo.code, 'MOMO');
      expect(Portefeuille.depuisLeCode('OM'), Portefeuille.orangeMoney);
      expect(Portefeuille.depuisLeCode('MOMO'), Portefeuille.mtnMoMo);
      expect(Portefeuille.depuisLeCode('CARD'), isNull);
    });

    test('et les noms sont ceux des opérateurs', () {
      // Ce que la famille lit sur l'affiche du kiosque, pas un code.
      expect(Portefeuille.orangeMoney.nom, 'Orange Money');
      expect(Portefeuille.mtnMoMo.nom, 'MTN MoMo');
    });
  });
}
