-- 0134 — Un cours gratuit s'ouvre (30/12).
--
-- Un professeur peut publier un cours vidéo à 0 GNF : son écran l'annonce
-- « Gratuit », et le serveur compte les cours gratuits dans le quota du
-- compte (lot 9). Mais la lecture des éléments n'était ouverte qu'à l'auteur,
-- aux acheteurs et aux inscrits d'une séance. Or un cours gratuit ne
-- s'achète pas : le serveur refuse l'achat à 0 GNF. Personne ne pouvait donc
-- l'ouvrir, et la fiche proposait de payer « 0 GNF ».
--
-- La politique est refaite à l'identique, avec un quatrième chemin : un
-- cours publié et gratuit se lit par tout compte connecté. L'adresse de
-- lecture reste signée par le Worker, qui applique le quota du compte.

begin;

drop policy if exists "element : l auteur, les acheteurs, les inscrits" on course_items;
drop policy if exists "element : l auteur, les acheteurs, les inscrits, le gratuit" on course_items;

create policy "element : l auteur, les acheteurs, les inscrits, le gratuit" on course_items
  for select using (
    -- Son auteur, toujours.
    owner_teacher_id = my_teacher_id()

    -- Celui qui a acheté le cours dont elle fait partie.
    or exists (
      select 1 from course_chapters ch
      join video_courses v on v.id = ch.course_id
      where ch.id = chapter_id and has_bought_course(v.id)
    )

    -- Celui qui est inscrit à une séance où elle est posée (A4).
    or exists (
      select 1 from session_resources sr
      join session_enrolments se on se.session_id = sr.session_id
      where sr.item_id = course_items.id
        and se.status = 'CONFIRMED'
        and se.student_id = my_student_id()
    )

    -- Un cours publié et gratuit : tout compte connecté (0134). Un brouillon
    -- ou un cours en revue reste fermé, même à 0 GNF.
    or (
      auth.uid() is not null
      and exists (
        select 1 from course_chapters ch
        join video_courses v on v.id = ch.course_id
        where ch.id = chapter_id
          and v.status = 'PUBLISHED'
          and coalesce(v.price, 0) = 0
      )
    )
  );

commit;
