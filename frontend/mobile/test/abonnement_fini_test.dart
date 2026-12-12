import 'package:veriprof/domain/usecases/purge_hors_ligne.dart';
import 'package:veriprof/domain/usecases/subscription_rules.dart';
import 'package:flutter_test/flutter_test.dart';

/// Ce qui se passe quand l'abonnement finit.
///
/// Décision du propriétaire, 07/12 : « blocage immédiat, 7 jours pour
/// renouveler ». Trois faits à tenir, et le troisième est celui qui coûte
/// cher s'il cède :
///
///   1. la lecture s'arrête dès le lendemain de l'échéance ;
///   2. les fichiers de l'appareil partent au septième jour ;
///   3. **sauf** ceux qui n'existent nulle part ailleurs.
void main() {
  final echeance = DateTime(2026, 12, 10);

  group('La lecture s’arrête, mais pas le jour même', () {
    test('le jour de l’échéance, ça lit encore', () {
      /*
       * Couper à l'heure près punirait un décalage de fuseau ou un paiement
       * enregistré avec quelques minutes de retard. C'est la règle qu'`isActive`
       * portait déjà, et `lectureBloquee` n'en est que le contraire.
       */
      expect(
        lectureBloquee(
          SubscriptionPlan.pro,
          echeance,
          DateTime(2026, 12, 10, 23, 59),
        ),
        isFalse,
      );
    });

    test('LE LENDEMAIN, C’EST FERMÉ', () {
      expect(
        lectureBloquee(SubscriptionPlan.pro, echeance, DateTime(2026, 12, 11)),
        isTrue,
      );
    });

    test('le gratuit n’est jamais bloqué', () {
      // Il n'a rien à renouveler : lui refuser la lecture serait lui retirer
      // ce qu'il n'a jamais payé.
      expect(
        lectureBloquee(SubscriptionPlan.free, null, DateTime(2027, 6, 1)),
        isFalse,
      );
    });
  });

  group('Les sept jours', () {
    test('la purge tombe sept jours après la fermeture', () {
      // Fermé le 11 ; effacé le 18.
      expect(
        purgeLe(SubscriptionPlan.pro, echeance),
        DateTime(2026, 12, 18),
      );
    });

    test('le compte à rebours part de l’échéance, pas du jour où on regarde', () {
      /*
       * Un compte rouvert le cinquième jour doit lire le même chiffre que
       * celui qui a regardé chaque matin. Sinon le délai se remet à sept à
       * chaque ouverture, et plus rien n'est jamais effacé.
       */
      expect(
        joursAvantEffacement(
          SubscriptionPlan.pro,
          echeance,
          DateTime(2026, 12, 11),
        ),
        7,
      );
      expect(
        joursAvantEffacement(
          SubscriptionPlan.pro,
          echeance,
          DateTime(2026, 12, 16),
        ),
        2,
      );
    });

    test('tant qu’il reste une heure, la phrase dit « 1 jour »', () {
      // « 0 jour » se lit « c'est perdu ». L'arrondi va donc vers le haut.
      expect(
        joursAvantEffacement(
          SubscriptionPlan.pro,
          echeance,
          DateTime(2026, 12, 17, 23, 0),
        ),
        1,
      );
    });

    test('passé le délai, c’est zéro et la purge est due', () {
      expect(
        joursAvantEffacement(
          SubscriptionPlan.pro,
          echeance,
          DateTime(2026, 12, 18, 0, 1),
        ),
        0,
      );
      expect(
        purgeDue(SubscriptionPlan.pro, echeance, DateTime(2026, 12, 18)),
        isTrue,
      );
    });

    test('rien n’est en sursis sur un compte gratuit', () {
      expect(purgeLe(SubscriptionPlan.free, echeance), isNull);
      expect(
        joursAvantEffacement(
          SubscriptionPlan.free,
          echeance,
          DateTime(2027, 1, 1),
        ),
        isNull,
      );
      expect(
        purgeDue(SubscriptionPlan.free, echeance, DateTime(2027, 1, 1)),
        isFalse,
      );
    });

    test('ni sur un compte payant sans date d’échéance', () {
      // Pas de date, pas de délai : on ne devine pas une échéance.
      expect(purgeLe(SubscriptionPlan.pro, null), isNull);
      expect(
        purgeDue(SubscriptionPlan.pro, null, DateTime(2027, 1, 1)),
        isFalse,
      );
    });
  });

  group('CE QUE LA PURGE NE TOUCHE JAMAIS', () {
    /*
     * Le test qui compte. Un `localPath` du téléphone recouvre deux choses,
     * et une seule se retélécharge :
     *
     *   * la copie d'un cours téléchargé — `remoteUrl` à côté d'elle ;
     *   * le fichier qu'un professeur a filmé et déposé, qui attend du
     *     réseau. C'est la SEULE copie de son travail.
     *
     * Effacer le second détruit un cours. La règle : on n'efface que ce
     * qu'on sait retrouver.
     */
    const copie = FichierLocal(
      id: 'telecharge',
      localPath: '/data/eduquali/cours-42.mp4',
      remoteUrl: 'https://videodelivery.net/abc/manifest.m3u8',
    );
    const depotEnAttente = FichierLocal(
      id: 'depose',
      localPath: '/storage/emulated/0/DCIM/mon-cours.mp4',
    );

    test('la copie d’un cours téléchargé part', () {
      expect(
        copiesAEffacer([copie, depotEnAttente]).map((f) => f.id),
        ['telecharge'],
      );
    });

    test('LE DÉPÔT D’UN PROFESSEUR RESTE', () {
      expect(
        gardesCarIrremplacables([copie, depotEnAttente]).map((f) => f.id),
        ['depose'],
      );
      expect(
        copiesAEffacer([depotEnAttente]),
        isEmpty,
        reason: 'une vidéo filmée et pas encore envoyée vient d’être détruite',
      );
    });

    test('une adresse distante vide ne compte pas pour une adresse', () {
      /*
       * `remoteUrl` arrive de la base, et une chaîne vide y passe aussi bien
       * qu'un nul : la colonne est `nullable()` mais rien n'interdit `''`.
       * Un test d'existence seul aurait laissé effacer un dépôt en attente
       * dont la colonne avait été écrite vide.
       */
      for (final vide in ['', '   ']) {
        expect(
          copiesAEffacer([
            FichierLocal(id: 'x', localPath: '/a.mp4', remoteUrl: vide),
          ]),
          isEmpty,
          reason: 'adresse « $vide » prise pour une vraie adresse',
        );
      }
    });

    test('les deux listes couvrent tout, et ne se recoupent pas', () {
      // Un fichier qui tomberait dans aucune des deux resterait sur le
      // téléphone sans que personne le sache ; dans les deux, il serait
      // effacé *et* annoncé comme gardé.
      final tous = [copie, depotEnAttente];
      final efface = copiesAEffacer(tous).map((f) => f.id).toSet();
      final garde = gardesCarIrremplacables(tous).map((f) => f.id).toSet();

      expect(efface.union(garde), tous.map((f) => f.id).toSet());
      expect(efface.intersection(garde), isEmpty);
    });
  });
}
