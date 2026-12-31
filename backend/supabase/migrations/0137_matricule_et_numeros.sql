-- 0137 — Le matricule d'un élève, et les numéros en 00224 (31/12).
--
-- L'import d'un fichier Excel (31/12) lit trois colonnes : le nom, le
-- téléphone et, quand l'établissement en a un, le matricule ou code de
-- l'élève. Il est gardé tel qu'écrit, 40 caractères au plus.
--
-- `ajouter_eleves` retirait l'indicatif `224`, mais pas le `00` qui le
-- précède dans les carnets d'adresses anciens (`00224 622 …`) : la ligne
-- était refusée comme « numéro invalide ». Le site normalise déjà avant
-- l'envoi ; le serveur le fait désormais lui aussi, dans le même ordre que
-- `numeroNational` (le `00`, puis `224`, puis le zéro de tête, chacun
-- seulement s'il reste plus de neuf chiffres).

begin;

alter table institution_class_students
  add column if not exists matricule text
    check (matricule is null or char_length(matricule) <= 40);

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
  v_eleve     jsonb;
  v_nom       text;
  v_numero    text;
  v_matricule text;
  v_compte    uuid;
  v_ajoutes   integer := 0;
  v_refuses   jsonb := '[]'::jsonb;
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
    if length(v_numero) > 9 and left(v_numero, 2) = '00' then
      v_numero := substr(v_numero, 3);
    end if;
    if length(v_numero) > 9 and left(v_numero, 3) = '224' then
      v_numero := substr(v_numero, 4);
    end if;
    if length(v_numero) > 9 and left(v_numero, 1) = '0' then
      v_numero := substr(v_numero, 2);
    end if;
    v_matricule := nullif(left(btrim(coalesce(v_eleve->>'matricule', '')), 40), '');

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
      (class_id, student_name, student_phone, student_user_id, added_by, status, matricule)
    values (
      p_classe,
      v_nom,
      v_numero,
      v_compte,
      p_par,
      case when v_compte is null then 'INVITED' else 'ACTIVE' end,
      v_matricule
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
