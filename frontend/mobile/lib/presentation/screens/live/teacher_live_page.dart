import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/remote/live_api.dart';
import '../../../domain/usecases/dossier_professeur.dart';
import '../../providers/core_providers.dart';
import '../../providers/session_providers.dart';
import '../../router/app_router.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';
import '../../widgets/marque.dart';

/// Démarrer un cours : la classe, qui est là, et comment faire venir le reste.
///
/// --- Ce que le professeur regarde avant d'ouvrir -----------------------
///
/// Une seule question : *est-ce que je commence ?* Elle se répond avec deux
/// nombres — combien sont attendus, combien sont entrés — et une liste de ceux
/// qui manquent. Tout le reste de l'écran existe pour agir sur cette liste.
///
/// --- Prévenir : une place, ou toutes -----------------------------------
///
/// Le bouton global sert le cas courant (« on commence ») ; le bouton par ligne
/// sert celui qui traîne. Les deux écrivent dans `notifications`, que seul le
/// serveur alimente.
///
/// **Aucun SMS.** Chaque message coûte, et prévenir quinze familles deux fois
/// par séance mangerait la marge du cours. Le jour où le SMS existera, ce sera
/// une décision avec un budget.
/// Quand une séance a lieu, en trois mots au plus.
///
/// « Aujourd’hui 16:00 » pour celle du jour, « Sam. 16:00 » ensuite. Une date
/// complète ne tiendrait pas dans une pastille, et le jour de la semaine est
/// ce avec quoi un professeur raisonne : il connaît son emploi du temps par
/// jour, pas par date.
///
/// --- Pourquoi la date revient au-delà d'une semaine --------------------
///
/// « Sam. » d'une séance qui est dans dix jours se lit « ce samedi », et
/// ferait rater un cours. Le libellé est une **pastille de navigation** : il
/// n'a pas besoin de dire la date, il a besoin de ne pas en dire une fausse.
///
/// Hors de la classe pour être éprouvable : c'est une règle de calendrier, et
/// une règle de calendrier se vérifie à la frontière, pas à l'œil.
String libelleDeSeance(DateTime debut, DateTime maintenant) {
  // Par **jour civil**, et non par heures écoulées : une séance demain à 8 h
  // vue à 23 h ce soir est à neuf heures d'ici, et « Aujourd'hui » serait faux.
  final jour = DateTime(debut.year, debut.month, debut.day);
  final aujourdhui = DateTime(
    maintenant.year,
    maintenant.month,
    maintenant.day,
  );
  final ecart = jour.difference(aujourdhui).inDays;
  final heure = Fmt.time(debut);

  if (ecart == 0) return 'Aujourd’hui $heure';
  if (ecart == 1) return 'Demain $heure';
  // Les six jours suivants seulement. Au septième, le nom du jour se
  // répète et ne distingue plus rien.
  if (ecart > 1 && ecart < 7) return '${Fmt.weekdayShort(debut)}. $heure';
  return '${Fmt.dateShort(debut)} $heure';
}

class TeacherLivePage extends ConsumerStatefulWidget {
  const TeacherLivePage({super.key});

  @override
  ConsumerState<TeacherLivePage> createState() => _TeacherLivePageState();
}

class _TeacherLivePageState extends ConsumerState<TeacherLivePage> {
  /// Ce qui retient encore ce professeur, ou `null` s'il peut publier.
  ///
  /// La regle vit dans `DossierProfesseur` : plusieurs chemins menent a la
  /// publication, et une porte ecrite a chaque porte s'ouvre differemment a
  /// la troisieme.
  ///
  /// Tant que le profil charge, on ne dit rien : annoncer « il vous manque
  /// votre identite » a quelqu'un qui l'a deposee, le temps d'une requete,
  /// est un mensonge court mais un mensonge.
  String? _pourquoiPasEncore(WidgetRef ref) {
    final profil = ref.watch(currentTeacherProfileProvider).valueOrNull;
    if (profil == null) return null;
    return DossierProfesseur.pourquoiPasEncore(profil);
  }

