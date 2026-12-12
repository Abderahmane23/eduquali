-- La mémoire documentaire : pgvector, les tables, et rien de plus (27/10).
--
-- =========================================================================
-- Ce que cette migration fait, et ce qu'elle ne fait PAS
-- =========================================================================
--
-- Elle pose **la place** : l'extension, les deux tables, les contraintes qui
-- rendent l'ingestion honnête. Elle n'ingère rien, ne vectorise rien, et ne
-- crée **aucun index vectoriel** — les trois sont des décisions qui demandent
-- de voir les documents, et deux d'entre elles se prennent mal trop tôt.
--
-- L'assistant n'y touche pas encore. Posée maintenant parce qu'un schéma se
-- discute à froid, et qu'une table de corpus mal faite se découvre après
-- avoir payé la vectorisation.
--
-- =========================================================================
-- Item 1 — pgvector dans le Postgres existant, et la vraie raison
-- =========================================================================
--
-- Ce n'est pas « un service en moins ». C'est que **le filtre doit passer
-- avant la similarité** : un fragment de terminale n'a rien à faire dans une
-- réponse de collège. Dans une base vectorielle séparée, cela devient deux
-- allers-retours ou une duplication des métadonnées qui finira par diverger.
-- Ici, c'est un `where`.
--
-- --- La dimension : 768, et c'est une contrainte, pas un goût -------------
--
-- `gemini-embedding-001` sort **3072** par défaut, avec du Matryoshka qui
-- permet de tronquer ; Google recommande 3072, 1536 ou 768.
--
-- On prend 768 pour une raison dure : **pgvector plafonne les index HNSW et
-- IVFFlat à 2000 dimensions** sur le type `vector`. 3072 obligerait à passer
-- en `halfvec` dès le premier index, donc à choisir un compromis de précision
-- avant d'avoir mesuré quoi que ce soit. 768 garde les deux portes ouvertes
-- et divise le stockage par quatre.
--
-- --- Et la réserve qui n'est pas technique --------------------------------
--
-- Le plan gratuit de Supabase n'a **pas de sauvegarde**. Un corpus vectorisé
-- coûte de l'argent réel à refaire. Le texte des fragments est donc la valeur
-- à protéger ; le vecteur se recalcule. D'où `source_sha256` et
-- `content_sha256` : une réingestion ne repaie que ce qui a changé.

-- --- « extension "vector" is not available » (releve le 28/10) ----------
--
-- Si cette ligne echoue avec ce message, ce n'est PAS un probleme de droits
-- ni d'ecriture : Postgres ne trouve pas l'extension sur le serveur.
--
-- Sur Supabase, pgvector existe mais doit etre **active une fois par projet**,
-- depuis le tableau de bord : Database -> Extensions -> chercher « vector »
-- -> activer. Le tableau de bord la pose dans le schema `extensions`, qui est
-- la convention Supabase ; c'est pour cela que `with schema extensions` est
-- ecrit ici plutot que rien.
--
-- Si « vector » n'apparait meme pas dans la liste des extensions, le projet
-- tourne sur une version de Postgres trop ancienne et demande une mise a
-- niveau (Settings -> Infrastructure).
--
-- --- Ce que cet echec bloque, et ce qu'il ne bloque pas ------------------
--
-- Il bloque TOUTE cette migration : `documents` et `chunks` ne sont pas
-- creees. Mais **rien de ce qui est en service n'en depend** — verifie le
-- 28/10 : aucune route du Worker, aucun ecran des deux clients ne lit ces
-- tables. Seul `scripts/check-corpus.mjs` les interroge, et c'est une sonde.
--
-- Autrement dit : le corpus documentaire est une fondation pour le RAG a
-- venir, et son absence ne casse rien aujourd'hui. Il n'y a pas d'urgence.
create extension if not exists vector with schema extensions;

-- =========================================================================
-- Item 2 — les deux tables
-- =========================================================================

-- --- Le document, et sa licence ---------------------------------------------
--
-- `licence` est `not null` avec un `check`, et c'est **l'item 8 rendu
-- structurel** : « ne rien ingérer sans vérifier qu'on a le droit de s'en
-- servir ». Écrit comme une bonne intention dans un document, cela se perd ;
-- écrit comme une contrainte, on ne peut pas l'oublier.
--
-- Les quatre valeurs, et ce qu'elles veulent dire :
--
--   DOMAINE_PUBLIC  un programme officiel, une annale publiée par l'État
--   AUTORISE        l'ayant droit a donné son accord, par écrit
--   ACHETE          acquis avec un droit d'usage
--   INTERNE         produit par EduQuali
--
-- Il n'y a **pas** de valeur « à vérifier ». C'est voulu : une ligne qui
-- attend une vérification est une ligne qu'on oublie, et le corpus servirait
-- des réponses tirées d'un manuel qu'on n'a pas le droit de citer.

