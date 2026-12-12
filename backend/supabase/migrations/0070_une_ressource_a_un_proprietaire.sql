-- A1 : le modele Video/Ressource -- matiere, chapitre, titre, niveau,
-- description, fichiers, proprietaire, prix facultatif.
--
-- Demande du 07/12. Ce qui existait portait presque tout, mais au mauvais
-- niveau : `video_courses` tient la matiere, le niveau, le prix et l'auteur,
-- et `course_items` ne tient que le titre et le fichier. Une ressource ne
-- pouvait donc pas exister sans un cours autour d'elle.
--
-- A4 demande justement l'inverse : « rattacher PLUSIEURS ressources a une
-- seance, avec ordre ». On rattache ce qui existe deja ; il faut donc qu'une
-- ressource puisse vivre seule, dans la bibliotheque de son auteur.
--
-- ===========================================================================
-- Le piege, trouve avant d'ecrire : la RLS passait par le chapitre
-- ===========================================================================
--
-- Les deux politiques de `course_items` (migration 0010) walkent
-- `chapter_id -> course_chapters -> video_courses -> teacher_id`. Rendre
-- `chapter_id` nullable sans y toucher aurait rendu toute ressource de
-- bibliotheque **invisible a son propre auteur** : `exists(...)` est faux
-- quand la jointure ne rend aucune ligne, donc ni lecture ni ecriture.
--
-- Et rien ne l'aurait signale. La ligne existe, l'ecran la demande, le
-- serveur rend zero ligne : « aucune ressource », pour quelqu'un qui vient
-- d'en deposer une.
--
-- Les politiques sont donc refaites sur `owner_teacher_id`, qui est la vraie
-- reponse a « a qui est-ce ». C'est aussi moins cher : une comparaison au
-- lieu d'une jointure a trois tables sur chaque ligne lue.
--
-- ===========================================================================
-- Une asymetrie assumee : 1-N pour un chapitre, N-N pour une seance
-- ===========================================================================
--
-- `chapter_id` reste une colonne : une ressource appartient a un chapitre, ou
-- a aucun. Les seances passent par une table de liaison, parce qu'une meme
-- ressource sert a deux seances -- le cours du mardi et la revision du
-- samedi.
--
-- On pourrait tout passer en liaison, et ce serait plus regulier. Ce serait
-- aussi reecrire chaque requete qui lit `course_items.chapter_id`, c'est-a-dire
-- le lecteur, le formulaire, la vitrine et la purge hors ligne. L'asymetrie
-- coute un commentaire ; l'uniformite couterait une reecriture a l'aveugle.

-- --- 1. Le proprietaire ----------------------------------------------------
--
-- Ajoutee nullable, remplie depuis la chaine existante, puis rendue
-- obligatoire. Dans cet ordre : `add column not null` sans defaut echoue sur
-- une table qui a des lignes.

alter table course_items
  add column if not exists owner_teacher_id text
    references teachers (id) on delete cascade;

update course_items ci
   set owner_teacher_id = v.teacher_id
  from course_chapters ch
  join video_courses v on v.id = ch.course_id
 where ch.id = ci.chapter_id
   and ci.owner_teacher_id is null;

-- A ce stade `chapter_id` est encore `not null`, donc chaque ligne a trouve
-- son auteur. S'il en restait une sans, c'est que la base porte un element
-- orphelin : on le dirait plutot que de poser une contrainte qui echoue au
-- milieu de la migration.
do $$
declare
  orphelins integer;
begin
  select count(*) into orphelins
    from course_items where owner_teacher_id is null;
  if orphelins > 0 then
    raise exception
      'A1 : % element(s) de cours sans auteur retrouvable. '
      'Verifiez course_items.chapter_id avant de poser la contrainte.',
      orphelins;
  end if;
end $$;

alter table course_items
  alter column owner_teacher_id set not null;

create index if not exists course_items_owner_idx
  on course_items (owner_teacher_id, created_at desc);

-- --- 2. Ce que A1 demande en plus ------------------------------------------

