# EduQuali — démarrer

Pour quelqu'un qui arrive sur ce dépôt et veut le faire tourner.

Trois applications, un backend. On peut les lancer séparément : le site et
l'application marchent **sans** le serveur, en mode local, et c'est voulu.

---

## 0. Ce qu'il faut sur la machine

| | Version | Vérifier |
|---|---|---|
| Node | ≥ 22 | `node --version` |
| Flutter | 3.44 (stable) | `flutter --version` |
| JDK | 21 | voir ci-dessous — **il n'est pas sur le PATH** |
| Android SDK | 36 | idem |

**Le JDK et le SDK Android vivent hors du dépôt sur cette machine**, et
`flutter doctor` annonce « No JDK found » même quand une construction
réussit :

```bash
export JAVA_HOME="C:/Users/HP/Desktop/App_Maison_Blanche/_toolchain/jdk"
export ANDROID_SDK_ROOT="C:/Users/HP/Desktop/App_Maison_Blanche/_toolchain/android-sdk"
```

Les variables ne survivent pas d'une commande à l'autre : elles vont **dans la
même ligne** que la construction.

---

## 1. Le backend

```bash
cd backend
npm install
```

Il lui faut `backend/.env`. **Il n'est pas versionné, et c'est le point le
plus important de ce fichier** : il porte la clé `service_role`, qui passe
outre toutes les politiques de la base, et la clé Gemini, qui se facture.
Aucune des deux ne doit entrer dans un APK ni dans un bundle.

```bash
cp .env.example .env     # puis remplir
```

### Vérifier que tout répond

```bash
npm run typecheck          # doit rendre **zéro** erreur
npm run check:supabase     # la base est-elle joignable ?
npm run check:rls          # les politiques répondent-elles ?
npm run check:migrations   # ★ quelles migrations sont POSÉES ?
npm run check:corpus       # ★ le corpus RAG est-il entierement vectorise ?
npm run check:fonctions    # ★ les 21 `.rpc()` existent-ils, avec leurs args ?
npm run check:jointures    # ★ les 294 select du Worker ET DU SITE
npm test                   # 405 épreuves, sans réseau
```

Les trois étoilées parlent à la **vraie base**, parce que PostgREST résout
tout à l'exécution : une requête parfaitement écrite cesse de répondre le jour
où une migration ajoute une table à côté. Aucune épreuve locale ne peut le
voir. `npm run check` les enchaîne toutes.

**`check:migrations` est le plus direct, et il manquait.** Le 26/10,
`0024_raffle.sql` n'était pas appliquée : `GET /shop/items` rendait 500 et la
boutique à points était morte depuis des semaines. Trois contrôles existaient
et aucun ne répondait à la question — `check:schema` compare le téléphone au
serveur, `check:supabase` lit une liste écrite à la main, et les sondes de
requêtes ne vérifient que ce que le code **emploie**.

**`check:fonctions` n'exécute rien.** `redeem_shop_item` prélève des points,
`enregistrer_clic` incrémente un compteur : les appeler pour vérifier qu'ils
existent fabriquerait des échanges et des clics. Il lit le catalogue que
PostgREST publie.

**`typecheck` compte autant que les épreuves.** Il est resté cassé une
journée le 26/10 — vingt-neuf erreurs, dont une qui disait qu'une méthode
rendait une vignette que son type ne déclarait pas. Les 394 épreuves étaient
vertes pendant tout ce temps.

La cause la plus fréquente : un `select` **concaténé** échappe à l'inférence
de `supabase-js`, qui rend alors `GenericStringError` et fait échouer chaque
accès à un champ. On concatène quand même — la ligne tiendrait sinon sur
cent-cinquante colonnes, et `check:jointures` n'accepte que les arguments
faits de littéraux — donc chaque lecture est suivie d'un `as unknown as`,
**une fois**, juste après la requête.

**Il lit les deux sources.** Le site parle à Supabase **directement**, avec la
clé publique, et il a donc ses propres requêtes. La sonde ne lisait que le
Worker, et deux requêtes du site étaient cassées depuis la migration 0046 — sa
vitrine des cours et son annuaire des professeurs, vides en production, sans
que rien ne le signale.

**Zéro ignorée est une règle.** La sonde refuse de rendre un feu vert tant
qu'il reste une requête qu'elle ne sait pas lire : une requête ignorée n'est
pas une requête sûre. Elle en ignorait 44 sur 250 le 26/10 au matin, dont
`GET /courses` — la route dont la panne a fait écrire ce script.

