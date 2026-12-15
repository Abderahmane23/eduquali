import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/constants/app_constants.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/remote/live_api.dart';
import '../../providers/core_providers.dart';
import '../../theme/app_theme.dart';
import '../../widgets/interactions.dart';
import '../quiz/quiz_miens_page.dart' show mesQuizProvider;
import '../../widgets/common.dart';
import '../../widgets/kit.dart';

/// Publier un cours en direct.
///
/// --- Le trou que cet écran comble ---------------------------------------
///
/// Il n'existait **aucun parcours de création**, ni ici ni sur le site. Les
/// cours en direct ne pouvaient venir que d'un semis manuel en base, et la
/// conséquence se lisait en chaîne : pas de cours, donc pas de séance, donc
/// pas de place payée, donc aucune présence, aucun groupe de discussion, et
/// rien dans « En direct ».
///
/// Trois fonctions terminées restaient invisibles, faute de ce formulaire.
///
/// --- Les quatre décisions, dans cet ordre -------------------------------
///
/// Matière et classe d'abord : elles décident à qui le cours est proposé. Puis
/// le prix, puis les créneaux. L'ordre n'est pas esthétique — un professeur
/// qui choisit son horaire avant de savoir pour quelle classe se trompe de
/// public.
class PublishCoursePage extends ConsumerStatefulWidget {
  const PublishCoursePage({super.key});

  @override
  ConsumerState<PublishCoursePage> createState() => _PublishCoursePageState();
}

class _PublishCoursePageState extends ConsumerState<PublishCoursePage> {
  final _titre = TextEditingController();
  final _description = TextEditingController();
  final _prix = TextEditingController(text: '45000');

  String? _matiereId;
  String? _niveauId;

  /// Les creneaux choisis, sous la forme `JOUR:PLAGE` — « MON:WD_18 ».
  ///
  /// Le serveur lit cette forme depuis le 25/10 : un identifiant nu y garde
  /// son ancien sens, « tous les jours de la plage », pour que les cours
  /// publies avant ne cessent pas de generer leurs seances.
  final _creneaux = <String>{};

  /// Quatre, demande le 25/10.
  ///
  /// Nomme ici parce que deux endroits l'emploient — le texte qui l'annonce
  /// et le refus qui l'applique — et qu'un plafond annonce a quatre mais
  /// applique a cinq est pire que pas de plafond.
  ///
  /// Le serveur borne a la meme valeur (`slotIds` max 4). Les deux doivent
  /// bouger ensemble, et c'est le serveur qui tranche : lui seul voit toutes
  /// les requetes.
  static const _creneauxMax = 4;
  int _places = 15;
  bool _envoi = false;

  @override
  void dispose() {
    for (final c in [_titre, _description, _prix]) {
      c.dispose();
    }
    super.dispose();
  }

  /// Ce qui manque pour pouvoir publier, dit en clair.
  ///
  /// Un bouton grisé sans explication se lit comme une panne : on dit donc
  /// quoi faire, au lieu de laisser deviner.
  String? get _manque {
    if (_matiereId == null) return 'Choisissez la matière.';
    if (_niveauId == null) return 'Choisissez la classe.';
    final prix = int.tryParse(_prix.text.trim());
    if (prix == null) return 'Le prix doit être un nombre.';
    /*
     * Les mêmes bornes que la contrainte en base, et que le Worker : les
     * refuser ici donne un message lisible plutôt qu'une erreur de serveur.
     *
     * Elles sont tenues par `shared/formules/formules.json` depuis A5 — elles
     * étaient tapées en chiffres à cinq endroits, dont trois divergeaient.
     */
    if (prix < AppConstants.prixSeanceMin) {
      return 'Le prix minimum est de ${Fmt.money(AppConstants.prixSeanceMin)}.';
    }
    if (prix > AppConstants.prixSeanceMax) {
      return 'Le prix maximum est de ${Fmt.money(AppConstants.prixSeanceMax)}.';
    }
    if (_creneaux.isEmpty) return 'Choisissez au moins un créneau.';
    return null;
  }

