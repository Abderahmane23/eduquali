-- Deux droits trop larges sur les classes d'une ecole (16/12).
--
-- Trouves par la relecture du parcours « Ecole ». Les deux ne servent qu'a qui
-- interroge la base directement avec son jeton : le Worker filtre de son cote.
-- C'est justement ce chemin-la que ces regles doivent fermer.
--
-- 1. `classes_matieres_gestion` verifiait que la classe est a l'ecole, pas que
--    le professeur y travaille. Une ecole pouvait mettre n'importe quel
--    professeur dans un groupe de matiere, sans son accord, et lui ouvrir le
--    groupe et ses eleves. Le Worker refuse deja (`/institution/classes`) :
--    la base refuse maintenant aussi.
--
-- 2. `teacher_students_lecture` laissait une ecole lire TOUS les eleves des
--    professeurs qu'elle emploie : ceux qu'une autre ecole leur avait confies,
--    et ceux qu'ils suivent en particulier, noms et numeros compris. Une
--    ecole ne lit plus que les lignes qu'elle a ajoutees (`added_by`).

drop policy if exists classes_matieres_gestion on institution_class_subjects;
create policy classes_matieres_gestion on institution_class_subjects
  for all
  using (
    class_id in (
      select id from institution_classes
       where institution_id = my_institution_id()
    )
  )
  with check (
    class_id in (
      select id from institution_classes
       where institution_id = my_institution_id()
    )
    and teacher_id in (
      select teacher_id from institution_teachers
       where institution_id = my_institution_id()
         and status = 'ACTIVE'
    )
  );

drop policy if exists teacher_students_lecture on teacher_students;
create policy teacher_students_lecture on teacher_students
  for select using (
    -- Le professeur voit sa classe.
    exists (
      select 1 from teachers t
       where t.id = teacher_students.teacher_id
         and t.user_id = auth.uid()
    )
    -- L'eleve voit la ligne qui le concerne, et elle seule.
    or teacher_students.student_user_id = auth.uid()
    -- L'ecole voit les eleves qu'ELLE a confies a un professeur qu'elle
    -- emploie, et pas ceux des autres.
    or (
      teacher_students.added_by = auth.uid()
      and exists (
        select 1
          from institution_teachers it
          join institutions i on i.id = it.institution_id
         where it.teacher_id = teacher_students.teacher_id
           and it.status = 'ACTIVE'
           and i.owner_id = auth.uid()
      )
    )
  );
