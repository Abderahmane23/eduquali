-- =============================================================================
-- 0099 — La question du jour (20/12)
-- =============================================================================
--
-- Une micro-action de dix secondes sur l'accueil de l'élève : une question,
-- une réponse d'un geste, chaque jour. Elle compte dans la série de la
-- semaine (pas dans l'objectif, ni dans les points : le barème reste
-- 100 / 80 / 100 / 200).
--
-- La question vient des quiz publiés et publics du niveau de l'élève, hors
-- examens blancs et hors épreuves des Olympiades : apprendre une réponse
-- d'entraînement ne fausse rien. Elle est tirée par le jour (md5), donc la
-- même pour tous les élèves d'un niveau, et rien n'est stocké pour la
-- choisir.
--
-- La réponse est corrigée par `corriger_etape`, qui n'inscrit rien dans le
-- quiz : la question du jour ne « grille » pas le quiz d'où elle vient.
-- =============================================================================

begin;

create table if not exists questions_du_jour (
  user_id     uuid not null references profiles (id) on delete cascade,
  jour        date not null,
  step_id     text not null references quiz_steps (id) on delete cascade,
  juste       boolean not null,
  repondu_le  timestamptz not null default now(),
  primary key (user_id, jour)
);

-- Aucune politique : seul le serveur écrit la réponse, sinon on la choisirait.
alter table questions_du_jour enable row level security;

comment on table questions_du_jour is
  'La réponse d''un élève à la question du jour (0099) : une par jour. '
  'Elle compte dans la série de la semaine.';

create or replace function question_du_jour(p_niveau text, p_jour date)
  returns table (
    step_id text,
    quiz_id text,
    quiz_titre text,
    question text,
    kind text,
    reponses jsonb
  )
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  with candidates as (
    select s.id, s.quiz_id, q.title, s.question, q.kind
      from quiz_steps s
      join quizzes q on q.id = s.quiz_id
     where q.status = 'PUBLISHED'
       and q.visibility = 'PUBLIC'
       and q.examen is null
       and q.kind in ('QA', 'TF')
       and not exists (select 1 from olympiades_epreuves e where e.quiz_id = q.id)
       and (
         p_niveau is null
         or q.level_ids = ''
         or (',' || q.level_ids || ',') like ('%,' || p_niveau || ',%')
       )
  )
  select c.id,
         c.quiz_id,
         c.title,
         c.question,
         c.kind,
         (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'libelle', a.libelle)
                                    order by a.position), '[]'::jsonb)
            from quiz_answers a
           where a.step_id = c.id)
    from candidates c
   order by md5(c.id || p_jour::text)
   limit 1;
$$;

revoke all on function question_du_jour(text, date) from public;
revoke all on function question_du_jour(text, date) from anon;
revoke all on function question_du_jour(text, date) from authenticated;

commit;
