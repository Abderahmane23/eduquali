# Les dix lots de la charte v2

> Reçu le 07/12, commencé le 08/12. Ce fichier existe parce que le plan ne
> vivait que dans une conversation : le texte original des tâches A/B/C/D a
> été perdu à une compaction, et personne ne pouvait le relire.
>
> **À tenir à jour à la fin de chaque lot.** Un plan qu'on ne coche pas
> devient un plan qu'on refait.

## La règle qui commande

La charte v2 (`design/charte/`, artefact `M2GGC3Y3aVjQZywTM1CoK9`) **prime
sur les choix existants**. Tranché le 07/12 sur les trois conflits connus :

| Conflit | v1 disait | v2 gagne |
| --- | --- | --- |
| Adresse | vouvoiement | ~~tutoiement~~ — **retiré le 14/12/2026 par le propriétaire : le produit vouvoie, pour tous les rôles** |
| Relief | pas d'ombre, un trait | cinq ombres nommées, pas de contour sur une carte |
| Largeurs | deux seuils (600, 1024) | quatre paliers (600, 840, 1 200, 1 600) |

Deux conflits restent **non tranchés**, notés au lot 3 :

1. La charte veut la barre d'onglets **en bas** sur téléphone. Une décision
   du 11/10 l'a mise en haut : elle recouvrait les boutons d'action, et
   `order: -1` cassait l'ordre de tabulation au clavier. Le second est
   contournable ; le premier demande de revoir le bas de chaque écran.
2. La charte veut **cinq entrées** de navigation. Il y en a 8 (professeur),
   9 (élève), 7 (parent), 6 (école). Passer à cinq veut dire choisir ce qui
   disparaît.

## Décisions prises en chemin

| Date | Décision | Où elle vit |
| --- | --- | --- |
| 07/12 | Abonnement fini : **blocage immédiat** de la lecture, **7 jours** pour renouveler avant que les copies du téléphone soient effacées | `subscription_rules.dart`, `formules.ts`, `formules.json` |
| 08/12 | La commission reste à **20 %**, pour la vidéo **et** le direct. Elle était à 0,30 dans le code et « 40 % » à l'écran | `formules.json`, `format.ts`, `[[...route]].ts`, migration 0069 |
| 08/12 | Le professeur garde l'accès à ses propres cours, abonnement expiré ou non | `GET /videos/:itemId/url` |
| 08/12 | La purge n'efface que ce qu'on sait retrouver : un `localPath` sans `remoteUrl` est la seule copie du travail d'un professeur | `purge_hors_ligne.dart` |

## La liste d'origine, retrouvée le 09/12

> Elle avait été perdue à une compaction. Retrouvée dans le transcript et
> écrite ici : c'est exactement la raison d'être de ce fichier.

### A — Vidéos et ressources

| | Ce qui est demandé | Lot |
| --- | --- | --- |
| **A1** | Modèle Vidéo/Ressource : matière, chapitre, titre, niveau, description, fichiers, propriétaire, prix facultatif | 7 |
| **A2** | Import multiple, barre déterminée, poids, temps restant, **reprise après coupure** | 7 |
| **A3** | Formulaire : titre/matière/description obligatoires, chapitre et niveau facultatifs, brouillon gardé | 7 |
| **A4** | Rattacher plusieurs ressources à une séance, avec ordre | 7 |
| **A5** | Prix en GNF saisi à la main, part affichée en direct | ✅ lot 8 |
| **A6** | Achat Orange Money, reçu, accès immédiat | ✅ lot 8 |
| **A7** | Téléchargement réservé aux établissements abonnés, fichier chiffré, « Gardé · 38 Mo », espace dans les réglages | 8 |
| **A8** | Lecteur : reprise, vitesse, sous-titres, chapitres, points de contrôle | 7 |

### B — Le direct

| | Ce qui est demandé | Lot |
| --- | --- | --- |
| **B1** | Formulaire de création : classe, matière, niveau, titre, description, prix, 15 places | ✅ lot 9 |
| **B2** | Enregistrement automatique dès l'ouverture, indicateur visible | ✅ déjà fait |
| **B3** | Mise à disposition aux inscrits dans « Rattrapage », repères des points de contrôle, alerte « prêt » | ✅ lot 9 |
| **B4** | Un seul objet « séance » : vidéo + ressources + présence | 9 |

### C — Rôles, droits, abonnement

| | Ce qui est demandé | État |
| --- | --- | --- |
| **C1** | Matrice des droits par rôle, vérifiée à chaque route | ✅ `backend/api/_lib/droits.ts` |
| **C2** | Statut « établissement abonné » + écran de gestion côté école | ⬜ |
| **C3** | Table unique des taux : **20 % vidéo, 40 % direct, 20 % domicile** | ⚠ voir ci-dessous |

#### ⚠ C3 contredit la consigne du 08/12 — à trancher

Le 07/12, C3 demande **trois** taux : 20 % vidéo, **40 % direct**, 20 %
domicile. Le 08/12, en voyant « 40 % » sur un écran de direct, le
propriétaire a écrit : « attention la commission reste à 20 % et pas 40 % ».

J'ai appliqué **20 % partout**, direct compris, parce que la remarque du
08/12 est plus récente et qu'elle a été déclenchée par la vue de ce chiffre
précis. Si C3 tenait toujours, il faut remettre le direct à 40 % — et la
migration `0069` avec, qui a aligné `revenus_enseignant` sur 20 %.

