/*
 * =========================================================================
 * Le plafond des points des laboratoires, tenu par la base (24/12)
 * =========================================================================
 *
 * Revue du 24/12. La route `POST /labo/defis` lisait « deja credite ? »,
 * comptait les lignes du jour, puis creditait : trois requetes, sans verrou.
 *
 *   - Quatre-vingts requetes lancees ensemble lisaient toutes un compte sous
 *     le plafond : 800 points au lieu de 200.
 *   - Le plafond se comptait sur le jour ECRIT DANS L'IDENTIFIANT du defi, et
 *     le serveur accepte la veille, le jour et le lendemain (un telephone
 *     n'est pas toujours a l'heure) : trois plafonds dans la meme journee.
 *
 * Tout se fait donc ici, dans une seule fonction :
 *
 *   - un verrou par compte, tenu jusqu'a la fin de la transaction : deux
 *     requetes du meme eleve passent l'une apres l'autre ;
 *   - le plafond compte sur le jour du SERVEUR (UTC, qui est l'heure de la
 *     Guinee toute l'annee), quel que soit le jour ecrit dans l'identifiant.
 *
 * Pas d'index unique sur `reference` : le verrou suffit (la reference porte
 * le compte, donc deux credits du meme defi sont du meme eleve), et un index
 * pose sur un grand livre existant echouerait a la premiere ligne en double.
 */
begin;

create or replace function crediter_defi_de_labo(
  p_user      uuid,
  p_reference text,
  p_points    integer,
  p_plafond   integer
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_du_jour integer;
begin
  if p_user is null or p_reference is null or p_points is null or p_points <= 0 then
    raise exception 'credit de labo illisible' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('labo:' || p_user::text, 0));

  if exists (select 1 from point_ledger where reference = p_reference) then
    return jsonb_build_object('points', 0, 'deja', true, 'plafond', false);
  end if;

  select count(*) into v_du_jour
    from point_ledger
   where owner_id = p_user
     and reference like 'labo:%'
     and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';

  if v_du_jour >= p_plafond then
    return jsonb_build_object('points', 0, 'deja', false, 'plafond', true);
  end if;

  insert into point_ledger (owner_id, delta, reason, reference)
  values (p_user, p_points, 'Défi du labo réussi', p_reference);

  return jsonb_build_object('points', p_points, 'deja', false, 'plafond', false);
end;
$$;

comment on function crediter_defi_de_labo(uuid, text, integer, integer) is
  'Credite un defi de labo, une fois, sous le plafond du jour du serveur. '
  'Un verrou par compte : deux requetes simultanees passent l''une apres '
  'l''autre. Rend { points, deja, plafond }.';

revoke all on function crediter_defi_de_labo(uuid, text, integer, integer) from public;
revoke all on function crediter_defi_de_labo(uuid, text, integer, integer) from anon;
revoke all on function crediter_defi_de_labo(uuid, text, integer, integer) from authenticated;

commit;
