-- Les fiches tirées d'un cours (21/12, lot 3).
--
-- L'élève envoie une photo de cahier, un PDF ou un texte ; l'assistant en
-- tire une carte mentale, des fiches, un QCM et un résumé, rangés dans sa
-- Biblio. Le document lui-même n'est PAS gardé : seul ce qui en est tiré.
--
-- Aucune politique : le Worker lit et écrit avec la clé de service, et ne
-- rend à chacun que ses propres fiches.

begin;

create table if not exists fiches_ia (
  id        text primary key default gen_random_uuid()::text,
  user_id   uuid not null references profiles (id) on delete cascade,
  titre     text not null check (char_length(titre) between 1 and 80),
  matiere   text not null default '' check (char_length(matiere) <= 40),
  source    text not null check (source in ('photo', 'pdf', 'texte')),
  contenu   jsonb not null,
  cree_le   timestamptz not null default now()
);

create index if not exists fiches_ia_eleve_idx on fiches_ia (user_id, cree_le desc);

alter table fiches_ia enable row level security;

commit;