**Le taux domicile n'existe nulle part dans le code.** Un cours à domicile
se vend au tarif horaire du professeur, et rien ne retient de commission
dessus. C3 en demande une à 20 % : c'est du travail à faire, pas une valeur
à corriger.

### D — Les textes de la charte

| | Ce qui est demandé | État |
| --- | --- | --- |
| **D1** | Microcopie : « EduQuali garde 20 % », « Gardé dans le téléphone », « Titre · obligatoire », « Enregistrement prêt » | ✅ |
| **D2** | Écrans au DS : formulaire vidéo, formulaire direct, fiche ressource, état « non abonné » | ✅ lot 8 |
| **D3** | Repère « Direct du 17 oct. » dans le lecteur | ✅ lot 9 |

### Ce qui restait du lot 3 — fait le 11/12

- **D1**, la microcopie. Quatre phrases, quatre endroits :
  « EduQuali **garde** 20 % » remplace « retient » sur le téléphone et sur le
  site — « retenir » est un mot de bulletin de paie ; « Gardé dans le
  téléphone. Envoi dès qu'il y a du réseau. » apparaît sous la liste des
  vidéos dès qu'une attend le réseau ; « Titre · obligatoire » sur les deux
  champs de titre du formulaire de cours, et `FieldLabel` sait désormais le
  dire ; « Enregistrement prêt » sort du bouton pour devenir un état au-dessus
  de lui — *un bouton dit ce qui va se passer quand on appuie, jamais où en
  est la machine*.
- **`bonPoint*` → `surligneur*`** côté téléphone. La famille n'était pas un
  renommage mais un **doublon** : quatre noms (`bonPoint`, `surBonPoint`,
  `bonPointPale`, `bonPointFonce`) pour trois jetons de la charte, aux mêmes
  valeurs. Elle est supprimée, pas renommée. `Palette` perd au passage deux
  champs que personne ne lisait.

## État des lots

### Lot 1 — La charte, les jetons ✅

Remplacement de `design/charte/tokens.json` par la v2, et réécriture de
`tokens.css` + `app_colors.dart` + `app_spacing.dart` depuis lui. Les deux
gardes (`charte.test.ts`, `charte_test.dart`) comparent au même fichier,
donc elles se sont réalignées seules.

### Lot 2 — Le lieu sort de l'inscription ✅

`region`, `city`, `district` retirés des trois parcours (9 champs) ;
l'étape « Tu habites où ? » du professeur a disparu. Les champs « Où ? » et
« Quels quartiers ? » retirés de l'offre de cours à domicile ; les classes
passent en liste déroulante avec pastilles.

Les colonnes restent en base et le rapprochement s'en sert quand la donnée
existe — on cesse seulement de la réclamer.

### Lot 3 — Profondeur, mouvement, quatre paliers ✅

- Les dix alias de compatibilité retirés (56 emplois) : `--col`, `--gutter`,
  `--rail`, `--motion-*`… remplacés par les noms de la charte.
- Quatre paliers. Rail de 80 px dès 600 px, barre latérale de 256 px dès
  840 px, libellés masqués à l'œil mais pas au lecteur d'écran entre les
  deux.
- Les ombres reviennent des deux côtés. L'interdit change d'objet : plus
  « aucune ombre », mais « aucune ombre écrite à la main ».
- `AppMouvement` au mobile, qui n'avait **aucun** jeton de mouvement :
  17 durées en clair, 90 et 150 ms pour le même appui.
- Deux documents de la charte versés dans le dépôt : `03-mouvement.md`,
  `10-vocabulaire.md`.

### Lot 4 — Rôles, droits, abonnement 🔶 partiel

Fait :

- L'abonnement fini, de bout en bout — serveur, téléphone, site, purge.
- **C1**, la matrice des droits : `backend/api/_lib/droits.ts` déclare les
  quatre rôles, les trois gardes et les routes ouvertes ;
  `droits.test.ts` compare la déclaration au code, exact dans les deux sens.

Reste :

- **C2** et **C3**. Le texte d'origine a été perdu ; ma lecture est
  « C2 : l'état d'abonnement d'une école visible sur son tableau — active,
  échéance, nombre d'élèves facturés » et « C3 : un seul barème ».
  **À recoller par le propriétaire avant de construire.**

### Lot 5 — L'inscription à trois champs ✅

La frontière est **déclarée dans la source partagée** (`inscription` dans
chaque `*_onboarding.json`) et non dans les clients : sinon le site et le
téléphone s'arrêteraient à des endroits différents, ce qui est exactement ce
qui arrivait avant la v2, quand chacun portait sa copie du parcours.

| Parcours | Ce qui crée le compte |
| --- | --- |
| Élève | numéro, mot de passe, prénom + nom |
| Professeur | numéro, mot de passe, prénom + nom |
| École | numéro, mot de passe, nom de l'établissement + nom du responsable |

Le mot de passe ne compte pas dans les trois : ce n'est pas une information
sur la personne, c'est de quoi revenir.

#### Les écrans essentiels — option 1, choisie le 08/12

Question posée par le propriétaire : qu'est-ce qui est crucial à récolter
sans surcharger l'étape ? Le critère retenu n'est pas « c'est important »
— tout l'est — mais **« son absence rend-elle le premier écran vide ? »**

