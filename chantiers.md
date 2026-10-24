# Chantiers EduQuali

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

- [ ] **Le thème** : champs de saisie à fond noir, texte noir, fond de page
      noir. Les trois signalements décrivent très probablement **une seule
      cause** — un thème sombre appliqué là où la charte demande le papier.
      À corriger dans le thème, pas écran par écran : trente écrans repris un
      à un laisseraient le trente-et-unième.
- [ ] **« Publier un cours » annonce que le serveur n'est pas en ligne**,
      alors que le Worker répond (`status: ok`). Première piste : l'APK est
      construit sans l'adresse de l'API et parle au backend simulé — ce qui
      expliquerait aussi la ligne suivante.
- [ ] **Les créneaux restent « en cours de lecture »** et n'arrivent jamais.
- [ ] **Vérification** : sur l'appareil, taper dans un champ et le relire ;
      ouvrir « Publier un cours » et voir des créneaux.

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
- [ ] **Vérification** : ouvrir `https://eduquali.com`, se connecter, et
      voir une liste se remplir — c'est l'appel d'API qui prouve le CORS,
      pas le chargement de la page.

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
      seulement sur la ligne de commande.

#### Ce qui reste à faire à la main

- [ ] **Installer l'APK 1.18.0 par-dessus l'ancien, sur un téléphone réglé
      en sombre.** C'est la seule vérification que rien ici ne peut faire :
      les deux défauts signalés — classes du primaire absentes, fonds noirs —
      étaient **mobiles seulement**, et tiennent l'un à la version du seed,
      l'autre à une ligne de `app.dart`. Les deux sont gardés par des
      épreuves, mais la preuve est sur l'appareil.
      *Ce qu'il faut regarder : « Où en est votre enfant ? » → « Écolier » →
      la classe doit proposer **six** années. Et un champ de saisie doit
      rester blanc à encre sombre.*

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

- [ ] **Migration `0040_ecole_professeurs_eleves.sql`.**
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

- [ ] **Les vidéos se rangent : les publiques d'abord, les privées ensuite**,
      verrouillées, sous un **flou léger**. La notion de public / privé est à
      introduire **en base** et à rendre visible **sur les deux clients**.

### La publicité

- [ ] **De la publicité partout** — une place ouverte à tout annonceur.

### Les comptes élève

- [ ] **Gratuit** : toutes les bandes-annonces des cours publics, et
      l'assistant jusqu'à **3 messages par jour**.
- [ ] **200 000 GNF** : assistant Pro, jusqu'à **5 cours**.
- [ ] **450 000 GNF** : sans limite.

### Les cours en direct

- [ ] **Payés par un nouvel abonnement** — ou, pour un professeur rattaché à
      une école, **par une licence que l'école contracte**.

### Les écoles

- [ ] **500 000 GNF** : ajouter professeurs et élèves, créer des groupes — ou
      les laisser se créer — avec discussion et échange de fichiers, partager
      des événements, tenir des **directs privés** et leur **enregistrement**
      pour ses élèves.
- [ ] **990 000 GNF** : les mêmes, plus **une publicité diffusée 5 jours**.
- [ ] **500 000 GNF** pour une publicité supplémentaire.

### La rémunération des cours publics

- [ ] **Payés au professeur à la vue** : **1 000 vues = 10 000 GNF**.
      *Note reçue avec la demande : favoriser son propre catalogue, gains
      agressifs au début puis ralentir ou diversifier. Et la réserve, posée
      par vous-même : **seuls les dix premiers gagneront vraiment** dès que
      les acteurs se multiplieront.*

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
