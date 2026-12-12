# Lot 13 — Les quiz

*Demandé le 30/10, d'après deux croquis. Fichier à part comme
`chantiers-ecoles.md` : c'est un objet nouveau — création, passage, et deux
endroits où il s'affiche.*

**État au 30/10 : le modèle, le serveur, le mobile et le site sont faits et
éprouvés.** Reste la conservation des notes, qui attend une décision *(E2)*.
La migration `0062` attend d'être appliquée.

*Vérifié : backend 526 épreuves, mobile 1 083, site 477. Les 34 gardes écrits
pour ce lot ont tous été cassés une fois, un à un, pour vérifier qu'ils
parlent — deux ne parlaient pas et ont été resserrés.*

---

## Ce qui a été demandé, relu depuis les croquis

> Un bouton « Créer un quiz » dans les actions rapides du professeur. La page
> montre les **types** de quiz en boutons empilés. Le premier type est
> **Question – réponses**. Le professeur saisit un temps (6 secondes par
> défaut), dépose une image ou non, écrit la question, puis les réponses et
> celle(s) qui sont vraies. Deux boutons : **Continuer** ajoute une étape,
> **Terminer** crée le quiz. Il arrive alors sur un écran avec **Tester le
> quiz** et **Lancer le quiz**.
>
> Le quiz apparaît dans le compte des élèves, et au catalogue dans une
> section **quiz gratuits**.

**Ce que les croquis ajoutent, et que le texte ne dit pas :**

* le compteur d'étapes est affiché — « 1/1 », « 2/2 » ;
* l'image est marquée **facultative** ;
* **sans image, un « ? » est affiché à sa place** (*« If no Img showing
  splash »*). Ce n'est pas un vide : c'est une vignette qui dit qu'il n'y en
  a pas ;
* côté élève : l'image (ou le « ? »), la question, les réponses en boutons
  empilés, et **Valider** ;
* les exemples disent le public visé : drapeaux, calcul, « qui a raison entre
  X et Y ? », événements historiques, chimie/physique.

---

## ⚠ La contrainte qui a décidé de toute la forme

**La correction ne doit jamais atteindre un client.**

`quiz_answers.correcte` dit quelle réponse est la bonne. Si le téléphone la
reçoit, le quiz ne mesure plus rien : il suffit de lire la réponse de l'API.
Et l'APK circule par Bluetooth — il se décompile en quelques minutes.

Or **RLS filtre des lignes, pas des colonnes.** Aucune politique ne peut
rendre `quiz_answers` lisible en cachant une colonne. Donc :

* `quiz_steps` et `quiz_answers` n'ont **aucune politique de lecture** — RLS
  refuse par défaut ;
* les étapes sortent par `quiz_a_passer`, qui n'émet pas la colonne ;
* la correction se demande étape par étape (`corriger_etape`), et les bonnes
  réponses ne partent **qu'en retour d'une tentative** ;
* **conséquence assumée : on ne peut pas passer un quiz hors ligne.** Un quiz
  jouable sans réseau est un quiz dont la correction est sur l'appareil. C'est
  l'un ou l'autre, et c'est écrit dans `lib/data/SOURCES.md`.

Quatre épreuves de `les-quiz.test.ts` et quatre de `quiz_test.dart` ne gardent
que cela. Toutes ont été cassées une fois pour vérifier qu'elles parlent.

---

## Les tâches

### A — Le modèle ✅ *(migration `0062_les_quiz.sql`, 55 instructions)*

- [x] **A1. `quizzes`, `quiz_steps`, `quiz_answers`.** `kind` existe dès
      maintenant avec une seule valeur `QA` : un second type ajouté sans
      colonne obligerait à migrer des lignes déjà écrites.
- [x] **A2. L'étape** : `position`, `secondes` *(défaut 6, borné 3–300)*,
      `image_path` facultatif, `question`.
- [x] **A3. La réponse** : `libelle`, `correcte`. Un booléen **par réponse**,
      parce que plusieurs peuvent être vraies.
