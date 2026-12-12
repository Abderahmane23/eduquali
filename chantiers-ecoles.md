# Lot 12 — Les écoles

*Ouvert le 29/10. Suite de `chantiers.md`, dans un fichier à part parce que ce
lot touche un modèle entier — visibilité, classes, groupes, facturation — et
qu'il se poursuivra sur plusieurs séances.*

---

## Ce qui est **déjà posé**, et qu'il ne faut pas refaire

### Migration `0056_ecoles_privees_et_classes.sql` — écrite, **pas appliquée**

| Objet | Ce qu'il fait |
|---|---|
| `institutions.visibility` | `PRIVATE` par défaut. `PUBLIC` expose la fiche et les cours vidéo |
| `institution_classes` | « Terminale A » — une classe d'école, distincte du groupe `CLASSE` de 0040 |
| `institution_class_subjects` | `(classe, matière, professeur)`. **C'est cette ligne qui fait le groupe de matière**, et qui désigne son administrateur |
| `institution_class_students` | les élèves de la classe. Mêmes colonnes que `teacher_students` : nom, numéro à neuf chiffres, compte quand il existe |
| `chat_groups.parent_id` | l'arbre. Une matière pointe sur sa classe |
| `chat_groups.kind` | ajout de `CLASSE_ECOLE` et `MATIERE` |
| `est_membre_groupe` | étendue aux deux nouvelles formes, **les trois anciennes recopiées** |
| `est_admin_groupe` | nouvelle. Le professeur d'une matière administre son groupe |

**Le défaut de visibilité est l'inverse de celui des cours vidéo (0048), et
c'est délibéré** : un cours est publié *pour* être vendu, donc un défaut privé
l'aurait retiré du catalogue en silence. Une école s'inscrit pour gérer ses
classes ; sa présence au catalogue est un service en plus, qui se demande.

Les écoles déjà inscrites restent `PUBLIC` — les retirer sans prévenir leur
enlèverait quelque chose qu'elles ont peut-être commencé à utiliser.

### ⚠ La règle qui ne se négocie pas

**Rendre une école publique n'ouvre aucun groupe.** Ces groupes portent des
conversations entre adolescents et leurs professeurs ; lier leur accès à la
visibilité d'une fiche serait le genre de raccourci qu'on ne rattrape pas une
fois en production.

`ecoles-privees.test.ts` vérifie que `est_membre_groupe` **ne lit jamais**
`visibility`. Le garde a été cassé exprès pour le prouver.

**Il n'y a toujours aucune table de membres.** La règle du 04/10 tient : on
appartient à un groupe parce qu'on enseigne cette matière ou qu'on est inscrit
dans cette classe, et on cesse d'y appartenir au moment où cela cesse d'être
vrai. **Ajouter un élève à la classe EST l'invitation.** Il n'y a ni code, ni
lien à partager, ni rôle stocké — un rôle stocké survivrait au départ du
professeur, qui garderait la main sur un groupe d'adolescents.

### Le tarif — `shared/formules/formules.json`

```
ecole : { code: 'ECOLE', prixParEleveGnf: 15000, periode: 'mois', minimumEleves: 1 }
```

**Il n'existait aucun tarif établissement dans le dépôt** — seulement FREE, PRO
et MASTER, tous individuels. Ce n'était donc pas un prix à corriger mais un
modèle à ajouter : un prix **par unité**, que les formules ne savaient pas
exprimer.

`ecoles-privees.test.ts` balaie les deux clients à la recherche du nombre, pour
qu'il ne soit jamais recopié dans un écran. C'est la leçon de
`commissionVente`, qui vivait à quatre endroits dont trois se contredisaient.

> ⚠ `periode: 'mois'` est **à confirmer**. Une école raisonne souvent en année
> scolaire, et un tarif annuel ne se négocie pas comme un mensuel.

---

## Ce qui reste à faire

### 1. Le compte d'un professeur ajouté par son école

**Décision du 29/10 : l'école crée un compte neuf. Elle n'attache jamais un
compte existant.**

Ce que fait `/institution/teachers` aujourd'hui (ligne ~6428) et qu'il faut
**changer** :

```ts
if (existant) {
  if (existant.role !== 'TEACHER') return 409
  teacherId = await teacherIdOf(existant.id)   // ← attache en silence
}
```

Une école peut donc aujourd'hui rattacher à son personnel quelqu'un qui n'a
rien demandé, et ce professeur le découvrirait en ouvrant son application.

**À écrire :**

- [x] **Un numéro déjà pris est signalé à l'école**, pas attaché. *(29/10)*

      La branche `if (existant)` ne résout plus de `teacherId` : elle rend un
      409 avec `motif: 'numero-deja-pris'`. Et la lecture ne ramène plus que
      `id` — l'ancienne version distinguait « un compte qui n'est pas
      professeur », c'est-à-dire qu'elle donnait le **rôle** de n'importe qui
      à qui tape des numéros. Une école en tape des dizaines par import.
