import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/constants/app_constants.dart';
import '../../../data/remote/promotions_api.dart';
import '../../../domain/usecases/promotion_valide.dart';
import '../../../domain/usecases/subscription_rules.dart';
import '../../providers/core_providers.dart';
import '../../providers/feature_providers.dart';
import '../../providers/session_providers.dart';
import '../../router/app_router.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/kit.dart';
import '../billing/subscription_sheet.dart';

/// Configurer une promotion d'établissement (note du 21/09).
///
/// Titre, vidéos et images, puis mise en ligne. Ouverte par la formule
/// Master depuis le 25/09 — elle coûtait 50 crédits, et le système de
/// crédits a été retiré au profit des trois formules.
class PromotionFormPage extends ConsumerStatefulWidget {
  const PromotionFormPage({super.key});

  @override
  ConsumerState<PromotionFormPage> createState() => _PromotionFormState();
}

class _PromotionFormState extends ConsumerState<PromotionFormPage> {
  /// Publique, ou reservee aux relations de l'etablissement ?
  ///
  /// Faux par defaut, comme la colonne et comme le schema de la route. Les
  /// trois decident de cacher, et c'est voulu : un defaut qui publie se
  /// decouvre trop tard.
  bool _publique = false;

  final _title = TextEditingController();
  final _message = TextEditingController();
  final List<String> _media = [];
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _title.dispose();
    _message.dispose();
    super.dispose();
  }

  /// La formule du compte, expiration comprise.
  SubscriptionPlan get _plan => ref.watch(planEffectifProvider);

  /// Ce qui s'écrit au-dessus du bouton quand rien ne bloque.
  ///
  /// Dire « comprise dans Master » avant d'appuyer vaut mieux que de le
  /// découvrir sur une feuille au moment de valider un formulaire rempli.
  String get _note {
    // Trois cas, et non deux : payee, ouverte par l'essai, ou fermee. Dire
    // « comprise dans TA formule Master » a quelqu'un en essai serait faux —
    // il n'a pas de formule — et lui dire « dans LA formule Master » lui
    // ferait croire qu'il ne peut pas publier.
    if (allows(_plan, PaidFeature.promotion)) {
      return 'Comprise dans votre abonnement Illimité · 30 jours en ligne';
    }
    if (ref.watch(droitOuvertProvider)(PaidFeature.promotion)) {
      return 'Ouverte pendant votre essai · 30 jours en ligne';
    }
    return 'Comprise dans l’abonnement Illimité · 30 jours en ligne';
  }

  String? get _blocking {
    if (_title.text.trim().isEmpty) return 'Donnez un titre à votre annonce.';
    if (_media.isEmpty) return 'Ajoutez au moins une image ou une vidéo.';
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;

    return Scaffold(
      appBar: AppBar(
        leading: const BackButton(),
        /*
         * --- « Partager un evenement avec la communaute » (25/10) -------
         *
         * C'etait « Faire ma promotion ». Le nouveau titre dit ce que
         * l'ecole vient faire plutot que ce que la plateforme vend, et il
         * couvre les deux usages du meme ecran : une mise en avant payante,
         * et un evenement partage.
         *
         * Les deux actions rapides du tableau de bord menent ici — l'une
         * nue, l'autre avec `?evenement=1`. La bascule prive/public, elle,
         * attend une colonne en base : voir la note du lot 8, fournee 4,
         * point 3.
         */
        title: const Text('Partager un événement avec la communauté'),
      ),
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: ListView(
                padding: AppSpacing.page,
                children: [
                  // L'accroche du 21/09, telle quelle : c'est la promesse
                  // que l'établissement achète.
                  AppCard(
                    color: AppColors.infoSurface,
                    borderColor: AppColors.infoSurface,
                    child: Text(
                      'Montrez votre établissement à plus de '
                      '${AppConstants.promotionReach} parents et étudiants.',
                      style: text.titleSmall,
                    ),
                  ),
                  const Gap(AppSpacing.xl),

                  TextField(
                    controller: _title,
                    autofocus: true,
                    textCapitalization: TextCapitalization.sentences,
                    onChanged: (_) => setState(() {}),
                    decoration: const InputDecoration(
                      labelText: 'Titre',
                      hintText: 'Inscriptions ouvertes pour la rentrée',
                    ),
                  ),
                  const Gap(AppSpacing.lg),
                  TextField(
                    controller: _message,
                    maxLines: 4,
                    decoration: const InputDecoration(
                      labelText: 'Votre message (facultatif)',
                      hintText: 'Ce qui distingue votre établissement',
                    ),
                  ),

                  const Gap(AppSpacing.xl),
                  _Portee(
                    publique: _publique,
                    onChange: (v) => setState(() => _publique = v),
                  ),

                  const Gap(AppSpacing.xl),
                  Text('Vidéos et images', style: text.titleSmall),
                  const Gap(AppSpacing.sm),
                  for (var i = 0; i < _media.length; i++)
                    Padding(
                      padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                      child: AppCard(
                        child: Row(
                          children: [
                            const Icon(
                              Icons.perm_media_outlined,
                              size: 20,
                              color: AppColors.success,
                            ),
                            const SizedBox(width: AppSpacing.md),
                            Expanded(child: Text(_media[i])),
                            IconButton(
                              onPressed: () =>
                                  setState(() => _media.removeAt(i)),
                              icon: const Icon(Icons.close, size: 18),
                              tooltip: 'Retirer',
                            ),
                          ],
                        ),
                      ),
                    ),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () => setState(
                            () => _media.add('photo_${_media.length + 1}.jpg'),
                          ),
                          icon: const Icon(Icons.image_outlined, size: 18),
                          label: const Text('Image'),
                        ),
                      ),
                      const SizedBox(width: AppSpacing.sm),
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () => setState(
                            () => _media.add('video_${_media.length + 1}.mp4'),
                          ),
                          icon: const Icon(Icons.videocam_outlined, size: 18),
                          label: const Text('Vidéo'),
                        ),
                      ),
                    ],
                  ),

                  if (_error != null) ...[
                    const Gap(AppSpacing.lg),
                    InfoBanner(
                      message: _error!,
                      tone: StatusTone.danger,
                      icon: Icons.error_outline,
                    ),
                  ],
                ],
              ),
            ),

            // Ce qui manque encore, ou ce que la mise en ligne suppose :
            // l'apprendre en appuyant fait reculer.
            StickyActionBar(
              label: 'Mettre en ligne',
              busy: _busy,
              note: _blocking ?? _note,
              onPressed: _blocking != null ? null : _publish,
            ),
          ],
        ),
      ),
    );
  }

  /// Dépose les images, puis met la promotion en ligne.
  ///
  /// --- Ce qui a changé le 24/10 -----------------------------------------
  ///
  /// Cet écran appelait `PromotionsRepository.publish`, qui écrivait **en
  /// local** et nulle part ailleurs : `promotions` n'est pas synchronisée, et
  /// le Worker n'avait aucune route de publication.
  ///
  /// La formule était vérifiée, la ligne écrite, le message « votre promotion
  /// est en ligne » affiché — et aucune famille ne voyait jamais rien. Une
  /// fonction payante qui ne faisait rien.
  ///
  /// --- Pourquoi les images partent d'abord ------------------------------
  ///
  /// Le serveur n'accepte que des **clés** de son propre stockage, jamais une
  /// adresse extérieure : un lien vers ailleurs sortirait du dépôt fermé, et
  /// rien ne le signerait. Chaque image obtient donc une adresse de dépôt
  /// valable dix minutes, et le téléphone envoie directement — une image de
  /// deux mégas qui traverserait le Worker coûterait du calcul facturé pour
  /// rien.
  Future<void> _publish() async {
    final session = ref.read(currentSessionProvider);
    if (session == null || session.institutionId == null) return;

    /*
     * Refuse ici ce que le serveur refuserait de toute facon.
     *
     * Pas pour le securiser — c'est lui l'autorite — mais parce qu'un
     * aller-retour pour apprendre qu'on a oublie le titre, sur une connexion
     * guineenne, c'est dix secondes devant un ecran qui tourne. Et le refus
     * arriverait **apres** l'envoi des images, qui est le moment le plus
     * couteux.
     */
    final refus = pourquoiPasEnLigne(
      titre: _title.text,
      images: _media,
      message: _message.text,
    );
    if (refus != null) {
      setState(() => _error = refus);
      return;
    }

    setState(() {
      _busy = true;
      _error = null;
    });

    final api = ref.read(promotionsApiProvider);
    try {
      final cles = await _deposerLesImages(api);
      if (cles == null) return;

      await api.publier(
        titre: _title.text,
        cles: cles,
        message: _message.text,
        publique: _publique,
      );
      refreshPromotions(ref);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Votre promotion est en ligne.')),
      );
      // Droit sur ses chiffres, et non retour au formulaire vide : la
      // phrase « en ligne » ne dit pas ce que la promotion rapporte, et
      // c'est la seule question qui reste.
      context.go(Routes.institutionPromotions);
    } on PromotionApiException catch (erreur) {
      /*
       * Un seul `catch`, et le tri dedans : Dart n'a pas de garde `when` sur
       * une clause `on` — c'est du C#, et l'analyseur le dit clairement.
       */
      if (!erreur.formuleRequise) {
        setState(() => _error = erreur.message);
        return;
      }

      // Un refus qui se rattrape : on propose la formule plutôt que
      // d'afficher une phrase et de laisser la personne devant un
      // formulaire rempli. S'abonner relance la mise en ligne toute seule.
      if (!mounted) return;
      final souscrit = await showSubscriptionSheet(
        context,
        required: SubscriptionPlan.master,
        because:
            'Les annonces font partie de l’abonnement Illimité : votre '
            'établissement apparaît auprès des familles qui cherchent une '
            'école près de chez elles.',
      );
      if (souscrit && mounted) {
        setState(() => _busy = false);
        await _publish();
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// Les clés des images déposées, ou `null` si l'une a échoué.
  ///
  /// Tout ou rien : une promotion avec deux images sur trois n'est pas celle
  /// que l'école a composée, et la publier à moitié serait pire que de ne
  /// rien publier.
  Future<List<String>?> _deposerLesImages(PromotionsApi api) async {
    final cles = <String>[];

    for (final chemin in _media) {
      final fichier = File(chemin);
      if (!fichier.existsSync()) {
        setState(
          () => _error = 'Une des images a disparu du téléphone. Reprenez-la.',
        );
        return null;
      }

      final adresse = await api.adresseDImage(
        contentType: _typeDe(chemin),
        sizeBytes: await fichier.length(),
      );
      if (adresse == null) {
        setState(
          () => _error =
              'Le dépôt des images n’a pas répondu. Vérifiez votre '
              'connexion et réessayez.',
        );
        return null;
      }

      final envoye = await api.envoyerFichier(
        fichier: fichier,
        url: adresse.uploadUrl,
        contentType: _typeDe(chemin),
      );
      if (!envoye) {
        setState(() => _error = 'L’envoi d’une image a échoué. Réessayez.');
        return null;
      }
      cles.add(adresse.key);
    }

    return cles;
  }

  /// Le type d'une image, d'après son extension.
  ///
  /// Le serveur n'en accepte que trois, et il refuse le reste avec un 422 :
  /// deviner ici évite un aller-retour pour un fichier qu'on sait refusé.
  static String _typeDe(String chemin) {
    final bas = chemin.toLowerCase();
    if (bas.endsWith('.png')) return 'image/png';
    if (bas.endsWith('.webp')) return 'image/webp';
    return 'image/jpeg';
  }
}

/// Qui verra cet événement : les relations de l'école, ou tout le monde.
///
/// --- Pourquoi privé par défaut ------------------------------------------
///
/// Un défaut qui publie se découvre toujours trop tard. Une école qui partage
/// un conseil de classe à ses parents n'a pas demandé que la ville entière le
/// lise, et une fois lu, c'est lu. Un défaut qui cache se découvre tout de
/// suite — « pourquoi personne ne le voit ? » — et se corrige d'un geste.
///
/// Trois endroits portent ce défaut : la colonne (`default 'PRIVATE'`,
/// migration 0046), le schéma de la route (`.default('PRIVATE')`) et cet
/// écran. Les trois décident de cacher, et c'est voulu — un seul endroit qui
/// se tromperait suffirait à publier.
///
/// --- Pourquoi la conséquence est écrite en clair ------------------------
///
/// « Public » ne dit rien à personne. Ce qui compte, c'est **qui** le verra :
/// des élèves et des professeurs qui ne connaissent pas l'école. L'écrire
/// évite d'avoir à le deviner, et c'est le genre de phrase qu'on regrette de
/// ne pas avoir mise.
class _Portee extends StatelessWidget {
  const _Portee({required this.publique, required this.onChange});

  final bool publique;
  final ValueChanged<bool> onChange;

  @override
  Widget build(BuildContext context) {
    final texte = Theme.of(context).textTheme;

    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  publique ? 'Visible par tous' : 'Réservé à mes relations',
                  style: texte.titleSmall?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              // `Switch` et non une case à cocher : la cible fait quarante-huit
              // points de haut d'office, et l'état se lit d'un coup d'œil à
              // deux mètres — ce que deux carrés presque identiques ne font
              // pas.
              Switch(value: publique, onChanged: onChange),
            ],
          ),
          const Gap(AppSpacing.xs),
          Text(
            publique
                ? 'Les élèves et les professeurs qui ne connaissent pas '
                      'encore votre établissement le verront aussi.'
                : 'Vos professeurs sous contrat et les familles dont un '
                      'enfant est inscrit chez vous.',
            style: texte.bodySmall?.copyWith(color: AppColors.crayon),
          ),
        ],
      ),
    );
  }
}
