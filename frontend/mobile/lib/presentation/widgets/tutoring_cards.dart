import 'package:flutter/material.dart';

import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/utils/formatters.dart';
import '../../core/utils/tarif.dart';
import '../../data/repositories/tutoring_repository.dart';
import '../../domain/usecases/tutoring_rules.dart';
import 'common.dart';

/// Couleur d'un statut de demande : la même partout, pour le parent comme
/// pour le professeur.
StatusTone tutoringTone(TutoringStatus status) => switch (status) {
  TutoringStatus.sent => StatusTone.warning,
  TutoringStatus.accepted => StatusTone.success,
  TutoringStatus.declined => StatusTone.danger,
  TutoringStatus.cancelled => StatusTone.neutral,
};

IconData tutoringModeIcon(TutoringMode mode) => switch (mode) {
  TutoringMode.atStudent => Icons.home_outlined,
  TutoringMode.atTeacher => Icons.person_pin_circle_outlined,
  TutoringMode.online => Icons.videocam_outlined,
};

/// Une offre de cours : matière, classes, lieu, tarif.
class TutoringOfferCard extends StatelessWidget {
  const TutoringOfferCard({
    super.key,
    required this.offer,
    this.showTeacher = false,
    this.action,
    this.trailing,
  });

  final TutoringOffer offer;

  /// Vrai quand le parent parcourt plusieurs professeurs.
  final bool showTeacher;

  /// Bouton principal sous la carte (« Réserver »).
  final Widget? action;

  /// Élément à droite du titre (interrupteur actif / en pause).
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final where = [
      offer.mode.label,
      if (offer.mode != TutoringMode.online && offer.districts.isNotEmpty)
        offer.districts.join(', ')
      else if (offer.mode != TutoringMode.online && offer.city != null)
        offer.city!,
    ].join(' · ');

    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(offer.subjectName, style: text.titleMedium),
                    if (showTeacher) ...[
                      const SizedBox(height: 2),
                      Text(offer.teacherName, style: text.bodyMedium),
                    ],
                    const SizedBox(height: 2),
                    Text(offer.levelNames.join(' · '), style: text.bodySmall),
                  ],
                ),
              ),
              ?trailing,
            ],
          ),
          const Gap(AppSpacing.md),

          /*
           * Le tarif sur sa propre ligne, et non dans le coin du titre.
           *
           * Il y etait tant qu'il valait un nombre : « 50 000 GNF / h » tient
           * a cote de « Mathematiques » sur 360 points, la largeur du plus
           * etroit des telephones que l'APK rencontre.
           *
           * L'intervalle ne tient pas. La rangee donne au tarif la largeur
           * qu'il demande et laisse le reste au titre : rendu le 22/10,
           * « Mathematiques » se coupait en « Mathematiq / ues », et avec
           * « 1 000 000 - 5 000 000 GNF / h » la carte entiere se brisait,
           * le nom du professeur compris. Aucune epreuve ne le voyait — une
           * carte cassee se rend sans lever.
           *
           * Elargir le titre n'aurait fait que deplacer la coupure sur le
           * tarif, et un prix tronque est pire qu'un prix absent.
           */
          if (Tarif.horaire(offer.hourlyRate, offer.hourlyRateMax)
              case final tarif?)
            _Line(
              icon: Icons.payments_outlined,
              label: tarif,
              tone: AppColors.primary,
            ),
          _Line(icon: tutoringModeIcon(offer.mode), label: where),
          if (offer.availabilityNote != null)
            _Line(icon: Icons.schedule, label: offer.availabilityNote!),
          if (offer.description != null) ...[
            const Gap(AppSpacing.sm),
            Text(offer.description!, style: text.bodyMedium),
          ],
          if (action != null) ...[
            const Gap(AppSpacing.lg),
            SizedBox(width: double.infinity, child: action),
          ],
        ],
      ),
    );
  }
}

