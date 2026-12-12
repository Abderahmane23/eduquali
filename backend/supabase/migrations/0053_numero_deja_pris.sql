-- Un numero deja inscrit se dit a la premiere page, pas a la derniere.
--
-- --- Ce que cette migration rend possible --------------------------------
--
-- Le refus existait deja, mais **a la fin** : `messageInscription` traduit le
-- « already registered » de Supabase en « Ce numero a deja un compte ». Pour
-- l'entendre, il fallait traverser treize ecrans, choisir ses matieres, ses
-- classes, ses creneaux, deposer son diplome — puis apprendre qu'on avait
-- deja un compte depuis le debut.
--
-- La demande du 28/10 veut ce refus **sur la page du numero**, qui est la
-- premiere.
--
-- --- Pourquoi une table de comptage, et pas un simple select -------------
--
-- Repondre « ce numero a-t-il un compte ? » est, par construction, un oracle
-- d'enumeration : qui veut savoir si un numero guineen donne est inscrit n'a
-- qu'a demander. Les numeros tiennent en neuf chiffres dont les deux premiers
-- sont contraints par l'operateur — l'espace est petit.
--
-- On ne peut pas supprimer l'oracle sans supprimer la fonctionnalite. On en
-- limite donc le **debit**, et c'est la seule protection honnete :
--
--   * le client n'interroge jamais `profiles` — il n'en a pas le droit, RLS
--     s'y oppose — mais une route du Worker, avec la cle de service ;
--   * cette route compte les demandes par empreinte d'appelant, et refuse
--     au-dela de `LIMITE` par fenetre.
--
-- Un balayage des cent millions de numeros guineens demanderait alors des
-- annees au lieu d'un apres-midi. Ce n'est pas une barriere absolue ; c'est
-- la difference entre « faisable » et « pas la peine ».
--
-- --- Pourquoi l'empreinte, et pas l'adresse IP ---------------------------
--
-- Une adresse IP est une donnee personnelle, et nous n'avons aucun besoin de
-- la lire. Le Worker en pose un HMAC tronque : il peut toujours reconnaitre
-- deux demandes du meme appelant, et personne ne peut remonter a l'appelant a
-- partir de cette table. Un simple SHA-256 ne suffirait pas — l'espace des
-- adresses IPv4 se parcourt en entier en quelques minutes.

create table if not exists verifications_numero (
  -- HMAC tronque de l'appelant, pose par le Worker. Jamais une IP en clair.
  empreinte   text        primary key,
  n           integer     not null default 0,
  -- Le debut de la fenetre courante, et non la derniere demande : c'est elle
  -- qu'on compare pour savoir si le compteur doit repartir de un.
  fenetre     timestamptz not null default now()
);

comment on table verifications_numero is
  'Debit des verifications « ce numero a-t-il un compte ? ». Une ligne par '
  'appelant, identifie par un HMAC tronque — jamais une adresse IP en clair.';

-- Le menage du cron : les lignes d'hier ne servent plus a rien.
create index if not exists verifications_numero_fenetre_idx
  on verifications_numero (fenetre);

/*
 * Compte une tentative et rend le total de la fenetre.
 *
 * --- Pourquoi une fonction, et pas un `select` puis un `update` ----------
 *
 * Lire puis ecrire laisse passer deux demandes simultanees au meme compteur :
 * les deux lisent 9, les deux ecrivent 10, et la onzieme passe. Sur un
 * limiteur de debit, cette course est precisement ce qu'un attaquant
 * provoque — il n'envoie pas ses demandes une par une.
 *
 * `insert ... on conflict do update` est **une seule instruction**, donc
 * atomique : la ligne est verrouillee entre la lecture et l'ecriture.
 *
 * La fenetre est glissante par blocs : au-dela de `p_fenetre_secondes`, le
 * compteur repart de un et la fenetre recommence maintenant. Plus simple
 * qu'une vraie fenetre glissante, et suffisant — la difference se compte en
 * quelques appels au changement de bloc.
 */
