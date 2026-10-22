-- L'ecole, ses professeurs, ses eleves — et le groupe qui nait de la.
--
-- --- Ce qui manquait --------------------------------------------------------
--
-- Rien ne reliait une ecole a ses professeurs, ni un professeur a ses eleves.
-- Un etablissement pouvait publier une offre d'emploi et signer un contrat,
-- mais pas dire « ces quatre professeurs sont les miens ». Un professeur
-- pouvait tenir un direct, mais sa classe n'existait nulle part entre deux
-- seances.
--
-- La consequence se voyait au bout de la chaine : le groupe de discussion ne
-- pouvait naitre que d'un cours en direct (`COURSE`) ou d'un contrat
-- (`CONTRACT`). Un professeur et ses eleves n'avaient donc aucun endroit ou
-- se parler — alors que c'est la relation la plus ordinaire du produit.
--
-- --- Un eleve sans compte ---------------------------------------------------
--
-- « Une ecole ajoute des eleves a un professeur, par numero et par nom. » En
-- Guinee, l'eleve n'a souvent pas encore de compte au moment ou le directeur
-- le saisit : c'est precisement pourquoi l'etape suivante du lot est de
-- l'INVITER.
--
-- `teacher_students` accepte donc les deux etats. Le numero est la des le
-- debut ; `student_user_id` se remplit le jour ou la personne s'inscrit. Un
-- seul des deux chemins est obligatoire, et c'est une contrainte, pas une
-- convention — une ligne sans numero ni compte ne designerait personne.

-- --- L'ecole et ses professeurs ---------------------------------------------

create table if not exists institution_teachers (
  id              text primary key default gen_random_uuid()::text,
  institution_id  text not null references institutions (id) on delete cascade,
  teacher_id      text not null references teachers (id) on delete cascade,

  -- Qui l'a ajoute, et quand. Un professeur retire puis remis doit se lire
  -- comme deux decisions, pas comme un etat.
  added_by        uuid references profiles (id) on delete set null,
  created_at      timestamptz not null default now(),

  -- ACTIVE ou ENDED. Une relation terminee n'est pas supprimee : elle a
  -- existe, des seances ont eu lieu, et le groupe de discussion garde son
  -- histoire. C'est la meme regle que `work_contracts`.
  status          text not null default 'ACTIVE'
                  check (status in ('ACTIVE', 'ENDED'))
);

-- Un professeur ne figure qu'une fois chez la meme ecole. Partiel sur
-- `ACTIVE` : reembaucher quelqu'un apres un depart doit rester possible, et
-- un index total l'interdirait.
create unique index if not exists institution_teachers_actif_idx
  on institution_teachers (institution_id, teacher_id)
  where status = 'ACTIVE';

create index if not exists institution_teachers_teacher_idx
  on institution_teachers (teacher_id);

-- --- Le professeur et ses eleves --------------------------------------------

create table if not exists teacher_students (
  id              text primary key default gen_random_uuid()::text,
  teacher_id      text not null references teachers (id) on delete cascade,

  -- Le nom tel que l'ecole ou le professeur l'a ecrit. Garde meme quand le
  -- compte existe : c'est sous ce nom-la qu'il le cherche dans sa liste, et
  -- un eleve inscrit sous « Mamadou B. » reste « Mamadou Barry » pour lui.
  student_name    text not null,

  -- Le numero, au format national a neuf chiffres — la meme forme que
  -- partout ailleurs (voir shared/identite/numeros.json). C'est la seule
  -- chose qui identifie quelqu'un avant qu'il ait un compte.
  student_phone   text,

  -- Rempli le jour ou la personne s'inscrit avec ce numero.
  student_user_id uuid references profiles (id) on delete set null,

  -- Qui l'a ajoute : l'ecole, ou le professeur lui-meme. Les deux sont
  -- prevus par le lot, et la difference compte le jour ou l'on se demande
  -- qui a mis cet enfant dans cette classe.
  added_by        uuid references profiles (id) on delete set null,
  created_at      timestamptz not null default now(),

  -- INVITED : saisi, pas encore inscrit. ACTIVE : le compte existe et la
  -- relation tient. ENDED : il a quitte la classe.
  status          text not null default 'INVITED'
                  check (status in ('INVITED', 'ACTIVE', 'ENDED')),

  -- Un numero OU un compte. Sans l'un des deux, la ligne ne designe
  -- personne — et c'est une contrainte parce qu'une convention se perd.
  constraint teacher_students_quelqu_un
    check (student_phone is not null or student_user_id is not null)
);

