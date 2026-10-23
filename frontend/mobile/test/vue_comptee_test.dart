import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/domain/usecases/vue_comptee.dart';

/// Quand une lecture devient une vue.
///
/// --- Pourquoi ces épreuves comptent -------------------------------------
///
/// Le lot 6 paie 10 000 GNF pour 1 000 vues. Une vue est une unité de compte
/// monétaire, et chacune des erreurs possibles ici se paie :
///
///   - signalée à l'ouverture → un fil qui défile fabrique une vue par
///     vignette traversée ;
///   - fondée sur la position → une vue gratuite par glissement du doigt ;
///   - signalée à chaque battement → sept cents requêtes pour une heure de
///     cours, sur des données qui se paient au mégaoctet.
///
/// Aucune des trois ne lève. Toutes les trois donnent un nombre qui monte.
void main() {
  group('Trente secondes, et pas vingt-neuf', () {
    test('rien n’est signalé avant le seuil', () {
      final vue = VueComptee();
      for (var i = 1; i < seuilSecondes; i++) {
        expect(
          vue.battement(Duration(seconds: i)),
          isFalse,
          reason: 'une vue signalée à $i secondes serait payée',
        );
      }
      expect(vue.signalee, isFalse);
    });

    test('le battement qui franchit le seuil signale', () {
      /*
       * Trente et un battements d'une seconde, et non trente : le premier
       * pose le repère et n'ajoute rien — il n'a pas de précédent dont il
       * pourrait mesurer l'écart.
       *
       * Ce battement perdu est le prix de ne pas faire confiance à la
       * position. Il coûte un battement réel, soit deux cents millisecondes
       * dans le lecteur, et c'est ce que le dernier groupe vérifie.
       */
      final vue = VueComptee();
      for (var i = 0; i <= seuilSecondes; i++) {
        vue.battement(Duration(seconds: i));
      }
      expect(vue.signalee, isTrue);
      expect(vue.cumul.inSeconds, seuilSecondes);
    });

    test('ouvrir le lecteur ne signale rien', () {
      // Le premier battement n'a pas de précédent : il ne peut rien cumuler.
      // C'est ce qui empêche un fil de fabriquer une vue par vignette.
      final vue = VueComptee();
      expect(vue.battement(Duration.zero), isFalse);
      expect(vue.cumul, Duration.zero);
    });
  });

  group('Une seule fois', () {
    test('les battements suivants ne signalent plus', () {
      /*
       * Le serveur est rejouable, donc un deuxième appel ne compterait pas
       * deux fois. Mais une heure de cours fait sept cents battements, et
       * sept cents requêtes pour un seul chiffre sur une connexion guinéenne
       * se paient au mégaoctet.
       */
      final vue = VueComptee();
      var signals = 0;
      for (var i = 1; i <= 300; i++) {
        if (vue.battement(Duration(seconds: i))) signals++;
      }
      expect(signals, 1);
    });

    test('repartir remet tout à zéro', () {
      // Une autre vidéo, une autre vue.
      final vue = VueComptee();
      for (var i = 1; i <= seuilSecondes; i++) {
        vue.battement(Duration(seconds: i));
      }
      vue.repartir();
      expect(vue.signalee, isFalse);
      expect(vue.cumul, Duration.zero);
      expect(vue.battement(const Duration(seconds: 5)), isFalse);
    });
  });

  group('Tirer la barre ne fabrique pas de vue', () {
    test('un saut en avant n’ajoute qu’un battement', () {
      /*
       * C'est l'épreuve qui justifie tout le fichier. Avec la règle évidente
       * — « la position dépasse trente secondes » — ce test passerait en
       * comptant une vue, et une vue se paie.
       */
      final vue = VueComptee();
      vue.battement(Duration.zero);
      final signale = vue.battement(const Duration(minutes: 40));

      expect(
        signale,
        isFalse,
        reason: 'un glissement du doigt a suffi à fabriquer une vue',
      );
      expect(vue.cumul, battementMax);
    });

    test('trente sauts ne valent pas trente secondes', () {
      final vue = VueComptee();
      var position = Duration.zero;
      vue.battement(position);
      // Vingt-neuf sauts de dix minutes : vingt-neuf secondes cumulées.
      for (var i = 0; i < 29; i++) {
        position += const Duration(minutes: 10);
        expect(vue.battement(position), isFalse);
      }
      expect(vue.cumul, battementMax * 29);
    });

    test('un retour en arrière n’enlève rien, et n’ajoute rien', () {
      // On a bien passé ce temps devant la vidéo : le cumul le garde. Mais
      // revoir un passage ne le compte pas deux fois.
      final vue = VueComptee();
      vue.battement(const Duration(seconds: 10));
      vue.battement(const Duration(seconds: 10, milliseconds: 500));
      final avant = vue.cumul;

      vue.battement(const Duration(seconds: 2));
      expect(vue.cumul, avant);
    });
  });

  group('Le battement normal passe entier', () {
    test('un battement de deux cents millisecondes s’ajoute tel quel', () {
      /*
       * `battementMax` vaut une seconde, et le lecteur bat bien plus souvent.
       * Un plafond trop bas rallongerait les trente secondes comptées — il
       * faudrait regarder deux minutes pour en compter trente, et la vue
       * serait refusée à qui a regardé.
       */
      final vue = VueComptee();
      var position = Duration.zero;
      vue.battement(position);
      for (var i = 0; i < 150; i++) {
        position += const Duration(milliseconds: 200);
        vue.battement(position);
      }
      expect(vue.cumul, const Duration(seconds: 30));
      expect(vue.signalee, isTrue);
    });
  });
}