**`check:jointures` est celui qu'on oublie, et il faut le lancer après chaque
migration.** Il rejoue chaque `select` du Worker contre la vraie base. Une
migration qui ajoute une table peut rendre une jointure **ambiguë** et casser
une lecture qui ne la mentionne pas — c'est arrivé le 25/10 : la migration
0046 a créé un second chemin entre `teachers` et `profiles`, six requêtes ont
cessé de répondre, et **aucune ligne du Worker n'avait changé**. Les 394
épreuves étaient vertes : elles lisent du texte, PostgREST résout à
l'exécution.

### En local

```bash
npx wrangler dev      # http://127.0.0.1:8787/api/v1
```

Le préfixe `/api/v1` n'est pas optionnel : `new Hono().basePath('/api/v1')`.
L'oublier rend un 404 sur chaque appel, et c'est l'erreur la plus fréquente.

---

## 2. Le site

```bash
cd frontend/web
npm install
npm run dev           # http://localhost:5173
```

Il lui faut `frontend/web/.env.production` avec trois valeurs :

```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
VITE_API_BASE_URL=https://eduquali-api.abder4it.workers.dev/api/v1
```

**La clé anonyme dans le bundle est sans danger** — elle est publique par
construction, et ce n'est pas elle qui protège les données, c'est RLS, table
par table. La règle « aucune clé dans le client » vise `service_role` et
Gemini.

```bash
npm test              # 391 épreuves
npm run build:pages   # recopie la spec d'inscription, puis construit
```

---

## 3. L'application

```bash
cd frontend/mobile
flutter pub get
flutter analyze lib/ test/   # ★ doit rendre **zéro** problème
flutter test                 # 1066 épreuves
```

**`flutter analyze` fait partie de la vérification, pas du ménage.** Un
formulaire est resté une journée sans son bouton « Publier » : l'analyseur le
disait — « `_publier` isn't referenced » — mais seize autres avertissements
le noyaient. Zéro problème est la seule consigne qui garde le dix-septième
lisible.

### La lancer en local, sans serveur

```bash
flutter run
```

Sans `--dart-define=ACALIA_API`, l'application **travaille entièrement en
local** : elle crée des comptes, remplit le parcours d'inscription, publie une
offre, réserve un professeur, construit un cours avec l'assistant de
démonstration. C'est voulu — une adresse inventée ferait attendre l'usager
toutes les 45 secondes devant un serveur qui n'existe pas.

Ce qu'elle ne fait pas sans serveur : envoyer un SMS, synchroniser entre deux
téléphones, appeler Gemini. L'écran « Synchronisation » le dit en clair.

### La construire pour de vrai

```bash
python tools/build_release.py
```

**C'est le seul moyen correct**, et le script existe pour une raison écrite
dans son en-tête : `ACALIA_API` est un réglage de **compilation**, vide par
défaut. Un `flutter build apk` nu produit un APK qui s'installe, s'ouvre, se
remplit avec les données locales — et ne parle à aucun serveur. **Les APK
1.13.0 et 1.14.0 ont été livrés comme ça**, et annoncés comme la version
courante.

Le script :

1. lit les valeurs dans `backend/.env` et refuse de construire si elles
   manquent ;
2. vérifie qu'aucune n'est une clé `service_role` ou Gemini ;
3. pose les quatre `--dart-define` ;
4. allège (−280 Mo de symboles) et signe avec la clé de publication ;
5. **vérifie les quatre valeurs dans le binaire livré**, pas sur la ligne de
   commande — une faute de frappe dans un *nom* de define ne fait pas échouer
   la construction, Dart rend la chaîne vide ;
6. vérifie que R8 n'a pas retiré `org.webrtc`, `io.livekit`, `com.dexterous`
   ni `io.flutter.plugins` — chacun est atteint par JNI ou par réflexion, et
   R8 les croirait morts.

Gradle met **neuf à dix-huit minutes**. La version de `pubspec.yaml` doit
monter à chaque APK, sinon Android refuse l'installation — et son message
parle de signature, ce qui envoie chercher au mauvais endroit.

---

## 4. Déployer

### Le Worker

```bash
cd backend
npm run secrets        # pousse les secrets manquants
npm run deploy         # wrangler deploy --env production
curl https://eduquali-api.abder4it.workers.dev/api/v1/health
```

Une route neuve peut rendre 404 pendant 15 à 30 secondes après le dépôt :
c'est la propagation, revérifier avant de chercher.

**Avant de déployer, lancer `npm run check:jointures`.** Une migration posée
entre-temps peut avoir cassé une lecture.

