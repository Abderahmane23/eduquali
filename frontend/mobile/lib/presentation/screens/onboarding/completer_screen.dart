import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../controllers/onboarding_flow_controller.dart';
import '../../providers/session_providers.dart';
import '../../router/app_router.dart' show Routes;
import '../../widgets/common.dart' show Gap;
import 'onboarding_flow_screen.dart';
import 'signup_completion.dart';

/// Compléter son profil, après l'inscription à trois informations.
///
/// --- Pourquoi le même moteur, et pas un écran par rôle -------------------
///
/// « Simplifier les inscriptions : max 3 infos — nom, prénom, numéro »
/// (07/12). Les autres questions ne sont pas supprimées : les matières d'un
/// professeur, la classe d'un élève et les critères d'une école font marcher
/// le rapprochement. Elles sont posées ici.
///
/// Ce que l'écran appelle à la fin — `attachLearner`, `attachTeacherProfile`,
/// `attachInstitutionNeeds`, `attachDocuments` — est exactement ce que la
/// route d'inscription appelait avant le 08/12. Ces quatre méthodes lisent
/// les réponses du parcours ; laissées à l'inscription, elles auraient reçu
/// des réponses vides et n'auraient rien écrit.
///
/// **Sans rien lever.** C'est le défaut du 04/10, celui que
/// `attachTeacherProfile` a été écrit pour corriger : un professeur inscrit
/// sans matières s'affiche chez les familles, son onglet d'offres reste vide
/// et aucune recherche par matière ne le trouve. Inscrit, visible,
/// introuvable.
///
/// --- Rien n'est obligatoire ici -----------------------------------------
///
/// Le compte existe déjà. On peut sortir et revenir : c'est la raison d'être
/// du bouton « Plus tard » du pop-up qui y mène. Enfermer quelqu'un dans un
/// questionnaire après lui avoir annoncé que son compte était prêt serait un
/// procédé trompeur, et la charte les refuse tous.
class CompleterScreen extends ConsumerWidget {
  const CompleterScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(currentSessionProvider);
    // `session.role` est un `UserRole` ; `SignupCompletion` et le parcours
    // parlent le code persisté en base. Un seul endroit traduit.
    final role = session?.role.code;
    final audience = OnboardingAudience.forRole(role);

    // Un administrateur n'a pas de parcours : il n'y a rien à compléter.
    if (session == null || role == null || audience == null) {
      return const _RienACompleter();
    }

    return OnboardingFlowScreen(
      audience: audience,
      portion: OnboardingPortion.profil,
      onCompleted: (answers) async {
        final completion = ref.read(signupCompletionProvider);
        final userId = session.userId;

        /*
         * Les quatre, dans le même ordre qu'à l'inscription avant le 08/12.
         *
         * Chaque appel ne fait rien pour les rôles qui ne le concernent pas,
         * et un échec ne doit pas bloquer quelqu'un sur un écran facultatif :
         * c'est la même règle qui laissait le compte exister quand l'un de
         * ces appels échouait.
         */
        await completion.attachLearner(role, userId, answers);
        await completion.attachDocuments(userId, answers);
        await completion.attachTeacherProfile(role, userId, answers);
        await completion.attachInstitutionNeeds(role, userId, answers);

        if (context.mounted) context.go(Routes.presentation);
      },
    );
  }
}

class _RienACompleter extends StatelessWidget {
  const _RienACompleter();

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Center(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Text(
              'Rien à compléter',
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.w800,
                color: AppColors.textPrimary,
              ),
            ),
            const Gap(AppSpacing.md),
            FilledButton(
              onPressed: () => context.go(Routes.presentation),
              child: const Text('Revenir'),
            ),
          ],
        ),
      ),
    ),
  );
}