  /// Toutes les seances a venir, et non seulement celle qu'on ouvre.
  ///
  /// Le serveur en rend jusqu'a dix (`/live/teacher/sessions`). L'ecran n'en
  /// montrait **qu'une** — celle qu'on peut ouvrir maintenant, sinon la
  /// prochaine — et aucun chemin ne menait aux autres. Un professeur qui tient
  /// quatre creneaux par semaine ne pouvait donc pas savoir combien de places
  /// etaient vendues pour samedi, ni prevenir ces familles.
  List<TeacherSession> _seances = const [];

  TeacherSession? _choisie;
  Roster? _classe;
  String? _erreur;
  bool _charge = false;
  bool _envoi = false;
  Timer? _rafraichir;

  @override
  void initState() {
    super.initState();
    _charger();
    // La présence change pendant qu'on regarde : quelqu'un entre, quelqu'un
    // part. Vingt secondes, comme le rattrapage des points de contrôle.
    _rafraichir = Timer.periodic(const Duration(seconds: 20), (_) {
      if (mounted && _choisie != null) _relireClasse(_choisie!.id);
    });
  }

  @override
  void dispose() {
    _rafraichir?.cancel();
    super.dispose();
  }

  Future<void> _charger() async {
    try {
      final seances = await ref.read(liveApiProvider).teacherSessions();
      if (!mounted) return;
      // Celle qu'on peut ouvrir maintenant, sinon la prochaine : c'est celle
      // qu'on vient chercher dans les deux cas.
      final maintenant = DateTime.now();
      final ouvrable = seances
          .where((s) => s.canOpenAt(maintenant))
          .firstOrNull;
      setState(() {
        _seances = seances;
        _choisie = ouvrable ?? seances.firstOrNull;
        _charge = true;
      });
      if (_choisie != null) await _relireClasse(_choisie!.id);
    } on LiveApiException catch (cause) {
      if (!mounted) return;
      setState(() {
        _erreur = cause.message;
        _charge = true;
      });
    }
  }

  /// Passer a une autre seance.
  ///
  /// `_classe` est **remise a null** avant la lecture, et c'est le point
  /// delicat : la garder afficherait la classe de samedi sous le titre de
  /// jeudi, le temps d'une requete. Ce serait faux, personne ne le verrait, et
  /// le professeur previendrait les mauvaises familles.
  Future<void> _choisir(TeacherSession seance) async {
    if (seance.id == _choisie?.id) return;
    setState(() {
      _choisie = seance;
      _classe = null;
    });
    await _relireClasse(seance.id);
  }

  Future<void> _relireClasse(String sessionId) async {
    try {
      final classe = await ref.read(liveApiProvider).roster(sessionId);
      if (mounted) setState(() => _classe = classe);
    } catch (_) {
      // La classe est un confort : son échec ne doit pas empêcher d'ouvrir la
      // salle, qui est le geste principal de l'écran.
    }
  }

