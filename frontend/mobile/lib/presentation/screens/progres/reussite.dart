import 'package:confetti/confetti.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:phosphor_icons/phosphor_icons.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';

/// Le moment de réussite (20/12) : la fin d'un quiz ou d'un examen blanc.
///
/// Le seul endroit où l'application fait la fête : des confettis, une
/// courte vibration, une fois. Rien ne bouge quand le téléphone demande moins
/// d'animations (`MediaQuery.disableAnimations`).
class MomentDeReussite extends StatefulWidget {
  const MomentDeReussite({
    super.key,
    required this.titre,
    required this.chiffre,
    this.detail,
    this.fete = true,
  });

  final String titre;

  /// Ce qui se lit en gros : « 8 sur 10 », « 13,5 sur 20 ».
  final String chiffre;
  final String? detail;

  /// Faux : on affiche, sans confettis (une note sous la moyenne).
  final bool fete;

  @override
  State<MomentDeReussite> createState() => _MomentDeReussiteState();
}

class _MomentDeReussiteState extends State<MomentDeReussite> {
  final _confettis = ConfettiController(duration: const Duration(milliseconds: 900));
  bool _fait = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_fait || !widget.fete) return;
    _fait = true;
    if (MediaQuery.maybeDisableAnimationsOf(context) ?? false) return;
    HapticFeedback.mediumImpact();
    _confettis.play();
  }

  @override
  void dispose() {
    _confettis.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final texte = Theme.of(context).textTheme;
    final calme = MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    final carte = Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(
        vertical: AppSpacing.xl,
        horizontal: AppSpacing.lg,
      ),
      decoration: BoxDecoration(
        color: AppColors.violettePale,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Column(
        children: [
          const PhosphorIcon(
            PhosphorIconsDuotone.trophy,
            size: 48,
            color: AppColors.violette,
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            widget.titre.toUpperCase(),
            textAlign: TextAlign.center,
            style: texte.labelMedium?.copyWith(
              letterSpacing: 0.8,
              color: AppColors.crayon,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            widget.chiffre,
            textAlign: TextAlign.center,
            style: texte.displaySmall?.copyWith(
              fontWeight: FontWeight.w800,
              color: AppColors.violetteFonce,
            ),
          ),
          if (widget.detail != null) ...[
            const SizedBox(height: AppSpacing.xs),
            Text(
              widget.detail!,
              textAlign: TextAlign.center,
              style: texte.bodyMedium,
            ),
          ],
        ],
      ),
    );

    return Stack(
      alignment: Alignment.topCenter,
      children: [
        if (widget.fete && !calme)
          carte.animate().scale(
            begin: const Offset(0.95, 0.95),
            duration: 400.ms,
            curve: Curves.easeOutBack,
          )
        else
          carte,
        ConfettiWidget(
          confettiController: _confettis,
          blastDirectionality: BlastDirectionality.explosive,
          numberOfParticles: 30,
          gravity: 0.25,
          colors: const [
            AppColors.violette,
            AppColors.surligneur,
            AppColors.vert,
            Colors.white,
          ],
        ),
      ],
    );
  }
}