- [x] **Le chemin inverse**, côté message. *(29/10)*

      La base l'empêchait déjà — `profiles_phone_unique` (0054). Ce qui
      manquait était la phrase : l'ancienne disait « vos cours et vos
      paiements y sont déjà », **faux** pour un professeur dont l'école vient
      d'ouvrir le compte, et qui en conclut qu'il s'est trompé de numéro.

      Un seul message couvre les deux cas : « Connectez-vous plutôt que de
      recommencer. Si c'est votre école qui l'a ouvert, votre direction vous
      a remis un mot de passe provisoire. »

      **Le serveur ne dit pas laquelle des deux situations**, et c'est voulu :
      répondre « ce compte a été ouvert par une école » apprendrait quelque
      chose sur la personne à qui essaie des numéros.
- [x] **La voie de rattachement.** *(29/10, migration `0057`)*

      L'école **propose**, le professeur **décide**. Trois routes :
      `POST /institution/teachers/inviter`, `GET /teacher/invitations`,
      `POST /teacher/invitations/:id`.

      **Pas de table d'invitations.** Une seconde source sur la même relation
      aurait fallu tenir d'accord avec `institution_teachers` à chaque
      acceptation, chaque refus, chaque départ. L'état **est** la relation :
      `INVITED` veut dire « proposée, pas encore acceptée », et la liste du
      personnel ne montre que les `ACTIVE`.

      ⚠ **L'invitation ne devient pas l'annuaire qu'on vient de fermer.**
      L'école reçoit la **même** réponse dans les trois cas — compte
      professeur, compte d'un autre rôle, numéro inconnu — et cette réponse
      est construite **avant** toute lecture, puis rendue telle quelle. Écrit
      autrement, il aurait suffi d'un `if (!prof) return …` ajouté six mois
      plus tard « pour mieux expliquer » pour rouvrir l'oracle.

      La formule est conditionnelle pour la même raison : « invitation
      envoyée » affirmerait qu'il y a un destinataire.

      **Et la base tient la même règle que la route.** Les routes passent par
      la clé de service, mais un client d'école parle aussi à PostgREST en
      direct : sans `with check (status in ('INVITED','ENDED'))`, il
      écrirait `ACTIVE` sur sa propre ligne et s'attribuerait le professeur —
      en contournant exactement ce que la route refuse. Symétriquement, le
      professeur ne peut répondre que depuis `INVITED`, sinon il reviendrait
      dans un établissement qui l'a congédié.

      *Le refus écrit `ENDED` plutôt que d'effacer : supprimer laisserait
      l'école réinviter en boucle sans savoir qu'elle insiste.*

      > **Le fil tendu n'a pas sonné tout seul.** `ecole-ajoute-professeur`
      > gardait « la route de rattachement n'existe pas encore » en cherchant
      > `app.post('/teacher/ecoles` — un nom que je n'ai pas retenu en
      > écrivant la route. **Un garde qui vise un nom de chemin ne garde pas
      > une capacité, il garde une orthographe.** Remplacé par son inverse.

### 2. La page de configuration

Ouverte par le paiement : l'école paie pour *n* élèves, et c'est ce nombre qui
donne accès à la page.

- [x] **L'écran, sur le site.** *(30/10, `/configuration`, onglet en tête
      de la barre de l'école)* — un directeur qui ne trouve pas par où
      commencer repart.
- [x] **Étape 1 — les professeurs.** ✅ *(30/10)* — `AjouterProfesseur` dans
      `Configuration.tsx`. Nom, prénom, numéro ; le compte est créé et le
      **mot de passe provisoire s'affiche**, avec « recopiez-le maintenant :
      il ne sera plus affiché ».

      ⚠ **Et c'était un trou béant, pas une finition.**

      « Inviter un professeur » disait : *« Pour quelqu'un qui n'a pas de
      compte, utilisez “Ajouter un professeur”. »* **Ce bouton n'existait
      nulle part** — ni sur cette page, ni ailleurs sur le site. Le seul
      chemin visible, l'invitation, ne marche que pour quelqu'un qui a *déjà*
      un compte.

      Autrement dit : le cas principal — une école qui inscrit ses
      professeurs, ce qui est tout l'objet de cette page — n'avait pas
      d'écran. Rien ne levait, rien ne s'affichait. La page était complète à
      l'œil et inutilisable pour ce qu'on venait y faire.

      Un compte qui existait déjà se lit **autrement** : `motDePasse` est nul
      — on ne réinvente pas le mot de passe de quelqu'un parce qu'une
      deuxième école l'embauche — et l'écran le dit, sinon le directeur
      attendrait un code qui ne viendra pas.
