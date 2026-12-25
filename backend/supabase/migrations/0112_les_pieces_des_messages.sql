/*
 * =========================================================================
 * Une photo, un fichier ou un message vocal dans une discussion (25/12)
 * =========================================================================
 *
 * Demande du proprietaire : un champ d'envoi « comme sur WhatsApp » — l'emoji
 * a gauche, l'epingle pour un fichier, l'appareil photo, le micro a droite.
 * Un message porte donc, en plus de son texte, au plus une piece.
 *
 * --- Ou vit le fichier -----------------------------------------------------
 *
 * Dans le depot R2 des documents, sous `messages/<groupe>/<auteur>/...`. Le
 * client l'envoie directement a R2 par une adresse signee dix minutes ; le
 * Worker ne voit jamais les octets. A la lecture, le serveur signe une
 * adresse d'une heure pour chaque piece.
 *
 * --- Pourquoi la contrainte sur la cle --------------------------------------
 *
 * La lecture signe la cle ecrite dans la ligne. Sans contrainte, un membre
 * pourrait inserer (par PostgREST, avec son propre jeton) une ligne dont la
 * cle vise la piece d'identite d'un professeur, et la route la lui signerait.
 * La cle doit donc commencer par le dossier du groupe ET de l'auteur de la
 * ligne — et l'auteur, c'est `auth.uid()` (politique d'insertion de 0027).
 *
 * --- Le texte reste obligatoire -----------------------------------------
 *
 * `body` garde sa contrainte : une piece sans mots porte un texte de
 * remplacement (« Photo », « Message vocal », « Fichier : devoir.pdf »). Le
 * telephone, qui ne lit pas encore les pieces, affiche ainsi quelque chose
 * de vrai.
 */
begin;

alter table chat_messages add column if not exists piece_cle text;
alter table chat_messages add column if not exists piece_type text;
alter table chat_messages add column if not exists piece_nom text;
alter table chat_messages add column if not exists piece_taille integer;
alter table chat_messages add column if not exists piece_mime text;

alter table chat_messages drop constraint if exists chat_messages_piece_type;
alter table chat_messages
  add constraint chat_messages_piece_type
  check (piece_type is null or piece_type in ('IMAGE', 'AUDIO', 'FICHIER'));

alter table chat_messages drop constraint if exists chat_messages_piece_coherente;
alter table chat_messages
  add constraint chat_messages_piece_coherente
  check (
    (piece_cle is null and piece_type is null)
    or (
      piece_cle is not null
      and piece_type is not null
      and piece_cle like 'messages/' || group_id || '/' || author_id::text || '/%'
      and piece_cle !~ '\.\.'
      and char_length(piece_cle) <= 300
      and (piece_nom is null or char_length(piece_nom) <= 200)
      and (piece_taille is null or piece_taille between 1 and 10485760)
      and (piece_mime is null or char_length(piece_mime) <= 100)
    )
  );

comment on column chat_messages.piece_cle is
  'La cle R2 de la piece jointe, sous messages/<groupe>/<auteur>/. Signee a la lecture.';

commit;
