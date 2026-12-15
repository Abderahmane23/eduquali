import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/utils/formatters.dart';
import '../../../data/remote/chat_api.dart';
import '../../../domain/usecases/chat_grouping.dart';
import '../../providers/core_providers.dart';
import '../../providers/session_providers.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';

/// Un groupe, ouvert.
///
/// --- La forme, reprise de Discord mobile ---------------------------------
///
///   * **Des lignes, pas des bulles.** Avatar à gauche, nom et heure en
///     en-tête, texte dessous, sur toute la largeur. Un fil à bulles perd un
///     tiers de l'écran en marges ; ici quinze personnes écrivent et c'est le
///     texte qui doit tenir.
///   * **Les messages consécutifs d'une même personne se regroupent** : on
///     n'écrit son nom qu'une fois. C'est ce qui rend une discussion rapide
///     lisible au lieu d'une colonne de noms répétés.
///   * **Le nom du professeur est en ambre**, comme dans le fil d'une séance
///     en direct. Dans un groupe de quinze, sa réponse ne doit pas se perdre
///     entre deux « bonjour ».
///
/// --- Ce qui est différent d'un salon Discord -----------------------------
///
/// Pas de fichiers, pas de réactions, pas de réponse à un message précis. Rien
/// de tout cela n'était demandé, et chacun porte sa propre question — un
/// envoi de fichier dans un groupe d'enfants n'est pas une fonction d'affichage.
class ChatRoomPage extends ConsumerStatefulWidget {
  const ChatRoomPage({super.key, required this.groupId, this.title});

  final String groupId;
  final String? title;

  @override
  ConsumerState<ChatRoomPage> createState() => _ChatRoomPageState();
}

class _ChatRoomPageState extends ConsumerState<ChatRoomPage> {
  final _champ = TextEditingController();
  final _defilement = ScrollController();

  String? _erreur;
  bool _envoi = false;
  Timer? _rafraichir;

  /// Le plus grand `seq` qu'on a declare lu au serveur.
  ///
  /// On ne reposte pas un curseur qu'on a deja pose : la lecture tourne
  /// toutes les dix secondes, et un appel par tour ferait six requetes par
  /// minute pour ne rien changer — sur une connexion guineenne, c'est du
  /// temps pris a la discussion elle-meme.
  int _marque = 0;

  /*
   * --- L'intervalle adaptatif (27/10) --------------------------------
   *
   * C'etait dix secondes, tout le temps. Chaque tour redemandait les
   * cinquante messages en entier — environ 14 Ko — soit pres de 90 Ko par
   * minute pour transporter quinze fois la meme chose. Sur un forfait
   * guineen, une heure de groupe ouvert coutait 5 Mo.
   *
   * Maintenant : **dix secondes quand la conversation vit**, soixante quand
   * elle est posee. Le compteur repart a dix des qu'un message arrive ou
   * qu'on en ecrit un.
   *
   * Ce qui manque encore, et qui ne depend pas de moi : **FCM**. Une
   * notification poussee est la seule facon de recevoir un message
   * application fermee, et c'est ce que fait WhatsApp sur Android. Tant
   * qu'elle n'est pas configuree, un groupe ferme ne previent de rien.
   */
  static const _vif = Duration(seconds: 10);
  static const _calme = Duration(seconds: 60);
  Duration _cadence = _vif;
  int _toursSansRien = 0;
  int _vusAuDernierTour = -1;

  @override
  void initState() {
    super.initState();
    _lire();
    _programmer();
  }

  /// (Re)pose le minuteur a la cadence courante.
  void _programmer() {
    _rafraichir?.cancel();
    _rafraichir = Timer.periodic(_cadence, (_) => _lire(silencieux: true));
  }

  /// Passe en cadence vive, et relit tout de suite.
  ///
  /// Appele quand on ecrit : c'est le moment ou l'on attend une reponse, et
  /// soixante secondes d'attente se lisent comme une panne.
  void _reveiller() {
    _toursSansRien = 0;
    if (_cadence != _vif) {
      _cadence = _vif;
      _programmer();
    }
  }

