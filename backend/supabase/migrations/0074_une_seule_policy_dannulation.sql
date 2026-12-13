-- ===========================================================================
-- Une seule policy d'annulation, et elle est bornee
-- ===========================================================================
--
-- --- Le defaut de 0073, et comment il a ete vu --------------------------
--
-- 0073 voulait borner `"inscriptions : annulation par le parent"` (0004:130),
-- qui s'appelle « annulation » et autorisait **tout** changement de statut --
-- une demande pouvait passer a `ACCEPTED` directement sur PostgREST, sans que
-- l'etablissement l'ait acceptee.
--
-- Elle a fait `drop policy if exists` sur ce nom-la, puis recree une policy
-- bornee du meme nom. Le `drop` n'a rien trouve : **0064 renomme en masse
-- toute policy dont le nom contient « parent »** (lignes 357-366), et
-- celle-ci etait devenue `"inscriptions : annulation par le eleve"` le jour
-- ou `parents` est devenue `students`.
--
-- Resultat : deux policies cote a cote. Les policies d'une meme table se
-- cumulent par OU -- il suffit qu'une seule autorise -- donc l'ancienne, sans
-- borne, rendait la nouvelle sans effet. **0073 n'a rien corrige du tout sur
-- cette table.**
--
-- Ce n'est pas la lecture des migrations qui l'a montre, c'est
-- l'interrogation de `pg_policies` apres la pose. Les migrations disent ce
-- qu'on a voulu ; la base dit ce qu'il y a. Quand un nom a pu etre reecrit
-- par une migration anterieure, les deux ne coincident plus.
--
-- --- Ce que celle-ci fait -----------------------------------------------
--
-- Elle retire les deux noms et n'en pose qu'un, ecrit dans le vocabulaire
-- d'aujourd'hui : l'eleve est titulaire de son compte depuis 0064, il n'y a
-- plus de parent.
-- ===========================================================================

drop policy if exists "inscriptions : annulation par le eleve"
  on enrolment_requests;
drop policy if exists "inscriptions : annulation par l'eleve"
  on enrolment_requests;
-- Celle que 0073 a posee, sous le nom d'avant le renommage.
drop policy if exists "inscriptions : annulation par le parent"
  on enrolment_requests;

-- Annuler, c'est passer d'une demande en cours a `CANCELLED`. Rien d'autre.
-- `student_id` et non `parent_id` : 0064 a renomme la colonne, et
-- `my_parent_id()` a survecu en alias -- la fonction existe donc, et un
-- predicat qui nomme l'ancienne colonne a l'air juste jusqu'a la pose.
create policy "inscriptions : annulation par l'eleve" on enrolment_requests
  for update to authenticated
  using (student_id = my_parent_id() and status in ('SENT', 'VIEWED'))
  with check (student_id = my_parent_id() and status = 'CANCELLED');

comment on table enrolment_requests is
  'Une demande d''inscription. Son statut est arbitre par l''etablissement : '
  'l''eleve ne peut que l''annuler tant qu''elle est en cours.';
