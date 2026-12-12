-- Un message porte l'identifiant que le client lui a donné (27/10).
--
-- =========================================================================
-- Les deux défauts que cette colonne ferme
-- =========================================================================
--
-- --- 1. Le double envoi, invisible ------------------------------------
--
-- `POST /chat/groups/:id/messages` insère et rend l'identifiant que Postgres
-- a tiré. Si la réponse se perd — délai dépassé sur un réseau guinéen, ce qui
-- est le cas courant et non l'exception — le téléphone croit l'envoi échoué
-- et le texte revient dans le champ. La personne appuie une seconde fois.
--
-- **Le message part deux fois.** Le serveur n'a aucun moyen de savoir que
-- c'est le même : deux insertions, deux lignes, et quinze familles lisent la
-- consigne en double.
--
-- --- 2. L'appariement par le texte ------------------------------------
--
-- `chat_room_page` gardait ses messages en attente avec
-- `!liste.any((s) => s.body == m.body)` : il décidait si un message était
-- arrivé **en comparant son texte**. Deux « ok » dans la même minute, et l'un
-- des deux disparaît de l'écran alors qu'il est bien parti.
--
-- =========================================================================
-- Pourquoi l'identifiant vient du CLIENT
-- =========================================================================
--
-- C'est le seul endroit qui sait que deux tentatives sont la même tentative.
-- Le serveur voit deux requêtes identiques ; le téléphone sait qu'il réessaie.
--
-- L'idée vient du mécanisme d'accusé de réception de WhatsApp : l'émetteur
-- nomme son message, et l'accusé porte ce nom. Sans cela, un relais ne peut
-- pas distinguer une reprise d'un nouveau message.
--
-- =========================================================================
-- Pourquoi l'unicité porte sur (groupe, auteur, clientId)
-- =========================================================================
--
-- Et non sur `client_id` seul. Deux téléphones peuvent tirer le même UUID —
-- improbable, mais un identifiant d'origine cliente n'est pas une garantie
-- d'unicité globale, c'est une déclaration. Portée à l'auteur, la collision
-- devient impossible à exploiter : on ne peut faire échouer que son propre
-- envoi.
--
-- `where client_id is not null` : les messages déjà en base n'en ont pas, et
-- un index total les ferait tous entrer en collision sur `null`.

alter table chat_messages
  add column if not exists client_id text
  check (client_id is null or length(client_id) between 8 and 64);

create unique index if not exists chat_messages_client_idx
  on chat_messages (group_id, author_id, client_id)
  where client_id is not null;

-- === Ce qui reste cote serveur, et n'est pas ici ========================
--
--   * `POST /chat/groups/:id/messages` accepte un `clientId` facultatif.
--     Sur `23505` — l'index ci-dessus — la route **relit la ligne existante
--     et rend la meme reponse**. Un reessai doit etre indiscernable d'un
--     premier envoi reussi : rendre une erreur ferait reessayer encore.
--   * `GET /chat/groups/:id/messages` rend `clientId`, pour que le telephone
--     puisse retirer de sa liste d'attente exactement le bon message.
--
-- Facultatif, et non obligatoire : le site n'en envoie pas aujourd'hui, et
-- l'exiger casserait sa messagerie le temps qu'il soit mis a jour. Un message
-- sans `client_id` se comporte exactement comme avant.
