-- Les devoirs, les notes, et les exercices dans l'application (26/10).
--
-- =========================================================================
-- Ce qui n'existait pas, et la question qu'il fallait trancher d'abord
-- =========================================================================
--
-- Aucune note, aucun bulletin, aucune moyenne dans ce depot. Le produit tient
-- des **preuves de presence**, ce qui est autre chose.
--
-- Une note porte-t-elle sur un **cours**, sur une **matiere**, ou sur un
-- **devoir** ? Les trois donnent trois modeles, et un seul tient debout :
--
--   * sur un cours   — « Mathematiques, seance du 12 : 15 ». Une moyenne n'a
--                      aucun sens : les seances n'ont pas le meme bareme.
--   * sur une matiere — « Mathematiques : 15 ». C'est **deja** une moyenne, et
--                      on ne peut plus la refaire ni dire d'ou elle vient.
--   * sur un devoir   — « Devoir 3, sur 20 : 15 ». Le seul qui porte son
--                      **denominateur**, donc le seul qui permette une
--                      moyenne : 15/20 et 7/10 ne se moyennent correctement
--                      que si chacun sait sur combien il est.
--
-- D'ou `assignments` (le devoir, qui porte `max_score`) et
-- `assignment_grades` (la note, qui porte `score`). C'est le modele qui
-- contient les deux autres : un devoir appartient a une matiere, et
-- eventuellement a un cours.
--
-- =========================================================================
-- A qui une note est-elle attachee ? La vraie difficulte
-- =========================================================================
--
-- Ce produit porte **deux identites d'eleve**, et elles ne se touchent pas :
--
--   * `children` — l'enfant d'un parent. Aucun compte, aucun lien vers
--     `profiles` : verifie, la colonne n'existe pas. Sert aux seances en
--     direct et aux inscriptions scolaires.
--   * `teacher_students` — la liste d'un professeur. Un numero, et un
--     `student_user_id` rempli le jour ou ce numero s'inscrit.
--
-- Une note s'accroche a **`teacher_students`**, pour trois raisons :
--
--   1. C'est la seule liste qu'un professeur possede. Il ne peut pas designer
--      un `children` : `/live/sessions/:id/roster` ne lui donne qu'un prenom,
--      sans identifiant, et c'est une decision de confidentialite qu'on ne
--      defait pas pour une commodite de modele.
--   2. Elle marche **avant le compte**. Un professeur note « Mamadou Barry,
--      628… » le jour du devoir ; la note apparait le jour ou ce numero
--      s'inscrit. Exiger un compte d'abord ferait perdre le trimestre.
--   3. C'est l'ancre du groupe de classe (`chat_groups.kind = 'CLASSE'`,
--      `source_id` = l'identifiant du professeur), et c'est precisement la
--      que les exercices doivent etre partages.
--
-- **Et la porte de la famille, alors ?** C'est la meme. Pour un ecolier, le
-- numero inscrit dans `teacher_students` est celui du **parent** — c'est lui
-- qui a le telephone. `student_user_id` designe donc « le compte par lequel
-- cet eleve est joint » : le sien pour un universitaire, celui de son parent
-- pour un enfant. `student_name` dit de qui il s'agit, et c'est le nom que le
-- professeur a tape, donc celui que le parent reconnaitra.
--
-- Rien a inventer, et aucune table de liaison a maintenir.
--
-- =========================================================================
-- Ce qui est un bouchon, et ce qui ne l'est pas
-- =========================================================================
--
-- Demande le 25/10 : « visuel et placeholder a completer plus tard ». Donc
-- la **forme** d'un exercice est figee ici — deux types, `MATCH_CARDS` et
-- `MULTIPLE_CHOICE` — et son **contenu** vit dans un `jsonb` libre que les
-- ecrans afficheront en dur en attendant.
--
-- Ce qui n'est **pas** un bouchon : les notes, leurs baremes, qui les lit, et
-- le fait qu'une note deja donnee ne disparait jamais. Ces regles sont dans
-- la base, parce qu'une note est la seule donnee de ce produit qu'un enfant
-- va demander a revoir dans six mois.

-- --- Le devoir, et l'exercice ----------------------------------------------
--
-- Une seule table pour les deux, et `kind` les separe. Deux tables auraient
-- duplique le bareme, la matiere, le niveau et l'auteur — et un exercice
-- **est** note, donc il est un devoir qui porte en plus son contenu.

create table if not exists assignments (
  id            text primary key default gen_random_uuid()::text,
  teacher_id    text not null references teachers (id) on delete cascade,

  -- La matiere et la classe : facultatives, parce qu'un professeur de
  -- plusieurs matieres donne aussi des devoirs transversaux, et qu'un
  -- exercice partage dans un groupe n'a pas toujours un niveau unique.
  subject_id    text references subjects (id),
  level_id      text references levels (id),

  -- Borne : sans limite, un titre colle a la place d'une consigne passe dans
  -- toutes les listes et les deborde.
  title         text not null check (length(btrim(title)) between 1 and 120),
  instructions  text check (instructions is null or length(instructions) <= 2000),

  -- NOTE     : un devoir fait ailleurs, que le professeur note.
  -- EXERCISE : un exercice dans l'application, partage dans le groupe.
  kind          text not null default 'NOTE'
                check (kind in ('NOTE', 'EXERCISE')),

  -- La forme d'un exercice. Nulle pour un devoir ordinaire, obligatoire pour
  -- un exercice : un `EXERCISE` sans forme ne sait pas se dessiner, et
  -- l'ecran afficherait un cadre vide sans dire pourquoi.
  exercise_kind text
                check (exercise_kind is null
                       or exercise_kind in ('MATCH_CARDS', 'MULTIPLE_CHOICE')),

  -- Le contenu de l'exercice. Bouchon aujourd'hui, par demande explicite.
  content       jsonb not null default '{}'::jsonb,

  -- Le denominateur. C'est **la** colonne qui rend une moyenne possible, et
  -- la raison pour laquelle une note porte sur un devoir et non sur une
  -- matiere. Vingt par defaut, comme l'ecole guineenne.
  max_score     integer not null default 20 check (max_score between 1 and 100),

  due_at        timestamptz,
  created_at    timestamptz not null default now(),

  -- La forme suit le type, et c'est la base qui le tient. Un `EXERCISE` sans
  -- `exercise_kind` passerait les ecrans de creation d'aujourd'hui et
  -- casserait celui de demain.
  constraint assignments_forme_suit_le_type
    check ((kind = 'EXERCISE') = (exercise_kind is not null))
);

create index if not exists assignments_teacher_idx
  on assignments (teacher_id, created_at desc);

create index if not exists assignments_kind_idx
  on assignments (teacher_id, kind);

-- --- La note ---------------------------------------------------------------

create table if not exists assignment_grades (
  id            text primary key default gen_random_uuid()::text,
  assignment_id text not null references assignments (id) on delete cascade,

  -- L'eleve dans la liste du professeur. Voir l'en-tete : c'est l'ancre, et
  -- `student_user_id` de cette ligne est le compte qui lira la note.
  student_id    text not null references teacher_students (id) on delete cascade,

  -- `numeric` et non `float` : une note est un nombre qu'on additionne et
  -- qu'on divise, et un demi-point perdu en virgule flottante se retrouve
  -- dans une moyenne que quelqu'un contestera.
  score         numeric(5, 2) not null check (score >= 0),

  comment       text check (comment is null or length(comment) <= 500),
  graded_at     timestamptz not null default now(),

  -- Une note par eleve et par devoir. Sans cet index, corriger une note
  -- creerait une seconde ligne et la moyenne compterait les deux.
  unique (assignment_id, student_id)
);

create index if not exists assignment_grades_eleve_idx
  on assignment_grades (student_id, graded_at desc);

-- --- Le bareme est tenu par la base ----------------------------------------
--
-- `score <= max_score` traverse deux tables, donc aucun `check` ne peut le
-- dire : il faut un declencheur.
--
-- Pourquoi pas seulement dans la route : une note au-dessus de son bareme
-- (22/20) ne se voit pas dans une liste, et se voit dans une moyenne — ou
-- elle est deja melangee aux autres. On refuse a l'ecriture, une fois.

create or replace function note_dans_le_bareme() returns trigger as $$
declare
  bareme integer;
begin
  select max_score into bareme from assignments where id = new.assignment_id;
  if bareme is null then
    raise exception 'Devoir introuvable.';
  end if;
  if new.score > bareme then
    raise exception 'Note % au-dessus du bareme de %.', new.score, bareme;
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

drop trigger if exists assignment_grades_bareme on assignment_grades;

create trigger assignment_grades_bareme
  before insert or update of score, assignment_id on assignment_grades
  for each row execute function note_dans_le_bareme();

-- Fermee aux trois roles, comme toute fonction `security definer` de ce
-- depot. Elle n'a pas a etre appelable : Postgres verifie le droit
-- d'execution **a la creation du declencheur**, pas a chaque declenchement.
-- Le declencheur continue donc de tourner, et personne ne peut l'appeler a
-- la main depuis le navigateur.
--
-- Trois lignes et non `from public, anon, authenticated` : c'est la forme
-- que `fonctions-fermees.test.ts` reconnait role par role, et une forme
-- condensee le laisserait vert sur deux roles ouverts.
revoke all on function note_dans_le_bareme() from public;
revoke all on function note_dans_le_bareme() from anon;
revoke all on function note_dans_le_bareme() from authenticated;

-- --- Partager un exercice dans le groupe de la classe -----------------------
--
-- `chat_messages` ne portait que du texte. Une piece jointe typee plutot
-- qu'un marqueur dans le corps : un marqueur se recopie a la main, se
-- faute de frappe, et finit par afficher un exercice qui n'existe pas.

alter table chat_messages
  add column if not exists assignment_id text
  references assignments (id) on delete set null;

create index if not exists chat_messages_assignment_idx
  on chat_messages (assignment_id)
  where assignment_id is not null;

-- --- Qui lit quoi ----------------------------------------------------------

alter table assignments       enable row level security;
alter table assignment_grades enable row level security;

-- Le professeur qui l'a ecrit, et les eleves de sa liste.
--
-- Les eleves y compris `ENDED` : un exercice qu'on a fait reste consultable
-- apres avoir quitte la classe. Le fermer le jour du depart effacerait le
-- travail de quelqu'un pour une raison administrative.
create policy assignments_lecture on assignments
  for select to authenticated
  using (
    teacher_id = my_teacher_id()
    or exists (
      select 1
        from teacher_students s
       where s.teacher_id = assignments.teacher_id
         and s.student_user_id = auth.uid()
    )
  );

create policy assignments_ecriture on assignments
  for all to authenticated
  using (teacher_id = my_teacher_id())
  with check (teacher_id = my_teacher_id());

-- La note : son auteur, et le compte par lequel l'eleve est joint.
--
-- **Pas de condition de statut a la lecture.** Une note deja donnee
-- appartient a l'eleve. La cacher le jour ou il quitte la classe serait une
-- perte silencieuse — exactement la forme de defaut que ce depot passe son
-- temps a corriger.
create policy assignment_grades_lecture on assignment_grades
  for select to authenticated
  using (
    exists (
      select 1
        from assignments a
       where a.id = assignment_grades.assignment_id
         and a.teacher_id = my_teacher_id()
    )
    or exists (
      select 1
        from teacher_students s
       where s.id = assignment_grades.student_id
         and s.student_user_id = auth.uid()
    )
  );

-- A l'ecriture, en revanche, la relation doit etre **vivante** : on ne note
-- pas quelqu'un qui a quitte la classe, et on ne note pas un eleve qui n'est
-- pas le sien.
create policy assignment_grades_ecriture on assignment_grades
  for all to authenticated
  using (
    exists (
      select 1
        from assignments a
       where a.id = assignment_grades.assignment_id
         and a.teacher_id = my_teacher_id()
    )
  )
  with check (
    exists (
      select 1
        from assignments a
       where a.id = assignment_grades.assignment_id
         and a.teacher_id = my_teacher_id()
    )
    and exists (
      select 1
        from teacher_students s
       where s.id = assignment_grades.student_id
         and s.teacher_id = my_teacher_id()
         and s.status <> 'ENDED'
    )
  );

-- --- Les droits ------------------------------------------------------------
--
-- Le role `authenticated` ne recoit rien par defaut dans ce projet : sans ces
-- lignes, RLS est correct et chaque requete rend quand meme « permission
-- denied for table ». Deux migrations s'y sont trompees (0037, 0044), et
-- `roles-appelants.test.ts` existe pour ca.

grant select, insert, update, delete on assignments       to authenticated;
grant select, insert, update, delete on assignment_grades to authenticated;

-- === Ce qui reste cote serveur, et n'est pas ici ========================
--
-- Cette migration pose la place ; les routes la remplissent.
--
--   * `POST /assignments` — un devoir ou un exercice. Doit refuser un
--     `EXERCISE` sans `exerciseKind`, et refuser les deux valeurs hors des
--     deux prevues : la contrainte de la base le ferait, mais en rendant une
--     erreur Postgres qu'aucun ecran ne sait lire.
--   * `GET /assignments` — ceux du professeur appelant.
--   * `PUT /assignments/:id/grades` — les notes d'un devoir, en une fois.
--     Une note par eleve, en `on conflict (assignment_id, student_id) do
--     update` : corriger une note est le geste courant, pas l'exception.
--   * `GET /students/grades` — la porte de la famille. Les notes des eleves
--     joints par le compte appelant, groupees par eleve, **avec leur
--     bareme** : un ecran qui affiche « 15 » sans « /20 » ne dit rien.
--   * `POST /chat/groups/:id/messages` doit accepter un `assignmentId`
--     facultatif, et verifier que l'exercice appartient bien a l'auteur du
--     message. Sans ce controle, un professeur pourrait coller l'exercice
--     d'un autre dans son groupe.
--
-- La moyenne se calcule **cote serveur**, en `sum(score) / sum(max_score)` —
-- et non en moyenne des notes. La difference n'est pas academique : deux
-- devoirs, 10/20 et 5/10, donnent 50 % dans un cas et 41,7 % dans l'autre si
-- l'on moyenne les pourcentages a la legere. Le telephone ne la calcule pas,
-- parce qu'il ne connait pas tous les devoirs.
--
-- === La decision qui reste ouverte =====================================
--
-- **Une ecole voit-elle les notes de ses professeurs ?** Non aujourd'hui, et
-- c'est un choix par defaut, pas une conclusion. Le cas existe — un
-- professeur sous `work_contracts` avec un etablissement — et deux lectures
-- se defendent : l'ecole paie et suit sa classe, ou bien une note entre un
-- professeur et une famille ne la concerne pas. Le defaut est le plus
-- restrictif, parce que l'ouvrir plus tard est une migration et le refermer
-- est une fuite deja faite.
