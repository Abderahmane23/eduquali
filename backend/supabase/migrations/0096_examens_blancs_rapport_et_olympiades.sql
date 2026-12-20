-- =============================================================================
-- 0096 — Examens blancs, rapport aux parents, Olympiades EduQuali (20/12)
-- =============================================================================
--
-- Trois demandes du propriétaire, après l'étude des concurrents (uLesson,
-- Duolingo, Khan Academy) et des « JO éducatifs » de Conakry :
--
-- 1. **Les examens blancs du BEPC et du BAC.** Un examen blanc est un quiz qui
--    porte l'examen préparé et une durée totale. Il garde les étapes, la
--    correction côté serveur et les 80 points d'un quiz terminé. Le début est
--    noté par le serveur : le chronomètre ne se déclare pas.
--
-- 2. **Le rapport de la semaine aux parents.** Le parent n'a pas de compte
--    (décision du 30/10 : l'app est celle de l'élève). L'élève lui envoie un
--    lien privé ; le jeton se change d'un geste, ce qui coupe l'ancien lien.
--
-- 3. **Les Olympiades EduQuali.** Une saison, une épreuve par semaine et par
--    examen, les écoles inscrites. Les résultats ne sont pas stockés : ils se
--    déduisent des tentatives, et un résultat recopié finit par diverger.
--    Nom « Olympiades », jamais « JO » : voir `_lib/olympiades.ts`.
-- =============================================================================

begin;

-- --- 1. Les examens blancs --------------------------------------------------

alter table quizzes
  add column if not exists examen text check (examen in ('BEPC', 'BAC'));
alter table quizzes
  add column if not exists duree_minutes integer check (duree_minutes between 5 and 240);

alter table quizzes drop constraint if exists quizzes_examen_a_sa_duree;
alter table quizzes add constraint quizzes_examen_a_sa_duree
  check (examen is null or duree_minutes is not null);

comment on column quizzes.examen is
  'BEPC ou BAC : ce quiz est un examen blanc (0096). Nul : un quiz ordinaire.';
comment on column quizzes.duree_minutes is
  'La durée totale d''un examen blanc. Le temps de chaque étape est ignoré.';

create index if not exists quizzes_examens_idx
  on quizzes (examen, created_at desc)
  where examen is not null and status = 'PUBLISHED';

create table if not exists examens_commences (
  quiz_id  text not null references quizzes (id) on delete cascade,
  user_id  uuid not null references profiles (id) on delete cascade,
  debut    timestamptz not null default now(),
  primary key (quiz_id, user_id)
);

-- Aucune politique : seul le serveur écrit le début, sinon on le reculerait.
alter table examens_commences enable row level security;

comment on table examens_commences is
  'Le début d''un examen blanc, posé par le serveur au premier « Commencer » '
  '(0096). Une réponse arrivée après la durée et deux minutes de grâce est '
  'refusée.';

-- --- 2. Le lien des parents --------------------------------------------------

create table if not exists liens_parents (
  user_id  uuid primary key references profiles (id) on delete cascade,
  jeton    text not null unique check (length(jeton) >= 24),
  cree_le  timestamptz not null default now()
);

alter table liens_parents enable row level security;

comment on table liens_parents is
  'Le lien privé du rapport de la semaine, que l''élève envoie à ses parents '
  '(0096). Un jeton par élève ; en changer coupe l''ancien lien.';

-- --- 3. Les Olympiades EduQuali ---------------------------------------------

create table if not exists olympiades_saisons (
  id          text primary key,
  titre       text not null check (length(btrim(titre)) between 3 and 60),
  debut       date not null check (extract(isodow from debut) = 1),
  fin         date not null,
  created_at  timestamptz not null default now(),
  check (fin > debut)
);

create table if not exists olympiades_epreuves (
  id          text primary key default gen_random_uuid()::text,
  saison_id   text not null references olympiades_saisons (id) on delete cascade,
  -- Le lundi de la semaine de l'épreuve.
  semaine     date not null check (extract(isodow from semaine) = 1),
  examen      text not null check (examen in ('BEPC', 'BAC')),
  -- `restrict` : supprimer le quiz effacerait les résultats d'une semaine.
  quiz_id     text not null references quizzes (id) on delete restrict,
  created_at  timestamptz not null default now(),
  unique (saison_id, semaine, examen)
);

create table if not exists olympiades_inscriptions (
  saison_id       text not null references olympiades_saisons (id) on delete cascade,
  institution_id  text not null references institutions (id) on delete cascade,
  inscrite_le     timestamptz not null default now(),
  primary key (saison_id, institution_id)
);

