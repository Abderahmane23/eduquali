-- =============================================================================
-- 0100 — Deux questions juste après la séance (20/12)
-- =============================================================================
--
-- Une micro-action : l'élève sort d'une séance, l'accueil lui pose deux
-- questions pour retenir ce qu'il vient d'entendre. Elles viennent du quiz
-- rattaché au cours en direct (0063) ; sans lui, de quiz publiés de la même
-- matière, tirés par la séance (md5), hors examens blancs et épreuves.
--
-- La correction passe par `corriger_etape`, qui n'inscrit rien : aucun quiz
-- n'est « grillé » par ces deux questions.
-- =============================================================================

begin;

create or replace function questions_apres_seance(
  p_quiz text,
  p_matiere text,
  p_graine text
)
  returns table (step_id text, question text, kind text, reponses jsonb)
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  with candidates as (
    select s.id, s.question, q.kind, s.position, q.id as quiz_id
      from quiz_steps s
      join quizzes q on q.id = s.quiz_id
     where q.status = 'PUBLISHED'
       and q.examen is null
       and q.kind in ('QA', 'TF')
       and not exists (select 1 from olympiades_epreuves e where e.quiz_id = q.id)
       and (
         (p_quiz is not null and q.id = p_quiz)
         or (p_quiz is null and q.visibility = 'PUBLIC' and q.subject_id = p_matiere)
       )
  )
  select c.id,
         c.question,
         c.kind,
         (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'libelle', a.libelle)
                                    order by a.position), '[]'::jsonb)
            from quiz_answers a
           where a.step_id = c.id)
    from candidates c
   order by case when p_quiz is not null then lpad(c.position::text, 4, '0') else md5(c.id || p_graine) end
   limit 2;
$$;

revoke all on function questions_apres_seance(text, text, text) from public;
revoke all on function questions_apres_seance(text, text, text) from anon;
revoke all on function questions_apres_seance(text, text, text) from authenticated;

commit;
