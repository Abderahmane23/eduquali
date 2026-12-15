import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/constants/app_constants.dart';
import '../../../core/constants/app_enums.dart';
import '../../../data/repositories/auth_repository.dart';
import '../../providers/core_providers.dart';
import '../../providers/session_providers.dart';
import '../../router/app_router.dart';
import '../../theme/app_theme.dart';
import '../../widgets/app_logo.dart';
import '../../widgets/common.dart';
import '../../widgets/interactions.dart';
import '../../widgets/marque.dart';

/// Connexion, d'après les maquettes du 23/09.
///
/// Le haut porte la marque sur le dégradé ; la feuille blanche, remontée
/// par-dessus, porte le formulaire. Cette découpe dit où l'on est avant de
/// demander quoi que ce soit — c'est le seul écran atteint sans être déjà
/// passé par l'application.
///
/// Le mot de passe reste facultatif : les comptes ouverts par l'inscription
/// n'en ont pas — ils s'ouvrent par code. Laisser le champ vide envoie donc
/// un code, et le dire ici évite de faire deviner.
class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _phone = TextEditingController();
  final _password = TextEditingController();

  bool _busy = false;
  bool _hidden = true;
  String? _error;

  @override
  void dispose() {
    _phone.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _start() async {
    setState(() {
      _busy = true;
      _error = null;
    });

    try {
      final auth = ref.read(authRepositoryProvider);

      // Sans mot de passe, on entre par le numéro seul : c'est le seul
      // moyen dont disposent les comptes créés par l'inscription, qui n'en
      // ont jamais reçu. Le code de confirmation a été retiré le 25/09 — il
      // affichait le chiffre à recopier, donc il ne vérifiait rien.
      // Un champ vide n'ouvre plus rien. Jusqu'au 02/10, la connexion sur le
      // numero seul ouvrait la session : connaitre un numero suffisait pour
      // entrer dans le compte qui le porte. Le parcours demande desormais un
      // mot de passe a l'inscription, et les comptes anterieurs passent par
      // « Mot de passe oublie » pour en poser un.
      if (_password.text.isEmpty) {
        setState(() => _error = 'Entrez votre mot de passe.');
        return;
      }
      final session = await auth.login(_phone.text, _password.text);
      await ref.read(sessionProvider.notifier).setSession(session);
      if (!mounted) return;
      context.go(Routes.homeFor(session.role));
    } on AuthException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// Ouvre un espace de démonstration déjà alimenté.
  Future<void> _demo(UserRole role) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final auth = ref.read(authRepositoryProvider);
      final session = switch (role) {
        UserRole.institution => await auth.loginAsDemoInstitution(),
        _ => await auth.loginAsDemoTeacher(),
      };
      await ref.read(sessionProvider.notifier).setSession(session);
      if (!mounted) return;
      context.go(Routes.homeFor(role));
    } on AuthException catch (error) {
      setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      // `marqueViolette` et non `heroStart`, qui porte le `Deprecated` de
      // la charte depuis qu'il n'y a plus de degrade. Meme valeur, et un
      // avertissement de moins.
      backgroundColor: AppColors.marqueViolette,
      body: Column(
        children: [
          const _Brand(),
          Expanded(
            child: Container(
              width: double.infinity,
              decoration: const BoxDecoration(
                color: AppColors.surfaceMuted,
                borderRadius: BorderRadius.only(
                  topLeft: Radius.circular(28),
                  topRight: Radius.circular(28),
                ),
              ),
              child: SafeArea(
                top: false,
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.xl,
                    AppSpacing.xl,
                    AppSpacing.xl,
                    AppSpacing.lg,
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      /*
                       * « Connexion », le titre du site.
                       *
                       * Il disait « Bienvenue », suivi de « Connectez-vous
                       * pour continuer ». Les deux s'en vont :
                       *
                       *   * « Bienvenue » ne dit pas ou l'on est. Un titre
                       *     d'ecran nomme l'ecran ;
                       *   * « Connectez-vous pour continuer » redit le titre
                       *     et le bouton. Trois facons de dire la meme
                       *     chose sur un ecran qui en demande deux.
                       *
                       * 28 points descendent a 26 : le titre tient sur une
                       * ligne, et c'est la seule contrainte qui compte.
                       */
                      const Text(
                        'Connexion',
                        style: TextStyle(
                          fontSize: 26,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const Gap(AppSpacing.xl),

                      const _Label('Numéro de téléphone'),
                      TextField(
                        controller: _phone,
                        keyboardType: TextInputType.phone,
                        decoration: const InputDecoration(
                          // L'exemple du site, au caractere pres.
                          hintText: '620 12 12 12',
                          prefixIcon: Icon(Icons.phone_outlined, size: 20),
                          prefixText: '${AppConstants.phonePrefix} ',
                          // L'indication du site : elle dit le nombre de
                          // chiffres ET l'absence d'indicatif, qui sont les
                          // deux choses qu'on se demande devant ce champ.
                          //
                          // L'exemple est parti le 30/10 : rendu à 360
                          // points, la ligne se coupait sur « Exemple : … »,
                          // et l'exemple est **déjà dans le champ** juste
                          // au-dessus. Deux fois la même chose, dont une
                          // tronquée.
                          helperText: '9 chiffres, sans l’indicatif',
                        ),
                      ),
                      const Gap(AppSpacing.lg),

                      // Plus « facultatif » depuis le 02/10 : le parcours
                      // demande desormais un mot de passe, et laisser ce champ
                      // vide n'ouvre plus rien. Un compte cree avant cette
                      // date n'en a aucun — « Mot de passe oublie », juste en
                      // dessous, est le chemin pour en poser un.
                      const _Label('Mot de passe'),
                      TextField(
                        controller: _password,
                        obscureText: _hidden,
                        onSubmitted: (_) => _start(),
                        decoration: InputDecoration(
                          hintText: '••••••••',
                          prefixIcon: const Icon(Icons.lock_outline, size: 20),
                          suffixIcon: IconButton(
                            onPressed: () => setState(() => _hidden = !_hidden),
                            // Le nom suit l'action a venir, pas l'etat
                            // courant : « Afficher » quand c'est masque.
                            tooltip: _hidden
                                ? 'Afficher le mot de passe'
                                : 'Masquer le mot de passe',
                            icon: Icon(
                              _hidden
                                  ? Icons.visibility_outlined
                                  : Icons.visibility_off_outlined,
                              size: 20,
                            ),
                          ),
                        ),
                      ),

                      if (_error != null) ...[
                        const Gap(AppSpacing.lg),
                        InfoBanner(
                          message: _error!,
                          tone: StatusTone.danger,
                          icon: Icons.error_outline,
                        ),
                      ],

                      const Gap(AppSpacing.xl),
                      SizedBox(
                        height: 56,
                        child: FilledButton(
                          onPressed: _busy ? null : _start,
                          style: FilledButton.styleFrom(
                            shape: const StadiumBorder(),
                            // La famille, nommee. Un `textStyle` local
                            // **remplace** celui du theme : sans
                            // `fontFamily`, le libelle retombait sur la
                            // police du systeme, et ce bouton s'ecrivait
                            // en Roboto au milieu d'un ecran en Gabarito.
                            // C'est exactement ce que la note du theme
                            // annonce, et la regression est passee par un
                            // style pose a la main.
                            textStyle: const TextStyle(
                              fontFamily: AppTheme.fontTitre,
                              fontSize: 18,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              /*
                               * « Me connecter », le libelle du site.
                               *
                               * Il disait « Recevoir mon code par SMS », et
                               * **c'etait faux**. Le commentaire d'origine se
                               * defendait — « un bouton dit ce qui va se
                               * passer ; ici il part un SMS » — mais plus
                               * aucun SMS ne part : `_start` appelle
                               * `auth.login(numero, mot de passe)` et entre
                               * directement. Le code de confirmation a ete
                               * retire le 25/09, et le libelle est reste.
                               *
                               * Un bouton qui annonce un SMS qui n'arrive
                               * jamais fait attendre, puis recommencer, puis
                               * renoncer — et rien a l'ecran ne dit que
                               * l'attente est vaine.
                               */
                              Text(_busy ? 'Connexion…' : 'Me connecter'),
                              if (!_busy) ...[
                                const SizedBox(width: AppSpacing.sm),
                                const Icon(Icons.arrow_forward, size: 20),
                              ],
                            ],
                          ),
                        ),
                      ),

                      /*
                       * L'ordre du site : le mot de passe oublie **sous** le
                       * bouton, et la creation de compte en dernier.
                       *
                       * « On ne cherche ce lien qu'apres avoir essaye : place
                       * au-dessus, il propose d'abandonner a quelqu'un qui
                       * n'a encore rien tente. » C'est la note du site, et
                       * elle vaut ici.
                       *
                       * Les deux liens etaient cote a cote, separes d'un
                       * filet. Un rang de deux actions de meme poids fait
                       * choisir entre elles ; elles ne sont pas de meme
                       * poids.
                       */
                      const Gap(AppSpacing.md),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          TextButton(
                            onPressed: _busy
                                ? null
                                : () => context.push(Routes.passwordReset),
                            child: const Text('Mot de passe oublié ?'),
                          ),
                        ],
                      ),

                      /*
                       * La derniere ligne du site, mot pour mot.
                       *
                       * « Creer mon profil verifie » et non « Creer un
                       * compte » : c'est le seul endroit de ce parcours ou le
                       * mot **verifie** apparait, et c'est l'argument que le
                       * produit peut prouver — identite, diplome et
                       * competence controles un par un.
                       */
                      /*
                       * --- La ligne débordait (30/10) -------------------
                       *
                       * Un `Row` de deux textes : « Pas encore de compte ? »
                       * puis le lien. À 360 points, les deux demandent 384
                       * points dans 312 disponibles, et Flutter peignait les
                       * rayures jaunes et noires du débordement **par-dessus
                       * le lien**, sur l'écran de connexion.
                       *
                       * Un `Wrap` à la place du `Row` : quand les deux
                       * tiennent sur une ligne, rien ne change ; quand ils ne
                       * tiennent pas, le lien passe dessous au lieu de sortir
                       * de l'écran.
                       *
                       * Vu en regardant le rendu, pas en lisant le code :
                       * `test/apercu/apercu.dart`.
                       */
                      Wrap(
                        alignment: WrapAlignment.center,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          const Text(
                            'Pas encore de compte ?',
                            style: TextStyle(
                              fontSize: 15,
                              color: AppColors.textSecondary,
                            ),
                          ),
                          TextButton(
                            onPressed: _busy
                                ? null
                                : () => context.push(Routes.signup),
                            style: TextButton.styleFrom(
                              minimumSize: const Size(0, 48),
                            ),
                            child: const Text('Créer mon profil vérifié'),
                          ),
                        ],
                      ),

                      // Accès de démonstration : un testeur ne peut pas
                      // ouvrir trois comptes pour voir trois espaces.
                      const Gap(AppSpacing.lg),
                      const Text(
                        'ACCÈS DÉMO',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 1.1,
                          color: AppColors.textTertiary,
                        ),
                      ),
                      const Gap(AppSpacing.md),
                      Wrap(
                        alignment: WrapAlignment.center,
                        spacing: AppSpacing.sm,
                        runSpacing: AppSpacing.sm,
                        children: [
                          for (final (role, label, icon) in [
                            (
                              UserRole.teacher,
                              'Professeur',
                              Icons.person_outline,
                            ),
                            (
                              UserRole.institution,
                              'École',
                              Icons.apartment_outlined,
                            ),
                          ])
                            _DemoChip(
                              label: label,
                              icon: icon,
                              onTap: _busy ? null : () => _demo(role),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Le haut de l'écran : la marque sur le dégradé.
class _Brand extends StatelessWidget {
  const _Brand();

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    // Un aplat, pas un degrade : la charte n en laisse aucun, et la
    // violette de la marque se suffit.
    decoration: const BoxDecoration(color: AppColors.marqueViolette),
    child: SafeArea(
      bottom: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.espace4,
          AppSpacing.espace5,
          AppSpacing.espace4,
          AppSpacing.espace5,
        ),
        child: Column(
          children: [
            /*
             * Le nom, et rien d'autre.
             *
             * Une tuile blanche de 84 px portait le symbole juste au-dessus :
             * le Q etait donc dessine deux fois, une fois seul et une fois
             * dans le logotype. La charte tranche — « utiliser le symbole
             * seul sous 18 px de haut, ou quand le nom est deja present ».
             * Il l'est, une ligne plus bas.
             *
             * Cent pixels gagnes, et le premier champ passe au-dessus de la
             * ligne de flottaison sur un telephone de 640.
             */
            const AppLogo.wordmarkLight(width: 190),
            const Gap(AppSpacing.espace3),
            /*
             * La signature de la marque.
             *
             * Elle remplace « La plateforme educative de confiance », et la
             * charte dit pourquoi en une ligne : « la confiance ne s'annonce
             * pas, elle se prouve, et la preuve de presence s'en charge ».
             * Une phrase qui se reclame de la confiance en demande ; celle-ci
             * dit ce qui distingue le produit — un professeur en direct, a
             * heure fixe, et non une bibliotheque de videos.
             *
             * Le mot surligne est « est la » : c'est la difference.
             */
            const Affiche(
              avant: 'Le professeur ',
              surligne: 'est là.',
              // 19 px : la signature tient alors sur une seule ligne dans les
              // 320 px utiles d'un telephone de 360. A 22, elle passait a la
              // ligne et coutait une hauteur de texte entiere.
              style: TextStyle(
                fontFamily: AppTheme.fontTitre,
                fontSize: 19,
                height: 1.2,
                fontWeight: FontWeight.w700,
              ),
              couleur: AppColors.marquePapier,
            ),
          ],
        ),
      ),
    ),
  );
}

/// Le nom d'un champ, posé au-dessus de lui.
///
/// Au-dessus et non dedans : un libellé flottant disparaît dès qu'on tape,
/// et il faut alors se rappeler ce qu'on était en train de remplir.
class _Label extends StatelessWidget {
  const _Label(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.sm),
    child: Text(
      text,
      style: const TextStyle(
        fontSize: 15,
        fontWeight: FontWeight.w600,
        color: AppColors.textPrimary,
      ),
    ),
  );
}

/// Une pastille d'accès de démonstration.
class _DemoChip extends StatelessWidget {
  const _DemoChip({
    required this.label,
    required this.icon,
    required this.onTap,
  });

  final String label;
  final IconData icon;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Pressable(
    onTap: onTap ?? () {},
    haptic: true,
    borderRadius: BorderRadius.circular(AppRadius.pill),
    child: Container(
      height: AppSpacing.touchTarget,
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg),
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.pill),
        border: Border.all(color: AppColors.border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 18, color: AppColors.primary),
          const SizedBox(width: AppSpacing.sm),
          Text(
            label,
            style: const TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w700,
              color: AppColors.primary,
            ),
          ),
        ],
      ),
    ),
  );
}