- [x] **Étape 2 — les classes.** *(30/10)* « Terminale A », son niveau, et
      la matière de chaque professeur. Chaque ligne crée un sous-groupe sous
      celui de la classe, administré par ce professeur-là.
- [x] **Étape 3 — les élèves, par lot.** *(30/10)*

      **Aucun format imposé.** La liste existe déjà — sur un cahier, dans un
      tableur, dans un message. Exiger « nom, virgule, numéro » obligerait à
      la retaper, et un directeur qui retape saisit les élèves un par un.

      `lib/liste-collee` accepte les cinq séparateurs réels — virgule,
      point-virgule, tabulation *(un collage depuis Excel)*, tiret, rien —
      et les numéros mis en forme, `+224` compris.

      La règle tient en une phrase : **le numéro est ce qui ressemble à un
      numéro à la fin de la ligne, le nom est tout le reste.**

      ⚠ **L'ancre de fin de ligne n'est pas un détail**, et mon épreuve ne le
      prouvait pas. Une liste d'école porte très souvent la **date de
      naissance** — c'est ce qui distingue deux homonymes. « 2010-05-12 »
      fait dix caractères de chiffres et de tirets, donc exactement ce à quoi
      un numéro ressemble : sans l'ancre, la date devient le numéro et le
      vrai numéro disparaît dans le nom. Rien ne lèverait ; le serveur
      refuserait pour « numéro invalide » et le directeur chercherait
      l'erreur dans sa liste, où il n'y en a pas.

      *Trouvé en cassant l'ancre : l'épreuve d'avant (« un chiffre dans le
      nom ») passait sans elle.*

      **Une ligne sans numéro n'est pas jetée** : elle part au serveur, qui
      la refuse en la nommant. L'écarter ici serait pire — coller trente
      lignes et en voir vingt-huit arriver sans savoir lesquelles manquent.
- [x] **La création des groupes, en une fois et atomique.** *(29/10,
      migration `0058`)*

      Poser « Terminale A » avec sept matières demande **seize écritures** :
      la classe, sept liens, le groupe de la classe, sept groupes de matière.
      PostgREST n'a pas de transaction — seize appels, donc seize occasions
      de s'arrêter au milieu sur un réseau guinéen.

      `creer_classe` est **une** transaction : elle aboutit entière ou ne
      laisse rien. Et elle est **rejouable** (`on conflict do update`), parce
      qu'un directeur dont l'appel a coupé réappuiera — sans cela il
      obtiendrait une seconde « Terminale A » portant la moitié des groupes.

      ⚠ **Et elle a failli rouvrir l'appropriation par la porte de
      derrière.** `est_membre_groupe` lit `institution_class_subjects` : y
      poser un `teacherId` suffit à donner à cette personne l'accès au
      groupe. L'école ne peut plus s'attribuer un professeur par
      `/institution/teachers` — mais elle l'aurait mis dans une classe, et il
      se serait retrouvé dans ses groupes sans jamais avoir répondu.

      La route exige donc un lien `institution_teachers` **`ACTIVE`**,
      c'est-à-dire une invitation acceptée.
- [x] **Les élèves par lot.** *(29/10)* `ajouter_eleves` accepte jusqu'à deux
      cents lignes. **Une ligne fautive n'arrête pas l'import** : elle est
      rendue avec son motif, pour que le directeur corrige celle-là
      seulement. Tout annuler pour une faute de frappe ligne 57 le ferait
      saisir les élèves un par un — ce que cette page existe pour éviter.

      *Le numéro est rangé à la forme nationale à l'entrée : c'est par lui
      que l'élève sera reconnu le jour où il ouvre un compte.*
- [x] **Le décompte facturé**, rendu par `GET /institution/classes`.
      Calculé **sur le serveur** et non à l'écran : deux additions de la même
      chose finissent par différer, et celle-ci porte sur de l'argent.

      Le tarif vient de `TARIF_ECOLE_PAR_ELEVE`, lié par épreuve à
      `shared/formules/formules.json` — `formules.ts` déclare, le test
      rattache, comme pour `FORMULES`.

