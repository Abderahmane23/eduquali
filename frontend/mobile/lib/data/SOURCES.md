# Où chaque donnée vit, et pourquoi

*Écrit le 23/10, après avoir mesuré que les deux clients avaient des
catalogues disjoints sans que rien ne le signale.*

## La règle, en trois lignes

1. **Le serveur est la seule source de vérité.** Toujours, sans exception.
2. **La base locale ne contient que trois choses** : ce que l'usager a écrit
   sur cet appareil et qui n'est pas encore parti, ce qu'il doit pouvoir
   consulter sans réseau, et le jeu de démonstration embarqué.
3. **Rien ne se lit aux deux endroits.** C'est la règle qui coûte le plus
   cher à enfreindre : deux sources pour une même donnée finissent toujours
   par différer, et c'est exactement le défaut qu'on vient de corriger.

## Pourquoi cette page existe

Le moteur de synchronisation est **à moitié construit**, et il l'est depuis
le début.

La montée marche : `POST /sync/push` accepte neuf entités, listées dans le
`WRITABLE` de `backend/api/_lib/sync.ts`, chacune avec ses colonnes et sa
raison.

La descente est un bouchon. `GET /sync/pull` lit la table `sync_events` —
et **aucun déclencheur, aucune route n'écrit jamais dedans**. Elle rend donc
toujours une liste vide. Le téléphone ne reçoit rien du serveur par ce
chemin, et ne l'a jamais reçu.

Conséquence : chaque domaine nouveau a heurté le même mur et pris le même
détour — un client HTTP à lui. Sept fois de suite, sans que la décision soit
écrite une seule fois. Le huitième, le catalogue, a révélé le prix : un cours
publié depuis le site n'arrivait **jamais** sur un téléphone, et l'inverse non
plus. Chaque côté montrait une liste, et elle avait l'air complète.

Ce n'était donc pas une architecture, c'était une dérive. Cette page la
transforme en décision.

## Ce qui passe par le réseau

Un module par domaine, dans `lib/data/remote/`, et un seul — la règle du
point de sortie unique. Changer de fournisseur ou de format touche un
fichier.

| Domaine | Module | Pourquoi le serveur |
|---|---|---|
| Mise en avant d'une école | `promotions_api` | fonction payante : le serveur juge la formule, sert le flux et compte les affichages |
| Cours en direct | `live_api.dart` | la grille change d'heure en heure |
| Discussions | `chat_api.dart` | un message sans réseau n'est pas un message |
| Compteurs, j'aime, partages | `compteurs_api.dart` | le serveur seul peut tenir « une vue par personne et par jour » |
| Bandes-annonces | `bandes_annonces_api.dart` | l'adresse de lecture est signée et expire |
| Vitrine des cours | `catalogue_api.dart` | ce qui appartient à tout le monde |
| Promotions | `promotions_api.dart` | le serveur décide qui en voit une |
| Points et boutique | `points_api.dart` | ça touche à un solde |
| Compte, formule | `account_api.dart` | le serveur accorde, le client affiche |
| École, classes | `classe_api.dart` | ces tables n'ont aucune politique d'écriture |

## Ce qui reste en local

