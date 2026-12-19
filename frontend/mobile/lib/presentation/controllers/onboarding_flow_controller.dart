import '../../core/curriculum/stages.dart';
import '../../core/scheduling/plages.dart';
import 'dart:convert';

import 'package:flutter/services.dart' show rootBundle;
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../domain/entities/guinea_geography.dart';
import '../../domain/entities/onboarding_spec.dart';
import '../providers/core_providers.dart';

/// Parcours disponibles.
enum OnboardingAudience {
  /// Choix du profil. Ouvre l'inscription.
  intro('intro'),

  /// Écrans de présentation, montrés **après** la création du compte :
  /// on ouvre le compte, puis on explique. Conditionnés par le rôle, qui
  /// arrive en réponse initiale.
  presentation('presentation'),
  teacher('teacher_onboarding'),
  institution('institution_onboarding'),
  student('student_onboarding');

  const OnboardingAudience(this.asset);
  final String asset;

  String get path => 'assets/onboarding/$asset.json';

  /// Parcours correspondant au profil choisi dans `intro`.
  static OnboardingAudience? forRole(Object? role) => switch (role) {
    'TEACHER' => OnboardingAudience.teacher,
    'INSTITUTION' => OnboardingAudience.institution,
    'STUDENT' => OnboardingAudience.student,
    _ => null,
  };

  /// Le profil reel, derriere la carte choisie.
  ///
  /// La carte s'appelle `FAMILY` et ouvre un compte `STUDENT`. Elle en
  /// ouvrait deux jusqu'au 30/10 : la question « Etes-vous parent ? »
  /// departageait `PARENT` et `STUDENT`. Le role parent a disparu, donc la
  /// question aussi — elle n'avait plus qu'une reponse.
  ///
  /// Le nom `FAMILY` reste sur la carte : c'est le mot qui parle a
  /// quelqu'un qui arrive, et il ne traverse jamais le reseau.
  ///
  /// **Jumelle de `roleReel` du client web** (`src/onboarding/Signup.tsx`).
  /// Sans elle, `forRole('FAMILY')` rendait `null`, l'ecran retournait en
  /// silence, et le bouton « Continuer » ne faisait rien.
  ///
  /// La carte « Parent » est revenue le 19/12 (`FAMILY_PARENT`) : elle ouvre
  /// le meme compte, au nom de l'enfant, et un ecran du parcours eleve le
  /// lui explique.
  static String roleReel(Map<String, dynamic> reponses) {
    final choisi = reponses['role'];
    return choisi == 'FAMILY' || choisi == 'FAMILY_PARENT'
        ? 'STUDENT'
        : choisi as String;
  }
}

/// Decoupage administratif, charge une seule fois.
///
/// `keepAlive` : la liste sert a plusieurs champs du meme ecran et ne change
/// jamais pendant une session — la relire a chaque reconstruction ferait
/// clignoter les listes deroulantes.
final guineaGeographyProvider = FutureProvider<GuineaGeography>((ref) async {
  ref.keepAlive();
  final raw = await rootBundle.loadString(GuineaGeography.asset);
  return GuineaGeography.fromJson(jsonDecode(raw) as Map<String, dynamic>);
});

/// Charge la description du parcours depuis l'asset partage.
final onboardingSpecProvider =
    FutureProvider.family<OnboardingFlowSpec, OnboardingAudience>((
      ref,
      audience,
    ) async {
      final raw = await rootBundle.loadString(audience.path);
      return OnboardingFlowSpec.fromJson(
        jsonDecode(raw) as Map<String, dynamic>,
      );
    });

