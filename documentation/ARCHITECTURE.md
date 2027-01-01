# EduQuali — architecture

**Une plateforme d'éducation guinéenne : un professeur de Conakry enseigne à
un élève de Nzérékoré, une école ou un cabinet de formation suit ses
apprenants, et l'IA aide à apprendre et à créer des cours.**

*Mis à jour le 29/12/2026, après les lots 1 à 9 de décembre.*

Cinq faits non négociables, parce qu'on les oublie et qu'ils coûtent cher :

- **Le Worker répond sur `/api/v1`.** `new Hono().basePath('/api/v1')` :
  toute note qui donne une adresse sans ce préfixe est périmée, et l'oublier
  rend un 404 sur chaque appel.
- **La clé Gemini et la clé `service_role` ne quittent jamais
  `backend/.env`.** Un APK se décompile en quelques minutes, et le bundle du
  site s'ouvre dans un navigateur.
- **Un `git push` ne met rien en ligne.** Le site est un dépôt direct sur
  Cloudflare Pages (`wrangler pages deploy`), l'API un `npm run deploy`, les
  migrations un `npm run db:push -- --poser`.
- **Le site, les espaces connectés et le panneau de l'équipe sont un seul
  build.** Le panneau s'ouvre quand l'hôte commence par `admin.`
  (`admin/hote.ts`) ; le même `dist/` est déposé sur deux branches Pages.
- **L'application mobile est en pause depuis décembre.** Ne rien y changer
  sans demande ; le serveur reste compatible avec l'APK 1.5.0 publié.

---

## Les applications

| Dossier | Pile | Servi à | Rôle |
|---|---|---|---|
| `backend/` | Hono sur Cloudflare Workers | `eduquali-api.abder4it.workers.dev/api/v1` | **Toute la logique métier.** Les clients n'en portent aucune. |
| `frontend/web/` | React 18 + Vite, CSS de la charte (`tokens.css`, pas de Tailwind) | `eduquali.com` (Pages, branche `main`) | Le site public, les espaces élève, professeur et établissement. |
| `frontend/web/src/admin/` | le même build | `admin.eduquali.pages.dev` (branche `admin`) | Le panneau de l'équipe : dossiers, validations, relecture, comptes. |
| `frontend/mobile/` | Flutter + Drift + Riverpod | APK signé 1.5.0, installé à la main | En pause : hors ligne d'abord, sans les nouveautés de décembre. |