- [x] **Le dépassement : on facture la différence.** *(30/10, migration
      `0059`)*

      Une école qui dépasse le nombre d'élèves payé **n'est pas arrêtée**.
      C'est le bon sens du refus : arrêter l'ajout obligerait un directeur,
      en pleine rentrée, à choisir entre payer d'abord et inscrire sa classe
      — et ce qu'il ferait, c'est **inscrire moins d'élèves**. Le produit
      perdrait l'usage et l'argent.

      `facturer_ecole` n'émet que **la différence** entre les élèves actuels
      et ceux déjà facturés pour la période. Elle est appelée à deux
      endroits, et c'est ce qui oblige à la rejouabilité :

      * **après chaque import**, pour que le directeur voie le coût au moment
        où il colle sa liste — un prix découvert le mois suivant est la
        meilleure façon de perdre un client qui n'avait rien compris de
        travers ;
      * **par le cron**, pour les écoles qui n'ajoutent rien. Sans lui, une
        école stable serait facturée le mois de son import puis plus jamais :
        la facturation partirait d'un geste au lieu du calendrier.

      *Si elle émettait le total à chaque appel, une école de cent élèves qui
      colle trois listes serait facturée trois cents élèves — et elle aurait
      raison de le contester.*

      **Le dû est la somme des lignes, jamais un solde.** Un solde devrait
      être mis à jour par chaque ajout, chaque retrait, chaque paiement, et
      le jour où l'un des trois oublie, c'est le solde qu'on croit plutôt que
      les mouvements. Même règle que les revenus d'un professeur.

      **Le tarif est recopié à l'émission.** Sans `prix_unitaire`, relire une
      facture de l'an dernier la recalculerait au prix d'aujourd'hui — et un
      client qui compare son relevé à ce qu'il a payé verrait deux chiffres
      pour le même mois.

- [x] **Le prorata, les deux formules, et l'échéance.** *(30/10, migration
      `0060` — elle **remplace** le modèle de `0059`)*

      `0059` facturait par **mois calendaire**. Les décisions du 30/10 la
      rendent fausse sur trois points, et aucun ne se rattrape avec une
      colonne `'YYYY-MM'` :

      1. **le mois fait trente jours à partir du paiement.** Payer le 20
         donne accès jusqu'au 19. Un mois calendaire obligerait à décider ce
         que vaut une souscription le 28 — la question même que le prorata
         rend inutile ;
      2. **un élève ajouté ne paie que les jours restants**, arrondi au franc
         **supérieur** : vers le bas, un élève ajouté le dernier jour serait
         gratuit, et le cas zéro demanderait un traitement à part ;
      3. **une formule annuelle à 5 % de remise** — 171 000 GNF par élève et
         par an au lieu de 180 000. La remise paie l'avance de trésorerie.

      Il fallait donc une **fenêtre**, pas un mois :
      `institution_subscriptions` porte `commence_le` / `finit_le`.
      Prolonger crée une **nouvelle ligne** — une date repoussée effacerait
      ce qui a été payé quand.

      `institution_invoices` est **gardée** : les lignes déjà émises sont des
      faits, et on n'efface pas des factures. Elle reçoit `jours_factures` et
      `jours_periode`, sans lesquels une ligne de 3 500 GNF ne s'explique
      pas — *une facture qu'on ne peut pas justifier est une facture qu'on
      conteste.*

      **Le montant est calculé par la base**, jamais par l'appelant : un prix
      calculé côté client est un prix qu'on peut choisir.

      ⚠ **À l'échéance, le service se ferme — les données restent.** Classes,
      élèves, groupes, conversations : rien n'est supprimé, rien n'est à
      reconstruire. Un retard de paiement de deux semaines en début d'année
      est ordinaire, et perdre ses classes pour cela ferait fuir le client au
      lieu de le faire payer.

      **La porte est sur les écritures, jamais sur les lectures.** Une école
      échue doit pouvoir *voir* ses classes : c'est ce qui la convainc de
      renouveler. Fermer la lecture lui montrerait un écran vide, qui
      ressemble à des données perdues.

      *Un élève retiré ne rembourse pas : la période en cours est due, et le
      mois suivant repart du nouveau compte. Une ligne négative serait un
      avoir, et un avoir se décide — ce n'est pas au code de l'inventer.*
### 3. Les groupes sur le téléphone — dans l'esprit de Discord

*Inspiration demandée le 29/10. On prend la **structure**, pas l'habillage : la
charte du produit ne change pas.*

Ce qui se transpose, et pourquoi :

| Discord | Ici | Ce que ça résout |
|---|---|---|
| Serveur → catégorie → salon | École → classe → matière | La hiérarchie existe déjà dans `parent_id` |
| Catégorie repliable | « Terminale A » se replie | Sept matières × quatre classes font vingt-huit lignes à plat |
| Non-lu = ligne en gras + point | idem, point en `encre` | Signale sans réclamer |
| Mention = pastille **rouge** chiffrée | idem, en `rouge` de la charte | **La distinction qui compte** : un non-lu est ambiant, une mention s'adresse à vous |
| Salon muet = grisé, rangé en bas | idem | Un groupe qu'on a mis en sourdine ne doit pas remonter |

Ce qu'on **ne** reprend **pas** : le rail vertical de serveurs (une personne
appartient à une école, pas à douze), les emoji de salon (la charte les
interdit — ils se rendent différemment sur chaque téléphone), et le thème
sombre par défaut (le thème Cahier est clair, pour le plein soleil).

