/// Quels cours vidéo parlent à l'apprenant qu'on suit.
///
/// --- Pourquoi un tri et non un filtre ------------------------------------
///
/// Le catalogue ne montrait rien de l'apprenant : `published()` ne filtre que
/// `status = 'PUBLISHED'`, et un universitaire qui venait de déclarer sa classe
/// et cinq matières voyait exactement le même catalogue qu'un élève de CE2.
///
/// La réponse n'est pas de cacher le reste. Un cours d'une autre classe sert
/// pour réviser l'année passée ou préparer la suivante, et un catalogue qui
/// rétrécit en silence fait croire qu'il n'y a que trois cours. On **remonte**
/// donc ce qui correspond, et on garde le reste accessible dessous — la même
/// règle que le filtre par palier des professeurs, qui s'annonce et se retire.
///
/// --- Ce que « correspondre » veut dire -----------------------------------
///
/// Deux signaux, le niveau et la matière, et ils ne pèsent pas pareil. Une
/// matière juste au mauvais niveau reste du même domaine ; un niveau juste
/// dans une autre matière ne sert à rien. La matière passe donc devant.
library;

/// Ce qu'on sait de l'apprenant au moment de classer.
class LearnerTaste {
  const LearnerTaste({this.levelId, this.subjectIds = const {}});

  final String? levelId;
  final Set<String> subjectIds;

  /// Rien de déclaré : il n'y a pas d'ordre à préférer.
  bool get isEmpty => levelId == null && subjectIds.isEmpty;
}

/// De 0 à 3 : combien ce cours parle à l'apprenant.
///
/// Rendu séparément du tri pour que l'écran puisse dire *pourquoi* un cours
/// est en tête — « votre matière », « votre classe ».
int courseAffinity({
  required LearnerTaste taste,
  required String? subjectId,
  required List<String> levelIds,
}) {
  if (taste.isEmpty) return 0;
  var score = 0;
  if (subjectId != null && taste.subjectIds.contains(subjectId)) score += 2;
  if (taste.levelId != null && levelIds.contains(taste.levelId)) score += 1;
  return score;
}

// --- Le tri par affinite a quitte ce fichier (23/10) ---------------------
//
// `coursesByAffinity` triait sur l'affinite et gardait l'ordre du catalogue a
// score egal. Son commentaire annoncait « l'ordre d'origine est deja choisi
// (nouveautes, ventes) » — et seules les nouveautes y etaient.
//
// Depuis le lot 6, une vue vaut 10 000 GNF pour mille : l'ordre a score egal
// est devenu une decision, avec sa fenetre de sept jours pour les cours
// neufs. Elle vit dans `classement.dart`, avec sa jumelle TypeScript, et
// prend `courseAffinity` ci-dessus comme pertinence.
//
// Deux fonctions de tri auraient coexiste, dont une sans appelant. La
// prochaine personne aurait pris la mauvaise.

/// Les cours à mettre en avant sur l'accueil, et seulement eux.
///
/// Vide quand rien ne correspond : une section « Pour votre niveau » remplie
/// de cours d'un autre niveau serait un mensonge, et il vaut mieux qu'elle
/// disparaisse — c'est la règle des autres sections de l'accueil.
List<T> recommendedCourses<T>(
  Iterable<T> courses, {
  required LearnerTaste taste,
  required String? Function(T course) subjectOf,
  required List<String> Function(T course) levelsOf,
  int max = 4,
}) {
  if (taste.isEmpty) return const [];

  final scores = <T, int>{};
  for (final course in courses) {
    final score = courseAffinity(
      taste: taste,
      subjectId: subjectOf(course),
      levelIds: levelsOf(course),
    );
    if (score > 0) scores[course] = score;
  }

  /*
   * Le tri par affinite, et lui seul.
   *
   * Pas `classer` : cette bande ne montre que quatre cours, tous choisis
   * parce qu'ils correspondent. Y faire entrer la popularite et la fenetre de
   * sept jours mettrait un cours neuf sans rapport devant un cours de la
   * matiere suivie — ce que la section promet exactement de ne pas faire.
   *
   * `sort` de Dart n'est pas stable : on trie donc sur (score, position), ou
   * deux cours de meme score s'echangeraient a chaque ouverture.
   */
  final retenus = scores.keys.toList();
  final positions = <T, int>{
    for (var i = 0; i < retenus.length; i++) retenus[i]: i,
  };
  retenus.sort((a, b) {
    final parScore = (scores[b] ?? 0).compareTo(scores[a] ?? 0);
    return parScore != 0
        ? parScore
        : (positions[a] ?? 0).compareTo(positions[b] ?? 0);
  });
  return retenus.take(max).toList();
}
