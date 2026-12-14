import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/constants/app_constants.dart';
import '../core/startup_report.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../data/local/positions_de_lecture.dart';
import 'providers/core_providers.dart';
import 'providers/session_providers.dart';
import 'router/app_router.dart';
import 'screens/billing/relance_essai.dart';
import 'screens/shared/startup_failure_screen.dart';
import 'theme/app_theme.dart';
import '../domain/usecases/subscription_rules.dart';

class EduqualiApp extends ConsumerWidget {
  const EduqualiApp({super.key, this.startup = const StartupReport.ok()});

  /// Ce que le demarrage a rencontre. Vide dans le cas normal.
  final StartupReport startup;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Une etape indispensable a echoue : l'application s'ouvre quand meme,
    // sur un ecran qui dit quoi. Router vers l'accueil afficherait des
    // listes vides, et l'on chercherait un probleme de donnees la ou il y a
    // un probleme de demarrage.
    if (startup.isBroken) return StartupFailureScreen(report: startup);

    /*
     * --- La purge des cours telecharges (07/12) ------------------------
     *
     * Decision du proprietaire : blocage immediat de la lecture, sept
     * jours pour renouveler, puis les fichiers de l’appareil partent.
     *
     * Pose ici, a la racine, et declenche par un changement de session :
     *
     *   * pas dans `main()` : la purge a besoin de l’echeance de
     *     l’abonnement, qui arrive avec la session, donc apres `runApp` ;
     *   * pas dans un `build` : effacer des fichiers au milieu d’un rendu
     *     les efface a chaque image.
     *
     * `ref.listen` se declenche a la connexion, a la reconnexion et au
     * renouvellement — les trois moments ou l’etat de l’abonnement peut
     * avoir change — et nulle part ailleurs.
     *
     * Ce qui est efface est decide par `copiesAEffacer` : seules les
     * copies qu’on sait retrouver chez l’hebergeur. Le fichier qu’un
     * professeur a filme et pas encore envoye reste, et c’est le point
     * delicat de toute cette affaire.
     */
    ref.listen(sessionProvider, (_, __) {
      final session = ref.read(currentSessionProvider);
      if (session == null) return;

      final due = purgeDue(
        SubscriptionPlan.fromCode(session.plan),
        session.planRenewsAt,
        DateTime.now(),
      );
      if (!due) return;

      // Sans `await` : rien a l’ecran n’attend ce resultat, et une purge
      // qui echoue repassera a la prochaine ouverture.
      SharedPreferences.getInstance().then(
        (prefs) => ref
            .read(courseContentRepositoryProvider)
            .purgerLesCopies(positions: PositionsDeLecture(prefs)),
      );
    });

    final router = ref.watch(routerProvider);

    /*
     * --- Le rappel de fin d'essai (14/12) ------------------------------
     *
     * Pose ici pour la meme raison que la purge : c'est un evenement du
     * compte, pas d'un ecran. Trois espaces — eleve, professeur, ecole —
     * ont chacun leur accueil ; le poser dans l'un oublierait les deux
     * autres.
     *
     * Il se declenche quand le serveur repond, et non a l'ouverture : la
     * reponse arrive apres l'accueil, donc la feuille ne se pose jamais sur
     * l'ecran de connexion. Et une seule fois par reponse — `avant` evite
     * qu'une seconde lecture, partie avant que « vu » soit arrive, la
     * remontre.
     */
    ref.listen(droitsDuCompteProvider, (avant, droits) {
      if (droits == null || !droits.relance) return;
      if (avant?.relance ?? false) return;

      WidgetsBinding.instance.addPostFrameCallback((_) {
        final sousLeNavigateur =
            router.routerDelegate.navigatorKey.currentContext;
        if (sousLeNavigateur == null || !sousLeNavigateur.mounted) return;
        montrerLaRelance(
          sousLeNavigateur,
          jours: droits.joursDEssaiRestants,
          vu: ref.read(abonnementApiProvider).relanceVue,
        );
      });
    });

    return MaterialApp.router(
      title: AppConstants.appName,
      debugShowCheckedModeBanner: false,
      /*
       * Le theme clair, et lui seul.
       *
       * --- Ce qui etait ecrit ici, et pourquoi c'etait faux --------------
       *
       * « Cahier par defaut, Tableau au choix de l'utilisateur — et le
       * reglage du telephone est ce choix. » L'intention etait bonne. Le
       * resultat ne l'etait pas : `theme` et `darkTheme` etaient fournis
       * **sans `themeMode`**, dont la valeur par defaut est
       * `ThemeMode.system`. Un telephone regle en sombre obtenait donc
       * `AppTheme.dark`, sans que rien ne le signale.
       *
       * Et la palette Tableau porte un vrai defaut de contraste. Rendue
       * cote a cote avec la claire (`tool/captures/theme_probe_test.dart`),
       * elle montre un champ de saisie ou le texte tape — « Aissatou » —
       * est a peine distinct du fond : on ecrit sans voir ce qu'on ecrit.
       * Le titre de l'ecran est dans le meme cas.
       *
       * Signale le 21/10 en trois fois — « les champs ont un fond noir »,
       * « le texte dedans est invisible », « le fond des pages est noir ».
       * Trois signalements, une seule cause.
       *
       * Aucune capture ne l'avait montre : toutes passent `AppTheme.light`
       * explicitement. Le defaut ne vivait que sur un vrai telephone, regle
       * en sombre.
       *
       * --- Et pourquoi forcer ne suffisait pas --------------------------
       *
       * Cette ligne a ete posee le 21/10 et **les trois signalements ont
       * tenu**. La raison est que la cause n'etait pas ici : Android
       * resolvait `values-night/styles.xml`, dont les themes heritaient de
       * `Theme.Black.NoTitleBar`, et aucun theme ne declarait
       * `forceDarkAllowed="false"` — One UI et MIUI etaient donc libres
       * d'inverser les couleurs de l'application. L'inversion a lieu **sous**
       * Flutter : ni ce fichier, ni `theme_clair_test.dart` qui rend l'arbre
       * sous une luminosite systeme sombre, ne pouvaient la voir.
       *
       * C'est la lecon du defaut, et elle vaut au-dela du theme : une
       * correction qui ne reproduit pas le symptome n'est pas une
       * correction, c'est une hypothese. Celle-ci a coute trois semaines.
       *
       * `AppTheme.dark` et `Palette.tableau` sont retires le 24/10, a la
       * demande explicite du proprietaire du produit. Un theme inatteignable
       * ne servait personne et faisait croire la cause trouvee.
       *
       * `themeMode` reste pose. Sans `darkTheme`, `MaterialApp` rendrait de
       * toute facon le theme clair — mais le jour ou quelqu'un ajoute un
       * `darkTheme`, cette ligne le neutralise au lieu de le laisser
       * s'appliquer en silence. C'est une ceinture par-dessus les bretelles,
       * et ce defaut-la a montre ce que coute de ne pas en avoir.
       */
      theme: AppTheme.light,
      themeMode: ThemeMode.light,
      routerConfig: router,
      locale: const Locale('fr'),
      supportedLocales: const [Locale('fr'), Locale('en')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      builder: (context, child) {
        // La mise a l'échelle du texte est bornée pour preserver la
        // hierarchie visuelle sur les appareils a grands reglages (§54).
        final media = MediaQuery.of(context);
        return MediaQuery(
          data: media.copyWith(
            textScaler: media.textScaler.clamp(
              minScaleFactor: 0.9,
              maxScaleFactor: 1.3,
            ),
          ),
          child: child ?? const SizedBox.shrink(),
        );
      },
    );
  }
}
