-- 0130 — La photo publique du professeur (29/12, lot 9).
--
-- La photo de profil reste rangée dans le dépôt fermé (`profiles.photo_path`,
-- une clé, jamais une adresse). Le professeur choisit de la montrer : alors
-- seulement, `GET /photos/professeurs/:id` la sert, sur sa page, dans
-- l'annuaire et sur ses cours. Fermée par défaut : une photo envoyée depuis
-- l'application mobile ne devient pas publique sans qu'il le demande.

begin;

alter table teachers
  add column if not exists photo_publique boolean not null default false;

comment on column teachers.photo_publique is
  'Le professeur montre sa photo de profil au public (0130). Faux par défaut.';

commit;
