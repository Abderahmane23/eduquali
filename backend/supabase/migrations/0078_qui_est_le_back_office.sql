-- ===========================================================================
-- Qui est le back-office, et ce qu'un compte ne s'ecrit pas a lui-meme
-- ===========================================================================
--
-- Deux defauts, dont le premier est le mien.
--
-- --- 1. Les gardes ne reconnaissaient pas la cle de service --------------
--
-- Quatre triggers laissent passer le back-office par la meme clause :
--
--     when (current_setting('request.jwt.claim.role', true)
--             is distinct from 'service_role')
--
-- — celui de 0004 sur `profiles`, et les trois de 0072. Mesure le 14/12, en
-- appelant une fonction par PostgREST avec la cle de service :
--
--     { "ancien_reglage": null, "role_dans_les_claims": "service_role" }
--
-- PostgREST ne pose plus `request.jwt.claim.role` sur ce projet. Il pose
-- `request.jwt.claims`, un objet JSON, et le role y est bien. L'ancien
-- reglage vaut donc `null` pour TOUT LE MONDE, cle de service comprise, et
-- `null is distinct from 'service_role'` est vrai : **les gardes se
-- declenchaient pour le back-office comme pour un client**.
--
-- Ce que cela cassait, en production :
--
--   * `PATCH /supervision/comptes/:id` ne pouvait suspendre personne — le
--     garde de 0004 repondait « La suspension d'un compte releve du
--     back-office » au back-office lui-meme. La route n'a jamais marche ;
--   * depuis 0072, plus rien ne pouvait poser `identity_status`,
--     `diploma_status`, `boosted_until` ni `verification_status` : les deux
--     scripts de semence auraient echoue, et la future verification des
--     pieces aussi.
--
-- Pourquoi personne ne l'a vu, moi compris : 0064 et mes sondes de 0072
-- traversaient le garde en posant l'ancien reglage **a la main**
-- (`set local request.jwt.claim.role = 'service_role'`). Le garde s'ouvrait
-- donc dans la sonde et pas dans le trafic reel. Une sonde qui fabrique la
-- condition qu'elle verifie ne verifie rien.
--
-- Les deux formes sont lues desormais, en un seul endroit. L'ancienne reste
-- reconnue : c'est par elle que 0064 passe, et que l'editeur SQL du tableau
-- de bord se declare — une session directe n'a pas de jeton du tout.
--
-- --- 2. Un compte s'ecrivait sa formule, et sa date de naissance ---------
--
-- La policy de mise a jour de `profiles` est `using (id = auth.uid())`, sans
-- restriction de colonne, et `profiles_guard` ne tenait que `role` et
-- `suspended`. Donc, avec la seule cle publique :
--
--     PATCH /rest/v1/profiles?id=eq.<soi>
--     { "plan": "MASTER", "plan_renews_at": "2099-01-01" }
--
-- — une formule Illimite gratuite. Le commentaire de 0034 se croyait
-- protege : « sans `plan_renews_at` dans le futur, elle ne donne aucun droit
-- : sinon il suffirait de l'ecrire ». Les deux colonnes sont sur la meme
-- ligne, sous la meme policy : il suffisait d'ecrire les deux.
--
-- Et `created_at` de meme : le remettre a aujourd'hui rouvre soixante jours
-- d'essai, autant de fois qu'on veut. C'est exploitable des maintenant, avant
-- meme qu'une formule soit vendue.
--
-- Aucun client n'ecrit ces colonnes legitimement — verifie : le site ne met
-- jamais `profiles` a jour, et la synchronisation refuse l'entite `user`.
-- ===========================================================================

-- --- Qui appelle ? --------------------------------------------------------

create or replace function appelant_de_service()
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select coalesce(
    -- L'ancienne forme : 0064, l'editeur SQL, et tout ce qui se declare a la
    -- main dans une session directe.
    nullif(current_setting('request.jwt.claim.role', true), ''),
    -- La forme que PostgREST pose reellement sur ce projet.
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'
  ) is not distinct from 'service_role';
