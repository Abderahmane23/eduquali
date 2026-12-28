-- 0123 — Un exercice de labo attaché à un cours en direct (28/12).
--
-- Demande du propriétaire : le professeur qui programme un cours peut y
-- joindre un exercice de labo, que ses élèves retrouvent avec la séance.
-- Facultatif. La valeur est l'identifiant d'un labo du site (`ohm`, `chute`,
-- `optique`…) ; la liste vit dans le code web, la base ne garde que la forme.

begin;

alter table live_courses add column if not exists labo text;

alter table live_courses drop constraint if exists live_courses_labo_forme;
alter table live_courses add constraint live_courses_labo_forme
  check (labo is null or labo ~ '^[a-z]{2,20}$');

comment on column live_courses.labo is
  'L''exercice de labo joint au cours (0123, 28/12), ou null. Un identifiant de labo du site web.';

commit;
