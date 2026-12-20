import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:phosphor_icons/phosphor_icons.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../data/remote/progres_api.dart';
import '../../../data/remote/quiz_api.dart';
import '../../providers/core_providers.dart';
import '../../router/app_router.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';
import 'progres_providers.dart';
import 'reussite.dart';

/// Les examens blancs du BEPC et du BAC (20/12).
///
/// Un vrai chronomètre, la correction à la fin, une note sur 20. Le
/// chronomètre est celui du serveur : quitter l'écran ne le remet pas à zéro.
String sur20(double note) =>
    '${note == note.roundToDouble() ? note.toInt() : note.toString().replaceAll('.', ',')} sur 20';

String _minutes(int n) =>
    n < 60 ? '$n min' : '${n ~/ 60} h${n % 60 == 0 ? '' : ' ${(n % 60).toString().padLeft(2, '0')}'}';

class ExamensPage extends ConsumerStatefulWidget {
  const ExamensPage({super.key});

  @override
  ConsumerState<ExamensPage> createState() => _ExamensPageState();
}

class _ExamensPageState extends ConsumerState<ExamensPage> {
  String? _choix;

  @override
  Widget build(BuildContext context) {
    final etat = ref.watch(examensProvider);
    return Scaffold(
      appBar: AppBar(leading: const BackButton(), title: const Text('Examens blancs')),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () async => ref.invalidate(examensProvider),
          child: etat.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (erreur, _) => ListView(
              padding: AppSpacing.page,
              children: [
                const Gap(AppSpacing.lg),
                InfoBanner(
                  tone: StatusTone.warning,
                  message: erreur is ProgresApiException
                      ? erreur.message
                      : 'Les examens blancs n’ont pas pu être chargés.',
                ),
              ],
            ),
            data: (donnees) {
              final examen = _choix ?? donnees.monExamen ?? 'BAC';
              final liste = donnees.examens.where((e) => e.examen == examen).toList();
              return ListView(
                padding: AppSpacing.page,
                children: [
                  const Gap(AppSpacing.lg),
                  SegmentedToggle(
                    labels: const ['BEPC', 'BAC'],
                    selected: examen == 'BEPC' ? 0 : 1,
                    onSelected: (i) => setState(() => _choix = i == 0 ? 'BEPC' : 'BAC'),
                  ),
                  const Gap(AppSpacing.lg),
                  if (liste.isEmpty)
                    KitEmpty(
                      icon: Icons.assignment_outlined,
                      message:
                          'Aucun examen blanc du $examen pour l’instant. Les '
                          'professeurs en publient chaque semaine.',
                      actionLabel: 'S’entraîner avec l’assistant',
                      onAction: () => context.push(Routes.eleveAssistant),
                    ),
                  for (final e in liste) ...[
                    _CarteExamen(examen: e),
                    const Gap(AppSpacing.md),
                  ],
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}

class _CarteExamen extends StatelessWidget {
  const _CarteExamen({required this.examen});

  final ExamenBlanc examen;

  @override
  Widget build(BuildContext context) {
    final texte = Theme.of(context).textTheme;
    final note = examen.termine ? examen.note : null;
    return KitCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(examen.titre, style: texte.titleSmall),
          const SizedBox(height: 2),
          Text(
            '${examen.etapes} questions · ${_minutes(examen.dureeMinutes)}',
            style: texte.bodySmall,
          ),
          const SizedBox(height: AppSpacing.sm),
          if (note != null)
            StatusPill(
              label: '${sur20(note)}${examen.mention == null ? '' : ' · ${examen.mention}'}',
              tone: note >= 10 ? StatusTone.success : StatusTone.warning,
            )
          else
            FilledButton(
              onPressed: () => context.push(Routes.examenPasser(examen.id)),
              child: Text(examen.commence ? 'Reprendre l’examen' : 'Commencer l’examen'),
            ),
        ],
      ),
    );
  }
}

class _Reponse {
  const _Reponse(this.question, this.juste, this.correctes);

  final String question;
  final bool juste;
  final List<String> correctes;
}

/// L'épreuve : une question à la fois, un chronomètre, rien de corrigé avant
/// la fin. Les quiz « remettre dans l'ordre » et « relier » restent dans le
/// lecteur de quiz.
class ExamenPassagePage extends ConsumerStatefulWidget {
  const ExamenPassagePage({super.key, required this.examenId});

  final String examenId;

  @override
  ConsumerState<ExamenPassagePage> createState() => _ExamenPassagePageState();
}

class _ExamenPassagePageState extends ConsumerState<ExamenPassagePage> {
  ExamenCommence? _examen;
  String? _erreur;
  int _index = 0;
  final Set<String> _cochees = {};
  final List<_Reponse> _reponses = [];
  bool _envoi = false;
  bool _fini = false;
  DateTime? _fin;
  int _restant = 0;
  Timer? _horloge;

  @override
  void initState() {
    super.initState();
    _commencer();
  }

  Future<void> _commencer() async {
    try {
      final e = await ref.read(progresApiProvider).commencer(widget.examenId);
      if (!mounted) return;
      setState(() {
        _examen = e;
        _index = e.dejaRepondues.clamp(0, e.quiz.etapes.length);
        _fin = DateTime.now().add(Duration(seconds: e.secondesRestantes));
        _restant = e.secondesRestantes;
        _fini = e.secondesRestantes <= 0 || _index >= e.quiz.etapes.length;
      });
      _horloge = Timer.periodic(const Duration(seconds: 1), (_) {
        final reste = _fin!.difference(DateTime.now()).inSeconds;
        if (!mounted) return;
        setState(() {
          _restant = reste < 0 ? 0 : reste;
          if (_restant == 0) _terminer();
        });
      });
    } catch (erreur) {
      if (!mounted) return;
      setState(() => _erreur = erreur.toString());
    }
  }

  void _terminer() {
    _horloge?.cancel();
    _fini = true;
    ref.invalidate(examensProvider);
    ref.invalidate(progressionProvider);
  }

  @override
  void dispose() {
    _horloge?.cancel();
    super.dispose();
  }

  Future<void> _valider() async {
    final examen = _examen;
    if (examen == null || _cochees.isEmpty || _envoi) return;
    final etape = examen.quiz.etapes[_index];
    setState(() => _envoi = true);
    try {
      final r = await ref.read(quizApiProvider).corriger(
        etapeId: etape.id,
        cochees: _cochees.toList(),
      );
      String nom(String id) =>
          etape.reponses.where((a) => a.id == id).firstOrNull?.libelle ?? '?';
      setState(() {
        _reponses.add(_Reponse(etape.question, r.juste, r.correctes.map(nom).toList()));
        _cochees.clear();
        if (_index + 1 >= examen.quiz.etapes.length) {
          _terminer();
        } else {
          _index += 1;
        }
      });
    } on QuizApiException catch (e) {
      setState(() {
        _erreur = e.message;
        if (e.message.contains('écoulé')) _terminer();
      });
    } finally {
      if (mounted) setState(() => _envoi = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final examen = _examen;
    final texte = Theme.of(context).textTheme;
    if (examen == null) {
      return Scaffold(
        appBar: AppBar(leading: const BackButton(), title: const Text('Examen blanc')),
        body: Center(
          child: _erreur == null
              ? const CircularProgressIndicator()
              : Padding(
                  padding: AppSpacing.page,
                  child: InfoBanner(tone: StatusTone.warning, message: _erreur!),
                ),
        ),
      );
    }
    if (examen.quiz.kind == 'ORDER' || examen.quiz.kind == 'MATCH') {
      return Scaffold(
        appBar: AppBar(leading: const BackButton(), title: Text(examen.titre)),
        body: Padding(
          padding: AppSpacing.page,
          child: Center(
            child: FilledButton(
              onPressed: () => context.pushReplacement(Routes.quizPasser(examen.id)),
              child: const Text('Ouvrir dans le lecteur de quiz'),
            ),
          ),
        ),
      );
    }
    if (_fini) return _FinDExamen(examen: examen, reponses: _reponses);

    final etape = examen.quiz.etapes[_index];
    final plusieurs = examen.quiz.kind == 'QA';
    final minutes = _restant ~/ 60;
    final secondes = (_restant % 60).toString().padLeft(2, '0');

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        title: Text(examen.titre, overflow: TextOverflow.ellipsis),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: AppSpacing.md),
            child: Semantics(
              label: 'Temps restant : $minutes minutes $secondes secondes',
              child: Row(
                children: [
                  PhosphorIcon(
                    PhosphorIconsDuotone.timer,
                    size: 20,
                    color: _restant < 300 ? AppColors.rouge : AppColors.violette,
                  ),
                  const SizedBox(width: 4),
                  Text(
                    '$minutes:$secondes',
                    style: texte.titleSmall?.copyWith(
                      fontFeatures: const [FontFeature.tabularFigures()],
                      color: _restant < 300 ? AppColors.rougeFonce : null,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: AppSpacing.page,
          children: [
            const Gap(AppSpacing.lg),
            Text(
              'Question ${_index + 1} sur ${examen.quiz.etapes.length}',
              style: texte.bodySmall,
            ),
            const Gap(AppSpacing.sm),
            Text(etape.question, style: texte.titleMedium),
            const Gap(AppSpacing.md),
            for (final r in etape.reponses)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                child: OutlinedButton(
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size.fromHeight(AppSpacing.touchTarget),
                    alignment: Alignment.centerLeft,
                    backgroundColor:
                        _cochees.contains(r.id) ? AppColors.violettePale : null,
                    side: BorderSide(
                      color: _cochees.contains(r.id)
                          ? AppColors.violette
                          : AppColors.filet,
                    ),
                  ),
                  onPressed: () => setState(() {
                    if (plusieurs) {
                      _cochees.contains(r.id) ? _cochees.remove(r.id) : _cochees.add(r.id);
                    } else {
                      _cochees
                        ..clear()
                        ..add(r.id);
                    }
                  }),
                  child: Text(r.libelle),
                ),
              ),
            if (_erreur != null) ...[
              const Gap(AppSpacing.sm),
              InfoBanner(tone: StatusTone.warning, message: _erreur!),
            ],
            const Gap(AppSpacing.md),
            FilledButton(
              onPressed: _cochees.isEmpty || _envoi ? null : _valider,
              child: Text(
                _index + 1 >= examen.quiz.etapes.length
                    ? 'Valider et terminer l’examen'
                    : 'Valider et continuer',
              ),
            ),
            const Gap(AppSpacing.sm),
            Text(
              'La correction s’affiche à la fin. Une réponse validée ne se change plus.',
              style: texte.bodySmall,
            ),
          ],
        ),
      ),
    );
  }
}

class _FinDExamen extends ConsumerWidget {
  const _FinDExamen({required this.examen, required this.reponses});

  final ExamenCommence examen;
  final List<_Reponse> reponses;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // La note vient du serveur : elle compte aussi les réponses d'une visite
    // précédente, que cet écran n'a pas vues.
    final liste = ref.watch(examensProvider).valueOrNull;
    final moi = liste?.examens.where((e) => e.id == examen.id).firstOrNull;
    final note = moi?.note;
    final texte = Theme.of(context).textTheme;

    return Scaffold(
      appBar: AppBar(leading: const BackButton(), title: Text(examen.titre)),
      body: SafeArea(
        child: ListView(
          padding: AppSpacing.page,
          children: [
            const Gap(AppSpacing.lg),
            if (liste == null)
              const Center(child: CircularProgressIndicator())
            else
              MomentDeReussite(
                titre: 'Examen blanc du ${examen.examen} terminé',
                chiffre: note == null ? '—' : sur20(note),
                detail: moi?.mention,
                fete: note != null && note >= 10,
              ),
            const Gap(AppSpacing.section),
            if (reponses.isNotEmpty) const KitSectionTitle(title: 'La correction'),
            for (final (i, r) in reponses.indexed) ...[
              KitCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('${i + 1}. ${r.question}', style: texte.titleSmall),
                    const SizedBox(height: 4),
                    StatusPill(
                      label: r.juste ? 'Juste' : 'Faux',
                      tone: r.juste ? StatusTone.success : StatusTone.danger,
                    ),
                    const SizedBox(height: 4),
                    Text('Bonne réponse : ${r.correctes.join(' · ')}', style: texte.bodySmall),
                  ],
                ),
              ),
              const Gap(AppSpacing.sm),
            ],
            const Gap(AppSpacing.md),
            OutlinedButton(
              onPressed: () => context.pop(),
              child: const Text('Revenir aux examens blancs'),
            ),
            const Gap(AppSpacing.xl),
          ],
        ),
      ),
    );
  }
}
