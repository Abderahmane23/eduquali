-- Les ecoles : privees par defaut, et leurs classes.
--
-- =========================================================================
-- 1. Une ecole est PRIVEE tant qu'elle ne dit pas le contraire
-- =========================================================================
--
-- Ce qui existait : `create policy "etablissement : lecture publique" on
-- institutions for select using (true)`. Toute ecole inscrite etait donc
-- visible de tout le monde, sans l'avoir choisi et sans pouvoir s'y
-- soustraire — il n'y avait aucune colonne pour le dire.
--
-- --- Pourquoi le defaut s'inverse, contrairement aux cours video ---------
--
-- `video_courses.visibility` vaut PUBLIC par defaut (0048), et c'etait le bon
-- choix la-bas : les cours deja en ligne avaient ete publies POUR etre
-- vendus, et un defaut prive les aurait retires du catalogue en silence.
--
-- Ici c'est l'inverse. Une ecole ne s'inscrit pas pour figurer dans un
-- catalogue : elle s'inscrit pour gerer ses classes. Sa presence publique est
-- un service en plus, qui se demande. Et une ecole qui decouvre sa fiche en
-- ligne sans l'avoir voulu n'a aucun moyen de l'apprendre autrement qu'en la
-- voyant.
--
-- Les ecoles DEJA inscrites restent donc visibles — `default 'PRIVATE'` ne
-- vaut que pour les nouvelles lignes, et l'`update` ci-dessous ne touche
-- personne. C'est voulu : les retirer du catalogue serait leur retirer
-- quelque chose qu'elles ont peut-etre commence a utiliser, sans les
-- prevenir. Le reglage existe, elles choisissent.

alter table institutions
  add column if not exists visibility text not null default 'PRIVATE'
    check (visibility in ('PRIVATE', 'PUBLIC'));

comment on column institutions.visibility is
  'PRIVATE : l''ecole n''apparait ni au catalogue ni dans la section Ecoles. '
  'PUBLIC : sa fiche et ses cours video y figurent. Defaut PRIVATE — une '
  'ecole s''inscrit pour gerer ses classes, pas pour etre listee.';

-- Les ecoles deja inscrites gardent leur visibilite d'avant le 29/10.
-- Sans cette ligne, le `default` ne s'appliquerait qu'aux nouvelles, ce qui
-- est deja le comportement voulu — elle est ecrite pour que l'intention soit
-- lisible, et elle ne change aucune ligne.
update institutions set visibility = 'PUBLIC' where visibility = 'PRIVATE'
  and created_at < '2026-10-29';

create index if not exists institutions_publiques_idx
  on institutions (visibility, city)
  where visibility = 'PUBLIC';

-- La lecture publique ne vaut plus que pour les ecoles qui l'ont choisi.
-- Le responsable garde la sienne : sa politique de gestion (`for all`) la
-- couvre deja, mais l'ecrire ici evite qu'une ecole privee devienne
-- invisible a son propre directeur.
drop policy if exists "etablissement : lecture publique" on institutions;
create policy "etablissement : lecture publique" on institutions
  for select using (visibility = 'PUBLIC' or owner_id = auth.uid());

-- =========================================================================
-- 2. La classe, et ses matieres
-- =========================================================================
--
-- « Terminale A », et dedans sept groupes : maths, physique, francais...
--
-- --- Pourquoi une table de classes, alors que `teacher_students` existe --
--
-- `teacher_students` (0040) lie un professeur a SES eleves, et le groupe
-- `CLASSE` qui en decoule porte `source_id = teacher_id` : c'est « mes
-- eleves », une liste par professeur.
--
-- Une classe d'ecole est l'inverse : un meme groupe d'eleves, plusieurs
-- professeurs, une matiere chacun. L'ecole la cree une fois, et les sept
-- groupes de matiere en decoulent.

create table if not exists institution_classes (
  id              text primary key default gen_random_uuid()::text,
  institution_id  text not null references institutions (id) on delete cascade,

  -- « Terminale A ». Ecrit par l'ecole : le referentiel donne le niveau
  -- (`lvl_terminale`), pas la section, et deux Terminale A n'existent pas
  -- dans la meme ecole.
  name            text not null check (length(btrim(name)) between 1 and 60),

  -- Le niveau du referentiel, qui decide des matieres proposees.
  level_id        text references levels (id),

  created_at      timestamptz not null default now(),

  unique (institution_id, name)
);