$$;

comment on function appelant_de_service() is
  'Vrai quand la requete porte la cle de service. Lit les DEUX formes du '
  'reglage : PostgREST ne pose plus `request.jwt.claim.role` ici, seulement '
  '`request.jwt.claims`. Un garde qui ne lisait que l''ancienne prenait le '
  'back-office pour un client.';

-- Pas `security definer` : elle ne lit que des reglages de session, et doit
-- pouvoir etre evaluee dans la clause `when` de n'importe quel role.
revoke all on function appelant_de_service() from public;
grant execute on function appelant_de_service() to anon, authenticated, service_role;

-- --- Le garde des profils, complete --------------------------------------

create or replace function profiles_guard() returns trigger as $$
begin
  if tg_op = 'INSERT' then
    if new.role = 'ADMIN' then
      raise exception 'Le role ADMIN ne se pose pas depuis le client.';
    end if;
    if new.suspended or new.phone_verified then
      raise exception 'Suspension et verification relevent du back-office.';
    end if;
    -- Un compte nait gratuit : la formule vient d'un paiement constate.
    if (new.plan is not null and new.plan <> 'FREE')
       or new.plan_renews_at is not null then
      raise exception 'Une formule ne se pose pas a la creation du compte.';
    end if;
    -- Et il nait maintenant : une date choisie par le client deciderait de
    -- la duree de son propre essai.
    new.created_at := now();
    return new;
  end if;

  if new.role is distinct from old.role then
    raise exception 'Le role d''un compte ne se change pas depuis le client.';
  end if;
  if new.suspended is distinct from old.suspended then
    raise exception 'La suspension d''un compte releve du back-office.';
  end if;
  if new.phone_verified is distinct from old.phone_verified then
    raise exception 'La verification d''un numero releve du back-office.';
  end if;
  if new.plan is distinct from old.plan
     or new.plan_renews_at is distinct from old.plan_renews_at then
    raise exception 'La formule d''un compte vient d''un paiement, pas du client.';
  end if;
  if new.created_at is distinct from old.created_at then
    raise exception 'La date de creation d''un compte ne se reecrit pas.';
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke all on function profiles_guard() from public;
revoke all on function profiles_guard() from anon;
revoke all on function profiles_guard() from authenticated;

-- --- Les trois gardes, sur la bonne question ------------------------------

drop trigger if exists profiles_guard_role on profiles;
create trigger profiles_guard_role
  before insert or update on profiles
  for each row
  when (not appelant_de_service())
  execute function profiles_guard();

drop trigger if exists teachers_guard_confiance on teachers;
create trigger teachers_guard_confiance
  before insert or update on teachers
  for each row
  when (not appelant_de_service())
  execute function teachers_guard();

drop trigger if exists institutions_guard_verification on institutions;
create trigger institutions_guard_verification
  before insert or update on institutions
  for each row
  when (not appelant_de_service())
  execute function institutions_guard();

-- --- Le jour du dernier rappel d'essai -----------------------------------
--
-- `relanceDue()` existe et est eprouvee des deux cotes, sans aucun appelant :
-- il lui manquait l'endroit ou ranger « deja vue aujourd'hui ». Une `date` et
-- non un horodatage — `jourDe()` rend deja `AAAA-MM-JJ`.
--
-- Cote serveur et non sur l'appareil : trois appareils sont autorises par
-- compte, et en local ce serait trois rappels le meme jour.
--
-- Un client peut ecrire cette colonne, et ce n'est pas garde : il ne ferait
-- que taire son propre rappel.

alter table profiles add column if not exists relance_vue_le date;

comment on column profiles.relance_vue_le is
  'Le jour ou le rappel de fin d''essai a ete vu pour la derniere fois. Une '
  'fois par jour pendant les dix derniers jours de l''essai.';
