-- =========================================================================
-- 0065 — Les trois fonctions que 0064 a laissees derriere
-- =========================================================================
--
-- A poser **immediatement apres 0064**. Entre les deux, l'application est
-- cassee sur trois chemins, et la cause ne se devine pas depuis l'ecran.
--
-- --- Le symptome ---------------------------------------------------------
--
-- Une simple lecture des elements d'un cours repond :
--
--     ERROR: 42703: column p.parent_id does not exist
--
-- La colonne n'existe plus, en effet : 0064 l'a renommee en `student_id` sur
-- six tables. Ce qui ne devait pas arriver, c'est qu'une fonction la demande
-- encore.
--
-- --- Pourquoi 0064 a cru que c'etait regle ------------------------------
--
-- Son en-tete dit, et c'est exact : « Postgres garde les politiques sous
-- forme d'arbre analyse, reference par identifiant de colonne et non par
-- nom : un rename les suit donc automatiquement. » Les politiques vont bien.
-- Les vues aussi — 0064 en a refait les deux qui lisaient `children`.
--
-- Mais une fonction `language sql` ou `plpgsql` garde son **texte**. 0064
-- l'avait vu — c'est toute la raison de `my_student_id()` et de l'alias
-- `my_parent_id()` — puis en a conclu que `my_parent_id()` etait la seule
-- concernee. Elle etait seulement la plus visible.
--
-- Trois autres fonctions portaient dans leur corps, en clair, soit la table
-- `parents`, soit une colonne `parent_id` d'une table renommee :
--
--   * `has_bought_course`          — `course_purchases.parent_id`
--   * `accorder_points_checkpoint` — `join parents p on p.id = e.parent_id`
--   * `est_membre_groupe`          — deux jointures, seances et contrats
--
-- Ce que cela cassait, pendant ce temps : l'acces a un cours achete,
-- l'appartenance a un groupe de discussion, et les points d'un point de
-- controle. Trois des quatre choses qu'un eleve fait de l'application.
--
-- --- Les deux fonctions qui gardent `parent_id`, et c'est voulu ---------
--
-- `creer_classe` et `groupes_de` le gardent : chez elles, `parent_id` est le
-- lien d'arbre de `chat_groups` — le groupe dont une matiere depend. C'est le
-- piege nomme dans l'en-tete de 0064, `parent_id` designe deux choses sans
-- rapport, et il vaut pour les fonctions autant que pour les colonnes.
--
-- --- Comment ces corps ont ete ecrits ----------------------------------
--
-- Pas de memoire. Ils sont repris **mot pour mot** du schema, avec deux
-- substitutions nommees par fonction et rien d'autre. `est_membre_groupe`
-- est la seule barriere de l'appartenance a un groupe : la reecrire a la
-- main ouvrirait ou fermerait des conversations, et ni l'une ni l'autre
-- erreur ne se verrait avant qu'un eleve lise le fil d'une autre classe.
--
-- Verifie apres substitution : plus aucune occurrence de `parents` ni de
-- `parent_id` dans les trois corps.

begin;

create or replace function has_bought_course(course text)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public
as $$
  select exists (
    select 1 from course_purchases p
    where p.course_id = course
      and p.student_id = my_student_id()
      and p.status = 'PAID'
  );
$$;

create or replace function accorder_points_checkpoint() returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  beneficiaire uuid;
begin
  -- La place payee porte le parent ; le parent porte le compte.
  select p.user_id into beneficiaire
    from session_enrolments e
    join students p on p.id = e.student_id
   where e.id = new.enrolment_id;

  perform crediter_points(
    beneficiaire,
    2,
    'Participation en séance',
    'checkpoint:' || new.checkpoint_id || ':' || new.enrolment_id
  );
  return new;
end;
$$;

create or replace function est_membre_groupe(groupe text, qui uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from chat_groups g
     where g.id = groupe
       and (
         -- --- Les trois formes d'avant le 29/10, recopiees telles quelles -
         --
         -- `create or replace` remplace le CORPS ENTIER : ne garder que les
         -- deux nouvelles formes retirerait l'acces a tous les groupes de
         -- cours, de contrat et de classe existants. Elles sont donc
         -- recopiees mot pour mot depuis 0040.
         --
         -- Une fonction d'aide aurait evite la copie, au prix d'un appel de
         -- plus a revoquer et d'une regle d'acces ecrite a deux endroits.
         -- Pour la fonction qui decide qui lit les conversations de mineurs,
         -- un seul corps lisible d'un bloc vaut mieux.
         (g.kind = 'COURSE' and (
            exists (
              select 1
                from live_courses c
                join teachers t on t.id = c.teacher_id
               where c.id = g.source_id
                 and t.user_id = qui
            )
            or exists (
              select 1
                from live_sessions s
                join session_enrolments e on e.session_id = s.id
                join students p on p.id = e.student_id
               where s.live_course_id = g.source_id
                 and e.status = 'CONFIRMED'
                 and p.user_id = qui
            )
         ))
         or (g.kind = 'CONTRACT' and exists (
              select 1
                from work_contracts w
                left join teachers t      on t.id = w.teacher_id
                left join students p      on p.id = w.student_id
                left join institutions i  on i.id = w.institution_id
               where w.id = g.source_id
                 and w.status in ('PENDING', 'ACTIVE')
                 and (t.user_id = qui or p.user_id = qui or i.owner_id = qui)
         ))
         -- La classe : le professeur, et les eleves qui en font partie.
         or (g.kind = 'CLASSE' and (
            exists (
              select 1
                from teachers t
               where t.id = g.source_id
                 and t.user_id = qui
            )
            or exists (
              select 1
                from teacher_students ts
               where ts.teacher_id = g.source_id
                 and ts.status = 'ACTIVE'
                 and ts.student_user_id = qui
            )
         ))

         -- La classe d'une ecole.
         or (g.kind = 'CLASSE_ECOLE' and exists (
              select 1
                from institution_classes ic
                join institutions i on i.id = ic.institution_id
               where ic.id = g.source_id
                 and (
                   i.owner_id = qui
                   or exists (
                     select 1
                       from institution_class_subjects ics
                       join teachers t on t.id = ics.teacher_id
                      where ics.class_id = ic.id and t.user_id = qui
                   )
                   or exists (
                     select 1
                       from institution_class_students s
                      where s.class_id = ic.id
                        and s.status <> 'ENDED'
                        and s.student_user_id = qui
                   )
                 )
         ))

         -- Une matiere de cette classe.
         or (g.kind = 'MATIERE' and exists (
              select 1
                from institution_class_subjects ics
                join institution_classes ic on ic.id = ics.class_id
                join institutions i on i.id = ic.institution_id
               where ics.id = g.source_id
                 and (
                   i.owner_id = qui
                   or exists (
                     select 1 from teachers t
                      where t.id = ics.teacher_id and t.user_id = qui
                   )
                   or exists (
                     select 1
                       from institution_class_students s
                      where s.class_id = ic.id
                        and s.status <> 'ENDED'
                        and s.student_user_id = qui
                   )
                 )
         ))
       )
  );
$$;

commit;
