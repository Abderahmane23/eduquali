import 'dart:io';

import 'package:dio/dio.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

/// Les cours gardés sur l'appareil (A7).
///
/// --- Où les fichiers vivent, et ce que cela protège ---------------------
///
/// Dans `<documents de l'application>/hors-ligne`. Sur Android, cet espace
/// est **privé à l'application** : aucune autre application ni aucun
/// gestionnaire de fichiers n'y accède sans *root*, le fichier n'apparaît ni
/// dans la galerie ni dans « Téléchargements », et une désinstallation
/// l'emporte.
///
/// **Ce n'est pas du chiffrement, et on ne le présente pas comme tel.** Un
/// vrai chiffrement demanderait de déchiffrer à la volée — le lecteur lit un
/// chemin de fichier, il ne sait pas déchiffrer — donc un petit serveur HTTP
/// local dans l'application, de la batterie, et des saccades sur les
/// téléphones lents. Décision du 11/12 : dossier privé, et rien de plus
/// promis.
///
/// --- Un dossier à part, et pourquoi -------------------------------------
///
/// `courses/` tient déjà les fichiers qu'un professeur a filmés et qui
/// n'ont pas encore été envoyés — **la seule copie de son travail**. Les
/// mélanger ferait qu'un élève qui libère l'espace emporterait le cours
/// qu'un professeur attend d'envoyer, sur un téléphone partagé.
class GardeHorsLigne {
  GardeHorsLigne({Dio? reseau}) : _reseau = reseau ?? Dio();

  /// Le client qui va chercher les octets.
  ///
  /// Injectable, et pas créé dans la méthode : sans cela, l'étape la plus
  /// fragile — un fichier de 300 Mo sur une ligne qui coupe — n'est
  /// éprouvable par aucun test.
  final Dio _reseau;

  /// Le dossier des cours gardés.
  Future<Directory> dossier() async {
    final base = await getApplicationDocumentsDirectory();
    final dir = Directory(p.join(base.path, 'hors-ligne'));
    if (!await dir.exists()) await dir.create(recursive: true);
    return dir;
  }

  /// Va chercher le fichier et le pose. Rend son chemin.
  ///
  /// --- L'écriture passe par un fichier temporaire -------------------------
  ///
  /// Une coupure au milieu d'un téléchargement de 300 Mo laisserait sinon un
  /// MP4 **tronqué** portant le nom du vrai. Le lecteur l'ouvrirait, jouerait
  /// trois minutes et s'arrêterait net — et rien ne dirait pourquoi : le
  /// fichier existe, la ligne de base le nomme, tout a l'air en ordre.
  ///
  /// Le renommage, lui, est atomique : le fichier final n'existe que complet.
  Future<String> garder({
    required String itemId,
    required String url,
    void Function(double)? avancement,
  }) async {
    final dir = await dossier();
    final cible = p.join(dir.path, '$itemId.mp4');
    final partiel = '$cible.part';

    await _reseau.download(
      url,
      partiel,
      onReceiveProgress: (recus, total) {
        if (total <= 0 || avancement == null) return;
        avancement(recus / total);
      },
    );

    final fichier = File(partiel);
    if (!await fichier.exists()) {
      throw const GardeImpossible('Le fichier n’est pas arrivé.');
    }
    await fichier.rename(cible);
    return cible;
  }

  /// La taille d'un fichier gardé, ou zéro s'il n'est plus là.
  ///
  /// Zéro et non une exception : la personne a pu vider son stockage
  /// elle-même, et un écran d'espace ne doit pas tomber pour cela.
  Future<int> taille(String? chemin) async {
    if (chemin == null || chemin.isEmpty) return 0;
    final fichier = File(chemin);
    if (!await fichier.exists()) return 0;
    try {
      return await fichier.length();
    } on FileSystemException {
      return 0;
    }
  }

  /// Efface un fichier gardé. Un fichier déjà absent n'est pas une erreur.
  Future<void> effacer(String? chemin) async {
    if (chemin == null || chemin.isEmpty) return;
    final fichier = File(chemin);
    if (await fichier.exists()) await fichier.delete();
  }
}

class GardeImpossible implements Exception {
  const GardeImpossible(this.message);
  final String message;
  @override
  String toString() => message;
}
