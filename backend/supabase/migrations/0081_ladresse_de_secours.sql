-- 0081 — L'adresse de secours : celle qui rend son compte a quelqu'un.
--
-- --- Ce qui etait casse -----------------------------------------------------
--
-- « Mot de passe oublie » envoie un code a `profiles.email`, et cette colonne
-- etait vide sur les 85 comptes de production : aucun ecran ne la demandait,
-- aucune route ne l'ecrivait. La recuperation marchait, et ne pouvait servir a
-- personne. Mesure le 15/12, en cherchant un compte pour l'essayer.
--
-- --- Ce que cette adresse a le pouvoir de faire -----------------------------
--
-- Changer le mot de passe. C'est donc une cle du compte, et elle se traite
-- comme telle :
--
--   * elle est PROUVEE avant d'etre ecrite : un code y part, on le recopie.
--     Sans cela une faute de frappe enverrait la cle a un inconnu ;
--   * elle ne s'ecrit que par le serveur : la garde de `profiles` refuse
--     qu'un client la pose. La politique de mise a jour d'un profil laissait
--     un compte reecrire toute sa ligne, donc aussi celle-ci ;
--   * `courriel_confirme_le` dit QUAND elle a ete prouvee. Une adresse saisie
--     par un directeur pour son professeur n'est pas prouvee : elle sert a lui
--     envoyer ses identifiants, pas a reprendre son compte.
--
-- Pas d'unicite sur l'adresse, et c'est voulu : un parent de trois eleves n'a
-- qu'une boite.

alter table profiles
  add column if not exists courriel_confirme_le timestamptz;

-- Le dernier jour ou la carte « ajoutez une adresse de secours » a ete
-- fermee. Une date en base et non sur l'appareil, pour la meme raison que
-- `relance_vue_le` : trois appareils par compte feraient trois rappels.
alter table profiles
  add column if not exists secours_vu_le date;

comment on column profiles.courriel_confirme_le is
  'Quand l''adresse de secours a ete prouvee par un code. Nul : `email` ne '
  'sert pas a recuperer le compte.';
comment on column profiles.secours_vu_le is
  'Le dernier jour ou la personne a remis l''adresse de secours a plus tard.';

create table if not exists courriels_a_confirmer (
  id          text primary key default gen_random_uuid()::text,
  user_id     uuid not null references profiles (id) on delete cascade,

  -- L'adresse DEMANDEE. Elle n'entre dans `profiles` qu'une fois prouvee.
  adresse     text not null check (length(adresse) between 6 and 160),

  -- HMAC du code, jamais le code : comme `reinitialisations` (0075), et pour
  -- la meme raison.
  code_hache  text not null,
  expire_le   timestamptz not null,
  essais      integer not null default 0,
  utilise_le  timestamptz,
  created_at  timestamptz not null default now()
);

create index if not exists courriels_a_confirmer_compte_idx
  on courriels_a_confirmer (user_id, created_at desc);

alter table courriels_a_confirmer enable row level security;

revoke all on courriels_a_confirmer from anon;
revoke all on courriels_a_confirmer from authenticated;

comment on table courriels_a_confirmer is
  'Une adresse de secours en attente de sa preuve. Fermee a tous les clients.';

-- --- La garde, reprise mot pour mot de 0078, plus l'adresse -----------------

create or replace function profiles_guard() returns trigger as $$
begin
  if tg_op = 'INSERT' then
    if new.role = 'ADMIN' then
      raise exception 'Le role ADMIN ne se pose pas depuis le client.';
    end if;
    if new.suspended or new.phone_verified then
      raise exception 'Suspension et verification relevent du back-office.';
    end if;
    -- Un compte nait gratuit : la formule vient d'un paiement constate.
    if (new.plan is not null and new.plan <> 'FREE')
       or new.plan_renews_at is not null then
      raise exception 'Une formule ne se pose pas a la creation du compte.';
    end if;
    -- Et il nait maintenant : une date choisie par le client deciderait de
    -- la duree de son propre essai.
    new.created_at := now();
    -- L'adresse de secours ouvre le compte : elle ne nait pas d'une saisie,
    -- elle nait d'un code recu et recopie (0081).
    new.email := null;
    new.courriel_confirme_le := null;
    return new;
  end if;

  if new.role is distinct from old.role then
    raise exception 'Le role d''un compte ne se change pas depuis le client.';
  end if;
  if new.suspended is distinct from old.suspended then
    raise exception 'La suspension d''un compte releve du back-office.';
  end if;
  if new.phone_verified is distinct from old.phone_verified then
    raise exception 'La verification d''un numero releve du back-office.';
  end if;
  if new.plan is distinct from old.plan
     or new.plan_renews_at is distinct from old.plan_renews_at then
    raise exception 'La formule d''un compte vient d''un paiement, pas du client.';
  end if;
  if new.created_at is distinct from old.created_at then
    raise exception 'La date de creation d''un compte ne se reecrit pas.';
  end if;
  -- Poser son adresse sans la prouver, puis « mot de passe oublie » : une
  -- minute sur un telephone prete suffirait a garder le compte (0081).
  if new.email is distinct from old.email
     or new.courriel_confirme_le is distinct from old.courriel_confirme_le then
    raise exception 'L''adresse de secours se confirme par un code.';
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke all on function profiles_guard() from public;
revoke all on function profiles_guard() from anon;
revoke all on function profiles_guard() from authenticated;
