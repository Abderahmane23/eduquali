-- Les fonctions de la migration 0042 se ferment vraiment (24/10).
--
-- --- Ce qui a ete constate sur la base en service -------------------------
--
-- La migration 0042 ecrivait :
--
--     revoke all on function compter_partage(text) from public;
--     grant execute on function compter_partage(text) to service_role;
--
-- Sonde avec la **cle publique** — celle que tout visiteur recoit dans le
-- bundle du site — apres son application :
--
--     POST /rest/v1/rpc/compter_partage  ->  200, null
--
-- Elle repondait. N'importe qui pouvait donc gonfler le compteur de partages
-- de n'importe quel cours, et ce compteur nourrit le classement du catalogue.
--
-- --- Pourquoi `revoke from public` ne suffit pas -------------------------
--
-- Supabase accorde par defaut l'execution de toute fonction nouvelle du
-- schema `public` aux roles **nommes** `anon` et `authenticated`. Retirer le
-- droit de `PUBLIC` ne retire pas un droit accorde nominativement : ce sont
-- deux choses differentes, et la premiere n'implique pas la seconde.
--
-- La migration 0037 le savait et le faisait — ses sept fonctions sont
-- revoquees de `public`, de `anon` **et** de `authenticated`, et la sonde du
-- 24/10 confirme qu'elles sont bien fermees. 0042 citait ce precedent et n'en
-- a repris que la premiere ligne.
--
-- --- Les trois declencheurs aussi ----------------------------------------
--
-- `compter_vue`, `compter_j_aime` et `compter_question` sont des fonctions de
-- declencheur : appelees directement, Postgres refuse de lui-meme — « trigger
-- functions can only be called as triggers ». Elles ne sont donc pas une
-- faille.
--
-- On les ferme quand meme, parce que la regle doit etre sans exception pour
-- etre verifiable : `fonctions-fermees.test.ts` lit les migrations et exige
-- que toute fonction `security definer` soit revoquee des trois roles. Une
-- exception « sauf les declencheurs » demanderait de savoir lesquelles le
-- sont, et c'est exactement le genre de nuance qui laisse passer la suivante.

do $$
declare
  cible text;
  signatures text[] := array[
    -- Celle dont l'ouverture a ete constatee depuis le navigateur.
    'compter_partage(text)',
    -- Les trois declencheurs, par principe.
    'compter_vue()',
    'compter_j_aime()',
    'compter_question()'
  ];
begin
  foreach cible in array signatures loop
    -- `to_regprocedure` rend NULL pour une signature inconnue au lieu de
    -- lever : une migration 0042 non posee ne fait pas echouer ce fichier a
    -- mi-course, et il reste rejouable autant de fois qu'il le faut. C'est la
    -- lecon de 0037, qui s'etait arretee sur `crediter_points`.
    if to_regprocedure(cible) is null then
      raise notice 'absente, passee : %', cible;
      continue;
    end if;

    execute format('revoke all on function %s from public', cible);
    execute format('revoke all on function %s from anon', cible);
    execute format('revoke all on function %s from authenticated', cible);
  end loop;

  -- Le Worker, et lui seul. `compter_partage` a un appelant ; les trois
  -- autres n'en ont aucun — un declencheur les execute avec les droits de
  -- leur proprietaire, sans passer par un grant.
  if to_regprocedure('compter_partage(text)') is not null then
    execute 'grant execute on function compter_partage(text) to service_role';
  end if;
end $$;

-- --- Dix, et non quatre --------------------------------------------------
--
-- L'epreuve ecrite pour attraper mon oubli — `fonctions-fermees.test.ts` — en
-- a trouve **dix**. Les sept de 0037 sont bien fermees des trois roles, et la
-- sonde du 24/10 le confirme ; celles-ci sont nees apres, ou lui ont echappe.
--
-- La question de 0037, pour chacune : **qui l'appelle ?**
--
--     accorder_points_bienvenue    declencheur
--     accorder_points_checkpoint   declencheur
--     accorder_points_presence     declencheur
--     profiles_guard               declencheur
--     ai_cout_du_mois              le Worker, et lui seul
--     revenus_enseignant           le Worker, et lui seul
--     refuser_lot                  le Worker, et lui seul
--     claim_session_seat           le Worker, et lui seul
--     release_session_seat         le Worker, et lui seul
--     enregistrer_affichage        le Worker, et lui seul
--
-- Aucun client ne les appelle : les seules mentions dans le site et dans
-- l'application sont des commentaires et des epreuves qui lisent les
-- migrations. Les fermer ne casse donc aucun appelant existant.
--
-- --- Celles qui comptent vraiment ---------------------------------------
--
-- `claim_session_seat` et `release_session_seat` prennent une seance et une
-- place : ouvertes, on reserve ou on libere la place de quelqu'un d'autre sur
-- un cours paye. C'est la plus grave des dix.
--
-- `revenus_enseignant` rend ce qu'un professeur a gagne. `ai_cout_du_mois`
-- rend ce que l'assistant coute. `enregistrer_affichage` gonfle le compteur
-- qu'un etablissement achete. `refuser_lot` rend des points et remet un lot
-- en stock.
--
-- Les quatre declencheurs ne sont pas une faille : appeles directement,
-- Postgres refuse de lui-meme. Ils sont fermes pour que la regle reste sans
-- exception, donc verifiable.

do $$
declare
  cible text;
  -- Celles que le Worker appelle : revoquees, puis accordees a `service_role`.
  duWorker text[] := array[
    'ai_cout_du_mois()',
    'revenus_enseignant(text)',
    'refuser_lot(text, text)',
    'claim_session_seat(text)',
    'release_session_seat(text)',
    'enregistrer_affichage(text)'
  ];
  -- Celles qu'un declencheur execute : revoquees, et pas accordees.
  declencheurs text[] := array[
    'accorder_points_bienvenue()',
    'accorder_points_checkpoint()',
    'accorder_points_presence()',
    'profiles_guard()'
  ];
begin
  foreach cible in array duWorker || declencheurs loop
    if to_regprocedure(cible) is null then
      raise notice 'absente, passee : %', cible;
      continue;
    end if;
    execute format('revoke all on function %s from public', cible);
    execute format('revoke all on function %s from anon', cible);
    execute format('revoke all on function %s from authenticated', cible);
  end loop;

  foreach cible in array duWorker loop
    if to_regprocedure(cible) is not null then
      execute format('grant execute on function %s to service_role', cible);
    end if;
  end loop;
end $$;
