-- Les directs d'un professeur : quels jours, et combien de seances.
--
-- --- Pourquoi cette migration ----------------------------------------------
--
-- Un professeur annonce ses cours en direct nulle part. Une famille qui ouvre
-- sa fiche voit ses matieres, ses classes, son tarif a domicile — et rien sur
-- les seances qu'il tient chaque semaine, qui sont pourtant la raison pour
-- laquelle elle le suivrait. Elle doit demander, ou revenir au hasard.
--
-- L'etape `live_days` du parcours professeur pose les deux questions sur un
-- seul ecran. Ces deux colonnes sont l'endroit ou ses reponses se posent.
--
-- --- Ce que les colonnes contiennent ---------------------------------------
--
-- `live_days` : des codes de jours separes par des virgules — `MON,WED,SAT`.
-- La meme forme que `tutoring_days`, et pour la meme raison : la colonne ne
-- contient qu'une chose, des codes de jours. Un motif de semaine qu'il
-- faudrait deplier ailleurs se traduirait a deux endroits, et le jour ou l'un
-- des deux oublie un motif, la semaine arrive **vide** sans erreur. C'est
-- exactement ce qui est arrive a `institutions.work_days`.
--
-- `live_sessions_per_week` : un entier, ou NULL tant que la question n'a pas
-- ete posee. NULL et non zero : « je n'ai pas repondu » et « je ne fais aucun
-- direct » ne se disent pas pareil, et une fiche qui annonce « 0 seance par
-- semaine » est pire qu'une fiche qui n'en parle pas.
--
-- Les deux sont additives et facultatives : les comptes deja crees restent
-- valides, simplement sans ces reponses — qu'ils n'avaient jamais pu donner.

alter table teachers
  add column if not exists live_days              text not null default '',
  add column if not exists live_sessions_per_week integer;

-- Le nombre de seances est borne la ou il est ecrit, et non seulement dans la
-- liste deroulante du parcours. Une contrainte dans l'ecran ne protege que
-- l'ecran : la file de synchronisation ecrit la meme colonne sans la
-- traverser, et une fiche qui annoncerait « 40 seances par semaine » ne se
-- distingue pas d'une erreur de frappe.
--
-- Sept, parce qu'au-dela d'une seance par jour la semaine n'est plus ce qu'on
-- decrit. Un professeur qui en tient deux le meme jour le dira dans sa
-- description, pas dans ce compteur.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'teachers_live_sessions_bornees'
  ) then
    alter table teachers
      add constraint teachers_live_sessions_bornees
      check (live_sessions_per_week is null
             or (live_sessions_per_week between 1 and 7));
  end if;
end $$;

comment on column teachers.live_days is
  'Jours de direct, codes separes par des virgules (MON,WED). Etape live_days.';
comment on column teachers.live_sessions_per_week is
  'Seances en direct par semaine, 1 a 7. NULL = question non posee.';
