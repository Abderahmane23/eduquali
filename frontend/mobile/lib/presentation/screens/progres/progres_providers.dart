import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../data/remote/progres_api.dart';
import '../../providers/core_providers.dart';

/// Les données de la série du 20/12 : progression, examens blancs, rapport
/// aux parents, Olympiades. Toutes viennent du serveur.
final progresApiProvider = Provider<ProgresApi>(
  (ref) => ProgresApi(ref.watch(dioProvider)),
);

final progressionProvider = FutureProvider<Progression>(
  (ref) => ref.watch(progresApiProvider).progression(),
);

final examensProvider = FutureProvider<ListeDesExamens>(
  (ref) => ref.watch(progresApiProvider).examens(),
);

final rapportProvider = FutureProvider<RapportDeLaSemaine>(
  (ref) => ref.watch(progresApiProvider).rapport(),
);

final olympiadesProvider = FutureProvider<OlympiadesDeLaSaison>(
  (ref) => ref.watch(progresApiProvider).olympiades(),
);

final olympiadesMoiProvider = FutureProvider<Map<String, dynamic>>(
  (ref) => ref.watch(progresApiProvider).olympiadesMoi(),
);
