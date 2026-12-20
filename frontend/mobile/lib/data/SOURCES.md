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
| Emploi : offres, candidatures, candidats, salon de recrutement | `emploi_api.dart` | **un recrutement se fait à deux.** Jusqu'au 18/12, les offres, les candidatures et le salon vivaient dans la base du téléphone, qui ne reçoit que ce qu'il écrit : un professeur ne voyait pas les offres des écoles, une école pas ses candidats, et une notification de recrutement ouvrait un salon vide. Ce sont les routes du site, sans exception. Seule la compatibilité d'une offre avec le professeur qui la lit se calcule encore ici, sur son propre profil — c'est ce que garde `job_repository`, qui ne stocke plus rien | oui, `GET /jobs`, `POST /applications`, `GET /institution/candidatures`, `GET /recrutement/salons/:id` et leurs gestes |
| Chiffres de la vitrine | `vitrine_api.dart` | ces chiffres comptent **des gens**, et une base locale ne voit qu'un appareil |
| Professeurs | `professeurs_api.dart` | la base locale n'en contenait que des inventés ; le serveur en a quarante-quatre, et son classement voit tout le monde |
| Progression, examens blancs, rapport, Olympiades | `progres_api.dart` | la série se déduit du grand livre des points et les Olympiades comptent les tentatives de toutes les classes, que le téléphone ne voit pas ; le chronomètre d'un examen blanc est celui du serveur (20/12) |
| Quiz | `quiz_api.dart` | **la correction n'existe que sur le serveur** : `quiz_answers` n'a aucune politique de lecture, et une copie locale rendrait le quiz inutile — il suffirait de lire la bonne réponse dans la base du téléphone |
| Établissements | `etablissements_api.dart` | même défaut : six écoles inventées en local, et la fiche d'une école réelle était impossible à afficher — `GET /institutions/:id` a été écrite pour ça |
| Publication d'un cours vidéo | `cours_video_api.dart` | **le défaut le plus coûteux du produit, corrigé le 27/10.** `videoCoursesRepository.create` n'écrivait que dans Drift : un cours publié depuis le téléphone n'existait **que sur ce téléphone** — aucune famille ne le voyait, personne ne pouvait l'acheter, et son auteur ne le retrouvait pas, son catalogue lisant le serveur. Mesuré avant : 25 éléments de cours, **aucun avec un fichier**, et les 25 venaient du site. Or c'est l'APK qui circule de main en main | oui, `POST /courses` puis le dépôt direct au stockage |
| Achat d'un cours vidéo | `achats_api.dart` | **rien dans le téléphone ne peut décider qu'un cours est payé.** L'état vient d'un webhook signé par l'opérateur, et un drapeau local ouvrirait un cours que personne n'a réglé. Ce module existe depuis le 11/12 (A6) ; avant lui, le bouton « Acheter · 25 000 GNF » poussait vers le lecteur — la **même** destination que « Ouvrir le cours » — qui répondait « Vidéo indisponible ». Le geste le plus important du produit ne marchait pas sur l'appareil où il se fait | oui, `POST /purchases` puis relecture de `GET /purchases/:id` |
| Garder un cours hors ligne | `telechargements_api.dart` | **un drapeau pose dans l'APK se change.** L'APK circule de main en main par Bluetooth, la cle publique voyage dedans, et le telechargement est precisement ce qui se revend : un cours garde sur l'appareil se recopie. A7 le reserve aux eleves d'un etablissement abonne, et c'est le serveur qui lit la fenetre d'abonnement — le telephone demande, il ne decide pas. Hors ligne, la reponse est « non » : ouvrir une porte payante sur une panne de reseau est le defaut qu'on ne verrait jamais | oui, `GET /account/telechargement` et `POST /videos/:itemId/telechargement` |
| La formule du compte : l'acheter, la lire | `abonnement_api.dart` | **le téléphone s'accordait sa formule.** Jusqu'au 14/12, toucher « Illimité » dans la feuille d'abonnement écrivait `plan` et une échéance à un mois dans la base locale, sans paiement ; et rien ne lisait jamais le compte, donc une formule payée sur le site n'arrivait pas ici. Le sens est désormais unique : le serveur écrit le compte quand l'opérateur confirme, le téléphone **recopie** (`poserLaFormuleDuServeur`, sans `dirty`). La copie locale ne sert qu'à afficher hors ligne ; un serveur qui ne dit pas la formule ne la retire pas | oui, `POST /abonnement`, `GET /abonnement/:id`, `GET /entitlements`, `POST /entitlements/relance-vue` |
| Le mot de passe : le retrouver, le changer | `mot_de_passe_api.dart` | **une preuve ne se vérifie pas sur l'appareil de celui qui la présente.** « Mot de passe oublié » cherchait le numéro dans la base du téléphone et ouvrait la session du compte trouvé, sans code : taper le numéro de quelqu'un suffisait. Le code part désormais à l'adresse du compte, et c'est le serveur qui le compare. Le changement depuis le profil passe par lui aussi — l'écrire seulement ici donnerait deux mots de passe pour un compte ; l'empreinte locale ne suit qu'après son accord | oui, `POST /auth/mot-de-passe/oublie`, `/reinitialiser`, `/changer` |
| Devoirs, notes, exercices | `devoirs_api.dart` | une note est la seule donnée de ce produit qu'un enfant demandera à revoir dans six mois, et une **moyenne** ne peut pas se calculer sur un appareil : le rapport des sommes a besoin de **tous** les barèmes, et le téléphone n'en connaît qu'une partie. Une moyenne trop basse sur le travail d'un enfant est la seule chose de cet écran qu'une famille contestera — et elle aura raison |
| Revenus d'un professeur | `revenus_api.dart` | le total a **trois** origines — directs, cours vidéo, contrats en établissement — et la base locale n'en connaissait qu'une, sur un seul appareil. Le professeur voyait donc **moins que ce qu'il avait gagné**, et c'est le sens de l'erreur qui interdit le local ici : un chiffre trop bas sur ce qu'on doit à quelqu'un est une raison de ne plus faire confiance au produit |
| « Ce numéro a-t-il un compte ? » | `numero_api.dart` | la réponse est dans `profiles`, qu'un client **ne peut pas lire** — RLS s'y oppose, et c'est la seule barrière du projet puisque la clé publique voyage dans l'APK, qui circule par Bluetooth. Le serveur regarde avec la clé de service et ne rend qu'un **booléen** : savoir qu'un numéro est pris ne doit rien apprendre sur la personne. Il limite aussi le débit — répondre à cette question, c'est par construction permettre d'énumérer les comptes, et un numéro guinéen tient en neuf chiffres. `null` veut dire « on ne sait pas » et laisse passer : l'unicité est tenue par la base, et un formulaire bloqué par un appel perdu est pire qu'un refus tardif |
| Trois appareils par compte | `appareils_api.dart` | l'APK circule par Bluetooth et par Xender — c'est le mode de distribution **choisi** — donc un compte payé se partage entre dix personnes sans aucune compétence technique. Le plafond ne peut pas vivre sur l'appareil : c'est précisément l'appareil qu'on compte. Le serveur évince le **moins récemment vu**, jamais le plus ancien — `SecureStore` efface son magasin quand le trousseau Android s'abîme (`resetOnError`, sans quoi l'application ne démarre plus), et une réinstallation fait pareil : l'appareil revient avec un identifiant neuf sans que personne n'ait triché, et évincer le plus ancien enfermerait l'abonné dehors en trois réinstallations. En cas de panne, on **laisse entrer** |

