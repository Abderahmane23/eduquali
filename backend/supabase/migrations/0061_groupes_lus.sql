-- Ce qu'on a lu, et ce qui reste a lire.
--
-- --- Pourquoi un non-lu n'est pas un detail d'affichage -----------------
--
-- Une classe de Terminale porte sept groupes de matiere. Sans marque de
-- lecture, les sept se ressemblent : on les ouvre tous pour savoir lequel a
-- bouge, et au bout de trois jours on n'en ouvre plus aucun.
--
-- --- Le curseur, et pas un compteur ------------------------------------
--
-- On garde **le dernier `seq` lu**, pas un nombre de messages non lus.
--
-- Un compteur devrait etre incremente a chaque message ecrit, pour chaque
-- membre du groupe — donc une ecriture par destinataire a chaque envoi, et
-- un compteur qui derive des qu'un chemin oublie. Le curseur, lui, se pose
-- une fois par lecture, et le reste se calcule.
--
-- `chat_messages.seq` existe depuis 0050 : une suite totale par groupe,
-- posee pour que le telephone demande « ce qui est arrive depuis seq ». Le
-- meme nombre sert ici.

create table if not exists chat_reads (
  group_id  text not null references chat_groups (id) on delete cascade,
  user_id   uuid not null references profiles (id) on delete cascade,

  -- Le dernier `seq` que cette personne a vu dans ce groupe.
  last_seq  bigint not null default 0,
  lu_le     timestamptz not null default now(),

  primary key (group_id, user_id)
);

comment on table chat_reads is
  'Le curseur de lecture d''une personne dans un groupe. Un curseur, pas un '
  'compteur : un compteur demanderait une ecriture par destinataire a chaque '
  'message, et deriverait au premier chemin qui oublie.';

create index if not exists chat_reads_personne_idx
  on chat_reads (user_id);

/*
 * Poser le curseur.
 *
 * --- Pourquoi il ne RECULE jamais --------------------------------------
 *
 * `greatest(ancien, nouveau)`. Deux ecrans ouverts sur le meme groupe, ou
 * une reponse reseau qui arrive dans le desordre, et le curseur reculerait :
 * des messages deja lus redeviendraient non lus.
 *
 * Ce n'est pas qu'inesthetique. Une pastille qui revient sans raison apprend
 * a l'ignorer — et c'est la seule chose qu'on ne peut pas se permettre avec
 * un signal dont tout l'interet est qu'on y croie.
 */
create or replace function marquer_lu(
  p_groupe text,
  p_user   uuid,
  p_seq    bigint
)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_seq bigint;
begin
  if p_user is null or p_groupe is null then
    raise exception 'groupe et compte requis' using errcode = '22023';
  end if;

  -- On ne marque que ce a quoi on a droit. Sans ce controle, poser un
  -- curseur sur le groupe d'un autre serait possible — inoffensif en
  -- apparence, mais c'est une ecriture dans une table qu'on ne devrait pas
  -- toucher, et la prochaine colonne ajoutee ne le sera peut-etre pas.
  if not est_membre_groupe(p_groupe, p_user) then
    raise exception 'groupe inaccessible' using errcode = '42501';
  end if;

  insert into chat_reads as r (group_id, user_id, last_seq)
  values (p_groupe, p_user, coalesce(p_seq, 0))
  on conflict (group_id, user_id) do update
    set last_seq = greatest(r.last_seq, excluded.last_seq),
        lu_le = now()
  returning r.last_seq into v_seq;

  return v_seq;
end;
$$;

comment on function marquer_lu(text, uuid, bigint) is
  'Pose le curseur de lecture. Il ne recule jamais : une pastille qui '
  'revient sans raison apprend a l''ignorer.';

revoke all on function marquer_lu(text, uuid, bigint) from public;
revoke all on function marquer_lu(text, uuid, bigint) from anon;
revoke all on function marquer_lu(text, uuid, bigint) from authenticated;

