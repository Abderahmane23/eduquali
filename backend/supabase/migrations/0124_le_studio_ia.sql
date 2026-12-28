-- 0124 — Le Studio IA du professeur (28/12).
--
-- Décision du propriétaire : un onglet « Studio IA » où le professeur écrit
-- un cours, le script d'un cours vidéo ou un quiz avec l'IA. Ouvert à tous ;
-- créer demande l'abonnement Studio, 300 000 GNF par mois et par professeur.
--
-- L'abonnement passe par le même circuit que les formules : un achat
-- `plan_purchases` (plan STUDIO), payé par mobile money, posé par
-- `activer_formule` quand le webhook le dit payé. Son échéance vit dans sa
-- propre table, et non sur `profiles` : la garde des profils protège ses
-- colonnes une à une, et une colonne de plus y aurait échappé.

begin;

-- 1. Le plan STUDIO devient achetable. La contrainte d'origine (0079) est
--    retrouvée par sa définition : son nom n'a jamais été écrit.
do $$
declare
  c text;
begin
  for c in
    select conname
      from pg_constraint
     where conrelid = 'plan_purchases'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) like '%PRO%MASTER%'
  loop
    execute format('alter table plan_purchases drop constraint %I', c);
  end loop;
end $$;

alter table plan_purchases add constraint plan_purchases_plan_check
  check (plan in ('PRO', 'MASTER', 'STUDIO'));

-- 2. L'échéance du Studio, une ligne par professeur. Écrite par le serveur
--    seul ; le professeur lit la sienne.
create table if not exists studio_abonnements (
  user_id    uuid primary key references profiles (id) on delete cascade,
  jusqua     timestamptz not null,
  updated_at timestamptz not null default now()
);

alter table studio_abonnements enable row level security;

drop policy if exists "studio : le sien" on studio_abonnements;
create policy "studio : le sien" on studio_abonnements
  for select using (user_id = auth.uid());

comment on table studio_abonnements is
  'L''abonnement Studio IA d''un professeur (0124) : actif tant que `jusqua` est dans le futur. Écrit par activer_formule.';

-- 3. Les scripts de cours vidéo produits par le Studio. Les cours vont dans
--    `ai_courses`, les quiz dans `quizzes` ; un script n'avait pas de place.
create table if not exists studio_creations (
  id         text primary key default gen_random_uuid()::text,
  owner_id   uuid not null references profiles (id) on delete cascade,
  kind       text not null check (kind in ('SCRIPT')),
  titre      text not null check (char_length(titre) between 1 and 200),
  contenu    jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists studio_creations_owner
  on studio_creations (owner_id, created_at desc);

alter table studio_creations enable row level security;

drop policy if exists "studio : ses créations" on studio_creations;
create policy "studio : ses créations" on studio_creations
  for select using (owner_id = auth.uid());

-- 4. L'activation : le Studio prolonge son échéance, les autres formules
--    gardent leur chemin d'avant (0079), à l'identique.
create or replace function activer_formule(p_achat text)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_achat   plan_purchases%rowtype;
  v_fin     timestamptz;
begin
  update plan_purchases
     set applique_le = now(),
         updated_at = now()
   where id = p_achat
     and status = 'PAID'
     and applique_le is null
  returning * into v_achat;

  if not found then
    return null;
  end if;

  if v_achat.plan = 'STUDIO' then
    -- Renouveler en avance prolonge à partir de l'échéance.
    select greatest(coalesce(s.jusqua, now()), now()) + make_interval(days => v_achat.jours)
      into v_fin
      from (select 1) x
      left join studio_abonnements s on s.user_id = v_achat.user_id;

    insert into studio_abonnements (user_id, jusqua, updated_at)
    values (v_achat.user_id, v_fin, now())
    on conflict (user_id) do update
      set jusqua = excluded.jusqua,
          updated_at = now();

    return v_fin;
  end if;

  select case
           when p.plan = v_achat.plan
                and p.plan_renews_at is not null
                and p.plan_renews_at > now()
             then p.plan_renews_at
           else now()
         end + make_interval(days => v_achat.jours)
    into v_fin
    from profiles p
   where p.id = v_achat.user_id;

  update profiles
     set plan = v_achat.plan,
         plan_renews_at = v_fin,
         pending_plan = null,
         updated_at = now()
   where id = v_achat.user_id;

  return v_fin;
end;
$$;

revoke all on function activer_formule(text) from public;
revoke all on function activer_formule(text) from anon;
revoke all on function activer_formule(text) from authenticated;

grant select on studio_abonnements to authenticated;
grant select on studio_creations to authenticated;

commit;
