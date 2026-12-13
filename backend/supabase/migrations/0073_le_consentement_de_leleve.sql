-- ===========================================================================
-- Le consentement de l'eleve, et trois ecritures trop larges
-- ===========================================================================
--
-- Suite de 0072, meme revue. 0072 fermait ce qu'on pouvait se **declarer**
-- (un role, un badge) ; celle-ci ferme ce qu'on pouvait **ecrire chez
-- quelqu'un d'autre**.
--
-- --- Le fil conducteur ---------------------------------------------------
--
-- Les policies de ce schema disent toujours « cette ligne est-elle a moi ? »
-- et presque jamais « ai-je le droit d'ecrire **cette colonne** ? ». Une
-- policy juge une ligne : elle ne sait pas restreindre une colonne. La ou
-- c'est une colonne qu'il faut tenir, il faut donc des privileges, ou un
-- trigger -- jamais une policy seule.
--
-- Le depot l'a deja fait **tres bien une fois** : `institution_teachers`
-- (0057) interdit a l'ecole d'ecrire `status = 'ACTIVE'`, et seul le
-- professeur peut accepter son rattachement. Le consentement y est modelise
-- dans la base, pas dans l'applicatif. Cette migration recopie ce patron du
-- cote de l'eleve, ou il manquait.
-- ===========================================================================

-- --- 1. Une ecole n'inscrit pas un compte dans sa classe ----------------
--
-- `classes_eleves_gestion` (0056:457) ne contraint que `class_id`. Les
-- colonnes libres sont `student_name`, `student_phone`, **`student_user_id`**
-- -- une reference a `profiles` -- `added_by` et `status`.
--
-- Une ecole pouvait donc inserer dans sa propre classe une ligne portant
-- l'identifiant de compte de n'importe qui, avec `status = 'ACTIVE'`.
-- `est_membre_groupe()` en fait alors un membre du groupe `CLASSE_ECOLE` de
-- cette ecole : le groupe apparait dans sa liste de discussions. 0056 dit
-- elle-meme ce qui est en jeu -- « ces groupes contiennent des conversations
-- entre adolescents et leurs professeurs ».
--
-- Ce qui est rendu : une ecole **invite** (un nom, un numero), et c'est
-- l'eleve qui lie son compte. Le rattachement numero -> compte passe par
-- `ajouter_eleves()`, deja reservee a `service_role`, et c'est par elle que
-- la route de l'application ecrit -- donc rien ne change pour l'ecran.

drop policy if exists classes_eleves_gestion on institution_class_students;

create policy classes_eleves_gestion on institution_class_students
  for all to authenticated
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
    -- C'est ce rattachement, et lui seul, qui ouvre un groupe de discussion.
    and student_user_id is null
    and status = 'INVITED'
  );

-- L'eleve repond a l'invitation : c'est lui qui lie son compte, et lui seul.
--
-- Il la reconnait a **son numero**, et non a un identifiant de compte que la
-- ligne ne porte pas encore : l'insertion ci-dessus force `student_user_id` a
-- nul, donc une policy qui le comparerait a `auth.uid()` ne trouverait jamais
-- rien. C'est l'ecole qui invite un numero ; c'est le titulaire de ce numero
-- qui se reconnait dedans. La table l'exige deja -- son `check` demande un
-- numero ou un compte, et il ne peut plus y avoir de compte a l'invitation.

drop policy if exists classes_eleves_reponse on institution_class_students;

create policy classes_eleves_reponse on institution_class_students
  for update to authenticated
  using (
    status = 'INVITED'
    and student_user_id is null
    and student_phone = (select phone from profiles where id = auth.uid())
  )
  with check (status = 'ACTIVE' and student_user_id = auth.uid());

-- Et il s'en va quand il veut : une classe qu'on a rejointe se quitte.
drop policy if exists classes_eleves_depart on institution_class_students;

create policy classes_eleves_depart on institution_class_students
  for update to authenticated
  using (student_user_id = auth.uid())
  with check (status = 'ENDED' and student_user_id = auth.uid());

-- --- 2. Le chat etait ferme a tous les clients --------------------------
--
-- `est_membre_groupe(text, uuid)` est revoquee de `public`, `anon` **et
-- `authenticated`** par 0056 (lignes 322-324), sans aucun `grant` ensuite.
-- Or les trois policies de `chat_groups` et `chat_messages` (0027:164-178)
-- l'appellent, et les routes lisent sous le jeton du lecteur : toute lecture
-- du chat rendait `42501 permission denied for function`.
--
-- C'est ferme, donc ce n'etait pas une faille -- mais c'est **la raison pour
-- laquelle ce `grant` vient dans le meme lot que le point 1**. Qui
-- diagnostique « le chat ne marche plus » elargit la policy, et c'est la
-- porte d'un groupe d'adolescents qui s'ouvre. L'ordre compte : le
-- consentement d'abord, l'acces ensuite.
--
-- 0045 enonce la regle que 0056 a contredite : une fonction appelee **depuis
-- une policy** doit rester executable par le role qui declenche la policy.
-- C'est le cas ici, et `fonctions-fermees.test.ts` la nomme en exemption.