/// Une demande de cours.
///
/// Le parent y lit la réponse du professeur ; le professeur y lit qui
/// demande, pour quel enfant, et y répond.
class TutoringRequestCard extends StatelessWidget {
  const TutoringRequestCard({
    super.key,
    required this.item,
    required this.viewer,
    this.onAccept,
    this.onDecline,
    this.onCancel,
  });

  final TutoringRequestItem item;
  final TutoringActor viewer;
  final VoidCallback? onAccept;
  final VoidCallback? onDecline;
  final VoidCallback? onCancel;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final forTeacher = viewer == TutoringActor.teacher;

    final child = [
      if (item.studentName != null) item.studentName!,
      if (item.studentLevel != null) item.studentLevel!,
    ].join(' · ');

    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      forTeacher
                          ? item.offer.subjectName
                          : '${item.offer.subjectName} avec '
                                '${item.offer.teacherName}',
                      style: text.titleMedium,
                    ),
                    if (child.isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text('Pour $child', style: text.bodyMedium),
                    ],
                  ],
                ),
              ),
              StatusPill(
                label: item.status.label,
                tone: tutoringTone(item.status),
              ),
            ],
          ),
          const Gap(AppSpacing.md),
          if (forTeacher)
            _Line(
              icon: Icons.person_outline,
              label: [
                item.parentName,
                if (item.parentDistrict != null) item.parentDistrict!,
              ].join(' · '),
            ),
          _Line(
            icon: tutoringModeIcon(item.offer.mode),
            label: item.offer.mode.label,
          ),
          if (item.preferredStart != null)
            _Line(
              icon: Icons.event_outlined,
              label: 'À partir du ${Fmt.date(item.preferredStart!)}',
            ),
          _Line(
            icon: Icons.schedule,
            label: 'Envoyée ${Fmt.relative(item.createdAt)}',
          ),
          if (item.message != null) ...[
            const Gap(AppSpacing.sm),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(AppSpacing.md),
              decoration: BoxDecoration(
                color: AppColors.primarySurface,
                borderRadius: BorderRadius.circular(AppRadius.md),
              ),
              child: Text('« ${item.message!} »', style: text.bodyMedium),
            ),
          ],
          if (item.status == TutoringStatus.accepted && !forTeacher) ...[
            const Gap(AppSpacing.md),
            const InfoBanner(
              message:
                  'Le professeur a accepté. Il vous contacte pour fixer '
                  'le premier cours.',
              tone: StatusTone.success,
              icon: Icons.check_circle_outline,
            ),
          ],
          if (onAccept != null || onDecline != null || onCancel != null) ...[
            const Gap(AppSpacing.lg),
            Row(
              children: [
                if (onDecline != null)
                  Expanded(
                    child: OutlinedButton(
                      onPressed: onDecline,
                      // « Decliner » plutot que « Refuser » : les deux
                      // reponses d'un ecran restent aimables, et une
                      // famille qui lit le refus de son professeur n'a
                      // pas besoin du mot le plus sec.
                      child: const Text('Décliner'),
                    ),
                  ),
                if (onDecline != null && onAccept != null)
                  const SizedBox(width: AppSpacing.md),
                if (onAccept != null)
                  Expanded(
                    child: FilledButton(
                      onPressed: onAccept,
                      child: const Text('Accepter'),
                    ),
                  ),
                if (onCancel != null)
                  Expanded(
                    child: OutlinedButton(
                      onPressed: onCancel,
                      child: const Text('Annuler la demande'),
                    ),
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class _Line extends StatelessWidget {
  const _Line({required this.icon, required this.label, this.tone});

  final IconData icon;
  final String label;

  /// Appuie la ligne, pour le tarif. Les autres restent en gris : trois
  /// lignes accentuees ne sont plus une accentuation.
  final Color? tone;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 4),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 16, color: tone ?? AppColors.textTertiary),
        const SizedBox(width: AppSpacing.sm),
        Expanded(
          child: Text(
            label,
            style: tone == null
                ? Theme.of(context).textTheme.bodySmall
                : Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: tone,
                    fontWeight: FontWeight.w600,
                  ),
          ),
        ),
      ],
    ),
  );
}
