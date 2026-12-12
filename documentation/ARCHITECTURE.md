# EduQuali — architecture

**Une plateforme d'éducation guinéenne : un professeur de Conakry enseigne à
un élève de Nzérékoré, et une école recrute sans passer par le bouche-à-oreille.**

Trois faits non négociables, parce qu'on les oublie et qu'ils coûtent cher :

- **Le Worker répond sur `/api/v1`.** `new Hono().basePath('/api/v1')` :
  toute note qui donne une adresse sans ce préfixe est périmée, et l'oublier
  rend un 404 sur chaque appel.
- **L'APK se distribue à la main**, par Bluetooth et Xender — pas par le Play
  Store. Il doit donc marcher sur un téléphone 32 bits, et un seul fichier
  sert tout le monde.
- **La clé Gemini et la clé `service_role` ne quittent jamais
  `backend/.env`.** Un APK se décompile en quelques minutes, et le bundle du
  site s'ouvre dans un navigateur.

---

## Les trois applications

| Dossier | Pile | Servi à | Rôle |
|---|---|---|---|
| `backend/` | Hono sur Cloudflare Workers | `eduquali-api.abder4it.workers.dev/api/v1` | **Toute la logique métier.** Les trois clients n'en portent aucune. |
| `frontend/web/` | React + Vite + Tailwind | `eduquali.com` (Cloudflare Pages) | Le site : vitrine, annuaire, administration. |
| `frontend/mobile/` | Flutter + Drift + Riverpod | APK signé, installé à la main | L'application : hors ligne d'abord, et c'est son intérêt. |

La base est **Supabase** (Postgres). Les vidéos sont sur **Cloudflare Stream**,
les fichiers sur **R2**, les directs sur **LivaKit**, l'encaissement par
**Djomy** (Orange Money, MTN MoMo).

---

## Le chemin d'une requête

```
  Téléphone / Navigateur
          │
          │  HTTPS, jeton Supabase dans l'en-tête Authorization
          ▼
  ┌───────────────────────────────────────────────┐
  │  Cloudflare Worker  —  backend/api/[[...route]].ts
  │                                               │
  │   cors  →  ratelimit  →  auth-context  →  route
  │                                               │
  │   asUser(jeton)    : clé anonyme + jeton      │
  │                      → rôle `authenticated`   │
  │                      → RLS actif              │
  │                                               │
  │   asService()      : clé de service           │
  │                      → RLS contourné          │
  │                      → à justifier chaque fois │
  └───────────────┬───────────────────────────────┘
                  ▼
            Supabase (Postgres + RLS)
```

**Le choix entre `asUser` et `asService` est la décision la plus lourde de
chaque route**, et deux migrations s'y sont trompées — voir « Ce qui a cassé,
et ce qui le garde ».

---

## L'arbre, annoté

Chaque fichier porte son rôle. `★` marque ceux dont une erreur ne se voit pas
tout de suite.

