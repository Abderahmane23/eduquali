-- Deux failles, fermées (19/12).
--
-- --- 1. N'importe quel compte pouvait créer un établissement -----------------
--
-- La politique de 0002 (« gestion par son responsable ») couvrait `for all` :
-- lecture, création, modification, suppression, dès que `owner_id` vaut le
-- compte appelant. Un élève connecté pouvait donc créer une école à son nom,
-- avec la seule clé publique, et passer pour un établissement.
--
-- Or aucun client ne crée d'établissement : l'inscription d'une école le fait
-- côté serveur, avec la clé de service (`/auth/register`). La création et la
-- suppression sont donc retirées aux comptes ; le responsable garde la
-- modification de sa fiche.
--
-- --- 2. Une classe pouvait rattacher un compte qui n'est pas élève ----------
--
-- `ajouter_eleves` (0058) cherchait le compte par numéro, quel que soit son
-- rôle : le numéro d'un professeur ou d'un directeur, collé dans une liste
-- d'élèves, faisait entrer ce compte dans les groupes de la classe. Seul un
-- compte élève est désormais rattaché ; les autres restent « invités ».

begin;

drop policy if exists "etablissement : gestion par son responsable" on institutions;

drop policy if exists "etablissement : son responsable la modifie" on institutions;
create policy "etablissement : son responsable la modifie" on institutions
  for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create or replace function ajouter_eleves(
  p_institution text,
  p_classe      text,
  p_eleves      jsonb,
  p_par         uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_eleve   jsonb;
  v_nom     text;
  v_numero  text;
  v_compte  uuid;
  v_ajoutes integer := 0;
  v_refuses jsonb := '[]'::jsonb;
begin
  if not exists (
    select 1 from institution_classes
     where id = p_classe and institution_id = p_institution
  ) then
    raise exception 'classe introuvable dans cette ecole' using errcode = '42501';
  end if;

  for v_eleve in select * from jsonb_array_elements(coalesce(p_eleves, '[]'::jsonb))
  loop
    v_nom := btrim(coalesce(v_eleve->>'nom', ''));
    v_numero := regexp_replace(coalesce(v_eleve->>'numero', ''), '\D', '', 'g');
    if length(v_numero) > 9 and left(v_numero, 3) = '224' then
      v_numero := right(v_numero, 9);
    end if;

    if v_nom = '' or v_numero !~ '^[0-9]{9}$' then
      v_refuses := v_refuses || jsonb_build_object(
        'nom', v_nom,
        'numero', coalesce(v_eleve->>'numero', ''),
        'motif', case when v_nom = '' then 'nom manquant'
                      else 'numero invalide' end
      );
      continue;
    end if;

    -- Un compte ÉLÈVE seulement (19/12) : le numéro d'un professeur ou d'un
    -- directeur ne fait plus entrer ce compte dans la classe.
    v_compte := null;
    select id into v_compte from profiles
     where phone = v_numero and role = 'STUDENT';

    insert into institution_class_students
      (class_id, student_name, student_phone, student_user_id, added_by, status)
    values (
      p_classe,
      v_nom,
      v_numero,
      v_compte,
      p_par,
      case when v_compte is null then 'INVITED' else 'ACTIVE' end
    )
    on conflict do nothing;

    v_ajoutes := v_ajoutes + 1;
  end loop;

  return jsonb_build_object(
    'ajoutes', v_ajoutes,
    'refuses', v_refuses
  );
end;
$$;

revoke all on function ajouter_eleves(text, text, jsonb, uuid) from public;
revoke all on function ajouter_eleves(text, text, jsonb, uuid) from anon;
revoke all on function ajouter_eleves(text, text, jsonb, uuid) from authenticated;

commit;
