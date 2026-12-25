/*
 * =========================================================================
 * Le panneau de l'équipe regarde avant de décider (25/12)
 * =========================================================================
 *
 * Deux demandes du propriétaire :
 *
 *   1. « la vérification [d'un établissement] se fait après lecture des
 *      documents ». Un établissement ne déposait AUCUNE pièce : l'équipe le
 *      vérifiait sur sa seule parole. Il dépose maintenant ses documents
 *      (agrément, registre, pièce du responsable), et la route de décision
 *      refuse « vérifié » tant qu'un document n'a pas été ouvert par
 *      l'équipe (`ouvert_le`).
 *
 *   2. « valider [une vidéo] pour publication ». Un professeur publiait seul.
 *      Son « publier » met désormais le cours EN_REVUE ; l'équipe le regarde
 *      et le publie, ou le renvoie avec un motif.
 */
begin;

/* --- 1. Les documents d'un établissement ------------------------------- */

create table if not exists institution_documents (
  id              text primary key default gen_random_uuid()::text,
  institution_id  text not null references institutions (id) on delete cascade,
  type            text not null check (type in ('AGREMENT', 'REGISTRE', 'IDENTITE_RESPONSABLE', 'AUTRE')),
  storage_path    text not null check (storage_path like 'ecoles/' || institution_id || '/%' and storage_path !~ '\.\.'),
  nom             text check (nom is null or char_length(nom) <= 200),
  size_bytes      integer check (size_bytes is null or size_bytes between 1 and 10485760),
  -- Qui de l'équipe l'a ouvert, et quand : sans cela, « vérifié » est refusé.
  ouvert_le       timestamptz,
  ouvert_par      uuid references profiles (id) on delete set null,
  created_at      timestamptz not null default now()
);

create index if not exists institution_documents_ecole_idx on institution_documents (institution_id, created_at);

alter table institution_documents enable row level security;
-- Aucune politique : l'établissement et l'équipe passent par le serveur.

comment on table institution_documents is
  'Les pièces d''un établissement pour sa vérification (0114). La route de '
  'décision exige qu''elles aient toutes été ouvertes par l''équipe.';

/* --- 2. Une vidéo attend la validation de l'équipe ----------------------- */

alter table video_courses drop constraint if exists video_courses_status_check;
alter table video_courses
  add constraint video_courses_status_check
  check (status in ('DRAFT', 'EN_REVUE', 'PUBLISHED', 'HIDDEN'));

alter table video_courses add column if not exists revue_motif text check (revue_motif is null or char_length(revue_motif) <= 600);
alter table video_courses add column if not exists revu_par uuid references profiles (id) on delete set null;
alter table video_courses add column if not exists revu_le timestamptz;

comment on column video_courses.revue_motif is
  'Pourquoi l''équipe a renvoyé le cours au professeur (0114). Il le lit.';

commit;
