import 'package:dio/dio.dart';

import '../../core/network/api_client.dart';

/// L'école, ses professeurs, ses élèves.
///
/// --- Pourquoi tout passe par le serveur ----------------------------------
///
/// `institution_teachers` et `teacher_students` n'ont **aucune politique
/// d'écriture** : un client qui pourrait y insérer choisirait ses propres
/// élèves, et c'est de ces lignes que se déduit l'appartenance au groupe de
/// discussion. La création passe donc par la clé de service, côté Worker.
///
/// Conséquence pratique : rien ici ne marche hors ligne, et c'est dit plutôt
/// que tenté. Une file de synchronisation qui créerait des comptes
/// professeur depuis un téléphone déconnecté est exactement ce qu'on ne veut
/// pas.
class ClasseApi {
  ClasseApi(this._dio);

  final Dio _dio;

  /// Y a-t-il une adresse a appeler ?
  ///
  /// On interroge **le client qu'on tient**, et non `AppConstants.hasBackend`.
  /// Les deux disaient la meme chose en production et deux choses differentes
  /// partout ailleurs : la constante de compilation est vide dans une epreuve,
  /// donc chaque appel echouait avant d'atteindre le faux serveur, et cette
  /// classe etait **ineprouvable**. C'est comme ca que la confusion des deux
  /// vides du catalogue a tenu jusqu'au 25/10.
  ///
  /// Deux sources pour un seul fait, et c'est la plus eloignee qui tranchait.
  bool get isConfigured => _dio.options.baseUrl.isNotEmpty;

  /// Inscrit un professeur et le rattache à l'établissement.
  ///
  /// Rend le mot de passe provisoire **quand le compte vient d'être créé**,
  /// et `null` quand il existait déjà — on ne réinvente pas le mot de passe
  /// de quelqu'un parce qu'une deuxième école l'embauche.
  Future<ProfesseurCree> inscrireProfesseur({
    required String prenom,
    required String nom,
    required String telephone,
    String? courriel,
  }) async {
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.post<Map<String, dynamic>>(
        '/institution/teachers',
        data: {
          'firstName': prenom,
          'lastName': nom,
          'phone': telephone,
          'email': ?courriel,
        },
      ),
    );
    return ProfesseurCree.fromJson(corps);
  }

  /// Les professeurs de l'établissement connecté.
  Future<List<ProfesseurDeLEcole>> professeurs() async {
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.get<Map<String, dynamic>>('/institution/teachers'),
    );
    final liste = corps['teachers'] as List<dynamic>? ?? const [];
    return [
      for (final p in liste)
        ProfesseurDeLEcole.fromJson(p as Map<String, dynamic>),
    ];
  }

  /// Ajoute un élève à la classe d'un professeur.
  ///
  /// Deux appelants : le professeur lui-même, et l'école qui l'emploie.
  Future<EleveAjoute> ajouterEleve({
    required String teacherId,
    required String nom,
    required String telephone,
  }) async {
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.post<Map<String, dynamic>>(
        '/teachers/$teacherId/students',
        data: {'name': nom, 'phone': telephone},
      ),
    );
    return EleveAjoute.fromJson(corps);
  }

  /// Les élèves d'une classe.
  Future<List<EleveDeLaClasse>> eleves(String teacherId) async {
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.get<Map<String, dynamic>>('/teachers/$teacherId/students'),
    );
    final liste = corps['students'] as List<dynamic>? ?? const [];
    return [
      for (final e in liste)
        EleveDeLaClasse.fromJson(e as Map<String, dynamic>),
    ];
  }

  /// Les invitations qu'un professeur a reçues d'écoles.
  ///
  /// =========================================================================
  /// Pourquoi cette méthode arrive après coup
  /// =========================================================================
  ///
  /// La route `GET /teacher/invitations` existait depuis le 30/10. **Aucun
  /// client ne l'appelait.**
  ///
  /// Et pendant ce temps, l'écran de l'école disait au directeur, en toutes
  /// lettres : *« Il verra votre invitation dans son application et décide
  /// lui-même. »* C'était faux. L'invitation partait, la ligne
  /// `institution_teachers` passait en `INVITED`, et le professeur ne voyait
  /// rien — jamais.
  ///
  /// Le directeur, lui, voyait son invitation envoyée. Il aurait attendu une
  /// réponse qui ne pouvait pas venir, et conclu que le professeur l'ignorait.
  /// Aucune erreur, nulle part : une promesse écrite à l'écran, et rien
  /// derrière.
  ///
  /// --- Et un élève, depuis le 16/12 ------------------------------------
  ///
  /// Le même défaut, une deuxième fois : une école saisit ses élèves par leur
  /// numéro, et chacun doit accepter pour entrer dans sa classe. La route
  /// `/eleve/invitations` existait, le site la montrait, l'application non.
  /// Un élève qui n'a que l'APK restait « Invité » pour toujours.
  Future<List<Invitation>> invitations({bool eleve = false}) async {
    if (!isConfigured) return const [];
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.get<Map<String, dynamic>>(_cheminInvitations(eleve)),
    );
    final liste = corps['invitations'] as List<dynamic>? ?? const [];
    return [
      for (final i in liste) Invitation.fromJson(i as Map<String, dynamic>),
    ];
  }

  /// Accepte ou refuse une invitation.
  ///
  /// C'est **le professeur** qui décide, et c'est le fond de la chose : une
  /// école ne s'approprie pas quelqu'un en tapant son numéro. Le serveur ne
  /// laisse d'ailleurs passer la mise à jour que depuis `INVITED`, et
  /// seulement sur sa propre ligne.
  Future<String> repondre(
    String invitationId, {
    required bool accepte,
    bool eleve = false,
  }) async {
    final corps = await _appel<Map<String, dynamic>>(
      () => _dio.post<Map<String, dynamic>>(
        '${_cheminInvitations(eleve)}/$invitationId',
        data: {'accepte': accepte},
      ),
    );
    return corps['etat']?.toString() ?? (accepte ? 'acceptee' : 'refusee');
  }

  static String _cheminInvitations(bool eleve) =>
      eleve ? '/eleve/invitations' : '/teacher/invitations';

  Future<T> _appel<T>(Future<Response<T>> Function() requete) async {
    try {
      final reponse = await requete();
      final corps = reponse.data;
      if (corps == null) {
        throw const ClasseApiException('Le serveur a répondu sans contenu.');
      }
      return corps;
    } on DioException catch (erreur) {
      if (erreur.error is BackendUnavailable) {
        throw const ClasseApiException('Indisponible.', horsLigne: true);
      }
      // Le message du serveur plutôt qu'un message générique : « Ce numéro
      // appartient déjà à un compte qui n'est pas professeur » dit quoi
      // faire, « Une erreur est survenue » ne dit rien.
      final corps = erreur.response?.data;
      final message = corps is Map<String, dynamic>
          ? corps['error'] as String?
          : null;
      throw ClasseApiException(
        message ?? 'La demande n’a pas abouti.',
        horsLigne:
            erreur.type == DioExceptionType.connectionError ||
            erreur.type == DioExceptionType.connectionTimeout,
      );
    }
  }
}

