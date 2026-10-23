-- La bande-annonce d'un cours : les quinze premieres secondes.
--
-- --- Pourquoi une colonne, et pas un calcul -------------------------------
--
-- L'extrait n'est pas une vue sur la premiere video : c'est un ASSET a part,
-- decoupe par Cloudflare Stream, qui ne contient materiellement que ces
-- quinze secondes.
--
-- La raison tient en une phrase : la bande-annonce est servie a qui n'a PAS
-- achete. Un lecteur qui s'arrete a quinze secondes se contourne en avancant
-- la barre — et ce qu'on y gagne n'est pas une capture d'ecran, c'est le
-- cours entier, gratuitement.
--
-- --- Pourquoi un etat ------------------------------------------------------
--
-- Le decoupage est asynchrone, comme tout transcodage. Entre la demande et
-- l'extrait lisible, il y a une minute ou la fiche ne doit RIEN montrer
-- plutot qu'un cadre noir : une bande-annonce cassee se lit comme un cours
-- casse, et c'est la premiere chose qu'une famille verrait du produit.
--
-- `NULL` veut dire « pas encore demande » — le cas de tous les cours publies
-- avant aujourd'hui, et ils restent parfaitement vendables sans extrait.

alter table video_courses
  add column if not exists trailer_video_id text,
  add column if not exists trailer_status   text
    check (trailer_status is null
           or trailer_status in ('TRANSFERRING', 'READY', 'FAILED'));

comment on column video_courses.trailer_video_id is
  'L''asset Stream de l''extrait, decoupe des quinze premieres secondes.';
comment on column video_courses.trailer_status is
  'Le vocabulaire de _lib/stream.ts : TRANSFERRING pendant le decoupage, READY quand il se lit, FAILED sinon. NULL = jamais demande.';

-- Le meme vocabulaire que le module du fournisseur, et pas un troisieme.
-- `_lib/stream.ts` rend TRANSFERRING | READY | FAILED ; ecrire « PENDING »
-- ici obligerait a traduire a chaque lecture, et une traduction oubliee
-- laisse un extrait bloque pour toujours sans que rien ne le signale.

-- --- Qui peut la voir -------------------------------------------------------
--
-- Tout le monde, et c'est tout l'interet : `course_items` est fermee aux
-- non-acheteurs depuis la migration 0010, donc une famille qui n'a pas achete
-- ne peut RIEN lire du cours — pas meme de quoi decider de l'acheter.
--
-- Ces deux colonnes vivent sur `video_courses`, dont la lecture est deja
-- publique pour les cours en vente. Il n'y a donc aucune politique a ecrire :
-- l'extrait suit la fiche, et la fiche est la vitrine.
--
-- L'adresse de lecture, elle, reste signee pour quelques minutes et se
-- demande au Worker. Une bande-annonce publique n'est pas une adresse
-- publique.
