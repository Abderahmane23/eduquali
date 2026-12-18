"""Construit l'APK de publication, branche au serveur, puis l'allege.

--- Pourquoi ce script existe --------------------------------------------

`flutter build apk --release` produit un APK parfaitement fonctionnel et
**entierement local** : `AppConstants.apiBaseUrl` vaut
`String.fromEnvironment('ACALIA_API')`, vide par defaut. Sans les quatre
`--dart-define`, l'application ne joint ni le Worker ni Supabase — elle
travaille sur sa base SQLite, et rien a l'ecran ne le dit.

C'est arrive : les APK 1.13.0 et 1.14.0 du 04/10 ont ete construits sans
aucun define, livres, et annonces comme la version courante. Ils ne parlaient
a aucun serveur.

Le piege est qu'il n'y a **aucun symptome** : l'application s'ouvre, les
ecrans se remplissent avec les donnees semees localement, et seuls les comptes
partages, les groupes et les cours en direct manquent — ce qu'on met sur le
compte d'une base vide.

Ce script retire le choix : il lit les valeurs dans `backend/.env`, verifie
qu'elles sont la, et refuse de construire sinon.

--- Le code OTP hors ligne, et pourquoi il part a `false` ----------------

`AppConstants.offlineOtpEnabled` vaut **`true` par defaut**, et son propre
commentaire dit : « A desactiver pour toute version publiee ». Ce script ne le
passait pas — donc chaque APK qu'il a construit embarquait le contournement,
avec `offlineOtpCode = '123456'` en clair dans un fichier qui se decompile.

Le risque est borne : le code n'est accepte que si le Worker est injoignable
(`network.state != serverAvailable`). Il n'ouvre donc rien quand le serveur
repond. Mais « borne » n'est pas « nul » : un telephone en mode avion accepte
`123456` pour n'importe quel numero, et ouvre une session locale.

Donc `false` par defaut, et `--otp-hors-ligne` pour le remettre quand on
construit expressement pour une demonstration sans reseau. Le script dit
lequel des deux il a fait, parce qu'un APK ne porte pas cette information a
l'ecran.

--- Ce qu'il ne met jamais dans l'APK ------------------------------------

La cle `service_role` et la cle Gemini. La premiere passe outre RLS, la
seconde se facture. Un APK circule par Bluetooth et se decompile en quelques
minutes : seule la cle `anon` y entre, qui est publique par construction.

Usage :
    python tools/build_release.py              # construit et allege
    python tools/build_release.py --sans-repack
    python tools/build_release.py --otp-hors-ligne   # demonstration sans reseau
"""

from __future__ import annotations

import io
import os
import subprocess
import sys
from pathlib import Path

ICI = Path(__file__).resolve().parent
MOBILE = ICI.parent
DEPOT = MOBILE.parent.parent
ENV = DEPOT / 'backend' / '.env'

# L'adresse du Worker, prefixe `/api/v1` compris : Hono est monte dessus
# (`new Hono().basePath('/api/v1')`), et l'oublier donne un 404 sur chaque
# appel.
API = 'https://eduquali-api.abder4it.workers.dev/api/v1'

# L'adresse du site, pour les liens qu'on partage par WhatsApp.
#
# `AppConstants.siteUrl` vaut `eduquali.pages.dev` par defaut — le domaine de
# Pages, pose avant le vrai. Il repondra encore longtemps, donc un APK
# construit sans ce define partage des liens qui marchent **et** qui portent
# la mauvaise adresse : le defaut ne se signale jamais.
#
# Contrairement a l'API, ce n'est pas un appel : l'application recopie ce lien
# dans le presse-papiers et n'y touche pas.
SITE = 'https://eduquali.com'

INTERDITES = ('SERVICE_ROLE', 'GEMINI', 'DJOMY', 'LIVEKIT_API_SECRET')


def lire_env(chemin: Path) -> dict[str, str]:
    if not chemin.exists():
        sys.exit(f'{chemin} est absent : impossible de brancher l APK.')
    valeurs: dict[str, str] = {}
    for ligne in io.open(chemin, encoding='utf-8'):
        if '=' in ligne and not ligne.strip().startswith('#'):
            cle, valeur = ligne.split('=', 1)
            valeurs[cle.strip()] = valeur.strip().strip('"').strip("'")
    return valeurs


