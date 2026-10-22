-- Le tarif d'une offre de cours a domicile devient un intervalle.
--
-- --- Pourquoi cette migration ----------------------------------------------
--
-- Une offre portait UN prix. En Guinee le tarif se negocie, et le site
-- l'ecrit lui-meme sur la page des repetiteurs : « Les tarifs affiches sont
-- un point de depart : on negocie toujours avec les parents. »
--
-- Un nombre unique disait donc le contraire de ce que tout le monde fait.
-- Chaque famille devait ecrire au professeur pour savoir si c'etait
-- discutable, et chaque professeur devait choisir entre afficher son plancher
-- — et paraitre bon marche a qui pouvait payer plus — ou son plafond, et
-- n'etre jamais contacte.
--
-- --- Pourquoi une colonne de plus, et non un renommage ---------------------
--
-- `hourly_rate` reste, et devient le PLANCHER. Renommer la colonne reecrirait
-- une table en place, ce qui est la seule operation que ce projet s'interdit
-- sur une base qui contient deja des donnees — la v20 du schema mobile l'a
-- appris a ses depens, et la v21 en a tire la regle.
--
-- Additive et facultative : une offre deja publiee garde son prix unique, ce
-- qui reste une reponse valable pour qui ne negocie pas. Rien a rattraper,
-- rien a deviner.
--
-- --- Ce que la contrainte empeche ------------------------------------------
--
-- Un plafond SOUS le plancher est une saisie fautive. On ne la corrige pas en
-- silence en inversant les deux bornes : inverser ferait annoncer un tarif
-- que le professeur n'a jamais ecrit, et il n'aurait aucun moyen de s'en
-- apercevoir — c'est la famille qui lirait le mauvais nombre.
--
-- La borne est ici et pas seulement dans l'ecran : la file de synchronisation
-- ecrit la meme colonne sans traverser l'ecran.

alter table tutoring_services
  add column if not exists hourly_rate_max integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'tutoring_services_tarif_ordonne'
  ) then
    alter table tutoring_services
      add constraint tutoring_services_tarif_ordonne
      check (hourly_rate_max is null
             or hourly_rate is null
             or hourly_rate_max >= hourly_rate);
  end if;
end $$;

comment on column tutoring_services.hourly_rate is
  'Plancher du tarif horaire. Seul, il vaut prix unique.';
comment on column tutoring_services.hourly_rate_max is
  'Plafond du tarif horaire, ou NULL pour un prix unique. Jamais sous le plancher.';
