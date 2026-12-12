-- Une séquence monotone sur les messages, pour lire en delta (27/10).
--
-- =========================================================================
-- Ce que ça remplace, et ce que ça coûtait
-- =========================================================================
--
-- `GET /chat/groups/:id/messages` rend **les cinquante derniers, en entier**,
-- à chaque appel. L'écran du téléphone appelle toutes les dix secondes.
--
-- Mesuré sur la forme de la réponse : 50 messages × ~290 octets ≈ **14,5 Ko
-- par tour**, soit près de **90 Ko par minute** écran ouvert. Une heure de
-- groupe ouvert coûte environ 5 Mo de forfait guinéen pour transporter
-- quinze fois la même chose.
--
-- L'idée vient d'*Iris*, la file de synchronisation de Messenger (2014) : une
-- suite **totalement ordonnée** de mises à jour, et un curseur par lecteur.
-- Le client dit où il en est, le serveur n'envoie que la suite. Meta a publié
-- **−40 % de données** hors média sur ce seul changement.
--
-- =========================================================================
-- Pourquoi une séquence, et PAS `created_at`
-- =========================================================================
--
-- C'est le point délicat, et c'est pour cela que cette migration existe
-- plutôt qu'un simple `?since=<date>`.
--
-- `created_at` a des **égalités**. Deux messages écrits dans la même
-- milliseconde — quinze personnes dans un groupe, une consigne qui part, et
-- c'est arrivé — portent la même date. Un curseur `created_at > X` en saute
-- alors un, **définitivement et en silence** : il ne sera jamais redemandé,
-- parce que le curseur a déjà dépassé sa date.
--
-- Un message perdu qu'aucune erreur ne signale, dans un groupe où un
-- professeur donne des consignes. C'est exactement la famille de défauts de
-- ce dépôt : un échec qui ressemble à un état normal.
--
-- `bigserial` n'a pas d'égalités. C'est la seule propriété qui compte ici.
--
-- =========================================================================
-- Pourquoi la séquence est GLOBALE et non par groupe
-- =========================================================================
--
-- Une séquence par groupe serait plus élégante — des curseurs petits, qui
-- repartent de 1 pour chaque groupe. Elle demande un compteur par groupe et
-- une écriture sérialisée pour l'incrémenter : deux messages simultanés dans
-- le même groupe se disputeraient la même ligne.
--
-- Une séquence globale est tirée par Postgres sans verrou, et le curseur
-- reste correct : le client filtre déjà sur son groupe, donc des trous dans
-- la suite qu'il voit sont normaux et sans conséquence. Il ne lui demande
-- que d'être **croissante**, pas d'être dense.

alter table chat_messages
  add column if not exists seq bigint;

-- La séquence, posée après coup : `add column bigserial` n'existe pas sur une
-- table en place. On crée la séquence, on la rattache, puis on remplit les
-- lignes existantes.
create sequence if not exists chat_messages_seq owned by chat_messages.seq;

alter table chat_messages
  alter column seq set default nextval('chat_messages_seq');

-- Les lignes déjà là, numérotées dans leur ordre de création.
--
-- `where seq is null` : la migration est **relançable**. Rejouée, elle ne
-- renumérote pas ce qui l'est déjà — et renuméroter invaliderait tous les
-- curseurs que les téléphones ont en mémoire, ce qui leur ferait redemander
-- la conversation entière.
update chat_messages
   set seq = nextval('chat_messages_seq')
 where seq is null;

alter table chat_messages
  alter column seq set not null;

-- --- L'index, et pourquoi dans cet ordre ------------------------------------
--
-- `(group_id, seq)` : le groupe d'abord, parce que c'est l'égalité ; la
-- séquence ensuite, parce que c'est l'intervalle. L'inverse obligerait
-- Postgres à balayer toutes les séquences pour y trouver un groupe.
--
-- Il remplace l'usage de `chat_messages_group_idx (group_id, created_at desc)`
-- pour la lecture en delta. L'ancien reste : il sert la lecture par page vers
-- le passé (`before`), qui est ordonnée par date et le restera — un humain
-- remonte dans une conversation par dates, pas par numéros.
create index if not exists chat_messages_delta_idx
  on chat_messages (group_id, seq);

-- === Ce qui reste cote serveur, et n'est pas ici ========================
--
--   * `GET /chat/groups/:id/messages?since=<seq>` rend **ce qui suit**, par
--     ordre de `seq` croissant, et le plus grand `seq` rendu sous le nom
--     `latestSeq`. Sans `since`, le comportement actuel est conserve : les
--     cinquante derniers, par date decroissante — c'est ce que le site
--     attend, et il n'a pas a changer en meme temps.
--   * Le telephone garde `latestSeq` **par groupe** et le renvoie. Un tour
--     sans rien de neuf passe alors de 14,5 Ko a une vingtaine d'octets.
--   * Un `since` plus grand que tout ce qui existe rend une liste vide, pas
--     une erreur : c'est l'etat normal d'une conversation calme.
--
-- === Le piege a eviter cote client ======================================
--
-- Un curseur garde en memoire **et perdu a la fermeture** ferait redemander
-- la conversation entiere a chaque ouverture — exactement ce qu'on cherche a
-- eviter. Il doit vivre a cote du cache, dans la base locale, et non dans
-- l'etat de l'ecran.