| Domaine | Dépôt | Pourquoi hors ligne | Poussé |
|---|---|---|---|
| Séances à domicile | `tutoring_sessions_repository` | on les consulte dans un taxi | — |
| Demandes de cours | `tutoring_repository` | saisies sur l'appareil | oui |
| Contrats signés | `contracts_repository` | une signature doit survivre à la coupure | — |
| Preuves de présence | `stats_repository` | c'est la promesse du produit | — |
| Enfants, profil | `children_repository`, `teacher_repository` | saisis sur l'appareil | oui |
| Expériences déclarées | `teacher_experiences` (dans `teacher_repository`) | saisies sur l'appareil | oui |
| Favoris | `favourites_repository` | un geste qui doit marcher sans réseau | oui |
| Candidatures | `job_repository` | écrites sur l'appareil, et relues souvent | oui |
| Brouillons de cours | `video_courses_repository` | un professeur construit un cours sur plusieurs jours | **non** |
| Contenu d'un cours acheté | `course_content_repository` | on révise hors réseau | **non** |
| Fils à deux | `conversations_repository` | déjà reçus, relus sans réseau | **non** |
| Salons de recrutement | `recruitment_repository` | un entretien se prépare hors ligne | **non** |
| Concours et tests | `test_repository` | un test commencé doit pouvoir finir | **non** |
| Notifications | `notification_repository` | déjà reçues, lisibles sans réseau | **non** |
| Moyens de paiement | `payment_methods_repository` | seuls les quatre derniers chiffres, et rien de plus | **non** |
| Promotions d'une école, en lecture | `promotions_repository` | relues hors ligne ; l'écriture est partie au serveur le 24/10 | — |
| Référentiel | `catalog_repository` | matières, classes, villes : ça ne change pas | — |

## Deux paires qui se ressemblent et n'en sont pas

**`conversations_repository` et `chat_api` ne portent pas la même chose.** Le
premier tient les **fils à deux** — ouverts depuis une demande de cours ou un
salon de recrutement. Le second tient les **groupes** : la classe d'un
professeur, les élèves d'un cours (migrations 0027 et 0040). L'écran des
discussions lit les deux, et c'est voulu : ce sont deux objets, pas deux
copies. Mais le mot « message » désigne les deux, et c'est la zone à
surveiller.

**`promotions_repository` et `promotions_api` étaient les deux côtés d'un
même objet, et c'est là que ça cassait.** *Corrigé le 24/10.*

Le dépôt local servait l'**écriture** — une école qui publie sa mise en
avant — et le module réseau la **lecture**. Entre les deux, rien :
`promotions` n'est pas dans le `WRITABLE`, et le Worker n'avait aucune route
de publication. Une école qui publiait depuis son téléphone payait, et aucune
famille ne voyait jamais rien.

La publication a quitté le dépôt : `POST /promotions` juge la formule, et
`POST /promotions/media` rend une adresse signée pour chaque image. La liste
de l'établissement vient de `GET /promotions/mine`, parce que
« Affichages » est ce qu'une école achète et que le serveur seul le compte —
en local, il restait à zéro pour toujours.

Ce qui reste dans le dépôt : la **lecture** des promotions d'un
établissement, hors ligne, et rien d'autre. La validation du formulaire est
devenue une fonction pure (`promotion_valide.dart`) : refuser un titre vide
sans aller-retour est une politesse, pas une règle — et un refus qui
arriverait après l'envoi des images coûterait le moment le plus cher.

## La zone grise, et comment on la tranche

`video_courses_repository` sert **les brouillons d'un professeur** — ce qu'il
a écrit sur cet appareil — et **plus** la vitrine. Les deux vivaient dans la
même table locale, et c'est précisément ce qui a produit la divergence.

La question à poser devant une donnée nouvelle, dans cet ordre :

1. *L'usager l'a-t-il écrite sur cet appareil ?* → local, puis poussée.
2. *Doit-il la consulter sans réseau ?* → local, miroir du serveur.
3. Sinon → **HTTP**, par un module de `remote/`.

Et la vérification, toujours la même : **est-ce que cette donnée se lit déjà
ailleurs ?** Si oui, on ne l'ajoute pas — on déplace.

## Si la descente est finie un jour

Il faudra des déclencheurs sur une dizaine de tables, une portée par compte,
le traitement des conflits et celui des suppressions. Ce jour-là, cette page
change — et les modules de `remote/` ne disparaissent pas tous : une adresse
signée qui expire et un compteur dédoublonné par jour n'ont rien à faire dans
une base locale.

`sources_test.dart` garde ce qui est écrit ici.