def verifier_le_binaire(apk: Path, attendues: dict[str, str]) -> list[str]:
    """Les valeurs sont-elles **dans l'APK**, et non seulement sur la ligne ?

    C'est la seule verification qui attrape le defaut que ce script existe
    pour empecher. Une faute de frappe dans un nom de define — `ACALIA_APl`,
    `SUPABASE_UR` — ne fait pas echouer `flutter build` : Dart rend la chaine
    vide, l'APK se construit, s'installe et travaille en local. Le controle
    de la ligne de commande, lui, passerait : la valeur y etait bien.

    Les valeurs d'un `const String.fromEnvironment` finissent litterales dans
    l'instantane AOT (`lib/*/libapp.so`). On les y cherche en octets, sans
    jamais recopier la cle dans la sortie.
    """
    import zipfile

    manquantes: list[str] = []
    try:
        with zipfile.ZipFile(apk) as archive:
            instantanes = [
                n for n in archive.namelist()
                if n.endswith('libapp.so')
            ]
            if not instantanes:
                return ['libapp.so introuvable dans l APK']
            octets = b''.join(archive.read(n) for n in instantanes)
    except (OSError, zipfile.BadZipFile) as souci:
        return [f'APK illisible : {souci}']

    for nom, valeur in attendues.items():
        if valeur.encode('utf-8') not in octets:
            manquantes.append(nom)
    return manquantes


# Les paquets que R8 ne doit jamais retirer.
#
# Chacun est atteint autrement que par un appel Java visible : `org.webrtc`
# depuis le C++ par JNI, `io.flutter.plugins` par nom depuis Dart,
# `com.dexterous` par reflexion pour rejouer les notifications programmees.
# R8 ne voit aucun appelant et les croirait morts.
#
# Les retirer ne casse pas la construction : ca casse a l execution, sur le
# seul chemin qui les atteint. Un direct qui ne s ouvre plus se decouvre
# devant quinze eleves qui ont paye.
GARDES = ('org/webrtc', 'io/livekit', 'com/dexterous', 'io/flutter/plugins')


def verifier_les_gardes(apk: Path) -> list[str]:
    """Les paquets gardes ont-ils survecu a la minification ?

    On lit le dex **de l APK livre**, et non le fichier de regles : une regle
    mal ecrite est silencieuse, et `proguard-rules.pro` peut tres bien
    nommer un paquet qui n existe plus sous ce nom.
    """
    import zipfile

    try:
        with zipfile.ZipFile(apk) as archive:
            octets = b''.join(
                archive.read(n) for n in archive.namelist() if n.endswith('.dex')
            )
    except (OSError, zipfile.BadZipFile) as souci:
        return [f'dex illisible : {souci}']

    return [p for p in GARDES if p.encode('ascii') not in octets]


def version_courte() -> tuple[str, str]:
    """« 1.3.0+40 » dans pubspec.yaml donne (« 1.3 », « 40 »).

    Le zero final part : « 1.3 » se dit et se compare d'un coup d'oeil, et
    c'est sous ce nom que l'APK circule. Un correctif garde son troisieme
    chiffre (« 1.3.1 »).
    """
    ligne = next(
        l for l in (MOBILE / 'pubspec.yaml').read_text(encoding='utf-8').splitlines()
        if l.startswith('version:')
    )
    complete, _, numero = ligne.split(':', 1)[1].strip().partition('+')
    morceaux = complete.split('.')
    if len(morceaux) == 3 and morceaux[2] == '0':
        morceaux = morceaux[:2]
    return '.'.join(morceaux), numero


