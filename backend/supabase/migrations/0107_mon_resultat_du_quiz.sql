/*
 * =========================================================================
 * Le resultat d'un quiz deja passe (24/12)
 * =========================================================================
 *
 * Demande du proprietaire : toucher un quiz deja fait propose « Voir le
 * resultat ». Jusqu'ici le resultat n'existait qu'a la fin du passage, dans
 * la memoire de l'ecran : une fois la page fermee, il restait « Fait · 6 sur
 * 8 » sur la carte, sans dire lesquelles.
 *
 * --- Ce que la fonction rend, et ce qu'elle ne rend pas -------------------
 *
 * Par etape : sa question, le verdict inscrit (`juste`), et la bonne reponse.
 *
 * La bonne reponse ne sort que pour une etape DEJA REPONDUE par cet eleve
 * (une ligne dans `quiz_attempts`). C'est la regle de 0062 et de 0076 : la
 * correction ne sort qu'apres la reponse. Une etape jamais atteinte rend sa
 * question, un verdict nul, et rien d'autre. Et comme la premiere reponse
 * compte (0087), relire sa correction ne permet pas de la rattraper.
 *
 * Les cases cochees ne sont pas rendues : elles ne sont pas gardees.
 * `quiz_attempts` ne porte que juste ou faux, par choix (0066).
 *
 * Sans une seule reponse de cet eleve sur ce quiz, la fonction rend NULL :
 * la route en fait un 404, et personne ne lit les questions d'un quiz par
 * ce chemin sans l'avoir passe.
 */
begin;

create or replace function mon_resultat_du_quiz(p_quiz text, p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
           'id', q.id,
           'title', q.title,
           'kind', q.kind,
           'etapes', (select count(*) from quiz_steps s where s.quiz_id = q.id),
           'repondues', (
             select count(*) from quiz_attempts t
              where t.quiz_id = q.id and t.user_id = p_user
           ),
           'justes', (
             select count(*) from quiz_attempts t
              where t.quiz_id = q.id and t.user_id = p_user and t.juste
           ),
           'steps', coalesce(
             (
               select jsonb_agg(
                        jsonb_build_object(
                          'position', s.position,
                          'question', s.question,
                          'juste', t.juste,
                          'correctes', case
                            when t.step_id is null then null
                            when q.kind = 'ORDER' then (
                              select jsonb_agg(a.libelle order by a.position)
                                from quiz_answers a
                               where a.step_id = s.id
                            )
                            when q.kind = 'MATCH' then (
                              select jsonb_agg(a.libelle || ' → ' || a.paire order by a.position)
                                from quiz_answers a
                               where a.step_id = s.id
                            )
                            else (
                              select jsonb_agg(a.libelle order by a.position)
                                from quiz_answers a
                               where a.step_id = s.id and a.correcte
                            )
                          end
                        )
                        order by s.position
                      )
                 from quiz_steps s
                 left join quiz_attempts t
                   on t.step_id = s.id and t.user_id = p_user
                where s.quiz_id = q.id
             ),
             '[]'::jsonb
           )
         )
    from quizzes q
   where q.id = p_quiz
     and exists (
       select 1 from quiz_attempts t
        where t.quiz_id = q.id and t.user_id = p_user
     );
$$;

comment on function mon_resultat_du_quiz(text, uuid) is
  'Le resultat d''un eleve sur un quiz qu''il a passe : par etape, le verdict '
  'inscrit et la bonne reponse. La bonne reponse ne sort que pour une etape '
  'deja repondue. NULL sans aucune reponse de cet eleve.';

revoke all on function mon_resultat_du_quiz(text, uuid) from public;
revoke all on function mon_resultat_du_quiz(text, uuid) from anon;
revoke all on function mon_resultat_du_quiz(text, uuid) from authenticated;

commit;