```
VERIPROF/
├── chantiers.md                  ★ le suivi par lots : ce qui est fait, ce qui
│                                   bloque, et POURQUOI. La source de vérité
│                                   sur l'état du produit.
├── documentation/
│   ├── ARCHITECTURE.md             ce fichier
│   ├── QUICKSTARTER.md             lancer le tout en local, pas à pas
│   ├── DECISIONS.md                les arbitrages, avec leur raison
│   ├── DEPLOIEMENT.md            ★ les trois `--dart-define` de l'APK, les
│   │                               secrets, les domaines
│   ├── ROADMAP.md                  ce qui vient, et ce qui a été écarté
│   └── AI_ASSISTANT.md             l'assistant Gemini : coût, garde-fous
│
├── shared/                       ★ LE MOTIF LE PLUS IMPORTANT DU DÉPÔT
│   │                               Des faits lus par les DEUX clients **et**
│   │                               par les épreuves du serveur. Un barème qui
│   │                               vit en trois exemplaires finit par donner
│   │                               trois réponses.
│   ├── formules/                   les plans et leurs quotas
│   ├── tarifs/                     les intervalles de prix par heure
│   ├── classement/                 les règles de tri du catalogue
│   ├── scheduling/slots.json     ★ les créneaux de direct. Le serveur est
│   │                               maître des horaires : un client ne propose
│   │                               que ce que ce fichier autorise.
│   ├── curriculum/                 le programme national guinéen
│   ├── geography/                  les villes et préfectures
│   ├── onboarding/               ★ la spec du parcours d'inscription, ET
│   │                               `sync.mjs` qui la recopie dans les deux
│   │                               clients. Éditer la copie est silencieusement
│   │                               annulé au prochain `sync`.
│   ├── identite/                   les pièces acceptées pour la vérification
│   ├── seed/catalog.json           le jeu de démonstration embarqué
│   └── ai/                         les gabarits de l'assistant
│
├── design/charte/tokens.json     ★ la charte : couleurs, espaces, rayons.
│                                   Lue par `app_colors.dart`, `app_spacing.dart`
│                                   et `charte.test.ts`. Les trois tombent si
│                                   elle change sans eux.
│
├── backend/
│   ├── wrangler.toml             ★ les `[vars]` publiques — `ALLOWED_ORIGINS`,
│   │                               `DJOMY_ENVIRONMENT`. Versionnées à dessein :
│   │                               savoir quelle caisse encaisse pour de vrai
│   │                               doit se lire dans le dépôt.
│   │                               ATTENTION : `[env.production].name` vaut le
│   │                               même nom que la cible par défaut — un seul
│   │                               Worker, un seul magasin de secrets.
│   ├── worker.ts                   le point d'entrée Cloudflare
│   ├── api/
│   │   ├── [[...route]].ts       ★ TOUTES les routes, ~11 000 lignes. Un seul
│   │   │                           fichier à dessein : l'ordre de déclaration
│   │   │                           décide quelle route répond, et le voir d'un
│   │   │                           coup d'œil vaut mieux que de le deviner.
│   │   └── _lib/
│   │       ├── db.ts             ★ `asUser` (RLS actif) et `asService` (RLS
│   │       │                       contourné). Le choix se justifie à chaque
│   │       │                       appel.
│   │       ├── sync.ts           ★ le `WRITABLE` : les neuf entités que le
│   │       │                       téléphone peut pousser, chacune avec ses
│   │       │                       colonnes. Rien d'autre ne monte.
│   │       ├── scheduling.ts     ★ les créneaux, et `occurrencesFor` qui en
│   │       │                       dérive les séances. Un créneau est une
│   │       │                       paire `(jour, plage)` — `MON:WD_18`.
│   │       ├── vitrine-ordre.ts  ★ l'ordre du catalogue et son curseur. Le
│   │       │                       curseur porte **les deux colonnes** de
│   │       │                       l'ordre : sur une seule, un cours privé
│   │       │                       de la page 1 passe devant un public de
│   │       │                       la page 2 — juste par page, faux en
│   │       │                       liste, et invisible à trois cours.
│   │       ├── moyenne.ts        ★ `somme(note) / somme(barème)`, et JAMAIS
│   │       │                       la moyenne des rapports. Six lignes dans
│   │       │                       un module parce que l'erreur est
│   │       │                       invisible : les deux formules coïncident
│   │       │                       dès que tous les barèmes sont égaux.
│   │       ├── formules.ts         les plans, leurs quotas, et l'essai
│   │       ├── points.ts           le solde de points et la boutique
│   │       ├── stream.ts         ★ Cloudflare Stream : jetons de lecture
│   │       │                       signés, et la vignette tirée de la vidéo
│   │       ├── r2.ts               le dépôt de fichiers, adresses signées
│   │       ├── livekit.ts           les salles de direct, jetons d'entrée
│   │       ├── djomy.ts          ★ l'encaissement. La signature du webhook se
│   │       │                       vérifie AVANT de lire le corps.
│   │       ├── gemini.ts         ★ l'assistant. Palier payant obligatoire :
│   │       │                       le gratuit entraîne sur les données
│   │       │                       soumises, et ce sont des devoirs d'enfants.
│   │       ├── courriel.ts         Resend, pour les identifiants d'un
│   │       │                       professeur recruté par son école
│   │       ├── cors.ts             qui peut appeler l'API
│   │       ├── ratelimit.ts        en mémoire ⚠ — se remet à zéro à chaque
│   │       │                       redémarrage d'isolat
│   │       ├── audit.ts            la trace des mutations, charges expurgées
│   │       ├── numero.ts           les numéros guinéens, un seul format
│   │       ├── domain.ts           les types partagés des routes
│   │       └── operations.ts       les lots de l'exploitation
│   ├── supabase/migrations/      ★ 46 fichiers, chaîne linéaire, JAMAIS
│   │                               modifiés une fois posés
│   └── scripts/
│       ├── put-secrets.mjs       ★ la liste des secrets. Une clé que le
│       │                           serveur lit et que ce script ne pose pas
│       │                           fait marcher le produit « en moins bien »,
│       │                           sans un mot.
│       ├── check-jointures.mjs   ★ rejoue les **294** `select` du Worker
│       │                           **ET DU SITE** contre la VRAIE base, et
│       │                           n'en ignore **aucun**. La seule sonde qui
│       │                           attrape `PGRST201` — voir plus bas.
│       ├── check-migrations.mjs  ★ quelles migrations sont **posées** ?
│       │                           Posée / à moitié / absente, par témoins
│       │                           observables. Aucun contrôle ne répondait
│       │                           à cette question, et la 0024 manquait
│       │                           depuis des semaines.
│       ├── check-fonctions.mjs   ★ les 21 `.rpc()` existent-ils, avec leurs
│       │                           arguments ? **N'exécute rien** : appeler
│       │                           `redeem_shop_item` pour voir s'il existe
│       │                           prélèverait des points.
│       ├── check-rls.mjs           les politiques répondent-elles ?
│       ├── check-fonctions-fermees.mjs  les fonctions `security definer`
│       ├── check-supabase.mjs      la base est-elle joignable ?
│       └── seed-demo-accounts.mjs  trois comptes pour une démonstration
│
├── frontend/web/src/
│   ├── App.tsx                   ★ 46 routes, 40 écrans en `React.lazy`.
│   │                               34 morceaux de bundle, 1,27 Mo au total,
│   │                               474 Ko au premier écran.
│   ├── api/                        le client HTTP, et lui seul
│   ├── screens/                    30 écrans
│   ├── components/                 le kit visuel
│   ├── styles/                   ★ `tokens.css` + `charte.test.ts`. Cahier
│   │                               est servi **partout** : la bascule
│   │                               automatique sur `prefers-color-scheme`
│   │                               est partie le 26/10. Tableau reste
│   │                               défini sous `data-theme='tableau'`, que
│   │                               rien ne pose encore.
│   └── onboarding/                 le parcours d'inscription
│
└── frontend/mobile/
    ├── pubspec.yaml                la version — montée à CHAQUE APK, sinon
    │                               Android refuse l'installation
    ├── android/app/
    │   ├── build.gradle.kts      ★ R8 activé. Le dex passe de 18,8 à 5,8 Mo.
    │   ├── proguard-rules.pro    ★ les paquets que R8 ne doit pas retirer.
    │   │                           `org.webrtc` est appelé depuis le C++ par
    │   │                           JNI : R8 n'y voit aucun appelant Java et
    │   │                           le croirait mort — et l'erreur arrive à
    │   │                           l'ouverture d'un direct.
    │   └── src/main/res/values/
    │       └── styles.xml        ★ PAS de mode sombre, et
    │                               `forceDarkAllowed="false"`. Trois semaines
    │                               de corrections côté Dart sur une cause
    │                               côté Android.
    ├── tools/build_release.py    ★ LE SEUL MOYEN CORRECT DE CONSTRUIRE.
    │                               Il pose les quatre `--dart-define`, puis
    │                               vérifie qu'ils sont DANS LE BINAIRE et que
    │                               R8 n'a rien retiré de vital.
    └── lib/
        ├── main.dart               l'amorce
        ├── core/
        │   ├── constants/        ★ `app_constants.dart` : `ACALIA_API` est un
        │   │                       réglage de COMPILATION, vide par défaut.
        │   │                       Vide, l'application travaille en local et
        │   │                       rien à l'écran ne le dit.
        │   ├── network/          ★ `network_status_service.dart` : l'échelle
        │   │                       réseau. Un 200 sur `/health` prouve
        │   │                       Internet ; le DNS ne sert qu'à nommer la
        │   │                       panne.
        │   ├── theme/            ★ `app_colors.dart` lit `tokens.json`
        │   ├── security/           le stockage chiffré
        │   └── scheduling/         les créneaux, côté client
        ├── data/
        │   ├── SOURCES.md        ★ LA RÈGLE : où chaque donnée vit, et
        │   │                       pourquoi. « Rien ne se lit aux deux
        │   │                       endroits. » Gardée par `sources_test.dart`.
        │   ├── remote/             un module par domaine, point de sortie
        │   │                       unique — `catalogue_api`, `professeurs_api`,
        │   │                       `vitrine_api`, `live_api`, `chat_api`,
        │   │                       `revenus_api`, `devoirs_api`… Chacun
        │   │                       **lève** plutôt que de rendre un vide : un
        │   │                       échec et une absence se dessinent pareil.
        │   ├── local/              Drift : la base locale et son semis
        │   ├── repositories/       ce que l'usager a écrit sur l'appareil
        │   └── sync/             ★ `sync_engine.dart` : la MONTÉE seulement.
        │                           Il n'y a pas de descente — voir plus bas.
        ├── domain/                 les entités et les règles pures
        └── presentation/
            ├── router/app_router.dart  ★ 87 routes
            ├── screens/             99 fichiers d'écran, dont
            │   └── notes/          ★ `bulletin_page` (ce qu'une famille lit),
            │                           `devoirs_page` + `correction_page` (ce
            │                           qu'un professeur pose), et
            │                           `exercice_apercu` — le bouchon visuel
            │                           des exercices, qui **dit** qu'il en est
            │                           un.
            ├── providers/           Riverpod : le câblage
            └── widgets/             le kit visuel
```

