import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/domain/usecases/ressource.dart';

/// Le dépôt d'une vidéo ou d'une ressource.
///
/// A1 et A3 de la liste du 07/12. Ce qui est tenu ici n'est pas la mise en
/// page du formulaire, c'est **ce qui part au serveur** — et trois endroits
/// le décident : ce module, son jumeau TypeScript, et la revalidation du
/// serveur. Une règle écrite dans un seul des trois est une règle que les
/// deux autres contredisent.
void main() {
  const complet = BrouillonRessource(
    titre: 'Les fonctions affines',
    description: 'Définition, représentation, et quatre exercices corrigés.',
    subjectId: 'maths',
    cheminLocal: '/data/cours-42.mp4',
  );

  group('A3 — ce qui est obligatoire, et ce qui ne l’est pas', () {
    test('TITRE, MATIÈRE ET DESCRIPTION SONT EXIGÉS', () {
      final manques = ceQuiManque(const BrouillonRessource());
      for (final champ in champsObligatoires) {
        expect(
          manques.containsKey(champ),
          isTrue,
          reason: '$champ n’est plus exigé',
        );
      }
    });

    test('LE CHAPITRE ET LE NIVEAU NE LE SONT PAS', () {
      /*
       * A3 le dit explicitement, et les deux ont une raison distincte :
       *
       *   * le chapitre absent veut dire « dans ma bibliothèque » — c'est ce
       *     qui permet à A4 de rattacher une ressource existante à une
       *     séance ;
       *   * une annale de mathématiques sert en 11ème comme en 12ème, et
       *     forcer un niveau fait choisir au hasard.
       */
      final manques = ceQuiManque(complet);
      expect(manques.containsKey('chapitre'), isFalse);
      expect(manques.containsKey('niveau'), isFalse);
      expect(peutDeposer(complet), isTrue);
    });

    test('et chaque phrase dit quoi faire, pas ce qui est faux', () {
      /*
       * « Le titre est obligatoire » accuse. « Donne un titre » demande.
       * C'est la règle de la charte — « ne jamais effrayer, ni faire honte,
       * ni reprocher ».
       */
      for (final phrase in ceQuiManque(const BrouillonRessource()).values) {
        expect(
          phrase.toLowerCase(),
          isNot(contains('obligatoire')),
          reason: phrase,
        );
        expect(phrase.toLowerCase(), isNot(contains('invalide')));
        expect(phrase.toLowerCase(), isNot(contains('erreur')));
        // Elle finit par un point : c'est une phrase, pas une étiquette.
        expect(phrase.endsWith('.'), isTrue, reason: phrase);
      }
    });

    test('un titre de deux lettres ne passe pas, trois oui', () {
      expect(
        ceQuiManque(complet.copyWith(titre: '.')).containsKey('titre'),
        isTrue,
      );
      expect(
        ceQuiManque(complet.copyWith(titre: 'TP3')).containsKey('titre'),
        isFalse,
      );
    });
  });

  group('le fichier, selon le genre', () {
    test('UNE VIDÉO SANS VIDÉO NE SE DÉPOSE PAS', () {
      /*
       * Ce n'est pas dans la liste d'A3 — elle parle des trois champs de
       * texte — mais c'est le défaut qui se voit le plus tard : à la
       * publication, devant des élèves.
       */
      const sansFichier = BrouillonRessource(
        titre: 'Les fonctions affines',
        description: 'Définition et exercices.',
        subjectId: 'maths',
      );
      expect(ceQuiManque(sansFichier).containsKey('fichier'), isTrue);
    });

    test('un lien n’attend pas de fichier, mais une adresse', () {
      expect(GenreRessource.lien.attendUnFichier, isFalse);

      const lien = BrouillonRessource(
        titre: 'Annales du bac',
        description: 'Les sujets de 2024, sur le site du ministère.',
        subjectId: 'maths',
        genre: GenreRessource.lien,
      );
      expect(ceQuiManque(lien).containsKey('adresse'), isTrue);
      expect(
        ceQuiManque(lien.copyWith(adresse: 'https://annales.gn/bac-2024')),
        isEmpty,
      );
    });
  });

  group('le prix facultatif', () {
    test('ABSENT EST PERMIS, ZÉRO NON', () {
      /*
       * La distinction qui compte, et qui se perd vite :
       *
       *   * nul   = « ne se vend pas séparément », elle suit le prix du cours ;
       *   * zéro  = « gratuite », ce qui est un autre choix.
       *
       * Un champ laissé vide arrive comme nul, pas comme zéro. Un zéro saisi
       * est donc presque toujours un prix qu'on n'a pas fini d'écrire.
       */
      expect(ceQuiManque(complet), isEmpty);
      expect(ceQuiManque(complet.copyWith(prix: 0)).containsKey('prix'), isTrue);
      expect(ceQuiManque(complet.copyWith(prix: -5)).containsKey('prix'), isTrue);
      expect(ceQuiManque(complet.copyWith(prix: 15000)), isEmpty);
    });
  });

  group('le brouillon', () {
    test('UN FORMULAIRE OUVERT ET REFERMÉ N’EN LAISSE PAS', () {
      // Sinon la prochaine ouverture annonce « brouillon gardé » pour un
      // écran vide, et on cherche ce qu'on avait écrit.
      expect(const BrouillonRessource().vautLaPeine, isFalse);
    });

    test('mais une seule ligne tapée suffit', () {
      expect(
        const BrouillonRessource(titre: 'Les f').vautLaPeine,
        isTrue,
      );
      expect(
        const BrouillonRessource(subjectId: 'maths').vautLaPeine,
        isTrue,
      );
    });

    test('et un genre choisi tout seul n’en fait pas un', () {
      // Le genre a une valeur par défaut : s'il comptait, tout formulaire
      // ouvert laisserait un brouillon.
      expect(
        const BrouillonRessource(genre: GenreRessource.document).vautLaPeine,
        isFalse,
      );
    });
  });

  group('LES DEUX CLIENTS DISENT LA MÊME CHOSE', () {
    test('la même liste de champs obligatoires', () {
      /*
       * Deux langages, donc deux déclarations — c'est inévitable. Ce qui ne
       * l'est pas, c'est qu'elles divergent : un professeur qui dépose depuis
       * le téléphone et un autre depuis le site n'enverraient pas les mêmes
       * ressources, et la moitié du catalogue serait sans description.
       */
      final site = File('../web/src/lib/ressource.ts').readAsStringSync();
      final trouve = RegExp(
        r'CHAMPS_OBLIGATOIRES = \[([^\]]+)\]',
      ).firstMatch(site);
      expect(trouve, isNotNull, reason: 'la liste a disparu du site');

      final cotesSite = trouve!
          .group(1)!
          .split(',')
          .map((v) => v.trim().replaceAll("'", ''))
          .where((v) => v.isNotEmpty)
          .toList();

      expect(cotesSite, champsObligatoires);
    });

    test('et les mêmes phrases pour les trois champs exigés', () {
      /*
       * Les phrases aussi, et c'est voulu. Deux formulations pour la même
       * règle apprennent deux choses différentes à deux professeurs, et
       * celui qui passe du téléphone au site croit que la règle a changé.
       */
      final site = File('../web/src/lib/ressource.ts').readAsStringSync();
      for (final phrase in ceQuiManque(const BrouillonRessource()).values) {
        // Les apostrophes typographiques passent telles quelles ; c'est la
        // phrase entière qu'on cherche.
        expect(
          site,
          contains(phrase.split('\n').first.trim()),
          reason: 'le site ne dit pas « $phrase »',
        );
      }
    });
  });
}
