-- 0118 — Ce que l'élève a vu d'un cours vidéo (27/12, soir).
--
-- --- La demande ----------------------------------------------------------------
--
-- Les nouveaux tableaux de bord montrent « 3 vidéos sur 8 » sous un cours
-- commencé. Le lecteur notait les vidéos ouvertes dans le navigateur
-- seulement : l'accueil ne pouvait pas le dire, et un autre appareil
-- repartait de zéro.
--
-- --- Ce que la table tient, et ce qu'elle ne tient pas ------------------------------
--
-- Une ligne par élève et par vidéo ouverte, l'heure de la dernière ouverture.
-- Ce n'est pas une vue payée : celles-là restent dans `course_views` (0042),
-- trente secondes au moins, une par personne et par jour. Ici, ouvrir suffit,
-- comme dans le lecteur depuis le 20/12.
--
-- `course_id` est recopié pour lire « par cours » sans remonter les chapitres
-- à chaque accueil ; le Worker le vérifie contre l'élément avant d'écrire.
--
-- --- Qui lit, qui écrit --------------------------------------------------------------
--
-- Chacun lit ses lignes. Aucune politique d'écriture : tout passe par le
-- Worker, comme pour `course_views`.

begin;

create table if not exists course_item_seen (
  viewer_id  uuid not null references profiles (id) on delete cascade,
  item_id    text not null references course_items (id) on delete cascade,
  course_id  text not null references video_courses (id) on delete cascade,
  seen_at    timestamptz not null default now(),
  primary key (viewer_id, item_id)
);

-- L'accueil demande « qu'a-t-il vu, cours par cours, le plus récent d'abord ».
create index if not exists course_item_seen_eleve_idx
  on course_item_seen (viewer_id, seen_at desc);

alter table course_item_seen enable row level security;

drop policy if exists "vu : chacun les siennes" on course_item_seen;
create policy "vu : chacun les siennes" on course_item_seen
  for select using (viewer_id = auth.uid());

comment on table course_item_seen is
  'Les vidéos qu''un élève a ouvertes, une ligne par vidéo (0118). Lues par l''accueil pour « 3 vidéos sur 8 » ; écrites par le Worker seulement.';

commit;
