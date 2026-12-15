import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../data/remote/supabase_auth_api.dart';
import '../../../domain/entities/onboarding_spec.dart';
import '../../providers/core_providers.dart';
import '../../controllers/onboarding_flow_controller.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/typeform_kit.dart';
import 'onboarding_steps.dart';

/// Rendu d'un parcours d'inscription décrit en JSON.
///
/// L'écran ne connait aucune question : il parcourt la description et delegue
/// le rendu au composant correspondant au type d'étape. Ajouter une question
/// se fait dans le JSON, sans toucher a ce fichier.
class OnboardingFlowScreen extends ConsumerWidget {
  const OnboardingFlowScreen({
    super.key,
    required this.audience,
    this.initialAnswers,
    this.portion = OnboardingPortion.inscription,
    this.onCompleted,
  });

  final OnboardingAudience audience;

  /// Quelle moitie du parcours est rendue.
  ///
  /// Par defaut l’inscription : un appel qui ne dit rien cree un compte.
  final OnboardingPortion portion;

  /// Réponses déjà collectées par un parcours précédent (la découverte).
  final Map<String, dynamic>? initialAnswers;

  /// Réponses collectees en fin de parcours.
  final void Function(Map<String, dynamic> answers)? onCompleted;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final specAsync = ref.watch(onboardingSpecProvider(audience));

    return specAsync.when(
      loading: () =>
          const Scaffold(body: Center(child: CircularProgressIndicator())),
      error: (error, _) => Scaffold(
        body: Center(
          child: EmptyState(
            icon: Icons.error_outline,
            title: 'Parcours indisponible',
            message: '$error',
          ),
        ),
      ),
      data: (spec) => _FlowBody(
        // La demande se construit ici : c’est le seul endroit qui connait
        // a la fois la specification chargee et la portion voulue.
        demande: (spec: spec, portion: portion),
        initialAnswers: initialAnswers,
        onCompleted: onCompleted,
      ),
    );
  }
}

class _FlowBody extends ConsumerStatefulWidget {
  const _FlowBody({
    required this.demande,
    this.initialAnswers,
    this.onCompleted,
  });

  final ParcoursDemande demande;
  final Map<String, dynamic>? initialAnswers;
  final void Function(Map<String, dynamic> answers)? onCompleted;

  @override
  ConsumerState<_FlowBody> createState() => _FlowBodyState();
}

class _FlowBodyState extends ConsumerState<_FlowBody> {
  /*
   * --- Le numéro déjà pris, dit à la première page (28/10) ---------------
   *
   * Le refus existait déjà, mais **à la fin** : Supabase rend
   * « already registered » à la création du compte. Pour l'entendre, il
   * fallait traverser tout le parcours — matières, classes, créneaux,
   * diplôme — puis apprendre qu'on avait un compte depuis le début.
   *
   * Trois états, et le troisième est celui qu'on oublie :
   *
   *   * `null` — pas demandé, numéro incomplet, ou **on ne sait pas** ;
   *   * `false` — demandé, et libre ;
   *   * `true` — demandé, et **pris**. C'est le seul qui arrête le bouton.
   *
   * « On ne sait pas » et « libre » mènent au même geste, et c'est voulu :
   * l'unicité est tenue par la base, qui refusera à la création. Ce qu'on
   * perd en cas de panne est le confort d'un refus précoce, pas la sûreté.
   */
  bool _numeroPris = false;

  /// Le numéro déjà interrogé, pour ne pas redemander le même.
  String _dernierDemande = '';

  Timer? _minuteur;

  @override
  void dispose() {
    // Sans cela, un délai qui se déclenche après la fermeture de l'écran
    // appelle `setState` sur un widget mort — une exception dans la console,
    // et rien à l'écran pour l'expliquer.
    _minuteur?.cancel();
    super.dispose();
  }

