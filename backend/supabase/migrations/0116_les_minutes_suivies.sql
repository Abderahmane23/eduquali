-- 0116 — Les minutes suivies, chez le professeur et à l'école (27/12).
--
-- --- La demande ----------------------------------------------------------------
--
-- « Le suivi des minutes de cours et l'affichage de la valeur sont
-- obligatoires : chez le professeur (avec le cours concerné) et dans le
-- tableau de bord de l'école. »
--
-- La présence est comptée à la minute depuis 0017 (`session_attendance`), et
-- l'école n'en voyait qu'un total, dans son bandeau ; le professeur, rien après
-- la séance. Deux fonctions rendent les mêmes minutes, découpées comme chacun
-- les lit.
--
-- --- La règle, la même partout (0080) ----------------------------------------------
--
--   * une séance compte quand son heure de fin est passée : avant, les minutes
--     ne sont pas encore toutes comptées ;
--   * une place confirmée doit la durée de la séance ; elle a suivi la somme de
--     ses minutes de présence, plafonnée à cette durée (une reconnexion ne fait
--     pas suivre 95 minutes d'une séance de 90) ;
--   * chez l'école : ses élèves ACTIFS, dans les séances de ses professeurs
--     ACTIFS, et une place ne compte qu'une fois même si l'élève est dans deux
--     classes.
--
-- Fermées aux trois rôles : le Worker vérifie qui appelle avant de les appeler.

begin;

-- --- 1. Les minutes d'un professeur ---------------------------------------------------
create or replace function minutes_du_professeur(p_user uuid, p_jours integer default 30)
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
  prof as (
    select t.id from teachers t where t.user_id = p_user
  ),
  tenues as (
    select s.id, s.live_course_id, s.starts_at, s.duration_minutes, lc.title
      from live_sessions s
      join live_courses lc on lc.id = s.live_course_id, borne b
     where lc.teacher_id in (select id from prof)
       and s.status <> 'CANCELLED'
       and s.starts_at >= now() - make_interval(days => b.jours)
       and s.starts_at + make_interval(mins => s.duration_minutes) <= now()
  ),
  places as (
    select e.id,
           t.id as session_id,
           t.live_course_id,
           t.duration_minutes,
           least(
             coalesce((select sum(coalesce(a.minutes, 0))
                         from session_attendance a
                        where a.enrolment_id = e.id), 0),
             t.duration_minutes
           )::integer as suivies
      from session_enrolments e
      join tenues t on t.id = e.session_id
     where e.status = 'CONFIRMED'
  )
  select jsonb_build_object(
    'jours', (select jours from borne),
    'total', jsonb_build_object(
      'seances', (select count(*) from tenues),
      'suivies', coalesce((select sum(suivies) from places), 0),
      'dues',    coalesce((select sum(duration_minutes) from places), 0)
    ),
    'parCours', coalesce((
      select jsonb_agg(r.x order by r.x->>'titre')
        from (
          select jsonb_build_object(
                   'coursId', t.live_course_id,
                   'titre',   min(t.title),
                   'seances', count(*),
                   'suivies', coalesce((select sum(p.suivies) from places p
                                         where p.live_course_id = t.live_course_id), 0),
                   'dues',    coalesce((select sum(p.duration_minutes) from places p
                                         where p.live_course_id = t.live_course_id), 0)
                 ) as x
            from tenues t
           group by t.live_course_id
        ) r
    ), '[]'::jsonb),
    'parSeance', coalesce((
      select jsonb_object_agg(t.id, jsonb_build_object(
               'suivies',  coalesce((select sum(p.suivies) from places p where p.session_id = t.id), 0),
               'dues',     coalesce((select sum(p.duration_minutes) from places p where p.session_id = t.id), 0),
               'presents', (select count(*) from places p where p.session_id = t.id and p.suivies > 0),
               'inscrits', (select count(*) from places p where p.session_id = t.id)
             ))
        from tenues t
    ), '{}'::jsonb)
  );
$$;

comment on function minutes_du_professeur(uuid, integer) is
  'Les minutes suivies par les eleves de ce professeur sur la periode : le total, '
  'par cours et par seance tenue. Plafonnees a la duree de chaque seance.';

-- --- 2. Les minutes d'une école --------------------------------------------------------
create or replace function minutes_de_lecole(p_institution text, p_jours integer default 30)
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
  classes as (
    select c.id from institution_classes c where c.institution_id = p_institution
  ),
  eleves as (
    select cs.class_id, cs.student_user_id
      from institution_class_students cs
      join classes c on c.id = cs.class_id
     where cs.status = 'ACTIVE'
  ),
  profs as (
    select it.teacher_id
      from institution_teachers it
     where it.institution_id = p_institution
       and it.status = 'ACTIVE'
  ),
  tenues as (
    select s.id, s.live_course_id, s.duration_minutes, lc.title, lc.teacher_id
      from live_sessions s
      join live_courses lc on lc.id = s.live_course_id, borne b
     where lc.teacher_id in (select teacher_id from profs)
       and s.status <> 'CANCELLED'
       and s.starts_at >= now() - make_interval(days => b.jours)
       and s.starts_at + make_interval(mins => s.duration_minutes) <= now()
  ),
  places as (
    select e.id as enrolment_id,
           el.class_id,
           t.id as session_id,
           t.live_course_id,
           t.duration_minutes,
           least(
             coalesce((select sum(coalesce(a.minutes, 0))
                         from session_attendance a
                        where a.enrolment_id = e.id), 0),
             t.duration_minutes
           )::integer as suivies
      from session_enrolments e
      join students st on st.id = e.student_id
      join eleves   el on el.student_user_id = st.user_id
      join tenues   t  on t.id = e.session_id
     where e.status = 'CONFIRMED'
  ),
  -- Une place ne compte qu'une fois dans les totaux, même si l'élève est
  -- dans deux classes de l'école ; elle compte dans chacune de ses classes.
  uniques as (
    select distinct on (enrolment_id) enrolment_id, session_id, live_course_id, duration_minutes, suivies
      from places
     order by enrolment_id
  )
  select jsonb_build_object(
    'jours', (select jours from borne),
    'total', jsonb_build_object(
      'suivies', coalesce((select sum(suivies) from uniques), 0),
      'dues',    coalesce((select sum(duration_minutes) from uniques), 0)
    ),
    'parClasse', coalesce((
      select jsonb_object_agg(p.class_id, jsonb_build_object('suivies', p.suivies, 'dues', p.dues))
        from (
          select class_id, sum(suivies) as suivies, sum(duration_minutes) as dues
            from places
           group by class_id
        ) p
    ), '{}'::jsonb),
    'parSeance', coalesce((
      select jsonb_object_agg(u.session_id, jsonb_build_object('suivies', u.suivies, 'dues', u.dues))
        from (
          select session_id, sum(suivies) as suivies, sum(duration_minutes) as dues
            from uniques
           group by session_id
        ) u
    ), '{}'::jsonb),
    'parCours', coalesce((
      select jsonb_agg(r.x order by r.x->>'titre')
        from (
          select jsonb_build_object(
                   'coursId',    t.live_course_id,
                   'titre',      min(t.title),
                   'professeur', min(btrim(coalesce(pr.first_name, '') || ' ' || coalesce(pr.last_name, ''))),
                   'seances',    count(*),
                   'suivies',    coalesce((select sum(u.suivies) from uniques u
                                            where u.live_course_id = t.live_course_id), 0),
                   'dues',       coalesce((select sum(u.duration_minutes) from uniques u
                                            where u.live_course_id = t.live_course_id), 0)
                 ) as x
            from tenues t
            join teachers te on te.id = t.teacher_id
            left join profiles pr on pr.id = te.user_id
           group by t.live_course_id
        ) r
    ), '[]'::jsonb)
  );
$$;

comment on function minutes_de_lecole(text, integer) is
  'Les minutes suivies par les eleves ACTIFS de l''ecole, dans les seances de ses '
  'professeurs ACTIFS : le total, par classe, par seance et par cours.';

revoke all on function minutes_du_professeur(uuid, integer) from public;
revoke all on function minutes_du_professeur(uuid, integer) from anon;
revoke all on function minutes_du_professeur(uuid, integer) from authenticated;
grant execute on function minutes_du_professeur(uuid, integer) to service_role;
revoke all on function minutes_de_lecole(text, integer) from public;
revoke all on function minutes_de_lecole(text, integer) from anon;
revoke all on function minutes_de_lecole(text, integer) from authenticated;
grant execute on function minutes_de_lecole(text, integer) to service_role;

commit;
