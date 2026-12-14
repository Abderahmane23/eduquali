-- ===========================================================================
-- Les trois autres types de quiz
-- ===========================================================================
--
-- `QuizTypesPage` les nomme depuis le 30/10 et les affiche grises :
--
--   * `TF`    — Vrai ou faux : une affirmation, deux reponses ;
--   * `ORDER` — Remettre dans l'ordre : des evenements a replacer ;
--   * `MATCH` — Associer deux colonnes : un mot, sa definition.
--
-- Son commentaire disait « chacun devient actif en otant son
-- `disponible: false` ». C'etait vrai de l'ecran, pas du reste.
--
-- --- Ce que 0062 avait prevu, et qui tient -----------------------------
--
-- `quizzes.kind` existe depuis le premier jour, avec un seul code autorise,
-- et son commentaire dit pourquoi : « un second type ajoute sans colonne
-- obligerait a migrer les lignes deja ecrites, et une migration de donnees
-- est la chose la plus chere a faire tard ». Elle est la, il n'y a qu'a
-- elargir sa contrainte.
--
-- Mieux : les trois types tiennent dans le modele existant sans en changer
-- la forme.
--
--   * **`TF`** n'est pas un type de donnees, c'est un type d'ECRAN. Deux
--     reponses, « Vrai » et « Faux », une seule vraie : exactement ce que
--     `quiz_answers` exprime deja. Rien a ajouter, rien a corriger
--     differemment. Ce qui change est la saisie — on tape une affirmation,
--     pas quatre libelles — et le rendu, deux grands boutons.
--
--   * **`ORDER`** se sert de `position`, qui porte deja un ordre. L'ordre
--     stocke EST la bonne reponse ; c'est le client qui recoit la liste
--     melangee. `correcte` ne veut rien dire ici.
--
--   * **`MATCH`** est le seul qui demande une colonne : chaque reponse porte
--     son vis-a-vis.
--
-- --- Et la correction tient dans la meme signature ----------------------
--
-- `corriger_etape(p_etape, p_cochees text[])` recoit un tableau, donc une
-- suite ORDONNEE. Elle s'en servait comme d'un ensemble ; les deux nouveaux
-- types s'en servent comme d'une suite :
--
--   * `QA` et `TF` : l'ensemble coche est exactement l'ensemble des vraies ;
--   * `ORDER`      : la suite d'identifiants egale celle des `position` ;
--   * `MATCH`      : `p_cochees[i]` est le vis-a-vis choisi pour la reponse
--                    de rang i.
--
-- Aucune route ne change de forme, et `repondre_etape` n'est pas touchee.
-- ===========================================================================

-- --- 1. Les quatre codes ------------------------------------------------

alter table quizzes drop constraint if exists quizzes_kind_check;
alter table quizzes
  add constraint quizzes_kind_check
  check (kind in ('QA', 'TF', 'ORDER', 'MATCH'));

comment on column quizzes.kind is
  'QA : une question, plusieurs reponses. TF : une affirmation, vrai ou '
  'faux. ORDER : remettre dans l''ordre, que `quiz_answers.position` porte. '
  'MATCH : associer deux colonnes, dont la seconde est `quiz_answers.paire`.';

-- --- 2. Le vis-a-vis, pour `MATCH` seul ---------------------------------

alter table quiz_answers add column if not exists paire text;

alter table quiz_answers drop constraint if exists quiz_answers_paire_check;
alter table quiz_answers
  add constraint quiz_answers_paire_check
  check (paire is null or length(btrim(paire)) between 1 and 200);

comment on column quiz_answers.paire is
  'Le vis-a-vis, pour un quiz MATCH : `libelle` est le mot, `paire` est sa '
  'definition. Nulle pour les trois autres types. Elle ne sort jamais telle '
  'quelle vers un client qui passe le quiz : le Worker melange la colonne de '
  'droite, sinon l''appariement se lit dans l''ordre des lignes.';

-- --- 3. La correction, par type ------------------------------------------

