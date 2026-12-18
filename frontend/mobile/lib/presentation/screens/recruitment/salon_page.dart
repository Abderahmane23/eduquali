import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/constants/app_enums.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/remote/emploi_api.dart';
import '../../providers/core_providers.dart';
import '../../providers/feature_providers.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';

/// Le salon de recrutement, sur le serveur (18/12).
///
/// Il vivait dans la base du téléphone de l'école : le professeur ne le
/// voyait jamais, et une notification `/rooms/:id` ouvrait un salon vide.
/// C'est le même salon que sur le site, avec les mêmes gestes : messages,
/// entretien, proposition, contrat signé des deux noms, embauche. Les
/// coordonnées restent masquées jusqu'à la signature.
class SalonPage extends ConsumerStatefulWidget {
  const SalonPage({super.key, required this.salonId});

  final String salonId;

  @override
  ConsumerState<SalonPage> createState() => _SalonPageState();
}

/// Les étapes montrées, dans l'ordre du serveur.
const _etapes = [
  (RecruitmentStage.shortlisted, 'Retenu'),
  (RecruitmentStage.interview, 'Entretien'),
  (RecruitmentStage.offerSent, 'Proposition'),
  (RecruitmentStage.offerAccepted, 'Acceptée'),
  (RecruitmentStage.contractSigned, 'Contrat signé'),
  (RecruitmentStage.hired, 'Embauché'),
];

class _SalonPageState extends ConsumerState<SalonPage> {
  String? _erreur;
  bool _occupe = false;

  final _message = TextEditingController();
  final _lieu = TextEditingController();
  final _poste = TextEditingController();
  final _salaire = TextEditingController();
  final _duree = TextEditingController();
  final _demande = TextEditingController();
  final _nom = TextEditingController();
  DateTime? _entretienLe;
  bool _enLigne = false;
  DateTime? _debut;
  ContractType _contrat = ContractType.fixedTerm;

  EmploiApi get _api => ref.read(emploiApiProvider);

  @override
  void dispose() {
    for (final c in [_message, _lieu, _poste, _salaire, _duree, _demande, _nom]) {
      c.dispose();
    }
    super.dispose();
  }

