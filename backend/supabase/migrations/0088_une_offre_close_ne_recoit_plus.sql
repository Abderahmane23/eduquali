-- Une offre cloturee ne recoit plus de candidature (17/12).
--
-- « Cloturer » passait l'offre a CLOSED, mais la base acceptait encore une
-- candidature : le site ecrivait directement, et la politique ne verifiait
-- que l'auteur. L'ecole recevait des candidatures pour un poste pourvu.

drop policy if exists "candidatures : depot par l'enseignant" on applications;
create policy "candidatures : depot par l'enseignant" on applications
  for insert with check (
    teacher_id = my_teacher_id()
    and exists (
      select 1 from jobs j
       where j.id = applications.job_id
         and j.status = 'PUBLISHED'
    )
  );
