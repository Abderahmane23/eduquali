-- Deux regles tranchees le 17/12 (le proprietaire a laisse « carte blanche »).
--
-- 1. L'abonnement d'une ecole : la facture porte le vrai nombre d'eleves, un
--    renouvellement part de la fin de la periode en cours, et l'ajustement ne
--    vise que la periode en cours.
-- 2. Les quiz : la premiere reponse a une etape est celle qui compte.
--
-- Chaque fonction est la derniere version (0060, 0066), avec ces seuls changements.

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
  v_debut   timestamptz;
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
  -- Un renouvellement part de la fin de la periode en cours, pas d'aujourd'hui :
  -- les jours qui restaient ne sont plus payes deux fois (17/12).
  select greatest(now(), coalesce(max(finit_le), now())) into v_debut
    from institution_subscriptions
   where institution_id = p_institution
     and finit_le > now();
  v_fin     := v_debut + make_interval(days => v_jours);

  insert into institution_subscriptions
    (institution_id, formule, commence_le, finit_le, eleves, prix_unitaire, remise, montant_gnf)
  values
    (p_institution, p_formule, v_debut, v_fin, v_eleves, p_prix, v_remise, v_montant)
  returning id into v_ligne;

  insert into institution_invoices
    (institution_id, subscription_id, eleves, prix_unitaire, montant_gnf,
     motif, jours_factures, jours_periode)
  values
    -- Le vrai nombre d'eleves (17/12). « Au moins un » faisait croire a
    -- `facturer_ecole` qu'un eleve etait deja facture : le premier ajoute ne
    -- l'etait jamais.
    (p_institution, v_ligne, v_eleves, p_prix, v_montant,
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
     -- La periode EN COURS (17/12) : un renouvellement anticipe cree une
     -- periode future, sur laquelle le prorata depasserait 1.
     and commence_le <= now()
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

create or replace function repondre_etape(
  p_etape   text,
  p_cochees text[],
  p_user    uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_verdict jsonb;
  v_quiz    text;
begin
  select quiz_id into v_quiz from quiz_steps where id = p_etape;
  if v_quiz is null then
    raise exception 'etape inconnue' using errcode = '42704';
  end if;

  v_verdict := corriger_etape(p_etape, p_cochees);

  insert into quiz_attempts (quiz_id, step_id, user_id, juste)
  values (v_quiz, p_etape, p_user, (v_verdict->>'juste')::boolean)
  -- La PREMIERE reponse compte (17/12) : la correction est rendue a chaque
  -- envoi, et garder la derniere laissait lire la bonne reponse puis la
  -- renvoyer.
  on conflict (user_id, step_id) do nothing;

  return v_verdict;
end;
$$;

-- L'auteur d'une etape, et lui seul (17/12). La route de correction en a
-- besoin pour reserver l'« essai » au professeur qui a ecrit le quiz ; lire
-- `quiz_steps` sous la cle de service depuis une route est interdit (les
-- bonnes reponses n'en sortent jamais), d'ou cette fonction qui ne rend
-- qu'un identifiant.
create or replace function auteur_de_l_etape(p_etape text)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select q.teacher_id
    from quiz_steps s
    join quizzes q on q.id = s.quiz_id
   where s.id = p_etape;
$$;

revoke all on function auteur_de_l_etape(text) from public;
revoke all on function auteur_de_l_etape(text) from anon;
revoke all on function auteur_de_l_etape(text) from authenticated;
