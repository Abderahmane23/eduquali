-- ===========================================================================
-- La verification des pieces d'un professeur (22/12)
-- ===========================================================================
--
-- Le serveur refuse un cours en direct tant que l'identite et le diplome du
-- professeur ne sont pas verifies (16/12), et rien ne les verifiait : aucun
-- ecran, aucune route. La pastille ne s'allumait qu'a la main, dans la base.
-- Le panneau de l'equipe (admin.eduquali.com) le fait desormais, piece par
-- piece.
--
-- --- 1. Ce que la decision laisse sur la piece -----------------------------
--
-- Le motif d'un refus est ecrit pour le professeur : c'est ce qu'il lit a
-- cote de « refuse, a reprendre », et ce qui lui evite de redeposer la meme
-- photo floue. QUI a decide ne s'ecrit pas ici : le journal d'audit le porte
-- deja, et la ligne est lisible par le professeur.

alter table teacher_documents
  add column if not exists motif_refus text,
  add column if not exists decide_le timestamptz;

alter table teacher_documents
  drop constraint if exists teacher_documents_motif_refus_longueur;
alter table teacher_documents
  add constraint teacher_documents_motif_refus_longueur
  check (motif_refus is null or char_length(motif_refus) <= 300);

comment on column teacher_documents.motif_refus is
  'Pourquoi la piece a ete refusee, dit au professeur. Nul tant qu''elle ne l''est pas.';
comment on column teacher_documents.decide_le is
  'Quand l''equipe a verifie ou refuse la piece. Qui l''a fait est dans le journal d''audit.';

-- La file de l'equipe : les pieces recues, pas encore tranchees.
create index if not exists teacher_documents_recues_idx
  on teacher_documents (updated_at)
  where status = 'UPLOADED';

-- --- 2. Un professeur ne se verifie pas lui-meme ---------------------------
--
-- La policy de 0002 est `for all using (teacher_id = my_teacher_id())`, sans
-- restriction de colonne. Avec la seule cle publique et son propre jeton :
--
--     PATCH /rest/v1/teacher_documents?id=eq.<sa piece>
--     { "status": "VERIFIED" }
--
-- Sans effet jusqu'ici : rien ne lisait ce statut pour accorder quoi que ce
-- soit. A partir de cette migration, l'identite d'un professeur se deduit de
-- ses pieces verifiees : il suffisait de l'ecrire. Meme barriere que
-- `teachers_guard` (0072), sur la meme question (0078) : seule la cle de
-- service, c'est-a-dire le serveur, pose un statut de verification.
--
-- Aucun client n'ecrit cette table directement (verifie : le site et
-- l'application passent par `/teacher/documents`, qui ecrit avec la cle de
-- service). Un client garde donc le droit de lire ses lignes et de les
-- supprimer, pas celui d'en decider l'etat.

create or replace function teacher_documents_guard() returns trigger as $$
begin
  if tg_op = 'INSERT' then
    if new.status is distinct from 'PENDING_UPLOAD'
       or new.motif_refus is not null
       or new.decide_le is not null then
      raise exception
        'L''etat d''une piece se pose par le serveur, pas depuis le client.';
    end if;
    return new;
  end if;

  if new.status is distinct from old.status
     or new.motif_refus is distinct from old.motif_refus
     or new.decide_le is distinct from old.decide_le
     or new.storage_path is distinct from old.storage_path
     or new.teacher_id is distinct from old.teacher_id
     or new.type is distinct from old.type then
    raise exception
      'La verification d''une piece releve de l''equipe, pas du client.';
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke all on function teacher_documents_guard() from public;
revoke all on function teacher_documents_guard() from anon;
revoke all on function teacher_documents_guard() from authenticated;

drop trigger if exists teacher_documents_guard_etat on teacher_documents;
create trigger teacher_documents_guard_etat
  before insert or update on teacher_documents
  for each row
  when (not appelant_de_service())
  execute function teacher_documents_guard();
