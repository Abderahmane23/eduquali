-- ===========================================================================
-- Le role et les badges ne se declarent pas depuis un client
-- ===========================================================================
--
-- --- Ce qui etait ouvert, et depuis quand --------------------------------
--
-- Revue de securite du 12/12. Deux chemins, tous deux exploitables avec la
-- seule cle `anon` -- celle qui voyage dans l'APK et se lit dans le paquet du
-- site. Le depot avait diagnostique les deux par ecrit et pose la garde a
-- l'etage au-dessus : dans le Worker, ou dans la liste de colonnes de
-- `/sync/push`. Un client qui parle directement a PostgREST ne passe ni par
-- l'un ni par l'autre.
--
-- **1. Un compte neuf se declarait `ADMIN`.** La policy d'insertion de
-- `profiles` (0002, ligne 74) ne contraint que `id` :
--
--     for insert with check (id = auth.uid())
--
-- et `profiles_guard_role` (0004, ligne 167) est `before update` seul. Le
-- seul trigger d'insertion est `profiles_bienvenue` (0023), qui credite des
-- points. Donc : `auth.signUp` cote client, puis un `POST` direct sur
-- `/rest/v1/profiles` portant `role = 'ADMIN'`. La contrainte de colonne
-- accepte la valeur, rien ne la relit, et `POST /account` la **preserve**
-- (`existant?.role ?? entree.role`). De la, `operateurOf()` ouvre
-- `/supervision/*` et `/operations/*`, qui lisent sous la cle de service les
-- listes nominatives d'eleves, de professeurs et d'etablissements.
--
-- **2. N'importe qui se decernait « identite verifiee ».** La policy de la
-- fiche professeur (0002, ligne 81) :
--
--     for all using (user_id = auth.uid()) with check (user_id = auth.uid())
--
-- ne regarde pas `profiles.role`, et aucun trigger ni `revoke` ne protege
-- `identity_status`, `diploma_status` ni `boosted_until`. Or
-- `teacher_public_profiles` expose les deux premieres et le classement lit la
-- troisieme. Un inconnu apparaissait donc, aux familles qui cherchent un
-- repetiteur pour leur enfant, comme **identite et diplome verifies, en tete
-- de liste**. C'est un badge de confiance forge, et c'est la raison pour
-- laquelle cette migration passe avant tout le reste.
--
-- Creer la fiche suffisait aussi a franchir `teacherIdOf()`, donc a obtenir
-- les routes professeur -- dont celle qui rattache un eleve par son numero,
-- et resout un numero a neuf chiffres en identifiant de compte.
--
-- Meme chose sur `institutions.verification_status` : une fausse ecole
-- verifiee au catalogue.
--
-- --- Pourquoi un trigger, et non un `revoke` de colonne ------------------
--
-- Une policy ne sait pas restreindre une colonne : elle juge une ligne. Et un
-- `revoke` au niveau colonne ne retire pas un privilege detenu au niveau
-- table -- ce que 0004 esperait ligne 151, et qui n'a probablement jamais
-- tenu, puisque Supabase accorde `all` sur les tables de `public`. La garde
-- qui tient vraiment est le trigger, et c'est donc celui-la qu'on pose, sur
-- `insert` **et** `update`.
--
-- --- Ce que cette migration ne ferme pas --------------------------------
--
-- L'inscription du site insere elle-meme `profiles` puis `teachers` avec la
-- cle `anon` : ces deux policies doivent rester ouvertes a leur titulaire.
-- On garde donc l'insertion et on borne ce qu'elle peut y ecrire. Le jour ou
-- le site passera par `POST /account` comme le telephone, les deux policies
-- pourront disparaitre.
-- ===========================================================================

-- --- 1. `profiles` : le role a l'insertion -------------------------------

drop policy if exists "profil : creation de soi" on profiles;

-- `role` borne aux trois roles reels : `ADMIN` n'est pas une valeur qu'un
-- client propose. Les deux drapeaux de back-office non plus.
create policy "profil : creation de soi" on profiles
  for insert to authenticated
  with check (
    id = auth.uid()
    and role in ('TEACHER', 'INSTITUTION', 'STUDENT')
    and not suspended
    and not phone_verified
  );

create or replace function profiles_guard() returns trigger as $$
begin
  if tg_op = 'INSERT' then
    -- La policy le dit deja ; le trigger le redit, parce qu'un GRANT
    -- reintroduit par erreur ou une policy reecrite ne doit pas suffire a
    -- rouvrir la porte du back-office.
    if new.role = 'ADMIN' then
      raise exception 'Le role ADMIN ne se pose pas depuis le client.';
    end if;
    if new.suspended or new.phone_verified then
      raise exception 'Suspension et verification relevent du back-office.';
    end if;
    return new;
  end if;

  if new.role is distinct from old.role then
    raise exception 'Le role d''un compte ne se change pas depuis le client.';
  end if;
  if new.suspended is distinct from old.suspended then
    raise exception 'La suspension d''un compte releve du back-office.';
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

