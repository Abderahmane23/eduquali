-- =============================================================================
-- 0095 — Demander à son professeur, et un quiz de bienvenue (20/12)
-- =============================================================================
--
-- Décision du propriétaire : « a screen should never appear empty ». Deux
-- pistes retenues demandent la base :
--
-- 1. **Demander à son professeur.** Un élève qui attend un quiz, un cours
--    vidéo ou une séance le dit d'un geste ; le professeur est prévenu, et son
--    tableau de bord compte les demandes. Une ligne par élève, par professeur
--    et par type : redemander rafraîchit la date, sans doublon.
--
-- 2. **Un quiz de bienvenue, publié par EduQuali.** Le catalogue des quiz
--    n'est jamais vide au premier jour, et le premier quiz terminé rapporte
--    ses 80 points. Un quiz sans professeur (`teacher_id` nul) est celui
--    d'EduQuali : aucun faux compte de professeur n'apparaît dans l'annuaire.
--    Les fonctions du côté professeur (saisie, publication, essai) joignent
--    `teachers` et ne le voient donc pas ; celles de l'élève (`quiz_a_passer`,
--    `repondre_etape`, le barème des points) n'en dépendent pas.
--
-- Chaque réponse du quiz repose sur une règle du produit : quinze places par
-- séance, le rattrapage par l'enregistrement, 80 points par quiz terminé
-- (0089), aucune carte bancaire à l'inscription, les points échangés contre
-- des forfaits internet (0090, 0094).
-- =============================================================================

begin;

-- --- 1. Les demandes ----------------------------------------------------------

create table if not exists demandes_aux_professeurs (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  text not null references teachers (id) on delete cascade,
  user_id     uuid not null references profiles (id) on delete cascade,
  quoi        text not null check (quoi in ('QUIZ', 'COURS_VIDEO', 'SEANCE')),
  cree_le     timestamptz not null default now(),
  unique (teacher_id, user_id, quoi)
);

create index if not exists demandes_aux_professeurs_prof_idx
  on demandes_aux_professeurs (teacher_id, cree_le desc);

-- Aucune politique : seul le serveur, sous la clé de service, lit et écrit.
alter table demandes_aux_professeurs enable row level security;

comment on table demandes_aux_professeurs is
  'Un élève attend un quiz, un cours vidéo ou une séance de ce professeur '
  '(20/12). Une ligne par élève, professeur et type ; redemander rafraîchit '
  'cree_le.';

-- --- 2. Le quiz de bienvenue ---------------------------------------------------

alter table quizzes alter column teacher_id drop not null;

comment on column quizzes.teacher_id is
  'Le professeur qui a écrit le quiz. Nul : un quiz publié par EduQuali '
  '(0095), que personne ne modifie depuis un client.';

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility)
values ('bienvenue-eduquali', null, 'Découvrir EduQuali en 5 questions', 'QA', null, '', 'PUBLISHED', 'PUBLIC')
on conflict (id) do nothing;

insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('bienvenue-1', 'bienvenue-eduquali', 1, 20, 'Combien d’élèves au plus suivent une séance en direct ?'),
  ('bienvenue-2', 'bienvenue-eduquali', 2, 25, 'La connexion coupe pendant la séance. Que se passe-t-il ?'),
  ('bienvenue-3', 'bienvenue-eduquali', 3, 20, 'Combien de points rapporte un quiz terminé ?'),
  ('bienvenue-4', 'bienvenue-eduquali', 4, 20, 'Faut-il une carte bancaire pour créer son compte ?'),
  ('bienvenue-5', 'bienvenue-eduquali', 5, 20, 'Contre quoi échangez-vous vos points dans la boutique ?')
on conflict (id) do nothing;

insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('bienvenue-1-a', 'bienvenue-1', 1, '15 élèves', true),
  ('bienvenue-1-b', 'bienvenue-1', 2, '30 élèves', false),
  ('bienvenue-1-c', 'bienvenue-1', 3, '100 élèves', false),
  ('bienvenue-2-a', 'bienvenue-2', 1, 'Je reviens dans la salle et je rattrape sur l’enregistrement', true),
  ('bienvenue-2-b', 'bienvenue-2', 2, 'La séance est perdue', false),
  ('bienvenue-2-c', 'bienvenue-2', 3, 'Je dois la payer une seconde fois', false),
  ('bienvenue-3-a', 'bienvenue-3', 1, '10 points', false),
  ('bienvenue-3-b', 'bienvenue-3', 2, '80 points', true),
  ('bienvenue-3-c', 'bienvenue-3', 3, '1 000 points', false),
  ('bienvenue-4-a', 'bienvenue-4', 1, 'Non', true),
  ('bienvenue-4-b', 'bienvenue-4', 2, 'Oui', false),
  ('bienvenue-5-a', 'bienvenue-5', 1, 'Des forfaits internet', true),
  ('bienvenue-5-b', 'bienvenue-5', 2, 'De l’argent liquide', false),
  ('bienvenue-5-c', 'bienvenue-5', 3, 'Des notes de classe', false)
on conflict (id) do nothing;

commit;