La base est **Supabase** (Postgres + RLS). Les vidéos sont sur **Cloudflare
Stream**, les fichiers (pièces, médias d'annonce, photos) sur **R2** derrière
des adresses signées, les directs sur **LiveKit**, l'encaissement par
**Djomy** (Orange Money, MTN MoMo), l'IA par **Gemini**, les courriels par
**Resend**.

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
├── A_FAIRE.md                    ★ les lots livrés depuis le 19/12, et ce
│                                   qu'ils contiennent
├── chantiers.md                    l'historique des lots jusqu'au 30/10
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
│   ├── formules/                 ★ `formules.json` : les abonnements d'élève
│   │                               (`enVente`), les trois abonnements des
│   │                               établissements, le Studio IA, l'essai, la
│   │                               commission. Jumeau serveur :
│   │                               `_lib/formules.ts`, comparé par épreuve.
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
│   │   ├── [[...route]].ts       ★ TOUTES les routes : ~28 600 lignes, 362
│   │   │                           routes au 29/12. Un seul fichier à
│   │   │                           dessein : l'ordre de déclaration décide
│   │   │                           quelle route répond, et le voir d'un coup
│   │   │                           d'œil vaut mieux que de le deviner.
│   │   └── _lib/                   47 modules et 98 fichiers d'épreuves. Les
│   │       │                       principaux :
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
│   │       ├── formules.ts       ★ les abonnements d'élève (quotas, `enVente`),
│   │       │                       les trois abonnements des établissements
│   │       │                       (`montantEcole`, plafond d'Ultime), le
│   │       │                       Studio IA, l'essai de 60 jours
│   │       ├── droits.ts         ★ la matrice des droits ET la liste exacte
│   │       │                       des routes ouvertes sans compte : une route
│   │       │                       publique non déclarée fait tomber
│   │       │                       `droits.test.ts`
│   │       ├── points.ts           le solde de points et la boutique
│   │       ├── labo.ts, olympiades.ts, examens.ts, quiz-formes.ts,
│   │       │   fiches.ts, questions-du-jour.ts
│   │       │                       les activités de l'élève
│   │       ├── tableau-ecole.ts, seance-comprise.ts, recrutement.ts
│   │       │                       l'espace des établissements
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
│   │       │                       redémarrage d'isolat ; `/auth/*` a en plus
│   │       │                       le plafond Cloudflare `PLAFOND_AUTH`
│   │       ├── audit.ts            la trace des mutations, charges expurgées
│   │       ├── numero.ts           les numéros guinéens, un seul format
│   │       ├── domain.ts           les types partagés des routes
│   │       └── operations.ts       les lots de l'exploitation
│   ├── supabase/migrations/      ★ 138 fichiers (0001 → 0138), chaîne
│   │                               linéaire, JAMAIS modifiés une fois posés.
│   │                               Posés par `npm run db:push -- --poser`
│   └── scripts/
│       ├── push-migrations.mjs   ★ `db:push` : liste les migrations à poser ;
│       │                           `-- --poser` les applique, dans l'ordre
│       ├── poser-equipe.mjs        `npm run equipe -- <numéro>` : crée un
│       │                           compte de l'équipe. Jamais de mot de passe
│       │                           dans une conversation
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
│   ├── App.tsx                   ★ 75 routes, les écrans en `React.lazy`, et
│   │                               les onglets de chaque rôle
│   │                               (`TABS_BY_ROLE`, gardés par
│   │                               `navigation.test.ts`)
│   ├── api/
│   │   ├── server.ts             ★ le client du Worker : un objet par domaine
│   │   │                           (`ecole`, `studioIa`, `panneau`,
│   │   │                           `avisDesCours`, `photoDuProfil`…)
│   │   ├── supabase.ts             les lectures directes de la base (catalogue,
│   │   │                           annuaire) — rejouées par `check:jointures`
│   │   ├── clientSupabase.ts     ★ la connexion (auth-js) et les lectures
│   │   │                           (postgrest-js) seules, sans supabase-js :
│   │   │                           100 Ko de moins. Même clé de session
│   │   │                           `sb-<projet>-auth-token` : la changer
│   │   │                           déconnecte tout le monde
│   │   └── adresse.ts              les adresses publiques du Worker, sans
│   │                               dépendance (photo d'un professeur)
│   ├── site/                       le site public : accueil, Fonctionnalités,
│   │                               Établissements et cabinets, Tarifs ; le texte
│   │                               vit dans `contenu.ts`, les montants sont
│   │                               calculés depuis `shared/formules`
│   ├── screens/                    58 écrans des espaces connectés
│   ├── admin/                      le panneau de l'équipe (10 rubriques)
│   ├── labo/, fiches/, lecons/     les labos, les fiches et les leçons
│   ├── components/                 le kit visuel (59 composants)
│   ├── styles/                   ★ `tokens.css` + `app.css` (~18 800 lignes,
│   │                               fins de ligne LF). `charte.test.ts`,
│   │                               `responsive.test.ts` et
│   │                               `classes-definies.test.ts` refusent une
│   │                               couleur, un dégradé, une ombre ou une
│   │                               largeur hors charte, et toute classe sans
│   │                               règle.
│   └── onboarding/                 le parcours d'inscription
│
└── frontend/mobile/                EN PAUSE depuis décembre (APK 1.5.0+42)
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

## Les espaces, et ce que le serveur y tient (décembre 2026)

Chaque règle ci-dessous vit **dans le Worker** ; l'écran ne fait que la
montrer. Un client modifié ne la contourne pas.

### L'élève et l'apprenant

- **Essai de 60 jours**, puis le compte Gratuit. Aucun abonnement d'élève
  n'est en vente depuis le 29/12 (`enVente: false` pour Découverte et
  Illimité) ; un abonnement se réactive en passant ce champ à `true` dans les
  deux fichiers jumeaux.
- **Ce que l'élève paie n'a pas de limite.** La lecture d'une vidéo
  (`GET /videos/:itemId/url`) ne compte dans le quota que les cours acquis à
  0 GNF (`coursPayePar`) ; les séances, toujours payantes, n'ont plus de
  plafond. Il reste « 1 cours gratuit par mois » et 3 questions par jour à
  l'assistant (plus quand une école l'abonne).
- **Avis** (`avis_cours`, 0129) : une note de 1 à 5 et un commentaire, par
  élève qui a **acheté** le cours ; le public ne voit que ses initiales. Les
  commentaires passent par la relecture de l'équipe.

### Le professeur et le formateur

- **Studio IA** (0124) : cours, script vidéo, quiz, clips, labo à soi.
  Ouvert à tous, la création demande l'abonnement (90 000 GNF / 30 jours,
  15 créations) ; une création d'essai. Les délais Gemini sont par appel
  (150 s pour un cours ou un labo).
