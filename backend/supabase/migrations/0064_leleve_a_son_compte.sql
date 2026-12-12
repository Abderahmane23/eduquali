-- =========================================================================
-- 0064 — L'eleve a son compte, et le parent disparait
-- =========================================================================
--
-- Demande du 30/10 : « remplace le nom parent par eleve, aucun parent
-- n'utilisera l'application, c'est pour les eleves seulement ; enleve le
-- comportement d'ajouter ses enfants, c'est directement l'eleve qui a un
-- compte. »
--
-- --- Ce que cela change dans le modele -----------------------------------
--
-- La table `parents` n'a jamais ete « les parents » : c'est le **compte
-- cote apprenant**. La preuve est dans les donnees — au moment de cette
-- migration, ses dix lignes se repartissent en cinq comptes PARENT et cinq
-- comptes STUDENT. Les deux roles s'en servaient deja.
--
-- Elle devient donc `students`, ce qu'elle etait en pratique. Et `children`
-- disparait : l'eleve n'est plus designe par quelqu'un d'autre, il est le
-- titulaire du compte.
--
-- Ce que `children` portait et qui appartient maintenant a l'eleve :
-- `level_id`, `school_name`, `status`, `institution_id`, `filiere_id`,
-- `subject_ids`. Son `first_name` et son `last_name`, eux, ne montent pas :
-- le nom du titulaire est deja dans `profiles`.
--
-- --- Ce que cette migration ne touche pas, et pourquoi --------------------
--
-- **`course_comments.parent_id` et `chat_groups.parent_id` restent.** Ce ne
-- sont pas des parents d'eleve : ce sont des liens d'arbre — le commentaire
-- auquel on repond, le groupe dont une matiere depend. Les renommer
-- casserait les fils de discussion et l'arborescence des classes. C'est le
-- piege de cette migration : `parent_id` nomme deux choses sans rapport.
--
-- **Les politiques RLS ne sont pas reecrites.** Postgres garde les
-- politiques sous forme d'arbre analyse, reference par identifiant de
-- colonne et non par nom : un `rename` les suit donc automatiquement, sans
-- fenetre ou la table serait ouverte.
--
-- Ce qui ne suit pas, c'est le **corps** de `my_parent_id()` : une fonction
-- `language sql` garde son texte, et son `select ... from parents` ne
-- trouverait plus rien. D'ou `my_student_id()`, et `my_parent_id()` reduite
-- a un alias.
--
-- ⚠ **DECISION OUVERTE.** L'alias reste parce qu'une quarantaine de
-- politiques l'appellent, et qu'on ne peut pas lire leur definition vivante
-- depuis ce poste : il n'y a pas d'acces SQL direct, seulement PostgREST.
-- Reecrire de memoire quarante predicats dont RLS est **l'unique barriere**
-- est le genre de travail ou une erreur ne se voit pas — elle ouvre une
-- table. L'alias ne coute rien a l'execution et ne change aucun droit. Le
-- renommage des appels se fera quand on pourra enumerer `pg_policies`.
--
-- --- Les deux vues qui lisaient `children` --------------------------------
--
-- `attendance_detail` et `ecoles_connues` la joignent. Sans les refaire,
-- `drop table children` echoue sur la dependance — et c'est tant mieux :
-- Postgres refuse de laisser une vue pendante.
--
-- `attendance_detail` meritait une relecture. Son `child_name` etait **nul
-- pour le professeur**, et c'etait voulu : la vue est en `security_invoker`,
-- la jointure passait par la politique « enfants : geres par le parent », et
-- celle-ci n'ouvrait rien a l'enseignant. La note d'origine le dit : « ce
-- n'est pas un defaut a corriger en elargissant cette politique, c'est la
-- limite qui fait que la fiche d'un enfant reste chez ses parents. »
--
-- La vue refaite garde **exactement ce mecanisme** : elle joint `profiles`
-- en `security_invoker`, donc c'est la politique de `profiles` qui decide,
-- comme c'etait celle de `children` avant. Rien n'est elargi ici. Si la
-- politique de `profiles` se trouve plus ouverte que ne l'etait celle de
-- `children`, l'enseignant verrait un nom qu'il ne voyait pas — c'est a
-- verifier sur la base, et c'est note comme tel plutot que suppose.
--
-- --- Les donnees au moment de l'ecriture ---------------------------------
--
--   parents 10 · children 4 · course_purchases 3 · session_enrolments 1
--   conversations, enrolment_requests, tutoring_requests, work_contracts : 0
--   profils : TEACHER 45 · PARENT 5 · STUDENT 5
--
-- Les quatre enfants appartiennent a quatre parents differents : la fusion
-- est donc exacte, un enfant par compte. Le `distinct on` qui suit n'est pas
-- une precaution de style — il rend la migration deterministe si elle est
-- rejouee sur une base ou quelqu'un aurait declare deux enfants.

