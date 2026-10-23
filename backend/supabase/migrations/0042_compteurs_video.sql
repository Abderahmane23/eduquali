-- Les compteurs d'une video, et ce qui compte comme une vue (23/10).
--
-- --- Ce qu'une vue vaut, et pourquoi il fallait le decider ----------------
--
-- Le lot 6 promet « 1 000 vues = 10 000 GNF » a un cours public. Cette
-- phrase n'avait aucune definition : ni table, ni colonne, ni regle. Un fil
-- qui defile aurait fabrique une vue par vignette traversee, donc des francs
-- payes pour des videos que personne n'a regardees.
--
-- La decision du 23/10 : **au moins trente secondes, une vue par personne et
-- par jour**. Les trente secondes tiennent dans une contrainte, l'unicite
-- dans la cle primaire. Ni l'une ni l'autre n'est une convention qu'un appel
-- oublie peut contourner.
--
-- --- Pourquoi des colonnes, alors que 0036 avait choisi une vue ----------
--
-- La migration 0036 compte les ventes par une vue SQL, et ce choix reste bon
-- la : il y a quelques achats par cours, et `course_purchases` est fermee par
-- RLS — une vue appartenant au schema compte ce que l'appelant ne peut pas
-- lire.
--
-- Les vues d'un cours, elles, se comptent en milliers, et c'est le fil qui
-- les trie a chaque ouverture. Un `count(*)` sur des millions de lignes a
-- chaque defilement est la mauvaise forme ; un compteur l'est aussi, mais
-- seulement si on le laisse deriver — d'ou les declencheurs plus bas, qui le
-- tiennent a jour depuis la source plutot que depuis un appel.
--
-- Et `share_count` n'a pas de source : un partage quitte l'application. Il
-- n'y a rien a dedupliquer contre, et consigner qui a partage quoi a qui
-- serait une surveillance sans contrepartie.

alter table video_courses
  add column if not exists view_count integer not null default 0
    check (view_count >= 0),
  add column if not exists like_count integer not null default 0
    check (like_count >= 0),
  add column if not exists share_count integer not null default 0
    check (share_count >= 0),
  add column if not exists comment_count integer not null default 0
    check (comment_count >= 0);

comment on column video_courses.view_count is
  'Les vues comptees : au moins trente secondes, une par personne et par jour. Tenue par declencheur depuis course_views.';
comment on column video_courses.like_count is
  'Tenue par declencheur depuis course_likes, ou l''unicite est une cle primaire.';
comment on column video_courses.share_count is
  'Le seul compteur sans source : un partage quitte l''application, et on ne consigne pas qui partage a qui.';
comment on column video_courses.comment_count is
  'Les questions de tous les chapitres du cours, tenue par declencheur depuis course_comments.';

-- --- Une vue -------------------------------------------------------------
--
-- La cle primaire porte la regle : `(cours, personne, jour)`. Une deuxieme
-- lecture le meme jour ne leve pas, elle ne compte pas — c'est
-- `on conflict do nothing` cote appelant, et le compteur ne bouge pas.
--
-- Le jour est en UTC, et Conakry est sur UTC : la frontiere de journee de la
-- base est donc celle de la personne qui regarde. C'est une chance, pas une
-- approximation — le jour ou le produit servira un autre fuseau, cette ligne
-- devra changer et ce commentaire est la pour le dire.
create table if not exists course_views (
  course_id  text not null references video_courses (id) on delete cascade,
  viewer_id  uuid not null references profiles (id) on delete cascade,
  viewed_on  date not null default (now() at time zone 'UTC')::date,
  -- Combien de secondes ont ete lues quand la vue a ete comptee. Garde parce
  -- qu'un desaccord sur le paiement se tranche avec ce chiffre, pas avec une
  -- croyance sur ce que le client envoyait a l'epoque.
  seconds    integer not null check (seconds >= 30),
  created_at timestamptz not null default now(),
  primary key (course_id, viewer_id, viewed_on)
);

-- Le fil et la fiche demandent « combien de vues ce cours a-t-il eu », pas
-- « qu'a regarde cette personne ». L'index suit la question posee.
create index if not exists course_views_cours_idx
  on course_views (course_id, viewed_on);

-- --- Un j'aime -----------------------------------------------------------
--
-- Pas de colonne `active` ni de ligne gardee apres un retrait : un j'aime
-- retire est une ligne supprimee. Un drapeau aurait demande de penser a le
-- filtrer dans chaque compte, et un compte qui l'oublie ne leve rien.
create table if not exists course_likes (
  course_id  text not null references video_courses (id) on delete cascade,
  user_id    uuid not null references profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (course_id, user_id)
);

-- --- Qui voit quoi -------------------------------------------------------
--
-- Les deux tables disent ce qu'une personne regarde et ce qu'elle aime. Ce
-- sont souvent des enfants. Chacun ne lit donc que ses propres lignes, et
-- les totaux passent par les colonnes de `video_courses`, dont la vitrine est
-- deja publique (politique « cours : la vitrine est publique », 0007).
--
-- Un professeur ne voit pas qui a regarde son cours, et c'est voulu : il a
-- besoin du combien pour etre paye, pas du qui.
alter table course_views enable row level security;
alter table course_likes enable row level security;

create policy "vue : chacun les siennes" on course_views
  for select using (viewer_id = auth.uid());

create policy "j aime : chacun les siens" on course_likes
  for select using (user_id = auth.uid());