- **Labo à soi** (0125) : l'IA écrit l'animation, l'équipe la valide avant les
  élèves ; elle tourne dans un `iframe sandbox="allow-scripts"`, sans réseau
  (CSP injectée par `documentDuLabo`).
- **Photo publique** (0130) : la photo reste une clé du dépôt fermé
  (`profiles.photo_path`). `GET /photos/professeurs/:id` ne la sert, par une
  adresse signée une heure, que si `teachers.photo_publique` est vrai.

### L'établissement : école, centre ou cabinet

- **Trois abonnements** (0126) : Basic, Pro, Ultime, par apprenant et par mois,
  avec un minimum facturé et, pour Ultime, un plafond de 5 000 000 GNF. Le
  serveur borne les professeurs, les apprenants, les questions à l'assistant,
  les séances comprises et le Studio commun.
- **Attestations** (0127, Pro et Ultime) : un numéro `EQ-AAAA-XXXXXX` que
  n'importe qui vérifie sans compte (`GET /attestations/:numero`) ; une
  attestation retirée le dit.
- **Paiements des apprenants** (0127, cabinets, Pro et Ultime) : un cahier de
  caisse. EduQuali n'encaisse rien.
- **Annonces** : 1 par mois comprise avec Pro, l'abonnement annonces compris
  avec Ultime.

### L'équipe

- **Validation avant publication** : dossiers des professeurs, établissements,
  vidéos, annonces, labos à soi.
- **Relecture après publication** (0128) : cours en direct, quiz publics,
  offres d'emploi, avis. Le contenu paraît tout de suite ; l'équipe valide, ou
  retire avec un motif que l'auteur reçoit. Une publication retirée puis
  republiée revient dans la file.

---

## Les règles à ne jamais contourner

| Règle | Ce qui arrive si on la contourne |
|---|---|
| **Une route ouverte sans compte se déclare dans `_lib/droits.ts`** (et dans `OUVERTES_AVEC_CLE_DE_SERVICE` si elle lit la clé de service). | `droits.test.ts` tombe — et c'est voulu : une route publique non déclarée est une garde oubliée. |
| **Toute route est appelée par un client.** | `routes-appelees.test.ts` tombe. Une route qu'aucun écran n'appelle est du code mort exposé. |
| **Un prix, un quota ou une durée se lit dans `shared/formules/formules.json`.** | Le site annonce un prix, le serveur en facture un autre. `formules.test.ts` compare le fichier et son jumeau serveur. |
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

## Les enregistrements des séances (31/12/2026)

Les séances ne passent plus par Cloudflare Stream. LiveKit écrit deux
fichiers directement dans R2, déjà au poids d'un téléphone guinéen, et
l'élève les lit tels quels (la sortie de R2 est gratuite).

```
ouverture ──▶ egress vidéo 360p, ~300 kb/s ──▶ R2  seances/<id>.mp4
          └─▶ egress audio seul, 48 kb/s ────▶ R2  seances/<id>-audio.m4a
fermeture, salle vide ou passage du quart d'heure ──▶ arrêt
egress_ended ──▶ READY + poids + durée ──▶ alerte « prête »
/live/sessions/:id/replay ──▶ deux liens signés (5 h, stables pendant l'heure)
```

