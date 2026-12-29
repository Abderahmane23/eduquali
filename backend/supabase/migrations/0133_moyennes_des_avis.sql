-- 0133 — La moyenne des notes, calculée par la base (revue de performance, 29/12).
--
-- Le Worker lisait chaque avis des cours d'une page pour faire la moyenne
-- lui-même. Au-delà de 1 000 avis, PostgREST coupait la liste sans le dire,
-- et les moyennes devenaient fausses. La vue rend une ligne par cours.
--
-- Lue par le Worker seul, avec la clé de service : fermée au public, comme
-- la table qu'elle résume.

begin;

create or replace view avis_cours_moyennes
with (security_invoker = true) as
select
  course_id,
  round(avg(note)::numeric, 1)::float8 as moyenne,
  count(*)::int as nombre
from avis_cours
where masque = false
group by course_id;

revoke all on avis_cours_moyennes from public, anon, authenticated;
grant select on avis_cours_moyennes to service_role;

comment on view avis_cours_moyennes is
  'Moyenne et nombre des avis visibles, par cours. Lue par le Worker seul (0133).';

commit;
