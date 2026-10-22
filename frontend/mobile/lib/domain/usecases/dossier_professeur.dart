import '../../core/constants/app_enums.dart';
import '../entities/teacher_profile.dart';

/// Ce qui manque au dossier d'un professeur pour qu'il puisse enseigner en
/// direct.
///
/// --- Pourquoi une règle, et pas un `if` dans l'écran ---------------------
///
/// Un cours en direct met un adulte en face d'enfants, seul, pendant une
/// heure. C'est la seule chose que fait ce produit qu'on ne peut pas
/// reprendre après coup : une vidéo se retire, un message se supprime, une
/// séance passée a eu lieu.
///
/// La porte doit donc être tenue au même endroit pour tous les chemins qui y
/// mènent — le bouton de l'écran des directs, celui du tableau de bord, une
/// notification qui ramène vers la publication. Écrite trois fois, elle
/// s'ouvrira trois fois différemment, et la fois de trop ne se verra pas.
///
/// --- Ce qu'on exige, et ce qu'on n'exige pas -----------------------------
///
/// L'identité et le diplôme, tous deux **vérifiés** — pas « déposés », pas
/// « en cours ». Un dossier en cours d'examen ne dit rien encore ; le
/// laisser passer reviendrait à n'avoir aucune règle, puisque déposer est
/// gratuit et instantané.
///
/// On n'exige ni expérience, ni certification, ni fiche complète : ce sont
/// des arguments commerciaux, pas des garanties pour une famille.
abstract final class DossierProfesseur {
  /// Les pièces manquantes, dans l'ordre où on les demande.
  ///
  /// Vide quand le professeur peut lancer un direct.
  static List<String> manquantes(TeacherProfile profil) => [
    if (!profil.identityStatus.isVerified) _libelle('identité', profil.identityStatus),
    if (!profil.diplomaStatus.isVerified) _libelle('diplôme', profil.diplomaStatus),
  ];

  /// Peut-il lancer un cours en direct ?
  static bool peutEnseignerEnDirect(TeacherProfile profil) =>
      manquantes(profil).isEmpty;

  /// Ce qu'on dit au professeur, selon où en est la pièce.
  ///
  /// « En cours de vérification » et « pas encore déposé » demandent deux
  /// gestes différents : attendre, ou téléverser. Les confondre sous un
  /// seul « dossier incomplet » enverrait au dépôt quelqu'un qui a déjà tout
  /// déposé, et il redéposerait.
  static String _libelle(String piece, VerificationStatus etat) =>
      switch (etat) {
        VerificationStatus.none => 'votre $piece (à déposer)',
        VerificationStatus.pending ||
        VerificationStatus.inReview => 'votre $piece (en cours de vérification)',
        VerificationStatus.rejected => 'votre $piece (refusée, à refaire)',
        VerificationStatus.needsFix => 'votre $piece (à corriger)',
        VerificationStatus.verified => 'votre $piece',
      };

  /// La phrase affichée quand la porte est fermée.
  ///
  /// Elle nomme ce qui manque. « Vous n'êtes pas vérifié » laisse chercher :
  /// un professeur qui a déposé son diplôme et attend sa carte d'identité ne
  /// sait pas lequel des deux retient son cours.
  static String? pourquoiPasEncore(TeacherProfile profil) {
    final quoi = manquantes(profil);
    if (quoi.isEmpty) return null;

    final liste = quoi.length == 1
        ? quoi.first
        : '${quoi.sublist(0, quoi.length - 1).join(', ')} et ${quoi.last}';
    return 'Un cours en direct met un adulte face à des enfants : il faut '
        '$liste.';
  }
}
