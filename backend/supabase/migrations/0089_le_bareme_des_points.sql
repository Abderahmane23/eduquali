-- Le barème des points, et le classement des élèves (19/12).
--
-- --- La décision ------------------------------------------------------------
--
-- Le propriétaire, le 19/12 : « 100 points à la création du compte, 80 pour
-- un quiz terminé, 100 pour la participation à un cours, 200 pour un cours
-- acheté ». Le classement montre les vrais comptes élèves.
--
--   * création du compte : 100, déjà accordés par `profiles_bienvenue` (0023) ;
--   * séance en direct suivie : 100, une fois par séance — elle rapportait un
--     point par tranche de cinq minutes ;
--   * quiz terminé : 80, une fois par quiz, quand chaque étape a sa réponse ;
--   * cours acheté : 200, au paiement, et seulement pour un cours payant.
--
-- --- Pourquoi des déclencheurs ------------------------------------------------
--
-- Comme les gains de 0023 : la ligne qui prouve le geste — la présence, la
-- réponse, le paiement — est aussi celle qui le récompense. Un gain écrit par
-- le Worker à côté pourrait manquer le jour où une autre route écrit la même
-- ligne. `crediter_points` refuse une référence déjà vue : un geste rejoué ne
-- paie pas deux fois.

begin;

-- --- 1. La séance suivie : 100 points, une fois ------------------------------
--
-- Le professeur de la séance a aussi sa ligne de présence, sans place payée
-- (`enrolment_id` nul) : il ne gagne rien à donner son propre cours.
create or replace function accorder_points_presence() returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
begin
  if new.enrolment_id is null or coalesce(new.minutes, 0) <= 0 then
    return new;
  end if;
  perform crediter_points(
    new.user_id,
    100,
    'Séance en direct suivie',
    'seance:' || new.session_id || ':' || new.user_id
  );
  return new;
end;
$$;

-- --- 2. Le quiz terminé : 80 points, une fois par quiz ----------------------
create or replace function accorder_points_quiz() returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  etapes integer;
  repondues integer;
begin
  select count(*) into etapes from quiz_steps where quiz_id = new.quiz_id;
  select count(*) into repondues
    from quiz_attempts
   where quiz_id = new.quiz_id and user_id = new.user_id;
  if etapes > 0 and repondues >= etapes then
    perform crediter_points(
      new.user_id,
      80,
      'Quiz terminé',
      'quiz:' || new.quiz_id || ':' || new.user_id
    );
  end if;
  return new;
end;
$$;

drop trigger if exists quiz_points on quiz_attempts;
create trigger quiz_points
  after insert on quiz_attempts
  for each row execute function accorder_points_quiz();

-- --- 3. Le cours acheté : 200 points, au paiement ---------------------------
--
-- Un cours offert (prix zéro) ne rapporte rien : sinon s'« acheter » tous les
-- cours gratuits vaudrait 200 points chacun.
create or replace function accorder_points_achat() returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  acheteur uuid;
begin
  select s.user_id into acheteur from students s where s.id = new.student_id;
  perform crediter_points(acheteur, 200, 'Cours acheté', 'achat:' || new.id);
  return new;
end;
$$;

drop trigger if exists achat_points on course_purchases;
create trigger achat_points
  after insert or update of status on course_purchases
  for each row
  when (new.status = 'PAID' and new.amount > 0)
  execute function accorder_points_achat();

-- --- 4. Le classement des élèves ----------------------------------------------
--
-- Les vrais comptes élèves, par points. Le prénom et l'initiale du nom
-- seulement : beaucoup sont mineurs, et le classement se lit par tous.
-- Ex aequo : même rang (`rank`), et le plus ancien compte passe devant.
create or replace function classement_eleves(limite integer default 20)
  returns table (
    rang integer,
    user_id uuid,
    prenom text,
    initiale text,
    points integer
  )
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select (rank() over (order by b.balance desc))::integer as rang,
         p.id as user_id,
         coalesce(nullif(btrim(p.first_name), ''), 'Élève') as prenom,
         left(coalesce(btrim(p.last_name), ''), 1) as initiale,
         b.balance as points
    from point_balances b
    join profiles p on p.id = b.owner_id
   where p.role = 'STUDENT'
     and b.balance > 0
   order by b.balance desc, p.created_at asc
   limit greatest(1, least(coalesce(limite, 20), 100));
$$;

-- Le rang d'un élève, même hors des vingt premiers.
create or replace function rang_de_l_eleve(qui uuid)
  returns table (rang integer, points integer)
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  with moi as (
    select coalesce((select balance from point_balances where owner_id = qui), 0) as points
  )
  select (
           select count(*)::integer + 1
             from point_balances b
             join profiles p on p.id = b.owner_id
            where p.role = 'STUDENT' and b.balance > moi.points
         ) as rang,
         moi.points
    from moi;
$$;

-- Le Worker les appelle avec la clé de service ; personne d'autre.
revoke all on function classement_eleves(integer) from public;
revoke all on function classement_eleves(integer) from anon;
revoke all on function classement_eleves(integer) from authenticated;
revoke all on function rang_de_l_eleve(uuid) from public;
revoke all on function rang_de_l_eleve(uuid) from anon;
revoke all on function rang_de_l_eleve(uuid) from authenticated;
revoke all on function accorder_points_quiz() from public;
revoke all on function accorder_points_quiz() from anon;
revoke all on function accorder_points_quiz() from authenticated;
revoke all on function accorder_points_achat() from public;
revoke all on function accorder_points_achat() from anon;
revoke all on function accorder_points_achat() from authenticated;

commit;