| Profil | Sans l’information | Écrans essentiels |
| --- | --- | --- |
| **Professeur** | `offersInSubjects` rend une liste vide : **son écran est vide**, et aucune recherche par matière ne le trouve | **3** — niveau, classes, matières |
| **Élève** | le catalogue **n'est pas filtré** — il voit tout, mal trié. Utilisable | **2** — cycle, puis classe |
| **École** | le serveur met `SCHOOL` par défaut. Rien ne casse | **0** |

Ils sont posés **après la création du compte**, et la différence est
entière : un quatrième champ à l'inscription se perd avec tout le reste si
la personne abandonne, parce qu'il n'y a pas encore de compte. Posés
après, le compte existe — quelqu'un qui ferme l'application le garde.

**Pourquoi trois écrans et non une question.** Les options sont filtrées
par la réponse précédente : `subjects.optionsFilter = level_ids`,
`levels.optionsFilter = cycles`. Sans les classes, `competences.declarer`
n'écrit aucune ligne — il exige les deux listes non vides. C'est une
contrainte du modèle de données, pas une mise en page.

L'enchaînement complet :

```
inscription (3 infos) → écrans essentiels → pop-up → accueil
                            (ou rien)
```

Le pop-up est devenu une **adresse** (`/profil/compte-pret`) et non un
état : les écrans essentiels passent entre l'inscription et lui, et un
état ne survit pas à une navigation. Il compte ce qui reste **après** eux.

#### Le barrage — ajouté le 08/12, sur demande

L'écran essentiel était un passage : quelqu'un qui fermait l'application
dessus revenait sur un produit vide, sans rien qui lui dise pourquoi.
C'est un vrai barrage désormais — `Guard` sur le site, `redirect` sur le
téléphone.

**Le champ est déduit, jamais stocké.** Une colonne `essentials_done`
aurait suffi en une migration. Elle aurait aussi pu **mentir** : posée à
vrai le jour de l'inscription, elle resterait vraie après qu'un professeur
a supprimé sa dernière matière — et elle l'enverrait sur un écran vide en
lui disant que tout va bien.

| Rôle | `essentielRepondu` vient de |
| --- | --- |
| Professeur | au moins une ligne dans `teacher_subjects` |
| Élève | `students.level_id` renseigné |
| École, administrateur | toujours vrai — aucun écran essentiel |

**Le champ est facultatif, et vrai quand il manque.** L'asymétrie est
voulue : un barrage posé par erreur enferme quelqu'un **dehors de son
propre compte** — il ne peut plus se déconnecter ni lire son numéro, il
ferme et ne revient pas. Un barrage manquant le laisse passer, et le
pop-up le rattrape. C'est pourquoi le test est `=== false` et non
`!session.essentielRepondu` : avec la négation simple, tout compte dont la
session ne porte pas le champ serait barré, administrateur compris.

