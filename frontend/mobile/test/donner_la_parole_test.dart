import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Donner la parole, pendant un cours en direct (16/12).
///
/// Le bouton publiait un message `floor` que personne ne lisait, et le jeton
/// de l'élève lui interdisait de toute façon de publier : il levait la main et
/// restait muet. Le serveur change maintenant ses droits dans LiveKit.
void main() {
  final page = File(
    'lib/presentation/screens/live/live_room_page.dart',
  ).readAsStringSync();
  final api = File('lib/data/remote/live_api.dart').readAsStringSync();

  test('le professeur passe par le serveur, plus par un message', () {
    expect(page, isNot(contains("'type': 'floor'")));
    expect(page, contains('_changerLaParole(identity, donnee: true)'));
    expect(api, contains("/parole'"));
  });

  test('l’élève l’apprend par ses droits, et allume son micro lui-même', () {
    expect(page, contains('ParticipantPermissionsUpdatedEvent('));
    final reception = page.substring(
      page.indexOf('case ParticipantPermissionsUpdatedEvent('),
      page.indexOf('default:', page.indexOf('case ParticipantPermissionsUpdatedEvent(')),
    );
    // Recevoir la parole n'allume rien : c'est « Parler » qui le fait.
    expect(reception, isNot(contains('setMicrophoneEnabled')));
    expect(page, contains("const Text('Parler')"));
  });

  test('le professeur la reprend, l’élève peut la rendre', () {
    expect(page, contains("const Text('Reprendre la parole')"));
    expect(page, contains("const Text('Rendre la parole')"));
    expect(page, contains('parole(widget.sessionId, local.identity, donnee: false)'));
  });

  test('l’élève sait que sa voix sera enregistrée', () {
    expect(page, contains('Votre voix sera dans l’enregistrement de la séance.'));
  });
}
