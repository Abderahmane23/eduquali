import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:veriprof/presentation/screens/live/teacher_live_page.dart';

/// Choisir la séance dont on lit la classe.
///
/// --- Le manque ------------------------------------------------------------
///
/// `/live/teacher/sessions` rend jusqu'à **dix** séances à venir. L'écran n'en
/// montrait qu'une : celle qu'on peut ouvrir maintenant, sinon la prochaine.
/// Aucun chemin ne menait aux autres.
///
/// Un professeur qui tient quatre créneaux par semaine ne pouvait donc pas
/// savoir combien de places étaient vendues pour samedi, ni prévenir ces
/// familles. Et rien ne le lui disait : l'écran n'était pas en panne, il
/// répondait sur une seule séance comme s'il n'y en avait qu'une.
void main() {
  // `Fmt.time` passe par `intl` : sans les donnees de la locale, il leve.
  TestWidgetsFlutterBinding.ensureInitialized();
  initializeDateFormatting('fr');

  group('Le libellé d’une pastille', () {
    /// Un jeudi, 14 h. Toutes les épreuves partent d'ici.
    final maintenant = DateTime(2026, 11, 5, 14);

    test('aujourd’hui se nomme, et porte son heure', () {
      expect(
        libelleDeSeance(DateTime(2026, 11, 5, 16), maintenant),
        'Aujourd’hui 16 h 00',
      );
    });

    test('demain se nomme', () {
      expect(
        libelleDeSeance(DateTime(2026, 11, 6, 16), maintenant),
        'Demain 16 h 00',
      );
    });

    test('le jour civil décide, et non les heures écoulées', () {
      /*
       * **La frontière qui compte.** Une séance demain à 8 h, vue à 23 h ce
       * soir, est à neuf heures d'ici. Un calcul en heures écoulées la dirait
       * « Aujourd'hui » — et un professeur qui lit « Aujourd'hui 08 h 00 » à
       * 23 h ne comprend pas qu'il parle de demain matin.
       */
      final tard = DateTime(2026, 11, 5, 23);
      expect(libelleDeSeance(DateTime(2026, 11, 6, 8), tard), 'Demain 08 h 00');
    });

    test('les six jours suivants portent le nom du jour', () {
      // Samedi, dans deux jours.
      expect(
        libelleDeSeance(DateTime(2026, 11, 7, 16), maintenant),
        'Sam. 16 h 00',
      );
      // Le sixième jour — mercredi prochain — est le dernier à le porter.
      expect(
        libelleDeSeance(DateTime(2026, 11, 11, 9), maintenant),
        'Mer. 09 h 00',
      );
    });

    test('au septième jour la date reprend sa place', () {
      /*
       * **L'autre frontière.** Au septième jour le nom se répète : « Jeu. »
       * désignerait aussi bien aujourd'hui que dans une semaine. Un professeur
       * qui lit « Jeu. 16 h 00 » d'une séance dans sept jours la croit
       * imminente — et rate la vraie.
       */
      final libelle = libelleDeSeance(DateTime(2026, 11, 12, 16), maintenant);
      expect(libelle, isNot(contains('Jeu')));
      expect(libelle, contains('16 h 00'));
      expect(
        libelle,
        matches(RegExp(r'\d{2}/\d{2}')),
        reason: 'au-delà d’une semaine, la pastille doit porter une date',
      );
    });

    test('et une séance passée garde une date, pas un nom de jour', () {
      // Le serveur rend celles d'il y a jusqu'à quatre heures : elles peuvent
      // encore attendre un retardataire.
      expect(
        libelleDeSeance(DateTime(2026, 11, 5, 11), maintenant),
        'Aujourd’hui 11 h 00',
      );
      // Mais une séance d'hier — si elle arrivait — ne doit pas se dire
      // « Demain ». `inDays` vaut alors -1, et c'est la date qui sort.
      final hier = libelleDeSeance(DateTime(2026, 11, 4, 16), maintenant);
      expect(hier, isNot(contains('Demain')));
      expect(hier, matches(RegExp(r'\d{2}/\d{2}')));
    });
  });

  group('Ce que l’écran doit faire du choix', () {
    final page = File(
      'lib/presentation/screens/live/teacher_live_page.dart',
    ).readAsStringSync();

    test('la liste entière est gardée, pas seulement l’élue', () {
      expect(page, contains('List<TeacherSession> _seances'));
      expect(
        page,
        contains('_seances = seances'),
        reason:
            'le chargement ne garde qu’une séance : les autres pastilles ne '
            'peuvent pas exister',
      );
    });

    test('changer de séance vide la classe AVANT de relire', () {
      /*
       * **L'épreuve qui compte.** Garder l'ancienne classe le temps de la
       * requête afficherait les élèves de samedi sous le titre de jeudi.
       *
       * Ce serait faux, personne ne le verrait — l'écran a l'air de marcher —
       * et le bouton « Prévenir tout le monde » partirait vers les mauvaises
       * familles. C'est la seule chose de ce point qui peut faire du mal.
       */
      final choisir = page.substring(
        page.indexOf('Future<void> _choisir('),
        page.indexOf('Future<void> _relireClasse('),
      );

      final vide = choisir.indexOf('_classe = null');
      final relit = choisir.indexOf('_relireClasse');

      expect(
        vide,
        isNonNegative,
        reason:
            'la classe de la séance précédente reste affichée pendant la '
            'lecture de la nouvelle : les prénoms ne correspondent plus au '
            'titre, et « Prévenir tout le monde » vise les mauvaises familles',
      );
      expect(
        vide,
        lessThan(relit),
        reason: 'la classe est vidée après la relecture, donc trop tard',
      );
    });

    test('et rechoisir la même séance ne relit rien', () {
      // Sans cette sortie, appuyer sur la pastille déjà active ferait
      // clignoter la liste pour rien — vingt fois pendant un cours, puisque
      // le rafraîchissement périodique passe par le même état.
      expect(page, contains('if (seance.id == _choisie?.id) return;'));
    });

    test('le sélecteur n’apparaît qu’avec un choix à faire', () {
      /*
       * Une rangée d'une seule pastille se lit comme un filtre qui ne filtre
       * rien, et prend la hauteur qui revient à la liste des élèves.
       */
      expect(page, contains('if (_seances.length > 1)'));
    });
  });
}
