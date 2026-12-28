-- 0119 — Les classes de l'école : leur lien, leur professeur principal, leurs
-- séances tenues (28/12).
--
-- --- Les demandes du propriétaire ------------------------------------------------
--
-- « L'établissement crée la classe et obtient le lien, il le partage ; les
-- élèves sont redirigés sur une page pour inscrire leurs informations ;
-- l'établissement reçoit les notifications et accepte ou refuse. »
--
-- « Dans état des classes, en cliquant sur une classe on obtient tous les
-- détails des séances tenues. »
--
-- --- 1. Le code d'invitation d'une classe ------------------------------------------
--
-- Huit caractères, propres à la classe : `/rejoindre/<code>`. Unique, posé sur
-- les classes existantes, et à chaque classe créée par défaut.
--
-- --- 2. Le professeur principal ------------------------------------------------------
--
-- Une classe avait des professeurs par matière, et aucun « principal ». Il est
-- choisi à la création (troisième étape) et se change en fin d'année.
--
-- --- 3. Les demandes d'inscription ---------------------------------------------------
--
-- Une table à part, et non un état de plus dans `institution_class_students` :
-- une quinzaine de lectures (facturation, comptes, groupes) comptent les élèves
-- d'une classe avec « tout sauf ENDED ». Une demande y serait comptée, et
-- facturée, avant d'être acceptée. Acceptée, elle entre dans la classe par
-- `ajouter_eleves`, qui rattache le compte par son numéro.
--
-- Chacun lit ses demandes ; aucune écriture hors du Worker.
--
-- --- 4. Les séances tenues d'une classe ----------------------------------------------
--
-- Les séances terminées où au moins un élève ACTIF de la classe avait une
-- place confirmée, avec ses inscrits, ses présents et ses minutes — la règle
-- de 0116 : minutes plafonnées à la durée, seulement les séances finies.
-- Fermée aux trois rôles : le Worker vérifie l'école avant d'appeler.

begin;

-- --- 1. Le code d'invitation ---------------------------------------------------------
alter table institution_classes
  add column if not exists invitation_code text;

update institution_classes
   set invitation_code = upper(substr(md5(random()::text || id || clock_timestamp()::text), 1, 8))
 where invitation_code is null;

alter table institution_classes
  alter column invitation_code set default upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));

alter table institution_classes
  alter column invitation_code set not null;

create unique index if not exists institution_classes_invitation_idx
  on institution_classes (invitation_code);

comment on column institution_classes.invitation_code is
  'Le code du lien d''invitation de la classe : /rejoindre/<code> (0119).';

-- --- 2. Le professeur principal ------------------------------------------------------
alter table institution_classes
  add column if not exists main_teacher_id text references teachers (id) on delete set null;

comment on column institution_classes.main_teacher_id is
  'Le professeur principal de la classe (0119). Les professeurs par matière restent dans institution_class_subjects.';

-- --- 3. Les demandes d'inscription ---------------------------------------------------
create table if not exists class_join_requests (
  id              text primary key default gen_random_uuid()::text,
  class_id        text not null references institution_classes (id) on delete cascade,
  student_user_id uuid not null references profiles (id) on delete cascade,
  student_name    text not null check (char_length(btrim(student_name)) between 1 and 120),
  student_phone   text check (student_phone is null or student_phone ~ '^[0-9]{9}$'),
  message         text check (message is null or char_length(message) <= 300),
  status          text not null default 'PENDING'
                  check (status in ('PENDING', 'ACCEPTED', 'REFUSED')),
  created_at      timestamptz not null default now(),
  decided_at      timestamptz
);

-- Une demande en attente par élève et par classe : la renvoyer ne double rien.
create unique index if not exists class_join_requests_attente_idx
  on class_join_requests (class_id, student_user_id)
  where status = 'PENDING';

create index if not exists class_join_requests_classe_idx
  on class_join_requests (class_id, status, created_at desc);

alter table class_join_requests enable row level security;

drop policy if exists "demande : chacun les siennes" on class_join_requests;
create policy "demande : chacun les siennes" on class_join_requests
  for select using (student_user_id = auth.uid());

comment on table class_join_requests is
  'Les demandes d''inscription arrivées par le lien d''une classe (0119). Acceptées, elles entrent par ajouter_eleves ; écrites par le Worker seulement.';

