-- 0121 — Les annonces : payées en ligne, validées par l'équipe, facturées (28/12).
--
-- --- La demande du propriétaire ----------------------------------------------------
--
-- « Paiement des annonces : une page dédiée dans le panneau pour gérer cela :
-- valider, encaisser, générer la facture, les réclamations. » Et : « garder le
-- choix paiement direct par Orange Money, ou s'abonner avec la formule
-- affichée, 500 000 GNF par mois ».
--
-- --- La règle ----------------------------------------------------------------------
--
--   * « Mon réseau » (PRIVATE) : en ligne tout de suite, gratuite.
--   * « Toute la communauté » (PUBLIC) : un brouillon que l'équipe regarde. Elle
--     passe en ligne quand elle est validée ET payée (ou comprise dans un
--     abonnement payé). Les deux ordres sont possibles.
--   * Une facture payée reçoit un numéro, EQ-A-2026-00001, posé par la base :
--     deux paiements simultanés ne peuvent pas prendre le même.
--
-- --- La faille fermée ici ----------------------------------------------------------
--
-- La politique « promotion : son etablissement la gere » (0007) vaut pour
-- toutes les opérations. Une école pouvait donc, par le client Supabase,
-- insérer une annonce PUBLIC déjà ACTIVE, ou passer son brouillon en ligne,
-- sans payer ni être validée. Un déclencheur garde ces colonnes : seuls le
-- Worker (service_role) et les fonctions fermées les écrivent. L'école garde le
-- droit de retirer son annonce (ENDED) et d'en publier pour son réseau.

begin;

-- --- 1. Le paiement d'une facture d'annonce -----------------------------------------

alter table annonces_facturees
  add column if not exists provider          text,
  add column if not exists provider_ref      text,
  add column if not exists provider_method   text,
  add column if not exists payer_identifier  text,
  add column if not exists paiement_etat     text check (paiement_etat in ('EN_ATTENTE', 'ECHEC')),
  add column if not exists updated_at        timestamptz not null default now(),
  add column if not exists paye_le           timestamptz,
  add column if not exists mode_paiement     text check (mode_paiement in ('OM', 'MOMO', 'ESPECES', 'VIREMENT')),
  add column if not exists numero_facture    text,
  add column if not exists note              text check (char_length(note) <= 600),
  add column if not exists traite_par        uuid references profiles (id) on delete set null;

alter table annonces_facturees drop constraint if exists annonces_facturees_statut_check;
alter table annonces_facturees add constraint annonces_facturees_statut_check
  check (statut in ('A_PAYER', 'PAYEE', 'ANNULEE', 'REMBOURSEE'));

create unique index if not exists annonces_facturees_numero_idx
  on annonces_facturees (numero_facture) where numero_facture is not null;

create unique index if not exists annonces_facturees_provider_ref_idx
  on annonces_facturees (provider_ref) where provider_ref is not null;

-- Un abonnement annulé libère le mois : l'école peut le reprendre.
drop index if exists annonces_facturees_abonnement_idx;
create unique index if not exists annonces_facturees_abonnement_idx
  on annonces_facturees (institution_id, periode)
  where kind = 'ABONNEMENT' and statut <> 'ANNULEE';

-- --- 2. Le numéro de facture --------------------------------------------------------

create sequence if not exists annonces_factures_numero_seq;

create or replace function numeroter_facture_annonce()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.statut = 'PAYEE' then
    if new.paye_le is null then
      new.paye_le := now();
    end if;
    if new.numero_facture is null then
      new.numero_facture := 'EQ-A-'
        || to_char(new.paye_le at time zone 'Africa/Conakry', 'YYYY')
        || '-'
        || lpad(nextval('annonces_factures_numero_seq')::text, 5, '0');
    end if;
  end if;
  return new;
end;
$$;

revoke all on function numeroter_facture_annonce() from public, anon, authenticated;

drop trigger if exists annonces_facturees_numero on annonces_facturees;
create trigger annonces_facturees_numero
  before insert or update on annonces_facturees
  for each row execute function numeroter_facture_annonce();

-- --- 3. Les réclamations ------------------------------------------------------------

create table if not exists reclamations_annonces (
  id              text primary key default gen_random_uuid()::text,
  institution_id  text not null references institutions (id) on delete cascade,
  facture_id      text references annonces_facturees (id) on delete set null,
  promotion_id    text references promotions (id) on delete set null,
  message         text not null check (char_length(message) between 10 and 1000),
  statut          text not null default 'OUVERTE' check (statut in ('OUVERTE', 'RESOLUE')),
  reponse         text check (char_length(reponse) <= 1000),
  created_at      timestamptz not null default now(),
  resolue_le      timestamptz,
  resolue_par     uuid references profiles (id) on delete set null
);

create index if not exists reclamations_annonces_file_idx
  on reclamations_annonces (statut, created_at desc);
create index if not exists reclamations_annonces_ecole_idx
  on reclamations_annonces (institution_id, created_at desc);

-- Lue et écrite par le Worker seulement : aucune politique.
alter table reclamations_annonces enable row level security;

comment on table reclamations_annonces is
  'Les réclamations d''une école sur une annonce ou une facture d''annonce, et la réponse de l''équipe — 0121. Écrites par le Worker seulement.';

-- --- 4. La validation d'une annonce -------------------------------------------------

alter table promotions
  add column if not exists valide_le    timestamptz,
  add column if not exists motif_refus  text check (char_length(motif_refus) <= 600);

comment on column promotions.valide_le is
  'Quand l''équipe a validé une annonce pour toute la communauté — 0121. Nul pour « Mon réseau », qui part sans validation.';
comment on column promotions.motif_refus is
  'Pourquoi l''équipe a refusé l''annonce ; l''école le lit — 0121.';

-- --- 5. La garde des colonnes qui coûtent -------------------------------------------

create or replace function garder_les_annonces()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Le Worker (service_role) et les fonctions fermées (leur propriétaire) passent.
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.visibility = 'PUBLIC' or new.valide_le is not null or new.motif_refus is not null then
      raise exception 'Une annonce pour toute la communauté se publie depuis EduQuali.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if new.visibility is distinct from old.visibility
     or new.valide_le is distinct from old.valide_le
     or new.motif_refus is distinct from old.motif_refus
     or new.starts_at is distinct from old.starts_at
     or (new.status is distinct from old.status and new.status <> 'ENDED')
     or (new.ends_at is distinct from old.ends_at
         and new.status <> 'ENDED'
         and (old.ends_at is null or new.ends_at is null or new.ends_at > old.ends_at))
  then
    raise exception 'Cette modification passe par EduQuali.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function garder_les_annonces() from public, anon, authenticated;

drop trigger if exists promotions_garde on promotions;
create trigger promotions_garde
  before insert or update on promotions
  for each row execute function garder_les_annonces();

commit;
