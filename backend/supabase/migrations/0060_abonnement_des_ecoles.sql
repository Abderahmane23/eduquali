-- L'abonnement d'une ecole : au mois ou a l'annee, au prorata.
--
-- =========================================================================
-- Ce que cette migration remplace, et pourquoi
-- =========================================================================
--
-- `0059` facturait par MOIS CALENDAIRE : une periode « 2026-10 », et la
-- difference emise quand le nombre d'eleves montait.
--
-- Les decisions du 30/10 la rendent fausse sur trois points :
--
--   1. le mois fait **trente jours a partir du paiement**, pas du 1er au 31.
--      Payer le 20 donne acces jusqu'au 19 ;
--   2. un eleve ajoute en cours de periode ne paie que **les jours qui
--      restent** ;
--   3. il existe une periode **annuelle**, a 5 % de remise.
--
-- Aucune de ces trois ne se rattrape avec `periode text 'YYYY-MM'` : il faut
-- une fenetre, avec un debut et une fin.
--
-- `institution_invoices` est GARDEE — les lignes deja emises sont des faits,
-- et on n'efface pas des factures. Elle recoit les colonnes qui lui
-- manquaient. `facturer_ecole` est reecrite.

-- =========================================================================
-- 1. L'abonnement : une fenetre, pas un mois
-- =========================================================================

create table if not exists institution_subscriptions (
  id              text primary key default gen_random_uuid()::text,
  institution_id  text not null references institutions (id) on delete cascade,

  formule         text not null check (formule in ('MOIS', 'ANNEE')),

  -- La fenetre d'acces. `finit_le` est calcule a la souscription — trente
  -- ou trois cent soixante-cinq jours — et ne bouge plus : prolonger, c'est
  -- une NOUVELLE ligne, pas une date repoussee. Sans cela, on ne saurait
  -- plus ce qui a ete paye quand.
  commence_le     timestamptz not null default now(),
  finit_le        timestamptz not null,

  -- Le nombre d'eleves au moment de la souscription, et ce qui a ete paye
  -- pour eux. Les ajouts suivants font des lignes de facture au prorata.
  eleves          integer not null check (eleves >= 0),
  prix_unitaire   integer not null check (prix_unitaire >= 0),
  remise          numeric(4, 3) not null default 0 check (remise >= 0 and remise < 1),
  montant_gnf     integer not null check (montant_gnf >= 0),

  created_at      timestamptz not null default now()
);

comment on table institution_subscriptions is
  'Les fenetres d''acces achetees par une ecole. Prolonger cree une NOUVELLE '
  'ligne : une date repoussee effacerait ce qui a ete paye quand.';

comment on column institution_subscriptions.finit_le is
  'Fin de l''acces. Au-dela, le service se ferme — les donnees, les classes '
  'et les groupes restent, et tout reprend au paiement suivant.';

create index if not exists institution_subscriptions_fenetre_idx
  on institution_subscriptions (institution_id, finit_le desc);

-- =========================================================================
-- 2. Les factures suivent la fenetre, plus le calendrier
-- =========================================================================

alter table institution_invoices
  add column if not exists subscription_id text
    references institution_subscriptions (id) on delete set null,
  -- Les jours reellement factures, et ceux de la periode entiere. Les deux,
  -- parce que le rapport des deux EST le prorata : sans eux, une ligne de
  -- 3 500 GNF ne s'explique pas, et une ecole qui demande pourquoi n'obtient
  -- aucune reponse verifiable.
  add column if not exists jours_factures integer,
  add column if not exists jours_periode  integer;

comment on column institution_invoices.jours_factures is
  'Les jours restants quand la ligne a ete emise. Avec `jours_periode`, ils '
  'expliquent le montant — une facture qu''on ne peut pas justifier est une '
  'facture qu''on conteste.';

-- `periode` reste pour les lignes deja emises, et devient facultative : une
-- fenetre de trente jours a cheval sur deux mois n'en a pas.
alter table institution_invoices alter column periode drop not null;

