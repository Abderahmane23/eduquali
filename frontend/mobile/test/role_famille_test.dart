import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/presentation/controllers/onboarding_flow_controller.dart';

/// La carte « Élève ou étudiant » mène quelque part, des deux côtés.
///
/// --- Le défaut que ce fichier empêche ----------------------------------
///
/// « Parent d'élève » et « Universitaire » ont fusionné en une seule carte
/// le 18/10. Sa valeur, `FAMILY`, n'est pas un rôle : c'est la question
/// « Êtes-vous parent ? », posée juste après, qui la traduit en `PARENT` ou
/// `STUDENT`.
///
/// Le client web a été adapté le jour même. Le client mobile ne l'était
/// pas : `forRole('FAMILY')` rendait `null`, l'écran retournait en silence,
/// et le bouton « Continuer » ne faisait **rien**. Pas d'erreur, pas de
/// message — un parcours d'inscription qui s'arrête à la première page.
///
/// C'est la forme que prennent les pannes de ce projet, et c'est pourquoi
/// ce contrôle lit le JSON partagé plutôt qu'une liste écrite ici : une
/// cinquième carte ajoutée dans `shared/onboarding/intro.json` doit faire
/// échouer ce test, pas disparaître.
void main() {
  final intro =
      jsonDecode(File('assets/onboarding/intro.json').readAsStringSync())
          as Map<String, dynamic>;

  List<Map<String, dynamic>> etapes() => [
    for (final section in intro['sections'] as List)
      for (final etape in (section as Map<String, dynamic>)['steps'] as List)
        etape as Map<String, dynamic>,
  ];

  test('chaque carte proposée mène à un parcours', () {
    final cartes = [
      for (final etape in etapes())
        if (etape['type'] == 'role_select')
          for (final option in (etape['options'] as List? ?? const []))
            (option as Map<String, dynamic>)['value'] as String,
    ];

    expect(cartes, isNotEmpty, reason: 'aucune carte dans intro.json');

    for (final carte in cartes) {
      // On passe par `roleReel`, exactement comme l'écran.
      final reel = OnboardingAudience.roleReel({
        'role': carte,
        'is_parent': 'no',
      });
      expect(
        OnboardingAudience.forRole(reel),
        isNotNull,
        reason: '« $carte » est proposée mais ne mène à aucun parcours',
      );
    }
  });

  test('la carte FAMILY mène au parcours élève', () {
    /*
     * Elle menait a deux parcours jusqu'au 30/10.
     *
     * `FAMILY` est le mot de la carte ; derriere, la question « Etes-vous
     * parent ? » departageait `PARENT` et `STUDENT`. Le role parent a
     * disparu — « aucun parent n'utilisera l'application » — donc la
     * question n'avait plus qu'une reponse, et une question a reponse
     * unique est une page de plus a franchir pour rien.
     *
     * Ce que cette epreuve garde est inchange : la carte doit mener
     * quelque part. C'est elle qui avait signale que `forRole('FAMILY')`
     * rendait `null` et que « Continuer » ne faisait rien.
     */
    expect(OnboardingAudience.roleReel({'role': 'FAMILY'}), 'STUDENT');
    expect(
      OnboardingAudience.forRole(
        OnboardingAudience.roleReel({'role': 'FAMILY'}),
      ),
      isNotNull,
      reason: 'la carte FAMILY ne mène à aucun parcours',
    );
  });

  test('la carte « Parent » ouvre le même compte élève (19/12)', () {
    // Un parent ne se reconnaissait pas dans « Élève ou étudiant ». La carte
    // est revenue, sans rôle à elle : le compte est au nom de l'enfant.
    expect(OnboardingAudience.roleReel({'role': 'FAMILY_PARENT'}), 'STUDENT');
  });

  test('la question « Êtes-vous parent ? » ne revient pas', () {
    // Une resynchronisation depuis une sauvegarde la ferait reapparaitre,
    // et elle poserait une question dont les deux reponses mènent au meme
    // endroit.
    final question = etapes().firstWhere(
      (e) => e['id'] == 'is_parent',
      orElse: () => <String, dynamic>{},
    );
    expect(question, isEmpty);
  });

  /// Les écrans de promesse ont été retirés le 18/10 : on vérifie qu'ils ne
  /// reviennent pas par une resynchronisation.
  test('le parcours commence par une question, pas par une promesse', () {
    final promesses = [
      for (final etape in etapes())
        if (etape['type'] == 'statement') etape['id'] as String,
    ];
    expect(
      promesses,
      isEmpty,
      reason:
          'écrans de promesse revenus dans intro.json : '
          '${promesses.join(', ')}',
    );
  });
}