---

## Les règles à ne jamais contourner

| Règle | Ce qui arrive si on la contourne |
|---|---|
| **Le serveur est la seule source de vérité.** La base locale ne garde que ce que l'usager a écrit ici, ce qu'il doit lire hors réseau, et le semis. | Deux listes divergent. Un cours publié depuis le site n'arrive jamais sur un téléphone, et chaque côté montre une liste qui a l'air complète. |
| **Rien ne se lit aux deux endroits.** | Le défaut ci-dessus, en pire : on corrige la copie que personne ne regarde. |
| **Un point de sortie unique par dépendance.** Un module dans `remote/`, un seul. | Changer de fournisseur touche trente fichiers, et on en oublie un. |
| **Un chemin fixe se déclare AVANT un paramètre qui pourrait l'avaler.** | `/teachers/stats` devient `/teachers/:id` avec `id = "stats"` : un 404 parfaitement crédible sur une route qui existe. |
| **Une fonction `security definer` qui lit `auth.uid()` doit rester ouverte à `authenticated`.** | Elle devient inutilisable par tout le monde : sous la clé de service, `auth.uid()` est nul. |
| **Jamais `valueOrNull ?? []`** pour une lecture réseau. | Une erreur s'affiche comme un vide, et l'écran affirme « aucun cours » à quelqu'un dont le catalogue est plein. |
| **L'APK se construit par `tools/build_release.py`.** | Un `flutter build apk` nu produit un APK qui ne parle à aucun serveur, s'installe, s'ouvre, et ne le dit pas. C'est arrivé à 1.13.0 et 1.14.0. |