-- `before insert or update` : c'est tout le correctif. Le `when` laisse
-- passer la cle de service, qui est le back-office et les semences.
drop trigger if exists profiles_guard_role on profiles;
create trigger profiles_guard_role
  before insert or update on profiles
  for each row
  when (current_setting('request.jwt.claim.role', true) is distinct from 'service_role')
  execute function profiles_guard();

-- --- 2. `teachers` : la fiche, et ses colonnes de confiance --------------

drop policy if exists "enseignant : gestion de sa fiche" on teachers;

-- Sa fiche, et seulement si son profil dit qu'il est professeur. Sans cette
-- seconde condition, un compte eleve se creait une fiche et franchissait
-- `teacherIdOf()`.
create policy "enseignant : gestion de sa fiche" on teachers
  for all to authenticated
  using (user_id = auth.uid() and current_role_is('TEACHER'))
  with check (user_id = auth.uid() and current_role_is('TEACHER'));

create or replace function teachers_guard() returns trigger as $$
begin
  if tg_op = 'INSERT' then
    if new.identity_status is distinct from 'NONE'
       or new.diploma_status is distinct from 'NONE'
       or new.boosted_until is not null then
      raise exception
        'Verification et Visibilite+ se posent en back-office, pas a la creation.';
    end if;
    return new;
  end if;

  if new.identity_status is distinct from old.identity_status
     or new.diploma_status is distinct from old.diploma_status
     or new.boosted_until is distinct from old.boosted_until then
    raise exception
      'Verification et Visibilite+ ne se declarent pas depuis le client.';
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

drop trigger if exists teachers_guard_confiance on teachers;
create trigger teachers_guard_confiance
  before insert or update on teachers
  for each row
  when (current_setting('request.jwt.claim.role', true) is distinct from 'service_role')
  execute function teachers_guard();

-- --- 3. `institutions` : le statut de verification ----------------------

create or replace function institutions_guard() returns trigger as $$
begin
  if tg_op = 'INSERT' then
    if new.verification_status is distinct from 'PENDING' then
      raise exception
        'La verification d''un etablissement se pose en back-office.';
    end if;
    return new;
  end if;

  if new.verification_status is distinct from old.verification_status then
    raise exception
      'La verification d''un etablissement ne se declare pas depuis le client.';
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

drop trigger if exists institutions_guard_verification on institutions;
create trigger institutions_guard_verification
  before insert or update on institutions
  for each row
  when (current_setting('request.jwt.claim.role', true) is distinct from 'service_role')
  execute function institutions_guard();

-- --- 4. `test_questions_public` : une vue `definer` oubliee -------------
--
-- La policy de `test_questions` est `for select using (false)` (0002, ligne
-- 43) : la banque de questions est fermee, et c'est assume. Mais la vue de
-- 0001 ligne 208 n'a jamais recu `security_invoker = true` -- la seule des
-- huit vues du schema dont l'option ne soit ni posee ni discutee. Le defaut
-- de PostgreSQL est `false` : elle s'execute avec les droits de son
-- proprietaire et traverse la RLS, et Supabase accorde `select` a `anon` sur
-- toute vue neuve de `public`. Un `GET` suffisait a tirer la banque entiere.
--
-- Elle n'est servie que par le Worker, sous la cle de service. On la ferme
-- aux deux roles clients plutot que de poser `security_invoker`, qui la
-- rendrait vide pour tout le monde y compris le Worker.

revoke all on test_questions_public from anon;
revoke all on test_questions_public from authenticated;

-- --- 5. Les gardes sont fermees a tout le monde -------------------------
--
-- Elles ne sont appelees que par leurs triggers, et un trigger s'execute
-- sans passer par les privileges de l'appelant.

revoke all on function profiles_guard() from public;
revoke all on function profiles_guard() from anon;
revoke all on function profiles_guard() from authenticated;
revoke all on function teachers_guard() from public;
revoke all on function teachers_guard() from anon;
revoke all on function teachers_guard() from authenticated;
revoke all on function institutions_guard() from public;
revoke all on function institutions_guard() from anon;
revoke all on function institutions_guard() from authenticated;

comment on function teachers_guard() is
  'Les colonnes de confiance d''une fiche professeur -- identite, diplome, '
  'Visibilite+ -- ne se posent que sous la cle de service. Un badge forge '
  's''affiche aux familles comme un badge verifie.';

comment on function institutions_guard() is
  'Le statut de verification d''un etablissement ne se declare pas depuis '
  'un client.';
