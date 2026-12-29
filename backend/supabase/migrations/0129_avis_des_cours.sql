-- 0129 — Les avis sur les cours (29/12, lot 7).
--
-- Une note de 1 à 5, et un commentaire facultatif, par élève et par cours
-- vidéo acheté. Le site n'en montre que les initiales de l'auteur. Un avis
-- modifié revient dans la file de relecture de l'équipe (0128) ; l'équipe
-- peut le masquer.

begin;

create table if not exists avis_cours (
  id           text primary key default gen_random_uuid()::text,
  course_id    text not null references video_courses (id) on delete cascade,
  user_id      uuid not null references profiles (id) on delete cascade,
  note         smallint not null check (note between 1 and 5),
  commentaire  text check (commentaire is null or char_length(commentaire) between 1 and 500),
  masque       boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (course_id, user_id)
);

create index if not exists avis_cours_du_cours on avis_cours (course_id, created_at desc);

alter table avis_cours enable row level security;

comment on table avis_cours is
  'Les avis des élèves sur un cours vidéo acheté (0129) : une note de 1 à 5, un commentaire facultatif, masquable par l''équipe.';

-- La relecture (0128) relit aussi les avis.
alter table relectures drop constraint if exists relectures_kind_check;
alter table relectures add constraint relectures_kind_check
  check (kind in ('COURS_DIRECT', 'QUIZ', 'OFFRE', 'AVIS'));

commit;
