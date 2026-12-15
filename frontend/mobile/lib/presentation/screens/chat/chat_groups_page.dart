import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/utils/formatters.dart';
import '../../../data/remote/chat_api.dart';
import '../../providers/core_providers.dart';
import '../../providers/feature_providers.dart';
import '../../router/app_router.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/hero.dart';
import '../../widgets/interactions.dart';
import '../../widgets/kit.dart';

/// Les groupes de discussion, et les fils à deux, sur le même écran.
///
/// --- Ce que « comme Discord » veut dire ici ------------------------------
///
/// Discord mobile pose une liste de discussions, puis on entre dans l'une
/// d'elles ; le fil est une suite de lignes avec avatar, nom, heure et texte —
/// **pas des bulles**. C'est cette forme qui est reprise, parce qu'elle tient
/// plus de texte à l'écran qu'un fil à bulles, ce qui compte quand quinze
/// personnes écrivent.
///
/// --- Ce qui n'est pas repris, et pourquoi --------------------------------
///
///   * **Pas de salons dans un groupe.** Un groupe de maths de Terminale n'a
///     pas besoin de cinq sous-salons ; il a besoin d'un endroit.
///   * **Pas de découverte, pas de code d'invitation.** Un groupe existe
///     autour d'une relation — un cours suivi, un contrat — et ses membres
///     sont ceux que cette relation lie. On ne peut donc pas entrer dans un
///     groupe d'adolescents sans y avoir sa place, et la question de la
///     modération d'un groupe public ne se pose pas.
class ChatGroupsPage extends ConsumerWidget {
  const ChatGroupsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final groupes = ref.watch(chatGroupsProvider);
    final fils = ref.watch(conversationsProvider).valueOrNull ?? const [];