create or replace function compter_verification(
  p_empreinte        text,
  p_fenetre_secondes integer
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n integer;
begin
  insert into verifications_numero as v (empreinte, n, fenetre)
  values (p_empreinte, 1, now())
  on conflict (empreinte) do update
    set n = case
              when v.fenetre < now() - make_interval(secs => p_fenetre_secondes)
              then 1
              else v.n + 1
            end,
        fenetre = case
                    when v.fenetre < now() - make_interval(secs => p_fenetre_secondes)
                    then now()
                    else v.fenetre
                  end
  returning v.n into v_n;

  return v_n;
end;
$$;

comment on function compter_verification(text, integer) is
  'Compte une verification de numero et rend le total de la fenetre. '
  'Atomique : lire puis ecrire laisserait passer les demandes simultanees, '
  'qui sont exactement celles d''un balayage.';

/*
 * Fermee a la cle publique, aux trois roles.
 *
 * `revoke ... from public` ne suffit pas : Supabase accorde l'execution de
 * toute fonction nouvelle du schema `public` aux roles **nommes** `anon` et
 * `authenticated`, et retirer un droit de PUBLIC ne retire pas un droit
 * accorde nominativement. La migration 0042 l'a appris, et
 * `fonctions-fermees.test.ts` garde la lecon.
 *
 * Ici la consequence serait directe : un client qui appellerait lui-meme
 * `compter_verification` pourrait gonfler le compteur de n'importe quelle
 * empreinte — donc faire refuser les verifications d'un autre — ou, en
 * s'arretant avant la limite, ne jamais declencher la sienne.
 */
revoke all on function compter_verification(text, integer) from public;
revoke all on function compter_verification(text, integer) from anon;
revoke all on function compter_verification(text, integer) from authenticated;

/*
 * Ce numero a-t-il deja un compte ?
 *
 * --- Pourquoi une fonction, et pas un `where phone = ...` ----------------
 *
 * Parce que `profiles.phone` N'A PAS UNE SEULE FORME. Mesure sur la base le
 * 28/10, sur 55 profils, sept motifs differents :
 *
 *     +############   (13 car.)   <- la majorite : « +224 » et neuf chiffres
 *     ############    (12 car.)
 *     ###########     (11 car.)
 *     ##########      (10 car.)
 *     #########       ( 9 car.)   <- la forme nationale attendue
 *     #####           ( 5 car.)   <- impossible : une donnee de demonstration
 *     ####            ( 4 car.)   <- idem
 *
 * Une comparaison exacte au numero national aurait donc repondu « libre »
 * pour l'immense majorite des comptes existants. La fonctionnalite aurait eu
 * l'air de marcher — aucune erreur, aucun message — et n'aurait bloque
 * personne. C'est la forme de panne que ce depot produit le plus, et elle a
 * ete trouvee en interrogeant la base, pas en relisant le code.
 *
 * On compare donc sur les **neuf derniers chiffres**, indicatif et separateurs
 * retires. C'est la meme regle que `numeroNational` cote clients, et c'est ce
 * qui fait qu'une personne a un seul compte quelle que soit la facon dont
 * elle tape son numero.
 *
 * --- Le garde sur la longueur -------------------------------------------
 *
 * `length(chiffres) >= 9` ecarte les valeurs a quatre et cinq caracteres.
 * Sans lui, `right('1234', 9)` rend `'1234'` — qui ne vaut aucun numero
 * national, donc le resultat serait le meme aujourd'hui. Le garde est la
 * pour le jour ou quelqu'un comparerait autrement, et pour dire que ces
 * valeurs sont connues et volontairement ignorees.
 *
 * --- Le cout -------------------------------------------------------------
 *
 * Un balayage de la table : `regexp_replace` sur chaque ligne ne peut pas
 * utiliser d'index. A l'echelle de ce produit c'est sans consequence, et la
 * route est de toute facon limitee en debit. Une colonne generee avec un
 * index unique serait le remede durable — elle demande d'abord de nettoyer
 * les valeurs a quatre et cinq caracteres, qui s'y heurteraient.
 */
create or replace function numero_a_un_compte(p_national text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from profiles
    where length(regexp_replace(phone, '\D', '', 'g')) >= 9
      and right(regexp_replace(phone, '\D', '', 'g'), 9) = p_national
  );
$$;

comment on function numero_a_un_compte(text) is
  'Vrai si un profil porte ce numero national. Compare les neuf derniers '
  'chiffres : la colonne `phone` porte sept formes differentes, et une '
  'egalite exacte repondrait « libre » pour presque tout le monde.';

-- Fermee aux trois roles, pour la meme raison que `compter_verification` :
-- ouverte, elle rendrait le limiteur de debit inutile, puisqu'on pourrait
-- poser la question directement a PostgREST sans passer par le Worker.
revoke all on function numero_a_un_compte(text) from public;
revoke all on function numero_a_un_compte(text) from anon;
revoke all on function numero_a_un_compte(text) from authenticated;

/*
 * Aucune politique sur la table, et c'est le refus par defaut.
 *
 * RLS active sans aucune politique veut dire « personne, sauf la cle de
 * service ». C'est exactement ce qu'on veut : cette table ne regarde ni un
 * utilisateur ni un professeur, elle ne regarde que le Worker.
 */
alter table verifications_numero enable row level security;