comment on table institution_classes is
  'Une classe d''ecole — « Terminale A ». Distincte du groupe `CLASSE` de '
  '0040, qui est la liste d''eleves d''UN professeur.';

create index if not exists institution_classes_ecole_idx
  on institution_classes (institution_id);

-- --- Qui enseigne quoi, dans cette classe --------------------------------
--
-- C'est cette ligne qui FAIT le groupe de matiere : un groupe « Maths de
-- Terminale A » existe parce qu'un professeur y enseigne les maths. Retirer
-- la ligne retire le groupe, et l'acces avec lui — la regle du 04/10,
-- tenue : l'appartenance suit la relation, elle ne se stocke pas.
--
-- C'est aussi elle qui designe **l'administrateur** du groupe. Pas de role
-- stocke : l'administrateur d'un groupe de matiere est le professeur de
-- cette matiere dans cette classe, et il cesse de l'etre quand il cesse de
-- l'enseigner.
create table if not exists institution_class_subjects (
  id          text primary key default gen_random_uuid()::text,
  class_id    text not null references institution_classes (id) on delete cascade,
  subject_id  text not null references subjects (id) on delete cascade,
  teacher_id  text not null references teachers (id) on delete cascade,
  created_at  timestamptz not null default now(),

  -- Une matiere, un professeur, par classe. Deux professeurs de maths dans
  -- la meme Terminale A feraient deux groupes « Maths » indistinguables.
  unique (class_id, subject_id)
);

comment on table institution_class_subjects is
  'Le professeur d''une matiere dans une classe. Porte aussi qui administre '
  'le groupe de cette matiere : le role n''est pas stocke, il se deduit.';

create index if not exists institution_class_subjects_prof_idx
  on institution_class_subjects (teacher_id);

-- --- Les eleves de la classe ---------------------------------------------
--
-- Memes colonnes que `teacher_students` (0040), et pour les memes raisons :
-- le nom tel que l'ecole l'ecrit, le numero au format national a neuf
-- chiffres, et le compte quand il existe. Un eleve est ajoute avant d'avoir
-- un compte — c'est le cas normal d'un import en debut d'annee.
create table if not exists institution_class_students (
  id              text primary key default gen_random_uuid()::text,
  class_id        text not null references institution_classes (id) on delete cascade,
  student_name    text not null,
  student_phone   text check (student_phone is null or student_phone ~ '^[0-9]{9}$'),
  student_user_id uuid references profiles (id) on delete set null,
  added_by        uuid references profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  status          text not null default 'INVITED'
                  check (status in ('INVITED', 'ACTIVE', 'ENDED')),

  constraint institution_class_students_quelqu_un
    check (student_phone is not null or student_user_id is not null)
);

comment on column institution_class_students.student_phone is
  'Neuf chiffres, sans indicatif — la meme forme que `profiles.phone` '
  '(contrainte 0054). C''est ce qui relie l''eleve importe a son compte le '
  'jour ou il en ouvre un.';

create unique index if not exists institution_class_students_numero_idx
  on institution_class_students (class_id, student_phone)
  where student_phone is not null and status <> 'ENDED';

create index if not exists institution_class_students_compte_idx
  on institution_class_students (student_user_id)
  where student_user_id is not null;

-- =========================================================================
-- 3. Les groupes : une classe, et ses matieres dedans
-- =========================================================================
--
-- `parent_id` donne l'arbre. Une classe est un groupe, chaque matiere en est
-- un aussi, et le second pointe sur le premier.
alter table chat_groups
  add column if not exists parent_id text references chat_groups (id) on delete cascade;

comment on column chat_groups.parent_id is
  'Le groupe qui contient celui-ci. Une matiere pointe sur sa classe. Nul '
  'pour un groupe de premier niveau.';

create index if not exists chat_groups_parent_idx
  on chat_groups (parent_id) where parent_id is not null;

alter table chat_groups drop constraint if exists chat_groups_kind_check;
alter table chat_groups
  add constraint chat_groups_kind_check
  check (kind in ('COURSE', 'CONTRACT', 'CLASSE', 'CLASSE_ECOLE', 'MATIERE'));

