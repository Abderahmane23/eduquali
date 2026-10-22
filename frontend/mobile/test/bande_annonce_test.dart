import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/domain/usecases/bande_annonce.dart';

/// Où la bande-annonce coupe.
///
/// Le message du 18/10 — « coupe 15 secondes en début au lieu et à la fin » —
/// se lisait de trois façons, et deux d'entre elles donnaient un extrait pris
/// au milieu d'une phrase. Tranché le 22/10 : les **15 premières secondes**.
///
/// Ces épreuves figent la décision, et surtout les bords : une vidéo plus
/// courte que l'extrait, et une trop courte pour en faire un. Aucun des deux
/// ne lève — l'un donne un cadre noir, l'autre un clignement.
void main() {
  test('l’extrait part du début, et dure quinze secondes', () {
    expect(BandeAnnonce.debut, Duration.zero);
    expect(BandeAnnonce.duree, const Duration(seconds: 15));
    expect(
      BandeAnnonce.fin(const Duration(minutes: 12)),
      const Duration(seconds: 15),
    );
  });

  test('une vidéo plus courte s’arrête à sa propre fin', () {
    // Jouer 15 secondes d'une vidéo de 8 en laisserait 7 sur un cadre noir,
    // ce qui se lit comme une vidéo cassée.
    expect(
      BandeAnnonce.fin(const Duration(seconds: 8)),
      const Duration(seconds: 8),
    );
  });

  test('une vidéo trop courte ne donne pas de bande-annonce', () {
    // Un extrait d'une seconde ne montre rien et donne l'impression d'un
    // fichier abîmé. Mieux vaut la description, qui au moins est écrite.
    expect(BandeAnnonce.possible(const Duration(seconds: 1)), isFalse);
    expect(BandeAnnonce.possible(Duration.zero), isFalse);
    expect(BandeAnnonce.possible(null), isFalse);

    expect(BandeAnnonce.possible(const Duration(seconds: 2)), isTrue);
    expect(BandeAnnonce.possible(const Duration(minutes: 12)), isTrue);
  });

  test('on annonce ce qu’on donne, pas ce qu’on voudrait donner', () {
    // Promettre quinze secondes et en servir huit est une petite trahison,
    // mais c'est la première qu'une famille rencontre.
    expect(BandeAnnonce.annonce(const Duration(minutes: 12)), '15 secondes');
    expect(BandeAnnonce.annonce(const Duration(seconds: 8)), '8 secondes');
    expect(BandeAnnonce.annonce(const Duration(seconds: 1)), '1 seconde');
  });

  test('l’extrait ne déborde jamais de la vidéo', () {
    // La propriété qui compte : quelle que soit la durée, la fin est dans la
    // vidéo et après le début.
    for (final s in [1, 2, 7, 14, 15, 16, 60, 3600]) {
      final video = Duration(seconds: s);
      final fin = BandeAnnonce.fin(video);
      expect(fin, lessThanOrEqualTo(video), reason: 'vidéo de $s s');
      expect(fin, greaterThan(BandeAnnonce.debut), reason: 'vidéo de $s s');
    }
  });
}
