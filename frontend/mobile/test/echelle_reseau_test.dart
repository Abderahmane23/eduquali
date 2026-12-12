import 'dart:typed_data';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:veriprof/core/constants/app_enums.dart';
import 'package:veriprof/core/network/network_status_service.dart';

/// L'échelle réseau, et l'ordre dans lequel elle monte.
///
/// --- Le défaut qui a fait écrire ce fichier -------------------------------
///
/// Elle montait : interface, puis **Internet**, puis le serveur. Et « Internet »
/// se mesurait par une résolution DNS de `one.one.one.one`.
///
/// Tant que cette résolution échouait, le sondage de notre propre serveur
/// **n'était jamais atteint**, et l'état restait `networkAvailable` — donc
/// `isOffline` pour tout le code qui le lit. Un opérateur qui détourne ou
/// ralentit le DNS suffisait à éteindre l'application alors que le Worker
/// répondait.
///
/// Signalé le 24/10 en trois symptômes qui n'avaient pas l'air liés : le
/// catalogue vide, le fil de discussion qui promet « à la connexion au
/// serveur », et un bandeau qui accuse le réseau de l'utilisateur.
///
/// La hiérarchie était à l'envers. **Un 200 sur `/health` prouve Internet** :
/// la requête a traversé le DNS, le routage et TLS pour arriver. Un nom
/// d'hôte tiers ne prouve rien de plus, et il peut tomber tout seul.
///
/// --- Pourquoi aucune épreuve ne l'avait vu -------------------------------
///
/// Parce qu'il n'y en avait aucune, et parce qu'elle était inécrivable : la
/// résolution DNS était appelée en dur. Le point d'entrée `resolveHost` a été
/// ajouté le 25/10 **pour rendre ce défaut reproductible** — c'est la seule
/// raison de son existence.
void main() {
  /// Un service dont on contrôle les trois mesures.
  NetworkStatusService service({
    required bool interface,
    required bool dns,
    required bool serveur,
  }) {
    final dio = Dio(BaseOptions(baseUrl: 'https://exemple.test/api/v1'));
    dio.httpClientAdapter = _Adaptateur(repond: serveur);
    return NetworkStatusService(
      probeClient: dio,
      connectivity: _Connectivite(interface: interface),
      resolveHost: () async => dns,
    );
  }

  test('un DNS muet n’éteint plus l’application', () async {
    /*
     * **Le test qui compte.** C'est le cas exact du défaut : le nom d'hôte
     * tiers ne résout pas, et notre serveur répond.
     *
     * Avant l'inversion, cet appel rendait `networkAvailable` et toute
     * l'application se croyait hors ligne.
     */
    final etat = await service(
      interface: true,
      dns: false,
      serveur: true,
    ).refresh();

    expect(
      etat,
      NetworkState.serverAvailable,
      reason:
          'une résolution DNS ratée reprend le dessus sur un serveur qui '
          'répond : l’échelle est redevenue celle du 24/10',
    );
  });

  test('et un serveur muet laisse le DNS nommer la panne', () async {
    // Le DNS n'a plus qu'un rôle : distinguer « c'est nous » de « c'est le
    // réseau », parce que les deux ne méritent pas le même message.
    expect(
      await service(interface: true, dns: true, serveur: false).refresh(),
      NetworkState.internetReachable,
      reason: 'Internet répond, notre serveur non : « serveur injoignable »',
    );
    expect(
      await service(interface: true, dns: false, serveur: false).refresh(),
      NetworkState.networkAvailable,
      reason: 'ni l’un ni l’autre : « réseau sans accès Internet »',
    );
  });

  test('sans interface, on ne sonde rien', () async {
    expect(
      await service(interface: false, dns: true, serveur: true).refresh(),
      NetworkState.noNetwork,
    );
  });

  test('« Connecté » est le seul état qui autorise une synchronisation', () {
    // La conséquence de tout ce qui précède, et la raison pour laquelle un
    // faux « hors ligne » coûte si cher : il bloque la montée.
    expect(NetworkState.serverAvailable.canSync, isTrue);
    for (final autre in [
      NetworkState.noNetwork,
      NetworkState.networkAvailable,
      NetworkState.internetReachable,
    ]) {
      expect(autre.canSync, isFalse);
      expect(autre.isOffline, isTrue);
    }
  });
}

/// Une connectivité qui dit ce qu'on lui demande de dire.
class _Connectivite implements Connectivity {
  _Connectivite({required this.interface});

  final bool interface;

  @override
  Future<List<ConnectivityResult>> checkConnectivity() async =>
      interface ? [ConnectivityResult.mobile] : [ConnectivityResult.none];

  @override
  Stream<List<ConnectivityResult>> get onConnectivityChanged =>
      const Stream.empty();
}

/// Un `/health` qui répond 200, ou qui ne répond pas du tout.
class _Adaptateur implements HttpClientAdapter {
  _Adaptateur({required this.repond});

  final bool repond;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    if (!repond) {
      throw DioException.connectionError(
        requestOptions: options,
        reason: 'injoignable',
      );
    }
    return ResponseBody.fromString('{"status":"ok"}', 200);
  }

  @override
  void close({bool force = false}) {}
}
