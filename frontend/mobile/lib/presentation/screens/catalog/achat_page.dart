import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/remote/achats_api.dart';
import '../../../domain/usecases/achat.dart';
import '../../providers/core_providers.dart';
import '../../router/app_router.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';

/// Acheter un cours vidéo (A6).
///
/// --- Ce que cet écran remplace -----------------------------------------
///
/// Rien, et c'était le problème. La fiche portait « Acheter · 25 000 GNF »
/// et « Ouvrir le cours » — **deux boutons, une seule destination** : le
/// lecteur. Celui-ci demandait l'adresse de la vidéo, le serveur la refusait
/// faute d'achat, et l'élève lisait « Vidéo indisponible » après avoir
/// appuyé sur un bouton qui annonçait un prix.
///
/// --- Le parcours, et pourquoi il est celui-ci ---------------------------
///
/// Il suit ce que Djomy fait réellement pour Orange Money et MTN MoMo :
/// l'acheteur choisit son portefeuille, confirme le numéro qui paie, et **le
/// téléphone sonne**. Il valide sur son propre appareil ; nous attendons.
/// Aucune coordonnée de paiement ne passe par nous.
///
/// Le numéro du compte est proposé par défaut mais reste modifiable : on paie
/// souvent avec le portefeuille d'un parent, d'un oncle, d'un voisin.
/// L'imposer ferait échouer la moitié des paiements.
///
/// **Rien ici ne décide qu'un cours est payé.** L'état vient du serveur, qui
/// le tient d'un webhook signé. Cet écran interroge et affiche.
class AchatPage extends ConsumerStatefulWidget {
  const AchatPage({
    super.key,
    required this.coursId,
    required this.titre,
    required this.prix,
  });

  final String coursId;

  /// Le titre, passé plutôt que relu : il est déjà à l'écran d'où l'on
  /// vient, et le redemander ferait attendre devant une page vide.
  final String titre;
  final int prix;

  @override
  ConsumerState<AchatPage> createState() => _AchatPageState();
}

class _AchatPageState extends ConsumerState<AchatPage> {
  final _payeur = TextEditingController();

  Portefeuille? _portefeuille;
  DemandeDAchat? _demande;
  EtatDeLaDemande? _etat;
  String? _erreur;
  bool _envoi = false;
  Timer? _relecture;
  int _tours = 0;

  @override
  void dispose() {
    _relecture?.cancel();
    _payeur.dispose();
    super.dispose();
  }

  EtatDeLAchat get _ou => etatDeLAchat(_etat?.statut ?? _demande?.statut);

  Future<void> _payer(Portefeuille choisi) async {
    setState(() {
      _envoi = true;
      _erreur = null;
      _portefeuille = choisi;
    });
    try {
      final demande = await ref
          .read(achatsApiProvider)
          .acheter(
            coursId: widget.coursId,
            portefeuille: choisi,
            payeur: _payeur.text,
          );
      if (!mounted) return;
      setState(() => _demande = demande);
      _lancerLaRelecture();
    } on AchatImpossible catch (erreur) {
      if (mounted) setState(() => _erreur = erreur.message);
    } finally {
      if (mounted) setState(() => _envoi = false);
    }
  }

