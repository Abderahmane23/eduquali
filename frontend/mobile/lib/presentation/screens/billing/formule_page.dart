import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/remote/abonnement_api.dart';
import '../../../data/remote/achats_api.dart';
import '../../../domain/usecases/achat.dart';
import '../../../domain/usecases/subscription_rules.dart';
import '../../providers/core_providers.dart';
import '../../providers/session_providers.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';

/// La durée vendue, telle que le serveur la pose : `JOURS_PAR_ACHAT`.
///
/// Écrite ici pour être DITE avant de payer. Le serveur reste l'autorité : la
/// date qui s'affiche après le paiement est la sienne.
const int joursParAchat = 30;

/// Payer une formule : trente jours de Découverte ou d'Illimité.
///
/// --- Ce que cet écran remplace -----------------------------------------
///
/// Un geste gratuit. Toucher une formule dans la feuille d'abonnement
/// l'écrivait dans la base du téléphone, avec une échéance à un mois, **sans
/// paiement**. L'écran s'ouvrait, le serveur refusait derrière, et rien ne
/// disait pourquoi.
///
/// --- Le parcours -------------------------------------------------------
///
/// Celui de l'achat d'un cours, à dessein : même portefeuille, même numéro
/// payeur modifiable, même attente. Quelqu'un qui a payé un cours sait déjà
/// payer une formule.
///
/// **Rien ici ne décide qu'une formule est payée.** L'écran attend que le
/// serveur dise la formule *posée sur le compte* — et non `PAID` : entre les
/// deux il y a l'activation, et annoncer une formule que le compte n'a pas
/// ferait rouvrir un cours qui se refuserait.
///
/// Rend `true` à qui l'a ouvert quand la formule est posée.
class FormulePage extends ConsumerStatefulWidget {
  const FormulePage({super.key, required this.formule});

  final SubscriptionPlan formule;

  @override
  ConsumerState<FormulePage> createState() => _FormulePageState();
}

class _FormulePageState extends ConsumerState<FormulePage> {
  final _payeur = TextEditingController();

  Portefeuille? _portefeuille;
  DemandeDAchat? _demande;
  EtatDeLaFormule? _etat;
  String? _erreur;
  bool _envoi = false;
  Timer? _relecture;
  int _tours = 0;

  int get _prix => widget.formule.monthlyPriceGnf;

  @override
  void dispose() {
    _relecture?.cancel();
    _payeur.dispose();
    super.dispose();
  }

  /// Où en est-on, **formule posée comprise**.
  EtatDeLAchat get _ou => etatDeLaFormule(
    statut: _etat?.statut ?? _demande?.statut,
    posee: _etat?.posee ?? false,
  );

  Future<void> _payer(Portefeuille choisi) async {
    setState(() {
      _envoi = true;
      _erreur = null;
      _portefeuille = choisi;
    });
    try {
      final demande = await ref
          .read(abonnementApiProvider)
          .acheter(
            formule: widget.formule,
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
  /// L'arrêt n'est pas un échec : le webhook peut encore arriver, et la
  /// formule sera recopiée à la prochaine ouverture de l'application.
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
        final frais = await ref.read(abonnementApiProvider).etat(demande.id);
        if (!mounted) return;
        setState(() => _etat = frais);
        if (frais.posee) {
          minuterie.cancel();
          // La session porte la formule : sans cette relecture, l'écran d'où
          // l'on vient continuerait de refuser ce qu'on vient de payer.
          await ref.read(sessionProvider.notifier).rafraichirLaFormule();
        }
      } on AchatImpossible {
        // Une interrogation perdue n'est pas une erreur à montrer : la
        // suivante arrive dans cinq secondes.
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final posee = _ou == EtatDeLAchat.paye;

    return PopScope(
      // Le retour rend ce qui s'est passé : l'écran d'où l'on vient reprend
      // le geste refusé si la formule est posée, et ne fait rien sinon.
      canPop: false,
      onPopInvokedWithResult: (parti, _) {
        if (!parti) Navigator.of(context).pop(posee);
      },
      child: Scaffold(
        appBar: AppBar(
          leading: const BackButton(),
          title: Text('Abonnement ${widget.formule.label}'),
        ),
        body: SafeArea(
          child: ListView(
            padding: AppSpacing.page,
            children: [
              Text(
                '${Fmt.money(_prix)} pour $joursParAchat jours',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const Gap(AppSpacing.sm),
              // La peur à laquelle cette ligne répond : « est-ce que ça se
              // renouvelle tout seul ? »
              const MetaText(
                'Un seul paiement. Rien n’est prélevé ensuite sans vous.',
              ),
              const Gap(AppSpacing.lg),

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

              if (_demande == null)
                ..._avantLaDemande()
              else
                ..._apresLaDemande(),
            ],
          ),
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
                : 'Payer ${Fmt.money(_prix)} par ${portefeuille.nom}',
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
              : 'Vous pouvez fermer cet écran : votre abonnement s’ouvrira dès '
                    'que la confirmation nous parvient.',
        ),
      ],
    };
  }

  /// Le reçu : la date de fin d'abord, parce que c'est ce qu'on vient
  /// d'acheter ; la référence ensuite, parce que c'est la seule chose qu'on
  /// puisse opposer à « nous n'avons rien reçu ».
  List<Widget> _leRecu() {
    final etat = _etat;
    final fin = etat?.renouvelleLe;

    return [
      InfoBanner(
        tone: StatusTone.success,
        message: fin == null
            ? 'Paiement confirmé. Votre abonnement ${widget.formule.label} '
                  'est ouvert.'
            : 'Paiement confirmé. Votre abonnement ${widget.formule.label} '
                  'est ouvert jusqu’au ${Fmt.date(fin)}.',
      ),
      const Gap(AppSpacing.lg),

      KitCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Reçu', style: Theme.of(context).textTheme.titleMedium),
            const Gap(AppSpacing.md),
            _Ligne(nom: 'Abonnement', valeur: widget.formule.label),
            _Ligne(
              nom: 'Montant',
              valeur: Fmt.money(etat?.montant ?? _demande?.montant ?? _prix),
            ),
            _Ligne(
              nom: 'Payé par',
              valeur: _portefeuille?.nom ?? 'Mobile money',
            ),
            if (etat?.paye != null)
              _Ligne(nom: 'Le', valeur: Fmt.dateTime(etat!.paye!)),
            _Ligne(
              nom: 'Référence',
              valeur: etat?.reference ?? _demande?.id ?? '',
            ),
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
        child: FilledButton(
          onPressed: () => Navigator.of(context).pop(true),
          style: FilledButton.styleFrom(shape: const StadiumBorder()),
          child: const Text('Continuer'),
        ),
      ),
    ];
  }
}

class _Ligne extends StatelessWidget {
  const _Ligne({required this.nom, required this.valeur});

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