    /*
     * --- PAGE NOIRE, corrige le 30/10 ---------------------------------
     *
     * Cette page rendait un `RefreshIndicator` nu, sans `Scaffold`.
     *
     * Par l'onglet du professeur, cela marchait : la coquille
     * (`StatefulShellRoute`) pose le `Scaffold` autour. Mais elle est aussi
     * branchee sur **deux routes de premier niveau** — `/chat/groups` et
     * `/institution/messages` — et la, rien ne la pose. Un arbre de widgets
     * sans ancetre `Material` n'a pas de fond : on voit le noir du moteur.
     *
     * Le symptome ne ressemble pas a une erreur. Rien ne leve, aucun message
     * ne s'affiche : l'ecran est **noir**, et on croit l'application plantee
     * alors que la liste est la, peinte en blanc sur rien.
     *
     * Un `Scaffold` imbrique dans celui de la coquille est sans
     * consequence — il n'ajoute ni barre ni marge, seulement le fond qui
     * manquait.
     */
    return Scaffold(
      backgroundColor: AppColors.papier,
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(chatGroupsProvider),
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            GradientHero(
              title: 'Discussions',
              /*
               * --- Une sortie, quand il en faut une (31/10) --------
               *
               * Cette page est servie de deux facons : comme onglet
               * d'une coquille, ou la barre du bas permet d'en sortir ;
               * et par **deux routes de premier niveau**
               * (`/chat/groups`, `/institution/messages`), ou elle
               * n'avait rien. Ni barre, ni fleche : on y entrait et on
               * n'en sortait plus qu'en fermant l'application.
               *
               * `canPop()` decide : la fleche parait quand il y a
               * quelque chose derriere, et pas dans l'onglet — ou elle
               * proposerait de quitter une coquille qu'on n'a pas
               * ouverte.
               */
              onBack: Navigator.of(context).canPop()
                  ? () => Navigator.of(context).maybePop()
                  : null,
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.lg,
                AppSpacing.xl,
                AppSpacing.lg,
                AppSpacing.xxl,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const KitSectionTitle(title: 'Groupes'),
                  groupes.when(
                    // Rien pendant le chargement : « Chargement… »
                    // dans un cadre d'etat vide occupe la place de la
                    // liste pour ne rien apprendre, et la liste arrive
                    // juste apres.
                    loading: () => const SizedBox.shrink(),
                    // Un groupe se lit au serveur : sans réseau on le dit, sans
                    // prétendre qu'il n'y en a aucun.
                    /*
                     * C'etait `'$erreur'` : l'exception Dart, telle
                     * quelle. Un eleve lisait « ClientException:
                     * Failed host lookup », qui ne lui dit ni ce qui
                     * s'est passe, ni quoi faire.
                     *
                     * Et le message ne pretend pas qu'il n'y a aucun
                     * groupe : on ne sait pas, et le dire autrement
                     * serait mentir.
                     */
                    error: (_, _) => const KitEmpty(
                      icon: Icons.cloud_off_outlined,
                      message: 'Indisponible. Tirez vers le bas pour réessayer.',
                    ),
                    data: (liste) => liste.isEmpty
                        ? const KitEmpty(
                            icon: Icons.groups_outlined,
                            message:
                                'Aucun groupe. Il s’en ouvre un par '
                                'cours en direct suivi — rien à créer.',
                          )
                        : _Arbre(groupes: liste),
                  ),

                  // Les fils à deux restent : le premier contact, une question
                  // qui ne regarde qu'une famille, la négociation d'un contrat.
                  // Le groupe s'ajoute à côté, il ne les remplace pas.
                  if (fils.isNotEmpty) ...[
                    const Gap(AppSpacing.section),
                    const KitSectionTitle(title: 'Messages privés'),
                    for (final fil in fils)
                      ListItemCard(
                        onTap: () => context.push('/messages/${fil.id}'),
                        leading: InitialsTile(name: fil.otherName),
                        title: fil.otherName,
                        subtitle: fil.lastMessage ?? fil.subtitle,
                        trailing: fil.unread == 0
                            ? null
                            : _Pastille(nombre: fil.unread),
                      ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Les groupes, en arbre : les classes se replient, leurs matieres dessous.
///
/// --- Ce qu'on reprend de Discord, et pourquoi ------------------------
///
/// La structure, pas l'habillage : la charte du produit ne change pas.
///
///   * **une categorie repliable par classe.** Quatre classes de sept
///     matieres font vingt-huit lignes a plat — on ne lit pas vingt-huit
///     lignes, on fait defiler jusqu'a renoncer ;
///   * **le non-lu remonte au parent replie.** Une classe fermee doit dire
///     qu'il se passe quelque chose dedans, sinon la replier revient a ne
///     plus rien voir ;
///   * **le diese** sur une matiere : il dit « salon » sans qu'on
///     l'explique. Il etait deja la.
///
/// Ce qu'on NE reprend pas : le rail vertical de serveurs — une personne
/// appartient a une ecole, pas a douze — les emoji de salon, que la charte
/// interdit parce qu'ils se rendent differemment sur chaque telephone, et le
/// theme sombre par defaut : le theme Cahier est clair, pour le plein
/// soleil.
///
/// ⚠ **Le non-lu et la mention ne sont PAS distingues**, contrairement a
/// Discord ou l'un est ambiant et l'autre s'adresse a vous. Le serveur ne
/// rend qu'un compte de non-lus ; il n'existe aucune notion de mention dans
/// ce produit. Les distinguer demanderait de decider ce qu'est une mention —
/// un prenom dans le texte ? une syntaxe ? — et ce n'est pas une decision
/// d'affichage.
class _Arbre extends StatefulWidget {
  const _Arbre({required this.groupes});

  final List<ChatGroup> groupes;

  @override
  State<_Arbre> createState() => _ArbreState();
}

class _ArbreState extends State<_Arbre> {
  /// Les classes repliees. Vide au depart : on ouvre sur ce qu'on a.
  final Set<String> _repliees = {};

  @override
  Widget build(BuildContext context) {
    final parTuteur = <String, List<ChatGroup>>{};
    final racines = <ChatGroup>[];

    for (final g in widget.groupes) {
      final parent = g.parentId;
      if (parent == null || parent.isEmpty) {
        racines.add(g);
      } else {
        parTuteur.putIfAbsent(parent, () => []).add(g);
      }
    }

    /*
     * Un groupe dont le parent n'est pas dans la liste remonte a la racine.
     *
     * Cela arrive pour de vrai : on peut etre membre d'une matiere sans
     * l'etre de sa classe — un professeur qui n'enseigne qu'une matiere dans
     * une classe ou il n'est pas principal. Sans ce rattrapage, son groupe
     * disparaitrait de l'ecran sans que rien ne le signale.
     */
    final connus = {for (final g in widget.groupes) g.id};
    for (final entree in parTuteur.entries.toList()) {
      if (!connus.contains(entree.key)) {
        racines.addAll(entree.value);
        parTuteur.remove(entree.key);
      }
    }

    /*
     * --- L'ordre : deux regles, parce que les deux objets ne se lisent pas
     * de la meme facon -------------------------------------------------
     *
     * Le serveur rend la liste **non-lus d'abord, puis par derniere
     * activite** (`groupes_de`, 0061). C'est le bon ordre pour un flux : ce
     * qui vient de bouger est en haut.
     *
     * Mais une CLASSE n'est pas un flux, c'est un reperage. « Terminale A »
     * doit rester au meme endroit d'une ouverture a l'autre, sinon on la
     * cherche au lieu de la toucher — et avec quatre classes, l'ordre
     * changerait plusieurs fois par jour.
     *
     * Donc : les classes d'abord, rangees par nom et stables ; les
     * conversations isolees ensuite, dans l'ordre du serveur. Les matieres
     * **dans** une classe gardent l'ordre du serveur : c'est la que le
     * signal compte, et c'est la que Discord le met aussi.
     *
     * Ce qui est perdu : une classe ou il se passe quelque chose ne remonte
     * pas. C'est la pastille agregee sur l'en-tete repliee qui le dit — voir
     * `_Classe`. Un reperage qui bouge n'est plus un reperage.
     */
    final classes = [
      for (final g in racines)
        if (parTuteur.containsKey(g.id)) g,
    ]..sort((a, b) => a.name.toLowerCase().compareTo(b.name.toLowerCase()));

    final isolees = [
      for (final g in racines)
        if (!parTuteur.containsKey(g.id)) g,
    ];

    return Column(
      children: [
        for (final racine in [...classes, ...isolees]) ...[
          if (parTuteur[racine.id] case final enfants?)
            _Classe(
              classe: racine,
              matieres: enfants,
              repliee: _repliees.contains(racine.id),
              onBascule: () => setState(() {
                if (!_repliees.remove(racine.id)) _repliees.add(racine.id);
              }),
            )
          else
            _LigneGroupe(groupe: racine),
        ],
      ],
    );
  }
}

/// Une classe, et ses matieres dessous.
class _Classe extends StatelessWidget {
  const _Classe({
    required this.classe,
    required this.matieres,
    required this.repliee,
    required this.onBascule,
  });

  final ChatGroup classe;
  final List<ChatGroup> matieres;
  final bool repliee;
  final VoidCallback onBascule;

  @override
  Widget build(BuildContext context) {
    /*
     * Le non-lu de la classe EST la somme de ce qu'elle contient.
     *
     * Replier une classe ne doit pas faire disparaitre son signal : sinon
     * on replie, on ne voit plus rien bouger, et on cesse d'ouvrir.
     */
    final total = classe.unread + matieres.fold<int>(0, (n, m) => n + m.unread);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          button: true,
          expanded: !repliee,
          label: '${classe.name}, ${matieres.length} matières',
          child: Pressable(
            onTap: onBascule,
            child: Padding(
              // 48 points de haut : la cible tactile de la charte.
              padding: const EdgeInsets.symmetric(
                vertical: AppSpacing.md,
                horizontal: AppSpacing.sm,
              ),
              child: Row(
                children: [
                  Icon(
                    repliee ? Icons.chevron_right : Icons.expand_more,
                    size: 20,
                    color: AppColors.crayon,
                  ),
                  const Gap(AppSpacing.sm),
                  Expanded(
                    child: Text(
                      classe.name,
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 15,
                      ),
                    ),
                  ),
                  if (repliee && total > 0) _Pastille(nombre: total),
                ],
              ),
            ),
          ),
        ),
        if (!repliee)
          Padding(
            // Le retrait dit l'appartenance : une matiere se lit « dans »
            // sa classe, pas a cote d'elle.
            padding: const EdgeInsets.only(left: AppSpacing.lg),
            child: Column(
              children: [
                for (final matiere in matieres) _LigneGroupe(groupe: matiere),
              ],
            ),
          ),
      ],
    );
  }
}

class _LigneGroupe extends StatelessWidget {
  const _LigneGroupe({required this.groupe});

