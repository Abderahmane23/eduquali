-- 0136 — La marque blanche d'un établissement (31/12).
--
-- Une école ou un cabinet pose son logo et sa couleur ; ses élèves, ses
-- professeurs et la page de son lien de classe s'affichent à ses couleurs.
--
-- Le logo a sa colonne depuis 0001 (`logo_path`, une clé du dépôt fermé,
-- jamais une adresse). Il manquait la couleur : un hexadécimal à six chiffres,
-- en minuscules. Sa lisibilité (texte blanc dessus, contraste 4,5 au moins)
-- est vérifiée par le serveur (`_lib/marque.ts`) : une contrainte SQL ne sait
-- pas calculer un contraste, et un refus muet n'aiderait personne à choisir.

begin;

alter table institutions
  add column if not exists couleur_marque text
    check (couleur_marque is null or couleur_marque ~ '^#[0-9a-f]{6}$');

commit;
