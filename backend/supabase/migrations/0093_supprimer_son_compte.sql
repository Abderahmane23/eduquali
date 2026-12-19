-- =============================================================================
-- 0093 — Supprimer son compte depuis l'application (19/12)
-- =============================================================================
--
-- Un compte ne pouvait pas être supprimé par son titulaire : il fallait nous
-- écrire. Les magasins d'applications l'exigent, et c'est surtout un droit.
--
-- Ce que fait la demande :
--   1. le compte est suspendu tout de suite (`profiles.suspended`) : il
--      disparaît des listes publiques — `compte_actif` le lit déjà ;
--   2. une ligne est posée ici, et l'exploitation efface les données
--      personnelles dans les trente jours.
--
-- Pourquoi pas un effacement immédiat : un achat, un paiement à un
-- professeur, une écriture de points renvoient à ce compte. Les effacer
-- d'un geste ferait disparaître l'argent versé aux autres. On garde les
-- pièces comptables, on efface la personne.
--
-- Aucune politique : seul le serveur, sous la clé de service, lit et écrit.
-- =============================================================================

begin;

create table if not exists demandes_suppression (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null unique references profiles (id) on delete cascade,
  demandee_le  timestamptz not null default now(),
  traitee_le   timestamptz
);

alter table demandes_suppression enable row level security;

comment on table demandes_suppression is
  'Une demande de suppression de compte par son titulaire (19/12). Le compte '
  'est suspendu à la demande ; les données personnelles sont effacées dans les '
  'trente jours, les pièces comptables restent.';

commit;
