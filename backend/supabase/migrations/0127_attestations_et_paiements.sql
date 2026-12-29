-- 0127 — Les services aux établissements (29/12, lot 5).
--
-- Deux registres, tenus par l'établissement depuis le serveur :
--
-- 1. Les attestations : une par apprenant et par formation, avec un numéro
--    que n'importe qui vérifie sur eduquali.com/attestation/<numéro>. Le nom
--    de l'apprenant est recopié : l'attestation reste vraie si l'inscription
--    est retirée ensuite. Abonnements Pro et Ultime.
--
-- 2. Le suivi des paiements des apprenants, pour les cabinets de formation :
--    ce que chaque apprenant doit, et ce qu'il a versé. EduQuali n'encaisse
--    rien : c'est un cahier de caisse. Abonnements Pro et Ultime.
--
-- Aucune politique RLS : le Worker lit et écrit avec la clé de service, après
-- avoir vérifié que le compte tient l'établissement. Fermé par défaut.

begin;

create table if not exists attestations (
  id              text primary key default gen_random_uuid()::text,
  numero          text not null unique check (numero ~ '^EQ-[0-9]{4}-[A-Z0-9]{6}$'),
  institution_id  text not null references institutions (id) on delete cascade,
  inscription_id  text references institution_class_students (id) on delete set null,
  nom_apprenant   text not null check (char_length(nom_apprenant) between 2 and 120),
  titre           text not null check (char_length(titre) between 3 and 120),
  detail          text check (detail is null or char_length(detail) <= 300),
  delivree_le     date not null default current_date,
  retiree_le      timestamptz,
  created_by      uuid references profiles (id) on delete set null,
  created_at      timestamptz not null default now()
);

create index if not exists attestations_de_l_etablissement
  on attestations (institution_id, created_at desc);

alter table attestations enable row level security;

comment on table attestations is
  'Attestations délivrées par un établissement (0127). Vérifiables par leur numéro ; une attestation retirée le dit.';

create table if not exists frais_apprenants (
  inscription_id  text primary key references institution_class_students (id) on delete cascade,
  institution_id  text not null references institutions (id) on delete cascade,
  montant_du_gnf  integer not null check (montant_du_gnf between 0 and 1000000000),
  updated_at      timestamptz not null default now()
);

alter table frais_apprenants enable row level security;

create table if not exists paiements_apprenants (
  id              text primary key default gen_random_uuid()::text,
  institution_id  text not null references institutions (id) on delete cascade,
  inscription_id  text not null references institution_class_students (id) on delete cascade,
  montant_gnf     integer not null check (montant_gnf between 1 and 1000000000),
  paye_le         date not null default current_date,
  moyen           text not null default 'ESPECES'
                  check (moyen in ('ESPECES', 'ORANGE_MONEY', 'MTN_MOMO', 'VIREMENT', 'AUTRE')),
  note            text check (note is null or char_length(note) <= 200),
  created_by      uuid references profiles (id) on delete set null,
  created_at      timestamptz not null default now()
);

create index if not exists paiements_apprenants_de_l_etablissement
  on paiements_apprenants (institution_id, paye_le desc);

alter table paiements_apprenants enable row level security;

comment on table paiements_apprenants is
  'Versements d''un apprenant à son cabinet (0127), notés par le cabinet. EduQuali n''encaisse rien.';

commit;
