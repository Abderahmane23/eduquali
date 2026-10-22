import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/core/constants/app_enums.dart';
import 'package:veriprof/domain/entities/teacher_profile.dart';
import 'package:veriprof/domain/usecases/dossier_professeur.dart';
import 'package:veriprof/domain/usecases/profile_completion.dart';
import 'package:veriprof/domain/usecases/trust_score.dart';

/// Qui peut lancer un cours en direct.
///
/// Un direct met un adulte en face d'enfants, seul, pendant une heure. C'est
/// la seule chose que fait ce produit qu'on ne peut pas reprendre après
/// coup : une vidéo se retire, un message se supprime, une séance passée a
/// eu lieu.
///
/// Ces épreuves tiennent la porte. Une porte ouverte par erreur ne se voit
/// pas — tout marche, simplement quelqu'un est entré.
void main() {
  TeacherProfile profil({
    VerificationStatus identite = VerificationStatus.verified,
    VerificationStatus diplome = VerificationStatus.verified,
  }) => TeacherProfile(
    teacherId: 't1',
    userId: 'u1',
    firstName: 'Fatoumata',
    lastName: 'Diallo',
    phone: '+224620000001',
    availability: Availability.available,
    identityStatus: identite,
    diplomaStatus: diplome,
    yearsExperience: 5,
    capabilities: const [],
    certifications: const [],
    experiences: const [],
    diplomas: const [],
    completion: const ProfileCompletion(rate: 100, steps: []),
    trust: const TrustScore(value: 80, dimensions: []),
    badges: const {},
    reputation: const ReputationStats(),
  );

  test('tout vérifié : la porte s’ouvre', () {
    final p = profil();
    expect(DossierProfesseur.peutEnseignerEnDirect(p), isTrue);
    expect(DossierProfesseur.manquantes(p), isEmpty);
    expect(DossierProfesseur.pourquoiPasEncore(p), isNull);
  });

  test('un dossier seulement déposé ne suffit pas', () {
    /*
     * C'est la nuance qui fait toute la règle. Déposer est gratuit et
     * instantané : accepter « en attente » reviendrait à n'avoir aucune
     * règle, puisque n'importe qui franchirait la porte en téléversant une
     * photo floue.
     */
    for (final etat in [
      VerificationStatus.none,
      VerificationStatus.pending,
      VerificationStatus.inReview,
      VerificationStatus.rejected,
      VerificationStatus.needsFix,
    ]) {
      expect(
        DossierProfesseur.peutEnseignerEnDirect(profil(identite: etat)),
        isFalse,
        reason: 'une identité « ${etat.label} » a ouvert la porte',
      );
    }
  });

  test('les deux pièces comptent, pas seulement l’identité', () {
    expect(
      DossierProfesseur.peutEnseignerEnDirect(
        profil(diplome: VerificationStatus.none),
      ),
      isFalse,
    );
  });

  test('la phrase nomme ce qui manque, et ce qu’il faut en faire', () {
    // « Vous n'êtes pas vérifié » laisse chercher : un professeur qui a
    // déposé son diplôme et attend sa carte d'identité ne sait pas lequel
    // des deux retient son cours.
    final attente = DossierProfesseur.pourquoiPasEncore(
      profil(identite: VerificationStatus.inReview),
    )!;
    expect(attente, contains('identité'));
    expect(attente, contains('en cours de vérification'));
    expect(attente, isNot(contains('diplôme')));

    // « À déposer » et « en cours » demandent deux gestes différents.
    final rien = DossierProfesseur.pourquoiPasEncore(
      profil(identite: VerificationStatus.none),
    )!;
    expect(rien, contains('à déposer'));
  });

  test('les deux manquantes se lisent comme une phrase', () {
    final deux = DossierProfesseur.pourquoiPasEncore(
      profil(
        identite: VerificationStatus.none,
        diplome: VerificationStatus.none,
      ),
    )!;
    // « identité et diplôme », pas « identité, diplôme ».
    expect(deux, contains(' et '));
    expect(deux, isNot(contains(',  ')));
  });

  test('l’identité vient avant le diplôme', () {
    // L'ordre dans lequel on les demande : savoir QUI est cette personne
    // passe avant savoir ce qu'elle a étudié.
    final quoi = DossierProfesseur.manquantes(
      profil(
        identite: VerificationStatus.none,
        diplome: VerificationStatus.none,
      ),
    );
    expect(quoi.first, contains('identité'));
    expect(quoi.last, contains('diplôme'));
  });
}
