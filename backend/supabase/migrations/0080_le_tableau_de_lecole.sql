-- 0080 — Le tableau de bord d'une ecole, et la presence de ses eleves.
--
-- --- Ce qui manquait --------------------------------------------------------
--
-- Une ecole saisit ses professeurs, ses classes et ses eleves, puis ne voit
-- plus rien. La presence est comptee a la minute depuis 0018, et deux
-- personnes la lisent : le professeur, pour sa seance, et la famille, pour son
-- enfant. Celui qui paie l'abonnement — le directeur — n'avait aucun ecran.
-- Il ne pouvait pas repondre a la premiere question qu'on lui pose : « mes
-- classes tournent-elles ? ».
--
-- --- Ce qu'une ecole a le droit de lire -------------------------------------
--
-- La presence de SES eleves, dans les seances de SES professeurs. Deux bornes,
-- et les deux comptent :
--
--   * ses eleves : les lignes `ACTIVE` de ses classes — ceux qui ont accepte
--     d'en faire partie (0073). Un eleve seulement invite n'a rien consenti,
--     et il n'a de toute facon aucune presence a montrer ;
--   * ses professeurs : les liens `ACTIVE` de `institution_teachers`. Un eleve
--     qui prend par ailleurs un cours chez un professeur exterieur ne doit pas
--     voir ce cours remonter chez son directeur. Ce n'est pas le service de
--     l'ecole, et ce n'est pas son affaire.
--
-- --- Pourquoi des fonctions, et pas des lectures depuis le serveur ----------
--
-- Le calcul croise six tables. Le faire depuis le Worker, ce serait six
-- allers-retours et des listes d'identifiants passees dans l'adresse de la
-- requete : a deux cents eleves, l'adresse depasse ce que PostgREST accepte,
-- et le tableau de bord d'une grande ecole serait le seul a tomber en panne.
--
-- `security definer`, et fermees aux trois roles : seul le serveur les
-- appelle, apres avoir verifie que l'appelant est le proprietaire de l'ecole.
-- Elles prennent l'identifiant de l'ecole en parametre et ne lisent aucun
-- jeton — ouvertes a la cle publique, elles donneraient la presence des eleves
-- de n'importe quelle ecole a qui connait son identifiant.
--
-- La fenetre est bornee a quatre-vingt-dix jours : au-dela, la reponse grossit
-- avec l'histoire de l'ecole et plus avec ce qu'elle regarde.

