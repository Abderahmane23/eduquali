import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/domain/usecases/direct_rules.dart';

/// « Je suis en direct lundi, mardi… »
///
/// La phrase se lit sur la fiche publique, donc sur l'écran qu'une famille
/// ouvre avant de décider. C'est le genre de texte qui se casse sans bruit :
/// une virgule en trop, un « et » qui manque, un singulier sur trois jours.
/// Rien de tout cela ne lève d'erreur — cela se lit mal, et personne ne le
/// voit tant qu'on ne regarde pas la fiche.
void main() {
  group('La phrase des directs', () {
    test('un seul jour n’a ni virgule ni « et »', () {
      expect(
        DirectRules.phrase(['WED'], 1),
        'Je suis en direct mercredi — 1 séance par semaine.',
      );
    });

    test('deux jours prennent « et », jamais de virgule', () {
      expect(
        DirectRules.phrase(['MON', 'WED'], 2),
        'Je suis en direct lundi et mercredi — 2 séances par semaine.',
      );
    });

    test('trois jours prennent des virgules, puis « et »', () {
      expect(
        DirectRules.phrase(['MON', 'TUE', 'THU'], 3),
        'Je suis en direct lundi, mardi et jeudi — 3 séances par semaine.',
      );
    });

    test('l’ordre de la semaine, jamais celui des clics', () {
      // Coché samedi puis lundi, la fiche dit quand même « lundi et samedi ».
      // Une phrase qui commence par samedi se lit comme une faute de saisie.
      expect(
        DirectRules.phrase(['SAT', 'MON'], 2),
        'Je suis en direct lundi et samedi — 2 séances par semaine.',
      );
    });

    test('une séance reste au singulier', () {
      // « 1 séances » est la faute qu'on lit sur la moitié des produits.
      expect(DirectRules.phrase(['MON'], 1), contains('1 séance par'));
      expect(DirectRules.phrase(['MON'], 1), isNot(contains('1 séances')));
    });

    test('sans nombre de séances, la phrase s’arrête aux jours', () {
      // L'étape est facultative : passée, la colonne reste `null`. Annoncer
      // « 0 séance par semaine » serait pire que n'en pas parler.
      expect(
        DirectRules.phrase(['MON', 'FRI'], null),
        'Je suis en direct lundi et vendredi.',
      );
      expect(DirectRules.phrase(['MON'], 0), 'Je suis en direct lundi.');
    });

    test('sans jours, il n’y a rien à annoncer', () {
      // Le compte seul n'aide personne à se libérer : « 3 séances par
      // semaine » sans savoir lesquelles ne dit rien.
      expect(DirectRules.phrase(const [], 3), isNull);
      expect(DirectRules.phrase(const [], null), isNull);
    });

    test('un code inconnu est ignoré, pas affiché', () {
      // Une inscription d'avant, ou une ligne abîmée par une synchronisation.
      // Écrire « Je suis en direct MON_FRI » sur une fiche publique est pire
      // que de taire le jour.
      expect(
        DirectRules.phrase(['MON', 'MON_FRI', 'XXX'], 1),
        'Je suis en direct lundi — 1 séance par semaine.',
      );
      expect(DirectRules.phrase(['MON_FRI'], 2), isNull);
    });

    test('les sept jours tiennent dans une phrase lisible', () {
      expect(
        DirectRules.phrase([
          'SUN',
          'SAT',
          'FRI',
          'THU',
          'WED',
          'TUE',
          'MON',
        ], 7),
        'Je suis en direct lundi, mardi, mercredi, jeudi, vendredi, samedi '
        'et dimanche — 7 séances par semaine.',
      );
    });
  });
}
