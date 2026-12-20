-- Rejoindre un groupe (20/12, demande du propriétaire).
--
-- Un élève sans groupe voyait une page vide. Il peut désormais demander à
-- rejoindre la classe d'un professeur, ou celle d'une école, comme on demande
-- à entrer dans un clan : la liste montre la classe, son école, ses
-- professeurs et ses membres ; le professeur ou l'école accepte.
--
-- --- Rien ne change dans la règle d'appartenance --------------------------
--
-- Un groupe n'existe qu'autour d'une relation (0027, 0056) et l'appartenance
-- se DÉDUIT de cette relation (`est_membre_groupe`). Accepter une demande ne
-- touche donc pas aux groupes : le Worker ajoute l'élève à la classe
-- (`teacher_students` ou `institution_class_students`), et le groupe s'ouvre
-- à lui par la règle de toujours. Celui qui décide reste celui qui a la
-- classe — un produit qui traite des mineurs ne laisse entrer personne seul.
--
-- --- Ce qui est listé ------------------------------------------------------
--
--   * la classe d'un professeur dont l'identité est vérifiée ;
--   * la classe d'une école PUBLIQUE. Une école privée a choisi de ne pas
--     être listée (0056) : ni ses classes ni son nom n'apparaissent ici.

begin;

create table if not exists demandes_de_groupe (
  id          text primary key default gen_random_uuid()::text,
  user_id     uuid not null references profiles (id) on delete cascade,
  -- `CLASSE` : `source_id` est le professeur ; `CLASSE_ECOLE` : la classe.
  kind        text not null check (kind in ('CLASSE', 'CLASSE_ECOLE')),
  source_id   text not null,
  statut      text not null default 'EN_ATTENTE'
              check (statut in ('EN_ATTENTE', 'ACCEPTEE')),
  cree_le     timestamptz not null default now(),
  decide_le   timestamptz,
  decide_par  uuid references profiles (id) on delete set null,
  unique (user_id, kind, source_id)
);

create index if not exists demandes_de_groupe_cible_idx
  on demandes_de_groupe (kind, source_id) where statut = 'EN_ATTENTE';

-- Aucune politique : seul le Worker lit et écrit, avec la clé de service.
alter table demandes_de_groupe enable row level security;

/*
 * Les classes qu'un élève peut demander à rejoindre, avec sa demande en
 * cours. Celles dont il est déjà membre n'y sont pas.
 */
create or replace function groupes_a_rejoindre(p_user uuid)
  returns table (
    kind        text,
    source_id   text,
    nom         text,
    ecole       text,
    ville       text,
    professeurs text[],
    matieres    text[],
    membres     integer,
    demande     text
  )
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  -- La classe d'un professeur vérifié.
  select 'CLASSE'::text,
         t.id::text,
         btrim('Classe de ' || coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')),
         (select i.name
            from institution_teachers it
            join institutions i on i.id = it.institution_id
           where it.teacher_id = t.id
             and it.status = 'ACTIVE'
             and i.visibility = 'PUBLIC'
           order by it.created_at
           limit 1),
         t.city,
         array[btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, ''))],
         coalesce((select array_agg(s.name order by s.sort_order)
                     from teacher_subjects ts
                     join subjects s on s.id = ts.subject_id
                    where ts.teacher_id = t.id), '{}'),
         (select count(*)::integer
            from teacher_students m
           where m.teacher_id = t.id and m.status = 'ACTIVE'),
         (select d.statut
            from demandes_de_groupe d
           where d.user_id = p_user and d.kind = 'CLASSE' and d.source_id = t.id::text)
    from teachers t
    join profiles p on p.id = t.user_id
   where t.identity_status = 'VERIFIED'
     and t.user_id <> p_user
     and not exists (
       select 1 from teacher_students m
        where m.teacher_id = t.id
          and m.student_user_id = p_user
          and m.status = 'ACTIVE'
     )

  union all

  -- La classe d'une école publique.
  select 'CLASSE_ECOLE'::text,
         ic.id::text,
         ic.name,
         i.name,
         i.city,
         coalesce((select array_agg(distinct btrim(coalesce(tp.first_name, '') || ' ' || coalesce(tp.last_name, '')))
                     from institution_class_subjects ics
                     join teachers tt on tt.id = ics.teacher_id
                     join profiles tp on tp.id = tt.user_id
                    where ics.class_id = ic.id), '{}'),
         coalesce((select array_agg(distinct s.name)
                     from institution_class_subjects ics
                     join subjects s on s.id = ics.subject_id
                    where ics.class_id = ic.id), '{}'),
         (select count(*)::integer
            from institution_class_students m
           where m.class_id = ic.id and m.status <> 'ENDED'),
         (select d.statut
            from demandes_de_groupe d
           where d.user_id = p_user and d.kind = 'CLASSE_ECOLE' and d.source_id = ic.id::text)
    from institution_classes ic
    join institutions i on i.id = ic.institution_id
   where i.visibility = 'PUBLIC'
     and not exists (
       select 1 from institution_class_students m
        where m.class_id = ic.id
          and m.student_user_id = p_user
          and m.status <> 'ENDED'
     );
$$;

-- Le Worker l'appelle avec la clé de service ; personne d'autre.
revoke all on function groupes_a_rejoindre(uuid) from public;
revoke all on function groupes_a_rejoindre(uuid) from anon;
revoke all on function groupes_a_rejoindre(uuid) from authenticated;

commit;
