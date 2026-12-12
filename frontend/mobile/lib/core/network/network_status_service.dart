import 'dart:async';
import 'dart:io';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import '../constants/app_constants.dart';
import '../constants/app_enums.dart';

/// États réseau progressifs (§42).
///
/// Le service ne considere jamais « Wi-Fi = Internet » : il distingue
/// l'absence de réseau, un réseau sans Internet, un Internet accessible et
/// un serveur applicatif reellement joignable.
class NetworkStatusService {
  NetworkStatusService({
    Dio? probeClient,
    Connectivity? connectivity,
    // Injectee pour que l'echelle soit eprouvable. Sans ce point d'entree,
    // aucune epreuve ne peut construire le cas qui a produit le defaut du
    // 25/10 — un DNS muet et un serveur qui repond — et c'est exactement
    // pourquoi il est passe inapercu.
    this._resolveHost,
  }) : _connectivity = connectivity ?? Connectivity(),
       _probe =
           probeClient ??
           Dio(
             BaseOptions(
               baseUrl: AppConstants.apiBaseUrl,
               // Court expres : une sonde n'a pas a faire patienter. Si le
               // serveur met plus de trois secondes a dire bonjour, on le
               // considere injoignable et on reessaie dans 45 secondes.
               connectTimeout: const Duration(seconds: 3),
               receiveTimeout: const Duration(seconds: 3),
               validateStatus: (code) => code != null && code < 500,
             ),
           );

  final Connectivity _connectivity;
  final Dio _probe;

  /// Comment savoir si Internet repond, quand notre serveur ne repond pas.
  ///
  /// Nulle en production : c'est alors la resolution DNS reelle. Une epreuve
  /// la remplace pour construire les deux cas qui comptent — un reseau muet,
  /// et un DNS muet avec un serveur qui repond.
  final Future<bool> Function()? _resolveHost;

  final _controller = StreamController<NetworkState>.broadcast();
  StreamSubscription<List<ConnectivityResult>>? _subscription;
  Timer? _periodicProbe;

  NetworkState _state = NetworkState.noNetwork;

  NetworkState get state => _state;
  Stream<NetworkState> get stream => _controller.stream;

  /// Met le service en route **sans attendre** la premiere mesure.
  ///
  /// La mesure demande jusqu'a neuf secondes sur un reseau lent : les
  /// attendre au demarrage laisserait l'utilisateur devant un ecran fige,
  /// pour une information dont aucun ecran n'a besoin pour s'afficher.
  void start() {
    _subscription = _connectivity.onConnectivityChanged.listen((_) {
      unawaited(refresh());
    });
    _periodicProbe = Timer.periodic(
      const Duration(seconds: 45),
      (_) => unawaited(refresh()),
    );
    unawaited(refresh());
  }

  /// Recalcule l'état courant en escaladant les quatre niveaux.
  Future<NetworkState> refresh() async {
    final next = await _evaluate();
    if (next != _state) {
      _state = next;
      if (!_controller.isClosed) _controller.add(next);
    }
    return next;
  }

  Future<NetworkState> _evaluate() async {
    final results = await _connectivity.checkConnectivity();
    final hasInterface =
        results.isNotEmpty && !results.contains(ConnectivityResult.none);
    if (!hasInterface) return NetworkState.noNetwork;

    /*
     * Sans serveur configure, rien a sonder : l'application travaille en
     * local. Sonder une adresse vide ne ferait qu'attendre dans le vide.
     *
     * On interroge **le client qu'on tient**, et non `AppConstants.hasBackend`.
     * Les deux disaient la meme chose en production et deux choses differentes
     * partout ailleurs : ce service accepte un `probeClient` injecte, dont
     * l'adresse n'a aucune raison de suivre une constante de compilation. La
     * constante gagnait, et l'echelle rendait donc `internetReachable` sans
     * jamais sonder le client qu'on venait de lui donner — ce qui rendait
     * toute epreuve de l'echelle impossible a ecrire.
     *
     * Deux sources pour un seul fait, et c'est la source la plus eloignee qui
     * tranchait.
     */
    if (_probe.options.baseUrl.isEmpty) return NetworkState.internetReachable;

    /*
     * Notre propre serveur d'abord, et c'est l'inversion du 25/10.
     *
     * --- Ce qui etait ecrit ici, et pourquoi c'etait faux --------------
     *
     * L'echelle montait dans l'ordre : interface, puis Internet, puis le
     * serveur. Et la mesure d'« Internet » etait une resolution DNS de
     * `one.one.one.one`. Tant qu'elle echouait, `_hasServer()` **n'etait
     * jamais appele** et l'application restait a `networkAvailable` —
     * c'est-a-dire hors ligne pour tout le code qui lit `isOffline`.
     *
     * Un operateur guineen qui detourne ou ralentit le DNS suffisait donc a
     * eteindre l'application alors que le Worker repondait. Le symptome
     * exact : le catalogue vide, le fil de discussion qui promet « a la
     * connexion au serveur », et le bandeau qui accuse le reseau de
     * l'utilisateur pour une panne qui est dans notre echelle.
     *
     * La hierarchie etait a l'envers. **Un 200 sur notre `/health` prouve
     * Internet** — il a traverse le DNS, le routage et TLS pour arriver. Un
     * nom d'hote tiers ne prouve rien de plus, et il peut echouer tout seul.
     *
     * --- Ce que le DNS fait encore ------------------------------------
     *
     * Il sert a **nommer la panne**, jamais a la decider. Quand le sondage
     * echoue, on ne sait pas si c'est nous ou le reseau, et les deux ne
     * donnent pas le meme message : « serveur injoignable, nouvelle
     * tentative » n'a rien a dire a quelqu'un qui est dans un trou de
     * reseau. Le DNS tranche ce seul cas, apres coup, et son echec ne peut
     * plus coûter la connexion.
     */
    if (await _hasServer()) return NetworkState.serverAvailable;

    // Le sondage a echoue : reste a savoir de quel cote.
    return await _hasInternet()
        ? NetworkState.internetReachable
        : NetworkState.networkAvailable;
  }

  Future<bool> _hasInternet() async {
    final injectee = _resolveHost;
    if (injectee != null) return injectee();
    try {
      final lookup = await InternetAddress.lookup(
        'one.one.one.one',
      ).timeout(const Duration(seconds: 4));
      return lookup.isNotEmpty && lookup.first.rawAddress.isNotEmpty;
    } on SocketException {
      return false;
    } on TimeoutException {
      return false;
    } catch (_) {
      return false;
    }
  }

  Future<bool> _hasServer() async {
    try {
      final response = await _probe.get<dynamic>(AppConstants.healthPath);
      return response.statusCode != null && response.statusCode! < 400;
    } catch (error) {
      if (kDebugMode) {
        debugPrint('[network] serveur injoignable: ${error.runtimeType}');
      }
      return false;
    }
  }

  Future<void> dispose() async {
    _periodicProbe?.cancel();
    await _subscription?.cancel();
    await _controller.close();
  }
}
