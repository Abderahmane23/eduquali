-- 0122 — Plus de limite de places par séance (28/12).
--
-- Demande du propriétaire : « supprimer totalement la notion de quinze élèves
-- par séance ; il n'y a pas de limite de places ». La règle tenait à deux
-- endroits : la contrainte `seats between 1 and 15` (0014) et la condition
-- `seats_taken < seats` de `claim_session_seat` (0015). Les deux partent.
--
-- `seats_taken` reste : c'est le nombre d'inscrits, que les écrans montrent.
-- `seats` reste aussi, sans effet, pour l'historique des cours déjà publiés.

begin;

alter table live_courses drop constraint if exists live_courses_seats_check;
alter table live_courses alter column seats drop not null;
alter table live_courses alter column seats set default null;

comment on column live_courses.seats is
  'Sans effet depuis 0122 (28/12) : il n''y a plus de limite de places par séance.';

/*
 * Prend une place : compte un inscrit de plus, tant que la séance est
 * ouverte. Plus de plafond. La mise à jour reste conditionnelle et atomique.
 */
create or replace function claim_session_seat(session text)
  returns boolean
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  touchees integer;
begin
  update live_sessions s
     set seats_taken = s.seats_taken + 1,
         updated_at = now()
   where s.id = session
     and s.status = 'PLANNED';

  get diagnostics touchees = row_count;
  return touchees > 0;
end;
$$;

revoke all on function claim_session_seat(text) from public, anon, authenticated;
grant execute on function claim_session_seat(text) to service_role;

commit;
