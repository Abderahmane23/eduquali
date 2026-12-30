-- 0135 — Les enregistrements légers, et les mesures du réseau (31/12).
--
-- --- Les enregistrements ---------------------------------------------------
--
-- Jusqu'ici, LiveKit écrivait la séance en 1080p dans R2, puis Cloudflare
-- Stream l'ingérait. Stream facture chaque minute stockée et chaque minute
-- vue, et son plus petit format tourne vers 450 kb/s : trop lourd pour un
-- forfait guinéen (environ 9 300 GNF le Go en journée).
--
-- Désormais, LiveKit écrit directement un fichier léger (360p, environ
-- 300 kb/s) et une piste audio seule (48 kb/s), et ils restent dans R2, dont
-- la sortie est gratuite. Les séances déjà chez Stream ne bougent pas :
-- `recording_storage` dit où lire chacune.
--
--   * `recording_storage` : 'stream' pour l'ancien chemin, 'r2' pour le
--     nouveau. Nul sur les lignes d'avant, lues comme 'stream'.
--   * `recording_bytes`, `recording_seconds` : rendus par LiveKit à la fin.
--     Ils permettent d'afficher le poids avant la lecture, ce que l'élève
--     regarde avant de dépenser son forfait.
--   * `audio_egress_id`, `audio_status`, `audio_bytes` : la piste audio seule,
--     un second enregistrement indépendant. Son échec ne touche pas la vidéo.
--
-- --- Les mesures du réseau -------------------------------------------------
--
-- Avant de choisir un fournisseur pour le direct, on mesure depuis les
-- téléphones des élèves : quel point Cloudflare répond, et en combien de
-- temps. La page `/mesure` envoie un relevé ; ni adresse IP ni compte n'y est
-- gardé. Aucune politique : seule la clé de service lit et écrit.

begin;

alter table live_sessions
  add column if not exists recording_storage text
    check (recording_storage is null or recording_storage in ('stream', 'r2')),
  add column if not exists recording_bytes bigint
    check (recording_bytes is null or recording_bytes >= 0),
  add column if not exists recording_seconds integer
    check (recording_seconds is null or recording_seconds >= 0),
  add column if not exists audio_egress_id text,
  add column if not exists audio_status text
    check (audio_status is null or audio_status in ('RECORDING', 'READY', 'FAILED')),
  add column if not exists audio_bytes bigint
    check (audio_bytes is null or audio_bytes >= 0);

-- Le webhook `egress_ended` retrouve la séance par l'un ou l'autre identifiant.
create index if not exists live_sessions_egress_idx
  on live_sessions (egress_id) where egress_id is not null;
create index if not exists live_sessions_audio_egress_idx
  on live_sessions (audio_egress_id) where audio_egress_id is not null;

create table if not exists mesures_reseau (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  operateur text not null
    check (operateur in ('orange', 'mtn', 'cellcom', 'wifi', 'autre')),
  ville text check (ville is null or char_length(ville) <= 60),
  -- Le code du point de présence Cloudflare (DKR, ABJ, CDG…) et le pays vu.
  colo text check (colo is null or colo ~ '^[A-Z]{3}$'),
  pays text check (pays is null or pays ~ '^[A-Z]{2}$'),
  type_reseau text check (type_reseau is null or char_length(type_reseau) <= 12),
  -- Allers-retours médians, en millisecondes.
  rtt_site_ms integer check (rtt_site_ms is null or rtt_site_ms between 0 and 60000),
  rtt_api_ms integer check (rtt_api_ms is null or rtt_api_ms between 0 and 60000),
  rtt_base_ms integer check (rtt_base_ms is null or rtt_base_ms between 0 and 60000),
  rtt_livekit_ms integer check (rtt_livekit_ms is null or rtt_livekit_ms between 0 and 60000),
  rtt_realtime_ms integer check (rtt_realtime_ms is null or rtt_realtime_ms between 0 and 60000),
  rtt_r2_ms integer check (rtt_r2_ms is null or rtt_r2_ms between 0 and 60000),
  -- Débits mesurés, en kb/s.
  debit_descendant_kbps integer
    check (debit_descendant_kbps is null or debit_descendant_kbps between 0 and 1000000),
  debit_montant_kbps integer
    check (debit_montant_kbps is null or debit_montant_kbps between 0 and 1000000),
  navigateur text check (navigateur is null or char_length(navigateur) <= 120)
);

alter table mesures_reseau enable row level security;

create index if not exists mesures_reseau_date_idx on mesures_reseau (created_at desc);

commit;