  /// Coche ou decoche une plage pour un jour.
  ///
  /// Le refus au-dela de quatre se dit **au moment du geste**, et non a
  /// l'envoi : un formulaire qui accepte cinq cases puis refuse a la fin
  /// fait recommencer, et on ne sait pas laquelle retirer.
  void _basculer(String jourCode, LiveSlot plage) {
    final cle = '$jourCode:${plage.id}';
    setState(() {
      if (_creneaux.remove(cle)) return;
      if (_creneaux.length >= _creneauxMax) {
        ScaffoldMessenger.of(context)
          ..clearSnackBars()
          ..showSnackBar(
            SnackBar(
              content: Text(
                '$_creneauxMax créneaux au maximum. Retirez-en un d’abord.',
              ),
            ),
          );
        return;
      }
      _creneaux.add(cle);
    });
  }

  /// Le quiz choisi, ou nul. Facultatif de bout en bout.
  String? _quizId;

  Future<void> _publier() async {
    final probleme = _manque;
    final messenger = ScaffoldMessenger.of(context);
    if (probleme != null) {
      messenger.showSnackBar(SnackBar(content: Text(probleme)));
      return;
    }

    setState(() => _envoi = true);
    try {
      final cours = await ref
          .read(liveApiProvider)
          .createCourse(
            subjectId: _matiereId!,
            levelId: _niveauId!,
            price: int.parse(_prix.text.trim()),
            seats: _places,
            slotIds: _creneaux.toList(),
            title: _titre.text,
            description: _description.text,
            quizId: _quizId,
          );
      if (!mounted) return;

      // Le nombre de séances est la vraie confirmation. « Cours publié » sans
      // séance ne veut rien dire : personne ne pourrait s'y inscrire.
      messenger.showSnackBar(
        SnackBar(
          content: Text(
            cours.sessionsCreated == 0
                ? 'Cours publié, mais aucune séance n’a pu être posée. '
                      'Vérifiez vos créneaux.'
                : '${cours.title} publié · ${cours.sessionsCreated} séance'
                      '${cours.sessionsCreated > 1 ? 's' : ''} programmée'
                      '${cours.sessionsCreated > 1 ? 's' : ''}',
          ),
        ),
      );
      ref.invalidate(myCoursesProvider);
      if (context.mounted) context.pop();
    } on LiveApiException catch (cause) {
      messenger.showSnackBar(SnackBar(content: Text(cause.message)));
    } finally {
      if (mounted) setState(() => _envoi = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final matieres = ref.watch(subjectsProvider).valueOrNull ?? const [];
    final niveaux = ref.watch(levelsProvider).valueOrNull ?? const [];
    /*
     * --- L'etat entier, et non sa valeur (25/10) ------------------------
     *
     * C'etait `ref.watch(liveSlotsProvider).valueOrNull ?? const []`.
     *
     * `valueOrNull` rend `null` **autant pendant le chargement qu'apres une
     * erreur**, et le `?? const []` ecrasait les deux dans la meme liste
     * vide. L'ecran affichait alors « Creneaux en cours de lecture… » — un
     * message d'attente — pour un appel qui avait deja echoue. L'attente ne
     * finissait jamais, et rien ne disait pourquoi.
     *
     * Signale le 21/10 : « les creneaux restent en cours de lecture et
     * n'arrivent jamais », et porte dans `chantiers.md` comme un defaut du
     * lot 1. C'est la meme faute que le catalogue, corrigee le meme jour
     * dans `catalogue_api` : **un echec qui ressemble a un etat normal.**
     *
     * On garde donc l'`AsyncValue` entier. Trois etats, trois phrases.
     */
    final etatDesCreneaux = ref.watch(liveSlotsProvider);
    final creneaux = etatDesCreneaux.valueOrNull ?? const <LiveSlot>[];

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: const Text('Publier un cours en direct'),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.lg,
            AppSpacing.lg,
            AppSpacing.lg,
            AppSpacing.xxl,
          ),
          children: [
            // Ce que le professeur gagne, avant qu'il saisisse quoi que ce
            // soit : c'est la raison pour laquelle il remplit ce formulaire.
            _Gain(prix: int.tryParse(_prix.text.trim()) ?? 0, places: _places),

            const Gap(AppSpacing.xl),
            FormSection(
              title: 'Ce que vous enseignez',
              children: [
                /*
                 * B1 : le titre et la description.
                 *
                 * Les deux contrôleurs existaient — déclarés, libérés, et
                 * **envoyés au serveur** — sans jamais être affichés. Chaque
                 * séance créée depuis le téléphone partait donc avec un titre
                 * vide, et rien ne le signalait : la grille retombe sur le
                 * nom de la matière, donc l'écran de l'élève avait l'air
                 * normal. Le professeur n'avait simplement aucun moyen de
                 * nommer son cours.
                 *
                 * Facultatif, et le dire : la colonne accepte le nul, et
                 * « Mathématiques » reste un repère correct. Ce qu'on gagne à
                 * le remplir, c'est de distinguer deux séances de la même
                 * matière dans la même semaine.
                 */
                const FieldLabel('Titre du cours', optional: true),
                TextField(
                  controller: _titre,
                  textCapitalization: TextCapitalization.sentences,
                  maxLength: 120,
                  decoration: const InputDecoration(
                    hintText: 'Le théorème de Thalès, révision',
                    counterText: '',
                  ),
                ),
                const Gap(AppSpacing.sm),
                const MetaText(
                  'Sans titre, l’élève lit le nom de la matière.',
                ),
                const Gap(AppSpacing.lg),

                const FieldLabel('Ce qu’on y fera', optional: true),
                TextField(
                  controller: _description,
                  maxLines: 3,
                  maxLength: 2000,
                  decoration: const InputDecoration(
                    hintText:
                        'Trois exercices corrigés, puis les questions de la '
                        'classe.',
                    counterText: '',
                  ),
                ),
                const Gap(AppSpacing.lg),

                const FieldLabel('Matière'),
                DropdownButtonFormField<String>(
                  initialValue: _matiereId,
                  isExpanded: true,
                  hint: const Text('Choisir une matière'),
                  items: [
                    for (final m in matieres)
                      DropdownMenuItem(value: m.id, child: Text(m.name)),
                  ],
                  onChanged: (v) => setState(() => _matiereId = v),
                ),
                const Gap(AppSpacing.md),
                const FieldLabel('Classe'),
                DropdownButtonFormField<String>(
                  initialValue: _niveauId,
                  isExpanded: true,
                  hint: const Text('Choisir une classe'),
                  items: [
                    for (final n in niveaux)
                      DropdownMenuItem(value: n.id, child: Text(n.name)),
                  ],
                  onChanged: (v) => setState(() => _niveauId = v),
                ),
                const Gap(AppSpacing.sm),
                const MetaText(
                  'La classe décide à qui le cours est proposé : un collégien '
                  'ne verra pas un cours de licence.',
                ),
              ],
            ),

            const Gap(AppSpacing.lg),
            FormSection(
              /*
               * --- Les sous-textes sont partis le 25/10 ---------------
               *
               * Trois `MetaText` : la fourchette de prix avec « la
               * plateforme retient 40 % », l'explication des quinze places,
               * et « les seances se repetent chaque semaine ». Retires a la
               * demande du proprietaire du produit. (Le taux cite valait
               * alors 40 % ; il est a 20 % depuis le 08/12.)
               *
               * **Ce qui compte pour le professeur reste affiche** : la
               * carte `_Gain`, en haut de ce formulaire, annonce en grand
               * « Une seance pleine vous rapporte » avec le net, et le
               * chiffre bouge quand il change son prix.
               *
               * Ce qui disparait, c'est le **taux** : il n'est plus ecrit
               * nulle part dans cet ecran. Le net suffit pour decider, mais
               * un professeur qui veut savoir ce que la plateforme prend ne
               * le lira plus ici. Signale plutot que corrige seul : c'est
               * une question de transparence commerciale, pas de mise en
               * page.
               */
              title: 'Le prix et les places',
              children: [
                const FieldLabel('Prix par élève et par séance'),
                UnitField(
                  controller: _prix,
                  unit: 'GNF',
                  hint: '45000',
                  onChanged: (_) => setState(() {}),
                ),
                const Gap(AppSpacing.md),
                FieldLabel('Places : $_places'),
                Slider(
                  value: _places.toDouble(),
                  min: 1,
                  max: 15,
                  divisions: 14,
                  label: '$_places',
                  onChanged: (v) => setState(() => _places = v.round()),
                ),
              ],
            ),

            const Gap(AppSpacing.lg),
            /*
             * --- Un quiz attache au cours (30/10) -------------------------
             *
             * La section ne s'affiche QUE si le professeur a au moins un quiz
             * publie — « if one is available », demande du 30/10.
             *
             * Et ce n'est pas qu'une economie de place : une liste vide avec
             * un titre « Quiz » ferait chercher comment en ajouter un depuis
             * cet ecran, alors que les quiz se creent ailleurs. Mieux vaut
             * que la section n'existe pas que de proposer un choix vide.
             *
             * Un brouillon n'y figure pas : attache, il serait annonce aux
             * familles qui reservent, et `quiz_a_passer` refuserait de le
             * servir — elles verraient « Quiz introuvable » apres avoir paye.
             */
            const Gap(AppSpacing.md),
            _ChoixDuQuiz(
              choisi: _quizId,
              onChoisi: (id) => setState(() => _quizId = id),
            ),

            FormSection(
              title: 'Quand',
              children: [
                /*
                 * --- Sept jours, quatre creneaux au plus (25/10) ---------
                 *
                 * C'etait une liste plate de cases a cocher, une par plage,
                 * et chaque plage valait **plusieurs jours en bloc** :
                 * cocher « Lun–Ven · 18 h – 19 h 30 » engageait cinq seances
                 * par semaine, et l'ecran ne le disait pas. Un professeur ne
                 * pouvait pas en choisir trois.
                 *
                 * Les sept jours sont maintenant montres, chacun avec les
                 * plages que le jeu partage lui accorde. **Le dimanche
                 * n'en a aucune**, et on le dit plutot que de le cacher :
                 * `shared/scheduling/slots.json` ne lui en donne pas, et
                 * masquer le jour laisserait croire a une erreur d'affichage.
                 *
                 * `scheduling.test.ts` verifie que le dimanche est bien vide
                 * cote serveur : le jour ou une plage lui est ajoutee, cette
                 * epreuve tombe et cet ecran la servira sans rien changer.
                 */
                if (etatDesCreneaux.isLoading)
                  const KitEmpty(
                    icon: Icons.schedule_outlined,
                    message: 'Créneaux en cours de lecture…',
                  )
                else if (etatDesCreneaux.hasError)
                  KitEmpty(
                    icon: Icons.cloud_off_outlined,
                    message:
                        'Les créneaux n’ont pas pu être lus. Vérifiez votre '
                        'connexion.',
                    actionLabel: 'Réessayer',
                    onAction: () => ref.invalidate(liveSlotsProvider),
                  )
                else if (creneaux.isEmpty)
                  const KitEmpty(
                    icon: Icons.schedule_outlined,
                    message: 'Aucun créneau ouvert pour le moment.',
                  )
                else ...[
                  MetaText(
                    'Choisissez jusqu’à $_creneauxMax créneaux. Chacun '
                    'donne une séance par semaine, quatre semaines à '
                    'l’avance.',
                  ),
                  const Gap(AppSpacing.sm),
                  for (final jour in LiveSlot.semaine)
                    _Jour(
                      nom: jour.nom,
                      plages: [
                        for (final c in creneaux)
                          if (c.days.contains(jour.code)) c,
                      ],
                      choisis: _creneaux,
                      onBascule: (plage) => _basculer(jour.code, plage),
                    ),
                ],
              ],
            ),

            /*
             * --- « Presentation (facultatif) » est partie le 25/10 -------
             *
             * Un titre et une description, tous deux facultatifs. Retiree a
             * la demande du proprietaire du produit, et la demande se
             * defend : une carte entiere pour deux champs qu'on peut laisser
             * vides, en bas d'un formulaire, est une carte que personne ne
             * remplit et qui fait quand meme defiler.
             *
             * **Rien ne se perd cote serveur** : `createCourse` recoit
             * toujours `title` et `description`, et les deux controleurs
             * restent dans cet ecran avec leur valeur vide. Laisse vide, le
             * titre reprend la matiere et la classe — c'est ce que disait le
             * sous-texte retire, et c'est toujours le comportement du
             * serveur.
             *
             * Les champs reviendront quand un professeur demandera a nommer
             * son cours, pas avant.
             */

            /*
             * --- Ce qui est parti avec elle, et n'aurait pas du ---------
             *
             * Le retrait de la carte a emporte **la barre de validation** :
             * le bandeau qui nomme ce qui manque, et le bouton « Publier le
             * cours ». Pendant une journee, un professeur pouvait remplir la
             * matiere, la classe, le prix, les places et ses quatre creneaux
             * — et n'avait aucun moyen de publier.
             *
             * Rien ne le disait. L'ecran n'etait pas en panne : il se
             * terminait, simplement, sur un formulaire complet et sans
             * sortie. C'est le defaut de ce depot, encore une fois : une
             * absence qui ressemble a une page qui finit.
             *
             * Trouve par `flutter analyze`, qui signalait `_publier` comme
             * jamais appelee. `publication_possible_test.dart` le garde
             * desormais, parce qu'un avertissement se lit une fois.
             */
            const Gap(AppSpacing.xl),
            if (_manque case final probleme?) ...[
              // Ce qui manque, nomme. Un bouton gris sans phrase laisse
              // chercher lequel des cinq champs retient la publication.
              InfoBanner(message: probleme, tone: StatusTone.warning),
              const Gap(AppSpacing.sm),
            ],
            SizedBox(
              height: 52,
              child: FilledButton.icon(
                onPressed: _envoi || _manque != null ? null : _publier,
                icon: const Icon(Icons.publish_outlined),
                label: Text(_envoi ? 'Publication…' : 'Publier le cours'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Ce que rapporte une séance pleine, calculé en direct.
///
/// Posé en tête du formulaire parce que c'est la réponse à « pourquoi est-ce
/// que je remplis ça ». Un professeur qui voit 405 000 francs par séance
/// remplit le reste.
class _Gain extends StatelessWidget {
  const _Gain({required this.prix, required this.places});

  final int prix;
  final int places;

  @override
  Widget build(BuildContext context) {
    final brut = prix * places;
    /*
     * Le partage passe par la constante, et non par un 0,60 tapé ici.
     *
     * C’était « 40 % pour la plateforme, 60 % pour le professeur », écrit à
     * la main. Le Worker, lui, encaissait la séance au taux des cours vidéo,
     * et le SQL des revenus recomptait 60/100 : trois chiffres pour un seul
     * geste. Un seul taux depuis le 08/12 — 20 % — et il vit dans
     * `formules.json`, que les épreuves des trois clients comparent.
     */
    final part = AppConstants.videoCourseNet(brut);

    return AppCard(
      color: AppColors.violettePale,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Une séance pleine vous rapporte',
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const Gap(2),
          // `prix` de la charte, avec sa police de titre et son espace entre
          // les milliers. `MoneyText` est le composant du kit pour cela : un
          // `Text` nu tombe sur la police du système, et tous les prix de
          // l'application étaient en Roboto sans que personne le voie.
          MoneyText(Fmt.money(part)),
          const Gap(4),
          MetaText(
            '$places élèves × ${Fmt.money(prix)} = ${Fmt.money(brut)}, '
            'dont ${100 - (AppConstants.videoCourseCommission * 100).round()} % '
            'pour vous',
          ),
        ],
      ),
    );
  }
}

/// Les créneaux que le serveur accepte.
final liveSlotsProvider = FutureProvider<List<LiveSlot>>(
  (ref) => ref.watch(liveApiProvider).slots(),
);

/// Les cours que ce professeur a déjà publiés.
final myCoursesProvider = FutureProvider<List<MyCourse>>(
  (ref) => ref.watch(liveApiProvider).myCourses(),
);

/// Un jour de la semaine, et les plages horaires qu'il offre.
///
/// --- Pourquoi le jour s'affiche meme sans plage -------------------------
///
/// Le dimanche n'a aucune plage : `shared/scheduling/slots.json` ne lui en
/// donne pas. Trois facons de le traiter, et une seule est honnete.
///
/// **Masquer le jour** laisserait un professeur chercher le dimanche dans une
/// liste de six jours et conclure a un bogue d'affichage. **Afficher une
/// ligne vide** sans un mot ferait pareil, en plus discret. On l'affiche donc
/// avec sa raison : « Aucun créneau ce jour-là ».
///
/// Un refus qui se dit coute une ligne ; un refus qui se devine coute un
/// message au support.
///
/// --- Pourquoi des puces et non des cases a cocher ----------------------
///
/// Les cases a cocher vivaient en liste verticale : six lignes pleine
/// largeur pour six plages. Avec sept jours, ca faisait quarante-deux lignes
/// — une page entiere a faire defiler pour choisir quatre choses.
///
/// Une puce par plage tient deux a trois par ligne, et la cible garde ses
/// quarante-huit points de haut, le plancher de la charte.
class _Jour extends StatelessWidget {
  const _Jour({
    required this.nom,
    required this.plages,
    required this.choisis,
    required this.onBascule,
  });

  final String nom;
  final List<LiveSlot> plages;

  /// Les creneaux deja choisis, sous la forme `JOUR:PLAGE`.
  final Set<String> choisis;

  final void Function(LiveSlot plage) onBascule;

  /// Le code de ce jour, retrouve par son nom.
  ///
  /// On ne le passe pas en parametre : il serait alors possible de poser un
  /// nom et un code qui ne correspondent pas, et l'ecran afficherait
  /// « Lundi » en cochant le mardi. Le nom suffit a le deduire, et la table
  /// de `LiveSlot` est la seule source.
  String get _code => LiveSlot.semaine
      .firstWhere((j) => j.nom == nom, orElse: () => (code: '', nom: nom))
      .code;

  @override
  Widget build(BuildContext context) {
    final texte = Theme.of(context).textTheme;

    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            nom,
            style: texte.titleSmall?.copyWith(
              fontWeight: FontWeight.w700,
              color: AppColors.encre,
            ),
          ),
          const Gap(AppSpacing.xs),
          if (plages.isEmpty)
            Text(
              'Aucun créneau ce jour-là.',
              style: texte.bodySmall?.copyWith(color: AppColors.crayon),
            )
          else
            Wrap(
              spacing: AppSpacing.sm,
              runSpacing: AppSpacing.sm,
              children: [
                for (final plage in plages)
                  _Plage(
                    label: plage.label,
                    choisie: choisis.contains('$_code:${plage.id}'),
                    onTap: () => onBascule(plage),
                  ),
              ],
            ),
        ],
      ),
    );
  }
}

/// Une plage horaire, choisie ou non.
class _Plage extends StatelessWidget {
  const _Plage({
    required this.label,
    required this.choisie,
    required this.onTap,
  });