create table if not exists documents (
  id            text primary key default gen_random_uuid()::text,

  titre         text not null check (length(btrim(titre)) between 1 and 300),

  -- D'où il vient : « Programme officiel MEPU-A 2023 », « Annales BEPC 2019 ».
  -- Cité dans la réponse (item 6), donc lu par un professeur : il doit être
  -- écrit pour lui, pas pour la base.
  source        text not null check (length(btrim(source)) between 1 and 300),

  annee         integer check (annee is null or annee between 1950 and 2100),

  -- Combien de pages, pour que la citation puisse dire « page 42 sur 180 » —
  -- une page seule ne dit pas si la référence est plausible.
  pages         integer check (pages is null or pages > 0),

  licence       text not null
                check (licence in ('DOMAINE_PUBLIC', 'AUTORISE', 'ACHETE',
                                   'INTERNE')),

  -- Une note sur le droit : qui a donné l'accord, quand, par quel écrit.
  -- Facultative pour le domaine public, indispensable pour le reste — mais
  -- la base ne peut pas juger du contenu d'un texte, donc c'est une place,
  -- pas une garantie.
  licence_note  text check (licence_note is null
                            or length(licence_note) <= 1000),

  -- L'empreinte du fichier d'origine. **Unique** : relancer l'ingestion du
  -- même fichier ne crée pas un second document (item 7, « relançable sans
  -- doublon »).
  source_sha256 text not null unique check (length(source_sha256) = 64),

  created_at    timestamptz not null default now()
);

-- --- Le fragment ------------------------------------------------------------

create table if not exists chunks (
  id             text primary key default gen_random_uuid()::text,
  document_id    text not null references documents (id) on delete cascade,

  -- Sa place dans le document. Sert à relire un fragment avec son voisin
  -- quand une réponse en cite un au milieu d'un raisonnement.
  ordre          integer not null check (ordre >= 0),

  /*
   * Le chemin des titres : « Mathématiques › Terminale › Limites › Exercice 3 ».
   *
   * --- Deux usages, et le second est le moins évident ------------------
   *
   *   1. **la citation** (item 6) : un professeur doit pouvoir vérifier la
   *      source, et « page 42 » sans le chapitre ne se vérifie pas vite ;
   *   2. **la recherche** : ce chemin est préfixé au texte **avant de le
   *      vectoriser**. Ça coûte quelques jetons et c'est ce qui rend un
   *      fragment trouvable par une question qui nomme la matière — un
   *      énoncé d'exercice ne contient souvent pas le mot
   *      « mathématiques ».
   */
  heading_path   text check (heading_path is null
                             or length(heading_path) <= 500),

  page           integer check (page is null or page > 0),

  texte          text not null check (length(btrim(texte)) > 0),

  -- Le compte de jetons, mesuré à l'ingestion. Sert à dimensionner les lots
  -- d'embedding **par jetons et non par nombre de fragments** : trente
  -- fragments de cours et trente questions d'annales ne pèsent pas pareil.
  tokens         integer not null check (tokens > 0),

  -- L'empreinte du texte. L'idempotence de l'item 4 : le même texte n'est
  -- jamais repayé, même si le document est réingéré.
  content_sha256 text not null check (length(content_sha256) = 64),

  /*
   * Le niveau et la matière, **dénormalisés** depuis le document.
   *
   * L'item 5 demande que le filtre passe avant la similarité. Dénormalisés,
   * c'est un `where` sur une seule table et un seul index ; par jointure, le
   * planificateur hésite et l'index vectoriel ne sert plus à rien.
   *
   * Nullables, et c'est une question à trancher avec les documents : un
   * programme officiel a un niveau, une annale a niveau + matière + année, un
   * manuel peut couvrir plusieurs niveaux. Si « null » voulait dire
   * « s'applique à tout », un corpus majoritairement null annulerait le
   * filtre — donc la règle de recherche devra être « le niveau correspond »,
   * et non « correspond ou est absent ».
   */
  level_id       text references levels (id),
  subject_id     text references subjects (id),

  -- 768 : voir l'en-tête. `null` tant que le fragment n'est pas vectorisé, et
  -- c'est **la file d'attente de l'ingestion** (item 4) : la reprise vient du
  -- schéma, pas d'un fichier de reprise.
  embedding      vector(768),

  /*
   * Le modèle qui a produit ce vecteur. **La colonne la plus importante de
   * cette table**, et elle n'est dans aucun des neuf items.
   *
   * Ne jamais mélanger les vecteurs de deux modèles : la distance cosinus
   * entre deux espaces différents n'a aucun sens, et la recherche se dégrade
   * **silencieusement** — elle rend des résultats, simplement moins bons.
   * C'est la signature des pannes de ce dépôt : un échec qui ressemble à un
   * état normal.
   *
   * La recherche filtre donc **toujours** sur le modèle courant. Une
   * re-vectorisation à moitié faite coûte alors de l'exhaustivité, pas de la
   * justesse — et `check:corpus` la verra.
   */
  embedding_model text,
  embedded_at     timestamptz,

  unique (document_id, ordre),

  -- Un vecteur sans son modèle est un vecteur dont on ne sait rien. Les deux
  -- ensemble, ou aucun des deux.
  constraint chunks_vecteur_nomme
    check ((embedding is null) = (embedding_model is null))
);

