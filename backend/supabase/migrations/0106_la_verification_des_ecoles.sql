-- ===========================================================================
-- La verification des etablissements, par l'equipe (23/12)
-- ===========================================================================
--
-- `institutions.verification_status` nait a « PENDING » et n'en bougeait
-- qu'a la main, dans la base : aucun ecran ne le posait. Le panneau de
-- l'equipe le fait desormais, et chaque decision laisse une ligne ici.
--
-- --- Pourquoi une table, et non deux colonnes sur `institutions` -----------
--
-- La fiche d'un etablissement est PUBLIQUE (les pages du site la lisent avec
-- la cle publique). Une note interne (« appele le directeur le 23/12, numero
-- confirme ») posee sur cette ligne se lirait par n'importe qui. Les decisions
-- vivent donc a part, sans aucune policy : seule la cle de service, donc le
-- serveur, les lit et les ecrit.
--
-- Le motif d'un refus, lui, est dit a l'etablissement par une notification.

create table if not exists institution_verifications (
  id              bigint generated always as identity primary key,
  institution_id  text not null references institutions (id) on delete cascade,
  decision        text not null check (decision in ('VERIFIED', 'REJECTED')),
  -- Verifiee : comment l'equipe s'en est assuree. Refusee : pourquoi.
  motif           text not null check (char_length(motif) between 10 and 300),
  created_at      timestamptz not null default now()
);

create index if not exists institution_verifications_ecole_idx
  on institution_verifications (institution_id, created_at desc);

alter table institution_verifications enable row level security;

comment on table institution_verifications is
  'Les decisions de l''equipe sur un etablissement. Aucune policy : seule la '
  'cle de service y accede. Qui a decide est dans le journal d''audit.';

-- La file de l'equipe : les etablissements en attente, les plus anciens d'abord.
create index if not exists institutions_a_verifier_idx
  on institutions (created_at)
  where verification_status = 'PENDING';