- [x] **A4. « Au moins une réponse vraie ».**

      ⚠ **Je l'avais notée comme une contrainte. Elle ne peut pas en être
      une.** La règle porte sur l'**ensemble** des réponses d'une étape, et un
      `check` ne voit qu'une ligne. Un `constraint trigger deferrable`
      vérifierait au commit — mais le professeur saisit ses réponses une par
      une, et la première qu'il tape est souvent la fausse : la règle rendrait
      la saisie normale impossible.

      Elle est donc vérifiée **à la publication**, par `publier_quiz`, qui
      refuse aussi un quiz vide et une étape à moins de deux réponses. Il rend
      le **rang** de l'étape fautive — c'est « 3/5 » que le professeur a sous
      les yeux.

### B — La création ✅ *(mobile **et** site)*

- [x] **B1. Le bouton** « Créer un quiz » dans les actions rapides, avec
      « Mes quiz » à côté.
- [x] **B2. L'écran des types** (`quiz_types_page.dart`), boutons empilés. Un
      seul actif ; les trois autres **nommés et grisés**, parce qu'une liste à
      un seul élément n'annonce pas qu'il y en aura d'autres.
- [x] **B3. L'étape** (`quiz_form_page.dart`) : temps, image facultative avec
      son « ? », question, réponses en pastilles « Vraie / Fausse », compteur
      « 2/2 » dans la barre de titre.
- [x] **B4. Continuer / Terminer.**

      **Tranché : le brouillon vit en base dès la première étape.** Chaque
      « Continuer » envoie l'étape au serveur avant d'en ouvrir une neuve.
      Garder huit étapes en mémoire aurait tout perdu à la première fermeture
      de l'application, et une saisie de huit étapes perdue ne se refait pas.

      Prix payé : il faut le réseau pour passer à l'étape suivante. C'est dit
      à l'écran quand l'envoi échoue, avec la seule chose utile — l'étape
      affichée n'est pas perdue, les précédentes sont enregistrées.

      Conséquence : un écran **Mes quiz** (`quiz_miens_page.dart`) a dû être
      écrit, bien qu'il ne soit pas dans la demande. Sans chemin de retour, la
      précaution aurait été une fuite : le brouillon en sécurité dans une
      table que personne ne peut ouvrir. Une reprise continue **à l'étape
      suivante** ; revenir corriger l'étape 2 n'est pas possible, et c'est dit
      à l'écran.
- [x] **B5. L'écran d'après** (`quiz_lancer_page.dart`) : *Tester* et
      *Lancer*.

      **« Lancer » = publier.** Deux lectures tenaient — publier, ou ouvrir
      une séance en direct à la manière d'un Kahoot. C'est (1) qui est fait,
      parce que la demande dit aussi « le quiz apparaît dans le compte des
      élèves et au catalogue » : c'est une description de publication, un quiz
      en direct ne vit pas dans un catalogue. **Si c'était (2) qui était
      voulu, dites-le** — rien n'est à jeter, seule cet écran et une table de
      séances s'ajouteraient.

      Le bouton dit ce qu'il fait, et non « lancer » tout court : un mot qui
      peut vouloir dire « publier » ou « démarrer une séance » n'informe
      personne.
- [x] **B6. L'image.** *(pas dans la liste d'origine, et c'était un trou)*

      Une image choisie dans la galerie est un chemin **sur le téléphone du
      professeur**, qui ne veut rien dire pour un élève. Il fallait donc
      `POST /quiz/images` (adresse signée, dépôt direct à R2, 2 Mo max) **et**
      une signature de lecture par étape à chaque `GET`.

      Sans la seconde, le champ arrivait rempli, l'image ne s'affichait
      jamais, et l'écran montrait le « ? » prévu pour l'absence d'image : **un
      dépôt réussi se lisait exactement comme un dépôt qu'on n'a pas fait.**
      Deux épreuves gardent les deux lectures.

### C — Le passage ✅ *(`quiz_passage_page.dart`)*

- [x] **C1. L'écran** : image ou « ? », question, réponses empilées pleine
      largeur *(deux colonnes couperaient « Guinée-Bissau » en
      « Guinée- »)*, **Valider**.
