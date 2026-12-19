-- La boutique : des forfaits internet et des AirPods, plus de téléphone (19/12).
--
-- Demande du propriétaire : « change all the objects in the boutique for pass
-- internet with difference in GB — 600 Mo, 1 Go et 2 Go —, AirPods, no
-- phones ».
--
-- Les anciens lots sont désactivés, et non supprimés : des demandes d'échange
-- (`redemptions`) et des participations aux tirages s'y rattachent, et elles
-- sont la trace de points dépensés. Le semis (`shared/seed/catalog.json`) dit
-- la même chose pour une base neuve.
--
-- Les prix en points suivent l'échelle des forfaits d'avant, relevée avec le
-- barème du 19/12 (0089) : une séance suivie rapporte désormais 100 points.

begin;

update shop_items
   set active = false, updated_at = now()
 where id not in ('lot_forfait_600mo', 'lot_forfait_1go', 'lot_forfait_2go', 'lot_airpods');

insert into shop_items (id, name, summary, image, points_price, value_gnf, stock, position, kind, draws_at, active)
values
  ('lot_forfait_600mo', 'Forfait internet 600 Mo', 'De quoi suivre deux séances en direct.',
   '', 300, 9000, 100, 0, 'DIRECT', null, true),
  ('lot_forfait_1go', 'Forfait internet 1 Go',
   'De quoi suivre quatre séances en direct, ou télécharger une dizaine de cours vidéo.',
   '', 500, 15000, 50, 1, 'DIRECT', null, true),
  ('lot_forfait_2go', 'Forfait internet 2 Go', 'De quoi tenir deux semaines de séances en direct.',
   '', 900, 30000, 30, 2, 'DIRECT', null, true),
  ('lot_airpods', 'AirPods', 'Écouteurs sans fil. Mis au tirage : chaque entrée est une chance.',
   '', 300, 1500000, 1, 3, 'RAFFLE', now() + interval '30 days', true)
on conflict (id) do update set
  name = excluded.name,
  summary = excluded.summary,
  image = excluded.image,
  points_price = excluded.points_price,
  value_gnf = excluded.value_gnf,
  position = excluded.position,
  kind = excluded.kind,
  active = true,
  updated_at = now();

commit;
