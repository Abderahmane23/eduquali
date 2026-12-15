import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/domain/usecases/promotion_valide.dart';

/// La mise en avant d'un établissement.
///
/// --- Pourquoi ce fichier a été réécrit le 24/10 -------------------------
///
/// Il éprouvait `PromotionsRepository.publish`, qui écrivait **en local** et
/// nulle part ailleurs : `promotions` n'est pas synchronisée, et le Worker
/// n'avait aucune route de publication. Une école qui publiait depuis son
/// téléphone voyait la formule vérifiée, la ligne écrite, le compteur
/// « Affichages » à zéro — et aucune famille ne voyait jamais rien.
///
/// Une fonction **payante** qui ne faisait rien, et douze épreuves qui la
/// gardaient avec soin.
///
/// Les règles n'ont pas changé ; leur place, oui :
///
///   * **la formule** est jugée par le serveur, qui est l'autorité — l'APK se
///     décompile en quelques minutes. Gardée par
///     `backend/api/_lib/promotions.test.ts` ;
///   * **ce que la promotion doit porter** reste ici, en fonction pure, parce
///     que refuser tout de suite évite un aller-retour — et un refus qui
///     arriverait après l'envoi des images coûterait le moment le plus cher ;
///   * **le flux d'une famille** est une requête du serveur, gardée là-bas
///     aussi.
void main() {
  group('Ce qu’une promotion doit porter', () {
    test('un titre, sinon rien ne part', () {
      expect(
        pourquoiPasEnLigne(titre: '', images: ['a.jpg']),
        'Donnez un titre à votre promotion.',
      );
      expect(
        pourquoiPasEnLigne(titre: '   ', images: ['a.jpg']),
        isNotNull,
        reason: 'trois espaces ne sont pas un titre',
      );
    });

    test('au moins une image', () {
      /*
       * Sans image ni vidéo, il n'y a rien à montrer : la promotion coûterait
       * une mise en avant pour une ligne de texte.
       */
      expect(
        pourquoiPasEnLigne(titre: 'Portes ouvertes', images: const []),
        'Ajoutez au moins une image ou vidéo.',
      );
    });

    test('et avec les deux, elle part', () {
      expect(
        pourquoiPasEnLigne(titre: 'Portes ouvertes', images: ['a.jpg']),
        isNull,
      );
    });

    test('les bornes sont dites avant l’envoi, pas après', () {
      /*
       * Le serveur refuse un titre de plus de cent vingt caractères par un
       * 422. Le dire ici évite d'envoyer quatre images pour apprendre ensuite
       * que le titre est trop long — et l'envoi est le moment le plus coûteux
       * de toute l'opération.
       */
      expect(
        pourquoiPasEnLigne(titre: 'a' * (titreMax + 1), images: ['a.jpg']),
        contains('$titreMax'),
      );
      expect(
        pourquoiPasEnLigne(
          titre: 'Portes ouvertes',
          images: ['a', 'b', 'c', 'd', 'e'],
        ),
        contains('maximum'),
      );
      expect(
        pourquoiPasEnLigne(
          titre: 'Portes ouvertes',
          images: ['a.jpg'],
          message: 'm' * (messageMax + 1),
        ),
        contains('$messageMax'),
      );
    });

    test('les bornes sont celles du serveur', () {
      /*
       * Deux copies, et c'est assumé : le serveur les écrit dans un schéma
       * Zod, le téléphone dans des constantes. Ce qui ne l'est pas, c'est
       * qu'elles diffèrent — un plafond plus généreux ici ferait envoyer des
       * images avant d'apprendre le refus.
       */
      final worker = File(
        '../../backend/api/[[...route]].ts',
      ).readAsStringSync().replaceAll('\r\n', '\n');
      final schema = worker.substring(
        worker.indexOf('const promotionSchema = z.object({'),
      );
      final fin = schema.indexOf('})');
      final bloc = schema.substring(0, fin == -1 ? schema.length : fin);

      expect(bloc, contains('max($titreMax)'));
      expect(bloc, contains('max($messageMax)'));
      expect(bloc, contains('max($imagesMax)'));
      expect(bloc, contains('min($joursMin)'));
      expect(bloc, contains('max($joursMax)'));
    });
  });

  group('Ce que l’écran ne fait plus lui-même', () {
    final ecran = File(
      'lib/presentation/screens/catalog/promotion_form_page.dart',
    ).readAsStringSync().replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '');

    test('il publie au serveur, et non dans la base locale', () {
      /*
       * Le défaut corrigé : l'écran appelait le dépôt, qui écrivait en local.
       * Rien ne remontait, et le message « votre promotion est en ligne »
       * était faux.
       */
      expect(ecran.contains('api.publier('), isTrue);
      expect(
        ecran.contains('promotionsRepositoryProvider'),
        isFalse,
        reason:
            'l’écran écrit de nouveau en local : la promotion n’arrivera '
            'jamais au serveur, et aucune famille ne la verra',
      );
    });

    test('il dépose les images avant de publier', () {
      /*
       * Le serveur n'accepte que des **clés** de son propre stockage, jamais
       * une adresse extérieure : un lien vers ailleurs sortirait du dépôt
       * fermé, et rien ne le signerait.
       */
      expect(ecran.contains('adresseDImage('), isTrue);
      expect(ecran.contains('envoyerFichier('), isTrue);
    });

    test('tout ou rien sur les images', () {
      /*
       * Une promotion avec deux images sur trois n'est pas celle que l'école
       * a composée. La publier à moitié serait pire que de ne rien publier.
       */
      expect(ecran.contains('return null;'), isTrue);
      expect(ecran.contains('if (cles == null) return;'), isTrue);
    });

    test('le refus de formule propose la formule', () {
      // Signalé le 25/09 : la page montrait la feuille d'achat de crédits
      // alors que le produit était passé aux trois formules. Le mécanisme a
      // changé — le serveur rend 402 — mais la règle non.
      expect(ecran.contains('showSubscriptionSheet'), isTrue);
      expect(ecran.contains('formuleRequise'), isTrue);
      expect(ecran.contains('showCreditsSheet'), isFalse);
    });
  });
}
