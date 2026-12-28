-- 0120 — Les annonces : mon réseau ou toute la communauté, et leur prix (28/12).
--
-- --- La demande du propriétaire ----------------------------------------------------
--
-- « Quand on clique sur Publier une annonce, une fenêtre : pour mon réseau ou
-- pour toute la communauté EduQuali. Un simulateur de prix : le nombre de jours
-- fois le tarif (300 000 GNF), et l'option abonnement : 500 000 GNF par mois
-- pour 10 annonces. »
--
-- --- La règle ----------------------------------------------------------------------
--
--   * « Mon réseau » (PRIVATE) : les élèves, les parents et les professeurs de
--     l'établissement. Gratuit.
--   * « Toute la communauté » (PUBLIC) : comprise dans l'abonnement annonces du
--     mois, dix au plus ; sinon, le nombre de jours fois 300 000 GNF.
--
-- --- Pourquoi un registre à part -------------------------------------------------
--
-- Les factures de l'école (0059) se calculent par élève : une ligne « annonce »
-- y fausserait le calcul de la différence à facturer. Chaque annonce payante et
-- chaque mois d'abonnement a sa ligne ici, « à payer » puis « payée » quand
-- l'équipe a reçu le paiement.
--
-- Lu et écrit par le Worker seulement : aucune politique.

begin;

create table if not exists annonces_facturees (
  id              text primary key default gen_random_uuid()::text,
  institution_id  text not null references institutions (id) on delete cascade,
  promotion_id    text references promotions (id) on delete set null,
  kind            text not null check (kind in ('JOURS', 'ABONNEMENT')),
  jours           integer check (jours is null or jours between 1 and 90),
  periode         text not null check (periode ~ '^[0-9]{4}-[0-9]{2}$'),
  montant_gnf     integer not null check (montant_gnf >= 0),
  statut          text not null default 'A_PAYER' check (statut in ('A_PAYER', 'PAYEE')),
  created_at      timestamptz not null default now()
);

-- Un abonnement par établissement et par mois.
create unique index if not exists annonces_facturees_abonnement_idx
  on annonces_facturees (institution_id, periode)
  where kind = 'ABONNEMENT';

create index if not exists annonces_facturees_ecole_idx
  on annonces_facturees (institution_id, created_at desc);

alter table annonces_facturees enable row level security;

comment on table annonces_facturees is
  'Les annonces payantes (jours x 300 000 GNF) et les mois d''abonnement annonces (500 000 GNF, 10 annonces) — 0120. Écrites par le Worker seulement.';

commit;