---

## Les notes : deux identités d'élève, et une moyenne à ne pas rater

Ajouté le 26/10 (migration **0047**). Trois choses à savoir avant d'y toucher.

### Une note porte sur un **devoir**, et c'est forcé

Pas sur un cours, pas sur une matière. Un devoir porte son `max_score`, donc
son **dénominateur** — et c'est la seule condition pour qu'une moyenne existe.
Une note « par matière » *est* déjà une moyenne : on ne peut plus la refaire ni
dire d'où elle vient.

### `children` et `teacher_students` ne se touchent pas

| Table | Qui | Compte ? | Sert à |
|---|---|---|---|
| `children` | l'enfant d'un parent | **non**, la colonne n'existe pas | séances en direct, inscriptions scolaires |
| `teacher_students` | la liste d'un professeur | `student_user_id`, rempli quand le numéro s'inscrit | groupe de classe, **notes** |

Une note pointe `teacher_students`. Un professeur **ne peut pas** désigner un
`children` : `/live/sessions/:id/roster` ne lui rend qu'un prénom, sans
identifiant, par décision de confidentialité — et on ne la défait pas pour une
commodité de modèle.

**La porte de la famille est la même colonne.** Pour un écolier, le numéro
inscrit dans la classe est celui du parent : `student_user_id` désigne « le
compte par lequel cet élève est joint ». Aucune table de liaison à maintenir.