-- =========================================================================
-- 4. Qui est dedans — toujours derive, jamais stocke
-- =========================================================================
--
-- ⚠ LA REGLE QUI NE SE NEGOCIE PAS : un groupe est prive, point.
--
-- Rendre une ecole PUBLIQUE expose sa fiche et ses cours video. Cela
-- n'ouvre **aucun** groupe, et ce n'est pas un oubli : ces groupes
-- contiennent des conversations entre adolescents et leurs professeurs. La
-- visibilite d'une ecole et l'acces a ses classes sont deux choses sans
-- rapport, et les lier serait le genre de raccourci qu'on ne rattrape pas.
--
-- L'appartenance se deduit donc, comme depuis le 04/10 :
--
--   * groupe CLASSE_ECOLE  : le directeur, les professeurs qui y enseignent
--                            une matiere, et les eleves inscrits ;
--   * groupe MATIERE       : le directeur, LE professeur de cette matiere,
--                            et les memes eleves.
--
-- Il n'y a ni invitation, ni code, ni lien a partager. Ajouter un eleve a la
-- classe est l'invitation — et le retirer la retire.
create or replace function est_membre_groupe(groupe text, qui uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from chat_groups g
     where g.id = groupe
       and (
         -- --- Les trois formes d'avant le 29/10, recopiees telles quelles -
         --
         -- `create or replace` remplace le CORPS ENTIER : ne garder que les
         -- deux nouvelles formes retirerait l'acces a tous les groupes de
         -- cours, de contrat et de classe existants. Elles sont donc
         -- recopiees mot pour mot depuis 0040.
         --
         -- Une fonction d'aide aurait evite la copie, au prix d'un appel de
         -- plus a revoquer et d'une regle d'acces ecrite a deux endroits.
         -- Pour la fonction qui decide qui lit les conversations de mineurs,
         -- un seul corps lisible d'un bloc vaut mieux.
         (g.kind = 'COURSE' and (
            exists (
              select 1
                from live_courses c
                join teachers t on t.id = c.teacher_id
               where c.id = g.source_id
                 and t.user_id = qui
            )
            or exists (
              select 1
                from live_sessions s
                join session_enrolments e on e.session_id = s.id
                join parents p on p.id = e.parent_id
               where s.live_course_id = g.source_id
                 and e.status = 'CONFIRMED'
                 and p.user_id = qui
            )
         ))
         or (g.kind = 'CONTRACT' and exists (
              select 1
                from work_contracts w
                left join teachers t      on t.id = w.teacher_id
                left join parents p       on p.id = w.parent_id
                left join institutions i  on i.id = w.institution_id
               where w.id = g.source_id
                 and w.status in ('PENDING', 'ACTIVE')
                 and (t.user_id = qui or p.user_id = qui or i.owner_id = qui)
         ))
         -- La classe : le professeur, et les eleves qui en font partie.
         or (g.kind = 'CLASSE' and (
            exists (
              select 1
                from teachers t
               where t.id = g.source_id
                 and t.user_id = qui
            )
            or exists (
              select 1
                from teacher_students ts
               where ts.teacher_id = g.source_id
                 and ts.status = 'ACTIVE'
                 and ts.student_user_id = qui
            )
         ))

         -- La classe d'une ecole.
         or (g.kind = 'CLASSE_ECOLE' and exists (
              select 1
                from institution_classes ic
                join institutions i on i.id = ic.institution_id
               where ic.id = g.source_id
                 and (
                   i.owner_id = qui
                   or exists (
                     select 1
                       from institution_class_subjects ics
                       join teachers t on t.id = ics.teacher_id
                      where ics.class_id = ic.id and t.user_id = qui
                   )
                   or exists (
                     select 1
                       from institution_class_students s
                      where s.class_id = ic.id
                        and s.status <> 'ENDED'
                        and s.student_user_id = qui
                   )
                 )
         ))

         -- Une matiere de cette classe.
         or (g.kind = 'MATIERE' and exists (
              select 1
                from institution_class_subjects ics
                join institution_classes ic on ic.id = ics.class_id
                join institutions i on i.id = ic.institution_id
               where ics.id = g.source_id
                 and (
                   i.owner_id = qui
                   or exists (
                     select 1 from teachers t
                      where t.id = ics.teacher_id and t.user_id = qui
                   )
                   or exists (
                     select 1
                       from institution_class_students s
                      where s.class_id = ic.id
                        and s.status <> 'ENDED'
                        and s.student_user_id = qui
                   )
                 )
         ))
       )
  );
$$;

revoke all on function est_membre_groupe(text, uuid) from public;
revoke all on function est_membre_groupe(text, uuid) from anon;
revoke all on function est_membre_groupe(text, uuid) from authenticated;