create or replace function corriger_etape(p_etape text, p_cochees text[])
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with etape as (
    select s.id, q.kind
      from quiz_steps s
      join quizzes q on q.id = s.quiz_id
     where s.id = p_etape
  ),
  reponses as (
    select a.id, a.position, a.libelle, a.paire, a.correcte
      from quiz_answers a
     where a.step_id = p_etape
  ),
  propose as (
    select x.valeur, x.rang
      from unnest(coalesce(p_cochees, '{}'::text[]))
           with ordinality as x(valeur, rang)
  )
  select jsonb_build_object(
           'stepId', p_etape,
           'kind', (select kind from etape),
           'juste', case (select kind from etape)

             /*
              * Remettre dans l'ordre : la SUITE compte.
              *
              * La comparaison d'ensembles d'origine aurait rendu « juste »
              * pour n'importe quelle permutation — c'est-a-dire pour tout,
              * puisque c'est l'ordre qu'on demande.
              */
             when 'ORDER' then (
               select coalesce(
                        array_agg(p.valeur order by p.rang),
                        '{}'::text[]
                      ) = coalesce(
                        (select array_agg(r.id order by r.position)
                           from reponses r),
                        '{}'::text[]
                      )
                 from propose p
             )

             /*
              * Associer deux colonnes : le vis-a-vis de rang i.
              *
              * On compare des libelles et non des identifiants, et c'est
              * voulu : rendre au client l'identifiant du vis-a-vis lui
              * donnerait l'appariement, puisque les deux cotes vivent sur la
              * meme ligne. Il recoit donc des mots melanges, et il renvoie
              * des mots.
              */
             when 'MATCH' then (
               select count(*) = (select count(*) from reponses)
                      and count(*) filter (
                        where exists (
                          select 1 from reponses r
                           where r.position = p.rang
                             and btrim(r.paire) = btrim(p.valeur)
                        )
                      ) = count(*)
                 from propose p
             )

             /*
              * `QA` et `TF` : l'ensemble coche est EXACTEMENT l'ensemble des
              * vraies. En cocher une sur deux n'est pas une reussite
              * partielle, c'est une erreur. Regle inchangee depuis 0062.
              */
             else (
               select coalesce(
                        array_agg(r.id order by r.id) filter (where r.correcte),
                        '{}'::text[]
                      ) = coalesce(
                        (select array_agg(p.valeur order by p.valeur)
                           from propose p),
                        '{}'::text[]
                      )
                 from reponses r
             )
           end,

           /*
            * Ce qu'il fallait repondre, pour l'ecran de correction.
            *
            * Sa forme suit le type : des identifiants pour `QA` et `TF`, la
            * suite attendue pour `ORDER`, les couples pour `MATCH`. Elle ne
            * sort qu'APRES la reponse, avec le verdict.
            */
           'correctes', case (select kind from etape)
             when 'ORDER' then coalesce(
               (select jsonb_agg(r.id order by r.position) from reponses r),
               '[]'::jsonb
             )
             when 'MATCH' then coalesce(
               (select jsonb_agg(
                         jsonb_build_object('libelle', r.libelle, 'paire', r.paire)
                         order by r.position
                       )
                  from reponses r),
               '[]'::jsonb
             )
             else coalesce(
               (select jsonb_agg(r.id order by r.position)
                  from reponses r where r.correcte),
               '[]'::jsonb
             )
           end
         );
$$;

comment on function corriger_etape(text, text[]) is
  'Dit juste ou faux, et ce qu''il fallait repondre. Le sens de `p_cochees` '
  'suit le type du quiz : un ensemble pour QA et TF, une suite pour ORDER, '
  'les vis-a-vis de chaque rang pour MATCH. N''ecrit rien.';

revoke all on function corriger_etape(text, text[]) from public;
revoke all on function corriger_etape(text, text[]) from anon;
revoke all on function corriger_etape(text, text[]) from authenticated;

-- --- 4. Enregistrer une etape : le vis-a-vis entre avec la reponse -------
--
-- `p_reponses` est deja un `jsonb` : `[{ "libelle": "...", "correcte": true }]`.
-- Il accepte desormais `paire`, et c'est tout — la forme ne change pas, un
-- client qui ne l'envoie pas ecrit `null`, ce que les trois autres types
-- veulent.
--
-- Le corps vient de 0062, **copie mot pour mot**, a la seule insertion pres :
-- `create or replace` remplace le corps entier, donc le reecrire de memoire
-- aurait change quatre choses sans le dire -- le defaut des six secondes, le
-- traitement d'un chemin d'image vide, celui d'une question nulle, et le
-- message de l'exception.

