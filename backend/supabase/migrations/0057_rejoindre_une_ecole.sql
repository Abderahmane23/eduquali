-- Un professeur deja inscrit peut rejoindre une ecole.
--
-- --- Le trou que cette migration bouche ----------------------------------
--
-- Decision du 29/10 : une ecole cree un compte neuf, ou elle ne fait rien.
-- Elle ne s'approprie plus un compte existant, parce que cela revenait a
-- ajouter a son personnel quelqu'un qui n'avait rien demande.
--
-- La consequence etait un cul-de-sac, et il etait prevu : un professeur
-- **deja inscrit** devenait hors d'atteinte pour toute ecole. L'ecole ne peut
-- pas l'attacher, et elle ne peut pas creer un doublon — `profiles_phone_unique`
-- (0054) l'interdit. Une ecole dont les professeurs ont deja un compte ne
-- pouvait donc pas les inscrire du tout.
--
-- --- Ce qui manquait : le consentement, pas une table --------------------
--
-- Ce qui bloquait n'etait pas l'absence d'un lien — `institution_teachers`
-- existe depuis 0040 — mais l'absence d'un **accord**. On ajoute donc l'etat
-- qui le porte, et rien d'autre : une troisieme valeur de `status`.
--
-- Pas de table d'invitations. Une table d'invitations serait une seconde
-- source sur la meme relation, et il faudrait la tenir d'accord avec
-- `institution_teachers` a chaque acceptation, chaque refus, chaque depart.
-- L'etat EST la relation : `INVITED` veut dire « proposee, pas encore
-- acceptee ».
--
-- --- Ce que l'ecole n'apprend jamais -------------------------------------
--
-- L'ecole envoie un numero. Elle ne recoit **rien** en retour, pas meme de
-- savoir si ce numero correspond a un compte. La reponse est la meme dans les
-- trois cas : compte professeur, compte d'un autre role, numero inconnu.
--
-- Sans cette uniformite, inviter deviendrait le moyen d'interroger l'annuaire
-- qu'on vient de fermer : une ecole taperait des numeros et lirait la reponse.
-- Le professeur apparait a l'ecole le jour ou il accepte, et pas avant.

alter table institution_teachers
  drop constraint if exists institution_teachers_status_check;

alter table institution_teachers
  add constraint institution_teachers_status_check
  check (status in ('INVITED', 'ACTIVE', 'ENDED'));

comment on column institution_teachers.status is
  'INVITED : l''ecole a propose, le professeur n''a pas encore repondu — il '
  'n''apparait pas dans la liste du personnel. ACTIVE : accepte. ENDED : '
  'parti, ou refus.';

-- L'index d'unicite de 0040 ne couvre que `ACTIVE`. Une invitation refusee
-- puis renvoyee doit rester possible, mais DEUX invitations en attente pour
-- la meme paire n'ont aucun sens : la seconde ne ferait qu'un doublon dans la
-- liste du professeur.
create unique index if not exists institution_teachers_invite_idx
  on institution_teachers (institution_id, teacher_id)
  where status = 'INVITED';

-- =========================================================================
-- Qui peut repondre
-- =========================================================================
--
-- La politique de lecture de 0040 couvre deja les deux cotes : l'ecole voit
-- ses lignes, le professeur voit les siennes. Il manquait l'ECRITURE du cote
-- du professeur — sans elle, il voit l'invitation et ne peut pas y repondre.
--
-- Il ne peut changer QUE son propre etat, et seulement depuis `INVITED` :
--
--   * sans `using`, il pourrait modifier la ligne d'un autre professeur ;
--   * sans la restriction a `INVITED`, il pourrait se reactiver apres
--     avoir ete retire par son ecole — c'est-a-dire revenir dans un
--     etablissement qui l'a congedie.
drop policy if exists institution_teachers_reponse on institution_teachers;
create policy institution_teachers_reponse on institution_teachers
  for update
  using (
    status = 'INVITED'
    and exists (
      select 1 from teachers t
       where t.id = institution_teachers.teacher_id
         and t.user_id = auth.uid()
    )
  )
  with check (
    status in ('ACTIVE', 'ENDED')
    and exists (
      select 1 from teachers t
       where t.id = institution_teachers.teacher_id
         and t.user_id = auth.uid()
    )
  );

-- L'ecole propose et retire. Elle ne peut pas accepter a la place du
-- professeur : `with check` lui interdit d'ecrire `ACTIVE` sur une ligne
-- `INVITED`, ce qui serait exactement l'appropriation qu'on vient de fermer.
drop policy if exists institution_teachers_gestion on institution_teachers;
create policy institution_teachers_gestion on institution_teachers
  for all
  using (institution_id = my_institution_id())
  with check (
    institution_id = my_institution_id()
    and status in ('INVITED', 'ENDED')
  );
