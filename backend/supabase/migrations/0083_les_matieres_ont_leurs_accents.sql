-- 0083 — Six matieres s'affichaient sans accents, dans tout le produit.
--
-- « Mathematiques », « Francais », « Geographie » : ce sont les premiers mots
-- qu'un visiteur lit dans l'annuaire. Le nom vient du referentiel, ecrit a la
-- main sans accents en octobre, alors que les matieres ajoutees ensuite les
-- portaient. Les identifiants ne changent pas : rien ne compare un nom.
--
-- Les trois copies de `catalog.json` portent les memes noms.

update subjects set name = 'Mathématiques' where id = 'sub_math';
update subjects set name = 'Français'      where id = 'sub_fran';
update subjects set name = 'Économie'      where id = 'sub_econ';
update subjects set name = 'Comptabilité'  where id = 'sub_comp';
update subjects set name = 'Géographie'    where id = 'sub_geog';
update subjects set name = 'Géologie'      where id = 'sub_geol';

-- Les titres des douze professeurs d'exemple, avec leur seule matiere.
update teachers set headline = v.titre
from (values
  ('tch_mamadou',            'Enseignant en mathématiques'),
  ('tch_ibrahima',           'Enseignant en physique'),
  ('tch_fatoumata',          'Enseignante en chimie'),
  ('tch_aissatou',           'Formatrice en informatique'),
  ('tch_mariama',            'Professeure de français'),
  ('tch_kadiatou',           'Enseignante d’anglais'),
  ('tch_saran_soumah',       'Enseignante en biologie'),
  ('tch_facinet_sidibe',     'Enseignant en géographie'),
  ('tch_binta_doumbouya',    'Enseignante en histoire'),
  ('tch_fatoumata_bangoura', 'Enseignante en philosophie'),
  ('tch_mariama_traore',     'Enseignante en comptabilité'),
  ('tch_lansana_yansane',    'Enseignant en économie')
) as v(id, titre)
where teachers.id = v.id;
