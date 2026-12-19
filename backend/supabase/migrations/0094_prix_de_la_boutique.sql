-- =============================================================================
-- 0094 — Les prix de la boutique, fixés par le propriétaire (19/12)
-- =============================================================================
--
-- « 1000 pour les 600 Mo, etc. » Les prix de 0090 (300 / 500 / 900 / 300)
-- étaient une proposition. Le reste suit la même échelle :
--
--   600 Mo   1 000 points
--   1 Go     1 500 points
--   2 Go     3 000 points
--   AirPods  1 000 points la participation au tirage
--
-- Un échange déjà fait garde son prix : `redemptions.points_spent` garde les points
-- dépensés au moment de l'échange, rien ne le réécrit ici.
-- =============================================================================

begin;

update shop_items set points_price = 1000 where id = 'lot_forfait_600mo';
update shop_items set points_price = 1500 where id = 'lot_forfait_1go';
update shop_items set points_price = 3000 where id = 'lot_forfait_2go';
update shop_items set points_price = 1000 where id = 'lot_airpods';

commit;