-- =========================================================================
-- 3. Souscrire
-- =========================================================================
--
-- Rend la fenetre creee. Le montant est calcule ICI et non par l'appelant :
-- un prix calcule cote client est un prix qu'on peut choisir.
create or replace function souscrire_ecole(
  p_institution text,
  p_formule     text,
  p_prix        integer,
  p_jours_mois  integer default 30,
  p_jours_annee integer default 365,
  p_remise      numeric default 0.05
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_eleves  integer;
  v_jours   integer;
  v_remise  numeric;
  v_mois    numeric;
  v_montant integer;
  v_ligne   text;
  v_fin     timestamptz;
begin
  if p_formule not in ('MOIS', 'ANNEE') then
    raise exception 'formule inconnue : %', p_formule using errcode = '22023';
  end if;

  select count(*) into v_eleves
    from institution_class_students s
    join institution_classes c on c.id = s.class_id
   where c.institution_id = p_institution
     and s.status <> 'ENDED';

  if p_formule = 'ANNEE' then
    v_jours  := p_jours_annee;
    v_remise := p_remise;
    v_mois   := 12;
  else
    v_jours  := p_jours_mois;
    v_remise := 0;
    v_mois   := 1;
  end if;

  -- 15 000 x 12 x 0,95 = 171 000 par eleve et par an.
  v_montant := ceil(v_eleves * p_prix * v_mois * (1 - v_remise));
  v_fin     := now() + make_interval(days => v_jours);

  insert into institution_subscriptions
    (institution_id, formule, finit_le, eleves, prix_unitaire, remise, montant_gnf)
  values
    (p_institution, p_formule, v_fin, v_eleves, p_prix, v_remise, v_montant)
  returning id into v_ligne;

  insert into institution_invoices
    (institution_id, subscription_id, eleves, prix_unitaire, montant_gnf,
     motif, jours_factures, jours_periode)
  values
    (p_institution, v_ligne, greatest(v_eleves, 1), p_prix, v_montant,
     'INITIAL', v_jours, v_jours);

  return jsonb_build_object(
    'abonnementId', v_ligne,
    'formule', p_formule,
    'finitLe', v_fin,
    'eleves', v_eleves,
    'montantGnf', v_montant
  );
end;
$$;

comment on function souscrire_ecole(text, text, integer, integer, integer, numeric) is
  'Ouvre une fenetre d''acces et emet sa facture. Le montant est calcule ici '
  'et non par l''appelant : un prix calcule cote client est un prix qu''on '
  'peut choisir.';

revoke all on function souscrire_ecole(text, text, integer, integer, integer, numeric) from public;
revoke all on function souscrire_ecole(text, text, integer, integer, integer, numeric) from anon;
revoke all on function souscrire_ecole(text, text, integer, integer, integer, numeric) from authenticated;

-- =========================================================================
-- 4. Facturer la difference, AU PRORATA
-- =========================================================================
--
-- Remplace la version de 0059, qui comptait en mois calendaires.
--
-- La formule : prix x (jours_restants / jours_periode), arrondi au franc
-- SUPERIEUR. Vers le bas, un eleve ajoute le dernier jour serait gratuit ;
-- vers le haut il coute quelques francs, ce qui est juste et evite d'avoir a
-- traiter le cas zero separement.
create or replace function facturer_ecole(
  p_institution text,
  p_periode     text default null,
  p_prix        integer default 15000
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_abo       institution_subscriptions%rowtype;
  v_actuels   integer;
  v_factures  integer;
  v_diff      integer;
  v_restants  integer;
  v_total     integer;
  v_montant   integer;
  v_ligne     text;
begin
  if p_institution is null then
    raise exception 'ecole requise' using errcode = '22023';
  end if;

  /*
   * La fenetre en cours. Sans abonnement actif, il n'y a rien a facturer :
   * l'ecole n'a pas acces au service, et les eleves qu'elle ajouterait
   * seront comptes a sa prochaine souscription.
   */
  select * into v_abo
    from institution_subscriptions
   where institution_id = p_institution
     and finit_le > now()
   order by finit_le desc
   limit 1;

  if v_abo.id is null then
    return null;
  end if;

  select count(*) into v_actuels
    from institution_class_students s
    join institution_classes c on c.id = s.class_id
   where c.institution_id = p_institution
     and s.status <> 'ENDED';

  -- Ce qui a deja ete facture SUR CETTE FENETRE.
  select coalesce(sum(eleves), 0) into v_factures
    from institution_invoices
   where subscription_id = v_abo.id;

  v_diff := v_actuels - v_factures;
  if v_diff <= 0 then
    return null;
  end if;

  v_total    := greatest(ceil(extract(epoch from (v_abo.finit_le - v_abo.commence_le)) / 86400)::integer, 1);
  v_restants := greatest(ceil(extract(epoch from (v_abo.finit_le - now())) / 86400)::integer, 1);

  -- Le prix d'une periode entiere pour un eleve, remise comprise.
  v_montant := ceil(
    v_diff * v_abo.prix_unitaire
      * (case when v_abo.formule = 'ANNEE' then 12 else 1 end)
      * (1 - v_abo.remise)
      * (v_restants::numeric / v_total)
  );

  insert into institution_invoices
    (institution_id, subscription_id, eleves, prix_unitaire, montant_gnf,
     motif, jours_factures, jours_periode)
  values
    (p_institution, v_abo.id, v_diff, v_abo.prix_unitaire, v_montant,
     'AJUSTEMENT', v_restants, v_total)
  returning id into v_ligne;

  return jsonb_build_object(
    'ligneId', v_ligne,
    'eleves', v_diff,
    'montantGnf', v_montant,
    'joursFactures', v_restants,
    'joursPeriode', v_total,
    'motif', 'AJUSTEMENT',
    'totalEleves', v_actuels
  );
end;
$$;

revoke all on function facturer_ecole(text, text, integer) from public;
revoke all on function facturer_ecole(text, text, integer) from anon;
revoke all on function facturer_ecole(text, text, integer) from authenticated;

-- =========================================================================
-- 5. L'acces est-il ouvert ?
-- =========================================================================
--
-- Une seule reponse, lue partout. Sans elle, chaque ecran redeciderait ce
-- que « abonne » veut dire, et l'un d'eux se tromperait.
create or replace function ecole_a_acces(p_institution text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from institution_subscriptions
     where institution_id = p_institution
       and finit_le > now()
  );
$$;

comment on function ecole_a_acces(text) is
  'Vrai tant que la fenetre court. Fermee, les donnees restent — c''est le '
  'service qui s''arrete, pas le compte.';

revoke all on function ecole_a_acces(text) from public;
revoke all on function ecole_a_acces(text) from anon;
revoke all on function ecole_a_acces(text) from authenticated;

-- L'ecole lit son abonnement. Aucune ecriture : souscrire passe par
-- `souscrire_ecole`, sous la cle de service — sinon une ecole s'offrirait
-- une fenetre de dix ans.
alter table institution_subscriptions enable row level security;

drop policy if exists abonnement_ecole_lecture on institution_subscriptions;
create policy abonnement_ecole_lecture on institution_subscriptions
  for select
  using (institution_id = my_institution_id());

-- =========================================================================
-- 6. Un club de revision est une ecole
-- =========================================================================
--
-- Decision du 30/10 : meme tarif, memes classes, memes groupes, meme
-- facturation. Il se distingue par `institutions.type`, et par rien d'autre.
--
-- Deux modeles pour la meme chose finiraient par diverger sur la
-- facturation — qui est precisement ce qu'on ne peut pas se permettre de
-- voir diverger.
--
-- `institutions.type` n'a aucune contrainte `check` : c'est une valeur parmi
-- d'autres, et il n'y a donc rien a migrer. Seul le commentaire de 0001
-- enumere les types, et il ne les enumere plus tous.
comment on column institutions.type is
  'SCHOOL | HIGH_SCHOOL | UNIVERSITY | INSTITUTE | TRAINING_CENTER | '
  'REVISION_CLUB | OTHER. Un club de revision est une ecole a tous les '
  'egards : meme tarif, memes classes, memes groupes.';