/*
 * Qui administre ce groupe ?
 *
 * Deduit, comme l'appartenance. L'administrateur d'un groupe de matiere est
 * le professeur de cette matiere dans cette classe ; celui d'une classe est
 * le directeur de l'ecole.
 *
 * Un role stocke se serait desynchronise au premier changement de
 * professeur : la ligne serait restee, et quelqu'un qui n'enseigne plus
 * aurait garde la main sur un groupe d'adolescents.
 */
create or replace function est_admin_groupe(groupe text, qui uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from chat_groups g
     where g.id = groupe
       and (
         (g.kind = 'MATIERE' and exists (
            select 1
              from institution_class_subjects ics
              join institution_classes ic on ic.id = ics.class_id
              join institutions i on i.id = ic.institution_id
             where ics.id = g.source_id
               and (
                 i.owner_id = qui
                 or exists (
                   select 1 from teachers t
                    where t.id = ics.teacher_id and t.user_id = qui
                 )
               )
         ))
         or (g.kind = 'CLASSE_ECOLE' and exists (
            select 1
              from institution_classes ic
              join institutions i on i.id = ic.institution_id
             where ic.id = g.source_id and i.owner_id = qui
         ))
       )
  );
$$;

comment on function est_admin_groupe(text, uuid) is
  'Le professeur d''une matiere administre son groupe ; le directeur '
  'administre la classe. Deduit : un role stocke survivrait au depart du '
  'professeur.';

revoke all on function est_admin_groupe(text, uuid) from public;
revoke all on function est_admin_groupe(text, uuid) from anon;
revoke all on function est_admin_groupe(text, uuid) from authenticated;

-- =========================================================================
-- 5. Qui lit ces tables
-- =========================================================================
--
-- L'ecole gere les siennes. Un professeur voit les classes ou il enseigne.
-- Un eleve voit celles ou il est inscrit. Personne d'autre ne voit rien —
-- y compris quand l'ecole est publique.
alter table institution_classes enable row level security;
alter table institution_class_subjects enable row level security;
alter table institution_class_students enable row level security;

drop policy if exists classes_ecole_gestion on institution_classes;
create policy classes_ecole_gestion on institution_classes
  for all
  using (institution_id = my_institution_id())
  with check (institution_id = my_institution_id());

drop policy if exists classes_ecole_lecture on institution_classes;
create policy classes_ecole_lecture on institution_classes
  for select
  using (
    institution_id = my_institution_id()
    or exists (
      select 1
        from institution_class_subjects ics
        join teachers t on t.id = ics.teacher_id
       where ics.class_id = institution_classes.id and t.user_id = auth.uid()
    )
    or exists (
      select 1
        from institution_class_students s
       where s.class_id = institution_classes.id
         and s.status <> 'ENDED'
         and s.student_user_id = auth.uid()
    )
  );

drop policy if exists classes_matieres_gestion on institution_class_subjects;
create policy classes_matieres_gestion on institution_class_subjects
  for all
  using (
    class_id in (
      select id from institution_classes
       where institution_id = my_institution_id()
    )
  )
  with check (
    class_id in (
      select id from institution_classes
       where institution_id = my_institution_id()
    )
  );

drop policy if exists classes_matieres_lecture on institution_class_subjects;
create policy classes_matieres_lecture on institution_class_subjects
  for select
  using (
    exists (
      select 1 from teachers t
       where t.id = institution_class_subjects.teacher_id
         and t.user_id = auth.uid()
    )
    or exists (
      select 1
        from institution_class_students s
       where s.class_id = institution_class_subjects.class_id
         and s.status <> 'ENDED'
         and s.student_user_id = auth.uid()
    )
  );

-- Les eleves : l'ecole les gere, le professeur de la classe les lit.
--
-- Un eleve ne lit PAS la liste de ses camarades : c'est une liste de mineurs
-- avec leurs numeros, et rien dans le produit ne la demande.
drop policy if exists classes_eleves_gestion on institution_class_students;
create policy classes_eleves_gestion on institution_class_students
  for all
  using (
    class_id in (
      select id from institution_classes
       where institution_id = my_institution_id()
    )
  )
  with check (
    class_id in (
      select id from institution_classes
       where institution_id = my_institution_id()
    )
  );

drop policy if exists classes_eleves_lecture_prof on institution_class_students;
create policy classes_eleves_lecture_prof on institution_class_students
  for select
  using (
    exists (
      select 1
        from institution_class_subjects ics
        join teachers t on t.id = ics.teacher_id
       where ics.class_id = institution_class_students.class_id
         and t.user_id = auth.uid()
    )
  );