/// Listes du referentiel utilisables par `optionsSource`.
///
/// Le JSON ne fige jamais une liste susceptible d'evoluer en back-office
/// (§9) : il y fait référence par un nom, resolu ici.
final onboardingOptionsProvider =
    FutureProvider.family<List<OnboardingOption>, String>((ref, source) async {
      final catalog = ref.watch(catalogRepositoryProvider);

      switch (source) {
        case 'subjects':
          final items = await catalog.subjects();
          // Chaque matiere porte ses cycles ET les profils de lycee qui la
          // contiennent. Les deux familles ne se confondent pas : filtrer
          // sur `LYCEE` ne retient jamais un profil, et filtrer sur
          // `fil_soc` ne retient jamais un cycle.
          final filieres = await catalog.filieres();
          final byFiliere = <String, Set<String>>{};
          for (final f in filieres) {
            for (final id in f.subjectIds.split(',')) {
              if (id.isEmpty) continue;
              byFiliere.putIfAbsent(id, () => {}).add(f.id);
            }
          }

          // Les classes couvertes par au moins un profil : a partir de la
          // 12eme, le programme depend du profil et non plus du seul cycle.
          final parProfil = <String, Set<String>>{};
          for (final f in filieres) {
            for (final niveau in f.levelIds.split(',')) {
              if (niveau.isEmpty) continue;
              for (final id in f.subjectIds.split(',')) {
                if (id.isEmpty) continue;
                parProfil.putIfAbsent(niveau, () => {}).add(id);
              }
            }
          }

          // La classe ou chaque matiere s'enseigne.
          //
          // Sans cela, un filtre pose sur `level_ids` ne retient rien : les
          // matieres ne portaient que leur cycle, et « lvl_11 » ne figure
          // dans aucun cycle. C'est ce qui bloquait l'inscription d'un
          // professeur a l'etape des matieres, le 24/09.
          //
          // `catalog.levels()` ecarte deja les en-tetes de cycle : « Lycee »
          // n'est pas une classe a cocher.
          final byLevel = <String, Set<String>>{};
          for (final niveau in await catalog.levels()) {
            final duProfil = parProfil[niveau.id];
            for (final s in items) {
              final enseignee = duProfil != null
                  ? duProfil.contains(s.id)
                  : s.cycles.any(niveau.cycles.contains);
              if (enseignee) {
                byLevel.putIfAbsent(s.id, () => {}).add(niveau.id);
              }
            }
          }

          return [
            for (final s in items)
              OnboardingOption(
                value: s.id,
                label: s.name,
                // Cycle, profil de lycee et classes : trois familles qui ne
                // se confondent pas. Filtrer sur « LYCEE » ne retient jamais
                // un profil, et filtrer sur « lvl_11 » jamais un cycle.
                groups: [...s.cycles, ...?byFiliere[s.id], ...?byLevel[s.id]],
              ),
          ];

        case 'stages':
          // Les cinq paliers. L'identifiant EST la valeur de `cycle` d'un
          // niveau, donc l'etape suivante les apparie sans correspondance a
          // tenir.
          final paliers = await loadStages();
          return [
            for (final p in paliers)
              OnboardingOption(value: p.id, label: p.name, description: p.note),
          ];

        case 'filieres':
          // Les trois profils du second cycle. `groups` porte les classes
          // concernees, pour ne proposer le profil qu'a partir de la 12eme.
          final items = await catalog.filieres();
          return [
            for (final f in items)
              OnboardingOption(
                value: f.id,
                label: f.name,
                description: f.note.isEmpty ? null : f.note,
                groups: f.levelIds
                    .split(',')
                    .where((s) => s.isNotEmpty)
                    .toList(),
              ),
          ];

        case 'levels':
          final items = await catalog.levels();
          return [
            for (final l in items)
              OnboardingOption(
                value: l.id,
                label: l.name,
                // Le cycle permet a `optionsFilter` de ne montrer que les
                // classes du cycle enseigne — college et lycee compris, ce
                // que la categorie ne distingue pas.
                groups: l.cycles,
              ),
          ];

        case 'institution_roles':
          // Qui inscrit l'etablissement : la responsabilite d'un compte
          // engage une personne, pas une adresse.
          return const [
            OnboardingOption(
              value: 'DIRECTOR',
              label: 'Directeur / Directrice',
            ),
            OnboardingOption(value: 'FOUNDER', label: 'Fondateur / Fondatrice'),
            OnboardingOption(
              value: 'PEDAGOGY',
              label: 'Responsable pédagogique',
            ),
            OnboardingOption(
              value: 'ADMIN',
              label: 'Responsable administratif',
            ),
            OnboardingOption(
              value: 'HR',
              label: 'Responsable des ressources humaines',
            ),
            OnboardingOption(value: 'OTHER', label: 'Autre fonction'),
          ];

        case 'regions':
          // Les 10 regions administratives. La valeur enregistree est le
          // code : les noms bougent moins que les decoupages, mais un code
          // ne bouge pas du tout.
          final geography = await ref.watch(guineaGeographyProvider.future);
          return [
            for (final region in geography.regions)
              OnboardingOption(
                value: region.code,
                label: region.name,
                description: region.isSpecial
                    ? 'Région spéciale, découpée en communes'
                    : null,
              ),
          ];

        case 'prefectures':
          // Prefectures, ou communes pour Conakry. `groups` porte le code de
          // la region : c'est lui que `optionsFilter` compare a la reponse
          // precedente pour ne montrer que les subdivisions de la region
          // choisie.
          final geography = await ref.watch(guineaGeographyProvider.future);
          return [
            for (final division in geography.divisions)
              OnboardingOption(
                value: division.name,
                label: division.name,
                description: division.recent ? 'Préfecture récente' : null,
                groups: [division.regionCode],
              ),
          ];

        case 'cities':
          final cities = await catalog.cities();
          return [for (final c in cities) OnboardingOption(value: c, label: c)];

        case 'countries':
          // La cible initiale est la Guinée (§1) ; la liste s'etendra avec le
          // deploiement regional.
          return const [
            OnboardingOption(value: 'GN', label: 'Guinée'),
            OnboardingOption(value: 'SN', label: 'Senegal'),
            OnboardingOption(value: 'ML', label: 'Mali'),
            OnboardingOption(value: 'CI', label: 'Cote d’Ivoire'),
          ];

        case 'institutions':
          final institutions = await catalog.institutions();
          return [
            for (final i in institutions)
              OnboardingOption(value: i.id, label: i.name),
          ];

        default:
          return const [];
      }
    });