class ClasseApiException implements Exception {
  const ClasseApiException(this.message, {this.horsLigne = false});

  final String message;
  final bool horsLigne;

  @override
  String toString() => message;
}

/// Ce que l'école lit après avoir inscrit un professeur.
class ProfesseurCree {
  const ProfesseurCree({
    required this.teacherId,
    required this.identifiant,
    this.motDePasse,
    this.courrielParti = false,
  });

  factory ProfesseurCree.fromJson(Map<String, dynamic> json) => ProfesseurCree(
    teacherId: json['teacherId'] as String? ?? '',
    identifiant: json['identifiant'] as String? ?? '',
    motDePasse: json['motDePasse'] as String?,
    courrielParti: json['courriel'] == 'parti',
  );

  final String teacherId;
  final String identifiant;

  /// `null` quand le compte existait déjà.
  final String? motDePasse;

  /// Le courriel est un confort en plus, jamais le seul chemin : l'écran
  /// montre le mot de passe même quand il est parti, parce qu'il peut ne
  /// pas arriver.
  final bool courrielParti;

  bool get compteNouveau => motDePasse != null;
}

class ProfesseurDeLEcole {
  const ProfesseurDeLEcole({
    required this.id,
    required this.prenom,
    required this.nom,
    required this.telephone,
    this.accroche,
  });

  factory ProfesseurDeLEcole.fromJson(Map<String, dynamic> json) =>
      ProfesseurDeLEcole(
        id: json['id'] as String? ?? '',
        prenom: json['firstName'] as String? ?? '',
        nom: json['lastName'] as String? ?? '',
        telephone: json['phone'] as String? ?? '',
        accroche: json['headline'] as String?,
      );

  final String id;
  final String prenom;
  final String nom;
  final String telephone;
  final String? accroche;

  String get nomComplet => '$prenom $nom'.trim();
}

class EleveAjoute {
  const EleveAjoute({
    required this.id,
    required this.inscrit,
    required this.sms,
  });

  factory EleveAjoute.fromJson(Map<String, dynamic> json) => EleveAjoute(
    id: json['id'] as String? ?? '',
    inscrit: json['status'] == 'ACTIVE',
    sms: json['sms'] as String? ?? '',
  );

  final String id;

  /// Vrai quand un compte portait déjà ce numéro : il est dans la classe
  /// tout de suite, et il n'y a personne à inviter.
  final bool inscrit;

  /// Le gabarit d'invitation, rendu tel quel. **Aucun opérateur n'est
  /// raccordé** : c'est à l'écran de proposer de l'envoyer, et à la personne
  /// de choisir par quoi.
  final String sms;
}

class EleveDeLaClasse {
  const EleveDeLaClasse({
    required this.id,
    required this.nom,
    required this.inscrit,
    this.telephone,
  });

  factory EleveDeLaClasse.fromJson(Map<String, dynamic> json) =>
      EleveDeLaClasse(
        id: json['id'] as String? ?? '',
        nom: json['name'] as String? ?? '',
        inscrit: json['inscrit'] == true,
        telephone: json['phone'] as String?,
      );

  final String id;
  final String nom;
  final bool inscrit;
  final String? telephone;
}

/// Une invitation reçue d'un établissement.
class Invitation {
  const Invitation({
    required this.id,
    required this.ecoleNom,
    required this.ecoleVille,
    this.classe = '',
    this.recueLe,
  });

  final String id;
  final String ecoleNom;

  /// La ville, affichée sous le nom : deux écoles peuvent porter le même nom
  /// dans deux villes, et accepter la mauvaise n'est pas rattrapable depuis
  /// cet écran.
  final String ecoleVille;

  /// La classe où l'école a inscrit l'élève. Vide pour un professeur : il
  /// rejoint l'établissement, pas une classe.
  final String classe;

  final DateTime? recueLe;

  factory Invitation.fromJson(Map<String, dynamic> json) {
    final ecole = json['ecole'] as Map<String, dynamic>? ?? const {};
    return Invitation(
      id: json['id']?.toString() ?? '',
      ecoleNom: ecole['nom']?.toString() ?? '',
      ecoleVille: ecole['ville']?.toString() ?? '',
      classe: json['classe']?.toString() ?? '',
      recueLe: DateTime.tryParse(json['recueLe']?.toString() ?? ''),
    );
  }
}
