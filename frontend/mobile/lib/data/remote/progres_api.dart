import 'package:dio/dio.dart';

import '../../core/network/api_client.dart';
import 'quiz_api.dart' show QuizAPasser;

/// La série du 20/12, côté téléphone : la progression de l'élève, les
/// examens blancs, le rapport aux parents et les Olympiades EduQuali.
///
/// Tout se calcule sur le serveur (`backend/api/_lib/progression.ts`,
/// `examens.ts`, `rapport.ts`, `olympiades.ts`) : la série se déduit du
/// grand livre des points, que le téléphone ne voit pas en entier. Ces écrans
/// ont donc besoin du réseau, et le disent quand il manque.
class ProgresApi {
  ProgresApi(this._dio);

  final Dio _dio;

  Future<Progression> progression() async =>
      Progression.fromJson(await _get('/eleve/progression'));

  Future<ListeDesExamens> examens() async =>
      ListeDesExamens.fromJson(await _get('/examens'));

  /// Le serveur note l'heure une fois : revenir ne remet pas le chronomètre
  /// à zéro.
  Future<ExamenCommence> commencer(String id) async =>
      ExamenCommence.fromJson(await _post('/examens/$id/commencer'));

  Future<RapportDeLaSemaine> rapport() async =>
      RapportDeLaSemaine.fromJson(await _get('/eleve/rapport'));

  Future<OlympiadesDeLaSaison> olympiades() async =>
      OlympiadesDeLaSaison.fromJson(await _get('/olympiades'));

  Future<Map<String, dynamic>> olympiadesMoi() => _get('/olympiades/moi');

  Future<void> inscrireMonEcole() => _post('/olympiades/inscription');

  /// Une demande pour rejoindre une classe (20/12, migration 0103) : le
  /// profil de l'élève, pour le professeur ou l'école qui décide.
  Future<DemandeDeGroupe> demandeDeGroupe(String id) async =>
      DemandeDeGroupe.fromJson(await _get('/chat/demandes/$id'));

  /// Accepter : l'élève entre dans la classe, et le groupe s'ouvre à lui.
  Future<void> accepterDemande(String id) =>
      _post('/chat/demandes/$id/accepter');

  Future<Map<String, dynamic>> _get(String chemin) =>
      _appel(() => _dio.get<Map<String, dynamic>>(chemin));

  Future<Map<String, dynamic>> _post(String chemin) =>
      _appel(() => _dio.post<Map<String, dynamic>>(chemin));

  Future<Map<String, dynamic>> _appel(
    Future<Response<Map<String, dynamic>>> Function() requete,
  ) async {
    try {
      final corps = (await requete()).data;
      if (corps == null) {
        throw const ProgresApiException('Le serveur a répondu sans contenu.');
      }
      return corps;
    } on DioException catch (erreur) {
      if (erreur.error is BackendUnavailable) {
        throw const ProgresApiException(
          'Cet écran a besoin du serveur, qui n’est pas joignable.',
          horsLigne: true,
        );
      }
      final corps = erreur.response?.data;
      if (corps is Map && corps['error'] is String) {
        throw ProgresApiException(corps['error'] as String);
      }
      throw ProgresApiException(
        switch (erreur.type) {
          DioExceptionType.connectionError =>
            'Serveur injoignable. Vérifiez votre connexion.',
          DioExceptionType.connectionTimeout ||
          DioExceptionType.receiveTimeout => 'Délai dépassé. Réessayez.',
          _ => 'Le serveur n’a pas pu traiter la demande.',
        },
        horsLigne:
            erreur.type == DioExceptionType.connectionError ||
            erreur.type == DioExceptionType.connectionTimeout,
      );
    }
  }
}

class ProgresApiException implements Exception {
  const ProgresApiException(this.message, {this.horsLigne = false});

  final String message;
  final bool horsLigne;

  @override
  String toString() => message;
}

int _entier(Object? v) => v is num ? v.toInt() : 0;
double? _decimal(Object? v) => v is num ? v.toDouble() : null;
String _texte(Object? v) => v is String ? v : '';
List<Map<String, dynamic>> _liste(Object? v) => v is List
    ? v.whereType<Map<String, dynamic>>().toList()
    : const <Map<String, dynamic>>[];

/// Un badge à quatre niveaux (20/12) : bronze, argent, or, platine. La
/// couleur dit le niveau ; le nombre demandé grandit d'un niveau à l'autre.
class Badge {
  const Badge({
    required this.id,
    required this.titre,
    required this.pourLObtenir,
    required this.obtenu,
    this.niveau,
    this.valeur = 0,
    this.seuil,
    this.seuils = const [],
  });

  final String id;
  final String titre;
  final String pourLObtenir;
  final bool obtenu;

