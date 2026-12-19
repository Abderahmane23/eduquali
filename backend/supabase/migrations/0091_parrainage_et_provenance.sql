-- Le parrainage, la provenance des inscrits et les témoignages (19/12).
--
-- Tirés de la revue marketing du 19/12, transformés en fonctions du produit :
--
--   * chaque compte a un code de parrainage, et chaque école un code
--     d'inscription, à partager par WhatsApp, Facebook ou TikTok ;
--   * un compte neuf garde d'où il vient (`provenance`) et qui l'a invité ;
--     celui qui invite gagne des points quand l'ami s'inscrit ;
--   * une école reçoit des témoignages écrits par de vraies personnes, et
--     ne les publie qu'avec leur accord. Rien n'est jamais inventé.
--
-- Le lien se pose côté serveur, par `lier_parrainage`, et une seule fois :
-- un client qui écrirait lui-même son parrain choisirait qui gagne.

begin;

-- --- 1. Les codes -------------------------------------------------------------
alter table profiles add column if not exists code_parrainage text unique;
alter table profiles add column if not exists parraine_par uuid
  references profiles (id) on delete set null;
alter table profiles add column if not exists provenance text
  check (provenance is null or char_length(provenance) <= 40);
alter table profiles add column if not exists ecole_d_origine text
  references institutions (id) on delete set null;

-- Onze anciens numeros ne respectent pas « neuf chiffres » (voir 0064) : la
-- contrainte est `not valid`, mais toute ligne modifiee est reverifiee. On la
-- retire le temps de poser les codes, puis on la remet a l'identique.
alter table profiles drop constraint if exists profiles_phone_national;

update profiles
   set code_parrainage = upper(substr(replace(id::text, '-', ''), 1, 8))
 where code_parrainage is null;

alter table profiles
  add constraint profiles_phone_national
  check (phone ~ '^[0-9]{9}$')
  not valid;

comment on constraint profiles_phone_national on profiles is
  'Neuf chiffres, sans indicatif ni separateur. L''affichage ajoute « +224 » '
  'et les espaces ; la colonne ne porte que les chiffres.';

create or replace function poser_code_parrainage() returns trigger
  language plpgsql
  set search_path = public, pg_temp
as $$
begin
  if new.code_parrainage is null then
    new.code_parrainage := upper(substr(replace(new.id::text, '-', ''), 1, 8));
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_code_parrainage on profiles;
create trigger profiles_code_parrainage
  before insert on profiles
  for each row execute function poser_code_parrainage();

alter table institutions add column if not exists code_inscription text unique;

update institutions
   set code_inscription = upper(substr(md5(id), 1, 8))
 where code_inscription is null;

create or replace function poser_code_inscription() returns trigger
  language plpgsql
  set search_path = public, pg_temp
as $$
begin
  if new.code_inscription is null then
    new.code_inscription := upper(substr(md5(new.id), 1, 8));
  end if;
  return new;
end;
$$;

drop trigger if exists institutions_code_inscription on institutions;
create trigger institutions_code_inscription
  before insert on institutions
  for each row execute function poser_code_inscription();

-- --- 2. Lier un compte neuf, une fois ----------------------------------------
--
-- Rend ce qui s'est passé, pour que le Worker le dise : PARRAIN, ECOLE,
-- SANS_CODE, INCONNU, SOI_MEME, TROP_TARD. Le parrain gagne 100 points,
-- une fois par compte invité (`crediter_points` refuse une référence vue).
create or replace function lier_parrainage(
  p_compte uuid,
  p_code text,
  p_provenance text
) returns text
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  deja uuid;
  cree timestamptz;
  parrain uuid;
  ecole text;
  code text := upper(btrim(coalesce(p_code, '')));
begin
  select parraine_par, created_at into deja, cree from profiles where id = p_compte;
  -- Deux jours : le lien se pose à l'inscription, pas un mois plus tard.
  if cree is null or cree < now() - interval '2 days' then
    return 'TROP_TARD';
  end if;

  update profiles
     set provenance = coalesce(provenance, nullif(left(btrim(coalesce(p_provenance, '')), 40), ''))
   where id = p_compte;

  if code = '' or deja is not null then
    return 'SANS_CODE';
  end if;

  select id into parrain from profiles where code_parrainage = code;
  if parrain is null then
    select id into ecole from institutions where code_inscription = code;
    if ecole is not null then
      update profiles set ecole_d_origine = ecole
       where id = p_compte and ecole_d_origine is null;
      return 'ECOLE';
    end if;
    return 'INCONNU';
  end if;

  if parrain = p_compte then
    return 'SOI_MEME';
  end if;

  update profiles set parraine_par = parrain where id = p_compte;
  perform crediter_points(parrain, 100, 'Ami invité', 'parrainage:' || p_compte);
  return 'PARRAIN';
end;
$$;

revoke all on function lier_parrainage(uuid, text, text) from public;
revoke all on function lier_parrainage(uuid, text, text) from anon;
revoke all on function lier_parrainage(uuid, text, text) from authenticated;

-- --- 3. Les témoignages ----------------------------------------------------------
create table if not exists temoignages (
  id                 text primary key default gen_random_uuid()::text,
  auteur_id          uuid not null references profiles (id) on delete cascade,
  institution_id     text references institutions (id) on delete cascade,
  texte              text not null check (char_length(btrim(texte)) between 20 and 1200),
  nom_affiche        text check (nom_affiche is null or char_length(nom_affiche) <= 80),
  -- Sans accord, un témoignage reste dans la base : il ne paraît nulle part.
  accord_publication boolean not null default false,
  statut             text not null default 'RECU'
                       check (statut in ('RECU', 'PUBLIE', 'REFUSE')),
  cree_le            timestamptz not null default now()
);

alter table temoignages enable row level security;

drop policy if exists "temoignages : chacun lit les siens" on temoignages;
create policy "temoignages : chacun lit les siens" on temoignages
  for select using (auteur_id = auth.uid());

commit;