begin;

-- --- 1. La table prend le nom de ce qu'elle contient ----------------------

alter table parents rename to students;

-- --- 2. Ce que l'enfant portait monte sur l'eleve -------------------------

alter table students
  add column if not exists level_id       text references levels (id),
  add column if not exists school_name    text,
  add column if not exists status         text not null default 'SEEKING'
    check (status in ('ENROLLED', 'SEEKING')),
  add column if not exists institution_id text
    references institutions (id) on delete set null,
  add column if not exists filiere_id     text
    references filieres (id) on delete set null,
  add column if not exists subject_ids    text not null default '';

update students s
set level_id       = coalesce(s.level_id, c.level_id),
    school_name    = coalesce(s.school_name, c.school_name),
    status         = coalesce(c.status, s.status),
    institution_id = coalesce(s.institution_id, c.institution_id),
    filiere_id     = coalesce(s.filiere_id, c.filiere_id),
    subject_ids    = case
                       when coalesce(c.subject_ids, '') <> '' then c.subject_ids
                       else s.subject_ids
                     end
from (
  select distinct on (parent_id)
         parent_id, level_id, school_name, status,
         institution_id, filiere_id, subject_ids
  from children
  order by parent_id, created_at
) c
where c.parent_id = s.id;

create index if not exists students_level_idx on students (level_id);

-- --- 3. Les colonnes disent l'eleve ---------------------------------------
--
-- Six tables, et six seulement. `course_comments` et `chat_groups` gardent
-- leur `parent_id` : voir l'en-tete.

alter table tutoring_requests  rename column parent_id to student_id;
alter table enrolment_requests rename column parent_id to student_id;
alter table work_contracts     rename column parent_id to student_id;
alter table course_purchases   rename column parent_id to student_id;
alter table conversations      rename column parent_id to student_id;
alter table session_enrolments rename column parent_id to student_id;

-- --- 4. La fonction, et son alias de compatibilite ------------------------

create or replace function my_student_id() returns text as $$
  select id from students where user_id = auth.uid();
$$ language sql stable security definer set search_path = public;

-- Appelee par une quarantaine de politiques. Elle ne lit rien de plus
-- qu'avant et ne prend aucun argument : elle derive de `auth.uid()` seule,
-- donc on ne peut pas lui demander les donnees de quelqu'un d'autre. C'est
-- la meme exemption que les quatre fonctions ouvertes de 0037 et 0044, que
-- `fonctions-fermees.test.ts` porte avec sa raison.
create or replace function my_parent_id() returns text as $$
  select my_student_id();
$$ language sql stable security definer set search_path = public;

comment on function my_parent_id() is
  'Alias de my_student_id(), garde le temps que les politiques soient '
  'renommees (0064). Ne pas appeler dans du code neuf.';

-- --- 5. La politique qui verifiait l'enfant ------------------------------
--
-- La seule qui lise `children` depuis une autre table. Sans elle, le `drop
-- table` echouerait sur la dependance — et surtout, la verification qu'elle
-- portait n'a plus d'objet : l'eleve s'inscrit pour lui-meme.

drop policy if exists "inscriptions : depot par le parent" on enrolment_requests;

create policy "inscriptions : depot par l'eleve" on enrolment_requests
  for insert with check (student_id = my_student_id());

-- --- 6. Les deux vues qui joignaient `children` ---------------------------

drop view if exists attendance_detail;

create or replace view attendance_detail
  with (security_invoker = true) as
