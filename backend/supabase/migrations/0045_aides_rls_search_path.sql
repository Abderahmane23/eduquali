-- Les quatre aides de RLS fixent leur `search_path` (24/10).
--
-- --- Ce qui a ete constate ------------------------------------------------
--
-- `fonctions-fermees.test.ts`, ecrite le 24/10, lit toutes les fonctions
-- `security definer` du depot et verifie deux choses : qu'elles sont fermees a
-- la cle publique, et qu'elles fixent leur `search_path`.
--
-- Treize le fixent. Quatre non, et ce sont les plus appelees de toute la
-- base — celles que **chaque politique RLS** evalue :
--
--     current_role_is(text)
--     my_teacher_id()
--     my_institution_id()
--     my_parent_id()
--
-- Elles datent de la migration 0002, ecrite avant que la regle ne soit prise.
-- Toutes celles venues depuis la suivent ; ces quatre-la sont restees.
--
-- --- Ce que cela risque, exactement ---------------------------------------
--
-- Une fonction `security definer` sans `search_path` resout ses noms de table
-- dans le chemin de **l'appelant**. Qui peut creer un schema et le placer
-- devant `public` peut donc lui faire lire une table a lui, avec les droits
-- du proprietaire — ici, `my_teacher_id()` rendrait l'identifiant de son
-- choix, et toutes les politiques qui s'en servent ouvriraient.
--
-- Ce n'est pas une porte ouverte aujourd'hui : depuis Postgres 15, `CREATE`
-- sur le schema `public` n'est plus accorde a `PUBLIC`, et Supabase ne
-- l'accorde ni a `anon` ni a `authenticated`. Il faudrait donc d'abord
-- obtenir ce droit.
--
-- C'est une **defense en profondeur**, et c'est la raison de la poser : ces
-- quatre fonctions sont le pivot de tout le cloisonnement du produit. Le jour
-- ou un role gagnerait `CREATE` sur un schema — une extension, un outil
-- d'administration, une erreur de console — la base entiere s'ouvrirait, et
-- rien dans le depot ne l'aurait signale.
--
-- --- Pourquoi `create or replace`, et non `alter function` ---------------
--
-- `alter function ... set search_path` suffirait et serait plus court. On
-- reecrit le corps pour que le depot porte la declaration complete : une
-- migration qui modifie une fonction sans montrer ce qu'elle devient oblige a
-- remonter deux fichiers pour savoir ce qu'on execute.
--
-- Le corps est **identique** a celui de 0002, a la ligne de `search_path`
-- pres. `create or replace` garde l'oid, donc les politiques qui les appellent
-- continuent de fonctionner sans etre touchees.

create or replace function current_role_is(target text) returns boolean as $$
  select exists (
    select 1 from profiles
    where id = auth.uid() and role = target and not suspended
  );
$$ language sql stable security definer set search_path = public;

create or replace function my_teacher_id() returns text as $$
  select id from teachers where user_id = auth.uid();
$$ language sql stable security definer set search_path = public;

create or replace function my_institution_id() returns text as $$
  select id from institutions where owner_id = auth.uid();
$$ language sql stable security definer set search_path = public;

create or replace function my_parent_id() returns text as $$
  select id from parents where user_id = auth.uid();
$$ language sql stable security definer set search_path = public;

-- --- Elles restent OUVERTES, et elles doivent le rester -------------------
--
-- Aucun `revoke` ici, contrairement a 0037 et 0044. Ces quatre-la sont
-- evaluees **a l'interieur** des politiques, par le role qui interroge : les
-- revoquer fermerait la base a tout le monde.
--
-- Elles sont d'ailleurs sans danger, et c'est la raison qui compte : chacune
-- derive de `auth.uid()` et ne prend aucun identifiant de compte en argument.
-- On ne peut pas leur demander les donnees de quelqu'un d'autre.
--
-- `fonctions-fermees.test.ts` porte cette exemption avec sa raison, et
-- verifie qu'elle ne survit pas aux fonctions qu'elle nomme.
