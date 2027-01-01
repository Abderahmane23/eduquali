-- 0138 — Les cours écrits des professeurs et des établissements (31/12).
--
-- Demande du propriétaire : l'onglet des cours écrits paraît aussi chez le
-- professeur et chez l'école, qui peuvent y ajouter leurs propres cours pour
-- leurs élèves. Privé par défaut (décision du 31/12) : un cours privé se lit
-- par l'établissement et les élèves des classes de son auteur ; un cours
-- public, par toute la communauté.
--
-- Un cours écrit a la forme d'un chapitre des cours d'EduQuali (le même
-- lecteur l'affiche) : des sections, « à retenir », des exercices à choix.
-- `contenu` les garde en JSON ; le Worker en vérifie la forme.
--
-- Aucune politique : seule la clé de service lit et écrit, et la route dit
-- qui voit quoi (`/cours-ecrits`).

begin;

create table if not exists cours_ecrits (
  id             uuid primary key default gen_random_uuid(),
  auteur_id      uuid not null references profiles (id) on delete cascade,
  institution_id text references institutions (id) on delete cascade,
  teacher_id     text references teachers (id) on delete cascade,
  niveau         text not null
                 check (niveau in ('7e', '8e', '9e', '10e', '11e', '12e', 'terminale-se', 'terminale-sm', 'terminale-ss')),
  matiere        text not null check (char_length(matiere) between 1 and 40),
  titre          text not null check (char_length(titre) between 1 and 160),
  resume         text check (resume is null or char_length(resume) <= 300),
  contenu        jsonb not null check (octet_length(contenu::text) <= 200000),
  duree          integer not null check (duree between 1 and 120),
  visibilite     text not null default 'PRIVE' check (visibilite in ('PRIVE', 'PUBLIC')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint cours_ecrits_un_auteur check (institution_id is not null or teacher_id is not null)
);

create index if not exists cours_ecrits_niveau_idx on cours_ecrits (niveau, visibilite);
create index if not exists cours_ecrits_ecole_idx on cours_ecrits (institution_id) where institution_id is not null;
create index if not exists cours_ecrits_prof_idx on cours_ecrits (teacher_id) where teacher_id is not null;
create index if not exists cours_ecrits_auteur_idx on cours_ecrits (auteur_id);

alter table cours_ecrits enable row level security;

commit;