def main(argv: list[str]) -> int:
    env = lire_env(ENV)
    url = env.get('SUPABASE_URL', '')
    anon = env.get('SUPABASE_ANON_KEY', '')

    if not url or not anon:
        sys.exit(
            'SUPABASE_URL ou SUPABASE_ANON_KEY manque dans backend/.env.\n'
            'Sans elles, l APK se construirait sans serveur — ce que ce '
            'script existe pour empecher.'
        )

    # Garde-fou : une erreur de copie qui mettrait la cle de service ici
    # livrerait un acces complet a la base dans un fichier qui circule par
    # Bluetooth.
    for interdite in INTERDITES:
        if interdite.lower() in anon.lower() or interdite.lower() in url.lower():
            sys.exit(f'La valeur ressemble a une cle « {interdite} ». Arret.')
    if len(anon) > 200:
        sys.exit('La cle anon est anormalement longue : verifier backend/.env.')

    outils = os.environ.copy()
    # Le JDK et le SDK vivent hors du depot sur cette machine ; sans eux
    # Gradle s arrete sur « set the JAVA_HOME variable ».
    outils.setdefault(
        'JAVA_HOME', r'C:\Users\HP\Desktop\App_Maison_Blanche\_toolchain\jdk'
    )
    outils.setdefault(
        'ANDROID_SDK_ROOT',
        r'C:\Users\HP\Desktop\App_Maison_Blanche\_toolchain\android-sdk',
    )

    # `true`/`false` en minuscules : `bool.fromEnvironment` ne lit que ces
    # deux mots, et `True` de Python serait lu comme... rien, donc `false`.
    # Un silence qui aurait l'air d'une desactivation voulue.
    otp_hors_ligne = 'true' if '--otp-hors-ligne' in argv else 'false'

    nom, numero = version_courte()

    commande = [
        'flutter',
        'build',
        'apk',
        # La version se dit court (18/12) : « 1.3 », puis « 1.4 ». Flutter
        # exige x.y.z dans pubspec.yaml ; le nom affiche, lui, peut etre court.
        # Le numero de build reste celui de pubspec : Android exige seulement
        # qu'il augmente d'une version a l'autre.
        f'--build-name={nom}',
        f'--build-number={numero}',
        # Flutter exige Gradle >= 9.3.1 depuis decembre. Le 9.3.1 est sur
        # la machine mais re-resout les artefacts Kotlin, et
        # `plugins.gradle.org` est injoignable d'ici. Le 9.1.0 a tout en
        # cache et construit cet APK depuis octobre : on desactive la
        # VERIFICATION, pas une incompatibilite constatee.
        '--android-skip-build-dependency-validation',
        '--release',
        # x86_64 retire a la demande : aucun telephone vise ne l utilise, et il
        # pesait un tiers du fichier.
        '--target-platform',
        'android-arm,android-arm64',
        f'--dart-define=ACALIA_API={API}',
        f'--dart-define=SUPABASE_URL={url}',
        f'--dart-define=SUPABASE_ANON_KEY={anon}',
        f'--dart-define=EDUQUALI_SITE={SITE}',
        f'--dart-define=OFFLINE_OTP={otp_hors_ligne}',
    ]

    print('  Version   :', nom, f'(build {numero})')
    print('  API       :', API)
    print('  Site      :', SITE)
    print('  Supabase  :', url)
    print('  Cle anon  :', f'{anon[:12]}… ({len(anon)} caracteres)')
    if otp_hors_ligne == 'true':
        print(
            '  OTP       : ⚠ CODE HORS LIGNE ACTIF — 123456 ouvre une session\n'
            '              quand le serveur est injoignable. A ne pas '
            'distribuer.'
        )
    else:
        print('  OTP       : code hors ligne desactive (version publiable)')
    print('  Gradle met de neuf a dix-huit minutes.\n')

    # `shell=True` sur Windows : `flutter` est un .bat.
    issue = subprocess.run(
        ' '.join(f'"{c}"' if ' ' in c else c for c in commande),
        cwd=str(MOBILE),
        env=outils,
        shell=True,
    )
    if issue.returncode != 0:
        print('\nLa compilation a echoue : rien a alleger.', file=sys.stderr)
        return issue.returncode

    if '--sans-repack' in argv:
        return 0

    print('\n  Allegement et signature…\n')
    code = subprocess.run(
        [sys.executable, str(ICI / 'repack_apk.py')],
        cwd=str(MOBILE),
        env=outils,
    ).returncode
    if code != 0:
        return code

    apk = MOBILE / 'build' / 'app' / 'outputs' / 'flutter-apk' / 'app-release.apk'
    print('\n  Verification dans le binaire…')
    manquantes = verifier_le_binaire(
        apk,
        {
            'ACALIA_API': API,
            'EDUQUALI_SITE': SITE,
            'SUPABASE_URL': url,
            'SUPABASE_ANON_KEY': anon,
        },
    )
    if manquantes:
        print(
            '\n  ECHEC : ces valeurs ne sont pas dans l APK — '
            + ', '.join(manquantes)
            + '\n  L APK est construit mais il ne parle a aucun serveur. '
            'Ne pas le livrer.',
            file=sys.stderr,
        )
        return 1

    manquants = verifier_les_gardes(apk)
    if manquants:
        print(
            '\n  ECHEC : R8 a retire des paquets gardes — '
            + ', '.join(manquants)
            + '\n  L APK se construit et s installe ; il plantera a '
            'l execution, sur le chemin qui les atteint. Ne pas le livrer.',
            file=sys.stderr,
        )
        return 1

    taille = apk.stat().st_size / (1024 * 1024)
    print(f'  Les quatre valeurs sont dans l instantane. {taille:.0f} Mo.')
    print(f'  Les {len(GARDES)} paquets gardes ont survecu a R8.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main(sys.argv[1:]))
