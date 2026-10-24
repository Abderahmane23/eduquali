-- Les quinze premieres minutes d'un direct, en public (24/10).
--
-- --- La decision, et celle qu'elle remplace ------------------------------
--
-- Le lot 3 demandait « direct public 15 min, puis rediffusion privee reservee
-- aux inscrits ». Lue au pied de la lettre, cette ligne fait entrer un compte
-- gratuit DANS la salle pendant un quart d'heure.
--
-- Tranche le 23/10 : non. Les prenoms des eleves inscrits s'affichent dans la
-- salle, et le fil de questions aussi. Faire entrer des inconnus pendant un
-- cours d'enfants pour quinze minutes de promotion n'est pas un echange
-- raisonnable, et ce n'est pas rattrapable apres coup.
--
-- Ce sont donc les quinze premieres minutes de l'**enregistrement** qui
-- deviennent publiques, apres la seance. Personne d'inconnu n'est jamais dans
-- la salle, et ce qu'un visiteur voit, c'est ce que le professeur a enseigne —
-- pas ce qu'un enfant a repondu, puisque l'egress ne capte que la scene du
-- professeur.
--
-- --- Pourquoi un decoupage, et pas un lecteur qui s'arrete ---------------
--
-- Exactement la raison de la bande-annonce (migration 0041) : un lecteur qui
-- s'arreterait a quinze minutes se contourne en avancant la barre, et ce qu'on
-- y gagnerait est la seance entiere. Cloudflare rend un asset qui ne contient
-- materiellement que l'extrait.
--
-- --- Pourquoi les memes colonnes que la bande-annonce --------------------
--
-- Meme mecanique, meme vocabulaire : `_lib/stream.ts` rend TRANSFERRING,
-- READY ou FAILED, et ces deux colonnes les portent sans traduction. Un
-- troisieme vocabulaire ici obligerait a traduire a chaque lecture, et une
-- traduction oubliee laisse un extrait bloque pour toujours sans que rien ne
-- le signale.
--
-- `NULL` veut dire « pas encore demande » — le cas de toutes les seances
-- deja passees, et elles restent parfaitement consultables par leurs
-- inscrits.

alter table live_sessions
  add column if not exists preview_video_id text,
  add column if not exists preview_status   text
    check (preview_status is null
           or preview_status in ('TRANSFERRING', 'READY', 'FAILED'));

comment on column live_sessions.preview_video_id is
  'L''asset Stream des quinze premieres minutes, decoupe de l''enregistrement.';
comment on column live_sessions.preview_status is
  'Le vocabulaire de _lib/stream.ts, sans traduction. NULL = jamais demande.';

-- --- Qui peut le voir -----------------------------------------------------
--
-- Tout le monde, et c'est l'objet : un visiteur doit pouvoir juger un cours
-- en direct avant d'acheter une place. `live_sessions` est deja lisible avec
-- son cours quand celui-ci est publie (migration 0014) — il n'y a donc aucune
-- politique a ecrire, les deux colonnes suivent la seance.
--
-- Comme pour la bande-annonce : publique ne veut pas dire ouverte. L'adresse
-- de lecture reste signee quelques minutes et se demande au Worker.

-- Le decoupage se demande a la premiere lecture publique, pas par un cron :
-- Cloudflare ne nous rappelle pas, et un etat qui n'avance pas est la forme
-- de panne que ce projet produit le plus souvent. L'index sert cette lecture.
create index if not exists live_sessions_apercu_idx
  on live_sessions (preview_status)
  where preview_status is not null;
