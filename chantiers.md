# Chantiers EduQuali

> **Historique, tenu jusqu'au 30/10/2026.** L'état courant du produit est dans
> [A_FAIRE.md](A_FAIRE.md) (lots livrés depuis le 19/12) et en tête de
> [documentation/ROADMAP.md](documentation/ROADMAP.md) (ce qui reste).

Ce qui reste à faire, en **cinq lots**. Un lot se tient : ses tâches touchent
le même code, se vérifient ensemble, et le suivant suppose le précédent fait.

Une tâche n'est cochée que lorsqu'elle est **vérifiée sur l'écran** ou par une
épreuve — jamais parce que le code a été écrit.

L'ordre des deux premiers lots n'est pas négociable : tant qu'on ne voit pas
ce qu'on tape, rien ne se teste ; et tant qu'on ne peut pas créer un compte,
rien ne s'essaie.

---

## Lot 1 — Voir ce qu'on tape, et parler au serveur

*Bloquant. Tout le reste se vérifie à travers ce lot.*

*Les trois défauts sont corrigés, et l'intuition était juste sur les deux
points : une seule cause pour le thème, et une seule pour les deux autres.*

- [x] **Le thème** — corrigé le 24/10, et ce n'était pas dans le code Dart.
      Android applique un **assombrissement forcé** *sous* Flutter, qui ne
      peut donc pas le voir : `values-night/styles.xml` posait un thème
      sombre, et `forceDarkAllowed` n'était pas refusé.
      Le dossier `values-night/` est **supprimé**, les deux thèmes sont
      `Theme.Light.NoTitleBar` avec `android:forceDarkAllowed="false"`, et le
      concept de mode sombre a été retiré de l'application entière — dix-sept
      couleurs `tableau*` en moins, `AppTheme.dark` disparu.
      Vérifié **dans l'APK compilé** : `0x0101058c = false` sous `(v29)`.
      Gardé par `theme_clair_test.dart`, qui lit le XML — aucune épreuve Dart
      ne pouvait voir ce défaut.
- [x] **« Publier un cours » annonçait que le serveur n'était pas en ligne**
      — et la première piste était la bonne : l'APK était construit **sans
      `ACALIA_API`**, donc `BackendUnavailable` était levée avant tout appel.
      `tools/build_release.py` passe les quatre `--dart-define`, puis
      `verifier_le_binaire` **cherche les quatre valeurs dans l'APK** et
      refuse de livrer si l'une manque. Une garde qui regarde le binaire, et
      non le code : c'est la seule qui pouvait attraper celle-là.
- [x] **Les créneaux restaient « en cours de lecture »** — deux causes, dont
      une qui n'avait rien à voir avec la précédente.
      L'écran lisait `ref.watch(liveSlotsProvider).valueOrNull ?? const []`.
      `valueOrNull` rend `null` **autant pendant le chargement qu'après une
      erreur**, et le `?? []` écrasait les deux dans la même liste vide :
      l'écran affichait donc un message d'attente pour un appel **déjà
      échoué**. L'attente ne finissait jamais, et rien ne disait pourquoi.
      C'est la même faute que le catalogue, corrigée le même jour : **un
      échec qui ressemble à un état normal**. On garde maintenant l'`AsyncValue`
      entier — trois états, trois phrases.
