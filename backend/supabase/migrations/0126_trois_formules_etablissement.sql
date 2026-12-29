-- 0126 — Trois formules pour les établissements (29/12, lot 4).
--
-- Basic, Pro, Ultime : un prix par apprenant, un minimum, un plafond
-- d'apprenants, et des services bridés selon la formule. Les prix vivent
-- dans `shared/formules/formules.json` ; la base garde le choix de
-- l'établissement, et la marque des séances comprises, pour les compter.

begin;

-- 1. La formule de l'établissement. Pro par défaut : les écoles déjà
--    inscrites gardent leurs quinze professeurs et paient moins qu'avant.
alter table institutions
  add column if not exists formule text not null default 'PRO';
alter table institutions drop constraint if exists institutions_formule_check;
alter table institutions add constraint institutions_formule_check
  check (formule in ('BASIC', 'PRO', 'ULTIME'));

comment on column institutions.formule is
  'La formule de l''établissement (0126) : BASIC, PRO ou ULTIME. Choisie par le responsable, depuis le serveur.';

-- 2. Une place prise sans payer parce que l'école la couvre : on garde
--    l'école, pour compter les séances comprises de chaque apprenant.
alter table session_enrolments
  add column if not exists comprise_par text references institutions (id) on delete set null;

create index if not exists session_enrolments_comprises
  on session_enrolments (student_id, comprise_par, created_at)
  where comprise_par is not null;

commit;