  final String label;
  final bool choisie;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Material(
    color: choisie ? AppColors.violette : AppColors.feuille,
    borderRadius: BorderRadius.circular(AppRadius.pill),
    child: InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(AppRadius.pill),
      child: Container(
        // Quarante-huit : le plancher de la charte, et le minimum pour qu'un
        // pouce attrape la puce du premier coup. Une puce de trente points
        // demande deux essais, et on ne sait pas si le premier a compte.
        height: 48,
        alignment: Alignment.center,
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(AppRadius.pill),
          border: Border.all(
            color: choisie ? AppColors.violette : AppColors.ligne,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            // La coche n'apparait que choisie, et elle double la couleur :
            // la charte vise 7:1 en plein soleil, et un fond violette contre
            // un fond blanc se distingue mal derriere un reflet. Deux
            // signaux pour un etat, parce qu'un seul se perd dehors.
            if (choisie) ...[
              const Icon(Icons.check, size: 16, color: Colors.white),
              const Gap(AppSpacing.xs),
            ],
            Text(
              label,
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                fontWeight: choisie ? FontWeight.w700 : FontWeight.w500,
                // Blanc sur violette : 8,64:1 — mesure le 24/10 en corrigeant
                // la porte « Connexion », qui etait a 4,10.
                color: choisie ? Colors.white : AppColors.encre,
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

/// Le choix d'un quiz a attacher, s'il en existe.
///
/// --- Pourquoi les brouillons sont absents, et pourquoi c'est dit ------
///
/// On ne liste que les quiz `PUBLISHED`. Le serveur refuserait un brouillon
/// de toute facon (`attacher_quiz_au_direct`), mais le refuser a l'ecran
/// change ce que la personne vit : elle ne choisit pas quelque chose qui sera
/// rejete apres qu'elle a appuye sur « Publier ».
///
/// Et quand elle a des brouillons et aucun quiz publie, on le DIT — sinon la
/// section disparait et elle croit que la fonction n'existe pas, alors qu'il
/// lui manque un seul geste : lancer son quiz.
class _ChoixDuQuiz extends ConsumerWidget {
  const _ChoixDuQuiz({required this.choisi, required this.onChoisi});

  final String? choisi;
  final ValueChanged<String?> onChoisi;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final miens = ref.watch(mesQuizProvider).valueOrNull ?? const [];
    final publies = [
      for (final q in miens)
        if (!q.estBrouillon) q,
    ];

    if (publies.isEmpty) {
      // Des brouillons, mais rien de publie : on le dit, parce qu'il ne
      // manque qu'un geste.
      if (miens.isEmpty) return const SizedBox.shrink();
      return FormSection(
        title: 'Quiz',
        subtitle: 'Aucun de vos quiz n’est encore en ligne.',
        children: [
          InfoBanner(
            tone: StatusTone.info,
            message:
                'Vous avez ${miens.length} '
                '${miens.length == 1 ? 'brouillon' : 'brouillons'}. '
                'Lancez-en un depuis « Mes quiz » pour pouvoir l’attacher à '
                'ce cours.',
          ),
        ],
      );
    }

    return FormSection(
      title: 'Quiz',
      children: [
        for (final quiz in publies)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.sm),
            child: Pressable(
              onTap: () => onChoisi(choisi == quiz.id ? null : quiz.id),
              child: Container(
                constraints: const BoxConstraints(minHeight: 56),
                padding: const EdgeInsets.symmetric(
                  horizontal: AppSpacing.md,
                  vertical: AppSpacing.sm,
                ),
                decoration: BoxDecoration(
                  color: choisi == quiz.id
                      ? AppColors.violettePale
                      : AppColors.feuille,
                  border: Border.all(
                    color: choisi == quiz.id
                        ? AppColors.violette
                        : AppColors.ligne,
                  ),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Row(
                  children: [
                    Icon(
                      choisi == quiz.id
                          ? Icons.check_circle
                          : Icons.circle_outlined,
                      size: 22,
                      color: choisi == quiz.id
                          ? AppColors.violette
                          : AppColors.crayon,
                    ),
                    const Gap(AppSpacing.sm),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            quiz.titre,
                            style: Theme.of(context).textTheme.titleMedium,
                          ),
                          Text(
                            '${quiz.etapes} '
                            '${quiz.etapes == 1 ? 'question' : 'questions'}',
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),

        // Toucher le quiz choisi le retire. On le dit : une case qui se
        // decoche en se retouchant n'est pas evidente sur une liste.
        if (choisi != null)
          Text(
            'Touchez-le à nouveau pour ne pas en attacher.',
            style: Theme.of(context).textTheme.bodySmall,
          ),
      ],
    );
  }
}
