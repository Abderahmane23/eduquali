-- Un cours en direct peut porter un quiz (demande du 30/10).
--
-- =========================================================================
-- Pourquoi sur le COURS, et non sur la seance
-- =========================================================================
--
-- Demande : « while creating a direct course a teacher can attach a quizz if
-- one is available ».
--
-- C'est donc au moment de creer le cours, et un cours en direct porte des
-- seances recurrentes : « Maths 3e, mardi 18 h », generees chaque nuit par
-- `/live/sessions/generate`. La colonne va sur `live_courses`, et toutes ses
-- seances en heritent.
--
-- Sur `live_sessions`, il faudrait la reporter a chaque generation — donc le
-- generateur devrait la recopier, et la seance creee la nuit ou quelqu'un
-- change le quiz porterait l'ancien. Un etat recopie est un etat qui derive.
--
-- =========================================================================
-- `on delete set null`, et pas `cascade`
-- =========================================================================
--
-- Supprimer un quiz ne doit pas supprimer un cours en direct, ni ses seances,
-- ni les places que des familles ont payees. Le cours perd son quiz, et c'est
-- tout ce qui doit arriver.
--
-- C'est le genre de choix qui ne se remarque qu'une fois : un `cascade` ici
-- effacerait des seances reservees le jour ou un professeur nettoie ses
-- brouillons de quiz.
--
-- =========================================================================
-- ⚠ Ce fichier a ete tronque par accident, et reecrit
-- =========================================================================
--
-- Le 30/10, une de mes commandes l'a reduit a deux octets. Il etait **non
-- suivi par git** — ecrit le jour meme — donc rien ne pouvait le restaurer.
--
-- Il a ete reecrit depuis la version affichee dans l'editeur, puis **recoupe
-- avec la base** : `live_courses.quiz_id` y est, `attacher_quiz_au_direct`
-- repond `42501 cours inaccessible` sur un cours inexistant, et
-- `quiz_du_direct` n'existe pas. Le fichier et la base disent donc la meme
-- chose.
--
-- La lecon n'est pas « faire attention » : c'est qu'une migration neuve
-- merite d'etre versionnee le jour ou elle est ecrite. Un fichier suivi se
-- restaure ; celui-la ne se restaurait pas.

alter table live_courses
  add column if not exists quiz_id text
  references quizzes (id) on delete set null;

comment on column live_courses.quiz_id is
  'Le quiz attache a ce cours en direct, facultatif. Sur le cours et non la '
  'seance : les seances sont generees chaque nuit, et un etat recopie '
  'derive. `set null` parce que supprimer un quiz ne doit pas effacer des '
  'seances que des familles ont payees.';

-- Les cours qui en portent un, pour la lecture de la grille. Index partiel :
-- la majorite des cours n'en aura pas.
create index if not exists live_courses_quiz_idx
  on live_courses (quiz_id)
  where quiz_id is not null;

/*
 * Attacher un quiz a un cours en direct.
 *
 * --- Les deux refus, et pourquoi ils sont ICI -------------------------
 *
 * Une route pourrait verifier les deux choses avant d'ecrire. Elle le fait
 * d'ailleurs, pour rendre un message lisible. Mais la verification qui
 * COMPTE est celle-ci, parce qu'elle ne peut pas etre oubliee par un second
 * chemin d'ecriture — et il y en aura un : la modification d'un cours.
 *
 *   1. **le quiz est le sien.** Sans ce controle, un professeur attacherait
 *      le quiz de quelqu'un d'autre a son cours payant. Ce n'est pas une
 *      fuite de donnees — un quiz publie est public — c'est une
 *      appropriation : son cours annoncerait le travail d'un autre ;
 *
 *   2. **le quiz est PUBLIE.** Un brouillon attache serait annonce aux
 *      familles qui reservent, et `quiz_a_passer` ne rend que les quiz
 *      publies : elles verraient « Quiz introuvable » apres avoir paye une
 *      place. Le defaut ne se verrait qu'apres l'achat.
 */
create or replace function attacher_quiz_au_direct(
  p_cours text,
  p_user  uuid,
  p_quiz  text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prof text;
begin
  select t.id into v_prof
    from live_courses c
    join teachers t on t.id = c.teacher_id
   where c.id = p_cours
     and t.user_id = p_user;

  if v_prof is null then
    raise exception 'cours inaccessible' using errcode = '42501';
  end if;

  -- Detacher : on accepte le nul, c'est la facon de retirer un quiz.
  if p_quiz is null then
    update live_courses set quiz_id = null, updated_at = now()
     where id = p_cours;
    return jsonb_build_object('coursId', p_cours, 'quizId', null);
  end if;

  if not exists (
    select 1
      from quizzes q
     where q.id = p_quiz
       and q.teacher_id = v_prof
       and q.status = 'PUBLISHED'
  ) then
    /*
     * Un seul message pour les trois cas — pas le sien, pas publie,
     * inexistant.
     *
     * Les distinguer dirait a un professeur si tel identifiant de quiz
     * existe et a qui il appartient. C'est peu, mais c'est gratuit a eviter,
     * et la meme regle vaut deja pour l'invitation d'un professeur par une
     * ecole.
     */
    raise exception 'quiz indisponible' using errcode = '23503';
  end if;

  update live_courses
     set quiz_id = p_quiz,
         updated_at = now()
   where id = p_cours;

  return jsonb_build_object('coursId', p_cours, 'quizId', p_quiz);
end;
$$;

comment on function attacher_quiz_au_direct(text, uuid, text) is
  'Attache un quiz publie de son auteur a son cours en direct, ou le '
  'detache avec un nul. Les deux refus sont ici et non dans la route : un '
  'second chemin d''ecriture oublierait le controle, pas la fonction.';

revoke all on function attacher_quiz_au_direct(text, uuid, text) from public;
revoke all on function attacher_quiz_au_direct(text, uuid, text) from anon;
revoke all on function attacher_quiz_au_direct(text, uuid, text) from authenticated;

/*
 * --- Il y avait ici une fonction `quiz_du_direct`, retiree le 30/10 ----
 *
 * Elle rendait le quiz annonce par un cours en direct, en ne le rendant que
 * s'il etait **encore publie** — un professeur peut masquer un quiz apres
 * l'avoir attache, et une jointure nue continuerait de le nommer.
 *
 * La regle etait juste. **Rien ne l'appelait.**
 *
 * `check:fonctions` l'a dit en la comptant parmi les fonctions que le Worker
 * n'invoque pas, et le commentaire de la route affirmait pendant ce temps
 * qu'un « ecran de detail » s'en servait — un ecran qui n'existe pas. La
 * regle dormait dans une fonction morte, et la grille annoncait sans filtrer.
 *
 * Le filtre vit desormais dans `GET /live/sessions`, qui est le seul endroit
 * qui en a besoin. Une regle a un seul lecteur n'a pas besoin d'une fonction :
 * elle a besoin d'etre appliquee la ou on lit.
 *
 * Si un ecran de detail arrive un jour et redemande la meme chose, c'est
 * alors qu'il faudra la remonter en base — avec deux lecteurs, le risque
 * change de nature.
 */