alter table course_items
  -- A3 : « titre/matiere/description obligatoires ». Obligatoire a la
  -- SAISIE, pas en base : les elements deja deposes n'en ont pas, et leur
  -- imposer une valeur voudrait dire en inventer une.
  add column if not exists description text,

  -- La matiere et le niveau de la ressource elle-meme. Ils vivaient sur le
  -- cours : une ressource de bibliotheque n'a pas de cours.
  add column if not exists subject_id text
    references subjects (id) on delete set null,
  add column if not exists level_id text
    references levels (id) on delete set null,

  -- « Prix facultatif ». Nul veut dire « ne se vend pas separement » -- la
  -- ressource suit alors le prix de son cours. Zero voudrait dire « gratuit »,
  -- ce qui n'est pas la meme chose.
  add column if not exists price integer
    check (price is null or price >= 0);

-- Le chapitre devient facultatif : c'est ce qui permet la bibliotheque.
alter table course_items
  alter column chapter_id drop not null;

-- --- 3. A4 : les ressources d'une seance -----------------------------------

create table if not exists session_resources (
  id          text primary key default gen_random_uuid()::text,

  session_id  text not null references live_sessions (id) on delete cascade,
  item_id     text not null references course_items (id) on delete cascade,

  -- « avec ordre ». Le professeur decide de la suite : l'enonce avant le
  -- corrige, et non l'ordre de depot.
  position    integer not null default 0,

  created_at  timestamptz not null default now(),

  -- Une ressource ne se rattache pas deux fois a la meme seance. Sans cette
  -- contrainte, un double appui en ajoute deux et la liste les affiche
  -- toutes les deux.
  unique (session_id, item_id)
);

create index if not exists session_resources_session_idx
  on session_resources (session_id, position);

-- --- 3 bis. A2 : l'etat d'un envoi en parties ----------------------------
--
-- Le depot passait par une adresse presignee et un seul `PUT` : une coupure a
-- 90 % perd les 90 %. Un envoi en parties reprend, mais il faut se souvenir
-- de deux choses entre deux tentatives : l'identifiant de l'envoi, et
-- l'etiquette de chaque partie confirmee.
--
-- ===========================================================================
-- Pourquoi au serveur, et pas dans le telephone
-- ===========================================================================
--
-- Les etiquettes sont ce qui permet de recoller. Gardees dans le telephone,
-- une reinstallation les perd : les parties sont chez l'hebergeur, payees, et
-- plus personne ne peut les assembler -- il faudrait tout renvoyer.
--
-- Au serveur, la reprise marche depuis n'importe quel appareil. C'est le cas
-- courant ici : un professeur depose depuis le telephone de l'ecole, puis
-- finit depuis le sien.

alter table course_items
  -- L'identifiant rendu par R2 a l'ouverture. Nul quand l'envoi est fini ou
  -- n'a pas commence : une valeur presente veut dire « un envoi est en
  -- cours », et c'est ce qui distingue une reprise d'un depot neuf.
  add column if not exists upload_id text,

  -- Le poids annonce par le client. Il decide du nombre de parties, donc de
  -- ce que la reprise doit refaire.
  add column if not exists upload_bytes integer
    check (upload_bytes is null or upload_bytes >= 0);

create table if not exists course_item_parts (
  item_id     text not null references course_items (id) on delete cascade,
  part_number integer not null check (part_number >= 1),

  -- L'etiquette, guillemets compris. R2 les rend dans l'en-tete `ETag` et les
  -- veut dans le corps du recollage : les retirer -- reflexe naturel en
  -- lisant un en-tete -- fait echouer sur `InvalidPart`, apres que tout est
  -- envoye.
  etag        text not null,

  created_at  timestamptz not null default now(),

  -- Une partie confirmee deux fois remplacerait son etiquette, et la seconde
  -- est la bonne : R2 accepte de renvoyer une partie, et c'est ce que fait
  -- une reprise quand elle doute. La cle primaire rend l'ecriture idempotente.
  primary key (item_id, part_number)
);

alter table course_item_parts enable row level security;

-- Seul l'auteur de la ressource compose son envoi. Personne d'autre n'a de
-- raison de lire ces lignes : elles ne portent rien d'autre que des
-- etiquettes, mais elles permettraient de recoller un fichier qu'on ne
-- possede pas.
create policy "parties : son auteur et lui seul" on course_item_parts
  for all using (
    exists (
      select 1 from course_items ci
      where ci.id = item_id and ci.owner_teacher_id = my_teacher_id()
    )
  )
  with check (
    exists (
      select 1 from course_items ci
      where ci.id = item_id and ci.owner_teacher_id = my_teacher_id()
    )
  );