- [x] **C2. Le compte à rebours**, six secondes par défaut, nombre **et**
      barre — sur six secondes, lire est déjà du temps perdu. Rouge aux trois
      dernières.

      **Tranché : à zéro, l'étape compte comme NON RÉPONDUE**, pas comme
      fausse. Elle n'est pas comptée juste — ce serait absurde — mais « 3 sur
      10 » et « 3 sur 10, dont 5 fois le temps a manqué » ne disent pas la
      même chose : le premier dit qu'il ne sait pas, le second qu'il est trop
      lent, et le remède n'est pas le même. Les deux restent distincts à
      l'écran.
- [x] **C3. Le résultat** : trois nombres, et la bonne réponse en vert qu'on
      l'ait cochée ou non. Un quiz qui donne une note sans dire la réponse
      n'apprend rien.
- [x] **C4. Une correction qui n'aboutit pas ne compte rien.** Compter faux
      une étape dont la correction n'est pas revenue donnerait une note qui
      dépend du réseau.

### D — Où il s'affiche ✅

- [x] **D1. Une section dans le compte de l'élève** *(`student_dashboard`)*,
      trois au plus, et elle disparaît quand il n'y a aucun quiz — sur un
      compte neuf, trois sections sont déjà vides.
- [x] **D2. Une section « Quiz gratuits » au catalogue**, **avant** les cours
      payants. Sa place n'est pas neutre : ce catalogue vend des cours, et une
      liste gratuite placée après eux ne serait jamais atteinte par quelqu'un
      qui n'a pas d'argent — or c'est exactement la personne à qui elle sert.

      *« Gratuits » est écrit bien que tous le soient : au milieu de choses
      payantes, une liste non étiquetée se lit comme payante, et on ne touche
      pas. Le mot ne promet pas qu'il existe une version payante — il dit
      qu'on n'a pas à sortir sa carte.*

---

## Ce qui reste

- [x] **E1. La création sur le site.** ✅ *(`src/screens/Quiz.tsx`, six écrans
      — types, saisie, lancement, passage, mes quiz, catalogue)*

      Les appels sont dans `src/api/server.ts` et non dans `VeriprofApi` : ce
      module existe pour ce que **seul** le serveur peut servir, et la
      correction en est l'exemple pur. Les simuler donnerait un site qui a
      l'air de marcher sans serveur et ne marche pas avec.

      Un navigateur est d'ailleurs pire qu'un APK pour ça : l'onglet réseau
      montre chaque réponse de l'API **sans rien installer**.
- [ ] **E2. Conserver les tentatives.** `corriger_etape` est `stable` : elle
      corrige et **n'écrit rien**.

      C'est volontaire et c'est bloqué par une seule question : que vaut une
      étape dont le temps est écoulé ? Le mobile l'affiche comme « non
      répondue », ce qui est réversible. L'**écrire** en base ne l'est pas, et
      une donnée fausse est la chose la plus chère à corriger. Donc : la table
      des tentatives attend que ce barème soit confirmé.
- [ ] **E3. Les points.** Un quiz réussi pourrait rapporter des points
      (`redeem_shop_item` et la boutique existent). Pas demandé — noté parce
      que c'est la question qui vient ensuite, et qu'elle dépend de E2.

---

## Les questions ouvertes

1. ~~**« Lancer le quiz » : publier, ou séance en direct ?**~~ ✅
   **Tranché le 30/10, et c'était bien *publier*** : « make it available in
   the catalogue and the students dashboard quizz section, not in live
   session ».

   Et une demande de plus avec : **en créant un cours en direct, un
   professeur peut attacher un quiz s'il en a un.** Fait — voir le lot 14
   ci-dessous.
2. **Le temps écoulé : non répondu, ou faux ?** J'ai fait *non répondu* et
   gardé les deux distincts *(C2)*. Confirmez avant E2 : après, c'est dans
   des données.