  /*
   * La question part quand le numéro est complet, et pas avant.
   *
   * **Un délai de 400 ms.** Le champ change à chaque frappe. Sans attente,
   * taper neuf chiffres enverrait neuf requêtes, dont huit sur un numéro
   * incomplet — et le serveur limite le débit à douze par minute. Le
   * formulaire se refuserait lui-même au deuxième essai.
   *
   * **Le même numéro n'est pas redemandé.** Revenir sur l'étape, corriger
   * puis défaire : sans ce garde, chaque aller-retour consomme le quota pour
   * une réponse qu'on a déjà.
   */
  void _verifierLeNumero(String saisi) {
    final national = SupabaseAuthApi.numeroNational(saisi);

    if (national.length != 9) {
      _minuteur?.cancel();
      _dernierDemande = '';
      if (_numeroPris && mounted) setState(() => _numeroPris = false);
      return;
    }

    if (national == _dernierDemande) return;
    _dernierDemande = national;

    _minuteur?.cancel();
    _minuteur = Timer(const Duration(milliseconds: 400), () async {
      final libre = await ref.read(numeroApiProvider).estLibre(saisi);

      // `libre == false` et non `!libre` : `null` veut dire « on ne sait
      // pas », et doit laisser passer. `!null` ne compile pas, mais
      // `libre != true` compilerait et bloquerait sur une panne réseau.
      if (!mounted) return;
      setState(() => _numeroPris = libre == false);
    });
  }

  @override
  void initState() {
    super.initState();
    // Les réponses de la découverte sont versées une seule fois, apres le
    // premier rendu : le contrôleur n'existe pas encore a la construction.
    final seed = widget.initialAnswers;
    if (seed == null || seed.isEmpty) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      ref.read(onboardingFlowProvider(widget.demande).notifier).seed(seed);
    });
  }

  @override
  Widget build(BuildContext context) {
    final demande = widget.demande;
    final spec = demande.spec;
    final onCompleted = widget.onCompleted;
    final state = ref.watch(onboardingFlowProvider(demande));
    final controller = ref.read(onboardingFlowProvider(demande).notifier);
    final step = state.step;

    /*
     * L'étape qui demande le numéro, repérée par le **type du champ** et non
     * par l'identifiant de l'étape : les quatre parcours la nomment `phone`
     * aujourd'hui, et un cinquième qui la nommerait autrement perdrait
     * silencieusement le contrôle.
     */
    final champNumero = step.fields
        .where((f) => f.type == FieldType.phone)
        .firstOrNull;

    if (champNumero != null) {
      _verifierLeNumero('${state.answers[champNumero.id] ?? ''}');
    }

    void advance() {
      // L'etat est relu ici, et non pris a la construction.
      //
      // Un ecran qui repond puis avance dans le meme geste — le choix du
      // profil — ecrit sa reponse juste avant d'appeler `advance`. Le widget
      // n'a pas encore ete reconstruit : l'etat capture plus haut ignore
      // cette reponse, et avec elle les etapes qu'elle vient de rendre
      // visibles. Le parcours se croyait alors termine et se refermait.
      final courant = ref.read(onboardingFlowProvider(demande));
      if (!courant.isLast) {
        controller.next();
        return;
      }
      // Fin de parcours : c'est l'appelant qui decide de la suite, et lui
      // seul.
      onCompleted?.call(controller.answers);
    }

    return TypeformScaffold(
      title: step.title,
      body: step.body,
      illustration: step.image == null
          ? null
          : OnboardingIllustrationView(image: step.image!),
      progress: state.progress,
      sectionLabel: '${state.position + 1}/${state.total}',
      onBack: state.isFirst ? null : controller.back,
      onContinue: advance,
      canContinue: state.canContinue && !_numeroPris,
      continueLabel: _continueLabel(step, state),
      secondary: step.type == StepType.planSelect
          ? TextButton(
              onPressed: () {
                controller.setAnswer(step.fieldId!, step.declineValue);
                advance();
              },
              child: Text(step.declineLabel ?? 'Plus tard'),
            )
          : step.optional && step.type.collectsAnswer
          ? TextButton(onPressed: advance, child: const Text('Passer'))
          : null,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          OnboardingStepView(demande: demande, step: step, onAdvance: advance),
          /*
            Le refus, sous le champ qu'il concerne.

            Il dit quoi faire, et non seulement ce qui ne va pas : quelqu'un
            qui recommence une inscription a oublié qu'il avait un compte, et
            « ce numéro est pris » seul le laisse devant un mur.
          */
          if (_numeroPris) ...[
            const Gap(AppSpacing.md),
            const InfoBanner(
              message:
                  'Ce numéro a déjà un compte. Connectez-vous plutôt que de '
                  'recommencer : vos cours et vos paiements y sont déjà.',
              tone: StatusTone.warning,
            ),
          ],
        ],
      ),
    );
  }

  String _continueLabel(OnboardingStep step, OnboardingFlowState state) {
    if (step.cta != null) return step.cta!;
    if (state.isLast) return 'Terminer';
    return 'Continuer';
  }
}

