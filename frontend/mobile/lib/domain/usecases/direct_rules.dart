import 'tutoring_rules.dart' show Weekday;

/// Ce qu'un professeur annonce de ses cours en direct, en une phrase.
///
/// --- Pourquoi une fonction pure -------------------------------------------
///
/// La phrase se lit sur la fiche publique, donc sur l'écran qu'une famille
/// ouvre avant de décider. Écrite dans le widget, elle ne s'éprouve qu'en
/// rendant l'écran — et c'est précisément le genre de texte qui se casse sans
/// bruit : une virgule en trop, un « et » qui manque, un singulier sur trois
/// jours. Rien de tout cela ne lève d'erreur ; cela se lit mal, et personne
/// ne le voit tant qu'on ne regarde pas la fiche.
///
/// Ici, les quinze cas s'écrivent en quinze lignes d'épreuve.
abstract final class DirectRules {
  /// « Je suis en direct lundi, mardi et jeudi — 3 séances par semaine. »
  ///
  /// Rend `null` quand il n'y a rien à annoncer. `null` et non une phrase
  /// vide : l'appelant doit décider de ne rien afficher, et une chaîne vide
  /// laisserait un titre suivi de blanc.
  ///
  /// [codes] sont des codes de jours (`MON`, `WED`) ; l'ordre d'arrivée est
  /// ignoré au profit de celui de la semaine. Coché mercredi puis lundi, la
  /// fiche dit quand même « lundi et mercredi » : une phrase qui commence par
  /// mercredi se lit comme une faute de saisie.
  ///
  /// [seances] est le nombre de séances par semaine, ou `null` si la question
  /// n'a pas été posée. On ne le déduit pas du nombre de jours : un
  /// professeur peut en tenir deux le même samedi.
  static String? phrase(List<String> codes, int? seances) {
    final jours = [
      for (final jour in Weekday.values)
        if (codes.contains(jour.code)) jour.label.toLowerCase(),
    ];

    if (jours.isEmpty) {
      // Sans jours, le compte seul ne dit rien d'utile : « 3 séances par
      // semaine » sans savoir lesquelles n'aide personne à se libérer.
      return null;
    }

    final liste = jours.length == 1
        ? jours.first
        : '${jours.sublist(0, jours.length - 1).join(', ')} et ${jours.last}';

    if (seances == null || seances <= 0) return 'Je suis en direct $liste.';

    final compte = seances == 1 ? '1 séance' : '$seances séances';
    return 'Je suis en direct $liste — $compte par semaine.';
  }
}
