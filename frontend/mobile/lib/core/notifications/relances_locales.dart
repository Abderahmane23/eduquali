/// Les relances posées sur le téléphone lui-même (20/12).
///
/// Le serveur écrit ses relances dans les notifications de l'app ; elles ne
/// se voient qu'à l'ouverture. Celles-ci sonnent même app fermée, sans
/// serveur de notifications (pas de Firebase) : le téléphone les programme à
/// chaque ouverture, et la suivante remplace la précédente.
///
///   * dans trois jours à 18 h : « Vos cours vous attendent » — repoussée à
///     chaque ouverture, elle ne sonne donc que si l'élève ne revient pas ;
///   * le samedi à 9 h, si la série tient encore mais que la semaine est
///     vide : la série tombe dimanche soir.
///
/// Fonction pure : l'horloge est donnée, jamais lue ici.
library;

class RelanceLocale {
  const RelanceLocale({
    required this.id,
    required this.titre,
    required this.corps,
    required this.quand,
  });

  final int id;
  final String titre;
  final String corps;
  final DateTime quand;
}

/// Les identifiants sont fixes : reprogrammer remplace au lieu d'empiler.
const idRelanceAbsence = 70001;
const idRelanceSerie = 70002;

List<RelanceLocale> relancesLocales({
  required DateTime maintenant,
  int? semainesDeSerie,
  bool serieEnDanger = false,
}) {
  final dans3Jours = DateTime(
    maintenant.year,
    maintenant.month,
    maintenant.day + 3,
    18,
  );
  final relances = <RelanceLocale>[
    RelanceLocale(
      id: idRelanceAbsence,
      titre: 'Vos cours vous attendent',
      corps: 'Un quiz de cinq minutes, et votre semaine compte.',
      quand: dans3Jours,
    ),
  ];

  if (serieEnDanger && (semainesDeSerie ?? 0) > 0) {
    // Le samedi de cette semaine (lundi = 1 … samedi = 6), à 9 h.
    final samedi = DateTime(
      maintenant.year,
      maintenant.month,
      maintenant.day + (DateTime.saturday - maintenant.weekday),
      9,
    );
    if (samedi.isAfter(maintenant)) {
      final n = semainesDeSerie!;
      relances.add(
        RelanceLocale(
          id: idRelanceSerie,
          titre: 'Votre série de $n semaine${n > 1 ? 's' : ''} tient jusqu’à dimanche',
          corps: 'Un quiz ou une séance d’ici dimanche soir, et elle continue.',
          quand: samedi,
        ),
      );
    }
  }
  return relances;
}
