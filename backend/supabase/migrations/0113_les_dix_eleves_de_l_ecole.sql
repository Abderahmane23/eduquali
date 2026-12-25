/*
 * =========================================================================
 * Olympiades : Conakry d'abord, et dix élèves choisis par école (25/12)
 * =========================================================================
 *
 * Décision du propriétaire : « les Olympiades, pour un début, ne couvrent
 * que la ville de Conakry ; chaque établissement doit préciser les dix
 * étudiants qu'il décide d'inscrire ».
 *
 * Avant : une école inscrite faisait courir toutes ses classes, et les
 * élèves sans école couraient avec leur ville. Maintenant : une école de
 * Conakry inscrit EXACTEMENT dix de ses élèves ; ces dix forment son équipe.
 * La ville est vérifiée par le serveur (`_lib/olympiades.ts`, `aConakry`),
 * pas ici : elle est écrite en texte libre, avec ses treize communes.
 *
 * --- Pourquoi une fonction pour choisir --------------------------------
 *
 * Remplacer la liste se fait d'un bloc : on ne doit jamais lire une équipe
 * de sept parce que l'enregistrement s'est arrêté au milieu. La fonction
 * vérifie aussi que chacun est un élève ACTIF d'une classe de CETTE école,
 * et qu'il a un compte : sans compte, il ne peut pas passer l'épreuve, et le
 * relais (8 sur 10) serait perdu d'avance.
 */
begin;

create table if not exists olympiades_selection (
  saison_id         text not null references olympiades_saisons (id) on delete cascade,
  institution_id    text not null references institutions (id) on delete cascade,
  class_student_id  text not null references institution_class_students (id) on delete cascade,
  student_user_id   uuid not null references profiles (id) on delete cascade,
  choisi_le         timestamptz not null default now(),
  primary key (saison_id, class_student_id),
  unique (saison_id, student_user_id)
);

alter table olympiades_selection enable row level security;
-- Aucune politique : seul le serveur lit et écrit.

comment on table olympiades_selection is
  'Les dix élèves qu''une école de Conakry inscrit à une saison (0113). Ils '
  'forment son équipe.';

create or replace function choisir_les_dix(p_saison text, p_institution text, p_eleves text[])
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_valides integer;
begin
  if p_eleves is null or array_length(p_eleves, 1) is distinct from 10
     or (select count(distinct e) from unnest(p_eleves) e) <> 10 then
    raise exception 'dix eleves differents sont attendus' using errcode = '22023';
  end if;

  select count(*) into v_valides
    from institution_class_students s
    join institution_classes c on c.id = s.class_id
   where s.id = any (p_eleves)
     and s.status = 'ACTIVE'
     and s.student_user_id is not null
     and c.institution_id = p_institution;

  if v_valides <> 10 then
    raise exception 'un eleve choisi n''est pas un eleve actif de cette ecole' using errcode = '22023';
  end if;

  delete from olympiades_selection
   where saison_id = p_saison and institution_id = p_institution;

  insert into olympiades_selection (saison_id, institution_id, class_student_id, student_user_id)
  select p_saison, p_institution, s.id, s.student_user_id
    from institution_class_students s
   where s.id = any (p_eleves);

  insert into olympiades_inscriptions (saison_id, institution_id)
  values (p_saison, p_institution)
  on conflict (saison_id, institution_id) do nothing;

  return 10;
end;
$$;

comment on function choisir_les_dix(text, text, text[]) is
  'Remplace d''un bloc les dix élèves d''une école pour une saison, et '
  'l''inscrit. Refuse tout autre nombre, et tout élève hors de l''école.';

revoke all on function choisir_les_dix(text, text, text[]) from public;
revoke all on function choisir_les_dix(text, text, text[]) from anon;
revoke all on function choisir_les_dix(text, text, text[]) from authenticated;

comment on table olympiades_inscriptions is
  'Les écoles inscrites à une saison. Depuis 0113 : seulement celles de '
  'Conakry, avec leurs dix élèves (olympiades_selection).';

commit;
