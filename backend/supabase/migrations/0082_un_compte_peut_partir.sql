-- 0082 — Un compte peut partir, meme s'il a gagne des points.
--
-- --- Ce qui etait casse -----------------------------------------------------
--
-- `point_ledger` est en ajout seul, et c'est voulu : on corrige un solde par
-- une ecriture inverse, jamais en reecrivant l'histoire. Mais sa cle vers le
-- compte est en `on delete cascade`, et le declencheur refusait AUSSI cette
-- suppression-la. Un compte qui avait gagne un seul point ne pouvait donc
-- plus etre supprime — alors que nos mentions legales le promettent a qui le
-- demande. Trouve le 16/12, en repetant un menage de comptes d'essai.
--
-- --- L'exception, et rien de plus -------------------------------------------
--
-- Une ligne ne part que si son compte N'EXISTE PLUS : c'est le cas pendant la
-- cascade, et jamais autrement. Effacer des points a la main, ou en changer le
-- nombre, reste refuse comme avant, pour tout le monde.
--
-- `security definer` : la table des comptes n'est pas lisible par le role qui
-- declenche. `search_path` vide, donc chaque nom est ecrit en entier.

create or replace function public.point_ledger_append_only() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE'
     and not exists (select 1 from auth.users u where u.id = old.owner_id) then
    return old;
  end if;

  raise exception
    'point_ledger est en ajout seul : corriger par une ecriture inverse '
    '(delta negatif) au lieu de modifier ou supprimer la ligne %.',
    old.id;
end;
$$;

revoke all on function public.point_ledger_append_only() from public, anon, authenticated;
