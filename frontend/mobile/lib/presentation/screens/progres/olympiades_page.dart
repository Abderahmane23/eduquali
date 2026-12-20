import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:phosphor_icons/phosphor_icons.dart';

import '../../../core/constants/app_enums.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../data/remote/progres_api.dart';
import '../../providers/session_providers.dart';
import '../../router/app_router.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';
import 'progres_providers.dart';

/// Les Olympiades EduQuali (20/12) : compétition, entraide et récit.
///
/// Une épreuve par semaine ; une équipe marque si 8 élèves sur 10 l'ont
/// passée ; elle avance d'une ville sur le tour de Guinée. L'élève voit son
/// équipe et l'épreuve ; l'école inscrit ses classes.
class OlympiadesPage extends ConsumerWidget {
  const OlympiadesPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ecole = ref.watch(currentSessionProvider)?.role == UserRole.institution;
    final saison = ref.watch(olympiadesProvider);
    final moi = ref.watch(olympiadesMoiProvider);

    return Scaffold(
      appBar: AppBar(leading: const BackButton(), title: const Text('Olympiades EduQuali')),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () async => ref
            ..invalidate(olympiadesProvider)
            ..invalidate(olympiadesMoiProvider),
          child: switch ((saison, moi)) {
            (AsyncData(value: final s), AsyncData(value: final m)) => ListView(
              padding: AppSpacing.page,
              children: [
                const Gap(AppSpacing.lg),
                _Calendrier(saison: s),
                const Gap(AppSpacing.md),
                if (ecole) _PourLEcole(moi: m, saison: s) else _PourLEleve(moi: m),
                const Gap(AppSpacing.section),
                const KitSectionTitle(title: 'Le tour de Guinée'),
                TourDeGuinee(
                  villes: s.tour,
                  etapes: ecole
                      ? null
                      : ((m['equipe'] as Map<String, dynamic>?)?['etapes'] as num?)?.toInt() ?? 0,
                ),
                const Gap(AppSpacing.lg),
                _TableauDesMedailles(
                  titre: ecole ? 'Le tableau des écoles' : 'Le tableau des médailles',
                  lignes: ecole ? s.ecoles : s.tableau,
                ),
                const Gap(AppSpacing.xl),
              ],
            ),
            (AsyncError(:final error), _) || (_, AsyncError(:final error)) => ListView(
              padding: AppSpacing.page,
              children: [
                const Gap(AppSpacing.lg),
                InfoBanner(
                  tone: StatusTone.warning,
                  message: error is ProgresApiException
                      ? error.message
                      : 'Les Olympiades n’ont pas pu être chargées.',
                ),
              ],
            ),
            _ => const Center(child: CircularProgressIndicator()),
          },
        ),
      ),
    );
  }
}

String _date(String iso) {
  const mois = [
    'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
    'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
  ];
  final d = DateTime.tryParse(iso);
  return d == null ? iso : '${d.day == 1 ? '1er' : d.day} ${mois[d.month - 1]}';
}

class _Calendrier extends StatelessWidget {
  const _Calendrier({required this.saison});

  final OlympiadesDeLaSaison saison;

  @override
  Widget build(BuildContext context) {
    final texte = Theme.of(context).textTheme;
    final avant = saison.semaine == null &&
        (DateTime.tryParse(saison.debut)?.isAfter(DateTime.now()) ?? false);
    return KitCard(
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(saison.titre, style: texte.titleSmall),
                Text(
                  avant
                      ? 'Du ${_date(saison.debut)} au ${_date(saison.fin)}, une épreuve par semaine.'
                      : saison.semaine != null
                      ? 'Semaine ${saison.semaine} sur 20'
                      : 'Terminée le ${_date(saison.fin)}',
                  style: texte.bodySmall,
                ),
              ],
            ),
          ),
          // La date, et non « Bientôt » : un mot vague promet sans dire quand.
          StatusPill(
            label: avant ? 'Dès le ${_date(saison.debut)}' : 'En cours',
            tone: avant ? StatusTone.info : StatusTone.success,
          ),
        ],
      ),
    );
  }
}

class _PourLEleve extends StatelessWidget {
  const _PourLEleve({required this.moi});

  final Map<String, dynamic> moi;

  @override
  Widget build(BuildContext context) {
    final texte = Theme.of(context).textTheme;
    final equipe = moi['equipe'] as Map<String, dynamic>?;
    final epreuve = moi['epreuve'] as Map<String, dynamic>?;
    if (moi['examen'] == null || equipe == null) {
      return const InfoBanner(
        tone: StatusTone.info,
        message:
            'Les Olympiades préparent le BEPC et le BAC. Indiquez votre classe '
            'dans votre profil pour courir avec votre équipe.',
      );
    }
    final membres = (equipe['membres'] as num?)?.toInt() ?? 0;
    final participants = (equipe['participants'] as num?)?.toInt() ?? 0;
    return KitCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const PhosphorIcon(
                PhosphorIconsDuotone.usersThree,
                size: 36,
                color: AppColors.violette,
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('${equipe['nom']}', style: texte.titleSmall),
                    Text('À ${equipe['ville']} sur le tour de Guinée', style: texte.bodySmall),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            '$participants sur $membres ont passé l’épreuve de la semaine. '
            'Votre équipe marque si 8 élèves sur 10 la passent.',
            style: texte.bodyMedium,
          ),
          const SizedBox(height: AppSpacing.sm),
          if (epreuve != null && epreuve['faite'] != true)
            FilledButton(
              onPressed: () => context.push(Routes.quizPasser('${epreuve['quizId']}')),
              child: const Text('Passer l’épreuve de la semaine'),
            )
          else if (epreuve != null)
            const StatusPill(label: 'Épreuve passée', tone: StatusTone.success)
          else
            OutlinedButton(
              onPressed: () => context.push(Routes.examens),
              child: const Text('S’entraîner sur un examen blanc'),
            ),
        ],
      ),
    );
  }
}