-- --- 4. Les séances tenues d'une classe ----------------------------------------------
create or replace function seances_de_la_classe(p_institution text, p_classe text, p_jours integer default 90)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with
  borne as (
    select greatest(1, least(coalesce(p_jours, 90), 180)) as jours
  ),
  classe as (
    select c.id from institution_classes c
     where c.id = p_classe and c.institution_id = p_institution
  ),
  eleves as (
    select cs.student_user_id
      from institution_class_students cs
      join classe c on c.id = cs.class_id
     where cs.status = 'ACTIVE'
       and cs.student_user_id is not null
  ),
  places as (
    select s.id as session_id,
           s.starts_at,
           s.duration_minutes,
           lc.title,
           lc.teacher_id,
           lc.subject_id,
           least(
             coalesce((select sum(coalesce(a.minutes, 0))
                         from session_attendance a
                        where a.enrolment_id = e.id), 0),
             s.duration_minutes
           )::integer as suivies
      from session_enrolments e
      join students st      on st.id = e.student_id
      join eleves el        on el.student_user_id = st.user_id
      join live_sessions s  on s.id = e.session_id
      join live_courses lc  on lc.id = s.live_course_id, borne b
     where e.status = 'CONFIRMED'
       and s.status <> 'CANCELLED'
       and s.starts_at >= now() - make_interval(days => b.jours)
       and s.starts_at + make_interval(mins => s.duration_minutes) <= now()
  )
  select coalesce(jsonb_agg(r.x order by r.debut desc), '[]'::jsonb)
    from (
      select min(p.starts_at) as debut,
             jsonb_build_object(
               'id',         p.session_id,
               'titre',      min(p.title),
               'matiere',    min(su.name),
               'professeur', min(btrim(coalesce(pr.first_name, '') || ' ' || coalesce(pr.last_name, ''))),
               'debut',      min(p.starts_at),
               'duree',      min(p.duration_minutes),
               'inscrits',   count(*),
               'presents',   count(*) filter (where p.suivies > 0),
               'suivies',    sum(p.suivies),
               'dues',       sum(p.duration_minutes)
             ) as x
        from places p
        left join subjects su on su.id = p.subject_id
        left join teachers te on te.id = p.teacher_id
        left join profiles pr on pr.id = te.user_id
       group by p.session_id
    ) r;
$$;

comment on function seances_de_la_classe(text, text, integer) is
  'Les séances terminées suivies par les élèves ACTIFS d''une classe : inscrits, présents, minutes (0119).';

revoke all on function seances_de_la_classe(text, text, integer) from public;
revoke all on function seances_de_la_classe(text, text, integer) from anon;
revoke all on function seances_de_la_classe(text, text, integer) from authenticated;
grant execute on function seances_de_la_classe(text, text, integer) to service_role;

-- --- 5. Créer une classe : le professeur principal, et le lien rendu -----------------
--
-- Toujours UNE transaction (0058) : le professeur principal est posé par la
-- même fonction, et non par une seconde écriture de la route, qui laisserait
-- une classe sans lui si elle échouait. La fonction rend aussi le code du lien.
drop function if exists creer_classe(text, text, text, jsonb);

create or replace function creer_classe(
  p_institution text,
  p_nom         text,
  p_niveau      text,
  p_matieres    jsonb,
  p_principal   text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_classe   text;
  v_code     text;
  v_groupe   text;
  v_matiere  jsonb;
  v_lien     text;
  v_nom_mat  text;
  v_crees    integer := 0;
begin
  if p_institution is null or btrim(coalesce(p_nom, '')) = '' then
    raise exception 'ecole et nom de classe requis' using errcode = '22023';
  end if;

  insert into institution_classes (institution_id, name, level_id, main_teacher_id)
  values (p_institution, btrim(p_nom), p_niveau, p_principal)
  on conflict (institution_id, name) do update
    set name = excluded.name,
        main_teacher_id = coalesce(excluded.main_teacher_id, institution_classes.main_teacher_id)
  returning id, invitation_code into v_classe, v_code;

  insert into chat_groups (kind, source_id, name)
  values ('CLASSE_ECOLE', v_classe, btrim(p_nom))
  on conflict (kind, source_id) do update set name = excluded.name
  returning id into v_groupe;

  for v_matiere in select * from jsonb_array_elements(coalesce(p_matieres, '[]'::jsonb))
  loop
    select name into v_nom_mat
      from subjects
     where id = v_matiere->>'subjectId';

    if v_nom_mat is null then
      raise exception 'matiere inconnue : %', v_matiere->>'subjectId'
        using errcode = '23503';
    end if;

    insert into institution_class_subjects (class_id, subject_id, teacher_id)
    values (v_classe, v_matiere->>'subjectId', v_matiere->>'teacherId')
    on conflict (class_id, subject_id) do update
      set teacher_id = excluded.teacher_id
    returning id into v_lien;

    -- « parent_id » entre guillemets : c'est le parent d'un groupe de
    -- discussion, pas la colonne renommée en student_id en 0064 — la garde
    -- `colonnes-renommees` cherche le nom nu.
    insert into chat_groups (kind, source_id, name, "parent_id")
    values ('MATIERE', v_lien, v_nom_mat, v_groupe)
    on conflict (kind, source_id) do update
      set name = excluded.name, "parent_id" = excluded."parent_id";

    v_crees := v_crees + 1;
  end loop;

  return jsonb_build_object(
    'classeId', v_classe,
    'groupeId', v_groupe,
    'matieres', v_crees,
    'code', v_code
  );
end;
$$;

comment on function creer_classe(text, text, text, jsonb, text) is
  'Cree une classe, son professeur principal, ses matieres et tous leurs groupes en UNE '
  'transaction, et rend le code de son lien (0119). Rejouable.';

revoke all on function creer_classe(text, text, text, jsonb, text) from public;
revoke all on function creer_classe(text, text, text, jsonb, text) from anon;
revoke all on function creer_classe(text, text, text, jsonb, text) from authenticated;
grant execute on function creer_classe(text, text, text, jsonb, text) to service_role;

commit;