- `recording_storage` dit où lire chaque séance : `r2` pour les nouvelles,
  nul ou `stream` pour les anciennes, qui gardent le lecteur de Stream.
- L'arrêt automatique (`_lib/enregistrement.ts`) : trente minutes après la
  fin prévue si le professeur est parti, une heure après dans tous les cas.
- Repli : si `egress_ended` n'arrive pas, la présence du fichier dans R2
  suffit, trois minutes après la fin.
- Limite connue : l'extrait public de 15 minutes se découpe chez Stream ;
  une séance enregistrée dans R2 n'en a pas.
- Coût LiveKit (Ship) : 0,02 $/min la vidéo, 0,005 $/min l'audio seul.
  L'offre gratuite (Build) ne donne que 60 minutes d'enregistrement par mois.

## La marque blanche et le site des établissements (31/12/2026)

- **Marque blanche.** Un établissement pose son logo (PNG, JPEG ou WebP,
  512 Ko au plus, relu par `verifierDepot`) et sa couleur
  (`institutions.couleur_marque`, migration 0136). La couleur doit porter un
  texte blanc et se lire sur son fond pâle (contraste 4,5) : le serveur
  refuse sinon et propose une couleur voisine (`_lib/marque.ts`, même calcul
  dans `frontend/web/src/lib/marque.ts`, comparé par un test).
- `GET /marque` rend la marque du compte : le directeur, puis le professeur
  rattaché (`institution_teachers`), puis l'élève d'une classe
  (`institution_class_students`). L'ossature connectée la pose sur le thème
  (`app/marque.tsx`) ; la vitrine publique reste aux couleurs d'EduQuali. Le
  lien de classe (`/rejoindre/:code`) porte aussi le logo et la couleur.
- **Site.** L'accueil sert d'abord les cabinets de formation et les écoles ;
  `/cabinets` et `/ecoles` ont chacune leur page, les élèves et les
  professeurs sont sous « Professeurs et élèves ». `GET /vitrine/cours`
  (public) rend les cours publiés et publics avec leur durée, leur formateur
  et leur établissement ; les formations professionnelles sont celles des
  formateurs d'un `TRAINING_CENTER`. Des exemples aux noms fictifs ne
  complètent une rangée que s'il manque de vrais cours.

**Import Excel des élèves (31/12).** Dans « Créer une classe » et « Ajouter
des élèves » : un `.xlsx` ou un `.csv` est lu dans le navigateur
(`lib/tableur.ts`, sur fflate 0.8.4), ses colonnes devinées puis choisies
(nom, prénom, téléphone, matricule), les numéros normalisés (+224, 00224,
espaces) et la notation scientifique d'Excel signalée. Envoi par paquets de
200 ; migration 0137 : `institution_class_students.matricule`, et
`ajouter_eleves` retire aussi `00`.

**Cartes vidéo (31/12).** Catalogue et page d'un professeur : « ▷ vues · il y
a… » (vues à partir de 10), barre de ce que l'élève a vu, menu « ⋮ » centré
(le cours, partager, le profil du professeur). Sur téléphone, chaque matière
est une liste de cartes couchées ; dès 600 px, une rangée qui défile.

**Cours écrits, de la 7e à la Terminale (31/12–01/01).** Un dossier par
niveau sous `public/lecons/` ; la Terminale a trois séries (SE, SM, SS) et
un tronc commun écrit une fois (`terminale-commun/`). `npm run lecons` refait
l'index de chaque niveau et `niveaux.json` ; `node scripts/verifier-lecons.mjs`
vérifie la forme et le vouvoiement. Hors 10e, chaque matière porte
`aRelire: true` : l'écran dit que le contenu n'a pas encore été relu par un
professeur. Les cartes reprennent le style des cartes vidéo (`CarteDeLecon`).

