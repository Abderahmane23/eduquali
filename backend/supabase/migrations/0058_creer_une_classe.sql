-- Creer une classe, ses matieres et tous leurs groupes — d'un seul bloc.
--
-- --- Pourquoi une fonction, et pas six appels du Worker ------------------
--
-- Poser « Terminale A » avec ses sept matieres demande, au minimum :
--
--   1. la classe ;
--   2. sept lignes `institution_class_subjects` ;
--   3. le groupe de la classe ;
--   4. sept groupes de matiere, chacun rattache au premier.
--
-- Seize ecritures. PostgREST n'a pas de transaction : seize appels, c'est
-- seize occasions de s'arreter au milieu — un reseau guineen qui coupe, un
-- Worker qui atteint sa limite de temps, un professeur efface entre deux
-- appels.
--
-- Ce que laisserait un import a moitie fait : une classe avec trois groupes
-- sur sept. **Et personne ne saurait lesquels manquent** — ni le directeur,
-- qui voit sa classe creee, ni les quatre professeurs, qui ne voient
-- simplement rien apparaitre. C'est la forme de panne que ce depot produit
-- le plus : un etat incomplet qui ressemble a un etat normal.
--
-- Une fonction PL/pgSQL est une transaction. Elle aboutit entiere, ou elle
-- ne laisse rien.
--
-- --- Rejouable, et c'est ce qui permet de reessayer ---------------------
--
-- `on conflict do nothing` sur les groupes, `unique (kind, source_id)` les
-- departage. Relancer apres une coupure complete ce qui manque sans rien
-- dupliquer — ce qui est exactement ce qu'un directeur fera : il reappuie.

create or replace function creer_classe(
  p_institution text,
  p_nom         text,
  p_niveau      text,
  -- [{ "subjectId": "...", "teacherId": "..." }, ...]
  p_matieres    jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_classe   text;
  v_groupe   text;
  v_matiere  jsonb;
  v_lien     text;
  v_nom_mat  text;
  v_crees    integer := 0;
begin
  if p_institution is null or btrim(coalesce(p_nom, '')) = '' then
    raise exception 'ecole et nom de classe requis' using errcode = '22023';
  end if;

  /*
   * La classe. `on conflict` sur `(institution_id, name)` : reappuyer apres
   * une coupure retrouve la classe au lieu d'en creer une seconde, et deux
   * « Terminale A » dans la meme ecole seraient indistinguables a l'ecran.
   */
  insert into institution_classes (institution_id, name, level_id)
  values (p_institution, btrim(p_nom), p_niveau)
  on conflict (institution_id, name) do update set name = excluded.name
  returning id into v_classe;

  -- Le groupe de la classe. Son `source_id` est la classe elle-meme.
  insert into chat_groups (kind, source_id, name)
  values ('CLASSE_ECOLE', v_classe, btrim(p_nom))
  on conflict (kind, source_id) do update set name = excluded.name
  returning id into v_groupe;

  /*
   * Les matieres, et leurs groupes.
   *
   * Chaque groupe porte `parent_id = v_groupe` : c'est ce qui fait l'arbre
   * que l'ecran du telephone replie. Le nom recopie est celui de la matiere
   * — « Mathematiques », pas « Mathematiques de Terminale A » : il
   * s'affiche DANS la classe, qui porte deja son nom.
   */
  for v_matiere in select * from jsonb_array_elements(coalesce(p_matieres, '[]'::jsonb))
  loop
    select name into v_nom_mat
      from subjects
     where id = v_matiere->>'subjectId';

    if v_nom_mat is null then
      raise exception 'matiere inconnue : %', v_matiere->>'subjectId'
        using errcode = '23503';
    end if;

    insert into institution_class_subjects (class_id, subject_id, teacher_id)
    values (v_classe, v_matiere->>'subjectId', v_matiere->>'teacherId')
    on conflict (class_id, subject_id) do update
      set teacher_id = excluded.teacher_id
    returning id into v_lien;

    insert into chat_groups (kind, source_id, name, parent_id)
    values ('MATIERE', v_lien, v_nom_mat, v_groupe)
    on conflict (kind, source_id) do update
      set name = excluded.name, parent_id = excluded.parent_id;

    v_crees := v_crees + 1;
  end loop;

  return jsonb_build_object(
    'classeId', v_classe,
    'groupeId', v_groupe,
    'matieres', v_crees
  );
end;
$$;

comment on function creer_classe(text, text, text, jsonb) is
  'Cree une classe, ses matieres et tous leurs groupes en UNE transaction. '
  'Rejouable : relancer apres une coupure complete ce qui manque sans rien '
  'dupliquer.';

revoke all on function creer_classe(text, text, text, jsonb) from public;
revoke all on function creer_classe(text, text, text, jsonb) from anon;
revoke all on function creer_classe(text, text, text, jsonb) from authenticated;

-- =========================================================================
-- Les eleves, par lot
-- =========================================================================
--
-- Un directeur colle une liste. Trente lignes, parfois cent. Les inserer une
-- par une par PostgREST serait cent allers-retours, et un echec au
-- cinquante-septieme laisserait une classe a moitie remplie sans dire
-- laquelle des deux moities est la bonne.
--
-- --- Ce qui est tolere, et ce qui arrete tout --------------------------
--
-- Un numero mal forme **n'arrete pas l'import** : il est rendu dans
-- `refuses`, avec son nom, pour que le directeur corrige ces lignes-la. Tout
-- arreter pour une faute de frappe sur la ligne 57 obligerait a tout
-- recommencer, et c'est ainsi qu'on finit par saisir les eleves un par un.
--
-- Ce qui arrete : une classe qui n'appartient pas a l'ecole. La verification
-- est faite par le Worker avant l'appel, et refaite ici — la fonction porte
-- `security definer`, donc elle ne doit jamais croire son appelant sur
-- parole.
create or replace function ajouter_eleves(
  p_institution text,
  p_classe      text,
  -- [{ "nom": "...", "numero": "620121212" }, ...]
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
    -- La meme forme que partout : neuf chiffres, sans indicatif.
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

    /*
     * Le compte de l'eleve, s'il en a un. C'est ce qui le fera entrer dans
     * les groupes : `est_membre_groupe` compare `student_user_id`.
     *
     * Nul la plupart du temps — un import de debut d'annee precede les
     * comptes. La ligne reste `INVITED` et se rattachera le jour ou l'eleve
     * s'inscrit avec ce numero.
     */
    select id into v_compte from profiles where phone = v_numero;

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

comment on function ajouter_eleves(text, text, jsonb, uuid) is
  'Ajoute une liste d''eleves a une classe. Une ligne fautive est RENDUE, '
  'elle n''arrete pas l''import : tout annuler pour une faute de frappe '
  'ligne 57 fait saisir les eleves un par un.';

revoke all on function ajouter_eleves(text, text, jsonb, uuid) from public;
revoke all on function ajouter_eleves(text, text, jsonb, uuid) from anon;
revoke all on function ajouter_eleves(text, text, jsonb, uuid) from authenticated;