### L'asymétrie `ENDED`, à ne pas « harmoniser »

```
assignment_grades_ecriture  →  exige  status <> 'ENDED'
assignment_grades_lecture   →  n'exige RIEN
```

On ne note pas quelqu'un qui a quitté la classe. Mais une note **déjà donnée
appartient à l'élève** : la cacher le jour où il change de professeur
effacerait un trimestre, sans message, sans erreur, et sans que personne ne
sache quand. Les deux politiques se ressemblent à quelques mots près —
`devoirs-et-notes.test.ts` garde les deux sens, et son épreuve a été vérifiée
en ajoutant la condition à la lecture.

### La moyenne se calcule côté serveur, et d'une seule façon

`somme(score) / somme(max_score)` — le **rapport des sommes**. Jamais la
moyenne des rapports. `api/_lib/moyenne.ts`, six lignes, parce que l'erreur
est invisible : les deux formules coïncident dès que tous les barèmes sont
égaux. Le téléphone ne la calcule pas non plus — il ne connaît pas tous les
devoirs, et il la rendrait plus basse que la vraie.

### Le contenu d'un exercice est un bouchon, et il le dit

Deux formes figées (`MATCH_CARDS`, `MULTIPLE_CHOICE`), un `jsonb` nommé pour
le contenu, et un aperçu qui **annonce qu'il est factice**. Sans cette
bannière, un professeur partage l'exercice, ses élèves ouvrent une page qui ne
fait rien, et il en conclut que le produit est cassé — devant sa classe.

---

## Ce qui a cassé, et ce qui le garde

Les défauts de ce produit ont presque tous la même forme : **un échec qui
ressemble à un état normal.** Chacun a laissé une garde derrière lui.