/// État d'avancement du parcours.
class OnboardingFlowState {
  const OnboardingFlowState({
    required this.spec,
    this.index = 0,
    this.answers = const {},
    this.portion = OnboardingPortion.inscription,
  });

  final OnboardingFlowSpec spec;
  final int index;

  /// Réponses indexees par `fieldId` — même forme que celle attendue par le
  /// front React, afin qu'un parcours entame sur un support puisse etre
  /// repris sur l'autre.
  final Map<String, dynamic> answers;

  /// Quelle moitie du parcours est rendue.
  final OnboardingPortion portion;

  /// Les étapes réellement parcourues, conditions appliquées.
  ///
  /// --- La frontiere de l’inscription (08/12) --------------------------
  ///
  /// « Simplifier les inscriptions : max 3 infos — nom, prenom, numero. »
  /// Le parcours ne rend donc que les ecrans qui creent le compte, et un
  /// pop-up annonce le reste.
  ///
  /// Un seul endroit a changer, et c’est voulu : la position, l’etape
  /// courante, la section et le compteur en decoulent tous, parce que rien
  /// d’autre ne lit la liste des etapes.
  List<OnboardingStep> get visible => switch (portion) {
    OnboardingPortion.inscription => spec.etapesInscription(answers),
    OnboardingPortion.essentiel => spec.etapesEssentielles(answers),
    OnboardingPortion.profil => spec.etapesProfil(answers),
  };

  /// Une réponse peut retirer des étapes : on ne sort jamais de la liste.
  int get position {
    final last = visible.length - 1;
    return index > last ? (last < 0 ? 0 : last) : index;
  }

  OnboardingStep get step => visible[position];
  OnboardingSection get section => spec.sectionOfStep(step);

  int get total => visible.length;
  bool get isLast => position >= total - 1;
  bool get isFirst => position == 0;
  double get progress => total == 0 ? 0 : (position + 1) / total;

