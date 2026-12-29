-- 0132 — Les index manquants relevés par la revue de performance (29/12).
--
-- * point_ledger(reference) : chaque crédit de points cherche sa référence
--   (crediter_points, crediter_defi_de_labo, routes du quiz) et parcourait
--   la table entière, celle qui grossit le plus vite.
-- * institutions(owner_id) : `institutionIdOf` (54 appels) et les politiques
--   RLS `where owner_id = auth.uid()`.
-- * institution_class_students(class_id, status) : l'index existant est
--   partiel (numéro non nul), inutilisable par `.neq('status', 'ENDED')`.
-- * frais_apprenants(institution_id) : le cahier des paiements d'un cabinet.

begin;

create index if not exists point_ledger_reference_idx on point_ledger (reference);
create index if not exists institutions_owner_idx on institutions (owner_id);
create index if not exists institution_class_students_classe_statut_idx on institution_class_students (class_id, status);
create index if not exists frais_apprenants_etablissement_idx on frais_apprenants (institution_id);

commit;