**Les portes.** L'écran essentiel lui-même (sinon la redirection boucle),
le pop-up et la complétion, le profil des trois rôles (on y lit son numéro
et on s'y déconnecte) et, sur le téléphone, le paiement — on ne bloque
jamais un paiement.

Deux gardes tiennent les deux bords, et les deux ont été **vérifiées en
leur retirant une porte** : `barrage_essentiel_test.dart` et
`barrage-essentiel.test.ts`. Elles refusent aussi qu'un drapeau stocké
revienne, et qu'une treizième porte s'ajoute — au-delà, ce n'est plus un
barrage et il faut rouvrir la question plutôt qu'ajouter une ligne.

**Ce qui a été repoussé n'est pas supprimé.** Les matières d'un professeur,
la classe d'un élève et les critères d'une école font marcher le
rapprochement. Elles sont posées par le **même moteur de parcours**, à
`/profil/completer`, et non par un écran par rôle — un écran par rôle, c'est
un écran qu'on oublie d'écrire, et c'est ce qui manquait : **un élève
n'avait aucun endroit pour déclarer sa classe sur le site**.

#### Le piège, et comment il est gardé

Les quatre écritures qui lisent ces réponses — `attachLearner`,
`attachDocuments`, `attachTeacherProfile`, `attachInstitutionNeeds` côté
téléphone, `competences.declarer` côté site — ont dû **suivre** le
déplacement. Laissées à l'inscription, elles auraient reçu des réponses
vides et n'auraient rien écrit, sans rien lever.

C'est le défaut du 28/10 : un professeur inscrit sans matières s'affiche
chez les familles, son onglet d'offres reste vide, aucune recherche par
matière ne le trouve. **Inscrit, visible, introuvable** — trois pannes,
aucune erreur.

Trois gardes existantes ont mordu et ont été retournées plutôt que
supprimées : `competences-inscription.test.ts`, `document_upload_test.dart`,
`onboarding_spec_test.dart`.

#### Ce que ce lot coûte, et qui est assumé

La **fonction du responsable** d'une école était obligatoire à
l'inscription, parce qu'elle engage une responsabilité. Elle reste
obligatoire, mais dans la complétion — et la complétion est facultative.
Une école qui appuie sur « Plus tard » garde donc un responsable sans
fonction déclarée, ce qui n'était pas possible avant.

#### Deux défauts trouvés au passage

- `.choice--compact` était employée dans le parcours d'inscription et
  **n'existait nulle part**. Les trois moments d'une journée prenaient une
  ligne chacun : un professeur qui déclarait six jours voyait dix-huit
  lignes au lieu de six rangées de trois. La garde des classes ne balayait
  que `screens` et `components` — elle balaie quatre dossiers et `App.tsx`
  désormais.
- Il n'y avait **aucun dialogue** dans ce dépôt. La charte le nomme depuis
  la v2 et lui donne deux jetons, `voile` et `ombre-dialogue` ; aucune règle
  ne les employait.

« Simplifier les inscriptions : max 3 infos — nom, prénom, numéro », plus un
pop-up de complétion ensuite.

### Lot 6 — Le bouton (+) ✅

Bouton d'ajout sur l'écran principal du tableau de bord, des deux côtés.

**Qui en a un, et qui n'en a pas.** Le critère est ce que le rôle crée
vraiment — pas ce qui remplirait son écran.

| Rôle | Site | Téléphone |
| --- | --- | --- |
| Professeur | cours en direct, cours vidéo, quiz | les mêmes trois |
| École | offre d'emploi, classe | offre d'emploi, recruter un professeur |
| Élève | **aucun** | **aucun** |
| Exploitation | **aucun** | **aucun** |

Un élève ne crée rien : il achète des cours, réserve des places, passe des
quiz. Un (+) sur son tableau serait un bouton décoratif, et la charte les
refuse. C'est écrit comme une **épreuve** et non comme une absence : sans
elle, quelqu'un ajouterait un jour trois entrées au hasard pour remplir
l'écran.

**Les deux listes ne comptent pas pareil pour une école, et c'est un fait
du produit** : le site mène à `/configuration` pour créer une classe, le
téléphone n'a aucun écran pour cela. La garde constate l'écart au lieu de
l'interdire, et n'exige l'identité que sur les trois créations d'un
professeur — c'est lui qui publie, et lui qui passe d'un support à l'autre.

#### Deux défauts attrapés par mes propres gardes

- Une entrée du menu de l'école pointait sur **le tableau de bord
  lui-même**. La feuille se serait ouverte, fermée, et rien ne se serait
  passé — le genre de défaut qui passe une relecture parce que « ça ne
  plante pas ».
- Le texte « Des chapitres, vendus à l'unité » promettait une vente. La
  charte ne promet que ce qui est mesuré : c'est devenu « au prix que tu
  fixes », qui est un fait et dit quelque chose d'utile.

La garde la plus importante vérifie que **chaque action mène à une route
qui existe** : un bouton vers une page absente s'affiche très bien, et
c'est à l'appui qu'on tombe sur « Page introuvable ». Vérifiée en lui
donnant une route inventée.

### Lot 7 — Vidéos et ressources, première moitié ✅

| | État |
| --- | --- |
| **A1** modèle Vidéo/Ressource | ✅ migration `0070`, à poser |
| **A2** import en parties, reprise | ✅ serveur + téléphone + site |
| **A3** formulaire et brouillon | ✅ règles pures, deux clients liés |
| **A4** ressources d'une séance | ✅ serveur + téléphone |
| **A8** lecteur | ✅ reprise, vitesse, repères, sous-titres |

#### A4 — la faille qui n'était pas évidente

La politique RLS de `0070` autorise un inscrit à lire une ressource
**parce qu'elle est posée sur une séance où il est inscrit** — c'est ce qui
fait marcher A4. Mais elle autorise aussi, mécaniquement : poser la
ressource d'un **autre** professeur sur ma séance la rend lisible à mes
inscrits, sans qu'ils l'aient payée et sans que son auteur le sache.

La barrière est donc dans la route, pas dans la politique — et une garde
la tient. Rien ne lèverait sinon : la pose réussit, la lecture réussit, le
contenu d'un autre circule.

**Un `PUT` qui remplace, et non trois routes.** Ajouter, retirer,
réordonner : trois occasions de laisser la liste dans un état que personne
n'a voulu. Le coût assumé : deux professeurs qui composent la même séance
en même temps se recouvrent, le dernier gagne — une séance a un professeur.

#### A8 — ce qui est fait, et le choix de l'endroit

La reprise et la vitesse. Trois règles écrites et éprouvées, parce qu'une
reprise au mauvais endroit **ne se signale pas** : elle ne lève rien, elle
agace — et on n'écrit pas au support pour dire « ça reprend trois secondes
trop loin », on referme.

| Règle | Pourquoi |
| --- | --- |
| Sous **10 s**, on recommence | huit secondes, c'est avoir ouvert puis refermé |
| À moins de **30 s** du bout, on recommence | c'est le générique ; reprendre là fait croire à une vidéo cassée |
| Recul de **5 s** | on perd le fil d'une phrase coupée au milieu |

Une épreuve compare les deux règles sur trente points : si « retenir » et
« reprendre » divergeaient d'une seconde, on reprendrait une position jamais
retenue — c'est-à-dire la précédente.

**Les positions vivent dans `SharedPreferences`, pas dans la base.** La
question est toujours la même : qu'est-ce qu'on perd ? Une position perdue
fait repartir un cours du début, ce qui est désagréable une fois. C'est
l'inverse des étiquettes d'envoi (A2), qui vivent au serveur parce que les
perdre rend des parties **payées** inassemblables.

⚠ **Ce que cela implique** : les positions ne suivent pas d'un appareil à
l'autre. Un élève qui ouvre le même cours sur le téléphone de son frère
repart de zéro.

La purge du septième jour (lot 4) oublie aussi la position : sans cela, la
reprise proposerait « 42 minutes » dans une vidéo qui n'est plus là.

#### Un piège de renommage, et sa garde

`0070` posait un prédicat `se.parent_id = my_parent_id()`. La **fonction**
existe — elle survit en alias depuis que `parents` est devenue `students` —
donc le prédicat avait l'air juste. La **colonne**, non : elle s'appelle
`student_id`. La migration serait tombée à la pose, sur la base de
production, avec un message ne disant pas laquelle des deux politiques
l'emploie.

`colonnes-renommees.test.ts` refuse désormais qu'une migration postérieure
au renommage, ou le Worker, nomme une des six colonnes renommées.

#### A1 — le piège trouvé avant d'écrire

Ce qui existait portait presque tout, mais **au mauvais niveau** :
`video_courses` tient la matière, le niveau, le prix et l'auteur ;
`course_items` ne tenait que le titre et le fichier. Une ressource ne
pouvait donc pas exister sans un cours autour d'elle — alors qu'A4 demande
de rattacher une ressource **existante** à une séance.

**La RLS de `course_items` passait entièrement par `chapter_id`.** Rendre
cette colonne nullable sans y toucher aurait rendu toute ressource de
bibliothèque invisible à son propre auteur : la ligne existe, l'écran la
demande, le serveur rend zéro ligne, et rien ne le signale. Les politiques
sont refaites sur `owner_teacher_id` — une comparaison au lieu d'une
jointure à trois tables sur chaque ligne lue.

**Une asymétrie assumée** : `chapter_id` reste une colonne (1-N), les
séances passent par une liaison (N-N), parce qu'une même ressource sert au
cours du mardi et à la révision du samedi. Tout passer en liaison serait
plus régulier et demanderait de réécrire chaque requête qui lit
`chapter_id` — le lecteur, le formulaire, la vitrine, la purge hors ligne.

#### A2 — ce que la reprise a coûté

Le dépôt passait par une adresse présignée et **un seul `PUT`** : une
coupure à 90 % perdait les 90 %. C'est un envoi en parties désormais, avec
quatre opérations R2 et quatre routes.

**L'état de l'envoi vit au serveur**, pas dans le téléphone. Les étiquettes
(`ETag`) sont ce qui permet de recoller : gardées dans le téléphone, une
réinstallation les perd et les parties déjà payées deviennent
inassemblables. Au serveur, la reprise marche depuis n'importe quel
appareil — et c'est le cas courant : on dépose depuis le téléphone de
l'école, on finit depuis le sien.

**Trois choses que les tests protègent**, et aucune ne lève en production :

- les parties sont **triées au recollage**, quel que soit l'ordre où elles
  reviennent — une reprise les confirme dans le désordre, et S3
  produirait sinon un fichier mélangé qui se lit jusqu'au premier saut ;
- un **200 portant une erreur** n'est pas un succès — S3 répond avant la
  fin de l'opération, et juger sur le code HTTP annoncerait une vidéo
  prête devant un lecteur noir ;
- la signature **change avec le numéro de partie** : la preuve que
  `partNumber` et `uploadId` sont vraiment dans ce qui est haché, et pas
  collés à l'URL après coup.

**Une contrainte à connaître** : R2 suit S3, donc une partie fait au moins
**5 Mio**. Sur une ligne à 200 kbit/s c'est trois minutes et demie, et
c'est ce qu'on perd au pire. Impossible de faire mieux sans quitter R2.

Le temps restant ne s'affiche **qu'après une partie confirmée et trois
secondes** — un débit calculé sur deux secondes de mobile annonce « il
reste 12 secondes » pendant huit minutes, et un chiffre faux fait refermer
l'application. L'avancement se compte en **parties confirmées** et non en
octets partis : une barre qui recule fait croire à une panne.

**Un défaut de testabilité corrigé au passage** : le client qui parle au
stockage était créé dans la méthode, donc l'envoi des parties n'était
éprouvable par aucun test — précisément là où se joue la reprise. Il est
injecté, avec un `Dio()` neuf par défaut.

#### A8 — les repères, et le troisième état

Les règles étaient écrites et éprouvées depuis le 09/12 (`Repere`,
`partDuRepere`) ; il manquait la barre. `BarreDeLecture` la pose, partagée
entre le lecteur de cours et la rediffusion.

**Un repère ne se tape pas.** Un trait de 2 px sur une barre de 4 px n'est
pas une cible ; le rendre tapable demanderait 44 px, qui recouvriraient la
barre et voleraient le glissement — le geste principal. Les boutons
« Reprendre à » restent le chemin pour sauter. Le repère **montre**, le
bouton **emmène**.

**`repondu` passe à trois états**, et c'est ce que l'écriture de la barre a
révélé : avec deux, une rediffusion — qui n'a que des chapitres — dessinait
quatre cases vides, et l'élève y lisait « quatre questions manquées » là où
il n'y en a aucune. `null` = un chapitre, `false` = un point de contrôle
manqué, `true` = répondu. Le disque n'apparaît que pour les deux derniers.

#### A8 — les sous-titres, et le dépôt qui a l'air réussi

Toute la chaîne était à construire : rien, nulle part. Migration `0071`,
trois opérations Stream, trois routes, les deux clients.

**La raison d'être de `sous-titres.ts`** : un sous-titre refusé ne lève rien.
Cloudflare accepte le fichier, répond 200, et le lecteur n'affiche
simplement aucun texte. Le professeur voit « déposés », l'élève ne voit
rien, et personne n'apprend pourquoi. Trois refus à la porte :

| Refus | Le cas réel |
| --- | --- |
| Pas `WEBVTT` en première ligne | un `.srt` renommé — les outils de transcription rendent du SRT par défaut |
| Aucun `-->` | un fichier qui n'a que son en-tête : accepté partout, n'affiche jamais rien |
| Plus lourd que 512 Kio | quelqu'un qui choisit sa vidéo au lieu de son `.vtt` |

Et trois nettoyages, chacun réparant un fichier qui s'affiche vide : la
marque d'ordre des octets (le Bloc-notes l'écrit par défaut, et elle se place
**avant** `WEBVTT`), les fins de ligne `\r\n`, et le saut de ligne final.