  /// La question courante est-elle satisfaite ?
  bool get canContinue {
    final current = step;
    if (!current.type.collectsAnswer || current.optional) return true;

    switch (current.type) {
      case StepType.form:
        for (final field in current.fields) {
          final value = answers[field.id];
          // La longueur minimale se verifie meme sur un champ facultatif :
          // rempli a moitie, il serait refuse apres la creation du compte.
          final minimum = field.minLength;
          if (minimum != null && value is String && value.isNotEmpty) {
            if (value.length < minimum) return false;
          }
          // Un champ de cases cochees : c'est le nombre qui compte, pas le
          // fait d'etre non nul. Une liste vide n'est pas `null` — sans
          // cette ligne, un etablissement passerait l'ecran sans avoir
          // designe un seul jour, et l'offre partirait avec une semaine
          // vide.
          if (field.type == FieldType.days) {
            // Lecture tolerante, et non un transtypage.
            //
            // `value as List<dynamic>?` levait sur une chaine, et une chaine
            // arrive de deux endroits reels : une reponse d'avant le 22/10
            // rejouee depuis la file, et l'ancienne deroulante qui rendait
            // « MON_FRI ». Une exception ici ne vide pas une liste, elle
            // casse l'ecran — le bouton ne repond plus et rien ne s'affiche.
            final coches = value is List ? value : const <dynamic>[];
            final minimum = field.minSelected > 0
                ? field.minSelected
                : field.required
                ? 1
                : 0;
            if (coches.length < minimum) return false;
            continue;
          }
          if (!field.required) continue;
          if (value == null || (value is String && value.trim().isEmpty)) {
            return false;
          }
        }
        return true;

      case StepType.multiChoice:
        final selected = answers[current.fieldId] as List<dynamic>? ?? const [];
        return selected.length >=
            (current.minSelected > 0
                ? current.minSelected
                : current.required
                ? 1
                : 0);

      case StepType.singleChoice:
      case StepType.boolean:
      // Sans profil choisi, le parcours suivant n'existe pas.
      case StepType.roleSelect:
        return !current.required || answers[current.fieldId] != null;

      // Le curseur porte toujours une valeur, et une formule peut etre refusée.
      case StepType.range:
      case StepType.planSelect:
        return true;

      // Le depot de documents se passe : c'est la seule etape ou « Passer »
      // subsiste, un candidat n'ayant pas toujours son diplome sous la main.
      case StepType.upload:
        return true;

      // Un jour coche sans ses deux heures ne dit rien a une famille : elle
      // saurait que le professeur vient le mardi, sans savoir quand. Chaque
      // jour coche doit donc avoir une plage complete (19/12, comme le site).
      // Plus de plancher de trois jours : un seul suffit si l'etape est
      // obligatoire.
      case StepType.dayHours:
        final slots = answers[current.fieldId] as Map<String, dynamic>?;
        final valeurs = slots?.values.toList() ?? const [];
        final tousValides = valeurs.every(
          (h) => h is List && h.isNotEmpty && h.every(creneauValide),
        );
        if (!tousValides) return false;
        if (current.minSelected > 0) return valeurs.length >= current.minSelected;
        if (!current.required) return true;
        return valeurs.isNotEmpty;

      default:
        return true;
    }
  }

  /// ⚠ `portion` est recopiee, et ce n’est pas une precaution.
  ///
  /// Sans elle, `OnboardingFlowState` se reconstruit avec son defaut —
  /// `inscription` — et l’ecran de completion retombait sur la moitie
  /// inscription des la premiere reponse : la personne repondait a sa
  /// classe et se retrouvait a taper son numero.
  OnboardingFlowState copyWith({int? index, Map<String, dynamic>? answers}) =>
      OnboardingFlowState(
        spec: spec,
        index: index ?? this.index,
        answers: answers ?? this.answers,
        portion: portion,
      );
}

/// Quelle moitie du parcours est rendue.
///
/// `inscription` : les ecrans qui creent le compte — trois informations.
/// `essentiel` : ce qui decide du premier ecran, pose juste apres, quand
///   le compte existe deja et ne peut plus etre perdu.
/// `profil` : tout ce qui a ete repousse, et qui se complete ensuite.
///
/// Le meme controleur pour les deux. L’alternative etait un ecran de
/// completion par role : trois a ecrire, trois a tenir a jour, et un
/// eleve n’en avait **aucun** — sa classe, sa filiere et son ecole ne se
/// declaraient nulle part apres l’inscription.
enum OnboardingPortion { inscription, essentiel, profil }

/// Pilote un parcours décrit par un [OnboardingFlowSpec].

class OnboardingFlowController extends StateNotifier<OnboardingFlowState> {
  OnboardingFlowController(
    OnboardingFlowSpec spec, [
    OnboardingPortion portion = OnboardingPortion.inscription,
  ]) : super(
         OnboardingFlowState(
           spec: spec,
           answers: _defaults(spec),
           portion: portion,
         ),
       );