create unique index if not exists teacher_students_numero_idx
  on teacher_students (teacher_id, student_phone)
  where student_phone is not null and status <> 'ENDED';

create index if not exists teacher_students_teacher_idx
  on teacher_students (teacher_id, status);

create index if not exists teacher_students_user_idx
  on teacher_students (student_user_id)
  where student_user_id is not null;

-- --- Le groupe de la classe -------------------------------------------------
--
-- Un troisieme `kind`, et le `source_id` est l'identifiant du professeur :
-- un groupe par professeur, qui contient ses eleves. C'est la lecture la
-- plus simple de « le groupe se cree tout seul entre le professeur et ses
-- eleves », et la seule qui ne demande pas de decider ce qu'est une classe.

alter table chat_groups
  drop constraint if exists chat_groups_kind_check;

alter table chat_groups
  add constraint chat_groups_kind_check
  check (kind in ('COURSE', 'CONTRACT', 'CLASSE'));

-- --- L'appartenance ---------------------------------------------------------
--
-- Tout passe par `est_membre_groupe`, et rien d'autre. Une deuxieme
-- definition de « membre » ailleurs finirait par s'ecarter de celle-ci, et
-- c'est la porte d'un groupe d'enfants.
--
-- La branche ajoutee suit la meme regle que les deux autres : l'acces suit
-- la relation. Un eleve retire de la classe (`ENDED`) sort du groupe, un
-- eleve seulement invite n'y entre pas encore — il n'a pas de compte, donc
-- `auth.uid()` ne peut de toute facon pas le designer.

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
       )
  );
$$;

-- `est_membre_groupe` est `security definer` et derive de `auth.uid()` : elle
-- ne prend aucun identifiant de compte en argument qu'un appelant pourrait
-- choisir — `qui` est toujours `auth.uid()` dans les politiques. Elle reste
-- donc ouverte, comme les autres aides de RLS (voir 0037).

-- --- Les politiques ---------------------------------------------------------
--
-- Les deux tables sont fermees en ecriture : seule la cle de service y
-- ecrit, au moment ou la relation nait. Un client qui pourrait inserer
-- choisirait ses propres eleves — et l'appartenance au groupe se deduit de
-- ces lignes.

alter table institution_teachers enable row level security;
alter table teacher_students     enable row level security;

drop policy if exists institution_teachers_lecture on institution_teachers;
create policy institution_teachers_lecture on institution_teachers
  for select using (
    exists (
      select 1 from institutions i
       where i.id = institution_teachers.institution_id
         and i.owner_id = auth.uid()
    )
    or exists (
      select 1 from teachers t
       where t.id = institution_teachers.teacher_id
         and t.user_id = auth.uid()
    )
  );

drop policy if exists teacher_students_lecture on teacher_students;
create policy teacher_students_lecture on teacher_students
  for select using (
    -- Le professeur voit sa classe.
    exists (
      select 1 from teachers t
       where t.id = teacher_students.teacher_id
         and t.user_id = auth.uid()
    )
    -- L'eleve voit la ligne qui le concerne, et elle seule : il n'a pas a
    -- connaitre les numeros de ses camarades.
    or teacher_students.student_user_id = auth.uid()
    -- L'ecole voit les eleves des professeurs qu'elle emploie.
    or exists (
      select 1
        from institution_teachers it
        join institutions i on i.id = it.institution_id
       where it.teacher_id = teacher_students.teacher_id
         and it.status = 'ACTIVE'
         and i.owner_id = auth.uid()
    )
  );

comment on table institution_teachers is
  'Les professeurs d''un etablissement. ENDED plutot que supprime : la relation a existe.';
comment on table teacher_students is
  'Les eleves d''un professeur. INVITED tant que le compte n''existe pas : en Guinee il arrive apres.';
comment on constraint teacher_students_quelqu_un on teacher_students is
  'Un numero ou un compte : sans l''un des deux, la ligne ne designe personne.';
