import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/presentation/screens/onboarding/onboarding_steps.dart';

/// « 620 12 12 12 » à l'écran, neuf chiffres en base.
///
/// --- Les deux formes, et pourquoi les confondre coûte cher --------------
///
/// Ce qu'on **voit** porte des espaces : c'est ainsi qu'un numéro guinéen
/// s'imprime et se dicte, trois chiffres puis trois paires. Ce qu'on **garde**
/// n'en porte aucun : `profiles.phone` ne contient que les neuf chiffres, et
/// la migration 0054 l'impose par contrainte.
///
/// Les mélanger a produit sept formes différentes dans la colonne — avec
/// indicatif, sans, avec espaces, sans. Conséquence : la même personne pouvait
/// obtenir **deux comptes** selon sa façon de taper, ce que
/// `shared/identite/numeros.json` existe précisément pour empêcher.
///
/// --- Pourquoi lire le fichier partagé -----------------------------------
///
/// Le groupage 3+2+2+2 est écrit dans `shared/identite/numeros.json`, que les
/// deux clients lisent. Recopier « 3, 2, 2, 2 » dans cette épreuve en ferait
/// une seconde vérité : le jour où le fichier change, l'épreuve continuerait
/// de valider l'ancien découpage.
void main() {
  final fixture =
      jsonDecode(File('../../shared/identite/numeros.json').readAsStringSync())
          as Map<String, dynamic>;

  final affichage = fixture['affichage'] as Map<String, dynamic>;

  group('la mise en forme du numéro', () {
    testWidgets('AFFICHE LE NUMÉRO COMME LE FICHIER PARTAGÉ LE DIT', (
      tester,
    ) async {
      /*
       * L'épreuve qui compte : on tape les neuf chiffres, un par un, et on
       * lit ce que le champ montre.
       *
       * Chiffre par chiffre et non d'un coup : c'est ainsi qu'on remplit un
       * champ, et c'est pendant la frappe que les deux défauts classiques
       * apparaissent — l'espace qui ne s'insère pas, et le curseur qui
       * recule à chaque insertion.
       */
      final national = affichage['national'] as String;
      final attendu = affichage['espace'] as String;

      String? sorti;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: ChampNumero(
              label: 'Votre numéro',
              value: null,
              onChanged: (valeur) => sorti = valeur,
            ),
          ),
        ),
      );

      for (final chiffre in national.split('')) {
        final champ = find.byType(TextField);
        final actuel = tester.widget<TextField>(champ).controller!.text;
        await tester.enterText(champ, '$actuel$chiffre');
        await tester.pump();
      }

      final controleur = tester
          .widget<TextField>(find.byType(TextField))
          .controller!;

      expect(
        controleur.text,
        attendu,
        reason: 'le champ doit montrer le numéro groupé, comme on le dicte',
      );

      expect(
        sorti,
        national,
        reason:
            'ce qui SORT du champ doit être les neuf chiffres : l’affichage '
            'ne doit jamais atteindre la base, où la contrainte 0054 le '
            'refuserait',
      );
    });

    /*
     * --- Il n'y a PAS d'épreuve sur la position du curseur ---------------
     *
     * Il y en a eu deux, et les deux étaient **vertes avec le code cassé**.
     *
     * La première utilisait `tester.enterText`, qui repose le curseur à la
     * fin après coup. La seconde passait par `updateEditingValue`, au plus
     * près d'une vraie frappe — verte elle aussi : `EditableText` réconcilie
     * la sélection lui-même, donc poser `controleur.text = …` ou
     * `controleur.value = …` avec une position explicite donne le même
     * résultat observable.
     *
     * Vérifié dans les deux sens en cassant le code exprès.
     *
     * La position explicite reste écrite dans `ChampNumero` : elle ne coûte
     * rien et dit l'intention. Mais **aucune épreuve ne la garde**, et il
     * vaut mieux l'écrire ici que laisser croire le contraire — un contrôle
     * qui ne peut pas échouer est pire que pas de contrôle, parce qu'on
     * cesse de regarder.
     */

    testWidgets('et rien au-delà de neuf chiffres n’entre', (tester) async {
      // Le champ est borné : laisser taper plus laisse croire qu'un numéro
      // étranger passerait, alors que la contrainte le refuse.
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: ChampNumero(
              label: 'Votre numéro',
              value: null,
              onChanged: (_) {},
            ),
          ),
        ),
      );

      await tester.enterText(find.byType(TextField), '6201212123333');
      await tester.pump();

      final controleur = tester
          .widget<TextField>(find.byType(TextField))
          .controller!;
      expect(controleur.text.replaceAll(' ', '').length, 9);
    });

    test('le fichier partagé porte bien la règle', () {
      /*
       * Un garde-fou sur le garde : si `affichage` disparaissait du fichier,
       * les épreuves ci-dessus liraient `null` et échoueraient pour une
       * raison introuvable.
       */
      expect(affichage['prefixe'], '+224');
      expect(affichage['groupes'], [3, 2, 2, 2]);
      expect((affichage['national'] as String).length, 9);
      expect(affichage['espace'], '620 12 12 12');
    });
  });
}