| Ce qui a cassé | Pourquoi personne ne l'a vu | La garde |
|---|---|---|
| Le mode sombre noircissait les champs | `values-night/styles.xml` côté Android, sous Flutter : aucun test Dart ne pouvait le voir | `theme_clair_test.dart` lit le XML |
| « N opération(s) à synchroniser » à vie | un élément au plafond de réessais restait compté comme du travail | `file_de_synchro_test.dart` |
| Catalogue vide alors que le serveur était plein | `catch (_) { return null }` : une erreur et un vide indistinguables | `catalogue_deux_vides_test.dart` |
| L'application se croyait hors ligne | le DNS d'un hôte tiers verrouillait toute l'échelle | `echelle_reseau_test.dart` |
| Le compteur « Affichages » bloqué | 0044 a révoqué la fonction du rôle qui l'appelle | `roles-appelants.test.ts` |
| La boutique à points cassée | le même défaut, depuis 0037 | la même garde |
| `/teachers/stats` inatteignable | déclarée après `/teachers/:id` | `ordre-des-routes.test.ts` |
| **Le catalogue en 500** après la migration 0046 | elle a créé un second chemin `teachers → profiles`, et PostgREST a refusé de choisir — **six requêtes ont cessé de répondre sans qu'une ligne du Worker ne change** | `scripts/check-jointures.mjs` |
| Les revenus d'un professeur, trop bas | lus dans la table locale des achats vidéo : **une origine sur trois**, et un seul appareil. Un total plus petit que la réalité n'a l'air de rien | `revenus_test.dart` — et son épreuve d'abord : un échec de lecture ne rend **jamais** zéro |
| **`/shop/items` en 500**, la boutique à points morte | la migration 0024 n'est **pas appliquée**, et aucun contrôle ne répondait à « quelles migrations sont posées ? » | `npm run check:migrations`, qui distingue **posée / à moitié / absente** — et « à moitié » est le pire des trois |
| **La vitrine et l'annuaire du SITE**, vides depuis la 0046 | le site parle à Supabase **directement**, et `check:jointures` ne lisait que le Worker. Une sonde qui couvre une moitié du produit donne un feu vert pour l'autre | la sonde lit les **deux** sources |
| `/tutoring/offers` et `/operations/redemptions`, 500 | leur `select` était **ignoré en silence** — une virgule finale, un gabarit multiligne. Et `/courses` l'était **depuis le début** : la route dont la panne a fait écrire la sonde | **zéro ignorée** est une règle : la sonde refuse le feu vert tant qu'il en reste une |
| Une moyenne calculée en **moyenne des rapports** | les deux formules rendent le même nombre dès que tous les barèmes sont égaux — donc l'erreur ne se voit sur **aucun** jeu d'essai écrit sans y penser. 18/20 et 1/5 : 15,20 contre 11,00, au détriment de l'élève | `api/_lib/moyenne.test.ts`, qui **choisit** les cas où elles divergent |
| Le formulaire de publication **sans bouton** | en retirant une carte, le remplacement a emporté la barre de validation qui la suivait. L'écran ne plantait pas : il finissait, sur un formulaire complet et sans sortie | `formulaire_sans_sortie_test.dart` |

Les deux premiers tiennent la même leçon, et elle vaut pour toute sonde :
**ce qu'elle ne regarde pas est pire que ce qu'elle rate.** Une requête
« ignorée » n'est pas une requête sûre, et un périmètre incomplet est un feu
vert pour ce qui en sort. La sonde lisait 206 requêtes sur un fichier ; elle
en lit 294 sur deux, et n'en ignore aucune.

Le troisième a une leçon qui n'est pas celle qu'on croit. **`flutter analyze` le
signalait** — « `_publier` isn't referenced ». Mais `lib/` portait alors seize
autres avertissements, et le dix-septième s'est perdu dedans. Un avertissement
se lit une fois, puis devient du bruit.

Donc : **`flutter analyze lib/ test/` doit rendre zéro problème**, et c'est le
cas aujourd'hui. Pas pour la propreté — pour qu'un avertissement reste
visible. Les six méthodes de semis devenues inutiles ont été **supprimées**
plutôt que laissées inertes, pour la même raison.

L'avant-dernier mérite son paragraphe : **c'est la seule famille de pannes qu'un
test local ne peut pas attraper.** PostgREST résout les relations à
l'exécution, contre le schéma réel. Un `select` parfaitement écrit devient
ambigu le jour où quelqu'un ajoute une table à côté. La sonde rejoue donc les
206 `select` du Worker contre la vraie base, avec `limit=0` — aucune donnée ne
voyage, seule la résolution est exercée.

**À lancer après chaque migration**, avant de déployer.

---