**La colonne n'est posée qu'après le dépôt chez Stream.** Dans l'autre
ordre, un refus laisserait la base annoncer des sous-titres qui n'existent
pas : le lecteur les demanderait, recevrait 404, n'afficherait rien, sans
rien dire.

**Le français seul**, et c'est une décision. Le pular, le maninka et le
soussou s'écrivent de plusieurs façons, et le choix de l'alphabet se valide
*avec des lecteurs*. En ouvrir une est une ligne ; la retirer, non.

⚠ **Ce que cela coûte** : un aller-retour par vidéo ouverte sur le
téléphone, qui rend 404 neuf fois sur dix. `subtitlesLang` ne descend pas
jusqu'à la base locale — l'y faire descendre demande une colonne Drift, une
colonne de synchronisation et leur garde, pour économiser une requête de
quatre cents octets.

#### A2 sur le site — l'étiquette que le navigateur ne voit pas

Le site était resté sur le `PUT` d'un bloc. Il passe aux quatre routes, et
ne garde **aucun état** : il demande au serveur ce qui est déjà passé.
Fermer l'onglet ne perd rien.

Un piège que le téléphone ne pouvait pas rencontrer : **R2 rend l'étiquette
dans l'en-tête `ETag`, et un navigateur ne la lit pas sur une réponse d'une
autre origine** sans `ExposeHeaders: ETag` dans la règle CORS du seau. Sans
cela, `getResponseHeader('etag')` rend `null` alors que l'envoi a réussi —
et l'échec tombe à la fin, après que tout est parti. Le message nomme la
règle à poser plutôt que de dire « échec ».

