-- ===========================================================================
-- Les pieces a retirer du depot (24/12)
-- ===========================================================================
--
-- Revue de securite du 24/12. Supprimer un compte de professeur retire ses
-- pieces d'identite du depot de fichiers APRES la suppression du compte. Si
-- un retrait echouait, le fichier restait dans le depot alors que les lignes
-- qui portaient sa cle (`teacher_documents`) etaient parties avec le compte :
-- une piece d'identite que plus personne ne pouvait retrouver.
--
-- Les cles sont donc notees ici AVANT de supprimer le compte, et chaque ligne
-- part quand son fichier est retire. Ce qui reste dans cette table est ce qui
-- reste a purger : la suppression suivante retente, et la liste se lit.
--
-- Aucune policy : seule la cle de service, donc le serveur, y accede. Une cle
-- de depot n'est pas un secret, mais elle designe la piece d'une personne.

create table if not exists depot_a_purger (
  cle        text primary key check (char_length(cle) between 1 and 500),
  motif      text not null check (char_length(motif) between 3 and 120),
  created_at timestamptz not null default now()
);

alter table depot_a_purger enable row level security;

comment on table depot_a_purger is
  'Les fichiers du depot a retirer : notes avant la suppression d''un compte, '
  'effaces un par un quand le fichier est retire. Aucune policy : seule la '
  'cle de service y accede.';