- [x] **L'écran** ✅ *(30/10)* : `_Arbre` et `_Classe` dans
      `chat_groups_page.dart`. Classes repliables, matières en retrait, cible
      48 px. Un groupe dont le parent n'est pas dans la liste **remonte à la
      racine** : on peut être membre d'une matière sans l'être de sa classe —
      un professeur qui n'enseigne qu'une matière là où il n'est pas
      principal — et sans ce rattrapage son groupe disparaîtrait de l'écran
      sans que rien ne le signale.
- [x] **Le non-lu** ✅ *(migration `0061`, `chat_reads` + `marquer_lu`)*. Un
      **curseur**, pas un compteur : un compteur demanderait une écriture par
      destinataire à chaque message et dériverait au premier chemin qui
      oublie. Il ne recule jamais (`greatest`) — une pastille qui revient sans
      raison apprend à l'ignorer, et c'est la seule chose qu'on ne peut pas se
      permettre d'un signal dont tout l'intérêt est qu'on y croie.

      Le non-lu d'une classe repliée est **la somme de ses matières** : sinon
      replier ferait disparaître le signal, et on cesserait d'ouvrir.
- [~] **La mention** — ⚠ **fermé par décision, pas par du code.**

      Je l'avais notée comme « les deux signaux, distincts et testés ». Il n'y
      en a qu'un : **ce produit n'a aucune notion de mention.** Rien dans le
      modèle ne dit qu'un message s'adresse à quelqu'un en particulier.

      En fabriquer une demanderait de décider ce qu'est une mention — un
      prénom dans le texte ? une syntaxe `@` que personne n'a demandée ? — et
      ce n'est pas une décision d'affichage. Afficher deux signaux dont le
      second ne se déclenche jamais serait pire que n'en afficher qu'un : on
      attendrait qu'il serve.

      *C'est écrit dans l'en-tête de `_Arbre`, là où quelqu'un ira chercher
      pourquoi il n'y en a qu'un.*
- [x] **L'ordre** ✅ *(30/10)*, et en **deux** règles parce que les deux
      objets ne se lisent pas de la même façon :

      * le serveur rend la liste **non-lus d'abord, puis par dernière
        activité** (`groupes_de`). C'est le bon ordre pour un flux ;
      * mais une **classe** n'est pas un flux, c'est un repérage. « Terminale
        A » doit rester au même endroit d'une ouverture à l'autre, sinon on la
        cherche au lieu de la toucher. Les classes sont donc rangées par nom
        et **stables** ; les matières **dedans** gardent l'ordre du serveur,
        car c'est là que le signal compte.

      ⚠ **« Muets en bas » est tombé : le silencieux n'existe pas.** Aucune
      table, aucune colonne. Je ne l'ai pas inventé pour satisfaire une ligne
      de ce fichier — une classe repliée joue déjà ce rôle, et c'est
      réversible.
- [x] **Le badge d'administration** ✅ *(30/10)*. `groupes_de` rend
      `estAdmin` avec la liste — un appel par groupe ferait sept
      allers-retours pour une Terminale.

      Il est **à côté du nom** et non au bout de la ligne : au bout il se
      disputerait la place avec la pastille de non-lus, et c'est le non-lu qui
      disparaîtrait — alors qu'il est le seul des deux qui appelle une action.
      Et il est **faux par défaut** : un badge affiché à tort dit « vous
      pouvez agir ici », et on cherche des boutons qui n'existent pas.

### 4. Ce que la visibilité publique expose

- [x] **La section « Écoles » et « Club de révision », filtrées sur
      `PUBLIC`** ✅ — et elles l'étaient **déjà**, par la migration `0056` :
      la politique `etablissement : lecture publique` ne rend que
      `visibility = 'PUBLIC' or owner_id = auth.uid()`.

      Vérifié plutôt que supposé : les deux chemins de lecture
      (`supabase.ts` côté site, `GET /institutions` côté serveur) passent par
      `asUser`, donc par RLS. **Aucun filtre à écrire dans un client** — et
      c'est le bon endroit : un filtre en code s'oublie, une politique non.
- [x] **Le réglage** ✅ *(30/10)* — `GET`/`POST /institution/visibilite`, et
      la carte « Qui voit votre établissement » dans `Configuration.tsx`.

      **La phrase que vous avez demandée est là, et elle est la moitié de
      l'écran :** « Vos groupes restent privés dans les deux cas. » Suivie du
      pourquoi : on n'entre dans un groupe qu'en y appartenant, ce n'est pas
      un réglage mais la façon dont l'appartenance est calculée, et aucune
      option ne peut l'ouvrir.

      Elle est **tenue du serveur** (`groupesPrives`) et non écrite en dur
      dans le navigateur : deux clients diraient sinon deux phrases pour une
      même garantie.

      Trois gardes de plus : la bascule n'écrit **que** `visibility`, ne
      touche **que** `institutions`, et **n'est pas derrière l'abonnement** —
      une école échue doit pouvoir se retirer du public, l'en empêcher serait
      une rétention déguisée en bogue.
