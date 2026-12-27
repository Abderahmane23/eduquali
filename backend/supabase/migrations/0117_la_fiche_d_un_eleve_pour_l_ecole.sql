-- 0117 — La fiche d'un élève, pour son école (27/12).
--
-- « Les écoles doivent voir tout de suite l'état des classes et les heures
-- passées au total, et au clic, le détail de chaque élève : les cours qu'il
-- suit, les heures et les minutes qu'il y passe, et les autres informations. »
--
-- --- Ce que l'école lit -----------------------------------------------------------
--
-- La ligne de l'élève dans SES classes (nom, numéro, classe, statut), son
-- compte s'il l'a ouvert (prénom, nom, ville, dernière connexion), et ses
-- séances dans les cours de SES professeurs ACTIFS — même borne que 0080 et
-- 0116 : un cours pris chez un professeur extérieur ne remonte pas chez le
-- directeur. Les quiz terminés, dans les quiz de ces mêmes professeurs.
--
-- Un élève seulement invité n'a rien consenti : sa fiche dit qui il est dans
-- la classe, et rien de son compte.
--
-- Nulle si la ligne n'est pas à cette école : le Worker répond alors 404.
-- Fermée aux trois rôles : le Worker vérifie le propriétaire de l'école.

begin;

create or replace function fiche_eleve_de_lecole(
  p_institution text,
  p_eleve       text,
  p_jours       integer default 90
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with
  borne as (
    select greatest(1, least(coalesce(p_jours, 90), 90)) as jours
  ),
  ligne as (
    select cs.id, cs.student_name, cs.student_phone, cs.student_user_id, cs.status,
           cs.created_at, c.id as class_id, c.name as classe
      from institution_class_students cs
      join institution_classes c on c.id = cs.class_id
     where cs.id = p_eleve
       and c.institution_id = p_institution
  ),
  compte as (
    select pr.first_name, pr.last_name, pr.city, pr.last_login_at, pr.created_at
      from profiles pr
      join ligne l on l.student_user_id = pr.id
     where l.status = 'ACTIVE'
  ),
  profs as (
    select it.teacher_id
      from institution_teachers it
     where it.institution_id = p_institution
       and it.status = 'ACTIVE'
  ),
  places as (
    select e.id,
           s.id as session_id,
           s.starts_at,
           s.duration_minutes,
           lc.id as cours_id,
           lc.title,
           btrim(coalesce(pr.first_name, '') || ' ' || coalesce(pr.last_name, '')) as professeur,
           least(
             coalesce((select sum(coalesce(a.minutes, 0))
                         from session_attendance a
                        where a.enrolment_id = e.id), 0),
             s.duration_minutes
           )::integer as suivies
      from ligne l
      join students st          on st.user_id = l.student_user_id
      join session_enrolments e on e.student_id = st.id and e.status = 'CONFIRMED'
      join live_sessions s      on s.id = e.session_id and s.status <> 'CANCELLED'
      join live_courses lc      on lc.id = s.live_course_id
      join teachers te          on te.id = lc.teacher_id
      left join profiles pr     on pr.id = te.user_id,
      borne b
     where l.status = 'ACTIVE'
       and lc.teacher_id in (select teacher_id from profs)
       and s.starts_at >= now() - make_interval(days => b.jours)
       and s.starts_at + make_interval(mins => s.duration_minutes) <= now()
  ),
  quiz as (
    select distinct on (q.id) q.id, q.title, pl.created_at
      from ligne l
      join point_ledger pl on pl.owner_id = l.student_user_id
                          and pl.reference like 'quiz:%'
      join quizzes q on q.id = split_part(pl.reference, ':', 2),
      borne b
     where l.status = 'ACTIVE'
       and q.teacher_id in (select teacher_id from profs)
       and pl.created_at >= now() - make_interval(days => b.jours)
     order by q.id, pl.created_at desc
  )
  select case when not exists (select 1 from ligne) then null else jsonb_build_object(
    'jours', (select jours from borne),
    'eleve', (select jsonb_build_object(
                'id',       l.id,
                'nom',      l.student_name,
                'numero',   l.student_phone,
                'classeId', l.class_id,
                'classe',   l.classe,
                'statut',   l.status,
                'ajouteLe', l.created_at
              ) from ligne l),
    'compte', (select jsonb_build_object(
                 'prenom',           c.first_name,
                 'nom',              c.last_name,
                 'ville',            c.city,
                 'derniereConnexion', c.last_login_at,
                 'creeLe',           c.created_at
               ) from compte c),
    'total', jsonb_build_object(
      'places',   (select count(*) from places),
      'presences', (select count(*) from places where suivies > 0),
      'suivies',  coalesce((select sum(suivies) from places), 0),
      'dues',     coalesce((select sum(duration_minutes) from places), 0)
    ),
    'cours', coalesce((
      select jsonb_agg(r.x order by r.x->>'titre')
        from (
          select jsonb_build_object(
                   'id',         p.cours_id,
                   'titre',      min(p.title),
                   'professeur', min(p.professeur),
                   'places',     count(*),
                   'presences',  count(*) filter (where p.suivies > 0),
                   'suivies',    sum(p.suivies),
                   'dues',       sum(p.duration_minutes),
                   'derniere',   max(p.starts_at) filter (where p.suivies > 0)
                 ) as x
            from places p
           group by p.cours_id
        ) r
    ), '[]'::jsonb),
    'seances', coalesce((
      select jsonb_agg(r.x order by r.x->>'debut' desc)
        from (
          select jsonb_build_object(
                   'id',      p.session_id,
                   'titre',   p.title,
                   'debut',   p.starts_at,
                   'suivies', p.suivies,
                   'dues',    p.duration_minutes
                 ) as x
            from places p
           order by p.starts_at desc
           limit 12
        ) r
    ), '[]'::jsonb),
    'quiz', jsonb_build_object(
      'termines', (select count(*) from quiz),
      'derniers', coalesce((
        select jsonb_agg(r.x order by r.x->>'le' desc)
          from (
            select jsonb_build_object('titre', z.title, 'le', z.created_at) as x
              from quiz z
             order by z.created_at desc
             limit 5
          ) r
      ), '[]'::jsonb)
    )
  ) end;
$$;

comment on function fiche_eleve_de_lecole(text, text, integer) is
  'La fiche d''un eleve pour son ecole : sa ligne de classe, son compte s''il est '
  'ACTIF, ses cours suivis chez les professeurs ACTIFS de l''ecole (heures et '
  'minutes), ses dernieres seances et ses quiz termines. NULL si la ligne n''est '
  'pas a cette ecole.';

revoke all on function fiche_eleve_de_lecole(text, text, integer) from public;
revoke all on function fiche_eleve_de_lecole(text, text, integer) from anon;
revoke all on function fiche_eleve_de_lecole(text, text, integer) from authenticated;
grant execute on function fiche_eleve_de_lecole(text, text, integer) to service_role;

commit;