### Lot 8 — Vidéos et ressources, seconde moitié 🔶 en cours

| | État |
| --- | --- |
| **A5** prix saisi, part en direct | ✅ bornes partagées, part affichée sur les trois écrans |
| **A6** achat Orange Money, reçu, accès immédiat | ✅ le téléphone achète enfin |
| **A7** téléchargement, « Gardé · 38 Mo », espace | ✅ |
| **D2** écrans au DS | ✅ |

#### A7 — le dossier privé, et ce qu'on ne promet pas

« Fichier chiffré » demandait une décision, prise le 11/12 : **dossier privé
de l'application**, et rien de plus promis.

Un vrai chiffrement demanderait de déchiffrer *à la volée* — le lecteur lit
un chemin de fichier, il ne sait pas déchiffrer — donc un serveur HTTP local
dans l'application, de la batterie, et des saccades sur les téléphones
lents. Sur Android, l'espace privé est déjà inaccessible aux autres
applications et aux gestionnaires de fichiers sans *root*, le fichier
n'apparaît ni dans la galerie ni dans « Téléchargements », et une
désinstallation l'emporte.

**Un MP4, et pas le flux HLS.** HLS est un manifeste qui nomme des centaines
de segments : le « télécharger » voudrait dire les récupérer tous et les
recoller, et le lecteur ne lit pas un dossier de segments. Cloudflare
fabrique un MP4 unique à la demande — c'est pourquoi la garde n'est pas
instantanée, et pourquoi « pas encore prêt » n'est **pas** un échec.

**Un dossier à part de `courses/`**, qui tient les vidéos qu'un professeur a
filmées et pas encore envoyées. Les mélanger ferait qu'un élève libérant
l'espace emporterait le cours qu'un professeur attend d'envoyer, sur un
téléphone partagé.

**Le conflit avec le lot 3.** Une épreuve interdisait tout bouton de
téléchargement dans le lecteur et le catalogue. En la lisant, la décision
portait sur les **ressources** — « ce qu'on gagnerait en forçant la copie
est un exercice qu'on a payé » — pas sur les vidéos. La garde est resserrée
sur ce qu'elle protège : le mot « Télécharger » reste interdit **à
l'écran**, une ressource ne se garde toujours pas, et deux épreuves neuves
tiennent que le bouton n'apparaît que sur une vidéo et seulement derrière le
droit du serveur. Elle ne cherche plus que dans les chaînes affichées — elle
butait sur les noms de types — et une épreuve prouve qu'elle mord encore.

#### D2 — ce que « au DS » voulait dire ici

Quatre écrans, et quatre écarts différents :