  @override
  void dispose() {
    _rafraichir?.cancel();
    _champ.dispose();
    _defilement.dispose();
    super.dispose();
  }

  /// Relit le groupe sur le serveur **et ecrit dans le cache**.
  ///
  /// L'ecran ne lit pas cette reponse : il lit le cache, qui le notifie. Ici
  /// on ne fait que la mise a jour et la cadence.
  Future<void> _lire({bool silencieux = false}) async {
    try {
      final avant = _vusAuDernierTour;
      await ref
          .read(chatCacheProvider)
          .relire(widget.groupId, nom: widget.title);
      if (!mounted) return;

      /*
       * La cadence suit l'activite.
       *
       * Trois tours sans rien de neuf et l'on passe a soixante secondes.
       * Trois et non un : une conversation a des silences de vingt secondes
       * en plein echange, et ralentir au premier ferait rater le rythme.
       */
      final combien = await ref.read(chatCacheProvider).combien(widget.groupId);
      _vusAuDernierTour = combien;
      if (avant == combien) {
        _toursSansRien += 1;
        if (_toursSansRien >= 3 && _cadence != _calme) {
          _cadence = _calme;
          _programmer();
        }
      } else {
        _reveiller();
      }

      /*
       * --- On declare lu ce qu'on vient d'afficher (30/10) ------------
       *
       * Sans cet appel, la pastille de non-lus ne redescend JAMAIS.
       *
       * Et cela n'aurait pas ressemble a une panne : les pastilles
       * s'affichent, les comptes sont justes, et ils montent. On ouvre un
       * groupe, on lit tout, on sort, la pastille dit encore sept. Trois
       * jours plus tard elle dit soixante, et on cesse de la regarder — ce
       * qui est exactement le defaut que la migration `0061` dit vouloir
       * eviter.
       *
       * Etre sur cet ecran EST la lecture : il n'y a rien de plus a
       * attendre. On pose donc le curseur au plus grand `seq` affiche.
       */
      final lu = await ref.read(chatCacheProvider).curseur(widget.groupId);
      if (lu > _marque) {
        _marque = lu;
        // Sans `await` : la discussion est deja a l'ecran, et faire attendre
        // le rafraichissement pour un confort serait le payer deux fois.
        unawaited(ref.read(chatApiProvider).marquerLu(widget.groupId, lu));
      }

      setState(() => _erreur = null);
    } on ChatApiException catch (cause) {
      if (!mounted) return;
      setState(() {
        // Un échec silencieux ne remplace pas ce qui est déjà lisible : on
        // garde la discussion affichée et on se taira jusqu'au prochain tour.
        //
        // Et depuis le 27/10, « déjà lisible » veut dire quelque chose : la
        // discussion vient du cache, donc un serveur injoignable ne la vide
        // plus. Avant, un échec au premier tour laissait un écran blanc.
        if (!silencieux) _erreur = cause.message;
      });
    }
  }