  /// Un geste : on l'envoie, on relit le salon, et un refus se dit.
  Future<void> _agir(Future<void> Function() geste) async {
    setState(() {
      _erreur = null;
      _occupe = true;
    });
    try {
      await geste();
      ref.invalidate(salonProvider(widget.salonId));
    } on EmploiApiException catch (e) {
      setState(() => _erreur = e.message);
    } finally {
      if (mounted) setState(() => _occupe = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final lecture = ref.watch(salonProvider(widget.salonId));
    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: Text(lecture.valueOrNull?.poste ?? 'Recrutement'),
      ),
      body: lecture.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (erreur, _) => EmptyState(
          icon: Icons.error_outline,
          title: 'Salon introuvable',
          message: '$erreur',
          actionLabel: 'Réessayer',
          onAction: () => ref.invalidate(salonProvider(widget.salonId)),
        ),
        data: (salon) => RefreshIndicator(
          onRefresh: () async => ref.invalidate(salonProvider(widget.salonId)),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
            children: [
              _Tete(salon: salon),
              const Gap(AppSpacing.espace3),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  for (final (etape, mot) in _etapes)
                    TagChip(
                      label: mot,
                      tone: etape == salon.etape
                          ? StatusTone.primary
                          : StatusTone.neutral,
                    ),
                ],
              ),
              if (_erreur != null) ...[
                const Gap(AppSpacing.espace3),
                InfoBanner(message: _erreur!, tone: StatusTone.danger),
              ],
              const Gap(AppSpacing.espace4),
              _entretien(context, salon),
              const Gap(AppSpacing.espace3),
              _proposition(context, salon),
              const Gap(AppSpacing.espace3),
              _contratCarte(context, salon),
              const Gap(AppSpacing.espace3),
              _fil(context, salon),
            ],
          ),
        ),
      ),
    );
  }

  // --- L'entretien ----------------------------------------------------------

  Widget _entretien(BuildContext context, Salon salon) {
    final text = Theme.of(context).textTheme;
    final dernier = salon.entretiens.isEmpty ? null : salon.entretiens.last;
    String statut(String s) => switch (s) {
      'ACCEPTED' => 'Accepté',
      'DECLINED' => 'Décliné',
      _ => 'Proposé',
    };
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Entretien', style: text.titleMedium),
          const Gap(AppSpacing.espace2),
          Text(
            dernier == null
                ? 'Aucun entretien proposé.'
                : '${Fmt.dateTime(dernier.le.toLocal())} · '
                      '${dernier.enLigne ? 'en ligne' : (dernier.lieu ?? 'sur place')}'
                      ' · ${statut(dernier.statut)}',
            style: text.bodySmall,
          ),
          if (!salon.parLEcole && dernier?.statut == 'PROPOSED') ...[
            const Gap(AppSpacing.espace3),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: _occupe
                        ? null
                        : () => _agir(
                            () => _api.repondreEntretien(dernier!.id, accepter: false),
                          ),
                    child: const Text('Décliner'),
                  ),
                ),
                const SizedBox(width: AppSpacing.espace2),
                Expanded(
                  child: FilledButton(
                    onPressed: _occupe
                        ? null
                        : () => _agir(
                            () => _api.repondreEntretien(dernier!.id, accepter: true),
                          ),
                    child: const Text('Accepter'),
                  ),
                ),
              ],
            ),
          ],
          if (salon.parLEcole) ...[
            const Gap(AppSpacing.espace3),
            OutlinedButton.icon(
              onPressed: () => _choisirEntretien(context),
              icon: const Icon(Icons.event_outlined, size: 18),
              label: Text(
                _entretienLe == null
                    ? 'Choisir la date et l’heure'
                    : Fmt.dateTime(_entretienLe!),
              ),
            ),
            const Gap(AppSpacing.espace2),
            Wrap(
              spacing: 8,
              children: [
                ChoiceChip(
                  label: const Text('Dans l’établissement'),
                  selected: !_enLigne,
                  onSelected: (_) => setState(() => _enLigne = false),
                ),
                ChoiceChip(
                  label: const Text('En ligne'),
                  selected: _enLigne,
                  onSelected: (_) => setState(() => _enLigne = true),
                ),
              ],
            ),
            const Gap(AppSpacing.espace2),
            TextField(
              controller: _lieu,
              maxLength: 300,
              decoration: InputDecoration(
                labelText: _enLigne ? 'Lien de la réunion' : 'Adresse (facultatif)',
                counterText: '',
              ),
            ),
            const Gap(AppSpacing.espace2),
            FilledButton(
              onPressed: _occupe || _entretienLe == null
                  ? null
                  : () => _agir(
                      () => _api.proposerEntretien(
                        salon.id,
                        le: _entretienLe!,
                        enLigne: _enLigne,
                        lieu: _lieu.text,
                      ),
                    ),
              child: const Text('Proposer cet entretien'),
            ),
          ],
        ],
      ),
    );
  }

  Future<void> _choisirEntretien(BuildContext context) async {
    final maintenant = DateTime.now();
    final jour = await showDatePicker(
      context: context,
      firstDate: maintenant,
      lastDate: maintenant.add(const Duration(days: 120)),
      initialDate: maintenant.add(const Duration(days: 2)),
    );
    if (jour == null || !context.mounted) return;
    final heure = await showTimePicker(
      context: context,
      initialTime: const TimeOfDay(hour: 10, minute: 0),
    );
    if (heure == null) return;
    setState(
      () => _entretienLe = DateTime(
        jour.year,
        jour.month,
        jour.day,
        heure.hour,
        heure.minute,
      ),
    );
  }

  // --- La proposition -------------------------------------------------------

  Widget _proposition(BuildContext context, Salon salon) {
    final text = Theme.of(context).textTheme;
    final p = salon.proposition;
    final peutProposer =
        salon.parLEcole &&
        (p == null || p.statut == 'CHANGES_REQUESTED' || p.statut == 'DECLINED');
    if (_poste.text.isEmpty) _poste.text = salon.poste;
    String statut(String s) => switch (s) {
      'SENT' => 'En attente de réponse',
      'ACCEPTED' => 'Acceptée',
      'DECLINED' => 'Déclinée',
      'CHANGES_REQUESTED' => 'Modification demandée',
      _ => s,
    };
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Proposition', style: text.titleMedium),
          const Gap(AppSpacing.espace2),
          if (p == null)
            Text('Aucune proposition pour l’instant.', style: text.bodySmall)
          else ...[
            Text(
              '${p.poste} · ${Fmt.money(p.salaireMensuel)} par mois · '
              'à partir du ${Fmt.date(p.debut)}'
              '${p.dureeMois == null ? '' : ' · ${p.dureeMois} mois'}',
              style: text.bodyMedium,
            ),
            const Gap(AppSpacing.espace2),
            TagChip(
              label: statut(p.statut),
              tone: p.statut == 'ACCEPTED' ? StatusTone.success : StatusTone.neutral,
            ),
            if (p.demande != null) ...[
              const Gap(AppSpacing.espace2),
              Text('Demande : ${p.demande}', style: text.bodySmall),
            ],
          ],
          if (!salon.parLEcole && p?.statut == 'SENT') ...[
            const Gap(AppSpacing.espace3),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: _occupe
                        ? null
                        : () => _agir(() => _api.repondreProposition(p!.id, 'DECLINED')),
                    child: const Text('Décliner'),
                  ),
                ),
                const SizedBox(width: AppSpacing.espace2),
                Expanded(
                  child: FilledButton(
                    onPressed: _occupe
                        ? null
                        : () => _agir(() => _api.repondreProposition(p!.id, 'ACCEPTED')),
                    child: const Text('Accepter'),
                  ),
                ),
              ],
            ),
            const Gap(AppSpacing.espace2),
            TextField(
              controller: _demande,
              maxLength: 500,
              decoration: const InputDecoration(
                labelText: 'Demander une modification (facultatif)',
                counterText: '',
              ),
            ),
            TextButton(
              onPressed: _occupe
                  ? null
                  : () {
                      if (_demande.text.trim().isEmpty) return;
                      _agir(
                        () => _api.repondreProposition(
                          p!.id,
                          'CHANGES_REQUESTED',
                          note: _demande.text,
                        ),
                      );
                    },
              child: const Text('Envoyer la demande'),
            ),
          ],
          if (peutProposer) ...[
            const Gap(AppSpacing.espace3),
            TextField(
              controller: _poste,
              maxLength: 120,
              decoration: const InputDecoration(labelText: 'Poste', counterText: ''),
            ),
            const Gap(AppSpacing.espace2),
            DropdownButtonFormField<ContractType>(
              initialValue: _contrat,
              decoration: const InputDecoration(labelText: 'Contrat'),
              items: const [
                DropdownMenuItem(value: ContractType.permanent, child: Text('CDI')),
                DropdownMenuItem(value: ContractType.fixedTerm, child: Text('CDD')),
                DropdownMenuItem(value: ContractType.hourly, child: Text('Vacation')),
              ],
              onChanged: (v) => setState(() => _contrat = v ?? _contrat),
            ),
            const Gap(AppSpacing.espace2),
            TextField(
              controller: _salaire,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'Salaire mensuel (GNF)'),
            ),
            const Gap(AppSpacing.espace2),
            OutlinedButton.icon(
              onPressed: () => _choisirDebut(context),
              icon: const Icon(Icons.calendar_today_outlined, size: 18),
              label: Text(_debut == null ? 'Date de début' : 'Début : ${Fmt.date(_debut!)}'),
            ),
            if (_contrat == ContractType.fixedTerm) ...[
              const Gap(AppSpacing.espace2),
              TextField(
                controller: _duree,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Durée en mois'),
              ),
            ],
            const Gap(AppSpacing.espace2),
            FilledButton(
              onPressed: _occupe
                  ? null
                  : () {
                      final salaire = int.tryParse(_salaire.text.replaceAll(RegExp(r'\D'), ''));
                      if (_poste.text.trim().isEmpty || salaire == null || _debut == null) {
                        setState(
                          () => _erreur = 'Indiquez le poste, le salaire et la date de début.',
                        );
                        return;
                      }
                      _agir(
                        () => _api.proposer(
                          salon.id,
                          poste: _poste.text.trim(),
                          contrat: _contrat,
                          salaireMensuel: salaire,
                          debut: _debut!,
                          dureeMois: _contrat == ContractType.fixedTerm
                              ? int.tryParse(_duree.text.trim())
                              : null,
                        ),
                      );
                    },
              child: const Text('Envoyer la proposition'),
            ),
          ],
        ],
      ),
    );
  }

  Future<void> _choisirDebut(BuildContext context) async {
    final maintenant = DateTime.now();
    final jour = await showDatePicker(
      context: context,
      firstDate: maintenant,
      lastDate: maintenant.add(const Duration(days: 365)),
      initialDate: maintenant.add(const Duration(days: 30)),
    );
    if (jour != null) setState(() => _debut = jour);
  }

  // --- Le contrat -----------------------------------------------------------

  Widget _contratCarte(BuildContext context, Salon salon) {
    final text = Theme.of(context).textTheme;
    final c = salon.contrat;
    final dejaSigne = c == null
        ? null
        : (salon.parLEcole ? c.signeParLEcole : c.signeParLeProfesseur);
    String signe(DateTime? le, String? qui) =>
        le == null ? 'à signer' : 'signé par ${qui ?? '—'}';
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Contrat', style: text.titleMedium),
          const Gap(AppSpacing.espace2),
          if (c == null)
            salon.parLEcole && salon.proposition?.statut == 'ACCEPTED'
                ? FilledButton(
                    onPressed: _occupe
                        ? null
                        : () => _agir(() => _api.preparerContrat(salon.id)),
                    child: const Text('Préparer le contrat'),
                  )
                : Text(
                    'Le contrat se prépare une fois la proposition acceptée.',
                    style: text.bodySmall,
                  )
          else ...[
            SelectableText(c.texte, style: text.bodySmall),
            const Gap(AppSpacing.espace2),
            Text(
              'Établissement : ${signe(c.signeParLEcole, c.signataireEcole)} · '
              'Professeur : ${signe(c.signeParLeProfesseur, c.signataireProfesseur)}',
              style: text.bodySmall,
            ),
            if (dejaSigne == null) ...[
              const Gap(AppSpacing.espace2),
              TextField(
                controller: _nom,
                maxLength: 120,
                decoration: const InputDecoration(
                  labelText: 'Votre nom complet, pour signer',
                  counterText: '',
                ),
              ),
              FilledButton(
                onPressed: _occupe
                    ? null
                    : () {
                        if (_nom.text.trim().length < 3) {
                          setState(() => _erreur = 'Écrivez votre nom complet pour signer.');
                          return;
                        }
                        _agir(() => _api.signer(c.id, _nom.text));
                      },
                child: const Text('Signer le contrat'),
              ),
            ],
            if (salon.parLEcole &&
                c.statut == 'SIGNED' &&
                salon.etape != RecruitmentStage.hired) ...[
              const Gap(AppSpacing.espace2),
              FilledButton(
                onPressed: _occupe ? null : () => _agir(() => _api.embaucher(salon.id)),
                child: const Text('Confirmer l’embauche'),
              ),
            ],
            if (salon.etape == RecruitmentStage.hired) ...[
              const Gap(AppSpacing.espace2),
              const InfoBanner(message: 'Embauche confirmée.', tone: StatusTone.success),
            ],
          ],
        ],
      ),
    );
  }

  // --- Les messages ---------------------------------------------------------

  Widget _fil(BuildContext context, Salon salon) {
    final text = Theme.of(context).textTheme;
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Messages', style: text.titleMedium),
          const Gap(AppSpacing.espace2),
          if (salon.messages.isEmpty)
            Text('Personne n’a encore écrit.', style: text.bodySmall)
          else
            for (final m in salon.messages)
              Align(
                alignment: m.deMoi ? Alignment.centerRight : Alignment.centerLeft,
                child: Container(
                  margin: const EdgeInsets.only(bottom: AppSpacing.espace2),
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  constraints: const BoxConstraints(maxWidth: 300),
                  decoration: BoxDecoration(
                    color: m.deMoi ? AppColors.primarySurface : AppColors.surfaceMuted,
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(m.texte, style: text.bodyMedium),
                      const SizedBox(height: 2),
                      Text(Fmt.relative(m.envoyeLe.toLocal()), style: text.labelSmall),
                    ],
                  ),
                ),
              ),
          const Gap(AppSpacing.espace2),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _message,
                  maxLength: 2000,
                  minLines: 1,
                  maxLines: 4,
                  decoration: const InputDecoration(
                    hintText: 'Écrire…',
                    counterText: '',
                  ),
                ),
              ),
              const SizedBox(width: AppSpacing.espace2),
              IconButton.filled(
                tooltip: 'Envoyer',
                onPressed: _occupe
                    ? null
                    : () async {
                        final texte = _message.text.trim();
                        if (texte.isEmpty) return;
                        await _agir(() => _api.ecrire(salon.id, texte));
                        if (_erreur == null) _message.clear();
                      },
                icon: const Icon(Icons.send),
              ),
            ],
          ),
          const Gap(AppSpacing.espace2),
          Text(
            'Les numéros et les courriels restent masqués jusqu’à la signature '
            'du contrat.',
            style: text.labelSmall,
          ),
        ],
      ),
    );
  }
}

/// Avec qui, et le lien vers sa fiche.
class _Tete extends StatelessWidget {
  const _Tete({required this.salon});

  final Salon salon;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Row(
      children: [
        Expanded(
          child: Text(
            salon.parLEcole ? salon.professeur : salon.ecole,
            style: text.titleMedium,
          ),
        ),
        if (salon.parLEcole && salon.teacherId.isNotEmpty)
          TextButton(
            onPressed: () => context.push('/teachers/${salon.teacherId}'),
            child: const Text('Voir la fiche'),
          ),
      ],
    );
  }
}