3. **Qui voit un quiz ?** Aujourd'hui : tout le monde, dès qu'il est publié et
   public. La demande dit « dans le compte des élèves » **et** « au
   catalogue », donc les deux publics — mais rien ne restreint un quiz aux
   élèves de son auteur. `visibility = 'PRIVATE'` existe en base et n'est
   encore branché à aucun écran.

---

## Ce qui a été trouvé en chemin, et réparé

* **`check:fonctions` lisait 4 appels sur 35.** Son extracteur de clés faisait
  `return` — pas `continue` — sur la première valeur mal comprise, abandonnant
  tout le balayage ; et il ne voyait pas les chaînes, donc un `:` dans une
  valeur littérale suffisait à le déclencher. **Trente et un appels `.rpc()`
  non vérifiés**, par un script écrit pour les vérifier.

  Seul son garde-fou `liste.length < 5` l'a dit — et il n'avait pas été écrit
  pour ça. Il compare désormais au nombre de `.rpc(` du fichier : « lus +
  ignorés » doit retrouver le total.

* **Deux épreuves ont accusé du code correct**, et par la même cause dans les
  deux cas : une tranche de source prise **à l'intérieur** d'un commentaire.
  Sans le `/*` ouvrant, le retrait des commentaires n'apparie plus rien, et la
  prose survit — dont les deux chaînes que le garde interdit, citées dans sa
  propre justification. Onzième et douzième fois dans ce dépôt ; la première
  où c'est la **découpe**, et non le motif, qui ramène la justification.

* **Le site n'avait aucune épreuve sur ses `navigate()`.** Le mobile en a une
  depuis le 25/10 ; `navigation.test.ts` ne lisait que les **onglets**. Or les
  deux défauts que ce fichier raconte — un lien vers `/live/<id>` quand la
  route s'appelle `/direct/<id>/salle` — n'étaient pas des onglets, mais des
  appels dans des écrans. Une trentaine de chemins en clair n'étaient
  vérifiés par rien. Ajoutée, cassée deux fois.

  ⚠ **Sa limite est écrite dans le fichier :** un segment mal écrit qui tombe
  dans une route dynamique de même profondeur n'est pas attrapé.
  `/quiz/categories` correspond à `/quiz/:quizId`, s'ouvre, et affiche
  « introuvable ». L'épreuve dit « ce chemin mène quelque part », pas « il
  mène là où vous croyez ».

* **`chemins_declares_test.dart` ignorait la chaîne de requête.** Les quiz
  sont les premiers chemins du dépôt à en porter une, et l'épreuve accusait
  `/quiz/42/lancer?etapes=3` — que `go_router` atteint parfaitement. Corrigé,
  **et** complété : une épreuve de plus vérifie que chaque paramètre écrit
  dans une URL est lu par une route. Sans elle, `?etapesss=3` passait tout,
  la valeur par défaut prenait le relais, et l'écran était un peu faux sans
  que rien ne lève.

---

## Ce qui existe déjà et qu'il ne faut pas refaire

* **Les exercices de devoirs** — `assignments` porte déjà
  `exercise_kind MATCH_CARDS | MULTIPLE_CHOICE` *(migration 0047)*. Un quiz
  n'est pas la même chose : un devoir est rattaché à un élève et porte une
  note au barème, un quiz est public et chronométré.
* **Le dépôt d'image** — `/quiz/images` suit exactement le chemin de
  `/promotions/media` : adresse signée, dépôt direct, le Worker ne voit jamais
  les octets.
* **Les points** — `redeem_shop_item` et la boutique existent ; voir E3.

---

## Lot 14 — Un quiz attaché à un cours en direct *(demandé le 30/10)*

> « not in live session, but while creating a direct course a teacher can
> attach a quizz if one is available »

**Fait**, migration `0063_quiz_du_direct.sql`.

### Sur le COURS, et non sur la séance

Un cours en direct porte des séances **récurrentes**, générées chaque nuit.
La colonne va donc sur `live_courses`, et les séances en héritent.

Sur `live_sessions`, le générateur devrait la recopier — et la séance créée la
nuit où quelqu'un change de quiz porterait l'ancien. *Un état recopié est un
état qui dérive.*