| Écran | L'écart |
| --- | --- |
| État « non abonné » | **écrit à la main dans le lecteur**, avec ses tailles de police et ses couleurs. Devenu `EtatFerme` dans le kit : statut, repère, chemin — et le repère disparaît au lieu d'écrire « dans null jours » |
| Formulaire direct | six tailles de police tapées en chiffres, dont une à 13 px — sous le plancher de la charte. Et un « Touchez-le » seul de son espèce dans un écran qui tutoie partout |
| Formulaire vidéo | douze alias de couleurs dépréciés |
| Fiche ressource | **l'écran n'existait pas.** A3 avait été fait comme des règles pures, sans formulaire qui s'en serve |

38 alias dépréciés retirés sur les trois écrans. Pas plus : le dépôt a
tranché que la famille se vide **écran par écran** — 641 emplois restants,
et un renommage d'un bloc ferait un diff illisible qui ne dirait rien.

Le site n'avait aucun écart : ses écrans portent des classes du système,
zéro couleur et zéro pixel en dur. Seule une ligne que je venais d'ajouter
pour A5 portait un `style` en ligne — remplacée par `field__error`.

#### A5 — cinq endroits, trois faux

Les bornes d'un prix vivaient en chiffres à cinq endroits. Trois étaient
faux, et chacun d'une façon différente :

| Où | Ce qu'il disait | Ce que le serveur disait |
| --- | --- | --- |
| Formulaire vidéo, téléphone | **aucun maximum**, et zéro refusé | 0 à 2 000 000 |
| Écran du direct, site | **aucun maximum** | 1 000 à 1 000 000 |
| Studio, site | aucune borne du tout | 0 à 2 000 000 |

Ce que cela donnait est précisément ce qu'A5 demande d'éviter : la demande
dit « part affichée **en direct** », donc on tape 5 000 000, l'écran répond
« il te revient 4 000 000 GNF », puis le serveur refuse. **Le chiffre
rassurait au moment où il était faux.**

Les quatre bornes sont déclarées dans `shared/formules/formules.json`, et les
trois épreuves — serveur, site, téléphone — les y comparent. Le studio du
site affiche désormais la part, lui aussi : il ne montrait que le prix.

**Le zéro n'est permis que pour une vidéo**, et c'est une décision, pas une
asymétrie oubliée : un cours offert fait venir du monde sur les suivants ;
une séance en direct coûte une salle de visioconférence à chaque fois, et
quinze places offertes se remplissent sans que personne vienne.

#### A6 — le bouton qui menait à un mur

Le serveur encaissait depuis le 23/10, le site s'en servait. Le téléphone
portait « Acheter · 25 000 GNF » et « Ouvrir le cours » — **deux boutons,
une seule destination** : le lecteur. Celui-ci demandait l'adresse de la
vidéo, le serveur la refusait faute d'achat, et l'élève lisait « Vidéo
indisponible » après avoir appuyé sur un bouton qui annonçait un prix.

Le geste le plus important du produit ne marchait pas sur l'appareil où il
se fait, et rien ne le signalait : les deux routes existaient, les deux
écrans existaient, aucune épreuve ne comparait les deux destinations.

**Trois règles, écrites hors du widget** parce qu'elles se trompent sans
rien lever :

| Règle | Ce qui arrive sans elle |
| --- | --- |
| Un état inconnu reste une attente | l'ouvrir donne un cours impayé ; l'annoncer échoué dit « rien n'a été débité » à quelqu'un qui vient de taper son code |
| Trente relectures, puis on s'arrête | une boucle oubliée est une facture, sur un forfait guinéen |
| S'arrêter n'est pas échouer | le webhook peut encore arriver ; l'écran le dit au lieu de conclure |

**Le reçu porte la référence de l'opérateur.** Un reçu qui ne porte que le
montant et la date ne prouve rien : il se retape. La référence est la seule
chose qu'on puisse dicter au support, et la seule qu'une famille puisse
opposer à « nous n'avons rien reçu ». `GET /purchases/:id` la rend désormais,
avec le titre du cours.

Deux textes du site corrigés au passage : « **Validez** le paiement sur
**ton** téléphone » mélangeait les deux adresses, et « ouvre l'application
pour le regarder hors connexion » promettait A7, qui n'est pas construit.

### Lot 9 — Le direct 🔶 B4 reste

| | État |
| --- | --- |
| **B1** formulaire de création | ✅ le titre et la description étaient envoyés sans jamais être saisis |
| **B2** enregistrement automatique, indicateur | ✅ déjà fait |
| **B3** rattrapage, repères, alerte | ✅ |
| **B4** un seul objet « séance » | ⬜ à vérifier |
| **D3** repère « Direct du … » | ✅ |

#### B1 — deux champs envoyés, jamais affichés

`_titre` et `_description` étaient déclarés, libérés, et **envoyés au
serveur** par le formulaire du téléphone. Aucun des deux n'était à l'écran.

Chaque séance créée depuis le téléphone partait donc avec un titre vide, et
rien ne le signalait : la grille retombe sur le nom de la matière, donc
l'écran de l'élève avait l'air normal. Le professeur n'avait simplement
aucun moyen de nommer son cours — ni de dire ce qu'on y ferait.

Le site avait le titre, pas la description : la colonne existait depuis le
début et aucun des deux clients ne la remplissait. Une séance se vend sur ce
qu'on y fera, et « Mathématiques · 10e année » ne le dit pas.