- [ ] **« Les cours vidéo de l'école au catalogue »** — ⚠ **bloqué, et pas
      par du travail : par une question.**

      Il n'existe **aucun lien** entre `video_courses` et `institutions`. Un
      cours appartient à un professeur, et rien ne dit qu'une école en
      publie. Donc « ses vidéos » n'a pas de référent dans le modèle
      actuel, et deux lectures tiennent :

      1. **les cours de ses professeurs**, attribués à elle quand elle est
         publique. Dérivable sans migration (`institution_teachers`), et ce
         que ça apporte est réel : le nom de l'école voyage avec les cours de
         ses professeurs. Mais les cours sont **déjà** au catalogue — la
         bascule n'ajouterait que l'attribution ;
      2. **des cours que l'école publie elle-même** — vidéo de présentation,
         cours produits par un club de révision. Demande une colonne
         `institution_id` sur `video_courses`, et un écran pour les déposer.

      (2) est probablement ce que vous voulez pour un *club de révision*, qui
      produit du contenu en son nom. Je ne l'ai pas écrit : inventer un auteur
      institutionnel sur une phrase entre parenthèses engagerait un modèle et
      un écran que personne n'a décrits. **Dites laquelle.**

### 5. Le « club de révision »

- [x] **C'est une école.** *(tranché le 30/10)*

      Même tarif, mêmes classes, mêmes groupes, même facturation. Il se
      distingue par `institutions.type` — valeur `REVISION_CLUB`, ajoutée au
      parcours d'inscription — et par **rien d'autre**.

      Deux modèles pour la même chose finiraient par diverger sur la
      facturation, qui est précisément ce qu'on ne peut pas se permettre de
      voir diverger. `institutions.type` n'a aucune contrainte `check` : il
      n'y avait rien à migrer, seulement un commentaire qui n'énumérait plus
      tous les types.

      *Une épreuve interdit qu'on lui bâtisse une table, une fonction ou une
      colonne à part — mais pas qu'on le nomme : la nommer est exactement ce
      qu'il faut faire.*

---

## Les questions ouvertes

1. ~~**Au mois ou à l'année ?**~~ — tranché le 30/10 : **les deux**, au choix
   de l'école, avec 5 % de remise sur l'année. Le mois fait trente jours à
   partir du paiement, pas un mois calendaire.
2. ~~**Le dépassement du nombre payé**~~ — tranché le 30/10 : on facture la
   différence, **au prorata des jours restants**.
3. ~~**Le professeur déjà inscrit**~~ — tranché le 29/10 : l'école propose,
   il décide. *(migration `0057`)*
4. ~~**Le « club de révision »**~~ — tranché le 30/10 : **c'est une école**.
   Même tarif, mêmes classes, mêmes groupes ; il se distingue par
   `institutions.type`.
5. **Un élève sans compte** reste `INVITED` indéfiniment. Il figure dans la
   classe, **compte dans la facturation**, et ne voit aucun groupe. Faut-il
   le relancer, et par quel canal — aucun opérateur SMS n'est raccordé.

   > ⚠ Le point qui coûte : une école paie pour des élèves qui n'ont jamais
   > ouvert l'application. C'est défendable — la place est réservée — mais
   > cela doit être **dit à l'écran**, sinon la première facture se conteste.

6. **Le paiement lui-même n'est pas encaissé.** `souscrire_ecole` ouvre la
   fenêtre et émet la facture ; le règlement se fait hors ligne, comme les
   retraits des professeurs. Brancher Djomy demande d'abord un point d'entrée
   de versement, **qui n'existe pas sur ce compte** *(voir `chantiers.md`,
   lot 10)*.

---

## L'état du dépôt au 29/10

**Migrations écrites et non appliquées** : `0056`.
*(`0051` à `0055` sont appliquées — vérifié sur la base.)*

**Épreuves** : serveur 460, site 453, mobile 1067. `tsc` et `flutter analyze`
propres. Chaque garde ajouté a été cassé exprès pour vérifier qu'il tombe.

**Un garde qui ne pouvait pas échouer, corrigé** : le balayage du tarif
s'écrivait ``new RegExp(`\b${prix}\b`)``. Dans un **gabarit**, `\b` n'est pas
une limite de mot — c'est le caractère **retour arrière** (U+0008). Le motif
cherchait « retour arrière, 15000, retour arrière », qui n'existe dans aucun
fichier. Trouvé en posant un `const PRIX = 15000` dans le site et en le voyant
passer. Corrigé avec `String.raw`, et vérifié sur les deux clients.