create or replace function enregistrer_etape(
  p_quiz      text,
  p_user      uuid,
  p_position  integer,
  p_secondes  integer,
  p_image     text,
  p_question  text,
  -- [{ "libelle": "...", "correcte": true, "paire": "..." }, ...]
  p_reponses  jsonb
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_etape   text;
  v_reponse jsonb;
  v_rang    integer := 0;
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

  insert into quiz_steps (quiz_id, position, secondes, image_path, question)
  values (
    p_quiz,
    p_position,
    coalesce(p_secondes, 6),
    p_image,
    btrim(coalesce(p_question, ''))
  )
  on conflict (quiz_id, position) do update
    set secondes = excluded.secondes,
        image_path = excluded.image_path,
        question = excluded.question
  returning id into v_etape;

  delete from quiz_answers where step_id = v_etape;

  for v_reponse in
    select * from jsonb_array_elements(coalesce(p_reponses, '[]'::jsonb))
  loop
    v_rang := v_rang + 1;
    insert into quiz_answers (step_id, position, libelle, correcte, paire)
    values (
      v_etape,
      v_rang,
      btrim(coalesce(v_reponse->>'libelle', '')),
      coalesce((v_reponse->>'correcte')::boolean, false),
      nullif(btrim(coalesce(v_reponse->>'paire', '')), '')
    );
  end loop;

  update quizzes set updated_at = now() where id = p_quiz;

  return v_etape;
end;
$$;

comment on function enregistrer_etape(text, uuid, integer, integer, text, text, jsonb) is
  'Pose ou remplace une etape et ses reponses. `paire` entre ici pour un '
  'quiz MATCH, et reste nulle pour les trois autres types.';

revoke all on function enregistrer_etape(text, uuid, integer, integer, text, text, jsonb) from public;
revoke all on function enregistrer_etape(text, uuid, integer, integer, text, text, jsonb) from anon;
revoke all on function enregistrer_etape(text, uuid, integer, integer, text, text, jsonb) from authenticated;

-- --- 5. Servir un quiz : le vis-a-vis part avec l'etape ------------------
--
-- La fonction rend `paire` telle quelle. **C'est le Worker qui melange** la
-- colonne de droite et retire ce qui ne doit pas sortir : melanger ici
-- demanderait `random()`, qui est volatile, et la fonction cesserait d'etre
-- `stable`. Le melange est une mise en forme ; il vit avec les autres.

create or replace function quiz_a_passer(p_quiz text)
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
           'subjectId', q.subject_id,
           'levelIds', q.level_ids,
           'steps', coalesce(
             (
               select jsonb_agg(
                        jsonb_build_object(
                          'id', s.id,
                          'position', s.position,
                          'secondes', s.secondes,
                          'imagePath', s.image_path,
                          'question', s.question,
                          'answers', coalesce(
                            (
                              select jsonb_agg(
                                       jsonb_build_object(
                                         'id', a.id,
                                         'position', a.position,
                                         'libelle', a.libelle,
                                         'paire', a.paire
                                       )
                                       order by a.position
                                     )
                                from quiz_answers a
                               where a.step_id = s.id
                            ),
                            '[]'::jsonb
                          )
                        )
                        order by s.position
                      )
                 from quiz_steps s
                where s.quiz_id = q.id
             ),
             '[]'::jsonb
           )
         )
    from quizzes q
   where q.id = p_quiz;
$$;

comment on function quiz_a_passer(text) is
  'Un quiz a passer, sans aucune correction : ni `correcte`, ni l''ordre '
  'vrai pour ORDER — c''est `position`, et le Worker melange. `paire` sort '
  'ici, et c''est le Worker qui detache la colonne de droite et la melange, '
  'sinon l''appariement se lit dans l''ordre des lignes.';

revoke all on function quiz_a_passer(text) from public;
revoke all on function quiz_a_passer(text) from anon;
revoke all on function quiz_a_passer(text) from authenticated;
