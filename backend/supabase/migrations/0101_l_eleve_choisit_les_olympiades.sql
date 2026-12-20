-- =============================================================================
-- 0101 — L'élève choisit de participer aux Olympiades (20/12)
-- =============================================================================
--
-- Demande du propriétaire : les Olympiades ne sont plus un onglet de l'élève.
-- Une fenêtre s'ouvre à la connexion, dans les sept jours qui précèdent le
-- début de la saison, et pose la question une seule fois : participez-vous ?
-- La réponse est gardée ici, donc elle vaut sur tous ses appareils.
--
-- Seuls les élèves inscrits forment les équipes : le relais de 8 sur 10 se
-- compte parmi eux, et non parmi toute une classe qui n'a pas choisi de
-- courir.
-- =============================================================================

begin;

create table if not exists olympiades_participants (
  saison_id   text not null references olympiades_saisons (id) on delete cascade,
  user_id     uuid not null references profiles (id) on delete cascade,
  inscrit     boolean not null,
  repondu_le  timestamptz not null default now(),
  primary key (saison_id, user_id)
);

-- Aucune politique : seul le serveur écrit, au nom de l'élève connecté.
alter table olympiades_participants enable row level security;

comment on table olympiades_participants is
  'La réponse d''un élève à « Participez-vous aux Olympiades ? » (0101), une '
  'par saison. Seuls les inscrits forment les équipes.';

commit;
