/// Les heures libres d'un professeur : « 08:00-12:00 » (19/12).
///
/// Le parcours proposait trois moments (matin, après-midi, soir) et exigeait
/// trois jours. Le site demande désormais les heures elles-mêmes, et un seul
/// jour suffit ; l'application fait de même. Les anciens moments restent
/// lisibles : des comptes les ont déjà enregistrés.
///
/// Même règle que `backend/api/_lib/preferences-professeur.ts` et que
/// `creneauValide` du site : les trois clients disent la même chose d'une
/// même réponse.
library;

const _moments = ['MORNING', 'AFTERNOON', 'EVENING'];
final _plage = RegExp(r'^(\d{2}):(\d{2})-(\d{2}):(\d{2})$');

/// Une plage complète et dans l'ordre, ou un ancien moment.
bool creneauValide(Object? creneau) {
  if (creneau is! String) return false;
  if (_moments.contains(creneau)) return true;
  final p = _plage.firstMatch(creneau);
  if (p == null) return false;
  final mDebut = int.parse(p.group(2)!);
  final mFin = int.parse(p.group(4)!);
  if (mDebut > 59 || mFin > 59) return false;
  final debut = int.parse(p.group(1)!) * 60 + mDebut;
  final fin = int.parse(p.group(3)!) * 60 + mFin;
  return debut < fin && fin <= 24 * 60;
}

/// Les moments couverts par une plage : avant midi, entre midi et 18 h,
/// après 18 h. Sert aux colonnes à plat (`tutoring_slots`).
List<String> momentsDe(String creneau) {
  if (_moments.contains(creneau)) return [creneau];
  final p = _plage.firstMatch(creneau);
  if (p == null) return const [];
  final debut = int.parse(p.group(1)!) * 60 + int.parse(p.group(2)!);
  final fin = int.parse(p.group(3)!) * 60 + int.parse(p.group(4)!);
  const midi = 12 * 60;
  const soir = 18 * 60;
  return [
    if (debut < midi) 'MORNING',
    if (debut < soir && fin > midi) 'AFTERNOON',
    if (fin > soir) 'EVENING',
  ];
}

/// Le début et la fin d'une plage, vides tant qu'ils ne sont pas saisis.
(String, String) bornesDe(String? creneau) {
  final morceaux = (creneau ?? '').split('-');
  return (
    morceaux.isNotEmpty ? morceaux[0] : '',
    morceaux.length > 1 ? morceaux[1] : '',
  );
}
