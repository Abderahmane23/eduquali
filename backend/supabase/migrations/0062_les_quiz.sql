-- Les quiz : un auteur, des etapes, des reponses dont une au moins est vraie.
--
-- =========================================================================
-- 1. Le brouillon vit en base des la premiere etape
-- =========================================================================
--
-- Le parcours demande est : une etape, « Continuer », une autre etape, …,
-- « Terminer ». Garder les etapes en memoire jusqu'a « Terminer » serait plus
-- simple a ecrire et perdrait tout si l'application se ferme — et une saisie
-- de huit etapes perdue ne se refait pas, on renonce.
--
-- Donc `status = 'DRAFT'` des la creation, chaque etape ecrite quand on
-- appuie sur « Continuer », et « Terminer » ne fait que publier.
--
-- Cela coute une ligne de quiz jamais publiee quand quelqu'un abandonne. Un
-- brouillon n'est dans aucun catalogue : il ne derange personne.
--
-- =========================================================================
-- 2. LES REPONSES NE PARTENT JAMAIS AU CLIENT
-- =========================================================================
--
-- C'est la contrainte qui decide de toute la forme de ce fichier.
--
-- `quiz_answers.correcte` est la correction. Si le telephone la recoit, le
-- quiz ne mesure plus rien : il suffit de lire la reponse de l'API. Et l'APK
-- circule par Bluetooth — il se decompile en quelques minutes, donc « le
-- client ne regardera pas » n'est pas une hypothese tenable.
--
-- Or **RLS filtre des lignes, pas des colonnes.** Aucune politique ne peut
-- rendre `quiz_answers` lisible en cachant `correcte`.
--
-- Trois voies etaient possibles :
--
--   a. un droit par colonne (`revoke select (correcte) …`) — Postgres le sait
--      faire, mais un `select *` de PostgREST echoue alors au lieu de filtrer,
--      et la premiere route qui en fait un tombe en 42501 sans qu'on comprenne ;
--   b. une vue sans la colonne — il faut encore interdire la table dessous,
--      donc c'est la voie (c) plus une vue ;
--   c. **personne ne lit ces tables directement.** Aucune politique de
--      lecture : RLS refuse par defaut. Les etapes arrivent par une fonction
--      qui n'emet PAS la correction, et celle-ci se demande separement.
--
-- (c), parce qu'elle ne depend d'aucun detail de PostgREST et qu'on ne peut
-- pas l'affaiblir par distraction : ajouter une colonne secrete a
-- `quiz_answers` demain ne l'expose pas, alors qu'avec (a) il faudrait penser
-- a la revoquer aussi.
--
-- =========================================================================
-- 3. « Au moins une reponse vraie » n'est PAS une contrainte de ligne
-- =========================================================================
--
-- Je l'avais notee comme une contrainte. Elle ne peut pas en etre une : la
-- regle porte sur l'ENSEMBLE des reponses d'une etape, et un `check` ne voit
-- qu'une ligne.
--
-- Un `constraint trigger deferrable` verifierait au commit — mais le
-- professeur saisit ses reponses une par une, et la premiere qu'il tape est
-- souvent la fausse. La regle rendrait la saisie normale impossible.
--
-- Elle est donc verifiee **a la publication**, par `publier_quiz`. C'est le
-- seul moment ou elle doit etre vraie, et c'est le moment ou un manquement
-- cesse d'etre un brouillon en cours pour devenir un quiz que personne ne
-- peut reussir.