/// Les ecrans essentiels, poses juste apres la creation du compte.
///
/// --- Pourquoi ils ne sont pas a l'inscription ---------------------------
///
/// Choix du proprietaire du 08/12 : « trois informations, puis ce qui decide
/// du premier ecran, apres la creation du compte ».
///
/// La difference est entiere. Un quatrieme champ a l'inscription se perd avec
/// tout le reste si la personne abandonne — il n'y a pas de compte. Pose ici,
/// le compte existe deja : quelqu'un qui ferme l'application le garde, et
/// retrouvera ces questions par le pop-up.
///
/// --- Pourquoi il n'y a pas de bouton « Passer » -------------------------
///
/// C'est tout l'objet du choix. Un professeur sans matieres declarees obtient
/// une liste d'offres vide et n'est trouve par aucune recherche par matiere :
/// inscrit, visible, introuvable. Lui laisser passer cet ecran, c'est le
/// laisser arriver sur un produit qui ne fait rien.
///
/// Il peut quitter l'application — on ne retient personne — et il reviendra
/// ici par le meme chemin.
///
/// ⚠ **Ce que cet ecran ne fait pas.** Il ne se reaffiche pas tout seul a la
/// prochaine ouverture : la session ne transporte ni la classe ni les
/// matieres, donc le routeur ne sait pas que la reponse manque sans un appel
/// de plus a chaque lancement. Quelqu'un qui ferme l'application ici
/// retrouve ces questions par le pop-up de son profil, pas par un barrage.
class EssentielScreen extends ConsumerWidget {
  const EssentielScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(currentSessionProvider);
    final role = session?.role.code;
    final audience = OnboardingAudience.forRole(role);

    if (session == null || role == null || audience == null) {
      return const _RienACompleter();
    }

    return OnboardingFlowScreen(
      audience: audience,
      portion: OnboardingPortion.essentiel,
      onCompleted: (answers) async {
        final completion = ref.read(signupCompletionProvider);
        final userId = session.userId;

        // Les quatre, comme a la completion : chacun ne fait rien pour les
        // roles qui ne le concernent pas, et un echec ne bloque pas.
        await completion.attachLearner(role, userId, answers);
        await completion.attachTeacherProfile(role, userId, answers);

        if (context.mounted) context.go(Routes.comptePret);
      },
    );
  }
}

/// Le pop-up « votre compte est pret », avec son adresse.
///
/// --- Pourquoi un ecran et non un appel ---------------------------------
///
/// Il etait appele depuis la route d'inscription, juste avant la
/// redirection. Il ne peut plus l'etre : les ecrans essentiels passent entre
/// les deux, et un appel attache a un contexte disparu ne s'affiche pas.
///
/// Le nombre est compte ICI et non a l'inscription : les reponses
/// essentielles sont donnees entre-temps, et il ne faut plus les compter.
class ComptePretScreen extends ConsumerStatefulWidget {
  const ComptePretScreen({super.key});

  @override
  ConsumerState<ComptePretScreen> createState() => _ComptePretState();
}

class _ComptePretState extends ConsumerState<ComptePretScreen> {
  bool _pose = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Une seule fois : `didChangeDependencies` repasse a chaque changement de
    // theme ou de taille de texte, et une feuille posee deux fois en empile
    // deux.
    if (_pose) return;
    _pose = true;
    WidgetsBinding.instance.addPostFrameCallback((_) => _poser());
  }

  Future<void> _poser() async {
    final session = ref.read(currentSessionProvider);
    final role = session?.role.code;
    final audience = OnboardingAudience.forRole(role);

    if (!mounted) return;
    if (role == null) {
      context.go(Routes.presentation);
      return;
    }

    var restantes = 0;
    if (audience != null) {
      try {
        final spec = await ref.read(onboardingSpecProvider(audience).future);
        restantes = spec.etapesProfil(const {}).length;
      } catch (_) {
        // Le parcours ne se charge pas : la feuille dit « ton compte est
        // pret » sans annoncer de nombre, ce qui reste vrai.
      }
    }

    if (!mounted) return;
    final completer = await montrerLePopUpDuCompte(
      context,
      role: role,
      restantes: restantes,
    );

    if (!mounted) return;
    context.go(
      completer ? Routes.completerLeProfil : Routes.presentation,
    );
  }

  @override
  Widget build(BuildContext context) =>
      const Scaffold(body: SizedBox.shrink());
}

