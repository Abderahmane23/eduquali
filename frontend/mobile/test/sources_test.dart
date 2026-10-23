import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Où chaque donnée vit — la règle de `lib/data/SOURCES.md`, gardée.
///
/// --- Pourquoi ce fichier existe -------------------------------------------
///
/// Le moteur de synchronisation est à moitié construit : la montée marche,
/// la descente est un bouchon — `GET /sync/pull` lit `sync_events`, et rien
/// n'écrit jamais dans cette table.
///
/// Chaque domaine nouveau a donc heurté le même mur et pris le même détour :
/// un client HTTP à lui. Sept fois, sans que la décision soit écrite une
/// seule fois. Le huitième — le catalogue — a révélé le prix : un cours
/// publié depuis le site n'arrivait **jamais** sur un téléphone, et l'inverse
/// non plus. Chaque côté montrait une liste, et elle avait l'air complète.
///
/// Ces épreuves ne vérifient pas un comportement : elles vérifient qu'une
/// décision d'architecture est encore écrite, et qu'elle est encore vraie.
/// C'est le seul moyen qu'un neuvième domaine ne soit pas une neuvième
/// improvisation.
void main() {
  final page = File('lib/data/SOURCES.md').readAsStringSync();

  List<String> fichiersDe(String dossier, String suffixe) =>
      Directory(dossier)
          .listSync()
          .whereType<File>()
          .map((f) => f.path.split(RegExp(r'[/\\]')).last)
          .where((n) => n.endsWith(suffixe))
          .toList()
        ..sort();

  group('La page existe, et elle est à jour', () {
    test('elle porte les trois lignes de la règle', () {
      // Si quelqu'un la vide ou la réécrit sans elles, les épreuves qui
      // suivent garderaient une page qui ne dit plus rien.
      expect(page, contains('seule source de vérité'));
      expect(page, contains('Rien ne se lit aux deux endroits'));
    });

    test('chaque module réseau y est décrit', () {
      /*
       * Dans ce sens : un client HTTP ajouté sans ligne dans la page est
       * exactement ce qui s'est passé sept fois. Le neuvième devra écrire
       * pourquoi il passe par le serveur — c'est la question à laquelle il
       * faut savoir répondre, et une ligne de code ne la pose pas.
       */
      final modules = fichiersDe('lib/data/remote', '_api.dart');
      expect(modules, isNotEmpty, reason: 'aucun module réseau trouvé');

      final absents = [
        for (final module in modules)
          // `sync_api` est le moteur lui-même, pas un domaine : la page en
          // parle en prose, pas dans le tableau.
          if (module != 'sync_api.dart' &&
              module != 'supabase_auth_api.dart' &&
              !page.contains(module))
            module,
      ];
      expect(
        absents,
        isEmpty,
        reason:
            'ces modules lisent le serveur sans que SOURCES.md dise '
            'pourquoi. Inscrivez-les, avec leur raison.',
      );
    });

    test('chaque dépôt local y est décrit', () {
      // Dans l'autre sens : un dépôt local ajouté sans raison écrite finira
      // par doubler un module réseau, et les deux différeront.
      final depots = fichiersDe('lib/data/repositories', '_repository.dart');
      expect(depots, isNotEmpty);

      final absents = [
        for (final depot in depots)
          // Ceux-ci ne portent pas de donnée métier : l'un ouvre une
          // session, l'autre lit l'état d'un dossier déjà en base.
          if (depot != 'auth_repository.dart' &&
              depot != 'verification_repository.dart' &&
              !page.contains(depot.replaceAll('.dart', '')))
            depot,
      ];
      expect(
        absents,
        isEmpty,
        reason:
            'ces dépôts gardent des données en local sans que SOURCES.md '
            'dise pourquoi elles doivent y être',
      );
    });
  });

  group('La descente est toujours un bouchon', () {
    /*
     * Toute la règle en dépend. Le jour où `sync_events` sera rempli, ces
     * épreuves lèveront — et ce sera juste : il faudra relire la page et
     * décider ce qui redevient local.
     */
    final sync = File(
      '../../backend/api/_lib/sync.ts',
    ).readAsStringSync();
    final worker = File(
      '../../backend/api/[[...route]].ts',
    ).readAsStringSync();

    test('rien n’écrit dans sync_events', () {
      final ecritures = RegExp(
        r"from\('sync_events'\)\s*\n?\s*\.(insert|upsert|update)",
      ).allMatches(worker);
      expect(
        ecritures,
        isEmpty,
        reason:
            'le serveur alimente désormais la descente : relisez '
            'SOURCES.md, parce que des domaines peuvent redevenir locaux',
      );

      final declencheurs = Directory('../../backend/supabase/migrations')
          .listSync()
          .whereType<File>()
          .where((f) => f.path.endsWith('.sql'))
          .where((f) => f.readAsStringSync().contains('sync_events'))
          .map((f) => f.path.split(RegExp(r'[/\\]')).last)
          .toList();
      // 0001 la crée, 0002 l'ouvre en lecture. Aucune autre ne doit y
      // écrire sans qu'on relise cette page.
      expect(
        declencheurs,
        ['0001_schema.sql', '0002_rls.sql'],
        reason:
            'une migration touche sync_events : si elle la remplit, la '
            'règle de SOURCES.md change',
      );
    });

    test('video_courses ne se synchronise pas', () {
      /*
       * C'est le fait qui a rendu les deux catalogues disjoints. S'il change,
       * le catalogue a deux sources — la locale et le HTTP — et elles
       * différeront.
       */
      expect(
        sync.contains("table: 'video_courses'"),
        isFalse,
        reason:
            'le catalogue aurait alors deux sources : la base locale et '
            '/courses. C’est exactement le défaut corrigé le 23/10.',
      );
    });
  });

  group('Rien ne se lit aux deux endroits', () {
    test('la vitrine ne vient que du serveur', () {
      /*
       * `video_courses_repository` reste : il sert les **brouillons** d'un
       * professeur, écrits sur cet appareil. Ce qu'il ne doit plus servir,
       * c'est la vitrine — `published()`, qui est ce que lisait le catalogue
       * d'une famille.
       *
       * L'épreuve lit les écrans : un fournisseur de vitrine qui repasse par
       * le dépôt local ramènerait la divergence sans bruit.
       */
      final providers = File(
        'lib/presentation/providers/feature_providers.dart',
      ).readAsStringSync().replaceAll(RegExp(r'/\*[\s\S]*?\*/'), '');

      /*
       * `indexOf('videoCatalogProvider')` tombait sur la PREMIÈRE mention —
       * une ligne qui l'invalide, quatre-vingts lignes au-dessus de sa
       * déclaration — et la tranche jusqu'au prochain `});` n'atteignait
       * donc jamais le corps. L'épreuve passait sur le défaut qu'elle
       * visait, et ce n'est pas la première fois dans ce dépôt.
       *
       * On ancre sur `final <nom> =`, qui ne désigne qu'un endroit.
       */
      final declaration = providers.indexOf(
        'final videoCatalogProvider =',
      );
      expect(
        declaration,
        greaterThan(-1),
        reason: 'la déclaration de la vitrine a été renommée',
      );
      final fin = providers.indexOf('\n});', declaration);
      final corps = providers.substring(
        declaration,
        fin == -1 ? providers.length : fin,
      );

      expect(
        corps,
        isNot(contains('.published(')),
        reason:
            'la vitrine relit la base locale : un cours publié depuis le '
            'site n’y sera jamais',
      );
    });
  });
}
