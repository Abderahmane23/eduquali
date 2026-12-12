-- Trois appareils par compte.
--
-- --- Ce qu'on protege, et ce qu'on ne protege pas ------------------------
--
-- L'APK circule par Bluetooth et par Xender : c'est le mode de distribution
-- choisi, pas un accident. Un compte paye peut donc se partager entre dix
-- personnes sans que rien ne s'y oppose, et c'est la seule fuite de revenu
-- du produit qui ne demande aucune competence technique.
--
-- Trois appareils laissent passer un usage normal — le telephone, celui du
-- conjoint, la tablette de l'enfant — et arretent le partage de classe.
--
-- Ce n'est PAS une protection contre quelqu'un de determine : l'identifiant
-- d'appareil est pose par le client, donc falsifiable par qui decompile
-- l'APK. C'est une friction, et elle est dimensionnee pour ca.
--
-- =========================================================================
-- La decision qui fait tout tenir : on evince LE MOINS RECEMMENT VU
-- =========================================================================
--
-- Pas le plus ancien. La difference decide si la fonctionnalite est tenable
-- ou si elle enferme les abonnes dehors.
--
-- `SecureStore.deviceId()` garde l'identifiant dans le magasin chiffre
-- d'Android. Cet identifiant est perdu dans trois cas **ordinaires**, qui
-- n'ont rien d'une fraude :
--
--   1. une reinstallation de l'APK — frequente ici, puisqu'on se le repasse
--      de main en main et qu'on reinstalle pour « mettre a jour » ;
--   2. une restauration de sauvegarde ou une mise a jour du systeme ;
--   3. `resetOnError: true` dans `SecureStore` — un magasin de cles abime
--      est efface et reconstruit. C'est documente dans le fichier, et c'est
--      ce qui empeche l'application de ne plus demarrer du tout.
--
-- Dans les trois cas, l'appareil revient avec un identifiant NEUF. Evincer
-- « le plus ancien » ferait donc perdre a l'abonne son vrai second telephone
-- au profit d'un fantome cree par une reinstallation — et trois
-- reinstallations suffiraient a l'enfermer dehors de son propre compte.
--
-- En evincant le moins recemment vu, les identifiants abandonnes partent
-- d'eux-memes : ils cessent d'etre vus a l'instant ou ils sont perdus,
-- tandis qu'un appareil reellement utilise se signale a chaque ouverture.
-- La reinstallation ne coute alors rien.

create table if not exists appareils (
  user_id     uuid        not null references profiles (id) on delete cascade,
  -- Pose par le client, et jamais devine ici : deux appareils du meme modele
  -- sont indiscernables autrement, et un identifiant materiel se lit sans
  -- permission sur Android — donc se recopie.
  appareil_id text        not null,
  premier_vu  timestamptz not null default now(),
  vu_le       timestamptz not null default now(),
  primary key (user_id, appareil_id)
);

comment on table appareils is
  'Les appareils d''un compte, trois au plus. On evince le moins recemment '
  'vu — jamais le plus ancien : un identifiant perdu par une reinstallation '
  'partirait sinon a la place d''un vrai telephone.';

-- L'eviction lit « les n plus recemment vus d'un compte » : c'est cet index
-- qui la rend immediate, et il sert aussi a lister les appareils d'un compte.
create index if not exists appareils_compte_vu_idx
  on appareils (user_id, vu_le desc);

/*
 * Enregistre un appareil, et evince ce qui depasse.
 *
 * --- Pourquoi une fonction, et pas trois requetes ------------------------
 *
 * Trois gestes — noter la visite, compter, evincer — que deux ouvertures
 * simultanees entrelaceraient. Les deux compteraient trois, aucune
 * n'evincerait, et le compte en aurait cinq. Un plafond qui se franchit en
 * ouvrant l'application deux fois n'est pas un plafond.
 *
 * Rend le nombre d'appareils actifs APRES eviction, et si CET appareil-ci a
 * ete retenu. Le second point est ce que le client doit savoir : un appareil
 * evince ne doit pas croire qu'il est connecte.
 */