/*
 * Les groupes d'une personne, avec leur arbre et leur compte de non-lus.
 *
 * --- Pourquoi une fonction plutot que trois requetes -------------------
 *
 * L'ecran a besoin, par groupe : le dernier message, le nombre de non-lus,
 * et le parent. En PostgREST cela fait trois lectures et un assemblage cote
 * client — sur une connexion guineenne, trois allers-retours au lieu d'un.
 *
 * Et le compte de non-lus ne s'exprime pas en PostgREST : c'est un
 * `count(*) where seq > curseur`, par groupe.
 *
 * --- Ce que « non lu » veut dire ---------------------------------------
 *
 * Les messages des AUTRES, au-dela du curseur. Les siens ne comptent pas :
 * on n'a pas a lire ce qu'on vient d'ecrire, et une pastille qui apparait
 * quand on envoie un message est le genre de detail qui fait douter du
 * reste.
 */
create or replace function groupes_de(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  /*
   * --- L'ordre, et pourquoi il est calcule ICI ------------------------
   *
   * Les groupes a non-lus d'abord, puis par derniere activite.
   *
   * Le tri par nom etait l'ordre de depart, et c'est l'ordre le moins utile
   * qui existe : une classe de sept matieres se lit alors dans l'ordre de
   * l'alphabet, qui ne dit rien de ce qui vient de se passer. On ouvre les
   * sept pour trouver celle qui a bouge.
   *
   * Les CLASSES, elles, gardent leur nom comme second critere : une classe
   * est un reperage, pas un flux — « Terminale A » doit rester au meme
   * endroit d'une ouverture a l'autre, sinon on la cherche. C'est le client
   * qui les range, puisque c'est lui qui connait l'arbre.
   *
   * Un groupe sans message n'a pas de `lastAt`. `nulls last` le met en bas
   * plutot qu'en haut — un groupe vide n'est pas une nouveaute.
   */
  select coalesce(
           jsonb_agg(
             ligne
             order by
               (ligne->>'unread')::int > 0 desc,
               ligne->>'lastAt' desc nulls last,
               ligne->>'name'
           ),
           '[]'::jsonb
         )
  from (
    select jsonb_build_object(
             'id', g.id,
             'kind', g.kind,
             'sourceId', g.source_id,
             'parentId', g.parent_id,
             'name', g.name,
             'lastBody', d.body,
             'lastAt', d.created_at,
             'unread', coalesce(n.non_lus, 0),
             -- Qui administre ce groupe. `est_admin_groupe` existe depuis
             -- 0056 ; le rendre ici evite un appel par groupe, et c'est ce
             -- qui permet d'afficher le badge sans un aller-retour chacun.
             'estAdmin', est_admin_groupe(g.id, p_user)
           ) as ligne
      from chat_groups g
      left join lateral (
        select m.body, m.created_at
          from chat_messages m
         where m.group_id = g.id
         order by m.created_at desc
         limit 1
      ) d on true
      left join lateral (
        select count(*) as non_lus
          from chat_messages m
          left join chat_reads r
            on r.group_id = g.id and r.user_id = p_user
         where m.group_id = g.id
           and m.author_id <> p_user
           and coalesce(m.seq, 0) > coalesce(r.last_seq, 0)
      ) n on true
     where est_membre_groupe(g.id, p_user)
  ) s;
$$;

comment on function groupes_de(uuid) is
  'Les groupes d''une personne : arbre, dernier message et non-lus, en une '
  'lecture. Trois requetes PostgREST feraient trois allers-retours, et le '
  'compte de non-lus ne s''y exprime pas.';

revoke all on function groupes_de(uuid) from public;
revoke all on function groupes_de(uuid) from anon;
revoke all on function groupes_de(uuid) from authenticated;

-- Chacun voit son propre curseur, et rien d'autre. Aucune ecriture directe :
-- elle passe par `marquer_lu`, qui verifie l'appartenance et empeche le
-- curseur de reculer.
alter table chat_reads enable row level security;

drop policy if exists chat_reads_lecture on chat_reads;
create policy chat_reads_lecture on chat_reads
  for select
  using (user_id = auth.uid());