select a.id,
       a.session_id,
       a.enrolment_id,
       a.user_id,
       a.joined_at,
       a.left_at,
       a.minutes,
       case
         when a.left_at is null
           then greatest(0, floor(extract(epoch from (now() - a.joined_at)) / 60))::integer
         else a.minutes
       end as minutes_so_far,
       e.student_id,
       -- Le nom du titulaire du compte, et plus celui d'un enfant declare.
       -- `security_invoker` : c'est la politique de `profiles` qui decide
       -- qui le lit, comme c'etait celle de `children` avant.
       pr.first_name as student_name,
       s.starts_at,
       s.duration_minutes,
       s.status as session_status,
       lc.id    as live_course_id,
       lc.title as course_title,
       lc.teacher_id,
       sub.id   as subject_id,
       sub.name as subject_name
  from session_attendance a
  join live_sessions s  on s.id  = a.session_id
  join live_courses  lc on lc.id = s.live_course_id
  left join session_enrolments e   on e.id  = a.enrolment_id
  left join students           st  on st.id = e.student_id
  left join profiles           pr  on pr.id = st.user_id
  left join subjects           sub on sub.id = lc.subject_id;

comment on view attendance_detail is
  'Presence lisible : eleve, matiere, minutes en cours. security_invoker, '
  'donc la politique de session_attendance s''applique.';

drop view if exists ecoles_connues;

create or replace view ecoles_connues as
  select distinct nom
    from (
      select name             as nom from institutions
      union all
      select school_name      as nom from students
      union all
      select institution_name as nom from teacher_experiences
    ) as tout
   where nom is not null and btrim(nom) <> '';

-- --- 7. `children` disparait ----------------------------------------------
--
-- Ses colonnes dans les autres tables d'abord : une demande de cours a
-- domicile, une inscription et un contrat designaient l'enfant concerne.
-- Ils designent maintenant le titulaire du compte, qui est `student_id`.
--
-- --- La dependance que l'etape 5 n'avait pas vue (08/11) -------------------
--
-- L'etape 5 disait « la seule qui lise `children` depuis une autre table ».
-- C'etait vrai dans ce sens-la, et c'est le sens qu'on avait regarde : une
-- politique posee ailleurs qui va lire `children`.
--
-- Il en existait une dans l'autre sens — posee **sur** `children`, et qui lit
-- `enrolment_requests.child_id` :
--
--     ERROR: 2BP01: cannot drop column child_id of table enrolment_requests
--       because other objects depend on it
--     DETAIL: policy "enfants : visibles de l'etablissement sollicite" on
--       table children depends on column child_id of table enrolment_requests
--
-- Postgres supprime tout seul un index ou une contrainte qui portent sur une
-- colonne qu'on lache. Une politique et une vue, non : elles bloquent. Les
-- deux vues sont traitees a l'etape 6 ; cette politique-ci manquait.
--
-- Elle n'est pas recreee : `children` part dix lignes plus bas, et une
-- politique sans sa table n'a rien a garder.

drop policy if exists "enfants : visibles de l'etablissement sollicite"
  on children;

alter table tutoring_requests  drop column if exists child_id;
alter table enrolment_requests drop column if exists child_id;
alter table work_contracts     drop column if exists child_id;
alter table session_enrolments drop column if exists child_id;

drop table if exists children;

-- --- 8. Le role PARENT disparait ------------------------------------------
--
-- Les cinq comptes PARENT deviennent des comptes STUDENT. Ils gardent leur
-- fiche `students`, leurs achats et leurs inscriptions : seul le libelle du
-- role change, et la contrainte interdit desormais d'en creer d'autres.

-- --- Le garde-fou qu'il faut traverser, et par la porte prevue (08/11) ----
--
-- `profiles_guard()` refuse tout changement de role :
--
--     ERROR: P0001: Le role d'un compte ne se change pas depuis le client.
--     CONTEXT: PL/pgSQL function profiles_guard() line 4 at RAISE
--
-- C'est exactement son travail, et il n'y a rien a corriger en lui. Son
-- declencheur porte deja l'exemption :
--
--     when (current_setting('request.jwt.claim.role', true)
--             is distinct from 'service_role')
--
-- Depuis l'editeur SQL on est `postgres`, et ce reglage n'est pas pose : la
-- lecture rend NULL, `NULL is distinct from 'service_role'` vaut vrai, et le
-- garde se declenche. Une migration **est** le back-office que la clause
-- voulait laisser passer ; il suffit de le dire.
--
-- `set local` et non `set` : le reglage meurt avec la transaction. Et plutot
-- que `alter table ... disable trigger`, qui laisserait le garde eteint si la
-- migration echouait entre l'extinction et le rallumage — c'est-a-dire une
-- table ou n'importe qui peut se nommer ADMIN, sans que rien ne le signale.