comment on table course_item_parts is
  'A2 : les parties confirmees d''un envoi, pour reprendre apres une coupure. '
  'Au serveur et non dans le telephone : une reinstallation perdrait les '
  'etiquettes, et les parties deja payees deviendraient inassemblables.';

comment on column course_items.upload_id is
  'A2 : l''envoi en cours chez R2. Nul = aucun envoi en cours.';

-- --- 4. Les politiques, refaites sur le proprietaire -----------------------

drop policy if exists "element : l auteur et les acheteurs" on course_items;
drop policy if exists "element : son auteur le gere" on course_items;

-- La lecture : trois chemins, et ils sont tous les trois necessaires.
create policy "element : l auteur, les acheteurs, les inscrits" on course_items
  for select using (
    -- Son auteur, toujours. C'est ce chemin qui manquait pour une ressource
    -- de bibliotheque.
    owner_teacher_id = my_teacher_id()

    -- Celui qui a achete le cours dont elle fait partie.
    or exists (
      select 1 from course_chapters ch
      join video_courses v on v.id = ch.course_id
      where ch.id = chapter_id and has_bought_course(v.id)
    )

    -- Celui qui est inscrit a une seance ou elle est posee (A4). Sans ce
    -- chemin, rattacher une ressource a une seance ne la montrerait a
    -- personne : le professeur la verrait, les eleves non.
    or exists (
      select 1 from session_resources sr
      join session_enrolments se on se.session_id = sr.session_id
      where sr.item_id = course_items.id
        and se.status = 'CONFIRMED'
        -- `my_student_id()` et non une jointure sur `students` : la
        -- colonne `user_id` y est un `uuid`, et la comparer a
        -- `auth.uid()::text` aurait echoue a la pose de la politique.
        --
        -- ⚠ Et `student_id`, non `parent_id` : la colonne a change de nom
        -- le jour ou `parents` est devenue `students`. `my_parent_id()`
        -- survit en alias, ce qui rend le predicat fautif d'apparence
        -- juste — la fonction existe, la colonne non.
        and se.student_id = my_student_id()
    )
  );

-- L'ecriture : son auteur, et lui seul.
create policy "element : son auteur le gere" on course_items
  for all using (owner_teacher_id = my_teacher_id())
  with check (owner_teacher_id = my_teacher_id());

alter table session_resources enable row level security;

-- Le professeur de la seance la compose ; l'inscrit la lit.
create policy "ressource de seance : le professeur compose" on session_resources
  for all using (
    exists (
      select 1 from live_sessions ls
      join live_courses lc on lc.id = ls.live_course_id
      where ls.id = session_id and lc.teacher_id = my_teacher_id()
    )
  )
  with check (
    exists (
      select 1 from live_sessions ls
      join live_courses lc on lc.id = ls.live_course_id
      where ls.id = session_id and lc.teacher_id = my_teacher_id()
    )
  );

create policy "ressource de seance : l inscrit la lit" on session_resources
  for select using (
    exists (
      select 1 from session_enrolments se
      where se.session_id = session_resources.session_id
        and se.status = 'CONFIRMED'
        and se.student_id = my_student_id()
    )
  );

-- --- 5. Ce qui lisait l'ancienne chaine ------------------------------------
--
-- `course_of_item` walke encore `chapter_id`, et c'est juste : elle repond
-- « de quel cours vient cet element », et une ressource de bibliotheque ne
-- vient d'aucun. Elle rend alors nul, ce que ses appelants traitent deja --
-- ils la comparent a un identifiant de cours.

comment on column course_items.owner_teacher_id is
  'A qui est la ressource. Obligatoire : c''est ce qui permet a une ressource '
  'de vivre hors d''un cours, et c''est sur cette colonne que la RLS decide.';

comment on column course_items.chapter_id is
  'Le chapitre, ou nul pour une ressource de bibliotheque. Facultatif depuis '
  '0070 (A1).';

comment on column course_items.price is
  'Prix de la ressource seule, en GNF. Nul = ne se vend pas separement, elle '
  'suit le prix de son cours. Zero voudrait dire gratuit, ce qui differe.';

comment on table session_resources is
  'A4 : les ressources posees sur une seance, dans l''ordre voulu par le '
  'professeur. Une liaison et non une colonne, parce qu''une meme ressource '
  'sert a deux seances.';
