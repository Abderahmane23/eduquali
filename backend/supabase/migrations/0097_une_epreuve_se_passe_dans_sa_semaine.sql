-- =============================================================================
-- 0097 — Une épreuve se passe dans sa semaine ; un quiz non publié ne se passe
--        pas (20/12)
-- =============================================================================
--
-- Deux défauts trouvés en relisant les Olympiades :
--
-- 1. **Une épreuve pouvait être « grillée ».** C'était un quiz ordinaire,
--    visible au catalogue. Un élève qui le passait avant sa semaine voyait sa
--    réponse gardée (seule la première compte), datée hors de la semaine : il
--    ne comptait plus jamais dans le relais de sa classe. Désormais l'épreuve
--    est hors du catalogue, et le serveur refuse de la servir ou de la
--    corriger hors de sa semaine.
--
-- 2. **Un brouillon se passait par son adresse.** `quiz_a_passer` et
--    `repondre_etape` ne regardaient pas le statut. Le contenu « à relire »
--    d'EduQuali serait passé avant d'être validé par un professeur.
--
-- Les deux contrôles vivent dans le Worker ; cette migration lui donne de
-- quoi les faire sans lire `quiz_steps` en direct (règle de 0062).
-- =============================================================================

begin;

-- Un quiz, une épreuve : programmé deux fois, il ferait compter les réponses
-- d'une semaine dans l'autre.
create unique index if not exists olympiades_epreuves_quiz_idx
  on olympiades_epreuves (quiz_id);

-- Ce qu'il faut savoir d'une étape avant d'inscrire une réponse.
create or replace function controle_de_l_etape(p_etape text)
  returns table (
    quiz_id text,
    status text,
    examen text,
    duree_minutes integer,
    epreuve date
  )
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select q.id,
         q.status,
         q.examen,
         q.duree_minutes,
         (select e.semaine from olympiades_epreuves e where e.quiz_id = q.id limit 1)
    from quiz_steps s
    join quizzes q on q.id = s.quiz_id
   where s.id = p_etape;
$$;

-- Le contenu d'EduQuali, questions ET corrections, pour la relecture par un
-- professeur dans le back-office. La seule sortie de `correcte` hors d'une
-- correction : elle est réservée à l'équipe, et le Worker le vérifie.
create or replace function contenus_a_relire()
  returns table (
    id text,
    titre text,
    examen text,
    status text,
    visibility text,
    epreuve date,
    etapes jsonb
  )
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select q.id,
         q.title,
         q.examen,
         q.status,
         q.visibility,
         (select e.semaine from olympiades_epreuves e where e.quiz_id = q.id limit 1),
         coalesce(
           (select jsonb_agg(
                     jsonb_build_object(
                       'position', s.position,
                       'question', s.question,
                       'reponses', (
                         select coalesce(jsonb_agg(
                                  jsonb_build_object('libelle', a.libelle, 'correcte', a.correcte)
                                  order by a.position), '[]'::jsonb)
                           from quiz_answers a
                          where a.step_id = s.id
                       )
                     ) order by s.position)
              from quiz_steps s
             where s.quiz_id = q.id),
           '[]'::jsonb)
    from quizzes q
   where q.teacher_id is null
     and q.id <> 'bienvenue-eduquali'
   order by 6 nulls first, q.title;
$$;

revoke all on function controle_de_l_etape(text) from public;
revoke all on function controle_de_l_etape(text) from anon;
revoke all on function controle_de_l_etape(text) from authenticated;
revoke all on function contenus_a_relire() from public;
revoke all on function contenus_a_relire() from anon;
revoke all on function contenus_a_relire() from authenticated;

commit;
