-- ===========================================================================
-- Une preuve avant de changer un mot de passe
-- ===========================================================================
--
-- --- Ce que faisait la route, et ce que cela permettait ----------------
--
-- `POST /auth/mot-de-passe/oublie` prenait un numero, **sans
-- authentification**, et appelait `updateUserById(id, { password })` avant
-- toute preuve que l'appelant possede ce numero ou cette adresse. Le nouveau
-- mot de passe partait ensuite chez le titulaire.
--
-- Ce n'est donc pas une prise de compte -- l'attaquant ne recoit rien -- mais
-- un **verrouillage a la demande** : un appel suffisait pour que l'ancien mot
-- de passe de quelqu'un cesse de fonctionner. Par n'importe qui, sur
-- n'importe quel numero a neuf chiffres, et autant de fois qu'on veut. Le
-- courriel l'ecrivait meme en toutes lettres : « ton ancien mot de passe ne
-- fonctionne plus ».
--
-- Le plafond existant etait de trois par dix minutes **par empreinte d'IP** :
-- il ne protege pas une cible, il ralentit un balayage.
--
-- Et seuls les comptes les mieux renseignes etaient verrouillables : un
-- compte sans adresse courriel repartait sans ecriture. La protection etait
-- donc l'absence de donnees.
--
-- --- Ce que cette table change -----------------------------------------
--
-- Le mot de passe ne bouge plus a la demande. Un code a six chiffres part a
-- l'adresse enregistree, et c'est sa presentation qui autorise le changement.
-- Qui ne possede pas la boite n'obtient rien, et le titulaire garde son mot
-- de passe tant qu'il n'a pas lui-meme repondu.
--
-- --- Pourquoi six chiffres, et pas un lien -----------------------------
--
-- C'est la forme que ce public connait : un code recu, recopie dans un champ.
-- Un lien suppose qu'on lise ses courriels sur le telephone ou l'on
-- s'inscrit, ce qui n'est pas acquis ici. La force vient donc d'ailleurs que
-- de la longueur : quinze minutes de validite, cinq essais, un seul usage, et
-- le plafond de debit porte desormais **sur le numero vise** autant que sur
-- l'appelant.
--
-- Le code n'est pas stocke : seul son HMAC l'est, avec la cle de service pour
-- secret. Une lecture de cette table ne rend donc aucun code utilisable.
-- ===========================================================================

create table if not exists reinitialisations (
  id          text primary key default gen_random_uuid()::text,
  user_id     uuid not null references profiles (id) on delete cascade,

  -- HMAC-SHA256 du code, jamais le code. Meme fonction que les empreintes de
  -- debit, donc meme secret : la cle de service, qui ne quitte pas le Worker.
  code_hache  text not null,

  expire_le   timestamptz not null,

  -- Cinq essais, puis la demande est morte. Sans ce compteur, six chiffres se
  -- devinent en un million d'appels -- et le plafond de debit ne compte que
  -- les DEMANDES, pas les tentatives de reponse.
  essais      integer not null default 0,

  -- Un seul usage. Une demande consommee ne rouvre rien, meme dans sa
  -- fenetre de quinze minutes.
  utilise_le  timestamptz,

  created_at  timestamptz not null default now()
);

create index if not exists reinitialisations_compte_idx
  on reinitialisations (user_id, created_at desc);

-- Pour la purge : une demande expiree ne sert plus a rien.
create index if not exists reinitialisations_expiration_idx
  on reinitialisations (expire_le);

-- --- Fermee a tous les clients ------------------------------------------
--
-- Aucune policy : RLS active sans policy veut dire « personne », et c'est
-- exactement ce qu'on veut. La route lit et ecrit sous la cle de service,
-- qui contourne RLS.
--
-- Lire cette table ne donnerait rien d'utilisable -- les codes y sont haches
-- -- mais elle dit **qui a demande a retrouver son mot de passe et quand**,
-- ce qui n'est l'affaire de personne.

alter table reinitialisations enable row level security;

revoke all on reinitialisations from anon;
revoke all on reinitialisations from authenticated;

comment on table reinitialisations is
  'Une demande de reinitialisation de mot de passe, en attente de sa preuve. '
  'Le code n''y est que hache. Fermee a tous les clients : seule la route '
  'la lit, sous la cle de service.';
