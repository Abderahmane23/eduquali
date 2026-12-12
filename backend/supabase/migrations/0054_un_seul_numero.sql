-- Un numero, une forme : neuf chiffres.
--
-- --- Ce que la colonne portait avant -------------------------------------
--
-- Mesure sur la base le 28/10, sur 55 profils. `profiles.phone` portait SEPT
-- motifs differents :
--
--     +############   13 car.   <- la majorite (« +224 » et neuf chiffres)
--     ############    12 car.
--     ###########     11 car.
--     ##########      10 car.
--     #########        9 car.   <- la forme attendue
--     #####            5 car.   <- impossible
--     ####             4 car.   <- impossible
--
-- Ce n'est pas un probleme d'esthetique. La meme personne pouvait obtenir
-- DEUX COMPTES selon la facon dont elle tapait son numero — avec l'indicatif
-- ici, sans la-bas — et c'est exactement le defaut que
-- `shared/identite/numeros.json` existe pour empecher. Aucune verification
-- « ce numero a-t-il deja un compte ? » ne peut rattraper cela si la colonne
-- elle-meme ment.
--
-- --- Pourquoi la contrainte, et pas seulement le code --------------------
--
-- Les deux ecritures du code sont corrigees le meme jour (`/account/provision`
-- et le `register` du site). Mais une regle qui ne vit que dans le code se
-- reperd : il a suffi d'un `phone: input.phone` pour produire ce desordre,
-- et rien ne l'a signale pendant des semaines.
--
-- Ecrite comme contrainte, elle ne peut plus etre oubliee — et une insertion
-- fautive echoue bruyamment au lieu de polluer la colonne en silence.

-- =========================================================================
-- 1. Ranger ce qui peut l'etre
-- =========================================================================
--
-- 44 lignes sur 55 se normalisent sans ambiguite : on retire tout ce qui
-- n'est pas un chiffre, puis l'indicatif « 224 » quand il reste plus de neuf
-- chiffres.
--
-- VERIFIE AVANT D'ECRIRE : cette normalisation ne cree AUCUN doublon. Deux
-- sondes en lecture seule l'ont confirme — zero doublon sur la valeur brute,
-- zero apres normalisation. Sans cette verification, l'index unique plus bas
-- aurait fait echouer la migration entiere.
update profiles
set phone = case
              when length(regexp_replace(phone, '\D', '', 'g')) = 9
                then regexp_replace(phone, '\D', '', 'g')
              else right(regexp_replace(phone, '\D', '', 'g'), 9)
            end
where regexp_replace(phone, '\D', '', 'g') <> phone
  and length(regexp_replace(phone, '\D', '', 'g')) >= 9;

-- =========================================================================
-- 2. La contrainte
-- =========================================================================
--
-- `not valid` : les lignes DEJA presentes ne sont pas verifiees, les
-- nouvelles et les modifiees le sont.
--
-- C'est volontaire, et ce n'est pas de la paresse. Onze lignes ne se
-- normalisent pas — quatre et cinq chiffres, ou dix et onze sans indicatif
-- reconnaissable. Il n'existe aucun numero correct a en deduire : ce sont
-- des comptes d'essai (« Yy7 », « 77 », « Kjjj »). Les effacer serait
-- detruire des donnees sans qu'on l'ait demande ; les laisser bloquer la
-- migration serait pire.
--
-- Consequence a connaitre : ces onze comptes ne pourront plus modifier leur
-- profil tant que leur numero n'est pas corrige — la contrainte s'applique a
-- toute MISE A JOUR de la ligne. C'est acceptable pour des comptes d'essai,
-- et cela ne l'est pas pour un vrai compte : la liste est dans `chantiers.md`.
--
-- Pour valider plus tard, une fois les onze corriges :
--     alter table profiles validate constraint profiles_phone_national;
alter table profiles
  drop constraint if exists profiles_phone_national;

alter table profiles
  add constraint profiles_phone_national
  check (phone ~ '^[0-9]{9}$')
  not valid;

comment on constraint profiles_phone_national on profiles is
  'Neuf chiffres, sans indicatif ni separateur. L''affichage ajoute « +224 » '
  'et les espaces ; la colonne ne porte que les chiffres.';

-- =========================================================================
-- 3. Un numero, un compte
-- =========================================================================
--
-- La colonne n'avait AUCUNE contrainte d'unicite. Deux comptes pouvaient
-- donc porter le meme numero — et avec sept formes en circulation, ils le
-- pouvaient meme sans que la valeur soit identique.
--
-- L'index est pose maintenant parce que c'est maintenant que la colonne est
-- rangee : pose avant, il aurait laisse passer `+224620121212` a cote de
-- `620121212`.
--
-- Partiel sur la forme valide : les onze lignes non normalisables n'ont pas
-- a bloquer la creation de l'index, et elles ne risquent pas d'entrer en
-- collision avec un numero a neuf chiffres.
create unique index if not exists profiles_phone_unique
  on profiles (phone)
  where phone ~ '^[0-9]{9}$';
