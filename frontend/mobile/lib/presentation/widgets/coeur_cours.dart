import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../../data/remote/cours_video_api.dart';
import '../providers/core_providers.dart';
import '../providers/session_providers.dart';

/// Le cœur posé sur un cours vidéo.
///
/// --- Pourquoi la couleur **et** la forme ---------------------------------
///
/// Aimé, le cœur est plein et rouge ; pas aimé, il est au trait et de la
/// couleur du texte secondaire. Les deux changent ensemble, et c'est voulu :
/// la charte interdit de faire porter un sens à la couleur seule. Au soleil,
/// sur un écran bon marché, un rouge et un gris de même clarté se
/// ressemblent — la forme pleine, elle, se voit.
///
/// --- Pourquoi un état optimiste, et jusqu'où il va ----------------------
///
/// La bascule est décidée par le serveur : lui seul sait si la ligne existe.
/// Sur une connexion guinéenne, attendre sa réponse laisserait le cœur
/// inerte une seconde ou deux après le doigt, et un bouton qui ne répond pas
/// se fait toucher deux fois.
///
/// Le cœur change donc tout de suite, **dans le widget seulement**. Si le
/// serveur refuse, il revient à son état et la raison s'affiche. Rien n'est
/// écrit dans le cache local avant la réponse : un cœur allumé localement
/// sans que le serveur le sache réapparaîtrait éteint au redémarrage, et
/// c'est pire que de ne pas s'allumer.
///
/// --- Ce que le cœur ne fait pas -----------------------------------------
///
/// Il n'est pas derrière l'abonnement. Un cœur est un marque-page : le mettre
/// derrière un paiement ajoute un refus là où il n'y a rien à vendre, et
/// quelqu'un qui range ses cours est précisément quelqu'un qui revient.
class CoeurCours extends ConsumerStatefulWidget {
  const CoeurCours({super.key, required this.courseId, this.titre});

  final String courseId;

  /// Le titre du cours, pour le lecteur d'écran. « Aimer » tout seul ne dit
  /// pas quoi, et une rangée de vignettes en annonce huit identiques.
  final String? titre;

  @override
  ConsumerState<CoeurCours> createState() => _CoeurCoursState();
}

class _CoeurCoursState extends ConsumerState<CoeurCours> {
  /// L'état montré pendant l'aller-retour. `null` : on suit le cache.
  bool? _optimiste;
  bool _enVol = false;

  Future<void> _basculer(String ownerId, bool aimeAvant) async {
    if (_enVol) return;
    setState(() {
      _enVol = true;
      _optimiste = !aimeAvant;
    });

    try {
      await ref
          .read(videoLikesRepositoryProvider)
          .toggle(ownerId, widget.courseId);
      // Le cache porte désormais la vérité du serveur : on lui rend la main.
      if (mounted) setState(() => _optimiste = null);
    } on DepotImpossible catch (erreur) {
      if (!mounted) return;
      setState(() => _optimiste = null);
      ScaffoldMessenger.of(context).showSnackBar(
        // Le refus du serveur mot pour mot : « Serveur injoignable », « Cours
        // introuvable ». Chacun dit quoi faire ; « Échec » ferait retoucher.
        SnackBar(content: Text(erreur.message)),
      );
    } finally {
      if (mounted) setState(() => _enVol = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(currentSessionProvider);
    // Sans compte, pas de cœur : il n'y a personne à qui l'attribuer.
    if (session == null) return const SizedBox.shrink();

    final aimes = ref.watch(videoLikesProvider).valueOrNull;
    // Pendant le chargement du cache, le cœur reste au trait plutôt que de
    // clignoter : un cœur qui s'allume une demi-seconde après coup se lit
    // comme un bogue.
    final aime = _optimiste ?? (aimes?.contains(widget.courseId) ?? false);
    final nom = widget.titre == null
        ? (aime ? 'Ne plus aimer' : 'Aimer')
        : (aime ? 'Ne plus aimer ${widget.titre}' : 'Aimer ${widget.titre}');

    return Semantics(
      button: true,
      // `toggled` dit l'état au lecteur d'écran : « coché » / « non coché ».
      // Un libellé seul dirait quoi faire, pas où l'on en est.
      toggled: aime,
      label: nom,
      excludeSemantics: true,
      child: IconButton(
        // `tooltip` en plus du libellé ci-dessus, et non à sa place : c'est la
        // convention que `contrast_test.dart` garde — « chaque bouton-icône
        // porte un nom » — et il ajoute l'appui long, qu'un libellé de
        // sémantique ne donne pas. `excludeSemantics` empêche la double
        // annonce.
        tooltip: nom,
        // 48 px : la cible tactile de la charte, et non la taille de l'icône.
        constraints: const BoxConstraints(
          minWidth: AppSpacing.cible,
          minHeight: AppSpacing.cible,
        ),
        padding: EdgeInsets.zero,
        iconSize: 22,
        icon: Icon(
          aime ? Icons.favorite : Icons.favorite_border,
          color: aime ? AppColors.rouge : AppColors.textSecondary,
        ),
        onPressed: _enVol ? null : () => _basculer(session.userId, aime),
      ),
    );
  }
}
