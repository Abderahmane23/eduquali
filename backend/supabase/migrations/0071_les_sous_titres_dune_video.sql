-- A8 : les sous-titres d'une video de cours.
--
-- Demande du 07/12, « lecteur : reprise, vitesse, sous-titres, chapitres,
-- points de controle ». La reprise, la vitesse et les reperes sont faits ; il
-- restait les sous-titres.
--
-- ===========================================================================
-- Une seule colonne, et pourquoi le fichier n'est pas dedans
-- ===========================================================================
--
-- Le fichier `.vtt` vit chez Cloudflare Stream, a cote de la video, depose
-- par l'API `captions`. Trois raisons de ne pas le garder ici :
--
--   * le lecteur du site est l'`iframe` de Stream, et il affiche tout seul
--     les pistes que Stream connait. Garder le fichier en base demanderait
--     de le lui reinjecter -- du travail pour retrouver ce qu'on avait ;
--   * un `.vtt` d'une heure de cours pese une trentaine de kilo-octets. Mille
--     cours feraient trente mega-octets de texte dans une table qu'on lit a
--     chaque ouverture de fiche ;
--   * une video supprimee emporte ses sous-titres. Deux endroits, c'est un
--     endroit qui survit a l'autre, et des sous-titres orphelins qu'aucun
--     ecran ne montre.
--
-- Cette colonne ne porte donc PAS le fichier. Elle porte la reponse a « y
-- en a-t-il, et dans quelle langue ? » -- la seule question que les ecrans
-- posent, et celle qu'on ne veut pas payer d'un aller-retour chez Cloudflare
-- a chaque ligne de liste.
--
-- `null` = aucun sous-titre. C'est le cas de la quasi-totalite des cours, et
-- c'est pourquoi la colonne est nullable plutot que `not null default ''` :
-- une chaine vide et `null` finiraient par vouloir dire la meme chose, et
-- l'un des deux serait oublie dans un `where`.
--
-- ===========================================================================
-- Ce que cette migration ne fait pas
-- ===========================================================================
--
-- Aucune politique RLS n'est touchee. Un sous-titre se lit exactement par qui
-- peut lire la video : c'est la route `/videos/:itemId/sous-titres` qui
-- redemande la ligne `course_items` avec le jeton de l'appelant, donc la
-- meme politique tranche. Ajouter une regle propre aux sous-titres creerait
-- une seconde verite sur « qui peut voir ce cours ».

alter table course_items
  add column if not exists subtitles_lang text;

comment on column course_items.subtitles_lang is
  'Langue des sous-titres deposes chez Stream (BCP-47, « fr »), ou null si '
  'la video n''en a pas. Le fichier .vtt lui-meme vit chez Stream.';

-- Une langue ouverte, pas n'importe quelle chaine.
--
-- Sans cette contrainte, une faute de frappe dans un appel -- « fra » au lieu
-- de « fr » -- se poserait en base, le client demanderait les sous-titres,
-- Stream repondrait 404, et l'ecran afficherait « pas de sous-titres » sur
-- une video qui en a. Le refus doit tomber a l'ecriture.
alter table course_items
  drop constraint if exists course_items_subtitles_lang_ouverte;

alter table course_items
  add constraint course_items_subtitles_lang_ouverte
  check (subtitles_lang is null or subtitles_lang in ('fr'));
