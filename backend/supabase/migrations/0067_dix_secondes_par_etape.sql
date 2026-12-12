-- =========================================================================
-- 0067 — Dix secondes par etape, et non six
-- =========================================================================
--
-- Demande du 15/11 : « The steps must stay 10 second by default ».
--
-- Le defaut vivait a trois endroits, et c'est pour cela qu'il figure dans une
-- migration plutot que dans le seul formulaire :
--
--   * `quiz_steps.secondes` — la colonne, ici ;
--   * le schema de validation du serveur (`.default(10)`) ;
--   * le champ « Temps de reponse » du formulaire web.
--
-- Les trois comptent, et pour des raisons differentes. Le formulaire decide
-- ce que voit l'auteur d'un quiz. Le serveur decide ce qui arrive quand le
-- champ n'est pas envoye du tout — l'application Android ne l'envoie pas. La
-- colonne decide ce qui arrive quand une etape est inseree sans passer par
-- l'API : un script de reprise, une correction a la main dans le tableau de
-- bord Supabase. N'en changer qu'un donne un quiz dont les etapes durent six
-- secondes ou dix selon le chemin par lequel elles sont entrees, et rien ne
-- le signale.
--
-- --- Ce que cette migration ne touche pas -------------------------------
--
-- Les etapes **deja ecrites**. Leur duree a ete choisie, parfois a la main
-- par un professeur, et un `update` global la remplacerait sans que personne
-- l'ait demande. Un defaut de colonne ne vaut que pour les lignes a venir.
--
-- La borne reste `between 3 and 300` : seule la valeur par defaut change.

begin;

alter table quiz_steps
  alter column secondes set default 10;

commit;