  void _versLeBas() {
    if (!_defilement.hasClients) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_defilement.hasClients) {
        _defilement.jumpTo(_defilement.position.maxScrollExtent);
      }
    });
  }

  Future<void> _envoyer() async {
    final texte = _champ.text.trim();
    if (texte.isEmpty || _envoi) return;

    final session = ref.read(currentSessionProvider);
    final messenger = ScaffoldMessenger.of(context);

    /*
     * --- Ce qui a change le 27/10 ---------------------------------
     *
     * L'ecran posait un message provisoire dans un tableau en memoire, puis
     * remplacait la ligne au retour du serveur. Trois choses s'en vont :
     *
     *   * le message est ecrit **dans le cache**, donc il survit a la
     *       fermeture de l'ecran ;
     *   * il porte un identifiant genere ici, donc un reessai ne cree pas
     *       de doublon cote serveur (migration 0049) ;
     *   * en cas d'echec, il **reste** en attente au lieu d'etre retire et
     *       le texte rendu au champ. Perdre ce qu'on vient d'ecrire parce
     *       que le reseau a hesite est la pire facon d'annoncer un echec —
     *       et maintenant on peut reessayer sans risque.
     */
    setState(() => _envoi = true);
    _champ.clear();
    _reveiller();
    _versLeBas();

    try {
      await ref
          .read(chatCacheProvider)
          .envoyer(
            groupId: widget.groupId,
            texte: texte,
            authorId: session?.userId ?? '',
            authorName: session?.displayName ?? 'Moi',
            authorRole: session?.role.code ?? 'PARENT',
            nomDuGroupe: widget.title,
          );
      if (mounted) setState(() => _erreur = null);
    } on ChatApiException catch (cause) {
      if (!mounted) return;
      // Le message reste a l'ecran, en attente. On dit seulement ce qui s'est
      // passe, et l'ecran propose de reessayer.
      messenger.showSnackBar(SnackBar(content: Text(cause.message)));
    } finally {
      if (mounted) setState(() => _envoi = false);
    }
  }

  /// Reessaie tous les messages restes en attente dans ce groupe.
  ///
  /// Le meme identifiant repart : si une tentative precedente avait en fait
  /// abouti, le serveur rend la ligne deja ecrite et rien ne se duplique.
  Future<void> _reessayerTout(List<ChatMessage> enAttente) async {
    final messenger = ScaffoldMessenger.of(context);
    for (final m in enAttente) {
      try {
        await ref.read(chatCacheProvider).reessayer(m.id);
      } on ChatApiException catch (cause) {
        if (!mounted) return;
        messenger.showSnackBar(SnackBar(content: Text(cause.message)));
        return;
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final moi = ref.watch(currentSessionProvider)?.userId;

    /*
     * --- L'ecran reflete la table, et rien d'autre (27/10) ---------
     *
     * L'idee vient de la reecriture de Messenger en 2020 : ils ont
     * **supprime** leur couche de cache maison et laisse SQLite faire le
     * cache, le filtrage et les requetes — l'interface ne fait que refleter
     * les tables. Demarrage deux fois plus rapide, quart du poids.
     *
     * Ici : plus un seul endroit ou l'affichage depend d'une reponse HTTP.
     * Le reseau ecrit dans Drift, Drift notifie, l'ecran se redessine. Un
     * groupe deja lu s'ouvre instantanement et se relit **hors reseau**.
     */
    final flux = ref.watch(messagesDuGroupeProvider(widget.groupId));
    final messages = flux.valueOrNull ?? const <ChatMessage>[];
    final charge = flux.hasValue;
    final enAttente = [
      for (final m in messages)
        if (m.pending) m,
    ];

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: Row(
          children: [
            const Icon(Icons.tag, size: 18),
            const SizedBox(width: 6),
            Expanded(
              child: Text(
                widget.title ?? 'Groupe',
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ),
      ),
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: !charge
                  ? const Center(child: CircularProgressIndicator())
                  : messages.isEmpty
                  ? Padding(
                      padding: const EdgeInsets.all(AppSpacing.lg),
                      child: EmptyState(
                        icon: _erreur == null
                            ? Icons.forum_outlined
                            : Icons.cloud_off_outlined,
                        title: _erreur == null
                            ? 'Personne n’a encore écrit'
                            : 'Discussion indisponible',
                        message:
                            _erreur ??
                            'Posez votre question : tout le groupe la voit, et '
                                'la réponse servira aussi aux autres.',
                      ),
                    )
                  : ListView.builder(
                      controller: _defilement,
                      padding: const EdgeInsets.symmetric(
                        horizontal: AppSpacing.md,
                        vertical: AppSpacing.md,
                      ),
                      itemCount: messages.length,
                      itemBuilder: (context, i) {
                        final message = messages[i];
                        final avant = i == 0 ? null : messages[i - 1];
                        // Même auteur, moins de cinq minutes : on prolonge son
                        // bloc au lieu de réécrire son nom. La règle est pure
                        // et vérifiée dans `chat_grouping.dart`.
                        final suite = prolongeLeBloc(
                          precedentAuteur: avant?.authorId,
                          precedentEnvoi: avant?.sentAt,
                          auteur: message.authorId,
                          envoi: message.sentAt,
                        );
                        return _Ligne(
                          message: message,
                          groupe: suite,
                          moi: moi,
                        );
                      },
                    ),
            ),
            /*
             * --- Les messages restes en attente, et leur sortie ---------
             *
             * Depuis le 27/10, un envoi qui echoue **garde** le message a
             * l'ecran au lieu de le retirer et de rendre le texte au champ.
             * C'est mieux : on ne perd pas ce qu'on a ecrit.
             *
             * Mais un message en attente sans aucun bouton se lit comme un
             * message perdu — et au bout de deux minutes on le reecrit. La
             * barre dit combien attendent, et propose de reessayer.
             *
             * Le reessai est **sans risque** : le meme identifiant repart, et
             * si la tentative precedente avait en fait abouti, le serveur
             * rend la ligne deja ecrite (migration 0049). Sans cette
             * garantie, un bouton « reessayer » serait un bouton
             * « envoyer en double ».
             */
            if (enAttente.isNotEmpty)
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.md,
                  0,
                  AppSpacing.md,
                  AppSpacing.sm,
                ),
                child: InfoBanner(
                  message:
                      '${enAttente.length} message'
                      '${enAttente.length > 1 ? "s" : ""} n’'
                      '${enAttente.length > 1 ? "ont" : "a"} pas encore '
                      'pu partir.',
                  tone: StatusTone.warning,
                  icon: Icons.schedule,
                  actionLabel: 'Réessayer',
                  onAction: () => _reessayerTout(enAttente),
                ),
              ),
            _Saisie(controller: _champ, onSend: _envoyer, occupe: _envoi),
          ],
        ),
      ),
    );
  }
}

