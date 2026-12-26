-- 0115 — Ce qui attend le professeur, et la santé de l'école (lot 4, 26/12).
--
-- --- La demande ----------------------------------------------------------------
--
-- « Professeur : “À corriger” et “Élèves à relancer” en tête de l'accueil,
-- chiffres réels. École : trois chiffres de santé cliquables en tête
-- (présence, séances tenues, cours terminés). »
--
-- --- Ce qu'un professeur a « à corriger » ----------------------------------------
--
-- Aucun devoir ne se rend dans le produit : les quiz se corrigent seuls. Ce
-- qu'un professeur a vraiment à reprendre, ce sont les retours de l'équipe
-- (une vidéo refusée à la revue, une pièce du dossier refusée : le Worker
-- les lit, leurs tables ont déjà le motif) et les questions que ses élèves
-- ratent le plus. Celles-ci se lisent ici : `quiz_steps` ne se lit pas
-- depuis les routes (voir 0111), et la réussite par question croise les
-- étapes et les réponses de tous ses élèves.
--
-- --- Les élèves à relancer -------------------------------------------------------
--
-- Ceux dont la DERNIÈRE séance avec ce professeur, sur quatorze jours, a été
-- manquée : moins du quart de la séance suivi, d'après la présence comptée
-- par le serveur. Un élève absent lundi et venu mercredi n'est pas à relancer.
--
-- --- Les « cours terminés » de l'école --------------------------------------------
--
-- La base ne suit pas l'avancement d'un élève dans un cours vidéo. Ce qu'elle
-- compte, c'est le quiz terminé : chaque question répondue, ce qui crédite
-- déjà 80 points (0089, référence `quiz:<quiz>:<élève>`). L'écran dit donc
-- « quiz terminés », et rien de plus que ce qui est mesuré.
--
-- Mêmes bornes que le tableau de l'école (0080) : ses élèves ACTIFS, et les
-- quiz de SES professeurs ACTIFS — un quiz pris chez un professeur extérieur
-- ne remonte pas chez le directeur.
--
-- Les trois fonctions sont fermées aux trois rôles : le Worker vérifie qui
-- appelle (le professeur, le propriétaire de l'école) avant de les appeler.

begin;

-- --- 1. Les questions que ses élèves ratent le plus --------------------------------
--
-- Au moins cinq réponses (en dessous, deux élèves distraits font une
-- « question ratée »), et moins de la moitié justes. Les cinq plus ratées,
-- de ses quiz publiés.
create or replace function questions_a_revoir(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with prof as (
    select t.id from teachers t where t.user_id = p_user
  ),
  etapes as (
    select s.id, s.quiz_id, s.position, s.question, q.title,
           count(a.user_id)                          as essais,
           count(a.user_id) filter (where a.juste)   as justes
      from quiz_steps s
      join quizzes q       on q.id = s.quiz_id
      join quiz_attempts a on a.step_id = s.id
     where q.teacher_id in (select id from prof)
       and q.status = 'PUBLISHED'
     group by s.id, s.quiz_id, s.position, s.question, q.title
  )
  select coalesce(jsonb_agg(r.x order by r.ordre), '[]'::jsonb)
    from (
      select jsonb_build_object(
               'quizId',   e.quiz_id,
               'quiz',     e.title,
               'rang',     e.position,
               'question', e.question,
               'essais',   e.essais,
               'justes',   e.justes
             ) as x,
             row_number() over (order by e.justes::numeric / e.essais, e.essais desc) as ordre
        from etapes e
       where e.essais >= 5
         and e.justes * 2 < e.essais
    ) r
   where r.ordre <= 5;
$$;

comment on function questions_a_revoir(uuid) is
  'Les cinq questions des quiz publies de ce professeur que ses eleves ratent le '
  'plus (au moins cinq reponses, moins de la moitie justes).';

-- --- 2. Les élèves à relancer -------------------------------------------------------
create or replace function eleves_a_relancer(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with prof as (
    select t.id from teachers t where t.user_id = p_user
  ),
  tenues as (
    select s.id, s.starts_at, s.duration_minutes
      from live_sessions s
      join live_courses lc on lc.id = s.live_course_id
     where lc.teacher_id in (select id from prof)
       and s.status <> 'CANCELLED'
       and s.starts_at >= now() - interval '14 days'
       and s.starts_at + make_interval(mins => s.duration_minutes) <= now()
  ),
  places as (
    select st.id as student_id,
           st.user_id,
           t.starts_at,
           t.duration_minutes,
           coalesce((select sum(coalesce(a.minutes, 0))
                       from session_attendance a
                      where a.enrolment_id = e.id), 0) as suivies
      from session_enrolments e
      join students st on st.id = e.student_id
      join tenues t    on t.id = e.session_id
     where e.status = 'CONFIRMED'
  ),
  derniere as (
    select distinct on (student_id) student_id, user_id, starts_at, suivies, duration_minutes
      from places
     order by student_id, starts_at desc
  )
  select coalesce(jsonb_agg(r.x order by r.x->>'derniere' desc), '[]'::jsonb)
    from (
      select jsonb_build_object(
               'studentId', d.student_id,
               'nom', nullif(btrim(coalesce(pr.first_name, '') || ' ' || coalesce(pr.last_name, '')), ''),
               'derniere', d.starts_at,
               'manquees', (select count(*) from places p
                             where p.student_id = d.student_id
                               and p.suivies * 4 < p.duration_minutes),
               -- Déjà relancé aujourd'hui : l'identifiant de la relance se déduit (voir le Worker).
               'relanceAujourdhui', exists (
                 select 1 from notifications n
                  where n.id = 'relance-prof:' || (select id from prof limit 1) || ':' || d.user_id::text
                               || ':' || to_char(now() at time zone 'UTC', 'YYYY-MM-DD')
               )
             ) as x
        from derniere d
        left join profiles pr on pr.id = d.user_id
       where d.suivies * 4 < d.duration_minutes
       order by d.starts_at desc
       limit 20
    ) r;
$$;

comment on function eleves_a_relancer(uuid) is
  'Les eleves dont la derniere seance avec ce professeur, sur quatorze jours, a ete '
  'manquee (moins du quart suivi).';

-- --- 3. Les quiz terminés des élèves de l'école ----------------------------------------
create or replace function quiz_de_lecole(
  p_institution text,
  p_jours       integer default 30
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with
  borne as (
    select greatest(1, least(coalesce(p_jours, 30), 90)) as jours
  ),
  eleves as (
    select cs.id, cs.student_user_id
      from institution_class_students cs
      join institution_classes c on c.id = cs.class_id
     where c.institution_id = p_institution
       and cs.status = 'ACTIVE'
       and cs.student_user_id is not null
  ),
  profs as (
    select it.teacher_id
      from institution_teachers it
     where it.institution_id = p_institution
       and it.status = 'ACTIVE'
  ),
  termines as (
    select distinct pl.id, pl.owner_id
      from point_ledger pl, borne b
     where pl.reference like 'quiz:%'
       and pl.created_at >= now() - make_interval(days => b.jours)
       and pl.owner_id in (select student_user_id from eleves)
       and exists (
         select 1 from quizzes q
          where q.id = split_part(pl.reference, ':', 2)
            and q.teacher_id in (select teacher_id from profs)
       )
  )
  select jsonb_build_object(
    'termines', (select count(*) from termines),
    'parEleve', coalesce((
      select jsonb_object_agg(e.id, n)
        from (
          select el.id, count(t.id) as n
            from eleves el
            join termines t on t.owner_id = el.student_user_id
           group by el.id
        ) e
    ), '{}'::jsonb)
  );
$$;

comment on function quiz_de_lecole(text, integer) is
  'Les quiz termines par les eleves ACTIFS de l''ecole, dans les quiz de ses '
  'professeurs ACTIFS, sur la periode : le total, et par ligne d''eleve.';

revoke all on function questions_a_revoir(uuid) from public;
revoke all on function questions_a_revoir(uuid) from anon;
revoke all on function questions_a_revoir(uuid) from authenticated;
grant execute on function questions_a_revoir(uuid) to service_role;
revoke all on function eleves_a_relancer(uuid) from public;
revoke all on function eleves_a_relancer(uuid) from anon;
revoke all on function eleves_a_relancer(uuid) from authenticated;
grant execute on function eleves_a_relancer(uuid) to service_role;
revoke all on function quiz_de_lecole(text, integer) from public;
revoke all on function quiz_de_lecole(text, integer) from anon;
revoke all on function quiz_de_lecole(text, integer) from authenticated;
grant execute on function quiz_de_lecole(text, integer) to service_role;

commit;