create or replace function tableau_de_lecole(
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
  classes as (
    select c.id, c.name
      from institution_classes c
     where c.institution_id = p_institution
  ),
  eleves as (
    select cs.id, cs.class_id, cs.student_user_id, cs.status
      from institution_class_students cs
      join classes c on c.id = cs.class_id
     where cs.status <> 'ENDED'
  ),
  profs as (
    select it.teacher_id
      from institution_teachers it
     where it.institution_id = p_institution
       and it.status = 'ACTIVE'
  ),
  seances as (
    select s.id, s.starts_at, s.duration_minutes, lc.title, lc.teacher_id
      from live_sessions s
      join live_courses lc on lc.id = s.live_course_id
     where lc.teacher_id in (select teacher_id from profs)
       and s.status <> 'CANCELLED'
  ),
  -- Une seance « tenue » est une seance dont l'heure de fin est passee : avant,
  -- les minutes ne sont pas encore toutes comptees.
  tenues as (
    select se.*
      from seances se, borne b
     where se.starts_at >= now() - make_interval(days => b.jours)
       and se.starts_at + make_interval(mins => se.duration_minutes) <= now()
  ),
  places as (
    select e.id as enrolment_id,
           el.class_id,
           t.starts_at,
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
                      and el.status = 'ACTIVE'
      join tenues   t  on t.id = e.session_id
     where e.status = 'CONFIRMED'
  ),
  -- Un eleve inscrit dans deux classes de la meme ecole ne compte qu'une fois
  -- dans les totaux ; il compte dans chacune de ses classes.
  uniques as (
    select distinct on (enrolment_id)
           enrolment_id, starts_at, duration_minutes, suivies
      from places
     order by enrolment_id
  )
  select jsonb_build_object(
    'jours', (select jours from borne),

    'ecole', jsonb_build_object(
      'classes',        (select count(*) from classes),
      'professeurs',    (select count(*) from profs),
      'elevesSaisis',   (select count(*) from eleves),
      'elevesInscrits', (select count(*) from eleves where status = 'ACTIVE'),
      'elevesInvites',  (select count(*) from eleves where status = 'INVITED')
    ),

    'seances', jsonb_build_object(
      'tenues', (select count(*) from tenues),
      'aVenir', (select count(*) from seances where starts_at > now()),
      'prochaines', coalesce((
        select jsonb_agg(p order by p.debut)
          from (
            select se.id,
                   se.title           as titre,
                   se.starts_at       as debut,
                   se.duration_minutes as minutes,
                   btrim(coalesce(pr.first_name, '') || ' '
                         || coalesce(pr.last_name, '')) as professeur
              from seances se
              join teachers t   on t.id = se.teacher_id
              left join profiles pr on pr.id = t.user_id
             where se.starts_at > now()
             order by se.starts_at
             limit 3
          ) p
      ), '[]'::jsonb)
    ),

    'presence', jsonb_build_object(
      'places',         (select count(*) from uniques),
      'presences',      (select count(*) from uniques where suivies > 0),
      'minutesDues',    (select coalesce(sum(duration_minutes), 0) from uniques),
      'minutesSuivies', (select coalesce(sum(suivies), 0) from uniques)
    ),

    'parClasse', coalesce((
      select jsonb_agg(x order by x.nom)
        from (
          select c.id,
                 c.name as nom,
                 (select count(*) from eleves e where e.class_id = c.id) as eleves,
                 (select count(*) from eleves e
                   where e.class_id = c.id and e.status = 'ACTIVE') as inscrits,
                 (select count(*) from places p where p.class_id = c.id) as places,
                 (select count(*) from places p
                   where p.class_id = c.id and p.suivies > 0) as presences
            from classes c
        ) x
    ), '[]'::jsonb),

    -- Par semaine, du lundi : c'est ainsi qu'une ecole compte.
    'parSemaine', coalesce((
      select jsonb_agg(w order by w.semaine)
        from (
          select date_trunc('week', u.starts_at)::date as semaine,
                 count(*)                               as places,
                 count(*) filter (where u.suivies > 0)  as presences
            from uniques u
           group by 1
        ) w
    ), '[]'::jsonb),

    'recrutement', jsonb_build_object(
      'offresEnLigne', (
        select count(*) from jobs j
         where j.institution_id = p_institution and j.status = 'PUBLISHED'
      ),
      'candidaturesATraiter', (
        select count(*)
          from applications a
          join jobs j on j.id = a.job_id
         where j.institution_id = p_institution
           and a.status in ('SENT', 'VIEWED')
      )
    ),

    'visibilite', jsonb_build_object(
      'vuesDeLaFiche', coalesce((
        select i.profile_view_count from institutions i where i.id = p_institution
      ), 0),
      'misesEnAvant', (
        select count(*) from promotions p
         where p.institution_id = p_institution and p.status = 'ACTIVE'
      ),
      'famillesAtteintes', coalesce((
        select sum(p.views) from promotions p
         where p.institution_id = p_institution
      ), 0)
    )
  );
$$;

revoke all on function tableau_de_lecole(text, integer) from public;
revoke all on function tableau_de_lecole(text, integer) from anon;
revoke all on function tableau_de_lecole(text, integer) from authenticated;
grant execute on function tableau_de_lecole(text, integer) to service_role;

comment on function tableau_de_lecole(text, integer) is
  'Le tableau de bord d''une ecole : ses classes, ses seances tenues et la '
  'presence de ses eleves ACTIFS dans les seances de ses professeurs ACTIFS. '
  'Fermee aux trois roles : le serveur verifie le proprietaire avant d''appeler.';


-- --- La presence, eleve par eleve et seance par seance ----------------------
--
-- Le tableau donne les totaux ; cet ecran donne les noms. Un total ne permet
-- pas d'appeler une famille : « quatre absents en Terminale » ne dit pas
-- lesquels.
--
-- Le nom rendu est celui que L'ECOLE a saisi (`student_name`) et non celui du
-- profil : c'est sous ce nom que le directeur connait l'eleve, et c'est une
-- donnee qu'il a deja. Aucun numero, aucun identifiant de compte ne sort.
--
-- Cinquante seances au plus, les plus recentes : au-dela, on ne lit plus une
-- liste, on la fait defiler.

create or replace function presence_de_lecole(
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
  classes as (
    select c.id, c.name
      from institution_classes c
     where c.institution_id = p_institution
  ),
  eleves as (
    select cs.id, cs.class_id, cs.student_name, cs.student_user_id, cs.status
      from institution_class_students cs
      join classes c on c.id = cs.class_id
     where cs.status <> 'ENDED'
  ),
  profs as (
    select it.teacher_id
      from institution_teachers it
     where it.institution_id = p_institution
       and it.status = 'ACTIVE'
  ),
  tenues as (
    select s.id, s.starts_at, s.duration_minutes, lc.title, lc.teacher_id
      from live_sessions s
      join live_courses lc on lc.id = s.live_course_id, borne b
     where lc.teacher_id in (select teacher_id from profs)
       and s.status <> 'CANCELLED'
       and s.starts_at >= now() - make_interval(days => b.jours)
       and s.starts_at + make_interval(mins => s.duration_minutes) <= now()
  ),
  places as (
    select e.id as enrolment_id,
           e.session_id,
           el.id as eleve_id,
           t.starts_at,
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
                      and el.status = 'ACTIVE'
      join tenues   t  on t.id = e.session_id
     where e.status = 'CONFIRMED'
  )
  select jsonb_build_object(
    'jours', (select jours from borne),

    'classes', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'nom', c.name) order by c.name)
        from classes c
    ), '[]'::jsonb),

    'eleves', coalesce((
      select jsonb_agg(x order by x.classe, x.nom)
        from (
          select el.id,
                 el.class_id     as "classeId",
                 c.name          as classe,
                 el.student_name as nom,
                 el.status       as statut,
                 (select count(*) from places p where p.eleve_id = el.id) as places,
                 (select count(*) from places p
                   where p.eleve_id = el.id and p.suivies > 0) as presences,
                 (select coalesce(sum(p.duration_minutes), 0) from places p
                   where p.eleve_id = el.id) as "minutesDues",
                 (select coalesce(sum(p.suivies), 0) from places p
                   where p.eleve_id = el.id) as "minutesSuivies",
                 (select max(p.starts_at) from places p
                   where p.eleve_id = el.id and p.suivies > 0) as "dernierePresence"
            from eleves el
            join classes c on c.id = el.class_id
        ) x
    ), '[]'::jsonb),

    'seances', coalesce((
      select jsonb_agg(y order by y.debut desc)
        from (
          select t.id,
                 t.title            as titre,
                 t.starts_at        as debut,
                 t.duration_minutes as minutes,
                 btrim(coalesce(pr.first_name, '') || ' '
                       || coalesce(pr.last_name, '')) as professeur,
                 (select count(distinct p.enrolment_id) from places p
                   where p.session_id = t.id) as inscrits,
                 (select count(distinct p.enrolment_id) from places p
                   where p.session_id = t.id and p.suivies > 0) as presents
            from tenues t
            join teachers te     on te.id = t.teacher_id
            left join profiles pr on pr.id = te.user_id
           order by t.starts_at desc
           limit 50
        ) y
    ), '[]'::jsonb)
  );
$$;

revoke all on function presence_de_lecole(text, integer) from public;
revoke all on function presence_de_lecole(text, integer) from anon;
revoke all on function presence_de_lecole(text, integer) from authenticated;
grant execute on function presence_de_lecole(text, integer) to service_role;

comment on function presence_de_lecole(text, integer) is
  'La presence des eleves ACTIFS d''une ecole, eleve par eleve et seance par '
  'seance, dans les seances de ses professeurs ACTIFS. Aucun numero ni '
  'identifiant de compte. Fermee aux trois roles.';
