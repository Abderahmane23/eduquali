import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Ce qu'un APK doit emporter pour ne pas être un APK muet.
///
/// =========================================================================
/// Le défaut, et il est arrivé deux fois
/// =========================================================================
///
/// `flutter build apk --release` produit un APK **parfaitement fonctionnel et
/// entièrement local** : `ACALIA_API`, `SUPABASE_URL` et `SUPABASE_ANON_KEY`
/// sont des `String.fromEnvironment`, vides si on ne passe pas les
/// `--dart-define`.
///
/// Et il n'y a **aucun symptôme**. L'application s'ouvre, les écrans se
/// remplissent avec le semis local, et seuls les comptes partagés, les groupes
/// et les cours en direct manquent — ce qu'on met sur le compte d'une base
/// vide.
///
///   * **04/10** : les APK 1.13.0 et 1.14.0 ont été construits sans aucun
///     define, livrés, et annoncés comme la version courante ;
///   * **30/10** : recommencé avec 1.23.1+27, en appelant `flutter build apk`
///     à la main au lieu de `tools/build_release.py`.
///
/// Le script existe pour retirer le choix. Cette épreuve existe pour que le
/// script ne perde pas un define en chemin — ce qui ne se verrait pas
/// davantage.
void main() {
  final script = File('tools/build_release.py').readAsStringSync();
  final constantes = File(
    'lib/core/constants/app_constants.dart',
  ).readAsStringSync();

  test('LE SCRIPT PASSE TOUT CE QUE L’APPLICATION LIT', () {
    /*
     * On lit les deux côtés plutôt qu'une liste écrite à la main : un define
     * ajouté aux constantes et oublié dans le script est exactement le défaut
     * qu'on garde, et une liste recopiée ici l'oublierait aussi.
     */
    final lus = {
      for (final m in RegExp(
        r"(?:String|bool|int)\.fromEnvironment\(\s*'([A-Z_]+)'",
      ).allMatches(constantes))
        m.group(1)!,
    };

    expect(
      lus.length,
      greaterThan(3),
      reason: 'le motif ne reconnaît plus les `fromEnvironment`',
    );

    final passes = {
      for (final m in RegExp(r'--dart-define=([A-Z_]+)=').allMatches(script))
        m.group(1)!,
    };

    expect(
      lus.difference(passes),
      isEmpty,
      reason:
          'ces valeurs sont lues par l’application et absentes du script de '
          'publication. Elles arriveront vides, et rien à l’écran ne le dira '
          '— c’est le défaut des APK 1.13.0 et 1.14.0.',
    );
  });

  test('et le code OTP hors ligne ne part pas par défaut', () {
    /*
     * `offlineOtpEnabled` vaut `true` par défaut, et son propre commentaire
     * dit « à désactiver pour toute version publiée ». Le script ne le passait
     * pas : chaque APK embarquait le contournement, avec `123456` en clair
     * dans un fichier qui se décompile.
     *
     * Le risque est borné — le code n'est accepté que si le Worker est
     * injoignable — mais borné n'est pas nul : un téléphone en mode avion
     * ouvre une session pour n'importe quel numéro.
     */
    expect(script, contains('--dart-define=OFFLINE_OTP='));
    expect(
      script,
      contains(
        "otp_hors_ligne = 'true' if '--otp-hors-ligne' in argv else 'false'",
      ),
      reason:
          'le défaut doit être `false` : un APK publiable ne contourne pas '
          'son propre SMS',
    );
  });

  test('et les clés qui ne doivent jamais y entrer sont refusées', () {
    /*
     * La clé `service_role` passe outre RLS ; la clé Gemini se facture. Un
     * APK circule par Bluetooth et se décompile en quelques minutes.
     *
     * Le script refuse de construire si la valeur lue ressemble à l'une
     * d'elles — un garde-fou contre une erreur de copie dans `backend/.env`,
     * qui est le chemin par lequel cela arriverait.
     */
    for (final interdite in [
      'SERVICE_ROLE',
      'GEMINI',
      'DJOMY',
      'LIVEKIT_API_SECRET',
    ]) {
      expect(
        script,
        contains(interdite),
        reason: 'le garde-fou ne nomme plus « $interdite »',
      );
    }
    expect(script, contains('Arret.'));
  });
}