---

## Ce qui a été trouvé en chemin, et réparé *(30/10)*

* **Une consigne qui désignait un écran absent** — voir Étape 1 ci-dessus.
  `configuration.test.ts` garde désormais la règle : **toute citation qui suit
  un verbe d'instruction** (« utilisez « X » ») doit correspondre à une
  section de la page.

  Seulement après un verbe d'instruction, et c'est une correction : la
  première version accusait « Écoles » et « Club de révision », que la carte
  de visibilité dit à juste titre être **ailleurs**. Une épreuve qui crie sur
  du texte juste finit désactivée.

* **Et ce garde-là s'est révélé muet sur le défaut qu'il gardait.** En
  retirant `<AjouterProfesseur />` du corps de la page — l'état exact
  d'avant — il restait vert : il lisait les titres de **tout le fichier**, y
  compris celui d'un composant défini et jamais posé. Un composant orphelin,
  que le compilateur accepte sans rien dire.

  Il exige maintenant les deux : un titre, **et** un composant instancié
  quelque part. Cassé deux fois pour le vérifier.

---

## Trois fonctions terminées cote serveur, et sans écran *(trouvé le 30/10)*

**Une route qu'aucun client n'appelle ne lève pas et ne s'affiche pas.**
L'écran qui devait s'en servir manque, et c'est tout. Les épreuves de route
passent — parce que la route marche.

Trois l'étaient, et les trois racontent la même histoire.

- [x] **Le curseur de lecture** `POST /chat/groups/:id/lu` ✅

      Les pastilles de non-lus s'affichaient, les comptes étaient justes, et
      ils **ne redescendaient jamais**. On ouvre un groupe, on lit tout, on
      sort, la pastille dit encore sept. Trois jours plus tard elle dit
      soixante, et on cesse de la regarder — exactement le défaut que la
      migration `0061` dit vouloir éviter, obtenu par l'absence d'un appel.

      `ChatApi.marquerLu` + l'appel depuis l'écran de discussion, au plus
      grand `seq` affiché, **et seulement quand il avance** : un appel par
      tour de lecture ferait six requêtes par minute pour rien.

- [x] **Les invitations reçues** `GET /teacher/invitations` ✅

      Et pendant ce temps l'écran de l'école disait au directeur, en toutes
      lettres : *« Il verra votre invitation dans son application et décide
      lui-même. »* **C'était faux.** Le directeur voyait son invitation
      partie, attendait une réponse impossible, et concluait que le
      professeur l'ignore.

      `InvitationsSection` sur le tableau de bord du professeur, en tête —
      une invitation attend une réponse, tout le reste de la page est de
      l'information. Accepter et refuser ont **le même poids** : une école ne
      s'approprie pas quelqu'un en tapant son numéro. Et ce que l'acceptation
      engage est dit avant le bouton : l'accès aux groupes de classes, donc à
      des discussions avec des mineurs.

- [x] **L'abonnement** `GET`/`POST /institution/abonnement` ✅

      Le plus coûteux des trois. Les écritures de classe passent une porte
      d'abonnement : sans fenêtre ouverte, `POST /institution/classes` rend
      `402`. Une école pouvait donc arriver sur la page de configuration,
      saisir ses professeurs, être refusée à la création de la première
      classe — **et n'avoir aucun écran pour payer.** Le message de refus
      existait ; la suite, non.

      La carte « Votre abonnement » donne les deux formules côte à côte, avec
      la remise annuelle **en pourcentage et en argent** — un pourcentage ne
      se compare pas, un montant si. Aucun montant n'est calculé dans le
      navigateur : un prix calculé côté client est un prix qu'on peut
      choisir. Et il est écrit que rien n'est prélevé là, parce que
      `souscrire_ecole` ouvre la fenêtre et **émet la facture** — le
      règlement se fait à part.

### Le garde qui aurait dû les trouver, et qui existe maintenant

`routes-appelees.test.ts` : **chaque route du serveur est appelée par
quelqu'un, ou inscrite avec sa raison.** 160 routes lues.

Trois natures, et la troisième est la seule qui compte : `TIERS` (un webhook,
appelé par Djomy ou LiveKit), `OPS` (le cron), et **`MANQUE`** — un trou, avec
ce qu'il faudrait.

Deux choses apprises en l'écrivant, et toutes deux sur lui-même :

* **il comptait la prose des clients.** `serveur_ai_gateway.dart` portait
  « les routes `/ai/course/outline` et `/ai/course/build` n'existent pas » —
  elles existent — et ce commentaire les déclarait appelées, alors qu'il dit
  précisément le contraire. Treizième fois dans ce dépôt qu'un garde lit sa
  propre justification ;
