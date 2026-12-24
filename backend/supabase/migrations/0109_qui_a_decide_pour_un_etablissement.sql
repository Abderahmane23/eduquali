-- ===========================================================================
-- Qui a decide pour un etablissement (24/12)
-- ===========================================================================
--
-- Revue de securite du 24/12. `institution_verifications` gardait la
-- decision et son motif, mais pas son auteur : « qui a decide » ne vivait que
-- dans le journal d'audit, dont l'ecriture n'etait pas attendue par le
-- serveur. Une ecole verifiee, ou une verification retiree, pouvait donc
-- rester sans aucune ligne disant qui l'avait fait.
--
-- La colonne est nullable : les decisions deja ecrites n'ont pas d'auteur
-- connu, et on ne l'invente pas. `on delete set null` : supprimer le compte
-- d'un membre de l'equipe ne doit pas effacer les decisions qu'il a prises.

alter table institution_verifications
  add column if not exists decided_by uuid references profiles (id) on delete set null;

comment on column institution_verifications.decided_by is
  'Le compte de l''equipe qui a pris la decision. Nul pour les decisions '
  'd''avant le 24/12, dont l''auteur n''a pas ete garde.';