  final ChatGroup groupe;

  @override
  Widget build(BuildContext context) {
    return ListItemCard(
      // Le nom part avec l'adresse : l'en-tete de la discussion s'affiche
      // tout de suite, au lieu d'attendre une lecture du serveur.
      onTap: () => context.push(
        '${Routes.chatGroup(groupe.id)}?nom=${Uri.encodeComponent(groupe.name)}',
      ),
      // Le dièse de Discord : il dit « salon » sans qu'on l'explique, et il
      // distingue le groupe du fil privé juste en dessous.
      leading: const IconTile(icon: Icons.tag, tone: StatusTone.primary),
      /*
       * Le badge d'administration, a cote du nom et non au bout de la ligne.
       *
       * Au bout, il se disputerait la place avec la pastille de non-lus et
       * l'heure — et c'est le non-lu qui disparaitrait, alors qu'il est le
       * seul des trois qui appelle une action.
       *
       * Il dit « vous pouvez agir ici » : c'est pourquoi il n'est jamais
       * affiche par defaut (voir `ChatGroup.estAdmin`). Un badge affiche a
       * tort fait chercher des boutons qui n'existent pas.
       */
      title: groupe.name,
      chips: [
        if (groupe.estAdmin)
          const StatusPill(label: 'Admin', tone: StatusTone.info),
      ],
      subtitle: groupe.apercu,
      /*
       * La pastille passe devant l'heure.
       *
       * Les deux ne disent pas la meme chose : l'heure est une precision
       * qu'on lit quand on cherche, le non-lu est un appel. Les afficher
       * ensemble ferait une colonne de droite illisible sur un telephone
       * etroit, et c'est le signal qui se perdrait.
       */
      trailing: groupe.unread > 0
          ? _Pastille(nombre: groupe.unread)
          : groupe.lastAt == null
          ? null
          : MetaText(Fmt.relative(groupe.lastAt!)),
    );
  }
}

class _Pastille extends StatelessWidget {
  const _Pastille({required this.nombre});

  final int nombre;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
    decoration: BoxDecoration(
      color: AppColors.danger,
      borderRadius: BorderRadius.circular(AppRadius.pill),
    ),
    child: Text(
      nombre > 9 ? '9+' : '$nombre',
      style: const TextStyle(
        color: Colors.white,
        fontSize: 11,
        fontWeight: FontWeight.w800,
      ),
    ),
  );
}

/// Les groupes de la personne.
final chatGroupsProvider = FutureProvider<List<ChatGroup>>(
  (ref) => ref.watch(chatApiProvider).groups(),
);
