-- =========================================================================
-- 0068 — Retirer un quiz du catalogue, ou le supprimer
-- =========================================================================
--
-- Demande du 15/11 : « the creator of a quiz can edit, delete it […] he
-- should be able to push it or remove it ».
--
-- « Pousser » existait deja : `publier_quiz` met le statut a PUBLISHED, sans
-- condition sur l'etat de depart, donc elle sert aussi bien a publier un
-- brouillon qu'a remettre en ligne un quiz retire. Il manquait les deux
-- autres portes.
--
-- --- Retirer n'est pas supprimer -----------------------------------------
--
-- La colonne `status` porte deja trois valeurs : DRAFT, PUBLISHED, HIDDEN.
-- HIDDEN n'etait ecrit par personne — aucune fonction ne l'y mettait. C'est
-- exactement « remove it » : le quiz quitte le catalogue (`quiz_catalogue`
-- ne rend que PUBLISHED), ses etapes restent, ses resultats restent, et un
-- `publier_quiz` le remet en ligne tel quel.
--
-- --- Pourquoi un quiz deja passe ne se supprime pas ---------------------
--
-- `quiz_attempts.quiz_id references quizzes (id) on delete cascade`.
--
-- Supprimer un quiz efface donc, sans un mot, toutes les tentatives qui s'y
-- rattachent — c'est-a-dire la note de chaque eleve qui l'a passe. Ce sont
-- les seules traces qu'un professeur ait de ce que sa classe a repondu : la
-- correction est `stable` et ne garde rien, et c'est precisement pour cela
-- que 0066 a cree cette table il y a une semaine.
--
-- La regle est donc : tant qu'une tentative existe, la suppression est
-- refusee et le retrait est propose a la place. Un brouillon, ou un quiz
-- publie que personne n'a ouvert, se supprime sans rien detruire.
--
-- Ce n'est pas une precaution abstraite. Le geste qui detruit est a un clic
-- de celui qui range, les deux se disent « enlever ce quiz » dans la tete de
-- celui qui le fait, et rien a l'ecran ne distingue un quiz passe par trente
-- eleves d'un quiz passe par personne.
--
-- Le refus porte le code `P0001` : la route le traduit en 409, et dit
-- combien d'eleves l'ont passe. Un nombre repond a la question suivante
-- — « est-ce que je peux le jeter ? » — mieux qu'une phrase.

begin;

-- --- Retirer du catalogue -------------------------------------------------

create or replace function retirer_quiz(p_quiz text, p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1
      from quizzes q
      join teachers t on t.id = q.teacher_id
     where q.id = p_quiz
       and t.user_id = p_user
  ) then
    raise exception 'quiz inaccessible' using errcode = '42501';
  end if;

  -- Sans condition sur l'etat de depart, et a dessein : retirer un brouillon
  -- revient a le ranger, et refuser au motif qu'il n'etait pas en ligne
  -- obligerait l'appelant a connaitre un etat qu'il ne regarde pas.
  update quizzes
     set status = 'HIDDEN',
         updated_at = now()
   where id = p_quiz;

  return jsonb_build_object('quizId', p_quiz, 'status', 'HIDDEN');
end;
$$;

comment on function retirer_quiz(text, uuid) is
  'Sort un quiz du catalogue sans rien detruire : etapes et tentatives '
  'restent, et publier_quiz le remet en ligne. C''est la seule fonction qui '
  'ecrive HIDDEN.';

revoke all on function retirer_quiz(text, uuid) from public;
revoke all on function retirer_quiz(text, uuid) from anon;
revoke all on function retirer_quiz(text, uuid) from authenticated;

-- --- Supprimer ------------------------------------------------------------

create or replace function supprimer_quiz(p_quiz text, p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_eleves integer;
begin
  if not exists (
    select 1
      from quizzes q
      join teachers t on t.id = q.teacher_id
     where q.id = p_quiz
       and t.user_id = p_user
  ) then
    raise exception 'quiz inaccessible' using errcode = '42501';
  end if;

  -- Des eleves distincts, et non des lignes : une tentative vit par etape,
  -- et « 24 tentatives » pour huit eleves sur trois etapes ne veut rien dire
  -- a qui lit le message.
  select count(distinct user_id) into v_eleves
    from quiz_attempts
   where quiz_id = p_quiz;

  if v_eleves > 0 then
    raise exception 'quiz deja passe par % eleve(s)', v_eleves
      using errcode = 'P0001';
  end if;

  -- Les etapes et les reponses partent par cascade (0062), et il n'y a
  -- aucune tentative a ce point.
  delete from quizzes where id = p_quiz;

  return jsonb_build_object('quizId', p_quiz, 'supprime', true);
end;
$$;

comment on function supprimer_quiz(text, uuid) is
  'Supprime un quiz que personne n''a passe. Refuse (P0001) des qu''une '
  'tentative existe : la cascade effacerait la note de chaque eleve, et '
  'retirer_quiz fait ce qu''on voulait dans ce cas.';

revoke all on function supprimer_quiz(text, uuid) from public;
revoke all on function supprimer_quiz(text, uuid) from anon;
revoke all on function supprimer_quiz(text, uuid) from authenticated;

commit;