/// Aiguillage vers le composant correspondant au type d'étape.
class OnboardingStepView extends ConsumerWidget {
  const OnboardingStepView({
    super.key,
    required this.demande,
    required this.step,
    required this.onAdvance,
  });

  final ParcoursDemande demande;
  final OnboardingStep step;
  final VoidCallback onAdvance;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return switch (step.type) {
      StepType.statement => StatementStepView(step: step),
      StepType.stepsPreview => StepsPreviewStepView(step: step),
      StepType.carousel => CarouselStepView(step: step),
      StepType.roleSelect => RoleSelectStepView(
        demande: demande,
        step: step,
        onAdvance: onAdvance,
      ),
      StepType.form => FormStepView(demande: demande, step: step),
      StepType.singleChoice => SingleChoiceStepView(
        demande: demande,
        step: step,
        onAdvance: onAdvance,
      ),
      StepType.multiChoice => MultiChoiceStepView(demande: demande, step: step),
      StepType.boolean => BooleanStepView(
        demande: demande,
        step: step,
        onAdvance: onAdvance,
      ),
      StepType.range => RangeStepView(demande: demande, step: step),
      StepType.planSelect => PlanStepView(demande: demande, step: step),
      StepType.upload => UploadStepView(demande: demande, step: step),
      StepType.dayHours => DayHoursStepView(demande: demande, step: step),
    };
  }
}

/// Point d'entree : lance le parcours enseignant.
class TeacherOnboardingScreen extends StatelessWidget {
  const TeacherOnboardingScreen({super.key, this.onCompleted});

  final void Function(Map<String, dynamic>)? onCompleted;

  @override
  Widget build(BuildContext context) => OnboardingFlowScreen(
    audience: OnboardingAudience.teacher,
    onCompleted: onCompleted,
  );
}

/// Point d'entree : lance le parcours établissement.
class InstitutionOnboardingScreen extends StatelessWidget {
  const InstitutionOnboardingScreen({super.key, this.onCompleted});

  final void Function(Map<String, dynamic>)? onCompleted;

  @override
  Widget build(BuildContext context) => OnboardingFlowScreen(
    audience: OnboardingAudience.institution,
    onCompleted: onCompleted,
  );
}

/// Point d'entree : lance le parcours eleve.
///
/// Elle s'appelait `ParentOnboardingScreen` et ouvrait
/// `parent_onboarding.json`, qui demandait les memes choses que le parcours
/// eleve avec un prefixe `child_`. Le fichier a disparu le 30/10.
class EleveOnboardingScreen extends StatelessWidget {
  const EleveOnboardingScreen({super.key, this.onCompleted});

  final void Function(Map<String, dynamic>)? onCompleted;

  @override
  Widget build(BuildContext context) => OnboardingFlowScreen(
    audience: OnboardingAudience.student,
    onCompleted: onCompleted,
  );
}

/// Espacement standard entre le titre et les options.
const onboardingContentGap = Gap(AppSpacing.sm);