  Future<void> _prevenir({List<String>? places, bool tous = false}) async {
    final seance = _choisie;
    if (seance == null || _envoi) return;
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _envoi = true);
    try {
      final combien = await ref
          .read(liveApiProvider)
          .notifySession(seance.id, enrolmentIds: places, all: tous);
      messenger.showSnackBar(
        SnackBar(
          content: Text(
            combien == 0
                ? 'Personne à prévenir pour le moment.'
                : '$combien famille${combien > 1 ? 's' : ''} prévenue'
                      '${combien > 1 ? 's' : ''}.',
          ),
        ),
      );
    } on LiveApiException catch (cause) {
      messenger.showSnackBar(SnackBar(content: Text(cause.message)));
    } finally {
      if (mounted) setState(() => _envoi = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final seance = _choisie;
    final classe = _classe;
    final maintenant = DateTime.now();

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: const Text('Mon cours en direct'),
      ),
      body: SafeArea(
        child: !_charge
            ? const Center(child: CircularProgressIndicator())
            : seance == null
            ? Padding(
                padding: const EdgeInsets.all(AppSpacing.screenH),
                child: EmptyState(
                  icon: Icons.sensors_off_outlined,
                  title: 'Aucune séance programmée',
                  message:
                      _erreur ??
                      'Publiez votre premier cours : choisissez la matière, la '
                          'classe, le prix et vos créneaux. Les séances se '
                          'programment ensuite toutes seules.',
                  actionLabel: 'Publier un cours',
                  onAction: () => context.push(Routes.publishCourse),
                ),
              )
            : ListView(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.screenH,
                  AppSpacing.md,
                  AppSpacing.screenH,
                  AppSpacing.xxl,
                ),
                children: [
                  /*
                   * Le selecteur, et seulement s'il y a un choix a faire.
                   *
                   * Une rangee d'une seule pastille ferait croire a un filtre
                   * qui ne filtre rien — et prendrait la hauteur qui revient a
                   * la liste des eleves.
                   *
                   * Hors de la marge laterale de la liste : la rangee defile,
                   * et une pastille coupee au bord de l'ecran est ce qui dit
                   * qu'il y en a d'autres a droite.
                   */
                  if (_seances.length > 1) ...[
                    Padding(
                      padding: const EdgeInsets.only(bottom: AppSpacing.md),
                      child: FilterChipsRow(
                        items: [
                          for (final s in _seances)
                            (
                              label: libelleDeSeance(s.startsAt, maintenant),
                              icon: null,
                            ),
                        ],
                        selected: _seances.indexWhere((s) => s.id == seance.id),
                        onSelected: (i) => _choisir(_seances[i]),
                      ),
                    ),
                  ],

                  _Entete(seance: seance, classe: classe),

                  const Gap(AppSpacing.lg),
                  SizedBox(
                    height: 56,
                    child: FilledButton.icon(
                      onPressed: seance.canOpenAt(maintenant)
                          ? () => context.push(Routes.liveRoom(seance.id))
                          : null,
                      icon: const Icon(Icons.videocam_rounded),
                      label: Text(
                        seance.status == 'LIVE'
                            ? 'Reprendre le cours'
                            : 'Démarrer le cours',
                        style: const TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                  if (!seance.canOpenAt(maintenant)) ...[
                    const Gap(AppSpacing.sm),
                    // Dire pourquoi le bouton est gris. Un bouton inerte sans
                    // explication se lit comme une panne.
                    MetaText(
                      'La salle ouvre quinze minutes avant le début, à '
                      '${Fmt.time(seance.startsAt.subtract(const Duration(minutes: 15)))}.',
                    ),
                  ],

                  const Gap(AppSpacing.section),
                  KitSectionTitle(
                    // La seance passee, la question n'est plus « qui vient »
                    // mais « qui est venu ». Meme liste, meme place : c'est
                    // le titre qui dit a quel moment on la lit.
                    title: _passee(seance, maintenant)
                        ? 'Qui était là'
                        : 'Qui est attendu',
                    // On ne previent plus personne pour une seance finie :
                    // le bouton partirait vers un cours qui n'existe plus.
                    actionLabel:
                        _passee(seance, maintenant) ||
                            (classe?.absents.isEmpty ?? true)
                        ? null
                        : 'Prévenir tout le monde',
                    onAction: (classe?.absents.isEmpty ?? true)
                        ? null
                        : () => _prevenir(tous: true),
                  ),

                  /*
                   * Le recapitulatif, une fois la seance finie.
                   *
                   * Trois chiffres et une phrase : combien sont venus,
                   * combien de minutes en moyenne, combien ne sont jamais
                   * entres. C'est ce qu'un professeur regarde pour savoir
                   * s'il doit rappeler quelqu'un — et c'est la meme
                   * information que le parent voit de son cote, ce qui evite
                   * deux versions d'une meme seance.
                   */
                  if (classe != null && _passee(seance, maintenant)) ...[
                    _Recapitulatif(classe: classe, seance: seance),
                    const Gap(AppSpacing.lg),
                  ],

                  if (classe == null)
                    const KitEmpty(
                      icon: Icons.group_outlined,
                      message: 'Liste en cours de lecture…',
                    )
                  else if (classe.entries.isEmpty)
                    KitEmpty(
                      icon: Icons.group_outlined,
                      message:
                          'Aucune place vendue pour cette séance. Invitez des '
                          'familles que vous connaissez déjà.',
                      actionLabel: 'Ouvrir mon répertoire',
                      onAction: _ouvrirRepertoire,
                    )
                  else ...[
                    for (final eleve in classe.entries)
                      _LigneEleve(
                        eleve: eleve,
                        seance: seance,
                        passee: _passee(seance, maintenant),
                        envoiEnCours: _envoi,
                        onPrevenir: () =>
                            _prevenir(places: [eleve.enrolmentId]),
                      ),
                  ],

                  const Gap(AppSpacing.lg),
                  /*
                   * Publier un cours : la porte qui manquait. Sans elle, un
                   * professeur ne pouvait pas creer son propre cours, et la
                   * grille restait vide faute d'offre.
                   *
                   * Depuis le 22/10, elle est tenue. Un direct met un adulte
                   * face a des enfants, seul, pendant une heure : c'est la
                   * seule chose que fait ce produit qu'on ne peut pas
                   * reprendre apres coup.
                   *
                   * Le bouton reste **actif** et visible. Desactive, il
                   * laisserait chercher — et ce qu'un professeur doit faire
                   * est precisement ce qu'un bouton gris ne dit pas. Il mene
                   * au depot des pieces, avec la phrase qui nomme celle qui
                   * manque.
                   */
                  if (_pourquoiPasEncore(ref) case final raison?) ...[
                    InfoBanner(
                      message: raison,
                      tone: StatusTone.warning,
                      icon: Icons.verified_user_outlined,
                    ),
                    const Gap(AppSpacing.sm),
                    OutlinedButton.icon(
                      onPressed: () => context.push(Routes.teacherIdentityFlow),
                      icon: const Icon(Icons.badge_outlined),
                      label: const Text('Compléter mon dossier'),
                    ),
                  ] else
                    OutlinedButton.icon(
                      onPressed: () => context.push(Routes.publishCourse),
                      icon: const Icon(Icons.add_circle_outline),
                      label: const Text('Publier un nouveau cours'),
                    ),
                  const Gap(AppSpacing.sm),
                  // Sa classe : les eleves qu'il suit entre deux seances.
                  // Elle n'existait nulle part — un professeur ne pouvait
                  // joindre que les familles inscrites a une seance, donc
                  // jamais entre deux.
                  OutlinedButton.icon(
                    onPressed: () {
                      final id = ref.read(currentTeacherIdProvider);
                      if (id != null) context.push(Routes.classe(id));
                    },
                    icon: const Icon(Icons.groups_outlined),
                    label: const Text('Ma classe'),
                  ),
                  const Gap(AppSpacing.sm),
                  // Les devoirs et les notes, poses le 26/10. A cote de
                  // « Ma classe » parce que c'est la meme liste d'eleves : on
                  // y ajoute quelqu'un, puis on le note.
                  OutlinedButton.icon(
                    onPressed: () => context.push(Routes.devoirs),
                    icon: const Icon(Icons.fact_check_outlined),
                    label: const Text('Devoirs et notes'),
                  ),
                  const Gap(AppSpacing.sm),
                  OutlinedButton.icon(
                    onPressed: _ouvrirRepertoire,
                    icon: const Icon(Icons.contacts_outlined),
                    label: const Text('Inviter depuis mon répertoire'),
                  ),
                ],
              ),
      ),
    );
  }

  /// La seance est-elle finie ?
  ///
  /// Trente minutes apres la fin, et non a la minute pile : un cours deborde,
  /// et basculer la page en « qui etait la » pendant que le professeur parle
  /// encore serait faux.
  static bool _passee(TeacherSession seance, DateTime maintenant) =>
      maintenant.isAfter(
        seance.startsAt
            .add(Duration(minutes: seance.durationMinutes))
            .add(const Duration(minutes: 30)),
      );

  void _ouvrirRepertoire() {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => const _Repertoire(),
    );
  }
}