- [ ] **Vérification sur l'appareil** : taper dans un champ et le relire ;
      ouvrir « Publier un cours » et voir des créneaux. *(La seule chose de ce
      lot qui ne peut pas être vérifiée d'ici.)*

### Le domaine réel — `eduquali.com`, posé sur Cloudflare le 21/10

- [x] **Le Worker accepte `eduquali.com` et `www.eduquali.com`**, puis est
      redéployé. Sans cela le site se charge et **tous** les appels échouent
      dans la console, sans un mot à l'écran.
      `eduquali.pages.dev` reste autorisé comme repli le temps que le
      domaine se propage.
- [x] **`scripts/verifier-production.mjs` regarde `eduquali.com`.** Il
      interrogeait le domaine de Pages, qui répondra encore longtemps : un
      feu vert pour une adresse que plus personne n'ouvre.
- [x] **Les métadonnées de partage.** *(Vérifié : `index.html` n'écrit aucune
      adresse en dur — `og:image` vaut `/og.png`, relatif, donc il suit le
      domaine qui le sert. Rien à changer. Reste la présentation, où
      l'adresse apparaît en toutes lettres.)*
- [x] **Le CORS est juste** — mesuré le 26/10, en prévol direct sur le
      Worker plutôt qu'en ouvrant la page :

      | Origine | `Access-Control-Allow-Origin` |
      |---|---|
      | `https://eduquali.com` | rendue |
      | `https://www.eduquali.com` | rendue |
      | `https://eduquali.pages.dev` | rendue *(repli)* |
      | une origine inconnue | **aucun en-tête** |

      Et pour un appel **authentifié**, ce qui est le vrai cas :
      `Access-Control-Allow-Headers: Authorization,Content-Type` et
      `Access-Control-Allow-Credentials: true`. Sans le premier, le navigateur
      refuserait la requête avant de l'envoyer, et la liste resterait vide
      **sans un mot à l'écran** — c'est précisément pourquoi cette ligne
      existait.

      *Le prévol est une meilleure preuve que la page : il répond pour chaque
      origine séparément, y compris celles qu'on veut voir refusées. Ouvrir le
      site ne teste que la sienne.*
- [ ] **Reste à voir sur la vraie page** : se connecter et voir une liste se
      remplir. Bloqué par autre chose, et pas par le CORS — `/courses` rend
      **500** en production tant que le Worker n'est pas redéployé.

### Djomy en bac à sable — fait le 21/10

- [x] **Les identifiants sont posés et vérifiés.** `POST /v1/auth` rend 200
      et un jeton. `/health` annonce
      `payments: {configured: true, environment: "sandbox"}`.
- [x] **L'adresse du bac à sable** : `https://sandbox-api.djomy.africa`.
      Elle n'est dans aucune documentation fournie — trouvée en sondant
      `/v1/auth` sur les hôtes du domaine. `api.djomy.africa` est la
      production, et refuse ces clés.
- [x] **`DJOMY_ENVIRONMENT` passe à `sandbox`** dans l'environnement
      déployé. Il disait « production » : des clés de test mariées à un
      environnement déclaré production est la pire combinaison — le code se
      croit capable d'encaisser, et rien n'arrive jamais sur un compte.
- [ ] **À rebasculer sur `production`** le jour où les clés de production
      sont posées. Pas avant, pas après.

## Lot 2 — S'inscrire jusqu'au bout

*Un seul passage par la source partagée, puis la synchronisation, puis les
deux clients. Les renommages voyagent avec, parce qu'ils vivent dans les
mêmes fichiers.*

- [x] **Primaire : les classes de 1ère à 6ème année ne s'affichent pas.**
      *La donnée était juste partout — `shared/seed/catalog.json`, les deux
      copies clientes, la base en ligne — et le site les affichait. Seul le
      mobile recopie le catalogue dans SQLite, et il ne recommence que si
      `DatabaseSeeder.seedVersion` change. Les six classes sont entrées dans
      l'asset le 11/10 ; la version est restée à `7`. L'APK s'installant
      par-dessus le précédent, aucun téléphone de test n'a jamais relu le
      catalogue. Version portée à `8`, et trois épreuves tiennent désormais
      le verrou : l'empreinte de ce que le seed recopie doit correspondre à
      la version, la liste des parties suivies doit couvrir tout ce que le
      seeder lit, et une installation périmée doit se réparer au lancement
      suivant. La suite ne pouvait pas le voir : chaque test partait d'une
      base vide, donc le verrou de version ne se déclenchait jamais.*
      *Au passage : le palier `PRIMAIRE` déclarait encore `hasClasses:
      false`. Personne ne le lisait pour décider — c'est pourquoi le mensonge
      a tenu — et l'épreuve qui le gardait comparait le drapeau à lui-même.
      Elle le compare maintenant à `levels`, c'est-à-dire à ce que
      l'utilisateur voit.*
- [x] **Lycée : l'écran des séries** après le choix de la classe — sciences
      sociales, mathématiques, expérimentales. Vu par l'élève, le parent et
      le professeur ; le professeur en choisit **jusqu'à trois**.
      *L'élève et le parent l'avaient depuis le 11/10 ; le professeur, non —
      il déclarait ses classes et ses matières, et rien ne disait s'il
      enseignait les maths en sciences mathématiques ou l'économie en
      sciences sociales. Écran ajouté à son parcours, en question multiple :
      il en enseigne une, deux ou les trois. Sa condition porte sur
      `level_ids`, une liste, et les deux clients affichent déjà un écran dès
      qu'un élément correspond — donc un professeur de 10ème **et** de
      Terminale le voit.*
      *« Jusqu'à trois » n'a pas de mordant aujourd'hui : il n'existe que
      trois séries. Le plafond est quand même écrit dans le parcours et tenu
      par les deux clients, et une épreuve le compare au nombre de séries du
      programme national — le jour où une quatrième arrive, c'est elle qui
      l'apprend. Le message « 3 choix au maximum » ne s'affiche que si le
      plafond retire vraiment quelque chose : sinon il n'apparaîtrait qu'une
      fois les trois cochées, pour annoncer une limite que l'écran ne peut
      pas dépasser.*
      *Vérifié à l'écran : le parcours professeur mène bien à « Quelles
      séries de lycée enseignez-vous ? », les trois séries s'y cochent, et
      abaissé à deux pour l'épreuve, le plafond grise la troisième et
      s'annonce.*
- [x] **« Quels jours donnez-vous des cours ? »** : tous les jours affichés
      d'emblée, des champs libres pour les heures, une option « 8 h – 18 h ».
      **Supprimer la seconde page** « quels jours, exactement ? ».
      *C'est le parcours de l'**établissement**, pas celui du professeur. La
      question se posait en deux temps : un motif de semaine
      (`MON_FRI`, `MON_SAT`, « Autre ») dans une déroulante, puis une seconde
      page qui ne s'ouvrait que sur « Autre » — c'est-à-dire sur la réponse
      qu'une école guinéenne donne le plus souvent. Un seul écran désormais,
      avec un nouveau type de champ `days`, et le raccourci se place tout
      seul juste au-dessus du premier champ qu'il remplit : groupé en tête,
      « 8 h – 18 h » se lisait comme un huitième jour.*
      *Le détour coûtait une traduction : `signup_completion` dépliait les
      motifs, donc les connaissait à deux endroits — un motif ajouté au
      parcours et pas là-bas donnait une semaine **vide** dans l'offre
      d'emploi, sans erreur. La colonne reçoit maintenant la réponse telle
      quelle. Le dépliage reste comme repli pour les inscriptions d'avant le
      22/10 encore dans la file de synchronisation, et la tolérance est
      inscrite, datée et motivée dans `signup_answer_keys_test.dart`.*
      **Au passage, un défaut qui n'avait rien à voir et bloquait tout** :
      `FormField` du site ne lisait **que** `optionsSource`, jamais les
      options écrites dans le parcours. La déroulante « Rythme de la
      semaine » n'en avait aucune — elle était obligatoire et vide, donc
      **un établissement ne pouvait pas finir son inscription sur le site**.
      Le mobile les lisait depuis le début : les deux clients ne proposaient
      pas le même écran. Corrigé, et gardé des deux côtés — la donnée (tout
      champ qui attend une liste en déclare une) et le rendu.
      *Vérifié à l'écran : sept jours d'emblée, « 8 h – 18 h » écrit 08:00 et
      18:00 dans les deux champs, et l'écran suivant est « À quelle distance
      au maximum ? » — la seconde page a bien disparu.*
- [x] **« Je suis en direct lundi, mardi… »**, et le nombre de séances par
      semaine.
      *La phrase est à la première personne : c'est une ligne de fiche, pas
      une question. Les deux existent désormais — l'écran « Quels jours
      êtes-vous en direct ? » dans le parcours professeur, et la phrase en
      haut de sa fiche publique, juste sous sa disponibilité. C'est la raison
      pour laquelle une famille suit un professeur plutôt qu'un autre, et
      elle ne figurait nulle part : il fallait demander, ou revenir au
      hasard.*
      *La phrase est une fonction pure (`DirectRules.phrase`), éprouvée sur
      ses quinze cas : un jour sans virgule, deux avec « et », l'ordre de la
      semaine et non celui des clics, « 1 séance » au singulier, et un code
      inconnu ignoré plutôt qu'affiché. Écrite dans le widget, elle ne
      s'éprouverait qu'en rendant l'écran — et une virgule en trop ne lève
      pas d'erreur, elle se lit mal.*
      *L'écran est **facultatif**, ce qui rompt une garde délibérée : « aucun
      écran ne se passe sauf le dépôt ». La garde comparait un identifiant,
      pas une raison ; elle porte maintenant une liste motivée. Celle de
      `live_days` : son silence **dit quelque chose** — ce professeur ne
      tient aucun direct, et sa fiche se tait au lieu d'annoncer « 0 séance
      par semaine ». Aucun autre écran n'a cette propriété ; personne
      n'enseigne « aucune matière ».*
      ***Migration `0038_directs_du_professeur.sql` à appliquer*** : deux
      colonnes sur `teachers`, additives, plus une borne de 1 à 7 posée en
      base et pas seulement dans l'écran — la file de synchronisation écrit
      la même colonne sans le traverser.
      *Vérifié à l'écran, des deux côtés : le site et le mobile rendent les
      sept jours, la liste des séances et le bouton « Passer ».*
- [x] **Établissements : un intervalle de prix par heure**, au lieu d'un
      prix unique.
      *Trois prix pouvaient être visés ; c'est **le tarif du professeur** qui
      devient un intervalle — le seul prix unique qui existait. La
      rémunération d'un poste était déjà une fourchette.*
      *En Guinée le tarif se négocie — le site l'écrit lui-même sur la page
      des répétiteurs. Un nombre unique disait donc le contraire de ce que
      tout le monde fait : le professeur devait choisir entre afficher son
      plancher, et paraître bon marché à qui pouvait payer plus, ou son
      plafond, et n'être jamais contacté. Le maximum reste facultatif :
      laissé vide, l'offre annonce un prix unique.*
      *`hourly_rate` reste et devient le plancher ; `hourly_rate_max`
      s'ajoute. Pas de renommage — réécrire une table en place est la seule
      opération que ce dépôt s'interdit depuis la v20 du schéma mobile. La
      borne « jamais sous le plancher » est posée **trois fois** : dans la
      saisie, dans le Worker, et en base — la file de synchronisation écrit
      la même colonne sans traverser les deux premières. Et elle n'inverse
      jamais les bornes en silence : inverser ferait annoncer un tarif que le
      professeur n'a jamais écrit.*
      *La mise en forme est une règle unique par client, éprouvée des deux
      côtés contre `shared/tarifs/intervalles.json` — fixture **générée**,
      jamais tapée : le séparateur est une espace fine insécable (U+202F) et
      le tiret un demi-cadratin, deux caractères qu'on remplace par leurs
      sosies sans le voir.*
      ***Ce que seule l'image a montré*** : le tarif vivait dans le coin du
      titre, où la rangée lui donnait la largeur qu'il demandait. L'intervalle
      ne tient pas sur 360 points — « Mathématiques » se coupait en
      « Mathématiq / ues », et au maximum de la grille la carte entière se
      brisait, le nom du professeur compris. Toutes les épreuves passaient :
      un texte qui passe à la ligne ne lève pas d'exception. Le tarif a sa
      propre ligne désormais, et une épreuve compare la hauteur du titre
      avec et sans intervalle — un repère qui se calibre tout seul, donc qui
      survit à un changement de typographie.
      ***Migration `0039_tarif_en_intervalle.sql` à appliquer.***
- [x] **Les mots** : « Cours à domicile » → « Cours à domicile et vidéo » ;
      « Embauche » → « Recruter » ; « Ajouter un professeur » → « Recruter un
      professeur ».
      *Les deux premiers vivent sur la bascule d'accueil, écrite en dur dans
      les deux clients — exactement la forme que prend une dérive : renommer
      d'un côté laisse l'autre dire l'ancien mot, et rien ne le signale. Une
      épreuve compare désormais les deux sources.*
      ***Un endroit garde « Cours à domicile » tout court, et c'est
      délibéré*** : le service `HOME` que le professeur déclare, décrit par
      « Vous vous déplacez chez l'élève ». Un cours vidéo ne se déplace nulle
      part ; y coller « et vidéo » ferait cocher un déplacement à qui ne vend
      que des enregistrements, et la description en dessous le contredirait
      dans la même phrase. La raison est écrite dans l'épreuve.
- [x] **Vérification** : créer un compte élève en primaire, un en lycée, et
      un compte professeur — chacun de bout en bout.
      *Les trois vont au bout et arrivent sur leur accueil : primaire en 8
      écrans, lycée en 9, professeur en 13. Le lycée compte exactement un
      écran de plus que le primaire — la série — ce qui est le seul écart
      attendu entre les deux.*
      ***Ce que cette vérification ne prouve pas*** : elle tourne sur les
      données de démonstration, le bandeau le dit à l'écran. Elle montre que
      les parcours se terminent et que les écrans sont justes ; elle ne
      montre **pas** que le serveur accepte les nouveaux champs. Pour cela il
      faut les trois migrations posées et le Worker redéployé — voir ci-
      dessous.

### Ce qui est en ligne — bilan du 22/10

- [x] **Les quatre migrations sont posées** (0023, 0037, 0038, 0039), et
      vérifiées une par une plutôt que supposées :
      `usage_compte`, `ai_messages_du_jour` et `crediter_points` rendent
      désormais **401** à la clé publique là où les deux premières rendaient
      200 et un chiffre ; les quatre colonnes existent ; et les deux bornes
      mordent — 0, 8 et 40 séances refusées, un plafond sous le plancher
      refusé (23514), la ligne intacte après coup.
      *`crediter_points` a été sondée avec un montant de **zéro**, qui sort
      de la fonction avant tout crédit. La note du 18/10 disait qu'une sonde
      qui crédite n'est pas une sonde — celle-ci n'en est pas une.*
- [x] **Le Worker est déployé.** Il a d'abord **cassé l'annuaire** : il
      nommait `hourly_rate_max` dans sa liste de colonnes, et PostgREST
      refuse le SELECT entier pour une colonne inconnue. Déployé avant la
      migration, il rendait 500 sur l'onglet principal de quatre profils sur
      cinq. Les deux routes lisent `*` désormais : le Worker et les
      migrations se déploient séparément, donc aucun des deux ne doit
      dépendre de l'autre.
- [x] **Le site est déployé** — et il ne l'était pas : le bundle en ligne
      datait d'avant tout ce lot. Un morceau manquant rendait `index.html`
      avec un **200**, ce qui ressemble à un fichier servi.
- [x] **L'APK 1.18.0 est construit**, signé avec la clé de publication, et
      ses trois `--dart-define` sont vérifiés **dans le binaire** et non
      seulement sur la ligne de commande. *(Historique du 21/10. Il y a
      maintenant un **quatrième** define — `EDUQUALI_SITE` — et la version
      courante est **1.23.2+28** ; le script vérifie aussi que les quatre
      paquets gardés ont survécu à R8.)*

#### Ce qui reste à faire à la main

- [ ] **Installer l'APK **1.23.2+28** par-dessus l'ancien, sur un téléphone
      réglé en sombre.** La seule vérification que rien ici ne peut faire.

      *Corrigé le 26/10 — cette ligne annonçait **1.18.0**, et attribuait les
      fonds noirs à « une ligne de `app.dart` ». C'était faux : la cause est
      Android, qui applique un assombrissement forcé **sous** Flutter, et
      elle se corrige dans `android/.../values/styles.xml` — aucune ligne de
      Dart ne pouvait l'atteindre. Un diagnostic faux dans un suivi envoie
      chercher dans le mauvais fichier.*

      | À regarder | Ce qui doit se produire | Pourquoi ça ne peut pas se vérifier d'ici |
      |---|---|---|
      | « Où en est votre enfant ? » → « Écolier » | **six** années proposées | dépend de la version du seed **installée**, pas de celle du code |
      | un champ de saisie, téléphone en sombre | fond blanc, encre sombre | l'assombrissement forcé est une couche d'Android |
      | la porte « Connexion » de l'arrivée | le mot reste lisible sur la couverture floutée | mesuré à 8,64:1 en épreuve, mais le flou réel vient du décodage à 96 px |
      | ouvrir un direct, puis choisir un fichier | la salle s'ouvre, le sélecteur s'affiche | **R8 est actif** : une classe retirée par erreur ne casse qu'à l'exécution, sur le chemin qui l'atteint |
      | « Devoirs et notes », puis « Notes élèves » | les deux écrans s'ouvrent | neufs du 26/10, et ils dépendent de la migration 0047 — à faire **avant** |

      Les quatre premières lignes ont chacune une épreuve verte. La preuve
      reste sur l'appareil : `theme_clair_test` lit un XML, pas un écran.

## Lot 3 — La vie d'un cours

*De la création à la lecture. Le plus gros lot, et celui qui porte deux des
questions ouvertes.*

- [x] **La création demande le nom, les chapitres, les classes.**
      *`video_courses.levelIds` existait, `create()` les acceptait, et
      l'écran ne les a jamais demandées : **tout** cours partait sans classe.
      Le catalogue ne pouvait rien filtrer, et une famille de 6ème se voyait
      proposer un cours de Terminale.*
- [x] **Retirer « lien de l'exercice »** une fois le cours ajouté.
      *Fait le 24/10, et pour une raison qui n'était pas celle de la note :
      le lien était **le trou de la politique des ressources**. Un document
      déposé est servi par une adresse signée cinq minutes après
      vérification de l'achat ; un lien est rendu tel quel, parce qu'il n'y a
      rien à signer. Un professeur qui collait un lien Drive contournait donc
      toute la règle, et l'élève pouvait le partager à volonté.*
      *Ce qu'on perd est réel : une activité GeoGebra, une page de
      référence. Le jour où cela manquera, la réponse sera un élément
      « lien » qui passe par le serveur comme les autres. Les liens déjà
      posés continuent de s'ouvrir : un cours vendu ne perd pas une
      ressource parce qu'on a changé d'avis sur le formulaire.*
- [x] **Seuls les professeurs vérifiés lancent un cours vidéo.** Sans dossier
      complet, « Lancer un cours » ouvre le dépôt des pièces.
      *La règle vit à part (`DossierProfesseur`) : plusieurs chemins mènent à
      la publication, et une porte écrite à chaque porte s'ouvre
      différemment à la troisième. On exige l'identité **et** le diplôme
      **vérifiés** — pas « déposés » : déposer est gratuit et instantané,
      donc accepter « en attente » reviendrait à n'avoir aucune règle.*
      *Le bouton reste actif : désactivé, il laisserait chercher, et ce
      qu'un professeur doit faire est précisément ce qu'un bouton gris ne dit
      pas.*
- [x] **Direct public 15 min, puis rediffusion privée** réservée aux
      inscrits.
      *Fait le 24/10, et pas comme la ligne le dit.* Lue au pied de la
      lettre, elle fait entrer un compte gratuit **dans la salle** pendant un
      quart d'heure — avec les prénoms des élèves inscrits à l'écran et leur
      fil de questions. Refusé : ce sont les quinze premières minutes de
      l'**enregistrement** qui deviennent publiques, après la séance.
      Personne d'inconnu n'est jamais dans la salle, et ce qu'un visiteur voit
      est ce que le professeur a enseigné.
      *Un vrai découpage, comme la bande-annonce* : un lecteur qui
      s'arrêterait à quinze minutes se contourne en avançant la barre, et ce
      qu'on y gagnerait est la séance entière. Migration `0043` (à poser).
      *Le bouton vit sur la grille des directs*, pas sur une fiche de séance :
      c'est là qu'on décide, et la séance qu'on s'apprête à réserver n'a
      aucun enregistrement — elle n'a pas eu lieu. L'extrait vient de la
      dernière séance terminée du même cours, et **l'écran le dit**.
      *Rien ne se charge avant le doigt* : dix séances à l'écran et quinze
      minutes de vidéo chacune se paieraient au mégaoctet.
      *Le découpage se demande à la première lecture*, sans cron : Cloudflare
      ne rappelle pas, et une séance que personne ne regarde ne coûte aucun
      asset.
- [x] **L'en-tête annonce le cours** — titre, puis durée — et non le nom du
      fichier. Puis la description, puis les ressources.
      *La cause était à l'autre bout : choisir une vidéo posait
      `title: fichier.name`, donc l'écran d'un cours **payé** s'ouvrait sur
      « VID_20260912_143052.mp4 ». Les deux bouts sont repris — un rang
      lisible est proposé à la saisie, et le nom du fichier reste affiché
      sous le titre pour le professeur seul, parce que c'est la seule chose
      qui lui dit quelle vidéo il vient de poser.*
- [x] **Les ressources se consultent sans se télécharger.**
      *Tranché : décourager la copie facile — pas de bouton, une adresse qui
      expire, une visionneuse sans impression. On n'empêche pas la photo, et
      on ne prétend pas le faire.*

      *Fait le 24/10.* La ressource s'ouvrait depuis un **chemin local** : le
      fichier était déjà sur le téléphone, il y restait, et l'achat n'était
      pas vérifié à l'ouverture — un cours remboursé restait lisible. Elle
      passe par `GET /courses/items/:id/resource`, qui vérifie l'achat et
      signe pour **cinq minutes** : assez pour ouvrir un PDF de deux mégas sur
      une connexion guinéenne, trop peu pour qu'une adresse partagée dans un
      groupe serve à quelqu'un d'autre.

      *Sans visionneuse, et c'est le choix que vous avez fait* : aucune
      dépendance ajoutée. L'adresse part au presse-papiers avec sa durée
      annoncée, et le navigateur la remet au lecteur du téléphone — la
      convention de ce dépôt, qui n'a pas `url_launcher`.

      *À revoir si cela gêne* : une ouverture en un geste demande
      `url_launcher`, qui ne pèse presque rien. Dites-le et c'est une
      ligne.
- [x] **Les messages quittent l'écran du cours** pour l'onglet Messages, dans
      la conversation avec ce professeur ou cet élève.
      *Fait le 24/10.* Tranché avec vous : les **Questions** et le **fil à
      deux** ne sont pas la même chose. Les Questions restent sous la vidéo
      — publiques, rattachées au chapitre, utiles au prochain élève qui bute
      au même endroit, et la même question posée trente fois en privé
      recevrait trente réponses. Le lecteur ne garde donc qu'une **porte** :
      « Écrire au professeur », qui ouvre le fil dans l'onglet Messages.*
      *`openForTeacher` est idempotente et cherche le fil **sans demande**
      derrière : une famille peut avoir un fil de cours à domicile avec le
      même professeur, et une question sur une vidéo au milieu d'une
      négociation de tarif n'a pas de sens.*
- [x] **Le contrat accepté ou refusé** pour rendre une vidéo publique.
      *La retenue s'affichait déjà sous le prix, dans un encadré. Lire et
      accepter ne sont pas le même geste : un encadré se traverse du regard,
      et c'est ce qu'on fait d'un encadré qui parle d'argent juste au-dessus
      du bouton qu'on veut atteindre. Un professeur qui découvre la retenue
      au premier virement a raison de se sentir trompé — rien ne lui aura
      demandé son accord.*
      *Refuser dit « Plus tard » et non « Annuler » : tout est saisi, les
      chapitres sont là, et la feuille se ferme sans rien perdre.*
      ***Attention — le lot 6 remplace ce modèle*** par un paiement à la
      vue. Voir « Ce que le lot 6 remplace ».*
- [x] **La bande-annonce automatique** depuis la première vidéo — côté
      serveur. *Les **15 premières secondes**, et un **vrai découpage** :
      Cloudflare rend un asset qui ne contient matériellement que
      l'extrait.*
      *Un lecteur qui s'arrêterait à quinze secondes se contourne en
      avançant la barre — et ce qu'on y gagnerait n'est pas une capture
      d'écran, c'est **le cours entier, gratuitement**. C'est ce qui sépare
      cette décision de celle des ressources, où décourager suffit.*
      *La route de lecture est **publique**, parce que c'est tout l'intérêt :
      `course_items` est fermée aux non-acheteurs, donc une famille ne peut
      rien lire du cours — pas même de quoi décider de l'acheter. Publique
      ne veut pas dire ouverte : l'adresse est signée dix minutes.*
      *L'état se constate à la lecture : Cloudflare ne nous rappelle pas, et
      sans cela un extrait préparé resterait « en cours » pour toujours — la
      fiche ne montrerait jamais rien, sans qu'une erreur soit écrite nulle
      part.*
      ***L'écran est fait le 24/10*** : le téléphone n'avait pas de fiche du
      tout — `/cours/<id>` ouvrait le lecteur, qui annonce « ce cours n'a pas
      encore de chapitre » à qui n'a pas acheté. La fiche montre la table des
      matières, le prix dans le bouton, et l'extrait. *Il ne démarre pas
      seul* : les données se paient au mégaoctet, et quinze secondes lancées
      à chaque ouverture coûtent de l'argent à quelqu'un qui n'a rien acheté.
      *Le site, lui, avait sa fiche depuis le début.*
      *Reste la migration `0041`.*
- [ ] **Vérification** : déposer une vidéo d'exemple, lancer un direct de
      bout en bout, relire l'enregistrement.

## Lot 4 — L'école, ses professeurs, ses élèves

*Une seule chaîne : l'école inscrit un professeur, qui inscrit ses élèves, et
le groupe de discussion naît de là.*

- [x] **Une école ajoute un de ses professeurs** — un bouton, une page. Le
      professeur reçoit ses identifiants **par courriel**.
      *« Recruter un professeur » menait à la **recherche**. Chercher sert à
      trouver quelqu'un qu'on ne connaît pas ; une école qui recrute a déjà
      son professeur en face d'elle, et c'est le cas courant en Guinée.*
      *Le serveur crée des comptes pour la première fois — ailleurs c'est le
      client, avec le consentement de la personne. L'écran montre le mot de
      passe **toujours**, même quand le courriel est parti : beaucoup de
      professeurs guinéens n'ont pas d'adresse, et un écran qui dirait
      « identifiants envoyés » laisserait un directeur devant quelqu'un qui
      ne recevra rien — sans rattrapage, puisque le mot de passe n'existe
      qu'une fois.*
- [x] **Une école ajoute des élèves à un professeur**, par numéro et par nom.
- [x] **Un professeur ajoute aussi ses propres élèves.**
      *Le même écran pour les deux : c'est la même liste, et la différence
      n'est pas dans ce qu'on voit — elle est dans `added_by`, que le
      serveur garde.*
- [x] **Il les invite** par SMS (gabarit, non branché) ou par courriel.
      *Le gabarit tient dans 160 caractères — au-delà, l'opérateur facture
      deux messages et les coupe parfois au mauvais endroit — et il nomme le
      **professeur**, parce qu'un élève guinéen ne connaît pas « EduQuali »
      mais le reconnaît, lui. L'écran dit qu'aucun SMS ne part : c'est écrit
      plutôt que caché derrière un bouton qui ne ferait rien.*
- [x] **Le groupe de discussion se crée tout seul** entre le professeur et
      ses élèves.
      *Il s'ouvre dès l'inscription du professeur, avant le premier élève —
      sinon c'est le premier ajout qui déciderait s'il naît. Rejouable sans
      risque : la contrainte d'unicité fait que le second appel ne fait
      rien.*
- [ ] **Vérification** : une école crée un professeur, qui ajoute deux
      élèves ; le groupe existe, et les trois peuvent s'y écrire.
      *Elle attend la migration `0040` et les deux secrets Resend.*

#### Ce que le lot 4 attend

- [x] **Migration `0040_ecole_professeurs_eleves.sql`** — appliquée. Vérifié
      le 26/10 en interrogeant la base : `teacher_students` et
      `institution_teachers` existent toutes les deux. *(La case était restée
      ouverte alors que le travail était fait — un suivi qui se trompe dans ce
      sens-là fait refaire, l'autre fait livrer du vide.)*
- [ ] **`RESEND_API_KEY` et `MAIL_FROM`** sur le Worker. `MAIL_FROM` doit
      porter un domaine **vérifié** chez Resend : `onboarding@resend.dev`
      n'écrit qu'au titulaire du compte, donc il marche en test et se tait en
      production — le pire des deux.
- [x] **Les écrans côté site.** Faits et déployés : « Recruter un
      professeur » depuis la fiche de l'établissement, et la classe avec ses
      élèves. Mêmes mots, même ordre, même règle d'affichage que sur le
      téléphone — un directeur qui passe de l'un à l'autre ne doit pas avoir
      à réapprendre.*

## Lot 5 — Parcourir, et surveiller

*Les écrans qui regardent l'ensemble.*

- [x] **Le catalogue** : deux listes déroulantes (classe, matière), dix
      résultats par page, une pagination en bas.
      *Le filtre par **classe** n'existait pas : une famille de 6ème lisait
      les cours de Terminale pour trouver les siens. Les puces de matière
      tenaient tant qu'il y en avait cinq ; avec vingt-quatre matières et
      vingt-deux classes, une rangée qui défile cache la moitié de ses
      choix — et on ne cherche pas ce qu'on ne voit pas.*
      *La pagination est une règle à part, parce qu'elle est faite de bords
      et qu'aucun ne lève : une page au-delà de la dernière, une liste
      exactement divisible, et surtout **un filtre posé en page 4** qui
      laisse l'écran sur une page qui n'existe plus. Elle annonce
      « 11–20 sur 34 » et non « page 2 sur 4 » : le premier dit si l'on a
      déjà vu ce cours, le second non.*
- [x] **L'accueil du professeur** : retirer le bandeau de statistiques du
      haut, y mettre les chiffres des cours, descendre « Offres pour vous »
      en bas de page.
      *Le bandeau annonçait « Cours donnés », « Élèves actifs », « Vues du
      profil » et « GNF reçus » — **trois chiffres d'audience sur quatre**.
      Ce n'est pas ce qu'on ouvre son application pour savoir : c'est ce
      qu'on consulte une fois par mois, et une vanité les autres jours. Il
      porte maintenant ce qu'il a publié, ce qui s'est vendu, et ce qui lui
      revient — trois chiffres qui appellent une suite.*
      *Les offres d'emploi ouvraient la page, juste sous son nom. Un
      professeur qui ouvre le matin vient voir sa classe du jour, pas
      chercher un autre employeur : les mettre en tête disait, à chaque
      ouverture, que ce qui compte est ailleurs. Elles restent, après ce
      qu'il est venu faire.*
- [x] **Un compte super-administrateur** : les totaux par catégorie —
      élèves, professeurs, établissements — et les liens vers les groupes et
      les vidéos.
      *Tranché : **nombres ET listes**. Un signalement ne se traite pas avec
      un total — il faut pouvoir retrouver la personne dont on parle.*
      *Ce choix ouvre des données personnelles d'enfants à un écran de plus.
      Il est donc tenu par **trois** choses et pas par une : le rôle `ADMIN`
      vérifié à chaque appel sous la clé de service — il est hors de portée
      d'un client, il ne se pose qu'en SQL ; la **journalisation** de chaque
      liste ouverte, qui, quand, laquelle ; et dix par page, parce qu'une
      liste qui s'affiche d'un coup s'exporte d'un coup.*
      *Les totaux ne sont **pas** journalisés : compter n'est pas consulter,
      l'écran se rafraîchit, et une trace qui se remplit à chaque coup d'œil
      noie celles qui comptent. L'écran le dit à qui ouvre une liste —
      savoir qu'on laisse une trace change ce qu'on ouvre.*
      *Vérifié en ligne : les deux routes rendent **403** sans jeton.*
- [x] **Vérification** : filtrer le catalogue sur une classe et une matière,
      et voir la pagination tenir au-delà de dix cours.
      *Faite sur la règle plutôt que sur l'écran : trente-quatre cours en
      base, un compte et un catalogue trié seraient beaucoup de montage pour
      éprouver deux soustractions. Ce qui casse vraiment est dans la règle,
      et les vingt épreuves le tiennent — dont le filtre posé en page 4.*

---

## Lot 7 — L'expérience mobile *(plan accepté le 23/10)*

*Inspiré de Netflix pour l'arrivée, de YouTube pour le défilement. Les
maquettes sont de vous ; les écarts que j'ai proposés sont acceptés.*

### Les trois décisions prises avec le plan

1. **La porte se ferme, comme Netflix.** Un compte est demandé à l'arrivée.
   Le **gratuit existe et fonctionne**, simplement limité — c'est lui qui
   remplace la flânerie d'aujourd'hui.
   ***Ce que cela change ailleurs*** : le produit promet aujourd'hui, en
   toutes lettres dans le code et sur l'accueil, que « le compte n'est
   réclamé qu'au moment de contacter quelqu'un ». Cette phrase devient
   fausse et doit partir — une promesse qu'on ne tient plus coûte plus cher
   qu'une promesse qu'on n'a jamais faite.
2. **Une vue vaut au moins 30 secondes de lecture, une par personne et par
   jour.** En dessous, un fil qui défile fabrique des vues qu'on paierait
   sans que personne ait regardé. C'est la définition qui manquait au lot 6
   (« 1 000 vues = 10 000 GNF »).
3. **Les « Shorts » réutilisent les bandes-annonces.** Elles existent déjà,
   durent quinze secondes et sont servies aux non-acheteurs : il n'y a donc
   ni nouveau type de contenu ni découpage de plus à payer.

### Dans l'ordre où je les prends

- [x] **1. L'en-tête de l'accueil.** Retirer « Espace professeur » — il mène
      à la connexion, qui va monter à côté. Monter **Connexion** et
      **Inscription** en haut à droite, plus petits : **44 px au minimum**,
      jamais moins, parce qu'en dessous on rate la cible une fois sur cinq —
      et ici on raterait la connexion. « Inscription » en plein et
      « Connexion » en contour, l'inverse d'aujourd'hui : c'est l'inscription
      qu'on pousse à un visiteur.
- [x] **2. L'inscription à un champ.** « Prêt à regarder ? », le numéro,
      « Continuer », et « Besoin d'aide ? » dessous. Aujourd'hui : prénom,
      nom, numéro et mot de passe sur un écran. Le reste se demande après,
      quand le compte existe.
- [x] **3. Le bandeau constant, et la carte qui dépasse.** Un en-tête qui ne
      bouge pas d'un écran à l'autre — aujourd'hui chacun a le sien. Les
      rangées laissent voir **15 % de la carte suivante** : on ne fait pas
      défiler une rangée dont on ne voit pas qu'elle continue. Matière en
      puces, classe en déroulante — vingt-deux classes en rangée en
      cacheraient la moitié.

      *Fait le 23/10.* Le défaut mesuré : la cloche était sur quatre des
      onglets des trois rôles — les trois accueils — et sur les deux profils
      le même coin portait la sortie, donc le geste appris déconnectait.
      L'en-tête la pose lui-même, en dernier donc toujours au même pixel.
      Quatre onglets étaient restés sur une barre blanche, et 835 lignes de
      tableaux de bord que le routeur n'ouvre jamais portaient les anciennes
      barres — retirées. La carte dépasse désormais d'une *part* de l'écran et
      non de 230 points fixes.

      *Reste* : les puces de matière et la déroulante de classe sont faites
      depuis le lot 5 ; rien d'autre.
- [x] **4. La colonne latérale du lecteur, et les compteurs.** J'aime,
      Questions, Partager avec leurs nombres, et le son. **Le fil démarre
      muet** : une vidéo qui se lance avec le son dans un taxi, c'est
      l'application qu'on referme.
      *En base* : `view_count`, `like_count`, `share_count`,
      `comment_count` sur `video_courses`, plus `course_views` et
      `course_likes` — l'unicité d'un j'aime se tient par un index, pas par
      une convention.
      *Dans le classement* : la popularité en **second rang seulement**,
      après la pertinence, et une **fenêtre de sept jours** où un cours neuf
      entre en première page sans compteurs. Sans elle, votre propre réserve
      du lot 6 devient vraie mécaniquement : le premier est vu parce qu'il
      est premier.

      *Fait le 23/10.* Migration **0042** (à poser) : les quatre compteurs,
      `course_views` dont la clé primaire `(cours, personne, jour)` **est**
      la règle d'unicité, `course_likes`, et `check (seconds >= 30)` — la
      définition d'une vue vit dans le schéma, pas dans un `if`. Trois
      déclencheurs tiennent les compteurs depuis leur source : un cours
      supprimé ou un compte fermé part en cascade sans qu'aucun appel ne
      passe, et un compteur trop grand se lit comme un succès.

      Côté téléphone, `VueComptee` cumule le temps **réellement** passé : un
      saut en avant n'ajoute qu'un battement, sinon une vue se fabriquait en
      tirant la barre. Un seul appel par lecture — sept cents requêtes pour
      une heure de cours se paieraient au mégaoctet.

      Le classement vit dans `shared/classement/regles.json` et ses deux
      jumelles (`lib/classement.ts`, `classement.dart`), chacune vérifiée
      contre le fichier **et** contre l'autre client.

      *À noter* : ce que cela n'empêche pas. Le serveur ne peut pas vérifier
      que trente secondes ont été **regardées** — il n'a que ce que le client
      envoie. Ce qu'il tient : fabriquer mille vues demande mille comptes, un
      par jour chacun, chacun avec son numéro vérifié. C'est la borne réelle
      sur laquelle l'argent du lot 6 repose.

      *Reste* : le partage copie le lien au presse-papiers plutôt qu'ouvrir
      la feuille système — `share_plus` ajouterait une dépendance de
      plateforme, et le presse-papiers est déjà le geste de cette
      application pour un lien. À revoir si le partage devient un chemin
      d'acquisition mesuré.
- [x] **5. L'arrivée façon Netflix.** Un fond de couvertures floutées — 3 à
      6, servies en très basse définition, parce que le flou cache la
      compression et qu'une grille de quinze vignettes coûte 1,2 Mo à chaque
      ouverture, sur des données qui se paient au mégaoctet. La feuille monte
      à mi-hauteur et laisse voir le catalogue derrière : on sait ce qu'on
      rate.
      *Sans le gif de chargement* : Netflix peut faire attendre, on sait ce
      qu'on vient y chercher. Ici, une animation avant le contenu se lit
      comme une application qui rame — c'est un faux temps d'attente ajouté
      à un vrai.

      *Fait le 23/10.* La recherche publique quitte l'arrivée, et
      `DiscoverScreen` part avec elle plutôt que de rester sans entrée : une
      route publique qu'aucun écran n'ouvre est un lien profond que personne
      ne surveille. La phrase « le compte n'est réclamé qu'au moment de
      contacter quelqu'un » disparaît des deux côtés où elle était écrite.

      Le site, lui, **reste ouvert**, et pour sa propre raison : c'est par lui
      qu'on trouve le produit, et une page que personne ne peut lire n'est
      indexée par personne. L'application n'est installée que par quelqu'un
      qui a déjà décidé ; la question n'y est pas la même.

      La mosaïque décode à 96 points de large puis floute à 24 de sigma —
      indiscernable du plein format une fois flouté, et les images sont
      déjà dans l'APK : **ce fond ne coûte pas un octet de données**. Le
      voile est un aplat transparent mesuré (80 %, soit 5,4:1 pour du blanc
      sur une couverture blanche) et non un dégradé, qui tiendrait le
      contraste en bas et le perdrait en haut, là où le logo se pose.

      La promesse du compte gratuit est **composée à partir des quotas**, pas
      écrite : une phrase tapée à la main annoncerait un cours par mois en en
      accordant zéro.

      *Deux défauts trouvés en mesurant le rendu*, et le second est le plus
      instructif. Le logo posé dans un `FittedBox` était peint sur 15 points
      de haut à 320 — sous le plancher de 18 de la charte — et l'assertion
      qu'`AppLogo` porte déjà sur ce plancher était **désarmée par
      l'enveloppe**, parce qu'elle juge la largeur demandée. L'épreuve ne le
      voyait pas non plus : `getSize` rend la taille de mise en page, qui
      restait 96 × 22. Il a fallu `getRect`.

      *Et une correction de portée générale* : `test/flutter_test_config.dart`
      charge désormais les vraies polices. Sans lui, `flutter test` dessine
      chaque caractère comme un carré d'un cadratin — « Connexion » y mesure
      128 points au lieu de 68. **Toutes** les mesures de texte du dépôt
      étaient fausses de près du double, dans les deux sens : une disposition
      correcte pouvait échouer, et une marge mesurée ne prouvait rien.
- [x] **6. Le fil de bandes-annonces.** Vignette **verticale** pour les
      courts, **horizontale** pour les longs : la forme suffit, aucune
      étiquette.

      *Fait le 23/10.* Les extraits existants servent de « shorts », comme
      décidé : ni nouveau format, ni découpage de plus à payer. Une rangée
      de vignettes debout sur les deux accueils de famille, et un fil
      vertical plein écran qui **démarre muet** avec la colonne latérale du
      lot 4.

      *Le fil ne compte aucune vue*, et c'est une décision : un extrait dure
      quinze secondes mais tourne en boucle, donc un téléphone posé sur une
      table en fabriquerait une toutes les trente secondes — payées 10 GNF
      l'unité au lot 6. Les j'aime et les partages, eux, comptent : ce sont
      des gestes.

      *Une lecture groupée a dû être ajoutée* : `video_courses` n'est pas
      dans le `WRITABLE` du serveur, donc sa copie locale ne vient **jamais**
      de lui. Les compteurs posés dans la base du téléphone au lot 4
      restaient à zéro, et le classement du catalogue — qui les lit —
      était aveugle sans que rien ne le dise. `GET /courses/counters?ids=…`
      rend les quatre nombres et l'état de l'extrait pour toute une rangée.

      *Trois liens morts trouvés en chemin*, par une garde écrite pour le
      premier :

      - `/catalogue/<id>` sur les deux accueils de famille — toucher un
        cours ne faisait **rien** ;
      - `/live/<id>` sur « Rejoindre » d'un cours en direct, alors que la
        route est `/direct/<id>/salle` — le bouton qu'une famille presse
        quand la classe commence ;
      - `/etablissements/<id>` sur l'accueil d'un professeur, une fiche qui
        vivait imbriquée sous `/parent` et lui était donc fermée.

      Aucun ne levait : `go_router` ne trouve pas la route, la redirection
      renvoie chez soi, l'écran se réaffiche. `chemins_declares_test.dart`
      compare désormais tout chemin poussé aux motifs du routeur, et interdit
      les chemins relatifs — qu'il ne sait pas composer, et sur lesquels il
      criait au faux lien.
- [x] **Une seule place publicitaire sur l'accueil**, et non deux comme sur
      les maquettes. Ce produit vend des cours à des familles qui comptent
      leurs francs ; deux bandeaux dans un écran disent qu'on vend de
      l'attention. Et une place rare vaut plus cher qu'une place commune —
      y compris pour vous, qui la facturez 500 000 GNF au lot 6.

      *Vérifié le 23/10, et rien à changer* : le code n'en avait déjà qu'une
      par accueil, et `PromotionSlot` n'affiche que la première promotion
      servie. Les deux places étaient sur la maquette, pas dans le produit.
      Trois épreuves le gardent, parce que la maquette reste dans le dossier
      et sera relue.

---

## Lot 6 — Le modèle économique *(reçu le 23/10, rien n'est fait)*

*Noté tel que demandé, sans rien exécuter. Trois de ces lignes **remplacent**
des décisions déjà en place et déjà codées : elles sont signalées plus bas,
parce qu'un changement de prix qu'on applique à moitié est pire que pas de
changement.*

### Le catalogue

- [x] **Les vidéos se rangent : les publiques d'abord, les privées ensuite.**
      Fait le 26/10. C'est le **seul** point de ce lot qui n'entrait en
      conflit avec aucune décision déjà codée, donc le seul qui pouvait
      être fait sans votre arbitrage.

      **En base** (migration 0048) : `video_courses.visibility`, `PUBLIC` par
      défaut. Et ce défaut est l'inverse de celui de `promotions` (0046), pour
      une raison dure : les cours déjà en base ont été publiés pour être
      vendus. Les basculer en privé les aurait retirés du catalogue **en
      silence**, et un professeur aurait découvert que son cours ne se vend
      plus sans savoir depuis quand. *Le défaut d'une colonne ajoutée ne
      décide pas d'une politique : il décide de ce qui arrive aux lignes qui
      existent déjà.*

      **Le verrou se calcule côté serveur.** Un téléphone qui décide seul
      s'il a le droit d'ouvrir une vidéo n'est pas une autorisation, c'est
      une suggestion. Trois portes : l'avoir acheté, en être l'auteur, être
      élève de son professeur. **Un achat survit au passage en privé** —
      l'inverse serait reprendre ce qui a été payé.

      **Le curseur a dû changer.** L'ordre porte maintenant sur deux colonnes,
      et le curseur n'en portait qu'une : un cours privé de la page 1 se
      serait affiché avant un cours public de la page 2. L'ordre juste dans
      chaque page, faux dans la liste — et **invisible** avec trois cours en
      base. `_lib/vitrine-ordre.ts` et son épreuve existent pour ça.

      **Le flou léger n'a pas été posé, et c'est délibéré.** Le flou
      s'applique à une **couverture** — une image dont on devine le sujet. La
      liste du catalogue est une rangée de texte : flouter du texte le rend
      illisible, et la charte vise 7:1 en plein soleil. On cacherait une
      information en prétendant la montrer. Un cadenas dit la même chose et se
      lit au soleil. Le flou reviendra le jour où cette liste portera des
      images.

### La publicité

- [ ] **De la publicité partout** — une place ouverte à tout annonceur.
      *⚠ **Quatrième conflit**, repéré le 26/10 : le lot 7 a tranché
      l'inverse, et c'est vous qui l'avez tranché — « une seule place
      publicitaire sur l'accueil, et non deux », avec cet argument : « une
      place rare vaut plus cher qu'une place commune, y compris pour vous,
      qui la facturez 500 000 GNF ». Trois épreuves le gardent. « Partout »
      et « une seule place » ne peuvent pas tenir ensemble.*

### Les comptes élève

- [ ] **Gratuit** : toutes les bandes-annonces des cours publics, et
      l'assistant jusqu'à **3 messages par jour**.
- [ ] **200 000 GNF** : assistant Pro, jusqu'à **5 cours**.
- [ ] **450 000 GNF** : sans limite.

### Les cours en direct

- [ ] **Payés par un nouvel abonnement** — ou, pour un professeur rattaché à
      une école, **par une licence que l'école contracte**.

### Les écoles

> ⚠ **CINQUIÈME CONFLIT, et il est tranché.** *(relevé le 30/10)*
>
> Le forfait de 500 000 GNF ci-dessous est **périmé**. Le 30/10 vous avez
> écrit : *« fix definitively the pricing : it's 15.000 GNF per students for
> the schools, they pay by numbers »*, puis ajouté le paiement **au mois ou à
> l'année avec 5 % de remise annuelle**, et la **facturation au prorata** du
> dépassement.
>
> C'est ce qui est en base et en code : `TARIF_ECOLE_PAR_ELEVE`,
> `ECOLE_PERIODES`, `shared/formules/formules.json`, et les migrations `0059`
> et `0060`. Une épreuve interdit de recopier le prix ailleurs.
>
> **Un forfait et un prix par élève ne peuvent pas tenir ensemble.** Les
> lignes qui suivent sont gardées pour ce qu'elles disent des *fonctions*
> incluses — directs privés, enregistrement, publicité — pas pour leur
> montant. Aucune ne doit être lue comme un prix.

- [ ] **~~500 000 GNF~~ *(montant périmé — voir l'encadré)*** : ajouter
      professeurs et élèves, créer des groupes — ou les laisser se créer —
      avec discussion et échange de fichiers, partager des événements, tenir
      des **directs privés** et leur **enregistrement** pour ses élèves.
- [ ] **~~990 000 GNF~~ *(périmé)*** : les mêmes, plus **une publicité
      diffusée 5 jours**.
- [ ] **500 000 GNF** pour une publicité supplémentaire. *(Celui-ci n'est pas
      périmé : il porte sur une publicité, pas sur l'abonnement d'une école —
      et c'est le montant que vous citiez vous-même en arbitrant la place
      unique de l'accueil.)*

### La rémunération des cours publics

- [ ] **Payés au professeur à la vue** : **1 000 vues = 10 000 GNF**.
      *Note reçue avec la demande : favoriser son propre catalogue, gains
      agressifs au début puis ralentir ou diversifier. Et la réserve, posée
      par vous-même : **seuls les dix premiers gagneront vraiment** dès que
      les acteurs se multiplieront.*

---

## Quatre pannes de production trouvées le 26/10 — **à lire**

*Trouvées en élargissant `check:jointures`, pas en cherchant. Chacune rendait
500 sur une route qui a l'air correcte, et aucune n'avait été signalée.*

| Ce qui est cassé | Depuis | Pourquoi personne ne l'a vu |
|---|---|---|
| **La vitrine des cours du site** | la migration 0046 | le site parle à Supabase **directement**, et la sonde ne lisait que le Worker |
| **L'annuaire des professeurs du site** | la migration 0046 | la même raison |
| **`GET /tutoring/offers`** | la migration 0046 | son `select` finissait par une virgule, ce qui le faisait **ignorer en silence** |
| **`GET /operations/redemptions`** | toujours | `redemptions.user_id` référence `auth.users`, pas `profiles` : la jointure était **impossible par construction** |
| **`GET /shop/items`** | la migration 0024 | elle n'est **pas appliquée** : `shop_items.kind` n'existe pas sur le serveur |

Les quatre premières sont corrigées dans le dépôt. La cinquième est une
migration à poser, et elle est de votre côté.

### L'état réel des migrations, mesuré le 27/10

Il n'existait **aucun** contrôle répondant à « quelles migrations sont
posées ? ». `check:schema` compare le téléphone au serveur, `check:supabase`
lit une liste écrite à la main, et les deux sondes de jointures ne vérifient
que ce que le code **emploie**. `npm run check:migrations` le dit maintenant,
sur les 48 fichiers.

| Migration | État | Conséquence vivante |
|---|---|---|
| **0024_raffle** | à moitié | **`GET /shop/items` rend 500.** `shop_items.kind` et `draws_at` n'existent pas, `redemptions.kind` non plus. Toute la boutique à points est morte |
| **0025_gifts** | à moitié | aucune : `offrir_points` n'est appelée par aucune route. Le don de points n'est simplement pas branché |
| **0006_sync_parity** | 25 témoins sur 26 | aucune : `credit_ledger` manque, et **ni le Worker ni le site ne la lisent**. C'est une table de parité de synchronisation jamais créée |
| **0047_devoirs_et_notes** | absente | les notes et les exercices ne répondent pas — à poser |
| **0048_cours_publics_et_prives** | absente | le catalogue rend 500 — à poser |

*Les 43 autres sont posées, ou n'ont pas de témoin observable — huit ne posent
que des politiques, des index ou des droits, et le script le **dit** plutôt que
de les supposer bonnes.*

**Un mot sur « à moitié »**, qui est le pire des trois états : une migration
absente se voit, la fonctionnalité n'existe pas. Une migration à moitié posée
laisse le produit marcher *presque*, et personne n'y repense.

### Une sonde qui crie au loup est pire qu'aucune sonde

La première version de `check:migrations` rendait **six faux positifs** :
`profiles_guard`, `compter_vue`, `accorder_points_*`… Toutes posées, toutes
correctes.

Elles sont invisibles au catalogue de PostgREST **par construction** : une
fonction de déclencheur (`returns trigger`) n'est jamais exposée, et une
fonction révoquée des trois rôles — ce que ce dépôt fait systématiquement à
ses `security definer` — en disparaît aussi.

Les deux familles sont donc exclues des témoins. Il valait la peine de le
corriger avant de vous montrer la liste : six cris de loup et on apprend à
ignorer la sortie — c'est exactement ce qui est arrivé à `check:jointures`
avec ses quarante-quatre requêtes « ignorées ».

### Et les appels de fonction, qui n'étaient pas vérifiés non plus

`npm run check:fonctions`, neuf : les **21** `.rpc()` du Worker existent-ils,
avec les arguments qu'on leur passe ? Une migration qui renomme un paramètre
casse l'appel le jour où elle est posée, sans qu'une ligne du Worker ne change
— le scénario de la 0046, sur l'autre moitié des appels.

Les 21 passent. **Rien n'est exécuté** : `redeem_shop_item` prélève des points
et `enregistrer_clic` incrémente un compteur — une sonde qui fabrique des
clics sur un produit qui paie 10 000 GNF pour mille vues serait pire que pas
de sonde. On lit le catalogue que PostgREST publie de lui-même.

Prouvé en renommant un argument et en effaçant une fonction : les deux formes
sont attrapées, avec leur ligne.

### Ce que ça dit de la sonde des jointures, et ce qui a changé

`check:jointures` lisait **206 requêtes et en ignorait 44**. Elle en lit
maintenant **294 et n'en ignore aucune**, sur les deux sources.

Les raisons des mises à l'écart étaient dérisoires, et aucune n'avait de
rapport avec ce que la requête demandait à la base : une virgule finale posée
par le formateur, un gabarit multiligne, un champ de classe lu par `this.`.

Le pire : **`GET /courses` était ignorée depuis le début** — la route dont la
panne du 25/10 a fait écrire cette sonde. Elle a trouvé les six requêtes
voisines et jamais celle-là. Si je n'avais corrigé que `/courses` ce jour-là,
elle aurait été verte avec la production cassée.

**Zéro ignorée est devenu une règle** : la sonde refuse de rendre un feu vert
tant qu'il en reste une. Soit l'extracteur apprend la forme, soit la requête
s'écrit avec des littéraux. Ce qui est interdit, c'est de ne pas savoir.

---

## Ce que le lot 6 remplace — à trancher avant d'écrire une ligne

Ces trois points ne s'ajoutent pas : ils **écrasent** du code déjà écrit,
déployé et éprouvé. Les appliquer à moitié laisserait deux prix pour une même
chose, ce qui est exactement la panne que `shared/formules/formules.json` a
été créé pour empêcher.

1. **Les prix des formules changent de tout au tout.**
   Aujourd'hui, et en ligne : `FREE` 0, `PRO` **50 000**, `MASTER`
   **200 000** GNF. Le lot 6 demande **200 000** et **450 000** pour l'élève.
   *Questions ouvertes :* est-ce que `PRO` à 50 000 disparaît, ou devient
   autre chose ? Et ces prix valent-ils pour le **professeur** aussi, dont
   les formules portent les mêmes codes ?

2. **La rémunération des cours bascule d'un modèle à l'autre.**
   Il y a deux jours, la question « 30 % de commission ou 100 000 GNF » a été
   tranchée pour la **commission**, et les 30 % sont posés dans les trois
   clients, gardés par une épreuve, et **déjà appliqués aux achats faits**.
   Le paiement **à la vue** est un troisième modèle, incompatible avec les
   deux : il ne se prélève sur rien, il se **verse**.
   *Questions ouvertes :* la vente de cours disparaît-elle au profit de la
   vue ? Si les deux coexistent, qu'est-ce qui décide ? Et que deviennent les
   achats déjà faits, dont la commission est figée ?

3. **Les directs changent de porte.**
   Ils sont aujourd'hui ouverts par la formule du compte (quotas dans
   `formules.json`). Le lot 6 les met derrière un abonnement dédié ou une
   licence d'école — une notion qui n'existe nulle part dans le schéma.

*Une quatrième chose était à préciser, et elle l'a été le 23/10 : **une vue
vaut au moins 30 secondes de lecture, une par personne et par jour**. Reste
à dire de **quoi** on compte les vues — la bande-annonce, ou le cours.*

---

## Les questions, tranchées le 22/10

1. **La bande-annonce** : les **15 premières secondes** de la première vidéo.
   Le professeur sait donc exactement ce qui sera vu, et peut le soigner —
   ce qu'un extrait pris au milieu ne permet pas.
2. **Rendre une vidéo publique** : **30 % de commission**, et non le paiement
   unique de 100 000 GNF. Un professeur guinéen ne peut pas avancer deux mois
   d'abonnement avant sa première vente ; un cours qui ne se vend pas ne
   coûte donc rien à personne. *(Fait : le taux était à 20 % et vivait à
   quatre endroits qui ne se parlaient pas.)*
3. **« Consultable mais pas téléchargeable »** : décourager la copie facile —
   pas de bouton, une adresse qui expire, une visionneuse sans impression.
   On n'empêche pas la photo d'un document affiché, et on ne prétend pas le
   faire.
4. **Le super-administrateur** : *(toujours ouverte)* des nombres, ou des
   listes ? La seconde lecture ouvre des données personnelles d'enfants à un
   écran de plus.
5. *(à préciser)* Un message du 18/10 disait « rename », sans dire quoi.

## Les questions qui bloquaient

Ni la bande-annonce ni l'écran de consentement ne peuvent s'écrire sans
réponse.

1. **La bande-annonce : couper où ?** « Coupe 15 secondes en début au lieu et
   à la fin » se lit de deux façons — les quinze premières secondes, ou les
   quinze dernières — et « au lieu » laisse penser qu'une troisième idée
   s'est perdue en route.

2. **Rendre une vidéo publique coûte quoi ?** Deux prix pour le même geste :
   « 30 % de commission » dans le contrat, « paiement unique de 100 000 GNF »
   plus loin. Une commission se prélève sur chaque vente, un paiement unique
   se règle une fois. L'écran ne peut pas annoncer les deux.

3. **Le super-administrateur voit-il des nombres, ou des listes ?** La
   seconde lecture ouvre des données personnelles d'enfants à un écran de
   plus : cela se décide, cela ne se déduit pas.

4. **« Consultable mais pas téléchargeable » : jusqu'où ?** On peut retirer
   le bouton, signer une adresse qui expire, ouvrir une visionneuse sans
   impression — ce qui arrête la copie facile. On ne peut pas empêcher la
   photographie d'un document affiché. Décourager suffit-il, ou la ressource
   est-elle sensible au point de ne pas devoir être affichée du tout ?

5. *(à préciser)* Un message du 18/10 disait « rename », sans dire quoi.

---

## Lot 8 — Dire la vérité, puis remettre les écrans d'aplomb *(reçu le 25/10)*

*Sept fournées de cinq au plus. L'ordre n'est pas celui de la demande : il
suit un seul critère — **une divergence passe devant quand elle fait mentir
un écran ou qu'elle bloque de l'argent**. Le reste est une préférence, et une
préférence traitée comme une urgence coûte le temps des vraies urgences.*

### Trois recouvrements, fusionnés

La demande du 25/10 et l'analyse du 24/10 décrivent par endroits le même
travail. Les tenir séparés ferait faire deux fois la même chose, et la
deuxième défairait la première :

| Demandé | Déjà écrit | Fusionné en |
|---|---|---|
| « remove all the dummy data, connect properly to the Workers » | le catalogue lit la base locale au lieu du serveur | **Fournée 1, points 1 et 2** |
| « each video should have a thumbnail derived from the actual video » | les couvertures de repli font 300×200 | **Fournée 2, points 1 et 2** |

Et une distinction qui n'était pas dans la demande mais qui doit y être :
**« toutes les données de démonstration » ne veut pas dire tout le jeu
embarqué.** Le référentiel — matières, classes, villes, programmes — est
légitimement local, `SOURCES.md` le dit (« ça ne change pas »), et le retirer
reproduirait le défaut du lot 2 : les classes du primaire qui ne s'affichent
pas. Ce qui part, c'est le **contenu feint** : professeurs, cours vidéo,
établissements, offres et promotions de démonstration.

---

### Fournée 1 — Ce qui fait mentir l'application

*La seule fournée dont chaque point coûte de l'argent ou de la confiance.*

- [x] **1. Le catalogue lit le serveur.** `catalog_page.dart` appelle
      `published()`, qui lit la table locale `video_courses`. Le serveur a
      les cours, l'écran regarde ailleurs, et la liste vide **a l'air
      complète**. C'est le neuvième domaine à passer par HTTP et le seul qui
      fasse perdre une vente.
- [x] **2. Le contenu de démonstration quitte l'APK.** *Terminé le 26/10.
      Cours, promotions, professeurs, établissements, offres d'emploi et
      cours à domicile : tous partis du semis **et** des appareils déjà
      installés.*

      Le référentiel reste, et c'est la moitié qui compte : matières, classes,
      villes, programmes. `SOURCES.md` le dit — « ça ne change pas » — et le
      retirer reproduirait le défaut du lot 2, où les six années du primaire
      ne s'affichaient pas.

      **Cesser de semer ne suffisait pas.** `seedIfNeeded` ne ressème qu'au
      changement de version, et chaque semis emploie
      `insertAllOnConflictUpdate` : il insère ou met à jour, **jamais ne
      supprime**. Retirer le code aurait donc corrigé les installations
      neuves et laissé le faux contenu à vie sur celles qui existent — qui
      sont le cas courant, puisque l'APK s'installe par-dessus. Un nettoyage
      supprime par identifiant, lus dans `catalog.json`, pour ne pas emporter
      les brouillons d'un professeur qui vivent dans la même table.
      `seedVersion` est à **10**, et les offres de cours à domicile partent
      **avant** les professeurs — une offre référence son professeur.

      **La recherche lit `GET /teachers`** : quarante-quatre professeurs
      réels, avec le classement que le serveur calcule. Elle ne le recalcule
      pas — lui seul voit tous les professeurs, et un tri local sur ce qu'on
      a reçu n'est pas un classement.

      **Le choix qui a tout décidé : un type à part.** `TeacherProfile` porte
      24 champs, le serveur en envoie 21, et neuf ne correspondent pas — dont
      le numéro de téléphone et les diplômes, absents *à dessein* : un
      résultat de recherche ne doit pas les transporter. Mapper dans ce type
      aurait rempli neuf champs de vide, en silence.

      `ProfesseurEnVitrine` porte les **onze** champs que les écrans lisent
      vraiment. Et mon comptage s'est trompé deux fois : cinq d'abord — la
      recherche `.profile.X` ne voit pas les écrans qui passent par une
      variable locale — puis huit, parce que je lisais quarante lignes d'une
      carte qui en fait soixante. **Le compilateur a trouvé les six
      derniers**, un par un. Un comptage manuel se trompe ; un type qui ne
      porte que ce qui existe ne peut pas.

      L'épreuve tourne sur une **vraie réponse du serveur**, dans
      `test/fixtures/teachers.json`. Un jeu écrit à la main aurait eu la
      forme que je croyais, pas celle qu'il envoie — et c'est ce qui rend un
      mapping faux en silence : il désérialise parfaitement une réponse
      imaginaire.

      **Dix épreuves sont tombées**, et la façon dont elles cassaient
      compte : quatre s'appuyaient sur le jeu de démonstration pour une
      raison qui n'était pas la leur, `seed_test` affirmait un fait devenu
      faux par conception — il affirme maintenant l'inverse — et
      `family_view_test` **accusait le code** d'un défaut qui était dans son
      propre montage : elle fabriquait son cas en insérant un professeur dans
      la base locale, ce qui ne peut plus l'y faire apparaître. Toutes posent
      désormais ce dont elles ont besoin.

      Les deux carrousels qui montraient ces professeurs inventés en tête
      d'accueil sont partis le même jour : une famille ne voit plus cinq noms
      qu'elle ne peut pas réserver, et un directeur non plus.

      **Les établissements et les offres d'emploi, le 26/10.** Même travail,
      mais il a fallu **écrire la route d'abord** : `GET /institutions` rend
      sept champs, l'écran de détail en lit quatorze. Les colonnes
      existaient depuis la migration **0005** et aucune route ne les
      servait — donc seuls les six établissements inventés avaient une
      fiche, et un établissement réel était impossible à afficher.

      **Et le choix inverse de celui des professeurs**, pour une raison
      mesurable : le serveur envoie dix-neuf champs, `InstitutionSummary` en
      porte dix-neuf, un pour un. Un type à part se justifie quand le
      serveur envoie **moins** que le modèle ne porte — la différence se
      remplit alors de vide en silence. Ici il n'y a pas de différence : une
      fiche d'établissement est publique de bout en bout, contrairement au
      numéro d'un professeur.

      **Le défaut anticipé cette fois.** Retirer les professeurs avait cassé
      `loginAsDemoTeacher` le 25/10, et c'est une épreuve qui l'avait dit.
      Pour les établissements, j'ai regardé avant :
      `loginAsDemoInstitution` lisait `inst_gamal` dans la table locale et
      levait « Établissement de démonstration absent ». Elle crée désormais
      le sien, et `inst_gamal` est épargné par le nettoyage des appareils
      déjà semés — mais une installation neuve ne l'a jamais eu, et c'est ce
      cas-là que la correction couvre.

      L'accès de démonstration compte : un APK qui circule par Bluetooth,
      aucun fournisseur SMS, et quelqu'un qui veut voir ce que l'application
      fait avant de s'inscrire.

      `seedVersion` est à **11**. Les offres partent **avant** les
      établissements, comme les cours à domicile partaient avant les
      professeurs — une offre référence son établissement.
- [x] **3. La descente de synchronisation est supprimée, et le bandeau dit
      la vérité.** `GET /sync/pull` lit `sync_events`, qu'aucun déclencheur
      n'écrit : elle rend une liste vide depuis le premier jour. Son
      existence est ce qui pousse chaque domaine nouveau à mettre des
      données partagées en local « en attendant ». La montée reste — elle
      marche, neuf entités.
- [x] **4. L'état « en ligne » ne dépend plus d'un hôte tiers.**
      `network_status_service.dart` résout `one.one.one.one` **avant** de
      sonder notre serveur. Si cette résolution échoue — DNS détourné par
      l'opérateur, ce qui arrive — l'application se déclare hors ligne alors
      que le Worker répond. Notre `/health` est le test qui fait autorité.
- [x] **5. La pagination.** Le serveur plafonne à 120 lignes
      (`const PLAFOND = 120`) et **aucun client n'envoie jamais `limit`,
      `page` ni `offset`**. Le premier écran récupère 120 lignes avec leurs
      jointures pour en afficher dix. C'est le gain de vitesse le plus
      ressenti de tout le lot.

### Fournée 2 — Ce qu'on voit, et ce que ça pèse

- [x] **1. La vignette d'un cours vient de la vidéo.** *Terminé, et par un
      chemin que je n'avais pas prévu.*

      **Fait** : Cloudflare Stream produit déjà une capture du flux pour
      chaque vidéo. `urlsForToken` rend désormais son adresse
      (`/<jeton>/thumbnails/thumbnail.jpg`), avec son épreuve — la docstring
      de cette fonction dit qu'elle est « la seule partie qui s'éprouve hors
      ligne, et celle où une erreur passe inaperçue : une adresse mal formée
      rend une vidéo noire, pas une exception ».

      **Reste la vitrine**, et la limite est nette : la vignette **suit le
      jeton**, donc elle expire avec lui — et `playbackToken` fait un **appel
      réseau**. Signer vingt vignettes pour une liste coûterait vingt appels
      avant le premier pixel.

      **J'avais écrit qu'il fallait la stocker dans R2** au passage à
      `READY`. C'est plus simple et meilleur autrement.

      `couvertureDe` accepte déjà une URL `http`, donc il suffit d'une
      **adresse stable sur notre Worker** — `GET /courses/:id/cover` — qui
      signe une vignette Cloudflare **à la demande** et redirige. La
      signature ne coûte un appel que pour les images réellement affichées,
      et un client les charge paresseusement.

      Rien n'est stocké, et c'est le point : une vignette rangée dans R2
      aurait demandé de la régénérer quand le professeur remplace sa vidéo,
      **et personne n'y penserait** — la couverture montrerait l'ancien
      cours. Ici elle suit la vidéo toute seule.

      Trois détails qui tiennent une raison : une **redirection** et non un
      relais (relayer ferait passer chaque image par le Worker, qui facture
      au temps de calcul, pour un fichier que Cloudflare sert déjà mieux) ;
      **publique sans compte**, parce que c'est le visiteur sans compte qu'il
      faut convaincre et que le jeton ne donne accès qu'à l'image ; et
      **dix minutes de cache**, pas une heure — une redirection mise en cache
      trop longtemps survivrait au remplacement de la vidéo, et le professeur
      n'aurait aucun moyen de corriger sa couverture.

      *Et une de mes gardes était une fausse sécurité* : elle cherchait
      `trailer_status === 'READY'` dans tout le façonneur, et restait verte
      quand je retirais la condition — la même comparaison apparaît quelques
      lignes plus bas pour le champ `trailerReady`. Elle exige maintenant
      l'expression composée.
- [!] **2. Les six couvertures de repli en vraie résolution.**
      **Mon diagnostic était faux, et ce point ne corrigerait rien.**

      J'avais écrit : « elles font 133×200 à 300×200 ; étirées en plein écran
      puis floutées, elles ne peuvent produire qu'un lavis ». La cause est à
      l'envers. `fond_couvertures.dart` **décode volontairement à 96 pixels**
      (`ResizeImage(image, width: 96)`) avec un flou de 24 sigma, et son
      commentaire explique pourquoi : « à vingt-quatre de sigma, le flou mange
      de toute façon tout détail plus fin ; monter à 512 multiplierait
      l'empreinte mémoire par vingt-huit pour un résultat identique à l'œil ».

      Une source de 3000×2000 donnerait **exactement la même image**. Le lavis
      est le résultat voulu — l'écran signalé le 24/10 fonctionne comme il a
      été conçu.

      Le vrai choix est donc un choix de design, et il appartient au
      propriétaire du produit :

      1. **baisser le flou**, pour qu'on reconnaisse les couvertures ;
      2. **retirer la mosaïque** et montrer de vraies couvertures nettes ;
      3. **le garder tel quel** — un fond abstrait aux couleurs du catalogue.

      Six images commandées sans cette décision auraient été payées pour
      rien.
- [x] **3. R8 activé.** *Mesuré : dex 18,77 → 5,81 Mo (−69 %), APK 80,6 →
      75,9 Mo.* `proguard-rules.pro` garde des **paquets entiers** et non des
      classes nommées, parce qu'une classe retirée par R8 ne casse pas la
      construction — elle casse à l'exécution, sur le seul chemin qui
      l'atteint. `org.webrtc` est appelé depuis le C++ par JNI : R8 n'y voit
      aucun appelant Java et le croirait mort, et l'erreur arriverait à
      l'ouverture d'un direct.

      `build_release.py` vérifie maintenant dans **le dex livré** que les
      quatre paquets gardés ont survécu, et pas seulement que le fichier de
      règles les nomme — une règle mal écrite est silencieuse. Vérifié en la
      pointant sur un paquet inexistant.

      `isShrinkResources` reste à `false` : il retire les ressources qu'aucun
      code ne nomme, et les nôtres sont nommées depuis Dart, que R8 ne lit
      pas.

      **Non vérifiable ici** : qu'aucun chemin ne plante à l'exécution. Ouvrir
      un direct et déposer un fichier sur l'appareil avant de distribuer.

      *L'ancienne note, conservée parce qu'elle dit pourquoi c'était la seule
      piste :* Le découpage de l'APK est
      sans ambiguïté : 71,8 Mo de bibliothèques natives (intouchables — un
      APK qui circule par Xender doit marcher sur les téléphones 32 bits),
      **18,8 Mo de dex non minifié**, 2,1 Mo de reste. Seul le dex est
      réductible, et ça raccourcit aussi le démarrage. Demande des règles
      ProGuard pour Drift, Dio et les greffons natifs.

### Fournée 3 — Le tableau de bord d'une école

- [x] **1. Les cinq chiffres en première section.** *Tranché le 25/10 :
      une vue se dédoublonne **par personne et par jour**, « nouveaux » se
      compte sur **trente jours glissants**, et un visiteur sans compte ne
      compte pas.*

      **Migration 0046** pose ce qui n'existait pas : `promotions.visibility`,
      `institutions.profile_view_count`, `teachers.profile_view_count`,
      `promotions.click_count`, et les tables de dédoublonnage. Plus trois
      fonctions d'enregistrement qui lisent `auth.uid()` — elles ne prennent
      aucun identifiant de compte, donc une école ne peut pas se fabriquer
      des visiteurs, ni en fabriquer à une concurrente.

      **Cinq routes** : trois d'écriture, `GET /institutions/stats`,
      `GET /teachers/stats`. La somme des vues de cours se fait sur le
      serveur : le téléphone ne connaît que les cours qu'il a en cache, et un
      total calculé dessus serait plus bas que la réalité — donc faux **au
      détriment du professeur**, qui est payé à la vue.

      **Une grille, pas le bandeau.** Cinq colonnes font soixante-trois points
      sur un écran de 360, et « Nouveaux professeurs » y serait tronqué. Un
      libellé tronqué transforme un chiffre juste en devinette.

      **Et pas de zéros par défaut** : « ils ne sont pas à zéro — ils sont
      indisponibles ». Un zéro dirait à une école qui paie que personne ne la
      regarde, et c'est le message qui fait résilier.

      *Un professeur voit aussi ses deux chiffres, demandés le 25/10. Le
      bandeau de son écran avait retiré « Vues du profil » volontairement —
      « une vanité les autres jours ». Les deux décisions se concilient par la
      place : l'en-tête garde les trois chiffres qui portent une suite,
      l'audience a sa section.*
- [x] **2. Cinq actions rapides** : créer une mise en avant (grande icône
      promotion), trouver un professeur (icône loupe, vers l'onglet
      professeurs), partager un événement (icône événement), ajouter un
      professeur, consulter les classes virtuelles.
- [x] **3. Supprimer les sections « professeurs disponibles » et
      « professeurs ».**
- [x] **4. Supprimer les cartes du haut** : postes pourvus, en attente,
      GNF par mois.
- [x] **5. L'onglet « offres » de la navigation devient « groupes »**, où
      tout professeur ajouté par l'école a sa conversation.

### Fournée 4 — Mise en avant et événement

- [x] **1. Retirer le sous-texte « ce que votre mise… »** sur la page de
      mise en avant.
- [x] **2. Le titre devient « Partager un événement avec la communauté ».**
- [x] **3. Une bascule privé / public**, **privé par défaut.** *Terminé :
      serveur, client et écran.*

      `promotions.visibility` (0046), `PRIVATE` par défaut. Le schéma de la
      route emploie `.default('PRIVATE')` et non `.optional()` : un champ
      absent prend donc la valeur sûre, et la route n'a pas à se souvenir de
      choisir. Deux endroits décident, et tous les deux décident de cacher.

      **« Privé » ne veut pas dire invisible** : ça veut dire visible par les
      relations de l'établissement — ses professeurs sous contrat actif, et
      les familles dont un enfant a une inscription **acceptée**. Une demande
      en attente n'ouvre aucune porte : une famille qui a écrit à six écoles
      n'est pas dans la confidence des six. `GET /promotions/feed` applique
      cette portée.

      **Privé par défaut des trois côtés** — la colonne, le schéma de la
      route (`.default('PRIVATE')` et non `.optional()`), et l'écran
      (`_publique = false`). C'est redondant à dessein : un seul qui se
      tromperait suffirait à publier, et `portee_promotion_test.dart` garde
      les trois.

      Et la conséquence est écrite en clair, parce que « public » ne dit rien
      à personne : « les élèves et les professeurs qui ne connaissent pas
      encore votre établissement le verront aussi ».
- [x] **4. « Enseignants » rapetissé en sous-onglet, en haut à gauche**, et
      un second sous-onglet à côté qui mène aux offres et aux fonctions.

### Fournée 5 — Le profil d'un professeur

- [x] **1. « Trouver un élève » devient « Cours à domicile ».**
- [x] **2. Sur « créer un cours »**, retirer les sous-textes des cartes :
      « le prix et les places », et celui du « quand ».
- [x] **3. Le sélecteur « quand » montre les sept jours**, chacun avec une
      plage horaire, et le professeur choisit **jusqu'à quatre créneaux**.
      *Débloqué le 25/10 : **option a** — le professeur choisit, pour chaque
      jour, parmi les plages que `shared/scheduling/slots.json` autorise. Le
      serveur reste maître des horaires.*

      Ce qu'il faut changer, et c'est un changement de contrat : aujourd'hui
      `WD_18` signifie « lundi à vendredi, 18 h – 19 h 30 » **en bloc**, et le
      formulaire envoie `slotIds: ['WD_18']`. Il faut des paires
      `(jour, plage)`, donc `createCourse` doit accepter une autre forme, et
      la validation serveur vérifier que chaque plage figure bien dans le jeu
      partagé pour ce jour-là.

      *Fait en attendant, et ça valait le détour* : la carte « Quand »
      affichait « Créneaux en cours de lecture… » **pour un appel déjà
      échoué** — `valueOrNull ?? const []` écrasait l'erreur et le chargement
      dans la même liste vide. C'est mot pour mot le défaut du lot 1, « les
      créneaux restent en cours de lecture et n'arrivent jamais ». Trois
      états, trois phrases, et un bouton « Réessayer ».
- [x] **4. Retirer la carte « présentation (facultatif) »** en bas.
- [x] **5. Diplômes et expériences deviennent deux actions rapides** — « voir
      mes expériences », « voir mes diplômes » — et les deux sections du haut
      disparaissent, ne laissant que les actions.

### Fournée 6 — Parents et élèves

- [x] **1. Retirer la première section « professeurs disponibles ».**
- [x] **2. Les actions rapides montent en haut.** Fait le 26/10, et il y
      avait deux manques derrière ce point.

      **Chez le parent**, la grille était déjà en tête de son propre bloc —
      mais cinq sections passaient avant : l'annonce, les minutes de la
      semaine, le fil d'extraits. Sur un téléphone, « en haut » veut dire
      *sans faire défiler*, et il fallait défiler. Elle est maintenant juste
      sous l'en-tête. Seules les deux bandes de direct restent au-dessus, et
      pour une raison : elles ne rendent **rien** quand il ne se passe rien,
      donc elles ne coûtent aucune place le reste du temps — et quand elles
      rendent quelque chose, « votre enfant est en cours depuis 23 min » passe
      devant une grille de navigation.

      **Chez l'élève**, il n'y en avait *aucune*. `student_dashboard` est un
      écran distinct depuis qu'un universitaire a cessé de partager celui du
      parent, et la demande du 25/10 disait « parents **and students** ». Un
      compte neuf arrivait donc sur trois listes vides — mes cours, mes
      professeurs, mes favoris — sans une seule porte vers ce qu'il peut
      faire. Les six mêmes cartes y sont.

      « Notes élèves » a été posée le **26/10**, avec la fonctionnalité
      (fournée 6 bis). Elle était absente la veille parce qu'il n'y avait
      aucune note dans ce dépôt, et qu'une carte menant à un écran vide se
      lit comme une panne. Les cinq demandées y sont donc toutes.

### Fournée 6 bis — Les notes, et les exercices *(faite le 26/10)*

*« À créer » : il n'y avait aucune note, aucun bulletin, aucune moyenne dans
ce dépôt. Le produit tenait des **preuves de présence**, ce qui est autre
chose. Le visuel et les bouchons d'abord, le fond ensuite — c'est ce qui a
été demandé, et c'est ce qui a été fait.*

#### La question qu'il fallait trancher, et sa réponse

**Une note porte sur un devoir.** Pas sur un cours, pas sur une matière — et
ce n'est pas un choix de goût :

| Ancrage | Ce que ça donne |
|---|---|
| un **cours** | « Maths, séance du 12 : 15 ». Aucune moyenne possible : les séances n'ont pas le même barème |
| une **matière** | « Maths : 15 ». C'est **déjà** une moyenne, et on ne peut plus la refaire ni dire d'où elle vient |
| un **devoir** | « Devoir 3, sur 20 : 15 ». Le seul qui porte son **dénominateur**, donc le seul qui permette une moyenne |

Et le troisième contient les deux autres : un devoir appartient à une
matière, éventuellement à un cours. Rien à refaire plus tard.

#### La vraie difficulté : à qui une note est attachée

Ce produit porte **deux identités d'élève qui ne se touchent pas** :

- `children` — l'enfant d'un parent. **Aucun compte** : la colonne n'existe
  pas, vérifié. Sert aux séances en direct et aux inscriptions scolaires.
- `teacher_students` — la liste d'un professeur. Un numéro, et un
  `student_user_id` rempli le jour où ce numéro s'inscrit.

Une note s'accroche à **`teacher_students`**, pour trois raisons :

1. c'est la seule liste qu'un professeur possède. Il ne peut pas désigner un
   `children` : `/live/sessions/:id/roster` ne lui donne qu'un **prénom**,
   sans identifiant, et c'est une décision de confidentialité qu'on ne défait
   pas pour une commodité de modèle ;
2. elle marche **avant le compte**. Un professeur note « Mamadou Barry,
   628… » le jour du devoir, et la note apparaît le jour où ce numéro
   s'inscrit. Exiger un compte d'abord ferait perdre le trimestre ;
3. c'est l'ancre du groupe de classe, et c'est précisément là que les
   exercices doivent être partagés.

**Et la porte de la famille ?** C'est la même colonne. Pour un écolier, le
numéro inscrit dans `teacher_students` est celui du **parent** — c'est lui qui
a le téléphone. `student_user_id` désigne donc « le compte par lequel cet
élève est joint » : le sien pour un universitaire, celui de son parent pour un
enfant. Aucune table de liaison à inventer ni à maintenir.

#### Ce qui a été fait

- [x] **1. Un professeur laisse une note à un élève.** Migration **0047** :
      `assignments` (le devoir, qui porte `max_score`), `assignment_grades`
      (la note, `numeric` et non flottante), un déclencheur qui refuse une
      note au-dessus de son barème, RLS sur les deux tables, et les droits au
      rôle `authenticated` — sans lesquels RLS est correct et chaque requête
      rend quand même « permission denied » (0037 et 0044 s'y sont trompees).
      Côté serveur : `POST /assignments`, `GET /assignments`,
      `GET /assignments/:id/grades`, `PUT /assignments/:id/grades`.
      Côté téléphone : `devoirs_page.dart` (la liste, avec ce qu'il reste à
      corriger) et `correction_page.dart` (toute la classe sur un écran, un
      seul envoi — un professeur corrige une pile, pas une copie).
- [x] **2. Les exercices dans l'application**, partagés dans le groupe de la
      classe. Deux formes, comme demandé : **cartes à relier** et
      **questions à choix**. `exercice_apercu.dart` les dessine avec de faux
      contenus pris au programme guinéen — et **dit qu'il est factice**.
      Sans cette bannière, un professeur partagerait l'exercice, ses élèves
      ouvriraient une page qui ne fait rien, et il en conclurait que le
      produit est cassé **devant sa classe**.
      Le partage joint l'**identifiant**, jamais une copie de l'énoncé : une
      copie se figerait le jour où le professeur le corrige, et personne ne
      saurait laquelle l'élève a vue. Le serveur vérifie que l'exercice est
      bien le sien — la politique de lecture l'ouvre à tous ses élèves, à
      dessein, donc sans ce contrôle un élève pourrait coller dans le groupe
      un exercice qu'il n'a pas écrit.
- [x] **3. La porte côté famille.** `GET /students/grades` et
      `bulletin_page.dart`, plus la carte « Notes élèves » chez le parent et
      « Mes notes » chez l'élève. L'état vide dit **comment on entre dans la
      liste** — une famille ne peut pas s'y ajouter elle-même, c'est le
      professeur qui inscrit son numéro ; sans cette phrase l'écran ressemble
      à une panne.
- [x] **4. La question qui décidait du reste**, tranchée : une note est
      visible par **l'auteur** et par **le compte qui joint l'élève**.

      Avec une asymétrie **voulue**, et c'est le point le plus facile à
      « corriger » par erreur : l'écriture exige `status <> 'ENDED'` — on ne
      note pas quelqu'un qui a quitté la classe — mais la **lecture** ne
      l'exige pas. Une note déjà donnée appartient à l'élève ; la cacher le
      jour où il change de professeur effacerait un trimestre, sans message,
      sans erreur, et sans que personne ne sache quand.
      `devoirs-et-notes.test.ts` garde les deux sens.

#### La moyenne, et la faute qu'on peut commettre dessus

Elle est calculée **par le serveur**, en `somme(note) / somme(barème)` — le
rapport des sommes, et non la moyenne des rapports. L'écart n'est pas
académique :

> 18/20 et 1/5 donnent **15,20/20** par le rapport des sommes, et
> **11,00/20** par la moyenne des rapports.

Quatre points, **au détriment de l'élève** — et la seconde formule est la
plus facile à écrire par mégarde. Pire : les deux rendent le même nombre dès
que tous les barèmes sont égaux, donc l'erreur ne se voit **jamais** sur un
jeu d'essai ordinaire. D'où `api/_lib/moyenne.ts`, un module de six lignes
avec `moyenne.test.ts` qui **choisit** les cas où elles divergent, et vérifie
en plus que la route l'appelle vraiment.

Le téléphone ne la calcule pas : il ne connaît pas tous les devoirs, et une
moyenne trop basse sur le travail d'un enfant est la seule chose de cet écran
qu'une famille contestera — avec raison.

#### Ce qui reste à faire, et par qui

- [ ] **Appliquer `0047_devoirs_et_notes.sql` dans Supabase** — à vous. Tant
      qu'elle n'est pas appliquée, `npm run check:jointures` refuse cinq
      requêtes avec `PGRST205` (« table introuvable »), et c'est exactement ce
      qu'on lui demande de faire. Ne pas déployer le Worker avant.
- [ ] **Le contenu des exercices.** Bouchon assumé, par demande explicite. La
      forme est figée dans la base (`exercise_kind`), le contenu vit dans un
      `jsonb` nommé (`{version, pairs}` ou `{version, questions}`) pour qu'on
      voie tout de suite ce qui manque.
- [ ] **Une école voit-elle les notes de ses professeurs ?** Non aujourd'hui,
      et c'est un défaut volontaire, pas une conclusion. Le cas existe — un
      professeur sous `work_contracts` — et les deux lectures se défendent.
      Le plus restrictif a été retenu parce que **l'ouvrir plus tard est une
      migration, et le refermer est une fuite déjà faite**.

### Fournée 7 — Ce qui attend, et pourquoi

*Utile, pas urgent. Aucun de ces trois points ne fait mentir un écran.*

- [x] **1. Les revenus détaillés sur mobile.** Fait le 26/10, et ce n'était
      pas un manque d'écran mais **un chiffre faux**. `teacher_dashboard`
      lisait `videoCoursesRepository.earningsOf(id)` : la table locale des
      achats de cours vidéo, soit **une origine sur trois** — les directs et
      les contrats en établissement n'y sont pas — et **seulement cet
      appareil**. Les deux manques vont dans le même sens : le professeur
      voyait *moins* que ce qu'il avait gagné. `revenus_api.dart` lit
      `GET /teacher/revenue`, où `revenus_enseignant` (migration 0031)
      additionne les trois sous la clé de service, et la section
      `_CeQueVousAvezGagne` les montre séparément — un professeur qui voit
      ses directs rapporter trois fois ses vidéos en programme un quatrième.
      Une lecture qui échoue dit « indisponibles », **jamais zéro** :
      l'épreuve qui le prouve est la première du fichier.
- [x] **2. La liste des inscrits à un direct — faux positif, corrigé le
      26/10.** Relevé depuis un inventaire des routes du web, et c'était une
      erreur : `teacher_live_page.dart` appelle `/roster` et `/notify` depuis
      avant, plus complètement que le web (récapitulatif de fin de séance,
      relecture toutes les vingt secondes, répertoire). Le commentaire de
      `Roster.tsx` le disait — « le téléphone les appelait déjà » — et je ne
      l'ai pas lu.

      **Mais il cachait un vrai manque.** `/live/teacher/sessions` rend jusqu'à
      **dix** séances ; l'écran en choisissait une — celle qu'on peut ouvrir,
      sinon la prochaine — et aucun chemin ne menait aux autres. Un professeur
      qui tient quatre créneaux ne pouvait pas savoir combien de places étaient
      vendues pour samedi, ni prévenir ces familles. Et l'écran n'avait pas
      l'air en panne : il répondait sur une séance comme s'il n'y en avait
      qu'une. Un sélecteur de pastilles le corrige, et le point délicat est
      gardé : changer de séance **vide la classe avant de relire**, sans quoi
      les prénoms de samedi s'afficheraient sous le titre de jeudi et
      « Prévenir tout le monde » viserait les mauvaises familles.
- [x] **3. Le mode sombre du site — tranché le 26/10, et pas comme prévu.**

      La palette sombre était posée sous `@media (prefers-color-scheme: dark)`
      dans `tokens.css`. Mesurée, elle est **bien contrastée** — 15,24:1,
      largement au-dessus du 7:1 que la charte vise en plein soleil. Ce
      n'était donc **pas** le défaut du téléphone qui se répétait : là,
      Android assombrissait de force *sous* Flutter et noircissait des champs
      de saisie jusqu'à rendre le texte illisible.

      **Le vrai défaut était ailleurs**, et il a fallu lire la charte pour le
      voir : elle définit Tableau comme « le second thème de la charte, **au
      choix de l'utilisateur** ». Or `prefers-color-scheme` n'est pas un choix
      de thème : c'est un réglage de système, posé pour une nuit ou un
      téléphone, pas pour cette marque. Et **aucune ligne de React ne posait
      jamais `data-theme`** — il n'existait donc aucun moyen de choisir, ni
      d'en sortir.

      La même personne voyait un téléphone clair et un bureau sombre, sans
      avoir rien demandé et sans pouvoir rien y faire.

      **Ce qui a été fait** : la bascule automatique est retirée. Cahier est
      servi partout, comme sur le téléphone.

      **Ce qui n'a pas été fait, et pourquoi** : Tableau reste **défini**, sous
      `data-theme='tableau'`. Il est dans `design/charte/tokens.json`, il sert
      aux supports, et le supprimer serait retirer un actif de marque de ma
      propre autorité — une décision qui vous appartient, pas une correction.
      Le jour où un sélecteur de thème existera, la palette est là et n'aura
      pas dérivé : `charte.test.ts` la compare jeton par jeton à la charte,
      et garde en plus que la bascule ne revienne pas.

      **À faire de votre côté** : le site a été reconstruit, donc le paquet a
      changé d'empreinte — `index-Bs7q-3bm.js` devient `index-lHkllk6H.js`.
      Il faut le redéployer, sinon rien ne change en ligne et **rien ne le
      signale** :

      ```bash
      cd frontend/web && npx wrangler pages deploy dist
      ```

### Ce qui n'est pas dans ce lot, et pourquoi

- **`/exploitation` et `/supervision` sur le web seulement** — le travail
  d'administration appartient à un bureau. Correct par conception.
- **Le lot 7 sur mobile seulement** — l'arrivée à couvertures floutées, le
  fil vertical : c'est une expérience de téléphone.
- **KYC et moyens de paiement sur mobile seulement** — vérifié le 25/10 et
  **mal classé la veille** : `Dossier.tsx` dépose de vraies pièces avec
  statut `VERIFIED`, et `Courses.tsx` porte tout le parcours Djomy. Un
  professeur qui n'a que le web n'est pas bloqué, et une famille non plus.
- **Le découpage de code sur mobile** — il n'existe pas sur Android. L'APK
  est monolithique par nature, et c'est le prix de l'hors ligne.

---

> **Les écoles ont leur propre fichier : [`chantiers-ecoles.md`](chantiers-ecoles.md)**
> *(lot 12, ouvert le 29/10 — visibilité, classes, groupes, facturation au
> nombre d'élèves. Le modèle est posé, la migration `0056` attend d'être
> appliquée.)*

> ## ⚠ À LIRE AVANT DE CONSTRUIRE UN APK
>
> **`python tools/build_release.py`. Jamais `flutter build apk` à la main.**
>
> `flutter build apk --release` produit un APK parfaitement fonctionnel et
> **entièrement local** : `ACALIA_API`, `SUPABASE_URL` et `SUPABASE_ANON_KEY`
> sont des `String.fromEnvironment`, vides sans `--dart-define`. L'application
> s'ouvre, les écrans se remplissent avec le semis local, et **rien à l'écran
> ne dit que le serveur est absent** — les comptes partagés et les cours en
> direct manquants passent pour une base vide.
>
> C'est arrivé **deux fois** : les APK 1.13.0 et 1.14.0 du 04/10, livrés et
> annoncés comme la version courante ; puis 1.23.1+27 le 30/10, parce que ma
> propre note de build décrivait la mauvaise procédure.
>
> ### Et le code OTP hors ligne partait dans chaque APK
>
> `AppConstants.offlineOtpEnabled` vaut **`true` par défaut**, et son propre
> commentaire dit « à désactiver pour toute version publiée ». Le script ne le
> passait pas : chaque APK qu'il a construit embarquait le contournement, avec
> `offlineOtpCode = '123456'` en clair dans un fichier qui se décompile.
>
> Le risque est **borné** — le code n'est accepté que si le Worker est
> injoignable (`network.state != serverAvailable`), donc il n'ouvre rien quand
> le serveur répond. Mais borné n'est pas nul : un téléphone en mode avion
> accepte `123456` pour n'importe quel numéro.
>
> Le script passe désormais `OFFLINE_OTP=false` par défaut, et
> `--otp-hors-ligne` le remet pour une démonstration sans réseau — en
> l'annonçant à l'écran, parce qu'un APK ne porte pas cette information.
>
> Gardé par `test/apk_publiable_test.dart`, qui compare **les deux côtés** :
> tout `fromEnvironment` lu par l'application doit être passé par le script.
> Une liste recopiée à la main aurait oublié les mêmes.

> ## ⚠ SQLITE 787 AU LANCEMENT — corrigé le 30/10
>
> L'application ne démarrait plus :
>
>     SqliteException(787): FOREIGN KEY constraint failed
>     delete from video_courses where id in (…)
>
> Le nettoyage du contenu de démonstration supprimait `video_courses` **en
> premier**, sous ce commentaire : *« Pas de chapitres à supprimer :
> `_seedVideoCourses` n'insère que dans `video_courses` »*.
>
> **C'était vrai du semis, et faux de la base.** Un chapitre n'arrive pas que
> par le semis — `course_content_repository` en écrit en lisant le serveur, et
> un achat arrive par la famille. Le commentaire décrivait ce que le semis
> écrit et en déduisait ce que la base contient : les deux ne sont pas la même
> chose, et cette différence est exactement ce qu'une clé étrangère existe
> pour attraper.
>
> Et le pire était la suite : le nettoyage tournait **dans la transaction du
> semis**. L'échec annulait tout — y compris le référentiel dont l'application
> a besoin à la première ouverture — et `seed_version` n'était jamais écrit.
> Donc au lancement suivant : même semis, même refus, même échec. **Un état
> qui ne se répare pas tout seul, sur un APK distribué par Bluetooth.**
>
> Trois corrections, qui répondent à trois questions différentes :
>
> 1. **l'ordre** — on descend la chaîne des feuilles vers la racine
>    (`course_comments` → `course_items` → `course_chapters` →
>    `course_purchases` → `video_courses`), et chaque `isIn` est gardé contre
>    le vide : `isIn([])` rend `id IN ()`, que SQLite refuse ;
> 2. **hors transaction** — le référentiel est commis et le drapeau écrit, même
>    si le ménage échoue ;
> 3. **non fatal** — retirer du contenu de démonstration est du ménage, pas de
>    la correction. Échouer à l'enlever montre un cours inventé ; échouer à
>    démarrer ne montre rien du tout.
>
> Gardé par `test/seed_test.dart`, qui recrée la condition exacte — un cours de
> démonstration avec un chapitre accroché — et qui a été vérifié en remettant
> l'ancien ordre.
>
> ### Et la cause profonde : `check:cascades`
>
> **Les 75 clés étrangères du schéma local n'ont aucune action de
> suppression**, là où Postgres en a 109 en `cascade` et 22 en `set null`. Sur
> le serveur, supprimer un cours emporte ses chapitres ; sur le téléphone, la
> suppression est refusée.
>
> `check:schema` ne pouvait pas le voir : il compare les **noms** de tables, et
> ceux-là concordent parfaitement. Deux schémas peuvent porter les mêmes noms
> et ne pas se comporter pareil.
>
> `npm run check:cascades` compare le comportement, colonne par colonne.
>
> ### ✅ Aligné le 30/10 — migration locale **v31**
>
> Vous avez tranché : un seul téléphone, le vôtre, donc une réécriture de
> tables est acceptable. Les **soixante et une** références portent maintenant
> l'action du serveur, et `check:cascades` dit **zéro écart**.
>
> La migration réécrit trente-sept tables : une action de suppression fait
> partie de la **définition** de la table en SQLite, aucun `ALTER TABLE` ne la
> change. Les clés étrangères sont inactives pendant `onUpgrade` — c'est
> `beforeOpen` qui les allume — donc l'ordre des réécritures est indifférent.
>
> ⚠ **Une réécriture ratée ne lève pas : elle rend une table vide.** Sur le
> téléphone du développeur, qui réinstalle, cela ne se verrait jamais ; sur un
> téléphone rempli, cela efface des cours achetés et des messages sans un mot.
> `test/migration_v31_test.dart` part donc d'une base **v30 remplie** et
> vérifie que les lignes sont encore là — un test sur une base neuve passerait
> quoi qu'il arrive, puisqu'il n'y a rien à perdre.
>
> Et c'est le **plancher de lecture** de `check:cascades` qui a rattrapé sa
> propre erreur : après `dart format`, les lignes devenues longues ont été
> coupées en deux, le motif ligne-par-ligne ne voyait plus que **14 références
> sur 70**, et le script aurait annoncé « les deux schémas suppriment de la
> même façon » en ne comparant presque rien. Il lit maintenant par
> **déclaration** — et cinq références de plus sont apparues, dont
> `messages.room_id`, qu'aucune des deux lectures précédentes n'avait vue.

> ## ⚠ Le garde à lire avant d'ajouter une route
>
> `backend/api/_lib/routes-appelees.test.ts` tient une règle simple :
> **chaque route du serveur est appelée par un client, ou inscrite avec sa
> raison.**
>
> Elle existe parce que trois fonctions terminées se sont révélées sans écran
> le 30/10 — le curseur de lecture, les invitations de professeur,
> l'abonnement des écoles. Une route morte ne lève pas et ne s'affiche pas :
> ses épreuves passent, parce qu'elle marche. C'est le fil entre elle et un
> écran qui manque, et rien ne regardait le fil.
>
> Si vous ajoutez une route sans la brancher, inscrivez-la — « pas appelé »
> doit rester un acte écrit. Deux dossiers y attendent encore, détaillés dans
> [`chantiers-ecoles.md`](chantiers-ecoles.md).
>
> **Et son jumeau : `routes-existantes.test.ts`** — chaque chemin qu'un client
> appelle existe côté serveur. Écrit le 30/10 après avoir trouvé
> `GET /live/sessions` **absente en production** alors que l'APK l'appelait :
> la grille publique des cours en direct était vide, et la bande « en direct
> maintenant » n'affichait rien du tout. Troisième fois que ce dépôt poste
> dans le vide.
>
> Les deux sens sont nécessaires, et aucun des deux ne voit ce que l'autre
> voit.

> **Les quiz ont le leur : [`chantiers-quizz.md`](chantiers-quizz.md)**
> *(lot 13, ouvert le 30/10 — création par étapes, passage chronométré, et
> deux endroits où ils s'affichent. **Cinq questions ouvertes y sont notées**,
> dont deux bloquent du travail : ce que « lancer le quiz » veut dire, et ce
> qui se passe quand le temps est écoulé.)*

## Lot 11 — Le site d'abord *(reçu le 28/10)*

*Seize points, découpés en huit fournées. L'ordre suit un critère : ce qui
**empêche quelqu'un d'entrer** passe devant ce qui l'accueille mal. Le point
mobile est en dernière fournée, comme demandé.*

### Fournée A — la page d'arrivée

- [x] **1. Le slogan et le sous-texte.** « Tout pour apprendre. Tout pour
      réussir. » L'ancien promettait une **recherche** (« Trouvez le
      professeur… ») ; celui-ci promet un **résultat**, et il parle à l'élève
      plutôt qu'à celui qui cherche pour lui — ce qui colle à la base : sur
      54 comptes, une bonne part sont des universitaires inscrits seuls.
      Un seul mot surligné, **réussir** : des deux promesses c'est celle
      qu'on achète, « apprendre » est le moyen.

      ⚠ *Le texte fourni **tutoie**, et le reste du site vouvoie partout. Les
      deux registres se remarquent — pas à la première lecture, à la
      deuxième page. À trancher.*
- [x] **2. Les deux sections retirées.** « Vous venez pour autre chose ? »
      était une **porte en double** : les trois profils se choisissent déjà
      dans `/inscription`, où mène « Créer mon compte » juste au-dessus.
      Vérifié avant de supprimer — rien ne s'est perdu.

      *En revanche* « Ce que « vérifié » veut dire ici » portait le seul
      argument qu'un concurrent ne peut pas recopier en une semaine, et le
      nouveau sous-titre ne le mentionne pas. Retiré sur demande, et noté
      comme une **perte**, pas comme un nettoyage.

### Fournée B — le numéro de téléphone

- [x] **3. Mise en forme à la frappe** : `620 00 01 01`, trois chiffres puis
      trois paires. Posée dans `api/numero.ts`, à cóté de la règle
      d'identification — deux écrans la demandent, un troisième le fera, et
      écrite dans chaque champ elle divergerait au premier tiret ajouté.

      **Et elle a failli coûter cher.** La première version groupait les
      chiffres bruts : coller `+224620000101` affichait « 224 62 00 00 »,
      soit les neuf premiers chiffres **indicatif compris** — or neuf
      chiffres commençant par 224 sont *intouchables* par `numeroNational` et
      passent pour un vrai numéro. La personne aurait eu **deux comptes**
      selon qu'elle tape ou qu'elle colle, et c'est exactement le défaut que
      `shared/identite/numeros.json` existe pour empêcher. Trouvé par
      l'épreuve « l'habillage ne change jamais le compte trouvé », écrite
      avant la correction. On habille donc le numéro **identifié**.
- [x] **4. Un numéro déjà pris bloque l'inscription**, sur la page du numéro.

      Le refus existait déjà, mais **à la dernière page** : Supabase rend
      « already registered » à la création du compte. Pour l'entendre il
      fallait traverser tout le parcours — matières, classes, créneaux,
      diplôme — puis apprendre qu'on avait un compte depuis le début.

      **C'est un oracle d'énumération, et on ne peut pas le supprimer sans
      supprimer la fonctionnalité.** Les numéros guinéens tiennent en neuf
      chiffres dont les deux premiers sont contraints par l'opérateur :
      l'espace est petit. Trois décisions l'encadrent, et ce sont les seules
      protections honnêtes :

      1. **le client ne lit jamais `profiles`** — RLS s'y oppose, et c'est la
         seule barrière du projet puisque la clé publique voyage dans l'APK.
         C'est le Worker qui regarde, avec la clé de service ;
      2. **la réponse est un booléen**, et rien d'autre. Aucune ligne de
         `profiles` ne traverse le Worker : la lecture passe par
         `numero_a_un_compte`, qui rend `true` ou `false` ;
      3. **le débit est limité** — douze par minute et par appelant. Un
         balayage demanderait des années au lieu d'un après-midi. Ce n'est pas
         une barrière absolue, c'est la différence entre « faisable » et
         « pas la peine ».

      ⚠ **Et la base a failli rendre tout cela inutile.** La première version
      comparait `phone` au numéro national. Mesuré sur la base avant de
      déployer, sur 55 profils : **la colonne porte sept formes différentes.**

      | Motif | Longueur |
      |---|---|
      | `+############` | 13 — *la majorité* |
      | `############` | 12 |
      | `###########` | 11 |
      | `##########` | 10 |
      | `#########` | 9 — *la forme attendue* |
      | `#####` | 5 — *impossible* |
      | `####` | 4 — *impossible* |

      Une égalité exacte aurait répondu « libre » pour **33 comptes sur 40**.
      La fonctionnalité aurait eu l'air de marcher — aucune erreur, aucun
      message, personne de bloqué — et on ne l'aurait découvert qu'en
      s'inscrivant deux fois avec le même numéro, c'est-à-dire exactement ce
      qu'elle existe pour empêcher. Trouvé en **interrogeant la base**, pas en
      relisant le code.

      La comparaison porte donc sur les **neuf derniers chiffres**, indicatif
      et séparateurs retirés — la même règle que `numeroNational` cóté
      clients. Les valeurs à quatre et cinq caractères sont écartées
      explicitement, pour dire qu'elles sont connues et non oubliées.

      **Le sens des refus est inversé entre les deux cótés, et les deux sont
      justes** : cóté serveur, un compteur en panne **ferme** la route — sans
      quoi le limiteur serait une porte qu'il suffit de casser. Cóté client,
      un appel perdu **laisse passer** : on perd le confort d'un refus
      précoce, pas la sûreté, puisque la base refusera à la création. Sur une
      connexion guinéenne, un formulaire bloqué par un appel perdu est pire
      qu'un refus tardif.

      *Détails qui auraient fait des pannes* : le champ interroge à chaque
      frappe, donc un délai de 400 ms — sans lui, taper neuf chiffres envoie
      neuf requêtes et le formulaire se refuse lui-même au deuxième essai ; un
      numéro incomplet n'est ni envoyé ni compté ; et une réponse en retard
      n'écrase pas la suivante, sans quoi le refus porterait sur un numéro qui
      n'est plus à l'écran.

      ⚠ **À trancher, au-delà de cette demande** : `profiles.phone` devrait
      porter **une** forme. Sept formes veulent dire que deux personnes
      peuvent déjà avoir deux comptes pour le même numéro selon la façon dont
      elles l'ont tapé — c'est précisément le défaut que
      `shared/identite/numeros.json` existe pour empêcher. Une colonne
      générée avec un index unique serait le remède ; elle demande d'abord de
      nettoyer les valeurs à quatre et cinq caractères, qui s'y heurteraient.
- [x] **5. Trois appareils par compte.** Migration `0055`, route
      `POST /auth/appareil`, annonce à chaque ouverture cóté APK.

      **Pourquoi le plafond existe** : l'APK circule par Bluetooth et par
      Xender — c'est le mode de distribution **choisi** — donc un compte
      payé se partage entre dix personnes sans aucune compétence technique.
      C'est la seule fuite de revenu du produit qui ne demande rien à
      personne. Trois laissent passer un usage normal (le téléphone, celui du
      conjoint, la tablette de l'enfant) et arrêtent le partage de classe.

      *Ce n'est pas une protection contre quelqu'un de déterminé* :
      l'identifiant est posé par le client, donc falsifiable par qui
      décompile l'APK. C'est une friction, dimensionnée pour ça.

      ⚠ **La note du 28/10 disait « le plus ancien sort ». C'était faux**, et
      c'était précisément le point délicat qu'elle nommait elle-même.

      `SecureStore.deviceId()` vit dans le magasin chiffré d'Android, et cet
      identifiant se perd dans **trois cas ordinaires** qui n'ont rien d'une
      fraude : une réinstallation — fréquente ici, puisqu'on se repasse l'APK
      et qu'on réinstalle pour « mettre à jour » — une restauration de
      sauvegarde, et `resetOnError: true`, qui efface un magasin abîmé plutôt
      que de laisser l'application ne plus démarrer du tout. *C'est écrit
      dans `secure_store.dart` depuis le 25/09, et c'est ce qui a mis la
      puce à l'oreille.*

      Dans les trois cas, l'appareil revient avec un identifiant **neuf**.
      Évincer « le plus ancien » ferait donc perdre à l'abonné son vrai
      second téléphone au profit d'un fantôme — et **trois réinstallations
      suffiraient à l'enfermer dehors de son propre compte payé.**

      On évince donc **le moins récemment vu**. Les identifiants abandonnés
      partent d'eux-mêmes : ils cessent d'être vus à l'instant où ils sont
      perdus, tandis qu'un appareil réellement utilisé se signale à chaque
      ouverture. La réinstallation ne coûte alors rien.

      **Trois autres décisions, chacune contre une panne qui ne lève rien :**

      1. **noter, compter et évincer tiennent dans une seule fonction.** En
         trois requêtes, deux ouvertures simultanées compteraient trois
         toutes les deux, aucune n'évincerait, et le compte en aurait cinq.
         Un plafond qui se franchit en ouvrant l'application deux fois n'est
         pas un plafond — et c'est la première chose que tente quelqu'un qui
         partage son compte ;
      2. **la visite est notée avant l'éviction.** Dans l'autre ordre,
         l'appareil qui vient d'ouvrir porte encore sa vieille date et se
         fait sortir **par son propre appel** : il se déconnecterait à chaque
         lancement ;
      3. **une panne laisse entrer.** Le sens du refus est l'inverse de celui
         du limiteur de débit du point 4, et les deux sont justes : là-bas
         une panne ouvrait une porte, ici elle fermerait l'application à
         quelqu'un qui a payé.

      **L'annonce passe par toutes les portes** — la restauration au
      lancement et les quatre connexions. Ne la poser que sur `login`
      laisserait un appareil évincé servir indéfiniment, puisqu'un téléphone
      déjà connecté ne repasse jamais par la connexion.

      *Deux gardes du dépôt ont attrapé ce travail, et les deux avaient
      raison :*

      * `fonctions-fermees.test.ts` a refusé ma première version, qui lisait
        `auth.uid()` et devait donc être ouverte à `authenticated`. L'exception
        n'était pas nécessaire : le Worker vérifie déjà le jeton, donc la
        fonction prend le compte en paramètre et reste fermée aux trois
        rôles. **Meilleur dans les deux sens** — aucun client ne peut
        l'appeler, et personne ne peut donc évincer les appareils d'un autre
        en y poussant trois fantômes ;
      * `roles-appelants.test.ts` a ensuite accusé la migration corrigée —
        **à tort** : il lisait `auth.uid()` dans le commentaire qui explique
        pourquoi elle ne l'utilise plus. **Cinquième fois** dans ce dépôt
        qu'un garde lit sa propre justification. Il retire maintenant les
        commentaires, et il a été recassé pour vérifier qu'il attrape encore
        un vrai `auth.uid()`.

      *Le site n'est pas compté* : un navigateur n'a pas d'identifiant stable
      qu'on ne puisse pas effacer, et le plafond vise le partage de l'APK. La
      route est générique, le site pourra s'y joindre si besoin.

### Fournée B bis — une seule forme de numéro *(demandé le 28/10)*

> « Le seul format autorisé : `620 12 12 12`, 9 chiffres. Le `+224` est
> ajouté par défaut au début, et le champ sépare par des espaces. »

**La règle est maintenant écrite une fois**, dans
`shared/identite/numeros.json` (`affichage`), que les deux clients lisent dans
leurs épreuves : préfixe `+224`, groupage `3+2+2+2`, et `620 12 12 12` comme
exemple de référence. La recopier dans chaque champ l'aurait fait diverger au
premier changement.

- [x] **La colonne ne porte plus que neuf chiffres.** Migration `0054` :
      normalisation des lignes récupérables, contrainte
      `profiles_phone_national` (`^[0-9]{9}$`), et **index unique** — la
      colonne n'en avait aucun, donc deux comptes pouvaient porter le même
      numéro.

      *Vérifié avant d'écrire, par deux sondes en lecture seule* : 44 lignes
      sur 55 se normalisent, et la normalisation ne crée **aucun doublon** —
      zéro sur la valeur brute, zéro après. Sans cette mesure, l'index unique
      aurait fait échouer la migration entière.

      ⚠ **Onze lignes ne se normalisent pas** et restent telles quelles :
      quatre et cinq chiffres, ou dix et onze sans indicatif reconnaissable.
      Ce sont des comptes d'essai (« Yy7 », « 77 », « Kjjj ») et il n'existe
      aucun numéro correct à en déduire. La contrainte est donc `not valid` :
      les nouvelles lignes et **les modifications** sont vérifiées, les
      anciennes non. *Conséquence à connaître : ces onze comptes ne pourront
      plus modifier leur profil tant que leur numéro n'est pas corrigé.*
- [x] **Les deux écritures qui produisaient le désordre, corrigées.**
      `/account/provision` (le chemin de l'APK) et le `register` du site
      écrivaient le numéro **tel que le client l'envoyait** — avec indicatif,
      avec espaces. C'est de là que venaient les sept formes.

      La contrainte seule n'aurait pas suffi : un client qui envoie
      `+224 620 12 12 12` aurait reçu un refus de contrainte, c'est-à-dire un
      500 illisible, là où la bonne réponse est de ranger le numéro.
- [x] **Le champ de l'APK affiche `620 12 12 12`.** Il montrait neuf chiffres
      collés. Un `ChampNumero` dédié habille à la frappe et **rend les
      chiffres** à la réponse : l'affichage ne doit jamais atteindre la base.
- [x] **Le champ du site rend les chiffres lui aussi.** Il gardait le texte
      habillé — espaces compris — dans la réponse du parcours.

#### ⚠ Un neuvième chiffre qui n'entrait pas

Trouvé en comptant, pas en cliquant. Les deux champs du site étaient bornés à
`maxLength={11}`, sur un commentaire qui disait « neuf chiffres et **deux**
espaces ».

Le groupage `3+2+2+2` en porte **trois** : `620 12 12 12` fait **douze**
caractères. Et comme le champ affiche la forme groupée, le navigateur compare
`maxLength` à la chaîne habillée — la saisie se bloquait donc sur
« 620 12 12 1 ».

**Le neuvième chiffre ne rentrait pas, et rien à l'écran ne disait pourquoi.**
On appuie, il ne se passe rien, on recommence. C'est le défaut introduit par
la fournée B (point 3) le matin même, et il rendait l'inscription et la
connexion impossibles depuis le site.

#### Le « +224 » manquait à la connexion

Trouvé en **regardant l'écran**, pas en lisant le code. Le parcours
d'inscription affichait le préfixe depuis toujours ; la page de connexion se
contentait de l'écrire dans son indication — « 9 chiffres, sans l'indicatif ».

Deux écrans qui demandent la même chose de deux façons, et celui qui ne montre
rien invite à coller un numéro complet. Ce n'est pas théorique : c'est la
forme la plus répandue des sept retrouvées dans `profiles.phone`.

Les deux champs sont maintenant identiques — pastille `+224`, habillage à la
frappe, douze caractères — et une épreuve le vérifie **sur les deux à la
fois** : garder un seul écran sous contrôle était précisément comment l'écart
est né.

#### Une épreuve retirée parce qu'elle ne pouvait pas échouer

Deux versions d'un contrôle sur la **position du curseur** — par `enterText`
puis par `updateEditingValue` — étaient vertes **avec le code cassé** :
`EditableText` réconcilie la sélection lui-même, donc la différence n'est pas
observable à ce niveau. Vérifié dans les deux sens en cassant le code exprès.

Elles ont été **retirées**, et la raison est écrite à leur place. Un contrôle
qui ne peut pas échouer est pire que pas de contrôle : on cesse de regarder.

### Fournée C — l'inscription, allégée

*Les quatre retouches portent sur les spécifications **maîtresses** de
`shared/onboarding/`, jamais sur les copies des clients : `sync.mjs` les
recopie, donc une retouche cóté client est annulée sans un mot à la prochaine
synchronisation.*

- [x] **6. Le primaire n'a plus d'étape « matières ».** Il enseigne tout :
      lui faire cocher une liste fermée, c'est lui demander de décrire par
      énumération ce dont la réponse est « toutes ».

      **La forme de la condition est le seul point délicat**, et elle se
      décide sur un cas : un professeur qui fait *primaire **et** collège*
      enseigne bien des matières — au collège. « Cacher si le primaire est
      coché » l'aurait privé de les déclarer, et il serait devenu introuvable
      dans toute recherche par matière, **sans message et sans rien à
      l'écran**. La condition dit donc « montrer dès qu'un cycle autre que le
      primaire est coché » — ce que `showIf` savait déjà exprimer : aucun
      opérateur ajouté, aucun client touché.
- [x] **7. La page 11 du professeur**, supprimée — « Quels jours êtes-vous en
      direct ? ».

      *Le numéro était ambigu et a été tranché avec vous : deux étapes du
      parcours sont conditionnelles, donc la 11ᵉ affichée dépend des
      réponses — trois écrans différents pouvaient la porter.*

      ⚠ **Ce qui se perd, et ce n'est pas rien** : `signup_completion.dart`
      était le **seul** écrivain de `live_days` et `live_sessions_per_week`,
      l'éditeur de profil ne les proposant pas. Un professeur inscrit après
      le 28/10 n'a donc **aucun moyen** de les renseigner, et la phrase
      « ses directs » de sa fiche publique — posée tout en haut, décrite dans
      le code comme « la raison pour laquelle une famille suit un professeur
      plutôt qu'un autre » — restera vide pour toujours.

      Rien ne casse : la fiche n'affiche rien quand il n'y a rien à dire,
      parce que l'étape était déjà facultative. C'est exactement ce qui rend
      la perte invisible, et pourquoi elle est écrite dans l'épreuve.

      *Ce qui la compense en partie* : depuis la fournée E, un professeur pose
      des **séances datées** dans « Direct ». Une séance programmée est un
      fait ; « je suis en direct le lundi » était une déclaration. **À
      trancher** : rendre les jours de direct modifiables dans l'éditeur de
      profil, ou les laisser partir.
- [x] **8. La page de paiement, retirée des quatre parcours.** C'était la
      **dernière** page des quatre — professeur, parent, élève et
      établissement — donc la demande de « la dernière page des trois
      profils » et celle de « la page de paiement » désignaient le même
      écran. Les quatre sont traités, puisque la règle est la même partout.

      **La raison de fond tient en une ligne : rien n'était encaissé.**
      `profiles.pending_plan` porte le commentaire « formule choisie à
      l'inscription et pas encore payée », et les droits viennent de `plan`,
      qu'aucun code n'écrit. L'écran demandait donc un choix entre 50 000 et
      200 000 GNF qu'il ne pouvait pas honorer, juste avant d'entrer.

      ⚠ *Ce qui se perd* : l'intention déclarée. On ne sait plus, à
      l'inscription, quelle formule la personne aurait prise — c'était un
      signal commercial, et le seul usage de `pending_plan`. Le rendu
      `plan_select` reste en place dans les deux clients : rien ne l'appelle,
      et le jour où un paiement sera branché il n'y aura rien à réécrire.

      *Un garde existant disait l'inverse*, et il a été **réécrit, pas
      supprimé** : « l'offre arrive en dernier et ne bloque personne » gardait
      la bonne règle — s'inscrire ne coûte rien — sous sa forme du 24/09, où
      c'était le « Rester au gratuit » obligatoire qui empêchait le péage.
      L'épreuve est maintenant plus forte : il n'y a plus de refus à
      vérifier, puisqu'il n'y a plus rien à refuser.

#### Onze épreuves sont tombées, et l'une d'elles tenait une vraie panne

Retirer deux écrans d'un parcours en a fait tomber **onze** dans quatre
fichiers. Aucune n'a été effacée en silence : chacune gardait une décision qui
vient d'être renversée, et une décision renversée s'écrit.

**La seule qui annonçait un défaut réel** : « TEACHER : les matières et
niveaux déclarés sont enregistrés ». Un professeur du primaire ne voit plus
l'étape des matières — et pour la base, « sauter l'étape » et « n'avoir
aucune matière » sont la même chose. Sans rattrapage il aurait été **inscrit,
visible, et introuvable** :

| Ce qui aurait cassé | Ce qu'on aurait vu |
|---|---|
| sa fiche dans la liste des familles | une ligne de matières vide |
| son onglet d'offres (`offersInSubjects`) | vide |
| toute recherche par matière | il n'y figure pas |

Trois pannes, **aucune erreur, aucun message**. `signup_completion` remplit
désormais les matières des cycles choisis quand la réponse est absente — en
lisant `onboardingOptionsProvider('subjects')`, c'est-à-dire **la liste exacte
que l'étape aurait proposée**. Recopier ici une liste de matières du primaire
aurait fait une seconde vérité, qui aurait divergé au premier ajout en
back-office. Une épreuve force le cas et a été vérifiée en retirant le
rattrapage.

**Trois lectures devenues mortes**, signalées par un garde qui refuse une clé
lue sans parcours qui l'écrive : `live_days`, `live_sessions_per_week` et
`subscription`. Une clé que personne n'écrit rend toujours `null`, **sans
erreur** — c'est le genre de ligne qu'on garde des mois en croyant qu'elle
agit. `rememberPlanChoice` est partie avec elles ; `AuthRepository` garde le
chemin d'écriture pour le jour où un paiement sera branché.

**Deux pertes de copie**, nommées pour qu'on puisse les reprendre : les trois
arguments de vente écrits profil par profil (`highlight`), et la borne
« entre 1 et 7 séances » — celle-là reste **posée en base** (0038,
`between 1 and 7`), donc elle vaut toujours pour tout ce qui écrit la colonne.

#### ⚠ Trouvé au passage : le site et l'APK ne font pas la même chose

Indépendant de cette fournée, et antérieur à elle.

À l'inscription **mobile**, `attachTeacherProfile` écrit `teacher_subjects` et
`teacher_levels`. À l'inscription **web**, `register()` crée la ligne
`teachers` et **n'écrit ni l'une ni l'autre** : la réponse `subject_ids` du
parcours est recueillie puis jetée. Un professeur inscrit sur le site démarre
donc sans aucune matière et doit les redire dans `/profil/compétences`, qu'il
atteint depuis son dossier.

C'est exactement ce que le commentaire de `App.tsx` décrit pour un autre
champ : « même questionnaire, deux résultats selon la porte d'entrée ».

**Corrigé le 28/10.** Le site appelle désormais `competences.declarer` à la fin
du parcours, avec chaque matière croisée avec les classes déclarées — le même
produit croisé que le téléphone, puisque le parcours pose deux listes à plat
et ne demande pas « quelles classes pour quelle matière ».

Un échec de cet appel **ne fait pas échouer l'inscription** : le compte vient
d'être créé, et laisser l'erreur remonter ferait croire le contraire — la
personne recommencerait, pour se heurter à « ce numéro a déjà un compte ».
L'état de repli est celui d'avant : déclarer depuis son dossier.

⚠ **Ce qui reste ouvert** : un professeur **du primaire seul** ne voit plus
l'étape des matières, donc `subject_ids` est vide et rien ne part. Le
téléphone remplit alors toutes les matières du cycle ; le site ne le peut pas,
`api.subjects()` ne rendant ni cycle ni groupe. **À trancher** : rendre les
cycles dans `/subjects`, ou faire passer le site par `/account/provision`
comme l'APK.

### Fournée D — le mot de passe oublié

- [x] **9. Rétablir un mot de passe**, par courriel. Route
      `POST /auth/mot-de-passe/oublie`, lien sur la page de connexion.

      **Ce n'est pas la réinitialisation de Supabase**, et ce ne pouvait pas
      l'être : un compte de ce produit est un **numéro**, et son adresse
      Supabase est synthétique — `620121212@telephone.eduquali.gn`, un
      domaine qui n'existe pas. `resetPasswordForEmail` aurait envoyé dans le
      vide, et rien ne l'aurait signalé.

      On réutilise donc ce qui marche depuis le 24/10 : un mot de passe
      provisoire posé avec la clé de service, envoyé à l'adresse **réelle** du
      profil quand il y en a une.

      ⚠ **La limite est dite, pas cachée.** « Beaucoup de professeurs
      guinéens n'ont pas d'adresse courriel, et ceux qui en ont une la
      consultent rarement » — c'est écrit dans la route d'invitation d'école,
      et `profiles.email` est nullable. Un écran qui dirait « courriel
      envoyé » dans tous les cas ferait attendre la majorité des gens devant
      une boîte vide, **en croyant que la faute est de leur côté**.

      Quatre réponses distinctes, parce qu'elles demandent quatre gestes
      différents :

      | État | Ce que la personne doit faire |
      |---|---|
      | `envoye` | aller voir sa boîte |
      | `aucun-courriel` | écrire au support : rien ne viendra |
      | `non-configure` | écrire aussi — mais c'est **notre** panne |
      | `envoi-echoue` | appeler vite |

      **Le dernier est le pire, et le plus facile à manquer** : le mot de
      passe est changé **avant** l'envoi, donc un envoi raté laisse la
      personne dehors pour de bon — l'ancien ne marche plus, le nouveau n'est
      arrivé nulle part. Le serveur rend 502 et l'écran le dit en toutes
      lettres.

      **Trois par dix minutes**, contre douze par minute pour la vérification
      de numéro : les deux routes n'ont pas le même pouvoir de nuisance.
      Chaque appel réussi **change le mot de passe de quelqu'un**, donc
      répété il sert à empêcher une personne d'entrer et à inonder sa boîte.
      Le compteur porte un préfixe `oubli:` — partagé avec
      `/auth/numero-libre`, taper son numéro dans le formulaire d'inscription
      (qui interroge à chaque frappe) épuiserait le quota de la récupération
      avant qu'on en ait besoin.

      *Un numéro inconnu répond comme un compte sans adresse : c'est la seule
      chose que cette route cache, et elle la cache parce qu'un message
      différent en ferait un second annuaire — celui-là non limitable aussi
      finement, puisque chaque appel réussi coûte un courriel.*

      ⚠ **Rien ne part tant que `MAIL_FROM` n'est pas posé** sur le Worker.
      La route répond alors `non-configure`, et l'écran dit que ce n'est pas
      le compte de la personne qui est en cause. Tout est prêt ; il manque un
      secret.

      ⚠ **Le SMS reste à ouvrir**, et c'est le vrai chemin pour ce public :
      aucun opérateur n'est raccordé, et `gabaritInvitationSms` existe déjà
      sans destinataire.

### Fournée E — les formulaires

- [x] **10. Date et créneau : deux champs libres.** Sur le site, un seul écran
      les demandait — `LiveCourseForm`. Les six boutons « Semaine 18 h –
      19 h 30 » sont remplacés par une **date** et une **heure**, et une liste
      des séances posées.

      **La colonne n'a pas changé.** `live_courses.slot_ids` reste un tableau
      de chaînes, et trois formes y cohabitent désormais sans migration :
      `WD_18` *(avant le 25/10 — tous les jours de la plage)*, `MON:WD_18`
      *(un jour, chaque semaine)*, et `2026-11-03T18:30` *(une séance, ce
      jour-là)*. Les cours déjà publiés continuent de se générer.

      **Trois refus ajoutés, et les trois évitent un état normal à la place
      d'une erreur** : une date passée, une date au-delà de l'horizon, et une
      date qui n'existe pas — *le 31 février s'écrit sans faute, et `Date.UTC`
      le reporte au 3 mars sans rien dire*. Dans les trois cas, le cours
      s'écrivait et **aucune séance n'était générée** : `occurrencesFor` écarte
      le passé en silence, à raison, puisque personne ne lit un générateur. Le
      professeur aurait vu « cours publié » et rien d'autre. `refusDuCreneau`
      rend donc un motif par cas, et non un « Créneau inconnu » qui envoie
      chercher une faute de frappe.

      **`horizonDays` vit dans `shared/scheduling/slots.json`**, pas dans le
      serveur : le champ `max` du formulaire doit poser la même limite, sinon
      il accepte une date que le serveur refuse — un refus après le clic. Et
      `sync.mjs` refuse désormais une source qui ne la porte pas, parce
      qu'absente le serveur comparerait à `NaN` et refuserait **toute** date,
      demain compris.

      **Le plafond s'est dédoublé** : douze créneaux dans le tableau, mais
      **quatre récurrences** au plus. Un seul chiffre aurait obligé à choisir
      entre interdire un mois de dates et autoriser douze plages
      hebdomadaires — soit jusqu'à soixante séances par semaine.

      ⚠ **Ce qui se perd, et c'est une perte, pas un nettoyage** : un bouton
      valait une **récurrence**, regarnie par le cron pour un mois d'avance.
      Une date écrite vaut **une** séance. Un professeur qui veut tenir chaque
      mardi jusqu'aux examens pose ses dates une par une et revient quand les
      douze sont passées. La récurrence à heure libre — « chaque mardi à
      16 h 30 » — demanderait une quatrième forme de créneau. À décider.

      *Le mobile demande encore ses créneaux dans la liste fermée. Il envoie
      la forme composée, que le serveur sert toujours : rien n'est cassé, et
      les deux champs libres y passeront avec le point 16.*

      **Et une épreuve a failli ne rien vérifier.** `new Date('2026-11-03T18:30')`
      — sans fuseau écrit — est lu dans le fuseau **de la machine**, donc le
      cours ne commencerait pas à l'heure annoncée selon où se trouve le
      professeur. Les deux épreuves écrites pour l'empêcher comparaient à une
      valeur en dur — et cette machine tourne en **UTC**, où la mauvaise
      implémentation rend exactement la même chose. Vérifié en cassant le
      code : les huit épreuves du site passaient quand même. Régler le fuseau
      de l'extérieur ne marche pas non plus ici — `TZ=… npx` n'atteint pas le
      processus, `process.env.TZ` y vaut `undefined`. Les deux épreuves
      déplacent donc l'horloge elles-mêmes, **et vérifient d'abord que le
      fuseau a pris**. Sans ce témoin, elles redeviendraient vertes en ne
      regardant rien.
- [x] **11. Le formulaire de cours.** « De quoi parle ce cours ? » retiré —
      un champ libre de quatre mille signes, facultatif, au milieu d'un
      formulaire qu'on remplit debout. L'état part avec lui : `noUnusedLocals`
      est à `true`, donc un `setDescription` que personne n'appelle **empêche
      la compilation**. *Perte nommée : un direct lancé depuis cet écran n'a
      plus de résumé — `description` partait aussi vers `direct.immediat`.*

      **Le chapitre devient facultatif**, et le serveur n'a pas bougé : il
      exige au moins un chapitre (`coursVideoSchema`, `.min(1)`) et il a
      raison, c'est le chapitre qui porte les vidéos — un cours sans chapitre
      n'aurait **nulle part où déposer un fichier**. Quand aucun nom n'est
      écrit, le client en envoie **un, au titre du cours**. C'est ce que
      « facultatif » veut dire ici : la personne n'y pense pas, la structure
      existe quand même.
- [x] **12. Le sous-texte « la ligne la mieux payée »**, effacé — et aux
      **deux** endroits où il était, l'onglet et la rangée du tableau de bord
      qui y mène. Le retirer d'un seul aurait laissé la promesse à l'entrée et
      plus rien derrière.

      C'était un argument de **vente** sur un écran de **gestion** : le
      professeur y est déjà, et ce qu'il vient chercher est juste en dessous.
      Et il promettait une fourchette que ses propres offres démentent,
      puisque c'est **lui** qui fixe son tarif. La rangée du tableau de bord
      dit maintenant ce qu'elle fait : « Vous fixez votre tarif, la famille
      demande, vous acceptez. »

### Fournée F — la caméra et le micro

- [x] **13. La caméra et le micro, ouverts — dans le dépôt.**
      L'erreur rapportée était précise et ce n'était **pas** un oubli de code :
      `Permissions policy violation: microphone is not allowed in this
      document`. C'est l'en-tête `Permissions-Policy` servi par Cloudflare
      Pages qui refusait, **avant** que le navigateur demande quoi que ce
      soit. Une liste vide — `microphone=()` — n'est pas « par défaut »,
      c'est une interdiction.

      `public/_headers` sert maintenant `microphone=(self), camera=(self)`.
      `(self)` et non `*` : la page peut demander, une iframe tierce non — ce
      site intègre un lecteur vidéo et un paiement par redirection.
      `geolocation` reste fermée : rien ne la demande, et une permission
      ouverte qui ne sert à personne finit par être affichée sans raison.

      `entetes.test.ts` garde les deux formes du défaut : l'en-tête absent —
      un commentaire indenté dans le bloc avait déjà fait disparaître **trois
      en-têtes sur cinq**, sans message — et l'en-tête présent qui interdit ce
      dont le produit a besoin.

      ⚠ **En ligne, le refus est toujours là.** Mesuré le 28/10 :

      ```
      $ curl -I https://eduquali.pages.dev
      permissions-policy: geolocation=(), microphone=(), camera=()
      ```

      Un fichier `_headers` ne vaut qu'une fois **déployé**. Tant que la
      commande Pages n'est pas passée, un cours en direct reste impossible
      depuis le site, et le symptome sera identique à celui d'avant la
      correction.

### Fournée G — l'assistant

- [x] **14. Le visuel du chatbot.** Le fil vivait dans une carte blanche à
      contour, posée dans une colonne de 720 points avec ses marges : un
      rectangle de conversation **dans** une page. Un cadre dit « ceci est
      une partie de l'écran » ; quand c'est **tout** l'écran, il ne délimite
      rien.

      Partent : le cadre, le trait au-dessus de la saisie, et surtout les
      **deux avatars et deux étiquettes en capitales par tour** — vingt
      petits objets dans un fil de dix tours, autour de la seule chose qu'on
      vient lire. La question se reconnaît à son fond et à sa place à
      droite ; beaucoup de gens confondent deux teintes proches, personne ne
      confond la gauche et la droite.

      **Le nom du locuteur reste pour les lecteurs d'écran** (`sr-only`), et
      ce n'est pas une précaution de forme : l'alignement et le fond ne
      s'entendent pas. Sans lui, le fil se lit à voix haute comme un seul
      texte continu où la question et la réponse se confondent.

      **Le contour du champ de saisie, lui, reste.** Un `textarea` sans bord
      ne se voit pas, et c'est le seul endroit de l'écran où il faut
      comprendre « on tape ici » avant d'avoir essayé. ChatGPT et Claude le
      gardent pour la même raison. La charte interdit les ombres : c'est donc
      un trait, pas un halo.

      ⚠ **Le texte de la conversation n'a PAS été réduit**, et c'est le seul
      point de la demande qui n'est pas pris au mot. `charte.test.ts`
      l'interdit — « le texte courant n'est jamais sous 16 px » — et cette
      règle vient des conditions de lecture : téléphone modeste, plein
      soleil, souvent un élève qui lit peu. Ce qui donnait l'impression d'un
      texte trop gros, c'était le mobilier autour ; il est parti, et le reste
      de l'habillage descend à `etiquette`. **À trancher si l'impression
      demeure.**

      **Plein écran sans devenir illisible** : la colonne et les marges de
      `.screen` sautent, mais le remplissage recentre les tours sur 720
      points. La zone qui défile, elle, reste pleine largeur — c'est elle qui
      porte la barre de défilement, et une barre au milieu de l'écran se
      remarque.

      **Rien de tout cela n'est porté par `.chat__room`**, que la messagerie
      entre personnes partage : là, le fil a un voisin — la liste des
      groupes — dont il faut bien le séparer. `assistant.test.ts` tient les
      deux bouts : ce que l'assistant retire, **et** ce que la messagerie
      garde. Les trois gardes ont été cassés exprès pour vérifier qu'ils
      tombent.

      **Regardé pour de vrai**, pas seulement compilé : banc d'essai rendu au
      navigateur, téléphone 390 et bureau 900, les deux thèmes. Les bordures
      retirées sont **mesurées** et non jugées à l'œil — un trait de 1 point
      en `ligne` pâle ressemble à de l'anti-aliasing sur une capture. Les six
      contrastes de l'écran calculés : de 3,10:1 (le bord du champ, seuil 3)
      à 17,09:1 (le texte en Tableau).

### Fournée H — les revenus, et le mobile

- [x] **15. Les revenus, répartis.** Les chiffres au tableau de bord, le
      geste au profil, l'onglet supprimé.

      **La rangée du tableau de bord était déjà là, et elle était fausse.**
      Elle portait « direct / vidéo / à retirer », soit **deux questions
      différentes** dans une même rangée : d'où vient l'argent, et combien on
      peut en sortir. Les deux premiers s'additionnent, le troisième non, et
      trois nombres alignés invitent à les lire comme une somme. Désormais
      les **trois sources** — direct, vidéo, contrats — qui s'additionnent
      vraiment, et le disponible au-dessus, seul, parce que c'est le seul
      chiffre sur lequel on peut agir.

      **Le bouton porte la somme** : « Retirer 1 240 000 GNF » et non
      « Retirer des fonds ». C'est la règle maison pour tout ce qui déplace
      de l'argent, et elle répond avant le clic à la seule question qu'on se
      pose. Trois états écrits plutôt qu'un bouton gris : demande en cours,
      solde sous le minimum, solde retirable. Et quand la lecture échoue, le
      bloc ne s'affiche **pas** — un « 0 GNF » serait une réponse, et la
      mauvaise.

      **La route `/revenus` reste.** Elle porte l'historique, le minimum et
      le formulaire ; ce qui change, c'est par où l'on entre. Elle reçoit une
      flèche de retour : tant que c'était un onglet, on en sortait par un
      autre onglet.

      *Deux gardes ont attrapé ce changement, et l'un des deux était
      lui-même faux :*

      1. **`navigation.test.ts`** exigeait un onglet pour chacun des sept
         écrans du 11/10. La règle qu'il garde n'a jamais été « un onglet par
         écran » mais « aucune route sans porte » : l'épreuve est donc
         **déplacée**, pas supprimée. Elle vérifie maintenant que l'onglet est
         bien parti, que le profil **et** le tableau de bord mènent à
         `/revenus`, et que la somme est dans le bouton.
      2. **`layout.test.ts`** refusait un montant long dans un bandeau — et
         il a accusé du code correct. Son motif lisait
         `stats={` … premier `]}`, ce qui ne marche pas sur le bandeau
         conditionnel du tableau de bord (`argent.data ? […] : undefined`),
         qui n'a aucun `]}`. Le motif traversait **quatre cents lignes** et
         s'arrêtait sur le bandeau suivant : le garde lisait la moitié de
         l'écran en croyant lire un bandeau, et passait par chance depuis des
         semaines. Réécrit avec un compteur d'accolades, puis cassé exprès
         pour vérifier qu'il attrape toujours un vrai montant long.
- [x] **16. « Direct » a pris la place d'« Agenda » dans l'APK.**

      La page existait déjà : `LiveGridPage`, servie sous `/direct`, avec sa
      section « Mes séances » en tête — la même que le site sert sous
      l'onglet « Direct ». Rien à écrire, donc, sinon l'amener dans la barre.

      Les deux onglets montraient des séances, et c'est ce qui rendait le
      choix difficile. Ce ne sont pas les mêmes : l'**agenda** liste les cours
      à domicile déjà vendus — un rendez-vous par élève, qu'on consulte pour
      savoir où aller ; le **direct** est la grille des cours en ligne, là où
      le professeur ouvre sa salle et vend ses places. Le second se regarde
      tous les jours, le premier quand on a un rendez-vous.

      **Trois détails qui auraient fait des pannes silencieuses :**

      1. `/direct` est **hors de la coquille**. Y mener depuis un onglet
         aurait fait disparaître la barre du bas — un onglet qui efface les
         autres onglets ressemble à une sortie de l'application. Un chemin
         à part, `/teacher/direct`, sert la même page **dans** la coquille.
      2. **La cloche des notifications.** `GradientHero` la porte, et ne
         l'affiche que sur un onglet ; `LiveGridPage` avait une `AppBar`
         ordinaire. Devenue onglet telle quelle, elle aurait laissé un
         professeur posé dessus **sans aucun moyen d'atteindre ses
         notifications**. `bandeau_constant_test` l'a attrapée avant qu'on la
         voie. La page porte maintenant l'en-tête commune, et c'est
         `Navigator.canPop` — pas un drapeau — qui décide de la flèche de
         retour : vraie quand on a poussé la page publique, fausse sous la
         coquille. La même condition allume la cloche, donc les deux
         décisions tombent ensemble.
      3. **L'agenda sort de la coquille avec son onglet.** `CalendarPage` n'a
         pas de `Scaffold` à elle — la coquille de la **famille** l'affiche
         comme onglet, et un `Scaffold` intérieur y empilerait deux barres de
         titre. C'est donc la route qui l'habille d'un titre et d'une flèche.
         Laissée dans la coquille, elle aurait allumé « Accueil », qui est
         faux.

      **L'agenda de la famille n'a pas bougé**, et ce n'est pas un oubli :
      c'est sa raison d'ouvrir l'application — les séances de son enfant. Le
      lui retirer serait une autre décision, que personne n'a demandée.

      `direct_remplace_agenda_test.dart` garde les deux bouts : « Direct »
      dans la barre, l'agenda atteignable depuis le profil, et `CalendarPage`
      toujours sans `Scaffold` à elle.

---

## Lot 10 — Un cours peut enfin sortir du téléphone *(27/10)*

### Le défaut le plus coûteux du produit

`videoCoursesRepository.create()` écrivait **uniquement dans la base locale**,
avec les chemins des fichiers sur l'appareil. Aucun appel réseau.

Donc **un cours publié depuis le téléphone n'existait que sur ce
téléphone** : aucune famille ne le voyait, personne ne pouvait l'acheter, et
son auteur ne le retrouvait pas — son catalogue lit le serveur.

Mesuré en base avant la correction : **25 éléments de cours, aucun avec un
fichier. 3 cours publiés, aucune bande-annonce prête.** Les 25 venaient du
**site**, qui avait les trois appels depuis le début. Et c'est l'APK qui
circule de main en main, pas le site : les gens qui ont le produit ne
pouvaient pas le remplir.

- [x] **`cours_video_api.dart`** — les trois étapes du site, portées sur le
      téléphone : `POST /courses` (le cours et ses chapitres, en `DRAFT`),
      `POST /courses/items` (une adresse de dépôt de 30 min), le dépôt
      **direct au stockage**, puis `POST /courses/items/:id/uploaded`.
- [x] **L'ordre est tenu, et gardé.** Publier avant le dépôt mettrait un cours
      **en vente et vide** — et c'est l'erreur naturelle, parce que
      « publier » se lit comme la dernière chose à coder. Le serveur crée en
      brouillon, la mise en vente est le dernier geste, et
      `publication_sur_le_serveur_test` compare les positions.
- [x] **L'avancement à l'écran.** Un envoi de 400 Mo sur une connexion
      guinéenne ressemble à un écran figé — et ce qu'on fait devant un écran
      figé, c'est le quitter, ce qui **interrompt l'envoi**.
- [x] **L'étape qu'on oublie**, nommée : sans la confirmation finale, le
      fichier est dans le stockage, l'élément reste `PENDING_UPLOAD`, le
      découpage de la bande-annonce ne part jamais, et **le cours se vend sans
      que rien ne soit lisible** — sans aucune erreur, nulle part.
- [x] **Un `Dio` neuf pour le dépôt.** L'adresse est signée et porte son
      autorisation dans ses paramètres ; y ajouter notre en-tête
      `Authorization` fait refuser la requête par le stockage, qui calcule sa
      signature **sur les en-têtes**. C'est l'erreur que tout le monde fait
      une fois, et elle rend un 403 qui ressemble à un problème de droits.
- [x] **Trois refus avant l'envoi** : trop lourd (« découpez-la en deux
      chapitres »), format inconnu, fichier vide. Le serveur refuserait aussi,
      mais **après** que la personne a attendu.

**Ce qui reste local, et pourquoi** : `create()` et `writeChapters()` existent
toujours — le lecteur et le cache lisent ces tables. Elles ne sont plus le
chemin de publication, et le garde vérifie que l'écran ne les rappelle pas :
sans lui, quelqu'un les rebranche et le défaut revient **en silence**.

### Djomy : testé sur votre bac à sable, et la réponse est non

`scripts/probe-djomy-payout.mjs`, en **lecture seule** — un versement est une
écriture, et le découvrir en l'essayant mélangerait « l'API existe » et
« j'ai déplacé de l'argent ».

L'API répond avec un oracle utilisable : un chemin qui existe dit « Request
method 'GET' is not supported », un chemin absent dit « No static resource ».
Calibré sur `/v1/auth` et `/v1/payments`, puis trente noms essayés.

| Ce qui existe | Ce qui n'existe pas |
|---|---|
| `/v1/auth`, `/v1/payments` (liste **et** encaissement), `/v1/payments/gateway`, `/v1/links` | payout, payouts, disbursement, transfer, withdraw, withdrawal, cashout, settlement, beneficiaries, balance, wallet, refund |

> # ⚠ CETTE CONCLUSION ÉTAIT FAUSSE — corrigée le 30/10
>
> **Les versements sortants existent.** `POST /v1/payout-orders`, et avec eux
> `GET /v1/payout-orders/{id}`, `/payout-items`, et un `retry` par élément.
>
> La sonde ci-dessus a essayé trente **noms de chemins** — payout, payouts,
> disbursement, transfer… — et jamais `payout-orders`. **Deviner des noms de
> chemins n'est pas découvrir une API.**
>
> La spécification complète était publiée tout ce temps à
> `developers.djomy.africa/documentation/openapi-partner.json`, nommée dans
> l'attribut `<redoc spec-url>` de la page de documentation. Un `grep` sur le
> source de la page l'aurait donnée le 27/10.
>
> *Ce qui reste vrai du paragraphe ci-dessous : les questions 2 et 3, et le
> fait qu'aucun paiement n'a jamais été créé chez Djomy.*

**Aucun versement sortant.** Les professeurs ne peuvent pas être payés par
l'API avec ce compte. Trois questions à leur poser, et la première décide
d'une fonctionnalité entière :

1. ~~**votre API verse-t-elle vers Orange Money et MTN**~~ — **répondu le
   30/10 : oui.** Voir la section « Ce que le bac à sable a dit » plus bas ;
2. **le webhook est-il signé avec un secret distinct du `client_secret` ?**
   `DJOMY_WEBHOOK_SECRET` n'est pas posé et le code **retombe en silence** sur
   `DJOMY_CLIENT_SECRET`. Si Djomy signe avec autre chose, tout webhook est
   rejeté en 401 et chaque achat reste `PENDING` **pour toujours**, sans
   message nulle part ;
3. **le prélèvement récurrent est-il possible ?** Sans mandat, l'engagement
   3/6/12 mois du lot 6 devient « à repayer chaque mois », ce qui n'est pas le
   même produit.

*Trouvé au passage : `/v1/links` existe et le produit ne s'en sert pas — des
liens de paiement, qui simplifieraient le parcours du site.*

**Et `/v1/payments` rend `totalElements: 0`** : pas un seul paiement n'a jamais
été créé chez Djomy, même en bac à sable. Les trois achats en base sont tous
`PENDING` avec `provider: null` — abandonnés avant d'atteindre Djomy.

### Ce que le bac à sable a dit *(30/10)*

Essais réels sur `sandbox-api.djomy.africa`, avec les clés du dépôt. **Rien
n'a été écrit dans notre base** : un achat d'essai qui laisserait une ligne
`purchases` fausserait les revenus d'un professeur.

#### Encaisser — `POST /v1/payments`

```
POST /v1/auth      → 200, jeton de 388 caractères
POST /v1/payments  → 200, transactionId, status PENDING
GET  /…/status     → 200, status FAILED
```

`FAILED` est le bon résultat : `00224620000101` est un numéro inventé, donc
Orange Money n'a aucun portefeuille à débiter. Ce qui compte, c'est que les
**trois étages répondent**.

**Et le bac à sable a donné les frais, que la documentation ne donne pas :**
sur 1 000 GNF demandés, `fees: 13` et `receivedAmount: 987`. Environ **1,3 %,
retenus sur le montant**.

#### Verser — `POST /v1/payout-orders?dryRun=true`

`dryRun` est la raison pour laquelle cet essai est allé jusqu'au POST : la
documentation annonce « 200 : Simulation calculée, rien n'a été créé », et
c'est exactement ce qui s'est produit — la liste des ordres est restée à
`totalElements: 0`.

Pour **50 000 GNF** versés à un professeur :

| | |
|---|---|
| Reçu par le professeur | 50 000 GNF |
| Frais | **505 GNF** (~1,01 %) |
| Total à payer | **50 505 GNF** |
| `isTopupRequired` | **true**, `topupAmount: 50000` |

**Trois faits qui changent le produit :**

1. **les frais s'ajoutent, ils ne se retiennent pas.** À l'entrée, 1 000
   demandés donnent 987 reçus ; à la sortie, 50 000 reçus coûtent 50 505. La
   part de 40 % doit donc absorber ~1 % de plus au versement, et **le calcul
   des revenus n'en tient compte nulle part** ;
2. **le compte doit être approvisionné d'avance.** `isTopupRequired` et les
   points d'entrée `/v1/topups` : Djomy verse depuis un solde qu'on alimente.
   Le retrait automatique n'est donc pas « brancher l'API » — il demande une
   avance de trésorerie et quelqu'un qui la surveille. **Un versement sur un
   solde vide échoue, et un retrait qui échoue en silence est le pire des
   résultats pour un professeur** ;
3. **cinq versements par ordre**, et un `retry` par élément : un lot peut
   échouer à moitié et se réparer élément par élément. C'est précisément la
   forme qu'il faut pour un versement hebdomadaire.

#### Aussi trouvé dans la spécification

* **`POST /v1/payments/{ref}/confirmOTP`** — certains moyens demandent un code
  à usage unique. Le parcours d'achat actuel ne gère pas cette étape ;
* `/v1/topups` et `/v1/topups/{id}/proof` — l'approvisionnement, avec dépôt
  d'un justificatif ;
* **notre client était déjà juste** : `toDjomyPhone` produit bien la forme
  `00224…` exigée, et `apiKeyHeader` construit le HMAC que le bac à sable
  accepte. Le 401 du premier essai venait de mon script — la spécification
  déclare `security: [{ "X-API-KEY": [], "BearerAuth": [] }]`, **un objet à
  deux clés, donc ET** ; je n'envoyais que la clé d'API.

### ⚠ Le déploiement n'a jamais abouti

`wrangler deployments list` : dernier déploiement de **code** le **24/10 à
18 h 11**. Tout ce qui suit n'est que des changements de secrets. Le projet
Pages `eduquali` : **modifié il y a 4 jours**.

Le paquet se construit sans erreur (`--dry-run`, 364 Ko compressés), donc rien
ne s'y oppose. La commande du site échouait pour une raison simple : elle
était lancée depuis `frontend/`, et `dist` est dans `frontend/web/`.

```bash
cd backend && npx wrangler deploy --env=""
cd frontend/web && npx wrangler pages deploy dist --project-name=eduquali --commit-dirty=true
```

Tant que ce n'est pas fait, `/courses` et `/tutoring/offers` rendent **500** en
production — et les migrations posées ont aggravé l'écart, puisque le code
déployé porte encore les jointures ambiguës que le dépôt a corrigées.

### Trois faux positifs du contrôleur de schéma, corrigés

Votre rapport signalait trois problèmes. Les trois étaient des erreurs du
contrôleur :

1. **la politique « en double »** — 0028 fait `drop policy if exists` deux
   lignes avant de la recréer. C'est un remplacement voulu, et la seule façon
   de corriger une politique en SQL ;
2. **118 politiques sur 119** — 0028 **cite** l'ancienne politique dans un
   commentaire, et le garde comptait les instructions écrites dans les
   commentaires ;
3. **111 index sur 112** — celui-là était de moi : j'avais mis un
   `create index` en exemple dans un commentaire de 0051.

En corrigeant, j'ai trouvé un **vrai** bogue dans ma propre correction : le
nettoyeur naïf retirait les blocs `/* */` avant les commentaires de ligne, et
un commentaire du schéma cite un chemin de fichiers avec une étoile — le motif
y voyait une ouverture de bloc et avalait `chat_groups` et `chat_messages`.
Aucun ordre de passes n'est sûr : il faut **un seul balayage**.

---

## Lot 9 — La messagerie, l'assistant, et la place du corpus *(27/10)*

*Trois demandes : la partie 1 dans l'ordre préconisé, le client IA mobile,
puis pgvector pour un RAG à venir.*

### Partie 1 — la messagerie, d'après Messenger et WhatsApp

Ce que faisait l'écran : **sonder toutes les dix secondes et redemander les
cinquante messages en entier**, plus une requête pour les profils des auteurs.
Mesuré sur la forme de la réponse : ~14,5 Ko par tour, **~87 Ko/minute** écran
ouvert — une heure de groupe coûtait environ 5 Mo pour transporter quinze fois
la même chose.

- [x] **1. Un identifiant posé par le client** (migration **0049**) — l'ack de
      WhatsApp. Sur un réseau guinéen, un délai dépassé est le **cas
      courant** : la réponse se perdait, le téléphone croyait l'envoi échoué,
      la personne appuyait encore, **et le message partait deux fois**.
      Le serveur voit deux requêtes identiques ; seul le téléphone sait qu'il
      réessaie. Un index unique `(groupe, auteur, clientId)` et, sur `23505`,
      la route **relit la ligne et rend la même réponse** — un réessai doit
      être indiscernable d'une réussite, sinon il fait réessayer encore.

      *Et ça a fermé un second défaut* : l'écran gardait ses messages en
      attente en comparant les **textes** (`s.body == m.body`). Deux « ok »
      dans la minute, et l'un disparaissait alors qu'il était bien parti.
- [x] **2. L'écran reflète la table** — *Project LightSpeed*. Meta a
      **supprimé** sa couche de cache maison et laissé SQLite faire le cache,
      le filtrage et les requêtes : démarrage 2× plus rapide, quart du poids,
      1,7 M de lignes → 360 k.
      Ici, `ChatMessages` existait depuis la **v25** du schéma et **personne
      n'écrivait dedans**. Un groupe se perdait à la fermeture, se rechargeait
      à l'ouverture, et était **vide hors réseau**.
      `chat_cache_repository` l'écrit, l'écran lit un flux Drift, et plus un
      seul endroit n'affiche à partir d'une réponse HTTP.

      *Un défaut trouvé par l'épreuve* : `ChatMessages.groupId` **référence**
      `ChatGroups`, et les deux tables ayant été créées ensemble sans jamais
      être écrites, **la contrainte n'avait jamais été exercée**. Elle a sauté
      au premier essai du cache — l'ordre qu'on veut.
- [x] **3. Le curseur de delta** (migration **0050**) — l'idée d'*Iris*, la
      file de synchronisation de Messenger : une suite **totalement
      ordonnée**, un curseur par lecteur. Meta a publié **−40 %** de données
      hors média sur ce seul changement.
      Un tour sans rien de neuf passe de 14,5 Ko à **une vingtaine
      d'octets**.

      **Le point qui décide, et qui a demandé une migration plutôt qu'un
      paramètre** : `created_at` a des **égalités**. Deux messages écrits dans
      la même milliseconde — quinze personnes, une consigne qui part —
      portent la même date, et un curseur sur la date en **saute un,
      définitivement et en silence** : il ne sera jamais redemandé, puisque le
      curseur a dépassé sa date. Un message perdu qu'aucune erreur ne signale,
      dans un groupe où un professeur donne des consignes. `bigserial` n'a pas
      d'égalités, et c'est la seule propriété qui compte.

      Le curseur vit **dans la base locale** et non dans l'état de l'écran :
      perdu à la fermeture, il ferait redemander la conversation entière à
      chaque ouverture, soit exactement le coût qu'on supprime.
- [x] **4a. L'intervalle adaptatif** — dix secondes quand la conversation vit,
      soixante quand elle est posée, et retour à dix dès qu'un message arrive
      ou qu'on en écrit. Trois tours sans rien avant de ralentir : une
      discussion a des silences de vingt secondes en plein échange.
- [ ] **4b. FCM** — **bloqué, et il faut votre main.** Une notification
      poussée est la seule façon de recevoir un message **application
      fermée**, et c'est ce que fait WhatsApp sur Android. Rien n'est
      configuré : il faut un projet Firebase, le `google-services.json`, et
      une clé serveur.

### Ce qu'on a volontairement **refusé** de reprendre

| | Pourquoi |
|---|---|
| **memcache et TAO** (les leases du papier de Meta) | trois cours, trente-deux profils. Leurs leases résolvent des dizaines de milliers de requêtes par seconde ; ici c'est de la complexité pure |
| **une connexion maintenue** (MQTT, WebSocket) | batterie, et un réseau qui tombe. L'intervalle adaptatif plus FCM couvre le même besoin pour un coût nul |
| **Supabase Realtime** | il court-circuite le Worker, alors que `SOURCES.md` dit que le serveur est la seule vérité — et c'est un WebSocket maintenu, donc le même problème de batterie |

### Le client IA mobile — **l'assistant du téléphone était entièrement simulé**

`aiGatewayProvider` construisait un `DemoAiGateway` : un assistant qui tourne
sur l'appareil, **sans modèle**, dont la réponse au chat était une phrase
écrite en dur — « Les réponses écrites arriveront avec la connexion au
serveur. »

C'est ce que vous m'avez signalé le premier jour. **Aucune implémentation
n'appelait `/ai/chat`.** Le site parlait à Gemini par le Worker depuis des
semaines ; le téléphone, jamais — et c'est le téléphone que les familles
guinéennes ont. Le serveur était prêt : il manquait le client.

- [x] **`serveur_ai_gateway.dart`** — le chat passe par `/ai/chat`.
- [x] **Le fil est gardé.** Sans `conversationId`, chaque message ouvrirait un
      fil neuf et l'assistant n'aurait **aucune mémoire** : « et pour la
      question 2 ? » répondrait à côté. Ce serait une seconde version, plus
      subtile, du défaut qu'on corrige.
- [x] **Le quota ferme le bouton en disant pourquoi**, avec les chiffres du
      serveur. Et un quota **illisible ne ferme pas** : `-1` veut dire
      « inconnu », pas « zéro » — les confondre empêcherait de poser une
      question à quelqu'un qui en a le droit.
- [x] **« Ai-je été débité ? » est répondu.** Hors ligne et délai à l'envoi :
      « rien ne vous a été débité ». Délai à la **réception** : on ne le
      promet **pas**, parce que la question est partie et que l'appel sera
      peut-être compté. Mentir sur de l'argent est le genre de faute dont on
      ne revient pas.
- [x] **`isDemo` sert enfin.** Il était déclaré dans l'interface et **jamais
      lu** : l'assistant simulé ne s'annonçait que dans sa propre réponse, à
      chaque message. Une ligne en haut, une fois.

**Ce qui reste local, et c'est assumé** : la construction d'un cours. Elle
**fonctionne**, elle écrit de vrais fichiers Word et Excel, et elle marche
**sans réseau** — une promesse du produit. Les routes serveur qui la
remplaceraient (`/ai/course/outline`, `/ai/course/build`) n'existent pas : §5
item 2 de la feuille de route.

**Ce qui reste à faire sur l'assistant** : les réponses **en flux (SSE)**.
Rien ne produit de `text/event-stream`, et sur une connexion guinéenne c'est
la différence entre « ça marche » et « ça a planté ».

### pgvector — la place, et rien de plus *(migration 0051)*

| Item | Décision |
|---|---|
| **1. Le stockage** | pgvector dans le Postgres existant. **Pas** « un service en moins » : c'est que le **filtre niveau/matière doit passer avant la similarité** (item 5), et dans une base séparée cela devient deux allers-retours ou des métadonnées dupliquées qui divergeront |
| **La dimension** | **768**, et c'est une contrainte : pgvector plafonne HNSW et IVFFlat à **2000 dimensions** sur le type `vector`. Les 3072 par défaut de `gemini-embedding-001` obligeraient à `halfvec` dès le premier index — donc à choisir un compromis de précision avant d'avoir mesuré |
| **L'index vectoriel** | **aucun**, et c'est une décision. Un balayage exact sur quelques milliers de vecteurs se compte en millisecondes, et **IVFFlat construit sur une table petite donne une mauvaise exhaustivité sans le dire**. HNSW le jour où une mesure le réclame — lui ne demande pas de données d'entraînement |
| **2. Les tables** | `documents` + `chunks`, avec trois colonnes qui ne sont pas décoratives (ci-dessous) |
| **3. Le découpage** | le **cadre** est arrêté, la **stratégie** attend vos documents — c'est l'ordre que vous avez proposé, et c'est le bon |
| **4. Les vecteurs** | la **reprise vient du schéma** (`where embedding is null`), pas d'un fichier de reprise |

**Les trois colonnes qui comptent :**

- **`documents.licence`**, `not null` avec un `check` — l'item 8 rendu
  **structurel**. « Ne rien ingérer sans vérifier qu'on a le droit » écrit
  comme une bonne intention se perd ; écrit comme une contrainte, non. Et il
  n'y a **pas** de valeur « à vérifier » : une ligne qui attend est une ligne
  qu'on oublie, et le corpus servirait un manuel qu'on n'a pas le droit de
  citer.
- **`chunks.heading_path`** — « Mathématiques › Terminale › Limites ›
  Exercice 3 ». Deux usages, et le second est le moins évident : la
  **citation** (item 6), et la **recherche** — ce chemin est préfixé au texte
  *avant de le vectoriser*, parce qu'un énoncé d'exercice ne contient souvent
  pas le mot « mathématiques ».
- **`chunks.embedding_model`** — **la plus importante, et elle n'est dans
  aucun des neuf items.** Ne jamais mélanger deux modèles : la distance
  cosinus entre deux espaces différents n'a aucun sens, et la recherche se
  dégrade **silencieusement**. C'est la signature des pannes de ce dépôt.

**Le cadre du découpage, arrêté :** la structure d'abord, la taille ensuite ;
500–800 jetons est un budget **pour un cours, pas pour une annale** — là
l'unité est la question avec son corrigé, qui peut faire 80 jetons, et une
fenêtre fixe collerait trois exercices sans rapport ou couperait un énoncé en
deux ; recouvrement de 10–15 %, **et aucun en traversant un titre**.

**Ce qu'il faudra regarder dans vos documents** : y a-t-il des titres, ou est-ce
de l'OCR à plat ? les exercices sont-ils numérotés ? les corrigés sont-ils dans
le même fichier ? quelle est la convention de pagination — parce que l'item 6
promet une citation vérifiable, et **une citation fausse est pire qu'aucune
citation**.

**Le garde qui manquait aux neuf items** : `npm run check:corpus`. Un corpus à
moitié vectorisé **répond quand même**, à partir de la moitié des documents,
sans rien signaler — les fragments sans vecteur sont simplement invisibles. Le
script le dit, et refuse le feu vert si deux modèles coexistent.

---

## Hors lot

Ce qui ne dépend pas de moi, ou ne concerne pas l'application.

- [x] **`video`, `recording` et `live` ont leurs secrets.** Vérifié le 22/10
      sur `/health` : les trois répondent `configured`. La vérification du
      lot 3 n'est donc plus bloquée.
- [x] **`payments` est configuré**, en **bac à sable**. Une famille ne peut
      donc toujours rien régler pour de vrai — mais le chemin complet
      s'éprouve, ce qui était l'obstacle.
- [ ] **La présentation** : capture de la page principale sur la couverture.

---

## Archive — ce qui est fait

Vérifié sur l'écran ou par une épreuve.

- [x] Cinq captures de plus dans le harnais Flutter (`test/captures_test.dart`) :
- [x] **Les trois captures qui échouent encore** : accueil, catalogue, cours.
- [x] Planche « réserver · direct · présence ».
- [x] Planche « cours · accueil ».
- [x] Remplacer « OÙ NOUS EN SOMMES / Le produit existe. » par deux
- [x] « LA PROJECTION / Trois ans. » : deux graphiques —
- [x] Supprimer « Ce qui peut mal tourner ».
- [x] « QUESTIONS FRÉQUENTES / Ce qu'on nous demande. » — questions réécrites
- [x] **Fusionner parent, élève et universitaire en un seul compte**, nommé
- [x] Supprimer les **trois premiers écrans** du parcours (« des profils
- [x] Retirer **tout** le texte et les boutons superflus : « Devoirs / Autre »
- [x] La fenêtre de conversation prend **toute la hauteur** de l'écran.
- [x] Contenu très lisible ; réduire la taille du texte des messages si besoin.
- [x] Retirer la carte « Les mêmes heures chaque semaine » (Lundi 18 h – 19 h 30
- [x] Ne garder que « Pour réserver une place, ouvrez l'application » ;
- [x] **Publier un cours** : après la matière et le prix, deux boutons —
- [x] **Après 7 jours**, tout se ferme sauf : 3 messages d'assistant par jour,
- [x] **50 000 GNF** : jusqu'à 4 cours, et 2 directs par mois.
- [x] **200 000 GNF** : cours et directs sans limite, assistant Pro, questions
- [x] CRUD complet de ses cours.
- [x] Interrupteur : prévenir, **1 h avant le direct**, les élèves qui ont
- [x] Après 7 jours, une fenêtre sur le profil du professeur lui demande de
- [x] En haut, un **carrousel « professeurs en direct »**.
- [x] Puis une section **« meilleurs cours »**.
- [x] Puis les boutons d'action.
- [x] **Le Worker déployé est plus vieux que le dépôt** : `/schools/names`
- [x] **`payments` non configuré** → aucune famille ne peut régler quoi que
