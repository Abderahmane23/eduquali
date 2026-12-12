import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/data/remote/live_api.dart';

/// Un créneau est une paire (jour, plage), et quatre au plus.
///
/// --- Ce que le modèle d'avant laissait passer -----------------------------
///
/// `WD_18` signifie « lundi à vendredi, 18 h – 19 h 30 » — une plage pour
/// **cinq jours en bloc**. Un professeur qui cochait cette case s'engageait
/// donc sur cinq séances par semaine, et l'écran ne le disait nulle part. Il
/// ne pouvait pas non plus en choisir trois.
///
/// Et le plafond disait six : six cases pouvaient faire **trente séances**.
/// « Jusqu'à quatre créneaux » n'aurait rien voulu dire dans ce modèle.
///
/// --- Pourquoi un identifiant composite ------------------------------------
///
/// `'MON:WD_18'` plutôt que deux champs ou un objet, pour une raison de
/// migration : la colonne `live_courses.slot_ids` reste un tableau de
/// chaînes, la forme du JSON ne change pas, et **un identifiant nu garde son
/// sens**. Les cours déjà en ligne portent `['WD_18']` et continuent de
/// générer leurs séances — rien à migrer, rien à reprendre à la main.
void main() {
  final ecran = File(
    'lib/presentation/screens/live/publish_course_page.dart',
  ).readAsStringSync();

  /// La source sans ses commentaires : une règle citée en prose ne compte pas.
  String code(String dart) => dart
      .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '')
      .replaceAll(RegExp(r'^[ \t]*///?.*$', multiLine: true), '');

  group('Les sept jours', () {
    test('la semaine est nommée une fois, et dans le modèle', () {
      /*
       * Deux endroits en ont besoin : `LiveSlot.resume` et ce sélecteur.
       * Recopier la liste dans l'écran aurait donné deux tables de noms, et
       * celle qui ne sert qu'à l'affichage aurait fini par différer.
       */
      expect(LiveSlot.semaine, hasLength(7));
      expect(
        LiveSlot.semaine.map((j) => j.code),
        ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
        reason: 'l’ordre est celui de la semaine, lundi en premier',
      );
    });

    test('l’écran les parcourt tous, et ne filtre pas le dimanche', () {
      /*
       * Le dimanche n'a aucune plage. Le masquer laisserait un professeur le
       * chercher dans une liste de six jours et conclure à un bogue
       * d'affichage ; il s'affiche donc avec sa raison.
       *
       * `scheduling.test.ts` vérifie côté serveur que le dimanche est bien
       * vide : le jour où une plage lui est ajoutée, cette épreuve tombe et
       * l'écran la servira sans rien changer.
       */
      expect(code(ecran), contains('for (final jour in LiveSlot.semaine)'));
      expect(
        code(ecran),
        isNot(contains("!= 'SUN'")),
        reason: 'un jour est filtré : il disparaîtra sans explication',
      );
      expect(ecran, contains('Aucun créneau ce jour-là.'));
    });
  });

  group('Le plafond de quatre', () {
    test('il est nommé une fois', () {
      /*
       * Deux endroits l'emploient — le texte qui l'annonce et le refus qui
       * l'applique — et un plafond annoncé à quatre mais appliqué à cinq est
       * pire que pas de plafond.
       */
      expect(code(ecran), contains('static const _creneauxMax = 4'));
      expect(code(ecran), contains(r'jusqu’à $_creneauxMax créneaux'));
      expect(code(ecran), contains('_creneaux.length >= _creneauxMax'));
    });

    test('et le refus se dit au moment du geste', () {
      /*
       * Et non à l'envoi. Un formulaire qui accepte cinq cases puis refuse à
       * la fin fait recommencer, et on ne sait pas laquelle retirer.
       */
      final bascule = code(
        ecran,
      ).substring(code(ecran).indexOf('void _basculer('));
      final corps = bascule.substring(0, bascule.indexOf('\n  }'));
      expect(corps, contains('showSnackBar'));
      expect(corps, contains('Retirez-en un'));
    });
  });

  group('La forme envoyée au serveur', () {
    test('un créneau porte son jour', () {
      /*
       * `'MON:WD_18'`. Sans le jour, cocher le lundi créerait aussi les
       * quatre autres jours de la plage — et un professeur qui s'engage pour
       * une séance en tiendrait cinq.
       */
      expect(code(ecran), contains(r"'$jourCode:${plage.id}'"));
    });

    test('et c’est bien cet ensemble qui part', () {
      final publier = code(
        ecran,
      ).substring(code(ecran).indexOf('Future<void> _publier('));
      expect(publier, contains('slotIds: _creneaux.toList()'));
    });
  });

  group('Ce qui a été retiré, et doit le rester', () {
    test('plus de liste plate de cases à cocher', () {
      /*
       * Six lignes pleine largeur pour six plages. Avec sept jours, ça
       * faisait quarante-deux lignes — une page entière à faire défiler pour
       * choisir quatre choses.
       */
      expect(
        code(ecran),
        isNot(contains('CheckboxListTile')),
        reason: 'la liste plate est revenue : elle ne porte pas les jours',
      );
    });

    test('et « Créneaux en cours de lecture » ne couvre plus une erreur', () {
      /*
       * Le défaut du lot 1, signalé le 21/10 : « les créneaux restent en
       * cours de lecture et n'arrivent jamais ». `valueOrNull ?? const []`
       * écrasait l'erreur et le chargement dans la même liste vide, et
       * l'écran affichait un message d'attente pour un appel déjà échoué.
       */
      expect(code(ecran), contains('etatDesCreneaux.isLoading'));
      expect(code(ecran), contains('etatDesCreneaux.hasError'));
      expect(
        code(ecran),
        isNot(contains('liveSlotsProvider).valueOrNull ?? const []')),
        reason:
            'les trois états sont de nouveau confondus : une erreur '
            's’affichera comme une attente, éternellement',
      );
    });
  });
}