  /// `bronze`, `argent`, `or`, `platine`, ou nul sous le bronze.
  final String? niveau;
  final int valeur;

  /// Le seuil de la marche suivante ; nul au platine.
  final int? seuil;
  final List<int> seuils;

  /// Le nombre de la pastille : le seuil atteint, ou le premier à atteindre.
  int? get nombre {
    if (seuils.isEmpty) return null;
    final rang = const ['bronze', 'argent', 'or', 'platine'].indexOf(niveau ?? '');
    return rang >= 0 && rang < seuils.length ? seuils[rang] : seuils.first;
  }

  factory Badge.fromJson(Map<String, dynamic> j) => Badge(
    id: _texte(j['id']),
    titre: _texte(j['titre']),
    pourLObtenir: _texte(j['pourLObtenir']),
    obtenu: j['obtenu'] == true,
    niveau: j['niveau'] is String ? j['niveau'] as String : null,
    valeur: _entier(j['valeur']),
    seuil: j['seuil'] is num ? (j['seuil'] as num).toInt() : null,
    seuils: j['seuils'] is List
        ? (j['seuils'] as List).whereType<num>().map((n) => n.toInt()).toList()
        : const [],
  );
}

/// La marche la plus proche : le badge dont l'élève a fait la plus grande
/// part du chemin vers le niveau suivant.
Badge? marcheLaPlusProche(List<Badge> badges) {
  Badge? meilleur;
  var sienne = -1.0;
  for (final b in badges) {
    final s = b.seuil;
    if (s == null || s <= 0) continue;
    final part = b.valeur / s;
    if (part > sienne) {
      sienne = part;
      meilleur = b;
    }
  }
  return meilleur;
}

/// Le profil d'un élève qui demande à rejoindre une classe (20/12).
class DemandeDeGroupe {
  const DemandeDeGroupe({
    required this.id,
    required this.acceptee,
    required this.groupe,
    required this.eleve,
    this.niveau,
    this.ville,
  });

  final String id;
  final bool acceptee;
  final String groupe;
  final String eleve;
  final String? niveau;
  final String? ville;

  factory DemandeDeGroupe.fromJson(Map<String, dynamic> j) {
    final groupe = j['groupe'] is Map<String, dynamic>
        ? j['groupe'] as Map<String, dynamic>
        : const <String, dynamic>{};
    final eleve = j['eleve'] is Map<String, dynamic>
        ? j['eleve'] as Map<String, dynamic>
        : const <String, dynamic>{};
    return DemandeDeGroupe(
      id: _texte(j['id']),
      acceptee: j['statut'] == 'ACCEPTEE',
      groupe: _texte(groupe['nom']),
      eleve: _texte(eleve['nom']),
      niveau: eleve['niveau'] is String ? eleve['niveau'] as String : null,
      ville: eleve['ville'] is String ? eleve['ville'] as String : null,
    );
  }
}

/// La série en semaines, l'objectif de la semaine, les badges et le rang.
class Progression {
  const Progression({
    required this.semaines,
    required this.enDanger,
    required this.fait,
    required this.cible,
    required this.badges,
    required this.rang,
    required this.points,
  });

  final int semaines;
  final bool enDanger;
  final int fait;
  final int cible;
  final List<Badge> badges;
  final int? rang;
  final int points;

  bool get objectifAtteint => fait >= cible;

  factory Progression.fromJson(Map<String, dynamic> j) {
    final serie = j['serie'] is Map<String, dynamic>
        ? j['serie'] as Map<String, dynamic>
        : const <String, dynamic>{};
    final objectif = j['objectif'] is Map<String, dynamic>
        ? j['objectif'] as Map<String, dynamic>
        : const <String, dynamic>{};
    return Progression(
      semaines: _entier(serie['semaines']),
      enDanger: serie['enDanger'] == true,
      fait: _entier(objectif['fait']),
      cible: _entier(objectif['cible']) == 0 ? 2 : _entier(objectif['cible']),
      badges: [for (final b in _liste(j['badges'])) Badge.fromJson(b)],
      rang: j['rang'] is num ? (j['rang'] as num).toInt() : null,
      points: _entier(j['points']),
    );
  }
}

class ExamenBlanc {
  const ExamenBlanc({
    required this.id,
    required this.titre,
    required this.examen,
    required this.dureeMinutes,
    required this.etapes,
    required this.commence,
    required this.termine,
    required this.note,
    required this.mention,
  });

  final String id;
  final String titre;
  final String examen;
  final int dureeMinutes;
  final int etapes;
  final bool commence;
  final bool termine;
  final double? note;
  final String? mention;

