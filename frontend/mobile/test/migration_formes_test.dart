// Une étape ancienne ne recrée pas une table dont la forme a changé après.
//
// =========================================================================
// Le plantage au lancement de l'APK 1.24.0+29 (31/10)
// =========================================================================
//
// `TableMigration(x)` recrée `x` **à la forme d'aujourd'hui**, puis recopie
// colonne par colonne **par nom**. Tant que la forme ne bouge pas, c'est
// sans danger. Dès qu'une colonne est renommée, toute étape antérieure qui
// recrée cette table demande la colonne neuve à la table ancienne :
//
//     no such column: "student_id"
//     INSERT INTO tmp_for_copy_conversations (…, "student_id", …)
//       SELECT …, "student_id", … FROM "conversations"
//
// La v32 a renommé `parent_id` en `student_id` sur quatre tables et
// `parents` en `students`. Deux étapes anciennes les recréaient encore :
// la v22 (`conversations`) et la v31 (cinq d'entre elles). L'application
// ne s'ouvrait plus sur tout téléphone venant d'avant la v31.
//
// --- Pourquoi la suite ne l'a pas vu ------------------------------------
//
// `migration_v31_test.dart` part d'une v30 et s'arrête à la v31 ; rien ne
// partait d'une version ancienne pour aller jusqu'à aujourd'hui. Et une
// base d'épreuve neuve est créée par `onCreate`, donc déjà à la forme du
// jour : la migration n'y tourne pas du tout.
//
// `migration_v32_test.dart` couvre désormais le chemin v30 → v32. Ce
// fichier-ci couvre la **règle**, pour les renommages à venir : il lit le
// code au lieu de monter une base, donc il attrape aussi les tables qu'on
// n'aurait pas pensé à mettre dans une épreuve.
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  final source = File(
    'lib/data/local/database/app_database.dart',
  ).readAsStringSync();

  /// Les tables dont une colonne a été renommée, et la version qui l'a
  /// fait. Toute étape **antérieure** à cette version ne doit pas les
  /// recréer.
  const renommees = <String, int>{
    'students': 32,
    'conversations': 32,
    'tutoringRequests': 32,
    'coursePurchases': 32,
    'workContracts': 32,
  };

  test('aucune étape ancienne ne recrée une table renommée depuis', () {
    // Le code découpé par étape : `if (from < N) { … }`.
    final etapes = <int, String>{};
    final bornes = RegExp(r'if \(from < (\d+)\) \{').allMatches(source).toList();
    for (var i = 0; i < bornes.length; i++) {
      final debut = bornes[i].end;
      final fin = i + 1 < bornes.length ? bornes[i + 1].start : source.length;
      etapes[int.parse(bornes[i].group(1)!)] = source.substring(debut, fin);
    }

    // Le compte protège le test : sans étape lue, il ne juge rien.
    expect(etapes.length, greaterThan(25), reason: 'les étapes n’ont pas été lues');

    final fautes = <String>[];
    for (final etape in etapes.entries) {
      // Les commentaires nomment ces tables pour expliquer justement
      // pourquoi elles n'y sont plus : les retirer avant de juger.
      final code = etape.value
          .replaceAll(RegExp(r'/\*[\s\S]*?\*/'), ' ')
          .replaceAll(RegExp(r'//[^\n]*'), ' ');

      for (final t in renommees.entries) {
        if (etape.key >= t.value) continue;
        // `TableMigration(x)` ou `x,` dans une liste passée à `alterTable`.
        final recreee =
            RegExp('TableMigration\\(\\s*${t.key}\\b').hasMatch(code) ||
            (code.contains('alterTable') &&
                RegExp('^\\s*${t.key},\\s*\$', multiLine: true).hasMatch(code));
        if (recreee) {
          fautes.add(
            'v${etape.key} recrée « ${t.key} », renommée en v${t.value}',
          );
        }
      }
    }

    expect(
      fautes,
      isEmpty,
      reason:
          'ces étapes recréent une table à la forme d’aujourd’hui alors '
          'qu’une de ses colonnes a été renommée plus tard : la copie '
          'demandera la colonne neuve à la table ancienne, et '
          'l’application ne s’ouvrira plus.\n${fautes.join('\n')}',
    );
  });

  test('le garde-fou voit une étape fautive', () {
    // Une règle qu'on n'a pas vue refuser ne protège de rien.
    const fautif = '''
      if (from < 22) {
        await m.alterTable(TableMigration(conversations));
      }
      if (from < 32) {
      }
    ''';
    final bornes = RegExp(r'if \(from < (\d+)\) \{').allMatches(fautif).toList();
    final premier = fautif.substring(bornes.first.end, bornes[1].start);
    expect(
      RegExp('TableMigration\\(\\s*conversations\\b').hasMatch(premier),
      isTrue,
    );
  });
}
