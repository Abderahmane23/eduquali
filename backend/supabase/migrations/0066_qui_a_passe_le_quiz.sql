-- =========================================================================
-- 0066 — Qui a passe le quiz, et comment il s'en est sorti
-- =========================================================================
--
-- Demande du 08/11 : un professeur ne voyait pas qui avait passe son quiz ni
-- ce qu'il avait obtenu. La note s'affichait sur l'ecran de l'eleve et
-- disparaissait — `corriger_etape` est `stable`, elle ne garde rien.
--
-- --- La question que l'auteur d'origine avait laissee ouverte ------------
--
-- Le commentaire de `corriger_etape` la posait en toutes lettres :
--
--     « N'ecrit rien : conserver une tentative demande d'abord de trancher
--       ce que vaut une etape dont le temps est ecoule. »
--
-- Une etape est minutee (`quiz_steps.secondes`, de 3 a 300). Il fallait donc
-- choisir ce qu'on inscrit quand le chrono tombe sans reponse.
--
-- **Une etape sans reponse n'a pas de ligne.** Ni juste, ni fausse : absente.
--
-- La compter comme fausse melangerait « il ne savait pas » et « il n'y est
-- pas arrive », et ce sont deux lectures opposees pour le professeur : dix
-- faux a l'etape 9 veut dire que la classe a une lacune, dix absences a
-- l'etape 9 veut dire que le chrono de l'etape 9 est trop court. Le second
-- est un defaut de l'enonce, pas de la classe.
--
-- L'absence se deduit sans colonne de plus : `nombre d'etapes du quiz` moins
-- `lignes de cet eleve`. Un booleen suffit donc la ou un etat a trois
-- valeurs aurait demande au client de signaler l'expiration — c'est-a-dire
-- un protocole de plus, et une facon de plus de se tromper.
--
-- --- Pourquoi le professeur voit le « qui », ici et pas ailleurs ---------
--
-- ⚠ Ce choix traverse une position ecrite ailleurs dans ce schema, et il
-- faut le dire franchement. Au-dessus de `course_views` et `course_likes` :
--
--     « Un professeur ne voit pas qui a regarde son cours, et c'est voulu :
--       il a besoin du combien pour etre paye, pas du qui. »
--
-- Cette phrase raisonne sur la **consommation** : ce qu'une personne regarde
-- et ce qu'elle aime la concerne seule, et ce sont souvent des mineurs.
--
-- Un quiz n'est pas de la consommation, c'est un devoir que le professeur a
-- donne. Savoir qui a repondu quoi, c'est corriger — le meme geste qu'un
-- cahier ramasse en classe. La distinction tient donc sur ce que le
-- professeur a besoin de faire, exactement comme la phrase d'origine.
--
-- Ce qu'on inscrit reste le minimum : l'etape, juste ou faux, et quand. Pas
-- les reponses cochees. Un professeur a besoin de savoir que l'etape 4 n'est
-- pas passee, pas de relire le cheminement d'un eleve de quinze ans.
--
-- --- L'essai du professeur ne s'inscrit pas -----------------------------
--
-- `PasserQuiz essai` est la relecture par l'auteur : « Essai — rien n'est
-- compte ». Le client appelle **la meme** correction dans les deux modes, et
-- c'est le Worker qui choisit : `corriger_etape` pour un essai,
-- `repondre_etape` pour un vrai passage. Sans cela, un professeur qui relit
-- son quiz apparaitrait dans ses propres resultats.

begin;

-- --- La table ------------------------------------------------------------
--
-- Clef primaire `(user_id, step_id)` : repasser une etape remplace la ligne
-- plutot que d'en empiler une seconde. Un quiz se reprend, et c'est le
-- dernier etat qui interesse — garder l'historique des tentatives demande de
-- savoir ce qu'est une « tentative », et rien dans le produit ne la delimite
-- aujourd'hui.
--
-- `quiz_id` est denormalise : il se deduit de `step_id` par une jointure,
-- mais la politique de lecture et la requete du professeur le lisent a
-- chaque fois, et une jointure dans une politique RLS se paie sur chaque
-- ligne rendue.
create table if not exists quiz_attempts (
  quiz_id     text not null references quizzes (id) on delete cascade,
  step_id     text not null references quiz_steps (id) on delete cascade,
  user_id     uuid not null references profiles (id) on delete cascade,
  juste       boolean not null,
  answered_at timestamptz not null default now(),
  primary key (user_id, step_id)
);

create index if not exists quiz_attempts_quiz_idx
  on quiz_attempts (quiz_id, user_id);

-- --- Qui lit ------------------------------------------------------------
alter table quiz_attempts enable row level security;

create policy "tentative : l eleve et son professeur" on quiz_attempts
  for select using (
    user_id = auth.uid()
    or exists (
      select 1
        from quizzes q
        join teachers t on t.id = q.teacher_id
       where q.id = quiz_attempts.quiz_id
         and t.user_id = auth.uid()
    )
  );

-- Aucune politique d'ecriture : tout passe par le Worker, comme pour les vues
-- et les j'aime. Un client qui inscrirait lui-meme choisirait son `juste`, et
-- la note ne vaudrait plus rien.

-- --- La correction qui inscrit -------------------------------------------
--
-- Elle **appelle** `corriger_etape` au lieu de recopier sa logique : juger
-- « l'ensemble coche est exactement l'ensemble des vraies » est la regle du
-- produit, et deux copies d'une regle finissent par en faire deux.
create or replace function repondre_etape(
  p_etape   text,
  p_cochees text[],
  p_user    uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_verdict jsonb;
  v_quiz    text;
begin
  select quiz_id into v_quiz from quiz_steps where id = p_etape;
  if v_quiz is null then
    raise exception 'etape inconnue' using errcode = '42704';
  end if;

  v_verdict := corriger_etape(p_etape, p_cochees);

  insert into quiz_attempts (quiz_id, step_id, user_id, juste)
  values (v_quiz, p_etape, p_user, (v_verdict->>'juste')::boolean)
  on conflict (user_id, step_id) do update
    set juste = excluded.juste,
        answered_at = now();

  return v_verdict;
end;
$$;

comment on function repondre_etape(text, text[], uuid) is
  'Corrige une etape ET inscrit le resultat. L''essai du professeur passe '
  'par corriger_etape, qui n''inscrit rien.';

-- Meme fermeture que `corriger_etape` : appelee par le Worker sous la cle de
-- service, jamais depuis un client. Elle prend un `p_user` en argument —
-- ouverte aux roles publics, n'importe qui inscrirait une note au nom de
-- n'importe qui.
revoke all on function repondre_etape(text, text[], uuid) from public;
revoke all on function repondre_etape(text, text[], uuid) from anon;
revoke all on function repondre_etape(text, text[], uuid) from authenticated;

-- --- Ce que le professeur lit ---------------------------------------------
--
-- Une fonction, et pas une requete dans la route. La regle de 0062 est
-- absolue, et `les-quiz.test.ts` la garde : aucune route ne lit `quiz_steps`
-- ni `quiz_answers` en direct, parce que la cle de service ignore les
-- politiques — une seule lecture directe de `quiz_answers` rendrait la
-- colonne `correcte`, c'est-a-dire les bonnes reponses.
--
-- Compter les etapes est inoffensif en soi. La ligne reste nette quand on ne
-- la franchit jamais, et un comptage est un mauvais motif pour la franchir.
create or replace function resultats_du_quiz(p_quiz text, p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_titre   text;
  v_etapes  integer;
  v_eleves  jsonb;
begin
  -- Le meme refus pour un quiz absent et pour celui d'un autre : distinguer
  -- les deux ferait de cette fonction un annuaire d'identifiants.
  select q.title into v_titre
    from quizzes q
    join teachers t on t.id = q.teacher_id
   where q.id = p_quiz
     and t.user_id = p_user;

  if v_titre is null then
    raise exception 'quiz inaccessible' using errcode = '42501';
  end if;

  select count(*) into v_etapes from quiz_steps where quiz_id = p_quiz;

  select coalesce(jsonb_agg(l order by l->>'justes', l->>'nom'), '[]'::jsonb)
    into v_eleves
    from (
      select jsonb_build_object(
               'userId', a.user_id,
               -- Un profil incomplet se lit « Eleve » plutot qu'une ligne
               -- vide : la liste doit rester lisible.
               'nom', nullif(btrim(coalesce(pr.first_name, '') || ' '
                                  || coalesce(pr.last_name, '')), ''),
               'repondues', count(*),
               'justes', count(*) filter (where a.juste),
               'dernierPassage', max(a.answered_at)
             ) as l
        from quiz_attempts a
        join profiles pr on pr.id = a.user_id
       where a.quiz_id = p_quiz
       group by a.user_id, pr.first_name, pr.last_name
    ) s;

  return jsonb_build_object(
    'quizId', p_quiz,
    'titre', v_titre,
    'etapes', v_etapes,
    'eleves', v_eleves
  );
end;
$$;

comment on function resultats_du_quiz(text, uuid) is
  'Par eleve : repondues, justes, dernier passage. Les etapes sans reponse '
  'se deduisent (etapes - repondues) : elles n''ont pas de ligne.';

revoke all on function resultats_du_quiz(text, uuid) from public;
revoke all on function resultats_du_quiz(text, uuid) from anon;
revoke all on function resultats_du_quiz(text, uuid) from authenticated;

commit;