  factory ExamenBlanc.fromJson(Map<String, dynamic> j) => ExamenBlanc(
    id: _texte(j['id']),
    titre: _texte(j['titre']),
    examen: _texte(j['examen']),
    dureeMinutes: _entier(j['dureeMinutes']),
    etapes: _entier(j['etapes']),
    commence: j['commence'] == true,
    termine: j['termine'] == true,
    note: _decimal(j['note']),
    mention: j['mention'] is String ? j['mention'] as String : null,
  );
}

class ListeDesExamens {
  const ListeDesExamens({required this.examens, required this.monExamen});

  final List<ExamenBlanc> examens;

  /// BEPC ou BAC, d'après le niveau de l'élève ; nul sinon.
  final String? monExamen;

  factory ListeDesExamens.fromJson(Map<String, dynamic> j) => ListeDesExamens(
    examens: [for (final e in _liste(j['examens'])) ExamenBlanc.fromJson(e)],
    monExamen: j['monExamen'] is String ? j['monExamen'] as String : null,
  );
}

class ExamenCommence {
  const ExamenCommence({
    required this.id,
    required this.titre,
    required this.examen,
    required this.secondesRestantes,
    required this.dejaRepondues,
    required this.quiz,
  });

  final String id;
  final String titre;
  final String examen;
  final int secondesRestantes;
  final int dejaRepondues;
  final QuizAPasser quiz;

  factory ExamenCommence.fromJson(Map<String, dynamic> j) => ExamenCommence(
    id: _texte(j['id']),
    titre: _texte(j['titre']),
    examen: _texte(j['examen']),
    secondesRestantes: _entier(j['secondesRestantes']),
    dejaRepondues: _entier(j['dejaRepondues']),
    quiz: QuizAPasser.fromJson(
      j['quiz'] is Map<String, dynamic>
          ? j['quiz'] as Map<String, dynamic>
          : const <String, dynamic>{},
    ),
  );
}

class RapportDeLaSemaine {
  const RapportDeLaSemaine({
    required this.prenom,
    required this.periode,
    required this.lignes,
    required this.lien,
    required this.message,
  });

  final String prenom;
  final String periode;
  final List<String> lignes;
  final String lien;

  /// Le message prêt à coller dans WhatsApp.
  final String message;

  factory RapportDeLaSemaine.fromJson(Map<String, dynamic> j) {
    final r = j['rapport'] is Map<String, dynamic>
        ? j['rapport'] as Map<String, dynamic>
        : const <String, dynamic>{};
    return RapportDeLaSemaine(
      prenom: _texte(r['prenom']),
      periode: _texte(j['periode']),
      lignes: [
        for (final l in (j['lignes'] as List<dynamic>? ?? const []))
          if (l is String) l,
      ],
      lien: _texte(j['lien']),
      message: _texte(j['message']),
    );
  }
}

class LigneDesMedailles {
  const LigneDesMedailles({
    required this.nom,
    required this.or,
    required this.argent,
    required this.bronze,
    required this.ville,
  });

  final String nom;
  final int or;
  final int argent;
  final int bronze;
  final String ville;

  factory LigneDesMedailles.fromJson(Map<String, dynamic> j) =>
      LigneDesMedailles(
        nom: _texte(j['nom']),
        or: _entier(j['or']),
        argent: _entier(j['argent']),
        bronze: _entier(j['bronze']),
        ville: _texte(j['ville']),
      );
}

class OlympiadesDeLaSaison {
  const OlympiadesDeLaSaison({
    required this.titre,
    required this.debut,
    required this.fin,
    required this.semaine,
    required this.tour,
    required this.tableau,
    required this.ecoles,
    required this.ecolesInscrites,
  });

  final String titre;
  final String debut;
  final String fin;
  final int? semaine;
  final List<String> tour;
  final List<LigneDesMedailles> tableau;
  final List<LigneDesMedailles> ecoles;
  final int ecolesInscrites;

  factory OlympiadesDeLaSaison.fromJson(Map<String, dynamic> j) {
    final saison = j['saison'] is Map<String, dynamic>
        ? j['saison'] as Map<String, dynamic>
        : const <String, dynamic>{};
    return OlympiadesDeLaSaison(
      titre: _texte(saison['titre']),
      debut: _texte(saison['debut']),
      fin: _texte(saison['fin']),
      semaine: j['semaine'] is num ? (j['semaine'] as num).toInt() : null,
      tour: [
        for (final v in (j['tour'] as List<dynamic>? ?? const []))
          if (v is String) v,
      ],
      tableau: [
        for (final l in _liste(j['tableau'])) LigneDesMedailles.fromJson(l),
      ],
      ecoles: [
        for (final l in _liste(j['ecoles'])) LigneDesMedailles.fromJson(l),
      ],
      ecolesInscrites: _entier(j['ecolesInscrites']),
    );
  }
}
