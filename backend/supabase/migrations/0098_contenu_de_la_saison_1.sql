-- =============================================================================
-- 0098 — Le contenu de la saison 1 : examens blancs et épreuves (20/12)
-- =============================================================================
--
-- 8 examens blancs de 10 questions (BEPC et BAC) et 40 épreuves de 5 questions
-- (20 semaines des Olympiades, BEPC et BAC). Tiré de shared/contenus/saison-1.json.
--
-- **Rien n'est publié.** Tout arrive HIDDEN et PRIVATE : un professeur relit
-- dans le back-office (« Contenus à relire »), puis l'équipe publie. Ce ne
-- sont pas des sujets officiels, et aucun titre ne le prétend.
--
-- Les épreuves sont programmées dès maintenant ; une épreuve non publiée ne
-- s'affiche pas chez l'élève (0097 et la route /olympiades/moi).
-- =============================================================================

begin;

-- --- Les examens blancs ---------------------------------------------------

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('eduquali-examen-bepc-math', null, 'Mathématiques · examen blanc du BEPC', 'QA', 'sub_math', 'lvl_10', 'HIDDEN', 'PRIVATE', 'BEPC', 60) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('eduquali-examen-bepc-math-01', 'eduquali-examen-bepc-math', 1, 60, 'Développez (x + 3)².'),
  ('eduquali-examen-bepc-math-02', 'eduquali-examen-bepc-math', 2, 60, 'Résolvez 2x − 5 = 7.'),
  ('eduquali-examen-bepc-math-03', 'eduquali-examen-bepc-math', 3, 60, 'Factorisez x² − 16.'),
  ('eduquali-examen-bepc-math-04', 'eduquali-examen-bepc-math', 4, 60, 'Un triangle rectangle a des côtés de l’angle droit de 6 cm et 8 cm. Combien mesure l’hypoténuse ?'),
  ('eduquali-examen-bepc-math-05', 'eduquali-examen-bepc-math', 5, 60, 'Combien font 25 % de 840 ?'),
  ('eduquali-examen-bepc-math-06', 'eduquali-examen-bepc-math', 6, 60, 'Quel est le PGCD de 36 et 48 ?'),
  ('eduquali-examen-bepc-math-07', 'eduquali-examen-bepc-math', 7, 60, 'Quel est le coefficient directeur de la droite y = 3x − 2 ?'),
  ('eduquali-examen-bepc-math-08', 'eduquali-examen-bepc-math', 8, 60, 'Simplifiez √50.'),
  ('eduquali-examen-bepc-math-09', 'eduquali-examen-bepc-math', 9, 60, 'Quelle est l’aire d’un disque de rayon 3 cm (π ≈ 3,14) ?'),
  ('eduquali-examen-bepc-math-10', 'eduquali-examen-bepc-math', 10, 60, 'Résolvez le système x + y = 10 et x − y = 2.')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('eduquali-examen-bepc-math-01-1', 'eduquali-examen-bepc-math-01', 1, 'x² + 6x + 9', true),
  ('eduquali-examen-bepc-math-01-2', 'eduquali-examen-bepc-math-01', 2, 'x² + 3x + 9', false),
  ('eduquali-examen-bepc-math-01-3', 'eduquali-examen-bepc-math-01', 3, '2x + 6', false),
  ('eduquali-examen-bepc-math-01-4', 'eduquali-examen-bepc-math-01', 4, 'x² + 9', false),
  ('eduquali-examen-bepc-math-02-1', 'eduquali-examen-bepc-math-02', 1, 'x = 1', false),
  ('eduquali-examen-bepc-math-02-2', 'eduquali-examen-bepc-math-02', 2, 'x = 12', false),
  ('eduquali-examen-bepc-math-02-3', 'eduquali-examen-bepc-math-02', 3, 'x = 6', true),
  ('eduquali-examen-bepc-math-02-4', 'eduquali-examen-bepc-math-02', 4, 'x = −1', false),
  ('eduquali-examen-bepc-math-03-1', 'eduquali-examen-bepc-math-03', 1, '(x − 8)(x + 8)', false),
  ('eduquali-examen-bepc-math-03-2', 'eduquali-examen-bepc-math-03', 2, 'x(x − 16)', false),
  ('eduquali-examen-bepc-math-03-3', 'eduquali-examen-bepc-math-03', 3, '(x − 4)(x + 4)', true),
  ('eduquali-examen-bepc-math-03-4', 'eduquali-examen-bepc-math-03', 4, '(x − 4)²', false),
  ('eduquali-examen-bepc-math-04-1', 'eduquali-examen-bepc-math-04', 1, '12 cm', false),
  ('eduquali-examen-bepc-math-04-2', 'eduquali-examen-bepc-math-04', 2, '100 cm', false),
  ('eduquali-examen-bepc-math-04-3', 'eduquali-examen-bepc-math-04', 3, '14 cm', false),
  ('eduquali-examen-bepc-math-04-4', 'eduquali-examen-bepc-math-04', 4, '10 cm', true),
  ('eduquali-examen-bepc-math-05-1', 'eduquali-examen-bepc-math-05', 1, '210', true),
  ('eduquali-examen-bepc-math-05-2', 'eduquali-examen-bepc-math-05', 2, '200', false),
  ('eduquali-examen-bepc-math-05-3', 'eduquali-examen-bepc-math-05', 3, '84', false),
  ('eduquali-examen-bepc-math-05-4', 'eduquali-examen-bepc-math-05', 4, '336', false),
  ('eduquali-examen-bepc-math-06-1', 'eduquali-examen-bepc-math-06', 1, '12', true),
  ('eduquali-examen-bepc-math-06-2', 'eduquali-examen-bepc-math-06', 2, '4', false),
  ('eduquali-examen-bepc-math-06-3', 'eduquali-examen-bepc-math-06', 3, '6', false),
  ('eduquali-examen-bepc-math-06-4', 'eduquali-examen-bepc-math-06', 4, '24', false),
  ('eduquali-examen-bepc-math-07-1', 'eduquali-examen-bepc-math-07', 1, '−3', false),
  ('eduquali-examen-bepc-math-07-2', 'eduquali-examen-bepc-math-07', 2, '−2', false),
  ('eduquali-examen-bepc-math-07-3', 'eduquali-examen-bepc-math-07', 3, '2', false),
  ('eduquali-examen-bepc-math-07-4', 'eduquali-examen-bepc-math-07', 4, '3', true),
  ('eduquali-examen-bepc-math-08-1', 'eduquali-examen-bepc-math-08', 1, '10√5', false),
  ('eduquali-examen-bepc-math-08-2', 'eduquali-examen-bepc-math-08', 2, '25√2', false),
  ('eduquali-examen-bepc-math-08-3', 'eduquali-examen-bepc-math-08', 3, '5√2', true),
  ('eduquali-examen-bepc-math-08-4', 'eduquali-examen-bepc-math-08', 4, '2√5', false),
  ('eduquali-examen-bepc-math-09-1', 'eduquali-examen-bepc-math-09', 1, '113,04 cm²', false),
  ('eduquali-examen-bepc-math-09-2', 'eduquali-examen-bepc-math-09', 2, '18,84 cm²', false),
  ('eduquali-examen-bepc-math-09-3', 'eduquali-examen-bepc-math-09', 3, '9,42 cm²', false),
  ('eduquali-examen-bepc-math-09-4', 'eduquali-examen-bepc-math-09', 4, '28,26 cm²', true),
  ('eduquali-examen-bepc-math-10-1', 'eduquali-examen-bepc-math-10', 1, 'x = 5 et y = 5', false),
  ('eduquali-examen-bepc-math-10-2', 'eduquali-examen-bepc-math-10', 2, 'x = 8 et y = 2', false),
  ('eduquali-examen-bepc-math-10-3', 'eduquali-examen-bepc-math-10', 3, 'x = 6 et y = 4', true),
  ('eduquali-examen-bepc-math-10-4', 'eduquali-examen-bepc-math-10', 4, 'x = 4 et y = 6', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('eduquali-examen-bepc-fran', null, 'Français · examen blanc du BEPC', 'QA', 'sub_fran', 'lvl_10', 'HIDDEN', 'PRIVATE', 'BEPC', 45) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('eduquali-examen-bepc-fran-01', 'eduquali-examen-bepc-fran', 1, 60, 'Dans « Les élèves que j’ai vus », avec quoi s’accorde « vus » ?'),
  ('eduquali-examen-bepc-fran-02', 'eduquali-examen-bepc-fran', 2, 60, '« Finir » au passé simple, 3e personne du pluriel :'),
  ('eduquali-examen-bepc-fran-03', 'eduquali-examen-bepc-fran', 3, 60, '« Cet homme est un lion. » Quelle figure de style ?'),
  ('eduquali-examen-bepc-fran-04', 'eduquali-examen-bepc-fran', 4, 60, 'Quelle phrase est à la voix passive ?'),
  ('eduquali-examen-bepc-fran-05', 'eduquali-examen-bepc-fran', 5, 60, 'Le pluriel de « un travail » :'),
  ('eduquali-examen-bepc-fran-06', 'eduquali-examen-bepc-fran', 6, 60, '« Bien qu’il pleuve, nous sortirons. » La subordonnée exprime :'),
  ('eduquali-examen-bepc-fran-07', 'eduquali-examen-bepc-fran', 7, 60, 'Un synonyme de « rapide » :'),
  ('eduquali-examen-bepc-fran-08', 'eduquali-examen-bepc-fran', 8, 60, 'Dans « Il faut que tu viennes », « viennes » est au :'),
  ('eduquali-examen-bepc-fran-09', 'eduquali-examen-bepc-fran', 9, 60, 'Lequel de ces mots est un adverbe ?'),
  ('eduquali-examen-bepc-fran-10', 'eduquali-examen-bepc-fran', 10, 60, 'Qui a écrit « L’Enfant noir » ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('eduquali-examen-bepc-fran-01-1', 'eduquali-examen-bepc-fran-01', 1, 'Avec le verbe « ai »', false),
  ('eduquali-examen-bepc-fran-01-2', 'eduquali-examen-bepc-fran-01', 2, 'Avec « que », mis pour « les élèves »', true),
  ('eduquali-examen-bepc-fran-01-3', 'eduquali-examen-bepc-fran-01', 3, 'Avec le sujet « j’ »', false),
  ('eduquali-examen-bepc-fran-01-4', 'eduquali-examen-bepc-fran-01', 4, 'Il ne s’accorde pas', false),
  ('eduquali-examen-bepc-fran-02-1', 'eduquali-examen-bepc-fran-02', 1, 'ils finirent', true),
  ('eduquali-examen-bepc-fran-02-2', 'eduquali-examen-bepc-fran-02', 2, 'ils finissaient', false),
  ('eduquali-examen-bepc-fran-02-3', 'eduquali-examen-bepc-fran-02', 3, 'ils finiront', false),
  ('eduquali-examen-bepc-fran-02-4', 'eduquali-examen-bepc-fran-02', 4, 'ils finissèrent', false),
  ('eduquali-examen-bepc-fran-03-1', 'eduquali-examen-bepc-fran-03', 1, 'Une hyperbole', false),
  ('eduquali-examen-bepc-fran-03-2', 'eduquali-examen-bepc-fran-03', 2, 'Une personnification', false),
  ('eduquali-examen-bepc-fran-03-3', 'eduquali-examen-bepc-fran-03', 3, 'Une métaphore', true),
  ('eduquali-examen-bepc-fran-03-4', 'eduquali-examen-bepc-fran-03', 4, 'Une comparaison', false),
  ('eduquali-examen-bepc-fran-04-1', 'eduquali-examen-bepc-fran-04', 1, 'L’élève lira le livre.', false),
  ('eduquali-examen-bepc-fran-04-2', 'eduquali-examen-bepc-fran-04', 2, 'L’élève lit le livre.', false),
  ('eduquali-examen-bepc-fran-04-3', 'eduquali-examen-bepc-fran-04', 3, 'Le livre est lu par l’élève.', true),
  ('eduquali-examen-bepc-fran-04-4', 'eduquali-examen-bepc-fran-04', 4, 'L’élève a lu le livre.', false),
  ('eduquali-examen-bepc-fran-05-1', 'eduquali-examen-bepc-fran-05', 1, 'des travails', false),
  ('eduquali-examen-bepc-fran-05-2', 'eduquali-examen-bepc-fran-05', 2, 'des travaille', false),
  ('eduquali-examen-bepc-fran-05-3', 'eduquali-examen-bepc-fran-05', 3, 'des travailx', false),
  ('eduquali-examen-bepc-fran-05-4', 'eduquali-examen-bepc-fran-05', 4, 'des travaux', true),
  ('eduquali-examen-bepc-fran-06-1', 'eduquali-examen-bepc-fran-06', 1, 'la cause', false),
  ('eduquali-examen-bepc-fran-06-2', 'eduquali-examen-bepc-fran-06', 2, 'la conséquence', false),
  ('eduquali-examen-bepc-fran-06-3', 'eduquali-examen-bepc-fran-06', 3, 'la concession', true),
  ('eduquali-examen-bepc-fran-06-4', 'eduquali-examen-bepc-fran-06', 4, 'le but', false),
  ('eduquali-examen-bepc-fran-07-1', 'eduquali-examen-bepc-fran-07', 1, 'lourd', false),
  ('eduquali-examen-bepc-fran-07-2', 'eduquali-examen-bepc-fran-07', 2, 'calme', false),
  ('eduquali-examen-bepc-fran-07-3', 'eduquali-examen-bepc-fran-07', 3, 'lent', false),
  ('eduquali-examen-bepc-fran-07-4', 'eduquali-examen-bepc-fran-07', 4, 'véloce', true),
  ('eduquali-examen-bepc-fran-08-1', 'eduquali-examen-bepc-fran-08', 1, 'présent du subjonctif', true),
  ('eduquali-examen-bepc-fran-08-2', 'eduquali-examen-bepc-fran-08', 2, 'présent de l’impératif', false),
  ('eduquali-examen-bepc-fran-08-3', 'eduquali-examen-bepc-fran-08', 3, 'présent de l’indicatif', false),
  ('eduquali-examen-bepc-fran-08-4', 'eduquali-examen-bepc-fran-08', 4, 'présent du conditionnel', false),
  ('eduquali-examen-bepc-fran-09-1', 'eduquali-examen-bepc-fran-09', 1, 'rapidement', true),
  ('eduquali-examen-bepc-fran-09-2', 'eduquali-examen-bepc-fran-09', 2, 'rapide', false),
  ('eduquali-examen-bepc-fran-09-3', 'eduquali-examen-bepc-fran-09', 3, 'rapidité', false),
  ('eduquali-examen-bepc-fran-09-4', 'eduquali-examen-bepc-fran-09', 4, 'rapides', false),
  ('eduquali-examen-bepc-fran-10-1', 'eduquali-examen-bepc-fran-10', 1, 'Djibril Tamsir Niane', false),
  ('eduquali-examen-bepc-fran-10-2', 'eduquali-examen-bepc-fran-10', 2, 'Camara Laye', true),
  ('eduquali-examen-bepc-fran-10-3', 'eduquali-examen-bepc-fran-10', 3, 'Williams Sassine', false),
  ('eduquali-examen-bepc-fran-10-4', 'eduquali-examen-bepc-fran-10', 4, 'Tierno Monénembo', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('eduquali-examen-bepc-phys', null, 'Physique-Chimie · examen blanc du BEPC', 'QA', 'sub_phys', 'lvl_10', 'HIDDEN', 'PRIVATE', 'BEPC', 45) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('eduquali-examen-bepc-phys-01', 'eduquali-examen-bepc-phys', 1, 60, 'Quelle est l’unité de l’intensité du courant électrique ?'),
  ('eduquali-examen-bepc-phys-02', 'eduquali-examen-bepc-phys', 2, 60, 'Quelle est la loi d’Ohm ?'),
  ('eduquali-examen-bepc-phys-03', 'eduquali-examen-bepc-phys', 3, 60, 'Une résistance de 10 Ω est traversée par un courant de 2 A. Quelle est la tension à ses bornes ?'),
  ('eduquali-examen-bepc-phys-04', 'eduquali-examen-bepc-phys', 4, 60, 'Quelle est la formule chimique de l’eau ?'),
  ('eduquali-examen-bepc-phys-05', 'eduquali-examen-bepc-phys', 5, 60, 'Le passage de l’état solide à l’état liquide s’appelle :'),
  ('eduquali-examen-bepc-phys-06', 'eduquali-examen-bepc-phys', 6, 60, 'La masse volumique de l’eau vaut environ :'),
  ('eduquali-examen-bepc-phys-07', 'eduquali-examen-bepc-phys', 7, 60, 'Quel est le poids d’un objet de masse 2 kg (g = 10 N/kg) ?'),
  ('eduquali-examen-bepc-phys-08', 'eduquali-examen-bepc-phys', 8, 60, 'Une solution de pH 3 est :'),
  ('eduquali-examen-bepc-phys-09', 'eduquali-examen-bepc-phys', 9, 60, 'Une voiture parcourt 120 km en 2 h. Quelle est sa vitesse moyenne ?'),
  ('eduquali-examen-bepc-phys-10', 'eduquali-examen-bepc-phys', 10, 60, 'Dans un atome, les électrons portent une charge :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('eduquali-examen-bepc-phys-01-1', 'eduquali-examen-bepc-phys-01', 1, 'l’ohm', false),
  ('eduquali-examen-bepc-phys-01-2', 'eduquali-examen-bepc-phys-01', 2, 'le watt', false),
  ('eduquali-examen-bepc-phys-01-3', 'eduquali-examen-bepc-phys-01', 3, 'le volt', false),
  ('eduquali-examen-bepc-phys-01-4', 'eduquali-examen-bepc-phys-01', 4, 'l’ampère', true),
  ('eduquali-examen-bepc-phys-02-1', 'eduquali-examen-bepc-phys-02', 1, 'U = R / I', false),
  ('eduquali-examen-bepc-phys-02-2', 'eduquali-examen-bepc-phys-02', 2, 'U = I / R', false),
  ('eduquali-examen-bepc-phys-02-3', 'eduquali-examen-bepc-phys-02', 3, 'U = R + I', false),
  ('eduquali-examen-bepc-phys-02-4', 'eduquali-examen-bepc-phys-02', 4, 'U = R × I', true),
  ('eduquali-examen-bepc-phys-03-1', 'eduquali-examen-bepc-phys-03', 1, '20 V', true),
  ('eduquali-examen-bepc-phys-03-2', 'eduquali-examen-bepc-phys-03', 2, '0,2 V', false),
  ('eduquali-examen-bepc-phys-03-3', 'eduquali-examen-bepc-phys-03', 3, '5 V', false),
  ('eduquali-examen-bepc-phys-03-4', 'eduquali-examen-bepc-phys-03', 4, '12 V', false),
  ('eduquali-examen-bepc-phys-04-1', 'eduquali-examen-bepc-phys-04', 1, 'H₂O₂', false),
  ('eduquali-examen-bepc-phys-04-2', 'eduquali-examen-bepc-phys-04', 2, 'OH', false),
  ('eduquali-examen-bepc-phys-04-3', 'eduquali-examen-bepc-phys-04', 3, 'HO₂', false),
  ('eduquali-examen-bepc-phys-04-4', 'eduquali-examen-bepc-phys-04', 4, 'H₂O', true),
  ('eduquali-examen-bepc-phys-05-1', 'eduquali-examen-bepc-phys-05', 1, 'la fusion', true),
  ('eduquali-examen-bepc-phys-05-2', 'eduquali-examen-bepc-phys-05', 2, 'la solidification', false),
  ('eduquali-examen-bepc-phys-05-3', 'eduquali-examen-bepc-phys-05', 3, 'la vaporisation', false),
  ('eduquali-examen-bepc-phys-05-4', 'eduquali-examen-bepc-phys-05', 4, 'la condensation', false),
  ('eduquali-examen-bepc-phys-06-1', 'eduquali-examen-bepc-phys-06', 1, '10 g/cm³', false),
  ('eduquali-examen-bepc-phys-06-2', 'eduquali-examen-bepc-phys-06', 2, '0,1 g/cm³', false),
  ('eduquali-examen-bepc-phys-06-3', 'eduquali-examen-bepc-phys-06', 3, '100 g/cm³', false),
  ('eduquali-examen-bepc-phys-06-4', 'eduquali-examen-bepc-phys-06', 4, '1 g/cm³', true),
  ('eduquali-examen-bepc-phys-07-1', 'eduquali-examen-bepc-phys-07', 1, '20 N', true),
  ('eduquali-examen-bepc-phys-07-2', 'eduquali-examen-bepc-phys-07', 2, '200 N', false),
  ('eduquali-examen-bepc-phys-07-3', 'eduquali-examen-bepc-phys-07', 3, '2 N', false),
  ('eduquali-examen-bepc-phys-07-4', 'eduquali-examen-bepc-phys-07', 4, '0,2 N', false),
  ('eduquali-examen-bepc-phys-08-1', 'eduquali-examen-bepc-phys-08', 1, 'neutre', false),
  ('eduquali-examen-bepc-phys-08-2', 'eduquali-examen-bepc-phys-08', 2, 'acide', true),
  ('eduquali-examen-bepc-phys-08-3', 'eduquali-examen-bepc-phys-08', 3, 'basique', false),
  ('eduquali-examen-bepc-phys-08-4', 'eduquali-examen-bepc-phys-08', 4, 'salée', false),
  ('eduquali-examen-bepc-phys-09-1', 'eduquali-examen-bepc-phys-09', 1, '122 km/h', false),
  ('eduquali-examen-bepc-phys-09-2', 'eduquali-examen-bepc-phys-09', 2, '60 km/h', true),
  ('eduquali-examen-bepc-phys-09-3', 'eduquali-examen-bepc-phys-09', 3, '240 km/h', false),
  ('eduquali-examen-bepc-phys-09-4', 'eduquali-examen-bepc-phys-09', 4, '30 km/h', false),
  ('eduquali-examen-bepc-phys-10-1', 'eduquali-examen-bepc-phys-10', 1, 'positive', false),
  ('eduquali-examen-bepc-phys-10-2', 'eduquali-examen-bepc-phys-10', 2, 'nulle', false),
  ('eduquali-examen-bepc-phys-10-3', 'eduquali-examen-bepc-phys-10', 3, 'négative', true),
  ('eduquali-examen-bepc-phys-10-4', 'eduquali-examen-bepc-phys-10', 4, 'variable selon l’atome', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('eduquali-examen-bepc-biol', null, 'Biologie · examen blanc du BEPC', 'QA', 'sub_biol', 'lvl_10', 'HIDDEN', 'PRIVATE', 'BEPC', 45) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('eduquali-examen-bepc-biol-01', 'eduquali-examen-bepc-biol', 1, 60, 'Où se fait principalement la photosynthèse ?'),
  ('eduquali-examen-bepc-biol-02', 'eduquali-examen-bepc-biol', 2, 60, 'Quel gaz la plante rejette-t-elle pendant la photosynthèse ?'),
  ('eduquali-examen-bepc-biol-03', 'eduquali-examen-bepc-biol', 3, 60, 'Quelle est l’unité de base des êtres vivants ?'),
  ('eduquali-examen-bepc-biol-04', 'eduquali-examen-bepc-biol', 4, 60, 'Combien de cavités compte le cœur humain ?'),
  ('eduquali-examen-bepc-biol-05', 'eduquali-examen-bepc-biol', 5, 60, 'Le paludisme est transmis par :'),
  ('eduquali-examen-bepc-biol-06', 'eduquali-examen-bepc-biol', 6, 60, 'Quel organe filtre le sang et produit l’urine ?'),
  ('eduquali-examen-bepc-biol-07', 'eduquali-examen-bepc-biol', 7, 60, 'Où commence la digestion de l’amidon ?'),
  ('eduquali-examen-bepc-biol-08', 'eduquali-examen-bepc-biol', 8, 60, 'Les globules rouges transportent surtout :'),
  ('eduquali-examen-bepc-biol-09', 'eduquali-examen-bepc-biol', 9, 60, 'Combien de chromosomes compte une cellule humaine ordinaire ?'),
  ('eduquali-examen-bepc-biol-10', 'eduquali-examen-bepc-biol', 10, 60, 'Le VIH s’attaque principalement :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('eduquali-examen-bepc-biol-01-1', 'eduquali-examen-bepc-biol-01', 1, 'dans les fleurs', false),
  ('eduquali-examen-bepc-biol-01-2', 'eduquali-examen-bepc-biol-01', 2, 'dans les graines', false),
  ('eduquali-examen-bepc-biol-01-3', 'eduquali-examen-bepc-biol-01', 3, 'dans les racines', false),
  ('eduquali-examen-bepc-biol-01-4', 'eduquali-examen-bepc-biol-01', 4, 'dans les feuilles', true),
  ('eduquali-examen-bepc-biol-02-1', 'eduquali-examen-bepc-biol-02', 1, 'l’azote', false),
  ('eduquali-examen-bepc-biol-02-2', 'eduquali-examen-bepc-biol-02', 2, 'le dioxygène', true),
  ('eduquali-examen-bepc-biol-02-3', 'eduquali-examen-bepc-biol-02', 3, 'le méthane', false),
  ('eduquali-examen-bepc-biol-02-4', 'eduquali-examen-bepc-biol-02', 4, 'le dioxyde de carbone', false),
  ('eduquali-examen-bepc-biol-03-1', 'eduquali-examen-bepc-biol-03', 1, 'le tissu', false),
  ('eduquali-examen-bepc-biol-03-2', 'eduquali-examen-bepc-biol-03', 2, 'l’appareil', false),
  ('eduquali-examen-bepc-biol-03-3', 'eduquali-examen-bepc-biol-03', 3, 'la cellule', true),
  ('eduquali-examen-bepc-biol-03-4', 'eduquali-examen-bepc-biol-03', 4, 'l’organe', false),
  ('eduquali-examen-bepc-biol-04-1', 'eduquali-examen-bepc-biol-04', 1, '2', false),
  ('eduquali-examen-bepc-biol-04-2', 'eduquali-examen-bepc-biol-04', 2, '3', false),
  ('eduquali-examen-bepc-biol-04-3', 'eduquali-examen-bepc-biol-04', 3, '4', true),
  ('eduquali-examen-bepc-biol-04-4', 'eduquali-examen-bepc-biol-04', 4, '6', false),
  ('eduquali-examen-bepc-biol-05-1', 'eduquali-examen-bepc-biol-05', 1, 'la puce', false),
  ('eduquali-examen-bepc-biol-05-2', 'eduquali-examen-bepc-biol-05', 2, 'la mouche tsé-tsé', false),
  ('eduquali-examen-bepc-biol-05-3', 'eduquali-examen-bepc-biol-05', 3, 'l’anophèle femelle', true),
  ('eduquali-examen-bepc-biol-05-4', 'eduquali-examen-bepc-biol-05', 4, 'le cafard', false),
  ('eduquali-examen-bepc-biol-06-1', 'eduquali-examen-bepc-biol-06', 1, 'l’estomac', false),
  ('eduquali-examen-bepc-biol-06-2', 'eduquali-examen-bepc-biol-06', 2, 'le pancréas', false),
  ('eduquali-examen-bepc-biol-06-3', 'eduquali-examen-bepc-biol-06', 3, 'le rein', true),
  ('eduquali-examen-bepc-biol-06-4', 'eduquali-examen-bepc-biol-06', 4, 'le foie', false),
  ('eduquali-examen-bepc-biol-07-1', 'eduquali-examen-bepc-biol-07', 1, 'dans le gros intestin', false),
  ('eduquali-examen-bepc-biol-07-2', 'eduquali-examen-bepc-biol-07', 2, 'dans l’estomac', false),
  ('eduquali-examen-bepc-biol-07-3', 'eduquali-examen-bepc-biol-07', 3, 'dans la bouche', true),
  ('eduquali-examen-bepc-biol-07-4', 'eduquali-examen-bepc-biol-07', 4, 'dans l’intestin grêle', false),
  ('eduquali-examen-bepc-biol-08-1', 'eduquali-examen-bepc-biol-08', 1, 'les anticorps', false),
  ('eduquali-examen-bepc-biol-08-2', 'eduquali-examen-bepc-biol-08', 2, 'les hormones', false),
  ('eduquali-examen-bepc-biol-08-3', 'eduquali-examen-bepc-biol-08', 3, 'les vitamines', false),
  ('eduquali-examen-bepc-biol-08-4', 'eduquali-examen-bepc-biol-08', 4, 'le dioxygène', true),
  ('eduquali-examen-bepc-biol-09-1', 'eduquali-examen-bepc-biol-09', 1, '44', false),
  ('eduquali-examen-bepc-biol-09-2', 'eduquali-examen-bepc-biol-09', 2, '46', true),
  ('eduquali-examen-bepc-biol-09-3', 'eduquali-examen-bepc-biol-09', 3, '48', false),
  ('eduquali-examen-bepc-biol-09-4', 'eduquali-examen-bepc-biol-09', 4, '23', false),
  ('eduquali-examen-bepc-biol-10-1', 'eduquali-examen-bepc-biol-10', 1, 'aux os', false),
  ('eduquali-examen-bepc-biol-10-2', 'eduquali-examen-bepc-biol-10', 2, 'au système nerveux', false),
  ('eduquali-examen-bepc-biol-10-3', 'eduquali-examen-bepc-biol-10', 3, 'au système digestif', false),
  ('eduquali-examen-bepc-biol-10-4', 'eduquali-examen-bepc-biol-10', 4, 'au système immunitaire', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('eduquali-examen-bac-math', null, 'Mathématiques · examen blanc du BAC', 'QA', 'sub_math', 'lvl_terminale', 'HIDDEN', 'PRIVATE', 'BAC', 60) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('eduquali-examen-bac-math-01', 'eduquali-examen-bac-math', 1, 60, 'Quelle est la dérivée de f(x) = x³ − 2x ?'),
  ('eduquali-examen-bac-math-02', 'eduquali-examen-bac-math', 2, 60, 'Que vaut la limite de e⁻ˣ quand x tend vers +∞ ?'),
  ('eduquali-examen-bac-math-03', 'eduquali-examen-bac-math', 3, 60, 'Une primitive de f(x) = 2x + 1 :'),
  ('eduquali-examen-bac-math-04', 'eduquali-examen-bac-math', 4, 60, 'Que vaut ln(e²) ?'),
  ('eduquali-examen-bac-math-05', 'eduquali-examen-bac-math', 5, 60, 'Suite arithmétique de premier terme u₀ = 3 et de raison 4. Que vaut u₅ ?'),
  ('eduquali-examen-bac-math-06', 'eduquali-examen-bac-math', 6, 60, 'Suite géométrique de premier terme u₀ = 2 et de raison 3. Que vaut u₃ ?'),
  ('eduquali-examen-bac-math-07', 'eduquali-examen-bac-math', 7, 60, 'Quel est le module de z = 3 + 4i ?'),
  ('eduquali-examen-bac-math-08', 'eduquali-examen-bac-math', 8, 60, 'Probabilité d’obtenir un 6 en lançant un dé équilibré :'),
  ('eduquali-examen-bac-math-09', 'eduquali-examen-bac-math', 9, 60, 'Que vaut l’intégrale de 2x entre 0 et 1 ?'),
  ('eduquali-examen-bac-math-10', 'eduquali-examen-bac-math', 10, 60, 'Quelle est la solution de eˣ = 1 ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('eduquali-examen-bac-math-01-1', 'eduquali-examen-bac-math-01', 1, '3x² − 2x', false),
  ('eduquali-examen-bac-math-01-2', 'eduquali-examen-bac-math-01', 2, '3x − 2', false),
  ('eduquali-examen-bac-math-01-3', 'eduquali-examen-bac-math-01', 3, '3x² − 2', true),
  ('eduquali-examen-bac-math-01-4', 'eduquali-examen-bac-math-01', 4, 'x² − 2', false),
  ('eduquali-examen-bac-math-02-1', 'eduquali-examen-bac-math-02', 1, '−∞', false),
  ('eduquali-examen-bac-math-02-2', 'eduquali-examen-bac-math-02', 2, '+∞', false),
  ('eduquali-examen-bac-math-02-3', 'eduquali-examen-bac-math-02', 3, '1', false),
  ('eduquali-examen-bac-math-02-4', 'eduquali-examen-bac-math-02', 4, '0', true),
  ('eduquali-examen-bac-math-03-1', 'eduquali-examen-bac-math-03', 1, '2x', false),
  ('eduquali-examen-bac-math-03-2', 'eduquali-examen-bac-math-03', 2, '2x² + x', false),
  ('eduquali-examen-bac-math-03-3', 'eduquali-examen-bac-math-03', 3, 'x² + x', true),
  ('eduquali-examen-bac-math-03-4', 'eduquali-examen-bac-math-03', 4, 'x² + 1', false),
  ('eduquali-examen-bac-math-04-1', 'eduquali-examen-bac-math-04', 1, '2', true),
  ('eduquali-examen-bac-math-04-2', 'eduquali-examen-bac-math-04', 2, '1/2', false),
  ('eduquali-examen-bac-math-04-3', 'eduquali-examen-bac-math-04', 3, 'e²', false),
  ('eduquali-examen-bac-math-04-4', 'eduquali-examen-bac-math-04', 4, 'e', false),
  ('eduquali-examen-bac-math-05-1', 'eduquali-examen-bac-math-05', 1, '20', false),
  ('eduquali-examen-bac-math-05-2', 'eduquali-examen-bac-math-05', 2, '27', false),
  ('eduquali-examen-bac-math-05-3', 'eduquali-examen-bac-math-05', 3, '23', true),
  ('eduquali-examen-bac-math-05-4', 'eduquali-examen-bac-math-05', 4, '19', false),
  ('eduquali-examen-bac-math-06-1', 'eduquali-examen-bac-math-06', 1, '18', false),
  ('eduquali-examen-bac-math-06-2', 'eduquali-examen-bac-math-06', 2, '54', true),
  ('eduquali-examen-bac-math-06-3', 'eduquali-examen-bac-math-06', 3, '162', false),
  ('eduquali-examen-bac-math-06-4', 'eduquali-examen-bac-math-06', 4, '11', false),
  ('eduquali-examen-bac-math-07-1', 'eduquali-examen-bac-math-07', 1, '1', false),
  ('eduquali-examen-bac-math-07-2', 'eduquali-examen-bac-math-07', 2, '5', true),
  ('eduquali-examen-bac-math-07-3', 'eduquali-examen-bac-math-07', 3, '7', false),
  ('eduquali-examen-bac-math-07-4', 'eduquali-examen-bac-math-07', 4, '25', false),
  ('eduquali-examen-bac-math-08-1', 'eduquali-examen-bac-math-08', 1, '1/2', false),
  ('eduquali-examen-bac-math-08-2', 'eduquali-examen-bac-math-08', 2, '1/6', true),
  ('eduquali-examen-bac-math-08-3', 'eduquali-examen-bac-math-08', 3, '1/3', false),
  ('eduquali-examen-bac-math-08-4', 'eduquali-examen-bac-math-08', 4, '6', false),
  ('eduquali-examen-bac-math-09-1', 'eduquali-examen-bac-math-09', 1, '0', false),
  ('eduquali-examen-bac-math-09-2', 'eduquali-examen-bac-math-09', 2, '1', true),
  ('eduquali-examen-bac-math-09-3', 'eduquali-examen-bac-math-09', 3, '2', false),
  ('eduquali-examen-bac-math-09-4', 'eduquali-examen-bac-math-09', 4, '1/2', false),
  ('eduquali-examen-bac-math-10-1', 'eduquali-examen-bac-math-10', 1, 'il n’y en a pas', false),
  ('eduquali-examen-bac-math-10-2', 'eduquali-examen-bac-math-10', 2, 'x = 1', false),
  ('eduquali-examen-bac-math-10-3', 'eduquali-examen-bac-math-10', 3, 'x = e', false),
  ('eduquali-examen-bac-math-10-4', 'eduquali-examen-bac-math-10', 4, 'x = 0', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('eduquali-examen-bac-phys', null, 'Physique · examen blanc du BAC', 'QA', 'sub_phys', 'lvl_terminale', 'HIDDEN', 'PRIVATE', 'BAC', 60) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('eduquali-examen-bac-phys-01', 'eduquali-examen-bac-phys', 1, 60, 'Quelle est l’unité de la force ?'),
  ('eduquali-examen-bac-phys-02', 'eduquali-examen-bac-phys', 2, 60, 'Que dit la deuxième loi de Newton ?'),
  ('eduquali-examen-bac-phys-03', 'eduquali-examen-bac-phys', 3, 60, 'Énergie cinétique d’un objet de 2 kg qui se déplace à 3 m/s :'),
  ('eduquali-examen-bac-phys-04', 'eduquali-examen-bac-phys', 4, 60, 'Quelle est la période d’un signal de fréquence 50 Hz ?'),
  ('eduquali-examen-bac-phys-05', 'eduquali-examen-bac-phys', 5, 60, 'La vitesse de la lumière dans le vide vaut environ :'),
  ('eduquali-examen-bac-phys-06', 'eduquali-examen-bac-phys', 6, 60, 'Puissance d’un appareil sous 220 V traversé par 2 A :'),
  ('eduquali-examen-bac-phys-07', 'eduquali-examen-bac-phys', 7, 60, 'Charge d’un condensateur de capacité C sous une tension U :'),
  ('eduquali-examen-bac-phys-08', 'eduquali-examen-bac-phys', 8, 60, 'Un objet en chute libre, sans frottement, a une accélération :'),
  ('eduquali-examen-bac-phys-09', 'eduquali-examen-bac-phys', 9, 60, 'La période d’un pendule simple, aux petites oscillations, dépend :'),
  ('eduquali-examen-bac-phys-10', 'eduquali-examen-bac-phys', 10, 60, 'Que contient le noyau d’un atome ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('eduquali-examen-bac-phys-01-1', 'eduquali-examen-bac-phys-01', 1, 'le pascal', false),
  ('eduquali-examen-bac-phys-01-2', 'eduquali-examen-bac-phys-01', 2, 'le joule', false),
  ('eduquali-examen-bac-phys-01-3', 'eduquali-examen-bac-phys-01', 3, 'le newton', true),
  ('eduquali-examen-bac-phys-01-4', 'eduquali-examen-bac-phys-01', 4, 'le watt', false),
  ('eduquali-examen-bac-phys-02-1', 'eduquali-examen-bac-phys-02', 1, 'ΣF = m·a', true),
  ('eduquali-examen-bac-phys-02-2', 'eduquali-examen-bac-phys-02', 2, 'ΣF = m·v', false),
  ('eduquali-examen-bac-phys-02-3', 'eduquali-examen-bac-phys-02', 3, 'ΣF = m / a', false),
  ('eduquali-examen-bac-phys-02-4', 'eduquali-examen-bac-phys-02', 4, 'ΣF = m·g·h', false),
  ('eduquali-examen-bac-phys-03-1', 'eduquali-examen-bac-phys-03', 1, '18 J', false),
  ('eduquali-examen-bac-phys-03-2', 'eduquali-examen-bac-phys-03', 2, '3 J', false),
  ('eduquali-examen-bac-phys-03-3', 'eduquali-examen-bac-phys-03', 3, '6 J', false),
  ('eduquali-examen-bac-phys-03-4', 'eduquali-examen-bac-phys-03', 4, '9 J', true),
  ('eduquali-examen-bac-phys-04-1', 'eduquali-examen-bac-phys-04', 1, '0,02 s', true),
  ('eduquali-examen-bac-phys-04-2', 'eduquali-examen-bac-phys-04', 2, '2 s', false),
  ('eduquali-examen-bac-phys-04-3', 'eduquali-examen-bac-phys-04', 3, '50 s', false),
  ('eduquali-examen-bac-phys-04-4', 'eduquali-examen-bac-phys-04', 4, '0,5 s', false),
  ('eduquali-examen-bac-phys-05-1', 'eduquali-examen-bac-phys-05', 1, '3 × 10⁵ m/s', false),
  ('eduquali-examen-bac-phys-05-2', 'eduquali-examen-bac-phys-05', 2, '9,8 m/s', false),
  ('eduquali-examen-bac-phys-05-3', 'eduquali-examen-bac-phys-05', 3, '340 m/s', false),
  ('eduquali-examen-bac-phys-05-4', 'eduquali-examen-bac-phys-05', 4, '3 × 10⁸ m/s', true),
  ('eduquali-examen-bac-phys-06-1', 'eduquali-examen-bac-phys-06', 1, '222 W', false),
  ('eduquali-examen-bac-phys-06-2', 'eduquali-examen-bac-phys-06', 2, '440 W', true),
  ('eduquali-examen-bac-phys-06-3', 'eduquali-examen-bac-phys-06', 3, '0,01 W', false),
  ('eduquali-examen-bac-phys-06-4', 'eduquali-examen-bac-phys-06', 4, '110 W', false),
  ('eduquali-examen-bac-phys-07-1', 'eduquali-examen-bac-phys-07', 1, 'Q = U / C', false),
  ('eduquali-examen-bac-phys-07-2', 'eduquali-examen-bac-phys-07', 2, 'Q = C + U', false),
  ('eduquali-examen-bac-phys-07-3', 'eduquali-examen-bac-phys-07', 3, 'Q = C × U', true),
  ('eduquali-examen-bac-phys-07-4', 'eduquali-examen-bac-phys-07', 4, 'Q = C / U', false),
  ('eduquali-examen-bac-phys-08-1', 'eduquali-examen-bac-phys-08', 1, 'nulle', false),
  ('eduquali-examen-bac-phys-08-2', 'eduquali-examen-bac-phys-08', 2, 'égale à g', true),
  ('eduquali-examen-bac-phys-08-3', 'eduquali-examen-bac-phys-08', 3, 'qui augmente avec sa masse', false),
  ('eduquali-examen-bac-phys-08-4', 'eduquali-examen-bac-phys-08', 4, 'qui diminue avec le temps', false),
  ('eduquali-examen-bac-phys-09-1', 'eduquali-examen-bac-phys-09', 1, 'de sa masse', false),
  ('eduquali-examen-bac-phys-09-2', 'eduquali-examen-bac-phys-09', 2, 'de sa longueur', true),
  ('eduquali-examen-bac-phys-09-3', 'eduquali-examen-bac-phys-09', 3, 'de la matière du fil', false),
  ('eduquali-examen-bac-phys-09-4', 'eduquali-examen-bac-phys-09', 4, 'de la forme de la masse', false),
  ('eduquali-examen-bac-phys-10-1', 'eduquali-examen-bac-phys-10', 1, 'des protons et des électrons', false),
  ('eduquali-examen-bac-phys-10-2', 'eduquali-examen-bac-phys-10', 2, 'des protons et des neutrons', true),
  ('eduquali-examen-bac-phys-10-3', 'eduquali-examen-bac-phys-10', 3, 'des neutrons seulement', false),
  ('eduquali-examen-bac-phys-10-4', 'eduquali-examen-bac-phys-10', 4, 'des électrons seulement', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('eduquali-examen-bac-philo', null, 'Philosophie · examen blanc du BAC', 'QA', 'sub_philo', 'lvl_terminale', 'HIDDEN', 'PRIVATE', 'BAC', 45) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('eduquali-examen-bac-philo-01', 'eduquali-examen-bac-philo', 1, 60, '« Je pense, donc je suis » est une phrase de :'),
  ('eduquali-examen-bac-philo-02', 'eduquali-examen-bac-philo', 2, 60, '« Connais-toi toi-même » est associé à :'),
  ('eduquali-examen-bac-philo-03', 'eduquali-examen-bac-philo', 3, 60, 'Qui est l’auteur de « Du contrat social » ?'),
  ('eduquali-examen-bac-philo-04', 'eduquali-examen-bac-philo', 4, 60, 'Pour Sartre, l’existence précède :'),
  ('eduquali-examen-bac-philo-05', 'eduquali-examen-bac-philo', 5, 60, 'L’allégorie de la caverne est de :'),
  ('eduquali-examen-bac-philo-06', 'eduquali-examen-bac-philo', 6, 60, 'La discipline qui étudie la connaissance scientifique :'),
  ('eduquali-examen-bac-philo-07', 'eduquali-examen-bac-philo', 7, 60, '« L’homme est un animal politique » est une idée de :'),
  ('eduquali-examen-bac-philo-08', 'eduquali-examen-bac-philo', 8, 60, 'Pour Kant, agir moralement, c’est agir par :'),
  ('eduquali-examen-bac-philo-09', 'eduquali-examen-bac-philo', 9, 60, 'Qui a écrit le « Discours de la méthode » ?'),
  ('eduquali-examen-bac-philo-10', 'eduquali-examen-bac-philo', 10, 60, 'Une connaissance a priori est une connaissance :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('eduquali-examen-bac-philo-01-1', 'eduquali-examen-bac-philo-01', 1, 'Kant', false),
  ('eduquali-examen-bac-philo-01-2', 'eduquali-examen-bac-philo-01', 2, 'Sartre', false),
  ('eduquali-examen-bac-philo-01-3', 'eduquali-examen-bac-philo-01', 3, 'Platon', false),
  ('eduquali-examen-bac-philo-01-4', 'eduquali-examen-bac-philo-01', 4, 'Descartes', true),
  ('eduquali-examen-bac-philo-02-1', 'eduquali-examen-bac-philo-02', 1, 'Nietzsche', false),
  ('eduquali-examen-bac-philo-02-2', 'eduquali-examen-bac-philo-02', 2, 'Hegel', false),
  ('eduquali-examen-bac-philo-02-3', 'eduquali-examen-bac-philo-02', 3, 'Rousseau', false),
  ('eduquali-examen-bac-philo-02-4', 'eduquali-examen-bac-philo-02', 4, 'Socrate', true),
  ('eduquali-examen-bac-philo-03-1', 'eduquali-examen-bac-philo-03', 1, 'Montesquieu', false),
  ('eduquali-examen-bac-philo-03-2', 'eduquali-examen-bac-philo-03', 2, 'Voltaire', false),
  ('eduquali-examen-bac-philo-03-3', 'eduquali-examen-bac-philo-03', 3, 'Rousseau', true),
  ('eduquali-examen-bac-philo-03-4', 'eduquali-examen-bac-philo-03', 4, 'Hobbes', false),
  ('eduquali-examen-bac-philo-04-1', 'eduquali-examen-bac-philo-04', 1, 'la morale', false),
  ('eduquali-examen-bac-philo-04-2', 'eduquali-examen-bac-philo-04', 2, 'la liberté', false),
  ('eduquali-examen-bac-philo-04-3', 'eduquali-examen-bac-philo-04', 3, 'l’essence', true),
  ('eduquali-examen-bac-philo-04-4', 'eduquali-examen-bac-philo-04', 4, 'la conscience', false),
  ('eduquali-examen-bac-philo-05-1', 'eduquali-examen-bac-philo-05', 1, 'Platon', true),
  ('eduquali-examen-bac-philo-05-2', 'eduquali-examen-bac-philo-05', 2, 'Épicure', false),
  ('eduquali-examen-bac-philo-05-3', 'eduquali-examen-bac-philo-05', 3, 'Descartes', false),
  ('eduquali-examen-bac-philo-05-4', 'eduquali-examen-bac-philo-05', 4, 'Aristote', false),
  ('eduquali-examen-bac-philo-06-1', 'eduquali-examen-bac-philo-06', 1, 'l’éthique', false),
  ('eduquali-examen-bac-philo-06-2', 'eduquali-examen-bac-philo-06', 2, 'la politique', false),
  ('eduquali-examen-bac-philo-06-3', 'eduquali-examen-bac-philo-06', 3, 'l’épistémologie', true),
  ('eduquali-examen-bac-philo-06-4', 'eduquali-examen-bac-philo-06', 4, 'l’esthétique', false),
  ('eduquali-examen-bac-philo-07-1', 'eduquali-examen-bac-philo-07', 1, 'Aristote', true),
  ('eduquali-examen-bac-philo-07-2', 'eduquali-examen-bac-philo-07', 2, 'Machiavel', false),
  ('eduquali-examen-bac-philo-07-3', 'eduquali-examen-bac-philo-07', 3, 'Marx', false),
  ('eduquali-examen-bac-philo-07-4', 'eduquali-examen-bac-philo-07', 4, 'Platon', false),
  ('eduquali-examen-bac-philo-08-1', 'eduquali-examen-bac-philo-08', 1, 'intérêt', false),
  ('eduquali-examen-bac-philo-08-2', 'eduquali-examen-bac-philo-08', 2, 'plaisir', false),
  ('eduquali-examen-bac-philo-08-3', 'eduquali-examen-bac-philo-08', 3, 'devoir', true),
  ('eduquali-examen-bac-philo-08-4', 'eduquali-examen-bac-philo-08', 4, 'habitude', false),
  ('eduquali-examen-bac-philo-09-1', 'eduquali-examen-bac-philo-09', 1, 'Spinoza', false),
  ('eduquali-examen-bac-philo-09-2', 'eduquali-examen-bac-philo-09', 2, 'Descartes', true),
  ('eduquali-examen-bac-philo-09-3', 'eduquali-examen-bac-philo-09', 3, 'Pascal', false),
  ('eduquali-examen-bac-philo-09-4', 'eduquali-examen-bac-philo-09', 4, 'Bacon', false),
  ('eduquali-examen-bac-philo-10-1', 'eduquali-examen-bac-philo-10', 1, 'toujours fausse', false),
  ('eduquali-examen-bac-philo-10-2', 'eduquali-examen-bac-philo-10', 2, 'transmise par la tradition', false),
  ('eduquali-examen-bac-philo-10-3', 'eduquali-examen-bac-philo-10', 3, 'tirée de l’expérience', false),
  ('eduquali-examen-bac-philo-10-4', 'eduquali-examen-bac-philo-10', 4, 'indépendante de l’expérience', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('eduquali-examen-bac-hist', null, 'Histoire-Géographie · examen blanc du BAC', 'QA', 'sub_hist', 'lvl_terminale', 'HIDDEN', 'PRIVATE', 'BAC', 45) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('eduquali-examen-bac-hist-01', 'eduquali-examen-bac-hist', 1, 60, 'À quelle date la Guinée accède-t-elle à l’indépendance ?'),
  ('eduquali-examen-bac-hist-02', 'eduquali-examen-bac-hist', 2, 60, 'Qui fut le premier président de la Guinée ?'),
  ('eduquali-examen-bac-hist-03', 'eduquali-examen-bac-hist', 3, 60, 'Au référendum du 28 septembre 1958, la Guinée a voté :'),
  ('eduquali-examen-bac-hist-04', 'eduquali-examen-bac-hist', 4, 60, 'Le Fouta-Djalon est surnommé :'),
  ('eduquali-examen-bac-hist-05', 'eduquali-examen-bac-hist', 5, 60, 'Quel est le point culminant de la Guinée ?'),
  ('eduquali-examen-bac-hist-06', 'eduquali-examen-bac-hist', 6, 60, 'Quel est le principal minerai exporté par la Guinée ?'),
  ('eduquali-examen-bac-hist-07', 'eduquali-examen-bac-hist', 7, 60, 'En quelle année l’Organisation de l’unité africaine (OUA) est-elle créée ?'),
  ('eduquali-examen-bac-hist-08', 'eduquali-examen-bac-hist', 8, 60, 'Samory Touré a résisté à la conquête :'),
  ('eduquali-examen-bac-hist-09', 'eduquali-examen-bac-hist', 9, 60, 'Où le fleuve Niger prend-il sa source ?'),
  ('eduquali-examen-bac-hist-10', 'eduquali-examen-bac-hist', 10, 60, 'En quelle année la Seconde Guerre mondiale se termine-t-elle en Europe ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('eduquali-examen-bac-hist-01-1', 'eduquali-examen-bac-hist-01', 1, 'le 28 septembre 1958', false),
  ('eduquali-examen-bac-hist-01-2', 'eduquali-examen-bac-hist-01', 2, 'le 2 octobre 1958', true),
  ('eduquali-examen-bac-hist-01-3', 'eduquali-examen-bac-hist-01', 3, 'le 1er janvier 1960', false),
  ('eduquali-examen-bac-hist-01-4', 'eduquali-examen-bac-hist-01', 4, 'le 3 avril 1984', false),
  ('eduquali-examen-bac-hist-02-1', 'eduquali-examen-bac-hist-02', 1, 'Diallo Telli', false),
  ('eduquali-examen-bac-hist-02-2', 'eduquali-examen-bac-hist-02', 2, 'Ahmed Sékou Touré', true),
  ('eduquali-examen-bac-hist-02-3', 'eduquali-examen-bac-hist-02', 3, 'Lansana Conté', false),
  ('eduquali-examen-bac-hist-02-4', 'eduquali-examen-bac-hist-02', 4, 'Alpha Condé', false),
  ('eduquali-examen-bac-hist-03-1', 'eduquali-examen-bac-hist-03', 1, 'non', true),
  ('eduquali-examen-bac-hist-03-2', 'eduquali-examen-bac-hist-03', 2, 'blanc en majorité', false),
  ('eduquali-examen-bac-hist-03-3', 'eduquali-examen-bac-hist-03', 3, 'il n’a pas eu lieu en Guinée', false),
  ('eduquali-examen-bac-hist-03-4', 'eduquali-examen-bac-hist-03', 4, 'oui', false),
  ('eduquali-examen-bac-hist-04-1', 'eduquali-examen-bac-hist-04', 1, 'le château d’eau de l’Afrique de l’Ouest', true),
  ('eduquali-examen-bac-hist-04-2', 'eduquali-examen-bac-hist-04', 2, 'la Côte des Graines', false),
  ('eduquali-examen-bac-hist-04-3', 'eduquali-examen-bac-hist-04', 3, 'le grenier du Sahel', false),
  ('eduquali-examen-bac-hist-04-4', 'eduquali-examen-bac-hist-04', 4, 'la porte du désert', false),
  ('eduquali-examen-bac-hist-05-1', 'eduquali-examen-bac-hist-05', 1, 'le mont Loura', false),
  ('eduquali-examen-bac-hist-05-2', 'eduquali-examen-bac-hist-05', 2, 'le mont Nimba', true),
  ('eduquali-examen-bac-hist-05-3', 'eduquali-examen-bac-hist-05', 3, 'le mont Kakoulima', false),
  ('eduquali-examen-bac-hist-05-4', 'eduquali-examen-bac-hist-05', 4, 'le mont Gangan', false),
  ('eduquali-examen-bac-hist-06-1', 'eduquali-examen-bac-hist-06', 1, 'le charbon', false),
  ('eduquali-examen-bac-hist-06-2', 'eduquali-examen-bac-hist-06', 2, 'l’uranium', false),
  ('eduquali-examen-bac-hist-06-3', 'eduquali-examen-bac-hist-06', 3, 'la bauxite', true),
  ('eduquali-examen-bac-hist-06-4', 'eduquali-examen-bac-hist-06', 4, 'le cuivre', false),
  ('eduquali-examen-bac-hist-07-1', 'eduquali-examen-bac-hist-07', 1, '1960', false),
  ('eduquali-examen-bac-hist-07-2', 'eduquali-examen-bac-hist-07', 2, '1963', true),
  ('eduquali-examen-bac-hist-07-3', 'eduquali-examen-bac-hist-07', 3, '1975', false),
  ('eduquali-examen-bac-hist-07-4', 'eduquali-examen-bac-hist-07', 4, '1957', false),
  ('eduquali-examen-bac-hist-08-1', 'eduquali-examen-bac-hist-08', 1, 'française', true),
  ('eduquali-examen-bac-hist-08-2', 'eduquali-examen-bac-hist-08', 2, 'portugaise', false),
  ('eduquali-examen-bac-hist-08-3', 'eduquali-examen-bac-hist-08', 3, 'allemande', false),
  ('eduquali-examen-bac-hist-08-4', 'eduquali-examen-bac-hist-08', 4, 'britannique', false),
  ('eduquali-examen-bac-hist-09-1', 'eduquali-examen-bac-hist-09', 1, 'au Niger', false),
  ('eduquali-examen-bac-hist-09-2', 'eduquali-examen-bac-hist-09', 2, 'au Nigeria', false),
  ('eduquali-examen-bac-hist-09-3', 'eduquali-examen-bac-hist-09', 3, 'en Guinée', true),
  ('eduquali-examen-bac-hist-09-4', 'eduquali-examen-bac-hist-09', 4, 'au Mali', false),
  ('eduquali-examen-bac-hist-10-1', 'eduquali-examen-bac-hist-10', 1, '1945', true),
  ('eduquali-examen-bac-hist-10-2', 'eduquali-examen-bac-hist-10', 2, '1958', false),
  ('eduquali-examen-bac-hist-10-3', 'eduquali-examen-bac-hist-10', 3, '1918', false),
  ('eduquali-examen-bac-hist-10-4', 'eduquali-examen-bac-hist-10', 4, '1939', false)
on conflict (id) do nothing;

-- --- Les épreuves des Olympiades ------------------------------------------

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-01', null, 'Olympiades, semaine 1 : Mathématiques', 'QA', 'sub_math', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-01-01', 'olympiades-s1-bepc-01', 1, 60, 'Combien font 3 × (4 + 5) − 7 ?'),
  ('olympiades-s1-bepc-01-02', 'olympiades-s1-bepc-01', 2, 60, 'Quelle est l’écriture décimale de 3/4 ?'),
  ('olympiades-s1-bepc-01-03', 'olympiades-s1-bepc-01', 3, 60, 'Résolvez 5x = 35.'),
  ('olympiades-s1-bepc-01-04', 'olympiades-s1-bepc-01', 4, 60, 'Quel est le périmètre d’un carré de 6 cm de côté ?'),
  ('olympiades-s1-bepc-01-05', 'olympiades-s1-bepc-01', 5, 60, 'Combien vaut 10³ ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-01-01-1', 'olympiades-s1-bepc-01-01', 1, '12', false),
  ('olympiades-s1-bepc-01-01-2', 'olympiades-s1-bepc-01-01', 2, '34', false),
  ('olympiades-s1-bepc-01-01-3', 'olympiades-s1-bepc-01-01', 3, '22', false),
  ('olympiades-s1-bepc-01-01-4', 'olympiades-s1-bepc-01-01', 4, '20', true),
  ('olympiades-s1-bepc-01-02-1', 'olympiades-s1-bepc-01-02', 1, '1,33', false),
  ('olympiades-s1-bepc-01-02-2', 'olympiades-s1-bepc-01-02', 2, '0,43', false),
  ('olympiades-s1-bepc-01-02-3', 'olympiades-s1-bepc-01-02', 3, '0,34', false),
  ('olympiades-s1-bepc-01-02-4', 'olympiades-s1-bepc-01-02', 4, '0,75', true),
  ('olympiades-s1-bepc-01-03-1', 'olympiades-s1-bepc-01-03', 1, 'x = 7', true),
  ('olympiades-s1-bepc-01-03-2', 'olympiades-s1-bepc-01-03', 2, 'x = 175', false),
  ('olympiades-s1-bepc-01-03-3', 'olympiades-s1-bepc-01-03', 3, 'x = 30', false),
  ('olympiades-s1-bepc-01-03-4', 'olympiades-s1-bepc-01-03', 4, 'x = 40', false),
  ('olympiades-s1-bepc-01-04-1', 'olympiades-s1-bepc-01-04', 1, '36 cm', false),
  ('olympiades-s1-bepc-01-04-2', 'olympiades-s1-bepc-01-04', 2, '18 cm', false),
  ('olympiades-s1-bepc-01-04-3', 'olympiades-s1-bepc-01-04', 3, '24 cm', true),
  ('olympiades-s1-bepc-01-04-4', 'olympiades-s1-bepc-01-04', 4, '12 cm', false),
  ('olympiades-s1-bepc-01-05-1', 'olympiades-s1-bepc-01-05', 1, '30', false),
  ('olympiades-s1-bepc-01-05-2', 'olympiades-s1-bepc-01-05', 2, '1 000', true),
  ('olympiades-s1-bepc-01-05-3', 'olympiades-s1-bepc-01-05', 3, '100', false),
  ('olympiades-s1-bepc-01-05-4', 'olympiades-s1-bepc-01-05', 4, '10 000', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-02', null, 'Olympiades, semaine 2 : Français', 'QA', 'sub_fran', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-02-01', 'olympiades-s1-bepc-02', 1, 60, 'Le féminin de « acteur » :'),
  ('olympiades-s1-bepc-02-02', 'olympiades-s1-bepc-02', 2, 60, '« Ils (aller) au marché hier », au passé composé :'),
  ('olympiades-s1-bepc-02-03', 'olympiades-s1-bepc-02', 3, 60, '« Le soleil sourit aux enfants. » Quelle figure de style ?'),
  ('olympiades-s1-bepc-02-04', 'olympiades-s1-bepc-02', 4, 60, 'Le contraire de « généreux » :'),
  ('olympiades-s1-bepc-02-05', 'olympiades-s1-bepc-02', 5, 60, 'Dans « Je sais que tu viendras », « que » est :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-02-01-1', 'olympiades-s1-bepc-02-01', 1, 'actrice', true),
  ('olympiades-s1-bepc-02-01-2', 'olympiades-s1-bepc-02-01', 2, 'acteure', false),
  ('olympiades-s1-bepc-02-01-3', 'olympiades-s1-bepc-02-01', 3, 'actresse', false),
  ('olympiades-s1-bepc-02-01-4', 'olympiades-s1-bepc-02-01', 4, 'acteuse', false),
  ('olympiades-s1-bepc-02-02-1', 'olympiades-s1-bepc-02-02', 1, 'sont allés', true),
  ('olympiades-s1-bepc-02-02-2', 'olympiades-s1-bepc-02-02', 2, 'ont allé', false),
  ('olympiades-s1-bepc-02-02-3', 'olympiades-s1-bepc-02-02', 3, 'sont allé', false),
  ('olympiades-s1-bepc-02-02-4', 'olympiades-s1-bepc-02-02', 4, 'avaient allé', false),
  ('olympiades-s1-bepc-02-03-1', 'olympiades-s1-bepc-02-03', 1, 'une personnification', true),
  ('olympiades-s1-bepc-02-03-2', 'olympiades-s1-bepc-02-03', 2, 'une litote', false),
  ('olympiades-s1-bepc-02-03-3', 'olympiades-s1-bepc-02-03', 3, 'une comparaison', false),
  ('olympiades-s1-bepc-02-03-4', 'olympiades-s1-bepc-02-03', 4, 'une antithèse', false),
  ('olympiades-s1-bepc-02-04-1', 'olympiades-s1-bepc-02-04', 1, 'pauvre', false),
  ('olympiades-s1-bepc-02-04-2', 'olympiades-s1-bepc-02-04', 2, 'riche', false),
  ('olympiades-s1-bepc-02-04-3', 'olympiades-s1-bepc-02-04', 3, 'avare', true),
  ('olympiades-s1-bepc-02-04-4', 'olympiades-s1-bepc-02-04', 4, 'gentil', false),
  ('olympiades-s1-bepc-02-05-1', 'olympiades-s1-bepc-02-05', 1, 'une conjonction de subordination', true),
  ('olympiades-s1-bepc-02-05-2', 'olympiades-s1-bepc-02-05', 2, 'un pronom relatif', false),
  ('olympiades-s1-bepc-02-05-3', 'olympiades-s1-bepc-02-05', 3, 'un adverbe', false),
  ('olympiades-s1-bepc-02-05-4', 'olympiades-s1-bepc-02-05', 4, 'une préposition', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-03', null, 'Olympiades, semaine 3 : Physique-Chimie', 'QA', 'sub_phys', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-03-01', 'olympiades-s1-bepc-03', 1, 60, 'Quelle est l’unité de la tension électrique ?'),
  ('olympiades-s1-bepc-03-02', 'olympiades-s1-bepc-03', 2, 60, 'Sous la pression normale, l’eau bout à :'),
  ('olympiades-s1-bepc-03-03', 'olympiades-s1-bepc-03', 3, 60, 'Quel est le symbole chimique du fer ?'),
  ('olympiades-s1-bepc-03-04', 'olympiades-s1-bepc-03', 4, 60, 'Lequel de ces matériaux conduit l’électricité ?'),
  ('olympiades-s1-bepc-03-05', 'olympiades-s1-bepc-03', 5, 60, 'Le passage de l’état liquide à l’état gazeux s’appelle :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-03-01-1', 'olympiades-s1-bepc-03-01', 1, 'l’ohm', false),
  ('olympiades-s1-bepc-03-01-2', 'olympiades-s1-bepc-03-01', 2, 'le joule', false),
  ('olympiades-s1-bepc-03-01-3', 'olympiades-s1-bepc-03-01', 3, 'l’ampère', false),
  ('olympiades-s1-bepc-03-01-4', 'olympiades-s1-bepc-03-01', 4, 'le volt', true),
  ('olympiades-s1-bepc-03-02-1', 'olympiades-s1-bepc-03-02', 1, '0 °C', false),
  ('olympiades-s1-bepc-03-02-2', 'olympiades-s1-bepc-03-02', 2, '50 °C', false),
  ('olympiades-s1-bepc-03-02-3', 'olympiades-s1-bepc-03-02', 3, '100 °C', true),
  ('olympiades-s1-bepc-03-02-4', 'olympiades-s1-bepc-03-02', 4, '212 °C', false),
  ('olympiades-s1-bepc-03-03-1', 'olympiades-s1-bepc-03-03', 1, 'Ir', false),
  ('olympiades-s1-bepc-03-03-2', 'olympiades-s1-bepc-03-03', 2, 'Fe', true),
  ('olympiades-s1-bepc-03-03-3', 'olympiades-s1-bepc-03-03', 3, 'F', false),
  ('olympiades-s1-bepc-03-03-4', 'olympiades-s1-bepc-03-03', 4, 'Fr', false),
  ('olympiades-s1-bepc-03-04-1', 'olympiades-s1-bepc-03-04', 1, 'le plastique', false),
  ('olympiades-s1-bepc-03-04-2', 'olympiades-s1-bepc-03-04', 2, 'le bois sec', false),
  ('olympiades-s1-bepc-03-04-3', 'olympiades-s1-bepc-03-04', 3, 'le verre', false),
  ('olympiades-s1-bepc-03-04-4', 'olympiades-s1-bepc-03-04', 4, 'le cuivre', true),
  ('olympiades-s1-bepc-03-05-1', 'olympiades-s1-bepc-03-05', 1, 'la solidification', false),
  ('olympiades-s1-bepc-03-05-2', 'olympiades-s1-bepc-03-05', 2, 'la liquéfaction', false),
  ('olympiades-s1-bepc-03-05-3', 'olympiades-s1-bepc-03-05', 3, 'la fusion', false),
  ('olympiades-s1-bepc-03-05-4', 'olympiades-s1-bepc-03-05', 4, 'la vaporisation', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-04', null, 'Olympiades, semaine 4 : Biologie', 'QA', 'sub_biol', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-04-01', 'olympiades-s1-bepc-04', 1, 60, 'Les végétaux verts fabriquent leur matière grâce :'),
  ('olympiades-s1-bepc-04-02', 'olympiades-s1-bepc-04', 2, 60, 'Qu’est-ce qui met le sang en mouvement ?'),
  ('olympiades-s1-bepc-04-03', 'olympiades-s1-bepc-04', 3, 60, 'À quoi servent les poumons ?'),
  ('olympiades-s1-bepc-04-04', 'olympiades-s1-bepc-04', 4, 60, 'Lequel de ces aliments est riche en protéines ?'),
  ('olympiades-s1-bepc-04-05', 'olympiades-s1-bepc-04', 5, 60, 'La reproduction des plantes à fleurs commence par :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-04-01-1', 'olympiades-s1-bepc-04-01', 1, 'au vent', false),
  ('olympiades-s1-bepc-04-01-2', 'olympiades-s1-bepc-04-01', 2, 'à l’obscurité', false),
  ('olympiades-s1-bepc-04-01-3', 'olympiades-s1-bepc-04-01', 3, 'à la lumière', true),
  ('olympiades-s1-bepc-04-01-4', 'olympiades-s1-bepc-04-01', 4, 'au froid', false),
  ('olympiades-s1-bepc-04-02-1', 'olympiades-s1-bepc-04-02', 1, 'les reins', false),
  ('olympiades-s1-bepc-04-02-2', 'olympiades-s1-bepc-04-02', 2, 'les poumons', false),
  ('olympiades-s1-bepc-04-02-3', 'olympiades-s1-bepc-04-02', 3, 'le cœur', true),
  ('olympiades-s1-bepc-04-02-4', 'olympiades-s1-bepc-04-02', 4, 'le foie', false),
  ('olympiades-s1-bepc-04-03-1', 'olympiades-s1-bepc-04-03', 1, 'à la respiration', true),
  ('olympiades-s1-bepc-04-03-2', 'olympiades-s1-bepc-04-03', 2, 'à l’excrétion', false),
  ('olympiades-s1-bepc-04-03-3', 'olympiades-s1-bepc-04-03', 3, 'à la digestion', false),
  ('olympiades-s1-bepc-04-03-4', 'olympiades-s1-bepc-04-03', 4, 'à la circulation', false),
  ('olympiades-s1-bepc-04-04-1', 'olympiades-s1-bepc-04-04', 1, 'le sucre', false),
  ('olympiades-s1-bepc-04-04-2', 'olympiades-s1-bepc-04-04', 2, 'l’huile', false),
  ('olympiades-s1-bepc-04-04-3', 'olympiades-s1-bepc-04-04', 3, 'le poisson', true),
  ('olympiades-s1-bepc-04-04-4', 'olympiades-s1-bepc-04-04', 4, 'le riz', false),
  ('olympiades-s1-bepc-04-05-1', 'olympiades-s1-bepc-04-05', 1, 'la pollinisation', true),
  ('olympiades-s1-bepc-04-05-2', 'olympiades-s1-bepc-04-05', 2, 'la photosynthèse', false),
  ('olympiades-s1-bepc-04-05-3', 'olympiades-s1-bepc-04-05', 3, 'la transpiration', false),
  ('olympiades-s1-bepc-04-05-4', 'olympiades-s1-bepc-04-05', 4, 'la germination', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-05', null, 'Olympiades, semaine 5 : Histoire-Géographie', 'QA', 'sub_hist', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-05-01', 'olympiades-s1-bepc-05', 1, 60, 'Quelle est la capitale de la Guinée ?'),
  ('olympiades-s1-bepc-05-02', 'olympiades-s1-bepc-05', 2, 60, 'Laquelle n’est pas une région naturelle de la Guinée ?'),
  ('olympiades-s1-bepc-05-03', 'olympiades-s1-bepc-05', 3, 60, 'Quelle est la monnaie de la Guinée ?'),
  ('olympiades-s1-bepc-05-04', 'olympiades-s1-bepc-05', 4, 60, 'Qu’est-ce qui borde la Guinée à l’ouest ?'),
  ('olympiades-s1-bepc-05-05', 'olympiades-s1-bepc-05', 5, 60, 'Qui a proposé le référendum du 28 septembre 1958 ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-05-01-1', 'olympiades-s1-bepc-05-01', 1, 'Kindia', false),
  ('olympiades-s1-bepc-05-01-2', 'olympiades-s1-bepc-05-01', 2, 'Kankan', false),
  ('olympiades-s1-bepc-05-01-3', 'olympiades-s1-bepc-05-01', 3, 'Conakry', true),
  ('olympiades-s1-bepc-05-01-4', 'olympiades-s1-bepc-05-01', 4, 'Labé', false),
  ('olympiades-s1-bepc-05-02-1', 'olympiades-s1-bepc-05-02', 1, 'la Basse-Guinée', false),
  ('olympiades-s1-bepc-05-02-2', 'olympiades-s1-bepc-05-02', 2, 'la Moyenne-Guinée', false),
  ('olympiades-s1-bepc-05-02-3', 'olympiades-s1-bepc-05-02', 3, 'la Guinée forestière', false),
  ('olympiades-s1-bepc-05-02-4', 'olympiades-s1-bepc-05-02', 4, 'le Sahel', true),
  ('olympiades-s1-bepc-05-03-1', 'olympiades-s1-bepc-05-03', 1, 'le franc guinéen', true),
  ('olympiades-s1-bepc-05-03-2', 'olympiades-s1-bepc-05-03', 2, 'le cedi', false),
  ('olympiades-s1-bepc-05-03-3', 'olympiades-s1-bepc-05-03', 3, 'le dalasi', false),
  ('olympiades-s1-bepc-05-03-4', 'olympiades-s1-bepc-05-03', 4, 'le franc CFA', false),
  ('olympiades-s1-bepc-05-04-1', 'olympiades-s1-bepc-05-04', 1, 'la mer Méditerranée', false),
  ('olympiades-s1-bepc-05-04-2', 'olympiades-s1-bepc-05-04', 2, 'l’océan Atlantique', true),
  ('olympiades-s1-bepc-05-04-3', 'olympiades-s1-bepc-05-04', 3, 'la mer Rouge', false),
  ('olympiades-s1-bepc-05-04-4', 'olympiades-s1-bepc-05-04', 4, 'l’océan Indien', false),
  ('olympiades-s1-bepc-05-05-1', 'olympiades-s1-bepc-05-05', 1, 'François Mitterrand', false),
  ('olympiades-s1-bepc-05-05-2', 'olympiades-s1-bepc-05-05', 2, 'Jules Ferry', false),
  ('olympiades-s1-bepc-05-05-3', 'olympiades-s1-bepc-05-05', 3, 'Napoléon', false),
  ('olympiades-s1-bepc-05-05-4', 'olympiades-s1-bepc-05-05', 4, 'le général de Gaulle', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-06', null, 'Olympiades, semaine 6 : Mathématiques', 'QA', 'sub_math', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-06-01', 'olympiades-s1-bepc-06', 1, 60, 'Développez 2(x − 3).'),
  ('olympiades-s1-bepc-06-02', 'olympiades-s1-bepc-06', 2, 60, 'Quelle est la moyenne de 8, 12 et 16 ?'),
  ('olympiades-s1-bepc-06-03', 'olympiades-s1-bepc-06', 3, 60, 'Combien vaut la somme des angles d’un triangle ?'),
  ('olympiades-s1-bepc-06-04', 'olympiades-s1-bepc-06', 4, 60, 'Combien vaut 2⁵ ?'),
  ('olympiades-s1-bepc-06-05', 'olympiades-s1-bepc-06', 5, 60, 'Quel est le volume d’un cube de 3 cm d’arête ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-06-01-1', 'olympiades-s1-bepc-06-01', 1, '2x − 3', false),
  ('olympiades-s1-bepc-06-01-2', 'olympiades-s1-bepc-06-01', 2, '2x − 6', true),
  ('olympiades-s1-bepc-06-01-3', 'olympiades-s1-bepc-06-01', 3, 'x − 6', false),
  ('olympiades-s1-bepc-06-01-4', 'olympiades-s1-bepc-06-01', 4, '2x + 6', false),
  ('olympiades-s1-bepc-06-02-1', 'olympiades-s1-bepc-06-02', 1, '12', true),
  ('olympiades-s1-bepc-06-02-2', 'olympiades-s1-bepc-06-02', 2, '36', false),
  ('olympiades-s1-bepc-06-02-3', 'olympiades-s1-bepc-06-02', 3, '10', false),
  ('olympiades-s1-bepc-06-02-4', 'olympiades-s1-bepc-06-02', 4, '14', false),
  ('olympiades-s1-bepc-06-03-1', 'olympiades-s1-bepc-06-03', 1, '270°', false),
  ('olympiades-s1-bepc-06-03-2', 'olympiades-s1-bepc-06-03', 2, '90°', false),
  ('olympiades-s1-bepc-06-03-3', 'olympiades-s1-bepc-06-03', 3, '360°', false),
  ('olympiades-s1-bepc-06-03-4', 'olympiades-s1-bepc-06-03', 4, '180°', true),
  ('olympiades-s1-bepc-06-04-1', 'olympiades-s1-bepc-06-04', 1, '25', false),
  ('olympiades-s1-bepc-06-04-2', 'olympiades-s1-bepc-06-04', 2, '16', false),
  ('olympiades-s1-bepc-06-04-3', 'olympiades-s1-bepc-06-04', 3, '32', true),
  ('olympiades-s1-bepc-06-04-4', 'olympiades-s1-bepc-06-04', 4, '10', false),
  ('olympiades-s1-bepc-06-05-1', 'olympiades-s1-bepc-06-05', 1, '12 cm³', false),
  ('olympiades-s1-bepc-06-05-2', 'olympiades-s1-bepc-06-05', 2, '9 cm³', false),
  ('olympiades-s1-bepc-06-05-3', 'olympiades-s1-bepc-06-05', 3, '27 cm³', true),
  ('olympiades-s1-bepc-06-05-4', 'olympiades-s1-bepc-06-05', 4, '18 cm³', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-07', null, 'Olympiades, semaine 7 : Français', 'QA', 'sub_fran', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-07-01', 'olympiades-s1-bepc-07', 1, 60, 'Le pluriel de « un cheval » :'),
  ('olympiades-s1-bepc-07-02', 'olympiades-s1-bepc-07', 2, 60, '« Nous (finir) » au présent :'),
  ('olympiades-s1-bepc-07-03', 'olympiades-s1-bepc-07', 3, 60, 'Une phrase interrogative se termine par :'),
  ('olympiades-s1-bepc-07-04', 'olympiades-s1-bepc-07', 4, 60, '« Il est fort comme un lion. » Quelle figure de style ?'),
  ('olympiades-s1-bepc-07-05', 'olympiades-s1-bepc-07', 5, 60, 'Quel est le complément d’objet direct dans « Mariama lit un roman » ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-07-01-1', 'olympiades-s1-bepc-07-01', 1, 'des chevals', false),
  ('olympiades-s1-bepc-07-01-2', 'olympiades-s1-bepc-07-01', 2, 'des chevaux', true),
  ('olympiades-s1-bepc-07-01-3', 'olympiades-s1-bepc-07-01', 3, 'des chevauxs', false),
  ('olympiades-s1-bepc-07-01-4', 'olympiades-s1-bepc-07-01', 4, 'des chevales', false),
  ('olympiades-s1-bepc-07-02-1', 'olympiades-s1-bepc-07-02', 1, 'finons', false),
  ('olympiades-s1-bepc-07-02-2', 'olympiades-s1-bepc-07-02', 2, 'finirons', false),
  ('olympiades-s1-bepc-07-02-3', 'olympiades-s1-bepc-07-02', 3, 'finissions', false),
  ('olympiades-s1-bepc-07-02-4', 'olympiades-s1-bepc-07-02', 4, 'finissons', true),
  ('olympiades-s1-bepc-07-03-1', 'olympiades-s1-bepc-07-03', 1, 'un point', false),
  ('olympiades-s1-bepc-07-03-2', 'olympiades-s1-bepc-07-03', 2, 'un point d’exclamation', false),
  ('olympiades-s1-bepc-07-03-3', 'olympiades-s1-bepc-07-03', 3, 'un point d’interrogation', true),
  ('olympiades-s1-bepc-07-03-4', 'olympiades-s1-bepc-07-03', 4, 'des points de suspension', false),
  ('olympiades-s1-bepc-07-04-1', 'olympiades-s1-bepc-07-04', 1, 'une métaphore', false),
  ('olympiades-s1-bepc-07-04-2', 'olympiades-s1-bepc-07-04', 2, 'une comparaison', true),
  ('olympiades-s1-bepc-07-04-3', 'olympiades-s1-bepc-07-04', 3, 'une hyperbole', false),
  ('olympiades-s1-bepc-07-04-4', 'olympiades-s1-bepc-07-04', 4, 'un euphémisme', false),
  ('olympiades-s1-bepc-07-05-1', 'olympiades-s1-bepc-07-05', 1, 'Mariama', false),
  ('olympiades-s1-bepc-07-05-2', 'olympiades-s1-bepc-07-05', 2, 'lit', false),
  ('olympiades-s1-bepc-07-05-3', 'olympiades-s1-bepc-07-05', 3, 'un roman', true),
  ('olympiades-s1-bepc-07-05-4', 'olympiades-s1-bepc-07-05', 4, 'il n’y en a pas', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-08', null, 'Olympiades, semaine 8 : Physique-Chimie', 'QA', 'sub_phys', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-08-01', 'olympiades-s1-bepc-08', 1, 60, 'Avec quel instrument mesure-t-on une masse ?'),
  ('olympiades-s1-bepc-08-02', 'olympiades-s1-bepc-08', 2, 60, 'Quelle est la formule du dioxyde de carbone ?'),
  ('olympiades-s1-bepc-08-03', 'olympiades-s1-bepc-08', 3, 60, 'Dans un circuit en série, l’intensité du courant est :'),
  ('olympiades-s1-bepc-08-04', 'olympiades-s1-bepc-08', 4, 60, 'Quelle est l’unité de l’énergie ?'),
  ('olympiades-s1-bepc-08-05', 'olympiades-s1-bepc-08', 5, 60, 'Une solution de pH 7 est :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-08-01-1', 'olympiades-s1-bepc-08-01', 1, 'une balance', true),
  ('olympiades-s1-bepc-08-01-2', 'olympiades-s1-bepc-08-01', 2, 'un ampèremètre', false),
  ('olympiades-s1-bepc-08-01-3', 'olympiades-s1-bepc-08-01', 3, 'un dynamomètre', false),
  ('olympiades-s1-bepc-08-01-4', 'olympiades-s1-bepc-08-01', 4, 'un thermomètre', false),
  ('olympiades-s1-bepc-08-02-1', 'olympiades-s1-bepc-08-02', 1, 'CO', false),
  ('olympiades-s1-bepc-08-02-2', 'olympiades-s1-bepc-08-02', 2, 'CO₂', true),
  ('olympiades-s1-bepc-08-02-3', 'olympiades-s1-bepc-08-02', 3, 'C₂O', false),
  ('olympiades-s1-bepc-08-02-4', 'olympiades-s1-bepc-08-02', 4, 'O₂', false),
  ('olympiades-s1-bepc-08-03-1', 'olympiades-s1-bepc-08-03', 1, 'différente dans chaque lampe', false),
  ('olympiades-s1-bepc-08-03-2', 'olympiades-s1-bepc-08-03', 2, 'la même partout', true),
  ('olympiades-s1-bepc-08-03-3', 'olympiades-s1-bepc-08-03', 3, 'plus forte près de la pile', false),
  ('olympiades-s1-bepc-08-03-4', 'olympiades-s1-bepc-08-03', 4, 'nulle à la fin du circuit', false),
  ('olympiades-s1-bepc-08-04-1', 'olympiades-s1-bepc-08-04', 1, 'le hertz', false),
  ('olympiades-s1-bepc-08-04-2', 'olympiades-s1-bepc-08-04', 2, 'le joule', true),
  ('olympiades-s1-bepc-08-04-3', 'olympiades-s1-bepc-08-04', 3, 'le newton', false),
  ('olympiades-s1-bepc-08-04-4', 'olympiades-s1-bepc-08-04', 4, 'le volt', false),
  ('olympiades-s1-bepc-08-05-1', 'olympiades-s1-bepc-08-05', 1, 'neutre', true),
  ('olympiades-s1-bepc-08-05-2', 'olympiades-s1-bepc-08-05', 2, 'basique', false),
  ('olympiades-s1-bepc-08-05-3', 'olympiades-s1-bepc-08-05', 3, 'concentrée', false),
  ('olympiades-s1-bepc-08-05-4', 'olympiades-s1-bepc-08-05', 4, 'acide', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-09', null, 'Olympiades, semaine 9 : Biologie', 'QA', 'sub_biol', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-09-01', 'olympiades-s1-bepc-09', 1, 60, 'Combien d’os compte environ le squelette d’un adulte ?'),
  ('olympiades-s1-bepc-09-02', 'olympiades-s1-bepc-09', 2, 60, 'À quoi sert un vaccin ?'),
  ('olympiades-s1-bepc-09-03', 'olympiades-s1-bepc-09', 3, 60, 'Par où les plantes absorbent-elles surtout l’eau ?'),
  ('olympiades-s1-bepc-09-04', 'olympiades-s1-bepc-09', 4, 60, 'Le choléra se transmet surtout par :'),
  ('olympiades-s1-bepc-09-05', 'olympiades-s1-bepc-09', 5, 60, 'Quel organe produit l’insuline ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-09-01-1', 'olympiades-s1-bepc-09-01', 1, '206', true),
  ('olympiades-s1-bepc-09-01-2', 'olympiades-s1-bepc-09-01', 2, '306', false),
  ('olympiades-s1-bepc-09-01-3', 'olympiades-s1-bepc-09-01', 3, '26', false),
  ('olympiades-s1-bepc-09-01-4', 'olympiades-s1-bepc-09-01', 4, '106', false),
  ('olympiades-s1-bepc-09-02-1', 'olympiades-s1-bepc-09-02', 1, 'à remplacer un repas', false),
  ('olympiades-s1-bepc-09-02-2', 'olympiades-s1-bepc-09-02', 2, 'à soigner une carie', false),
  ('olympiades-s1-bepc-09-02-3', 'olympiades-s1-bepc-09-02', 3, 'à prévenir une maladie', true),
  ('olympiades-s1-bepc-09-02-4', 'olympiades-s1-bepc-09-02', 4, 'à guérir une fracture', false),
  ('olympiades-s1-bepc-09-03-1', 'olympiades-s1-bepc-09-03', 1, 'par les fruits', false),
  ('olympiades-s1-bepc-09-03-2', 'olympiades-s1-bepc-09-03', 2, 'par les feuilles', false),
  ('olympiades-s1-bepc-09-03-3', 'olympiades-s1-bepc-09-03', 3, 'par les fleurs', false),
  ('olympiades-s1-bepc-09-03-4', 'olympiades-s1-bepc-09-03', 4, 'par les racines', true),
  ('olympiades-s1-bepc-09-04-1', 'olympiades-s1-bepc-09-04', 1, 'le soleil', false),
  ('olympiades-s1-bepc-09-04-2', 'olympiades-s1-bepc-09-04', 2, 'l’air', false),
  ('olympiades-s1-bepc-09-04-3', 'olympiades-s1-bepc-09-04', 3, 'l’eau souillée', true),
  ('olympiades-s1-bepc-09-04-4', 'olympiades-s1-bepc-09-04', 4, 'les moustiques', false),
  ('olympiades-s1-bepc-09-05-1', 'olympiades-s1-bepc-09-05', 1, 'l’estomac', false),
  ('olympiades-s1-bepc-09-05-2', 'olympiades-s1-bepc-09-05', 2, 'la rate', false),
  ('olympiades-s1-bepc-09-05-3', 'olympiades-s1-bepc-09-05', 3, 'le pancréas', true),
  ('olympiades-s1-bepc-09-05-4', 'olympiades-s1-bepc-09-05', 4, 'le foie', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-10', null, 'Olympiades, semaine 10 : Histoire-Géographie', 'QA', 'sub_hist', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-10-01', 'olympiades-s1-bepc-10', 1, 60, 'Combien de pays ont une frontière avec la Guinée ?'),
  ('olympiades-s1-bepc-10-02', 'olympiades-s1-bepc-10', 2, 60, 'Quel cours d’eau traverse Kankan ?'),
  ('olympiades-s1-bepc-10-03', 'olympiades-s1-bepc-10', 3, 60, 'En quelle année l’esclavage a-t-il été aboli dans les colonies françaises ?'),
  ('olympiades-s1-bepc-10-04', 'olympiades-s1-bepc-10', 4, 60, 'Dans quelle région se trouve le Fouta-Djalon ?'),
  ('olympiades-s1-bepc-10-05', 'olympiades-s1-bepc-10', 5, 60, 'Quel est le plus long fleuve d’Afrique ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-10-01-1', 'olympiades-s1-bepc-10-01', 1, '4', false),
  ('olympiades-s1-bepc-10-01-2', 'olympiades-s1-bepc-10-01', 2, '5', false),
  ('olympiades-s1-bepc-10-01-3', 'olympiades-s1-bepc-10-01', 3, '6', true),
  ('olympiades-s1-bepc-10-01-4', 'olympiades-s1-bepc-10-01', 4, '8', false),
  ('olympiades-s1-bepc-10-02-1', 'olympiades-s1-bepc-10-02', 1, 'le Konkouré', false),
  ('olympiades-s1-bepc-10-02-2', 'olympiades-s1-bepc-10-02', 2, 'la Mano', false),
  ('olympiades-s1-bepc-10-02-3', 'olympiades-s1-bepc-10-02', 3, 'la Fatala', false),
  ('olympiades-s1-bepc-10-02-4', 'olympiades-s1-bepc-10-02', 4, 'le Milo', true),
  ('olympiades-s1-bepc-10-03-1', 'olympiades-s1-bepc-10-03', 1, '1960', false),
  ('olympiades-s1-bepc-10-03-2', 'olympiades-s1-bepc-10-03', 2, '1848', true),
  ('olympiades-s1-bepc-10-03-3', 'olympiades-s1-bepc-10-03', 3, '1789', false),
  ('olympiades-s1-bepc-10-03-4', 'olympiades-s1-bepc-10-03', 4, '1905', false),
  ('olympiades-s1-bepc-10-04-1', 'olympiades-s1-bepc-10-04', 1, 'en Guinée forestière', false),
  ('olympiades-s1-bepc-10-04-2', 'olympiades-s1-bepc-10-04', 2, 'en Basse-Guinée', false),
  ('olympiades-s1-bepc-10-04-3', 'olympiades-s1-bepc-10-04', 3, 'en Moyenne-Guinée', true),
  ('olympiades-s1-bepc-10-04-4', 'olympiades-s1-bepc-10-04', 4, 'en Haute-Guinée', false),
  ('olympiades-s1-bepc-10-05-1', 'olympiades-s1-bepc-10-05', 1, 'le Sénégal', false),
  ('olympiades-s1-bepc-10-05-2', 'olympiades-s1-bepc-10-05', 2, 'le Niger', false),
  ('olympiades-s1-bepc-10-05-3', 'olympiades-s1-bepc-10-05', 3, 'le Congo', false),
  ('olympiades-s1-bepc-10-05-4', 'olympiades-s1-bepc-10-05', 4, 'le Nil', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-11', null, 'Olympiades, semaine 11 : Mathématiques', 'QA', 'sub_math', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-11-01', 'olympiades-s1-bepc-11', 1, 60, 'Factorisez 3x + 12.'),
  ('olympiades-s1-bepc-11-02', 'olympiades-s1-bepc-11', 2, 60, 'Un article à 50 000 GNF baisse de 10 %. Quel est son nouveau prix ?'),
  ('olympiades-s1-bepc-11-03', 'olympiades-s1-bepc-11', 3, 60, 'Résolvez 2x > 8.'),
  ('olympiades-s1-bepc-11-04', 'olympiades-s1-bepc-11', 4, 60, 'Dans quel triangle s’applique le théorème de Pythagore ?'),
  ('olympiades-s1-bepc-11-05', 'olympiades-s1-bepc-11', 5, 60, 'Combien vaut √81 ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-11-01-1', 'olympiades-s1-bepc-11-01', 1, '3(x + 4)', true),
  ('olympiades-s1-bepc-11-01-2', 'olympiades-s1-bepc-11-01', 2, 'x(3 + 12)', false),
  ('olympiades-s1-bepc-11-01-3', 'olympiades-s1-bepc-11-01', 3, '3x(1 + 4)', false),
  ('olympiades-s1-bepc-11-01-4', 'olympiades-s1-bepc-11-01', 4, '3(x + 12)', false),
  ('olympiades-s1-bepc-11-02-1', 'olympiades-s1-bepc-11-02', 1, '45 000 GNF', true),
  ('olympiades-s1-bepc-11-02-2', 'olympiades-s1-bepc-11-02', 2, '40 000 GNF', false),
  ('olympiades-s1-bepc-11-02-3', 'olympiades-s1-bepc-11-02', 3, '49 990 GNF', false),
  ('olympiades-s1-bepc-11-02-4', 'olympiades-s1-bepc-11-02', 4, '5 000 GNF', false),
  ('olympiades-s1-bepc-11-03-1', 'olympiades-s1-bepc-11-03', 1, 'x > 16', false),
  ('olympiades-s1-bepc-11-03-2', 'olympiades-s1-bepc-11-03', 2, 'x > 6', false),
  ('olympiades-s1-bepc-11-03-3', 'olympiades-s1-bepc-11-03', 3, 'x < 4', false),
  ('olympiades-s1-bepc-11-03-4', 'olympiades-s1-bepc-11-03', 4, 'x > 4', true),
  ('olympiades-s1-bepc-11-04-1', 'olympiades-s1-bepc-11-04', 1, 'rectangle', true),
  ('olympiades-s1-bepc-11-04-2', 'olympiades-s1-bepc-11-04', 2, 'isocèle', false),
  ('olympiades-s1-bepc-11-04-3', 'olympiades-s1-bepc-11-04', 3, 'équilatéral', false),
  ('olympiades-s1-bepc-11-04-4', 'olympiades-s1-bepc-11-04', 4, 'quelconque', false),
  ('olympiades-s1-bepc-11-05-1', 'olympiades-s1-bepc-11-05', 1, '9', true),
  ('olympiades-s1-bepc-11-05-2', 'olympiades-s1-bepc-11-05', 2, '8', false),
  ('olympiades-s1-bepc-11-05-3', 'olympiades-s1-bepc-11-05', 3, '40,5', false),
  ('olympiades-s1-bepc-11-05-4', 'olympiades-s1-bepc-11-05', 4, '18', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-12', null, 'Olympiades, semaine 12 : Français', 'QA', 'sub_fran', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-12-01', 'olympiades-s1-bepc-12', 1, 60, 'Un synonyme de « courageux » :'),
  ('olympiades-s1-bepc-12-02', 'olympiades-s1-bepc-12', 2, 60, '« Si j’avais de l’argent, j’(acheter) un livre. »'),
  ('olympiades-s1-bepc-12-03', 'olympiades-s1-bepc-12', 3, 60, 'Dans « incroyable », quel est le préfixe ?'),
  ('olympiades-s1-bepc-12-04', 'olympiades-s1-bepc-12', 4, 60, 'Dans un récit, le narrateur est :'),
  ('olympiades-s1-bepc-12-05', 'olympiades-s1-bepc-12', 5, 60, '« Les filles sont (parti) tôt. »')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-12-01-1', 'olympiades-s1-bepc-12-01', 1, 'timide', false),
  ('olympiades-s1-bepc-12-01-2', 'olympiades-s1-bepc-12-01', 2, 'faible', false),
  ('olympiades-s1-bepc-12-01-3', 'olympiades-s1-bepc-12-01', 3, 'brave', true),
  ('olympiades-s1-bepc-12-01-4', 'olympiades-s1-bepc-12-01', 4, 'peureux', false),
  ('olympiades-s1-bepc-12-02-1', 'olympiades-s1-bepc-12-02', 1, 'achèterais', true),
  ('olympiades-s1-bepc-12-02-2', 'olympiades-s1-bepc-12-02', 2, 'achetais', false),
  ('olympiades-s1-bepc-12-02-3', 'olympiades-s1-bepc-12-02', 3, 'achète', false),
  ('olympiades-s1-bepc-12-02-4', 'olympiades-s1-bepc-12-02', 4, 'achèterai', false),
  ('olympiades-s1-bepc-12-03-1', 'olympiades-s1-bepc-12-03', 1, '-ble', false),
  ('olympiades-s1-bepc-12-03-2', 'olympiades-s1-bepc-12-03', 2, '-able', false),
  ('olympiades-s1-bepc-12-03-3', 'olympiades-s1-bepc-12-03', 3, 'croy-', false),
  ('olympiades-s1-bepc-12-03-4', 'olympiades-s1-bepc-12-03', 4, 'in-', true),
  ('olympiades-s1-bepc-12-04-1', 'olympiades-s1-bepc-12-04', 1, 'toujours l’auteur du livre', false),
  ('olympiades-s1-bepc-12-04-2', 'olympiades-s1-bepc-12-04', 2, 'celui qui raconte l’histoire', true),
  ('olympiades-s1-bepc-12-04-3', 'olympiades-s1-bepc-12-04', 3, 'toujours le personnage principal', false),
  ('olympiades-s1-bepc-12-04-4', 'olympiades-s1-bepc-12-04', 4, 'le lecteur', false),
  ('olympiades-s1-bepc-12-05-1', 'olympiades-s1-bepc-12-05', 1, 'partis', false),
  ('olympiades-s1-bepc-12-05-2', 'olympiades-s1-bepc-12-05', 2, 'parties', true),
  ('olympiades-s1-bepc-12-05-3', 'olympiades-s1-bepc-12-05', 3, 'partie', false),
  ('olympiades-s1-bepc-12-05-4', 'olympiades-s1-bepc-12-05', 4, 'parti', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-13', null, 'Olympiades, semaine 13 : Physique-Chimie', 'QA', 'sub_phys', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-13-01', 'olympiades-s1-bepc-13', 1, 60, 'Combien vaut 1 kilowatt ?'),
  ('olympiades-s1-bepc-13-02', 'olympiades-s1-bepc-13', 2, 60, 'Quel gaz est nécessaire à une combustion ?'),
  ('olympiades-s1-bepc-13-03', 'olympiades-s1-bepc-13', 3, 60, 'Comment se branche un ampèremètre ?'),
  ('olympiades-s1-bepc-13-04', 'olympiades-s1-bepc-13', 4, 60, 'La rouille se forme sur le fer en présence :'),
  ('olympiades-s1-bepc-13-05', 'olympiades-s1-bepc-13', 5, 60, 'Une lampe de 60 W reste allumée 2 h. Elle consomme :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-13-01-1', 'olympiades-s1-bepc-13-01', 1, '10 watts', false),
  ('olympiades-s1-bepc-13-01-2', 'olympiades-s1-bepc-13-01', 2, '10 000 watts', false),
  ('olympiades-s1-bepc-13-01-3', 'olympiades-s1-bepc-13-01', 3, '100 watts', false),
  ('olympiades-s1-bepc-13-01-4', 'olympiades-s1-bepc-13-01', 4, '1 000 watts', true),
  ('olympiades-s1-bepc-13-02-1', 'olympiades-s1-bepc-13-02', 1, 'le diazote', false),
  ('olympiades-s1-bepc-13-02-2', 'olympiades-s1-bepc-13-02', 2, 'l’hélium', false),
  ('olympiades-s1-bepc-13-02-3', 'olympiades-s1-bepc-13-02', 3, 'le dioxyde de carbone', false),
  ('olympiades-s1-bepc-13-02-4', 'olympiades-s1-bepc-13-02', 4, 'le dioxygène', true),
  ('olympiades-s1-bepc-13-03-1', 'olympiades-s1-bepc-13-03', 1, 'en série', true),
  ('olympiades-s1-bepc-13-03-2', 'olympiades-s1-bepc-13-03', 2, 'hors du circuit', false),
  ('olympiades-s1-bepc-13-03-3', 'olympiades-s1-bepc-13-03', 3, 'à la place de la pile', false),
  ('olympiades-s1-bepc-13-03-4', 'olympiades-s1-bepc-13-03', 4, 'en dérivation', false),
  ('olympiades-s1-bepc-13-04-1', 'olympiades-s1-bepc-13-04', 1, 'd’eau et de dioxygène', true),
  ('olympiades-s1-bepc-13-04-2', 'olympiades-s1-bepc-13-04', 2, 'de chaleur seulement', false),
  ('olympiades-s1-bepc-13-04-3', 'olympiades-s1-bepc-13-04', 3, 'de sel seulement', false),
  ('olympiades-s1-bepc-13-04-4', 'olympiades-s1-bepc-13-04', 4, 'de lumière', false),
  ('olympiades-s1-bepc-13-05-1', 'olympiades-s1-bepc-13-05', 1, '62 Wh', false),
  ('olympiades-s1-bepc-13-05-2', 'olympiades-s1-bepc-13-05', 2, '120 Wh', true),
  ('olympiades-s1-bepc-13-05-3', 'olympiades-s1-bepc-13-05', 3, '0,12 Wh', false),
  ('olympiades-s1-bepc-13-05-4', 'olympiades-s1-bepc-13-05', 4, '30 Wh', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-14', null, 'Olympiades, semaine 14 : Biologie', 'QA', 'sub_biol', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-14-01', 'olympiades-s1-bepc-14', 1, 60, 'La fécondation est la rencontre :'),
  ('olympiades-s1-bepc-14-02', 'olympiades-s1-bepc-14', 2, 60, 'Un manque de vitamines provoque :'),
  ('olympiades-s1-bepc-14-03', 'olympiades-s1-bepc-14', 3, 60, 'Les champignons sont :'),
  ('olympiades-s1-bepc-14-04', 'olympiades-s1-bepc-14', 4, 60, 'Le système nerveux central comprend :'),
  ('olympiades-s1-bepc-14-05', 'olympiades-s1-bepc-14', 5, 60, 'Un écosystème associe :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-14-01-1', 'olympiades-s1-bepc-14-01', 1, 'de deux cellules de la peau', false),
  ('olympiades-s1-bepc-14-01-2', 'olympiades-s1-bepc-14-01', 2, 'd’un virus et d’une cellule', false),
  ('olympiades-s1-bepc-14-01-3', 'olympiades-s1-bepc-14-01', 3, 'de deux ovules', false),
  ('olympiades-s1-bepc-14-01-4', 'olympiades-s1-bepc-14-01', 4, 'd’un ovule et d’un spermatozoïde', true),
  ('olympiades-s1-bepc-14-02-1', 'olympiades-s1-bepc-14-02', 1, 'des fractures', false),
  ('olympiades-s1-bepc-14-02-2', 'olympiades-s1-bepc-14-02', 2, 'la fièvre jaune', false),
  ('olympiades-s1-bepc-14-02-3', 'olympiades-s1-bepc-14-02', 3, 'le paludisme', false),
  ('olympiades-s1-bepc-14-02-4', 'olympiades-s1-bepc-14-02', 4, 'des maladies de carence', true),
  ('olympiades-s1-bepc-14-03-1', 'olympiades-s1-bepc-14-03', 1, 'des minéraux', false),
  ('olympiades-s1-bepc-14-03-2', 'olympiades-s1-bepc-14-03', 2, 'des êtres vivants sans chlorophylle', true),
  ('olympiades-s1-bepc-14-03-3', 'olympiades-s1-bepc-14-03', 3, 'des animaux', false),
  ('olympiades-s1-bepc-14-03-4', 'olympiades-s1-bepc-14-03', 4, 'des végétaux verts', false),
  ('olympiades-s1-bepc-14-04-1', 'olympiades-s1-bepc-14-04', 1, 'les muscles', false),
  ('olympiades-s1-bepc-14-04-2', 'olympiades-s1-bepc-14-04', 2, 'l’estomac et l’intestin', false),
  ('olympiades-s1-bepc-14-04-3', 'olympiades-s1-bepc-14-04', 3, 'le cœur et les vaisseaux', false),
  ('olympiades-s1-bepc-14-04-4', 'olympiades-s1-bepc-14-04', 4, 'l’encéphale et la moelle épinière', true),
  ('olympiades-s1-bepc-14-05-1', 'olympiades-s1-bepc-14-05', 1, 'des êtres vivants et leur milieu', true),
  ('olympiades-s1-bepc-14-05-2', 'olympiades-s1-bepc-14-05', 2, 'des roches seulement', false),
  ('olympiades-s1-bepc-14-05-3', 'olympiades-s1-bepc-14-05', 3, 'des machines', false),
  ('olympiades-s1-bepc-14-05-4', 'olympiades-s1-bepc-14-05', 4, 'des nuages', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-15', null, 'Olympiades, semaine 15 : Histoire-Géographie', 'QA', 'sub_hist', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-15-01', 'olympiades-s1-bepc-15', 1, 60, 'Quelle est la grande ville de la Guinée forestière ?'),
  ('olympiades-s1-bepc-15-02', 'olympiades-s1-bepc-15', 2, 60, 'Où se tient la conférence de 1884-1885 qui organise le partage de l’Afrique ?'),
  ('olympiades-s1-bepc-15-03', 'olympiades-s1-bepc-15', 3, 60, 'Pour quelle ressource la région de Boké est-elle connue ?'),
  ('olympiades-s1-bepc-15-04', 'olympiades-s1-bepc-15', 4, 60, 'Le climat de la Haute-Guinée est surtout :'),
  ('olympiades-s1-bepc-15-05', 'olympiades-s1-bepc-15', 5, 60, 'En quelle année l’ONU est-elle créée ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-15-01-1', 'olympiades-s1-bepc-15-01', 1, 'Boké', false),
  ('olympiades-s1-bepc-15-01-2', 'olympiades-s1-bepc-15-01', 2, 'Mamou', false),
  ('olympiades-s1-bepc-15-01-3', 'olympiades-s1-bepc-15-01', 3, 'Faranah', false),
  ('olympiades-s1-bepc-15-01-4', 'olympiades-s1-bepc-15-01', 4, 'Nzérékoré', true),
  ('olympiades-s1-bepc-15-02-1', 'olympiades-s1-bepc-15-02', 1, 'à Bruxelles', false),
  ('olympiades-s1-bepc-15-02-2', 'olympiades-s1-bepc-15-02', 2, 'à Paris', false),
  ('olympiades-s1-bepc-15-02-3', 'olympiades-s1-bepc-15-02', 3, 'à Berlin', true),
  ('olympiades-s1-bepc-15-02-4', 'olympiades-s1-bepc-15-02', 4, 'à Londres', false),
  ('olympiades-s1-bepc-15-03-1', 'olympiades-s1-bepc-15-03', 1, 'la bauxite', true),
  ('olympiades-s1-bepc-15-03-2', 'olympiades-s1-bepc-15-03', 2, 'le café', false),
  ('olympiades-s1-bepc-15-03-3', 'olympiades-s1-bepc-15-03', 3, 'le thé', false),
  ('olympiades-s1-bepc-15-03-4', 'olympiades-s1-bepc-15-03', 4, 'le pétrole', false),
  ('olympiades-s1-bepc-15-04-1', 'olympiades-s1-bepc-15-04', 1, 'méditerranéen', false),
  ('olympiades-s1-bepc-15-04-2', 'olympiades-s1-bepc-15-04', 2, 'équatorial', false),
  ('olympiades-s1-bepc-15-04-3', 'olympiades-s1-bepc-15-04', 3, 'désertique', false),
  ('olympiades-s1-bepc-15-04-4', 'olympiades-s1-bepc-15-04', 4, 'tropical sec (soudanien)', true),
  ('olympiades-s1-bepc-15-05-1', 'olympiades-s1-bepc-15-05', 1, '1963', false),
  ('olympiades-s1-bepc-15-05-2', 'olympiades-s1-bepc-15-05', 2, '1945', true),
  ('olympiades-s1-bepc-15-05-3', 'olympiades-s1-bepc-15-05', 3, '1919', false),
  ('olympiades-s1-bepc-15-05-4', 'olympiades-s1-bepc-15-05', 4, '1958', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-16', null, 'Olympiades, semaine 16 : Mathématiques', 'QA', 'sub_math', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-16-01', 'olympiades-s1-bepc-16', 1, 60, 'Quelle est l’image de 2 par f(x) = 3x − 1 ?'),
  ('olympiades-s1-bepc-16-02', 'olympiades-s1-bepc-16', 2, 60, 'Quelle est la fraction irréductible égale à 12/18 ?'),
  ('olympiades-s1-bepc-16-03', 'olympiades-s1-bepc-16', 3, 60, 'Aire d’un triangle de base 10 cm et de hauteur 4 cm :'),
  ('olympiades-s1-bepc-16-04', 'olympiades-s1-bepc-16', 4, 60, 'Écriture scientifique de 4 500 :'),
  ('olympiades-s1-bepc-16-05', 'olympiades-s1-bepc-16', 5, 60, 'Si x = −2, combien vaut x² ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-16-01-1', 'olympiades-s1-bepc-16-01', 1, '5', true),
  ('olympiades-s1-bepc-16-01-2', 'olympiades-s1-bepc-16-01', 2, '6', false),
  ('olympiades-s1-bepc-16-01-3', 'olympiades-s1-bepc-16-01', 3, '7', false),
  ('olympiades-s1-bepc-16-01-4', 'olympiades-s1-bepc-16-01', 4, '1', false),
  ('olympiades-s1-bepc-16-02-1', 'olympiades-s1-bepc-16-02', 1, '2/3', true),
  ('olympiades-s1-bepc-16-02-2', 'olympiades-s1-bepc-16-02', 2, '4/6', false),
  ('olympiades-s1-bepc-16-02-3', 'olympiades-s1-bepc-16-02', 3, '3/2', false),
  ('olympiades-s1-bepc-16-02-4', 'olympiades-s1-bepc-16-02', 4, '6/9', false),
  ('olympiades-s1-bepc-16-03-1', 'olympiades-s1-bepc-16-03', 1, '40 cm²', false),
  ('olympiades-s1-bepc-16-03-2', 'olympiades-s1-bepc-16-03', 2, '14 cm²', false),
  ('olympiades-s1-bepc-16-03-3', 'olympiades-s1-bepc-16-03', 3, '20 cm²', true),
  ('olympiades-s1-bepc-16-03-4', 'olympiades-s1-bepc-16-03', 4, '10 cm²', false),
  ('olympiades-s1-bepc-16-04-1', 'olympiades-s1-bepc-16-04', 1, '4,5 × 10²', false),
  ('olympiades-s1-bepc-16-04-2', 'olympiades-s1-bepc-16-04', 2, '0,45 × 10⁴', false),
  ('olympiades-s1-bepc-16-04-3', 'olympiades-s1-bepc-16-04', 3, '4,5 × 10³', true),
  ('olympiades-s1-bepc-16-04-4', 'olympiades-s1-bepc-16-04', 4, '45 × 10²', false),
  ('olympiades-s1-bepc-16-05-1', 'olympiades-s1-bepc-16-05', 1, '2', false),
  ('olympiades-s1-bepc-16-05-2', 'olympiades-s1-bepc-16-05', 2, '−2', false),
  ('olympiades-s1-bepc-16-05-3', 'olympiades-s1-bepc-16-05', 3, '−4', false),
  ('olympiades-s1-bepc-16-05-4', 'olympiades-s1-bepc-16-05', 4, '4', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-17', null, 'Olympiades, semaine 17 : Français', 'QA', 'sub_fran', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-17-01', 'olympiades-s1-bepc-17', 1, 60, 'À quel temps est « il chantait » ?'),
  ('olympiades-s1-bepc-17-02', 'olympiades-s1-bepc-17', 2, 60, 'Dans quelle phrase « leur » est-il un pronom personnel ?'),
  ('olympiades-s1-bepc-17-03', 'olympiades-s1-bepc-17', 3, 60, 'Comment s’appelle un poème de quatorze vers ?'),
  ('olympiades-s1-bepc-17-04', 'olympiades-s1-bepc-17', 4, 60, 'Le contraire de « obscur » :'),
  ('olympiades-s1-bepc-17-05', 'olympiades-s1-bepc-17', 5, 60, '« Malgré la pluie, il est venu. » Cette phrase exprime :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-17-01-1', 'olympiades-s1-bepc-17-01', 1, 'au présent', false),
  ('olympiades-s1-bepc-17-01-2', 'olympiades-s1-bepc-17-01', 2, 'au plus-que-parfait', false),
  ('olympiades-s1-bepc-17-01-3', 'olympiades-s1-bepc-17-01', 3, 'à l’imparfait', true),
  ('olympiades-s1-bepc-17-01-4', 'olympiades-s1-bepc-17-01', 4, 'au passé simple', false),
  ('olympiades-s1-bepc-17-02-1', 'olympiades-s1-bepc-17-02', 1, 'Leurs cahiers sont neufs.', false),
  ('olympiades-s1-bepc-17-02-2', 'olympiades-s1-bepc-17-02', 2, 'C’est leur maison.', false),
  ('olympiades-s1-bepc-17-02-3', 'olympiades-s1-bepc-17-02', 3, 'Ce sont les leurs.', false),
  ('olympiades-s1-bepc-17-02-4', 'olympiades-s1-bepc-17-02', 4, 'Je leur parle.', true),
  ('olympiades-s1-bepc-17-03-1', 'olympiades-s1-bepc-17-03', 1, 'une ode', false),
  ('olympiades-s1-bepc-17-03-2', 'olympiades-s1-bepc-17-03', 2, 'un sonnet', true),
  ('olympiades-s1-bepc-17-03-3', 'olympiades-s1-bepc-17-03', 3, 'une fable', false),
  ('olympiades-s1-bepc-17-03-4', 'olympiades-s1-bepc-17-03', 4, 'une ballade', false),
  ('olympiades-s1-bepc-17-04-1', 'olympiades-s1-bepc-17-04', 1, 'noir', false),
  ('olympiades-s1-bepc-17-04-2', 'olympiades-s1-bepc-17-04', 2, 'clair', true),
  ('olympiades-s1-bepc-17-04-3', 'olympiades-s1-bepc-17-04', 3, 'flou', false),
  ('olympiades-s1-bepc-17-04-4', 'olympiades-s1-bepc-17-04', 4, 'sombre', false),
  ('olympiades-s1-bepc-17-05-1', 'olympiades-s1-bepc-17-05', 1, 'l’opposition', true),
  ('olympiades-s1-bepc-17-05-2', 'olympiades-s1-bepc-17-05', 2, 'le but', false),
  ('olympiades-s1-bepc-17-05-3', 'olympiades-s1-bepc-17-05', 3, 'le temps', false),
  ('olympiades-s1-bepc-17-05-4', 'olympiades-s1-bepc-17-05', 4, 'la cause', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-18', null, 'Olympiades, semaine 18 : Physique-Chimie', 'QA', 'sub_phys', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-18-01', 'olympiades-s1-bepc-18', 1, 60, 'Où le son ne se propage-t-il pas ?'),
  ('olympiades-s1-bepc-18-02', 'olympiades-s1-bepc-18', 2, 60, 'Quelle est la masse d’un objet de poids 50 N (g = 10 N/kg) ?'),
  ('olympiades-s1-bepc-18-03', 'olympiades-s1-bepc-18', 3, 60, 'Un atome est électriquement :'),
  ('olympiades-s1-bepc-18-04', 'olympiades-s1-bepc-18', 4, 60, 'Quelle est la formule du sel de cuisine (chlorure de sodium) ?'),
  ('olympiades-s1-bepc-18-05', 'olympiades-s1-bepc-18', 5, 60, 'Que donne la lumière blanche qui traverse un prisme ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-18-01-1', 'olympiades-s1-bepc-18-01', 1, 'dans l’eau', false),
  ('olympiades-s1-bepc-18-01-2', 'olympiades-s1-bepc-18-01', 2, 'dans le vide', true),
  ('olympiades-s1-bepc-18-01-3', 'olympiades-s1-bepc-18-01', 3, 'dans les solides', false),
  ('olympiades-s1-bepc-18-01-4', 'olympiades-s1-bepc-18-01', 4, 'dans l’air', false),
  ('olympiades-s1-bepc-18-02-1', 'olympiades-s1-bepc-18-02', 1, '500 kg', false),
  ('olympiades-s1-bepc-18-02-2', 'olympiades-s1-bepc-18-02', 2, '5 kg', true),
  ('olympiades-s1-bepc-18-02-3', 'olympiades-s1-bepc-18-02', 3, '50 kg', false),
  ('olympiades-s1-bepc-18-02-4', 'olympiades-s1-bepc-18-02', 4, '0,5 kg', false),
  ('olympiades-s1-bepc-18-03-1', 'olympiades-s1-bepc-18-03', 1, 'variable', false),
  ('olympiades-s1-bepc-18-03-2', 'olympiades-s1-bepc-18-03', 2, 'neutre', true),
  ('olympiades-s1-bepc-18-03-3', 'olympiades-s1-bepc-18-03', 3, 'positif', false),
  ('olympiades-s1-bepc-18-03-4', 'olympiades-s1-bepc-18-03', 4, 'négatif', false),
  ('olympiades-s1-bepc-18-04-1', 'olympiades-s1-bepc-18-04', 1, 'NaCl', true),
  ('olympiades-s1-bepc-18-04-2', 'olympiades-s1-bepc-18-04', 2, 'KCl', false),
  ('olympiades-s1-bepc-18-04-3', 'olympiades-s1-bepc-18-04', 3, 'NaOH', false),
  ('olympiades-s1-bepc-18-04-4', 'olympiades-s1-bepc-18-04', 4, 'HCl', false),
  ('olympiades-s1-bepc-18-05-1', 'olympiades-s1-bepc-18-05', 1, 'une lumière noire', false),
  ('olympiades-s1-bepc-18-05-2', 'olympiades-s1-bepc-18-05', 2, 'un spectre de couleurs', true),
  ('olympiades-s1-bepc-18-05-3', 'olympiades-s1-bepc-18-05', 3, 'une lumière rouge seulement', false),
  ('olympiades-s1-bepc-18-05-4', 'olympiades-s1-bepc-18-05', 4, 'rien du tout', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-19', null, 'Olympiades, semaine 19 : Biologie', 'QA', 'sub_biol', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-19-01', 'olympiades-s1-bepc-19', 1, 60, 'Quel est l’organe de la vue ?'),
  ('olympiades-s1-bepc-19-02', 'olympiades-s1-bepc-19', 2, 60, 'Le diabète correspond à un excès :'),
  ('olympiades-s1-bepc-19-03', 'olympiades-s1-bepc-19', 3, 60, 'Les plantes rejettent de la vapeur d’eau par :'),
  ('olympiades-s1-bepc-19-04', 'olympiades-s1-bepc-19', 4, 60, 'Le lait maternel protège le bébé grâce :'),
  ('olympiades-s1-bepc-19-05', 'olympiades-s1-bepc-19', 5, 60, 'Une chaîne alimentaire commence par :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-19-01-1', 'olympiades-s1-bepc-19-01', 1, 'l’oreille', false),
  ('olympiades-s1-bepc-19-01-2', 'olympiades-s1-bepc-19-01', 2, 'l’œil', true),
  ('olympiades-s1-bepc-19-01-3', 'olympiades-s1-bepc-19-01', 3, 'la langue', false),
  ('olympiades-s1-bepc-19-01-4', 'olympiades-s1-bepc-19-01', 4, 'la peau', false),
  ('olympiades-s1-bepc-19-02-1', 'olympiades-s1-bepc-19-02', 1, 'de fer dans le sang', false),
  ('olympiades-s1-bepc-19-02-2', 'olympiades-s1-bepc-19-02', 2, 'de sucre dans le sang', true),
  ('olympiades-s1-bepc-19-02-3', 'olympiades-s1-bepc-19-02', 3, 'de sel dans l’urine', false),
  ('olympiades-s1-bepc-19-02-4', 'olympiades-s1-bepc-19-02', 4, 'd’eau dans les poumons', false),
  ('olympiades-s1-bepc-19-03-1', 'olympiades-s1-bepc-19-03', 1, 'la fécondation', false),
  ('olympiades-s1-bepc-19-03-2', 'olympiades-s1-bepc-19-03', 2, 'la germination', false),
  ('olympiades-s1-bepc-19-03-3', 'olympiades-s1-bepc-19-03', 3, 'la pollinisation', false),
  ('olympiades-s1-bepc-19-03-4', 'olympiades-s1-bepc-19-03', 4, 'la transpiration', true),
  ('olympiades-s1-bepc-19-04-1', 'olympiades-s1-bepc-19-04', 1, 'à la chaleur', false),
  ('olympiades-s1-bepc-19-04-2', 'olympiades-s1-bepc-19-04', 2, 'au fer', false),
  ('olympiades-s1-bepc-19-04-3', 'olympiades-s1-bepc-19-04', 3, 'aux anticorps', true),
  ('olympiades-s1-bepc-19-04-4', 'olympiades-s1-bepc-19-04', 4, 'au sucre seulement', false),
  ('olympiades-s1-bepc-19-05-1', 'olympiades-s1-bepc-19-05', 1, 'un carnivore', false),
  ('olympiades-s1-bepc-19-05-2', 'olympiades-s1-bepc-19-05', 2, 'un végétal', true),
  ('olympiades-s1-bepc-19-05-3', 'olympiades-s1-bepc-19-05', 3, 'un décomposeur', false),
  ('olympiades-s1-bepc-19-05-4', 'olympiades-s1-bepc-19-05', 4, 'un herbivore', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-20', null, 'Olympiades, semaine 20 : Histoire-Géographie', 'QA', 'sub_hist', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-20-01', 'olympiades-s1-bepc-20', 1, 60, 'Quel est le continent le plus peuplé ?'),
  ('olympiades-s1-bepc-20-02', 'olympiades-s1-bepc-20', 2, 60, 'En quelle année la Guinée devient-elle membre de l’ONU ?'),
  ('olympiades-s1-bepc-20-03', 'olympiades-s1-bepc-20', 3, 60, 'Alfa Yaya Diallo fut roi :'),
  ('olympiades-s1-bepc-20-04', 'olympiades-s1-bepc-20', 4, 60, 'Quelle ligne imaginaire partage la Terre en deux hémisphères, nord et sud ?'),
  ('olympiades-s1-bepc-20-05', 'olympiades-s1-bepc-20', 5, 60, 'En Guinée, la saison des pluies va surtout :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-20-01-1', 'olympiades-s1-bepc-20-01', 1, 'l’Europe', false),
  ('olympiades-s1-bepc-20-01-2', 'olympiades-s1-bepc-20-01', 2, 'l’Amérique', false),
  ('olympiades-s1-bepc-20-01-3', 'olympiades-s1-bepc-20-01', 3, 'l’Afrique', false),
  ('olympiades-s1-bepc-20-01-4', 'olympiades-s1-bepc-20-01', 4, 'l’Asie', true),
  ('olympiades-s1-bepc-20-02-1', 'olympiades-s1-bepc-20-02', 1, '1963', false),
  ('olympiades-s1-bepc-20-02-2', 'olympiades-s1-bepc-20-02', 2, '1958', true),
  ('olympiades-s1-bepc-20-02-3', 'olympiades-s1-bepc-20-02', 3, '1975', false),
  ('olympiades-s1-bepc-20-02-4', 'olympiades-s1-bepc-20-02', 4, '1960', false),
  ('olympiades-s1-bepc-20-03-1', 'olympiades-s1-bepc-20-03', 1, 'de Kindia', false),
  ('olympiades-s1-bepc-20-03-2', 'olympiades-s1-bepc-20-03', 2, 'de Boké', false),
  ('olympiades-s1-bepc-20-03-3', 'olympiades-s1-bepc-20-03', 3, 'de Kankan', false),
  ('olympiades-s1-bepc-20-03-4', 'olympiades-s1-bepc-20-03', 4, 'du Labé', true),
  ('olympiades-s1-bepc-20-04-1', 'olympiades-s1-bepc-20-04', 1, 'le cercle polaire', false),
  ('olympiades-s1-bepc-20-04-2', 'olympiades-s1-bepc-20-04', 2, 'le méridien de Greenwich', false),
  ('olympiades-s1-bepc-20-04-3', 'olympiades-s1-bepc-20-04', 3, 'l’équateur', true),
  ('olympiades-s1-bepc-20-04-4', 'olympiades-s1-bepc-20-04', 4, 'le tropique du Cancer', false),
  ('olympiades-s1-bepc-20-05-1', 'olympiades-s1-bepc-20-05', 1, 'de janvier à mars', false),
  ('olympiades-s1-bepc-20-05-2', 'olympiades-s1-bepc-20-05', 2, 'toute l’année au même rythme', false),
  ('olympiades-s1-bepc-20-05-3', 'olympiades-s1-bepc-20-05', 3, 'de décembre à février', false),
  ('olympiades-s1-bepc-20-05-4', 'olympiades-s1-bepc-20-05', 4, 'de mai-juin à octobre', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-01', null, 'Olympiades, semaine 1 : Mathématiques', 'QA', 'sub_math', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-01-01', 'olympiades-s1-bac-01', 1, 60, 'Quelle est la dérivée de f(x) = 5x² ?'),
  ('olympiades-s1-bac-01-02', 'olympiades-s1-bac-01', 2, 60, 'Que vaut ln(1) ?'),
  ('olympiades-s1-bac-01-03', 'olympiades-s1-bac-01', 3, 60, 'Résolvez 2x² − 8 = 0.'),
  ('olympiades-s1-bac-01-04', 'olympiades-s1-bac-01', 4, 60, 'Que vaut la limite de 1/x quand x tend vers +∞ ?'),
  ('olympiades-s1-bac-01-05', 'olympiades-s1-bac-01', 5, 60, 'Que vaut e⁰ ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-01-01-1', 'olympiades-s1-bac-01-01', 1, '5x', false),
  ('olympiades-s1-bac-01-01-2', 'olympiades-s1-bac-01-01', 2, '10x', true),
  ('olympiades-s1-bac-01-01-3', 'olympiades-s1-bac-01-01', 3, '10x²', false),
  ('olympiades-s1-bac-01-01-4', 'olympiades-s1-bac-01-01', 4, '2x', false),
  ('olympiades-s1-bac-01-02-1', 'olympiades-s1-bac-01-02', 1, 'il n’est pas défini', false),
  ('olympiades-s1-bac-01-02-2', 'olympiades-s1-bac-01-02', 2, '1', false),
  ('olympiades-s1-bac-01-02-3', 'olympiades-s1-bac-01-02', 3, 'e', false),
  ('olympiades-s1-bac-01-02-4', 'olympiades-s1-bac-01-02', 4, '0', true),
  ('olympiades-s1-bac-01-03-1', 'olympiades-s1-bac-01-03', 1, 'x = 4', false),
  ('olympiades-s1-bac-01-03-2', 'olympiades-s1-bac-01-03', 2, 'x = 2 ou x = −2', true),
  ('olympiades-s1-bac-01-03-3', 'olympiades-s1-bac-01-03', 3, 'x = 8', false),
  ('olympiades-s1-bac-01-03-4', 'olympiades-s1-bac-01-03', 4, 'il n’y a pas de solution', false),
  ('olympiades-s1-bac-01-04-1', 'olympiades-s1-bac-01-04', 1, '0', true),
  ('olympiades-s1-bac-01-04-2', 'olympiades-s1-bac-01-04', 2, '−∞', false),
  ('olympiades-s1-bac-01-04-3', 'olympiades-s1-bac-01-04', 3, '+∞', false),
  ('olympiades-s1-bac-01-04-4', 'olympiades-s1-bac-01-04', 4, '1', false),
  ('olympiades-s1-bac-01-05-1', 'olympiades-s1-bac-01-05', 1, 'e', false),
  ('olympiades-s1-bac-01-05-2', 'olympiades-s1-bac-01-05', 2, '−1', false),
  ('olympiades-s1-bac-01-05-3', 'olympiades-s1-bac-01-05', 3, '1', true),
  ('olympiades-s1-bac-01-05-4', 'olympiades-s1-bac-01-05', 4, '0', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-02', null, 'Olympiades, semaine 2 : Physique', 'QA', 'sub_phys', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-02-01', 'olympiades-s1-bac-02', 1, 60, 'Quelle est l’unité de la puissance ?'),
  ('olympiades-s1-bac-02-02', 'olympiades-s1-bac-02', 2, 60, 'L’énergie potentielle de pesanteur s’écrit :'),
  ('olympiades-s1-bac-02-03', 'olympiades-s1-bac-02', 3, 60, 'Quelle est la fréquence d’un signal de période 0,01 s ?'),
  ('olympiades-s1-bac-02-04', 'olympiades-s1-bac-02', 4, 60, 'Une lentille convergente est :'),
  ('olympiades-s1-bac-02-05', 'olympiades-s1-bac-02', 5, 60, 'L’accélération de la pesanteur sur Terre vaut environ :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-02-01-1', 'olympiades-s1-bac-02-01', 1, 'le joule', false),
  ('olympiades-s1-bac-02-01-2', 'olympiades-s1-bac-02-01', 2, 'le watt', true),
  ('olympiades-s1-bac-02-01-3', 'olympiades-s1-bac-02-01', 3, 'le newton', false),
  ('olympiades-s1-bac-02-01-4', 'olympiades-s1-bac-02-01', 4, 'le volt', false),
  ('olympiades-s1-bac-02-02-1', 'olympiades-s1-bac-02-02', 1, 'Ep = F·d', false),
  ('olympiades-s1-bac-02-02-2', 'olympiades-s1-bac-02-02', 2, 'Ep = m·g·h', true),
  ('olympiades-s1-bac-02-02-3', 'olympiades-s1-bac-02-02', 3, 'Ep = ½·m·v²', false),
  ('olympiades-s1-bac-02-02-4', 'olympiades-s1-bac-02-02', 4, 'Ep = m·a', false),
  ('olympiades-s1-bac-02-03-1', 'olympiades-s1-bac-02-03', 1, '1 000 Hz', false),
  ('olympiades-s1-bac-02-03-2', 'olympiades-s1-bac-02-03', 2, '10 Hz', false),
  ('olympiades-s1-bac-02-03-3', 'olympiades-s1-bac-02-03', 3, '100 Hz', true),
  ('olympiades-s1-bac-02-03-4', 'olympiades-s1-bac-02-03', 4, '0,01 Hz', false),
  ('olympiades-s1-bac-02-04-1', 'olympiades-s1-bac-02-04', 1, 'plus épaisse au centre', true),
  ('olympiades-s1-bac-02-04-2', 'olympiades-s1-bac-02-04', 2, 'opaque', false),
  ('olympiades-s1-bac-02-04-3', 'olympiades-s1-bac-02-04', 3, 'plus épaisse au bord', false),
  ('olympiades-s1-bac-02-04-4', 'olympiades-s1-bac-02-04', 4, 'plate', false),
  ('olympiades-s1-bac-02-05-1', 'olympiades-s1-bac-02-05', 1, '1 m/s²', false),
  ('olympiades-s1-bac-02-05-2', 'olympiades-s1-bac-02-05', 2, '9,8 m/s²', true),
  ('olympiades-s1-bac-02-05-3', 'olympiades-s1-bac-02-05', 3, '98 m/s²', false),
  ('olympiades-s1-bac-02-05-4', 'olympiades-s1-bac-02-05', 4, '0,98 m/s²', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-03', null, 'Olympiades, semaine 3 : Philosophie', 'QA', 'sub_philo', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-03-01', 'olympiades-s1-bac-03', 1, 60, 'Étymologiquement, « philosophie » signifie :'),
  ('olympiades-s1-bac-03-02', 'olympiades-s1-bac-03', 2, 60, '« L’homme est un loup pour l’homme » est une formule reprise par :'),
  ('olympiades-s1-bac-03-03', 'olympiades-s1-bac-03', 3, 60, 'Le doute méthodique est associé à :'),
  ('olympiades-s1-bac-03-04', 'olympiades-s1-bac-03', 4, 60, 'La morale étudie :'),
  ('olympiades-s1-bac-03-05', 'olympiades-s1-bac-03', 5, 60, '« Dieu est mort » est une formule de :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-03-01-1', 'olympiades-s1-bac-03-01', 1, 'étude des nombres', false),
  ('olympiades-s1-bac-03-01-2', 'olympiades-s1-bac-03-01', 2, 'science des dieux', false),
  ('olympiades-s1-bac-03-01-3', 'olympiades-s1-bac-03-01', 3, 'amour de la sagesse', true),
  ('olympiades-s1-bac-03-01-4', 'olympiades-s1-bac-03-01', 4, 'art de parler', false),
  ('olympiades-s1-bac-03-02-1', 'olympiades-s1-bac-03-02', 1, 'Kant', false),
  ('olympiades-s1-bac-03-02-2', 'olympiades-s1-bac-03-02', 2, 'Hobbes', true),
  ('olympiades-s1-bac-03-02-3', 'olympiades-s1-bac-03-02', 3, 'Locke', false),
  ('olympiades-s1-bac-03-02-4', 'olympiades-s1-bac-03-02', 4, 'Rousseau', false),
  ('olympiades-s1-bac-03-03-1', 'olympiades-s1-bac-03-03', 1, 'Hume', false),
  ('olympiades-s1-bac-03-03-2', 'olympiades-s1-bac-03-03', 2, 'Pascal', false),
  ('olympiades-s1-bac-03-03-3', 'olympiades-s1-bac-03-03', 3, 'Marx', false),
  ('olympiades-s1-bac-03-03-4', 'olympiades-s1-bac-03-03', 4, 'Descartes', true),
  ('olympiades-s1-bac-03-04-1', 'olympiades-s1-bac-03-04', 1, 'le bien et le mal', true),
  ('olympiades-s1-bac-03-04-2', 'olympiades-s1-bac-03-04', 2, 'les nombres', false),
  ('olympiades-s1-bac-03-04-3', 'olympiades-s1-bac-03-04', 3, 'les astres', false),
  ('olympiades-s1-bac-03-04-4', 'olympiades-s1-bac-03-04', 4, 'le beau seulement', false),
  ('olympiades-s1-bac-03-05-1', 'olympiades-s1-bac-03-05', 1, 'Spinoza', false),
  ('olympiades-s1-bac-03-05-2', 'olympiades-s1-bac-03-05', 2, 'Aristote', false),
  ('olympiades-s1-bac-03-05-3', 'olympiades-s1-bac-03-05', 3, 'Hegel', false),
  ('olympiades-s1-bac-03-05-4', 'olympiades-s1-bac-03-05', 4, 'Nietzsche', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-04', null, 'Olympiades, semaine 4 : Biologie', 'QA', 'sub_biol', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-04-01', 'olympiades-s1-bac-04', 1, 60, 'Quel est le support de l’information génétique ?'),
  ('olympiades-s1-bac-04-02', 'olympiades-s1-bac-04', 2, 60, 'Que produit la méiose ?'),
  ('olympiades-s1-bac-04-03', 'olympiades-s1-bac-04', 3, 60, 'Qui produit les anticorps ?'),
  ('olympiades-s1-bac-04-04', 'olympiades-s1-bac-04', 4, 60, 'La mitochondrie est le lieu de :'),
  ('olympiades-s1-bac-04-05', 'olympiades-s1-bac-04', 5, 60, 'Combien de chromosomes compte un gamète humain ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-04-01-1', 'olympiades-s1-bac-04-01', 1, 'l’ATP', false),
  ('olympiades-s1-bac-04-01-2', 'olympiades-s1-bac-04-01', 2, 'la kératine', false),
  ('olympiades-s1-bac-04-01-3', 'olympiades-s1-bac-04-01', 3, 'l’ADN', true),
  ('olympiades-s1-bac-04-01-4', 'olympiades-s1-bac-04-01', 4, 'le glucose', false),
  ('olympiades-s1-bac-04-02-1', 'olympiades-s1-bac-04-02', 1, 'des cellules de la peau', false),
  ('olympiades-s1-bac-04-02-2', 'olympiades-s1-bac-04-02', 2, 'des neurones', false),
  ('olympiades-s1-bac-04-02-3', 'olympiades-s1-bac-04-02', 3, 'des gamètes', true),
  ('olympiades-s1-bac-04-02-4', 'olympiades-s1-bac-04-02', 4, 'des globules rouges', false),
  ('olympiades-s1-bac-04-03-1', 'olympiades-s1-bac-04-03', 1, 'les globules rouges', false),
  ('olympiades-s1-bac-04-03-2', 'olympiades-s1-bac-04-03', 2, 'les lymphocytes B', true),
  ('olympiades-s1-bac-04-03-3', 'olympiades-s1-bac-04-03', 3, 'les plaquettes', false),
  ('olympiades-s1-bac-04-03-4', 'olympiades-s1-bac-04-03', 4, 'les neurones', false),
  ('olympiades-s1-bac-04-04-1', 'olympiades-s1-bac-04-04', 1, 'la digestion', false),
  ('olympiades-s1-bac-04-04-2', 'olympiades-s1-bac-04-04', 2, 'la respiration cellulaire', true),
  ('olympiades-s1-bac-04-04-3', 'olympiades-s1-bac-04-04', 3, 'la division cellulaire', false),
  ('olympiades-s1-bac-04-04-4', 'olympiades-s1-bac-04-04', 4, 'la photosynthèse', false),
  ('olympiades-s1-bac-04-05-1', 'olympiades-s1-bac-04-05', 1, '92', false),
  ('olympiades-s1-bac-04-05-2', 'olympiades-s1-bac-04-05', 2, '22', false),
  ('olympiades-s1-bac-04-05-3', 'olympiades-s1-bac-04-05', 3, '46', false),
  ('olympiades-s1-bac-04-05-4', 'olympiades-s1-bac-04-05', 4, '23', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-05', null, 'Olympiades, semaine 5 : Histoire-Géographie', 'QA', 'sub_hist', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-05-01', 'olympiades-s1-bac-05', 1, 60, 'La conférence de Bandung (1955) a réuni surtout des pays :'),
  ('olympiades-s1-bac-05-02', 'olympiades-s1-bac-05', 2, 60, 'La guerre froide oppose principalement :'),
  ('olympiades-s1-bac-05-03', 'olympiades-s1-bac-05', 3, 60, 'En quelle année le mur de Berlin tombe-t-il ?'),
  ('olympiades-s1-bac-05-04', 'olympiades-s1-bac-05', 4, 60, 'En quelle année la CEDEAO est-elle créée ?'),
  ('olympiades-s1-bac-05-05', 'olympiades-s1-bac-05', 5, 60, 'En quelle année Lansana Conté arrive-t-il au pouvoir ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-05-01-1', 'olympiades-s1-bac-05-01', 1, 'd’Europe', false),
  ('olympiades-s1-bac-05-01-2', 'olympiades-s1-bac-05-01', 2, 'd’Asie et d’Afrique', true),
  ('olympiades-s1-bac-05-01-3', 'olympiades-s1-bac-05-01', 3, 'd’Amérique', false),
  ('olympiades-s1-bac-05-01-4', 'olympiades-s1-bac-05-01', 4, 'd’Océanie', false),
  ('olympiades-s1-bac-05-02-1', 'olympiades-s1-bac-05-02', 1, 'le Royaume-Uni et l’Inde', false),
  ('olympiades-s1-bac-05-02-2', 'olympiades-s1-bac-05-02', 2, 'les États-Unis et l’URSS', true),
  ('olympiades-s1-bac-05-02-3', 'olympiades-s1-bac-05-02', 3, 'la France et l’Allemagne', false),
  ('olympiades-s1-bac-05-02-4', 'olympiades-s1-bac-05-02', 4, 'la Chine et le Japon', false),
  ('olympiades-s1-bac-05-03-1', 'olympiades-s1-bac-05-03', 1, '1991', false),
  ('olympiades-s1-bac-05-03-2', 'olympiades-s1-bac-05-03', 2, '1961', false),
  ('olympiades-s1-bac-05-03-3', 'olympiades-s1-bac-05-03', 3, '1975', false),
  ('olympiades-s1-bac-05-03-4', 'olympiades-s1-bac-05-03', 4, '1989', true),
  ('olympiades-s1-bac-05-04-1', 'olympiades-s1-bac-05-04', 1, '1990', false),
  ('olympiades-s1-bac-05-04-2', 'olympiades-s1-bac-05-04', 2, '2002', false),
  ('olympiades-s1-bac-05-04-3', 'olympiades-s1-bac-05-04', 3, '1963', false),
  ('olympiades-s1-bac-05-04-4', 'olympiades-s1-bac-05-04', 4, '1975', true),
  ('olympiades-s1-bac-05-05-1', 'olympiades-s1-bac-05-05', 1, '1958', false),
  ('olympiades-s1-bac-05-05-2', 'olympiades-s1-bac-05-05', 2, '1993', false),
  ('olympiades-s1-bac-05-05-3', 'olympiades-s1-bac-05-05', 3, '2008', false),
  ('olympiades-s1-bac-05-05-4', 'olympiades-s1-bac-05-05', 4, '1984', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-06', null, 'Olympiades, semaine 6 : Mathématiques', 'QA', 'sub_math', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-06-01', 'olympiades-s1-bac-06', 1, 60, 'Quelle est la dérivée de ln(x) ?'),
  ('olympiades-s1-bac-06-02', 'olympiades-s1-bac-06', 2, 60, 'Combien vaut 1 + 2 + 3 + … + 10 ?'),
  ('olympiades-s1-bac-06-03', 'olympiades-s1-bac-06', 3, 60, 'Quel est le discriminant de x² − 4x + 4 ?'),
  ('olympiades-s1-bac-06-04', 'olympiades-s1-bac-06', 4, 60, 'Quel est le conjugué de z = 2 − 3i ?'),
  ('olympiades-s1-bac-06-05', 'olympiades-s1-bac-06', 5, 60, 'De combien de façons peut-on ranger 3 objets distincts ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-06-01-1', 'olympiades-s1-bac-06-01', 1, 'x', false),
  ('olympiades-s1-bac-06-01-2', 'olympiades-s1-bac-06-01', 2, '1/x', true),
  ('olympiades-s1-bac-06-01-3', 'olympiades-s1-bac-06-01', 3, 'ln(x)/x', false),
  ('olympiades-s1-bac-06-01-4', 'olympiades-s1-bac-06-01', 4, 'eˣ', false),
  ('olympiades-s1-bac-06-02-1', 'olympiades-s1-bac-06-02', 1, '50', false),
  ('olympiades-s1-bac-06-02-2', 'olympiades-s1-bac-06-02', 2, '55', true),
  ('olympiades-s1-bac-06-02-3', 'olympiades-s1-bac-06-02', 3, '100', false),
  ('olympiades-s1-bac-06-02-4', 'olympiades-s1-bac-06-02', 4, '45', false),
  ('olympiades-s1-bac-06-03-1', 'olympiades-s1-bac-06-03', 1, '0', true),
  ('olympiades-s1-bac-06-03-2', 'olympiades-s1-bac-06-03', 2, '4', false),
  ('olympiades-s1-bac-06-03-3', 'olympiades-s1-bac-06-03', 3, '8', false),
  ('olympiades-s1-bac-06-03-4', 'olympiades-s1-bac-06-03', 4, '−4', false),
  ('olympiades-s1-bac-06-04-1', 'olympiades-s1-bac-06-04', 1, '−2 − 3i', false),
  ('olympiades-s1-bac-06-04-2', 'olympiades-s1-bac-06-04', 2, '3 − 2i', false),
  ('olympiades-s1-bac-06-04-3', 'olympiades-s1-bac-06-04', 3, '−2 + 3i', false),
  ('olympiades-s1-bac-06-04-4', 'olympiades-s1-bac-06-04', 4, '2 + 3i', true),
  ('olympiades-s1-bac-06-05-1', 'olympiades-s1-bac-06-05', 1, '6', true),
  ('olympiades-s1-bac-06-05-2', 'olympiades-s1-bac-06-05', 2, '3', false),
  ('olympiades-s1-bac-06-05-3', 'olympiades-s1-bac-06-05', 3, '9', false),
  ('olympiades-s1-bac-06-05-4', 'olympiades-s1-bac-06-05', 4, '27', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-07', null, 'Olympiades, semaine 7 : Physique', 'QA', 'sub_phys', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-07-01', 'olympiades-s1-bac-07', 1, 60, 'La quantité de mouvement s’écrit :'),
  ('olympiades-s1-bac-07-02', 'olympiades-s1-bac-07', 2, 60, 'Deux dipôles en série : la tension totale à leurs bornes est :'),
  ('olympiades-s1-bac-07-03', 'olympiades-s1-bac-07', 3, 60, 'Travail d’une force de 10 N sur 3 m, dans sa direction :'),
  ('olympiades-s1-bac-07-04', 'olympiades-s1-bac-07', 4, 60, 'La radioactivité α émet :'),
  ('olympiades-s1-bac-07-05', 'olympiades-s1-bac-07', 5, 60, 'Quelle est l’unité de la résistance électrique ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-07-01-1', 'olympiades-s1-bac-07-01', 1, 'p = ½·m·v²', false),
  ('olympiades-s1-bac-07-01-2', 'olympiades-s1-bac-07-01', 2, 'p = m / v', false),
  ('olympiades-s1-bac-07-01-3', 'olympiades-s1-bac-07-01', 3, 'p = m·v', true),
  ('olympiades-s1-bac-07-01-4', 'olympiades-s1-bac-07-01', 4, 'p = m·a', false),
  ('olympiades-s1-bac-07-02-1', 'olympiades-s1-bac-07-02', 1, 'nulle', false),
  ('olympiades-s1-bac-07-02-2', 'olympiades-s1-bac-07-02', 2, 'le produit des deux', false),
  ('olympiades-s1-bac-07-02-3', 'olympiades-s1-bac-07-02', 3, 'égale à la plus grande', false),
  ('olympiades-s1-bac-07-02-4', 'olympiades-s1-bac-07-02', 4, 'la somme des deux', true),
  ('olympiades-s1-bac-07-03-1', 'olympiades-s1-bac-07-03', 1, '3,3 J', false),
  ('olympiades-s1-bac-07-03-2', 'olympiades-s1-bac-07-03', 2, '300 J', false),
  ('olympiades-s1-bac-07-03-3', 'olympiades-s1-bac-07-03', 3, '13 J', false),
  ('olympiades-s1-bac-07-03-4', 'olympiades-s1-bac-07-03', 4, '30 J', true),
  ('olympiades-s1-bac-07-04-1', 'olympiades-s1-bac-07-04', 1, 'des électrons', false),
  ('olympiades-s1-bac-07-04-2', 'olympiades-s1-bac-07-04', 2, 'des photons seulement', false),
  ('olympiades-s1-bac-07-04-3', 'olympiades-s1-bac-07-04', 3, 'des neutrons seulement', false),
  ('olympiades-s1-bac-07-04-4', 'olympiades-s1-bac-07-04', 4, 'des noyaux d’hélium', true),
  ('olympiades-s1-bac-07-05-1', 'olympiades-s1-bac-07-05', 1, 'le volt', false),
  ('olympiades-s1-bac-07-05-2', 'olympiades-s1-bac-07-05', 2, 'l’ohm', true),
  ('olympiades-s1-bac-07-05-3', 'olympiades-s1-bac-07-05', 3, 'l’ampère', false),
  ('olympiades-s1-bac-07-05-4', 'olympiades-s1-bac-07-05', 4, 'le farad', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-08', null, 'Olympiades, semaine 8 : Philosophie', 'QA', 'sub_philo', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-08-01', 'olympiades-s1-bac-08', 1, 60, 'Pour Rousseau, l’homme naît :'),
  ('olympiades-s1-bac-08-02', 'olympiades-s1-bac-08', 2, 60, 'L’inconscient est un concept central chez :'),
  ('olympiades-s1-bac-08-03', 'olympiades-s1-bac-08', 3, 60, 'La logique étudie :'),
  ('olympiades-s1-bac-08-04', 'olympiades-s1-bac-08', 4, 60, '« La religion est l’opium du peuple » est une formule de :'),
  ('olympiades-s1-bac-08-05', 'olympiades-s1-bac-08', 5, 60, 'Pour l’empirisme, la connaissance vient :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-08-01-1', 'olympiades-s1-bac-08-01', 1, 'naturellement méchant', false),
  ('olympiades-s1-bac-08-01-2', 'olympiades-s1-bac-08-01', 2, 'naturellement bon', true),
  ('olympiades-s1-bac-08-01-3', 'olympiades-s1-bac-08-01', 3, 'déjà savant', false),
  ('olympiades-s1-bac-08-01-4', 'olympiades-s1-bac-08-01', 4, 'esclave par nature', false),
  ('olympiades-s1-bac-08-02-1', 'olympiades-s1-bac-08-02', 1, 'Freud', true),
  ('olympiades-s1-bac-08-02-2', 'olympiades-s1-bac-08-02', 2, 'Descartes', false),
  ('olympiades-s1-bac-08-02-3', 'olympiades-s1-bac-08-02', 3, 'Platon', false),
  ('olympiades-s1-bac-08-02-4', 'olympiades-s1-bac-08-02', 4, 'Sartre', false),
  ('olympiades-s1-bac-08-03-1', 'olympiades-s1-bac-08-03', 1, 'les règles du raisonnement juste', true),
  ('olympiades-s1-bac-08-03-2', 'olympiades-s1-bac-08-03', 2, 'les émotions', false),
  ('olympiades-s1-bac-08-03-3', 'olympiades-s1-bac-08-03', 3, 'l’histoire', false),
  ('olympiades-s1-bac-08-03-4', 'olympiades-s1-bac-08-03', 4, 'les sons', false),
  ('olympiades-s1-bac-08-04-1', 'olympiades-s1-bac-08-04', 1, 'Kant', false),
  ('olympiades-s1-bac-08-04-2', 'olympiades-s1-bac-08-04', 2, 'Marx', true),
  ('olympiades-s1-bac-08-04-3', 'olympiades-s1-bac-08-04', 3, 'Durkheim', false),
  ('olympiades-s1-bac-08-04-4', 'olympiades-s1-bac-08-04', 4, 'Pascal', false),
  ('olympiades-s1-bac-08-05-1', 'olympiades-s1-bac-08-05', 1, 'de la révélation', false),
  ('olympiades-s1-bac-08-05-2', 'olympiades-s1-bac-08-05', 2, 'de l’instinct', false),
  ('olympiades-s1-bac-08-05-3', 'olympiades-s1-bac-08-05', 3, 'de la raison seule', false),
  ('olympiades-s1-bac-08-05-4', 'olympiades-s1-bac-08-05', 4, 'de l’expérience', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-09', null, 'Olympiades, semaine 9 : Biologie', 'QA', 'sub_biol', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-09-01', 'olympiades-s1-bac-09', 1, 60, 'Que transmet le neurone ?'),
  ('olympiades-s1-bac-09-02', 'olympiades-s1-bac-09', 2, 60, 'Quelle hormone fait baisser la glycémie ?'),
  ('olympiades-s1-bac-09-03', 'olympiades-s1-bac-09', 3, 60, 'L’ARN messager est fabriqué lors de :'),
  ('olympiades-s1-bac-09-04', 'olympiades-s1-bac-09', 4, 60, 'Un allèle dominant s’exprime :'),
  ('olympiades-s1-bac-09-05', 'olympiades-s1-bac-09', 5, 60, 'La fécondation rétablit :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-09-01-1', 'olympiades-s1-bac-09-01', 1, 'le message nerveux', true),
  ('olympiades-s1-bac-09-01-2', 'olympiades-s1-bac-09-01', 2, 'le sang', false),
  ('olympiades-s1-bac-09-01-3', 'olympiades-s1-bac-09-01', 3, 'le dioxygène', false),
  ('olympiades-s1-bac-09-01-4', 'olympiades-s1-bac-09-01', 4, 'les sucres', false),
  ('olympiades-s1-bac-09-02-1', 'olympiades-s1-bac-09-02', 1, 'l’hémoglobine', false),
  ('olympiades-s1-bac-09-02-2', 'olympiades-s1-bac-09-02', 2, 'l’insuline', true),
  ('olympiades-s1-bac-09-02-3', 'olympiades-s1-bac-09-02', 3, 'la mélanine', false),
  ('olympiades-s1-bac-09-02-4', 'olympiades-s1-bac-09-02', 4, 'la kératine', false),
  ('olympiades-s1-bac-09-03-1', 'olympiades-s1-bac-09-03', 1, 'la réplication', false),
  ('olympiades-s1-bac-09-03-2', 'olympiades-s1-bac-09-03', 2, 'la mitose', false),
  ('olympiades-s1-bac-09-03-3', 'olympiades-s1-bac-09-03', 3, 'la traduction', false),
  ('olympiades-s1-bac-09-03-4', 'olympiades-s1-bac-09-03', 4, 'la transcription', true),
  ('olympiades-s1-bac-09-04-1', 'olympiades-s1-bac-09-04', 1, 'même à l’état hétérozygote', true),
  ('olympiades-s1-bac-09-04-2', 'olympiades-s1-bac-09-04', 2, 'jamais', false),
  ('olympiades-s1-bac-09-04-3', 'olympiades-s1-bac-09-04', 3, 'seulement chez les mâles', false),
  ('olympiades-s1-bac-09-04-4', 'olympiades-s1-bac-09-04', 4, 'seulement à l’état homozygote', false),
  ('olympiades-s1-bac-09-05-1', 'olympiades-s1-bac-09-05', 1, 'la méiose', false),
  ('olympiades-s1-bac-09-05-2', 'olympiades-s1-bac-09-05', 2, 'l’haploïdie', false),
  ('olympiades-s1-bac-09-05-3', 'olympiades-s1-bac-09-05', 3, 'une mutation', false),
  ('olympiades-s1-bac-09-05-4', 'olympiades-s1-bac-09-05', 4, 'la diploïdie', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-10', null, 'Olympiades, semaine 10 : Histoire-Géographie', 'QA', 'sub_hist', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-10-01', 'olympiades-s1-bac-10', 1, 60, 'Quelle année est restée « l’année de l’Afrique », celle de nombreuses indépendances ?'),
  ('olympiades-s1-bac-10-02', 'olympiades-s1-bac-10', 2, 60, 'Le canal de Suez relie :'),
  ('olympiades-s1-bac-10-03', 'olympiades-s1-bac-10', 3, 60, 'Où siège l’Union africaine ?'),
  ('olympiades-s1-bac-10-04', 'olympiades-s1-bac-10', 4, 60, 'En quelle année Nelson Mandela devient-il président de l’Afrique du Sud ?'),
  ('olympiades-s1-bac-10-05', 'olympiades-s1-bac-10', 5, 60, 'Que mesure le PIB ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-10-01-1', 'olympiades-s1-bac-10-01', 1, '1990', false),
  ('olympiades-s1-bac-10-01-2', 'olympiades-s1-bac-10-01', 2, '1945', false),
  ('olympiades-s1-bac-10-01-3', 'olympiades-s1-bac-10-01', 3, '1960', true),
  ('olympiades-s1-bac-10-01-4', 'olympiades-s1-bac-10-01', 4, '1975', false),
  ('olympiades-s1-bac-10-02-1', 'olympiades-s1-bac-10-02', 1, 'la mer Méditerranée et la mer Rouge', true),
  ('olympiades-s1-bac-10-02-2', 'olympiades-s1-bac-10-02', 2, 'l’océan Indien et l’Atlantique', false),
  ('olympiades-s1-bac-10-02-3', 'olympiades-s1-bac-10-02', 3, 'l’Atlantique et le Pacifique', false),
  ('olympiades-s1-bac-10-02-4', 'olympiades-s1-bac-10-02', 4, 'la mer Noire et la mer Caspienne', false),
  ('olympiades-s1-bac-10-03-1', 'olympiades-s1-bac-10-03', 1, 'à Dakar', false),
  ('olympiades-s1-bac-10-03-2', 'olympiades-s1-bac-10-03', 2, 'à Nairobi', false),
  ('olympiades-s1-bac-10-03-3', 'olympiades-s1-bac-10-03', 3, 'à Addis-Abeba', true),
  ('olympiades-s1-bac-10-03-4', 'olympiades-s1-bac-10-03', 4, 'à Abuja', false),
  ('olympiades-s1-bac-10-04-1', 'olympiades-s1-bac-10-04', 1, '1994', true),
  ('olympiades-s1-bac-10-04-2', 'olympiades-s1-bac-10-04', 2, '1999', false),
  ('olympiades-s1-bac-10-04-3', 'olympiades-s1-bac-10-04', 3, '1985', false),
  ('olympiades-s1-bac-10-04-4', 'olympiades-s1-bac-10-04', 4, '1990', false),
  ('olympiades-s1-bac-10-05-1', 'olympiades-s1-bac-10-05', 1, 'la superficie d’un pays', false),
  ('olympiades-s1-bac-10-05-2', 'olympiades-s1-bac-10-05', 2, 'le nombre d’écoles', false),
  ('olympiades-s1-bac-10-05-3', 'olympiades-s1-bac-10-05', 3, 'la population d’un pays', false),
  ('olympiades-s1-bac-10-05-4', 'olympiades-s1-bac-10-05', 4, 'la richesse produite dans un pays en un an', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-11', null, 'Olympiades, semaine 11 : Mathématiques', 'QA', 'sub_math', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-11-01', 'olympiades-s1-bac-11', 1, 60, 'Quelle est la dérivée de eˣ ?'),
  ('olympiades-s1-bac-11-02', 'olympiades-s1-bac-11', 2, 60, 'ln(a × b) est égal à :'),
  ('olympiades-s1-bac-11-03', 'olympiades-s1-bac-11', 3, 60, 'Une fonction dont la dérivée est positive sur un intervalle y est :'),
  ('olympiades-s1-bac-11-04', 'olympiades-s1-bac-11', 4, 60, 'Que vaut l’intégrale de 3 entre 0 et 2 ?'),
  ('olympiades-s1-bac-11-05', 'olympiades-s1-bac-11', 5, 60, 'Si P(A) = 0,3, que vaut la probabilité de l’événement contraire ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-11-01-1', 'olympiades-s1-bac-11-01', 1, 'x·eˣ', false),
  ('olympiades-s1-bac-11-01-2', 'olympiades-s1-bac-11-01', 2, 'eˣ', true),
  ('olympiades-s1-bac-11-01-3', 'olympiades-s1-bac-11-01', 3, 'ln(x)', false),
  ('olympiades-s1-bac-11-01-4', 'olympiades-s1-bac-11-01', 4, '1/x', false),
  ('olympiades-s1-bac-11-02-1', 'olympiades-s1-bac-11-02', 1, 'ln(a) × ln(b)', false),
  ('olympiades-s1-bac-11-02-2', 'olympiades-s1-bac-11-02', 2, 'ln(a) − ln(b)', false),
  ('olympiades-s1-bac-11-02-3', 'olympiades-s1-bac-11-02', 3, 'ln(a + b)', false),
  ('olympiades-s1-bac-11-02-4', 'olympiades-s1-bac-11-02', 4, 'ln(a) + ln(b)', true),
  ('olympiades-s1-bac-11-03-1', 'olympiades-s1-bac-11-03', 1, 'croissante', true),
  ('olympiades-s1-bac-11-03-2', 'olympiades-s1-bac-11-03', 2, 'constante', false),
  ('olympiades-s1-bac-11-03-3', 'olympiades-s1-bac-11-03', 3, 'nulle', false),
  ('olympiades-s1-bac-11-03-4', 'olympiades-s1-bac-11-03', 4, 'décroissante', false),
  ('olympiades-s1-bac-11-04-1', 'olympiades-s1-bac-11-04', 1, '9', false),
  ('olympiades-s1-bac-11-04-2', 'olympiades-s1-bac-11-04', 2, '3', false),
  ('olympiades-s1-bac-11-04-3', 'olympiades-s1-bac-11-04', 3, '2', false),
  ('olympiades-s1-bac-11-04-4', 'olympiades-s1-bac-11-04', 4, '6', true),
  ('olympiades-s1-bac-11-05-1', 'olympiades-s1-bac-11-05', 1, '0,3', false),
  ('olympiades-s1-bac-11-05-2', 'olympiades-s1-bac-11-05', 2, '0,7', true),
  ('olympiades-s1-bac-11-05-3', 'olympiades-s1-bac-11-05', 3, '1,3', false),
  ('olympiades-s1-bac-11-05-4', 'olympiades-s1-bac-11-05', 4, '0', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-12', null, 'Olympiades, semaine 12 : Physique', 'QA', 'sub_phys', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-12-01', 'olympiades-s1-bac-12', 1, 60, 'Un mouvement rectiligne uniforme a une accélération :'),
  ('olympiades-s1-bac-12-02', 'olympiades-s1-bac-12', 2, 60, 'Quelle relation lie longueur d’onde λ, célérité c et fréquence f ?'),
  ('olympiades-s1-bac-12-03', 'olympiades-s1-bac-12', 3, 60, 'En quelle unité s’exprime l’inductance d’une bobine ?'),
  ('olympiades-s1-bac-12-04', 'olympiades-s1-bac-12', 4, 60, 'Un objet de 4 kg soumis à une force résultante de 8 N a une accélération de :'),
  ('olympiades-s1-bac-12-05', 'olympiades-s1-bac-12', 5, 60, 'La demi-vie radioactive est le temps au bout duquel :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-12-01-1', 'olympiades-s1-bac-12-01', 1, 'constante non nulle', false),
  ('olympiades-s1-bac-12-01-2', 'olympiades-s1-bac-12-01', 2, 'croissante', false),
  ('olympiades-s1-bac-12-01-3', 'olympiades-s1-bac-12-01', 3, 'égale à g', false),
  ('olympiades-s1-bac-12-01-4', 'olympiades-s1-bac-12-01', 4, 'nulle', true),
  ('olympiades-s1-bac-12-02-1', 'olympiades-s1-bac-12-02', 1, 'λ = f / c', false),
  ('olympiades-s1-bac-12-02-2', 'olympiades-s1-bac-12-02', 2, 'λ = c + f', false),
  ('olympiades-s1-bac-12-02-3', 'olympiades-s1-bac-12-02', 3, 'λ = c × f', false),
  ('olympiades-s1-bac-12-02-4', 'olympiades-s1-bac-12-02', 4, 'λ = c / f', true),
  ('olympiades-s1-bac-12-03-1', 'olympiades-s1-bac-12-03', 1, 'le tesla', false),
  ('olympiades-s1-bac-12-03-2', 'olympiades-s1-bac-12-03', 2, 'le henry', true),
  ('olympiades-s1-bac-12-03-3', 'olympiades-s1-bac-12-03', 3, 'le weber', false),
  ('olympiades-s1-bac-12-03-4', 'olympiades-s1-bac-12-03', 4, 'le farad', false),
  ('olympiades-s1-bac-12-04-1', 'olympiades-s1-bac-12-04', 1, '32 m/s²', false),
  ('olympiades-s1-bac-12-04-2', 'olympiades-s1-bac-12-04', 2, '2 m/s²', true),
  ('olympiades-s1-bac-12-04-3', 'olympiades-s1-bac-12-04', 3, '0,5 m/s²', false),
  ('olympiades-s1-bac-12-04-4', 'olympiades-s1-bac-12-04', 4, '12 m/s²', false),
  ('olympiades-s1-bac-12-05-1', 'olympiades-s1-bac-12-05', 1, 'la moitié des noyaux s’est désintégrée', true),
  ('olympiades-s1-bac-12-05-2', 'olympiades-s1-bac-12-05', 2, 'aucun noyau ne s’est désintégré', false),
  ('olympiades-s1-bac-12-05-3', 'olympiades-s1-bac-12-05', 3, 'le quart des noyaux s’est désintégré', false),
  ('olympiades-s1-bac-12-05-4', 'olympiades-s1-bac-12-05', 4, 'tous les noyaux se sont désintégrés', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-13', null, 'Olympiades, semaine 13 : Philosophie', 'QA', 'sub_philo', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-13-01', 'olympiades-s1-bac-13', 1, 60, '« Le cœur a ses raisons que la raison ne connaît point » est de :'),
  ('olympiades-s1-bac-13-02', 'olympiades-s1-bac-13', 2, 60, 'La conscience morale permet de :'),
  ('olympiades-s1-bac-13-03', 'olympiades-s1-bac-13', 3, 60, 'Qui a écrit « L’Esprit des lois » ?'),
  ('olympiades-s1-bac-13-04', 'olympiades-s1-bac-13', 4, 60, 'Pour le rationalisme, la connaissance est surtout l’œuvre :'),
  ('olympiades-s1-bac-13-05', 'olympiades-s1-bac-13', 5, 60, 'Platon était le disciple de :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-13-01-1', 'olympiades-s1-bac-13-01', 1, 'Voltaire', false),
  ('olympiades-s1-bac-13-01-2', 'olympiades-s1-bac-13-01', 2, 'Montaigne', false),
  ('olympiades-s1-bac-13-01-3', 'olympiades-s1-bac-13-01', 3, 'Descartes', false),
  ('olympiades-s1-bac-13-01-4', 'olympiades-s1-bac-13-01', 4, 'Pascal', true),
  ('olympiades-s1-bac-13-02-1', 'olympiades-s1-bac-13-02', 1, 'mesurer le temps', false),
  ('olympiades-s1-bac-13-02-2', 'olympiades-s1-bac-13-02', 2, 'calculer vite', false),
  ('olympiades-s1-bac-13-02-3', 'olympiades-s1-bac-13-02', 3, 'mémoriser sans effort', false),
  ('olympiades-s1-bac-13-02-4', 'olympiades-s1-bac-13-02', 4, 'juger le bien et le mal de nos actes', true),
  ('olympiades-s1-bac-13-03-1', 'olympiades-s1-bac-13-03', 1, 'Rousseau', false),
  ('olympiades-s1-bac-13-03-2', 'olympiades-s1-bac-13-03', 2, 'Diderot', false),
  ('olympiades-s1-bac-13-03-3', 'olympiades-s1-bac-13-03', 3, 'Montesquieu', true),
  ('olympiades-s1-bac-13-03-4', 'olympiades-s1-bac-13-03', 4, 'Voltaire', false),
  ('olympiades-s1-bac-13-04-1', 'olympiades-s1-bac-13-04', 1, 'de l’habitude', false),
  ('olympiades-s1-bac-13-04-2', 'olympiades-s1-bac-13-04', 2, 'des sens', false),
  ('olympiades-s1-bac-13-04-3', 'olympiades-s1-bac-13-04', 3, 'de la raison', true),
  ('olympiades-s1-bac-13-04-4', 'olympiades-s1-bac-13-04', 4, 'de la foi', false),
  ('olympiades-s1-bac-13-05-1', 'olympiades-s1-bac-13-05', 1, 'Aristote', false),
  ('olympiades-s1-bac-13-05-2', 'olympiades-s1-bac-13-05', 2, 'Socrate', true),
  ('olympiades-s1-bac-13-05-3', 'olympiades-s1-bac-13-05', 3, 'Épicure', false),
  ('olympiades-s1-bac-13-05-4', 'olympiades-s1-bac-13-05', 4, 'Pythagore', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-14', null, 'Olympiades, semaine 14 : Biologie', 'QA', 'sub_biol', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-14-01', 'olympiades-s1-bac-14', 1, 60, 'Qu’est-ce qu’une synapse ?'),
  ('olympiades-s1-bac-14-02', 'olympiades-s1-bac-14', 2, 60, 'Les ribosomes assurent :'),
  ('olympiades-s1-bac-14-03', 'olympiades-s1-bac-14', 3, 60, 'Le VIH infecte surtout :'),
  ('olympiades-s1-bac-14-04', 'olympiades-s1-bac-14', 4, 60, 'Que donne une mitose ?'),
  ('olympiades-s1-bac-14-05', 'olympiades-s1-bac-14', 5, 60, 'Une mutation est :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-14-01-1', 'olympiades-s1-bac-14-01', 1, 'un muscle', false),
  ('olympiades-s1-bac-14-01-2', 'olympiades-s1-bac-14-01', 2, 'une glande', false),
  ('olympiades-s1-bac-14-01-3', 'olympiades-s1-bac-14-01', 3, 'un os', false),
  ('olympiades-s1-bac-14-01-4', 'olympiades-s1-bac-14-01', 4, 'la zone de communication entre deux neurones', true),
  ('olympiades-s1-bac-14-02-1', 'olympiades-s1-bac-14-02', 1, 'la photosynthèse', false),
  ('olympiades-s1-bac-14-02-2', 'olympiades-s1-bac-14-02', 2, 'la respiration', false),
  ('olympiades-s1-bac-14-02-3', 'olympiades-s1-bac-14-02', 3, 'le stockage de l’eau', false),
  ('olympiades-s1-bac-14-02-4', 'olympiades-s1-bac-14-02', 4, 'la synthèse des protéines', true),
  ('olympiades-s1-bac-14-03-1', 'olympiades-s1-bac-14-03', 1, 'les lymphocytes T4', true),
  ('olympiades-s1-bac-14-03-2', 'olympiades-s1-bac-14-03', 2, 'les globules rouges', false),
  ('olympiades-s1-bac-14-03-3', 'olympiades-s1-bac-14-03', 3, 'les neurones', false),
  ('olympiades-s1-bac-14-03-4', 'olympiades-s1-bac-14-03', 4, 'les cellules osseuses', false),
  ('olympiades-s1-bac-14-04-1', 'olympiades-s1-bac-14-04', 1, 'des gamètes', false),
  ('olympiades-s1-bac-14-04-2', 'olympiades-s1-bac-14-04', 2, 'quatre cellules différentes', false),
  ('olympiades-s1-bac-14-04-3', 'olympiades-s1-bac-14-04', 3, 'deux cellules identiques', true),
  ('olympiades-s1-bac-14-04-4', 'olympiades-s1-bac-14-04', 4, 'une seule cellule', false),
  ('olympiades-s1-bac-14-05-1', 'olympiades-s1-bac-14-05', 1, 'une modification de l’ADN', true),
  ('olympiades-s1-bac-14-05-2', 'olympiades-s1-bac-14-05', 2, 'une hormone', false),
  ('olympiades-s1-bac-14-05-3', 'olympiades-s1-bac-14-05', 3, 'une maladie contagieuse', false),
  ('olympiades-s1-bac-14-05-4', 'olympiades-s1-bac-14-05', 4, 'un vaccin', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-15', null, 'Olympiades, semaine 15 : Histoire-Géographie', 'QA', 'sub_hist', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-15-01', 'olympiades-s1-bac-15', 1, 60, 'La Première Guerre mondiale a duré de :'),
  ('olympiades-s1-bac-15-02', 'olympiades-s1-bac-15', 2, 60, 'Où le fleuve Sénégal prend-il sa source ?'),
  ('olympiades-s1-bac-15-03', 'olympiades-s1-bac-15', 3, 60, 'L’indice de développement humain (IDH) combine la santé, l’éducation et :'),
  ('olympiades-s1-bac-15-04', 'olympiades-s1-bac-15', 4, 60, 'Kwame Nkrumah a conduit à l’indépendance :'),
  ('olympiades-s1-bac-15-05', 'olympiades-s1-bac-15', 5, 60, 'Les accords d’Évian (1962) ont mis fin à la guerre :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-15-01-1', 'olympiades-s1-bac-15-01', 1, '1870 à 1871', false),
  ('olympiades-s1-bac-15-01-2', 'olympiades-s1-bac-15-01', 2, '1950 à 1953', false),
  ('olympiades-s1-bac-15-01-3', 'olympiades-s1-bac-15-01', 3, '1939 à 1945', false),
  ('olympiades-s1-bac-15-01-4', 'olympiades-s1-bac-15-01', 4, '1914 à 1918', true),
  ('olympiades-s1-bac-15-02-1', 'olympiades-s1-bac-15-02', 1, 'en Mauritanie', false),
  ('olympiades-s1-bac-15-02-2', 'olympiades-s1-bac-15-02', 2, 'au Sénégal', false),
  ('olympiades-s1-bac-15-02-3', 'olympiades-s1-bac-15-02', 3, 'dans le Fouta-Djalon', true),
  ('olympiades-s1-bac-15-02-4', 'olympiades-s1-bac-15-02', 4, 'au Mali', false),
  ('olympiades-s1-bac-15-03-1', 'olympiades-s1-bac-15-03', 1, 'l’altitude', false),
  ('olympiades-s1-bac-15-03-2', 'olympiades-s1-bac-15-03', 2, 'le revenu', true),
  ('olympiades-s1-bac-15-03-3', 'olympiades-s1-bac-15-03', 3, 'le climat', false),
  ('olympiades-s1-bac-15-03-4', 'olympiades-s1-bac-15-03', 4, 'la superficie', false),
  ('olympiades-s1-bac-15-04-1', 'olympiades-s1-bac-15-04', 1, 'le Ghana', true),
  ('olympiades-s1-bac-15-04-2', 'olympiades-s1-bac-15-04', 2, 'le Nigeria', false),
  ('olympiades-s1-bac-15-04-3', 'olympiades-s1-bac-15-04', 3, 'le Sénégal', false),
  ('olympiades-s1-bac-15-04-4', 'olympiades-s1-bac-15-04', 4, 'le Kenya', false),
  ('olympiades-s1-bac-15-05-1', 'olympiades-s1-bac-15-05', 1, 'de Corée', false),
  ('olympiades-s1-bac-15-05-2', 'olympiades-s1-bac-15-05', 2, 'du Vietnam', false),
  ('olympiades-s1-bac-15-05-3', 'olympiades-s1-bac-15-05', 3, 'd’Indochine', false),
  ('olympiades-s1-bac-15-05-4', 'olympiades-s1-bac-15-05', 4, 'd’Algérie', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-16', null, 'Olympiades, semaine 16 : Mathématiques', 'QA', 'sub_math', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-16-01', 'olympiades-s1-bac-16', 1, 60, 'Une primitive de cos(x) :'),
  ('olympiades-s1-bac-16-02', 'olympiades-s1-bac-16', 2, 60, 'Que vaut e^(ln 5) ?'),
  ('olympiades-s1-bac-16-03', 'olympiades-s1-bac-16', 3, 60, 'Combien de façons de choisir 2 éléments parmi 4 ?'),
  ('olympiades-s1-bac-16-04', 'olympiades-s1-bac-16', 4, 60, 'Que vaut la limite de ln(x) quand x tend vers 0 par valeurs positives ?'),
  ('olympiades-s1-bac-16-05', 'olympiades-s1-bac-16', 5, 60, 'Que vaut i² ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-16-01-1', 'olympiades-s1-bac-16-01', 1, '−sin(x)', false),
  ('olympiades-s1-bac-16-01-2', 'olympiades-s1-bac-16-01', 2, 'cos(x)', false),
  ('olympiades-s1-bac-16-01-3', 'olympiades-s1-bac-16-01', 3, 'sin(x)', true),
  ('olympiades-s1-bac-16-01-4', 'olympiades-s1-bac-16-01', 4, '−cos(x)', false),
  ('olympiades-s1-bac-16-02-1', 'olympiades-s1-bac-16-02', 1, 'e⁵', false),
  ('olympiades-s1-bac-16-02-2', 'olympiades-s1-bac-16-02', 2, '1', false),
  ('olympiades-s1-bac-16-02-3', 'olympiades-s1-bac-16-02', 3, 'ln 5', false),
  ('olympiades-s1-bac-16-02-4', 'olympiades-s1-bac-16-02', 4, '5', true),
  ('olympiades-s1-bac-16-03-1', 'olympiades-s1-bac-16-03', 1, '12', false),
  ('olympiades-s1-bac-16-03-2', 'olympiades-s1-bac-16-03', 2, '8', false),
  ('olympiades-s1-bac-16-03-3', 'olympiades-s1-bac-16-03', 3, '4', false),
  ('olympiades-s1-bac-16-03-4', 'olympiades-s1-bac-16-03', 4, '6', true),
  ('olympiades-s1-bac-16-04-1', 'olympiades-s1-bac-16-04', 1, '0', false),
  ('olympiades-s1-bac-16-04-2', 'olympiades-s1-bac-16-04', 2, '+∞', false),
  ('olympiades-s1-bac-16-04-3', 'olympiades-s1-bac-16-04', 3, '1', false),
  ('olympiades-s1-bac-16-04-4', 'olympiades-s1-bac-16-04', 4, '−∞', true),
  ('olympiades-s1-bac-16-05-1', 'olympiades-s1-bac-16-05', 1, '0', false),
  ('olympiades-s1-bac-16-05-2', 'olympiades-s1-bac-16-05', 2, '1', false),
  ('olympiades-s1-bac-16-05-3', 'olympiades-s1-bac-16-05', 3, '−1', true),
  ('olympiades-s1-bac-16-05-4', 'olympiades-s1-bac-16-05', 4, 'i', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-17', null, 'Olympiades, semaine 17 : Physique', 'QA', 'sub_phys', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-17-01', 'olympiades-s1-bac-17', 1, 60, 'L’énergie d’un photon s’écrit :'),
  ('olympiades-s1-bac-17-02', 'olympiades-s1-bac-17', 2, 60, 'La relation E = m·c² est associée à :'),
  ('olympiades-s1-bac-17-03', 'olympiades-s1-bac-17', 3, 60, 'Un champ magnétique se mesure en :'),
  ('olympiades-s1-bac-17-04', 'olympiades-s1-bac-17', 4, 60, 'La constante de temps d’un circuit RC vaut :'),
  ('olympiades-s1-bac-17-05', 'olympiades-s1-bac-17', 5, 60, 'Un satellite en orbite circulaire autour de la Terre est soumis surtout à :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-17-01-1', 'olympiades-s1-bac-17-01', 1, 'E = q·U', false),
  ('olympiades-s1-bac-17-01-2', 'olympiades-s1-bac-17-01', 2, 'E = h·ν', true),
  ('olympiades-s1-bac-17-01-3', 'olympiades-s1-bac-17-01', 3, 'E = m·c', false),
  ('olympiades-s1-bac-17-01-4', 'olympiades-s1-bac-17-01', 4, 'E = ½·m·v²', false),
  ('olympiades-s1-bac-17-02-1', 'olympiades-s1-bac-17-02', 1, 'Newton', false),
  ('olympiades-s1-bac-17-02-2', 'olympiades-s1-bac-17-02', 2, 'Einstein', true),
  ('olympiades-s1-bac-17-02-3', 'olympiades-s1-bac-17-02', 3, 'Ohm', false),
  ('olympiades-s1-bac-17-02-4', 'olympiades-s1-bac-17-02', 4, 'Faraday', false),
  ('olympiades-s1-bac-17-03-1', 'olympiades-s1-bac-17-03', 1, 'ohms', false),
  ('olympiades-s1-bac-17-03-2', 'olympiades-s1-bac-17-03', 2, 'coulombs', false),
  ('olympiades-s1-bac-17-03-3', 'olympiades-s1-bac-17-03', 3, 'teslas', true),
  ('olympiades-s1-bac-17-03-4', 'olympiades-s1-bac-17-03', 4, 'volts', false),
  ('olympiades-s1-bac-17-04-1', 'olympiades-s1-bac-17-04', 1, 'C / R', false),
  ('olympiades-s1-bac-17-04-2', 'olympiades-s1-bac-17-04', 2, 'R + C', false),
  ('olympiades-s1-bac-17-04-3', 'olympiades-s1-bac-17-04', 3, 'R / C', false),
  ('olympiades-s1-bac-17-04-4', 'olympiades-s1-bac-17-04', 4, 'R × C', true),
  ('olympiades-s1-bac-17-05-1', 'olympiades-s1-bac-17-05', 1, 'aucune force', false),
  ('olympiades-s1-bac-17-05-2', 'olympiades-s1-bac-17-05', 2, 'l’attraction de la Terre', true),
  ('olympiades-s1-bac-17-05-3', 'olympiades-s1-bac-17-05', 3, 'la poussée de l’air', false),
  ('olympiades-s1-bac-17-05-4', 'olympiades-s1-bac-17-05', 4, 'la force de son moteur', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-18', null, 'Olympiades, semaine 18 : Philosophie', 'QA', 'sub_philo', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-18-01', 'olympiades-s1-bac-18', 1, 60, 'Un syllogisme est :'),
  ('olympiades-s1-bac-18-02', 'olympiades-s1-bac-18', 2, 60, '« Je sais que je ne sais rien » est attribué à :'),
  ('olympiades-s1-bac-18-03', 'olympiades-s1-bac-18', 3, 60, 'L’existentialisme est associé à :'),
  ('olympiades-s1-bac-18-04', 'olympiades-s1-bac-18', 4, 60, 'Chez Kant, la question « Que puis-je savoir ? » relève :'),
  ('olympiades-s1-bac-18-05', 'olympiades-s1-bac-18', 5, 60, 'Au sens politique, la liberté est surtout garantie par :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-18-01-1', 'olympiades-s1-bac-18-01', 1, 'un raisonnement à deux prémisses et une conclusion', true),
  ('olympiades-s1-bac-18-01-2', 'olympiades-s1-bac-18-01', 2, 'une loi physique', false),
  ('olympiades-s1-bac-18-01-3', 'olympiades-s1-bac-18-01', 3, 'un poème', false),
  ('olympiades-s1-bac-18-01-4', 'olympiades-s1-bac-18-01', 4, 'une figure de style', false),
  ('olympiades-s1-bac-18-02-1', 'olympiades-s1-bac-18-02', 1, 'Hegel', false),
  ('olympiades-s1-bac-18-02-2', 'olympiades-s1-bac-18-02', 2, 'Bergson', false),
  ('olympiades-s1-bac-18-02-3', 'olympiades-s1-bac-18-02', 3, 'Socrate', true),
  ('olympiades-s1-bac-18-02-4', 'olympiades-s1-bac-18-02', 4, 'Kant', false),
  ('olympiades-s1-bac-18-03-1', 'olympiades-s1-bac-18-03', 1, 'Leibniz', false),
  ('olympiades-s1-bac-18-03-2', 'olympiades-s1-bac-18-03', 2, 'Thomas d’Aquin', false),
  ('olympiades-s1-bac-18-03-3', 'olympiades-s1-bac-18-03', 3, 'Spinoza', false),
  ('olympiades-s1-bac-18-03-4', 'olympiades-s1-bac-18-03', 4, 'Sartre', true),
  ('olympiades-s1-bac-18-04-1', 'olympiades-s1-bac-18-04', 1, 'de la religion', false),
  ('olympiades-s1-bac-18-04-2', 'olympiades-s1-bac-18-04', 2, 'de la politique', false),
  ('olympiades-s1-bac-18-04-3', 'olympiades-s1-bac-18-04', 3, 'de la morale', false),
  ('olympiades-s1-bac-18-04-4', 'olympiades-s1-bac-18-04', 4, 'de la connaissance', true),
  ('olympiades-s1-bac-18-05-1', 'olympiades-s1-bac-18-05', 1, 'l’absence de lois', false),
  ('olympiades-s1-bac-18-05-2', 'olympiades-s1-bac-18-05', 2, 'la force', false),
  ('olympiades-s1-bac-18-05-3', 'olympiades-s1-bac-18-05', 3, 'les lois', true),
  ('olympiades-s1-bac-18-05-4', 'olympiades-s1-bac-18-05', 4, 'le hasard', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-19', null, 'Olympiades, semaine 19 : Biologie', 'QA', 'sub_biol', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-19-01', 'olympiades-s1-bac-19', 1, 60, 'La testostérone est produite principalement par :'),
  ('olympiades-s1-bac-19-02', 'olympiades-s1-bac-19', 2, 60, 'L’immunité acquise par la vaccination est :'),
  ('olympiades-s1-bac-19-03', 'olympiades-s1-bac-19', 3, 60, 'Un codon est formé de :'),
  ('olympiades-s1-bac-19-04', 'olympiades-s1-bac-19', 4, 60, 'Quelle hormone déclenche l’ovulation ?'),
  ('olympiades-s1-bac-19-05', 'olympiades-s1-bac-19', 5, 60, 'Les plaquettes interviennent dans :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-19-01-1', 'olympiades-s1-bac-19-01', 1, 'le foie', false),
  ('olympiades-s1-bac-19-01-2', 'olympiades-s1-bac-19-01', 2, 'les reins', false),
  ('olympiades-s1-bac-19-01-3', 'olympiades-s1-bac-19-01', 3, 'les ovaires', false),
  ('olympiades-s1-bac-19-01-4', 'olympiades-s1-bac-19-01', 4, 'les testicules', true),
  ('olympiades-s1-bac-19-02-1', 'olympiades-s1-bac-19-02', 1, 'spécifique', true),
  ('olympiades-s1-bac-19-02-2', 'olympiades-s1-bac-19-02', 2, 'sans mémoire', false),
  ('olympiades-s1-bac-19-02-3', 'olympiades-s1-bac-19-02', 3, 'la même pour toutes les maladies', false),
  ('olympiades-s1-bac-19-02-4', 'olympiades-s1-bac-19-02', 4, 'héréditaire', false),
  ('olympiades-s1-bac-19-03-1', 'olympiades-s1-bac-19-03', 1, 'trois nucléotides', true),
  ('olympiades-s1-bac-19-03-2', 'olympiades-s1-bac-19-03', 2, 'un acide aminé', false),
  ('olympiades-s1-bac-19-03-3', 'olympiades-s1-bac-19-03', 3, 'deux nucléotides', false),
  ('olympiades-s1-bac-19-03-4', 'olympiades-s1-bac-19-03', 4, 'quatre nucléotides', false),
  ('olympiades-s1-bac-19-04-1', 'olympiades-s1-bac-19-04', 1, 'la LH', true),
  ('olympiades-s1-bac-19-04-2', 'olympiades-s1-bac-19-04', 2, 'l’insuline', false),
  ('olympiades-s1-bac-19-04-3', 'olympiades-s1-bac-19-04', 3, 'la thyroxine', false),
  ('olympiades-s1-bac-19-04-4', 'olympiades-s1-bac-19-04', 4, 'la mélatonine', false),
  ('olympiades-s1-bac-19-05-1', 'olympiades-s1-bac-19-05', 1, 'la coagulation du sang', true),
  ('olympiades-s1-bac-19-05-2', 'olympiades-s1-bac-19-05', 2, 'la respiration', false),
  ('olympiades-s1-bac-19-05-3', 'olympiades-s1-bac-19-05', 3, 'la digestion', false),
  ('olympiades-s1-bac-19-05-4', 'olympiades-s1-bac-19-05', 4, 'la vision', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-20', null, 'Olympiades, semaine 20 : Histoire-Géographie', 'QA', 'sub_hist', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-20-01', 'olympiades-s1-bac-20', 1, 60, 'Où la Charte des Nations unies a-t-elle été signée ?'),
  ('olympiades-s1-bac-20-02', 'olympiades-s1-bac-20', 2, 60, 'Quelle est la ville la plus peuplée de Guinée ?'),
  ('olympiades-s1-bac-20-03', 'olympiades-s1-bac-20', 3, 60, 'La mondialisation désigne :'),
  ('olympiades-s1-bac-20-04', 'olympiades-s1-bac-20', 4, 60, 'Quelle est la langue officielle de la Guinée ?'),
  ('olympiades-s1-bac-20-05', 'olympiades-s1-bac-20', 5, 60, 'Le relief de la Basse-Guinée est surtout :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-20-01-1', 'olympiades-s1-bac-20-01', 1, 'à Paris', false),
  ('olympiades-s1-bac-20-01-2', 'olympiades-s1-bac-20-01', 2, 'à Genève', false),
  ('olympiades-s1-bac-20-01-3', 'olympiades-s1-bac-20-01', 3, 'à San Francisco', true),
  ('olympiades-s1-bac-20-01-4', 'olympiades-s1-bac-20-01', 4, 'à New York', false),
  ('olympiades-s1-bac-20-02-1', 'olympiades-s1-bac-20-02', 1, 'Conakry', true),
  ('olympiades-s1-bac-20-02-2', 'olympiades-s1-bac-20-02', 2, 'Nzérékoré', false),
  ('olympiades-s1-bac-20-02-3', 'olympiades-s1-bac-20-02', 3, 'Kankan', false),
  ('olympiades-s1-bac-20-02-4', 'olympiades-s1-bac-20-02', 4, 'Kindia', false),
  ('olympiades-s1-bac-20-03-1', 'olympiades-s1-bac-20-03', 1, 'l’intensification des échanges à l’échelle mondiale', true),
  ('olympiades-s1-bac-20-03-2', 'olympiades-s1-bac-20-03', 2, 'la fin du commerce', false),
  ('olympiades-s1-bac-20-03-3', 'olympiades-s1-bac-20-03', 3, 'le retour à l’autarcie', false),
  ('olympiades-s1-bac-20-03-4', 'olympiades-s1-bac-20-03', 4, 'la fermeture des frontières', false),
  ('olympiades-s1-bac-20-04-1', 'olympiades-s1-bac-20-04', 1, 'le portugais', false),
  ('olympiades-s1-bac-20-04-2', 'olympiades-s1-bac-20-04', 2, 'l’arabe', false),
  ('olympiades-s1-bac-20-04-3', 'olympiades-s1-bac-20-04', 3, 'l’anglais', false),
  ('olympiades-s1-bac-20-04-4', 'olympiades-s1-bac-20-04', 4, 'le français', true),
  ('olympiades-s1-bac-20-05-1', 'olympiades-s1-bac-20-05', 1, 'une haute montagne', false),
  ('olympiades-s1-bac-20-05-2', 'olympiades-s1-bac-20-05', 2, 'un désert', false),
  ('olympiades-s1-bac-20-05-3', 'olympiades-s1-bac-20-05', 3, 'une plaine côtière', true),
  ('olympiades-s1-bac-20-05-4', 'olympiades-s1-bac-20-05', 4, 'un plateau enneigé', false)
on conflict (id) do nothing;

insert into olympiades_epreuves (saison_id, semaine, examen, quiz_id) values
  ('saison-1', '2027-01-11', 'BEPC', 'olympiades-s1-bepc-01'),
  ('saison-1', '2027-01-18', 'BEPC', 'olympiades-s1-bepc-02'),
  ('saison-1', '2027-01-25', 'BEPC', 'olympiades-s1-bepc-03'),
  ('saison-1', '2027-02-01', 'BEPC', 'olympiades-s1-bepc-04'),
  ('saison-1', '2027-02-08', 'BEPC', 'olympiades-s1-bepc-05'),
  ('saison-1', '2027-02-15', 'BEPC', 'olympiades-s1-bepc-06'),
  ('saison-1', '2027-02-22', 'BEPC', 'olympiades-s1-bepc-07'),
  ('saison-1', '2027-03-01', 'BEPC', 'olympiades-s1-bepc-08'),
  ('saison-1', '2027-03-08', 'BEPC', 'olympiades-s1-bepc-09'),
  ('saison-1', '2027-03-15', 'BEPC', 'olympiades-s1-bepc-10'),
  ('saison-1', '2027-03-22', 'BEPC', 'olympiades-s1-bepc-11'),
  ('saison-1', '2027-03-29', 'BEPC', 'olympiades-s1-bepc-12'),
  ('saison-1', '2027-04-05', 'BEPC', 'olympiades-s1-bepc-13'),
  ('saison-1', '2027-04-12', 'BEPC', 'olympiades-s1-bepc-14'),
  ('saison-1', '2027-04-19', 'BEPC', 'olympiades-s1-bepc-15'),
  ('saison-1', '2027-04-26', 'BEPC', 'olympiades-s1-bepc-16'),
  ('saison-1', '2027-05-03', 'BEPC', 'olympiades-s1-bepc-17'),
  ('saison-1', '2027-05-10', 'BEPC', 'olympiades-s1-bepc-18'),
  ('saison-1', '2027-05-17', 'BEPC', 'olympiades-s1-bepc-19'),
  ('saison-1', '2027-05-24', 'BEPC', 'olympiades-s1-bepc-20'),
  ('saison-1', '2027-01-11', 'BAC', 'olympiades-s1-bac-01'),
  ('saison-1', '2027-01-18', 'BAC', 'olympiades-s1-bac-02'),
  ('saison-1', '2027-01-25', 'BAC', 'olympiades-s1-bac-03'),
  ('saison-1', '2027-02-01', 'BAC', 'olympiades-s1-bac-04'),
  ('saison-1', '2027-02-08', 'BAC', 'olympiades-s1-bac-05'),
  ('saison-1', '2027-02-15', 'BAC', 'olympiades-s1-bac-06'),
  ('saison-1', '2027-02-22', 'BAC', 'olympiades-s1-bac-07'),
  ('saison-1', '2027-03-01', 'BAC', 'olympiades-s1-bac-08'),
  ('saison-1', '2027-03-08', 'BAC', 'olympiades-s1-bac-09'),
  ('saison-1', '2027-03-15', 'BAC', 'olympiades-s1-bac-10'),
  ('saison-1', '2027-03-22', 'BAC', 'olympiades-s1-bac-11'),
  ('saison-1', '2027-03-29', 'BAC', 'olympiades-s1-bac-12'),
  ('saison-1', '2027-04-05', 'BAC', 'olympiades-s1-bac-13'),
  ('saison-1', '2027-04-12', 'BAC', 'olympiades-s1-bac-14'),
  ('saison-1', '2027-04-19', 'BAC', 'olympiades-s1-bac-15'),
  ('saison-1', '2027-04-26', 'BAC', 'olympiades-s1-bac-16'),
  ('saison-1', '2027-05-03', 'BAC', 'olympiades-s1-bac-17'),
  ('saison-1', '2027-05-10', 'BAC', 'olympiades-s1-bac-18'),
  ('saison-1', '2027-05-17', 'BAC', 'olympiades-s1-bac-19'),
  ('saison-1', '2027-05-24', 'BAC', 'olympiades-s1-bac-20')
on conflict (saison_id, semaine, examen) do nothing;

commit;