  /// Relit l'état toutes les cinq secondes, trente fois au plus.
  ///
  /// L'arrêt n'est pas un échec : le webhook peut encore arriver, et le cours
  /// s'ouvrira à la prochaine ouverture de la fiche. C'est ce que dit l'écran
  /// quand la boucle s'arrête.
  void _lancerLaRelecture() {
    _relecture?.cancel();
    _tours = 0;
    _relecture = Timer.periodic(intervalleDeRelecture, (minuterie) async {
      final demande = _demande;
      if (demande == null || !mounted) {
        minuterie.cancel();
        return;
      }
      _tours += 1;
      if (!continuerADemander(etat: _ou, tours: _tours)) {
        minuterie.cancel();
        if (mounted) setState(() {});
        return;
      }
      try {
        final frais = await ref.read(achatsApiProvider).etat(demande.id);
        if (!mounted) return;
        setState(() => _etat = frais);
      } on AchatImpossible {
        // Une interrogation perdue n'est pas une erreur à montrer : la
        // suivante arrive dans cinq secondes.
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(leading: const BackButton(), title: const Text('Acheter')),
      body: SafeArea(
        child: ListView(
          padding: AppSpacing.page,
          children: [
            Text(
              widget.titre,
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const Gap(AppSpacing.sm),
            MetaText(Fmt.money(widget.prix)),
            const Gap(AppSpacing.lg),

            /*
             * Un paiement de test doit se voir, y compris quand il
             * « réussit ». Sans mention, une démonstration passe pour une
             * vente, et on ne cherche l'argent que des semaines plus tard.
             */
            if (_demande?.essai ?? false) ...[
              const InfoBanner(
                tone: StatusTone.warning,
                message:
                    'Paiement de test : aucun argent n’est prélevé ni reçu.',
              ),
              const Gap(AppSpacing.lg),
            ],

            if (_erreur != null) ...[
              InfoBanner(tone: StatusTone.danger, message: _erreur!),
              const Gap(AppSpacing.lg),
            ],

            if (_demande == null) ..._avantLaDemande() else ..._apresLaDemande(),
          ],
        ),
      ),
    );
  }

  List<Widget> _avantLaDemande() => [
    const FieldLabel('Le numéro qui paie', optional: true),
    TextField(
      controller: _payeur,
      keyboardType: TextInputType.phone,
      decoration: const InputDecoration(hintText: '6XX XX XX XX'),
    ),
    const Gap(AppSpacing.sm),
    // La peur à laquelle cette ligne répond : « est-ce que je dois payer
    // depuis mon propre compte ? »
    const MetaText(
      'Laissez vide pour utiliser le numéro de votre compte. Vous pouvez aussi '
      'mettre celui d’un parent.',
    ),
    const Gap(AppSpacing.lg),

    for (final portefeuille in Portefeuille.values) ...[
      SizedBox(
        height: 56,
        child: FilledButton(
          // Le montant est DANS le bouton : la règle de la charte pour tout
          // geste qui déplace de l'argent.
          onPressed: _envoi ? null : () => _payer(portefeuille),
          style: FilledButton.styleFrom(shape: const StadiumBorder()),
          child: Text(
            _envoi && _portefeuille == portefeuille
                ? 'Demande en cours…'
                : 'Payer ${Fmt.money(widget.prix)} par ${portefeuille.nom}',
          ),
        ),
      ),
      const Gap(AppSpacing.sm),
    ],

    const Gap(AppSpacing.sm),
    const MetaText(
      'Votre téléphone recevra une demande à valider. Aucune coordonnée de '
      'paiement ne passe par EduQuali.',
    ),
  ];

  List<Widget> _apresLaDemande() {
    final demande = _demande!;

    return switch (_ou) {
      EtatDeLAchat.paye => _leRecu(),
      EtatDeLAchat.echoue => [
        const InfoBanner(
          tone: StatusTone.warning,
          // « Rien n'a été débité » est la phrase qui compte : sans elle, on
          // appelle l'opérateur avant de réessayer.
          message: 'Le paiement n’a pas abouti. Rien n’a été débité.',
        ),
        const Gap(AppSpacing.lg),
        OutlinedButton(
          onPressed: () => setState(() {
            _demande = null;
            _etat = null;
            _relecture?.cancel();
          }),
          child: const Text('Réessayer'),
        ),
      ],
      EtatDeLAchat.enAttente => [
        InfoBanner(
          tone: StatusTone.info,
          message: motDAttente(
            confirmationAttendue: demande.confirmationAttendue,
            portefeuille: _portefeuille,
            montant: Fmt.money(demande.montant),
          ),
        ),
        if (demande.erreurDePaiement != null) ...[
          const Gap(AppSpacing.md),
          InfoBanner(
            tone: StatusTone.warning,
            message: demande.erreurDePaiement!,
          ),
        ],
        // Réessayer aussi quand le paiement n'a pas démarré, ou quand
        // l'attente s'est terminée sans réponse (19/12) : l'écran n'offrait
        // alors aucune suite.
        if (demande.erreurDePaiement != null ||
            !(_relecture?.isActive ?? false)) ...[
          const Gap(AppSpacing.md),
          OutlinedButton(
            onPressed: () => setState(() {
              _demande = null;
              _etat = null;
              _relecture?.cancel();
            }),
            child: const Text('Réessayer'),
          ),
        ],
        const Gap(AppSpacing.lg),
        MetaText(
          _relecture?.isActive ?? false
              ? 'Cet écran se met à jour tout seul dès que la confirmation '
                    'nous parvient.'
              : 'Vous pouvez fermer cet écran : le cours s’ouvrira dès que la '
                    'confirmation nous parvient.',
        ),
      ],
    };
  }

  /// Le reçu (A6).
  ///
  /// La référence y figure parce que c'est la seule chose qu'on puisse dicter
  /// au support d'un opérateur, et la seule qu'une famille puisse opposer à
  /// « nous n'avons rien reçu ». Un reçu qui ne porte que le montant et la
  /// date se retape.
  List<Widget> _leRecu() {
    final etat = _etat;
    final recu = Recu(
      titreDuCours: etat?.titreDuCours ?? widget.titre,
      montant: etat?.montant ?? _demande?.montant ?? widget.prix,
      portefeuille: etat?.portefeuille ?? _portefeuille,
      paye: etat?.paye,
      reference: etat?.reference ?? _demande?.id ?? '',
      essai: _demande?.essai ?? false,
    );

    return [
      const InfoBanner(
        tone: StatusTone.success,
        message: 'Paiement confirmé. Le cours est à vous.',
      ),
      const Gap(AppSpacing.lg),

      KitCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Reçu', style: Theme.of(context).textTheme.titleMedium),
            const Gap(AppSpacing.md),
            _LigneDuRecu(nom: 'Cours', valeur: recu.titreDuCours),
            _LigneDuRecu(nom: 'Montant', valeur: Fmt.money(recu.montant)),
            _LigneDuRecu(
              nom: 'Payé par',
              valeur: recu.portefeuille?.nom ?? 'Mobile money',
            ),
            if (recu.paye != null)
              _LigneDuRecu(nom: 'Le', valeur: Fmt.dateTime(recu.paye!)),
            _LigneDuRecu(nom: 'Référence', valeur: recu.reference),
          ],
        ),
      ),
      const Gap(AppSpacing.md),
      const MetaText(
        'Gardez la référence : c’est elle qu’on demande en cas de litige '
        'avec l’opérateur.',
      ),
      const Gap(AppSpacing.lg),

      SizedBox(
        height: 56,
        child: FilledButton.icon(
          // L'accès est immédiat, et c'est ce qu'A6 demande : on ne renvoie
          // pas à la fiche pour y rechercher le cours qu'on vient de payer.
          onPressed: () =>
              context.pushReplacement(Routes.coursePlayer(widget.coursId)),
          icon: const Icon(Icons.play_circle_outline),
          label: const Text('Ouvrir le cours'),
          style: FilledButton.styleFrom(shape: const StadiumBorder()),
        ),
      ),
    ];
  }
}

class _LigneDuRecu extends StatelessWidget {
  const _LigneDuRecu({required this.nom, required this.valeur});

  final String nom;
  final String valeur;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.sm),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(
          width: 96,
          child: Text(
            nom,
            style: const TextStyle(fontSize: 14, color: AppColors.crayon),
          ),
        ),
        Expanded(
          child: Text(
            valeur,
            style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
          ),
        ),
      ],
    ),
  );
}
