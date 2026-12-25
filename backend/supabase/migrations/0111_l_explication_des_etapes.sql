/*
 * =========================================================================
 * L'explication d'une etape de quiz (25/12)
 * =========================================================================
 *
 * Un quiz donnait la bonne reponse, et rien d'autre. L'eleve apprenait QUOI,
 * jamais POURQUOI. Le professeur peut maintenant ecrire, pour chaque etape,
 * une ou deux phrases d'explication. Elle est facultative : un quiz sans
 * explication marche comme avant.
 *
 * --- Elle ne sort qu'apres la reponse, comme la correction ---------------
 *
 * Une explication dit souvent la bonne reponse (« Conakry, parce que... »).
 * Elle suit donc la regle de 0062 : aucune route ne lit `quiz_steps` en
 * direct, et la colonne ne sort que par deux fonctions qui exigent une
 * reponse deja inscrite de CET eleve a CETTE etape — ou que l'on soit
 * l'auteur du quiz (son essai n'inscrit rien).
 *
 * Trois fonctions, et aucune des fonctions existantes n'est reecrite :
 *
 *   * `ecrire_explication`     : l'auteur l'ecrit, ou l'efface ;
 *   * `explication_de_l_etape` : rendue avec la correction d'une etape ;
 *   * `explications_du_quiz`   : pour « Voir le resultat », les etapes deja
 *                                repondues seulement.
 */
begin;

alter table quiz_steps add column if not exists explication text;

alter table quiz_steps drop constraint if exists quiz_steps_explication_longueur;
alter table quiz_steps
  add constraint quiz_steps_explication_longueur
  check (explication is null or char_length(explication) <= 600);

create or replace function ecrire_explication(p_etape text, p_user uuid, p_texte text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update quiz_steps s
     set explication = nullif(btrim(coalesce(p_texte, '')), '')
   where s.id = p_etape
     and exists (
       select 1
         from quizzes q
         join teachers t on t.id = q.teacher_id
        where q.id = s.quiz_id
          and t.user_id = p_user
     );
  if not found then
    raise exception 'etape inaccessible' using errcode = '42501';
  end if;
end;
$$;

comment on function ecrire_explication(text, uuid, text) is
  'L''auteur d''un quiz ecrit (ou efface, texte vide) l''explication d''une etape.';

create or replace function explication_de_l_etape(p_etape text, p_user uuid)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.explication
    from quiz_steps s
   where s.id = p_etape
     and (
       exists (
         select 1 from quiz_attempts t
          where t.step_id = s.id and t.user_id = p_user
       )
       or exists (
         select 1
           from quizzes q
           join teachers te on te.id = q.teacher_id
          where q.id = s.quiz_id
            and te.user_id = p_user
       )
     );
$$;

comment on function explication_de_l_etape(text, uuid) is
  'L''explication d''une etape, seulement apres une reponse inscrite de cet '
  'eleve (ou pour l''auteur du quiz). NULL sinon.';

create or replace function explications_du_quiz(p_quiz text, p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_object_agg(s.position::text, s.explication), '{}'::jsonb)
    from quiz_steps s
    join quiz_attempts t on t.step_id = s.id and t.user_id = p_user
   where s.quiz_id = p_quiz
     and s.explication is not null;
$$;

comment on function explications_du_quiz(text, uuid) is
  'Les explications des etapes deja repondues par cet eleve, par rang.';

revoke all on function ecrire_explication(text, uuid, text) from public;
revoke all on function ecrire_explication(text, uuid, text) from anon;
revoke all on function ecrire_explication(text, uuid, text) from authenticated;
revoke all on function explication_de_l_etape(text, uuid) from public;
revoke all on function explication_de_l_etape(text, uuid) from anon;
revoke all on function explication_de_l_etape(text, uuid) from authenticated;
revoke all on function explications_du_quiz(text, uuid) from public;
revoke all on function explications_du_quiz(text, uuid) from anon;
revoke all on function explications_du_quiz(text, uuid) from authenticated;

commit;