### Les deux refus, et pourquoi ils sont en base

`attacher_quiz_au_direct` vérifie que le quiz est **le sien** et **publié**.
Pas la route : il existe déjà deux chemins d'écriture — la création, et
l'attache — et il en viendra un troisième. Un contrôle dans la route serait à
recopier à chaque fois, et c'est le troisième qui l'oublierait.

* **pas le sien** → son cours payant annoncerait le travail d'un autre. Ce
  n'est pas une fuite (un quiz publié est public), c'est une appropriation ;
* **pas publié** → un brouillon serait annoncé aux familles qui réservent, et
  `quiz_a_passer` ne sert que les quiz publiés. Elles verraient « Quiz
  introuvable » **après avoir payé une place** — le défaut ne se découvre
  qu'après l'achat.

Un seul message pour les trois cas de refus (pas le vôtre / pas publié /
inexistant) : les distinguer dirait à un professeur si tel identifiant existe
et à qui il appartient.

### Trois choix qui se remarquent une seule fois

* **`on delete set null`, pas `cascade`.** Un `cascade` effacerait des séances
  réservées le jour où un professeur nettoie ses brouillons de quiz. Le cours
  perd son quiz, et c'est tout.
* **Un refus d'attache ne défait PAS le cours.** PostgREST n'a pas de
  transaction : si l'attache échoue, le cours est déjà écrit. Le supprimer
  pour « revenir en arrière » ferait perdre titre, prix et créneaux à cause
  d'un champ facultatif. Le cours reste sans quiz, et `quizRefuse` le dit —
  sinon le quiz serait silencieusement absent, et découvert par les familles.
* **Un quiz masqué après coup n'est plus annoncé.** Un professeur peut passer
  un quiz en `HIDDEN` après l'avoir attaché ; sans filtre, la grille dirait
  encore « Quiz inclus » et `quiz_a_passer` refuserait de le servir — annoncé
  d'un côté, refusé de l'autre, découvert par une famille qui a payé sa place.

  ⚠ **Cette règle a d'abord été écrite dans une fonction morte.**
  `quiz_du_direct`, en base, portait exactement le bon filtre — et **rien ne
  l'appelait**. Pire : le commentaire de la route affirmait qu'un « écran de
  détail » s'en servait, et aucun écran de ce genre n'existe. La règle dormait
  pendant que la grille annonçait sans filtrer.

  C'est `check:fonctions` qui l'a dit, en la comptant parmi les fonctions que
  le Worker n'invoque pas — le même garde qui lisait 4 appels sur 35 ce matin.
  La fonction est partie, le filtre est dans `GET /live/sessions`, et une
  épreuve interdit son retour : *une règle à un seul lecteur n'a pas besoin
  d'une fonction, elle a besoin d'être appliquée là où on lit.*

### Les écrans

* **mobile, publication d'un direct** : une section « Quiz » qui n'apparaît
  **que s'il existe un quiz publié** *(« if one is available »)*. Et quand il
  n'y a que des brouillons, on le **dit** — sinon la section disparaît et on
  croit que la fonction n'existe pas, alors qu'il ne manque qu'un geste ;
* **la grille** : une pastille « Quiz inclus », à côté des places. C'est un
  argument de réservation, pas un détail. **Rien** quand il n'y en a pas — et
  surtout pas « sans quiz » : une absence annoncée transforme en manque ce qui
  est le cas normal ;
* **`POST /live/courses/:id/quiz`** existe à part, parce qu'un cours existe
  souvent avant son quiz : on publie le cours du mardi, on écrit le quiz le
  lendemain. Sans ce chemin il faudrait recréer le cours — donc perdre ses
  séances et les places réservées. Un `quizId` nul détache.

⚠ **`0063` attend d'être appliquée**, et `check:jointures` refuse pour
l'instant deux requêtes avec `column live_courses.quiz_id does not exist` —
c'est exactement ce qu'on lui demande de faire. **Ne pas déployer le Worker
avant.**