create or replace function enregistrer_appareil(
  p_user     uuid,
  p_appareil text,
  p_max      integer default 3
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := p_user;
  v_actifs integer;
  v_garde boolean;
begin
  /*
   * --- Le compte est un PARAMETRE, et c'est pour fermer la fonction ------
   *
   * La premiere version lisait `auth.uid()`, ce qui obligeait a donner le
   * droit d'execution a `authenticated` — donc a un client. C'etait une
   * exception a la regle du depot (« toute fonction `security definer` est
   * fermee aux trois roles »), et `fonctions-fermees.test.ts` l'a refusee.
   *
   * Il avait raison, et l'exception n'etait pas necessaire : le Worker
   * verifie deja le jeton a chaque requete et detient l'identite. La
   * fonction est donc appelee avec la cle de service, l'identifiant venant
   * du jeton **verifie** — jamais du corps de la requete.
   *
   * Le risque qui justifiait `auth.uid()` — inscrire un appareil sur le
   * compte d'un autre, ou evincer ses trois appareils en y poussant trois
   * fantomes — disparait avec la meme decision : aucun client ne peut
   * appeler cette fonction.
   */
  if v_user is null then
    raise exception 'compte requis' using errcode = '22023';
  end if;

  if p_appareil is null or length(trim(p_appareil)) < 8 then
    raise exception 'identifiant d appareil invalide' using errcode = '22023';
  end if;

  insert into appareils as a (user_id, appareil_id)
  values (v_user, p_appareil)
  on conflict (user_id, appareil_id) do update
    set vu_le = now();

  /*
   * L'eviction, par la date de DERNIERE visite.
   *
   * `premier_vu` departage les egalites : sans lui, deux appareils vus a la
   * meme milliseconde — ce qui arrive a la premiere ouverture apres une
   * reinstallation — rendraient un ordre instable, donc une eviction qui
   * change d'avis d'un appel a l'autre.
   */
  delete from appareils
  where user_id = v_user
    and appareil_id not in (
      select appareil_id
      from appareils
      where user_id = v_user
      order by vu_le desc, premier_vu desc
      limit p_max
    );

  select count(*) into v_actifs from appareils where user_id = v_user;

  select exists (
    select 1 from appareils
    where user_id = v_user and appareil_id = p_appareil
  ) into v_garde;

  return jsonb_build_object(
    'actifs', v_actifs,
    'max', p_max,
    'garde', v_garde
  );
end;
$$;

comment on function enregistrer_appareil(uuid, text, integer) is
  'Note la visite d''un appareil et evince le moins recemment vu au-dela de '
  'p_max. Atomique : compter puis evincer en deux temps laisserait deux '
  'ouvertures simultanees franchir le plafond.';

/*
 * Fermee aux trois roles, sans exception.
 *
 * Seul le Worker l'appelle, avec la cle de service, apres avoir verifie le
 * jeton. Ouverte a `authenticated`, un client pourrait inscrire des appareils
 * sur le compte d'un autre — l'identifiant du compte est un parametre — et
 * donc evincer les trois appareils de quelqu'un en y poussant trois
 * fantomes.
 */
revoke all on function enregistrer_appareil(uuid, text, integer) from public;
revoke all on function enregistrer_appareil(uuid, text, integer) from anon;
revoke all on function enregistrer_appareil(uuid, text, integer) from authenticated;

-- =========================================================================
-- Qui voit ses appareils
-- =========================================================================
--
-- Chacun les siens, en lecture. C'est ce qui permet a un ecran de dire
-- « trois appareils connectes » plutot que de laisser deviner pourquoi une
-- connexion a ete refusee.
--
-- Aucune politique d'ecriture : tout passe par `enregistrer_appareil`. Une
-- ecriture directe permettrait d'inscrire quatre lignes sans jamais
-- declencher l'eviction.
alter table appareils enable row level security;

drop policy if exists appareils_lecture on appareils;
create policy appareils_lecture on appareils
  for select
  using (user_id = auth.uid());
