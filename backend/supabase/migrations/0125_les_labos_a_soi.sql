-- 0125 — Les labos à soi, et les labos joints aux cours vidéo (28/12, lot 3).
--
-- Décision du propriétaire : dans le Studio IA, le professeur part d'un de nos
-- labos comme modèle, décrit son contenu, et l'IA écrit l'animation. Un labo
-- est compris dans chaque mois d'abonnement Studio ; chaque labo de plus coûte
-- 50 000 GNF. L'équipe le valide avant qu'un élève le voie.
--
-- L'animation est du HTML écrit par un modèle : elle ne s'affiche que dans un
-- cadre isolé (`sandbox` sans `allow-same-origin`), sans accès au compte.

begin;

-- 1. Les labos à soi.
create table if not exists labos_perso (
  id          text primary key default gen_random_uuid()::text,
  owner_id    uuid not null references profiles (id) on delete cascade,
  titre       text not null check (char_length(titre) between 3 and 120),
  modele      text not null check (modele ~ '^[a-z]{2,20}$'),
  consigne    jsonb not null,
  html        text not null check (char_length(html) <= 200000),
  statut      text not null default 'BROUILLON'
                check (statut in ('BROUILLON', 'A_VALIDER', 'VALIDE', 'REFUSE')),
  motif       text,
  -- Compris dans le mois d'abonnement, ou payé par un crédit.
  compris     boolean not null default false,
  valide_par  uuid references profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists labos_perso_owner on labos_perso (owner_id, created_at desc);
create index if not exists labos_perso_statut on labos_perso (statut, created_at);

alter table labos_perso enable row level security;

drop policy if exists "labos perso : les siens" on labos_perso;
create policy "labos perso : les siens" on labos_perso
  for select using (owner_id = auth.uid());

-- Un labo validé se lit par tous : il est joint à des cours.
drop policy if exists "labos perso : validés" on labos_perso;
create policy "labos perso : validés" on labos_perso
  for select using (statut = 'VALIDE');

grant select on labos_perso to authenticated, anon;

comment on table labos_perso is
  'Les labos créés par un professeur avec le Studio IA (0125). Le HTML ne s''affiche que dans un cadre isolé ; un élève ne voit que les VALIDE.';

-- 2. Les crédits de labo achetés, sur l'abonnement Studio.
alter table studio_abonnements
  add column if not exists labos_credits integer not null default 0 check (labos_credits >= 0);

-- 3. Un labo de plus s'achète par le circuit des formules (plan LABO).
do $$
declare
  c text;
begin
  for c in
    select conname
      from pg_constraint
     where conrelid = 'plan_purchases'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) like '%STUDIO%'
  loop
    execute format('alter table plan_purchases drop constraint %I', c);
  end loop;
end $$;

alter table plan_purchases add constraint plan_purchases_plan_check
  check (plan in ('PRO', 'MASTER', 'STUDIO', 'LABO'));

-- 4. Un labo joint : un labo du site (`ohm`) ou un labo à soi (`perso:<id>`).
alter table live_courses drop constraint if exists live_courses_labo_forme;
alter table live_courses add constraint live_courses_labo_forme
  check (labo is null or labo ~ '^([a-z]{2,20}|perso:[0-9a-f-]{36})$');

alter table video_courses add column if not exists labo text;
alter table video_courses drop constraint if exists video_courses_labo_forme;
alter table video_courses add constraint video_courses_labo_forme
  check (labo is null or labo ~ '^([a-z]{2,20}|perso:[0-9a-f-]{36})$');

comment on column video_courses.labo is
  'L''exercice de labo joint au cours vidéo (0125) : un labo du site, ou perso:<id> pour un labo à soi.';

-- 5. L'activation : un achat LABO ajoute un crédit ; le reste ne change pas.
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

  if v_achat.plan = 'LABO' then
    insert into studio_abonnements (user_id, jusqua, labos_credits, updated_at)
    values (v_achat.user_id, now(), 1, now())
    on conflict (user_id) do update
      set labos_credits = studio_abonnements.labos_credits + 1,
          updated_at = now();
    return now();
  end if;

  if v_achat.plan = 'STUDIO' then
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

-- 6. Les clips courts (lot 3) se rangent avec les scripts du Studio.
do $$
declare
  c text;
begin
  for c in
    select conname
      from pg_constraint
     where conrelid = 'studio_creations'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) like '%SCRIPT%'
  loop
    execute format('alter table studio_creations drop constraint %I', c);
  end loop;
end $$;

alter table studio_creations add constraint studio_creations_kind_check
  check (kind in ('SCRIPT', 'CLIPS'));

-- 7. Prendre un crédit, d'un seul geste : deux créations simultanées ne
--    dépensent pas le même.
create or replace function prendre_credit_labo(p_user uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  touchees integer;
begin
  update studio_abonnements
     set labos_credits = labos_credits - 1,
         updated_at = now()
   where user_id = p_user
     and labos_credits > 0;
  get diagnostics touchees = row_count;
  return touchees > 0;
end;
$$;

revoke all on function prendre_credit_labo(uuid) from public;
revoke all on function prendre_credit_labo(uuid) from anon;
revoke all on function prendre_credit_labo(uuid) from authenticated;

commit;