-- --- Les index, et celui qu'on NE crée PAS ----------------------------------
--
-- Le filtre d'abord : c'est lui qui s'exécute en premier (item 5).
create index if not exists chunks_portee_idx
  on chunks (level_id, subject_id)
  where embedding is not null;

-- La file d'ingestion : les fragments qui attendent leur vecteur.
create index if not exists chunks_a_vectoriser_idx
  on chunks (document_id, ordre)
  where embedding is null;

-- **Aucun index vectoriel**, et c'est une décision.
--
-- Un balayage exact sur quelques milliers de vecteurs se compte en
-- millisecondes. Et surtout : **IVFFlat construit sur une table petite ou
-- vide donne une mauvaise exhaustivité sans le dire** — il partitionne sur ce
-- qu'il voit, et ce qu'il voit n'est pas le corpus final. C'est exactement la
-- forme de panne que ce dépôt produit le plus souvent.
--
-- On l'ajoutera le jour où une mesure le réclame :
--
--   create index on chunks using hnsw (embedding vector_cosine_ops);
--
-- HNSW et non IVFFlat : il ne demande pas de données d'entraînement, donc il
-- ne peut pas se tromper sur un corpus qui grandit.

-- --- Qui lit le corpus ------------------------------------------------------
--
-- Personne, pour l'instant — et c'est le bon défaut.
--
-- Le corpus sera lu par le serveur sous la clé de service, au moment de
-- composer une réponse. Aucun client n'a de raison de parcourir des
-- fragments : ce serait exporter le corpus, et une partie est sous licence.
--
-- RLS active, aucune politique : tout est fermé sauf à la clé de service. La
-- route de recherche viendra avec sa propre fonction, qui citera ses sources.

alter table documents enable row level security;
alter table chunks    enable row level security;

-- === Items 3 et 4 : ce qui N'EST PAS ici, et pourquoi ====================
--
-- **Item 3 — le découpage.** Il ne se decide pas avant d'avoir lu les
-- documents, et c'est l'ordre que le proprietaire a propose. Ce que la base
-- fixe deja : un fragment porte son `heading_path`, son `ordre`, sa `page` et
-- son compte de jetons — donc n'importe quelle strategie de decoupage peut
-- s'y ranger.
--
-- Le cadre arrete, qui ne depend pas des documents :
--
--   * **la structure d'abord, la taille ensuite.** On coupe sur les titres,
--     puis on empile les sections jusqu'a un budget. Jamais au milieu d'un
--     enonce ;
--   * **500-800 jetons est un budget pour un cours, pas pour une annale.**
--     La, l'unite naturelle est la question avec son corrige, qui peut faire
--     80 jetons. Une fenetre fixe collerait trois exercices sans rapport ou
--     couperait un enonce en deux ;
--   * **recouvrement de 10-15 %, et aucun en traversant un titre.** Un
--     recouvrement qui enjambe deux chapitres pollue la recherche.
--
-- Ce qu'il faudra regarder dans les documents : y a-t-il des titres, ou est-ce
-- de l'OCR a plat ? les exercices sont-ils numerotes ? les corriges sont-ils
-- dans le meme fichier ? quelle est la convention de pagination — parce que
-- l'item 6 promet une citation verifiable, et une citation fausse est pire
-- qu'aucune citation.
--
-- **Item 4 — les vecteurs.** Le script d'ingestion viendra avec le decoupage.
-- Ce que la base garantit deja :
--
--   * la **reprise** est une consequence du schema : `where embedding is
--     null`. Pas de fichier de reprise a tenir a jour ;
--   * l'**idempotence** par `content_sha256` : le meme texte n'est jamais
--     repaye ;
--   * les **lots par jetons** sont dimensionnables grace a `chunks.tokens` ;
--   * `task_type` **asymetrique** cote appel : `RETRIEVAL_DOCUMENT` pour les
--     fragments, `RETRIEVAL_QUERY` pour la question. C'est le detail que tout
--     le monde saute, et il coute de l'exhaustivite — l'asymetrie est
--     l'interet meme des types de tache. A confirmer sur la documentation de
--     Google avant d'ecrire l'appel.
--
-- === Le garde qui manque a la liste des neuf ============================
--
-- **Un corpus a moitie vectorise repond quand meme**, a partir de la moitie
-- des documents, sans rien signaler : les fragments sans vecteur sont
-- simplement invisibles a la recherche. C'est la panne la plus probable de
-- cette fonctionnalite, et la plus silencieuse.
--
-- D'ou `npm run check:corpus`, qui dit « n fragments, m sans vecteur, k
-- modeles distincts » — et refuse le feu vert si k > 1.
