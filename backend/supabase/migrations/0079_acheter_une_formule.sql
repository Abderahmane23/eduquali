-- ===========================================================================
-- Acheter une formule
-- ===========================================================================
--
-- --- Ce qui manquait, et depuis quand ------------------------------------
--
-- `profiles.plan` et `plan_renews_at` existent depuis 0034, dont le
-- commentaire le dit sans detour : « rien ne les ecrit encore ». Rien ne les
-- a ecrites depuis. `POST /purchases` n'achete qu'un cours video, le webhook
-- de l'encaisseur ne touche que `course_purchases`, et `pending_plan` — la
-- formule choisie a l'inscription — n'est relue par personne.
--
-- Aucun compte ne pouvait donc devenir payant. Les soixante jours d'essai
-- menaient a un mur sans porte : meme avec tous les ecrans de relance, la
-- personne qui voulait payer n'avait rien a quoi dire oui.
--
-- --- Pourquoi une table a elle, et pas une colonne de plus ---------------
--
-- Un achat de formule a sa propre vie — demande, en attente, paye, echoue —
-- et il se repete tous les mois. Le ranger dans `course_purchases` avec un
-- cours nul ferait deux objets dans une table dont chaque ligne compte au
-- revenu d'un professeur : une formule vendue apparaitrait comme une vente
-- de cours sans cours.
--
-- --- Trente jours, et non « jusqu'a la fin du mois » ---------------------
--
-- L'encaisseur n'offre pas de prelevement recurrent : une formule est un
-- achat de trente jours a refaire. Renouveler AVANT l'echeance prolonge a
-- partir de l'echeance, et non d'aujourd'hui — sinon payer en avance ferait
-- perdre les jours restants, et personne ne paierait en avance.
-- ===========================================================================

create table if not exists plan_purchases (
  id          text primary key default gen_random_uuid()::text,
  user_id     uuid not null references profiles (id) on delete cascade,

  -- Ce qui est vendu. `FREE` ne s'achete pas.
  plan        text not null check (plan in ('PRO', 'MASTER')),

  -- Le prix au moment de l'achat, en francs guineens entiers. Recopie et non
  -- relu : une formule qui change de prix ne doit pas reecrire ce que
  -- quelqu'un a paye le mois dernier.
  amount      integer not null check (amount > 0),

  -- La duree achetee. Une colonne, parce qu'elle changera le jour ou un
  -- trimestre sera vendu — et que la deduire du prix serait la deviner.
  jours       integer not null default 30 check (jours between 1 and 366),

  status      text not null default 'PENDING'
                check (status in ('PENDING', 'PAID', 'FAILED', 'CANCELLED')),

  provider          text,
  provider_ref      text,
  provider_method   text,
  provider_fees     numeric,
  provider_received numeric,
  payer_identifier  text,
  paid_at           timestamptz,

  -- Quand la formule a ete posee sur le compte. Nul tant qu'elle ne l'est
  -- pas : c'est ce qui rend `activer_formule` rejouable sans doubler.
  applique_le timestamptz,

  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists plan_purchases_compte_idx
  on plan_purchases (user_id, created_at desc);

-- Le rapprochement par la reference de l'encaisseur, quand la notre manque.
create index if not exists plan_purchases_reference_idx
  on plan_purchases (provider_ref)
  where provider_ref is not null;

comment on table plan_purchases is
  'Un achat de formule : trente jours de Decouverte ou d''Illimite. Ecrit '
  'par le Worker seul ; la formule elle-meme se pose par `activer_formule`.';

-- --- Qui lit, qui ecrit ----------------------------------------------------
--
-- Chacun lit les siens. Personne n'ecrit depuis un client : un achat qu'on
-- pourrait s'inserer `PAID` serait une formule gratuite, et c'est le Worker
-- qui cree la demande, puis le webhook de l'encaisseur qui la constate.

alter table plan_purchases enable row level security;

drop policy if exists "achat de formule : les siens" on plan_purchases;
create policy "achat de formule : les siens" on plan_purchases
  for select to authenticated
  using (user_id = auth.uid());

revoke insert, update, delete on plan_purchases from anon;
revoke insert, update, delete on plan_purchases from authenticated;

-- --- Poser la formule sur le compte ---------------------------------------
--
-- Une seule instruction decide et ecrit, sous verrou de ligne : le webhook de
-- l'encaisseur arrive parfois deux fois, et deux activations feraient
-- soixante jours pour un paiement. `applique_le` tient l'unicite — la seconde
-- fois, l'`update` de l'achat ne trouve plus rien et la fonction rend `null`.
--
-- Elle ne croit pas son appelant : c'est le STATUT en base qui dit si l'achat
-- est paye, pas un argument.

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
  -- On prend l'achat s'il est paye et pas encore applique, et on le marque
  -- dans le meme geste. Rejouee, cette ligne ne rend plus rien.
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

  -- Renouveler en avance prolonge a partir de l'echeance : payer tot ne doit
  -- pas faire perdre les jours qui restaient. Une formule deja echue, ou une
  -- formule differente, repart d'aujourd'hui.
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

  -- Cette ecriture traverse `profiles_guard` : la fonction est appelee par le
  -- Worker sous la cle de service, que `appelant_de_service()` reconnait.
  update profiles
     set plan = v_achat.plan,
         plan_renews_at = v_fin,
         -- L'intention de l'inscription est satisfaite : la garder ferait
         -- reproposer une formule deja prise.
         pending_plan = null,
         updated_at = now()
   where id = v_achat.user_id;

  return v_fin;
end;
$$;

comment on function activer_formule(text) is
  'Pose la formule d''un achat PAID sur le compte, une seule fois. Rend la '
  'nouvelle echeance, ou null si l''achat n''est pas paye ou deja applique. '
  'Renouveler avant l''echeance prolonge a partir d''elle.';

-- Fermee aux trois roles clients : elle prend un identifiant d'achat et ecrit
-- une formule. Ouverte, n'importe qui activerait n'importe quel achat paye.
revoke all on function activer_formule(text) from public;
revoke all on function activer_formule(text) from anon;
revoke all on function activer_formule(text) from authenticated;