Attention : `[env.production].name` vaut le même nom que la cible par défaut
dans `wrangler.toml`. Il n'y a donc **qu'un Worker, une URL et un magasin de
secrets** — `deploy` et `deploy --env production` s'écrasent l'un l'autre, et
`DJOMY_ENVIRONMENT` décide quelle caisse encaisse.

### Le site

Le même `dist/` part sur **deux branches** du projet Pages `eduquali` : `main`
sert `eduquali.com`, `admin` sert le panneau de l'équipe.

```bash
cd frontend/web
npm run build
npx wrangler@4 whoami                     # la connexion OAuth du poste
npx wrangler@4 pages deploy dist --project-name eduquali --branch main --commit-dirty=true
npx wrangler@4 pages deploy dist --project-name eduquali --branch admin --commit-dirty=true
```

Vérifier que la version en ligne est la bonne : le nom du fichier
`assets/index-….js` de `dist/index.html` doit être celui que sert
`https://eduquali.com/` (et `https://admin.eduquali.pages.dev/`). Un « fetch
failed » de wrangler est une coupure réseau : relancer.

**Un `git push` ne met rien en ligne.** Le projet Pages n'est pas branché sur
le dépôt, et rien ne le signale — on croit avoir déployé.

### Les migrations

```bash
cd backend
npm run db:push               # liste les migrations à poser, ne fait rien
npm run db:push -- --poser    # les applique, dans l'ordre des numéros
```

La chaîne est linéaire et **une migration posée ne se modifie jamais** : on en
ajoute une. **La migration passe avant le site** quand le site lit une colonne
nouvelle : sinon l'annuaire ou le catalogue rendent une erreur.

Après chaque migration : `npm run check:jointures`, puis redéployer si une
jointure a dû être corrigée.

### Un compte de l'équipe

```bash
cd backend && npm run equipe -- 6XXXXXXXX
```

Le compte ouvre le panneau. Aucun mot de passe ne s'écrit dans une conversation
ni dans le dépôt.

---

## 5. Le parcours complet, pour s'en convaincre

```bash
# 1. Le backend répond
cd backend && npx wrangler dev &
curl http://127.0.0.1:8787/api/v1/health

# 2. Les suites passent (chiffres du 29/12)
cd backend        && npm run typecheck # zéro
cd backend        && npm test          # 1 059
cd frontend/web   && npx tsc -b        # zéro
cd frontend/web   && npx vitest run    # 1 357
# L'application mobile est en pause : ses suites ne sont plus relancées.
cd frontend/mobile && flutter analyze lib/ test/   # zéro
cd frontend/mobile && flutter test

# 3. L'APK se construit et se vérifie tout seul
cd frontend/mobile && python tools/build_release.py
```

---

## Les cinq pièges qui coûtent le plus

| | |
|---|---|
| **`shared/` n'est pas une commodité.** | Les barèmes, les créneaux et les règles de classement y vivent parce qu'ils sont lus par les deux clients **et** par les épreuves du serveur. Les recopier donne trois réponses différentes à la même question. |
| **`shared/onboarding/sync.mjs` écrase les copies.** | Éditer la spec d'inscription dans un client est silencieusement annulé au prochain `sync`. On édite la source. |
| **Un `select` qui marche peut cesser de marcher sans qu'on y touche.** | Une migration qui ajoute une table peut rendre une jointure ambiguë. `npm run check:jointures`. |
| **L'ordre des routes décide.** | Un chemin fixe se déclare **avant** un paramètre qui pourrait l'avaler, sinon il rend un 404 crédible. Gardé par `ordre-des-routes.test.ts`. |
| **Un seul `flutter test` à la fois.** | Deux en parallèle se disputent `sqlite3.dll` et plantent l'outil, pas les épreuves. |
| **`flutter analyze` doit rendre zéro.** | Un avertissement se lit une fois, puis devient du bruit — et le suivant se perd dedans. C'est comme ça qu'un formulaire a perdu son bouton pendant une journée. Gardé aussi par `formulaire_sans_sortie_test.dart`. |

---

## Où lire quoi

| Question | Fichier |
|---|---|
| Comment c'est bâti, et pourquoi | `documentation/ARCHITECTURE.md` |
| Où en est le produit, ce qui bloque | `chantiers.md` |
| Les arbitrages et leur raison | `documentation/DECISIONS.md` |
| Les secrets, les domaines, les defines | `documentation/DEPLOIEMENT.md` |
| Où chaque donnée vit, côté mobile | `frontend/mobile/lib/data/SOURCES.md` |
| L'assistant Gemini : coût, garde-fous | `documentation/AI_ASSISTANT.md` |
