# Ce que R8 ne doit pas retirer.
#
# === Pourquoi ce fichier existe ==========================================
#
# `isMinifyEnabled` valait `false` depuis le debut. Le decoupage de l'APK dit
# pourquoi c'est la seule piste de reduction disponible :
#
#     bibliotheques natives (2 ABI)   71,8 Mo
#     classes.dex, non minifie        18,8 Mo   <- la seule cible
#     tout le reste                    2,1 Mo
#
# On ne peut pas retirer une ABI : un APK qui circule par Bluetooth et Xender
# doit marcher sur tous les telephones, et les 32 bits sont la cible. Le dex,
# lui, est du bytecode de greffons dont l'application n'emploie qu'une part.
#
# === Pourquoi les regles sont larges, et pas serrees =====================
#
# Une classe retiree par R8 **ne casse pas la construction**. Elle casse a
# l'execution, et seulement sur le chemin qui l'atteint : l'APK se construit,
# s'installe, s'ouvre — et plante en entrant dans un cours en direct.
#
# C'est la famille de pannes que ce depot produit le plus souvent, et la pire
# ici : le defaut n'apparait qu'apres la distribution, sur un telephone qu'on
# n'a pas.
#
# On garde donc des paquets entiers plutot que des classes nommees. Le gain
# est plus petit — R8 enleve la bibliotheque standard Kotlin inutilisee,
# AndroidX, les ressources de langue — et il est **sur**. Resserrer demande
# d'eprouver chaque chemin sur un appareil, dans cet ordre.

# === Flutter et ses canaux ===============================================
#
# Les gestionnaires de `MethodChannel` sont atteints par nom depuis le code
# Dart : R8 ne voit aucun appelant Java et les croit morts.
-keep class io.flutter.** { *; }
-keep class io.flutter.plugins.** { *; }
-dontwarn io.flutter.embedding.**

# === WebRTC et LiveKit ===================================================
#
# `libjingle_peerconnection_so.so` appelle le Java **depuis le C++**, par JNI.
# R8 ne voit pas ces appels : pour lui, toute la couche `org.webrtc` est
# injoignable. La retirer donne une bibliotheque native qui cherche des
# classes absentes, et l'erreur arrive a l'ouverture d'un direct — c'est-a-dire
# devant quinze eleves qui ont paye.
-keep class org.webrtc.** { *; }
-keep class io.livekit.** { *; }
-keep class livekit.** { *; }
-dontwarn org.webrtc.**

# === Notifications locales ===============================================
#
# Le greffon rejoue les notifications programmees apres un redemarrage, en
# les relisant depuis un stockage **par reflexion** (Gson). Sans ces regles,
# les rappels « une heure avant le direct » disparaissent au premier
# redemarrage du telephone, et rien ne le signale.
-keep class com.dexterous.** { *; }
-keep class com.google.gson.** { *; }
-keepattributes Signature
-keepattributes *Annotation*
-keepclassmembers,allowobfuscation class * {
  @com.google.gson.annotations.SerializedName <fields>;
}

# === SQLite ==============================================================
#
# `drift` passe par `sqlite3_flutter_libs`, qui charge la bibliotheque native
# par JNI. Le code Dart genere n'est pas concerne — il n'entre pas dans le
# dex — mais la couche de chargement, si.
-keep class com.tekartik.** { *; }
-keep class org.sqlite.** { *; }
-dontwarn org.sqlite.**

# === Lecteur video, selecteurs, permissions ==============================
#
# ExoPlayer et les selecteurs de fichiers exposent des rappels atteints
# depuis la plateforme.
-keep class com.google.android.exoplayer2.** { *; }
-keep class androidx.media3.** { *; }
-dontwarn com.google.android.exoplayer2.**
-dontwarn androidx.media3.**

# === Ce qu'on garde par principe =========================================
#
# Les enumerations sont lues par nom dans les echanges avec la plateforme, et
# `values()` disparait a l'obfuscation.
-keepclassmembers enum * {
  public static **[] values();
  public static ** valueOf(java.lang.String);
}

# Les classes `Parcelable` sont reconstruites par le systeme, qui cherche
# `CREATOR` par reflexion.
-keepclassmembers class * implements android.os.Parcelable {
  public static final android.os.Parcelable$Creator *;
}

# === Ce qu'on n'ecrit pas, et pourquoi ===================================
#
# Pas de `-dontobfuscate` : l'obfuscation ne casse rien que les regles
# ci-dessus ne protegent, et c'est elle qui reduit le plus.
#
# Pas de `-printusage` ni de fichier de correspondance conserve : ce projet
# n'a pas de remontee de plantage a desobfusquer. Le jour ou il en aura, le
# `mapping.txt` de R8 devra etre garde a chaque publication — sinon les
# traces recues seront illisibles, et ce commentaire est la pour le dire.
