import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/presentation/screens/live/live_chat_overlay.dart';

/// Un message du direct se croit sur son jeton, pas sur parole (16/12).
void main() {
  test('UN ÉLÈVE NE PEUT PAS SE FAIRE PASSER POUR LE PROFESSEUR', () {
    final faux = messageDeSalle(
      {'type': 'chat', 'text': 'Cours annulé', 'from': 'Mamadou', 'teacher': true},
      identite: 'place-1',
      nom: 'Aïssatou Bah',
    )!;
    expect(faux.author, 'Aïssatou');
    expect(faux.fromTeacher, isFalse);

    final vrai = messageDeSalle(
      {'type': 'chat', 'text': 'Page 12'},
      identite: 'prof-t1',
      nom: 'Mamadou',
    )!;
    expect(vrai.fromTeacher, isTrue);
  });

  test('vide, trop long, ou sans expéditeur', () {
    expect(messageDeSalle({'text': '  '}, identite: 'place-1'), isNull);
    expect(messageDeSalle({'text': 3}, identite: 'place-1'), isNull);
    expect(messageDeSalle({'text': 'x'}, identite: null), isNull);
    expect(
      messageDeSalle({'text': 'a' * 900}, identite: 'place-1')!.text.length,
      200,
    );
    expect(messageDeSalle({'text': 'x'}, identite: 'place-1')!.author, 'Un élève');
  });

  test('SEUL LE PROFESSEUR OUVRE UN POINT DE CONTRÔLE', () {
    final salle = File(
      'lib/presentation/screens/live/live_room_page.dart',
    ).readAsStringSync();
    final garde = salle.indexOf("if (expediteur?.startsWith('prof-') != true) return;");
    expect(garde, greaterThan(-1));
    expect(garde, lessThan(salle.indexOf("type == 'checkpoint' &&")));
  });
}