## Ce qui reste en local

| Domaine | Dépôt | Pourquoi hors ligne | Poussé |
|---|---|---|---|
| Messages de groupe | `chat_cache_repository` | **un cache, pas une source.** Le serveur reste la vérité ; l'appareil garde une copie pour que l'écran s'ouvre sans réseau et pour qu'un message écrit hors réseau ne se perde pas. La règle « rien ne se lit aux deux endroits » tient : l'écran ne lit **que** le cache, et seul le réseau y écrit | oui, par `POST /chat/.../messages` |
| Séances à domicile | `tutoring_sessions_repository` | on les consulte dans un taxi | — |
| Demandes de cours | `tutoring_repository` | saisies sur l'appareil | oui |
| Contrats signés | `contracts_repository` | une signature doit survivre à la coupure | — |
| Preuves de présence | `stats_repository` | c'est la promesse du produit | — |
| Scolarité, profil | `student_repository`, `teacher_repository` | saisis sur l'appareil | oui |
| Expériences déclarées | `teacher_experiences` (dans `teacher_repository`) | saisies sur l'appareil | oui |
| Favoris | `favourites_repository` | un geste qui doit marcher sans réseau | oui |
| J'aime sur un cours vidéo | `video_likes_repository` | les cœurs s'affichent sans réseau — mais **le serveur décide** : `POST /courses/:id/like` sait si la ligne existe, et il tient le compte public `like_count`. La table locale est un cache de lecture, écrit à partir de sa réponse et jamais l'inverse. Aimer hors ligne échoue avec une phrase, et ne s'empile pas | **non** |
| Brouillons de cours | `video_courses_repository` | un professeur construit un cours sur plusieurs jours | **non** |
| Contenu d'un cours acheté | `course_content_repository` | on révise hors réseau | **non** |
| Fils à deux | `conversations_repository` | déjà reçus, relus sans réseau | **non** |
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

---

## Ce que la base locale **ne** copie pas du serveur *(mesuré le 30/10)*

Les deux schémas partagent leurs noms de tables — `npm run check:schema` le
vérifie, et ils concordent. Mais ils ne sont pas identiques, et c'est voulu.

**Vingt-huit colonnes existent au serveur et pas sur le téléphone.** Elles se
lisent par une route, elles ne se stockent pas : `institutions.visibility`,
`institutions.owner_id`, `teachers.profile_view_count`,
`teacher_documents.storage_path`, `applications.match_factors`…

C'est la règle de cette page appliquée aux colonnes : *ce qui appartient à
tout le monde vient du serveur*. Une copie locale de `visibility` dirait à un
téléphone hors ligne si une école est publique — alors que la réponse peut
avoir changé ce matin, et que c'est RLS qui tranche.

⚠ **`check:schema` promet de vérifier les colonnes et ne le fait pas.** Son
en-tête dit « les deux schémas partagent leurs noms de tables **et de
colonnes** » ; il ne compare que les tables. La moitié de sa promesse n'est
donc gardée par rien, et la liste de vingt-huit ci-dessus a été mesurée à la
main. À reprendre le jour où l'on voudra que cette page soit tenue par une
épreuve et non par la mémoire.

## Et ce qui ne se comporte PAS comme le serveur

Les **suppressions**. Les 75 clés étrangères locales n'ont aucune action ;
Postgres en a 109 en `cascade` et 22 en `set null`.

Conséquence vécue le 30/10 : supprimer un cours vidéo emportait ses chapitres
sur le serveur et **levait `SQLITE_CONSTRAINT_FOREIGNKEY` (787) au lancement**
sur le téléphone.

**Aligné le même jour**, migration locale **v31** : les soixante et une
références portent l'action du serveur, et `npm run check:cascades` dit zéro.
Les deux schémas suppriment désormais de la même façon — c'est la deuxième
moitié de la promesse de cette page, et elle est tenue par un script.