## Ce qui tourne aujourd'hui

| | État |
|---|---|
| Worker | en ligne, mais **périmé** — rien de ce qui a été écrit le 25/10 n'est déployé |
| Site | à jour (`eduquali.com`) |
| Base | migrations 0001 → 0046 posées |
| APK | 1.22.0, signé, 75,9 Mo |
| Encaissement | Djomy en **bac à sable** |
| Descente de synchro | **supprimée** — ça monte par `push`, ça descend par HTTP |

---

## Décisions ouvertes

1. **Faut-il garder le thème Tableau ?** *(ce qui restait du point « mode
   sombre du site », tranché à moitié le 26/10.)*

   La **bascule automatique** est partie : `prefers-color-scheme` n'est pas un
   choix de thème, c'est un réglage de système — et la charte dit « au choix
   de l'utilisateur ». Cahier est servi partout, comme sur le téléphone.

   La **palette**, elle, reste définie sous `data-theme='tableau'`, que rien
   ne pose. Elle est dans `design/charte/tokens.json` et sert aux supports ;
   la supprimer retirerait un actif de marque, ce qui n'est pas une
   correction. Deux suites possibles : un sélecteur de thème, ou la retirer
   de la charte. `charte.test.ts` garde la palette jeton par jeton **et**
   garde que la bascule ne revienne pas.
2. **Le fond flou de l'écran d'arrivée.** `fond_couvertures.dart` décode à
   96 px avec 24 de sigma : le lavis est voulu, et des images en pleine
   résolution n'y changeraient rien. Baisser le flou, retirer la mosaïque, ou
   garder.
3. **Les notes des élèves.** Rien n'existe. La question à trancher avant
   d'écrire : une note porte-t-elle sur un **cours**, une **matière** ou un
   **devoir** ? Seul le troisième permet une moyenne.
4. **Le modèle économique (lot 6).** Trois conflits avec ce qui est livré :
   les prix des formules, la rémunération à la vue contre la commission de
   30 %, et l'accès aux directs.
5. **`isMinifyEnabled` est vrai, mais aucun chemin n'a été éprouvé sur un
   appareil.** Une classe retirée par R8 ne casse pas la construction — elle
   casse à l'exécution. Ouvrir un direct et déposer un fichier avant de
   distribuer.
6. **Un seul Worker pour le bac à sable et la production.**
   `[env.production].name` vaut le même nom que la cible par défaut : une
   seule URL, un seul magasin de secrets, et `DJOMY_ENVIRONMENT` tranche.

---

## Gotchas

| Symptôme | Cause / correctif |
|---|---|
| Chaque appel rend 404 | l'adresse oublie `/api/v1` |
| L'APK travaille en local sans le dire | construit sans `ACALIA_API` → **toujours** `tools/build_release.py` |
| Android refuse l'installation, et parle de signature | `versionCode` pas monté dans `pubspec.yaml` |
| Une route rend 500 juste après une migration | relation ambiguë → `npm run check:jointures` |
| Une route rend 500 **sans qu'on ait rien touché** | la migration dont elle dépend n'est pas posée → `npm run check:migrations` |
| Une fonction rend `PGRST202` | elle n'existe pas, ou un paramètre a été renommé → `npm run check:fonctions` |
| Une route rend un 404 crédible | un paramètre déclaré plus haut l'avale → `ordre-des-routes.test.ts` |
| « Profil de démonstration indisponible » | la connexion de démonstration crée son compte au premier appel ; si elle échoue, la base locale est corrompue |
| `flutter test` mesure des largeurs fausses | sans `flutter_test_config.dart`, les glyphes sont des carrés |
| Deux `flutter test` en parallèle plantent | ils se disputent `sqlite3.dll` — un seul à la fois |
| Gradle échoue après 8 min sans nommer la cause | un greffon applique le plugin Kotlin à l'ancienne sous AGP 9 |
| Un commentaire XML fait échouer Gradle | `--` est interdit dedans ; employer `===` |