-- Aucune politique d'ecriture, ni sur l'une ni sur l'autre : tout passe par
-- le Worker.
--
-- Pour les vues, c'est la seule facon de tenir la regle — un client qui
-- insererait lui-meme choisirait son propre `seconds`, et la contrainte
-- `>= 30` ne garderait plus qu'un nombre, pas un fait.
--
-- Pour les j'aime, rien ne l'imposait : l'unicite tient dans la cle primaire
-- et `auth.uid()` dit qui retire. Mais un j'aime pose par le Worker et retire
-- par le client seraient deux chemins pour une bascule, et c'est le genre
-- d'asymetrie dont on decouvre les consequences six mois plus tard.

-- --- Les compteurs suivent leur source -----------------------------------
--
-- Un `update ... set x = x + 1` dans le Worker aurait suffi, puisqu'il est le
-- seul ecrivain. Il ne suffit pas pour ce qui arrive sans lui : un cours
-- supprime, un compte ferme, et les lignes partent en cascade sans qu'aucun
-- appel ne passe. Les compteurs resteraient alors au-dessus de leur source,
-- pour toujours, et personne ne le verrait — un nombre trop grand se lit
-- comme un succes.
--
-- Un declencheur compte ce qui est arrive, pas ce qu'on a pense a signaler.

create or replace function compter_vue() returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  update video_courses
     set view_count = view_count + 1
   where id = new.course_id;
  return new;
end;
$$;

create or replace function compter_j_aime() returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update video_courses
       set like_count = like_count + 1
     where id = new.course_id;
    return new;
  end if;
  -- `greatest` et non une soustraction nue : la contrainte `>= 0` ferait
  -- echouer la suppression d'un j'aime si le compteur avait deja derive, et
  -- le retrait serait alors impossible — on garderait un j'aime qu'on a
  -- demande a retirer.
  update video_courses
     set like_count = greatest(like_count - 1, 0)
   where id = old.course_id;
  return old;
end;
$$;

create or replace function compter_question() returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  cours text;
begin
  -- Les questions pendent d'un chapitre, pas du cours : `course_of_item`
  -- (0010) fait le chemin.
  cours := course_of_item(coalesce(new.item_id, old.item_id));
  if cours is null then
    return coalesce(new, old);
  end if;

  if tg_op = 'INSERT' then
    update video_courses
       set comment_count = comment_count + 1
     where id = cours;
    return new;
  end if;
  update video_courses
     set comment_count = greatest(comment_count - 1, 0)
   where id = cours;
  return old;
end;
$$;

-- --- Le partage, qui n'a pas de source ----------------------------------
--
-- Une fonction, et non un `update` depuis le Worker : l'increment doit etre
-- atomique. `share_count = share_count + 1` lu puis ecrit cote Worker
-- compterait un seul partage sur deux simultanes — la regle 4.3 des
-- conventions, et le genre de perte qu'on ne constate jamais parce que le
-- nombre monte quand meme.
--
-- Elle rend le total obtenu, ou NULL si le cours n'existe pas : le Worker
-- distingue ainsi un 404 d'un partage compte, sans une lecture de plus.
create or replace function compter_partage(cours text) returns integer
  language sql
  security definer
  set search_path = public
as $$
  update video_courses
     set share_count = share_count + 1
   where id = cours
  returning share_count;
$$;

-- La regle de 0037 : une fonction `security definer` se revoque d'abord, et
-- s'accorde ensuite.
--
-- Les trois compteurs de declencheur ne s'appellent jamais a la main — un
-- declencheur les execute avec les droits de leur proprietaire — donc
-- personne n'a besoin du droit d'execution.
--
-- `compter_partage`, lui, a UN appelant : le Worker, et lui seul. Ouverte,
-- elle laisserait n'importe qui gonfler le compteur de partages de
-- n'importe quel cours depuis le navigateur, avec la seule cle publique — et
-- ce compteur nourrit le classement.
revoke all on function compter_vue() from public;
revoke all on function compter_j_aime() from public;
revoke all on function compter_question() from public;
revoke all on function compter_partage(text) from public;
grant execute on function compter_partage(text) to service_role;

drop trigger if exists course_views_compte on course_views;
create trigger course_views_compte
  after insert on course_views
  for each row execute function compter_vue();

drop trigger if exists course_likes_compte on course_likes;
create trigger course_likes_compte
  after insert or delete on course_likes
  for each row execute function compter_j_aime();

drop trigger if exists course_comments_compte on course_comments;
create trigger course_comments_compte
  after insert or delete on course_comments
  for each row execute function compter_question();

-- --- Remettre les compteurs sur leur source ------------------------------
--
-- Les questions existent depuis la migration 0010 : les cours qui en portent
-- deja afficheraient zero. Ce bloc est idempotent, et c'est ce qui permet de
-- rejouer le fichier si un declencheur a manque quelque chose.
update video_courses v
   set comment_count = coalesce(q.n, 0)
  from (
    select course_of_item(c.item_id) as course_id, count(*)::integer as n
      from course_comments c
     group by course_of_item(c.item_id)
  ) q
 where q.course_id = v.id
   and v.comment_count <> coalesce(q.n, 0);

-- --- Le classement : la popularite en second rang ------------------------
--
-- La reserve du lot 6 se verifie d'elle-meme si on classe par vues : le
-- premier est vu parce qu'il est premier, donc il reste premier. Deux
-- garde-fous, et ils vivent dans le Worker parce que la pertinence (matiere,
-- classe, ce que la famille suit) n'est pas une colonne :
--
--   1. la popularite n'intervient qu'a egalite de pertinence ;
--   2. un cours de moins de sept jours entre en premiere page sans
--      compteurs — sinon un cours neuf n'a aucune facon d'obtenir sa
--      premiere vue.
--
-- Ici, seulement l'index qui rend ce tri possible sans parcourir la table.
create index if not exists video_courses_populaire_idx
  on video_courses (status, view_count desc, created_at desc)
  where status = 'PUBLISHED';