class _PourLEcole extends ConsumerStatefulWidget {
  const _PourLEcole({required this.moi, required this.saison});

  final Map<String, dynamic> moi;
  final OlympiadesDeLaSaison saison;

  @override
  ConsumerState<_PourLEcole> createState() => _PourLEcoleState();
}

class _PourLEcoleState extends ConsumerState<_PourLEcole> {
  bool _occupe = false;
  String? _erreur;

  @override
  Widget build(BuildContext context) {
    final inscrite =
        (widget.moi['ecole'] as Map<String, dynamic>?)?['inscrite'] == true;
    final texte = Theme.of(context).textTheme;
    return KitCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Chaque classe de 10e année et de terminale devient une équipe. Elle '
            'marque si 8 élèves sur 10 passent l’épreuve de la semaine.',
            style: texte.bodyMedium,
          ),
          const SizedBox(height: AppSpacing.md),
          if (inscrite)
            const StatusPill(label: 'Votre école est inscrite', tone: StatusTone.success)
          else
            FilledButton(
              onPressed: _occupe
                  ? null
                  : () async {
                      setState(() => _occupe = true);
                      try {
                        await ref.read(progresApiProvider).inscrireMonEcole();
                        ref.invalidate(olympiadesMoiProvider);
                      } catch (e) {
                        setState(() => _erreur = e.toString());
                      } finally {
                        if (mounted) setState(() => _occupe = false);
                      }
                    },
              child: Text(_occupe ? 'Inscription…' : 'Inscrire mes classes'),
            ),
          if (_erreur != null) ...[
            const SizedBox(height: AppSpacing.sm),
            InfoBanner(tone: StatusTone.warning, message: _erreur!),
          ],
        ],
      ),
    );
  }
}

/// Le tour de Guinée : vingt villes, quatre par ligne. La ville atteinte se
/// lit aussi en texte, pour qui ne voit pas le dessin.
class TourDeGuinee extends StatelessWidget {
  const TourDeGuinee({super.key, required this.villes, this.etapes});

  final List<String> villes;
  final int? etapes;

  @override
  Widget build(BuildContext context) {
    final texte = Theme.of(context).textTheme;
    final atteinte = (etapes ?? 0).clamp(0, villes.isEmpty ? 0 : villes.length - 1);
    return Semantics(
      label: etapes == null
          ? 'Le tour de Guinée : ${villes.length} villes'
          : 'Votre équipe est à ${villes.isEmpty ? '' : villes[atteinte]}',
      child: ExcludeSemantics(
        child: GridView.count(
          crossAxisCount: 4,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          childAspectRatio: 1.6,
          children: [
            for (final (i, ville) in villes.indexed)
              Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Container(
                    width: 16,
                    height: 16,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: etapes != null && i <= atteinte
                          ? AppColors.violette
                          : AppColors.feuille,
                      border: Border.all(
                        color: etapes != null && i == atteinte
                            ? AppColors.surligneur
                            : etapes != null && i <= atteinte
                            ? AppColors.violette
                            : AppColors.filet,
                        width: etapes != null && i == atteinte ? 4 : 2,
                      ),
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    ville,
                    textAlign: TextAlign.center,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: texte.labelSmall?.copyWith(
                      fontWeight: etapes != null && i == atteinte ? FontWeight.w700 : null,
                      color: etapes != null && i <= atteinte
                          ? AppColors.encre
                          : AppColors.crayon,
                    ),
                  ),
                ],
              ),
          ],
        ),
      ),
    );
  }
}

class _TableauDesMedailles extends StatelessWidget {
  const _TableauDesMedailles({required this.titre, required this.lignes});

  final String titre;
  final List<LigneDesMedailles> lignes;

  @override
  Widget build(BuildContext context) {
    final texte = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        KitSectionTitle(title: titre),
        if (lignes.isEmpty)
          Text(
            'Les premières médailles tombent à la fin de la première semaine.',
            style: texte.bodySmall,
          )
        else
          KitCard(
            child: Column(
              children: [
                for (final (i, l) in lignes.indexed)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Row(
                      children: [
                        SizedBox(width: 28, child: Text('${i + 1}', style: texte.titleSmall)),
                        Expanded(child: Text(l.nom, style: texte.bodyMedium)),
                        Text('${l.or} or · ${l.argent} arg. · ${l.bronze} br.', style: texte.bodySmall),
                      ],
                    ),
                  ),
              ],
            ),
          ),
      ],
    );
  }
}