class _Entete extends StatelessWidget {
  const _Entete({required this.seance, required this.classe});

  final TeacherSession seance;
  final Roster? classe;

  @override
  Widget build(BuildContext context) {
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  seance.label,
                  style: const TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              if (seance.status == 'LIVE')
                // La pastille de la charte : `rouge` plein, et son
                // point. Une pastille de statut ordinaire en ton « danger »
                // disait la meme chose dans une forme differente.
                const EnDirect(),
            ],
          ),
          const Gap(AppSpacing.xs),
          MetaText('${Fmt.time(seance.startsAt)} – ${Fmt.time(seance.endsAt)}'),
          const Gap(AppSpacing.md),
          // Les deux nombres qui répondent à « est-ce que je commence ? ».
          //
          // Écrits à la main plutôt qu'avec `HeroStatStrip` : celui-ci se
          // dessine sur le dégradé de l'en-tête, avec des couleurs claires sur
          // fond sombre. Posé dans une carte blanche, il serait illisible.
          Row(
            children: [
              _Compte(
                value: '${classe?.present ?? 0}',
                label: 'en salle',
                tone: (classe?.present ?? 0) > 0
                    ? AppColors.success
                    : AppColors.textPrimary,
              ),
              _Compte(
                value: '${classe?.expected ?? seance.seatsTaken}',
                label: 'attendus',
              ),
              _Compte(value: '${seance.seats}', label: 'places'),
            ],
          ),
        ],
      ),
    );
  }
}

