-- ===========================================================================
-- L'essai vaut aussi pour une ecole
-- ===========================================================================
--
-- --- Ce que la porte faisait --------------------------------------------
--
-- `ecole_a_acces()` (0060, ligne 277) ne lisait qu'une chose :
--
--     select exists (... where institution_id = p_institution
--                          and finit_le > now())
--
-- Ni la date de creation du compte, ni les soixante jours. Une ecole qui
-- vient de s'inscrire n'a aucune ligne d'abonnement : la fonction rendait
-- donc `false` **au jour 1**, et sa premiere classe recevait un 402 —
-- « L'abonnement de ton etablissement est arrive a echeance » — sur un compte
-- ne le matin meme, qui n'a jamais eu d'abonnement.
--
-- La regle du produit est pourtant ecrite, et elle vaut pour tout le monde :
-- soixante jours ou tout est ouvert, par compte (`JOURS_ESSAI`, dans
-- `formules.ts`). `formuleEffective` l'applique aux comptes individuels ; rien
-- ne l'appliquait aux ecoles, qui passent par cette porte-ci et non par elle.
-- La vitrine promet « soixante jours, sans rien payer » a une ecole comme aux
-- autres.
--
-- --- Quelle date compte --------------------------------------------------
--
-- Celle du **compte du gestionnaire** (`profiles.created_at`), et non celle de
-- la fiche de l'etablissement. C'est la meme horloge que pour un compte
-- individuel — « soixante jours par compte » — et elle ne se remet pas a zero
-- si le gestionnaire recree sa fiche.
--
-- --- Pourquoi le nombre est ecrit ici ------------------------------------
--
-- La base ne lit pas `formules.ts`. Le `60` est donc recopie, et
-- `abonnement-ecole.test.ts` compare les deux : changer `JOURS_ESSAI` sans
-- changer cette fonction donnerait deux durees d'essai selon qu'on est une
-- ecole ou non, et c'est exactement le defaut qu'on corrige.
-- ===========================================================================

create or replace function ecole_a_acces(p_institution text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    -- Un abonnement en cours : la fenetre court.
    exists (
      select 1 from institution_subscriptions
       where institution_id = p_institution
         and finit_le > now()
    )
    -- Ou l'essai : le compte du gestionnaire a moins de soixante jours.
    or exists (
      select 1
        from institutions i
        join profiles p on p.id = i.owner_id
       where i.id = p_institution
         and p.created_at > now() - interval '60 days'
    );
$$;

comment on function ecole_a_acces(text) is
  'Vrai tant qu''un abonnement court, ou tant que le compte du gestionnaire '
  'a moins de soixante jours — l''essai, le meme que pour un compte '
  'individuel. Fermee, les donnees restent : c''est le service qui '
  's''arrete, pas le compte.';

revoke all on function ecole_a_acces(text) from public;
revoke all on function ecole_a_acces(text) from anon;
revoke all on function ecole_a_acces(text) from authenticated;

-- --- L'ecole a-t-elle deja souscrit ? ------------------------------------
--
-- Le refus ne dit pas la meme chose aux deux : « ton abonnement est arrive a
-- echeance » a qui a deja paye, « ton essai est termine » a qui n'a jamais
-- souscrit. Annoncer une echeance a une ecole qui n'a jamais eu d'abonnement
-- lui fait chercher une facture qui n'existe pas.

create or replace function ecole_a_deja_souscrit(p_institution text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from institution_subscriptions
     where institution_id = p_institution
  );
$$;

comment on function ecole_a_deja_souscrit(text) is
  'Vrai si l''ecole a eu au moins un abonnement, en cours ou non. Sert a '
  'choisir la phrase du refus, pas a ouvrir quoi que ce soit.';

revoke all on function ecole_a_deja_souscrit(text) from public;
revoke all on function ecole_a_deja_souscrit(text) from anon;
revoke all on function ecole_a_deja_souscrit(text) from authenticated;