/// Le pop-up qui annonce que le compte est prêt, et ce qui reste.
///
/// --- Les trois choses qu'il dit, dans cet ordre -------------------------
///
///   1. le compte existe — c'est la bonne nouvelle, et elle vient d'abord ;
///   2. ce qui reste, **avec sa raison**. « Il reste 7 questions » ne dit pas
///      à quoi elles servent, et une question dont on ne voit pas l'usage ne
///      se répond pas ;
///   3. deux sorties, toutes les deux aimables. « Plus tard » n'est pas
///      « Non » : la charte veut deux réponses dont aucune n'accuse.
Future<bool> montrerLePopUpDuCompte(
  BuildContext context, {
  required String role,
  required int restantes,
}) async {
  final completer = await showModalBottomSheet<bool>(
    context: context,
    // Pas de fermeture par un appui à côté : ce pop-up porte la seule
    // information qui explique pourquoi la moitié des questions a disparu.
    // La fermer par accident la perd.
    isDismissible: false,
    showDragHandle: true,
    builder: (_) => Padding(
      padding: const EdgeInsets.all(AppSpacing.lg),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Votre compte est prêt.',
            style: TextStyle(
              fontSize: 20,
              fontWeight: FontWeight.w800,
              color: AppColors.textPrimary,
            ),
          ),
          const Gap(AppSpacing.sm),

          // Le nombre, puis la raison. Au singulier quand il n'en reste
          // qu'une : « 1 questions » se voit, et se lit comme une
          // négligence.
          if (restantes > 0) ...[
            Text(
              'Il reste $restantes question${restantes == 1 ? '' : 's'}.',
              style: const TextStyle(
                fontSize: 15,
                color: AppColors.textPrimary,
              ),
            ),
            const Gap(AppSpacing.xs),
            Text(
              _pourquoiCompleter(role),
              style: const TextStyle(
                fontSize: 14,
                color: AppColors.textSecondary,
              ),
            ),
          ] else
            const Text(
              'Vous pouvez commencer.',
              style: TextStyle(fontSize: 15, color: AppColors.textSecondary),
            ),

          const Gap(AppSpacing.lg),
          Row(
            children: [
              // « Plus tard », et jamais « Non » : les deux réponses sont
              // aimables, et celle-ci ne reproche rien.
              Expanded(
                child: OutlinedButton(
                  onPressed: () => Navigator.of(context).pop(false),
                  child: const Text('Plus tard'),
                ),
              ),
              if (restantes > 0) ...[
                const Gap(AppSpacing.sm),
                Expanded(
                  child: FilledButton(
                    onPressed: () => Navigator.of(context).pop(true),
                    child: const Text('Compléter'),
                  ),
                ),
              ],
            ],
          ),
        ],
      ),
    ),
  );

  return completer ?? false;
}

/// Ce qu'une personne a encore à déclarer, et à quoi cela sert.
///
/// Le fait, pas la promesse : c'est la recherche par matière qui trouve un
/// professeur, et sans matière déclarée elle ne le trouve pas.
String _pourquoiCompleter(String role) => switch (role) {
  'TEACHER' =>
    'Sans vos matières et vos classes, aucune famille ne vous trouve en '
        'cherchant un professeur.',
  'INSTITUTION' =>
    'Vos matières et vos horaires décident des professeurs qu’on vous propose.',
  'STUDENT' => 'Votre classe décide des cours qu’on vous montre.',
  _ => 'Quelques questions pour que la plateforme vous serve.',
};