class _Compte extends StatelessWidget {
  const _Compte({required this.value, required this.label, this.tone});

  final String value;
  final String label;
  final Color? tone;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            value,
            style: TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w800,
              color: tone ?? AppColors.textPrimary,
            ),
          ),
          Text(
            label,
            style: const TextStyle(
              fontSize: 12,
              color: AppColors.textSecondary,
            ),
          ),
        ],
      ),
    );
  }
}

/// Le répertoire : les familles que le professeur connaît déjà.
///
/// **Rien n'est stocké.** La liste est dérivée des relations qui existent —
/// séances suivies, contrats en cours — et disparaît d'elle-même quand la
/// relation s'arrête. Une table de contacts serait une copie permanente des
/// coordonnées d'enfants, et une copie diverge : le contrat se termine, la ligne
/// reste. Voir `/live/teacher/contacts`.
class _Repertoire extends ConsumerWidget {
  const _Repertoire();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final contacts = ref.watch(teacherContactsProvider);

    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.screenH,
          0,
          AppSpacing.screenH,
          AppSpacing.lg,
        ),
        child: contacts.when(
          loading: () => const Padding(
            padding: EdgeInsets.all(AppSpacing.xl),
            child: Center(child: CircularProgressIndicator()),
          ),
          error: (error, _) => Padding(
            padding: const EdgeInsets.all(AppSpacing.lg),
            child: EmptyState(
              icon: Icons.cloud_off_outlined,
              title: 'Répertoire indisponible',
              message: '$error',
            ),
          ),
          data: (liste) => Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Mon répertoire',
                style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700),
              ),
              const Gap(AppSpacing.xs),
              const MetaText(
                'Les familles que vous connaissez déjà : séances suivies et '
                'contrats en cours.',
              ),
              const Gap(AppSpacing.lg),
              if (liste.isEmpty)
                const KitEmpty(
                  icon: Icons.contacts_outlined,
                  message:
                      'Votre répertoire se remplit tout seul : une famille y '
                      'entre dès qu’elle suit une de vos séances ou signe un '
                      'contrat avec vous.',
                )
              else
                Flexible(
                  child: ListView.builder(
                    shrinkWrap: true,
                    itemCount: liste.length,
                    itemBuilder: (context, i) => ListItemCard(
                      leading: InitialsTile(name: liste[i].name),
                      title: liste[i].name,
                      // D'où je la connais : une liste de noms sans contexte
                      // ne dit pas à qui l'on écrit.
                      subtitle: liste[i].origin,
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

final teacherContactsProvider = FutureProvider<List<TeacherContact>>(
  (ref) => ref.watch(liveApiProvider).teacherContacts(),
);

/// Le recapitulatif d'une seance finie.
///
/// Trois chiffres, et une phrase qui dit quoi en faire. Jamais un
/// pourcentage : « 12 sur 15 » se verifie, « taux de presence 80 % » demande
/// de croire un calcul.
class _Recapitulatif extends StatelessWidget {
  const _Recapitulatif({required this.classe, required this.seance});

  final Roster classe;
  final TeacherSession seance;

  @override
  Widget build(BuildContext context) {
    final venus = classe.entries.where((e) => e.minutes > 0).toList();
    final absents = classe.entries.where((e) => e.minutes == 0).toList();

    // La moyenne sur ceux qui sont venus, pas sur la classe entiere : deux
    // absents feraient tomber une moyenne de classe sans rien dire de ce que
    // les presents ont suivi.
    final moyenne = venus.isEmpty
        ? 0
        : (venus.fold<int>(0, (t, e) => t + e.minutes) / venus.length).round();

    return KitCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: _Compte(
                  value: '${venus.length}',
                  label: 'sur ${classe.entries.length} sont venus',
                ),
              ),
              Expanded(
                child: _Compte(value: '$moyenne', label: 'minutes en moyenne'),
              ),
            ],
          ),
          if (absents.isNotEmpty) ...[
            const Gap(AppSpacing.espace3),
            /*
             * Les absents, nommes.
             *
             * « Ne jamais faire de reproche » vaut pour l'eleve, pas pour le
             * professeur : lui a besoin de savoir a qui ecrire. La phrase
             * reste neutre et propose la suite — l'enregistrement — plutot
             * que de constater.
             */
            Text(
              absents.length == 1
                  ? '${absents.first.name} n’est pas venu. '
                        'L’enregistrement reste disponible.'
                  : '${absents.map((e) => e.name).join(', ')} '
                        'ne sont pas venus. L’enregistrement reste '
                        'disponible.',
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
        ],
      ),
    );
  }
}