create table if not exists quizzes (
  id          text primary key default gen_random_uuid()::text,
  teacher_id  text not null references teachers (id) on delete cascade,

  title       text not null check (length(btrim(title)) between 1 and 120),

  -- Le type de quiz. Une seule valeur aujourd'hui.
  --
  -- La colonne existe des maintenant parce que la demande dit « le PREMIER
  -- type est Question-reponses ». Un second type ajoute sans colonne
  -- obligerait a migrer les lignes deja ecrites, et une migration de donnees
  -- est la chose la plus chere a faire tard.
  kind        text not null default 'QA' check (kind in ('QA')),

  -- Le classement, dans la meme forme que `video_courses` : une matiere, et
  -- des niveaux joints par des virgules. C'est ce qui range le quiz au
  -- catalogue et dans le compte d'un eleve.
  subject_id  text references subjects (id) on delete set null,
  level_ids   text not null default '',

  -- DRAFT tant qu'on saisit, PUBLISHED apres « Terminer », HIDDEN pour le
  -- retirer sans le supprimer. Les trois memes valeurs que `video_courses` :
  -- deux vocabulaires pour un meme etat produisent du code qui en oublie un.
  status      text not null default 'DRAFT'
                check (status in ('DRAFT', 'PUBLISHED', 'HIDDEN')),

  -- PUBLIC par defaut, contrairement aux ecoles et aux promotions.
  --
  -- Ici le defaut ne decide de rien pour l'existant — la table est neuve. Il
  -- dit l'intention : un quiz est fait pour etre passe, et la demande le
  -- place au catalogue dans une section gratuite.
  visibility  text not null default 'PUBLIC'
                check (visibility in ('PUBLIC', 'PRIVATE')),

  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table quizzes is
  'Un quiz. DRAFT des la premiere etape : garder la saisie en memoire '
  'jusqu''a « Terminer » perdrait huit etapes a la premiere fermeture.';

create index if not exists quizzes_auteur_idx
  on quizzes (teacher_id, status);

-- L'index du catalogue, dans l'ordre de l'ordre, sur la seule population
-- interrogee. Meme forme que `video_courses_vitrine_idx`.
create index if not exists quizzes_vitrine_idx
  on quizzes (visibility, created_at desc)
  where status = 'PUBLISHED';

create table if not exists quiz_steps (
  id        text primary key default gen_random_uuid()::text,
  quiz_id   text not null references quizzes (id) on delete cascade,

  -- Le rang affiche : « 2/2 » sur le croquis. Il est porte, pas deduit d'un
  -- ordre d'insertion : reenregistrer une etape ne doit pas la deplacer.
  position  integer not null check (position >= 1),

  -- Le temps de l'etape. Six secondes par defaut, comme demande.
  --
  -- Les bornes sont la pour un cas banal : un champ de saisie laisse taper
  -- 0, et une etape de zero seconde est un quiz qu'on ne peut pas passer.
  secondes  integer not null default 6 check (secondes between 3 and 300),

  -- L'image est FACULTATIVE. Nulle, l'ecran affiche un « ? » a sa place —
  -- une vignette qui dit qu'il n'y en a pas, pas un vide.
  image_path text,

  question  text not null check (length(btrim(question)) between 1 and 500),

  created_at timestamptz not null default now(),

  unique (quiz_id, position)
);

comment on column quiz_steps.image_path is
  'Facultative. Nulle, l''ecran montre un « ? » : une vignette qui dit '
  'qu''il n''y a pas d''image, pas un trou.';

create table if not exists quiz_answers (
  id        text primary key default gen_random_uuid()::text,
  step_id   text not null references quiz_steps (id) on delete cascade,

  position  integer not null check (position >= 1),
  libelle   text not null check (length(btrim(libelle)) between 1 and 200),

  -- PLUSIEURS reponses peuvent etre vraies : la demande dit « celle(s) qui
  -- est/sont vraie(s) ». Un booleen par reponse l'exprime ; un
  -- `correct_answer_id` sur l'etape ne l'exprimerait pas, et s'en apercevoir
  -- apres coup voudrait dire migrer des donnees.
  correcte  boolean not null default false,

  unique (step_id, position)
);

comment on column quiz_answers.correcte is
  'La correction. Elle ne sort JAMAIS vers un client : voir l''en-tete de '
  '0062. Aucune politique de lecture sur cette table, et les etapes se '
  'servent par `quiz_a_passer`, qui n''emet pas cette colonne.';

/*
 * Creer le brouillon.
 *
 * Il ne porte qu'un titre a ce moment : la matiere et les niveaux se
 * precisent, le titre non — sans lui, la liste des brouillons du professeur
 * serait une suite de lignes identiques.
 */
create or replace function creer_quiz(
  p_user     uuid,
  p_titre    text,
  p_kind     text default 'QA',
  p_matiere  text default null,
  p_niveaux  text default ''
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prof text;
  v_quiz text;
begin
  select id into v_prof from teachers where user_id = p_user;
  if v_prof is null then
    raise exception 'seul un professeur cree un quiz' using errcode = '42501';
  end if;

  insert into quizzes (teacher_id, title, kind, subject_id, level_ids)
  values (
    v_prof,
    btrim(coalesce(p_titre, '')),
    coalesce(p_kind, 'QA'),
    p_matiere,
    coalesce(p_niveaux, '')
  )
  returning id into v_quiz;

  return v_quiz;
end;
$$;

comment on function creer_quiz(uuid, text, text, text, text) is
  'Ouvre un brouillon de quiz. Le brouillon vit en base des la premiere '
  'etape : une saisie perdue ne se refait pas.';

revoke all on function creer_quiz(uuid, text, text, text, text) from public;
revoke all on function creer_quiz(uuid, text, text, text, text) from anon;
revoke all on function creer_quiz(uuid, text, text, text, text) from authenticated;

/*
 * Enregistrer une etape et ses reponses.
 *
 * --- Pourquoi une fonction, et pas deux appels PostgREST --------------
 *
 * Une etape sans ses reponses est une etape que personne ne peut passer.
 * PostgREST n'a pas de transaction : en deux appels, une coupure entre les
 * deux laisse exactement cela en base, et rien ne le signale.
 *
 * --- Pourquoi on efface les reponses avant de les reecrire ------------
 *
 * Appuyer deux fois sur « Continuer » — une main qui glisse, un reseau qui
 * repond en retard — doit donner le meme etat, pas des reponses en double.
 * Et le professeur qui revient sur une etape peut en avoir RETIRE une : un
 * `on conflict` par rang laisserait la quatrieme reponse d'avant.
 */
create or replace function enregistrer_etape(
  p_quiz      text,
  p_user      uuid,
  p_position  integer,
  p_secondes  integer,
  p_image     text,
  p_question  text,
  -- [{ "libelle": "...", "correcte": true }, ...]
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
    insert into quiz_answers (step_id, position, libelle, correcte)
    values (
      v_etape,
      v_rang,
      btrim(coalesce(v_reponse->>'libelle', '')),
      coalesce((v_reponse->>'correcte')::boolean, false)
    );
  end loop;

  update quizzes set updated_at = now() where id = p_quiz;

  return v_etape;
end;
$$;

comment on function enregistrer_etape(text, uuid, integer, integer, text, text, jsonb) is
  'Une etape et ses reponses, en une transaction. En deux appels PostgREST, '
  'une coupure laisse une etape sans reponse — passable par personne.';

revoke all on function enregistrer_etape(text, uuid, integer, integer, text, text, jsonb) from public;
revoke all on function enregistrer_etape(text, uuid, integer, integer, text, text, jsonb) from anon;
revoke all on function enregistrer_etape(text, uuid, integer, integer, text, text, jsonb) from authenticated;

/*
 * Publier — et c'est ici que se verifie « au moins une reponse vraie ».
 *
 * Les trois refus, et ce qu'ils evitent :
 *
 *   * **aucune etape** — un quiz vide au catalogue, qu'on ouvre et qui se
 *     termine aussitot ;
 *   * **moins de deux reponses** — une seule reponse n'est pas une question ;
 *   * **aucune reponse vraie** — l'etape ne peut pas etre reussie, et cela ne
 *     se voit qu'en passant le quiz. C'est le defaut qui m'interesse le plus :
 *     il est invisible a l'auteur.
 *
 * On rend le RANG de l'etape fautive, pas son identifiant : c'est « 3/5 » que
 * le professeur voit a l'ecran, et c'est ce qu'il faut lui dire.
 */
create or replace function publier_quiz(p_quiz text, p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_etapes   integer;
  v_fautive  integer;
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

  select count(*) into v_etapes from quiz_steps where quiz_id = p_quiz;

  if v_etapes = 0 then
    raise exception 'un quiz sans etape ne se publie pas'
      using errcode = '23514';
  end if;

  select s.position into v_fautive
    from quiz_steps s
   where s.quiz_id = p_quiz
     and (
       (select count(*) from quiz_answers a where a.step_id = s.id) < 2
       or not exists (
         select 1 from quiz_answers a where a.step_id = s.id and a.correcte
       )
     )
   order by s.position
   limit 1;

  if v_fautive is not null then
    raise exception
      'etape % : il faut au moins deux reponses, dont une vraie', v_fautive
      using errcode = '23514';
  end if;

  update quizzes
     set status = 'PUBLISHED',
         updated_at = now()
   where id = p_quiz;

  return jsonb_build_object('quizId', p_quiz, 'etapes', v_etapes);
end;
$$;

comment on function publier_quiz(text, uuid) is
  'Publie un quiz apres l''avoir verifie. « Au moins une reponse vraie » se '
  'verifie ICI et pas par une contrainte : la regle porte sur l''ensemble '
  'des reponses d''une etape, et un trigger differe rendrait la saisie '
  'normale impossible — la premiere reponse tapee est souvent la fausse.';

revoke all on function publier_quiz(text, uuid) from public;
revoke all on function publier_quiz(text, uuid) from anon;
revoke all on function publier_quiz(text, uuid) from authenticated;

/*
 * Un quiz a passer, SANS la correction.
 *
 * Cette fonction est la raison pour laquelle `quiz_answers` n'a aucune
 * politique de lecture. Elle emet `id`, `libelle` et `position` — jamais
 * `correcte`.
 *
 * Elle ne rend que les quiz PUBLIES. Un brouillon se lit par son auteur, par
 * un autre chemin : sans ce filtre, connaitre un identifiant suffirait a lire
 * le quiz de quelqu'un avant qu'il le publie.
 */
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
                                         'libelle', a.libelle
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
   where q.id = p_quiz
     and q.status = 'PUBLISHED';
$$;

comment on function quiz_a_passer(text) is
  'Un quiz publie, sans la correction. C''est la seule porte de sortie des '
  'etapes vers un client : RLS filtre des lignes, pas des colonnes.';

revoke all on function quiz_a_passer(text) from public;
revoke all on function quiz_a_passer(text) from anon;
revoke all on function quiz_a_passer(text) from authenticated;

/*
 * « Tester le quiz » : le meme quiz, servi a son auteur.
 *
 * --- Pourquoi une seconde fonction plutot qu'un parametre -------------
 *
 * `quiz_a_passer` ne rend que les quiz PUBLIES, et ce filtre la protege : un
 * identifiant devine suffirait sinon a lire le brouillon de quelqu'un.
 *
 * Lui ajouter un `p_user` qui leve le filtre quand on est l'auteur melerait
 * deux autorisations dans une condition — et la prochaine personne qui
 * touche a cette condition devra comprendre les deux a la fois. Deux
 * fonctions, deux phrases : « publie, pour tous » et « le mien, quel que
 * soit son etat ».
 *
 * --- Et elle n'emet pas la correction non plus -------------------------
 *
 * L'auteur la connait, donc la cacher ne protege rien de LUI. C'est l'essai
 * qu'on protege : tester un quiz sert a voir ce qu'un eleve verra. Si l'essai
 * recevait la correction, il n'exercerait pas le meme chemin que le passage
 * reel, et c'est exactement le genre d'ecart qui fait qu'un defaut ne se
 * montre qu'en production.
 */
create or replace function quiz_pour_essai(p_quiz text, p_user uuid)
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
           'status', q.status,
           'essai', true,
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
                                         'libelle', a.libelle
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
    join teachers t on t.id = q.teacher_id
   where q.id = p_quiz
     and t.user_id = p_user;
$$;

comment on function quiz_pour_essai(text, uuid) is
  'Le quiz de son auteur, quel que soit son etat, et sans la correction : un '
  'essai doit exercer le meme chemin qu''un passage reel.';

revoke all on function quiz_pour_essai(text, uuid) from public;
revoke all on function quiz_pour_essai(text, uuid) from anon;
revoke all on function quiz_pour_essai(text, uuid) from authenticated;

/*
 * Corriger une etape.
 *
 * --- Pourquoi la correction se demande au serveur ----------------------
 *
 * C'est l'autre moitie du dispositif. Le client ne recoit jamais `correcte`,
 * donc il ne peut pas corriger lui-meme : il envoie ce qui a ete coche, et le
 * serveur dit juste ou faux.
 *
 * On rend AUSSI les bonnes reponses — mais seulement en reponse a une
 * tentative. Un quiz qui donne une note sans dire la bonne reponse n'apprend
 * rien, et c'est tout le propos ici.
 *
 * --- Ce qui n'est PAS ecrit -------------------------------------------
 *
 * Rien. Cette fonction est `stable` : elle corrige, elle n'enregistre pas.
 *
 * Conserver les tentatives demande de trancher ce que vaut une etape dont le
 * temps est ecoule — fausse, ou non repondue ? — et cette question n'est pas
 * tranchee. Ecrire des notes avant de le savoir mettrait la mauvaise reponse
 * dans des donnees, et une donnee fausse est la chose la plus chere a
 * corriger. La table des tentatives attend donc cette decision.
 */
create or replace function corriger_etape(p_etape text, p_cochees text[])
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
           'stepId', p_etape,
           -- Juste = l'ensemble coche est EXACTEMENT l'ensemble des vraies.
           -- Plusieurs reponses peuvent etre vraies : en cocher une sur deux
           -- n'est pas une reussite partielle, c'est une erreur.
           'juste', (
             select coalesce(
                      array_agg(a.id order by a.id) filter (where a.correcte),
                      '{}'::text[]
                    )
                    = coalesce(
                      (select array_agg(x order by x)
                         from unnest(coalesce(p_cochees, '{}'::text[])) x),
                      '{}'::text[]
                    )
               from quiz_answers a
              where a.step_id = p_etape
           ),
           'correctes', coalesce(
             (
               select jsonb_agg(a.id order by a.position)
                 from quiz_answers a
                where a.step_id = p_etape
                  and a.correcte
             ),
             '[]'::jsonb
           )
         );
$$;

comment on function corriger_etape(text, text[]) is
  'Dit juste ou faux, et quelles reponses etaient bonnes. N''ecrit rien : '
  'conserver une tentative demande d''abord de trancher ce que vaut une '
  'etape dont le temps est ecoule.';

revoke all on function corriger_etape(text, text[]) from public;
revoke all on function corriger_etape(text, text[]) from anon;
revoke all on function corriger_etape(text, text[]) from authenticated;

/*
 * Le catalogue : les quiz publies et publics.
 *
 * --- Pourquoi une fonction pour une simple liste -----------------------
 *
 * L'ecran montre le nombre d'etapes de chaque quiz — c'est ce qui dit si on a
 * trois minutes ou vingt. Ce nombre se compte dans `quiz_steps`, que les roles
 * client ne lisent pas, et c'est voulu : voir l'en-tete du fichier.
 *
 * En PostgREST il faudrait soit ouvrir `quiz_steps` a la lecture — donc
 * renoncer au dispositif qui protege la correction — soit faire une seconde
 * requete par quiz. La fonction rend la liste et les comptes en une lecture.
 *
 * --- Le filtre est DANS la fonction ------------------------------------
 *
 * `security definer` : les politiques de `quizzes` ne s'appliquent pas ici.
 * Le `where status = 'PUBLISHED' and visibility = 'PUBLIC'` n'est donc pas une
 * redite de la politique, c'est **la seule** barriere sur ce chemin. L'oublier
 * publierait les brouillons de tout le monde.
 */
create or replace function quiz_catalogue(
  p_matiere text default null,
  p_niveau  text default null
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(ligne order by ligne->>'createdAt' desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
             'id', q.id,
             'title', q.title,
             'kind', q.kind,
             'subjectId', q.subject_id,
             'levelIds', q.level_ids,
             'teacherId', q.teacher_id,
             'etapes', (
               select count(*) from quiz_steps s where s.quiz_id = q.id
             ),
             'secondes', coalesce(
               (select sum(s.secondes) from quiz_steps s where s.quiz_id = q.id),
               0
             ),
             'createdAt', q.created_at
           ) as ligne
      from quizzes q
     where q.status = 'PUBLISHED'
       and q.visibility = 'PUBLIC'
       and (p_matiere is null or q.subject_id = p_matiere)
       -- Les niveaux sont joints par des virgules, comme sur `video_courses`.
       -- On encadre les deux cotes pour ne pas faire repondre « lvl_6 » a une
       -- recherche de « lvl_6e ».
       and (
         p_niveau is null
         or (',' || q.level_ids || ',') like ('%,' || p_niveau || ',%')
       )
  ) s;
$$;

comment on function quiz_catalogue(text, text) is
  'Les quiz publies et publics, avec leur nombre d''etapes. Le filtre est '
  'dans la fonction : `security definer` ignore les politiques, donc ce '
  'where est la seule barriere de ce chemin.';

revoke all on function quiz_catalogue(text, text) from public;
revoke all on function quiz_catalogue(text, text) from anon;
revoke all on function quiz_catalogue(text, text) from authenticated;

/*
 * Les quiz d'un professeur, brouillons compris.
 *
 * C'est l'ecran ou il retrouve une saisie interrompue. Sans lui, un brouillon
 * ecrit en base serait inatteignable — on aurait pris la peine de ne rien
 * perdre, et perdu le chemin pour y revenir.
 */
create or replace function quiz_de_professeur(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(ligne order by ligne->>'updatedAt' desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
             'id', q.id,
             'title', q.title,
             'kind', q.kind,
             'subjectId', q.subject_id,
             'levelIds', q.level_ids,
             'status', q.status,
             'visibility', q.visibility,
             'etapes', (
               select count(*) from quiz_steps s where s.quiz_id = q.id
             ),
             'updatedAt', q.updated_at
           ) as ligne
      from quizzes q
      join teachers t on t.id = q.teacher_id
     where t.user_id = p_user
  ) s;
$$;

comment on function quiz_de_professeur(uuid) is
  'Les quiz d''un professeur, brouillons compris : c''est le chemin de '
  'retour vers une saisie interrompue.';

revoke all on function quiz_de_professeur(uuid) from public;
revoke all on function quiz_de_professeur(uuid) from anon;
revoke all on function quiz_de_professeur(uuid) from authenticated;

-- === RLS ================================================================
--
-- `quizzes` : la vitrine est publique — titre, matiere, niveau. Rien de
-- secret n'y est, et le catalogue doit pouvoir la lire.
--
-- `quiz_steps` et `quiz_answers` : **aucune politique de lecture**. Ce n'est
-- pas un oubli, c'est le dispositif decrit en tete de fichier. RLS refuse par
-- defaut, donc ni `anon` ni `authenticated` ne lit ces tables, et la
-- correction ne peut pas fuir par une requete directe.

alter table quizzes enable row level security;
alter table quiz_steps enable row level security;
alter table quiz_answers enable row level security;

drop policy if exists quizzes_vitrine on quizzes;
create policy quizzes_vitrine on quizzes
  for select
  using (status = 'PUBLISHED' and visibility = 'PUBLIC');

drop policy if exists quizzes_son_auteur on quizzes;
create policy quizzes_son_auteur on quizzes
  for all
  using (teacher_id = my_teacher_id())
  with check (teacher_id = my_teacher_id());