alter table olympiades_saisons enable row level security;
alter table olympiades_epreuves enable row level security;
alter table olympiades_inscriptions enable row level security;

comment on table olympiades_saisons is
  'Une saison des Olympiades EduQuali (0096) : vingt semaines, le tour de '
  'Guinée de Conakry à Nzérékoré.';
comment on table olympiades_epreuves is
  'L''épreuve d''une semaine pour un examen : un quiz publié. Les résultats '
  'se déduisent des tentatives de la semaine.';
comment on table olympiades_inscriptions is
  'Les écoles inscrites à une saison. Leurs classes forment les équipes ; '
  'les autres élèves courent avec leur ville.';

insert into olympiades_saisons (id, titre, debut, fin)
values ('saison-1', 'Saison 1', '2027-01-11', '2027-05-30')
on conflict (id) do nothing;

-- --- 4. Les lectures, par fonctions ------------------------------------------
--
-- Aucune route ne lit `quiz_steps` en direct (règle de 0062, gardée par
-- `les-quiz.test.ts`). Compter les étapes d'un examen passe donc par ici.

-- Les examens blancs publiés, et où en est l'élève sur chacun.
create or replace function examens_publies(p_user uuid)
  returns table (
    id text,
    titre text,
    examen text,
    duree_minutes integer,
    subject_id text,
    level_ids text,
    etapes integer,
    repondues integer,
    justes integer,
    debut timestamptz,
    fini_le timestamptz,
    created_at timestamptz
  )
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select q.id,
         q.title,
         q.examen,
         q.duree_minutes,
         q.subject_id,
         q.level_ids,
         (select count(*)::integer from quiz_steps s where s.quiz_id = q.id),
         (select count(*)::integer from quiz_attempts a
           where a.quiz_id = q.id and a.user_id = p_user),
         (select count(*)::integer from quiz_attempts a
           where a.quiz_id = q.id and a.user_id = p_user and a.juste),
         (select e.debut from examens_commences e
           where e.quiz_id = q.id and e.user_id = p_user),
         (select max(a.answered_at) from quiz_attempts a
           where a.quiz_id = q.id and a.user_id = p_user),
         q.created_at
    from quizzes q
   where q.examen is not null
     and q.status = 'PUBLISHED'
     and q.visibility = 'PUBLIC'
   order by q.created_at desc
   limit 200;
$$;

-- L'examen auquel appartient une étape : le chronomètre se vérifie avant
-- d'inscrire la réponse.
create or replace function examen_de_l_etape(p_etape text)
  returns table (quiz_id text, examen text, duree_minutes integer)
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select q.id, q.examen, q.duree_minutes
    from quiz_steps s
    join quizzes q on q.id = s.quiz_id
   where s.id = p_etape;
$$;

-- Les tentatives d'un quiz dans une fenêtre : la semaine d'une épreuve.
create or replace function tentatives_du_quiz(
  p_quiz text,
  p_depuis timestamptz,
  p_jusqua timestamptz
)
  returns table (user_id uuid, repondues integer, justes integer, etapes integer)
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select a.user_id,
         count(*)::integer,
         (count(*) filter (where a.juste))::integer,
         (select count(*)::integer from quiz_steps s where s.quiz_id = p_quiz)
    from quiz_attempts a
   where a.quiz_id = p_quiz
     and a.answered_at >= p_depuis
     and a.answered_at < p_jusqua
   group by a.user_id;
$$;

-- Le nombre d'étapes d'un quiz, pour le studio des examens.
create or replace function etapes_du_quiz(p_quiz text)
  returns integer
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select count(*)::integer from quiz_steps where quiz_id = p_quiz;
$$;

-- Le Worker les appelle avec la clé de service ; personne d'autre.
revoke all on function examens_publies(uuid) from public;
revoke all on function examens_publies(uuid) from anon;
revoke all on function examens_publies(uuid) from authenticated;
revoke all on function examen_de_l_etape(text) from public;
revoke all on function examen_de_l_etape(text) from anon;
revoke all on function examen_de_l_etape(text) from authenticated;
revoke all on function tentatives_du_quiz(text, timestamptz, timestamptz) from public;
revoke all on function tentatives_du_quiz(text, timestamptz, timestamptz) from anon;
revoke all on function tentatives_du_quiz(text, timestamptz, timestamptz) from authenticated;
revoke all on function etapes_du_quiz(text) from public;
revoke all on function etapes_du_quiz(text) from anon;
revoke all on function etapes_du_quiz(text) from authenticated;

commit;