grant execute on function est_membre_groupe(text, uuid) to authenticated;

-- --- 3. Une partie d'un fil reecrivait le message de l'autre ------------
--
-- `"message : marquer comme lu"` (0007:209) n'a pas de `with check` : Postgres
-- reutilise alors son `using`, qui porte sur **le fil** et jamais sur
-- `sender_id`. Un etablissement en salon de recrutement pouvait donc reecrire
-- le corps et l'auteur des messages du professeur -- negociation falsifiee,
-- et repudiation.
--
-- Une policy ne sait pas restreindre une colonne : c'est donc au niveau des
-- privileges que cela se tient. La policy reste telle quelle, et elle ne
-- gouverne plus que la seule colonne que la mise a jour peut encore toucher.
--
-- `message` est dans `REFUSED` cote synchronisation et aucun client n'ecrit
-- cette table en direct : seule la route de messagerie insere, et l'insertion
-- n'est pas touchee ici.

revoke update on messages from anon;
revoke update on messages from authenticated;
grant update (read_at) on messages to authenticated;

-- --- 4. L'eleve ecrivait le statut de sa propre demande -----------------
--
-- `"inscriptions : annulation par le parent"` (0004:130) s'appelle
-- « annulation » et autorise **tout** changement de statut : la demande
-- pouvait passer a `ACCEPTED` directement sur PostgREST. La regle metier
-- existe cote serveur (`canSetEnrolmentStatus`), elle vivait seulement du
-- mauvais cote.
--
-- Integrite d'un dossier, pas fuite de donnees -- mais un dossier
-- d'inscription accepte sans que l'etablissement l'ait accepte est une
-- affirmation fausse dans la base.

drop policy if exists "inscriptions : annulation par le parent" on enrolment_requests;

-- `student_id`, et non `parent_id` : 0064 a renomme six colonnes le jour ou
-- `parents` est devenue `students`, et `my_parent_id()` a **survecu en
-- alias**. La fonction existe donc, et un predicat `parent_id =
-- my_parent_id()` a l'air juste jusqu'a la pose. C'est le piege que
-- `colonnes-renommees.test.ts` existe pour attraper, et il l'a attrape ici.
create policy "inscriptions : annulation par le parent" on enrolment_requests
  for update to authenticated
  using (student_id = my_parent_id() and status in ('SENT', 'VIEWED'))
  with check (student_id = my_parent_id() and status = 'CANCELLED');

-- --- 5. Le parcours professionnel, lisible par toute ecole --------------
--
-- La boucle de 0002 (lignes 88-100) pose, pour quatre tables :
--
--     for select using (current_role_is('INSTITUTION'))
--
-- sans exiger le moindre lien entre l'ecole et le professeur. Trois de ces
-- tables sont de toute facon publiques. La quatrieme ne l'est pas, et 0009
-- dit pourquoi : « elles nomment des etablissements et des dates, ce qui
-- compose un parcours professionnel identifiant ».
--
-- Une ecole la lit desormais quand elle a une raison de la lire : une
-- candidature a l'une de ses offres, un salon de recrutement ouvert, ou un
-- professeur deja rattache.

drop policy if exists "teacher_experiences : lecture par un etablissement"
  on teacher_experiences;

create policy "teacher_experiences : lecture par un etablissement"
  on teacher_experiences
  for select to authenticated
  using (
    exists (
      select 1 from applications a
        join jobs j on j.id = a.job_id
       where a.teacher_id = teacher_experiences.teacher_id
         and j.institution_id = my_institution_id()
    )
    or exists (
      select 1 from recruitment_rooms r
       where r.teacher_id = teacher_experiences.teacher_id
         and r.institution_id = my_institution_id()
    )
    or exists (
      select 1 from institution_teachers it
       where it.teacher_id = teacher_experiences.teacher_id
         and it.institution_id = my_institution_id()
    )
  );

comment on policy "teacher_experiences : lecture par un etablissement"
  on teacher_experiences is
  'Une ecole lit le parcours d''un professeur quand elle a une raison de le '
  'lire : une candidature chez elle, un salon ouvert, ou un rattachement. '
  'Le role seul ne suffit pas.';
