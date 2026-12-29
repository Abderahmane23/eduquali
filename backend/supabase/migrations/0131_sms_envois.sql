-- 0131 — Le journal des SMS envoyés par les établissements (revue de sécurité, 29/12).
--
-- Un établissement pouvait faire partir 50 SMS par requête, sans plafond
-- cumulé, vers des numéros quelconques : du pourriel au nom d'EduQuali, à nos
-- frais. Chaque SMS envoyé est maintenant noté ; le Worker refuse un numéro
-- déjà prévenu dans les 24 dernières heures et plafonne chaque établissement à
-- 200 SMS par jour. Fermée aux clients : seul le Worker la lit.

begin;

create table if not exists sms_envois (
  id              text primary key default gen_random_uuid()::text,
  institution_id  text references institutions (id) on delete cascade,
  numero          text not null check (numero ~ '^[0-9]{9}$'),
  created_at      timestamptz not null default now()
);

create index if not exists sms_envois_par_etablissement on sms_envois (institution_id, created_at desc);
create index if not exists sms_envois_par_numero on sms_envois (numero, created_at desc);

alter table sms_envois enable row level security;

comment on table sms_envois is
  'Les SMS envoyés au nom d''un établissement (0131) : un par numéro et par 24 h, 200 par établissement et par jour.';

commit;