-- --- Et le numero malforme qui bloque la ligne (08/11) --------------------
--
-- Second refus, sur la meme mise a jour :
--
--     ERROR: 23514: new row for relation "profiles" violates check
--       constraint "profiles_phone_national"
--     DETAIL: Failing row contains (da89193c-…, STUDENT, 646464994994, …)
--
-- Douze chiffres au lieu de neuf. Ce n'est pas cette migration qui l'a ecrit :
-- la contrainte est posee `not valid` precisement parce que des comptes
-- existants ne la respectent pas, et son propre commentaire l'annonce —
-- « acceptable pour des comptes d'essai, et cela ne l'est pas pour un vrai
-- compte », avec la ligne pour valider « une fois les onze corriges ».
--
-- `not valid` ne dispense que de la verification **initiale**. Toute mise a
-- jour de la ligne la revalide, et ce pour **toutes** ses colonnes : changer
-- le role rejoue la regle du telephone.
--
-- --- Pourquoi on ne corrige pas le numero ici ---------------------------
--
-- `646464994994` ne se repare pas par deduction. On lit bien un numero
-- guineen plausible dans ses neuf premiers chiffres, mais « plausible » ne
-- suffit pas : le numero **est** l'identite de connexion — l'adresse
-- d'authentification s'en deduit — et la colonne porte une contrainte
-- d'unicite. Deviner, c'est risquer de donner a Oumar Sylla le numero de
-- quelqu'un d'autre, ou de lui retirer l'acces a son compte. Une migration
-- n'a pas le droit de trancher cela ; un humain qui peut appeler, oui.
--
-- On retire donc la contrainte le temps de la mise a jour et on la remet
-- **telle qu'elle etait**, `not valid` comprise. La posture ne change pas
-- d'un cran : les lignes neuves et modifiees restent verifiees, les onze
-- anciennes restent tolerees, et la liste reste a corriger.

alter table profiles drop constraint if exists profiles_phone_national;

set local request.jwt.claim.role = 'service_role';

update profiles set role = 'STUDENT' where role = 'PARENT';

-- On rend la main tout de suite : la suite de cette migration n'a aucune
-- raison de s'executer sous la clé de service.
set local request.jwt.claim.role = default;

-- Remise a l'identique : neuf chiffres, et `not valid` parce que les
-- anciennes lignes ne la respectent toujours pas.
alter table profiles
  add constraint profiles_phone_national
  check (phone ~ '^[0-9]{9}$')
  not valid;

comment on constraint profiles_phone_national on profiles is
  'Neuf chiffres, sans indicatif ni separateur. L''affichage ajoute « +224 » '
  'et les espaces ; la colonne ne porte que les chiffres.';

alter table profiles drop constraint if exists profiles_role_check;
alter table profiles
  add constraint profiles_role_check
  check (role in ('TEACHER', 'INSTITUTION', 'STUDENT', 'ADMIN'));

-- --- 9. Les noms qui disaient « parent » ----------------------------------
--
-- Renommer une politique ne touche pas son predicat : c'est une etiquette.
-- On boucle plutot que d'enumerer, parce que la liste vivante n'est pas
-- lisible d'ici — et on exclut les deux tables ou « parent » veut dire
-- « noeud pere ».

do $$
declare p record;
begin
  for p in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and policyname ilike '%parent%'
      and tablename not in ('course_comments', 'chat_groups')
  loop
    execute format(
      'alter policy %I on %I.%I rename to %I',
      p.policyname, p.schemaname, p.tablename,
      replace(replace(p.policyname, 'parent', 'eleve'), 'Parent', 'Eleve')
    );
  end loop;
end $$;

alter index if exists enrolment_parent_idx          rename to enrolment_student_idx;
alter index if exists work_contracts_parent_idx     rename to work_contracts_student_idx;
alter index if exists conversations_parent_idx      rename to conversations_student_idx;
alter index if exists session_enrolments_parent_idx rename to session_enrolments_student_idx;

commit;