  /// Valeurs initiales declarees dans le JSON (`default`).
  static Map<String, dynamic> _defaults(OnboardingFlowSpec spec) {
    final values = <String, dynamic>{};
    for (final step in spec.steps) {
      if (step.defaultValue != null && step.fieldId != null) {
        values[step.fieldId!] = step.defaultValue;
      }
      for (final field in step.fields) {
        if (field.defaultValue != null) values[field.id] = field.defaultValue;
      }
    }
    return values;
  }

  /// Verse les réponses d'un parcours precedent sans ecraser celles deja
  /// saisies ici : la découverte alimente le parcours du profil.
  void seed(Map<String, dynamic> answers) {
    if (answers.isEmpty) return;
    state = state.copyWith(answers: {...answers, ...state.answers});
  }

  void setAnswer(String fieldId, dynamic value) {
    state = state.copyWith(answers: {...state.answers, fieldId: value});
  }

  /// Renseigne un champ et efface ceux qui en dependent.
  ///
  /// Sans cela, changer la region apres avoir choisi « Ratoma » garderait
  /// « Ratoma » dans les reponses : la liste ne l'affiche plus, mais c'est
  /// bien elle qui partirait en base. [dependents] sont les champs dont la
  /// liste est filtree par [fieldId].
  void setAnswerAndClear(
    String fieldId,
    dynamic value, {
    required Iterable<String> dependents,
  }) {
    final answers = {...state.answers, fieldId: value};
    for (final dependent in dependents) {
      answers.remove(dependent);
    }
    state = state.copyWith(answers: answers);
  }

  /// Bascule une valeur dans une selection multiple.
  /// Coche ou decoche une valeur d'une liste multiple.
  ///
  /// [max] plafonne la liste — `0` veut dire sans plafond. Le plafond est
  /// tenu **ici** et pas seulement a l'ecran : l'etiquette grisee est ce que
  /// l'usager voit, cette ligne est ce qui l'empeche. Les deux chemins de
  /// saisie (la nappe d'etiquettes et le champ de recherche) passent par
  /// cette methode, donc un seul endroit decide.
  ///
  /// Decocher n'est jamais refuse : un plafond atteint qui interdirait aussi
  /// de retirer figerait la reponse.
  void toggleMulti(
    String fieldId,
    String value, {
    String? allValue,
    int max = 0,
  }) {
    final current = List<String>.from(
      (state.answers[fieldId] as List<dynamic>? ?? const []).cast<String>(),
    );

    // « Toutes les matières » et une selection nominative s'excluent.
    if (allValue != null) {
      if (value == allValue) {
        setAnswer(
          fieldId,
          current.contains(allValue) ? <String>[] : [allValue],
        );
        return;
      }
      current.remove(allValue);
    }

    if (current.contains(value)) {
      current.remove(value);
    } else {
      if (max > 0 && current.length >= max) return;
      current.add(value);
    }
    setAnswer(fieldId, current);
  }

  bool isSelected(String fieldId, String value) {
    final answer = state.answers[fieldId];
    if (answer is List) return answer.contains(value);
    return answer == value;
  }

  void next() {
    if (state.isLast) return;
    state = state.copyWith(index: state.position + 1);
  }

  void back() {
    if (state.isFirst) return;
    state = state.copyWith(index: state.position - 1);
  }

  /// Réponses collectees, pretes a etre transmises ou converties en profil.
  Map<String, dynamic> get answers => Map.unmodifiable(state.answers);
}

/// La cle du fournisseur : une specification ET une portion.
///
/// Par la specification seule, les deux moities partageaient leur etat :
/// ouvrir la completion apres l’inscription aurait retrouve l’index et
/// les reponses de l’inscription, sur une liste d’etapes qui n’est pas la
/// meme. Elles ne coexistent pas aujourd’hui — deux routes distinctes —
/// mais c’est le genre de piege qui attend qu’on les mette cote a cote.
typedef ParcoursDemande = ({
  OnboardingFlowSpec spec,
  OnboardingPortion portion,
});

final onboardingFlowProvider = StateNotifierProvider.autoDispose
    .family<OnboardingFlowController, OnboardingFlowState, ParcoursDemande>(
      (ref, demande) =>
          OnboardingFlowController(demande.spec, demande.portion),
    );