* **son plafond comptait les routes.** Il a échoué sur son propre compte :
  sept routes, dont cinq pour un seul écran absent. Le chiffre disait « sept
  problèmes » quand il y en avait trois. Il compte désormais les **dossiers** —
  le nombre de décisions en attente, pas de lignes.

**Reste trois dossiers, inscrits et datés** *(le plafond est à quatre)* :

| Dossier | Routes | Ce qu'il faudrait |
|---|---|---|
| **cours construits** | 5 | L'atelier de l'assistant existe en entier depuis `0052` — plan, construction, relecture, reprise — et **rien ne s'en sert**. Le mobile ne compte pas : la construction y reste locale, parce qu'elle marche sans réseau et produit de vrais fichiers Word et Excel. C'est le **site** qui manque. |
| **couverture de cours** | 1 | `GET /courses/:id/cover` rend une adresse signée que les deux catalogues n'utilisent pas. Soit les couvertures ne s'affichent pas du tout, soit la route doit partir. À trancher en regardant un catalogue réel. |
| **inscriptions** | 3 | `/enrolments` lu et écrit, alors que le site lit les mêmes lignes par PostgREST. Probablement un doublon — et un doublon d'écriture crée des lignes en double. |

---

## Et un appel dans le vide, en production *(trouvé le 30/10)*

**`GET /live/sessions` n'existait pas.** Vérifié contre la production :

    GET https://eduquali-api.…/api/v1/live/sessions  →  404

Et `LiveApi.sessions()` l'appelait. Deux écrans du téléphone en dépendent :

* **la grille publique des cours en direct** — vide ;
* **la bande « en direct maintenant »** du tableau de bord, qui porte
  `.catchError((_) => <LiveSessionSummary>[])`. Elle n'affiche donc rien, sans
  message et sans trace. Une bande vide se lit « aucun cours en direct », pas
  « la route n'existe pas ».

Le site, lui, marchait : il lit `live_sessions` directement par PostgREST.
**C'est pour ça que le défaut a tenu** — la grille fonctionne quand on la
regarde sur un ordinateur, et c'est l'APK que les familles ont.

La route est écrite, et elle reprend la requête du site à l'identique : mêmes
filtres, mêmes valeurs de repli, même calcul de places. Deux grilles qui
diffèrent entre le site et le téléphone seraient pires que l'absence de l'une
des deux, parce qu'on ne saurait plus laquelle croire.

Elle lit `public_teacher_identities` et non `profiles` : lire `profiles` avec
la clé de service rendrait aussi le numéro de téléphone sur une route
**publique** — le genre de fuite qu'on n'écrit pas exprès, et qu'on obtient en
choisissant la table la plus évidente.

### Le garde manquant, qui est l'autre moitié du précédent

`routes-existantes.test.ts` : **chaque chemin qu'un client appelle existe côté
serveur.**

* `routes-appelees.test.ts` demande « cette route a-t-elle un client ? » — il
  trouve les routes mortes ;
* `routes-existantes.test.ts` demande l'inverse — il trouve les **appels dans
  le vide**.

Aucun des deux ne voit ce que l'autre voit, et il fallait les deux. Le dépôt
connaissait déjà exactement ce défaut avec `/sync/push` : un client qui postait
depuis des mois vers une route absente, les deux côtés cohérents avec
eux-mêmes. **C'était la troisième fois.**

Cassé trois fois pour le vérifier, dont une en remettant l'état exact du
30/10.

---

## Un chiffre qui ne pouvait jamais dire autre chose que zéro *(30/10)*

Le tableau de bord d'une école affichait **« Nouveaux élèves »**, en vert.

Il comptait `enrolment_requests` avec `status = 'ACCEPTED'` — et **rien ne
peut créer une ligne dans cette table** : les seules routes qui l'écrivent ne
sont appelées par aucun client. La fonctionnalité existe en base depuis la
migration `0004` et n'a jamais eu d'écran.

Et le pire n'est pas le zéro. Une école qui venait d'importer trente élèves par
la page de configuration le lisait juste après : le chiffre ne manquait pas
d'information, il **contredisait** ce qu'elle venait de faire. La conclusion
naturelle est que l'import a échoué.

Le compte lit maintenant `institution_class_students`, là où les élèves
arrivent réellement. Les `INVITED` comptent — un élève inscrit par son école
**est** un élève nouveau pour elle, et ne compter que les `ACTIVE` ramènerait
le même défaut en plus discret.

⚠ **Une épreuve gardait l'ancien comportement**, et son raisonnement était bon
(« mieux vaut les inscriptions acceptées que les demandes reçues ») — mais sa
prémisse était fausse. Elle passait au vert en garantissant un zéro.
