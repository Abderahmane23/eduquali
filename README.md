# EduQuali

**La plateforme éducative guinéenne : « le savoir, par des Guinéens, pour les
Guinéens ».** Trois publics, un seul produit :

- **élèves et apprenants** : cours vidéo, cours en direct, examens blancs,
  labos, assistant IA ;
- **professeurs et formateurs** : Studio IA, cours vendus à leur prix,
  séances en direct, revenus ;
- **écoles, centres et cabinets de formation** : classes virtuelles, présence
  comptée à la minute, attestations, suivi des paiements.

| Où | Quoi |
|---|---|
| [`frontend/web/`](frontend/web) | Le site `eduquali.com`, les espaces connectés et le panneau de l'équipe : **un seul build** |
| [`frontend/mobile/`](frontend/mobile) | L'application Flutter — **en pause depuis décembre** |
| [`backend/`](backend) | L'API (Hono sur Cloudflare Workers) et les migrations Supabase |
| [`shared/`](shared) | Les faits lus par le serveur **et** les clients : prix, quotas, créneaux, programme |
| [`documentation/`](documentation) | Architecture, démarrage, déploiement, décisions, feuille de route |

Nouveau ici ? Dans cet ordre :

1. **[documentation/QUICKSTARTER.md](documentation/QUICKSTARTER.md)** — lancer
   le serveur et le site, les tests, et déployer.
2. **[documentation/ARCHITECTURE.md](documentation/ARCHITECTURE.md)** — comment
   c'est bâti, l'arbre annoté, les règles à ne pas contourner.
3. **[documentation/ROADMAP.md](documentation/ROADMAP.md)** — ce qui reste à
   faire, en tête du fichier.
4. **[A_FAIRE.md](A_FAIRE.md)** — les lots livrés, et ce qu'ils contiennent.

---

## Démarrer

```bash
# L'API : types et épreuves
cd backend && npm install && npm run typecheck && npm test

# Le site
cd frontend/web && npm install && npm run dev      # http://localhost:5173
npx vitest run                                     # les épreuves du site
```

Sans `VITE_API_BASE_URL`, le site tourne sans serveur et reste parcourable.
Les secrets vivent dans `backend/.env`, et nulle part ailleurs.

---

## Ce qui tourne aujourd'hui (29/12/2026)

| | État |
|---|---|
| Site public et espaces | `https://eduquali.com` (Cloudflare Pages, branche `main`) |
| Panneau de l'équipe | `https://admin.eduquali.pages.dev` (branche `admin`) ; `admin.eduquali.com` reste à rattacher dans Cloudflare |
| API | `https://eduquali-api.abder4it.workers.dev/api/v1` |
| Base | Supabase, migrations `0001` → `0130` posées |
| Paiements | Djomy (Orange Money, MTN MoMo) en **bac à sable** |
| Assistant et Studio IA | Gemini, budget de 100 $ par mois (`AI_MONTHLY_BUDGET_USD`) |
| Application mobile | APK 1.5.0 publié, **en pause** : elle ne reçoit pas les nouveautés du web |

---

## Ce qu'il faut savoir avant de toucher au projet

- **Un `git push` ne met rien en ligne.** Le site se dépose par
  `wrangler pages deploy` (deux branches : `main` et `admin`), l'API par
  `npm run deploy`, les migrations par `npm run db:push -- --poser`. Voir
  QUICKSTARTER, section 4.
- **Les prix et les quotas ne se tapent jamais à la main.** Ils vivent dans
  `shared/formules/formules.json` et dans son jumeau serveur
  `backend/api/_lib/formules.ts` ; une épreuve compare les deux.
- **L'application mobile en pause** propose encore les abonnements Découverte
  et Illimité, retirés de la vente le 29/12 : le serveur refuse leur achat
  avec un message clair.