/// Un eleve dans la liste : avant, pendant, apres.
class _LigneEleve extends StatelessWidget {
  const _LigneEleve({
    required this.eleve,
    required this.seance,
    required this.passee,
    required this.envoiEnCours,
    required this.onPrevenir,
  });

  final RosterEntry eleve;
  final TeacherSession seance;
  final bool passee;
  final bool envoiEnCours;
  final VoidCallback onPrevenir;

  @override
  Widget build(BuildContext context) {
    // Apres la seance, la ligne du temps remplace le sous-titre : elle dit
    // non seulement combien de minutes, mais **lesquelles** — entre a la
    // vingtieme minute ou parti avant la fin ne se rattrapent pas pareil.
    if (passee) {
      return Padding(
        padding: const EdgeInsets.only(bottom: AppSpacing.espace3),
        child: KitCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  InitialsTile(
                    name: eleve.name,
                    tone: eleve.minutes > 0
                        ? StatusTone.success
                        : StatusTone.neutral,
                  ),
                  const Gap(AppSpacing.espace3),
                  Expanded(
                    child: Text(
                      eleve.name,
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                  ),
                  if (eleve.minutes > 0)
                    Statut(
                      '${eleve.minutes} min',
                      ton: TonStatut.ok,
                      icone: Icons.check_rounded,
                    )
                  else
                    const Statut(
                      'Absent',
                      ton: TonStatut.ko,
                      icone: Icons.close_rounded,
                    ),
                ],
              ),
              if (eleve.minutes > 0) ...[
                const Gap(AppSpacing.espace2),
                LigneDuTemps(
                  minutesSuivies: eleve.minutes,
                  minutesTotales: seance.durationMinutes,
                ),
              ],
            ],
          ),
        ),
      );
    }

    return ListItemCard(
      leading: InitialsTile(
        name: eleve.name,
        tone: eleve.present ? StatusTone.success : StatusTone.neutral,
      ),
      title: eleve.name,
      subtitle: eleve.present
          ? 'En salle depuis ${eleve.minutes} min'
          : 'Pas encore entré',
      trailing: eleve.present
          ? const Icon(Icons.check_circle, color: AppColors.vertFonce, size: 20)
          : TextButton(
              onPressed: envoiEnCours ? null : onPrevenir,
              child: const Text('Prévenir'),
            ),
    );
  }
}