#### B2 — déjà fait, et bien fait

L'egress démarre à l'ouverture de la salle, dans la route, et **pas sur un
bouton**. La bannière le dit à tout le monde, et l'information vient du
serveur : quinze élèves mineurs filmés pendant 90 minutes doivent le savoir.

Un détail qui méritait d'être laissé tel quel : si l'egress refuse de
démarrer, la salle s'ouvre quand même. L'inverse — refuser d'ouvrir parce
qu'on ne peut pas enregistrer — annulerait un cours payé pour une
rediffusion.

#### B3 — trois manques, trois raisons

| Manque | Ce qu'il coûtait |
| --- | --- |
| Aucun écran « Rattrapage » | la rediffusion coûte un encodage et du stockage, et on n'y arrivait que par la preuve de présence d'une séance précise. Il n'y avait **aucun endroit** où voir ce qu'on avait à rattraper |
| Les repères ne disaient pas si l'élève avait répondu | un repère qui ne le dit pas oblige à y aller pour le savoir — exactement ce qu'un élève qui révise ne veut pas faire |
| Aucune alerte « prêt » | celui qui a manqué la séance essaie une fois, lit « en préparation », et ne revient pas |

**L'alerte est posée sur la bascule d'état, et nulle part ailleurs.**
L'enregistrement est constaté paresseusement, quand quelqu'un demande la
rediffusion, et l'état est persisté dans la foulée : la transition vers
`READY` n'a donc lieu qu'une fois. C'est ce qui rend l'alerte idempotente
sans table de suivi.

**La liste montre les trois états**, pas seulement les rediffusions prêtes.
Une liste qui ne montrerait que « prêt » serait vide juste après le cours —
c'est-à-dire au moment où on la consulte — et l'élève conclurait qu'il n'y a
rien à rattraper.

#### D3 — une date qui violait la charte depuis le début

Le lecteur écrivait `'${quand.day}/${quand.month}/${quand.year}'`, soit
« 17/10/2026 » — la forme que la charte interdit explicitement pour une date
dans un texte. Devenu « Direct du 17 octobre ».

Le mot « Direct » n'est pas décoratif : cette vidéo n'est pas un cours
enregistré, c'est **un direct qui a eu lieu**. L'élève y entend le professeur
répondre à des questions et s'arrêter sur ce qu'un autre n'avait pas
compris. Sans repère, il croit regarder un cours mal monté.

### Lot 10 — Le profil personnel ⬜

Photo, informations, publications, formulaires, quiz, formations,
actualités, services, culture et informations.

## Ce qui attend une action du propriétaire

| Quoi | Pourquoi |
| --- | --- |
| ~~Poser `0069`, `0070`, `0071`~~ | ✅ **Posées le 11/12** par `scripts/push-migrations.mjs`. L'état de la base a été vérifié avant et après : `revenus_enseignant` à 80 %, `course_items.owner_teacher_id`, `session_resources`, `course_items.subtitles_lang`, et les deux politiques RLS de `course_items` refaites sur le propriétaire |
| Recoller le texte des tâches **C1-C3** | Perdu à une compaction ; C2 et C3 sont bloqués dessus |
| Confirmer `minimumEleves` | La section `ecole` de `formules.json` a été reconstruite depuis les tests ; cette seule valeur n'était pas déductible, mise à 1 |
| Trancher les deux conflits restants | Barre d'onglets en bas, et cinq entrées de navigation |
| **Exposer `ETag` dans la règle CORS du seau R2** | Sans cela, le dépôt d'une vidéo **depuis le site** échoue à la dernière partie, alors que tous les octets sont passés. Le téléphone n'est pas concerné. Dans Cloudflare → R2 → le seau → Settings → CORS Policy : `AllowedMethods: PUT`, `AllowedOrigins: <le site>`, `ExposeHeaders: ETag` |

### Poser une migration, désormais

`backend/scripts/push-migrations.mjs`, rejouable, avec un registre
`schema_migrations` en base.

**Pourquoi il a fallu un second secret** : la clé de service parle à
PostgREST, qui lit et écrit des *lignes*. Elle ne sait pas exécuter
`alter table`. Le DDL passe par l'API de gestion, avec un jeton personnel
— et c'est pourquoi aucun script existant ne posait de migration.

**Le garde-fou de la première fois.** Sur une base qui tournait avant le
registre, celui-ci est vide — ce qui ne veut pas dire « base neuve » mais
« ce script n'a jamais servi ». Sans refus, il aurait rejoué le dossier
depuis `0001` sur la production, et cela n'aurait levé qu'à la première
migration non écrite en `if not exists`, après que les précédentes sont
passées. `npm run db:baseline -- 0068` note ce qui est déjà là sans rien
exécuter, et `--poser` refuse de démarrer tant que ce n'est pas fait.

Le registre est écrit **après** chaque migration, jamais avant : dans
l'autre sens, une migration qui échoue serait notée comme posée, le
passage suivant la sauterait, et la base resterait à moitié migrée sans
que rien ne le dise.

## Les documents de la charte encore à verser

`04-chargement.md`, `05-dialogues.md`, `06-fidelite.md`, `08-edition.md`,
`09-lecteur-video.md`. Chacun appartient au lot qui en a besoin — les verser
tous d'avance remplirait le dépôt de règles que personne n'applique encore.