class _Ligne extends StatelessWidget {
  const _Ligne({required this.message, required this.groupe, this.moi});

  final ChatMessage message;

  /// Vrai quand la ligne prolonge le bloc du même auteur.
  final bool groupe;
  final String? moi;

  @override
  Widget build(BuildContext context) {
    const largeurAvatar = 40.0;

    return Padding(
      padding: EdgeInsets.only(top: groupe ? 2 : AppSpacing.md),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: largeurAvatar,
            // Rien dans la gouttière quand la ligne prolonge un bloc : c'est
            // ce vide qui fait lire les deux lignes comme une seule prise de
            // parole.
            child: groupe
                ? null
                : InitialsTile(
                    name: message.authorName,
                    tone: message.fromTeacher
                        ? StatusTone.warning
                        : StatusTone.neutral,
                  ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (!groupe)
                  Row(
                    children: [
                      Text(
                        message.authorId == moi ? 'Vous' : message.authorName,
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          fontSize: 13.5,
                          // L'ambre du professeur, comme dans le fil du direct.
                          color: message.fromTeacher
                              ? AppColors.warning
                              : AppColors.textPrimary,
                        ),
                      ),
                      if (message.fromTeacher) ...[
                        const SizedBox(width: 6),
                        const TagChip(label: 'PROF', tone: StatusTone.warning),
                      ],
                      const SizedBox(width: 6),
                      Text(
                        Fmt.time(message.sentAt),
                        style: const TextStyle(
                          fontSize: 11,
                          color: AppColors.textSecondary,
                        ),
                      ),
                    ],
                  ),
                /*
                 * L'exercice joint, **au-dessus** du texte.
                 *
                 * Au-dessus parce que c'est l'objet du message : la phrase
                 * qui l'accompagne (« voici l'exercice de ce soir ») se lit
                 * apres, et un eleve qui fait defiler cherche la carte, pas
                 * la phrase.
                 */
                if (message.exercice case final exo?) ...[
                  _ExerciceDansLeFil(exercice: exo),
                  const SizedBox(height: 6),
                ],
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Text(
                        message.body,
                        style: const TextStyle(fontSize: 14.5, height: 1.35),
                      ),
                    ),
                    // L'horloge d'un message pas encore parti. Discret : il
                    // arrivera, et l'écran n'a pas à inquiéter en attendant.
                    if (message.pending)
                      const Padding(
                        padding: EdgeInsets.only(left: 6, top: 2),
                        child: Icon(
                          Icons.schedule,
                          size: 13,
                          color: AppColors.textSecondary,
                        ),
                      ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Saisie extends StatelessWidget {
  const _Saisie({
    required this.controller,
    required this.onSend,
    required this.occupe,
  });

  final TextEditingController controller;
  final VoidCallback onSend;
  final bool occupe;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(
        AppSpacing.md,
        AppSpacing.sm,
        AppSpacing.md,
        // Au-dessus du clavier quand il s'ouvre : sinon on écrit derrière.
        AppSpacing.sm + MediaQuery.viewInsetsOf(context).bottom,
      ),
      child: Row(
        children: [
          Expanded(
            child: TextField(
              controller: controller,
              textInputAction: TextInputAction.send,
              onSubmitted: (_) => onSend(),
              minLines: 1,
              maxLines: 4,
              // La même borne que la colonne en base : refuser à l'écran vaut
              // mieux qu'un refus du serveur après l'envoi.
              maxLength: 2000,
              decoration: InputDecoration(
                hintText: 'Écrire au groupe…',
                counterText: '',
                isDense: true,
                filled: true,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(AppRadius.pill),
                  borderSide: BorderSide.none,
                ),
              ),
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          IconButton.filled(
            onPressed: occupe ? null : onSend,
            icon: const Icon(Icons.send_rounded, size: 20),
            tooltip: 'Envoyer au groupe',
          ),
        ],
      ),
    );
  }
}

/// Un exercice joint a un message, dans le fil.
///
/// --- Ce qu'il montre, et ce qu'il ne montre pas ------------------------
///
/// Le titre, la forme et le bareme. **Pas le contenu** : il vit dans
/// `assignments` et se relira au serveur, parce qu'une copie dans le message
/// se figerait le jour ou le professeur corrige l'enonce.
///
/// --- Et pourquoi il n'est pas cliquable aujourd'hui --------------------
///
/// Le contenu d'un exercice est un bouchon assume (demande le 25/10 :
/// « visuel et placeholder a completer plus tard »). Ouvrir la carte menerait
/// a un ecran qui ne fait rien, et un eleve en conclurait que l'application
/// est cassee.
///
/// La carte le **dit** donc, au lieu de se taire : « a faire bientot dans
/// l'application ». Un bouchon qui se presente comme un bouchon est honnete ;
/// un bouchon qui ressemble au produit fini est un mensonge qu'on decouvre
/// devant une classe.
class _ExerciceDansLeFil extends StatelessWidget {
  const _ExerciceDansLeFil({required this.exercice});

  final ExerciceJoint exercice;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(AppSpacing.sm),
      decoration: BoxDecoration(
        color: AppColors.primarySurface,
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: Border.all(color: AppColors.violette),
      ),
      child: Row(
        children: [
          const Icon(
            Icons.extension_outlined,
            size: 20,
            color: AppColors.violette,
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  exercice.titre,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: AppColors.encre,
                  ),
                ),
                Text(
                  [
                    ?exercice.forme?.libelle,
                    'sur ${exercice.bareme}',
                    'à faire bientôt dans l’application',
                  ].join(' · '),
                  style: const TextStyle(
                    fontSize: 11.5,
                    color: AppColors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