**Cours écrits des professeurs et des établissements (31/12, 0138).** Table
`cours_ecrits` (RLS sans politique : seule la clé de service y touche) ;
routes `GET/POST /cours-ecrits`, `GET/PUT/DELETE /cours-ecrits/:id`. Privé
par défaut : un cours privé se lit par son auteur, l'établissement et ses
professeurs, et les élèves des classes concernées ; « Toute la communauté »
l'ouvre à tous. Seul l'auteur modifie ou retire. Forme, durée et filtre de
visibilité : `api/_lib/coursEcrits.ts`. Éditeur : `/lecons/nouveau` et
`/lecons/perso/:id/modifier` ; un cours du Studio IA s'y reprend.

**Le fil de la chouette (31/12).** Sur l'accueil, les neuf fonctions se lisent
au fil du défilement (`site/FilDeLaChouette.tsx`) : le point courant se lit de
la position, à la descente comme à la remontée ; l'écran du point reste collé.

La page publique `/mesure` relève, depuis les téléphones des élèves, le
point Cloudflare qui répond et les temps de réponse vers le site, l'API,
la base, LiveKit, le direct de Cloudflare et R2. Les relevés vont dans
`mesures_reseau` (ni IP ni compte) et décident du fournisseur du direct.

---

## Ce qui tourne aujourd'hui

*Au 31/12/2026.*

| | État |
|---|---|
| Worker | en ligne, à jour (version `c1a52b90`) |
| Site et espaces | à jour, `eduquali.com` (Pages, branche `main`) |
| Panneau de l'équipe | à jour, `admin.eduquali.pages.dev` (branche `admin`) ; `admin.eduquali.com` à rattacher dans Cloudflare |
| Base | migrations 0001 → 0138 posées |
| APK | 1.5.0+42, signé ; **en pause** |
| Encaissement | Djomy en **bac à sable** (`DJOMY_ENVIRONMENT = "sandbox"`) |
| IA | Gemini : `gemini-3.6-flash` pour construire, `gemini-3.5-flash-lite` pour discuter ; plafond de 100 $ par mois |
| Épreuves | serveur 1 094, site 1 372 — toutes vertes |
| Descente de synchro | **supprimée** — ça monte par `push`, ça descend par HTTP |

---

## Décisions ouvertes

*Au 29/12/2026. La liste complète de ce qui reste est en tête de
`ROADMAP.md`.*

1. **Les photos publiques passent-elles par la relecture de l'équipe ?**
   Aujourd'hui, une photo cochée « montrée » paraît sans relecture.
2. **Relecture après publication, ou validation avant ?** Les cours en direct,
   quiz et offres paraissent tout de suite. Passer à une validation avant
   publication demande un état « en revue » sur trois tables.
3. **Les avis sur les séances en direct.** Ils n'existent que pour les cours
   vidéo.
4. **La remise à niveau de l'application mobile**, en pause : nouveaux
   onglets, abonnements retirés, photo, avis.
5. **Un seul Worker pour le bac à sable et la production.**
   `[env.production].name` vaut le même nom que la cible par défaut : une
   seule URL, un seul magasin de secrets, et `DJOMY_ENVIRONMENT` tranche.
6. **Le thème Tableau** reste défini sous `data-theme='tableau'`, que rien ne
   pose : un sélecteur de thème, ou le retirer de la charte.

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
| On a poussé, et rien n'a changé en ligne | `git push` ne déploie pas : `wrangler pages deploy dist --project-name eduquali --branch main` (puis `--branch admin`) |
| Une route neuve rend 404 juste après `npm run deploy` | la propagation prend 15 à 30 secondes ; revérifier avant de chercher |
| Un script de retouche modifie toutes les lignes d'un fichier | sous Windows, `open(p, 'w')` écrit des CRLF ; écrire avec `newline=''`. À l'inverse, `sed -i` retire les CRLF d'un fichier qui en avait (`_lib/droits.ts`) |
| Des épreuves de la charte tombent sans qu'aucune règle n'ait changé | `app.css` a changé de fins de ligne : les épreuves cherchent des blocs écrits avec `\n` |
| L'en-tête du site déborde à 840 px | cinq onglets longs ne tiennent pas : liste sous 1 200 px, ou quatre onglets (`ONGLETS_AU_PLUS`) |
| Le site rend 500 sur l'annuaire après une migration | une colonne lue par le site n'est pas encore posée : migration d'abord, site ensuite |
