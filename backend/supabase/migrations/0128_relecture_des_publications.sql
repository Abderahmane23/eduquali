-- 0128 — La relecture des publications par l'équipe (29/12, lot 6).
--
-- Les cours en direct, les quiz publics et les offres d'emploi des écoles
-- paraissent dès leur publication, comme avant ; l'équipe les relit ensuite.
-- Elle valide, ou elle retire avec un motif que l'auteur reçoit. Les vidéos,
-- les annonces et les labos gardent leur validation avant publication.
--
-- Une publication retirée puis republiée revient dans la file : la décision
-- RETIREE ne vaut que pour la version retirée. Le titre est recopié au moment
-- de la décision, pour l'historique.

begin;

create table if not exists relectures (
  kind        text not null check (kind in ('COURS_DIRECT', 'QUIZ', 'OFFRE')),
  objet_id    text not null,
  decision    text not null check (decision in ('VALIDEE', 'RETIREE')),
  titre       text check (titre is null or char_length(titre) <= 200),
  motif       text check (motif is null or char_length(motif) <= 300),
  decided_by  uuid references profiles (id) on delete set null,
  decided_at  timestamptz not null default now(),
  primary key (kind, objet_id)
);

create index if not exists relectures_recentes on relectures (decided_at desc);

alter table relectures enable row level security;

comment on table relectures is
  'Les décisions de l''équipe sur les publications relues après coup (0128) : cours en direct, quiz publics, offres d''emploi.';

commit;
