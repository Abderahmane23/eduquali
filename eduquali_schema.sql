-- =====================================================================
-- Eduquali — schema complet pour un projet Supabase NEUF
-- =====================================================================
--
-- Genere le 2026-12-21 par `node backend/scripts/build-schema-file.mjs`.
-- NE PAS MODIFIER CE FICHIER : il est reecrit a chaque appel du script. La
-- verite vit dans `backend/supabase/migrations/`, que deux controles
-- verifient (`npm run check` dans `backend/`).
--
-- --- Ce qu'il fait ----------------------------------------------------------
--
-- Les 104 migrations, dans l'ordre. Certaines defont ce que les
-- precedentes ont fait — la 0008 retire le systeme de credits que la 0006
-- avait pose. C'est voulu : rejouer l'histoire donne exactement l'etat que les
-- deux controles valident, alors qu'un schema « nettoye » serait une version
-- que personne ne verifie.
--
-- --- Comment l'appliquer ----------------------------------------------------
--
-- Projet NEUF uniquement :
--   Supabase > SQL Editor > New query > coller ce fichier > Run.
--
-- Projet DEJA EN SERVICE : ne pas coller ceci. Appliquer seulement la
-- migration manquante, depuis `backend/supabase/migrations/`.
--
-- Puis, dans l'ordre :
--   1. `backend/supabase/seed.sql`            — matieres, niveaux, tests
--   2. `backend/supabase/seed_demo_teachers.sql` — donnees de demonstration
--      (a NE PAS charger sur une base destinee a de vrais comptes : elle
--      nomme des etablissements reels avec des offres inventees)
--
-- --- Ce qu'il ne fait pas ---------------------------------------------------
--
-- Il ne touche pas a `auth`. L'authentification reste celle de Supabase ;
-- `profiles.id` reference `auth.users (id)`, donc un compte metier n'existe
-- qu'en prolongement d'un compte d'authentification.
--
-- Il n'ouvre aucune donnee : chaque table est en RLS. **La cle anonyme est
-- publique par construction** — elle part dans le bundle du site — donc RLS
-- est la seule barriere. La cle `service_role` ne doit jamais quitter
-- `backend/.env`.
--
-- =====================================================================



-- Tout ou rien : une erreur en cours de route ne doit pas laisser la base a
-- moitie construite. Le DDL de Postgres est transactionnel.
begin;

-- ---------------------------------------------------------------------
-- 0001_schema.sql
-- ---------------------------------------------------------------------

-- Schema de la plateforme (§48).
--
-- Traduction du schema local Drift embarque dans l'application mobile. Les
-- noms de tables et de colonnes sont conserves a l'identique afin que la
-- synchronisation (§44) reste une correspondance directe, sans table de
-- transcodage.
--
-- Convention : identifiants texte (et non uuid) pour que le client puisse
-- creer une entite hors ligne et l'envoyer telle quelle (§41).

create extension if not exists "uuid-ossp";

-- --- Referentiel ----------------------------------------------------------

create table subjects (
  id          text primary key,
  name        text not null,
  code        text not null unique,
  sort_order  integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table levels (
  id          text primary key,
  name        text not null,
  code        text not null unique,
  -- PRIMARY | SECONDARY | UNIVERSITY
  category    text not null,
  sort_order  integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- --- Comptes --------------------------------------------------------------

-- Prolonge auth.users de Supabase : l'authentification (OTP) y reste geree,
-- ce profil ne porte que les donnees metier.
create table profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  role            text not null check (role in ('TEACHER', 'INSTITUTION', 'ADMIN', 'PARENT')),
  phone           text not null,
  email           text,
  first_name      text,
  last_name       text,
  city            text,
  photo_path      text,
  phone_verified  boolean not null default false,
  suspended       boolean not null default false,
  last_login_at   timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index profiles_role_idx on profiles (role);

create table institutions (
  id                   text primary key default gen_random_uuid()::text,
  owner_id             uuid references profiles (id) on delete set null,
  name                 text not null,
  -- SCHOOL | HIGH_SCHOOL | UNIVERSITY | INSTITUTE | TRAINING_CENTER | OTHER
  type                 text not null,
  city                 text not null,
  address              text,
  manager_name         text,
  description          text,
  logo_path            text,
  verification_status  text not null default 'PENDING',
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create index institutions_city_idx on institutions (city, type);

create table teachers (
  id                           text primary key default gen_random_uuid()::text,
  user_id                      uuid not null references profiles (id) on delete cascade,
  headline                     text,
  bio                          text,
  city                         text,
  years_experience             integer not null default 0,
  -- AVAILABLE | AVAILABLE_SOON | UNAVAILABLE
  availability                 text not null default 'AVAILABLE',
  available_from               date,
  identity_status              text not null default 'NONE',
  diploma_status               text not null default 'NONE',
  preferred_institution_types  text not null default '',
  preferred_contract_types     text not null default '',
  -- Option Visibilite+ (§35).
  boosted_until                timestamptz,
  created_at                   timestamptz not null default now(),
  updated_at                   timestamptz not null default now(),
  unique (user_id)
);

create index teachers_city_idx on teachers (city, availability);

-- --- Competences declarees ------------------------------------------------

create table teacher_subjects (
  id          text primary key default gen_random_uuid()::text,
  teacher_id  text not null references teachers (id) on delete cascade,
  subject_id  text not null references subjects (id),
  created_at  timestamptz not null default now(),
  unique (teacher_id, subject_id)
);

create index teacher_subjects_subject_idx on teacher_subjects (subject_id);

create table teacher_levels (
  id          text primary key default gen_random_uuid()::text,
  teacher_id  text not null references teachers (id) on delete cascade,
  subject_id  text not null references subjects (id),
  level_id    text not null references levels (id),
  created_at  timestamptz not null default now(),
  unique (teacher_id, subject_id, level_id)
);

create index teacher_levels_lookup_idx on teacher_levels (subject_id, level_id);

create table teacher_experiences (
  id                   text primary key default gen_random_uuid()::text,
  teacher_id           text not null references teachers (id) on delete cascade,
  institution_name     text not null,
  position             text not null,
  city                 text,
  start_date           date not null,
  end_date             date,
  is_current           boolean not null default false,
  description          text,
  verification_status  text not null default 'PENDING',
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create table teacher_diplomas (
  id                 text primary key default gen_random_uuid()::text,
  teacher_id         text not null references teachers (id) on delete cascade,
  diploma_type       text not null,
  institution_name   text not null,
  field              text,
  speciality         text,
  graduation_year    integer not null,
  academic_level     text,
  document_id        text,
  status             text not null default 'PENDING',
  rejection_reason   text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- Documents sensibles (§46, §51-52).
--
-- Seul le chemin dans Supabase Storage est conserve ; aucune donnee extraite
-- d'une piece d'identite ne figure ici, et le bucket reste prive.
create table teacher_documents (
  id           text primary key default gen_random_uuid()::text,
  teacher_id   text not null references teachers (id) on delete cascade,
  -- SELFIE | ID_FRONT | ID_BACK | DIPLOMA | OTHER
  type         text not null,
  storage_path text,
  checksum     text,
  size_bytes   integer,
  status       text not null default 'PENDING_UPLOAD',
  -- Identifiant du travail de verification externe, sans son contenu.
  external_job_id text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index teacher_documents_teacher_idx on teacher_documents (teacher_id, type);

-- --- Evaluation (§10 a §13) -----------------------------------------------

create table tests (
  id                text primary key,
  subject_id        text not null references subjects (id),
  level_id          text not null references levels (id),
  title             text not null,
  question_count    integer not null,
  duration_minutes  integer not null,
  passing_score     integer not null default 70,
  rules             text,
  version           integer not null default 1,
  active            boolean not null default true,
  created_at        timestamptz not null default now(),
  unique (subject_id, level_id, version)
);

create table test_questions (
  id           text primary key,
  test_id      text not null references tests (id) on delete cascade,
  statement    text not null,
  options      jsonb not null,
  -- Jamais expose au client avant la correction : voir la vue publique.
  correct_key  text not null,
  domain       text not null,
  position     integer not null,
  difficulty   integer not null default 2,
  explanation  text
);

create index test_questions_test_idx on test_questions (test_id, position);

-- Vue sans la reponse : c'est elle que l'API sert pendant le test.
create view test_questions_public as
  select id, test_id, statement, options, domain, position, difficulty
  from test_questions;

create table test_sessions (
  id                 text primary key default gen_random_uuid()::text,
  teacher_id         text not null references teachers (id) on delete cascade,
  test_id            text not null references tests (id),
  -- IN_PROGRESS | SUBMITTED | EXPIRED | ABANDONED
  status             text not null default 'IN_PROGRESS',
  started_at         timestamptz not null default now(),
  expires_at         timestamptz not null,
  submitted_at       timestamptz,
  score              integer,
  passed             boolean,
  domain_scores      jsonb,
  correct_count      integer,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index test_sessions_teacher_idx on test_sessions (teacher_id, status);

create table test_answers (
  id           text primary key default gen_random_uuid()::text,
  session_id   text not null references test_sessions (id) on delete cascade,
  question_id  text not null references test_questions (id),
  answer_key   text,
  answered_at  timestamptz not null default now(),
  unique (session_id, question_id)
);

create table teacher_certifications (
  id          text primary key default gen_random_uuid()::text,
  teacher_id  text not null references teachers (id) on delete cascade,
  subject_id  text not null references subjects (id),
  level_id    text not null references levels (id),
  session_id  text references test_sessions (id),
  score       integer not null,
  issued_at   timestamptz not null default now(),
  expires_at  timestamptz,
  unique (teacher_id, subject_id, level_id)
);

create index certifications_lookup_idx
  on teacher_certifications (subject_id, level_id, score desc);

-- --- Offres et candidatures (§17, §18, §29) -------------------------------

create table jobs (
  id                      text primary key default gen_random_uuid()::text,
  institution_id          text not null references institutions (id) on delete cascade,
  title                   text not null,
  subject_id              text not null references subjects (id),
  level_ids               text[] not null default '{}',
  city                    text not null,
  contract_type           text not null,
  description             text,
  salary_min              integer,
  salary_max              integer,
  salary_published        boolean not null default false,
  min_experience          integer not null default 0,
  requires_certification  boolean not null default false,
  -- PUBLIC | PRIVATE (§29)
  visibility              text not null default 'PUBLIC',
  -- DRAFT | PUBLISHED | CLOSED | ARCHIVED
  status                  text not null default 'DRAFT',
  start_date              date,
  closes_at               timestamptz,
  published_at            timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create index jobs_status_idx on jobs (status, published_at desc);
create index jobs_subject_idx on jobs (subject_id, city);

create table applications (
  id                 text primary key default gen_random_uuid()::text,
  job_id             text not null references jobs (id) on delete cascade,
  teacher_id         text not null references teachers (id) on delete cascade,
  status             text not null default 'SENT',
  cover_note         text,
  -- Score fige au moment de la candidature, pour rester explicable (§22).
  match_score        integer,
  match_factors      jsonb,
  applied_at         timestamptz not null default now(),
  status_changed_at  timestamptz not null default now(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (job_id, teacher_id)
);

create index applications_teacher_idx on applications (teacher_id, status);
create index applications_job_idx on applications (job_id, status);

-- --- Module parent / cours a domicile -------------------------------------

create table parents (
  id            text primary key default gen_random_uuid()::text,
  user_id       uuid not null references profiles (id) on delete cascade,
  city          text,
  district      text,
  address_line  text,
  landmark      text,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (user_id)
);

create table children (
  id           text primary key default gen_random_uuid()::text,
  parent_id    text not null references parents (id) on delete cascade,
  first_name   text not null,
  level_id     text references levels (id),
  school_name  text,
  notes        text,
  created_at   timestamptz not null default now()
);

create table tutoring_services (
  id                 text primary key default gen_random_uuid()::text,
  teacher_id         text not null references teachers (id) on delete cascade,
  subject_id         text not null references subjects (id),
  level_ids          text[] not null default '{}',
  -- AT_STUDENT | AT_TEACHER | ONLINE
  mode               text not null default 'AT_STUDENT',
  hourly_rate        integer,
  city               text,
  districts          text[] not null default '{}',
  availability_note  text,
  description        text,
  active             boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index tutoring_lookup_idx on tutoring_services (active, subject_id, city);

create table tutoring_requests (
  id               text primary key default gen_random_uuid()::text,
  parent_id        text not null references parents (id) on delete cascade,
  service_id       text not null references tutoring_services (id) on delete cascade,
  child_id         text references children (id) on delete set null,
  status           text not null default 'SENT',
  message          text,
  preferred_start  date,
  responded_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- --- Journal de synchronisation (§44) -------------------------------------

-- Chaque changement recoit un numero croissant : le client redemande
-- uniquement ce qui suit son curseur.
create table sync_events (
  id          bigserial primary key,
  entity      text not null,
  entity_id   text not null,
  operation   text not null,
  -- Portee : qui doit recevoir ce changement.
  owner_id    uuid references profiles (id) on delete cascade,
  payload     jsonb,
  created_at  timestamptz not null default now()
);

create index sync_events_cursor_idx on sync_events (id, owner_id);

-- --- Horodatage automatique ------------------------------------------------

create or replace function touch_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'institutions', 'teachers', 'teacher_experiences',
    'teacher_diplomas', 'teacher_documents', 'test_sessions', 'jobs',
    'applications', 'parents', 'tutoring_services', 'tutoring_requests'
  ] loop
    execute format(
      'create trigger %I_touch before update on %I
       for each row execute function touch_updated_at()', t, t);
  end loop;
end $$;


-- ---------------------------------------------------------------------
-- 0002_rls.sql
-- ---------------------------------------------------------------------

-- Controle d'acces par role (§51).
--
-- Le controle vit dans la base, pas dans l'API : une requete directe depuis un
-- client, une cle publique fuitee ou un bug de routage ne doivent jamais
-- exposer les donnees d'autrui.
--
-- Regle structurante (§23, §30) : les coordonnees d'un enseignant restent
-- masquees tant que le recrutement n'est pas conclu. Le profil public est donc
-- une vue distincte, sans telephone ni email.

alter table profiles                enable row level security;
alter table teachers                enable row level security;
alter table teacher_subjects        enable row level security;
alter table teacher_levels          enable row level security;
alter table teacher_experiences     enable row level security;
alter table teacher_diplomas        enable row level security;
alter table teacher_documents       enable row level security;
alter table teacher_certifications  enable row level security;
alter table test_sessions           enable row level security;
alter table test_answers            enable row level security;
alter table institutions            enable row level security;
alter table jobs                    enable row level security;
alter table applications            enable row level security;
alter table parents                 enable row level security;
alter table children                enable row level security;
alter table tutoring_services       enable row level security;
alter table tutoring_requests       enable row level security;
alter table sync_events             enable row level security;

-- Le referentiel est public en lecture ; il n'est modifiable qu'en
-- back-office, via la cle de service qui contourne RLS.
alter table subjects       enable row level security;
alter table levels         enable row level security;
alter table tests          enable row level security;
alter table test_questions enable row level security;

create policy "referentiel lisible" on subjects for select using (true);
create policy "niveaux lisibles"    on levels   for select using (true);
create policy "tests lisibles"      on tests    for select using (true);

-- Les questions ne sont jamais lues directement par un client : l'API les
-- sert via la vue publique, sans la bonne reponse.
create policy "questions fermees" on test_questions for select using (false);

-- --- Helpers ---------------------------------------------------------------

create or replace function current_role_is(target text) returns boolean as $$
  select exists (
    select 1 from profiles
    where id = auth.uid() and role = target and not suspended
  );
$$ language sql stable security definer;

create or replace function my_teacher_id() returns text as $$
  select id from teachers where user_id = auth.uid();
$$ language sql stable security definer;

create or replace function my_institution_id() returns text as $$
  select id from institutions where owner_id = auth.uid();
$$ language sql stable security definer;

create or replace function my_parent_id() returns text as $$
  select id from parents where user_id = auth.uid();
$$ language sql stable security definer;

-- --- Profil ----------------------------------------------------------------

create policy "profil : lecture de soi" on profiles
  for select using (id = auth.uid());

create policy "profil : mise a jour de soi" on profiles
  for update using (id = auth.uid());

create policy "profil : creation de soi" on profiles
  for insert with check (id = auth.uid());

-- --- Enseignant ------------------------------------------------------------

-- Un enseignant gere sa fiche ; un etablissement consulte les fiches, mais
-- ne voit jamais la table `profiles` qui porte les coordonnees.
create policy "enseignant : gestion de sa fiche" on teachers
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "enseignant : consultable par un etablissement" on teachers
  for select using (current_role_is('INSTITUTION'));

do $$
declare t text;
begin
  foreach t in array array[
    'teacher_subjects', 'teacher_levels', 'teacher_experiences',
    'teacher_certifications'
  ] loop
    execute format($f$
      create policy "%1$s : gestion par l'enseignant" on %1$I
        for all using (teacher_id = my_teacher_id())
        with check (teacher_id = my_teacher_id());
      create policy "%1$s : lecture par un etablissement" on %1$I
        for select using (current_role_is('INSTITUTION'));
    $f$, t);
  end loop;
end $$;

-- Diplomes et documents : jamais visibles par un etablissement. Seul le
-- statut de verification transite, porte par la fiche enseignant (§14).
create policy "diplomes : prives" on teacher_diplomas
  for all using (teacher_id = my_teacher_id())
  with check (teacher_id = my_teacher_id());

create policy "documents : prives" on teacher_documents
  for all using (teacher_id = my_teacher_id())
  with check (teacher_id = my_teacher_id());

-- --- Sessions de test ------------------------------------------------------

create policy "sessions : les siennes" on test_sessions
  for all using (teacher_id = my_teacher_id())
  with check (teacher_id = my_teacher_id());

create policy "reponses : les siennes" on test_answers
  for all using (
    session_id in (select id from test_sessions where teacher_id = my_teacher_id())
  ) with check (
    session_id in (select id from test_sessions where teacher_id = my_teacher_id())
  );

-- --- Etablissement ---------------------------------------------------------

create policy "etablissement : lecture publique" on institutions
  for select using (true);

create policy "etablissement : gestion par son responsable" on institutions
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Une offre publiee est visible de tous ; une offre privee (§29) ou un
-- brouillon ne l'est que de l'etablissement qui l'a creee.
create policy "offres : publiees visibles" on jobs
  for select using (
    (status = 'PUBLISHED' and visibility = 'PUBLIC')
    or institution_id = my_institution_id()
  );

create policy "offres : gestion par l'etablissement" on jobs
  for all using (institution_id = my_institution_id())
  with check (institution_id = my_institution_id());

-- --- Candidatures ----------------------------------------------------------

create policy "candidatures : les siennes" on applications
  for select using (
    teacher_id = my_teacher_id()
    or job_id in (select id from jobs where institution_id = my_institution_id())
  );

create policy "candidatures : depot par l'enseignant" on applications
  for insert with check (teacher_id = my_teacher_id());

-- L'etablissement fait avancer le statut ; l'enseignant ne le modifie pas.
create policy "candidatures : suivi par l'etablissement" on applications
  for update using (
    job_id in (select id from jobs where institution_id = my_institution_id())
  );

-- --- Module parent ---------------------------------------------------------

create policy "parent : gestion de sa fiche" on parents
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "enfants : geres par le parent" on children
  for all using (parent_id = my_parent_id())
  with check (parent_id = my_parent_id());

-- Une offre de cours active est publique : c'est ce qu'un parent vient
-- chercher. L'enseignant reste seul a pouvoir la modifier.
create policy "cours : offres actives visibles" on tutoring_services
  for select using (active or teacher_id = my_teacher_id());

create policy "cours : gestion par l'enseignant" on tutoring_services
  for all using (teacher_id = my_teacher_id())
  with check (teacher_id = my_teacher_id());

create policy "demandes : parent et enseignant concernes" on tutoring_requests
  for select using (
    parent_id = my_parent_id()
    or service_id in (select id from tutoring_services where teacher_id = my_teacher_id())
  );

create policy "demandes : envoi par le parent" on tutoring_requests
  for insert with check (parent_id = my_parent_id());

create policy "demandes : reponse de l'enseignant" on tutoring_requests
  for update using (
    service_id in (select id from tutoring_services where teacher_id = my_teacher_id())
  );

-- --- Synchronisation -------------------------------------------------------

create policy "sync : ses propres evenements" on sync_events
  for select using (owner_id is null or owner_id = auth.uid());

-- --- Profil public d'un enseignant (§15, §23) ------------------------------

-- Vue servie aux etablissements : identite professionnelle et preuves
-- verifiees, sans aucune coordonnee personnelle. Le telephone n'apparait
-- qu'apres signature du contrat, et il transite alors par l'API.
create view teacher_public_profiles as
  select
    t.id,
    p.first_name,
    p.last_name,
    p.photo_path,
    t.headline,
    t.bio,
    t.city,
    t.years_experience,
    t.availability,
    t.identity_status,
    t.diploma_status,
    t.boosted_until
  from teachers t
  join profiles p on p.id = t.user_id
  where not p.suspended;

-- La vue s'execute avec les droits de l'appelant : les politiques de
-- `teachers` et `profiles` continuent donc de s'appliquer.
alter view teacher_public_profiles set (security_invoker = true);


-- ---------------------------------------------------------------------
-- 0003_audit.sql
-- ---------------------------------------------------------------------

-- Journal d'audit (§5 du code_skill, §51).
--
-- « Qui a fait quoi, quand, depuis ou. » Une plateforme qui delivre des
-- certifications et manipule des pieces d'identite doit pouvoir le dire :
-- sans ce journal, une certification contestee est indefendable.
--
-- Ce que la table ne contient jamais : mots de passe, jetons, codes OTP et
-- reponses de test. L'assainissement a lieu dans l'API (api/_lib/audit.ts)
-- avant l'ecriture et avant le calcul de l'empreinte.

create table audit_events (
  id              bigserial primary key,
  method          text not null,
  path            text not null,
  status          integer not null,
  -- Nul pour un appel non authentifie : on garde la trace quand meme.
  user_id         uuid references profiles (id) on delete set null,
  ip              text,
  user_agent      text,
  duration_ms     integer not null default 0,
  -- Charge utile deja assainie, bornee cote API.
  payload         jsonb,
  -- Empreinte de la charge assainie : detecte une alteration a posteriori.
  payload_sha256  text not null,
  created_at      timestamptz not null default now()
);

create index audit_events_created_idx on audit_events (created_at desc);
create index audit_events_user_idx on audit_events (user_id, created_at desc);
create index audit_events_path_idx on audit_events (path, created_at desc);

-- Personne ne lit ce journal depuis un client. L'ecriture passe par la cle de
-- service, la lecture par le back-office administrateur (§57).
alter table audit_events enable row level security;
create policy "audit : ferme aux clients" on audit_events for select using (false);

-- La table ne fait que grossir : §4.6 demande une purge. A brancher sur un
-- cron une fois le back-office en place (retention 12 mois).
create or replace function purge_audit_events(retention_months integer default 12)
returns integer as $$
declare removed integer;
begin
  delete from audit_events
  where created_at < now() - make_interval(months => retention_months);
  get diagnostics removed = row_count;
  return removed;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;


-- ---------------------------------------------------------------------
-- 0004_enrolments.sql
-- ---------------------------------------------------------------------

-- Inscriptions scolaires et durcissement des roles (§55-bis).
--
-- Chaine : 0001 schema -> 0002 rls -> 0003 audit -> 0004 inscriptions.
--
-- Decision : le compte appartient au PARENT, pas a l'eleve.
--
-- Un eleve de college ou de lycee est mineur : lui faire ouvrir un compte
-- deplacait le consentement sur un enfant. Le parent ouvre le compte, declare
-- ses enfants (prenom + classe) et agit pour eux. Les tables `parents` et
-- `children` de 0001 sont donc conservees telles quelles ; cette migration
-- les complete au lieu de les remplacer.
--
-- Ce que le parent peut faire : demander une inscription dans un
-- etablissement, et demander un repetiteur.

-- --- Le role ------------------------------------------------------------
--
-- `PARENT` figurait deja dans la contrainte de 0001. On la reecrit seulement
-- pour qu'elle soit nommee et donc remplacable par la suite.

alter table profiles drop constraint if exists profiles_role_check;
alter table profiles
  add constraint profiles_role_check
  check (role in ('TEACHER', 'INSTITUTION', 'PARENT', 'ADMIN'));

-- --- La fiche enfant porte desormais sa scolarite ------------------------

alter table children
  add column if not exists status text not null default 'SEEKING'
    check (status in ('ENROLLED', 'SEEKING')),
  -- L'etablissement du catalogue quand il y figure...
  add column if not exists institution_id text
    references institutions (id) on delete set null;

-- ...et sa saisie libre sinon : le catalogue ne couvre pas tout le pays.
-- `school_name` existe deja en 0001 et joue ce role.

create index if not exists children_level_idx on children (level_id);

-- --- Demandes d'inscription ---------------------------------------------
--
-- Meme forme que `applications` : le demandeur propose, l'etablissement
-- decide. Une demande par enfant, par etablissement et par annee scolaire —
-- se reinscrire l'annee suivante est une nouvelle demande.
--
-- La demande est rattachee a l'enfant ET au parent : l'enfant designe la
-- scolarite concernee, le parent reste la personne qui consent et que
-- l'etablissement rappelle.

create table enrolment_requests (
  id                 text primary key default gen_random_uuid()::text,
  parent_id          text not null references parents (id) on delete cascade,
  child_id           text not null references children (id) on delete cascade,
  institution_id     text not null references institutions (id) on delete cascade,
  level_id           text references levels (id),
  -- SENT | VIEWED | ACCEPTED | REJECTED | CANCELLED
  status             text not null default 'SENT'
                     check (status in ('SENT', 'VIEWED', 'ACCEPTED', 'REJECTED', 'CANCELLED')),
  message            text check (char_length(message) <= 2000),
  -- « 2026-2027 » : porte par la demande pour rester lisible dans dix ans.
  school_year        text not null,
  responded_at       timestamptz,
  status_changed_at  timestamptz not null default now(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (child_id, institution_id, school_year)
);

create index enrolment_parent_idx on enrolment_requests (parent_id, status);
create index enrolment_institution_idx
  on enrolment_requests (institution_id, status, created_at desc);

-- --- Cours a domicile : la demande designe l'enfant concerne -------------

alter table tutoring_requests
  add column if not exists mode text
    check (mode in ('AT_STUDENT', 'AT_TEACHER', 'ONLINE'));

-- --- Horodatage ----------------------------------------------------------

create trigger enrolment_requests_touch
  before update on enrolment_requests
  for each row execute function touch_updated_at();

-- --- Controle d'acces ----------------------------------------------------

alter table enrolment_requests enable row level security;

-- Les fonctions d'aide de 0002 n'avaient pas de `search_path` fige. Sans lui,
-- un schema place devant `public` par l'appelant detourne la resolution des
-- tables a l'interieur d'une fonction `security definer`. Une migration ne se
-- reecrit pas : on les remplace ici.
create or replace function current_role_is(target text) returns boolean as $$
  select exists (
    select 1 from profiles
    where id = auth.uid() and role = target and not suspended
  );
$$ language sql stable security definer set search_path = public, pg_temp;

create or replace function my_teacher_id() returns text as $$
  select id from teachers where user_id = auth.uid();
$$ language sql stable security definer set search_path = public, pg_temp;

create or replace function my_institution_id() returns text as $$
  select id from institutions where owner_id = auth.uid();
$$ language sql stable security definer set search_path = public, pg_temp;

create or replace function my_parent_id() returns text as $$
  select id from parents where user_id = auth.uid();
$$ language sql stable security definer set search_path = public, pg_temp;

create policy "inscriptions : les siennes" on enrolment_requests
  for select using (
    parent_id = my_parent_id()
    or institution_id = my_institution_id()
  );

create policy "inscriptions : depot par le parent" on enrolment_requests
  for insert with check (
    parent_id = my_parent_id()
    -- L'enfant designe doit bien etre le sien.
    and child_id in (select id from children where parent_id = my_parent_id())
  );

-- L'etablissement fait avancer le statut ; le parent ne peut qu'annuler, ce
-- que l'API traduit en `CANCELLED`.
create policy "inscriptions : reponse de l'etablissement" on enrolment_requests
  for update using (institution_id = my_institution_id());

create policy "inscriptions : annulation par le parent" on enrolment_requests
  for update using (parent_id = my_parent_id())
  with check (parent_id = my_parent_id());

-- Un etablissement ne voit un enfant que si une demande le lui a adresse.
create policy "enfants : visibles de l'etablissement sollicite" on children
  for select using (
    id in (
      select child_id from enrolment_requests
      where institution_id = my_institution_id()
    )
  );

-- --- Durcissement des roles ----------------------------------------------
--
-- Les politiques s'appuient sur `profiles.role`, et la politique de mise a
-- jour du profil ne restreint aucune colonne : un compte pouvait s'attribuer
-- `role = 'INSTITUTION'` et lire les fiches des enfants adressees a
-- n'importe quel etablissement. Le role cesse d'etre modifiable par son
-- porteur.

revoke update (role, suspended) on profiles from authenticated, anon;

-- Ceinture et bretelles : un GRANT reintroduit par erreur ne suffirait pas a
-- rouvrir la breche.
create or replace function profiles_guard() returns trigger as $$
begin
  if new.role is distinct from old.role then
    raise exception 'Le role d''un compte ne se change pas depuis le client.';
  end if;
  if new.suspended is distinct from old.suspended then
    raise exception 'La suspension d''un compte releve du back-office.';
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

create trigger profiles_guard_role
  before update on profiles
  for each row
  -- La cle de service porte le role `service_role` : le back-office passe.
  when (current_setting('request.jwt.claim.role', true) is distinct from 'service_role')
  execute function profiles_guard();


-- ---------------------------------------------------------------------
-- 0005_institution_details.sql
-- ---------------------------------------------------------------------

-- Fiche detaillee d'un etablissement (§19).
--
-- Chaine : 0001 schema -> 0002 rls -> 0003 audit -> 0004 inscriptions
--          -> 0005 fiche etablissement.
--
-- Ce qu'un candidat ou un parent regarde avant de s'engager : depuis quand
-- l'etablissement existe, qui le tient, ce qu'on y etudie et ce qu'on y
-- trouve. Colonnes additives : sans risque sur une base en service.
--
-- Les listes restent des chaines separees par des virgules plutot que des
-- tables. C'est une donnee d'affichage : on ne cherche jamais « tous les
-- etablissements qui enseignent le droit » depuis cet ecran, et une table de
-- liaison par filiere couterait une jointure pour rien. A revoir le jour ou
-- la recherche par filiere existe.

alter table institutions
  -- Les etablissements publient souvent deux numeros.
  add column if not exists phone           text,
  add column if not exists phone_alt       text,
  add column if not exists email           text,
  add column if not exists website         text,
  add column if not exists founded_year    integer
    check (founded_year is null or founded_year between 1800 and 2200),
  -- PUBLIC ou PRIVATE.
  add column if not exists ownership       text
    check (ownership is null or ownership in ('PUBLIC', 'PRIVATE')),
  -- « LMD » pour le superieur, « SECONDAIRE », « PROFESSIONNEL »...
  add column if not exists academic_system text,
  -- BTS, LICENCE, MASTER, DOCTORAT, CAP, BAC...
  add column if not exists degrees         text not null default '',
  add column if not exists specialties     text not null default '',
  add column if not exists facilities      text not null default '';

create index if not exists institutions_ownership_idx
  on institutions (ownership, city);


-- ---------------------------------------------------------------------
-- 0006_sync_parity.sql
-- ---------------------------------------------------------------------

-- Mise a niveau du schema serveur sur celui de l'application (24/09).
--
-- Au moment d'ecrire ceci, vingt et une des quarante-cinq tables de
-- l'application n'avaient aucun equivalent ici. Rien ne le signalait :
-- l'application fonctionne entierement hors ligne, donc tout marchait sur le
-- telephone pendant que le serveur etait incapable de recevoir la moitie de
-- ce qu'elle produit. `npm run check:schema` le signale desormais.
--
-- Meme convention que 0001 : identifiants texte, pour qu'une entite creee
-- hors ligne s'envoie telle quelle (§41). Noms de tables et de colonnes
-- identiques a ceux de Drift, pour que la synchronisation reste une
-- correspondance directe (§44).

-- --- Referentiel : profils de lycee (§9) ----------------------------------

create table filieres (
  id                 text primary key,
  name               text not null,
  code               text not null unique,
  note               text not null default '',
  cycle              text not null default 'LYCEE',
  -- Listes separees par des virgules, comme cote client : la sequence sert
  -- a l'affichage et n'est jamais jointe.
  level_ids          text not null default '',
  major_subject_ids  text not null default '',
  subject_ids        text not null default '',
  sort_order         integer not null default 0,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

alter table children add column if not exists filiere_id text references filieres (id) on delete set null;
alter table levels   add column if not exists cycle text not null default '';
alter table levels   add column if not exists grouping boolean not null default false;
alter table subjects add column if not exists cycles text not null default '';
alter table teachers add column if not exists profile_views integer not null default 0;

-- --- Cours a domicile : les seances nees d'une demande acceptee -----------

create table tutoring_sessions (
  id                text primary key,
  request_id        text not null references tutoring_requests (id) on delete cascade,
  starts_at         timestamptz not null,
  duration_minutes  integer not null default 90,
  status            text not null default 'PLANNED'
                      check (status in ('PLANNED', 'DONE', 'CANCELLED')),
  topic             text,
  notes             text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index tutoring_sessions_request_idx on tutoring_sessions (request_id, starts_at);

-- --- Contrats de travail et echeances -------------------------------------
--
-- Distincts des contrats de recrutement (`contracts`, plus bas) : ceux-la
-- portent une signature et un PDF, ceux-ci portent un montant mensuel et un
-- echeancier. Un meme mot pour deux objets differents avait deja cree une
-- collision de noms cote client.

create table work_contracts (
  id              text primary key,
  teacher_id      text not null references teachers (id) on delete cascade,
  institution_id  text references institutions (id) on delete set null,
  parent_id       text references parents (id) on delete set null,
  child_id        text references children (id) on delete set null,
  subject_id      text references subjects (id) on delete set null,
  label           text not null,
  status          text not null default 'PENDING'
                    check (status in ('PENDING', 'ACTIVE', 'ENDED')),
  monthly_amount  integer not null default 0 check (monthly_amount >= 0),
  started_at      timestamptz,
  ended_at        timestamptz,
  end_reason      text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  -- Un contrat lie un professeur a un employeur : une ecole ou une famille,
  -- jamais ni l'un ni l'autre.
  constraint work_contracts_employer
    check (institution_id is not null or parent_id is not null)
);

create index work_contracts_teacher_idx     on work_contracts (teacher_id);
create index work_contracts_institution_idx on work_contracts (institution_id);
create index work_contracts_parent_idx      on work_contracts (parent_id);

create table contract_payments (
  id           text primary key,
  contract_id  text not null references work_contracts (id) on delete cascade,
  due_on       timestamptz not null,
  amount       integer not null check (amount >= 0),
  status       text not null default 'DUE'
                 check (status in ('DUE', 'PAID', 'LATE')),
  paid_at      timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index contract_payments_contract_idx on contract_payments (contract_id, due_on);

-- --- Catalogue de cours video ---------------------------------------------

create table video_courses (
  id              text primary key,
  teacher_id      text not null references teachers (id) on delete cascade,
  title           text not null,
  description     text,
  subject_id      text references subjects (id) on delete set null,
  level_ids       text not null default '',
  price           integer not null default 0 check (price >= 0),
  video_paths     text not null default '',
  cover_path      text,
  status          text not null default 'DRAFT'
                    check (status in ('DRAFT', 'PUBLISHED', 'HIDDEN')),
  purchase_count  integer not null default 0 check (purchase_count >= 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index video_courses_teacher_idx on video_courses (teacher_id, status);

create table course_purchases (
  id          text primary key,
  course_id   text not null references video_courses (id) on delete cascade,
  parent_id   text not null references parents (id) on delete cascade,
  -- Le prix et la commission sont figes a l'achat : changer le prix d'un
  -- cours ne doit pas reecrire ce qui a deja ete regle.
  amount      integer not null check (amount >= 0),
  commission  integer not null default 0 check (commission >= 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- On n'achete pas deux fois le meme cours.
  unique (course_id, parent_id)
);

-- --- Visibilite payante d'un etablissement --------------------------------

create table promotions (
  id              text primary key,
  institution_id  text not null references institutions (id) on delete cascade,
  title           text not null,
  message         text,
  media_paths     text not null default '',
  credit_cost     integer not null default 0 check (credit_cost >= 0),
  status          text not null default 'DRAFT'
                    check (status in ('DRAFT', 'ACTIVE', 'ENDED')),
  starts_at       timestamptz,
  ends_at         timestamptz,
  views           integer not null default 0 check (views >= 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- --- Moyens de paiement ---------------------------------------------------
--
-- Aucun numero complet n'est conserve : seulement les quatre derniers
-- chiffres et le porteur, de quoi reconnaitre le moyen sans pouvoir s'en
-- servir. Le prelevement passe par l'agregateur, qui detient le mandat.

create table payment_methods (
  id          text primary key,
  user_id     uuid not null references profiles (id) on delete cascade,
  kind        text not null check (kind in ('MOBILE_MONEY', 'CARD', 'CASH')),
  holder      text,
  last4       text not null default '' check (length(last4) <= 4),
  is_default  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index payment_methods_user_idx on payment_methods (user_id);

-- --- Espace de recrutement (§23 a §28) -------------------------------------

create table recruitment_rooms (
  id              text primary key,
  application_id  text references applications (id) on delete cascade,
  job_id          text references jobs (id) on delete cascade,
  teacher_id      text not null references teachers (id) on delete cascade,
  institution_id  text references institutions (id) on delete cascade,
  stage           text not null default 'APPLICATION',
  internal_notes  text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index recruitment_rooms_teacher_idx     on recruitment_rooms (teacher_id);
create index recruitment_rooms_institution_idx on recruitment_rooms (institution_id);

-- Fil entre une famille et un professeur (24/09).
--
-- Distinct d'un espace de recrutement : celui-la porte une candidature, une
-- offre, un contrat et des etapes, qui n'ont pas de sens entre un parent et
-- un repetiteur.
create table conversations (
  id          text primary key,
  teacher_id  text not null references teachers (id) on delete cascade,
  parent_id   text not null references parents (id) on delete cascade,
  request_id  text references tutoring_requests (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index conversations_teacher_idx on conversations (teacher_id);
create index conversations_parent_idx  on conversations (parent_id);

-- Une seule table de messages pour les deux familles de fils.
--
-- Deux tables auraient fini par ne plus masquer les memes coordonnees, et
-- c'est la seule regle du produit qu'on ne peut pas appliquer a moitie
-- (§30). `body` conserve le texte d'origine : le masquage est une couche
-- d'affichage, revocable une fois le recrutement conclu.
create table messages (
  id               text primary key,
  room_id          text references recruitment_rooms (id) on delete cascade,
  conversation_id  text references conversations (id) on delete cascade,
  sender_id        text not null,
  sender_role      text not null,
  body             text not null check (length(body) <= 4000),
  attachment_path  text,
  attachment_name  text,
  masked           boolean not null default false,
  sent_at          timestamptz not null default now(),
  read_at          timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  -- Un message appartient a l'un ou a l'autre, jamais aux deux, jamais a
  -- aucun : sans cette contrainte, un message orphelin reste invisible pour
  -- tout le monde et indetectable.
  constraint messages_one_thread check (
    (room_id is not null) <> (conversation_id is not null)
  )
);

create index messages_room_idx         on messages (room_id, sent_at);
create index messages_conversation_idx on messages (conversation_id, sent_at);

create table interviews (
  id            text primary key,
  room_id       text not null references recruitment_rooms (id) on delete cascade,
  scheduled_at  timestamptz not null,
  mode          text not null default 'ON_SITE',
  status        text not null default 'PROPOSED',
  location      text,
  meeting_link  text,
  comment       text,
  feedback      text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table recruitment_offers (
  id                 text primary key,
  room_id            text not null references recruitment_rooms (id) on delete cascade,
  position           text not null,
  subject_id         text references subjects (id) on delete set null,
  level_ids          text not null default '',
  contract_type      text not null,
  monthly_salary     integer not null check (monthly_salary >= 0),
  start_date         timestamptz not null,
  duration_months    integer check (duration_months > 0),
  trial_period_days  integer check (trial_period_days >= 0),
  schedule           text,
  extra_conditions   text,
  status             text not null default 'DRAFT',
  change_request     text,
  sent_at            timestamptz,
  responded_at       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table contracts (
  id                         text primary key,
  room_id                    text not null references recruitment_rooms (id) on delete cascade,
  offer_id                   text not null references recruitment_offers (id) on delete cascade,
  reference                  text not null unique,
  body_text                  text not null,
  pdf_path                   text,
  status                     text not null default 'DRAFT',
  teacher_signature_path     text,
  teacher_signed_at          timestamptz,
  institution_signature_path text,
  institution_signed_at      timestamptz,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now()
);

create table recruitments (
  id                   text primary key,
  room_id              text not null references recruitment_rooms (id) on delete cascade,
  teacher_id           text not null references teachers (id) on delete cascade,
  institution_id       text not null references institutions (id) on delete cascade,
  contract_id          text references contracts (id) on delete set null,
  start_date           timestamptz not null,
  monthly_salary       integer not null check (monthly_salary >= 0),
  trial_period_days    integer check (trial_period_days >= 0),
  active               boolean not null default true,
  completed_milestones text not null default '',
  success_fee_amount   integer not null default 0 check (success_fee_amount >= 0),
  fee_paid             boolean not null default false,
  ended_at             timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create table recruitment_events (
  id          text primary key,
  room_id     text not null references recruitment_rooms (id) on delete cascade,
  from_stage  text,
  to_stage    text not null,
  note        text,
  actor_id    text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index recruitment_events_room_idx on recruitment_events (room_id, created_at);

-- Note laissee par un etablissement apres un palier (§62).
create table teacher_reviews (
  id              text primary key,
  recruitment_id  text not null references recruitments (id) on delete cascade,
  teacher_id      text not null references teachers (id) on delete cascade,
  institution_id  text not null references institutions (id) on delete cascade,
  milestone_days  integer not null,
  punctuality     integer not null check (punctuality between 0 and 100),
  pedagogy        integer not null check (pedagogy between 0 and 100),
  subject_mastery integer not null check (subject_mastery between 0 and 100),
  professionalism integer not null check (professionalism between 0 and 100),
  attendance      integer not null check (attendance between 0 and 100),
  overall         integer not null check (overall between 0 and 100),
  comment         text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  -- Un palier ne se note qu'une fois.
  unique (recruitment_id, milestone_days)
);

create table job_invitations (
  id          text primary key,
  job_id      text not null references jobs (id) on delete cascade,
  teacher_id  text not null references teachers (id) on delete cascade,
  status      text not null default 'SENT',
  message     text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (job_id, teacher_id)
);

-- --- Notifications --------------------------------------------------------

create table notifications (
  id          text primary key,
  user_id     uuid not null references profiles (id) on delete cascade,
  kind        text not null,
  title       text not null,
  body        text not null,
  route       text,
  payload     text,
  read        boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index notifications_user_idx on notifications (user_id, read, created_at desc);

-- --- Assistant IA : credits et cours produits -----------------------------

-- Un grand livre, jamais un solde : le solde est la somme des lignes, ce qui
-- rend toute correction tracable et empeche deux ecritures concurrentes de
-- s'ecraser.
create table credit_ledger (
  id          bigserial primary key,
  owner_id    uuid not null references profiles (id) on delete cascade,
  kind        text not null,
  amount      integer not null,
  feature     text,
  reference   text,
  created_at  timestamptz not null default now()
);

create index credit_ledger_owner_idx on credit_ledger (owner_id, created_at);

create table ai_courses (
  id           text primary key,
  owner_id     uuid not null references profiles (id) on delete cascade,
  course_id    text not null,
  version      integer not null check (version > 0),
  title        text not null,
  course_json  jsonb not null,
  docx_path    text,
  xlsx_path    text,
  demo         boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- Une version d'un cours n'existe qu'une fois.
  unique (course_id, version)
);

create index ai_courses_owner_idx on ai_courses (owner_id, created_at desc);


-- ---------------------------------------------------------------------
-- 0007_rls_parity.sql
-- ---------------------------------------------------------------------

-- Controle d'acces des tables ajoutees en 0006 (§51).
--
-- Une table sans RLS dans Supabase est lisible par n'importe quel porteur de
-- la cle publique — celle qui est, par construction, dans le site et dans
-- l'APK. Activer RLS sans ecrire de politique ferme tout ; ecrire la table
-- sans activer RLS ouvre tout. Les deux se font ici, dans le meme fichier,
-- pour qu'on ne puisse pas faire l'un sans l'autre.
--
-- Les fonctions `my_teacher_id()`, `my_parent_id()`, `my_institution_id()` et
-- `current_role_is()` viennent de 0002.

-- --- Referentiel : lisible par tous, ecrit en back-office -----------------

alter table filieres enable row level security;
create policy "profils de lycee lisibles" on filieres for select using (true);

-- --- Tout le reste : ferme par defaut -------------------------------------

do $$
declare t text;
begin
  foreach t in array array[
    'tutoring_sessions', 'work_contracts', 'contract_payments',
    'video_courses', 'course_purchases', 'promotions', 'payment_methods',
    'recruitment_rooms', 'conversations', 'messages', 'interviews',
    'recruitment_offers', 'contracts', 'recruitments', 'recruitment_events',
    'teacher_reviews', 'job_invitations', 'notifications', 'credit_ledger',
    'ai_courses'
  ] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- --- Cours a domicile ------------------------------------------------------

-- Une seance se lit des deux cotes : la famille qui paie et le professeur
-- qui se deplace. Aucun des deux ne voit celles des autres.
create policy "seance : les deux parties" on tutoring_sessions
  for select using (
    exists (
      select 1
      from tutoring_requests r
      join tutoring_services s on s.id = r.service_id
      where r.id = request_id
        and (r.parent_id = my_parent_id() or s.teacher_id = my_teacher_id())
    )
  );

-- Seul le professeur programme, deplace ou annule : c'est lui qui se
-- deplace, et une seance modifiable des deux cotes finit par ne plus dire la
-- meme heure aux deux.
create policy "seance : le professeur la conduit" on tutoring_sessions
  for all using (
    exists (
      select 1
      from tutoring_requests r
      join tutoring_services s on s.id = r.service_id
      where r.id = request_id and s.teacher_id = my_teacher_id()
    )
  ) with check (
    exists (
      select 1
      from tutoring_requests r
      join tutoring_services s on s.id = r.service_id
      where r.id = request_id and s.teacher_id = my_teacher_id()
    )
  );

-- --- Contrats de travail et echeances -------------------------------------

create policy "contrat : les parties concernees" on work_contracts
  for select using (
    teacher_id = my_teacher_id()
    or institution_id = my_institution_id()
    or parent_id = my_parent_id()
  );

-- L'employeur ecrit le contrat ; le professeur le lit. Un professeur qui
-- pourrait modifier son propre montant mensuel n'aurait pas besoin d'en
-- discuter.
create policy "contrat : l employeur l ecrit" on work_contracts
  for all using (
    institution_id = my_institution_id() or parent_id = my_parent_id()
  ) with check (
    institution_id = my_institution_id() or parent_id = my_parent_id()
  );

create policy "echeance : les parties du contrat" on contract_payments
  for select using (
    exists (
      select 1 from work_contracts c
      where c.id = contract_id
        and (c.teacher_id = my_teacher_id()
             or c.institution_id = my_institution_id()
             or c.parent_id = my_parent_id())
    )
  );

-- Seul celui qui paie marque une echeance comme reglee.
create policy "echeance : celui qui paie" on contract_payments
  for update using (
    exists (
      select 1 from work_contracts c
      where c.id = contract_id
        and (c.institution_id = my_institution_id()
             or c.parent_id = my_parent_id())
    )
  );

-- --- Catalogue de cours video ---------------------------------------------

-- Un cours en vente est public : c'est une vitrine. Les brouillons et les
-- cours retires n'appartiennent qu'a leur auteur.
create policy "cours : la vitrine est publique" on video_courses
  for select using (status = 'PUBLISHED' or teacher_id = my_teacher_id());

create policy "cours : son auteur le gere" on video_courses
  for all using (teacher_id = my_teacher_id())
  with check (teacher_id = my_teacher_id());

create policy "achat : l acheteur et le vendeur" on course_purchases
  for select using (
    parent_id = my_parent_id()
    or exists (
      select 1 from video_courses v
      where v.id = course_id and v.teacher_id = my_teacher_id()
    )
  );

create policy "achat : c est l acheteur qui achete" on course_purchases
  for insert with check (parent_id = my_parent_id());

-- --- Promotions ------------------------------------------------------------

create policy "promotion : visible quand elle est active" on promotions
  for select using (status = 'ACTIVE' or institution_id = my_institution_id());

create policy "promotion : son etablissement la gere" on promotions
  for all using (institution_id = my_institution_id())
  with check (institution_id = my_institution_id());

-- --- Moyens de paiement ----------------------------------------------------
--
-- Strictement personnels. Aucun autre role, aucune lecture croisee.

create policy "moyen de paiement : le sien seulement" on payment_methods
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- --- Espace de recrutement -------------------------------------------------

create policy "salon : ses deux parties" on recruitment_rooms
  for select using (
    teacher_id = my_teacher_id() or institution_id = my_institution_id()
  );

create policy "salon : l etablissement le mene" on recruitment_rooms
  for all using (institution_id = my_institution_id())
  with check (institution_id = my_institution_id());

create policy "conversation : ses deux parties" on conversations
  for select using (
    teacher_id = my_teacher_id() or parent_id = my_parent_id()
  );

create policy "conversation : ouverte par une partie" on conversations
  for insert with check (
    teacher_id = my_teacher_id() or parent_id = my_parent_id()
  );

-- Un message se lit si l'on appartient a son fil, quel qu'il soit.
create policy "message : lecture dans son fil" on messages
  for select using (
    exists (
      select 1 from recruitment_rooms r
      where r.id = room_id
        and (r.teacher_id = my_teacher_id()
             or r.institution_id = my_institution_id())
    )
    or exists (
      select 1 from conversations c
      where c.id = conversation_id
        and (c.teacher_id = my_teacher_id() or c.parent_id = my_parent_id())
    )
  );

-- On n'ecrit que sous son propre nom, et seulement dans un fil dont on fait
-- partie. Sans la premiere condition, n'importe quel membre du fil pourrait
-- signer un message du nom de l'autre.
create policy "message : ecriture sous son nom" on messages
  for insert with check (
    sender_id = auth.uid()::text
    and (
      exists (
        select 1 from recruitment_rooms r
        where r.id = room_id
          and (r.teacher_id = my_teacher_id()
               or r.institution_id = my_institution_id())
      )
      or exists (
        select 1 from conversations c
        where c.id = conversation_id
          and (c.teacher_id = my_teacher_id() or c.parent_id = my_parent_id())
      )
    )
  );

-- Marquer comme lu est la seule modification permise ; le corps d'un message
-- envoye ne se reecrit pas.
create policy "message : marquer comme lu" on messages
  for update using (
    exists (
      select 1 from conversations c
      where c.id = conversation_id
        and (c.teacher_id = my_teacher_id() or c.parent_id = my_parent_id())
    )
    or exists (
      select 1 from recruitment_rooms r
      where r.id = room_id
        and (r.teacher_id = my_teacher_id()
             or r.institution_id = my_institution_id())
    )
  );

-- Entretiens, offres, contrats, embauches, journal : meme regle que leur
-- salon. L'etablissement ecrit, le professeur lit et repond via l'API.
do $$
declare t text;
begin
  foreach t in array array[
    'interviews', 'recruitment_offers', 'recruitment_events'
  ] loop
    execute format($f$
      create policy "%1$s : lecture dans son salon" on %1$I
        for select using (
          exists (
            select 1 from recruitment_rooms r
            where r.id = room_id
              and (r.teacher_id = my_teacher_id()
                   or r.institution_id = my_institution_id())
          )
        );
      create policy "%1$s : l etablissement ecrit" on %1$I
        for all using (
          exists (
            select 1 from recruitment_rooms r
            where r.id = room_id and r.institution_id = my_institution_id()
          )
        ) with check (
          exists (
            select 1 from recruitment_rooms r
            where r.id = room_id and r.institution_id = my_institution_id()
          )
        );
    $f$, t);
  end loop;
end $$;

create policy "contrat signe : lecture dans son salon" on contracts
  for select using (
    exists (
      select 1 from recruitment_rooms r
      where r.id = room_id
        and (r.teacher_id = my_teacher_id()
             or r.institution_id = my_institution_id())
    )
  );

-- La signature passe par l'API, qui verifie l'ordre des etapes : une mise a
-- jour directe permettrait de signer a la place de l'autre.
create policy "contrat signe : l etablissement le redige" on contracts
  for all using (
    exists (
      select 1 from recruitment_rooms r
      where r.id = room_id and r.institution_id = my_institution_id()
    )
  ) with check (
    exists (
      select 1 from recruitment_rooms r
      where r.id = room_id and r.institution_id = my_institution_id()
    )
  );

create policy "embauche : ses deux parties" on recruitments
  for select using (
    teacher_id = my_teacher_id() or institution_id = my_institution_id()
  );

create policy "embauche : l etablissement la declare" on recruitments
  for all using (institution_id = my_institution_id())
  with check (institution_id = my_institution_id());

-- Une note engage celui qui la donne et celui qui la recoit : les deux la
-- voient. Seul l'etablissement l'ecrit, et un palier ne se note qu'une fois
-- (contrainte d'unicite en 0006).
create policy "note : les deux parties" on teacher_reviews
  for select using (
    teacher_id = my_teacher_id() or institution_id = my_institution_id()
  );

create policy "note : l etablissement la donne" on teacher_reviews
  for insert with check (institution_id = my_institution_id());

create policy "invitation : l invite et l inviteur" on job_invitations
  for select using (
    teacher_id = my_teacher_id()
    or exists (
      select 1 from jobs j
      where j.id = job_id and j.institution_id = my_institution_id()
    )
  );

create policy "invitation : l etablissement invite" on job_invitations
  for all using (
    exists (
      select 1 from jobs j
      where j.id = job_id and j.institution_id = my_institution_id()
    )
  ) with check (
    exists (
      select 1 from jobs j
      where j.id = job_id and j.institution_id = my_institution_id()
    )
  );

-- --- Notifications, credits, cours produits -------------------------------
--
-- Strictement personnels. Le grand livre des credits est en lecture seule
-- pour son proprietaire : il ne s'ecrit que par la cle de service, sinon un
-- client pourrait se crediter lui-meme.

create policy "notification : la sienne" on notifications
  for select using (user_id = auth.uid());

create policy "notification : la marquer lue" on notifications
  for update using (user_id = auth.uid());

create policy "credits : lecture de son grand livre" on credit_ledger
  for select using (owner_id = auth.uid());

create policy "cours IA : les siens" on ai_courses
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());


-- ---------------------------------------------------------------------
-- 0008_drop_credits.sql
-- ---------------------------------------------------------------------

-- Fin du systeme de credits (25/09).
--
-- L'assistant IA, la mise en avant d'un etablissement et la messagerie sont
-- ouverts par l'abonnement (Basic, Pro, Master) : il n'y a plus rien a
-- decompter, donc plus rien a tenir en grand livre. Le client mobile a fait
-- le meme retrait dans sa migration locale v20.
--
-- Ce fichier s'ecrit en 0008 plutot qu'en corrigeant 0006 : une migration
-- deja appliquee ne se reecrit pas, et on ne sait pas depuis l'ici et
-- maintenant si 0006 a tourne sur l'instance. `if exists` rend le passage
-- sur une base ou rien n'a encore ete cree aussi sur que sur une base a
-- jour.

-- --- Le grand livre ------------------------------------------------------
--
-- La politique RLS part avec la table : supprimer une table emporte ses
-- politiques, mais l'ecrire ici rend l'intention lisible dans l'historique.
drop policy if exists "credits : lecture de son grand livre" on credit_ledger;
drop index if exists credit_ledger_owner_idx;
drop table if exists credit_ledger;

-- --- Le cout fige sur une promotion --------------------------------------
--
-- Il valait 50 credits a la mise en ligne. Une promotion ne se paie plus a
-- l'acte : la colonne ne porterait plus qu'un zero sur chaque ligne, et un
-- zero affiche se lit comme une information.
alter table promotions drop column if exists credit_cost;


-- ---------------------------------------------------------------------
-- 0009_public_teacher_read.sql
-- ---------------------------------------------------------------------

-- Lecture publique de la fiche enseignant (25/09).
--
-- Le client web parle desormais directement a PostgREST avec la cle
-- anonyme : il n'y a plus de serveur intermediaire pour decider qui voit
-- quoi. RLS est donc la seule barriere, et trois regles de 0002 ferment des
-- portes que le produit ouvre.
--
-- 1. `teachers` n'est lisible que par un compte INSTITUTION. Or la recherche
--    de professeurs est publique des l'ecran d'accueil, et une famille n'est
--    pas un etablissement : sur les deux clients, on cherche avant d'ouvrir
--    un compte.
-- 2. `profiles` n'est lisible que par soi-meme. La vue
--    `teacher_public_profiles` la joint en `security_invoker`, donc elle ne
--    rend rien — y compris a un etablissement, pour qui elle a ete ecrite.
-- 3. Les matieres, niveaux et certifications d'un enseignant suivent la meme
--    regle que `teachers` : sans eux, une fiche s'affiche sans ce qui la
--    rend utile.
--
-- Ce que cette migration n'ouvre PAS, et ne doit jamais ouvrir : le
-- telephone, le courriel, les diplomes et les documents. Ils restent fermes
-- par 0002, et la vue ci-dessous ne les expose pas. Les coordonnees ne
-- circulent qu'apres mise en relation (§30).

-- --- La fiche elle-meme ---------------------------------------------------

-- Un enseignant non suspendu est consultable par tout le monde, connecte ou
-- non. C'est ce que montre deja l'application mobile sans compte.
create policy "enseignant : fiche publique" on teachers
  for select using (
    exists (
      select 1 from profiles p
      where p.id = teachers.user_id and not p.suspended
    )
  );

-- --- L'identite professionnelle qui l'accompagne --------------------------
--
-- Le prenom, le nom et la photo d'un enseignant sont ce qu'il publie de
-- lui-meme : sans eux la recherche rend des fiches anonymes. Le telephone et
-- le courriel restent couverts par « profil : lecture de soi ».
--
-- Postgres n'a pas de politique par colonne : la restriction passe donc par
-- une vue, et l'acces direct a `profiles` n'est pas elargi.
create view public_teacher_identities as
  select
    p.id,
    p.first_name,
    p.last_name,
    p.photo_path,
    p.city
  from profiles p
  where p.role = 'TEACHER' and not p.suspended;

-- `security_definer` ici, a l'inverse de la vue de 0002 : c'est la vue qui
-- garantit les colonnes rendues, et elle ne rend que celles-ci. En
-- `invoker`, elle se heurterait a « lecture de soi » et rendrait zero ligne
-- — precisement le defaut qu'on corrige.
alter view public_teacher_identities set (security_invoker = false);

grant select on public_teacher_identities to anon, authenticated;

-- --- Ce qui qualifie la fiche ---------------------------------------------

do $$
declare t text;
begin
  foreach t in array array[
    'teacher_subjects', 'teacher_levels', 'teacher_certifications'
  ] loop
    execute format($f$
      create policy "%1$s : lecture publique" on %1$I
        for select using (true);
    $f$, t);
  end loop;
end $$;

-- Les experiences restent fermees au public : elles nomment des
-- etablissements et des dates, ce qui compose un parcours professionnel
-- identifiant. Un etablissement les voit deja (politique de 0002), et c'est
-- lui qui recrute.

-- --- Favoris (lacune signalee par check-schema.mjs) -----------------------
--
-- La table existe cote application depuis la v19 et n'avait aucun equivalent
-- serveur : une mise en favori partait dans la file d'envoi et etait rejetee
-- en silence.

create table if not exists favourites (
  id          text primary key default gen_random_uuid()::text,
  owner_id    uuid not null references profiles (id) on delete cascade,
  teacher_id  text not null references teachers (id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (owner_id, teacher_id)
);

create index if not exists favourites_teacher_idx on favourites (teacher_id);

alter table favourites enable row level security;

-- Chacun gere les siens. Le compte du professeur, lui, a besoin du nombre
-- de mises en favori sans connaitre qui : ce comptage passera par une
-- fonction dediee, pas par une lecture de la table.
create policy "favoris : les siens" on favourites
  for all using (owner_id = auth.uid())
  with check (owner_id = auth.uid());


-- ---------------------------------------------------------------------
-- 0010_course_content.sql
-- ---------------------------------------------------------------------

-- Contenu d'un cours video : chapitres, elements, commentaires (02/10).
--
-- Les trois tables existent cote application depuis la v23 du schema mobile.
-- Sans equivalent serveur, un cours construit sur un telephone partait dans
-- la file d'envoi et etait rejete en silence : le professeur voyait son
-- sommaire, l'eleve recevait un cours vide.
--
-- Le point delicat de cette migration n'est pas la forme des tables, c'est
-- **qui lit `local_path` et `remote_url`**. Ces deux colonnes designent le
-- fichier video. Un cours se vend ; les rendre publiques avec le reste du
-- sommaire donnerait le cours entier a qui sait interroger PostgREST avec la
-- cle anonyme, et la cle anonyme est dans le code du site. Le sommaire est la
-- vitrine, le fichier est la marchandise.

-- --- Les chapitres --------------------------------------------------------

create table if not exists course_chapters (
  id          text primary key,
  course_id   text not null references video_courses (id) on delete cascade,
  title       text not null,
  -- Ce que le chapitre traite, affiche sous la video.
  description text,
  -- Rang d'affichage, explicite et non deduit de la date de creation : un
  -- professeur reordonne ses chapitres, et l'ordre de saisie n'est pas
  -- l'ordre d'apprentissage.
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists course_chapters_course_idx
  on course_chapters (course_id, position);

-- --- Les elements d'un chapitre -------------------------------------------

create table if not exists course_items (
  id               text primary key,
  chapter_id       text not null
                     references course_chapters (id) on delete cascade,
  kind             text not null default 'VIDEO'
                     check (kind in ('VIDEO', 'DOCUMENT', 'LINK')),
  title            text not null,
  -- Le chemin sur l'appareil du professeur, le temps que le fichier monte.
  local_path       text,
  -- L'adresse du fichier une fois en ligne, ou l'URL elle-meme pour un lien.
  remote_url       text,
  -- Nulle quand on ne la connait pas : afficher « 0 min » serait faux.
  duration_seconds integer check (duration_seconds is null
                                  or duration_seconds >= 0),
  position         integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists course_items_chapter_idx
  on course_items (chapter_id, position);

-- --- Les commentaires sous une video --------------------------------------
--
-- Rattaches a l'element et non au cours : une question porte sur la video
-- qu'on vient de regarder, et la rattacher au cours entier la rendrait
-- introuvable des que le cours compte dix videos.

create table if not exists course_comments (
  id         text primary key,
  item_id    text not null references course_items (id) on delete cascade,
  author_id  uuid not null references profiles (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 2000),
  -- Le commentaire auquel celui-ci repond. Nul au premier niveau.
  parent_id  text references course_comments (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists course_comments_item_idx
  on course_comments (item_id, created_at);

-- --- Qui voit quoi --------------------------------------------------------

alter table course_chapters enable row level security;
alter table course_items    enable row level security;
alter table course_comments enable row level security;

-- Vrai quand le compte courant a paye ce cours.
create or replace function has_bought_course(course text)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public
as $$
  select exists (
    select 1 from course_purchases p
    where p.course_id = course and p.parent_id = my_parent_id()
  );
$$;

-- Le cours auquel appartient un element, en remontant son chapitre.
create or replace function course_of_item(item text)
  returns text
  language sql
  stable
  security definer
  set search_path = public
as $$
  select ch.course_id
  from course_items ci
  join course_chapters ch on ch.id = ci.chapter_id
  where ci.id = item;
$$;

-- Le programme est la vitrine : on doit pouvoir lire les titres des
-- chapitres avant de payer, sinon on achete sans savoir quoi.
create policy "chapitre : le programme est public" on course_chapters
  for select using (
    exists (
      select 1 from video_courses v
      where v.id = course_id
        and (v.status = 'PUBLISHED' or v.teacher_id = my_teacher_id())
    )
  );

create policy "chapitre : son auteur le gere" on course_chapters
  for all using (
    exists (
      select 1 from video_courses v
      where v.id = course_id and v.teacher_id = my_teacher_id()
    )
  )
  with check (
    exists (
      select 1 from video_courses v
      where v.id = course_id and v.teacher_id = my_teacher_id()
    )
  );

-- La table des elements, elle, reste fermee : elle porte le chemin du
-- fichier. Seuls l'auteur et ceux qui ont paye y accedent.
create policy "element : l auteur et les acheteurs" on course_items
  for select using (
    exists (
      select 1 from course_chapters ch
      join video_courses v on v.id = ch.course_id
      where ch.id = chapter_id
        and (v.teacher_id = my_teacher_id() or has_bought_course(v.id))
    )
  );

create policy "element : son auteur le gere" on course_items
  for all using (
    exists (
      select 1 from course_chapters ch
      join video_courses v on v.id = ch.course_id
      where ch.id = chapter_id and v.teacher_id = my_teacher_id()
    )
  )
  with check (
    exists (
      select 1 from course_chapters ch
      join video_courses v on v.id = ch.course_id
      where ch.id = chapter_id and v.teacher_id = my_teacher_id()
    )
  );

-- Ce que la vitrine montre d'un element : son titre et sa duree, jamais son
-- fichier. Postgres n'a pas de politique par colonne — la restriction passe
-- donc par une vue, comme pour l'identite publique d'un enseignant (0009).
create or replace view course_item_titles as
  select
    ci.id,
    ci.chapter_id,
    ci.kind,
    ci.title,
    ci.duration_seconds,
    ci.position
  from course_items ci
  join course_chapters ch on ch.id = ci.chapter_id
  join video_courses v    on v.id = ch.course_id
  where v.status = 'PUBLISHED';

-- `security_definer` ici, comme pour `public_teacher_identities` : c'est la
-- vue qui garantit les colonnes rendues, et elle ne rend que celles-ci. En
-- `invoker`, elle se heurterait a la politique ci-dessus et rendrait zero
-- ligne a qui n'a pas achete — c'est-a-dire a tous les acheteurs
-- potentiels.
alter view course_item_titles set (security_invoker = false);

grant select on course_item_titles to anon, authenticated;

-- Les commentaires suivent la video : les lire suppose d'y avoir acces.
-- Ouvrir leur lecture a tout le monde laisserait deviner le contenu du cours
-- par les questions qu'il souleve, et surtout exposerait des eleves nommes.
create policy "commentaire : ceux qui suivent le cours" on course_comments
  for select using (
    exists (
      select 1 from video_courses v
      where v.id = course_of_item(item_id)
        and (v.teacher_id = my_teacher_id() or has_bought_course(v.id))
    )
  );

create policy "commentaire : on ecrit sous son nom" on course_comments
  for insert with check (
    author_id = auth.uid()
    and exists (
      select 1 from video_courses v
      where v.id = course_of_item(item_id)
        and (v.teacher_id = my_teacher_id() or has_bought_course(v.id))
    )
  );

-- On efface le sien. Le professeur efface aussi ce qui est ecrit sous son
-- cours : c'est lui qui en repond, et une insulte sous sa video lui est
-- imputee.
create policy "commentaire : le sien, ou chez soi" on course_comments
  for delete using (
    author_id = auth.uid()
    or exists (
      select 1 from video_courses v
      where v.id = course_of_item(item_id) and v.teacher_id = my_teacher_id()
    )
  );

-- Modifier un commentaire n'est pas prevu par le produit : une reponse deja
-- lue ne doit pas changer sous les yeux de qui l'a lue. Pas de politique
-- `update`, donc aucune mise a jour possible — l'absence est la regle, pas un
-- oubli.


-- ---------------------------------------------------------------------
-- 0011_student_role.sql
-- ---------------------------------------------------------------------

-- Le role ETUDIANT (02/10).
--
-- `intro.json` propose quatre profils depuis le 24/09 et
-- `student_onboarding.json` est copie dans les deux clients. La contrainte de
-- `profiles.role`, elle, n'en acceptait que trois : une inscription
-- « etudiant » partait, Supabase creait le compte d'authentification, puis
-- l'insertion du profil echouait sur
-- `profiles_role_check`. Le compte existait sans identite, et la personne ne
-- pouvait ni entrer ni recommencer — son numero etait deja pris.
--
-- Le defaut etait invisible tant que la base n'etait pas hebergee : le
-- backend simule du site ne verifie aucune contrainte.

alter table profiles drop constraint if exists profiles_role_check;
alter table profiles
  add constraint profiles_role_check
  check (role in ('TEACHER', 'INSTITUTION', 'PARENT', 'STUDENT', 'ADMIN'));

-- --- Ce qu'un etudiant majeur est, pour le reste du schema ---------------
--
-- Il partage l'espace de la famille : meme suivi, memes demandes de cours,
-- memes contrats. Sa fiche est donc une ligne de `parents`, et ce n'est pas un
-- bricolage — c'est le choix fait cote mobile (`UserRole.followsAStudent`),
-- et le dupliquer en une table jumelle aurait double chaque requete du
-- parcours famille.
--
-- Ce qui le distingue tient en une chose : c'est lui qui signe. La regle des
-- 18 ans se rattache au role, pas a la fiche.

-- Les politiques ecrites pour PARENT doivent donc le reconnaitre. Elles
-- passent toutes par `my_parent_id()`, qui lit `parents.user_id = auth.uid()`
-- sans regarder le role : rien a changer. Cette fonction est la raison pour
-- laquelle cette migration ne reecrit aucune politique.

-- --- Garde-fou ------------------------------------------------------------
--
-- `profiles_guard()` (0004) empeche un compte de changer son propre role.
-- Elle reste en place et couvre le nouveau role sans modification : elle
-- compare l'ancien et le nouveau sans enumerer les valeurs permises.

comment on constraint profiles_role_check on profiles is
  'Quatre profils choisissables dans intro.json, plus ADMIN pour le back-office.';


-- ---------------------------------------------------------------------
-- 0012_purchase_payment.sql
-- ---------------------------------------------------------------------

-- L'achat d'un cours devient un acte en deux temps (02/10).
--
-- --- Le defaut -------------------------------------------------------------
--
-- `course_purchases` ne portait aucun etat : une ligne existait, donc le cours
-- etait achete. Or il n'y a pas encore d'encaissement — aucun fournisseur de
-- paiement n'est branche. Inserer la ligne au clic aurait donc donne le cours
-- gratuitement a qui appuie sur « Acheter », et `has_bought_course` aurait
-- ouvert les fichiers video dans la seconde.
--
-- --- Ce que cette migration pose ------------------------------------------
--
-- Un etat, et de quoi rattacher la ligne a une transaction chez l'operateur.
-- L'entitlement suit l'etat `PAID`, jamais la simple existence de la ligne.
--
-- Trois etats, et pas quatre : `PENDING` (la demande est enregistree, l'argent
-- n'est pas arrive), `PAID` (il est arrive), `CANCELLED` (elle n'aboutira pas).
-- Un `FAILED` distinct de `CANCELLED` n'apporterait rien : des deux cotes le
-- cours n'est pas du.

alter table course_purchases
  add column if not exists status text not null default 'PENDING'
    check (status in ('PENDING', 'PAID', 'CANCELLED')),

  -- La reference de la transaction chez l'operateur (Orange Money, MTN MoMo).
  -- Nulle tant qu'aucun fournisseur n'est branche ; c'est elle qui permettra
  -- de rapprocher un paiement recu d'une demande enregistree, et de ne pas
  -- creer deux acces pour un seul reglement.
  add column if not exists provider_ref text,

  -- Quel operateur, quand il y en aura un. Non contraint a une liste : la
  -- contrainte devrait etre modifiee a chaque nouvel operateur guineen.
  add column if not exists provider text,

  add column if not exists paid_at timestamptz;

-- Une reference d'operateur ne vaut que si elle est unique : deux lignes
-- portant la meme transaction signifieraient un reglement compte deux fois.
create unique index if not exists course_purchases_provider_ref_idx
  on course_purchases (provider_ref)
  where provider_ref is not null;

create index if not exists course_purchases_pending_idx
  on course_purchases (status, created_at)
  where status = 'PENDING';

-- --- L'entitlement suit le paiement ---------------------------------------
--
-- Le seul changement qui compte dans cette migration. Sans lui, une demande en
-- attente ouvrirait les videos.

create or replace function has_bought_course(course text)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public
as $$
  select exists (
    select 1 from course_purchases p
    where p.course_id = course
      and p.parent_id = my_parent_id()
      and p.status = 'PAID'
  );
$$;

-- --- Qui ecrit quoi -------------------------------------------------------
--
-- La politique d'insertion de 0007 laissait l'acheteur ecrire sa ligne,
-- montant compris. Elle est remplacee : **le client ne fixe plus le prix.**
-- Un montant envoye par le navigateur est un montant choisi par le navigateur,
-- et le prix d'un cours se lit dans `video_courses`, pas dans une requete.
--
-- L'insertion passe donc par le serveur (cle `service_role`), qui relit le
-- prix, calcule la commission et pose l'etat. Le client ne garde que la
-- lecture — savoir ou en est sa demande.

drop policy if exists "achat : c est l acheteur qui achete" on course_purchases;

-- Le passage a `PAID` releve du serveur lui aussi : il arrive apres la
-- confirmation de l'operateur, que le client ne peut pas prouver. Aucune
-- politique `update` n'est posee, donc aucune mise a jour n'est possible
-- depuis le navigateur ou le telephone — l'absence est la regle, pas un oubli.

comment on column course_purchases.status is
  'PENDING a la demande, PAID a la confirmation de l''operateur. '
  'L''acces aux videos suit PAID, via has_bought_course().';


-- ---------------------------------------------------------------------
-- 0013_djomy.sql
-- ---------------------------------------------------------------------

-- Encaissement par Djomy (02/10).
--
-- La migration 0012 a pose un etat sur l'achat sans savoir qui encaisserait.
-- Djomy est retenu : agregateur guineen couvrant Orange Money, MTN MoMo, Kulu
-- et les cartes. Cette migration aligne le schema sur ce que sa plateforme
-- envoie reellement.
--
-- --- Les etats ------------------------------------------------------------
--
-- Djomy rend CREATED, PENDING, SUCCESS, CANCELLED et FAILED, et ses webhooks
-- ajoutent `payment.timeout` et `payment.refunded`. Nos trois etats n'y
-- suffisaient pas : un echec technique etait indistinguable d'une annulation
-- par le client, ce qui rend le support aveugle — « j'ai paye et ca n'a pas
-- marche » ne se traite pas comme « j'ai renonce ».

alter table course_purchases drop constraint if exists course_purchases_status_check;
alter table course_purchases
  add constraint course_purchases_status_check
  check (status in ('PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED'));

-- --- Ce que l'operateur retient -------------------------------------------
--
-- L'exemple de webhook donne `paidAmount: 10000`, `receivedAmount: 9000`,
-- `fees: 1000`. Autrement dit **la commission de Djomy sort du montant
-- encaisse**, elle ne s'ajoute pas. Le professeur touche 80 % de quoi ? Si
-- c'est 80 % du prix affiche, la plateforme paie les frais de son propre
-- revenu ; si c'est 80 % du recu, le professeur les paie. La question n'est pas
-- tranchee, et le code ne la tranche pas a la place de qui doit le faire : on
-- enregistre les deux montants, et le calcul du reversement les lira.

alter table course_purchases
  add column if not exists provider_fees integer
    check (provider_fees is null or provider_fees >= 0),
  add column if not exists provider_received integer
    check (provider_received is null or provider_received >= 0),
  -- OM, MOMO, CARD… tel que l'operateur le nomme. Non contraint a une liste :
  -- Djomy en ajoute (SOUTRA_MONEY, PAYCARD, YMO sont annonces), et une
  -- contrainte a mettre a jour a chaque ajout ne protege de rien.
  add column if not exists provider_method text,
  -- Le numero qui a paye. Il n'est pas toujours celui du compte : on paie avec
  -- le portefeuille d'un parent, d'un oncle, d'un voisin. Le garder est la
  -- seule facon de rapprocher un reglement d'une reclamation.
  add column if not exists payer_identifier text;

-- --- Le journal des evenements, et pourquoi il est indispensable ----------
--
-- Djomy reessaie un webhook qui n'a pas repondu 200. Sans table de
-- deduplication, un seul reessai sur `payment.success` rejouerait le traitement
-- : deux incrementations de `purchase_count`, et le jour ou un reversement
-- automatique existera, deux paiements au professeur pour une vente.
--
-- La cle est `event_id`, fourni par Djomy et unique par evenement. L'insertion
-- se fait **avant** de toucher l'achat : si elle echoue sur la contrainte,
-- l'evenement est deja traite et il n'y a rien a faire.

create table if not exists payment_events (
  -- L'identifiant de Djomy, pas le notre : c'est lui qui porte l'unicite.
  event_id      text primary key,
  event_type    text not null,
  transaction_id text,
  -- La reference que nous avions envoyee : l'identifiant de l'achat. Elle
  -- permet de retrouver la ligne meme si `provider_ref` n'a pas pu etre
  -- enregistre a l'initiation.
  merchant_ref  text,
  status        text,
  paid_amount   integer,
  -- Le corps brut, tel que recu et signe. C'est la preuve : en cas de litige
  -- sur un montant, c'est ce texte qui tranche, pas nos colonnes derivees.
  payload       jsonb not null,
  received_at   timestamptz not null default now()
);

create index if not exists payment_events_transaction_idx
  on payment_events (transaction_id);
create index if not exists payment_events_merchant_ref_idx
  on payment_events (merchant_ref);

alter table payment_events enable row level security;

-- Aucune politique : la table n'est lisible et ecrivable que par la cle de
-- service. Un acheteur n'a rien a y faire, et un evenement de paiement nomme
-- des montants et des numeros de telephone. **L'absence de politique est la
-- regle**, pas un oubli : RLS activee sans politique ferme la table a tous les
-- roles clients.

comment on table payment_events is
  'Journal des webhooks de paiement. event_id porte la deduplication : un '
  'reessai de Djomy ne doit pas rejouer un encaissement.';


-- ---------------------------------------------------------------------
-- 0014_live_courses.sql
-- ---------------------------------------------------------------------

-- Les cours en direct : la définition récurrente et ses séances (02/10).
--
-- Deux tables, et la distinction entre elles porte tout le reste :
--
--   `live_courses`  — ce qu'un professeur déclare une fois : « Mathématiques,
--                     Terminale, 45 000 GNF par élève, mardi et jeudi 18 h ».
--   `live_sessions` — les occurrences, générées à l'avance : le mardi 7, le
--                     jeudi 9, le mardi 14… C'est à une occurrence qu'un élève
--                     s'inscrit et qu'il paie, pas à la définition.
--
-- Confondre les deux obligerait à recréer un cours chaque semaine, et à
-- rattacher les paiements à un objet qui change.
--
-- --- Ce qui n'est pas réutilisé, et pourquoi ------------------------------
--
-- `tutoring_sessions` existe déjà, mais elle référence `tutoring_requests` :
-- un cours particulier, un élève, une demande. Une séance de groupe accueille
-- quinze élèves et ne naît d'aucune demande individuelle. Les deux concepts se
-- ressemblent et ne sont pas le même ; les mélanger aurait rendu toute requête
-- de planning ambiguë.

-- --- La définition récurrente --------------------------------------------

create table if not exists live_courses (
  id          text primary key default gen_random_uuid()::text,
  teacher_id  text not null references teachers (id) on delete cascade,
  subject_id  text not null references subjects (id),
  level_id    text not null references levels (id),

  title       text,
  description text,

  -- Prix payé par CHAQUE élève pour CHAQUE séance, et non prix de la séance
  -- entière partagé entre les inscrits. C'est la lecture qui rend les repères
  -- de la stratégie cohérents (voir strategy.md §5.1). La borne haute est une
  -- garde-fou contre une faute de frappe à sept chiffres, pas une règle
  -- commerciale.
  price       integer not null check (price between 1000 and 1000000),

  -- Quinze au maximum : au-delà, un professeur ne peut plus répondre à chacun
  -- pendant les pauses, ce qui est précisément ce qu'on vend.
  seats       integer not null default 15 check (seats between 1 and 15),

  -- Les identifiants de créneaux choisis — `WD_18`, `SAT_10`… La liste fermée
  -- vit dans `shared/scheduling/slots.json`, lue par le serveur et les deux
  -- clients. Elle n'est PAS recopiée en contrainte SQL : une contrainte à
  -- mettre à jour à chaque changement d'horaire finirait par mentir, et c'est
  -- le générateur qui refuse un créneau inconnu.
  slot_ids    text[] not null default '{}',

  status      text not null default 'DRAFT'
                check (status in ('DRAFT', 'PUBLISHED', 'ARCHIVED')),

  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists live_courses_teacher_idx
  on live_courses (teacher_id, status);
create index if not exists live_courses_lookup_idx
  on live_courses (subject_id, level_id, status);

-- --- Les occurrences ------------------------------------------------------

create table if not exists live_sessions (
  id              text primary key default gen_random_uuid()::text,
  live_course_id  text not null references live_courses (id) on delete cascade,

  -- Le créneau dont cette séance est l'occurrence. Conservé pour pouvoir
  -- regénérer, comparer, et dire « le cours du mardi 18 h » sans recalculer.
  slot_id         text not null,

  starts_at       timestamptz not null,

  -- 90 minutes par défaut. Une colonne et non une constante : la salle se
  -- ferme sur cette valeur, donc un format plus court — rattrapage, révision
  -- avant examen — ne demandera ni migration ni déploiement.
  duration_minutes integer not null default 90
                     check (duration_minutes between 15 and 240),

  status          text not null default 'PLANNED'
                    check (status in ('PLANNED', 'LIVE', 'DONE', 'CANCELLED')),

  -- Le nom de la salle chez le fournisseur de visioconférence. Nul tant que
  -- le fournisseur n'est pas choisi : cette migration ne présuppose pas lequel.
  room_name       text,
  recording_url   text,

  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  -- Une seule séance par cours et par moment. C'est ce qui rend le générateur
  -- rejouable : il tourne chaque nuit et ne crée pas de doublons.
  unique (live_course_id, starts_at)
);

create index if not exists live_sessions_agenda_idx
  on live_sessions (starts_at, status);
create index if not exists live_sessions_course_idx
  on live_sessions (live_course_id, starts_at);

-- --- Qui voit quoi --------------------------------------------------------

alter table live_courses  enable row level security;
alter table live_sessions enable row level security;

-- Un cours publié est une vitrine : il se consulte sans compte, comme la
-- recherche de professeurs et le programme des cours vidéo. Un brouillon
-- n'appartient qu'à son auteur.
create policy "cours en direct : la vitrine est publique" on live_courses
  for select using (status = 'PUBLISHED' or teacher_id = my_teacher_id());

create policy "cours en direct : son professeur le gere" on live_courses
  for all using (teacher_id = my_teacher_id())
  with check (teacher_id = my_teacher_id());

-- Une séance suit la visibilité de son cours : on doit pouvoir lire l'emploi
-- du temps avant de s'inscrire, sinon on paie sans savoir quand.
create policy "seance : visible avec son cours" on live_sessions
  for select using (
    exists (
      select 1 from live_courses c
      where c.id = live_course_id
        and (c.status = 'PUBLISHED' or c.teacher_id = my_teacher_id())
    )
  );

-- Le professeur annule ou renomme une séance ; il ne les crée pas à la main.
create policy "seance : son professeur la modifie" on live_sessions
  for update using (
    exists (
      select 1 from live_courses c
      where c.id = live_course_id and c.teacher_id = my_teacher_id()
    )
  );

-- **Aucune politique `insert` ni `delete`.** Les séances sont posées par le
-- générateur, sous la clé de service : laisser un client en créer ouvrirait
-- la porte à des séances hors créneau, hors prix, hors planning. L'absence est
-- la règle, pas un oubli.

comment on table live_courses is
  'Definition recurrente d''un cours en direct. price = par eleve et par '
  'seance (strategy.md §5.1).';
comment on table live_sessions is
  'Occurrences generees d''un live_course. C''est a une seance qu''on '
  's''inscrit et qu''on paie.';


-- ---------------------------------------------------------------------
-- 0015_session_enrolments.sql
-- ---------------------------------------------------------------------

-- S'inscrire à une séance en direct (02/10).
--
-- --- Le problème des quinze places ---------------------------------------
--
-- Quinze places, et deux familles qui réservent la dernière au même instant.
-- Compter les inscriptions avant d'insérer ne suffit pas : les deux comptes
-- lisent 14, les deux insèrent, la séance en a 16. Le défaut est rare, invisible
-- en test, et il se manifeste le jour où un cours se remplit — c'est-à-dire le
-- jour où ça compte.
--
-- La parade est un compteur sur la séance et une mise à jour **conditionnelle**
-- (`where seats_taken < seats`). Postgres verrouille la ligne le temps de
-- l'écriture : la seconde tentative ne met à jour aucune ligne et le sait.
-- C'est la même règle que pour un solde — jamais lire-modifier-écrire.

alter table live_sessions
  add column if not exists seats_taken integer not null default 0
    check (seats_taken >= 0);

-- --- L'inscription --------------------------------------------------------

create table if not exists session_enrolments (
  id          text primary key default gen_random_uuid()::text,
  session_id  text not null references live_sessions (id) on delete cascade,

  -- Le compte qui paie : une famille, ou un étudiant majeur.
  parent_id   text not null references parents (id) on delete cascade,

  -- L'élève concerné. Nul quand c'est l'étudiant majeur lui-même : il partage
  -- l'espace de la famille sans être l'enfant de personne.
  child_id    text references children (id) on delete cascade,

  status      text not null default 'PENDING'
                check (status in ('PENDING', 'CONFIRMED', 'CANCELLED')),

  -- Une place retenue sans être payée ne doit pas l'être pour toujours. Le
  -- cron qui génère les séances libère ce qui a expiré.
  holds_until timestamptz,

  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Deux index partiels, et non une seule contrainte : dans Postgres, deux NULL
-- ne sont pas égaux, donc `unique (session_id, child_id)` laisserait un
-- étudiant majeur s'inscrire autant de fois qu'il le veut.
create unique index if not exists session_enrolments_child_idx
  on session_enrolments (session_id, child_id)
  where child_id is not null;

create unique index if not exists session_enrolments_self_idx
  on session_enrolments (session_id, parent_id)
  where child_id is null;

create index if not exists session_enrolments_session_idx
  on session_enrolments (session_id, status);
create index if not exists session_enrolments_parent_idx
  on session_enrolments (parent_id, created_at desc);

-- --- Prendre et rendre une place ------------------------------------------

/*
 * Prend une place, ou rend faux.
 *
 * La mise à jour conditionnelle est tout l'intérêt : `seats_taken < seats`
 * est évalué sous le verrou de ligne, donc deux appels simultanés ne peuvent
 * pas réussir tous les deux. Un `select` suivi d'un `update` le permettrait.
 */
create or replace function claim_session_seat(session text)
  returns boolean
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  touchees integer;
begin
  update live_sessions s
     set seats_taken = s.seats_taken + 1,
         updated_at = now()
   from live_courses c
  where s.id = session
    and c.id = s.live_course_id
    and s.status = 'PLANNED'
    and s.seats_taken < c.seats;

  get diagnostics touchees = row_count;
  return touchees > 0;
end;
$$;

/*
 * Rend une place.
 *
 * `greatest(…, 0)` plutôt qu'une soustraction nue : un double appel — reprise
 * manuelle, webhook rejoué — ne doit pas faire passer le compteur sous zéro et
 * offrir une place de plus que la salle n'en a.
 */
create or replace function release_session_seat(session text)
  returns void
  language sql
  security definer
  set search_path = public
as $$
  update live_sessions
     set seats_taken = greatest(seats_taken - 1, 0),
         updated_at = now()
   where id = session;
$$;

-- --- Un seul encaissement pour deux objets --------------------------------
--
-- `course_purchases` portait un `course_id` obligatoire vers `video_courses`.
-- Une séance en direct n'est pas un cours vidéo : l'insertion échouait.
--
-- Trois façons de faire, et une seule qui tient :
--
--   * une seconde table de paiements — il faudrait alors deux webhooks, deux
--     chemins d'idempotence, deux endroits où le prix pourrait être faux ;
--   * mettre la séance dans `video_courses` — mentir sur ce qu'est un cours ;
--   * **un achat qui pointe sur l'un ou l'autre**, ce qui est fait ici.
--
-- Le webhook Djomy retrouve la ligne par son identifiant, qui est la référence
-- marchande : il ne change pas. `has_bought_course()` filtre sur `course_id`,
-- et un NULL n'égale jamais rien : elle ne change pas non plus.
--
-- La référence ne va **que dans ce sens**. Si `session_enrolments` portait un
-- `purchase_id`, les deux tables se référenceraient mutuellement et aucune ne
-- pourrait être créée en premier.

alter table course_purchases
  alter column course_id drop not null;

alter table course_purchases
  add column if not exists enrolment_id text
    references session_enrolments (id) on delete cascade;

create unique index if not exists course_purchases_enrolment_idx
  on course_purchases (enrolment_id)
  where enrolment_id is not null;

-- Exactement un des deux, jamais zéro, jamais les deux. Sans cette contrainte,
-- un achat sans objet serait encaissé sans rien donner en échange.
alter table course_purchases
  drop constraint if exists course_purchases_target_check;
alter table course_purchases
  add constraint course_purchases_target_check
  check (
    (course_id is not null and enrolment_id is null)
    or (course_id is null and enrolment_id is not null)
  );

-- --- Qui voit quoi --------------------------------------------------------

alter table session_enrolments enable row level security;

-- Une famille voit ses inscriptions. Le professeur voit celles de ses séances
-- — il doit savoir qui vient, c'est sa classe.
create policy "inscription : la sienne, ou sa classe" on session_enrolments
  for select using (
    parent_id = my_parent_id()
    or exists (
      select 1
        from live_sessions s
        join live_courses c on c.id = s.live_course_id
       where s.id = session_id and c.teacher_id = my_teacher_id()
    )
  );

-- **Aucune politique d'écriture.** S'inscrire passe par le serveur, qui prend
-- la place et lance le paiement sous la clé de service. Un client qui pourrait
-- insérer contournerait le compteur de places et le prix.

comment on constraint course_purchases_target_check on course_purchases is
  'Un achat porte soit un cours video, soit une inscription a une seance. '
  'Jamais les deux, jamais aucun.';
comment on column session_enrolments.holds_until is
  'Une place retenue sans paiement expire. Le cron de generation libere.';
comment on function claim_session_seat(text) is
  'Prend une place de maniere atomique. Faux si la salle est pleine.';


-- ---------------------------------------------------------------------
-- 0016_video_providers.sql
-- ---------------------------------------------------------------------

-- LiveKit et Bunny Stream : ce que le schéma doit retenir (02/10).
--
-- Deux fournisseurs retenus, et une seule chose à en garder : leurs
-- identifiants. Ni les URL, ni les jetons.
--
-- --- Pourquoi aucune URL n'est stockée ------------------------------------
--
-- Une URL de lecture Bunny est **signée et expire**. La mettre en base
-- reviendrait à conserver un laissez-passer périmé : au mieux inutile, au pire
-- recopié tel quel dans une réponse et servi à quelqu'un qui n'a pas payé.
--
-- Ce qui est stocké est l'identifiant de la vidéo chez Bunny. L'URL est
-- recalculée à chaque lecture, **après** vérification de l'achat, et pour
-- quelques heures seulement.
--
-- Même raison pour le jeton LiveKit : nominatif, court, recalculé. Rien à
-- garder.

-- --- Les vidéos d'un cours -------------------------------------------------

alter table course_items
  -- L'identifiant de la vidéo chez Bunny Stream. `remote_url` existe encore et
  -- reste utilisable pour un lien externe — une annale sur un site public, par
  -- exemple — mais une vidéo de cours passe désormais par le fournisseur, qui
  -- la transcode en plusieurs débits. Un MP4 brut sur une ligne guinéenne ne se
  -- regarde pas.
  add column if not exists provider_video_id text,

  -- L'état du transcodage, tel que Bunny le rend. Une vidéo déposée n'est pas
  -- une vidéo lisible : il faut quelques minutes, et l'écran doit pouvoir dire
  -- « en préparation » au lieu d'ouvrir un lecteur noir.
  add column if not exists provider_status text;

create index if not exists course_items_provider_idx
  on course_items (provider_video_id)
  where provider_video_id is not null;

-- --- L'enregistrement d'une séance ----------------------------------------

alter table live_sessions
  -- L'egress LiveKit en cours. Conservé le temps de la séance pour pouvoir
  -- arrêter l'enregistrement : sans cet identifiant, un egress oublié continue
  -- de tourner et d'être facturé.
  add column if not exists egress_id text,

  -- La vidéo Bunny issue de l'enregistrement, une fois récupérée et transcodée.
  add column if not exists recording_video_id text,

  add column if not exists recording_status text
    check (
      recording_status is null
      or recording_status in ('RECORDING', 'TRANSFERRING', 'READY', 'FAILED')
    ),

  -- Quand la salle a réellement ouvert et fermé. `starts_at` est l'horaire
  -- prévu ; ces deux colonnes sont ce qui s'est passé. L'écart entre les deux
  -- est la seule façon de constater qu'un professeur commence en retard.
  add column if not exists opened_at timestamptz,
  add column if not exists closed_at timestamptz;

create index if not exists live_sessions_recording_idx
  on live_sessions (recording_status)
  where recording_status is not null;

comment on column course_items.provider_video_id is
  'Identifiant Bunny Stream. L''URL de lecture est signee a la demande, '
  'apres verification de l''achat, et expire.';
comment on column live_sessions.egress_id is
  'Egress LiveKit en cours. Sans lui, un enregistrement oublie continue '
  'd''etre facture.';


-- ---------------------------------------------------------------------
-- 0017_attendance.sql
-- ---------------------------------------------------------------------

-- Présence et temps de cours (02/10).
--
-- --- Pourquoi la présence ne vient pas du client --------------------------
--
-- On pourrait laisser le navigateur annoncer « je suis entré » puis « je sors ».
-- Deux raisons de ne pas le faire, et la seconde est la plus fréquente :
--
--   * un élève qui veut faire croire qu'il a suivi le cours n'a qu'à envoyer le
--     premier message et fermer l'onglet — et c'est précisément le compteur que
--     le parent paie pour lire ;
--   * un navigateur qui plante, un téléphone qui perd le réseau au milieu d'un
--     cours, n'envoie jamais le second. La ligne resterait ouverte indéfiniment
--     et le temps cumulé serait faux dans l'autre sens.
--
-- La présence vient donc des **webhooks LiveKit** : `participant_joined`,
-- `participant_left`, `room_finished`. C'est le serveur de visioconférence qui
-- constate, et lui seul constate aussi une déconnexion brutale.
--
-- --- À quoi une présence se rattache -------------------------------------
--
-- Un enfant n'a **pas de compte** : `children` est une fiche que le parent
-- possède (0001). Celui qui entre dans la salle est le titulaire du compte —
-- le parent, ou l'étudiant majeur. La présence porte donc deux liens :
--
--   `user_id`      — qui s'est connecté. C'est l'identité LiveKit.
--   `enrolment_id` — la place payée, qui porte elle-même le parent ET l'enfant.
--
-- C'est `enrolment_id` qui permet d'écrire « Fatoumata a suivi 90 minutes »
-- plutôt que « le compte 0xa3f… a suivi 90 minutes ». Il est nul pour le
-- professeur, qui est dans la salle sans y être inscrit.

create table if not exists session_attendance (
  id            text primary key default gen_random_uuid()::text,
  session_id    text not null references live_sessions (id) on delete cascade,

  -- Le compte connecté. `profiles.id`, et non `auth.uid()` directement : la
  -- présence doit survivre à une relecture par le professeur.
  user_id       uuid not null references profiles (id) on delete cascade,

  -- La place payée. Nul pour le professeur de la séance.
  enrolment_id  text references session_enrolments (id) on delete cascade,

  joined_at     timestamptz not null default now(),
  left_at       timestamptz,

  -- Minutes présentes, calculées à la sortie. Dérivée, et conservée quand
  -- même : c'est la colonne que le compteur hebdomadaire additionne, et refaire
  -- la soustraction à chaque lecture obligerait à balayer tout l'historique.
  minutes       integer check (minutes is null or minutes >= 0),

  created_at    timestamptz not null default now()
);

/*
 * Une seule ligne ouverte par identité et par séance.
 *
 * LiveKit envoie un `participant_joined` à chaque reconnexion — et sur une
 * ligne guinéenne il y en a. Le webhook ferme donc la ligne précédente avant
 * d'ouvrir la suivante, et cet index garantit qu'un oubli devient une erreur
 * visible plutôt que deux lignes ouvertes qui doublent le temps compté.
 *
 * L'identité étant la place (`enrolment_id`) et non le compte, deux enfants
 * d'une même famille inscrits à la même séance comptent séparément — c'est le
 * cas de deux frères sur deux tablettes, et il est réel.
 */
-- Les parenthèses autour du `coalesce` sont là pour la lecture, pas par
-- nécessité : la grammaire de Postgres range `COALESCE` parmi les expressions de
-- forme fonctionnelle, qu'un élément d'index accepte nues. (Vérifié en retirant
-- les parenthèses et en rejouant `npm run check:db` — la migration passe. Le
-- commentaire précédent affirmait le contraire ; c'était faux.)
create unique index if not exists session_attendance_open_idx
  on session_attendance (session_id, (coalesce(enrolment_id, user_id::text)))
  where left_at is null;

create index if not exists session_attendance_session_idx
  on session_attendance (session_id, joined_at);
create index if not exists session_attendance_enrolment_idx
  on session_attendance (enrolment_id, joined_at desc)
  where enrolment_id is not null;

-- Qui est en ligne en ce moment : c'est la requête du bandeau parent, et elle
-- se fait à chaque rafraîchissement.
create index if not exists session_attendance_live_idx
  on session_attendance (session_id)
  where left_at is null;

alter table session_attendance enable row level security;

/*
 * Qui voit la présence.
 *
 * Trois lecteurs, et chacun pour une raison différente :
 *
 *   * **le titulaire du compte** — il voit son propre temps de cours ;
 *   * **le parent de la place** — c'est la fonction qui justifie son
 *     abonnement. Il voit celle de ses inscriptions, et seulement d'elles ;
 *   * **le professeur de la séance** — il doit savoir qui est là, c'est sa
 *     classe.
 */
create policy "presence : soi, sa place, sa classe" on session_attendance
  for select using (
    user_id = auth.uid()
    or exists (
      select 1 from session_enrolments e
       where e.id = session_attendance.enrolment_id
         and e.parent_id = my_parent_id()
    )
    or exists (
      select 1
        from live_sessions s
        join live_courses lc on lc.id = s.live_course_id
       where s.id = session_attendance.session_id
         and lc.teacher_id = my_teacher_id()
    )
  );

-- **Aucune politique d'écriture.** La présence est constatée par LiveKit et
-- écrite sous la clé de service. Un client capable d'écrire ici fabriquerait le
-- temps de cours que le parent lit, ce qui viderait la fonction de son sens.

/*
 * --- La lecture, en une requête -----------------------------------------
 *
 * Le bandeau « Fatoumata suit Mathématiques — en direct depuis 23 min » et le
 * compteur « temps de cours cette semaine » ont besoin des mêmes jointures :
 * présence → place → enfant, et présence → séance → cours → matière. Les
 * refaire côté client demanderait cinq requêtes et autant d'occasions de se
 * tromper.
 *
 * `security_invoker` : la vue s'exécute avec les droits de l'appelant, donc la
 * politique ci-dessus s'applique à travers elle. Une vue en `security_definer`
 * — le défaut historique de Postgres — aurait rendu toute la présence de la
 * plateforme lisible par n'importe quel compte, et c'est exactement le genre de
 * fuite qu'on ne voit pas en testant avec son propre compte.
 *
 * Conséquence voulue : `child_name` est **nul pour le professeur**. La jointure
 * sur `children` passe par la politique « enfants : gérés par le parent », qui
 * ne lui ouvre rien. Il lit donc son effectif sans lire les fiches des familles
 * — ce n'est pas un défaut à corriger en élargissant cette politique, c'est la
 * limite qui fait que la fiche d'un enfant reste chez ses parents.
 */
create or replace view attendance_detail
  with (security_invoker = true) as
select a.id,
       a.session_id,
       a.enrolment_id,
       a.user_id,
       a.joined_at,
       a.left_at,
       a.minutes,
       -- Minutes en cours pour une ligne encore ouverte : le « depuis 23 min »
       -- se calcule ici, au moment de la lecture, et non à l'horloge du
       -- navigateur — celle d'un téléphone n'est pas toujours juste.
       case
         when a.left_at is null
           then greatest(0, floor(extract(epoch from (now() - a.joined_at)) / 60))::integer
         else a.minutes
       end as minutes_so_far,
       e.child_id,
       ch.first_name as child_name,
       s.starts_at,
       s.duration_minutes,
       s.status as session_status,
       lc.id    as live_course_id,
       lc.title as course_title,
       lc.teacher_id,
       sub.id   as subject_id,
       sub.name as subject_name
  from session_attendance a
  join live_sessions s  on s.id  = a.session_id
  join live_courses  lc on lc.id = s.live_course_id
  left join session_enrolments e  on e.id  = a.enrolment_id
  left join children          ch on ch.id = e.child_id
  left join subjects          sub on sub.id = lc.subject_id;

comment on table session_attendance is
  'Presence constatee par les webhooks LiveKit, jamais declaree par le '
  'client : un onglet ferme n''envoie pas de depart.';
comment on view attendance_detail is
  'Presence lisible : enfant, matiere, minutes en cours. security_invoker, '
  'donc la politique de session_attendance s''applique.';


-- ---------------------------------------------------------------------
-- 0018_checkpoints.sql
-- ---------------------------------------------------------------------

-- Les points de contrôle d'une séance et le résumé par l'IA (03/10).
--
-- --- Ce que cette table rend possible -------------------------------------
--
-- Une séance dure 90 minutes et se découpe en quatre modules de 15 minutes,
-- séparés par des pauses de 5 minutes, avec 30 minutes de questions à la fin.
-- À la fin de chaque module, le professeur ouvre un point de contrôle : *est-ce
-- passé ?* — oui, non, pas assez.
--
-- C'est le mécanisme qui distingue ce format d'une vidéo enregistrée. Dans un
-- amphithéâtre de quinze adolescents, personne ne dit « je n'ai pas compris ».
-- Trois boutons, dix secondes, et le professeur sait pendant la pause ce qu'il
-- doit reprendre — pas une semaine plus tard, sur une note.
--
-- --- Pourquoi l'inscription et non l'enfant ------------------------------
--
-- Comme pour `session_attendance` (0017) : `children` est une fiche que le
-- parent possède, pas un compte. Celui qui répond est le titulaire de la place.
-- La réponse se rattache donc à `session_enrolments`, qui porte à la fois le
-- parent et l'enfant — ce qui permet d'écrire « Fatoumata n'a pas suivi le
-- module 3 » plutôt que de désigner un compte.
--
-- Le plan (strategy_implementation.md §B5) prévoyait `child_id`. L'écart est le
-- même qu'en 0017 et pour la même raison.

create table if not exists session_checkpoints (
  id            text primary key default gen_random_uuid()::text,
  session_id    text not null references live_sessions (id) on delete cascade,

  -- 0 à 3 : les quatre modules de la séance. Borné plutôt que libre — un
  -- cinquième module n'existe pas dans le format, et une valeur de 47 serait
  -- une faute de frappe qu'on découvrirait sur un tableau de bord.
  module_index  integer not null check (module_index between 0 and 3),

  opened_at     timestamptz not null default now(),

  -- Nul tant que le point de contrôle accepte des réponses. C'est cette colonne
  -- qui ferme le vote, et non une minuterie côté client : un navigateur dont
  -- l'horloge est fausse, ou qu'on rouvre après coup, ne doit pas pouvoir
  -- répondre à un module terminé.
  closed_at     timestamptz,

  -- Le résumé rédigé par le serveur après la fermeture.
  --
  -- **C'est une aide, pas une note.** Il ne change aucun score, n'entre dans
  -- aucun calcul de confiance et ne s'affiche à aucun élève. Le jour où
  -- quelqu'un voudra s'en servir pour évaluer un professeur, cette ligne est là
  -- pour rappeler que ce n'était pas l'objet.
  summary       text,

  created_at    timestamptz not null default now(),

  -- Un seul point de contrôle par module et par séance. C'est ce qui rend
  -- l'ouverture rejouable : un professeur qui clique deux fois, ou dont le
  -- navigateur a planté, retrouve le même point de contrôle au lieu d'en ouvrir
  -- un second qui scinderait les réponses en deux.
  unique (session_id, module_index)
);

create index if not exists session_checkpoints_session_idx
  on session_checkpoints (session_id, module_index);

-- Celui qui est ouvert, s'il y en a un : c'est la requête que chaque élève fait
-- en boucle pendant la séance.
create index if not exists session_checkpoints_open_idx
  on session_checkpoints (session_id)
  where closed_at is null;

create table if not exists checkpoint_answers (
  checkpoint_id text not null
                  references session_checkpoints (id) on delete cascade,
  enrolment_id  text not null
                  references session_enrolments (id) on delete cascade,

  answer        text not null check (answer in ('YES', 'NO', 'PARTLY')),

  created_at    timestamptz not null default now(),

  -- Une réponse par place et par point de contrôle. La clé primaire plutôt
  -- qu'un index : il n'y a rien à dire d'une réponse en dehors de ce couple, et
  -- une colonne `id` inviterait à en stocker deux.
  primary key (checkpoint_id, enrolment_id)
);

create index if not exists checkpoint_answers_checkpoint_idx
  on checkpoint_answers (checkpoint_id, answer);

alter table session_checkpoints enable row level security;
alter table checkpoint_answers  enable row level security;

/*
 * --- Qui voit quoi, et pourquoi c'est asymétrique ------------------------
 *
 * **Les réponses sont anonymes pour la classe et nominatives pour le seul
 * professeur.** Ce n'est pas une préférence d'affichage, c'est la condition
 * pour que la réponse soit vraie : un élève qui sait que sa réponse s'affiche
 * devant quatorze camarades répond « oui ».
 *
 * D'où trois lecteurs et trois portées différentes :
 *
 *   * l'élève lit **sa** réponse — pour savoir qu'elle est partie ;
 *   * le parent lit celles de **ses** places — c'est le suivi qu'il paie ;
 *   * le professeur de la séance lit **tout** — c'est sa classe, et sans cela le
 *     point de contrôle ne sert à rien.
 *
 * Aucun élève ne lit la réponse d'un autre, et aucun ne lit l'agrégat : le
 * décompte « 9 oui, 4 pas assez » est calculé par le serveur pour le professeur.
 */
create policy "point de controle : visible avec sa seance" on session_checkpoints
  for select using (
    exists (
      select 1
        from live_sessions s
        join live_courses lc on lc.id = s.live_course_id
       where s.id = session_checkpoints.session_id
         and (
           lc.teacher_id = my_teacher_id()
           or exists (
             select 1 from session_enrolments e
              where e.session_id = s.id
                and e.parent_id = my_parent_id()
                and e.status = 'CONFIRMED'
           )
         )
    )
  );

-- Le professeur ouvre et ferme ; il ne les crée pas en base directement — c'est
-- le serveur qui pose la ligne — mais la politique de mise à jour lui permet
-- d'annoter sans passer par la clé de service.
create policy "point de controle : son professeur le gere" on session_checkpoints
  for update using (
    exists (
      select 1
        from live_sessions s
        join live_courses lc on lc.id = s.live_course_id
       where s.id = session_checkpoints.session_id
         and lc.teacher_id = my_teacher_id()
    )
  );

create policy "reponse : la sienne, la sienne d'enfant, sa classe"
  on checkpoint_answers
  for select using (
    exists (
      select 1 from session_enrolments e
       where e.id = checkpoint_answers.enrolment_id
         and e.parent_id = my_parent_id()
    )
    or exists (
      select 1
        from session_checkpoints c
        join live_sessions s on s.id = c.session_id
        join live_courses lc on lc.id = s.live_course_id
       where c.id = checkpoint_answers.checkpoint_id
         and lc.teacher_id = my_teacher_id()
    )
  );

/*
 * L'écriture d'une réponse.
 *
 * Permise au titulaire de la place, et à trois conditions qui tiennent toutes
 * dans la clause : la place est **la sienne**, elle est **payée**, et le point
 * de contrôle est **encore ouvert**. La dernière est celle qui compte : sans
 * elle, on répondrait à un module terminé depuis une heure, et le résumé déjà
 * envoyé au professeur deviendrait faux.
 */
create policy "reponse : sa place, payee, et le vote ouvert"
  on checkpoint_answers
  for insert with check (
    exists (
      select 1 from session_enrolments e
       where e.id = checkpoint_answers.enrolment_id
         and e.parent_id = my_parent_id()
         and e.status = 'CONFIRMED'
    )
    and exists (
      select 1 from session_checkpoints c
       where c.id = checkpoint_answers.checkpoint_id
         and c.closed_at is null
    )
  );

-- **Aucune politique de mise à jour ni de suppression sur les réponses.** Une
-- réponse se donne une fois. Pouvoir la changer après la fermeture reviendrait
-- à réécrire ce que le professeur a déjà lu, et pouvoir la supprimer
-- permettrait de recommencer le vote.

comment on table session_checkpoints is
  'Un point de controle par module (0-3). `summary` est une aide pour le '
  'professeur, jamais une note.';
comment on table checkpoint_answers is
  'Anonyme pour la classe, nominatif pour le seul professeur : un eleve qui '
  'sait que sa reponse s''affiche repond « oui ».';


-- ---------------------------------------------------------------------
-- 0019_curriculum.sql
-- ---------------------------------------------------------------------

-- Le programme scolaire guinéen en base (03/10).
--
-- --- Ce que ces tables apportent -----------------------------------------
--
-- Jusqu'ici, un cours portait une matière et une classe : « Mathématiques,
-- 10ème ». Utile pour filtrer, insuffisant pour décider. Un parent cherche
-- rarement « des maths » — il cherche **le chapitre que son enfant n'a pas
-- compris** : les fonctions affines, le théorème de Thalès, la nutrition des
-- plantes vertes.
--
-- `curriculum_chapters` met le programme à plat : 348 chapitres et
-- 1 228 sous-chapitres pour 14 matières et 7 classes, de la 7ème à la Terminale.
-- Un cours vidéo ou un cours en direct peut alors **se rattacher à un chapitre
-- du programme**, et c'est ce lien qui rend possible :
--
--   * « qui enseigne Thalès en 9ème ? » — la recherche que les familles font
--     réellement ;
--   * « il me manque le chapitre 4 » — un élève qui sait ce qu'il cherche ;
--   * « ce cours couvre 3 des 16 chapitres de 7ème » — un professeur qui voit
--     son programme avancer.
--
-- --- ⚠ Ce que ces données ne sont pas ------------------------------------
--
-- **Pas le programme officiel du ministère.** Les sources consultées ne
-- contiennent aucune publication ministérielle unique couvrant toutes les
-- matières et toutes les classes ; `shared/curriculum/guinea.json` porte un
-- avertissement que les deux clients affichent, et `content_status` le redit
-- ligne par ligne.
--
-- Cette honnêteté n'est pas une formalité : un professeur qui prépare un cours
-- sur un référentiel faux perd sa séance, et une famille qui l'a payée ne
-- revient pas. La colonne `content_status` et la table `curriculum_sources`
-- existent pour qu'on puisse toujours répondre à « d'où vient ce chapitre ? ».

-- --- Le programme ---------------------------------------------------------

create table if not exists curriculum_chapters (
  id            text primary key default gen_random_uuid()::text,

  -- Le référentiel existant, et non des noms libres : `sub_math`, `lvl_10`.
  -- Une matière inventée ici échouerait sur ces clés étrangères, ce qui est
  -- exactement l'intérêt — `shared/onboarding/sync.mjs` vérifie d'ailleurs la
  -- même chose avant le semis, pour que l'erreur se voie plus tôt.
  subject_id    text not null references subjects (id) on delete cascade,
  level_id      text not null references levels (id) on delete cascade,

  -- Rang du chapitre dans la progression de l'année. C'est l'ordre dans lequel
  -- un professeur l'enseigne, donc celui dans lequel un élève le cherche.
  position      integer not null check (position > 0),

  title         text not null check (length(title) between 2 and 200),
  summary       text,

  /*
   * Les sous-chapitres, en tableau plutôt qu'en table fille.
   *
   * 1 228 lignes pour une donnée qu'on lit **toujours** avec son chapitre et
   * jamais seule : aucune requête n'a de raison de chercher un sous-chapitre
   * sans savoir de quel chapitre il relève. Une table fille aurait ajouté une
   * jointure à chaque lecture du programme pour rien.
   *
   * Si un jour un sous-chapitre doit porter sa propre durée ou son propre
   * support, il devient une entité et mérite sa table. Pas avant.
   */
  subchapters   text[] not null default '{}',

  -- Ce que l'élève doit savoir faire. Présent pour 58 chapitres — la chimie du
  -- collège, seule source du corpus à le donner. Nul ailleurs, et c'est une
  -- information en soi.
  outcome       text,

  -- `complet` | `partiel`. Toutes les entrées valent `partiel` aujourd'hui : les
  -- sources le disent elles-mêmes. La colonne existe pour que ça change par
  -- matière, au fur et à mesure des vérifications, sans migration.
  content_status text not null default 'partiel'
                   check (content_status in ('complet', 'partiel')),

  -- Le fichier d'où vient ce chapitre (`chimie.txt`,
  -- `programme_guineen_college_lycee.json`…). Conservé parce que la question
  -- « d'où vient cette ligne ? » se pose dès qu'un professeur la contredit.
  source_ref    text,

  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  -- Un seul chapitre par rang, matière et classe. C'est ce qui rend le semis
  -- rejouable : il tourne à chaque déploiement sans créer de doublons.
  unique (subject_id, level_id, position)
);

create index if not exists curriculum_chapters_lookup_idx
  on curriculum_chapters (subject_id, level_id, position);

/*
 * La recherche plein texte sur les titres et les sous-chapitres.
 *
 * C'est la requête du produit : « qui enseigne Thalès ? ». Un parent tape le
 * chapitre, pas la matière.
 *
 * --- Pourquoi une colonne et un déclencheur, et non un index d'expression ---
 *
 * La forme évidente ne compile pas : un index GIN pose directement sur
 * `to_tsvector('french', title || ' ' || array_to_string(subchapters, ' '))`
 * échoue sur « functions in index expression must be marked IMMUTABLE ».
 *
 * (L'exemple est écrit en prose et non en SQL à dessein : `check-schema-file.mjs`
 * compte les instructions en cherchant leurs mots-clés dans le texte brut, et un
 * exemple commenté gonflait ce compte d'une unité — sa garde d'auto-aveuglement
 * signalait alors un nettoyage défectueux qui n'avait pas eu lieu.)
 *
 * `to_tsvector(regconfig, text)` est bien immuable — c'est pour cela qu'on passe
 * `'french'` explicitement plutôt que de laisser la configuration par défaut,
 * qui dépend d'un réglage de session. Le coupable est `array_to_string`, qui est
 * **STABLE** : sa signature générique passe par la fonction de sortie du type
 * d'élément, et pour certains types celle-ci dépend de réglages comme
 * `DateStyle`. Pour du `text[]` le résultat serait constant, mais Postgres juge
 * sur la signature, pas sur le cas d'usage.
 *
 * On pourrait emballer l'expression dans une fonction déclarée IMMUTABLE. Ce
 * serait mentir au planificateur, et un index construit sur un mensonge rend des
 * résultats faux sans jamais lever d'erreur — le pire des deux mondes.
 *
 * D'où la colonne maintenue par un déclencheur : c'est le motif documenté de
 * Postgres pour ce cas, et il reste juste quel que soit l'écrivain.
 *
 * `french` et non `simple` : la configuration française ramène « fonctions » et
 * « fonction » au même radical, ce qu'un parent qui tape de mémoire attend.
 */
alter table curriculum_chapters
  add column if not exists search tsvector;

create or replace function curriculum_chapters_search() returns trigger
  language plpgsql
  set search_path = public, pg_catalog
as $$
begin
  new.search := to_tsvector(
    'french',
    coalesce(new.title, '')
      || ' '
      || coalesce(array_to_string(new.subchapters, ' '), '')
      || ' '
      || coalesce(new.summary, '')
  );
  return new;
end;
$$;

drop trigger if exists curriculum_chapters_search_tg on curriculum_chapters;
create trigger curriculum_chapters_search_tg
  before insert or update of title, subchapters, summary
  on curriculum_chapters
  for each row execute function curriculum_chapters_search();

create index if not exists curriculum_chapters_search_idx
  on curriculum_chapters using gin (search);

-- --- Les manuels ----------------------------------------------------------

create table if not exists curriculum_textbooks (
  id            text primary key default gen_random_uuid()::text,

  -- Nul quand le libellé de la source ne correspond à aucune matière du
  -- référentiel (« Sciences physiques et biologie » en couvre deux). On garde
  -- alors `subject_label`, parce qu'un manuel sans matière reste utile à lire.
  subject_id    text references subjects (id) on delete set null,
  subject_label text not null,

  title         text not null,

  -- « 7e à 10e année », tel qu'écrit par la source. Texte et non `level_ids` :
  -- les sources donnent des plages approximatives (« Surtout 9e année »), et les
  -- convertir en identifiants inventerait une précision qu'elles n'ont pas.
  levels_label  text,

  -- « Manuel de référence couramment utilisé », « Manuel complémentaire ».
  -- Conservé parce que c'est cette nuance qui évite d'acheter le mauvais livre.
  status_note   text,

  created_at    timestamptz not null default now(),

  unique (subject_label, title)
);

-- --- La provenance --------------------------------------------------------

create table if not exists curriculum_sources (
  id          text primary key,
  kind        text not null default 'web',
  title       text not null,
  url         text,
  -- À quoi cette source a servi : « français collège », « histoire collège ».
  used_for    text,
  created_at  timestamptz not null default now()
);

-- --- Rattacher un cours à un chapitre du programme -----------------------
--
-- C'est le lien qui fait servir tout ce qui précède. Nul par défaut : un cours
-- n'a pas à se rattacher au programme — du soutien en méthodologie, un cours de
-- préparation au BEPC tous chapitres confondus. Rendre la colonne obligatoire
-- aurait forcé un rattachement faux.

alter table video_courses
  add column if not exists curriculum_chapter_id text
    references curriculum_chapters (id) on delete set null;

alter table live_courses
  add column if not exists curriculum_chapter_id text
    references curriculum_chapters (id) on delete set null;

create index if not exists video_courses_chapter_idx
  on video_courses (curriculum_chapter_id)
  where curriculum_chapter_id is not null;

create index if not exists live_courses_chapter_idx
  on live_courses (curriculum_chapter_id)
  where curriculum_chapter_id is not null;

-- --- Qui voit quoi --------------------------------------------------------

alter table curriculum_chapters  enable row level security;
alter table curriculum_textbooks enable row level security;
alter table curriculum_sources   enable row level security;

/*
 * Le programme est **public**, comme `subjects` et `levels` (0002).
 *
 * C'est un référentiel, pas une donnée de quelqu'un : un parent doit pouvoir
 * chercher « Thalès 9ème » avant d'ouvrir un compte, exactement comme il
 * consulte la grille des cours en direct. Le fermer obligerait à s'inscrire pour
 * savoir s'il y a une raison de s'inscrire.
 *
 * **Aucune politique d'écriture.** Le programme est posé par le semis, sous la
 * clé de service. Laisser un client l'écrire permettrait d'inventer un chapitre
 * officiel — et un faux chapitre dans un référentiel public est une erreur que
 * personne ne saurait attribuer.
 */
create policy "programme : lisible par tous" on curriculum_chapters
  for select using (true);
create policy "manuels : lisibles par tous" on curriculum_textbooks
  for select using (true);
create policy "sources du programme : lisibles par tous" on curriculum_sources
  for select using (true);

comment on table curriculum_chapters is
  'Programme guineen compile (PAS une publication officielle) : voir '
  'content_status et curriculum_sources. Genere depuis '
  'shared/curriculum/guinea.json.';
comment on column curriculum_chapters.subchapters is
  'Tableau et non table fille : toujours lu avec son chapitre, jamais seul.';
comment on table curriculum_textbooks is
  'Manuels de reference. `status_note` distingue reference et complement : la '
  'confusion fait acheter le mauvais livre.';


-- ---------------------------------------------------------------------
-- 0020_points.sql
-- ---------------------------------------------------------------------

-- Le grand livre de points et les concours (03/10) — phase D1 et D4.
--
-- --- Ce n'est pas le retour des crédits -----------------------------------
--
-- `credit_ledger` a été supprimé le 02/10 parce qu'il faisait payer l'usage de
-- l'IA à l'unité : on achetait des crédits, on les consommait, et une famille
-- sans crédit se retrouvait devant un mur au moment d'une question d'exercice.
--
-- Les points sont l'inverse : **une monnaie de fidélité qui se gagne et ne
-- s'achète jamais.** Aucune colonne de prix, aucun moyen de paiement, aucun lien
-- vers `course_purchases`. Si quelqu'un ajoute un jour « acheter des points »,
-- c'est l'ancien système qui revient sous un nouveau nom, et ce commentaire est
-- là pour qu'on s'en aperçoive.
--
-- --- Pourquoi un journal et non une colonne « solde » ---------------------
--
-- Un solde stocké se désynchronise au premier incident : une écriture perdue,
-- deux processus concurrents, et plus personne ne sait d'où vient le chiffre.
-- Ici le solde **est** la somme du journal, et chaque ligne dit pourquoi elle
-- existe. On peut toujours répondre « pourquoi ai-je 340 points ? », qui est la
-- seule question que l'élève posera.
--
-- Le journal est en ajout seul, et un déclencheur le fait respecter — pas
-- seulement une politique, parce que la clé de service contourne les politiques
-- mais pas les déclencheurs. Une erreur se corrige par une écriture inverse,
-- comme dans n'importe quelle comptabilité.

create table if not exists point_ledger (
  id          text primary key default gen_random_uuid()::text,
  owner_id    uuid not null references auth.users (id) on delete cascade,

  -- Positif pour un gain, négatif pour une dépense. Jamais nul : une ligne à
  -- zéro n'apprend rien et fait douter de celles qui l'entourent.
  delta       integer not null check (delta <> 0),

  -- Pourquoi ce point a été gagné, en clair, destiné à l'élève.
  --
  -- « Un solde qui monte sans raison lisible ne motive pas » : c'est la phrase
  -- du plan, et c'est pour cela que la colonne est obligatoire et bornée. Une
  -- raison vide rendrait l'historique illisible, et une raison de trois mille
  -- caractères casserait l'affichage.
  reason      text not null check (char_length(btrim(reason)) between 3 and 120),

  -- De quoi relier la ligne à ce qui l'a provoquée : une participation à un
  -- concours, une séance, un code. Libre à dessein — les sources de gains
  -- s'ajouteront, et une clé étrangère par source demanderait une migration
  -- chaque fois.
  reference   text,

  created_at  timestamptz not null default now()
);

-- L'historique d'une personne, du plus récent au plus ancien : c'est la seule
-- lecture que fait l'écran.
create index if not exists point_ledger_owner_idx
  on point_ledger (owner_id, created_at desc);

/*
 * En ajout seul, et pour de vrai.
 *
 * Une politique suffirait pour un client, mais le serveur travaille avec la clé
 * de service, qui les contourne toutes. Un déclencheur, lui, s'applique à tout
 * le monde : c'est la seule forme qui tienne contre un `update` lancé depuis
 * l'éditeur SQL un soir de correction de bug.
 */
create or replace function point_ledger_append_only() returns trigger as $$
begin
  raise exception
    'point_ledger est en ajout seul : corriger par une ecriture inverse '
    '(delta negatif) au lieu de modifier ou supprimer la ligne %.',
    old.id;
end;
$$ language plpgsql;

drop trigger if exists point_ledger_no_rewrite on point_ledger;
create trigger point_ledger_no_rewrite
  before update or delete on point_ledger
  for each row execute function point_ledger_append_only();

-- Le solde, calculé et jamais stocké.
--
-- `security_invoker` : la vue applique les politiques de celui qui l'interroge,
-- donc chacun n'y lit que son propre solde. Sans cette option, la vue
-- s'exécuterait avec les droits de son propriétaire et exposerait le solde de
-- tout le monde.
create or replace view point_balances with (security_invoker = true) as
  select owner_id, coalesce(sum(delta), 0)::integer as balance,
         count(*)::integer as entries, max(created_at) as last_entry_at
    from point_ledger
   group by owner_id;

alter table point_ledger enable row level security;

create policy "points : chacun lit le sien" on point_ledger
  for select using (owner_id = auth.uid());

-- **Aucune politique d'écriture.** Les points se gagnent par une décision du
-- serveur — un concours arbitré, un professeur qui juge une participation
-- pertinente, un code à usage unique. Un client qui pourrait écrire ici
-- s'accorderait lui-même la monnaie de fidélité, et la boutique n'aurait plus
-- aucun sens.

-- --- Les concours (D4) ----------------------------------------------------
--
-- Un concours est une fenêtre de temps posée sur un test. Le classement, lui,
-- n'est pas une table : c'est un calcul. Stocker un rang obligerait à le
-- recalculer à chaque participation et laisserait, le jour d'un incident, des
-- rangs qui ne correspondent plus aux scores — des chiffres saisis plutôt que
-- des chiffres calculés.

create table if not exists contests (
  id            text primary key default gen_random_uuid()::text,
  test_id       text not null references tests (id),
  title         text not null check (char_length(btrim(title)) >= 3),

  opens_at      timestamptz not null,
  closes_at     timestamptz not null,

  -- Ce que gagne le premier. Les suivants reçoivent une part décroissante,
  -- calculée côté serveur : la table ne fixe que l'enjeu annoncé.
  points_prize  integer not null default 0 check (points_prize >= 0),

  created_at    timestamptz not null default now(),

  -- Une fenêtre fermée avant d'être ouverte n'accepterait jamais personne, et
  -- l'erreur ne se verrait qu'au silence des participations.
  constraint contests_fenetre check (closes_at > opens_at)
);

create index if not exists contests_window_idx on contests (opens_at, closes_at);

/*
 * Une participation.
 *
 * Le plan prévoyait de réutiliser `test_sessions`. Ce n'est pas possible :
 * `test_sessions.teacher_id` référence `teachers`, c'est le test de compétence
 * d'un enseignant. Un concours d'élèves a besoin de sa propre table, rattachée
 * au compte — un élève majeur comme le parent d'un collégien participent tous
 * deux depuis un compte.
 */
create table if not exists contest_entries (
  id             text primary key default gen_random_uuid()::text,
  contest_id     text not null references contests (id) on delete cascade,
  user_id        uuid not null references auth.users (id) on delete cascade,

  -- Posés par le serveur à la correction : il détient les bonnes réponses.
  score          integer check (score between 0 and 100),
  correct_count  integer check (correct_count >= 0),

  started_at     timestamptz not null default now(),
  submitted_at   timestamptz,

  -- Une participation par concours. Sans cette contrainte, on recommencerait
  -- jusqu'à obtenir un bon score, et le classement ne voudrait plus rien dire.
  unique (contest_id, user_id)
);

create index if not exists contest_entries_rank_idx
  on contest_entries (contest_id, score desc, submitted_at asc)
  where submitted_at is not null;

alter table contests enable row level security;
alter table contest_entries enable row level security;

-- Un concours s'annonce : tout le monde doit pouvoir le voir avant d'y entrer.
create policy "concours : visibles de tous" on contests
  for select using (true);

create policy "participation : la sienne" on contest_entries
  for select using (user_id = auth.uid());

-- S'inscrire soi-même, et seulement pendant la fenêtre.
--
-- Le score n'est pas écrit ici : la colonne existe, mais aucune politique de
-- mise à jour ne la rend accessible au client. C'est le serveur qui corrige,
-- parce qu'il est le seul à voir `test_questions.correct_key`.
create policy "participation : s’inscrire pendant la fenetre" on contest_entries
  for insert with check (
    user_id = auth.uid()
    and exists (
      select 1 from contests c
       where c.id = contest_entries.contest_id
         and now() between c.opens_at and c.closes_at
    )
  );

-- **Aucune politique de mise à jour.** Un client qui pourrait écrire son propre
-- `score` se classerait premier.

comment on table point_ledger is
  'Monnaie de fidelite, en ajout seul. Elle se gagne et ne s''achete jamais : '
  'ce n''est pas le retour de credit_ledger, supprime le 02/10.';
comment on view point_balances is
  'Le solde est la somme du journal, jamais une colonne : un solde stocke se '
  'desynchronise et plus personne ne sait d''ou vient le chiffre.';
comment on table contest_entries is
  'Une participation par concours et par compte. Le score est pose par le '
  'serveur, seul a voir les bonnes reponses.';


-- ---------------------------------------------------------------------
-- 0021_shop.sql
-- ---------------------------------------------------------------------

-- La boutique et les lots (04/10) — phase D2.
--
-- --- Pourquoi une boutique, et pourquoi maintenant ------------------------
--
-- `point_ledger` existe depuis le 03/10 et les points s'accumulaient vers rien.
-- Une monnaie de fidelite qui n'achete rien est un nombre qui monte, et un
-- enfant s'en rend compte vite. C'est la contrepartie qui donne sa valeur a la
-- monnaie, pas l'inverse.
--
-- --- Le prix est en points, la valeur est en francs ----------------------
--
-- Les deux colonnes coexistent a dessein. « 30 000 points » ne veut rien dire
-- seul ; « 30 000 points — environ 5 000 000 GNF » rend le bareme lisible et
-- permet a une famille de juger si l'effort en vaut la peine. Le plan le
-- demandait explicitement.
--
-- `value_gnf` n'est PAS un prix de vente : rien ne s'achete ici avec de
-- l'argent. C'est un ordre de grandeur affiche, et le jour ou quelqu'un voudra
-- en faire un tarif, cette ligne dira que ce n'etait pas l'objet.

create table if not exists shop_items (
  id            text primary key,
  name          text not null check (char_length(btrim(name)) >= 2),
  summary       text,

  -- Le nom de base de l'illustration, sans extension ni densite :
  -- « lot-iphone-15 ». Le client ajoute « @2x » et « .webp » selon son ecran,
  -- comme pour les illustrations des parcours.
  image         text not null,

  points_price  integer not null check (points_price > 0),

  -- L'equivalent annonce, en francs guineens. Zero permis : un lot offert par
  -- un partenaire n'a pas toujours de valeur a afficher.
  value_gnf     bigint not null default 0 check (value_gnf >= 0),

  -- Combien il en reste. A zero, le lot reste visible mais ne s'echange plus :
  -- le retirer de l'affichage ferait croire qu'il n'a jamais existe, et c'est
  -- lui qui donne envie de continuer.
  stock         integer not null default 0 check (stock >= 0),

  active        boolean not null default true,
  position      integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists shop_items_ordre_idx
  on shop_items (position, points_price)
  where active;

/*
 * Une demande d'echange.
 *
 * `PENDING` tant qu'un humain n'a pas remis l'objet. Un telephone ne se livre
 * pas par une requete HTTP : quelqu'un le sort d'un carton et le donne en main
 * propre. La table enregistre donc une **demande**, pas une livraison, et c'est
 * la validation manuelle qui la clot.
 */
create table if not exists redemptions (
  id            text primary key default gen_random_uuid()::text,
  user_id       uuid not null references auth.users (id) on delete cascade,
  item_id       text not null references shop_items (id),

  -- Le prix au moment de l'echange, fige. Le bareme peut changer ensuite ;
  -- ce qui a ete preleve ne doit pas se mettre a jour tout seul.
  points_spent  integer not null check (points_spent > 0),

  status        text not null default 'PENDING'
                check (status in ('PENDING', 'DELIVERED', 'REFUSED')),

  requested_at  timestamptz not null default now(),
  decided_at    timestamptz,

  -- Pourquoi, quand c'est refuse. Un refus sans motif se vit comme un vol de
  -- points.
  note          text
);

create index if not exists redemptions_user_idx
  on redemptions (user_id, requested_at desc);
create index if not exists redemptions_pending_idx
  on redemptions (requested_at)
  where status = 'PENDING';

/*
 * Echanger, de maniere atomique.
 *
 * --- Pourquoi une fonction et non trois requetes ------------------------
 *
 * L'echange fait trois choses qui doivent tenir ensemble : verifier le solde,
 * debiter le journal, decrementer le stock. Faites separement depuis le
 * serveur, deux demandes simultanees passent toutes deux la verification de
 * solde et debitent deux fois — ou pire, prennent le dernier exemplaire deux
 * fois. Les telephones reessaient quand le reseau coupe, donc ce n'est pas un
 * cas theorique.
 *
 * Meme raison que `claim_session_seat` (0015) : la condition et l'ecriture dans
 * la meme instruction, et c'est Postgres qui arbitre.
 *
 * --- Ce qu'elle rend -----------------------------------------------------
 *
 * L'identifiant de la demande, ou `null` avec un motif. Pas d'exception : un
 * solde insuffisant est une reponse normale, pas une panne, et l'ecran doit
 * pouvoir dire « il vous manque 1 200 points » plutot qu'une erreur.
 */
create or replace function redeem_shop_item(item text)
  returns table (redemption_id text, reason text)
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  moi           uuid := auth.uid();
  prix          integer;
  solde         integer;
  restant       integer;
  nouvelle      text;
begin
  if moi is null then
    return query select null::text, 'NOT_SIGNED_IN';
    return;
  end if;

  -- Verrou sur la ligne du lot : deux demandes simultanees sur le dernier
  -- exemplaire se mettent en file au lieu de passer toutes les deux.
  select s.points_price, s.stock into prix, restant
    from shop_items s
   where s.id = item and s.active
     for update;

  if prix is null then
    return query select null::text, 'UNKNOWN_ITEM';
    return;
  end if;

  if restant <= 0 then
    return query select null::text, 'OUT_OF_STOCK';
    return;
  end if;

  -- Le solde est la somme du journal, jamais une colonne : il ne peut pas etre
  -- perime au moment ou on le lit.
  select coalesce(sum(delta), 0)::integer into solde
    from point_ledger where owner_id = moi;

  if solde < prix then
    return query select null::text, 'NOT_ENOUGH_POINTS';
    return;
  end if;

  update shop_items set stock = stock - 1, updated_at = now()
   where id = item;

  insert into redemptions (user_id, item_id, points_spent)
       values (moi, item, prix)
    returning id into nouvelle;

  -- Le debit porte le nom du lot : « un solde qui baisse sans raison lisible »
  -- est encore pire qu'un solde qui monte sans raison.
  insert into point_ledger (owner_id, delta, reason, reference)
       select moi, -prix, 'Echange — ' || s.name, 'redemption:' || nouvelle
         from shop_items s where s.id = item;

  return query select nouvelle, null::text;
end;
$$;

comment on function redeem_shop_item(text) is
  'Echange atomique : solde, stock et journal dans une seule instruction. '
  'Rend (null, motif) quand c''est refuse — un solde insuffisant est une '
  'reponse, pas une panne.';

alter table shop_items enable row level security;
alter table redemptions enable row level security;

-- Le catalogue s'annonce : on doit voir ce que les points permettent avant
-- d'en avoir.
create policy "boutique : visible de tous" on shop_items
  for select using (true);

create policy "echange : le sien" on redemptions
  for select using (user_id = auth.uid());

-- **Aucune politique d'ecriture sur les deux tables.** Un echange passe par
-- `redeem_shop_item`, qui est `security definer` : c'est le seul chemin, et il
-- est atomique. Une politique d'insertion sur `redemptions` permettrait de
-- demander un lot sans jamais debiter les points.

comment on table shop_items is
  'Les lots. `value_gnf` est un ordre de grandeur affiche, jamais un prix de '
  'vente : rien ne s''achete ici avec de l''argent.';
comment on table redemptions is
  'Une DEMANDE d''echange. Un telephone se remet en main propre ; la validation '
  'est humaine.';


-- ---------------------------------------------------------------------
-- 0022_shop_favorites.sql
-- ---------------------------------------------------------------------

-- Les lots mis de cote (04/10) — complement a D2.
--
-- --- Pourquoi une table, et pas un reglage local -------------------------
--
-- Un favori pourrait vivre dans SQLite, sur le telephone. Mais l'APK circule par
-- Bluetooth et se reinstalle souvent : la liste disparaitrait a la premiere
-- reinstallation, sans que personne comprenne pourquoi. Et l'ecran de la
-- boutique a de toute facon besoin du serveur — le solde en vient — donc un
-- favori local s'afficherait sur une page qui ne se charge pas hors ligne.
--
-- --- Ce que cette table a de different des points -----------------------
--
-- `point_ledger` n'a aucune politique d'ecriture : les points se gagnent par
-- une decision du serveur. Ici, au contraire, **le client ecrit lui-meme**. Un
-- favori n'a aucune valeur, ne donne droit a rien, et n'appartient qu'a la
-- personne : le lui faire demander au serveur serait une ceremonie inutile.
--
-- La difference est deliberee, et c'est la question a se poser pour toute table
-- suivante : ceci donne-t-il droit a quelque chose ? Si oui, le serveur decide.

create table if not exists shop_favorites (
  user_id     uuid not null references auth.users (id) on delete cascade,
  item_id     text not null references shop_items (id) on delete cascade,
  created_at  timestamptz not null default now(),

  -- La cle est la paire : mettre deux fois le meme lot de cote n'a pas de sens,
  -- et une contrainte evite d'avoir a verifier avant d'ecrire.
  primary key (user_id, item_id)
);

-- Les favoris d'une personne, du plus recent au plus ancien : c'est la seule
-- lecture que fait l'ecran d'accueil.
create index if not exists shop_favorites_user_idx
  on shop_favorites (user_id, created_at desc);

alter table shop_favorites enable row level security;

create policy "favoris : les siens" on shop_favorites
  for select using (user_id = auth.uid());

create policy "favoris : mettre de cote le sien" on shop_favorites
  for insert with check (user_id = auth.uid());

-- Et pouvoir le retirer. Sans cette politique, un favori serait definitif :
-- l'ecran proposerait un coeur qui ne s'eteint jamais.
create policy "favoris : retirer le sien" on shop_favorites
  for delete using (user_id = auth.uid());

-- **Aucune politique de mise a jour** : il n'y a rien a modifier dans une paire
-- (compte, lot). On ajoute ou on retire.

comment on table shop_favorites is
  'Lots mis de cote. Le client ecrit lui-meme, contrairement a point_ledger : '
  'un favori ne donne droit a rien.';


-- ---------------------------------------------------------------------
-- 0023_earning.sql
-- ---------------------------------------------------------------------

-- Gagner des points en apprenant (04/10) — la source qui manquait.
--
-- --- Le defaut que ceci corrige ------------------------------------------
--
-- Depuis le 03/10, la seule facon de gagner un point etait de remporter un
-- concours hebdomadaire. Un eleve qui n'en fait pas n'en aurait jamais tenu un
-- seul, et la boutique lui montrait des lots sans aucun chemin pour les
-- atteindre. Une monnaie sans source est un decor.
--
-- --- Pourquoi des declencheurs et non du code serveur --------------------
--
-- Les evenements qui meritent des points sont ecrits par **deux chemins
-- differents** : la presence vient des webhooks LiveKit, donc du serveur ; la
-- reponse a un point de controle est ecrite par le telephone lui-meme, sous
-- RLS. Mettre la regle dans le Worker ne crediterait que la moitie des cas.
--
-- Un declencheur couvre les deux, et c'est le meme raisonnement que pour
-- `point_ledger_no_rewrite` : ce qui doit valoir pour tout le monde se met dans
-- la base, pas dans un appelant.
--
-- --- Pourquoi on ne peut pas tricher -------------------------------------
--
-- Aucun de ces evenements n'est declare par le client :
--
--   * les minutes de presence sont comptees par le serveur de visioconference ;
--   * la reponse a un point de controle exige une place payee et un vote encore
--     ouvert, verifies par la politique d'insertion de 0018.
--
-- On ne peut donc pas moissonner des points en cliquant. C'est la difference
-- avec les plateformes ou l'XP recompense le fait d'avoir appuye sur
-- « continuer ».

-- Un point tous les cinq minutes de presence : une seance de 90 minutes en
-- rapporte 18. Assez pour voir le compteur bouger, trop peu pour que rester
-- connecte sans rien faire devienne une strategie.
create or replace function points_pour_minutes(minutes integer)
  returns integer
  language sql
  immutable
as $$
  select greatest(0, coalesce(minutes, 0) / 5);
$$;

/*
 * Crediter sans jamais crediter deux fois.
 *
 * Chaque gain porte une `reference` qui decrit l'evenement exact — la ligne de
 * presence, le vote. La fonction regarde si cette reference a deja paye avant
 * d'ecrire : un webhook rejoue par LiveKit, ou une mise a jour de presence qui
 * repasse, ne doit pas doubler les points.
 *
 * `security definer` : `point_ledger` n'a aucune politique d'ecriture, et c'est
 * voulu. Le declencheur ecrit donc avec les droits du proprietaire, ce qui
 * laisse la table fermee aux clients tout en permettant a la base de crediter.
 */
create or replace function crediter_points(
  beneficiaire uuid,
  montant integer,
  motif text,
  cle text
) returns void
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
begin
  if beneficiaire is null or montant is null or montant <= 0 then
    return;
  end if;

  -- `delta <> 0` est une contrainte de la table : un gain nul ferait echouer
  -- l'operation qui l'a provoque — une sortie de salle, un vote — et c'est elle
  -- qui compte le plus.
  if exists (select 1 from point_ledger where reference = cle) then
    return;
  end if;

  insert into point_ledger (owner_id, delta, reason, reference)
       values (beneficiaire, montant, motif, cle);
end;
$$;

-- --- 1. Les cent points de bienvenue ---------------------------------------
--
-- Offerts a la creation du profil, quel que soit le chemin : inscription depuis
-- le telephone, depuis le site, ou creation a la main dans l'editeur SQL. Un
-- declencheur les couvre tous.
--
-- **Ils ne suffisent a rien acheter**, et c'est deliberé : le plus petit lot en
-- coute 250. Sinon creer des comptes deviendrait une facon de recolter des
-- forfaits internet, et le premier a le comprendre ne serait pas un eleve.
-- Leur role est de montrer un compteur qui n'est pas a zero le premier jour.
create or replace function accorder_points_bienvenue() returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
begin
  perform crediter_points(
    new.id, 100, 'Bienvenue sur Eduquali', 'welcome:' || new.id
  );
  return new;
end;
$$;

drop trigger if exists profiles_bienvenue on profiles;
create trigger profiles_bienvenue
  after insert on profiles
  for each row execute function accorder_points_bienvenue();

-- --- 2. La presence en seance ----------------------------------------------
--
-- Au moment ou la presence se ferme, et pas a l'entree : sinon rejoindre puis
-- partir aussitot paierait autant qu'assister.
create or replace function accorder_points_presence() returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  gagnes integer := points_pour_minutes(new.minutes);
begin
  perform crediter_points(
    new.user_id,
    gagnes,
    'Séance suivie — ' || coalesce(new.minutes, 0) || ' minutes',
    'attendance:' || new.id
  );
  return new;
end;
$$;

drop trigger if exists attendance_points on session_attendance;
create trigger attendance_points
  after update on session_attendance
  for each row
  -- Uniquement au passage de « en cours » a « terminee ». Sans cette garde, une
  -- correction ulterieure des minutes rejouerait le credit.
  when (old.left_at is null and new.left_at is not null)
  execute function accorder_points_presence();

-- --- 3. Repondre a un point de controle ------------------------------------
--
-- Deux points par vote, quatre votes par seance : huit points, soit a peu pres
-- la moitie de ce que rapporte la presence. Repondre compte, mais rester et
-- suivre compte davantage.
--
-- Le gain ne depend pas de la reponse donnee. Payer « oui » plus que « non »
-- apprendrait a dire qu'on a compris, et le professeur lirait un tableau faux —
-- ce que le resume de 0018 est justement cense eviter.
create or replace function accorder_points_checkpoint() returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  beneficiaire uuid;
begin
  -- La place payee porte le parent ; le parent porte le compte.
  select p.user_id into beneficiaire
    from session_enrolments e
    join parents p on p.id = e.parent_id
   where e.id = new.enrolment_id;

  perform crediter_points(
    beneficiaire,
    2,
    'Participation en séance',
    'checkpoint:' || new.checkpoint_id || ':' || new.enrolment_id
  );
  return new;
end;
$$;

drop trigger if exists checkpoint_points on checkpoint_answers;
create trigger checkpoint_points
  after insert on checkpoint_answers
  for each row execute function accorder_points_checkpoint();

comment on function crediter_points(uuid, integer, text, text) is
  'Credite une fois et une seule : la reference decrit l''evenement, et un '
  'webhook rejoue ne doit pas doubler les points.';
comment on function points_pour_minutes(integer) is
  'Un point par tranche de cinq minutes. Une seance de 90 minutes en vaut 18.';


-- ---------------------------------------------------------------------
-- 0024_raffle.sql
-- ---------------------------------------------------------------------

-- Le tirage au sort (04/10) — la sortie pour les lots de valeur.
--
-- --- Le probleme, en une ligne --------------------------------------------
--
-- Un telephone a 8 000 000 GNF ne s'achete pas avec la fidelite d'UN eleve. A
-- 26 points par semaine, l'iPhone 17 demandait 1 850 seances : on promettait
-- quelque chose que personne n'obtiendrait, ce qui demotive plus surement
-- qu'une boutique vide.
--
-- Baisser le prix ne reglait rien. L'arithmetique ne depend pas du bareme, elle
-- depend du fait qu'un eleve ne rapporte pas huit millions.
--
-- --- Ce que le tirage change ---------------------------------------------
--
-- Les points n'achetent plus l'objet, ils achetent une **chance**. La promesse
-- passe de « travaillez 1 850 seances » a « l'un de vous le gagnera », qui est
-- vraie, finançable, et motivante pour tout le monde en meme temps.
--
-- Cent eleves qui misent quelques entrees par mois rendent un Galaxy A5
-- mensuel soutenable, la ou le vendre a un seul ne l'etait jamais.
--
-- --- ⚠ Une question qui n'est pas technique ------------------------------
--
-- Un tirage au sort peut relever d'une reglementation locale. Ici les points se
-- **gagnent** et ne s'achetent pas — ce n'est donc pas une loterie payante,
-- plutot un jeu de fidelite —, mais la frontiere se verifie aupres de quelqu'un
-- qui connait le droit guineen, pas dans un fichier SQL.

-- Acheter l'objet, ou acheter une chance de l'avoir.
alter table shop_items
  add column if not exists kind text not null default 'DIRECT'
    check (kind in ('DIRECT', 'RAFFLE'));

-- La date du tirage, pour les lots qui s'en remettent au sort. Affichee :
-- « tirage le 30 novembre » transforme une attente en rendez-vous.
alter table shop_items add column if not exists draws_at timestamptz;

-- Le prix gele porte deja sur la demande ; son **genre** aussi, pour la meme
-- raison. Un lot qui passerait de DIRECT a RAFFLE ne doit pas reecrire ce que
-- les gens ont deja obtenu.
alter table redemptions
  add column if not exists kind text not null default 'DIRECT'
    check (kind in ('DIRECT', 'RAFFLE'));

-- Les entrees d'un tirage encore ouvert : la requete de l'ecran, et celle du
-- tirage lui-meme.
create index if not exists redemptions_raffle_idx
  on redemptions (item_id, status)
  where kind = 'RAFFLE';

/*
 * Echanger — ou tenter sa chance.
 *
 * La fonction de 0021 est remplacee plutot que doublee : deux fonctions qui
 * debitent des points finiraient par diverger sur la verification du solde, et
 * c'est exactement l'endroit ou une divergence coute de l'argent.
 *
 * Les deux branches partagent donc tout ce qui compte — verrou sur la ligne,
 * solde lu depuis le journal, debit nomme — et ne different que sur deux
 * points :
 *
 *   * **le stock** ne bouge pas pour un tirage. Il compte les objets a gagner,
 *     pas les entrees vendues ; le decrementer a chaque mise epuiserait le lot
 *     avant le tirage ;
 *   * **la repetition** est permise. Miser trois fois triple ses chances, et
 *     c'est tout l'interet. Un achat direct, lui, reste limite par le stock.
 */
create or replace function redeem_shop_item(item text)
  returns table (redemption_id text, reason text)
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  moi      uuid := auth.uid();
  prix     integer;
  restant  integer;
  genre    text;
  nom      text;
  solde    integer;
  nouvelle text;
begin
  if moi is null then
    return query select null::text, 'NOT_SIGNED_IN';
    return;
  end if;

  select s.points_price, s.stock, s.kind, s.name
    into prix, restant, genre, nom
    from shop_items s
   where s.id = item and s.active
     for update;

  if prix is null then
    return query select null::text, 'UNKNOWN_ITEM';
    return;
  end if;

  -- Un tirage sans objet a gagner n'accepte plus de mise : prendre des points
  -- pour une chance de gagner rien serait un vol.
  if restant <= 0 then
    return query select null::text, 'OUT_OF_STOCK';
    return;
  end if;

  -- Et un tirage deja passe non plus.
  if genre = 'RAFFLE' and exists (
    select 1 from shop_items s
     where s.id = item and s.draws_at is not null and s.draws_at < now()
  ) then
    return query select null::text, 'DRAW_CLOSED';
    return;
  end if;

  select coalesce(sum(delta), 0)::integer into solde
    from point_ledger where owner_id = moi;

  if solde < prix then
    return query select null::text, 'NOT_ENOUGH_POINTS';
    return;
  end if;

  if genre = 'DIRECT' then
    update shop_items set stock = stock - 1, updated_at = now()
     where id = item;
  end if;

  insert into redemptions (user_id, item_id, points_spent, kind)
       values (moi, item, prix, genre)
    returning id into nouvelle;

  insert into point_ledger (owner_id, delta, reason, reference)
       values (
         moi,
         -prix,
         case
           when genre = 'RAFFLE' then 'Participation au tirage — ' || nom
           else 'Echange — ' || nom
         end,
         'redemption:' || nouvelle
       );

  return query select nouvelle, null::text;
end;
$$;

/*
 * Tirer au sort.
 *
 * Reserve au serveur : la fonction decide qui gagne, et personne d'autre ne
 * doit pouvoir la declencher.
 *
 * Toutes les entrees sont traitees d'un coup — la gagnante passe `DELIVERED`,
 * les autres `REFUSED` avec un motif lisible. Laisser les perdantes en
 * `PENDING` donnerait des demandes eternellement en attente, et personne ne
 * saurait jamais que le tirage a eu lieu.
 *
 * **Les points ne sont pas rendus.** Une mise perdue reste depensee, c'est la
 * nature d'un tirage, et la phrase du refus le dit en clair plutot que de
 * laisser deviner.
 */
create or replace function draw_raffle(item text)
  returns table (winner uuid, entries integer)
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  gagnante text;
  total    integer;
  nom      text;
begin
  select s.name into nom from shop_items s where s.id = item for update;
  if nom is null then
    return;
  end if;

  select count(*) into total
    from redemptions r
   where r.item_id = item and r.kind = 'RAFFLE' and r.status = 'PENDING';

  if total = 0 then
    return query select null::uuid, 0;
    return;
  end if;

  -- Une entree au hasard parmi celles en attente : miser trois fois donne donc
  -- bien trois fois plus de chances, puisque chaque mise est une ligne.
  select r.id into gagnante
    from redemptions r
   where r.item_id = item and r.kind = 'RAFFLE' and r.status = 'PENDING'
   order by random()
   limit 1;

  update redemptions
     set status = 'DELIVERED',
         decided_at = now(),
         note = 'Tirage gagnant — un responsable vous contacte pour la remise.'
   where id = gagnante;

  update redemptions
     set status = 'REFUSED',
         decided_at = now(),
         note = 'Tirage du ' || to_char(now(), 'DD/MM/YYYY') ||
                ' : ce n''est pas passé cette fois. Les points misés restent ' ||
                'dépensés, comme annoncé.'
   where item_id = item and kind = 'RAFFLE' and status = 'PENDING';

  update shop_items
     set stock = greatest(stock - 1, 0), updated_at = now()
   where id = item;

  return query
    select r.user_id, total from redemptions r where r.id = gagnante;
end;
$$;

comment on function draw_raffle(text) is
  'Tire un gagnant parmi les entrees en attente et tranche toutes les autres. '
  'Les points mises ne sont pas rendus : c''est la nature d''un tirage.';
comment on column shop_items.kind is
  'DIRECT : les points achetent l''objet. RAFFLE : ils achetent une chance, '
  'parce qu''un telephone a 8 000 000 GNF ne s''achete pas avec la fidelite '
  'd''un seul eleve.';


-- ---------------------------------------------------------------------
-- 0025_gifts.sql
-- ---------------------------------------------------------------------

-- Offrir des points a quelqu'un (04/10) — phase D3, plafonnee a 2 par jour.
--
-- --- Le plafond -----------------------------------------------------------
--
-- Le plan prevoyait **10 points par jour**. C'est deux, decide le 04/10, et la
-- raison est arithmetique : une seance suivie en rapporte 18. A dix par jour, un
-- groupe de quatre comptes complices transfere tout son solde vers un seul en
-- quelques jours, et la boutique se vide au profit de qui a le plus d'amis
-- plutot que de qui a le plus suivi.
--
-- A deux, le geste garde son sens — remercier, encourager — sans devenir un
-- moyen de concentrer la monnaie.
--
-- --- Pourquoi une fonction et non deux ecritures depuis le serveur -------
--
-- Un transfert, ce sont **deux lignes qui doivent exister ensemble** : le debit
-- de l'un et le credit de l'autre. Faites separement, une panne entre les deux
-- fait disparaitre des points ou en invente. Ici les deux vivent dans la meme
-- instruction, et c'est Postgres qui garantit le tout ou rien.
--
-- Le plafond se verifie dans la meme instruction, sous le meme verrou : le lire
-- puis ecrire laisserait deux requetes simultanees passer toutes deux.

/** Ce qu'un compte peut offrir par jour. */
create or replace function plafond_don_quotidien() returns integer
  language sql immutable
as $$
  select 2;
$$;

/*
 * Offrir des points.
 *
 * Rend (false, motif) plutot que de lever : un plafond atteint est une reponse
 * normale, et l'ecran doit pouvoir dire « vous avez deja offert vos deux points
 * aujourd'hui » plutot qu'afficher une erreur.
 */
create or replace function offrir_points(
  destinataire uuid,
  montant integer
) returns table (ok boolean, reason text)
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  moi     uuid := auth.uid();
  solde   integer;
  deja    integer;
  qui     text;
  plafond integer := plafond_don_quotidien();
begin
  if moi is null then
    return query select false, 'NOT_SIGNED_IN';
    return;
  end if;

  if montant is null or montant <= 0 then
    return query select false, 'INVALID_AMOUNT';
    return;
  end if;

  -- S'offrir a soi-meme ne serait pas une fraude, juste une ecriture inutile
  -- qui salirait les deux journaux.
  if destinataire = moi then
    return query select false, 'SELF_GIFT';
    return;
  end if;

  select p.first_name into qui from profiles p where p.id = destinataire;
  if qui is null then
    return query select false, 'UNKNOWN_RECIPIENT';
    return;
  end if;

  -- Verrou sur le compte donneur : deux dons simultanes se mettent en file au
  -- lieu de passer tous les deux sous le plafond.
  perform 1 from profiles where id = moi for update;

  select coalesce(-sum(delta), 0)::integer into deja
    from point_ledger
   where owner_id = moi
     and delta < 0
     and reference like 'gift:%'
     -- Jour calendaire, et non « 24 heures glissantes » : « vous pourrez
     -- reoffrir demain » se comprend, « dans 7 h 12 » se subit.
     and created_at >= date_trunc('day', now());

  if deja + montant > plafond then
    return query select false, 'DAILY_LIMIT';
    return;
  end if;

  select coalesce(sum(delta), 0)::integer into solde
    from point_ledger where owner_id = moi;

  if solde < montant then
    return query select false, 'NOT_ENOUGH_POINTS';
    return;
  end if;

  -- Les deux ecritures, liees par la meme reference : on peut toujours
  -- rapprocher un debit de son credit, ce qu'une correction manuelle exigera
  -- le jour ou elle arrivera.
  declare
    lien text := 'gift:' || gen_random_uuid()::text;
    monNom text;
  begin
    select coalesce(p.first_name, 'Quelqu''un') into monNom
      from profiles p where p.id = moi;

    insert into point_ledger (owner_id, delta, reason, reference)
         values (moi, -montant, 'Offert à ' || qui, lien);

    insert into point_ledger (owner_id, delta, reason, reference)
         values (destinataire, montant, 'Offert par ' || monNom, lien);
  end;

  return query select true, null::text;
end;
$$;

comment on function offrir_points(uuid, integer) is
  'Transfert plafonne a 2 points par jour et par compte. Les deux ecritures '
  'dans la meme instruction : une panne entre les deux ferait disparaitre des '
  'points ou en inventerait.';
comment on function plafond_don_quotidien() is
  'Deux. A dix, quatre comptes complices concentraient leur monnaie en '
  'quelques jours.';


-- ---------------------------------------------------------------------
-- 0026_onboarding_answers.sql
-- ---------------------------------------------------------------------

-- Les reponses de l'inscription ont enfin une destination (04/10).
--
-- --- Le defaut -------------------------------------------------------------
--
-- L'audit du 04/10 a compare chaque `fieldId` des quatre parcours
-- (`frontend/mobile/assets/onboarding/*.json`) aux cles reellement lues par
-- `SignupCompletion`, le seul endroit ou une reponse devient un compte :
--
--   professeur      7 reponses sur 15 exploitees
--   etablissement   8 sur 17
--   parent          13 sur 15
--   universitaire   12 sur 14
--
-- Un professeur remplissait sept ecrans — ce qu'il enseigne, a quels niveaux,
-- quels jours, s'il se deplace — et arrivait sur un compte qui n'en savait
-- rien. Sa fiche s'affichait sans aucune matiere, et il devait ressaisir les
-- memes faits dans `/teacher/subjects`, `/teacher/levels`, puis une troisieme
-- fois dans le formulaire d'offre.
--
-- --- Pourquoi des colonnes et non des tables -------------------------------
--
-- Ces reponses decrivent un **etat courant** et non un historique : il n'y a
-- qu'un seul « ce que je cherche » par professeur, et le remplacer est tout ce
-- qu'on fera jamais. Une table par reponse multiplierait les jointures pour
-- une ligne par compte.
--
-- Les deux exceptions restent des tables, parce qu'elles sont des relations et
-- non des attributs : `teacher_subjects` et `teacher_levels` existaient deja
-- et sont desormais remplies par l'inscription.
--
-- --- Au passage : trois colonnes qui manquaient depuis le debut ------------
--
-- `teachers.region` et `teachers.district` existent dans l'application depuis
-- la v9 et `registerTeacher` les met dans sa charge de synchronisation, mais
-- elles n'ont jamais existe ici : la region et le quartier d'un professeur
-- n'arrivaient donc jamais au serveur. Le controle de concordance ne l'a pas
-- vu parce qu'il compare les **noms de tables**, pas les colonnes.
--
-- Meme histoire pour les creneaux a domicile : `tutoring_repository.dart` les
-- enregistre localement et les pousse sous l'entite
-- `teacher_tutoring_availability` — une table que **aucune migration n'a
-- jamais creee**. Chaque envoi echouait donc en `42P01`. On range les creneaux
-- la ou l'application les tient deja, en deux colonnes sur `teachers`.

-- --- Le professeur ---------------------------------------------------------

alter table teachers
  -- Localisation : declarees par l'application depuis la v9, jamais arrivees.
  add column if not exists region          text,
  add column if not exists district        text,

  -- Creneaux pour les cours a domicile — l'etape `home_availability`.
  -- Codes de jours et de moments separes par des virgules, tels que
  -- `tutoring_repository.dart` les ecrit.
  add column if not exists tutoring_days   text not null default '',
  add column if not exists tutoring_slots  text not null default '',

  -- Les creneaux **par jour**, en JSON : {"MON":["MORNING"],"SAT":[...]}.
  --
  -- `tutoring_days` et `tutoring_slots` sont deux ensembles a plat : « mardi,
  -- jeudi » d'un cote, « matin, soir » de l'autre. On ne peut pas en deduire
  -- si le professeur vient le mardi matin ou le mardi soir. C'est precisement
  -- le defaut que l'etape `day_hours` du parcours a ete ecrite pour corriger.
  -- Les colonnes plates restent remplies, derivees de celle-ci, parce que
  -- l'ecran de disponibilite et les offres les lisent deja.
  add column if not exists tutoring_hours  text not null default '{}',

  -- Idem pour un poste en etablissement — l'etape `availability`. Separee a
  -- dessein : le parcours pose bien deux questions, les disponibilites pour
  -- une classe et pour un eleve seul n'etant pas les memes.
  add column if not exists work_hours      text not null default '{}',

  -- Ce qu'il cherche : HOME, FULL_TIME, ou les deux — l'etape
  -- `service_types`. C'est la reponse qui oriente tout le reste : une liste
  -- d'offres d'emploi n'interesse pas qui ne veut que des cours a domicile.
  add column if not exists service_types   text not null default '',

  -- STAY ou MOVE — l'etape `mobility`. Le pendant exact de
  -- `institutions.teacher_location`.
  add column if not exists mobility        text
    check (mobility is null or mobility in ('STAY', 'MOVE'));

-- Chercher les professeurs d'une region qui acceptent de bouger : c'est la
-- requete que le rapprochement etablissement/professeur fera.
create index if not exists teachers_region_mobility_idx
  on teachers (region, mobility);

-- --- L'etablissement ------------------------------------------------------
--
-- Aucune de ces six reponses n'avait de colonne. Consequence : a chaque offre
-- publiee, le formulaire redemandait la matiere, les niveaux et jusqu'a la
-- ville — pourtant obligatoire et deja connue.

alter table institutions
  -- Fonction du responsable : le nom etait garde, la fonction perdue.
  add column if not exists manager_role       text,

  -- Matieres cherchees, separees par des virgules. C'est un besoin permanent,
  -- distinct d'une offre : c'est ce qui prefixe la prochaine.
  add column if not exists needed_subject_ids text not null default '',

  -- FAST | CHOICE | CONTRACT | VERIFIED, separes par des virgules.
  add column if not exists priorities         text not null default '',

  -- IN_TOWN ou CAN_MOVE : accepte-t-il quelqu'un pret a se rapprocher.
  add column if not exists teacher_location   text
    check (teacher_location is null
           or teacher_location in ('IN_TOWN', 'CAN_MOVE')),

  add column if not exists work_days          text not null default '',
  add column if not exists work_start         text,
  add column if not exists work_end           text,

  -- 1_5 | 5_10 | 10_PLUS.
  add column if not exists max_distance       text
    check (max_distance is null
           or max_distance in ('1_5', '5_10', '10_PLUS'));

-- --- La famille : trois colonnes qui manquaient aussi ---------------------
--
-- Meme cause que `teachers.region` : l'application les tient depuis sa v7 et
-- sa v9, et elles n'ont jamais existe ici.
--
-- `children.subject_ids` est la plus couteuse des trois. C'est la reponse a
-- « dans quelles matieres a-t-il besoin d'aide », et c'est desormais elle qui
-- alimente la section « Pour sa classe » de l'accueil et le classement du
-- catalogue : sans elle, l'accueil se reconstruit vide sur un autre appareil.

alter table children
  -- L'enfant porte en general le nom du compte, mais pas toujours — familles
  -- recomposees, enfant confie a un oncle.
  add column if not exists last_name   text,
  -- Separees par des virgules, comme cote application.
  add column if not exists subject_ids text not null default '';

alter table parents
  -- `district` existe depuis 0001 ; la region, non.
  add column if not exists region text;

alter table institutions
  add column if not exists region   text,
  add column if not exists district text;

-- --- La formule choisie a l'inscription -----------------------------------
--
-- Le dernier ecran des quatre parcours propose une formule et rangeait sa
-- reponse sous `subscription` — une cle que **personne ne lisait** : la chaine
-- n'apparaissait nulle part dans le code de l'application. On choisissait PRO
-- et on obtenait un compte FREE, a rechoisir depuis la facturation.
--
-- Pourquoi une colonne distincte de `plan` : rien n'est encaisse a
-- l'inscription. L'ecrire dans `plan` offrirait la formule. On garde donc
-- l'intention, la facturation la presente en premier, et seul le paiement
-- deplace la valeur vers `plan`.
alter table profiles
  add column if not exists pending_plan text
    check (pending_plan is null
           or pending_plan in ('FREE', 'PRO', 'MASTER'));

comment on column teachers.service_types is
  'HOME, FULL_TIME ou les deux. Oriente ce qu''on lui montre : les offres '
  'd''emploi n''interessent pas qui ne veut que des cours a domicile.';
comment on column teachers.tutoring_days is
  'Creneaux a domicile. Pousses depuis le 03/10 vers une table inexistante '
  '(teacher_tutoring_availability) : chaque envoi echouait en 42P01.';
comment on column institutions.needed_subject_ids is
  'Besoin permanent, distinct d''une offre : prefixe la prochaine offre et '
  'sert a classer les professeurs des l''accueil.';
comment on column profiles.pending_plan is
  'Formule choisie a l''inscription et pas encore payee. Dans `plan`, elle '
  'serait offerte : rien n''est encaisse a l''inscription.';


-- ---------------------------------------------------------------------
-- 0027_chat_groups.sql
-- ---------------------------------------------------------------------

-- Les groupes de discussion (04/10).
--
-- --- Ce qui existait, et pourquoi ça ne suffit pas -------------------------
--
-- `conversations` est strictement à deux : un fil appartient à un professeur
-- et, en face, soit une famille soit un établissement. Trois personnes dans la
-- même discussion n'ont jamais été possibles. Or c'est ce que demande un cours
-- en direct suivi par quinze familles : les questions de l'une servent aux
-- autres, et les reposer en quinze fils privés fait quinze fois le travail.
--
-- Le fil à deux reste : il sert au premier contact, à une question qui ne
-- regarde que la famille, à la négociation d'un contrat. On ajoute le groupe à
-- côté, on ne le remplace pas.
--
-- --- L'appartenance est dérivée, jamais stockée ----------------------------
--
-- Décidé le 04/10, et c'est la même règle que pour le répertoire du
-- professeur : **l'accès suit la relation**.
--
-- Un groupe n'existe qu'autour de quelque chose qui existe déjà — un cours en
-- direct, un contrat — et ses membres sont ceux que cette chose lie. Il n'y a
-- donc ni table de membres, ni invitation, ni code à partager, et surtout
-- aucun moyen d'entrer dans un groupe d'adolescents sans y avoir sa place.
--
-- Une table `chat_group_members` serait une copie qui divergerait : la place
-- est annulée, le contrat se termine, et la ligne reste. Pour un produit qui
-- traite des mineurs, c'est la propriété qui décide — une personne perd
-- l'accès au moment où elle perd la relation, sans que personne ait à y
-- penser.
--
-- Le prix est assumé : on ne peut pas créer un groupe « entre amis ». Ce
-- n'était pas demandé, et ce serait une tout autre responsabilité.
--
-- --- Pourquoi les messages, eux, sont conservés ---------------------------
--
-- Le fil de discussion d'une séance en direct (`live_chat_overlay.dart`) est
-- volontairement éphémère : il commente une vidéo, il se lit pendant, et un
-- historique de salle de classe serait une charge à modérer pour rien.
--
-- Un groupe de cours est l'inverse : c'est là que vit la question posée le
-- soir sur l'exercice 3, et une question sans réponse lisible le lendemain ne
-- sert à personne. On conserve donc.
--
-- ⚠ Ce que cela ouvre et qui n'est **pas** traité ici : la modération et la
-- durée de conservation. Il n'existe ni signalement, ni suppression par un
-- tiers, ni purge automatique. Voir documentation/ROADMAP.md.

-- --- Le groupe -------------------------------------------------------------

create table if not exists chat_groups (
  id          text primary key default gen_random_uuid()::text,

  -- COURSE : un cours en direct et ses inscrits.
  -- CONTRACT : un contrat, donc le professeur et son employeur.
  kind        text not null check (kind in ('COURSE', 'CONTRACT')),

  -- La chose dont ce groupe est la discussion. Pas de clé étrangère : elle
  -- viserait deux tables selon `kind`, ce que Postgres ne sait pas exprimer.
  -- L'intégrité est tenue par `est_membre_groupe`, qui ne rend vrai que si la
  -- relation existe encore — un groupe orphelin devient donc inaccessible de
  -- lui-même, ce qui est le comportement voulu.
  source_id   text not null,

  -- Recopié à la création pour que la liste s'affiche sans joindre quatre
  -- tables. Le nom d'un cours ne change pas tous les jours.
  name        text not null,

  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  -- Un seul groupe par relation : deux rendraient la conversation illisible,
  -- chacun en voyant la moitié.
  unique (kind, source_id)
);

-- --- Les messages ----------------------------------------------------------

create table if not exists chat_messages (
  id         text primary key default gen_random_uuid()::text,
  group_id   text not null references chat_groups (id) on delete cascade,

  -- Le compte, et non la fiche : un professeur et un parent écrivent dans le
  -- même groupe, et `profiles.id` est ce qu'ils ont en commun.
  author_id  uuid not null references profiles (id) on delete cascade,

  -- Borné : sans limite, un envoi accidentel colle plusieurs mégaoctets dans
  -- une liste que quinze téléphones vont relire.
  body       text not null check (length(btrim(body)) between 1 and 2000),

  created_at timestamptz not null default now()
);

-- La seule lecture qui existe : les derniers messages d'un groupe.
create index if not exists chat_messages_group_idx
  on chat_messages (group_id, created_at desc);

/*
 * Cette personne a-t-elle sa place dans ce groupe ?
 *
 * `security definer` parce que la réponse demande de lire des tables que le
 * lecteur n'a pas le droit de parcourir — les inscriptions des autres
 * familles, par exemple. La fonction ne rend qu'un booléen : elle n'expose
 * rien de ce qu'elle a lu.
 *
 * Tout passe par ici : les politiques des deux tables, et rien d'autre. Une
 * deuxième définition de « membre » quelque part ailleurs finirait par
 * s'écarter de celle-ci, et c'est la porte d'un groupe d'enfants.
 */
create or replace function est_membre_groupe(groupe text, qui uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from chat_groups g
     where g.id = groupe
       and (
         -- Le cours en direct : son professeur, et les familles qui ont une
         -- place payée sur l'une de ses séances.
         (g.kind = 'COURSE' and (
            exists (
              select 1
                from live_courses c
                join teachers t on t.id = c.teacher_id
               where c.id = g.source_id
                 and t.user_id = qui
            )
            or exists (
              select 1
                from live_sessions s
                join session_enrolments e on e.session_id = s.id
                join parents p on p.id = e.parent_id
               where s.live_course_id = g.source_id
                 and e.status = 'CONFIRMED'
                 and p.user_id = qui
            )
         ))
         -- Le contrat : le professeur, et l'employeur — famille ou
         -- etablissement. Un contrat termine (`ENDED`) ne donne plus acces :
         -- c'est exactement ce que « l'acces suit la relation » veut dire.
         or (g.kind = 'CONTRACT' and exists (
              select 1
                from work_contracts w
                left join teachers t      on t.id = w.teacher_id
                left join parents p       on p.id = w.parent_id
                left join institutions i  on i.id = w.institution_id
               where w.id = g.source_id
                 and w.status in ('PENDING', 'ACTIVE')
                 and (t.user_id = qui or p.user_id = qui or i.owner_id = qui)
         ))
       )
  );
$$;

-- --- Les politiques --------------------------------------------------------

alter table chat_groups   enable row level security;
alter table chat_messages enable row level security;

create policy "groupes : les siens" on chat_groups
  for select using (est_membre_groupe(id, auth.uid()));

-- Aucune politique d'ecriture sur `chat_groups` : un groupe nait d'une
-- relation, donc du serveur, qui l'ouvre sous la cle de service au moment ou
-- la relation nait. Un client qui pourrait en creer un choisirait ses propres
-- membres.

create policy "messages : ceux de ses groupes" on chat_messages
  for select using (est_membre_groupe(group_id, auth.uid()));

create policy "messages : ecrire dans ses groupes" on chat_messages
  for insert with check (
    author_id = auth.uid()
    and est_membre_groupe(group_id, auth.uid())
  );

-- Ni `update` ni `delete` : un message envoye reste.
--
-- Ce n'est pas une position sur la moderation, c'est son absence assumee pour
-- l'instant — il n'existe ni signalement ni suppression par un tiers, et
-- laisser un auteur reecrire son message apres coup rendrait un signalement
-- futur inexploitable. Le jour ou la moderation s'ecrit, elle passera par le
-- serveur, pas par une politique ouverte au client.

comment on table chat_groups is
  'Un groupe par relation (cours en direct, contrat). L''appartenance est '
  'derivee par est_membre_groupe() et jamais stockee : elle expire avec la '
  'relation, ce qui compte pour un produit qui traite des mineurs.';
comment on function est_membre_groupe(text, uuid) is
  'La seule definition de « membre ». Les deux tables s''y referent ; une '
  'seconde definition ailleurs finirait par s''en ecarter.';
comment on table chat_messages is
  'Conserves, contrairement au fil d''une seance en direct qui est ephemere : '
  'c''est ici que vit la question posee le soir sur l''exercice 3.';


-- ---------------------------------------------------------------------
-- 0028_public_teacher_read_fix.sql
-- ---------------------------------------------------------------------

-- La fiche publique d'un professeur etait invisible a tout le monde (06/10).
--
-- --- Le symptome ----------------------------------------------------------
--
-- Le site deploye affichait « aucun professeur » partout. Mesure sur la base
-- en service :
--
--   teachers                    cle de service : 30   cle publique : 0
--   profiles                    cle de service : 30   cle publique : 0
--   public_teacher_identities   cle de service : 30   cle publique : 30
--   profils suspendus : 0
--
-- Trente professeurs, aucun suspendu, et la vue des identites les rend tous
-- les trente. Seule la table `teachers` etait vide pour le navigateur.
--
-- --- La cause -------------------------------------------------------------
--
-- La politique posee en 0009 verifiait le compte en ligne :
--
--   create policy "enseignant : fiche publique" on teachers
--     for select using (
--       exists (select 1 from profiles p
--                where p.id = teachers.user_id and not p.suspended)
--     );
--
-- Une sous-requete dans une politique subit **les politiques de la table
-- qu'elle lit**. `profiles` est ferme a la cle publique — a dessein, il porte
-- les numeros de telephone — donc ce `exists` ne trouvait jamais rien et
-- rendait faux pour chaque ligne. La politique se fermait sur elle-meme.
--
-- Rien ne l'avait signale : `check:supabase` verifie qu'une table existe et
-- qu'une ecriture est refusee, pas qu'une lecture autorisee aboutit. Une
-- politique trop stricte ne leve rien — elle rend zero ligne, ce qui se lit
-- comme une base vide.
--
-- --- La correction --------------------------------------------------------
--
-- Le depot avait deja la bonne forme a cote : `current_role_is` (0002) est une
-- fonction `security definer`, justement pour lire `profiles` sans heriter de
-- ses politiques. La politique de 0009 avait inline la sous-requete au lieu de
-- passer par une fonction. On ajoute donc l'equivalent.

/*
 * Ce compte existe-t-il et n'est-il pas suspendu ?
 *
 * `security definer` : la fonction lit `profiles` avec les droits de son
 * proprietaire, donc sans etre filtree par les politiques de `profiles`. Elle
 * ne rend qu'un booleen — rien de ce qu'elle a lu ne sort.
 *
 * `stable` plutot que `volatile` : Postgres peut alors l'evaluer une fois par
 * ligne au lieu d'une fois par reference, ce qui compte sur une liste de
 * trente fiches.
 */
create or replace function compte_actif(qui uuid) returns boolean
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select exists (
    select 1 from profiles p where p.id = qui and not p.suspended
  );
$$;

comment on function compte_actif(uuid) is
  'Lit profiles sans heriter de ses politiques. Une politique qui fait '
  '« exists (select ... from profiles) » en ligne se ferme sur elle-meme : '
  'profiles est clos a la cle publique, donc le test ne trouve jamais rien.';

-- La politique, reecrite sur la fonction. Le comportement voulu est inchange :
-- un professeur dont le compte est suspendu reste invisible.
drop policy if exists "enseignant : fiche publique" on teachers;

create policy "enseignant : fiche publique" on teachers
  for select using (compte_actif(user_id));


-- ---------------------------------------------------------------------
-- 0029_competences_sync.sql
-- ---------------------------------------------------------------------

-- Les competences d'un professeur remontent enfin (06/10).
--
-- --- Le defaut -------------------------------------------------------------
--
-- `teacher_subjects` et `teacher_levels` sont des **ensembles**. Le geste du
-- professeur est « voila mes matieres » : cela veut dire en ajouter, et aussi
-- retirer celles qu'il a decochees.
--
-- La synchronisation generique (`planWrite`) ecrit **une ligne** a partir
-- d'une charge utile dont les cles sont des noms de colonnes. Le client, lui,
-- poussait `{subjectIds: [...]}` sous l'entite `teacher_subjects`, dont les
-- colonnes autorisees sont `teacher_id` et `subject_id`. Aucune cle ne
-- correspondait : la charge etait videe, puis refusee avec « Aucune colonne
-- reconnue ». Et son `entityId` etait l'identifiant du **professeur**, pas
-- celui d'une ligne — l'upsert aurait de toute facon ecrit n'importe quoi.
--
-- Les matieres d'un professeur restaient donc sur son telephone. Comme
-- `offersInSubjects` rend une liste vide sans matiere declaree, son onglet
-- d'offres etait vide cote serveur, avec un message lui demandant de saisir ce
-- qu'il avait deja saisi.
--
-- --- Pourquoi une fonction, et non deux instructions ----------------------
--
-- Remplacer, c'est supprimer puis reinserer. Fait en deux appels, il existe un
-- instant ou le professeur n'a **aucune** matiere : visible par les autres, et
-- introuvable dans toute recherche. Si le reseau tombe entre les deux, cet
-- instant devient definitif.
--
-- Les deux vivent donc dans une seule instruction, et c'est Postgres qui
-- garantit le tout ou rien.

/*
 * Remplace les matieres et niveaux declares d'un professeur.
 *
 * `declaration` est un tableau JSON :
 *
 *   [{"subject_id": "sub_math", "level_ids": ["lvl_12", "lvl_t"]}, ...]
 *
 * Cette forme-la et pas une liste plate de matieres : `teacher_levels` est
 * clee par (professeur, matiere, niveau), donc les niveaux se declarent **par
 * matiere**. Un professeur enseigne les maths en Terminale et l'anglais en
 * 6eme ; une liste plate ne sait pas le dire.
 *
 * `security definer` : la fonction ecrit dans deux tables dont les politiques
 * n'autorisent pas un client a supprimer les lignes d'un autre. Elle verifie
 * donc elle-meme que le professeur est bien celui du jeton — c'est l'appelant
 * (`/teacher/competences`) qui le resout, et il n'accepte que `auth.uid()`.
 */
create or replace function remplacer_competences(
  prof text,
  declaration jsonb
) returns void
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  matieres text[];
begin
  if prof is null then
    raise exception 'professeur absent';
  end if;

  select coalesce(array_agg(d->>'subject_id'), '{}')
    into matieres
    from jsonb_array_elements(coalesce(declaration, '[]'::jsonb)) as d;

  -- Les niveaux d'abord : ils referencent la matiere, et une matiere retiree
  -- doit emporter ses niveaux.
  delete from teacher_levels where teacher_id = prof;
  delete from teacher_subjects
   where teacher_id = prof
     and subject_id <> all (matieres);

  insert into teacher_subjects (teacher_id, subject_id)
  select prof, d->>'subject_id'
    from jsonb_array_elements(coalesce(declaration, '[]'::jsonb)) as d
  on conflict (teacher_id, subject_id) do nothing;

  insert into teacher_levels (teacher_id, subject_id, level_id)
  select prof, d->>'subject_id', n
    from jsonb_array_elements(coalesce(declaration, '[]'::jsonb)) as d,
         jsonb_array_elements_text(coalesce(d->'level_ids', '[]'::jsonb)) as n
  on conflict (teacher_id, subject_id, level_id) do nothing;
end;
$$;

comment on function remplacer_competences(text, jsonb) is
  'Remplace l''ensemble des matieres et niveaux d''un professeur en une '
  'instruction. En deux appels, il existerait un instant sans aucune matiere '
  '— et une coupure reseau le rendrait definitif.';

-- La cle publique n'appelle pas cette fonction : elle passe par
-- `/teacher/competences`, qui resout le professeur depuis le jeton. Lui ouvrir
-- l'execution laisserait un client remplacer les competences d'un autre, le
-- `prof` etant un simple argument.
revoke all on function remplacer_competences(text, jsonb) from public;
revoke all on function remplacer_competences(text, jsonb) from anon;
revoke all on function remplacer_competences(text, jsonb) from authenticated;


-- ---------------------------------------------------------------------
-- 0030_promotion_views.sql
-- ---------------------------------------------------------------------

-- Les promotions sont enfin montrees, et comptees pour de vrai (10/10).
--
-- --- Ce qui n'allait pas --------------------------------------------------
--
-- Un etablissement remplit « Faire ma promotion », depose une image, et la
-- promotion part en base avec `status = 'ACTIVE'`. Son espace lui affiche un
-- compteur « Affichages ».
--
-- Ce compteur restait a zero pour toujours, et pour deux raisons :
--
--   1. **aucun ecran ne lisait les promotions actives.** Le fournisseur
--      `activePromotionsProvider` existait sans un seul consommateur, et le
--      seul `PromoCard` affiche etait un bouton fixe « Creer un cours » pour
--      les professeurs. Une promotion n'etait vue par personne ;
--   2. **personne ne pouvait l'incrementer.** La politique
--      « son etablissement la gere » reserve l'ecriture au proprietaire — ce
--      qui est juste : sinon n'importe qui gonflerait le compteur d'un autre.
--      Mais le spectateur, lui, n'est pas l'etablissement.
--
-- Un etablissement payait donc pour un chiffre qui ne bougeait jamais.
--
-- --- Pourquoi une table de vues, et pas un simple +1 --------------------
--
-- « Affichages » est ce que l'etablissement achete : le chiffre doit vouloir
-- dire quelque chose. Incrementer a chaque fois qu'un ecran se redessine
-- compterait les allers-retours entre deux onglets, et le tableau de bord se
-- redessine souvent.
--
-- Une vue par personne et par jour, donc, tenue par une cle unique. Le chiffre
-- devient « combien de personnes l'ont vue », ce qui est la question qu'on se
-- pose en l'achetant.

create table if not exists promotion_views (
  id            text primary key default gen_random_uuid()::text,
  promotion_id  text not null references promotions (id) on delete cascade,

  -- Le compte qui a vu. Pas d'anonyme : une promotion ne s'affiche qu'une
  -- fois connecte, puisqu'elle est posee dans un tableau de bord.
  viewer_id     uuid not null references profiles (id) on delete cascade,

  -- Le jour calendaire, et non un horodatage : c'est lui qui porte l'unicite.
  -- « Une fois par 24 h glissantes » demanderait de comparer a la derniere
  -- vue, donc de la lire avant d'ecrire — deux requetes, et une course entre
  -- deux onglets ouverts.
  day           date not null default current_date,

  created_at    timestamptz not null default now(),

  unique (promotion_id, viewer_id, day)
);

create index if not exists promotion_views_promo_idx
  on promotion_views (promotion_id, day);

/*
 * Enregistre un affichage, et rend vrai si c'en etait un nouveau.
 *
 * `security definer` : le spectateur n'est pas l'etablissement, donc il n'a le
 * droit ni d'ecrire dans `promotion_views` ni de toucher au compteur. La
 * fonction le fait pour lui, et ne lui laisse rien d'autre — elle ne prend
 * aucun identifiant de compte en argument, elle lit `auth.uid()`.
 *
 * Le compteur n'est incremente que si l'insertion a vraiment eu lieu : rejouee
 * dans la journee, la fonction rend faux et ne compte rien.
 */
create or replace function enregistrer_affichage(promo text)
  returns boolean
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  moi     uuid := auth.uid();
  nouveau integer;
begin
  if moi is null then
    return false;
  end if;

  -- Une promotion qui n'est plus active ne se compte plus : sinon un ecran
  -- garde en memoire continuerait d'alimenter un chiffre deja facture.
  if not exists (
    select 1 from promotions p
     where p.id = promo and p.status = 'ACTIVE'
  ) then
    return false;
  end if;

  insert into promotion_views (promotion_id, viewer_id)
       values (promo, moi)
  on conflict (promotion_id, viewer_id, day) do nothing;

  get diagnostics nouveau = row_count;
  if nouveau = 0 then
    return false;
  end if;

  -- Atomique : `views = views + 1` et non une lecture suivie d'une ecriture.
  -- Deux telephones qui ouvrent l'application en meme temps compteraient
  -- sinon pour un seul.
  update promotions
     set views = views + 1, updated_at = now()
   where id = promo;

  return true;
end;
$$;

comment on function enregistrer_affichage(text) is
  'Compte une vue par personne et par jour. Le compteur « Affichages » est ce '
  'que l''etablissement achete : il doit dire combien de personnes ont vu, pas '
  'combien de fois un ecran s''est redessine.';

alter table promotion_views enable row level security;

-- L'etablissement voit le detail des vues de ses propres promotions : c'est la
-- justification du chiffre qu'il paie.
create policy "vues : celles de ses promotions" on promotion_views
  for select using (
    exists (
      select 1 from promotions p
       where p.id = promotion_views.promotion_id
         and p.institution_id = my_institution_id()
    )
  );

-- Aucune politique d'ecriture : tout passe par `enregistrer_affichage`. Un
-- client qui pourrait inserer ici gonflerait le compteur d'un concurrent, ou
-- le sien.


-- ---------------------------------------------------------------------
-- 0031_web_parity.sql
-- ---------------------------------------------------------------------

-- Ce qui manquait au navigateur (11/10).
--
-- --- Le constat qui a declenche ce fichier --------------------------------
--
-- La comparaison des deux clients a montre que le site sait inscrire un
-- professeur, lui faire passer un test et publier un cours — puis plus rien.
-- Il ne peut ni montrer ses pieces, ni savoir ce qu'il a gagne, ni etre
-- paye, ni parler a l'assistant. Les tables de ces trois choses existaient
-- deja pour les deux premieres (`teacher_documents`, `tutoring_*`) ; il
-- manquait de quoi demander un paiement et de quoi tenir une conversation
-- avec le modele.
--
-- Trois tables, donc, et pas une de plus : tout le reste est du code
-- d'appel.

-- ===========================================================================
-- 1. Les demandes de retrait
-- ===========================================================================
--
-- --- Pourquoi une demande et non un virement ------------------------------
--
-- Le paiement sortant est manuel au lancement : un operateur regarde la
-- demande, verifie, puis envoie l'argent par Orange Money. Automatiser la
-- sortie avant d'avoir vu passer dix virements reviendrait a confier a du
-- code non eprouve la seule operation qu'on ne peut pas annuler.
--
-- La table est donc une file d'attente, pas un journal de virements. Elle
-- porte ce que l'operateur doit savoir et rien de plus.
--
-- --- Ce qu'elle ne porte pas ---------------------------------------------
--
-- Pas de numero de compte complet, pas de solde. Le solde se **recalcule**
-- depuis les ventes et les retraits deja regles : un solde stocke finit par
-- s'ecarter de ses mouvements, et c'est alors lui qu'on croit.
--
-- `method_last4` suit la regle deja posee pour `payment_methods` — quatre
-- chiffres pour reconnaitre son propre numero, jamais le numero.

create table if not exists payout_requests (
  id            text primary key default gen_random_uuid()::text,
  teacher_id    text not null references teachers (id) on delete cascade,

  -- En GNF, entier : la plus petite coupure en circulation est le billet de
  -- 1 000, il n'y a pas de centime a representer.
  amount        integer not null check (amount > 0),

  -- ORANGE | MTN | CASH — le canal demande, pas une reference de compte.
  method        text not null check (method in ('ORANGE', 'MTN', 'CASH')),
  method_last4  text check (method_last4 is null
                            or method_last4 ~ '^[0-9]{4}$'),

  status        text not null default 'REQUESTED'
                  check (status in ('REQUESTED', 'APPROVED', 'PAID',
                                    'REJECTED')),

  -- Ce que l'operateur ecrit quand il refuse. Affiche tel quel au
  -- professeur : un refus sans motif se relit comme une panne.
  decision_note text,

  requested_at  timestamptz not null default now(),
  settled_at    timestamptz,

  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists payout_requests_teacher_idx
  on payout_requests (teacher_id, requested_at desc);

-- Une seule demande en attente a la fois.
--
-- Sans cette contrainte, deux appuis sur « Demander » creent deux demandes du
-- meme montant, et l'operateur paie deux fois la meme somme. C'est l'index
-- qui le tient et non le code d'appel : le code d'appel a deja laisse passer
-- un double clic.
create unique index if not exists payout_requests_une_seule_en_cours
  on payout_requests (teacher_id)
  where status in ('REQUESTED', 'APPROVED');

-- ===========================================================================
-- 2. L'assistant : les conversations et leur cout
-- ===========================================================================
--
-- --- Ce qui part chez Google, et ce qui n'en part pas --------------------
--
-- `_lib/gemini.ts` pose la regle depuis le premier jour : aucune donnee
-- personnelle ne quitte le serveur par ce module, et c'est a l'appelant de
-- construire une invite qui ne porte pas de noms. Un assistant de devoirs la
-- met a l'epreuve — la question de l'eleve part forcement.
--
-- Ce qui reste tenu : **l'invite ne porte ni prenom, ni identifiant, ni
-- ville**. Le serveur envoie la matiere, le niveau et le texte de la
-- question. Google ne peut pas relier deux questions a la meme personne.
--
-- --- Pourquoi le cout est stocke en dollars ------------------------------
--
-- C'est la monnaie de la facture Google. Le convertir en francs a l'ecriture
-- figerait un taux de change dans une ligne qu'on ne reecrit jamais, et la
-- somme de la colonne ne vaudrait plus rien un an plus tard.

create table if not exists ai_conversations (
  id          text primary key default gen_random_uuid()::text,
  owner_id    uuid not null references profiles (id) on delete cascade,

  -- HOMEWORK : aide aux devoirs. COURSE : preparation d'un cours.
  -- GENERAL : tout le reste.
  feature     text not null default 'GENERAL'
                check (feature in ('HOMEWORK', 'COURSE', 'GENERAL')),

  -- Le premier message, tronque : c'est ce qui s'affiche dans la liste.
  -- Recalculer un titre a chaque lecture demanderait de lire le premier
  -- message de chaque fil.
  title       text,

  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists ai_conversations_owner_idx
  on ai_conversations (owner_id, updated_at desc);

create table if not exists ai_messages (
  id              text primary key default gen_random_uuid()::text,
  conversation_id text not null
                    references ai_conversations (id) on delete cascade,
  role            text not null check (role in ('USER', 'MODEL')),
  body            text not null check (length(body) <= 8000),
  created_at      timestamptz not null default now()
);

create index if not exists ai_messages_conversation_idx
  on ai_messages (conversation_id, created_at);

-- --- Le journal des appels -------------------------------------------------
--
-- Jamais modifie, seulement complete : c'est ce qui permet de repondre a
-- « combien l'assistant a-t-il coute ce mois-ci » sans faire confiance a un
-- compteur. Aucune politique d'ecriture, comme `point_ledger` : seules les
-- fonctions `security definer` et la cle de service y ecrivent.
create table if not exists ai_usage (
  id            text primary key default gen_random_uuid()::text,
  owner_id      uuid not null references profiles (id) on delete cascade,
  feature       text not null,
  model         text not null,
  tokens_in     integer not null default 0 check (tokens_in >= 0),
  tokens_out    integer not null default 0 check (tokens_out >= 0),

  -- numeric et non float : une somme de flottants sur dix mille lignes
  -- derive. Six decimales suffisent — un message coute 0,002 $.
  cost_usd      numeric(12, 6) not null default 0 check (cost_usd >= 0),

  duration_ms   integer,
  status        text not null default 'OK' check (status in ('OK', 'ERROR')),
  created_at    timestamptz not null default now()
);

create index if not exists ai_usage_owner_jour_idx
  on ai_usage (owner_id, created_at desc);

create index if not exists ai_usage_mois_idx
  on ai_usage (created_at desc);

-- ===========================================================================
-- 3. Les fonctions de lecture
-- ===========================================================================

/*
 * Combien de messages ce compte a-t-il envoyes aujourd'hui.
 *
 * `security definer` parce que `ai_usage` est fermee en lecture directe : le
 * client ne doit pas pouvoir lire le cout, seulement savoir ou il en est de
 * sa limite. La fonction ne rend qu'un nombre.
 *
 * La journee est celle d'Afrique/Conakry (UTC+0, sans heure d'ete) : un
 * decompte qui se remet a zero a 1 h du matin locale serait incomprehensible.
 */
create or replace function ai_messages_du_jour(qui uuid)
  returns integer
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select count(*)::integer
  from ai_usage
  where owner_id = qui
    and status = 'OK'
    and created_at >= date_trunc('day', now() at time zone 'Africa/Conakry');
$$;

/*
 * Ce que l'assistant a coute depuis le debut du mois, en dollars.
 *
 * Le garde-fou qui compte vraiment : une boucle dans un client, ou une
 * poignee de comptes qui decouvrent le jouet, et la facture part. Le serveur
 * lit cette somme avant chaque appel et s'arrete au plafond.
 */
create or replace function ai_cout_du_mois()
  returns numeric
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select coalesce(sum(cost_usd), 0)
  from ai_usage
  where created_at >= date_trunc('month',
                                 now() at time zone 'Africa/Conakry');
$$;

/*
 * Les revenus d'un professeur, calcules et non stockes.
 *
 * Trois sources, et elles n'ont pas la meme forme :
 *
 *   * les places payees sur ses seances en direct (`session_enrolments`
 *     confirmees, prix du cours, part professeur) ;
 *   * les achats de ses cours video (`course_purchases`, montant moins
 *     commission figee a l'achat) ;
 *   * les echeances reglees de ses contrats (`contract_payments` a l'etat
 *     PAID).
 *
 * --- Pourquoi 60 % sur le direct -----------------------------------------
 *
 * C'est le taux affiche au professeur au moment de publier
 * (`publish_course_page.dart`, carte « Ce que vous gagnez »). Il est ecrit
 * ici aussi, et c'est un doublon assume : la seule facon de ne pas l'ecrire
 * deux fois serait de figer la part dans `live_courses` a la publication, ce
 * qui est la bonne solution — mais elle demande une colonne et une reprise
 * des lignes existantes. Note dans la feuille de route.
 *
 * `security definer` : la fonction traverse `session_enrolments`, dont les
 * politiques sont ecrites pour la famille qui a paye, pas pour le professeur
 * qui encaisse. Sans cela elle rendrait zero — exactement le defaut de 0028,
 * ou une politique trop stricte se lisait comme une base vide.
 */
create or replace function revenus_enseignant(prof text)
  returns table (
    direct_gnf     bigint,
    videos_gnf     bigint,
    contrats_gnf   bigint,
    retire_gnf     bigint,
    en_cours_gnf   bigint,
    places         bigint,
    achats         bigint
  )
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  with direct as (
    select
      coalesce(sum((lc.price * 60) / 100), 0)::bigint as montant,
      count(*)::bigint                                as places
    from session_enrolments se
    join live_sessions ls on ls.id = se.session_id
    join live_courses  lc on lc.id = ls.live_course_id
    where lc.teacher_id = prof
      and se.status = 'CONFIRMED'
  ),
  videos as (
    select
      coalesce(sum(cp.amount - cp.commission), 0)::bigint as montant,
      count(*)::bigint                                    as achats
    from course_purchases cp
    join video_courses vc on vc.id = cp.course_id
    where vc.teacher_id = prof
  ),
  contrats as (
    select coalesce(sum(pay.amount), 0)::bigint as montant
    from contract_payments pay
    join work_contracts wc on wc.id = pay.contract_id
    where wc.teacher_id = prof
      and pay.status = 'PAID'
  ),
  retraits as (
    select
      coalesce(sum(amount) filter (where status = 'PAID'), 0)::bigint
        as regle,
      coalesce(sum(amount) filter (where status in ('REQUESTED', 'APPROVED')),
               0)::bigint
        as en_cours
    from payout_requests
    where teacher_id = prof
  )
  select
    direct.montant,
    videos.montant,
    contrats.montant,
    retraits.regle,
    retraits.en_cours,
    direct.places,
    videos.achats
  from direct, videos, contrats, retraits;
$$;

-- `work_contracts.teacher_id` : verifie a l'ecriture de cette migration.
-- Si la colonne porte un autre nom, `npm run check:db` le dira — une
-- fonction qui ne compile pas leve a la creation, pas a l'appel.

-- ===========================================================================
-- 4. Les politiques
-- ===========================================================================

alter table payout_requests  enable row level security;
alter table ai_conversations enable row level security;
alter table ai_messages      enable row level security;
alter table ai_usage         enable row level security;

-- --- Les retraits ---------------------------------------------------------
--
-- Le professeur lit les siens. Il n'ecrit pas : c'est la route qui insere,
-- apres avoir verifie que le montant demande ne depasse pas ce qui est
-- disponible. Laisser le client inserer permettrait de demander un million
-- sur un solde de zero.
create policy "retraits : les siens" on payout_requests
  for select using (
    teacher_id in (select id from teachers where user_id = auth.uid())
  );

-- --- L'assistant ----------------------------------------------------------
--
-- Les conversations et les messages appartiennent a leur proprietaire, et a
-- personne d'autre. Pas de politique d'ecriture sur `ai_messages` : les deux
-- cotes d'un echange sont ecrits par la route, dans la meme transaction, et
-- un client qui pourrait inserer un message `MODEL` pourrait se faire dire
-- n'importe quoi par un faux assistant.
create policy "assistant : ses conversations" on ai_conversations
  for select using (owner_id = auth.uid());

create policy "assistant : ses messages" on ai_messages
  for select using (
    conversation_id in (
      select id from ai_conversations where owner_id = auth.uid()
    )
  );

-- `ai_usage` : aucune politique. Le cout en dollars n'a aucune raison d'etre
-- lisible par un client, et `ai_messages_du_jour` suffit a lui dire ou il en
-- est. Une table sans politique est fermee a tout le monde sauf la cle de
-- service et les fonctions `security definer`.

-- Les fonctions de lecture ne s'appellent pas depuis un navigateur : le
-- plafond global et le cout du mois sont des informations de gestion.
revoke all on function ai_cout_du_mois() from public, anon, authenticated;
revoke all on function revenus_enseignant(text) from public, anon;

-- Celle-ci, si : l'ecran de l'assistant affiche « 12 messages sur 100
-- aujourd'hui », et le faire calculer par le serveur a chaque affichage
-- couterait un aller-retour pour un nombre.
grant execute on function ai_messages_du_jour(uuid) to authenticated;
grant execute on function revenus_enseignant(text) to authenticated;


-- ---------------------------------------------------------------------
-- 0032_operations.sql
-- ---------------------------------------------------------------------

-- L'espace d'exploitation (17/10).
--
-- --- Le constat qui a declenche ce fichier --------------------------------
--
-- Deux operations du produit n'avaient aucun moyen d'etre faites : approuver
-- un retrait, et remettre un lot de la boutique. Les deux tables existaient,
-- les deux files se remplissaient, et aucune route ne permettait d'y
-- repondre. On y repondait donc dans l'editeur SQL de Supabase — c'est-a-dire
-- a la main, sans trace, et avec la cle de service ouverte dans un onglet.
--
-- Ce sont pourtant les deux operations qui font tourner l'entreprise : payer
-- les professeurs, c'est l'offre entiere ; livrer les lots, c'est la boucle
-- de retour entiere.
--
-- --- Ce que ce fichier ajoute, et ce qu'il n'ajoute pas -------------------
--
-- Il ajoute **une** fonction : celle qui refuse un lot. Un refus touche trois
-- choses a la fois — le statut, les points de l'eleve, le stock du lot — et
-- trois ecritures separees laissent une fenetre ou l'eleve a perdu ses points
-- sans que le lot soit revenu en stock.
--
-- Il n'ajoute aucune table et aucun role. L'operateur est un compte dont
-- `profiles.role` vaut `ADMIN`, et cette valeur est deja hors de portee d'un
-- client : le schema d'inscription n'accepte que
-- `TEACHER | INSTITUTION | PARENT | STUDENT`, et la route de provisionnement
-- refuse de changer le role d'un compte deja cree. Ajouter une seconde table
-- d'autorite donnerait deux sources de verite sur « qui est de la maison »,
-- et c'est exactement ce que ce projet evite partout ailleurs.
--
-- Le reglement d'un retrait, lui, n'a pas besoin de fonction : c'est une
-- seule ligne, et la mise a jour conditionnelle suffit a la rendre
-- idempotente (voir la route `/operations/payouts/:id/decision`).

-- ===========================================================================
-- 1. Refuser un lot deja echange
-- ===========================================================================
--
-- --- Pourquoi un refus doit rendre les points ----------------------------
--
-- `redeem_shop_item` fait trois choses : il decremente le stock, il cree la
-- demande, et il **debite les points immediatement**. C'est le bon choix — un
-- solde qui ne baisse qu'a la livraison laisserait depenser deux fois le meme
-- point pendant que la premiere demande attend.
--
-- Mais il impose son symetrique : un lot refuse doit rendre les points, sans
-- quoi l'eleve a paye pour rien. Un refus qui coute des points se vit comme
-- un vol, et c'est la boutique entiere qui cesse d'etre credible.
--
-- --- Pourquoi c'est idempotent -------------------------------------------
--
-- La reference `refus:<id>` est unique dans le journal. Un operateur qui
-- clique deux fois — ou deux operateurs sur la meme demande — ne rendent les
-- points qu'une fois. C'est la meme garde que `accorder_points`, et pour la
-- meme raison : le code d'appel a deja laisse passer un double clic.

create or replace function refuser_lot(demande text, motif text)
  returns table (rendu integer, raison text)
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  ligne     redemptions%rowtype;
  cle       text := 'refus:' || demande;
  nom_lot   text;
begin
  if motif is null or btrim(motif) = '' then
    return query select 0, 'MOTIF_MANQUANT';
    return;
  end if;

  -- Verrou sur la demande : deux refus simultanes se mettent en file.
  select * into ligne from redemptions where id = demande for update;

  if ligne.id is null then
    return query select 0, 'INCONNUE';
    return;
  end if;

  if ligne.status <> 'PENDING' then
    -- Deja tranchee : ce n'est pas une erreur, c'est l'etat attendu quand on
    -- revient sur l'ecran. Rendre un echec ferait croire a une panne.
    return query select 0, 'DEJA_TRANCHEE';
    return;
  end if;

  update redemptions
     set status = 'REFUSED', decided_at = now(), note = motif
   where id = demande;

  -- Le stock revient : le lot n'est pas parti.
  update shop_items set stock = stock + 1, updated_at = now()
   where id = ligne.item_id;

  select s.name into nom_lot from shop_items s where s.id = ligne.item_id;

  -- Les points reviennent, et le journal dit pourquoi. « Un solde qui monte
  -- sans raison lisible » est aussi genant qu'un solde qui baisse sans.
  if not exists (select 1 from point_ledger where reference = cle) then
    insert into point_ledger (owner_id, delta, reason, reference)
         values (ligne.user_id, ligne.points_spent,
                 'Remboursement — ' || coalesce(nom_lot, 'lot retire'), cle);
  end if;

  return query select ligne.points_spent, null::text;
end;
$$;

comment on function refuser_lot(text, text) is
  'Refus atomique : statut, stock et points rendus en une seule instruction. '
  'Rend (0, motif) quand c''est impossible — une demande deja tranchee est '
  'un etat attendu, pas une panne.';

revoke all on function refuser_lot(text, text) from public, anon;

-- ===========================================================================
-- 2. Les deux files, lues dans l'ordre d'arrivee
-- ===========================================================================
--
-- Un operateur traite par anciennete : la demande qui attend depuis trois
-- jours passe avant celle de ce matin. Sans index, chaque ouverture de
-- l'ecran trie la table entiere.

create index if not exists payout_requests_file_idx
  on payout_requests (requested_at)
  where status in ('REQUESTED', 'APPROVED');

create index if not exists redemptions_file_idx
  on redemptions (requested_at)
  where status = 'PENDING';


-- ---------------------------------------------------------------------
-- 0033_ecoles_connues.sql
-- ---------------------------------------------------------------------

-- Les noms d'ecoles deja saisis (17/10).
--
-- --- Le constat qui a declenche ce fichier --------------------------------
--
-- Le parcours d'inscription d'un parent demande le nom de l'ecole de son
-- enfant. Le champ est declare `combo` avec `allowCustom: true` dans la
-- specification partagee : on doit pouvoir **taper** un nom absent de la
-- liste. Deux choses l'empechaient.
--
-- D'abord le site rendait ce champ comme un menu deroulant : aucune saisie
-- libre possible. Une famille dont l'ecole manquait n'avait pas de recours.
--
-- Ensuite, la liste proposee ne venait pas des ecoles. Elle etait construite
-- a partir des **anciens employeurs declares par les professeurs**
-- (`teacher_experiences.institution_name`) — ce qui donne des noms d'ecoles,
-- certes, mais seulement celles ou un professeur inscrit a deja travaille.
--
-- --- Ce que cette vue rassemble ------------------------------------------
--
-- Les trois endroits ou un nom d'ecole existe deja dans la base :
--
--   * `institutions.name`                   les ecoles qui ont un compte ;
--   * `children.school_name`                celles que les familles ont tapees ;
--   * `teacher_experiences.institution_name` celles ou un professeur a enseigne.
--
-- Une famille qui tape un nom nouveau le fait donc apparaitre pour la
-- suivante, sans qu'aucun compte d'etablissement ait a exister : c'est ce
-- qui etait demande, et c'est la seule facon d'obtenir une liste utile dans
-- un pays ou la plupart des ecoles ne sont pas encore inscrites.
--
-- --- Ce que la vue n'expose pas ------------------------------------------
--
-- **Le nom, et rien d'autre.** Pas l'enfant, pas le parent, pas le
-- professeur, pas la ville. `children` est fermee par RLS a tout autre
-- compte que le parent ; cette vue ne l'ouvre pas — elle en tire une colonne
-- qui, seule, ne designe personne. « L'ecole Sainte-Marie existe » n'apprend
-- rien sur qui y est inscrit.
--
-- La vue appartient au proprietaire du schema et n'active pas
-- `security_invoker` : c'est deliberé, et c'est ce qui permet a un visiteur
-- de voir les noms tapes par d'autres familles sans voir leurs lignes. La
-- selection est reduite a `distinct nom` pour que rien d'autre ne puisse
-- filtrer.

create or replace view ecoles_connues
  with (security_invoker = false)
as
  select distinct btrim(nom) as nom
    from (
      select name            as nom from institutions
      union all
      select school_name     as nom from children
      union all
      select institution_name as nom from teacher_experiences
    ) as tout
   where nom is not null
     and btrim(nom) <> ''
     -- Deux caracteres : une saisie d'un seul signe est une faute de frappe,
     -- et la proposer a la famille suivante propagerait l'erreur.
     and char_length(btrim(nom)) >= 2;

comment on view ecoles_connues is
  'Les noms d''ecoles deja saisis, d''ou qu''ils viennent. Le nom seul : '
  'ni enfant, ni parent, ni professeur. Alimente l''autocompletion du '
  'parcours d''inscription.';

grant select on ecoles_connues to anon, authenticated;


-- ---------------------------------------------------------------------
-- 0034_quotas.sql
-- ---------------------------------------------------------------------

-- Ce qu'un compte a consommé, et sur quelle période (18/10).
--
-- --- Pourquoi cette table ------------------------------------------------
--
-- Les formules vendues ne sont plus « ouvert / fermé » mais des quantités :
-- quatre cours et deux directs par mois pour Découverte, un direct par
-- quinzaine et un cours par mois pour le gratuit. Rien ne comptait ces
-- gestes. Une limite qu'on ne sait pas compter est une limite qu'on
-- n'applique pas — et elle finit par s'apprendre, puis se contourner.
--
-- L'assistant, lui, était déjà compté : `ai_messages_du_jour` lit
-- `ai_messages`. On ne le double pas ici. Cette table couvre les deux gestes
-- qui ne laissaient aucune trace exploitable : rejoindre un direct, et
-- ouvrir un cours enregistré.
--
-- --- Pourquoi une ligne par geste, et non un compteur ---------------------
--
-- Un compteur qu'on incrémente ne sait pas se remettre à zéro : il faudrait
-- une tâche qui passe à minuit, le premier du mois, et tous les quinze jours
-- glissants — trois horloges pour une seule question. Une ligne par geste,
-- horodatée, répond aux trois en comptant sur une fenêtre.
--
-- Elle sert aussi à autre chose : « combien de familles ont rejoint un
-- direct cette semaine » est la même requête. Un compteur l'aurait perdue.
--
-- --- Ce qui n'est pas ici -------------------------------------------------
--
-- Aucun paiement. `payments` n'est pas configuré sur le Worker, et une
-- formule payante ne s'obtient pas encore toute seule. Cette table compte ce
-- qui est consommé ; elle ne décide pas qui a payé.

-- --- La formule, enfin cote serveur --------------------------------------
--
-- `profiles` ne portait **aucune** colonne de formule. Le niveau d'abonnement
-- ne vivait que dans la base SQLite du telephone (`users.planRenewsAt`), ou
-- il est modifiable par qui tient l'appareil — et l'APK circule par Bluetooth.
-- Autrement dit : ce qui est vendu n'etait ecrit nulle part d'opposable.
--
-- `pending_plan` existait, mais c'est l'intention declaree a l'inscription,
-- explicitement « pas encore payee ». Elle ne peut pas servir de droit.
--
-- Les deux colonnes sont donc ajoutees ici. Rien ne les ecrit encore : aucun
-- paiement n'est branche, et c'est voulu. Un compte reste gratuit, avec ses
-- sept jours d'essai comptes depuis `created_at`.
alter table profiles
  add column if not exists plan text
    check (plan is null or plan in ('FREE', 'PRO', 'MASTER')),
  add column if not exists plan_renews_at timestamptz;

comment on column profiles.plan is
  'Formule payee. Vide vaut gratuit. Sans `plan_renews_at` dans le futur, '
  'elle ne donne aucun droit : sinon il suffirait de l''ecrire.';
comment on column profiles.plan_renews_at is
  'Fin de la periode payee. Le jour meme compte encore.';

create table if not exists usage_events (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references auth.users (id) on delete cascade,

  -- `direct` ou `cours`. Contrainte plutôt qu'enum : ajouter une ressource
  -- se fait alors sans verrou de table, et la liste reste lisible ici.
  ressource  text not null check (ressource in ('direct', 'cours')),

  -- Ce qui a été consommé : la séance, ou le cours. Deux ouvertures du même
  -- cours ne comptent qu'une fois — voir l'index unique plus bas.
  cible_id   text not null,

  consomme_le timestamptz not null default now()
);

comment on table usage_events is
  'Un geste consommé sur un quota : rejoindre un direct, ouvrir un cours. '
  'Horodaté pour que la même table réponde au jour, au mois et à la '
  'quinzaine glissante.';

-- La lecture est toujours « ce compte, cette ressource, depuis telle date ».
create index if not exists usage_events_fenetre
  on usage_events (owner_id, ressource, consomme_le desc);

/*
 * Un même cours ouvert deux fois ne consomme qu'une place.
 *
 * Sans cette unicité, refermer et rouvrir un cours mangerait le quota du
 * mois en quatre gestes — et la personne aurait raison de trouver cela
 * malhonnête. Elle paie l'accès à quatre cours, pas quatre ouvertures.
 *
 * Pour un direct, la cible est la séance : la rejoindre deux fois après une
 * coupure de réseau ne doit pas compter double non plus.
 */
create unique index if not exists usage_events_une_fois
  on usage_events (owner_id, ressource, cible_id);

alter table usage_events enable row level security;

/*
 * On lit ce qu'on a consommé soi-même, et rien d'autre.
 *
 * L'écriture n'a pas de politique : elle passe par la clé de service, dans
 * le Worker, au moment où il accorde le geste. Un client qui pourrait
 * écrire ici pourrait aussi ne pas écrire — c'est-à-dire ne jamais
 * consommer son quota.
 */
drop policy if exists usage_events_lecture on usage_events;
create policy usage_events_lecture on usage_events
  for select using (owner_id = auth.uid());

/**
 * Combien de fois ce compte a consommé cette ressource depuis `depuis`.
 *
 * `security definer` : la fonction est appelée par le Worker avec la clé de
 * service, et elle ne rend qu'un nombre — jamais les lignes.
 */
create or replace function usage_compte(
  qui uuid,
  quoi text,
  depuis timestamptz
) returns integer
language sql
security definer
set search_path = public
as $$
  select count(*)::integer
    from usage_events
   where owner_id = qui
     and ressource = quoi
     and consomme_le >= depuis;
$$;

comment on function usage_compte is
  'Le nombre de gestes consommés depuis une date. Rend un nombre, jamais '
  'les lignes : le quota n''a pas besoin de savoir quoi, seulement combien.';

grant execute on function usage_compte to service_role;


-- ---------------------------------------------------------------------
-- 0035_direct_immediat.sql
-- ---------------------------------------------------------------------

-- Un direct qui commence maintenant (18/10).
--
-- --- Pourquoi une migration pour cela ------------------------------------
--
-- Une séance appartenait forcément à un créneau récurrent : `slot_id` était
-- `not null`, et sa valeur devait figurer dans le catalogue fermé des
-- créneaux (mardi 18 h, samedi 10 h…). C'est juste pour un cours qui revient
-- chaque semaine — c'est le cas normal, et il reste le cas normal.
--
-- Mais le professeur doit pouvoir ouvrir un direct **tout de suite** : il
-- vient de saisir sa matière et son prix, et il veut commencer. Cette séance
-- n'est l'occurrence de rien. Lui coller un créneau du catalogue ferait dire
-- à l'application « le cours du mardi 18 h » pour une séance ouverte un jeudi
-- à 15 h 20 — une donnée fausse, écrite pour contenter une contrainte.
--
-- La colonne devient donc facultative. `null` se lit « cette séance n'a pas
-- de créneau », ce qui est exactement la vérité.
--
-- --- Ce que cela ne change pas -------------------------------------------
--
-- Le générateur de séances continue de s'appuyer sur `slot_id` pour les
-- cours récurrents, et le champ reste obligatoire côté générateur : une
-- occurrence sans créneau ne pourrait pas être régénérée. Seule la table
-- cesse de l'exiger.

alter table live_sessions
  alter column slot_id drop not null;

comment on column live_sessions.slot_id is
  'Le créneau récurrent dont cette séance est l''occurrence. `null` pour un '
  'direct ouvert à l''instant, qui n''est l''occurrence de rien.';

/*
 * Un index pour retrouver les directs ouverts à l'instant.
 *
 * Ils n'apparaissent dans aucun planning : on les retrouve par leur absence
 * de créneau, et c'est la seule requête qui les distingue.
 */
create index if not exists live_sessions_immediates
  on live_sessions (live_course_id, starts_at desc)
  where slot_id is null;


-- ---------------------------------------------------------------------
-- 0036_cours_populaires.sql
-- ---------------------------------------------------------------------

-- Combien de fois chaque cours a été acheté (18/10).
--
-- --- Pourquoi une vue ----------------------------------------------------
--
-- L'accueil doit montrer « les cours les plus suivis ». Aucun chiffre ne le
-- disait : ni `video_courses` ni l'API n'exposaient de compteur de ventes.
-- Classer sans ce chiffre aurait voulu dire inventer un ordre et l'appeler
-- « les plus suivis » — un classement faux est pire qu'une liste non
-- classée, parce qu'il est cru.
--
-- Le chiffre existe pourtant : `course_purchases` porte une ligne par achat,
-- et l'unicité `(course_id, parent_id)` garantit qu'un même cours acheté
-- deux fois par la même famille ne compte qu'une fois. Il suffisait de le
-- compter.
--
-- --- Pourquoi pas une lecture directe depuis le client -------------------
--
-- `course_purchases` est fermée par RLS : chacun ne voit que ses propres
-- achats. Un visiteur qui compterait lui-même obtiendrait donc zéro partout,
-- et le classement serait silencieusement vide — la forme de panne que ce
-- projet produit le plus souvent.
--
-- La vue n'active pas `security_invoker` : elle appartient au propriétaire du
-- schéma, et c'est ce qui lui permet de compter des lignes que l'appelant ne
-- peut pas lire. Elle n'expose que deux colonnes, et aucune ne désigne
-- quelqu'un : « ce cours a été acheté 12 fois » n'apprend rien sur qui l'a
-- acheté.

create or replace view video_courses_ventes
  with (security_invoker = false)
as
  select
    course_id,
    count(*)::integer as ventes,
    max(created_at)   as derniere_vente
  from course_purchases
  group by course_id;

comment on view video_courses_ventes is
  'Le nombre d''achats par cours vidéo, et la date du dernier. Deux '
  'colonnes, et aucune ne désigne un acheteur : le classement de l''accueil '
  'a besoin du combien, pas du qui.';

grant select on video_courses_ventes to anon, authenticated;


-- ---------------------------------------------------------------------
-- 0037_fonctions_fermees.sql
-- ---------------------------------------------------------------------

-- Les fonctions qui passent outre RLS se ferment au navigateur (18/10).
--
-- --- Ce qui a déclenché cette migration ----------------------------------
--
-- La migration 0034 crée `usage_compte(qui, quoi, depuis)` et l'accorde à
-- `service_role` :
--
--     grant execute on function usage_compte to service_role;
--
-- Un `grant` n'enlève rien. En Postgres, une fonction nouvellement créée est
-- exécutable par `PUBLIC` : accorder à `service_role` ajoute un droit, il ne
-- retire pas celui que tout le monde avait déjà.
--
-- Vérifié sur la base en ligne, avec la seule clé publique — celle que tout
-- visiteur reçoit dans le bundle du site :
--
--     POST /rest/v1/rpc/usage_compte        →  200, "0"
--     POST /rest/v1/rpc/ai_messages_du_jour →  200, "0"
--
-- Les deux sont `security definer` : elles lisent en passant outre RLS. Or
-- toutes deux prennent le compte en **argument**. N'importe qui pouvait donc
-- demander « combien de directs a suivis le compte X » ou « combien de
-- questions a posées le compte Y aujourd'hui », pour n'importe quel
-- identifiant.
--
-- Ce ne sont pas les fuites les plus graves : il faut déjà tenir un UUID, et
-- la réponse est un nombre. Mais ce sont des habitudes de consommation, elles
-- concernent des enfants, et rien n'obligeait à les ouvrir.
--
-- --- Pourquoi les cinq autres suivent ------------------------------------
--
-- Un inventaire des fonctions `security definer` du dépôt en a montré sept
-- dans ce cas. Pour chacune, une seule question : **qui l'appelle ?**
--
--     crediter_points      aucun appelant (déclenchée par trigger)
--     offrir_points        aucun appelant
--     purge_audit_events   aucun appelant
--     draw_raffle          aucun appelant
--     redeem_shop_item     le Worker, et lui seul
--     ai_messages_du_jour  le Worker, et lui seul
--     usage_compte         le Worker, et lui seul
--
-- Aucune n'est appelée depuis un navigateur ni depuis l'APK. Les laisser
-- ouvertes n'ouvre donc rien d'utile, et ferme mal deux choses sérieuses :
-- `crediter_points(beneficiaire, montant, …)` **crédite des points à un
-- compte arbitraire** — de quoi s'en accorder puis les dépenser à la
-- boutique — et `purge_audit_events(retention_months)` **supprime des lignes
-- d'audit**, c'est-à-dire la trace de ce qui s'est passé.
--
-- Je n'ai pas sondé ces deux-là sur la base en ligne : une sonde qui crédite
-- des points ou détruit une preuve n'est pas une sonde. Elles sont fermées
-- par précaution, ce qui ne coûte rien puisque personne ne les appelle.
--
-- --- Ce qui n'est PAS touché ---------------------------------------------
--
-- Les aides de RLS — `my_teacher_id`, `my_parent_id`, `my_institution_id`,
-- `current_role_is`, `has_bought_course`, `course_of_item`,
-- `est_membre_groupe`, `compte_actif` — restent ouvertes, et **doivent** le
-- rester : elles sont évaluées à l'intérieur des politiques, par le rôle qui
-- interroge. Les révoquer fermerait la base à tout le monde.
--
-- Elles sont d'ailleurs sans danger : elles dérivent de `auth.uid()` et ne
-- prennent aucun identifiant en argument. On ne peut pas leur demander le
-- compte de quelqu'un d'autre.
--
-- --- La règle, pour la prochaine fois ------------------------------------
--
-- **Une fonction `security definer` se révoque d'abord, et s'accorde
-- ensuite.** `remplacer_competences` (migration 0029) le faisait déjà ; j'ai
-- écrit 0034 sans suivre ce précédent.

-- --- Pourquoi une boucle, et non sept blocs de `revoke` --------------------
--
-- Premier passage, le 22/10 : la migration s'est arrêtée sur
--
--     ERROR: 42883: function crediter_points(uuid, integer, text, text)
--     does not exist
--
-- `crediter_points` est créée par la migration 0023, qui n'est pas posée sur
-- cette base. Un `revoke` sur une fonction absente est une **erreur**, pas un
-- avertissement : il interrompt le fichier entier. Les deux fermetures qui
-- comptent vraiment — `usage_compte` et `ai_messages_du_jour`, dont
-- l'ouverture a été constatée depuis le navigateur — se trouvaient en tête et
-- n'ont donc jamais été appliquées. Une migration qui échoue à mi-course
-- laisse exactement ce qu'elle venait fermer.
--
-- La liste reste **explicite**, et c'est essentiel : les aides de RLS citées
-- plus haut doivent rester ouvertes, donc on ne peut pas boucler sur toutes
-- les fonctions `security definer`. On boucle sur ces sept-là, et seulement
-- elles.
--
-- `to_regprocedure` rend `NULL` pour une signature inconnue au lieu de lever.
-- Une fonction absente est signalée et passée : le jour où 0023 sera posée,
-- `crediter_points` naîtra ouverte à PUBLIC — c'est le défaut même que cette
-- migration corrige — et il faudra rejouer ce fichier. Il est écrit pour
-- pouvoir l'être autant de fois qu'il le faut.

do $$
declare
  cible text;
  trouvee oid;
  absentes text[] := '{}';
  signatures text[] := array[
    -- Les deux dont l'ouverture est constatée depuis le navigateur.
    'usage_compte(uuid, text, timestamptz)',
    'ai_messages_du_jour(uuid)',
    -- Les cinq fermées par précaution : aucune n'est appelée depuis un
    -- client.
    'crediter_points(uuid, integer, text, text)',
    'offrir_points(uuid, integer)',
    'purge_audit_events(integer)',
    'draw_raffle(text)',
    'redeem_shop_item(text)'
  ];
begin
  foreach cible in array signatures loop
    trouvee := to_regprocedure(cible);

    if trouvee is null then
      absentes := absentes || cible;
      continue;
    end if;

    -- `revoke` d'abord, `grant` ensuite : c'est la règle que 0034 n'avait
    -- pas suivie, et toute la raison de ce fichier.
    execute format('revoke all on function %s from public', cible);
    execute format('revoke all on function %s from anon', cible);
    execute format('revoke all on function %s from authenticated', cible);
    execute format('grant execute on function %s to service_role', cible);
  end loop;

  if array_length(absentes, 1) is not null then
    raise notice 'Fonctions absentes de cette base, non fermees : %. Elles naitront ouvertes a PUBLIC le jour ou leur migration sera posee : rejouez ce fichier apres.', array_to_string(absentes, ', ');
  end if;
end $$;

-- Le commentaire ne porte que sur une fonction dont la présence est établie :
-- `usage_compte` vient de 0034, et c'est sa réponse à la clé publique qui a
-- déclenché cette migration.
do $$
begin
  if to_regprocedure('usage_compte(uuid, text, timestamptz)') is not null then
    execute $c$comment on function usage_compte is 'Le nombre de gestes consommes depuis une date. Reservee a la cle de service : qui est un simple argument, et la fonction passe outre RLS.'$c$;
  end if;
end $$;


-- ---------------------------------------------------------------------
-- 0038_directs_du_professeur.sql
-- ---------------------------------------------------------------------

-- Les directs d'un professeur : quels jours, et combien de seances.
--
-- --- Pourquoi cette migration ----------------------------------------------
--
-- Un professeur annonce ses cours en direct nulle part. Une famille qui ouvre
-- sa fiche voit ses matieres, ses classes, son tarif a domicile — et rien sur
-- les seances qu'il tient chaque semaine, qui sont pourtant la raison pour
-- laquelle elle le suivrait. Elle doit demander, ou revenir au hasard.
--
-- L'etape `live_days` du parcours professeur pose les deux questions sur un
-- seul ecran. Ces deux colonnes sont l'endroit ou ses reponses se posent.
--
-- --- Ce que les colonnes contiennent ---------------------------------------
--
-- `live_days` : des codes de jours separes par des virgules — `MON,WED,SAT`.
-- La meme forme que `tutoring_days`, et pour la meme raison : la colonne ne
-- contient qu'une chose, des codes de jours. Un motif de semaine qu'il
-- faudrait deplier ailleurs se traduirait a deux endroits, et le jour ou l'un
-- des deux oublie un motif, la semaine arrive **vide** sans erreur. C'est
-- exactement ce qui est arrive a `institutions.work_days`.
--
-- `live_sessions_per_week` : un entier, ou NULL tant que la question n'a pas
-- ete posee. NULL et non zero : « je n'ai pas repondu » et « je ne fais aucun
-- direct » ne se disent pas pareil, et une fiche qui annonce « 0 seance par
-- semaine » est pire qu'une fiche qui n'en parle pas.
--
-- Les deux sont additives et facultatives : les comptes deja crees restent
-- valides, simplement sans ces reponses — qu'ils n'avaient jamais pu donner.

alter table teachers
  add column if not exists live_days              text not null default '',
  add column if not exists live_sessions_per_week integer;

-- Le nombre de seances est borne la ou il est ecrit, et non seulement dans la
-- liste deroulante du parcours. Une contrainte dans l'ecran ne protege que
-- l'ecran : la file de synchronisation ecrit la meme colonne sans la
-- traverser, et une fiche qui annoncerait « 40 seances par semaine » ne se
-- distingue pas d'une erreur de frappe.
--
-- Sept, parce qu'au-dela d'une seance par jour la semaine n'est plus ce qu'on
-- decrit. Un professeur qui en tient deux le meme jour le dira dans sa
-- description, pas dans ce compteur.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'teachers_live_sessions_bornees'
  ) then
    alter table teachers
      add constraint teachers_live_sessions_bornees
      check (live_sessions_per_week is null
             or (live_sessions_per_week between 1 and 7));
  end if;
end $$;

comment on column teachers.live_days is
  'Jours de direct, codes separes par des virgules (MON,WED). Etape live_days.';
comment on column teachers.live_sessions_per_week is
  'Seances en direct par semaine, 1 a 7. NULL = question non posee.';


-- ---------------------------------------------------------------------
-- 0039_tarif_en_intervalle.sql
-- ---------------------------------------------------------------------

-- Le tarif d'une offre de cours a domicile devient un intervalle.
--
-- --- Pourquoi cette migration ----------------------------------------------
--
-- Une offre portait UN prix. En Guinee le tarif se negocie, et le site
-- l'ecrit lui-meme sur la page des repetiteurs : « Les tarifs affiches sont
-- un point de depart : on negocie toujours avec les parents. »
--
-- Un nombre unique disait donc le contraire de ce que tout le monde fait.
-- Chaque famille devait ecrire au professeur pour savoir si c'etait
-- discutable, et chaque professeur devait choisir entre afficher son plancher
-- — et paraitre bon marche a qui pouvait payer plus — ou son plafond, et
-- n'etre jamais contacte.
--
-- --- Pourquoi une colonne de plus, et non un renommage ---------------------
--
-- `hourly_rate` reste, et devient le PLANCHER. Renommer la colonne reecrirait
-- une table en place, ce qui est la seule operation que ce projet s'interdit
-- sur une base qui contient deja des donnees — la v20 du schema mobile l'a
-- appris a ses depens, et la v21 en a tire la regle.
--
-- Additive et facultative : une offre deja publiee garde son prix unique, ce
-- qui reste une reponse valable pour qui ne negocie pas. Rien a rattraper,
-- rien a deviner.
--
-- --- Ce que la contrainte empeche ------------------------------------------
--
-- Un plafond SOUS le plancher est une saisie fautive. On ne la corrige pas en
-- silence en inversant les deux bornes : inverser ferait annoncer un tarif
-- que le professeur n'a jamais ecrit, et il n'aurait aucun moyen de s'en
-- apercevoir — c'est la famille qui lirait le mauvais nombre.
--
-- La borne est ici et pas seulement dans l'ecran : la file de synchronisation
-- ecrit la meme colonne sans traverser l'ecran.

alter table tutoring_services
  add column if not exists hourly_rate_max integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'tutoring_services_tarif_ordonne'
  ) then
    alter table tutoring_services
      add constraint tutoring_services_tarif_ordonne
      check (hourly_rate_max is null
             or hourly_rate is null
             or hourly_rate_max >= hourly_rate);
  end if;
end $$;

comment on column tutoring_services.hourly_rate is
  'Plancher du tarif horaire. Seul, il vaut prix unique.';
comment on column tutoring_services.hourly_rate_max is
  'Plafond du tarif horaire, ou NULL pour un prix unique. Jamais sous le plancher.';


-- ---------------------------------------------------------------------
-- 0040_ecole_professeurs_eleves.sql
-- ---------------------------------------------------------------------

-- L'ecole, ses professeurs, ses eleves — et le groupe qui nait de la.
--
-- --- Ce qui manquait --------------------------------------------------------
--
-- Rien ne reliait une ecole a ses professeurs, ni un professeur a ses eleves.
-- Un etablissement pouvait publier une offre d'emploi et signer un contrat,
-- mais pas dire « ces quatre professeurs sont les miens ». Un professeur
-- pouvait tenir un direct, mais sa classe n'existait nulle part entre deux
-- seances.
--
-- La consequence se voyait au bout de la chaine : le groupe de discussion ne
-- pouvait naitre que d'un cours en direct (`COURSE`) ou d'un contrat
-- (`CONTRACT`). Un professeur et ses eleves n'avaient donc aucun endroit ou
-- se parler — alors que c'est la relation la plus ordinaire du produit.
--
-- --- Un eleve sans compte ---------------------------------------------------
--
-- « Une ecole ajoute des eleves a un professeur, par numero et par nom. » En
-- Guinee, l'eleve n'a souvent pas encore de compte au moment ou le directeur
-- le saisit : c'est precisement pourquoi l'etape suivante du lot est de
-- l'INVITER.
--
-- `teacher_students` accepte donc les deux etats. Le numero est la des le
-- debut ; `student_user_id` se remplit le jour ou la personne s'inscrit. Un
-- seul des deux chemins est obligatoire, et c'est une contrainte, pas une
-- convention — une ligne sans numero ni compte ne designerait personne.

-- --- L'ecole et ses professeurs ---------------------------------------------

create table if not exists institution_teachers (
  id              text primary key default gen_random_uuid()::text,
  institution_id  text not null references institutions (id) on delete cascade,
  teacher_id      text not null references teachers (id) on delete cascade,

  -- Qui l'a ajoute, et quand. Un professeur retire puis remis doit se lire
  -- comme deux decisions, pas comme un etat.
  added_by        uuid references profiles (id) on delete set null,
  created_at      timestamptz not null default now(),

  -- ACTIVE ou ENDED. Une relation terminee n'est pas supprimee : elle a
  -- existe, des seances ont eu lieu, et le groupe de discussion garde son
  -- histoire. C'est la meme regle que `work_contracts`.
  status          text not null default 'ACTIVE'
                  check (status in ('ACTIVE', 'ENDED'))
);

-- Un professeur ne figure qu'une fois chez la meme ecole. Partiel sur
-- `ACTIVE` : reembaucher quelqu'un apres un depart doit rester possible, et
-- un index total l'interdirait.
create unique index if not exists institution_teachers_actif_idx
  on institution_teachers (institution_id, teacher_id)
  where status = 'ACTIVE';

create index if not exists institution_teachers_teacher_idx
  on institution_teachers (teacher_id);

-- --- Le professeur et ses eleves --------------------------------------------

create table if not exists teacher_students (
  id              text primary key default gen_random_uuid()::text,
  teacher_id      text not null references teachers (id) on delete cascade,

  -- Le nom tel que l'ecole ou le professeur l'a ecrit. Garde meme quand le
  -- compte existe : c'est sous ce nom-la qu'il le cherche dans sa liste, et
  -- un eleve inscrit sous « Mamadou B. » reste « Mamadou Barry » pour lui.
  student_name    text not null,

  -- Le numero, au format national a neuf chiffres — la meme forme que
  -- partout ailleurs (voir shared/identite/numeros.json). C'est la seule
  -- chose qui identifie quelqu'un avant qu'il ait un compte.
  student_phone   text,

  -- Rempli le jour ou la personne s'inscrit avec ce numero.
  student_user_id uuid references profiles (id) on delete set null,

  -- Qui l'a ajoute : l'ecole, ou le professeur lui-meme. Les deux sont
  -- prevus par le lot, et la difference compte le jour ou l'on se demande
  -- qui a mis cet enfant dans cette classe.
  added_by        uuid references profiles (id) on delete set null,
  created_at      timestamptz not null default now(),

  -- INVITED : saisi, pas encore inscrit. ACTIVE : le compte existe et la
  -- relation tient. ENDED : il a quitte la classe.
  status          text not null default 'INVITED'
                  check (status in ('INVITED', 'ACTIVE', 'ENDED')),

  -- Un numero OU un compte. Sans l'un des deux, la ligne ne designe
  -- personne — et c'est une contrainte parce qu'une convention se perd.
  constraint teacher_students_quelqu_un
    check (student_phone is not null or student_user_id is not null)
);

create unique index if not exists teacher_students_numero_idx
  on teacher_students (teacher_id, student_phone)
  where student_phone is not null and status <> 'ENDED';

create index if not exists teacher_students_teacher_idx
  on teacher_students (teacher_id, status);

create index if not exists teacher_students_user_idx
  on teacher_students (student_user_id)
  where student_user_id is not null;

-- --- Le groupe de la classe -------------------------------------------------
--
-- Un troisieme `kind`, et le `source_id` est l'identifiant du professeur :
-- un groupe par professeur, qui contient ses eleves. C'est la lecture la
-- plus simple de « le groupe se cree tout seul entre le professeur et ses
-- eleves », et la seule qui ne demande pas de decider ce qu'est une classe.

alter table chat_groups
  drop constraint if exists chat_groups_kind_check;

alter table chat_groups
  add constraint chat_groups_kind_check
  check (kind in ('COURSE', 'CONTRACT', 'CLASSE'));

-- --- L'appartenance ---------------------------------------------------------
--
-- Tout passe par `est_membre_groupe`, et rien d'autre. Une deuxieme
-- definition de « membre » ailleurs finirait par s'ecarter de celle-ci, et
-- c'est la porte d'un groupe d'enfants.
--
-- La branche ajoutee suit la meme regle que les deux autres : l'acces suit
-- la relation. Un eleve retire de la classe (`ENDED`) sort du groupe, un
-- eleve seulement invite n'y entre pas encore — il n'a pas de compte, donc
-- `auth.uid()` ne peut de toute facon pas le designer.

create or replace function est_membre_groupe(groupe text, qui uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from chat_groups g
     where g.id = groupe
       and (
         (g.kind = 'COURSE' and (
            exists (
              select 1
                from live_courses c
                join teachers t on t.id = c.teacher_id
               where c.id = g.source_id
                 and t.user_id = qui
            )
            or exists (
              select 1
                from live_sessions s
                join session_enrolments e on e.session_id = s.id
                join parents p on p.id = e.parent_id
               where s.live_course_id = g.source_id
                 and e.status = 'CONFIRMED'
                 and p.user_id = qui
            )
         ))
         or (g.kind = 'CONTRACT' and exists (
              select 1
                from work_contracts w
                left join teachers t      on t.id = w.teacher_id
                left join parents p       on p.id = w.parent_id
                left join institutions i  on i.id = w.institution_id
               where w.id = g.source_id
                 and w.status in ('PENDING', 'ACTIVE')
                 and (t.user_id = qui or p.user_id = qui or i.owner_id = qui)
         ))
         -- La classe : le professeur, et les eleves qui en font partie.
         or (g.kind = 'CLASSE' and (
            exists (
              select 1
                from teachers t
               where t.id = g.source_id
                 and t.user_id = qui
            )
            or exists (
              select 1
                from teacher_students ts
               where ts.teacher_id = g.source_id
                 and ts.status = 'ACTIVE'
                 and ts.student_user_id = qui
            )
         ))
       )
  );
$$;

-- `est_membre_groupe` est `security definer` et derive de `auth.uid()` : elle
-- ne prend aucun identifiant de compte en argument qu'un appelant pourrait
-- choisir — `qui` est toujours `auth.uid()` dans les politiques. Elle reste
-- donc ouverte, comme les autres aides de RLS (voir 0037).

-- --- Les politiques ---------------------------------------------------------
--
-- Les deux tables sont fermees en ecriture : seule la cle de service y
-- ecrit, au moment ou la relation nait. Un client qui pourrait inserer
-- choisirait ses propres eleves — et l'appartenance au groupe se deduit de
-- ces lignes.

alter table institution_teachers enable row level security;
alter table teacher_students     enable row level security;

drop policy if exists institution_teachers_lecture on institution_teachers;
create policy institution_teachers_lecture on institution_teachers
  for select using (
    exists (
      select 1 from institutions i
       where i.id = institution_teachers.institution_id
         and i.owner_id = auth.uid()
    )
    or exists (
      select 1 from teachers t
       where t.id = institution_teachers.teacher_id
         and t.user_id = auth.uid()
    )
  );

drop policy if exists teacher_students_lecture on teacher_students;
create policy teacher_students_lecture on teacher_students
  for select using (
    -- Le professeur voit sa classe.
    exists (
      select 1 from teachers t
       where t.id = teacher_students.teacher_id
         and t.user_id = auth.uid()
    )
    -- L'eleve voit la ligne qui le concerne, et elle seule : il n'a pas a
    -- connaitre les numeros de ses camarades.
    or teacher_students.student_user_id = auth.uid()
    -- L'ecole voit les eleves des professeurs qu'elle emploie.
    or exists (
      select 1
        from institution_teachers it
        join institutions i on i.id = it.institution_id
       where it.teacher_id = teacher_students.teacher_id
         and it.status = 'ACTIVE'
         and i.owner_id = auth.uid()
    )
  );

comment on table institution_teachers is
  'Les professeurs d''un etablissement. ENDED plutot que supprime : la relation a existe.';
comment on table teacher_students is
  'Les eleves d''un professeur. INVITED tant que le compte n''existe pas : en Guinee il arrive apres.';
comment on constraint teacher_students_quelqu_un on teacher_students is
  'Un numero ou un compte : sans l''un des deux, la ligne ne designe personne.';


-- ---------------------------------------------------------------------
-- 0041_bande_annonce.sql
-- ---------------------------------------------------------------------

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


-- ---------------------------------------------------------------------
-- 0042_compteurs_video.sql
-- ---------------------------------------------------------------------

-- Les compteurs d'une video, et ce qui compte comme une vue (23/10).
--
-- --- Ce qu'une vue vaut, et pourquoi il fallait le decider ----------------
--
-- Le lot 6 promet « 1 000 vues = 10 000 GNF » a un cours public. Cette
-- phrase n'avait aucune definition : ni table, ni colonne, ni regle. Un fil
-- qui defile aurait fabrique une vue par vignette traversee, donc des francs
-- payes pour des videos que personne n'a regardees.
--
-- La decision du 23/10 : **au moins trente secondes, une vue par personne et
-- par jour**. Les trente secondes tiennent dans une contrainte, l'unicite
-- dans la cle primaire. Ni l'une ni l'autre n'est une convention qu'un appel
-- oublie peut contourner.
--
-- --- Pourquoi des colonnes, alors que 0036 avait choisi une vue ----------
--
-- La migration 0036 compte les ventes par une vue SQL, et ce choix reste bon
-- la : il y a quelques achats par cours, et `course_purchases` est fermee par
-- RLS — une vue appartenant au schema compte ce que l'appelant ne peut pas
-- lire.
--
-- Les vues d'un cours, elles, se comptent en milliers, et c'est le fil qui
-- les trie a chaque ouverture. Un `count(*)` sur des millions de lignes a
-- chaque defilement est la mauvaise forme ; un compteur l'est aussi, mais
-- seulement si on le laisse deriver — d'ou les declencheurs plus bas, qui le
-- tiennent a jour depuis la source plutot que depuis un appel.
--
-- Et `share_count` n'a pas de source : un partage quitte l'application. Il
-- n'y a rien a dedupliquer contre, et consigner qui a partage quoi a qui
-- serait une surveillance sans contrepartie.

alter table video_courses
  add column if not exists view_count integer not null default 0
    check (view_count >= 0),
  add column if not exists like_count integer not null default 0
    check (like_count >= 0),
  add column if not exists share_count integer not null default 0
    check (share_count >= 0),
  add column if not exists comment_count integer not null default 0
    check (comment_count >= 0);

comment on column video_courses.view_count is
  'Les vues comptees : au moins trente secondes, une par personne et par jour. Tenue par declencheur depuis course_views.';
comment on column video_courses.like_count is
  'Tenue par declencheur depuis course_likes, ou l''unicite est une cle primaire.';
comment on column video_courses.share_count is
  'Le seul compteur sans source : un partage quitte l''application, et on ne consigne pas qui partage a qui.';
comment on column video_courses.comment_count is
  'Les questions de tous les chapitres du cours, tenue par declencheur depuis course_comments.';

-- --- Une vue -------------------------------------------------------------
--
-- La cle primaire porte la regle : `(cours, personne, jour)`. Une deuxieme
-- lecture le meme jour ne leve pas, elle ne compte pas — c'est
-- `on conflict do nothing` cote appelant, et le compteur ne bouge pas.
--
-- Le jour est en UTC, et Conakry est sur UTC : la frontiere de journee de la
-- base est donc celle de la personne qui regarde. C'est une chance, pas une
-- approximation — le jour ou le produit servira un autre fuseau, cette ligne
-- devra changer et ce commentaire est la pour le dire.
create table if not exists course_views (
  course_id  text not null references video_courses (id) on delete cascade,
  viewer_id  uuid not null references profiles (id) on delete cascade,
  viewed_on  date not null default (now() at time zone 'UTC')::date,
  -- Combien de secondes ont ete lues quand la vue a ete comptee. Garde parce
  -- qu'un desaccord sur le paiement se tranche avec ce chiffre, pas avec une
  -- croyance sur ce que le client envoyait a l'epoque.
  seconds    integer not null check (seconds >= 30),
  created_at timestamptz not null default now(),
  primary key (course_id, viewer_id, viewed_on)
);

-- Le fil et la fiche demandent « combien de vues ce cours a-t-il eu », pas
-- « qu'a regarde cette personne ». L'index suit la question posee.
create index if not exists course_views_cours_idx
  on course_views (course_id, viewed_on);

-- --- Un j'aime -----------------------------------------------------------
--
-- Pas de colonne `active` ni de ligne gardee apres un retrait : un j'aime
-- retire est une ligne supprimee. Un drapeau aurait demande de penser a le
-- filtrer dans chaque compte, et un compte qui l'oublie ne leve rien.
create table if not exists course_likes (
  course_id  text not null references video_courses (id) on delete cascade,
  user_id    uuid not null references profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (course_id, user_id)
);

-- --- Qui voit quoi -------------------------------------------------------
--
-- Les deux tables disent ce qu'une personne regarde et ce qu'elle aime. Ce
-- sont souvent des enfants. Chacun ne lit donc que ses propres lignes, et
-- les totaux passent par les colonnes de `video_courses`, dont la vitrine est
-- deja publique (politique « cours : la vitrine est publique », 0007).
--
-- Un professeur ne voit pas qui a regarde son cours, et c'est voulu : il a
-- besoin du combien pour etre paye, pas du qui.
alter table course_views enable row level security;
alter table course_likes enable row level security;

create policy "vue : chacun les siennes" on course_views
  for select using (viewer_id = auth.uid());

create policy "j aime : chacun les siens" on course_likes
  for select using (user_id = auth.uid());

-- Aucune politique d'ecriture, ni sur l'une ni sur l'autre : tout passe par
-- le Worker.
--
-- Pour les vues, c'est la seule facon de tenir la regle — un client qui
-- insererait lui-meme choisirait son propre `seconds`, et la contrainte
-- `>= 30` ne garderait plus qu'un nombre, pas un fait.
--
-- Pour les j'aime, rien ne l'imposait : l'unicite tient dans la cle primaire
-- et `auth.uid()` dit qui retire. Mais un j'aime pose par le Worker et retire
-- par le client seraient deux chemins pour une bascule, et c'est le genre
-- d'asymetrie dont on decouvre les consequences six mois plus tard.

-- --- Les compteurs suivent leur source -----------------------------------
--
-- Un `update ... set x = x + 1` dans le Worker aurait suffi, puisqu'il est le
-- seul ecrivain. Il ne suffit pas pour ce qui arrive sans lui : un cours
-- supprime, un compte ferme, et les lignes partent en cascade sans qu'aucun
-- appel ne passe. Les compteurs resteraient alors au-dessus de leur source,
-- pour toujours, et personne ne le verrait — un nombre trop grand se lit
-- comme un succes.
--
-- Un declencheur compte ce qui est arrive, pas ce qu'on a pense a signaler.

create or replace function compter_vue() returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  update video_courses
     set view_count = view_count + 1
   where id = new.course_id;
  return new;
end;
$$;

create or replace function compter_j_aime() returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update video_courses
       set like_count = like_count + 1
     where id = new.course_id;
    return new;
  end if;
  -- `greatest` et non une soustraction nue : la contrainte `>= 0` ferait
  -- echouer la suppression d'un j'aime si le compteur avait deja derive, et
  -- le retrait serait alors impossible — on garderait un j'aime qu'on a
  -- demande a retirer.
  update video_courses
     set like_count = greatest(like_count - 1, 0)
   where id = old.course_id;
  return old;
end;
$$;

create or replace function compter_question() returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  cours text;
begin
  -- Les questions pendent d'un chapitre, pas du cours : `course_of_item`
  -- (0010) fait le chemin.
  cours := course_of_item(coalesce(new.item_id, old.item_id));
  if cours is null then
    return coalesce(new, old);
  end if;

  if tg_op = 'INSERT' then
    update video_courses
       set comment_count = comment_count + 1
     where id = cours;
    return new;
  end if;
  update video_courses
     set comment_count = greatest(comment_count - 1, 0)
   where id = cours;
  return old;
end;
$$;

-- --- Le partage, qui n'a pas de source ----------------------------------
--
-- Une fonction, et non un `update` depuis le Worker : l'increment doit etre
-- atomique. `share_count = share_count + 1` lu puis ecrit cote Worker
-- compterait un seul partage sur deux simultanes — la regle 4.3 des
-- conventions, et le genre de perte qu'on ne constate jamais parce que le
-- nombre monte quand meme.
--
-- Elle rend le total obtenu, ou NULL si le cours n'existe pas : le Worker
-- distingue ainsi un 404 d'un partage compte, sans une lecture de plus.
create or replace function compter_partage(cours text) returns integer
  language sql
  security definer
  set search_path = public
as $$
  update video_courses
     set share_count = share_count + 1
   where id = cours
  returning share_count;
$$;

-- La regle de 0037 : une fonction `security definer` se revoque d'abord, et
-- s'accorde ensuite.
--
-- Les trois compteurs de declencheur ne s'appellent jamais a la main — un
-- declencheur les execute avec les droits de leur proprietaire — donc
-- personne n'a besoin du droit d'execution.
--
-- `compter_partage`, lui, a UN appelant : le Worker, et lui seul. Ouverte,
-- elle laisserait n'importe qui gonfler le compteur de partages de
-- n'importe quel cours depuis le navigateur, avec la seule cle publique — et
-- ce compteur nourrit le classement.
revoke all on function compter_vue() from public;
revoke all on function compter_j_aime() from public;
revoke all on function compter_question() from public;
revoke all on function compter_partage(text) from public;
grant execute on function compter_partage(text) to service_role;

drop trigger if exists course_views_compte on course_views;
create trigger course_views_compte
  after insert on course_views
  for each row execute function compter_vue();

drop trigger if exists course_likes_compte on course_likes;
create trigger course_likes_compte
  after insert or delete on course_likes
  for each row execute function compter_j_aime();

drop trigger if exists course_comments_compte on course_comments;
create trigger course_comments_compte
  after insert or delete on course_comments
  for each row execute function compter_question();

-- --- Remettre les compteurs sur leur source ------------------------------
--
-- Les questions existent depuis la migration 0010 : les cours qui en portent
-- deja afficheraient zero. Ce bloc est idempotent, et c'est ce qui permet de
-- rejouer le fichier si un declencheur a manque quelque chose.
update video_courses v
   set comment_count = coalesce(q.n, 0)
  from (
    select course_of_item(c.item_id) as course_id, count(*)::integer as n
      from course_comments c
     group by course_of_item(c.item_id)
  ) q
 where q.course_id = v.id
   and v.comment_count <> coalesce(q.n, 0);

-- --- Le classement : la popularite en second rang ------------------------
--
-- La reserve du lot 6 se verifie d'elle-meme si on classe par vues : le
-- premier est vu parce qu'il est premier, donc il reste premier. Deux
-- garde-fous, et ils vivent dans le Worker parce que la pertinence (matiere,
-- classe, ce que la famille suit) n'est pas une colonne :
--
--   1. la popularite n'intervient qu'a egalite de pertinence ;
--   2. un cours de moins de sept jours entre en premiere page sans
--      compteurs — sinon un cours neuf n'a aucune facon d'obtenir sa
--      premiere vue.
--
-- Ici, seulement l'index qui rend ce tri possible sans parcourir la table.
create index if not exists video_courses_populaire_idx
  on video_courses (status, view_count desc, created_at desc)
  where status = 'PUBLISHED';


-- ---------------------------------------------------------------------
-- 0043_apercu_du_direct.sql
-- ---------------------------------------------------------------------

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


-- ---------------------------------------------------------------------
-- 0044_compteurs_fermes.sql
-- ---------------------------------------------------------------------

-- Les fonctions de la migration 0042 se ferment vraiment (24/10).
--
-- --- Ce qui a ete constate sur la base en service -------------------------
--
-- La migration 0042 ecrivait :
--
--     revoke all on function compter_partage(text) from public;
--     grant execute on function compter_partage(text) to service_role;
--
-- Sonde avec la **cle publique** — celle que tout visiteur recoit dans le
-- bundle du site — apres son application :
--
--     POST /rest/v1/rpc/compter_partage  ->  200, null
--
-- Elle repondait. N'importe qui pouvait donc gonfler le compteur de partages
-- de n'importe quel cours, et ce compteur nourrit le classement du catalogue.
--
-- --- Pourquoi `revoke from public` ne suffit pas -------------------------
--
-- Supabase accorde par defaut l'execution de toute fonction nouvelle du
-- schema `public` aux roles **nommes** `anon` et `authenticated`. Retirer le
-- droit de `PUBLIC` ne retire pas un droit accorde nominativement : ce sont
-- deux choses differentes, et la premiere n'implique pas la seconde.
--
-- La migration 0037 le savait et le faisait — ses sept fonctions sont
-- revoquees de `public`, de `anon` **et** de `authenticated`, et la sonde du
-- 24/10 confirme qu'elles sont bien fermees. 0042 citait ce precedent et n'en
-- a repris que la premiere ligne.
--
-- --- Les trois declencheurs aussi ----------------------------------------
--
-- `compter_vue`, `compter_j_aime` et `compter_question` sont des fonctions de
-- declencheur : appelees directement, Postgres refuse de lui-meme — « trigger
-- functions can only be called as triggers ». Elles ne sont donc pas une
-- faille.
--
-- On les ferme quand meme, parce que la regle doit etre sans exception pour
-- etre verifiable : `fonctions-fermees.test.ts` lit les migrations et exige
-- que toute fonction `security definer` soit revoquee des trois roles. Une
-- exception « sauf les declencheurs » demanderait de savoir lesquelles le
-- sont, et c'est exactement le genre de nuance qui laisse passer la suivante.

do $$
declare
  cible text;
  signatures text[] := array[
    -- Celle dont l'ouverture a ete constatee depuis le navigateur.
    'compter_partage(text)',
    -- Les trois declencheurs, par principe.
    'compter_vue()',
    'compter_j_aime()',
    'compter_question()'
  ];
begin
  foreach cible in array signatures loop
    -- `to_regprocedure` rend NULL pour une signature inconnue au lieu de
    -- lever : une migration 0042 non posee ne fait pas echouer ce fichier a
    -- mi-course, et il reste rejouable autant de fois qu'il le faut. C'est la
    -- lecon de 0037, qui s'etait arretee sur `crediter_points`.
    if to_regprocedure(cible) is null then
      raise notice 'absente, passee : %', cible;
      continue;
    end if;

    execute format('revoke all on function %s from public', cible);
    execute format('revoke all on function %s from anon', cible);
    execute format('revoke all on function %s from authenticated', cible);
  end loop;

  -- Le Worker, et lui seul. `compter_partage` a un appelant ; les trois
  -- autres n'en ont aucun — un declencheur les execute avec les droits de
  -- leur proprietaire, sans passer par un grant.
  if to_regprocedure('compter_partage(text)') is not null then
    execute 'grant execute on function compter_partage(text) to service_role';
  end if;
end $$;

-- --- Dix, et non quatre --------------------------------------------------
--
-- L'epreuve ecrite pour attraper mon oubli — `fonctions-fermees.test.ts` — en
-- a trouve **dix**. Les sept de 0037 sont bien fermees des trois roles, et la
-- sonde du 24/10 le confirme ; celles-ci sont nees apres, ou lui ont echappe.
--
-- La question de 0037, pour chacune : **qui l'appelle ?**
--
--     accorder_points_bienvenue    declencheur
--     accorder_points_checkpoint   declencheur
--     accorder_points_presence     declencheur
--     profiles_guard               declencheur
--     ai_cout_du_mois              le Worker, et lui seul
--     revenus_enseignant           le Worker, et lui seul
--     refuser_lot                  le Worker, et lui seul
--     claim_session_seat           le Worker, et lui seul
--     release_session_seat         le Worker, et lui seul
--     enregistrer_affichage        le Worker, et lui seul
--
-- Aucun client ne les appelle : les seules mentions dans le site et dans
-- l'application sont des commentaires et des epreuves qui lisent les
-- migrations. Les fermer ne casse donc aucun appelant existant.
--
-- --- Celles qui comptent vraiment ---------------------------------------
--
-- `claim_session_seat` et `release_session_seat` prennent une seance et une
-- place : ouvertes, on reserve ou on libere la place de quelqu'un d'autre sur
-- un cours paye. C'est la plus grave des dix.
--
-- `revenus_enseignant` rend ce qu'un professeur a gagne. `ai_cout_du_mois`
-- rend ce que l'assistant coute. `enregistrer_affichage` gonfle le compteur
-- qu'un etablissement achete. `refuser_lot` rend des points et remet un lot
-- en stock.
--
-- Les quatre declencheurs ne sont pas une faille : appeles directement,
-- Postgres refuse de lui-meme. Ils sont fermes pour que la regle reste sans
-- exception, donc verifiable.

do $$
declare
  cible text;
  -- Celles que le Worker appelle : revoquees, puis accordees a `service_role`.
  duWorker text[] := array[
    'ai_cout_du_mois()',
    'revenus_enseignant(text)',
    'refuser_lot(text, text)',
    'claim_session_seat(text)',
    'release_session_seat(text)',
    'enregistrer_affichage(text)'
  ];
  -- Celles qu'un declencheur execute : revoquees, et pas accordees.
  declencheurs text[] := array[
    'accorder_points_bienvenue()',
    'accorder_points_checkpoint()',
    'accorder_points_presence()',
    'profiles_guard()'
  ];
begin
  foreach cible in array duWorker || declencheurs loop
    if to_regprocedure(cible) is null then
      raise notice 'absente, passee : %', cible;
      continue;
    end if;
    execute format('revoke all on function %s from public', cible);
    execute format('revoke all on function %s from anon', cible);
    execute format('revoke all on function %s from authenticated', cible);
  end loop;

  foreach cible in array duWorker loop
    if to_regprocedure(cible) is not null then
      execute format('grant execute on function %s to service_role', cible);
    end if;
  end loop;
end $$;


-- ---------------------------------------------------------------------
-- 0045_aides_rls_search_path.sql
-- ---------------------------------------------------------------------

-- Les quatre aides de RLS fixent leur `search_path` (24/10).
--
-- --- Ce qui a ete constate ------------------------------------------------
--
-- `fonctions-fermees.test.ts`, ecrite le 24/10, lit toutes les fonctions
-- `security definer` du depot et verifie deux choses : qu'elles sont fermees a
-- la cle publique, et qu'elles fixent leur `search_path`.
--
-- Treize le fixent. Quatre non, et ce sont les plus appelees de toute la
-- base — celles que **chaque politique RLS** evalue :
--
--     current_role_is(text)
--     my_teacher_id()
--     my_institution_id()
--     my_parent_id()
--
-- Elles datent de la migration 0002, ecrite avant que la regle ne soit prise.
-- Toutes celles venues depuis la suivent ; ces quatre-la sont restees.
--
-- --- Ce que cela risque, exactement ---------------------------------------
--
-- Une fonction `security definer` sans `search_path` resout ses noms de table
-- dans le chemin de **l'appelant**. Qui peut creer un schema et le placer
-- devant `public` peut donc lui faire lire une table a lui, avec les droits
-- du proprietaire — ici, `my_teacher_id()` rendrait l'identifiant de son
-- choix, et toutes les politiques qui s'en servent ouvriraient.
--
-- Ce n'est pas une porte ouverte aujourd'hui : depuis Postgres 15, `CREATE`
-- sur le schema `public` n'est plus accorde a `PUBLIC`, et Supabase ne
-- l'accorde ni a `anon` ni a `authenticated`. Il faudrait donc d'abord
-- obtenir ce droit.
--
-- C'est une **defense en profondeur**, et c'est la raison de la poser : ces
-- quatre fonctions sont le pivot de tout le cloisonnement du produit. Le jour
-- ou un role gagnerait `CREATE` sur un schema — une extension, un outil
-- d'administration, une erreur de console — la base entiere s'ouvrirait, et
-- rien dans le depot ne l'aurait signale.
--
-- --- Pourquoi `create or replace`, et non `alter function` ---------------
--
-- `alter function ... set search_path` suffirait et serait plus court. On
-- reecrit le corps pour que le depot porte la declaration complete : une
-- migration qui modifie une fonction sans montrer ce qu'elle devient oblige a
-- remonter deux fichiers pour savoir ce qu'on execute.
--
-- Le corps est **identique** a celui de 0002, a la ligne de `search_path`
-- pres. `create or replace` garde l'oid, donc les politiques qui les appellent
-- continuent de fonctionner sans etre touchees.

create or replace function current_role_is(target text) returns boolean as $$
  select exists (
    select 1 from profiles
    where id = auth.uid() and role = target and not suspended
  );
$$ language sql stable security definer set search_path = public;

create or replace function my_teacher_id() returns text as $$
  select id from teachers where user_id = auth.uid();
$$ language sql stable security definer set search_path = public;

create or replace function my_institution_id() returns text as $$
  select id from institutions where owner_id = auth.uid();
$$ language sql stable security definer set search_path = public;

create or replace function my_parent_id() returns text as $$
  select id from parents where user_id = auth.uid();
$$ language sql stable security definer set search_path = public;

-- --- Elles restent OUVERTES, et elles doivent le rester -------------------
--
-- Aucun `revoke` ici, contrairement a 0037 et 0044. Ces quatre-la sont
-- evaluees **a l'interieur** des politiques, par le role qui interroge : les
-- revoquer fermerait la base a tout le monde.
--
-- Elles sont d'ailleurs sans danger, et c'est la raison qui compte : chacune
-- derive de `auth.uid()` et ne prend aucun identifiant de compte en argument.
-- On ne peut pas leur demander les donnees de quelqu'un d'autre.
--
-- `fonctions-fermees.test.ts` porte cette exemption avec sa raison, et
-- verifie qu'elle ne survit pas aux fonctions qu'elle nomme.


-- ---------------------------------------------------------------------
-- 0046_vitrine_ecole.sql
-- ---------------------------------------------------------------------

-- Ce qu'une ecole et un professeur voient de leur vitrine.
--
-- === Pourquoi cette migration ===========================================
--
-- Le tableau de bord d'un etablissement portait trois chiffres : postes
-- pourvus, en attente, cout mensuel. Retires le 25/10, et la raison est
-- juste : un directeur qui ouvre son application le matin sait ce que ses
-- contrats lui coutent — il les a signes.
--
-- Ce qu'il ne sait pas, c'est **si on le voit**. Cinq chiffres repondent a
-- cela, et deux n'existaient dans aucune table :
--
--   vues des mises en avant   `promotions.views`, posee par 0041
--   nouveaux professeurs      `work_contracts.created_at`, une requete
--   nouveaux eleves           `enrolment_requests`, une requete
--   vues du profil            RIEN
--   clics sur une mise en avant   RIEN
--
-- Et le meme manque cote professeur. Un professeur voit deja les vues de ses
-- cours — `video_courses.view_count`, posee par 0042 — mais **pas les
-- consultations de sa fiche**, qui sont pourtant ce qui precede une
-- reservation. Les deux comptent, et pas pour la meme raison : un cours vu
-- est un cours peut-etre achete, une fiche consultee est un professeur qu'on
-- hesite a contacter.
--
-- Les deux derniers arrivent ici. Et une bascule prive/public sur les mises
-- en avant, qui n'avait pas de colonne.
--
-- === Les trois regles arretees le 25/10 =================================
--
-- 1. **Une vue, une personne, un jour.** Comme `course_views` (0042) et
--    `promotion_views` (0041). La cle primaire porte la regle : une deuxieme
--    lecture le meme jour ne leve pas, elle ne compte pas.
--
-- 2. **Trente jours**, et non le mois civil, pour « nouveaux ». Un directeur
--    qui ouvre son application le 2 du mois verrait deux jours d'activite et
--    croirait que tout s'est arrete. Une fenetre glissante dit toujours la
--    meme duree.
--
-- 3. **Prive par defaut.** Un defaut qui publie se decouvre trop tard, et
--    une ecole qui partage un conseil de classe a ses parents n'a pas
--    demande que la ville entiere le lise.
--
-- Le jour est en UTC, et Conakry est sur UTC : la frontiere de journee de la
-- base est donc celle de la personne qui regarde. C'est une chance, pas une
-- approximation — le jour ou le produit servira un autre fuseau, ces lignes
-- devront changer, et ce commentaire est la pour le dire.

-- === 1. Prive ou public =================================================
--
-- `PRIVATE` par defaut, et c'est le seul defaut defendable : une colonne
-- ajoutee a `PUBLIC` publierait d'un coup toutes les mises en avant
-- existantes, sans que personne ne l'ait demande.
--
-- « Public » veut dire : visible par les eleves et les professeurs **hors
-- des relations de l'etablissement**. « Prive » ne veut donc pas dire
-- invisible — ca veut dire visible par ses professeurs sous contrat et les
-- familles dont un enfant y est inscrit. Le flux applique cette portee ;
-- cette colonne ne fait que la declarer.

alter table promotions
  add column if not exists visibility text not null default 'PRIVATE'
    check (visibility in ('PRIVATE', 'PUBLIC'));

comment on column promotions.visibility is
  'PRIVATE : visible par les professeurs sous contrat et les familles inscrites. PUBLIC : visible par tout le monde. Prive par defaut, parce qu''un defaut qui publie se decouvre trop tard.';

-- === 2. Les deux compteurs ==============================================
--
-- Des colonnes sur la ligne, tenues par declencheur, et non des `count(*)`
-- a la lecture. Trois raisons, les memes qu'en 0042 :
--
--   * le tableau de bord les lit a chaque ouverture, et un `count(*)` sur
--     une table qui grossit ralentit sans que personne ne sache pourquoi ;
--   * un declencheur compte **ce qui est arrive**, pas ce qu'un appelant a
--     pense a signaler — un chemin qui oublie l'incrementation laisserait le
--     compteur sous sa source, pour toujours ;
--   * et un nombre trop petit se lit comme « personne ne regarde », ce qui
--     est exactement le message qu'une ecole qui paie ne doit pas recevoir a
--     tort.

alter table institutions
  add column if not exists profile_view_count integer not null default 0
    check (profile_view_count >= 0);

comment on column institutions.profile_view_count is
  'Vues de la fiche publique : une par personne et par jour. Tenue par declencheur depuis institution_profile_views.';

alter table teachers
  add column if not exists profile_view_count integer not null default 0
    check (profile_view_count >= 0);

comment on column teachers.profile_view_count is
  'Vues de la fiche publique : une par personne et par jour. Tenue par declencheur depuis teacher_profile_views.';

alter table promotions
  add column if not exists click_count integer not null default 0
    check (click_count >= 0);

comment on column promotions.click_count is
  'Clics sur la mise en avant : une par personne et par jour. Un clic est l''ouverture de la fiche de l''etablissement depuis l''affiche — pas son affichage, que `views` compte deja.';

-- === 3. Les vues de la fiche ============================================
--
-- `viewer_id` n'est pas nullable, et c'est un choix qui coute : un visiteur
-- sans compte ne sera donc pas compte. L'alternative — une empreinte
-- d'appareil ou d'adresse — permettrait de compter plus, et obligerait a
-- conserver de quoi reconnaitre quelqu'un qui n'a rien demande.
--
-- Une ecole a besoin d'un ordre de grandeur pour savoir si sa mise en avant
-- sert. Elle n'a pas besoin qu'on pistes les anonymes pour l'obtenir.

create table if not exists institution_profile_views (
  institution_id text not null references institutions (id) on delete cascade,
  viewer_id      uuid not null references profiles (id) on delete cascade,
  viewed_on      date not null default (now() at time zone 'UTC')::date,
  created_at     timestamptz not null default now(),
  primary key (institution_id, viewer_id, viewed_on)
);

-- La question posee est « combien de vues cette ecole a-t-elle eu sur trente
-- jours », pas « qu'a regarde cette personne ». L'index suit la question.
create index if not exists institution_profile_views_ecole_idx
  on institution_profile_views (institution_id, viewed_on);

-- === 3 bis. Les vues de la fiche d'un professeur ========================
--
-- Deux tables et non une table polymorphe `(type, cible_id)`. La seconde
-- aurait l'air plus economique et ne pourrait porter **aucune cle
-- etrangere** : une ligne survivrait a la suppression de la fiche qu'elle
-- compte, et le compteur d'une autre pourrait l'heriter. Ce depot prefere
-- deux tables qui tiennent debout a une qui se maintient a la main.
--
-- Meme regle que pour l'etablissement : une personne, un jour, et aucun
-- visiteur anonyme — c'est la decision du 25/10, et elle se paie en chiffres
-- plus bas que la realite. C'est le bon sens du compromis : un professeur
-- veut savoir si on le regarde, pas qui passe devant sa porte.

create table if not exists teacher_profile_views (
  teacher_id text not null references teachers (id) on delete cascade,
  viewer_id  uuid not null references profiles (id) on delete cascade,
  viewed_on  date not null default (now() at time zone 'UTC')::date,
  created_at timestamptz not null default now(),
  primary key (teacher_id, viewer_id, viewed_on)
);

create index if not exists teacher_profile_views_prof_idx
  on teacher_profile_views (teacher_id, viewed_on);

-- === 4. Les clics sur une mise en avant =================================
--
-- Dedoublonne par personne et par jour, comme les vues. Sans cela, une
-- affiche ouverte cinq fois par la meme personne vaudrait cinq clics, et le
-- rapport d'une ecole mesurerait l'hesitation d'un parent plutot que
-- l'interet de cinq.
--
-- `promotion_id` et non `(promotion, institution)` : la promotion porte deja
-- son etablissement, et le repeter ici creerait deux sources pour un fait.

create table if not exists promotion_clicks (
  promotion_id text not null references promotions (id) on delete cascade,
  viewer_id    uuid not null references profiles (id) on delete cascade,
  clicked_on   date not null default (now() at time zone 'UTC')::date,
  created_at   timestamptz not null default now(),
  primary key (promotion_id, viewer_id, clicked_on)
);

create index if not exists promotion_clicks_promo_idx
  on promotion_clicks (promotion_id, clicked_on);

-- === 5. Qui voit quoi ===================================================
--
-- Les deux tables disent qui a regarde quelle ecole et qui a ouvert quelle
-- affiche. Ce sont souvent des enfants, ou leurs parents.
--
-- Chacun ne lit donc que ses propres lignes, et les totaux passent par les
-- colonnes compteurs. **Une ecole ne voit pas qui l'a regardee** : elle a
-- besoin du combien pour juger ce qu'elle achete, pas du qui — et le lui
-- donner ferait d'un produit scolaire un outil de fichage.
--
-- Meme raisonnement que 0042 pour `course_views` : « un professeur ne voit
-- pas qui a regarde son cours, et c'est voulu ».

alter table institution_profile_views enable row level security;
alter table teacher_profile_views enable row level security;
alter table promotion_clicks enable row level security;

create policy "vue de fiche : chacun les siennes" on institution_profile_views
  for select using (viewer_id = auth.uid());

create policy "vue de prof : chacun les siennes" on teacher_profile_views
  for select using (viewer_id = auth.uid());

create policy "clic : chacun les siens" on promotion_clicks
  for select using (viewer_id = auth.uid());

-- Aucune politique d'ecriture, ni sur l'une ni sur l'autre : tout passe par
-- le Worker, avec la cle de service.
--
-- Ce n'est pas une precaution de principe. La cle anonyme est publique par
-- construction — elle voyage dans l'APK et dans le bundle du site — donc une
-- politique d'insertion ouverte a `authenticated` laisserait n'importe qui
-- gonfler les chiffres d'une ecole, ou ceux d'une concurrente. Les compteurs
-- d'une fonction payante sont precisement ce qu'il ne faut pas laisser
-- ecrire au client.

-- === 6. Les trois fonctions d'enregistrement ============================
--
-- --- Pourquoi des fonctions et non des declencheurs -------------------
--
-- La premiere version de ce fichier posait deux declencheurs `after insert`
-- qui incrementaient le compteur. C'etait le motif de 0042, et il est faux
-- ici : `enregistrer_affichage` (0030) fait l'insertion **et**
-- l'incrementation dans la meme fonction, et rend `false` quand la ligne
-- existait deja.
--
-- Garder les deux motifs aurait compte **chaque vue deux fois** — une fois
-- par la fonction, une fois par le declencheur — et un compteur trop grand
-- se lit comme un succes. Personne ne l'aurait signale.
--
-- --- Pourquoi elles lisent `auth.uid()` -------------------------------
--
-- Aucune ne prend d'identifiant de compte en argument. C'est la garantie qui
-- compte : on ne peut pas leur demander d'enregistrer une vue au nom de
-- quelqu'un d'autre, donc une ecole ne peut pas se fabriquer des visiteurs,
-- ni en fabriquer a une concurrente.
--
-- C'est aussi pourquoi elles doivent rester appelables par `authenticated` :
-- la route les appelle sous le jeton du lecteur, et c'est ce jeton qui
-- designe le visiteur. Voir la section 8, qui corrige un defaut sur ce
-- point precis.

create or replace function enregistrer_vue_ecole(ecole text)
  returns boolean
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  moi     uuid := auth.uid();
  nouveau integer;
begin
  -- Un visiteur sans compte ne compte pas. Decide le 25/10 : l'alternative
  -- serait une empreinte d'appareil, qui compterait plus et obligerait a
  -- conserver de quoi reconnaitre quelqu'un qui n'a rien demande.
  if moi is null then
    return false;
  end if;

  insert into institution_profile_views (institution_id, viewer_id)
       values (ecole, moi)
  on conflict (institution_id, viewer_id, viewed_on) do nothing;

  get diagnostics nouveau = row_count;
  if nouveau = 0 then
    return false;
  end if;

  -- Atomique : `+ 1` et non une lecture suivie d'une ecriture. Deux
  -- telephones qui ouvrent la fiche en meme temps compteraient sinon pour un.
  update institutions
     set profile_view_count = profile_view_count + 1
   where id = ecole;

  return true;
end;
$$;

comment on function enregistrer_vue_ecole(text) is
  'Compte une vue de fiche par personne et par jour. Ne prend aucun identifiant de compte : le visiteur est auth.uid(), donc une ecole ne peut pas se fabriquer des visiteurs.';

create or replace function enregistrer_vue_prof(prof text)
  returns boolean
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  moi     uuid := auth.uid();
  nouveau integer;
begin
  if moi is null then
    return false;
  end if;

  insert into teacher_profile_views (teacher_id, viewer_id)
       values (prof, moi)
  on conflict (teacher_id, viewer_id, viewed_on) do nothing;

  get diagnostics nouveau = row_count;
  if nouveau = 0 then
    return false;
  end if;

  update teachers
     set profile_view_count = profile_view_count + 1
   where id = prof;

  return true;
end;
$$;

comment on function enregistrer_vue_prof(text) is
  'Compte une vue de fiche par personne et par jour. Un professeur voit combien on le consulte, jamais qui.';

create or replace function enregistrer_clic(promo text)
  returns boolean
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  moi     uuid := auth.uid();
  nouveau integer;
begin
  if moi is null then
    return false;
  end if;

  -- Une promotion qui n'est plus active ne se compte plus : meme regle que
  -- `enregistrer_affichage`. Sinon un ecran garde en memoire continuerait
  -- d'alimenter un chiffre deja facture.
  if not exists (
    select 1 from promotions p
     where p.id = promo and p.status = 'ACTIVE'
  ) then
    return false;
  end if;

  insert into promotion_clicks (promotion_id, viewer_id)
       values (promo, moi)
  on conflict (promotion_id, viewer_id, clicked_on) do nothing;

  get diagnostics nouveau = row_count;
  if nouveau = 0 then
    return false;
  end if;

  update promotions
     set click_count = click_count + 1, updated_at = now()
   where id = promo;

  return true;
end;
$$;

comment on function enregistrer_clic(text) is
  'Compte un clic par personne et par jour. Un clic est l''ouverture de la fiche depuis l''affiche, pas son affichage — que enregistrer_affichage compte deja.';

-- === 7. Elles restent appelables par le lecteur =========================
--
-- `revoke from public`, et **pas** de `anon` ni `authenticated`.
--
-- C'est l'inverse de ce que 0044 a fait aux autres, et la difference est
-- dans ce que la fonction accepte : celles de 0044 prennent un identifiant
-- en argument — `revenus_enseignant(text)`, `refuser_lot(text, text)` — donc
-- un navigateur pouvait leur demander les donnees de n'importe qui. Celles-ci
-- ne prennent **que la cible comptee** et lisent le visiteur dans
-- `auth.uid()` : le pire qu'un client puisse faire est de compter sa propre
-- visite, ce qui est exactement leur objet.
--
-- Le meme raisonnement que la liste `OUVERTES` de
-- `api/_lib/fonctions-fermees.test.ts` : « chacune derive son compte de
-- `auth.uid()` et ne prend aucun identifiant de compte en argument ».

revoke all on function enregistrer_vue_ecole(text) from public;
revoke all on function enregistrer_vue_prof(text) from public;
revoke all on function enregistrer_clic(text) from public;

-- `anon` aussi. Un appelant anonyme obtiendrait `auth.uid() = null` et la
-- fonction rendrait `false` sans rien ecrire : la revocation ne protege donc
-- rien de plus. Elle est la pour que la decision du 25/10 — « un visiteur
-- sans compte ne compte pas » — soit **ecrite deux fois**, dans la logique
-- et dans la permission. Le jour ou quelqu'un retire le garde-fou `if moi is
-- null`, la permission tient encore.
revoke all on function enregistrer_vue_ecole(text) from anon;
revoke all on function enregistrer_vue_prof(text) from anon;
revoke all on function enregistrer_clic(text) from anon;

grant execute on function enregistrer_vue_ecole(text) to authenticated;
grant execute on function enregistrer_vue_prof(text) to authenticated;
grant execute on function enregistrer_clic(text) to authenticated;

-- === 8. Un defaut vivant, corrige ici ===================================
--
-- `POST /promotions/:id/view` appelle `enregistrer_affichage` avec
-- `asUser(tokenOf(c))` — la cle anonyme plus le jeton du lecteur, donc le
-- role Postgres `authenticated`.
--
-- Or 0044 a revoque cette fonction de `authenticated` et ne l'a accordee
-- qu'a `service_role`. **Depuis que 0044 est posee, cette route renvoie
-- 500** : la fonction est inappelable par qui l'appelle.
--
-- Et l'accorder a `service_role` ne reparait rien : la fonction lit
-- `auth.uid()`, qui est nul sous la cle de service. Elle rendrait `false`
-- immediatement. **Elle etait devenue inutilisable par tout le monde.**
--
-- Le compteur « Affichages » est ce qu'une ecole achete. Il est reste a zero
-- sans qu'aucune epreuve ne le dise, parce qu'une epreuve qui lit du SQL ne
-- voit pas quel role appelle quelle fonction depuis TypeScript.
--
-- 0044 avait raison sur les treize autres et tort sur celle-la, pour une
-- raison qu'elle nommait elle-meme sans en tirer la consequence :
-- `enregistrer_affichage` **ne prend aucun identifiant de compte**. Elle
-- appartient a la meme famille que les trois ci-dessus.

grant execute on function enregistrer_affichage(text) to authenticated;

-- === 9. Et le meme defaut, trouve en ecrivant le precedent ==============
--
-- `POST /shop/items/:id/redeem` appelle `redeem_shop_item` avec
-- `asUser(tokenOf(c))`. 0037 l'avait revoquee de `authenticated` et accordee
-- au seul `service_role`, en la rangeant parmi les fonctions « du Worker,
-- et lui seul ».
--
-- Elle lit `auth.uid()` et rend immediatement si le compte est nul : sous la
-- cle de service elle ne fait donc rien non plus. **La boutique a points est
-- cassee depuis que 0037 est posee** — un eleve qui a gagne des points ne
-- peut pas les echanger, et l'ecran affiche « Echange impossible pour le
-- moment », ce qui se lit comme une panne passagere.
--
-- Deux fois le meme raisonnement, deux fois la meme erreur : « le Worker,
-- et lui seul » decrit **qui declenche l'appel**, pas **quel role Postgres
-- le porte**. Le Worker appelle sous le jeton du lecteur quand la fonction
-- a besoin de savoir qui lit — et c'est le cas de toutes celles qui lisent
-- `auth.uid()`.
--
-- `api/_lib/roles-appelants.test.ts` compare desormais les deux cotes, et
-- c'est la seule epreuve qui pouvait attraper ceci : les precedentes lisaient
-- soit le SQL, soit le TypeScript, jamais les deux ensemble.

grant execute on function redeem_shop_item(text) to authenticated;

-- === Ce qui reste cote serveur, et n'est pas ici ========================
--
-- Cette migration pose la place ; les routes la remplissent.
--
--   * `GET /promotions/feed` doit filtrer sur `visibility = 'PUBLIC'`, ou
--     servir une `PRIVATE` a quelqu'un qui est dans les relations de
--     l'ecole — professeur sous contrat, ou famille dont un enfant y est
--     inscrit. Sans ce filtre, la colonne ne protege rien.
--   * `POST /promotions` doit accepter la bascule, et refuser toute valeur
--     hors des deux.
--   * trois routes d'ecriture, sur le modele de `POST /promotions/:id/view` :
--     la vue d'une fiche d'ecole, la vue d'une fiche de professeur, et le
--     clic sur une affiche — chacune en `on conflict do nothing`, et chacune
--     refusant un appelant sans compte.
--   * `GET /teacher/stats` doit rendre les deux chiffres du professeur :
--     les vues de sa fiche (`teachers.profile_view_count`) et celles de ses
--     cours (la somme des `video_courses.view_count` qui lui appartiennent).
--     La somme se fait **cote serveur** : le telephone ne connait pas tous
--     ses cours, et un total calcule sur ce qu'il a en cache serait plus bas
--     que la realite — donc faux au detriment du professeur.
--   * `GET /institutions/:id/stats` doit rendre les cinq chiffres, les deux
--     « nouveaux » calcules sur **trente jours glissants** :
--       nouveaux professeurs  work_contracts, created_at >= now() - 30 jours
--       nouveaux eleves       enrolment_requests, status = 'ACCEPTED'
--                             et status_changed_at >= now() - 30 jours
--
-- Le dernier point merite une ligne : on compte les inscriptions
-- **acceptees**, pas les demandes recues. Une ecole qui lit « douze nouveaux
-- eleves » et n'en voit arriver que trois ne fait plus confiance au chiffre,
-- ni aux quatre autres.


-- ---------------------------------------------------------------------
-- 0047_devoirs_et_notes.sql
-- ---------------------------------------------------------------------

-- Les devoirs, les notes, et les exercices dans l'application (26/10).
--
-- =========================================================================
-- Ce qui n'existait pas, et la question qu'il fallait trancher d'abord
-- =========================================================================
--
-- Aucune note, aucun bulletin, aucune moyenne dans ce depot. Le produit tient
-- des **preuves de presence**, ce qui est autre chose.
--
-- Une note porte-t-elle sur un **cours**, sur une **matiere**, ou sur un
-- **devoir** ? Les trois donnent trois modeles, et un seul tient debout :
--
--   * sur un cours   — « Mathematiques, seance du 12 : 15 ». Une moyenne n'a
--                      aucun sens : les seances n'ont pas le meme bareme.
--   * sur une matiere — « Mathematiques : 15 ». C'est **deja** une moyenne, et
--                      on ne peut plus la refaire ni dire d'ou elle vient.
--   * sur un devoir   — « Devoir 3, sur 20 : 15 ». Le seul qui porte son
--                      **denominateur**, donc le seul qui permette une
--                      moyenne : 15/20 et 7/10 ne se moyennent correctement
--                      que si chacun sait sur combien il est.
--
-- D'ou `assignments` (le devoir, qui porte `max_score`) et
-- `assignment_grades` (la note, qui porte `score`). C'est le modele qui
-- contient les deux autres : un devoir appartient a une matiere, et
-- eventuellement a un cours.
--
-- =========================================================================
-- A qui une note est-elle attachee ? La vraie difficulte
-- =========================================================================
--
-- Ce produit porte **deux identites d'eleve**, et elles ne se touchent pas :
--
--   * `children` — l'enfant d'un parent. Aucun compte, aucun lien vers
--     `profiles` : verifie, la colonne n'existe pas. Sert aux seances en
--     direct et aux inscriptions scolaires.
--   * `teacher_students` — la liste d'un professeur. Un numero, et un
--     `student_user_id` rempli le jour ou ce numero s'inscrit.
--
-- Une note s'accroche a **`teacher_students`**, pour trois raisons :
--
--   1. C'est la seule liste qu'un professeur possede. Il ne peut pas designer
--      un `children` : `/live/sessions/:id/roster` ne lui donne qu'un prenom,
--      sans identifiant, et c'est une decision de confidentialite qu'on ne
--      defait pas pour une commodite de modele.
--   2. Elle marche **avant le compte**. Un professeur note « Mamadou Barry,
--      628… » le jour du devoir ; la note apparait le jour ou ce numero
--      s'inscrit. Exiger un compte d'abord ferait perdre le trimestre.
--   3. C'est l'ancre du groupe de classe (`chat_groups.kind = 'CLASSE'`,
--      `source_id` = l'identifiant du professeur), et c'est precisement la
--      que les exercices doivent etre partages.
--
-- **Et la porte de la famille, alors ?** C'est la meme. Pour un ecolier, le
-- numero inscrit dans `teacher_students` est celui du **parent** — c'est lui
-- qui a le telephone. `student_user_id` designe donc « le compte par lequel
-- cet eleve est joint » : le sien pour un universitaire, celui de son parent
-- pour un enfant. `student_name` dit de qui il s'agit, et c'est le nom que le
-- professeur a tape, donc celui que le parent reconnaitra.
--
-- Rien a inventer, et aucune table de liaison a maintenir.
--
-- =========================================================================
-- Ce qui est un bouchon, et ce qui ne l'est pas
-- =========================================================================
--
-- Demande le 25/10 : « visuel et placeholder a completer plus tard ». Donc
-- la **forme** d'un exercice est figee ici — deux types, `MATCH_CARDS` et
-- `MULTIPLE_CHOICE` — et son **contenu** vit dans un `jsonb` libre que les
-- ecrans afficheront en dur en attendant.
--
-- Ce qui n'est **pas** un bouchon : les notes, leurs baremes, qui les lit, et
-- le fait qu'une note deja donnee ne disparait jamais. Ces regles sont dans
-- la base, parce qu'une note est la seule donnee de ce produit qu'un enfant
-- va demander a revoir dans six mois.

-- --- Le devoir, et l'exercice ----------------------------------------------
--
-- Une seule table pour les deux, et `kind` les separe. Deux tables auraient
-- duplique le bareme, la matiere, le niveau et l'auteur — et un exercice
-- **est** note, donc il est un devoir qui porte en plus son contenu.

create table if not exists assignments (
  id            text primary key default gen_random_uuid()::text,
  teacher_id    text not null references teachers (id) on delete cascade,

  -- La matiere et la classe : facultatives, parce qu'un professeur de
  -- plusieurs matieres donne aussi des devoirs transversaux, et qu'un
  -- exercice partage dans un groupe n'a pas toujours un niveau unique.
  subject_id    text references subjects (id),
  level_id      text references levels (id),

  -- Borne : sans limite, un titre colle a la place d'une consigne passe dans
  -- toutes les listes et les deborde.
  title         text not null check (length(btrim(title)) between 1 and 120),
  instructions  text check (instructions is null or length(instructions) <= 2000),

  -- NOTE     : un devoir fait ailleurs, que le professeur note.
  -- EXERCISE : un exercice dans l'application, partage dans le groupe.
  kind          text not null default 'NOTE'
                check (kind in ('NOTE', 'EXERCISE')),

  -- La forme d'un exercice. Nulle pour un devoir ordinaire, obligatoire pour
  -- un exercice : un `EXERCISE` sans forme ne sait pas se dessiner, et
  -- l'ecran afficherait un cadre vide sans dire pourquoi.
  exercise_kind text
                check (exercise_kind is null
                       or exercise_kind in ('MATCH_CARDS', 'MULTIPLE_CHOICE')),

  -- Le contenu de l'exercice. Bouchon aujourd'hui, par demande explicite.
  content       jsonb not null default '{}'::jsonb,

  -- Le denominateur. C'est **la** colonne qui rend une moyenne possible, et
  -- la raison pour laquelle une note porte sur un devoir et non sur une
  -- matiere. Vingt par defaut, comme l'ecole guineenne.
  max_score     integer not null default 20 check (max_score between 1 and 100),

  due_at        timestamptz,
  created_at    timestamptz not null default now(),

  -- La forme suit le type, et c'est la base qui le tient. Un `EXERCISE` sans
  -- `exercise_kind` passerait les ecrans de creation d'aujourd'hui et
  -- casserait celui de demain.
  constraint assignments_forme_suit_le_type
    check ((kind = 'EXERCISE') = (exercise_kind is not null))
);

create index if not exists assignments_teacher_idx
  on assignments (teacher_id, created_at desc);

create index if not exists assignments_kind_idx
  on assignments (teacher_id, kind);

-- --- La note ---------------------------------------------------------------

create table if not exists assignment_grades (
  id            text primary key default gen_random_uuid()::text,
  assignment_id text not null references assignments (id) on delete cascade,

  -- L'eleve dans la liste du professeur. Voir l'en-tete : c'est l'ancre, et
  -- `student_user_id` de cette ligne est le compte qui lira la note.
  student_id    text not null references teacher_students (id) on delete cascade,

  -- `numeric` et non `float` : une note est un nombre qu'on additionne et
  -- qu'on divise, et un demi-point perdu en virgule flottante se retrouve
  -- dans une moyenne que quelqu'un contestera.
  score         numeric(5, 2) not null check (score >= 0),

  comment       text check (comment is null or length(comment) <= 500),
  graded_at     timestamptz not null default now(),

  -- Une note par eleve et par devoir. Sans cet index, corriger une note
  -- creerait une seconde ligne et la moyenne compterait les deux.
  unique (assignment_id, student_id)
);

create index if not exists assignment_grades_eleve_idx
  on assignment_grades (student_id, graded_at desc);

-- --- Le bareme est tenu par la base ----------------------------------------
--
-- `score <= max_score` traverse deux tables, donc aucun `check` ne peut le
-- dire : il faut un declencheur.
--
-- Pourquoi pas seulement dans la route : une note au-dessus de son bareme
-- (22/20) ne se voit pas dans une liste, et se voit dans une moyenne — ou
-- elle est deja melangee aux autres. On refuse a l'ecriture, une fois.

create or replace function note_dans_le_bareme() returns trigger as $$
declare
  bareme integer;
begin
  select max_score into bareme from assignments where id = new.assignment_id;
  if bareme is null then
    raise exception 'Devoir introuvable.';
  end if;
  if new.score > bareme then
    raise exception 'Note % au-dessus du bareme de %.', new.score, bareme;
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

drop trigger if exists assignment_grades_bareme on assignment_grades;

create trigger assignment_grades_bareme
  before insert or update of score, assignment_id on assignment_grades
  for each row execute function note_dans_le_bareme();

-- Fermee aux trois roles, comme toute fonction `security definer` de ce
-- depot. Elle n'a pas a etre appelable : Postgres verifie le droit
-- d'execution **a la creation du declencheur**, pas a chaque declenchement.
-- Le declencheur continue donc de tourner, et personne ne peut l'appeler a
-- la main depuis le navigateur.
--
-- Trois lignes et non `from public, anon, authenticated` : c'est la forme
-- que `fonctions-fermees.test.ts` reconnait role par role, et une forme
-- condensee le laisserait vert sur deux roles ouverts.
revoke all on function note_dans_le_bareme() from public;
revoke all on function note_dans_le_bareme() from anon;
revoke all on function note_dans_le_bareme() from authenticated;

-- --- Partager un exercice dans le groupe de la classe -----------------------
--
-- `chat_messages` ne portait que du texte. Une piece jointe typee plutot
-- qu'un marqueur dans le corps : un marqueur se recopie a la main, se
-- faute de frappe, et finit par afficher un exercice qui n'existe pas.

alter table chat_messages
  add column if not exists assignment_id text
  references assignments (id) on delete set null;

create index if not exists chat_messages_assignment_idx
  on chat_messages (assignment_id)
  where assignment_id is not null;

-- --- Qui lit quoi ----------------------------------------------------------

alter table assignments       enable row level security;
alter table assignment_grades enable row level security;

-- Le professeur qui l'a ecrit, et les eleves de sa liste.
--
-- Les eleves y compris `ENDED` : un exercice qu'on a fait reste consultable
-- apres avoir quitte la classe. Le fermer le jour du depart effacerait le
-- travail de quelqu'un pour une raison administrative.
create policy assignments_lecture on assignments
  for select to authenticated
  using (
    teacher_id = my_teacher_id()
    or exists (
      select 1
        from teacher_students s
       where s.teacher_id = assignments.teacher_id
         and s.student_user_id = auth.uid()
    )
  );

create policy assignments_ecriture on assignments
  for all to authenticated
  using (teacher_id = my_teacher_id())
  with check (teacher_id = my_teacher_id());

-- La note : son auteur, et le compte par lequel l'eleve est joint.
--
-- **Pas de condition de statut a la lecture.** Une note deja donnee
-- appartient a l'eleve. La cacher le jour ou il quitte la classe serait une
-- perte silencieuse — exactement la forme de defaut que ce depot passe son
-- temps a corriger.
create policy assignment_grades_lecture on assignment_grades
  for select to authenticated
  using (
    exists (
      select 1
        from assignments a
       where a.id = assignment_grades.assignment_id
         and a.teacher_id = my_teacher_id()
    )
    or exists (
      select 1
        from teacher_students s
       where s.id = assignment_grades.student_id
         and s.student_user_id = auth.uid()
    )
  );

-- A l'ecriture, en revanche, la relation doit etre **vivante** : on ne note
-- pas quelqu'un qui a quitte la classe, et on ne note pas un eleve qui n'est
-- pas le sien.
create policy assignment_grades_ecriture on assignment_grades
  for all to authenticated
  using (
    exists (
      select 1
        from assignments a
       where a.id = assignment_grades.assignment_id
         and a.teacher_id = my_teacher_id()
    )
  )
  with check (
    exists (
      select 1
        from assignments a
       where a.id = assignment_grades.assignment_id
         and a.teacher_id = my_teacher_id()
    )
    and exists (
      select 1
        from teacher_students s
       where s.id = assignment_grades.student_id
         and s.teacher_id = my_teacher_id()
         and s.status <> 'ENDED'
    )
  );

-- --- Les droits ------------------------------------------------------------
--
-- Le role `authenticated` ne recoit rien par defaut dans ce projet : sans ces
-- lignes, RLS est correct et chaque requete rend quand meme « permission
-- denied for table ». Deux migrations s'y sont trompees (0037, 0044), et
-- `roles-appelants.test.ts` existe pour ca.

grant select, insert, update, delete on assignments       to authenticated;
grant select, insert, update, delete on assignment_grades to authenticated;

-- === Ce qui reste cote serveur, et n'est pas ici ========================
--
-- Cette migration pose la place ; les routes la remplissent.
--
--   * `POST /assignments` — un devoir ou un exercice. Doit refuser un
--     `EXERCISE` sans `exerciseKind`, et refuser les deux valeurs hors des
--     deux prevues : la contrainte de la base le ferait, mais en rendant une
--     erreur Postgres qu'aucun ecran ne sait lire.
--   * `GET /assignments` — ceux du professeur appelant.
--   * `PUT /assignments/:id/grades` — les notes d'un devoir, en une fois.
--     Une note par eleve, en `on conflict (assignment_id, student_id) do
--     update` : corriger une note est le geste courant, pas l'exception.
--   * `GET /students/grades` — la porte de la famille. Les notes des eleves
--     joints par le compte appelant, groupees par eleve, **avec leur
--     bareme** : un ecran qui affiche « 15 » sans « /20 » ne dit rien.
--   * `POST /chat/groups/:id/messages` doit accepter un `assignmentId`
--     facultatif, et verifier que l'exercice appartient bien a l'auteur du
--     message. Sans ce controle, un professeur pourrait coller l'exercice
--     d'un autre dans son groupe.
--
-- La moyenne se calcule **cote serveur**, en `sum(score) / sum(max_score)` —
-- et non en moyenne des notes. La difference n'est pas academique : deux
-- devoirs, 10/20 et 5/10, donnent 50 % dans un cas et 41,7 % dans l'autre si
-- l'on moyenne les pourcentages a la legere. Le telephone ne la calcule pas,
-- parce qu'il ne connait pas tous les devoirs.
--
-- === La decision qui reste ouverte =====================================
--
-- **Une ecole voit-elle les notes de ses professeurs ?** Non aujourd'hui, et
-- c'est un choix par defaut, pas une conclusion. Le cas existe — un
-- professeur sous `work_contracts` avec un etablissement — et deux lectures
-- se defendent : l'ecole paie et suit sa classe, ou bien une note entre un
-- professeur et une famille ne la concerne pas. Le defaut est le plus
-- restrictif, parce que l'ouvrir plus tard est une migration et le refermer
-- est une fuite deja faite.


-- ---------------------------------------------------------------------
-- 0048_cours_publics_et_prives.sql
-- ---------------------------------------------------------------------

-- Un cours vidéo est public ou privé (26/10, lot 6).
--
-- =========================================================================
-- Ce que « privé » veut dire ici, et ce que ça ne veut pas dire
-- =========================================================================
--
-- Demandé : « les vidéos se rangent, les publiques d'abord, les privées
-- ensuite, verrouillées, sous un flou léger ».
--
-- Donc une vidéo privée **reste dans le catalogue**. Elle s'y voit, floutée et
-- verrouillée. Ce n'est pas une cachotterie : c'est un dispositif de
-- découverte — on voit qu'il existe davantage si l'on appartient quelque part.
--
-- `status = 'HIDDEN'` existe déjà et fait autre chose : il **retire** le cours
-- de la liste. Les deux notions sont orthogonales, et c'est pourquoi une
-- colonne de plus plutôt qu'une valeur de plus dans `status` :
--
--   status      | ce qui arrive
--   ------------|------------------------------------------------------------
--   DRAFT       | le professeur y travaille, personne ne le voit
--   PUBLISHED   | il est dans le catalogue
--   HIDDEN      | il en sort, sans être supprimé
--
--   visibility  | ce qui arrive, pour un cours PUBLISHED
--   ------------|------------------------------------------------------------
--   PUBLIC      | tout le monde peut l'acheter
--   PRIVATE     | listé pour tous, ouvrable seulement par ceux qui y ont droit
--
-- Entasser les deux dans `status` aurait donné six valeurs dont deux
-- combinaisons impossibles, et une requête qui en oublie une.
--
-- =========================================================================
-- PUBLIC par défaut — et c'est l'inverse de `promotions`
-- =========================================================================
--
-- `promotions.visibility` (migration 0046) est `PRIVATE` par défaut : une
-- annonce qu'une école écrit pour ses familles ne doit pas partir au monde
-- entier parce que quelqu'un a oublié de cocher une case.
--
-- Ici, **l'inverse**, et pour une raison dure : les cours déjà en base ont été
-- publiés pour être vendus. Les basculer en privé par défaut les retirerait
-- tous du catalogue — en silence, sans message d'erreur, sans qu'aucune
-- épreuve ne le voie, et le professeur découvrirait que son cours ne se vend
-- plus sans savoir depuis quand.
--
-- Le défaut d'une colonne ajoutée ne décide pas d'une politique : il décide de
-- ce qui arrive aux lignes qui existent déjà. Les deux se confondent souvent,
-- et c'est comme ça qu'on casse de la production avec un `alter table`.

alter table video_courses
  add column if not exists visibility text not null default 'PUBLIC'
  check (visibility in ('PUBLIC', 'PRIVATE'));

-- --- Pourquoi un index, et pourquoi sur ces deux colonnes -------------------
--
-- `/courses` ordonne **publiques d'abord, puis par date** : les deux colonnes
-- de l'ordre, dans l'ordre de l'ordre. Sans cet index, Postgres trie le
-- catalogue entier à chaque page.
--
-- `where status = 'PUBLISHED'` parce que la route ne lit que ceux-là : un
-- index partiel sur la seule population interrogée.
create index if not exists video_courses_vitrine_idx
  on video_courses (visibility, created_at desc)
  where status = 'PUBLISHED';

-- === Ce qui reste cote serveur, et n'est pas ici ========================
--
--   * `GET /courses` doit ordonner `visibility` puis `created_at`, et rendre
--     `locked` par cours. **Le curseur doit porter les deux** : un curseur
--     sur la seule date ferait apparaitre un cours prive de la page 1 avant
--     un cours public de la page 2, et l'ordre global serait faux sans que
--     rien ne le signale.
--   * `locked` se calcule cote serveur, jamais cote client : un telephone
--     qui decide seul s'il a le droit d'ouvrir une video n'est pas une
--     autorisation, c'est une suggestion.
--   * `POST /courses` et la mise a jour doivent accepter la bascule, et
--     refuser toute valeur hors des deux.
--
-- === Qui a le droit d'ouvrir un cours prive ? ============================
--
-- Trois cas tenus aujourd'hui :
--
--   1. **son professeur** — il l'a ecrit ;
--   2. **qui l'a achete** — un cours devenu prive apres un achat reste
--      ouvert. L'inverse serait reprendre ce qui a ete paye ;
--   3. **un eleve de sa classe** (`teacher_students`, statut vivant) — c'est
--      le sens de « prive » pour un professeur qui tient une classe.
--
-- Un quatrieme cas est demande par le lot 6 et **n'existe pas encore** : un
-- eleve d'une ecole qui a contracte une licence. La notion de licence
-- d'ecole n'est nulle part dans ce schema, et c'est l'un des trois points que
-- le lot 6 laisse ouverts. Tant qu'elle n'existe pas, un cours prive d'un
-- professeur sous contrat avec une ecole n'est **pas** ouvert aux eleves de
-- cette ecole, et il vaut mieux que ce soit ecrit ici que suppose ailleurs.


-- ---------------------------------------------------------------------
-- 0049_message_idempotent.sql
-- ---------------------------------------------------------------------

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


-- ---------------------------------------------------------------------
-- 0050_messages_en_delta.sql
-- ---------------------------------------------------------------------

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


-- ---------------------------------------------------------------------
-- 0051_memoire_documentaire.sql
-- ---------------------------------------------------------------------

-- La mémoire documentaire : pgvector, les tables, et rien de plus (27/10).
--
-- =========================================================================
-- Ce que cette migration fait, et ce qu'elle ne fait PAS
-- =========================================================================
--
-- Elle pose **la place** : l'extension, les deux tables, les contraintes qui
-- rendent l'ingestion honnête. Elle n'ingère rien, ne vectorise rien, et ne
-- crée **aucun index vectoriel** — les trois sont des décisions qui demandent
-- de voir les documents, et deux d'entre elles se prennent mal trop tôt.
--
-- L'assistant n'y touche pas encore. Posée maintenant parce qu'un schéma se
-- discute à froid, et qu'une table de corpus mal faite se découvre après
-- avoir payé la vectorisation.
--
-- =========================================================================
-- Item 1 — pgvector dans le Postgres existant, et la vraie raison
-- =========================================================================
--
-- Ce n'est pas « un service en moins ». C'est que **le filtre doit passer
-- avant la similarité** : un fragment de terminale n'a rien à faire dans une
-- réponse de collège. Dans une base vectorielle séparée, cela devient deux
-- allers-retours ou une duplication des métadonnées qui finira par diverger.
-- Ici, c'est un `where`.
--
-- --- La dimension : 768, et c'est une contrainte, pas un goût -------------
--
-- `gemini-embedding-001` sort **3072** par défaut, avec du Matryoshka qui
-- permet de tronquer ; Google recommande 3072, 1536 ou 768.
--
-- On prend 768 pour une raison dure : **pgvector plafonne les index HNSW et
-- IVFFlat à 2000 dimensions** sur le type `vector`. 3072 obligerait à passer
-- en `halfvec` dès le premier index, donc à choisir un compromis de précision
-- avant d'avoir mesuré quoi que ce soit. 768 garde les deux portes ouvertes
-- et divise le stockage par quatre.
--
-- --- Et la réserve qui n'est pas technique --------------------------------
--
-- Le plan gratuit de Supabase n'a **pas de sauvegarde**. Un corpus vectorisé
-- coûte de l'argent réel à refaire. Le texte des fragments est donc la valeur
-- à protéger ; le vecteur se recalcule. D'où `source_sha256` et
-- `content_sha256` : une réingestion ne repaie que ce qui a changé.

-- --- « extension "vector" is not available » (releve le 28/10) ----------
--
-- Si cette ligne echoue avec ce message, ce n'est PAS un probleme de droits
-- ni d'ecriture : Postgres ne trouve pas l'extension sur le serveur.
--
-- Sur Supabase, pgvector existe mais doit etre **active une fois par projet**,
-- depuis le tableau de bord : Database -> Extensions -> chercher « vector »
-- -> activer. Le tableau de bord la pose dans le schema `extensions`, qui est
-- la convention Supabase ; c'est pour cela que `with schema extensions` est
-- ecrit ici plutot que rien.
--
-- Si « vector » n'apparait meme pas dans la liste des extensions, le projet
-- tourne sur une version de Postgres trop ancienne et demande une mise a
-- niveau (Settings -> Infrastructure).
--
-- --- Ce que cet echec bloque, et ce qu'il ne bloque pas ------------------
--
-- Il bloque TOUTE cette migration : `documents` et `chunks` ne sont pas
-- creees. Mais **rien de ce qui est en service n'en depend** — verifie le
-- 28/10 : aucune route du Worker, aucun ecran des deux clients ne lit ces
-- tables. Seul `scripts/check-corpus.mjs` les interroge, et c'est une sonde.
--
-- Autrement dit : le corpus documentaire est une fondation pour le RAG a
-- venir, et son absence ne casse rien aujourd'hui. Il n'y a pas d'urgence.
create extension if not exists vector with schema extensions;

-- =========================================================================
-- Item 2 — les deux tables
-- =========================================================================

-- --- Le document, et sa licence ---------------------------------------------
--
-- `licence` est `not null` avec un `check`, et c'est **l'item 8 rendu
-- structurel** : « ne rien ingérer sans vérifier qu'on a le droit de s'en
-- servir ». Écrit comme une bonne intention dans un document, cela se perd ;
-- écrit comme une contrainte, on ne peut pas l'oublier.
--
-- Les quatre valeurs, et ce qu'elles veulent dire :
--
--   DOMAINE_PUBLIC  un programme officiel, une annale publiée par l'État
--   AUTORISE        l'ayant droit a donné son accord, par écrit
--   ACHETE          acquis avec un droit d'usage
--   INTERNE         produit par EduQuali
--
-- Il n'y a **pas** de valeur « à vérifier ». C'est voulu : une ligne qui
-- attend une vérification est une ligne qu'on oublie, et le corpus servirait
-- des réponses tirées d'un manuel qu'on n'a pas le droit de citer.

create table if not exists documents (
  id            text primary key default gen_random_uuid()::text,

  titre         text not null check (length(btrim(titre)) between 1 and 300),

  -- D'où il vient : « Programme officiel MEPU-A 2023 », « Annales BEPC 2019 ».
  -- Cité dans la réponse (item 6), donc lu par un professeur : il doit être
  -- écrit pour lui, pas pour la base.
  source        text not null check (length(btrim(source)) between 1 and 300),

  annee         integer check (annee is null or annee between 1950 and 2100),

  -- Combien de pages, pour que la citation puisse dire « page 42 sur 180 » —
  -- une page seule ne dit pas si la référence est plausible.
  pages         integer check (pages is null or pages > 0),

  licence       text not null
                check (licence in ('DOMAINE_PUBLIC', 'AUTORISE', 'ACHETE',
                                   'INTERNE')),

  -- Une note sur le droit : qui a donné l'accord, quand, par quel écrit.
  -- Facultative pour le domaine public, indispensable pour le reste — mais
  -- la base ne peut pas juger du contenu d'un texte, donc c'est une place,
  -- pas une garantie.
  licence_note  text check (licence_note is null
                            or length(licence_note) <= 1000),

  -- L'empreinte du fichier d'origine. **Unique** : relancer l'ingestion du
  -- même fichier ne crée pas un second document (item 7, « relançable sans
  -- doublon »).
  source_sha256 text not null unique check (length(source_sha256) = 64),

  created_at    timestamptz not null default now()
);

-- --- Le fragment ------------------------------------------------------------

create table if not exists chunks (
  id             text primary key default gen_random_uuid()::text,
  document_id    text not null references documents (id) on delete cascade,

  -- Sa place dans le document. Sert à relire un fragment avec son voisin
  -- quand une réponse en cite un au milieu d'un raisonnement.
  ordre          integer not null check (ordre >= 0),

  /*
   * Le chemin des titres : « Mathématiques › Terminale › Limites › Exercice 3 ».
   *
   * --- Deux usages, et le second est le moins évident ------------------
   *
   *   1. **la citation** (item 6) : un professeur doit pouvoir vérifier la
   *      source, et « page 42 » sans le chapitre ne se vérifie pas vite ;
   *   2. **la recherche** : ce chemin est préfixé au texte **avant de le
   *      vectoriser**. Ça coûte quelques jetons et c'est ce qui rend un
   *      fragment trouvable par une question qui nomme la matière — un
   *      énoncé d'exercice ne contient souvent pas le mot
   *      « mathématiques ».
   */
  heading_path   text check (heading_path is null
                             or length(heading_path) <= 500),

  page           integer check (page is null or page > 0),

  texte          text not null check (length(btrim(texte)) > 0),

  -- Le compte de jetons, mesuré à l'ingestion. Sert à dimensionner les lots
  -- d'embedding **par jetons et non par nombre de fragments** : trente
  -- fragments de cours et trente questions d'annales ne pèsent pas pareil.
  tokens         integer not null check (tokens > 0),

  -- L'empreinte du texte. L'idempotence de l'item 4 : le même texte n'est
  -- jamais repayé, même si le document est réingéré.
  content_sha256 text not null check (length(content_sha256) = 64),

  /*
   * Le niveau et la matière, **dénormalisés** depuis le document.
   *
   * L'item 5 demande que le filtre passe avant la similarité. Dénormalisés,
   * c'est un `where` sur une seule table et un seul index ; par jointure, le
   * planificateur hésite et l'index vectoriel ne sert plus à rien.
   *
   * Nullables, et c'est une question à trancher avec les documents : un
   * programme officiel a un niveau, une annale a niveau + matière + année, un
   * manuel peut couvrir plusieurs niveaux. Si « null » voulait dire
   * « s'applique à tout », un corpus majoritairement null annulerait le
   * filtre — donc la règle de recherche devra être « le niveau correspond »,
   * et non « correspond ou est absent ».
   */
  level_id       text references levels (id),
  subject_id     text references subjects (id),

  -- 768 : voir l'en-tête. `null` tant que le fragment n'est pas vectorisé, et
  -- c'est **la file d'attente de l'ingestion** (item 4) : la reprise vient du
  -- schéma, pas d'un fichier de reprise.
  embedding      vector(768),

  /*
   * Le modèle qui a produit ce vecteur. **La colonne la plus importante de
   * cette table**, et elle n'est dans aucun des neuf items.
   *
   * Ne jamais mélanger les vecteurs de deux modèles : la distance cosinus
   * entre deux espaces différents n'a aucun sens, et la recherche se dégrade
   * **silencieusement** — elle rend des résultats, simplement moins bons.
   * C'est la signature des pannes de ce dépôt : un échec qui ressemble à un
   * état normal.
   *
   * La recherche filtre donc **toujours** sur le modèle courant. Une
   * re-vectorisation à moitié faite coûte alors de l'exhaustivité, pas de la
   * justesse — et `check:corpus` la verra.
   */
  embedding_model text,
  embedded_at     timestamptz,

  unique (document_id, ordre),

  -- Un vecteur sans son modèle est un vecteur dont on ne sait rien. Les deux
  -- ensemble, ou aucun des deux.
  constraint chunks_vecteur_nomme
    check ((embedding is null) = (embedding_model is null))
);

-- --- Les index, et celui qu'on NE crée PAS ----------------------------------
--
-- Le filtre d'abord : c'est lui qui s'exécute en premier (item 5).
create index if not exists chunks_portee_idx
  on chunks (level_id, subject_id)
  where embedding is not null;

-- La file d'ingestion : les fragments qui attendent leur vecteur.
create index if not exists chunks_a_vectoriser_idx
  on chunks (document_id, ordre)
  where embedding is null;

-- **Aucun index vectoriel**, et c'est une décision.
--
-- Un balayage exact sur quelques milliers de vecteurs se compte en
-- millisecondes. Et surtout : **IVFFlat construit sur une table petite ou
-- vide donne une mauvaise exhaustivité sans le dire** — il partitionne sur ce
-- qu'il voit, et ce qu'il voit n'est pas le corpus final. C'est exactement la
-- forme de panne que ce dépôt produit le plus souvent.
--
-- On l'ajoutera le jour où une mesure le réclame :
--
--   create index on chunks using hnsw (embedding vector_cosine_ops);
--
-- HNSW et non IVFFlat : il ne demande pas de données d'entraînement, donc il
-- ne peut pas se tromper sur un corpus qui grandit.

-- --- Qui lit le corpus ------------------------------------------------------
--
-- Personne, pour l'instant — et c'est le bon défaut.
--
-- Le corpus sera lu par le serveur sous la clé de service, au moment de
-- composer une réponse. Aucun client n'a de raison de parcourir des
-- fragments : ce serait exporter le corpus, et une partie est sous licence.
--
-- RLS active, aucune politique : tout est fermé sauf à la clé de service. La
-- route de recherche viendra avec sa propre fonction, qui citera ses sources.

alter table documents enable row level security;
alter table chunks    enable row level security;

-- === Items 3 et 4 : ce qui N'EST PAS ici, et pourquoi ====================
--
-- **Item 3 — le découpage.** Il ne se decide pas avant d'avoir lu les
-- documents, et c'est l'ordre que le proprietaire a propose. Ce que la base
-- fixe deja : un fragment porte son `heading_path`, son `ordre`, sa `page` et
-- son compte de jetons — donc n'importe quelle strategie de decoupage peut
-- s'y ranger.
--
-- Le cadre arrete, qui ne depend pas des documents :
--
--   * **la structure d'abord, la taille ensuite.** On coupe sur les titres,
--     puis on empile les sections jusqu'a un budget. Jamais au milieu d'un
--     enonce ;
--   * **500-800 jetons est un budget pour un cours, pas pour une annale.**
--     La, l'unite naturelle est la question avec son corrige, qui peut faire
--     80 jetons. Une fenetre fixe collerait trois exercices sans rapport ou
--     couperait un enonce en deux ;
--   * **recouvrement de 10-15 %, et aucun en traversant un titre.** Un
--     recouvrement qui enjambe deux chapitres pollue la recherche.
--
-- Ce qu'il faudra regarder dans les documents : y a-t-il des titres, ou est-ce
-- de l'OCR a plat ? les exercices sont-ils numerotes ? les corriges sont-ils
-- dans le meme fichier ? quelle est la convention de pagination — parce que
-- l'item 6 promet une citation verifiable, et une citation fausse est pire
-- qu'aucune citation.
--
-- **Item 4 — les vecteurs.** Le script d'ingestion viendra avec le decoupage.
-- Ce que la base garantit deja :
--
--   * la **reprise** est une consequence du schema : `where embedding is
--     null`. Pas de fichier de reprise a tenir a jour ;
--   * l'**idempotence** par `content_sha256` : le meme texte n'est jamais
--     repaye ;
--   * les **lots par jetons** sont dimensionnables grace a `chunks.tokens` ;
--   * `task_type` **asymetrique** cote appel : `RETRIEVAL_DOCUMENT` pour les
--     fragments, `RETRIEVAL_QUERY` pour la question. C'est le detail que tout
--     le monde saute, et il coute de l'exhaustivite — l'asymetrie est
--     l'interet meme des types de tache. A confirmer sur la documentation de
--     Google avant d'ecrire l'appel.
--
-- === Le garde qui manque a la liste des neuf ============================
--
-- **Un corpus a moitie vectorise repond quand meme**, a partir de la moitie
-- des documents, sans rien signaler : les fragments sans vecteur sont
-- simplement invisibles a la recherche. C'est la panne la plus probable de
-- cette fonctionnalite, et la plus silencieuse.
--
-- D'ou `npm run check:corpus`, qui dit « n fragments, m sans vecteur, k
-- modeles distincts » — et refuse le feu vert si k > 1.


-- ---------------------------------------------------------------------
-- 0052_cours_construits.sql
-- ---------------------------------------------------------------------

-- Les cours construits par l'assistant : une colonne, et pas une table (27/10).
--
-- =========================================================================
-- Ce que j'ai failli faire, et ce que la sonde a attrapé
-- =========================================================================
--
-- La première version de ce fichier créait une table `ai_courses`. **Elle
-- existe depuis la migration 0006**, avec exactement les bonnes colonnes :
-- `course_json`, `docx_path`, `xlsx_path`, `demo`, versionnée par
-- `unique (course_id, version)`. Et 0007 y a posé RLS et la politique
-- « cours IA : les siens ».
--
-- Le stockage était donc **déjà là depuis des semaines, et rien n'écrivait
-- dedans** : le téléphone gardait ses cours dans sa table Drift, et la table
-- serveur — créée pour la parité de synchronisation — est restée vide.
--
-- Mon `create table if not exists` n'aurait rien fait. Pas d'erreur, pas de
-- message : la table serait restée celle de 0006, mes routes auraient lu une
-- colonne `course` qui n'existe pas, et `GET /ai/courses` aurait rendu 500 sur
-- une route qui a l'air correcte.
--
-- `check:jointures` l'a vu — `42703`, « column ai_courses.course does not
-- exist », et non `PGRST205`, « table not found ». C'est cette différence de
-- code d'erreur qui a mis la puce à l'oreille.
--
-- =========================================================================
-- Ce qui manque donc vraiment : une colonne
-- =========================================================================
--
-- `model` : quel modèle a produit ce cours, et `null` pour un cours construit
-- sur l'appareil.
--
-- --- Pourquoi la colonne, et pas seulement `ai_usage` -------------------
--
-- `ai_usage` journalise les appels : combien, quand, combien ça a coûté. Il ne
-- dit pas **quel cours** est sorti de quel modèle.
--
-- Et c'est ce qu'il faut savoir le jour où l'on change de modèle : les cours
-- d'avant ne se comparent pas à ceux d'après, et un professeur qui trouve le
-- nouveau moins bon a besoin qu'on puisse le vérifier. Sans cette colonne, la
-- réponse serait « on ne sait pas ».

alter table ai_courses
  add column if not exists model text
  check (model is null or length(model) between 3 and 80);

-- --- L'index qui manquait pour revenir en arrière ---------------------------
--
-- 0006 a posé `(owner_id, created_at desc)` : la liste d'un atelier. Il n'y a
-- rien pour « les versions de ce cours », qui est la lecture de
-- `POST /ai/course/:id/improve` — elle demande la dernière version avant de
-- construire la suivante.
--
-- Sans index, Postgres balaie tous les cours du compte pour en trouver un.
-- Invisible à dix cours, mesurable à deux cents.
create index if not exists ai_courses_versions_idx
  on ai_courses (course_id, version desc);

-- === Ce qui reste cote serveur, et n'est pas ici ========================
--
--   * `POST /ai/course/outline` — le plan, avec `responseSchema`. **Rien n'est
--     stocke** : un plan refuse ne doit rien laisser derriere lui.
--   * `POST /ai/course/build` — le cours, stocke en version 1.
--   * `POST /ai/course/:courseId/improve` — relit la derniere version,
--     demande la revision, stocke en version suivante. **Jamais un `update`**
--     : un professeur doit pouvoir revenir, parce qu'une amelioration peut
--     enlever l'exemple qui marchait bien en classe.
--   * `GET /ai/courses` et `GET /ai/courses/:courseId`.
--
-- Les trois premieres passent par **les memes gardes que `/ai/chat`** : le
-- plafond mensuel en dollars, la limite du jour, et le journal `ai_usage`. Ce
-- n'est pas negociable — un cours coute plusieurs centaines de fois un
-- message de chat, et une route qui sauterait le plafond laisserait un seul
-- professeur consommer le mois.
--
-- === L'ecriture passe par la cle de service, et c'est voulu =============
--
-- La politique de 0007 est `for all` : le client **pourrait** inserer. Les
-- routes ne s'en servent pas, et ecrivent sous la cle de service.
--
-- La raison : une insertion directe rangerait du contenu dans la table **sans
-- qu'un seul appel soit paye**. Le journal d'usage deviendrait faux a la
-- baisse, donc le plafond de depense aussi — et le plafond est la seule chose
-- qui protege la facture.
--
-- La politique reste `for all` parce que la restreindre casserait la montee
-- de synchronisation si elle arrive un jour. Mais aucune route n'y ecrit en
-- tant qu'usager, et `cours-construits.test.ts` le garde.
--
-- === Ce que le serveur NE fait pas, et pourquoi =========================
--
-- **Il ne fabrique pas les fichiers Word et Excel.** `docx_path` et
-- `xlsx_path` existent depuis 0006 et restent nuls cote serveur.
--
-- La feuille de route le demandait (§5 : « le serveur fabrique le fichier »),
-- et c'est un ecart assume. La raison n'est pas la difficulte : un `.docx` est
-- une archive de XML, et un Worker sait la produire.
--
-- La raison est qu'il existe **un** moteur de rendu dans tout le produit —
-- `course_docx.dart` et `course_xlsx.dart` sur le telephone — et qu'il
-- fonctionne, hors reseau. En ecrire un second en TypeScript ferait **deux
-- mises en page qui divergent**, et c'est exactement la panne que ce depot
-- connait le mieux : le taux de commission vivait a quatre endroits qui ne se
-- parlaient pas.
--
-- Le contenu est la verite, le fichier est une vue. Le serveur garde la
-- verite ; le client rend la vue.
--
-- Le jour ou le site devra exporter un cours en Word, la bonne reponse sera
-- de **deplacer** le moteur, pas de le dupliquer.


-- ---------------------------------------------------------------------
-- 0053_numero_deja_pris.sql
-- ---------------------------------------------------------------------

-- Un numero deja inscrit se dit a la premiere page, pas a la derniere.
--
-- --- Ce que cette migration rend possible --------------------------------
--
-- Le refus existait deja, mais **a la fin** : `messageInscription` traduit le
-- « already registered » de Supabase en « Ce numero a deja un compte ». Pour
-- l'entendre, il fallait traverser treize ecrans, choisir ses matieres, ses
-- classes, ses creneaux, deposer son diplome — puis apprendre qu'on avait
-- deja un compte depuis le debut.
--
-- La demande du 28/10 veut ce refus **sur la page du numero**, qui est la
-- premiere.
--
-- --- Pourquoi une table de comptage, et pas un simple select -------------
--
-- Repondre « ce numero a-t-il un compte ? » est, par construction, un oracle
-- d'enumeration : qui veut savoir si un numero guineen donne est inscrit n'a
-- qu'a demander. Les numeros tiennent en neuf chiffres dont les deux premiers
-- sont contraints par l'operateur — l'espace est petit.
--
-- On ne peut pas supprimer l'oracle sans supprimer la fonctionnalite. On en
-- limite donc le **debit**, et c'est la seule protection honnete :
--
--   * le client n'interroge jamais `profiles` — il n'en a pas le droit, RLS
--     s'y oppose — mais une route du Worker, avec la cle de service ;
--   * cette route compte les demandes par empreinte d'appelant, et refuse
--     au-dela de `LIMITE` par fenetre.
--
-- Un balayage des cent millions de numeros guineens demanderait alors des
-- annees au lieu d'un apres-midi. Ce n'est pas une barriere absolue ; c'est
-- la difference entre « faisable » et « pas la peine ».
--
-- --- Pourquoi l'empreinte, et pas l'adresse IP ---------------------------
--
-- Une adresse IP est une donnee personnelle, et nous n'avons aucun besoin de
-- la lire. Le Worker en pose un HMAC tronque : il peut toujours reconnaitre
-- deux demandes du meme appelant, et personne ne peut remonter a l'appelant a
-- partir de cette table. Un simple SHA-256 ne suffirait pas — l'espace des
-- adresses IPv4 se parcourt en entier en quelques minutes.

create table if not exists verifications_numero (
  -- HMAC tronque de l'appelant, pose par le Worker. Jamais une IP en clair.
  empreinte   text        primary key,
  n           integer     not null default 0,
  -- Le debut de la fenetre courante, et non la derniere demande : c'est elle
  -- qu'on compare pour savoir si le compteur doit repartir de un.
  fenetre     timestamptz not null default now()
);

comment on table verifications_numero is
  'Debit des verifications « ce numero a-t-il un compte ? ». Une ligne par '
  'appelant, identifie par un HMAC tronque — jamais une adresse IP en clair.';

-- Le menage du cron : les lignes d'hier ne servent plus a rien.
create index if not exists verifications_numero_fenetre_idx
  on verifications_numero (fenetre);

/*
 * Compte une tentative et rend le total de la fenetre.
 *
 * --- Pourquoi une fonction, et pas un `select` puis un `update` ----------
 *
 * Lire puis ecrire laisse passer deux demandes simultanees au meme compteur :
 * les deux lisent 9, les deux ecrivent 10, et la onzieme passe. Sur un
 * limiteur de debit, cette course est precisement ce qu'un attaquant
 * provoque — il n'envoie pas ses demandes une par une.
 *
 * `insert ... on conflict do update` est **une seule instruction**, donc
 * atomique : la ligne est verrouillee entre la lecture et l'ecriture.
 *
 * La fenetre est glissante par blocs : au-dela de `p_fenetre_secondes`, le
 * compteur repart de un et la fenetre recommence maintenant. Plus simple
 * qu'une vraie fenetre glissante, et suffisant — la difference se compte en
 * quelques appels au changement de bloc.
 */
create or replace function compter_verification(
  p_empreinte        text,
  p_fenetre_secondes integer
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n integer;
begin
  insert into verifications_numero as v (empreinte, n, fenetre)
  values (p_empreinte, 1, now())
  on conflict (empreinte) do update
    set n = case
              when v.fenetre < now() - make_interval(secs => p_fenetre_secondes)
              then 1
              else v.n + 1
            end,
        fenetre = case
                    when v.fenetre < now() - make_interval(secs => p_fenetre_secondes)
                    then now()
                    else v.fenetre
                  end
  returning v.n into v_n;

  return v_n;
end;
$$;

comment on function compter_verification(text, integer) is
  'Compte une verification de numero et rend le total de la fenetre. '
  'Atomique : lire puis ecrire laisserait passer les demandes simultanees, '
  'qui sont exactement celles d''un balayage.';

/*
 * Fermee a la cle publique, aux trois roles.
 *
 * `revoke ... from public` ne suffit pas : Supabase accorde l'execution de
 * toute fonction nouvelle du schema `public` aux roles **nommes** `anon` et
 * `authenticated`, et retirer un droit de PUBLIC ne retire pas un droit
 * accorde nominativement. La migration 0042 l'a appris, et
 * `fonctions-fermees.test.ts` garde la lecon.
 *
 * Ici la consequence serait directe : un client qui appellerait lui-meme
 * `compter_verification` pourrait gonfler le compteur de n'importe quelle
 * empreinte — donc faire refuser les verifications d'un autre — ou, en
 * s'arretant avant la limite, ne jamais declencher la sienne.
 */
revoke all on function compter_verification(text, integer) from public;
revoke all on function compter_verification(text, integer) from anon;
revoke all on function compter_verification(text, integer) from authenticated;

/*
 * Ce numero a-t-il deja un compte ?
 *
 * --- Pourquoi une fonction, et pas un `where phone = ...` ----------------
 *
 * Parce que `profiles.phone` N'A PAS UNE SEULE FORME. Mesure sur la base le
 * 28/10, sur 55 profils, sept motifs differents :
 *
 *     +############   (13 car.)   <- la majorite : « +224 » et neuf chiffres
 *     ############    (12 car.)
 *     ###########     (11 car.)
 *     ##########      (10 car.)
 *     #########       ( 9 car.)   <- la forme nationale attendue
 *     #####           ( 5 car.)   <- impossible : une donnee de demonstration
 *     ####            ( 4 car.)   <- idem
 *
 * Une comparaison exacte au numero national aurait donc repondu « libre »
 * pour l'immense majorite des comptes existants. La fonctionnalite aurait eu
 * l'air de marcher — aucune erreur, aucun message — et n'aurait bloque
 * personne. C'est la forme de panne que ce depot produit le plus, et elle a
 * ete trouvee en interrogeant la base, pas en relisant le code.
 *
 * On compare donc sur les **neuf derniers chiffres**, indicatif et separateurs
 * retires. C'est la meme regle que `numeroNational` cote clients, et c'est ce
 * qui fait qu'une personne a un seul compte quelle que soit la facon dont
 * elle tape son numero.
 *
 * --- Le garde sur la longueur -------------------------------------------
 *
 * `length(chiffres) >= 9` ecarte les valeurs a quatre et cinq caracteres.
 * Sans lui, `right('1234', 9)` rend `'1234'` — qui ne vaut aucun numero
 * national, donc le resultat serait le meme aujourd'hui. Le garde est la
 * pour le jour ou quelqu'un comparerait autrement, et pour dire que ces
 * valeurs sont connues et volontairement ignorees.
 *
 * --- Le cout -------------------------------------------------------------
 *
 * Un balayage de la table : `regexp_replace` sur chaque ligne ne peut pas
 * utiliser d'index. A l'echelle de ce produit c'est sans consequence, et la
 * route est de toute facon limitee en debit. Une colonne generee avec un
 * index unique serait le remede durable — elle demande d'abord de nettoyer
 * les valeurs a quatre et cinq caracteres, qui s'y heurteraient.
 */
create or replace function numero_a_un_compte(p_national text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from profiles
    where length(regexp_replace(phone, '\D', '', 'g')) >= 9
      and right(regexp_replace(phone, '\D', '', 'g'), 9) = p_national
  );
$$;

comment on function numero_a_un_compte(text) is
  'Vrai si un profil porte ce numero national. Compare les neuf derniers '
  'chiffres : la colonne `phone` porte sept formes differentes, et une '
  'egalite exacte repondrait « libre » pour presque tout le monde.';

-- Fermee aux trois roles, pour la meme raison que `compter_verification` :
-- ouverte, elle rendrait le limiteur de debit inutile, puisqu'on pourrait
-- poser la question directement a PostgREST sans passer par le Worker.
revoke all on function numero_a_un_compte(text) from public;
revoke all on function numero_a_un_compte(text) from anon;
revoke all on function numero_a_un_compte(text) from authenticated;

/*
 * Aucune politique sur la table, et c'est le refus par defaut.
 *
 * RLS active sans aucune politique veut dire « personne, sauf la cle de
 * service ». C'est exactement ce qu'on veut : cette table ne regarde ni un
 * utilisateur ni un professeur, elle ne regarde que le Worker.
 */
alter table verifications_numero enable row level security;


-- ---------------------------------------------------------------------
-- 0054_un_seul_numero.sql
-- ---------------------------------------------------------------------

-- Un numero, une forme : neuf chiffres.
--
-- --- Ce que la colonne portait avant -------------------------------------
--
-- Mesure sur la base le 28/10, sur 55 profils. `profiles.phone` portait SEPT
-- motifs differents :
--
--     +############   13 car.   <- la majorite (« +224 » et neuf chiffres)
--     ############    12 car.
--     ###########     11 car.
--     ##########      10 car.
--     #########        9 car.   <- la forme attendue
--     #####            5 car.   <- impossible
--     ####             4 car.   <- impossible
--
-- Ce n'est pas un probleme d'esthetique. La meme personne pouvait obtenir
-- DEUX COMPTES selon la facon dont elle tapait son numero — avec l'indicatif
-- ici, sans la-bas — et c'est exactement le defaut que
-- `shared/identite/numeros.json` existe pour empecher. Aucune verification
-- « ce numero a-t-il deja un compte ? » ne peut rattraper cela si la colonne
-- elle-meme ment.
--
-- --- Pourquoi la contrainte, et pas seulement le code --------------------
--
-- Les deux ecritures du code sont corrigees le meme jour (`/account/provision`
-- et le `register` du site). Mais une regle qui ne vit que dans le code se
-- reperd : il a suffi d'un `phone: input.phone` pour produire ce desordre,
-- et rien ne l'a signale pendant des semaines.
--
-- Ecrite comme contrainte, elle ne peut plus etre oubliee — et une insertion
-- fautive echoue bruyamment au lieu de polluer la colonne en silence.

-- =========================================================================
-- 1. Ranger ce qui peut l'etre
-- =========================================================================
--
-- 44 lignes sur 55 se normalisent sans ambiguite : on retire tout ce qui
-- n'est pas un chiffre, puis l'indicatif « 224 » quand il reste plus de neuf
-- chiffres.
--
-- VERIFIE AVANT D'ECRIRE : cette normalisation ne cree AUCUN doublon. Deux
-- sondes en lecture seule l'ont confirme — zero doublon sur la valeur brute,
-- zero apres normalisation. Sans cette verification, l'index unique plus bas
-- aurait fait echouer la migration entiere.
update profiles
set phone = case
              when length(regexp_replace(phone, '\D', '', 'g')) = 9
                then regexp_replace(phone, '\D', '', 'g')
              else right(regexp_replace(phone, '\D', '', 'g'), 9)
            end
where regexp_replace(phone, '\D', '', 'g') <> phone
  and length(regexp_replace(phone, '\D', '', 'g')) >= 9;

-- =========================================================================
-- 2. La contrainte
-- =========================================================================
--
-- `not valid` : les lignes DEJA presentes ne sont pas verifiees, les
-- nouvelles et les modifiees le sont.
--
-- C'est volontaire, et ce n'est pas de la paresse. Onze lignes ne se
-- normalisent pas — quatre et cinq chiffres, ou dix et onze sans indicatif
-- reconnaissable. Il n'existe aucun numero correct a en deduire : ce sont
-- des comptes d'essai (« Yy7 », « 77 », « Kjjj »). Les effacer serait
-- detruire des donnees sans qu'on l'ait demande ; les laisser bloquer la
-- migration serait pire.
--
-- Consequence a connaitre : ces onze comptes ne pourront plus modifier leur
-- profil tant que leur numero n'est pas corrige — la contrainte s'applique a
-- toute MISE A JOUR de la ligne. C'est acceptable pour des comptes d'essai,
-- et cela ne l'est pas pour un vrai compte : la liste est dans `chantiers.md`.
--
-- Pour valider plus tard, une fois les onze corriges :
--     alter table profiles validate constraint profiles_phone_national;
alter table profiles
  drop constraint if exists profiles_phone_national;

alter table profiles
  add constraint profiles_phone_national
  check (phone ~ '^[0-9]{9}$')
  not valid;

comment on constraint profiles_phone_national on profiles is
  'Neuf chiffres, sans indicatif ni separateur. L''affichage ajoute « +224 » '
  'et les espaces ; la colonne ne porte que les chiffres.';

-- =========================================================================
-- 3. Un numero, un compte
-- =========================================================================
--
-- La colonne n'avait AUCUNE contrainte d'unicite. Deux comptes pouvaient
-- donc porter le meme numero — et avec sept formes en circulation, ils le
-- pouvaient meme sans que la valeur soit identique.
--
-- L'index est pose maintenant parce que c'est maintenant que la colonne est
-- rangee : pose avant, il aurait laisse passer `+224620121212` a cote de
-- `620121212`.
--
-- Partiel sur la forme valide : les onze lignes non normalisables n'ont pas
-- a bloquer la creation de l'index, et elles ne risquent pas d'entrer en
-- collision avec un numero a neuf chiffres.
create unique index if not exists profiles_phone_unique
  on profiles (phone)
  where phone ~ '^[0-9]{9}$';


-- ---------------------------------------------------------------------
-- 0055_trois_appareils.sql
-- ---------------------------------------------------------------------

-- Trois appareils par compte.
--
-- --- Ce qu'on protege, et ce qu'on ne protege pas ------------------------
--
-- L'APK circule par Bluetooth et par Xender : c'est le mode de distribution
-- choisi, pas un accident. Un compte paye peut donc se partager entre dix
-- personnes sans que rien ne s'y oppose, et c'est la seule fuite de revenu
-- du produit qui ne demande aucune competence technique.
--
-- Trois appareils laissent passer un usage normal — le telephone, celui du
-- conjoint, la tablette de l'enfant — et arretent le partage de classe.
--
-- Ce n'est PAS une protection contre quelqu'un de determine : l'identifiant
-- d'appareil est pose par le client, donc falsifiable par qui decompile
-- l'APK. C'est une friction, et elle est dimensionnee pour ca.
--
-- =========================================================================
-- La decision qui fait tout tenir : on evince LE MOINS RECEMMENT VU
-- =========================================================================
--
-- Pas le plus ancien. La difference decide si la fonctionnalite est tenable
-- ou si elle enferme les abonnes dehors.
--
-- `SecureStore.deviceId()` garde l'identifiant dans le magasin chiffre
-- d'Android. Cet identifiant est perdu dans trois cas **ordinaires**, qui
-- n'ont rien d'une fraude :
--
--   1. une reinstallation de l'APK — frequente ici, puisqu'on se le repasse
--      de main en main et qu'on reinstalle pour « mettre a jour » ;
--   2. une restauration de sauvegarde ou une mise a jour du systeme ;
--   3. `resetOnError: true` dans `SecureStore` — un magasin de cles abime
--      est efface et reconstruit. C'est documente dans le fichier, et c'est
--      ce qui empeche l'application de ne plus demarrer du tout.
--
-- Dans les trois cas, l'appareil revient avec un identifiant NEUF. Evincer
-- « le plus ancien » ferait donc perdre a l'abonne son vrai second telephone
-- au profit d'un fantome cree par une reinstallation — et trois
-- reinstallations suffiraient a l'enfermer dehors de son propre compte.
--
-- En evincant le moins recemment vu, les identifiants abandonnes partent
-- d'eux-memes : ils cessent d'etre vus a l'instant ou ils sont perdus,
-- tandis qu'un appareil reellement utilise se signale a chaque ouverture.
-- La reinstallation ne coute alors rien.

create table if not exists appareils (
  user_id     uuid        not null references profiles (id) on delete cascade,
  -- Pose par le client, et jamais devine ici : deux appareils du meme modele
  -- sont indiscernables autrement, et un identifiant materiel se lit sans
  -- permission sur Android — donc se recopie.
  appareil_id text        not null,
  premier_vu  timestamptz not null default now(),
  vu_le       timestamptz not null default now(),
  primary key (user_id, appareil_id)
);

comment on table appareils is
  'Les appareils d''un compte, trois au plus. On evince le moins recemment '
  'vu — jamais le plus ancien : un identifiant perdu par une reinstallation '
  'partirait sinon a la place d''un vrai telephone.';

-- L'eviction lit « les n plus recemment vus d'un compte » : c'est cet index
-- qui la rend immediate, et il sert aussi a lister les appareils d'un compte.
create index if not exists appareils_compte_vu_idx
  on appareils (user_id, vu_le desc);

/*
 * Enregistre un appareil, et evince ce qui depasse.
 *
 * --- Pourquoi une fonction, et pas trois requetes ------------------------
 *
 * Trois gestes — noter la visite, compter, evincer — que deux ouvertures
 * simultanees entrelaceraient. Les deux compteraient trois, aucune
 * n'evincerait, et le compte en aurait cinq. Un plafond qui se franchit en
 * ouvrant l'application deux fois n'est pas un plafond.
 *
 * Rend le nombre d'appareils actifs APRES eviction, et si CET appareil-ci a
 * ete retenu. Le second point est ce que le client doit savoir : un appareil
 * evince ne doit pas croire qu'il est connecte.
 */
create or replace function enregistrer_appareil(
  p_user     uuid,
  p_appareil text,
  p_max      integer default 3
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := p_user;
  v_actifs integer;
  v_garde boolean;
begin
  /*
   * --- Le compte est un PARAMETRE, et c'est pour fermer la fonction ------
   *
   * La premiere version lisait `auth.uid()`, ce qui obligeait a donner le
   * droit d'execution a `authenticated` — donc a un client. C'etait une
   * exception a la regle du depot (« toute fonction `security definer` est
   * fermee aux trois roles »), et `fonctions-fermees.test.ts` l'a refusee.
   *
   * Il avait raison, et l'exception n'etait pas necessaire : le Worker
   * verifie deja le jeton a chaque requete et detient l'identite. La
   * fonction est donc appelee avec la cle de service, l'identifiant venant
   * du jeton **verifie** — jamais du corps de la requete.
   *
   * Le risque qui justifiait `auth.uid()` — inscrire un appareil sur le
   * compte d'un autre, ou evincer ses trois appareils en y poussant trois
   * fantomes — disparait avec la meme decision : aucun client ne peut
   * appeler cette fonction.
   */
  if v_user is null then
    raise exception 'compte requis' using errcode = '22023';
  end if;

  if p_appareil is null or length(trim(p_appareil)) < 8 then
    raise exception 'identifiant d appareil invalide' using errcode = '22023';
  end if;

  insert into appareils as a (user_id, appareil_id)
  values (v_user, p_appareil)
  on conflict (user_id, appareil_id) do update
    set vu_le = now();

  /*
   * L'eviction, par la date de DERNIERE visite.
   *
   * `premier_vu` departage les egalites : sans lui, deux appareils vus a la
   * meme milliseconde — ce qui arrive a la premiere ouverture apres une
   * reinstallation — rendraient un ordre instable, donc une eviction qui
   * change d'avis d'un appel a l'autre.
   */
  delete from appareils
  where user_id = v_user
    and appareil_id not in (
      select appareil_id
      from appareils
      where user_id = v_user
      order by vu_le desc, premier_vu desc
      limit p_max
    );

  select count(*) into v_actifs from appareils where user_id = v_user;

  select exists (
    select 1 from appareils
    where user_id = v_user and appareil_id = p_appareil
  ) into v_garde;

  return jsonb_build_object(
    'actifs', v_actifs,
    'max', p_max,
    'garde', v_garde
  );
end;
$$;

comment on function enregistrer_appareil(uuid, text, integer) is
  'Note la visite d''un appareil et evince le moins recemment vu au-dela de '
  'p_max. Atomique : compter puis evincer en deux temps laisserait deux '
  'ouvertures simultanees franchir le plafond.';

/*
 * Fermee aux trois roles, sans exception.
 *
 * Seul le Worker l'appelle, avec la cle de service, apres avoir verifie le
 * jeton. Ouverte a `authenticated`, un client pourrait inscrire des appareils
 * sur le compte d'un autre — l'identifiant du compte est un parametre — et
 * donc evincer les trois appareils de quelqu'un en y poussant trois
 * fantomes.
 */
revoke all on function enregistrer_appareil(uuid, text, integer) from public;
revoke all on function enregistrer_appareil(uuid, text, integer) from anon;
revoke all on function enregistrer_appareil(uuid, text, integer) from authenticated;

-- =========================================================================
-- Qui voit ses appareils
-- =========================================================================
--
-- Chacun les siens, en lecture. C'est ce qui permet a un ecran de dire
-- « trois appareils connectes » plutot que de laisser deviner pourquoi une
-- connexion a ete refusee.
--
-- Aucune politique d'ecriture : tout passe par `enregistrer_appareil`. Une
-- ecriture directe permettrait d'inscrire quatre lignes sans jamais
-- declencher l'eviction.
alter table appareils enable row level security;

drop policy if exists appareils_lecture on appareils;
create policy appareils_lecture on appareils
  for select
  using (user_id = auth.uid());


-- ---------------------------------------------------------------------
-- 0056_ecoles_privees_et_classes.sql
-- ---------------------------------------------------------------------

-- Les ecoles : privees par defaut, et leurs classes.
--
-- =========================================================================
-- 1. Une ecole est PRIVEE tant qu'elle ne dit pas le contraire
-- =========================================================================
--
-- Ce qui existait : `create policy "etablissement : lecture publique" on
-- institutions for select using (true)`. Toute ecole inscrite etait donc
-- visible de tout le monde, sans l'avoir choisi et sans pouvoir s'y
-- soustraire — il n'y avait aucune colonne pour le dire.
--
-- --- Pourquoi le defaut s'inverse, contrairement aux cours video ---------
--
-- `video_courses.visibility` vaut PUBLIC par defaut (0048), et c'etait le bon
-- choix la-bas : les cours deja en ligne avaient ete publies POUR etre
-- vendus, et un defaut prive les aurait retires du catalogue en silence.
--
-- Ici c'est l'inverse. Une ecole ne s'inscrit pas pour figurer dans un
-- catalogue : elle s'inscrit pour gerer ses classes. Sa presence publique est
-- un service en plus, qui se demande. Et une ecole qui decouvre sa fiche en
-- ligne sans l'avoir voulu n'a aucun moyen de l'apprendre autrement qu'en la
-- voyant.
--
-- Les ecoles DEJA inscrites restent donc visibles — `default 'PRIVATE'` ne
-- vaut que pour les nouvelles lignes, et l'`update` ci-dessous ne touche
-- personne. C'est voulu : les retirer du catalogue serait leur retirer
-- quelque chose qu'elles ont peut-etre commence a utiliser, sans les
-- prevenir. Le reglage existe, elles choisissent.

alter table institutions
  add column if not exists visibility text not null default 'PRIVATE'
    check (visibility in ('PRIVATE', 'PUBLIC'));

comment on column institutions.visibility is
  'PRIVATE : l''ecole n''apparait ni au catalogue ni dans la section Ecoles. '
  'PUBLIC : sa fiche et ses cours video y figurent. Defaut PRIVATE — une '
  'ecole s''inscrit pour gerer ses classes, pas pour etre listee.';

-- Les ecoles deja inscrites gardent leur visibilite d'avant le 29/10.
-- Sans cette ligne, le `default` ne s'appliquerait qu'aux nouvelles, ce qui
-- est deja le comportement voulu — elle est ecrite pour que l'intention soit
-- lisible, et elle ne change aucune ligne.
update institutions set visibility = 'PUBLIC' where visibility = 'PRIVATE'
  and created_at < '2026-10-29';

create index if not exists institutions_publiques_idx
  on institutions (visibility, city)
  where visibility = 'PUBLIC';

-- La lecture publique ne vaut plus que pour les ecoles qui l'ont choisi.
-- Le responsable garde la sienne : sa politique de gestion (`for all`) la
-- couvre deja, mais l'ecrire ici evite qu'une ecole privee devienne
-- invisible a son propre directeur.
drop policy if exists "etablissement : lecture publique" on institutions;
create policy "etablissement : lecture publique" on institutions
  for select using (visibility = 'PUBLIC' or owner_id = auth.uid());

-- =========================================================================
-- 2. La classe, et ses matieres
-- =========================================================================
--
-- « Terminale A », et dedans sept groupes : maths, physique, francais...
--
-- --- Pourquoi une table de classes, alors que `teacher_students` existe --
--
-- `teacher_students` (0040) lie un professeur a SES eleves, et le groupe
-- `CLASSE` qui en decoule porte `source_id = teacher_id` : c'est « mes
-- eleves », une liste par professeur.
--
-- Une classe d'ecole est l'inverse : un meme groupe d'eleves, plusieurs
-- professeurs, une matiere chacun. L'ecole la cree une fois, et les sept
-- groupes de matiere en decoulent.

create table if not exists institution_classes (
  id              text primary key default gen_random_uuid()::text,
  institution_id  text not null references institutions (id) on delete cascade,

  -- « Terminale A ». Ecrit par l'ecole : le referentiel donne le niveau
  -- (`lvl_terminale`), pas la section, et deux Terminale A n'existent pas
  -- dans la meme ecole.
  name            text not null check (length(btrim(name)) between 1 and 60),

  -- Le niveau du referentiel, qui decide des matieres proposees.
  level_id        text references levels (id),

  created_at      timestamptz not null default now(),

  unique (institution_id, name)
);

comment on table institution_classes is
  'Une classe d''ecole — « Terminale A ». Distincte du groupe `CLASSE` de '
  '0040, qui est la liste d''eleves d''UN professeur.';

create index if not exists institution_classes_ecole_idx
  on institution_classes (institution_id);

-- --- Qui enseigne quoi, dans cette classe --------------------------------
--
-- C'est cette ligne qui FAIT le groupe de matiere : un groupe « Maths de
-- Terminale A » existe parce qu'un professeur y enseigne les maths. Retirer
-- la ligne retire le groupe, et l'acces avec lui — la regle du 04/10,
-- tenue : l'appartenance suit la relation, elle ne se stocke pas.
--
-- C'est aussi elle qui designe **l'administrateur** du groupe. Pas de role
-- stocke : l'administrateur d'un groupe de matiere est le professeur de
-- cette matiere dans cette classe, et il cesse de l'etre quand il cesse de
-- l'enseigner.
create table if not exists institution_class_subjects (
  id          text primary key default gen_random_uuid()::text,
  class_id    text not null references institution_classes (id) on delete cascade,
  subject_id  text not null references subjects (id) on delete cascade,
  teacher_id  text not null references teachers (id) on delete cascade,
  created_at  timestamptz not null default now(),

  -- Une matiere, un professeur, par classe. Deux professeurs de maths dans
  -- la meme Terminale A feraient deux groupes « Maths » indistinguables.
  unique (class_id, subject_id)
);

comment on table institution_class_subjects is
  'Le professeur d''une matiere dans une classe. Porte aussi qui administre '
  'le groupe de cette matiere : le role n''est pas stocke, il se deduit.';

create index if not exists institution_class_subjects_prof_idx
  on institution_class_subjects (teacher_id);

-- --- Les eleves de la classe ---------------------------------------------
--
-- Memes colonnes que `teacher_students` (0040), et pour les memes raisons :
-- le nom tel que l'ecole l'ecrit, le numero au format national a neuf
-- chiffres, et le compte quand il existe. Un eleve est ajoute avant d'avoir
-- un compte — c'est le cas normal d'un import en debut d'annee.
create table if not exists institution_class_students (
  id              text primary key default gen_random_uuid()::text,
  class_id        text not null references institution_classes (id) on delete cascade,
  student_name    text not null,
  student_phone   text check (student_phone is null or student_phone ~ '^[0-9]{9}$'),
  student_user_id uuid references profiles (id) on delete set null,
  added_by        uuid references profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  status          text not null default 'INVITED'
                  check (status in ('INVITED', 'ACTIVE', 'ENDED')),

  constraint institution_class_students_quelqu_un
    check (student_phone is not null or student_user_id is not null)
);

comment on column institution_class_students.student_phone is
  'Neuf chiffres, sans indicatif — la meme forme que `profiles.phone` '
  '(contrainte 0054). C''est ce qui relie l''eleve importe a son compte le '
  'jour ou il en ouvre un.';

create unique index if not exists institution_class_students_numero_idx
  on institution_class_students (class_id, student_phone)
  where student_phone is not null and status <> 'ENDED';

create index if not exists institution_class_students_compte_idx
  on institution_class_students (student_user_id)
  where student_user_id is not null;

-- =========================================================================
-- 3. Les groupes : une classe, et ses matieres dedans
-- =========================================================================
--
-- `parent_id` donne l'arbre. Une classe est un groupe, chaque matiere en est
-- un aussi, et le second pointe sur le premier.
alter table chat_groups
  add column if not exists parent_id text references chat_groups (id) on delete cascade;

comment on column chat_groups.parent_id is
  'Le groupe qui contient celui-ci. Une matiere pointe sur sa classe. Nul '
  'pour un groupe de premier niveau.';

create index if not exists chat_groups_parent_idx
  on chat_groups (parent_id) where parent_id is not null;

alter table chat_groups drop constraint if exists chat_groups_kind_check;
alter table chat_groups
  add constraint chat_groups_kind_check
  check (kind in ('COURSE', 'CONTRACT', 'CLASSE', 'CLASSE_ECOLE', 'MATIERE'));

-- =========================================================================
-- 4. Qui est dedans — toujours derive, jamais stocke
-- =========================================================================
--
-- ⚠ LA REGLE QUI NE SE NEGOCIE PAS : un groupe est prive, point.
--
-- Rendre une ecole PUBLIQUE expose sa fiche et ses cours video. Cela
-- n'ouvre **aucun** groupe, et ce n'est pas un oubli : ces groupes
-- contiennent des conversations entre adolescents et leurs professeurs. La
-- visibilite d'une ecole et l'acces a ses classes sont deux choses sans
-- rapport, et les lier serait le genre de raccourci qu'on ne rattrape pas.
--
-- L'appartenance se deduit donc, comme depuis le 04/10 :
--
--   * groupe CLASSE_ECOLE  : le directeur, les professeurs qui y enseignent
--                            une matiere, et les eleves inscrits ;
--   * groupe MATIERE       : le directeur, LE professeur de cette matiere,
--                            et les memes eleves.
--
-- Il n'y a ni invitation, ni code, ni lien a partager. Ajouter un eleve a la
-- classe est l'invitation — et le retirer la retire.
create or replace function est_membre_groupe(groupe text, qui uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from chat_groups g
     where g.id = groupe
       and (
         -- --- Les trois formes d'avant le 29/10, recopiees telles quelles -
         --
         -- `create or replace` remplace le CORPS ENTIER : ne garder que les
         -- deux nouvelles formes retirerait l'acces a tous les groupes de
         -- cours, de contrat et de classe existants. Elles sont donc
         -- recopiees mot pour mot depuis 0040.
         --
         -- Une fonction d'aide aurait evite la copie, au prix d'un appel de
         -- plus a revoquer et d'une regle d'acces ecrite a deux endroits.
         -- Pour la fonction qui decide qui lit les conversations de mineurs,
         -- un seul corps lisible d'un bloc vaut mieux.
         (g.kind = 'COURSE' and (
            exists (
              select 1
                from live_courses c
                join teachers t on t.id = c.teacher_id
               where c.id = g.source_id
                 and t.user_id = qui
            )
            or exists (
              select 1
                from live_sessions s
                join session_enrolments e on e.session_id = s.id
                join parents p on p.id = e.parent_id
               where s.live_course_id = g.source_id
                 and e.status = 'CONFIRMED'
                 and p.user_id = qui
            )
         ))
         or (g.kind = 'CONTRACT' and exists (
              select 1
                from work_contracts w
                left join teachers t      on t.id = w.teacher_id
                left join parents p       on p.id = w.parent_id
                left join institutions i  on i.id = w.institution_id
               where w.id = g.source_id
                 and w.status in ('PENDING', 'ACTIVE')
                 and (t.user_id = qui or p.user_id = qui or i.owner_id = qui)
         ))
         -- La classe : le professeur, et les eleves qui en font partie.
         or (g.kind = 'CLASSE' and (
            exists (
              select 1
                from teachers t
               where t.id = g.source_id
                 and t.user_id = qui
            )
            or exists (
              select 1
                from teacher_students ts
               where ts.teacher_id = g.source_id
                 and ts.status = 'ACTIVE'
                 and ts.student_user_id = qui
            )
         ))

         -- La classe d'une ecole.
         or (g.kind = 'CLASSE_ECOLE' and exists (
              select 1
                from institution_classes ic
                join institutions i on i.id = ic.institution_id
               where ic.id = g.source_id
                 and (
                   i.owner_id = qui
                   or exists (
                     select 1
                       from institution_class_subjects ics
                       join teachers t on t.id = ics.teacher_id
                      where ics.class_id = ic.id and t.user_id = qui
                   )
                   or exists (
                     select 1
                       from institution_class_students s
                      where s.class_id = ic.id
                        and s.status <> 'ENDED'
                        and s.student_user_id = qui
                   )
                 )
         ))

         -- Une matiere de cette classe.
         or (g.kind = 'MATIERE' and exists (
              select 1
                from institution_class_subjects ics
                join institution_classes ic on ic.id = ics.class_id
                join institutions i on i.id = ic.institution_id
               where ics.id = g.source_id
                 and (
                   i.owner_id = qui
                   or exists (
                     select 1 from teachers t
                      where t.id = ics.teacher_id and t.user_id = qui
                   )
                   or exists (
                     select 1
                       from institution_class_students s
                      where s.class_id = ic.id
                        and s.status <> 'ENDED'
                        and s.student_user_id = qui
                   )
                 )
         ))
       )
  );
$$;

revoke all on function est_membre_groupe(text, uuid) from public;
revoke all on function est_membre_groupe(text, uuid) from anon;
revoke all on function est_membre_groupe(text, uuid) from authenticated;

/*
 * Qui administre ce groupe ?
 *
 * Deduit, comme l'appartenance. L'administrateur d'un groupe de matiere est
 * le professeur de cette matiere dans cette classe ; celui d'une classe est
 * le directeur de l'ecole.
 *
 * Un role stocke se serait desynchronise au premier changement de
 * professeur : la ligne serait restee, et quelqu'un qui n'enseigne plus
 * aurait garde la main sur un groupe d'adolescents.
 */
create or replace function est_admin_groupe(groupe text, qui uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from chat_groups g
     where g.id = groupe
       and (
         (g.kind = 'MATIERE' and exists (
            select 1
              from institution_class_subjects ics
              join institution_classes ic on ic.id = ics.class_id
              join institutions i on i.id = ic.institution_id
             where ics.id = g.source_id
               and (
                 i.owner_id = qui
                 or exists (
                   select 1 from teachers t
                    where t.id = ics.teacher_id and t.user_id = qui
                 )
               )
         ))
         or (g.kind = 'CLASSE_ECOLE' and exists (
            select 1
              from institution_classes ic
              join institutions i on i.id = ic.institution_id
             where ic.id = g.source_id and i.owner_id = qui
         ))
       )
  );
$$;

comment on function est_admin_groupe(text, uuid) is
  'Le professeur d''une matiere administre son groupe ; le directeur '
  'administre la classe. Deduit : un role stocke survivrait au depart du '
  'professeur.';

revoke all on function est_admin_groupe(text, uuid) from public;
revoke all on function est_admin_groupe(text, uuid) from anon;
revoke all on function est_admin_groupe(text, uuid) from authenticated;

-- =========================================================================
-- 5. Qui lit ces tables
-- =========================================================================
--
-- L'ecole gere les siennes. Un professeur voit les classes ou il enseigne.
-- Un eleve voit celles ou il est inscrit. Personne d'autre ne voit rien —
-- y compris quand l'ecole est publique.
alter table institution_classes enable row level security;
alter table institution_class_subjects enable row level security;
alter table institution_class_students enable row level security;

drop policy if exists classes_ecole_gestion on institution_classes;
create policy classes_ecole_gestion on institution_classes
  for all
  using (institution_id = my_institution_id())
  with check (institution_id = my_institution_id());

drop policy if exists classes_ecole_lecture on institution_classes;
create policy classes_ecole_lecture on institution_classes
  for select
  using (
    institution_id = my_institution_id()
    or exists (
      select 1
        from institution_class_subjects ics
        join teachers t on t.id = ics.teacher_id
       where ics.class_id = institution_classes.id and t.user_id = auth.uid()
    )
    or exists (
      select 1
        from institution_class_students s
       where s.class_id = institution_classes.id
         and s.status <> 'ENDED'
         and s.student_user_id = auth.uid()
    )
  );

drop policy if exists classes_matieres_gestion on institution_class_subjects;
create policy classes_matieres_gestion on institution_class_subjects
  for all
  using (
    class_id in (
      select id from institution_classes
       where institution_id = my_institution_id()
    )
  )
  with check (
    class_id in (
      select id from institution_classes
       where institution_id = my_institution_id()
    )
  );

drop policy if exists classes_matieres_lecture on institution_class_subjects;
create policy classes_matieres_lecture on institution_class_subjects
  for select
  using (
    exists (
      select 1 from teachers t
       where t.id = institution_class_subjects.teacher_id
         and t.user_id = auth.uid()
    )
    or exists (
      select 1
        from institution_class_students s
       where s.class_id = institution_class_subjects.class_id
         and s.status <> 'ENDED'
         and s.student_user_id = auth.uid()
    )
  );

-- Les eleves : l'ecole les gere, le professeur de la classe les lit.
--
-- Un eleve ne lit PAS la liste de ses camarades : c'est une liste de mineurs
-- avec leurs numeros, et rien dans le produit ne la demande.
drop policy if exists classes_eleves_gestion on institution_class_students;
create policy classes_eleves_gestion on institution_class_students
  for all
  using (
    class_id in (
      select id from institution_classes
       where institution_id = my_institution_id()
    )
  )
  with check (
    class_id in (
      select id from institution_classes
       where institution_id = my_institution_id()
    )
  );

drop policy if exists classes_eleves_lecture_prof on institution_class_students;
create policy classes_eleves_lecture_prof on institution_class_students
  for select
  using (
    exists (
      select 1
        from institution_class_subjects ics
        join teachers t on t.id = ics.teacher_id
       where ics.class_id = institution_class_students.class_id
         and t.user_id = auth.uid()
    )
  );


-- ---------------------------------------------------------------------
-- 0057_rejoindre_une_ecole.sql
-- ---------------------------------------------------------------------

-- Un professeur deja inscrit peut rejoindre une ecole.
--
-- --- Le trou que cette migration bouche ----------------------------------
--
-- Decision du 29/10 : une ecole cree un compte neuf, ou elle ne fait rien.
-- Elle ne s'approprie plus un compte existant, parce que cela revenait a
-- ajouter a son personnel quelqu'un qui n'avait rien demande.
--
-- La consequence etait un cul-de-sac, et il etait prevu : un professeur
-- **deja inscrit** devenait hors d'atteinte pour toute ecole. L'ecole ne peut
-- pas l'attacher, et elle ne peut pas creer un doublon — `profiles_phone_unique`
-- (0054) l'interdit. Une ecole dont les professeurs ont deja un compte ne
-- pouvait donc pas les inscrire du tout.
--
-- --- Ce qui manquait : le consentement, pas une table --------------------
--
-- Ce qui bloquait n'etait pas l'absence d'un lien — `institution_teachers`
-- existe depuis 0040 — mais l'absence d'un **accord**. On ajoute donc l'etat
-- qui le porte, et rien d'autre : une troisieme valeur de `status`.
--
-- Pas de table d'invitations. Une table d'invitations serait une seconde
-- source sur la meme relation, et il faudrait la tenir d'accord avec
-- `institution_teachers` a chaque acceptation, chaque refus, chaque depart.
-- L'etat EST la relation : `INVITED` veut dire « proposee, pas encore
-- acceptee ».
--
-- --- Ce que l'ecole n'apprend jamais -------------------------------------
--
-- L'ecole envoie un numero. Elle ne recoit **rien** en retour, pas meme de
-- savoir si ce numero correspond a un compte. La reponse est la meme dans les
-- trois cas : compte professeur, compte d'un autre role, numero inconnu.
--
-- Sans cette uniformite, inviter deviendrait le moyen d'interroger l'annuaire
-- qu'on vient de fermer : une ecole taperait des numeros et lirait la reponse.
-- Le professeur apparait a l'ecole le jour ou il accepte, et pas avant.

alter table institution_teachers
  drop constraint if exists institution_teachers_status_check;

alter table institution_teachers
  add constraint institution_teachers_status_check
  check (status in ('INVITED', 'ACTIVE', 'ENDED'));

comment on column institution_teachers.status is
  'INVITED : l''ecole a propose, le professeur n''a pas encore repondu — il '
  'n''apparait pas dans la liste du personnel. ACTIVE : accepte. ENDED : '
  'parti, ou refus.';

-- L'index d'unicite de 0040 ne couvre que `ACTIVE`. Une invitation refusee
-- puis renvoyee doit rester possible, mais DEUX invitations en attente pour
-- la meme paire n'ont aucun sens : la seconde ne ferait qu'un doublon dans la
-- liste du professeur.
create unique index if not exists institution_teachers_invite_idx
  on institution_teachers (institution_id, teacher_id)
  where status = 'INVITED';

-- =========================================================================
-- Qui peut repondre
-- =========================================================================
--
-- La politique de lecture de 0040 couvre deja les deux cotes : l'ecole voit
-- ses lignes, le professeur voit les siennes. Il manquait l'ECRITURE du cote
-- du professeur — sans elle, il voit l'invitation et ne peut pas y repondre.
--
-- Il ne peut changer QUE son propre etat, et seulement depuis `INVITED` :
--
--   * sans `using`, il pourrait modifier la ligne d'un autre professeur ;
--   * sans la restriction a `INVITED`, il pourrait se reactiver apres
--     avoir ete retire par son ecole — c'est-a-dire revenir dans un
--     etablissement qui l'a congedie.
drop policy if exists institution_teachers_reponse on institution_teachers;
create policy institution_teachers_reponse on institution_teachers
  for update
  using (
    status = 'INVITED'
    and exists (
      select 1 from teachers t
       where t.id = institution_teachers.teacher_id
         and t.user_id = auth.uid()
    )
  )
  with check (
    status in ('ACTIVE', 'ENDED')
    and exists (
      select 1 from teachers t
       where t.id = institution_teachers.teacher_id
         and t.user_id = auth.uid()
    )
  );

-- L'ecole propose et retire. Elle ne peut pas accepter a la place du
-- professeur : `with check` lui interdit d'ecrire `ACTIVE` sur une ligne
-- `INVITED`, ce qui serait exactement l'appropriation qu'on vient de fermer.
drop policy if exists institution_teachers_gestion on institution_teachers;
create policy institution_teachers_gestion on institution_teachers
  for all
  using (institution_id = my_institution_id())
  with check (
    institution_id = my_institution_id()
    and status in ('INVITED', 'ENDED')
  );


-- ---------------------------------------------------------------------
-- 0058_creer_une_classe.sql
-- ---------------------------------------------------------------------

-- Creer une classe, ses matieres et tous leurs groupes — d'un seul bloc.
--
-- --- Pourquoi une fonction, et pas six appels du Worker ------------------
--
-- Poser « Terminale A » avec ses sept matieres demande, au minimum :
--
--   1. la classe ;
--   2. sept lignes `institution_class_subjects` ;
--   3. le groupe de la classe ;
--   4. sept groupes de matiere, chacun rattache au premier.
--
-- Seize ecritures. PostgREST n'a pas de transaction : seize appels, c'est
-- seize occasions de s'arreter au milieu — un reseau guineen qui coupe, un
-- Worker qui atteint sa limite de temps, un professeur efface entre deux
-- appels.
--
-- Ce que laisserait un import a moitie fait : une classe avec trois groupes
-- sur sept. **Et personne ne saurait lesquels manquent** — ni le directeur,
-- qui voit sa classe creee, ni les quatre professeurs, qui ne voient
-- simplement rien apparaitre. C'est la forme de panne que ce depot produit
-- le plus : un etat incomplet qui ressemble a un etat normal.
--
-- Une fonction PL/pgSQL est une transaction. Elle aboutit entiere, ou elle
-- ne laisse rien.
--
-- --- Rejouable, et c'est ce qui permet de reessayer ---------------------
--
-- `on conflict do nothing` sur les groupes, `unique (kind, source_id)` les
-- departage. Relancer apres une coupure complete ce qui manque sans rien
-- dupliquer — ce qui est exactement ce qu'un directeur fera : il reappuie.

create or replace function creer_classe(
  p_institution text,
  p_nom         text,
  p_niveau      text,
  -- [{ "subjectId": "...", "teacherId": "..." }, ...]
  p_matieres    jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_classe   text;
  v_groupe   text;
  v_matiere  jsonb;
  v_lien     text;
  v_nom_mat  text;
  v_crees    integer := 0;
begin
  if p_institution is null or btrim(coalesce(p_nom, '')) = '' then
    raise exception 'ecole et nom de classe requis' using errcode = '22023';
  end if;

  /*
   * La classe. `on conflict` sur `(institution_id, name)` : reappuyer apres
   * une coupure retrouve la classe au lieu d'en creer une seconde, et deux
   * « Terminale A » dans la meme ecole seraient indistinguables a l'ecran.
   */
  insert into institution_classes (institution_id, name, level_id)
  values (p_institution, btrim(p_nom), p_niveau)
  on conflict (institution_id, name) do update set name = excluded.name
  returning id into v_classe;

  -- Le groupe de la classe. Son `source_id` est la classe elle-meme.
  insert into chat_groups (kind, source_id, name)
  values ('CLASSE_ECOLE', v_classe, btrim(p_nom))
  on conflict (kind, source_id) do update set name = excluded.name
  returning id into v_groupe;

  /*
   * Les matieres, et leurs groupes.
   *
   * Chaque groupe porte `parent_id = v_groupe` : c'est ce qui fait l'arbre
   * que l'ecran du telephone replie. Le nom recopie est celui de la matiere
   * — « Mathematiques », pas « Mathematiques de Terminale A » : il
   * s'affiche DANS la classe, qui porte deja son nom.
   */
  for v_matiere in select * from jsonb_array_elements(coalesce(p_matieres, '[]'::jsonb))
  loop
    select name into v_nom_mat
      from subjects
     where id = v_matiere->>'subjectId';

    if v_nom_mat is null then
      raise exception 'matiere inconnue : %', v_matiere->>'subjectId'
        using errcode = '23503';
    end if;

    insert into institution_class_subjects (class_id, subject_id, teacher_id)
    values (v_classe, v_matiere->>'subjectId', v_matiere->>'teacherId')
    on conflict (class_id, subject_id) do update
      set teacher_id = excluded.teacher_id
    returning id into v_lien;

    insert into chat_groups (kind, source_id, name, parent_id)
    values ('MATIERE', v_lien, v_nom_mat, v_groupe)
    on conflict (kind, source_id) do update
      set name = excluded.name, parent_id = excluded.parent_id;

    v_crees := v_crees + 1;
  end loop;

  return jsonb_build_object(
    'classeId', v_classe,
    'groupeId', v_groupe,
    'matieres', v_crees
  );
end;
$$;

comment on function creer_classe(text, text, text, jsonb) is
  'Cree une classe, ses matieres et tous leurs groupes en UNE transaction. '
  'Rejouable : relancer apres une coupure complete ce qui manque sans rien '
  'dupliquer.';

revoke all on function creer_classe(text, text, text, jsonb) from public;
revoke all on function creer_classe(text, text, text, jsonb) from anon;
revoke all on function creer_classe(text, text, text, jsonb) from authenticated;

-- =========================================================================
-- Les eleves, par lot
-- =========================================================================
--
-- Un directeur colle une liste. Trente lignes, parfois cent. Les inserer une
-- par une par PostgREST serait cent allers-retours, et un echec au
-- cinquante-septieme laisserait une classe a moitie remplie sans dire
-- laquelle des deux moities est la bonne.
--
-- --- Ce qui est tolere, et ce qui arrete tout --------------------------
--
-- Un numero mal forme **n'arrete pas l'import** : il est rendu dans
-- `refuses`, avec son nom, pour que le directeur corrige ces lignes-la. Tout
-- arreter pour une faute de frappe sur la ligne 57 obligerait a tout
-- recommencer, et c'est ainsi qu'on finit par saisir les eleves un par un.
--
-- Ce qui arrete : une classe qui n'appartient pas a l'ecole. La verification
-- est faite par le Worker avant l'appel, et refaite ici — la fonction porte
-- `security definer`, donc elle ne doit jamais croire son appelant sur
-- parole.
create or replace function ajouter_eleves(
  p_institution text,
  p_classe      text,
  -- [{ "nom": "...", "numero": "620121212" }, ...]
  p_eleves      jsonb,
  p_par         uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_eleve   jsonb;
  v_nom     text;
  v_numero  text;
  v_compte  uuid;
  v_ajoutes integer := 0;
  v_refuses jsonb := '[]'::jsonb;
begin
  if not exists (
    select 1 from institution_classes
     where id = p_classe and institution_id = p_institution
  ) then
    raise exception 'classe introuvable dans cette ecole' using errcode = '42501';
  end if;

  for v_eleve in select * from jsonb_array_elements(coalesce(p_eleves, '[]'::jsonb))
  loop
    v_nom := btrim(coalesce(v_eleve->>'nom', ''));
    -- La meme forme que partout : neuf chiffres, sans indicatif.
    v_numero := regexp_replace(coalesce(v_eleve->>'numero', ''), '\D', '', 'g');
    if length(v_numero) > 9 and left(v_numero, 3) = '224' then
      v_numero := right(v_numero, 9);
    end if;

    if v_nom = '' or v_numero !~ '^[0-9]{9}$' then
      v_refuses := v_refuses || jsonb_build_object(
        'nom', v_nom,
        'numero', coalesce(v_eleve->>'numero', ''),
        'motif', case when v_nom = '' then 'nom manquant'
                      else 'numero invalide' end
      );
      continue;
    end if;

    /*
     * Le compte de l'eleve, s'il en a un. C'est ce qui le fera entrer dans
     * les groupes : `est_membre_groupe` compare `student_user_id`.
     *
     * Nul la plupart du temps — un import de debut d'annee precede les
     * comptes. La ligne reste `INVITED` et se rattachera le jour ou l'eleve
     * s'inscrit avec ce numero.
     */
    select id into v_compte from profiles where phone = v_numero;

    insert into institution_class_students
      (class_id, student_name, student_phone, student_user_id, added_by, status)
    values (
      p_classe,
      v_nom,
      v_numero,
      v_compte,
      p_par,
      case when v_compte is null then 'INVITED' else 'ACTIVE' end
    )
    on conflict do nothing;

    v_ajoutes := v_ajoutes + 1;
  end loop;

  return jsonb_build_object(
    'ajoutes', v_ajoutes,
    'refuses', v_refuses
  );
end;
$$;

comment on function ajouter_eleves(text, text, jsonb, uuid) is
  'Ajoute une liste d''eleves a une classe. Une ligne fautive est RENDUE, '
  'elle n''arrete pas l''import : tout annuler pour une faute de frappe '
  'ligne 57 fait saisir les eleves un par un.';

revoke all on function ajouter_eleves(text, text, jsonb, uuid) from public;
revoke all on function ajouter_eleves(text, text, jsonb, uuid) from anon;
revoke all on function ajouter_eleves(text, text, jsonb, uuid) from authenticated;


-- ---------------------------------------------------------------------
-- 0059_facturer_les_ecoles.sql
-- ---------------------------------------------------------------------

-- Facturer une ecole : 15 000 GNF par eleve, et la difference quand elle
-- en ajoute.
--
-- --- La decision du 30/10 -----------------------------------------------
--
-- Une ecole qui depasse le nombre d'eleves paye **n'est pas arretee**. On lui
-- facture la difference, au meme tarif.
--
-- C'est le bon sens du refus ici. Arreter l'ajout obligerait un directeur, en
-- pleine rentree, a choisir entre payer d'abord et inscrire sa classe — et ce
-- qu'il ferait, c'est inscrire moins d'eleves. Le produit perdrait l'usage ET
-- l'argent.
--
-- --- Ce qui est facture, et ce qui ne l'est pas -------------------------
--
-- Les eleves dont le `status` n'est pas `ENDED`, dans toutes les classes de
-- l'ecole. Un eleve retire cesse d'etre compte au mois suivant ; il n'est pas
-- rembourse sur le mois en cours, et la ligne deja emise ne bouge pas.
--
-- ⚠ **AUCUN PRORATA**, et c'est a confirmer. Un eleve ajoute le 28 du mois
-- coute le mois entier. « Au meme tarif » a ete compris comme « le meme prix
-- par eleve », pas « la fraction de mois restante » : le prorata demande de
-- decider d'une date de debut de periode par ecole, ce qui n'existe nulle
-- part aujourd'hui.
--
-- --- Pourquoi des lignes, et pas un solde -------------------------------
--
-- Un solde unique devrait etre mis a jour par chaque ajout, chaque retrait,
-- chaque paiement — et le jour ou l'un des trois chemins oublie, c'est le
-- solde qu'on croit plutot que les mouvements.
--
-- Chaque ligne dit : telle periode, tant d'eleves en plus, tant de francs.
-- Le du est leur somme, et il se recalcule toujours a partir des faits. C'est
-- la meme regle que pour les revenus d'un professeur, et pour la meme raison.

create table if not exists institution_invoices (
  id              text primary key default gen_random_uuid()::text,
  institution_id  text not null references institutions (id) on delete cascade,

  -- « 2026-10 ». Le mois, pas une date : la facturation est mensuelle, et
  -- comparer des mois est ce qu'on fait tout le temps ici.
  periode         text not null check (periode ~ '^[0-9]{4}-[0-9]{2}$'),

  -- Le NOMBRE d'eleves que cette ligne facture, pas le total de l'ecole.
  -- Une ligne d'ajustement en porte la difference.
  eleves          integer not null check (eleves > 0),

  -- Recopie a l'emission, et c'est voulu : le tarif peut changer, une
  -- facture emise ne change pas. Sans cette colonne, relire une facture de
  -- l'an dernier la recalculerait au prix d'aujourd'hui.
  prix_unitaire   integer not null check (prix_unitaire >= 0),
  montant_gnf     integer not null check (montant_gnf >= 0),

  motif           text not null check (motif in ('INITIAL', 'AJUSTEMENT')),
  created_at      timestamptz not null default now()
);

comment on table institution_invoices is
  'Les lignes de facturation d''une ecole. Le du est leur somme — jamais un '
  'solde stocke, qui divergerait au premier chemin qui oublie de l''ecrire.';

comment on column institution_invoices.prix_unitaire is
  'Le tarif AU MOMENT DE L''EMISSION. Une facture emise ne se recalcule pas '
  'au prix d''aujourd''hui.';

create index if not exists institution_invoices_ecole_idx
  on institution_invoices (institution_id, periode);

/*
 * Mettre la facturation a jour pour une periode.
 *
 * --- Rejouable, et c'est ce qui la rend sure --------------------------
 *
 * Elle compare le nombre d'eleves ACTUEL a ce qui a **deja** ete facture
 * pour cette periode, et n'emet que la difference. L'appeler dix fois de
 * suite n'emet qu'une ligne ; l'appeler apres chaque import emet exactement
 * ce qui manque.
 *
 * C'est ce qui permet de la brancher a la fois sur l'ajout d'eleves et sur
 * le cron mensuel sans tenir de curseur, et sans craindre qu'une execution
 * manquee double la suivante.
 *
 * Rend la ligne emise, ou `null` quand il n'y avait rien a facturer.
 */
create or replace function facturer_ecole(
  p_institution text,
  p_periode     text default to_char(now(), 'YYYY-MM'),
  p_prix        integer default 15000
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actuels   integer;
  v_factures  integer;
  v_diff      integer;
  v_motif     text;
  v_ligne     text;
begin
  if p_institution is null then
    raise exception 'ecole requise' using errcode = '22023';
  end if;

  -- Les eleves de toutes les classes de l'ecole, les retires exclus.
  select count(*) into v_actuels
    from institution_class_students s
    join institution_classes c on c.id = s.class_id
   where c.institution_id = p_institution
     and s.status <> 'ENDED';

  select coalesce(sum(eleves), 0) into v_factures
    from institution_invoices
   where institution_id = p_institution
     and periode = p_periode;

  v_diff := v_actuels - v_factures;

  /*
   * Rien a faire quand le compte a baisse.
   *
   * Un eleve retire en cours de mois ne genere pas de ligne negative : la
   * periode en cours est due, et le mois suivant partira du nouveau compte
   * puisque `v_factures` y vaudra zero.
   */
  if v_diff <= 0 then
    return null;
  end if;

  v_motif := case when v_factures = 0 then 'INITIAL' else 'AJUSTEMENT' end;

  insert into institution_invoices
    (institution_id, periode, eleves, prix_unitaire, montant_gnf, motif)
  values
    (p_institution, p_periode, v_diff, p_prix, v_diff * p_prix, v_motif)
  returning id into v_ligne;

  return jsonb_build_object(
    'ligneId', v_ligne,
    'periode', p_periode,
    'eleves', v_diff,
    'montantGnf', v_diff * p_prix,
    'motif', v_motif,
    'totalEleves', v_actuels
  );
end;
$$;

comment on function facturer_ecole(text, text, integer) is
  'Emet la difference entre les eleves actuels et ceux deja factures pour la '
  'periode. Rejouable : dix appels n''emettent qu''une ligne.';

revoke all on function facturer_ecole(text, text, integer) from public;
revoke all on function facturer_ecole(text, text, integer) from anon;
revoke all on function facturer_ecole(text, text, integer) from authenticated;

-- =========================================================================
-- Qui lit ses factures
-- =========================================================================
--
-- L'ecole les siennes, en lecture seule. Aucune politique d'ecriture : une
-- facture s'emet par `facturer_ecole`, sous la cle de service. Laisser une
-- ecole ecrire dans cette table reviendrait a la laisser se facturer
-- elle-meme.
alter table institution_invoices enable row level security;

drop policy if exists factures_ecole_lecture on institution_invoices;
create policy factures_ecole_lecture on institution_invoices
  for select
  using (institution_id = my_institution_id());


-- ---------------------------------------------------------------------
-- 0060_abonnement_des_ecoles.sql
-- ---------------------------------------------------------------------

-- L'abonnement d'une ecole : au mois ou a l'annee, au prorata.
--
-- =========================================================================
-- Ce que cette migration remplace, et pourquoi
-- =========================================================================
--
-- `0059` facturait par MOIS CALENDAIRE : une periode « 2026-10 », et la
-- difference emise quand le nombre d'eleves montait.
--
-- Les decisions du 30/10 la rendent fausse sur trois points :
--
--   1. le mois fait **trente jours a partir du paiement**, pas du 1er au 31.
--      Payer le 20 donne acces jusqu'au 19 ;
--   2. un eleve ajoute en cours de periode ne paie que **les jours qui
--      restent** ;
--   3. il existe une periode **annuelle**, a 5 % de remise.
--
-- Aucune de ces trois ne se rattrape avec `periode text 'YYYY-MM'` : il faut
-- une fenetre, avec un debut et une fin.
--
-- `institution_invoices` est GARDEE — les lignes deja emises sont des faits,
-- et on n'efface pas des factures. Elle recoit les colonnes qui lui
-- manquaient. `facturer_ecole` est reecrite.

-- =========================================================================
-- 1. L'abonnement : une fenetre, pas un mois
-- =========================================================================

create table if not exists institution_subscriptions (
  id              text primary key default gen_random_uuid()::text,
  institution_id  text not null references institutions (id) on delete cascade,

  formule         text not null check (formule in ('MOIS', 'ANNEE')),

  -- La fenetre d'acces. `finit_le` est calcule a la souscription — trente
  -- ou trois cent soixante-cinq jours — et ne bouge plus : prolonger, c'est
  -- une NOUVELLE ligne, pas une date repoussee. Sans cela, on ne saurait
  -- plus ce qui a ete paye quand.
  commence_le     timestamptz not null default now(),
  finit_le        timestamptz not null,

  -- Le nombre d'eleves au moment de la souscription, et ce qui a ete paye
  -- pour eux. Les ajouts suivants font des lignes de facture au prorata.
  eleves          integer not null check (eleves >= 0),
  prix_unitaire   integer not null check (prix_unitaire >= 0),
  remise          numeric(4, 3) not null default 0 check (remise >= 0 and remise < 1),
  montant_gnf     integer not null check (montant_gnf >= 0),

  created_at      timestamptz not null default now()
);

comment on table institution_subscriptions is
  'Les fenetres d''acces achetees par une ecole. Prolonger cree une NOUVELLE '
  'ligne : une date repoussee effacerait ce qui a ete paye quand.';

comment on column institution_subscriptions.finit_le is
  'Fin de l''acces. Au-dela, le service se ferme — les donnees, les classes '
  'et les groupes restent, et tout reprend au paiement suivant.';

create index if not exists institution_subscriptions_fenetre_idx
  on institution_subscriptions (institution_id, finit_le desc);

-- =========================================================================
-- 2. Les factures suivent la fenetre, plus le calendrier
-- =========================================================================

alter table institution_invoices
  add column if not exists subscription_id text
    references institution_subscriptions (id) on delete set null,
  -- Les jours reellement factures, et ceux de la periode entiere. Les deux,
  -- parce que le rapport des deux EST le prorata : sans eux, une ligne de
  -- 3 500 GNF ne s'explique pas, et une ecole qui demande pourquoi n'obtient
  -- aucune reponse verifiable.
  add column if not exists jours_factures integer,
  add column if not exists jours_periode  integer;

comment on column institution_invoices.jours_factures is
  'Les jours restants quand la ligne a ete emise. Avec `jours_periode`, ils '
  'expliquent le montant — une facture qu''on ne peut pas justifier est une '
  'facture qu''on conteste.';

-- `periode` reste pour les lignes deja emises, et devient facultative : une
-- fenetre de trente jours a cheval sur deux mois n'en a pas.
alter table institution_invoices alter column periode drop not null;

-- =========================================================================
-- 3. Souscrire
-- =========================================================================
--
-- Rend la fenetre creee. Le montant est calcule ICI et non par l'appelant :
-- un prix calcule cote client est un prix qu'on peut choisir.
create or replace function souscrire_ecole(
  p_institution text,
  p_formule     text,
  p_prix        integer,
  p_jours_mois  integer default 30,
  p_jours_annee integer default 365,
  p_remise      numeric default 0.05
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_eleves  integer;
  v_jours   integer;
  v_remise  numeric;
  v_mois    numeric;
  v_montant integer;
  v_ligne   text;
  v_fin     timestamptz;
begin
  if p_formule not in ('MOIS', 'ANNEE') then
    raise exception 'formule inconnue : %', p_formule using errcode = '22023';
  end if;

  select count(*) into v_eleves
    from institution_class_students s
    join institution_classes c on c.id = s.class_id
   where c.institution_id = p_institution
     and s.status <> 'ENDED';

  if p_formule = 'ANNEE' then
    v_jours  := p_jours_annee;
    v_remise := p_remise;
    v_mois   := 12;
  else
    v_jours  := p_jours_mois;
    v_remise := 0;
    v_mois   := 1;
  end if;

  -- 15 000 x 12 x 0,95 = 171 000 par eleve et par an.
  v_montant := ceil(v_eleves * p_prix * v_mois * (1 - v_remise));
  v_fin     := now() + make_interval(days => v_jours);

  insert into institution_subscriptions
    (institution_id, formule, finit_le, eleves, prix_unitaire, remise, montant_gnf)
  values
    (p_institution, p_formule, v_fin, v_eleves, p_prix, v_remise, v_montant)
  returning id into v_ligne;

  insert into institution_invoices
    (institution_id, subscription_id, eleves, prix_unitaire, montant_gnf,
     motif, jours_factures, jours_periode)
  values
    (p_institution, v_ligne, greatest(v_eleves, 1), p_prix, v_montant,
     'INITIAL', v_jours, v_jours);

  return jsonb_build_object(
    'abonnementId', v_ligne,
    'formule', p_formule,
    'finitLe', v_fin,
    'eleves', v_eleves,
    'montantGnf', v_montant
  );
end;
$$;

comment on function souscrire_ecole(text, text, integer, integer, integer, numeric) is
  'Ouvre une fenetre d''acces et emet sa facture. Le montant est calcule ici '
  'et non par l''appelant : un prix calcule cote client est un prix qu''on '
  'peut choisir.';

revoke all on function souscrire_ecole(text, text, integer, integer, integer, numeric) from public;
revoke all on function souscrire_ecole(text, text, integer, integer, integer, numeric) from anon;
revoke all on function souscrire_ecole(text, text, integer, integer, integer, numeric) from authenticated;

-- =========================================================================
-- 4. Facturer la difference, AU PRORATA
-- =========================================================================
--
-- Remplace la version de 0059, qui comptait en mois calendaires.
--
-- La formule : prix x (jours_restants / jours_periode), arrondi au franc
-- SUPERIEUR. Vers le bas, un eleve ajoute le dernier jour serait gratuit ;
-- vers le haut il coute quelques francs, ce qui est juste et evite d'avoir a
-- traiter le cas zero separement.
create or replace function facturer_ecole(
  p_institution text,
  p_periode     text default null,
  p_prix        integer default 15000
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_abo       institution_subscriptions%rowtype;
  v_actuels   integer;
  v_factures  integer;
  v_diff      integer;
  v_restants  integer;
  v_total     integer;
  v_montant   integer;
  v_ligne     text;
begin
  if p_institution is null then
    raise exception 'ecole requise' using errcode = '22023';
  end if;

  /*
   * La fenetre en cours. Sans abonnement actif, il n'y a rien a facturer :
   * l'ecole n'a pas acces au service, et les eleves qu'elle ajouterait
   * seront comptes a sa prochaine souscription.
   */
  select * into v_abo
    from institution_subscriptions
   where institution_id = p_institution
     and finit_le > now()
   order by finit_le desc
   limit 1;

  if v_abo.id is null then
    return null;
  end if;

  select count(*) into v_actuels
    from institution_class_students s
    join institution_classes c on c.id = s.class_id
   where c.institution_id = p_institution
     and s.status <> 'ENDED';

  -- Ce qui a deja ete facture SUR CETTE FENETRE.
  select coalesce(sum(eleves), 0) into v_factures
    from institution_invoices
   where subscription_id = v_abo.id;

  v_diff := v_actuels - v_factures;
  if v_diff <= 0 then
    return null;
  end if;

  v_total    := greatest(ceil(extract(epoch from (v_abo.finit_le - v_abo.commence_le)) / 86400)::integer, 1);
  v_restants := greatest(ceil(extract(epoch from (v_abo.finit_le - now())) / 86400)::integer, 1);

  -- Le prix d'une periode entiere pour un eleve, remise comprise.
  v_montant := ceil(
    v_diff * v_abo.prix_unitaire
      * (case when v_abo.formule = 'ANNEE' then 12 else 1 end)
      * (1 - v_abo.remise)
      * (v_restants::numeric / v_total)
  );

  insert into institution_invoices
    (institution_id, subscription_id, eleves, prix_unitaire, montant_gnf,
     motif, jours_factures, jours_periode)
  values
    (p_institution, v_abo.id, v_diff, v_abo.prix_unitaire, v_montant,
     'AJUSTEMENT', v_restants, v_total)
  returning id into v_ligne;

  return jsonb_build_object(
    'ligneId', v_ligne,
    'eleves', v_diff,
    'montantGnf', v_montant,
    'joursFactures', v_restants,
    'joursPeriode', v_total,
    'motif', 'AJUSTEMENT',
    'totalEleves', v_actuels
  );
end;
$$;

revoke all on function facturer_ecole(text, text, integer) from public;
revoke all on function facturer_ecole(text, text, integer) from anon;
revoke all on function facturer_ecole(text, text, integer) from authenticated;

-- =========================================================================
-- 5. L'acces est-il ouvert ?
-- =========================================================================
--
-- Une seule reponse, lue partout. Sans elle, chaque ecran redeciderait ce
-- que « abonne » veut dire, et l'un d'eux se tromperait.
create or replace function ecole_a_acces(p_institution text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from institution_subscriptions
     where institution_id = p_institution
       and finit_le > now()
  );
$$;

comment on function ecole_a_acces(text) is
  'Vrai tant que la fenetre court. Fermee, les donnees restent — c''est le '
  'service qui s''arrete, pas le compte.';

revoke all on function ecole_a_acces(text) from public;
revoke all on function ecole_a_acces(text) from anon;
revoke all on function ecole_a_acces(text) from authenticated;

-- L'ecole lit son abonnement. Aucune ecriture : souscrire passe par
-- `souscrire_ecole`, sous la cle de service — sinon une ecole s'offrirait
-- une fenetre de dix ans.
alter table institution_subscriptions enable row level security;

drop policy if exists abonnement_ecole_lecture on institution_subscriptions;
create policy abonnement_ecole_lecture on institution_subscriptions
  for select
  using (institution_id = my_institution_id());

-- =========================================================================
-- 6. Un club de revision est une ecole
-- =========================================================================
--
-- Decision du 30/10 : meme tarif, memes classes, memes groupes, meme
-- facturation. Il se distingue par `institutions.type`, et par rien d'autre.
--
-- Deux modeles pour la meme chose finiraient par diverger sur la
-- facturation — qui est precisement ce qu'on ne peut pas se permettre de
-- voir diverger.
--
-- `institutions.type` n'a aucune contrainte `check` : c'est une valeur parmi
-- d'autres, et il n'y a donc rien a migrer. Seul le commentaire de 0001
-- enumere les types, et il ne les enumere plus tous.
comment on column institutions.type is
  'SCHOOL | HIGH_SCHOOL | UNIVERSITY | INSTITUTE | TRAINING_CENTER | '
  'REVISION_CLUB | OTHER. Un club de revision est une ecole a tous les '
  'egards : meme tarif, memes classes, memes groupes.';


-- ---------------------------------------------------------------------
-- 0061_groupes_lus.sql
-- ---------------------------------------------------------------------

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


-- ---------------------------------------------------------------------
-- 0062_les_quiz.sql
-- ---------------------------------------------------------------------

-- Les quiz : un auteur, des etapes, des reponses dont une au moins est vraie.
--
-- =========================================================================
-- 1. Le brouillon vit en base des la premiere etape
-- =========================================================================
--
-- Le parcours demande est : une etape, « Continuer », une autre etape, …,
-- « Terminer ». Garder les etapes en memoire jusqu'a « Terminer » serait plus
-- simple a ecrire et perdrait tout si l'application se ferme — et une saisie
-- de huit etapes perdue ne se refait pas, on renonce.
--
-- Donc `status = 'DRAFT'` des la creation, chaque etape ecrite quand on
-- appuie sur « Continuer », et « Terminer » ne fait que publier.
--
-- Cela coute une ligne de quiz jamais publiee quand quelqu'un abandonne. Un
-- brouillon n'est dans aucun catalogue : il ne derange personne.
--
-- =========================================================================
-- 2. LES REPONSES NE PARTENT JAMAIS AU CLIENT
-- =========================================================================
--
-- C'est la contrainte qui decide de toute la forme de ce fichier.
--
-- `quiz_answers.correcte` est la correction. Si le telephone la recoit, le
-- quiz ne mesure plus rien : il suffit de lire la reponse de l'API. Et l'APK
-- circule par Bluetooth — il se decompile en quelques minutes, donc « le
-- client ne regardera pas » n'est pas une hypothese tenable.
--
-- Or **RLS filtre des lignes, pas des colonnes.** Aucune politique ne peut
-- rendre `quiz_answers` lisible en cachant `correcte`.
--
-- Trois voies etaient possibles :
--
--   a. un droit par colonne (`revoke select (correcte) …`) — Postgres le sait
--      faire, mais un `select *` de PostgREST echoue alors au lieu de filtrer,
--      et la premiere route qui en fait un tombe en 42501 sans qu'on comprenne ;
--   b. une vue sans la colonne — il faut encore interdire la table dessous,
--      donc c'est la voie (c) plus une vue ;
--   c. **personne ne lit ces tables directement.** Aucune politique de
--      lecture : RLS refuse par defaut. Les etapes arrivent par une fonction
--      qui n'emet PAS la correction, et celle-ci se demande separement.
--
-- (c), parce qu'elle ne depend d'aucun detail de PostgREST et qu'on ne peut
-- pas l'affaiblir par distraction : ajouter une colonne secrete a
-- `quiz_answers` demain ne l'expose pas, alors qu'avec (a) il faudrait penser
-- a la revoquer aussi.
--
-- =========================================================================
-- 3. « Au moins une reponse vraie » n'est PAS une contrainte de ligne
-- =========================================================================
--
-- Je l'avais notee comme une contrainte. Elle ne peut pas en etre une : la
-- regle porte sur l'ENSEMBLE des reponses d'une etape, et un `check` ne voit
-- qu'une ligne.
--
-- Un `constraint trigger deferrable` verifierait au commit — mais le
-- professeur saisit ses reponses une par une, et la premiere qu'il tape est
-- souvent la fausse. La regle rendrait la saisie normale impossible.
--
-- Elle est donc verifiee **a la publication**, par `publier_quiz`. C'est le
-- seul moment ou elle doit etre vraie, et c'est le moment ou un manquement
-- cesse d'etre un brouillon en cours pour devenir un quiz que personne ne
-- peut reussir.

create table if not exists quizzes (
  id          text primary key default gen_random_uuid()::text,
  teacher_id  text not null references teachers (id) on delete cascade,

  title       text not null check (length(btrim(title)) between 1 and 120),

  -- Le type de quiz. Une seule valeur aujourd'hui.
  --
  -- La colonne existe des maintenant parce que la demande dit « le PREMIER
  -- type est Question-reponses ». Un second type ajoute sans colonne
  -- obligerait a migrer les lignes deja ecrites, et une migration de donnees
  -- est la chose la plus chere a faire tard.
  kind        text not null default 'QA' check (kind in ('QA')),

  -- Le classement, dans la meme forme que `video_courses` : une matiere, et
  -- des niveaux joints par des virgules. C'est ce qui range le quiz au
  -- catalogue et dans le compte d'un eleve.
  subject_id  text references subjects (id) on delete set null,
  level_ids   text not null default '',

  -- DRAFT tant qu'on saisit, PUBLISHED apres « Terminer », HIDDEN pour le
  -- retirer sans le supprimer. Les trois memes valeurs que `video_courses` :
  -- deux vocabulaires pour un meme etat produisent du code qui en oublie un.
  status      text not null default 'DRAFT'
                check (status in ('DRAFT', 'PUBLISHED', 'HIDDEN')),

  -- PUBLIC par defaut, contrairement aux ecoles et aux promotions.
  --
  -- Ici le defaut ne decide de rien pour l'existant — la table est neuve. Il
  -- dit l'intention : un quiz est fait pour etre passe, et la demande le
  -- place au catalogue dans une section gratuite.
  visibility  text not null default 'PUBLIC'
                check (visibility in ('PUBLIC', 'PRIVATE')),

  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table quizzes is
  'Un quiz. DRAFT des la premiere etape : garder la saisie en memoire '
  'jusqu''a « Terminer » perdrait huit etapes a la premiere fermeture.';

create index if not exists quizzes_auteur_idx
  on quizzes (teacher_id, status);

-- L'index du catalogue, dans l'ordre de l'ordre, sur la seule population
-- interrogee. Meme forme que `video_courses_vitrine_idx`.
create index if not exists quizzes_vitrine_idx
  on quizzes (visibility, created_at desc)
  where status = 'PUBLISHED';

create table if not exists quiz_steps (
  id        text primary key default gen_random_uuid()::text,
  quiz_id   text not null references quizzes (id) on delete cascade,

  -- Le rang affiche : « 2/2 » sur le croquis. Il est porte, pas deduit d'un
  -- ordre d'insertion : reenregistrer une etape ne doit pas la deplacer.
  position  integer not null check (position >= 1),

  -- Le temps de l'etape. Six secondes par defaut, comme demande.
  --
  -- Les bornes sont la pour un cas banal : un champ de saisie laisse taper
  -- 0, et une etape de zero seconde est un quiz qu'on ne peut pas passer.
  secondes  integer not null default 6 check (secondes between 3 and 300),

  -- L'image est FACULTATIVE. Nulle, l'ecran affiche un « ? » a sa place —
  -- une vignette qui dit qu'il n'y en a pas, pas un vide.
  image_path text,

  question  text not null check (length(btrim(question)) between 1 and 500),

  created_at timestamptz not null default now(),

  unique (quiz_id, position)
);

comment on column quiz_steps.image_path is
  'Facultative. Nulle, l''ecran montre un « ? » : une vignette qui dit '
  'qu''il n''y a pas d''image, pas un trou.';

create table if not exists quiz_answers (
  id        text primary key default gen_random_uuid()::text,
  step_id   text not null references quiz_steps (id) on delete cascade,

  position  integer not null check (position >= 1),
  libelle   text not null check (length(btrim(libelle)) between 1 and 200),

  -- PLUSIEURS reponses peuvent etre vraies : la demande dit « celle(s) qui
  -- est/sont vraie(s) ». Un booleen par reponse l'exprime ; un
  -- `correct_answer_id` sur l'etape ne l'exprimerait pas, et s'en apercevoir
  -- apres coup voudrait dire migrer des donnees.
  correcte  boolean not null default false,

  unique (step_id, position)
);

comment on column quiz_answers.correcte is
  'La correction. Elle ne sort JAMAIS vers un client : voir l''en-tete de '
  '0062. Aucune politique de lecture sur cette table, et les etapes se '
  'servent par `quiz_a_passer`, qui n''emet pas cette colonne.';

/*
 * Creer le brouillon.
 *
 * Il ne porte qu'un titre a ce moment : la matiere et les niveaux se
 * precisent, le titre non — sans lui, la liste des brouillons du professeur
 * serait une suite de lignes identiques.
 */
create or replace function creer_quiz(
  p_user     uuid,
  p_titre    text,
  p_kind     text default 'QA',
  p_matiere  text default null,
  p_niveaux  text default ''
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prof text;
  v_quiz text;
begin
  select id into v_prof from teachers where user_id = p_user;
  if v_prof is null then
    raise exception 'seul un professeur cree un quiz' using errcode = '42501';
  end if;

  insert into quizzes (teacher_id, title, kind, subject_id, level_ids)
  values (
    v_prof,
    btrim(coalesce(p_titre, '')),
    coalesce(p_kind, 'QA'),
    p_matiere,
    coalesce(p_niveaux, '')
  )
  returning id into v_quiz;

  return v_quiz;
end;
$$;

comment on function creer_quiz(uuid, text, text, text, text) is
  'Ouvre un brouillon de quiz. Le brouillon vit en base des la premiere '
  'etape : une saisie perdue ne se refait pas.';

revoke all on function creer_quiz(uuid, text, text, text, text) from public;
revoke all on function creer_quiz(uuid, text, text, text, text) from anon;
revoke all on function creer_quiz(uuid, text, text, text, text) from authenticated;

/*
 * Enregistrer une etape et ses reponses.
 *
 * --- Pourquoi une fonction, et pas deux appels PostgREST --------------
 *
 * Une etape sans ses reponses est une etape que personne ne peut passer.
 * PostgREST n'a pas de transaction : en deux appels, une coupure entre les
 * deux laisse exactement cela en base, et rien ne le signale.
 *
 * --- Pourquoi on efface les reponses avant de les reecrire ------------
 *
 * Appuyer deux fois sur « Continuer » — une main qui glisse, un reseau qui
 * repond en retard — doit donner le meme etat, pas des reponses en double.
 * Et le professeur qui revient sur une etape peut en avoir RETIRE une : un
 * `on conflict` par rang laisserait la quatrieme reponse d'avant.
 */
create or replace function enregistrer_etape(
  p_quiz      text,
  p_user      uuid,
  p_position  integer,
  p_secondes  integer,
  p_image     text,
  p_question  text,
  -- [{ "libelle": "...", "correcte": true }, ...]
  p_reponses  jsonb
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_etape   text;
  v_reponse jsonb;
  v_rang    integer := 0;
begin
  if not exists (
    select 1
      from quizzes q
      join teachers t on t.id = q.teacher_id
     where q.id = p_quiz
       and t.user_id = p_user
  ) then
    raise exception 'quiz inaccessible' using errcode = '42501';
  end if;

  insert into quiz_steps (quiz_id, position, secondes, image_path, question)
  values (
    p_quiz,
    p_position,
    coalesce(p_secondes, 6),
    p_image,
    btrim(coalesce(p_question, ''))
  )
  on conflict (quiz_id, position) do update
    set secondes = excluded.secondes,
        image_path = excluded.image_path,
        question = excluded.question
  returning id into v_etape;

  delete from quiz_answers where step_id = v_etape;

  for v_reponse in
    select * from jsonb_array_elements(coalesce(p_reponses, '[]'::jsonb))
  loop
    v_rang := v_rang + 1;
    insert into quiz_answers (step_id, position, libelle, correcte)
    values (
      v_etape,
      v_rang,
      btrim(coalesce(v_reponse->>'libelle', '')),
      coalesce((v_reponse->>'correcte')::boolean, false)
    );
  end loop;

  update quizzes set updated_at = now() where id = p_quiz;

  return v_etape;
end;
$$;

comment on function enregistrer_etape(text, uuid, integer, integer, text, text, jsonb) is
  'Une etape et ses reponses, en une transaction. En deux appels PostgREST, '
  'une coupure laisse une etape sans reponse — passable par personne.';

revoke all on function enregistrer_etape(text, uuid, integer, integer, text, text, jsonb) from public;
revoke all on function enregistrer_etape(text, uuid, integer, integer, text, text, jsonb) from anon;
revoke all on function enregistrer_etape(text, uuid, integer, integer, text, text, jsonb) from authenticated;

/*
 * Publier — et c'est ici que se verifie « au moins une reponse vraie ».
 *
 * Les trois refus, et ce qu'ils evitent :
 *
 *   * **aucune etape** — un quiz vide au catalogue, qu'on ouvre et qui se
 *     termine aussitot ;
 *   * **moins de deux reponses** — une seule reponse n'est pas une question ;
 *   * **aucune reponse vraie** — l'etape ne peut pas etre reussie, et cela ne
 *     se voit qu'en passant le quiz. C'est le defaut qui m'interesse le plus :
 *     il est invisible a l'auteur.
 *
 * On rend le RANG de l'etape fautive, pas son identifiant : c'est « 3/5 » que
 * le professeur voit a l'ecran, et c'est ce qu'il faut lui dire.
 */
create or replace function publier_quiz(p_quiz text, p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_etapes   integer;
  v_fautive  integer;
begin
  if not exists (
    select 1
      from quizzes q
      join teachers t on t.id = q.teacher_id
     where q.id = p_quiz
       and t.user_id = p_user
  ) then
    raise exception 'quiz inaccessible' using errcode = '42501';
  end if;

  select count(*) into v_etapes from quiz_steps where quiz_id = p_quiz;

  if v_etapes = 0 then
    raise exception 'un quiz sans etape ne se publie pas'
      using errcode = '23514';
  end if;

  select s.position into v_fautive
    from quiz_steps s
   where s.quiz_id = p_quiz
     and (
       (select count(*) from quiz_answers a where a.step_id = s.id) < 2
       or not exists (
         select 1 from quiz_answers a where a.step_id = s.id and a.correcte
       )
     )
   order by s.position
   limit 1;

  if v_fautive is not null then
    raise exception
      'etape % : il faut au moins deux reponses, dont une vraie', v_fautive
      using errcode = '23514';
  end if;

  update quizzes
     set status = 'PUBLISHED',
         updated_at = now()
   where id = p_quiz;

  return jsonb_build_object('quizId', p_quiz, 'etapes', v_etapes);
end;
$$;

comment on function publier_quiz(text, uuid) is
  'Publie un quiz apres l''avoir verifie. « Au moins une reponse vraie » se '
  'verifie ICI et pas par une contrainte : la regle porte sur l''ensemble '
  'des reponses d''une etape, et un trigger differe rendrait la saisie '
  'normale impossible — la premiere reponse tapee est souvent la fausse.';

revoke all on function publier_quiz(text, uuid) from public;
revoke all on function publier_quiz(text, uuid) from anon;
revoke all on function publier_quiz(text, uuid) from authenticated;

/*
 * Un quiz a passer, SANS la correction.
 *
 * Cette fonction est la raison pour laquelle `quiz_answers` n'a aucune
 * politique de lecture. Elle emet `id`, `libelle` et `position` — jamais
 * `correcte`.
 *
 * Elle ne rend que les quiz PUBLIES. Un brouillon se lit par son auteur, par
 * un autre chemin : sans ce filtre, connaitre un identifiant suffirait a lire
 * le quiz de quelqu'un avant qu'il le publie.
 */
create or replace function quiz_a_passer(p_quiz text)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
           'id', q.id,
           'title', q.title,
           'kind', q.kind,
           'subjectId', q.subject_id,
           'levelIds', q.level_ids,
           'steps', coalesce(
             (
               select jsonb_agg(
                        jsonb_build_object(
                          'id', s.id,
                          'position', s.position,
                          'secondes', s.secondes,
                          'imagePath', s.image_path,
                          'question', s.question,
                          'answers', coalesce(
                            (
                              select jsonb_agg(
                                       jsonb_build_object(
                                         'id', a.id,
                                         'position', a.position,
                                         'libelle', a.libelle
                                       )
                                       order by a.position
                                     )
                                from quiz_answers a
                               where a.step_id = s.id
                            ),
                            '[]'::jsonb
                          )
                        )
                        order by s.position
                      )
                 from quiz_steps s
                where s.quiz_id = q.id
             ),
             '[]'::jsonb
           )
         )
    from quizzes q
   where q.id = p_quiz
     and q.status = 'PUBLISHED';
$$;

comment on function quiz_a_passer(text) is
  'Un quiz publie, sans la correction. C''est la seule porte de sortie des '
  'etapes vers un client : RLS filtre des lignes, pas des colonnes.';

revoke all on function quiz_a_passer(text) from public;
revoke all on function quiz_a_passer(text) from anon;
revoke all on function quiz_a_passer(text) from authenticated;

/*
 * « Tester le quiz » : le meme quiz, servi a son auteur.
 *
 * --- Pourquoi une seconde fonction plutot qu'un parametre -------------
 *
 * `quiz_a_passer` ne rend que les quiz PUBLIES, et ce filtre la protege : un
 * identifiant devine suffirait sinon a lire le brouillon de quelqu'un.
 *
 * Lui ajouter un `p_user` qui leve le filtre quand on est l'auteur melerait
 * deux autorisations dans une condition — et la prochaine personne qui
 * touche a cette condition devra comprendre les deux a la fois. Deux
 * fonctions, deux phrases : « publie, pour tous » et « le mien, quel que
 * soit son etat ».
 *
 * --- Et elle n'emet pas la correction non plus -------------------------
 *
 * L'auteur la connait, donc la cacher ne protege rien de LUI. C'est l'essai
 * qu'on protege : tester un quiz sert a voir ce qu'un eleve verra. Si l'essai
 * recevait la correction, il n'exercerait pas le meme chemin que le passage
 * reel, et c'est exactement le genre d'ecart qui fait qu'un defaut ne se
 * montre qu'en production.
 */
create or replace function quiz_pour_essai(p_quiz text, p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
           'id', q.id,
           'title', q.title,
           'kind', q.kind,
           'status', q.status,
           'essai', true,
           'steps', coalesce(
             (
               select jsonb_agg(
                        jsonb_build_object(
                          'id', s.id,
                          'position', s.position,
                          'secondes', s.secondes,
                          'imagePath', s.image_path,
                          'question', s.question,
                          'answers', coalesce(
                            (
                              select jsonb_agg(
                                       jsonb_build_object(
                                         'id', a.id,
                                         'position', a.position,
                                         'libelle', a.libelle
                                       )
                                       order by a.position
                                     )
                                from quiz_answers a
                               where a.step_id = s.id
                            ),
                            '[]'::jsonb
                          )
                        )
                        order by s.position
                      )
                 from quiz_steps s
                where s.quiz_id = q.id
             ),
             '[]'::jsonb
           )
         )
    from quizzes q
    join teachers t on t.id = q.teacher_id
   where q.id = p_quiz
     and t.user_id = p_user;
$$;

comment on function quiz_pour_essai(text, uuid) is
  'Le quiz de son auteur, quel que soit son etat, et sans la correction : un '
  'essai doit exercer le meme chemin qu''un passage reel.';

revoke all on function quiz_pour_essai(text, uuid) from public;
revoke all on function quiz_pour_essai(text, uuid) from anon;
revoke all on function quiz_pour_essai(text, uuid) from authenticated;

/*
 * Corriger une etape.
 *
 * --- Pourquoi la correction se demande au serveur ----------------------
 *
 * C'est l'autre moitie du dispositif. Le client ne recoit jamais `correcte`,
 * donc il ne peut pas corriger lui-meme : il envoie ce qui a ete coche, et le
 * serveur dit juste ou faux.
 *
 * On rend AUSSI les bonnes reponses — mais seulement en reponse a une
 * tentative. Un quiz qui donne une note sans dire la bonne reponse n'apprend
 * rien, et c'est tout le propos ici.
 *
 * --- Ce qui n'est PAS ecrit -------------------------------------------
 *
 * Rien. Cette fonction est `stable` : elle corrige, elle n'enregistre pas.
 *
 * Conserver les tentatives demande de trancher ce que vaut une etape dont le
 * temps est ecoule — fausse, ou non repondue ? — et cette question n'est pas
 * tranchee. Ecrire des notes avant de le savoir mettrait la mauvaise reponse
 * dans des donnees, et une donnee fausse est la chose la plus chere a
 * corriger. La table des tentatives attend donc cette decision.
 */
create or replace function corriger_etape(p_etape text, p_cochees text[])
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
           'stepId', p_etape,
           -- Juste = l'ensemble coche est EXACTEMENT l'ensemble des vraies.
           -- Plusieurs reponses peuvent etre vraies : en cocher une sur deux
           -- n'est pas une reussite partielle, c'est une erreur.
           'juste', (
             select coalesce(
                      array_agg(a.id order by a.id) filter (where a.correcte),
                      '{}'::text[]
                    )
                    = coalesce(
                      (select array_agg(x order by x)
                         from unnest(coalesce(p_cochees, '{}'::text[])) x),
                      '{}'::text[]
                    )
               from quiz_answers a
              where a.step_id = p_etape
           ),
           'correctes', coalesce(
             (
               select jsonb_agg(a.id order by a.position)
                 from quiz_answers a
                where a.step_id = p_etape
                  and a.correcte
             ),
             '[]'::jsonb
           )
         );
$$;

comment on function corriger_etape(text, text[]) is
  'Dit juste ou faux, et quelles reponses etaient bonnes. N''ecrit rien : '
  'conserver une tentative demande d''abord de trancher ce que vaut une '
  'etape dont le temps est ecoule.';

revoke all on function corriger_etape(text, text[]) from public;
revoke all on function corriger_etape(text, text[]) from anon;
revoke all on function corriger_etape(text, text[]) from authenticated;

/*
 * Le catalogue : les quiz publies et publics.
 *
 * --- Pourquoi une fonction pour une simple liste -----------------------
 *
 * L'ecran montre le nombre d'etapes de chaque quiz — c'est ce qui dit si on a
 * trois minutes ou vingt. Ce nombre se compte dans `quiz_steps`, que les roles
 * client ne lisent pas, et c'est voulu : voir l'en-tete du fichier.
 *
 * En PostgREST il faudrait soit ouvrir `quiz_steps` a la lecture — donc
 * renoncer au dispositif qui protege la correction — soit faire une seconde
 * requete par quiz. La fonction rend la liste et les comptes en une lecture.
 *
 * --- Le filtre est DANS la fonction ------------------------------------
 *
 * `security definer` : les politiques de `quizzes` ne s'appliquent pas ici.
 * Le `where status = 'PUBLISHED' and visibility = 'PUBLIC'` n'est donc pas une
 * redite de la politique, c'est **la seule** barriere sur ce chemin. L'oublier
 * publierait les brouillons de tout le monde.
 */
create or replace function quiz_catalogue(
  p_matiere text default null,
  p_niveau  text default null
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(ligne order by ligne->>'createdAt' desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
             'id', q.id,
             'title', q.title,
             'kind', q.kind,
             'subjectId', q.subject_id,
             'levelIds', q.level_ids,
             'teacherId', q.teacher_id,
             'etapes', (
               select count(*) from quiz_steps s where s.quiz_id = q.id
             ),
             'secondes', coalesce(
               (select sum(s.secondes) from quiz_steps s where s.quiz_id = q.id),
               0
             ),
             'createdAt', q.created_at
           ) as ligne
      from quizzes q
     where q.status = 'PUBLISHED'
       and q.visibility = 'PUBLIC'
       and (p_matiere is null or q.subject_id = p_matiere)
       -- Les niveaux sont joints par des virgules, comme sur `video_courses`.
       -- On encadre les deux cotes pour ne pas faire repondre « lvl_6 » a une
       -- recherche de « lvl_6e ».
       and (
         p_niveau is null
         or (',' || q.level_ids || ',') like ('%,' || p_niveau || ',%')
       )
  ) s;
$$;

comment on function quiz_catalogue(text, text) is
  'Les quiz publies et publics, avec leur nombre d''etapes. Le filtre est '
  'dans la fonction : `security definer` ignore les politiques, donc ce '
  'where est la seule barriere de ce chemin.';

revoke all on function quiz_catalogue(text, text) from public;
revoke all on function quiz_catalogue(text, text) from anon;
revoke all on function quiz_catalogue(text, text) from authenticated;

/*
 * Les quiz d'un professeur, brouillons compris.
 *
 * C'est l'ecran ou il retrouve une saisie interrompue. Sans lui, un brouillon
 * ecrit en base serait inatteignable — on aurait pris la peine de ne rien
 * perdre, et perdu le chemin pour y revenir.
 */
create or replace function quiz_de_professeur(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(ligne order by ligne->>'updatedAt' desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
             'id', q.id,
             'title', q.title,
             'kind', q.kind,
             'subjectId', q.subject_id,
             'levelIds', q.level_ids,
             'status', q.status,
             'visibility', q.visibility,
             'etapes', (
               select count(*) from quiz_steps s where s.quiz_id = q.id
             ),
             'updatedAt', q.updated_at
           ) as ligne
      from quizzes q
      join teachers t on t.id = q.teacher_id
     where t.user_id = p_user
  ) s;
$$;

comment on function quiz_de_professeur(uuid) is
  'Les quiz d''un professeur, brouillons compris : c''est le chemin de '
  'retour vers une saisie interrompue.';

revoke all on function quiz_de_professeur(uuid) from public;
revoke all on function quiz_de_professeur(uuid) from anon;
revoke all on function quiz_de_professeur(uuid) from authenticated;

-- === RLS ================================================================
--
-- `quizzes` : la vitrine est publique — titre, matiere, niveau. Rien de
-- secret n'y est, et le catalogue doit pouvoir la lire.
--
-- `quiz_steps` et `quiz_answers` : **aucune politique de lecture**. Ce n'est
-- pas un oubli, c'est le dispositif decrit en tete de fichier. RLS refuse par
-- defaut, donc ni `anon` ni `authenticated` ne lit ces tables, et la
-- correction ne peut pas fuir par une requete directe.

alter table quizzes enable row level security;
alter table quiz_steps enable row level security;
alter table quiz_answers enable row level security;

drop policy if exists quizzes_vitrine on quizzes;
create policy quizzes_vitrine on quizzes
  for select
  using (status = 'PUBLISHED' and visibility = 'PUBLIC');

drop policy if exists quizzes_son_auteur on quizzes;
create policy quizzes_son_auteur on quizzes
  for all
  using (teacher_id = my_teacher_id())
  with check (teacher_id = my_teacher_id());


-- ---------------------------------------------------------------------
-- 0063_quiz_du_direct.sql
-- ---------------------------------------------------------------------

-- Un cours en direct peut porter un quiz (demande du 30/10).
--
-- =========================================================================
-- Pourquoi sur le COURS, et non sur la seance
-- =========================================================================
--
-- Demande : « while creating a direct course a teacher can attach a quizz if
-- one is available ».
--
-- C'est donc au moment de creer le cours, et un cours en direct porte des
-- seances recurrentes : « Maths 3e, mardi 18 h », generees chaque nuit par
-- `/live/sessions/generate`. La colonne va sur `live_courses`, et toutes ses
-- seances en heritent.
--
-- Sur `live_sessions`, il faudrait la reporter a chaque generation — donc le
-- generateur devrait la recopier, et la seance creee la nuit ou quelqu'un
-- change le quiz porterait l'ancien. Un etat recopie est un etat qui derive.
--
-- =========================================================================
-- `on delete set null`, et pas `cascade`
-- =========================================================================
--
-- Supprimer un quiz ne doit pas supprimer un cours en direct, ni ses seances,
-- ni les places que des familles ont payees. Le cours perd son quiz, et c'est
-- tout ce qui doit arriver.
--
-- C'est le genre de choix qui ne se remarque qu'une fois : un `cascade` ici
-- effacerait des seances reservees le jour ou un professeur nettoie ses
-- brouillons de quiz.
--
-- =========================================================================
-- ⚠ Ce fichier a ete tronque par accident, et reecrit
-- =========================================================================
--
-- Le 30/10, une de mes commandes l'a reduit a deux octets. Il etait **non
-- suivi par git** — ecrit le jour meme — donc rien ne pouvait le restaurer.
--
-- Il a ete reecrit depuis la version affichee dans l'editeur, puis **recoupe
-- avec la base** : `live_courses.quiz_id` y est, `attacher_quiz_au_direct`
-- repond `42501 cours inaccessible` sur un cours inexistant, et
-- `quiz_du_direct` n'existe pas. Le fichier et la base disent donc la meme
-- chose.
--
-- La lecon n'est pas « faire attention » : c'est qu'une migration neuve
-- merite d'etre versionnee le jour ou elle est ecrite. Un fichier suivi se
-- restaure ; celui-la ne se restaurait pas.

alter table live_courses
  add column if not exists quiz_id text
  references quizzes (id) on delete set null;

comment on column live_courses.quiz_id is
  'Le quiz attache a ce cours en direct, facultatif. Sur le cours et non la '
  'seance : les seances sont generees chaque nuit, et un etat recopie '
  'derive. `set null` parce que supprimer un quiz ne doit pas effacer des '
  'seances que des familles ont payees.';

-- Les cours qui en portent un, pour la lecture de la grille. Index partiel :
-- la majorite des cours n'en aura pas.
create index if not exists live_courses_quiz_idx
  on live_courses (quiz_id)
  where quiz_id is not null;

/*
 * Attacher un quiz a un cours en direct.
 *
 * --- Les deux refus, et pourquoi ils sont ICI -------------------------
 *
 * Une route pourrait verifier les deux choses avant d'ecrire. Elle le fait
 * d'ailleurs, pour rendre un message lisible. Mais la verification qui
 * COMPTE est celle-ci, parce qu'elle ne peut pas etre oubliee par un second
 * chemin d'ecriture — et il y en aura un : la modification d'un cours.
 *
 *   1. **le quiz est le sien.** Sans ce controle, un professeur attacherait
 *      le quiz de quelqu'un d'autre a son cours payant. Ce n'est pas une
 *      fuite de donnees — un quiz publie est public — c'est une
 *      appropriation : son cours annoncerait le travail d'un autre ;
 *
 *   2. **le quiz est PUBLIE.** Un brouillon attache serait annonce aux
 *      familles qui reservent, et `quiz_a_passer` ne rend que les quiz
 *      publies : elles verraient « Quiz introuvable » apres avoir paye une
 *      place. Le defaut ne se verrait qu'apres l'achat.
 */
create or replace function attacher_quiz_au_direct(
  p_cours text,
  p_user  uuid,
  p_quiz  text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prof text;
begin
  select t.id into v_prof
    from live_courses c
    join teachers t on t.id = c.teacher_id
   where c.id = p_cours
     and t.user_id = p_user;

  if v_prof is null then
    raise exception 'cours inaccessible' using errcode = '42501';
  end if;

  -- Detacher : on accepte le nul, c'est la facon de retirer un quiz.
  if p_quiz is null then
    update live_courses set quiz_id = null, updated_at = now()
     where id = p_cours;
    return jsonb_build_object('coursId', p_cours, 'quizId', null);
  end if;

  if not exists (
    select 1
      from quizzes q
     where q.id = p_quiz
       and q.teacher_id = v_prof
       and q.status = 'PUBLISHED'
  ) then
    /*
     * Un seul message pour les trois cas — pas le sien, pas publie,
     * inexistant.
     *
     * Les distinguer dirait a un professeur si tel identifiant de quiz
     * existe et a qui il appartient. C'est peu, mais c'est gratuit a eviter,
     * et la meme regle vaut deja pour l'invitation d'un professeur par une
     * ecole.
     */
    raise exception 'quiz indisponible' using errcode = '23503';
  end if;

  update live_courses
     set quiz_id = p_quiz,
         updated_at = now()
   where id = p_cours;

  return jsonb_build_object('coursId', p_cours, 'quizId', p_quiz);
end;
$$;

comment on function attacher_quiz_au_direct(text, uuid, text) is
  'Attache un quiz publie de son auteur a son cours en direct, ou le '
  'detache avec un nul. Les deux refus sont ici et non dans la route : un '
  'second chemin d''ecriture oublierait le controle, pas la fonction.';

revoke all on function attacher_quiz_au_direct(text, uuid, text) from public;
revoke all on function attacher_quiz_au_direct(text, uuid, text) from anon;
revoke all on function attacher_quiz_au_direct(text, uuid, text) from authenticated;

/*
 * --- Il y avait ici une fonction `quiz_du_direct`, retiree le 30/10 ----
 *
 * Elle rendait le quiz annonce par un cours en direct, en ne le rendant que
 * s'il etait **encore publie** — un professeur peut masquer un quiz apres
 * l'avoir attache, et une jointure nue continuerait de le nommer.
 *
 * La regle etait juste. **Rien ne l'appelait.**
 *
 * `check:fonctions` l'a dit en la comptant parmi les fonctions que le Worker
 * n'invoque pas, et le commentaire de la route affirmait pendant ce temps
 * qu'un « ecran de detail » s'en servait — un ecran qui n'existe pas. La
 * regle dormait dans une fonction morte, et la grille annoncait sans filtrer.
 *
 * Le filtre vit desormais dans `GET /live/sessions`, qui est le seul endroit
 * qui en a besoin. Une regle a un seul lecteur n'a pas besoin d'une fonction :
 * elle a besoin d'etre appliquee la ou on lit.
 *
 * Si un ecran de detail arrive un jour et redemande la meme chose, c'est
 * alors qu'il faudra la remonter en base — avec deux lecteurs, le risque
 * change de nature.
 */


-- ---------------------------------------------------------------------
-- 0064_leleve_a_son_compte.sql
-- ---------------------------------------------------------------------

-- =========================================================================
-- 0064 — L'eleve a son compte, et le parent disparait
-- =========================================================================
--
-- Demande du 30/10 : « remplace le nom parent par eleve, aucun parent
-- n'utilisera l'application, c'est pour les eleves seulement ; enleve le
-- comportement d'ajouter ses enfants, c'est directement l'eleve qui a un
-- compte. »
--
-- --- Ce que cela change dans le modele -----------------------------------
--
-- La table `parents` n'a jamais ete « les parents » : c'est le **compte
-- cote apprenant**. La preuve est dans les donnees — au moment de cette
-- migration, ses dix lignes se repartissent en cinq comptes PARENT et cinq
-- comptes STUDENT. Les deux roles s'en servaient deja.
--
-- Elle devient donc `students`, ce qu'elle etait en pratique. Et `children`
-- disparait : l'eleve n'est plus designe par quelqu'un d'autre, il est le
-- titulaire du compte.
--
-- Ce que `children` portait et qui appartient maintenant a l'eleve :
-- `level_id`, `school_name`, `status`, `institution_id`, `filiere_id`,
-- `subject_ids`. Son `first_name` et son `last_name`, eux, ne montent pas :
-- le nom du titulaire est deja dans `profiles`.
--
-- --- Ce que cette migration ne touche pas, et pourquoi --------------------
--
-- **`course_comments.parent_id` et `chat_groups.parent_id` restent.** Ce ne
-- sont pas des parents d'eleve : ce sont des liens d'arbre — le commentaire
-- auquel on repond, le groupe dont une matiere depend. Les renommer
-- casserait les fils de discussion et l'arborescence des classes. C'est le
-- piege de cette migration : `parent_id` nomme deux choses sans rapport.
--
-- **Les politiques RLS ne sont pas reecrites.** Postgres garde les
-- politiques sous forme d'arbre analyse, reference par identifiant de
-- colonne et non par nom : un `rename` les suit donc automatiquement, sans
-- fenetre ou la table serait ouverte.
--
-- Ce qui ne suit pas, c'est le **corps** de `my_parent_id()` : une fonction
-- `language sql` garde son texte, et son `select ... from parents` ne
-- trouverait plus rien. D'ou `my_student_id()`, et `my_parent_id()` reduite
-- a un alias.
--
-- ⚠ **DECISION OUVERTE.** L'alias reste parce qu'une quarantaine de
-- politiques l'appellent, et qu'on ne peut pas lire leur definition vivante
-- depuis ce poste : il n'y a pas d'acces SQL direct, seulement PostgREST.
-- Reecrire de memoire quarante predicats dont RLS est **l'unique barriere**
-- est le genre de travail ou une erreur ne se voit pas — elle ouvre une
-- table. L'alias ne coute rien a l'execution et ne change aucun droit. Le
-- renommage des appels se fera quand on pourra enumerer `pg_policies`.
--
-- --- Les deux vues qui lisaient `children` --------------------------------
--
-- `attendance_detail` et `ecoles_connues` la joignent. Sans les refaire,
-- `drop table children` echoue sur la dependance — et c'est tant mieux :
-- Postgres refuse de laisser une vue pendante.
--
-- `attendance_detail` meritait une relecture. Son `child_name` etait **nul
-- pour le professeur**, et c'etait voulu : la vue est en `security_invoker`,
-- la jointure passait par la politique « enfants : geres par le parent », et
-- celle-ci n'ouvrait rien a l'enseignant. La note d'origine le dit : « ce
-- n'est pas un defaut a corriger en elargissant cette politique, c'est la
-- limite qui fait que la fiche d'un enfant reste chez ses parents. »
--
-- La vue refaite garde **exactement ce mecanisme** : elle joint `profiles`
-- en `security_invoker`, donc c'est la politique de `profiles` qui decide,
-- comme c'etait celle de `children` avant. Rien n'est elargi ici. Si la
-- politique de `profiles` se trouve plus ouverte que ne l'etait celle de
-- `children`, l'enseignant verrait un nom qu'il ne voyait pas — c'est a
-- verifier sur la base, et c'est note comme tel plutot que suppose.
--
-- --- Les donnees au moment de l'ecriture ---------------------------------
--
--   parents 10 · children 4 · course_purchases 3 · session_enrolments 1
--   conversations, enrolment_requests, tutoring_requests, work_contracts : 0
--   profils : TEACHER 45 · PARENT 5 · STUDENT 5
--
-- Les quatre enfants appartiennent a quatre parents differents : la fusion
-- est donc exacte, un enfant par compte. Le `distinct on` qui suit n'est pas
-- une precaution de style — il rend la migration deterministe si elle est
-- rejouee sur une base ou quelqu'un aurait declare deux enfants.

begin;

-- --- 1. La table prend le nom de ce qu'elle contient ----------------------

alter table parents rename to students;

-- --- 2. Ce que l'enfant portait monte sur l'eleve -------------------------

alter table students
  add column if not exists level_id       text references levels (id),
  add column if not exists school_name    text,
  add column if not exists status         text not null default 'SEEKING'
    check (status in ('ENROLLED', 'SEEKING')),
  add column if not exists institution_id text
    references institutions (id) on delete set null,
  add column if not exists filiere_id     text
    references filieres (id) on delete set null,
  add column if not exists subject_ids    text not null default '';

update students s
set level_id       = coalesce(s.level_id, c.level_id),
    school_name    = coalesce(s.school_name, c.school_name),
    status         = coalesce(c.status, s.status),
    institution_id = coalesce(s.institution_id, c.institution_id),
    filiere_id     = coalesce(s.filiere_id, c.filiere_id),
    subject_ids    = case
                       when coalesce(c.subject_ids, '') <> '' then c.subject_ids
                       else s.subject_ids
                     end
from (
  select distinct on (parent_id)
         parent_id, level_id, school_name, status,
         institution_id, filiere_id, subject_ids
  from children
  order by parent_id, created_at
) c
where c.parent_id = s.id;

create index if not exists students_level_idx on students (level_id);

-- --- 3. Les colonnes disent l'eleve ---------------------------------------
--
-- Six tables, et six seulement. `course_comments` et `chat_groups` gardent
-- leur `parent_id` : voir l'en-tete.

alter table tutoring_requests  rename column parent_id to student_id;
alter table enrolment_requests rename column parent_id to student_id;
alter table work_contracts     rename column parent_id to student_id;
alter table course_purchases   rename column parent_id to student_id;
alter table conversations      rename column parent_id to student_id;
alter table session_enrolments rename column parent_id to student_id;

-- --- 4. La fonction, et son alias de compatibilite ------------------------

create or replace function my_student_id() returns text as $$
  select id from students where user_id = auth.uid();
$$ language sql stable security definer set search_path = public;

-- Appelee par une quarantaine de politiques. Elle ne lit rien de plus
-- qu'avant et ne prend aucun argument : elle derive de `auth.uid()` seule,
-- donc on ne peut pas lui demander les donnees de quelqu'un d'autre. C'est
-- la meme exemption que les quatre fonctions ouvertes de 0037 et 0044, que
-- `fonctions-fermees.test.ts` porte avec sa raison.
create or replace function my_parent_id() returns text as $$
  select my_student_id();
$$ language sql stable security definer set search_path = public;

comment on function my_parent_id() is
  'Alias de my_student_id(), garde le temps que les politiques soient '
  'renommees (0064). Ne pas appeler dans du code neuf.';

-- --- 5. La politique qui verifiait l'enfant ------------------------------
--
-- La seule qui lise `children` depuis une autre table. Sans elle, le `drop
-- table` echouerait sur la dependance — et surtout, la verification qu'elle
-- portait n'a plus d'objet : l'eleve s'inscrit pour lui-meme.

drop policy if exists "inscriptions : depot par le parent" on enrolment_requests;

create policy "inscriptions : depot par l'eleve" on enrolment_requests
  for insert with check (student_id = my_student_id());

-- --- 6. Les deux vues qui joignaient `children` ---------------------------

drop view if exists attendance_detail;

create or replace view attendance_detail
  with (security_invoker = true) as
select a.id,
       a.session_id,
       a.enrolment_id,
       a.user_id,
       a.joined_at,
       a.left_at,
       a.minutes,
       case
         when a.left_at is null
           then greatest(0, floor(extract(epoch from (now() - a.joined_at)) / 60))::integer
         else a.minutes
       end as minutes_so_far,
       e.student_id,
       -- Le nom du titulaire du compte, et plus celui d'un enfant declare.
       -- `security_invoker` : c'est la politique de `profiles` qui decide
       -- qui le lit, comme c'etait celle de `children` avant.
       pr.first_name as student_name,
       s.starts_at,
       s.duration_minutes,
       s.status as session_status,
       lc.id    as live_course_id,
       lc.title as course_title,
       lc.teacher_id,
       sub.id   as subject_id,
       sub.name as subject_name
  from session_attendance a
  join live_sessions s  on s.id  = a.session_id
  join live_courses  lc on lc.id = s.live_course_id
  left join session_enrolments e   on e.id  = a.enrolment_id
  left join students           st  on st.id = e.student_id
  left join profiles           pr  on pr.id = st.user_id
  left join subjects           sub on sub.id = lc.subject_id;

comment on view attendance_detail is
  'Presence lisible : eleve, matiere, minutes en cours. security_invoker, '
  'donc la politique de session_attendance s''applique.';

drop view if exists ecoles_connues;

create or replace view ecoles_connues as
  select distinct nom
    from (
      select name             as nom from institutions
      union all
      select school_name      as nom from students
      union all
      select institution_name as nom from teacher_experiences
    ) as tout
   where nom is not null and btrim(nom) <> '';

-- --- 7. `children` disparait ----------------------------------------------
--
-- Ses colonnes dans les autres tables d'abord : une demande de cours a
-- domicile, une inscription et un contrat designaient l'enfant concerne.
-- Ils designent maintenant le titulaire du compte, qui est `student_id`.
--
-- --- La dependance que l'etape 5 n'avait pas vue (08/11) -------------------
--
-- L'etape 5 disait « la seule qui lise `children` depuis une autre table ».
-- C'etait vrai dans ce sens-la, et c'est le sens qu'on avait regarde : une
-- politique posee ailleurs qui va lire `children`.
--
-- Il en existait une dans l'autre sens — posee **sur** `children`, et qui lit
-- `enrolment_requests.child_id` :
--
--     ERROR: 2BP01: cannot drop column child_id of table enrolment_requests
--       because other objects depend on it
--     DETAIL: policy "enfants : visibles de l'etablissement sollicite" on
--       table children depends on column child_id of table enrolment_requests
--
-- Postgres supprime tout seul un index ou une contrainte qui portent sur une
-- colonne qu'on lache. Une politique et une vue, non : elles bloquent. Les
-- deux vues sont traitees a l'etape 6 ; cette politique-ci manquait.
--
-- Elle n'est pas recreee : `children` part dix lignes plus bas, et une
-- politique sans sa table n'a rien a garder.

drop policy if exists "enfants : visibles de l'etablissement sollicite"
  on children;

alter table tutoring_requests  drop column if exists child_id;
alter table enrolment_requests drop column if exists child_id;
alter table work_contracts     drop column if exists child_id;
alter table session_enrolments drop column if exists child_id;

drop table if exists children;

-- --- 8. Le role PARENT disparait ------------------------------------------
--
-- Les cinq comptes PARENT deviennent des comptes STUDENT. Ils gardent leur
-- fiche `students`, leurs achats et leurs inscriptions : seul le libelle du
-- role change, et la contrainte interdit desormais d'en creer d'autres.

-- --- Le garde-fou qu'il faut traverser, et par la porte prevue (08/11) ----
--
-- `profiles_guard()` refuse tout changement de role :
--
--     ERROR: P0001: Le role d'un compte ne se change pas depuis le client.
--     CONTEXT: PL/pgSQL function profiles_guard() line 4 at RAISE
--
-- C'est exactement son travail, et il n'y a rien a corriger en lui. Son
-- declencheur porte deja l'exemption :
--
--     when (current_setting('request.jwt.claim.role', true)
--             is distinct from 'service_role')
--
-- Depuis l'editeur SQL on est `postgres`, et ce reglage n'est pas pose : la
-- lecture rend NULL, `NULL is distinct from 'service_role'` vaut vrai, et le
-- garde se declenche. Une migration **est** le back-office que la clause
-- voulait laisser passer ; il suffit de le dire.
--
-- `set local` et non `set` : le reglage meurt avec la transaction. Et plutot
-- que `alter table ... disable trigger`, qui laisserait le garde eteint si la
-- migration echouait entre l'extinction et le rallumage — c'est-a-dire une
-- table ou n'importe qui peut se nommer ADMIN, sans que rien ne le signale.

-- --- Et le numero malforme qui bloque la ligne (08/11) --------------------
--
-- Second refus, sur la meme mise a jour :
--
--     ERROR: 23514: new row for relation "profiles" violates check
--       constraint "profiles_phone_national"
--     DETAIL: Failing row contains (da89193c-…, STUDENT, 646464994994, …)
--
-- Douze chiffres au lieu de neuf. Ce n'est pas cette migration qui l'a ecrit :
-- la contrainte est posee `not valid` precisement parce que des comptes
-- existants ne la respectent pas, et son propre commentaire l'annonce —
-- « acceptable pour des comptes d'essai, et cela ne l'est pas pour un vrai
-- compte », avec la ligne pour valider « une fois les onze corriges ».
--
-- `not valid` ne dispense que de la verification **initiale**. Toute mise a
-- jour de la ligne la revalide, et ce pour **toutes** ses colonnes : changer
-- le role rejoue la regle du telephone.
--
-- --- Pourquoi on ne corrige pas le numero ici ---------------------------
--
-- `646464994994` ne se repare pas par deduction. On lit bien un numero
-- guineen plausible dans ses neuf premiers chiffres, mais « plausible » ne
-- suffit pas : le numero **est** l'identite de connexion — l'adresse
-- d'authentification s'en deduit — et la colonne porte une contrainte
-- d'unicite. Deviner, c'est risquer de donner a Oumar Sylla le numero de
-- quelqu'un d'autre, ou de lui retirer l'acces a son compte. Une migration
-- n'a pas le droit de trancher cela ; un humain qui peut appeler, oui.
--
-- On retire donc la contrainte le temps de la mise a jour et on la remet
-- **telle qu'elle etait**, `not valid` comprise. La posture ne change pas
-- d'un cran : les lignes neuves et modifiees restent verifiees, les onze
-- anciennes restent tolerees, et la liste reste a corriger.

alter table profiles drop constraint if exists profiles_phone_national;

set local request.jwt.claim.role = 'service_role';

update profiles set role = 'STUDENT' where role = 'PARENT';

-- On rend la main tout de suite : la suite de cette migration n'a aucune
-- raison de s'executer sous la clé de service.
set local request.jwt.claim.role = default;

-- Remise a l'identique : neuf chiffres, et `not valid` parce que les
-- anciennes lignes ne la respectent toujours pas.
alter table profiles
  add constraint profiles_phone_national
  check (phone ~ '^[0-9]{9}$')
  not valid;

comment on constraint profiles_phone_national on profiles is
  'Neuf chiffres, sans indicatif ni separateur. L''affichage ajoute « +224 » '
  'et les espaces ; la colonne ne porte que les chiffres.';

alter table profiles drop constraint if exists profiles_role_check;
alter table profiles
  add constraint profiles_role_check
  check (role in ('TEACHER', 'INSTITUTION', 'STUDENT', 'ADMIN'));

-- --- 9. Les noms qui disaient « parent » ----------------------------------
--
-- Renommer une politique ne touche pas son predicat : c'est une etiquette.
-- On boucle plutot que d'enumerer, parce que la liste vivante n'est pas
-- lisible d'ici — et on exclut les deux tables ou « parent » veut dire
-- « noeud pere ».

do $$
declare p record;
begin
  for p in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and policyname ilike '%parent%'
      and tablename not in ('course_comments', 'chat_groups')
  loop
    execute format(
      'alter policy %I on %I.%I rename to %I',
      p.policyname, p.schemaname, p.tablename,
      replace(replace(p.policyname, 'parent', 'eleve'), 'Parent', 'Eleve')
    );
  end loop;
end $$;

alter index if exists enrolment_parent_idx          rename to enrolment_student_idx;
alter index if exists work_contracts_parent_idx     rename to work_contracts_student_idx;
alter index if exists conversations_parent_idx      rename to conversations_student_idx;
alter index if exists session_enrolments_parent_idx rename to session_enrolments_student_idx;

commit;


-- ---------------------------------------------------------------------
-- 0065_les_fonctions_restees.sql
-- ---------------------------------------------------------------------

-- =========================================================================
-- 0065 — Les trois fonctions que 0064 a laissees derriere
-- =========================================================================
--
-- A poser **immediatement apres 0064**. Entre les deux, l'application est
-- cassee sur trois chemins, et la cause ne se devine pas depuis l'ecran.
--
-- --- Le symptome ---------------------------------------------------------
--
-- Une simple lecture des elements d'un cours repond :
--
--     ERROR: 42703: column p.parent_id does not exist
--
-- La colonne n'existe plus, en effet : 0064 l'a renommee en `student_id` sur
-- six tables. Ce qui ne devait pas arriver, c'est qu'une fonction la demande
-- encore.
--
-- --- Pourquoi 0064 a cru que c'etait regle ------------------------------
--
-- Son en-tete dit, et c'est exact : « Postgres garde les politiques sous
-- forme d'arbre analyse, reference par identifiant de colonne et non par
-- nom : un rename les suit donc automatiquement. » Les politiques vont bien.
-- Les vues aussi — 0064 en a refait les deux qui lisaient `children`.
--
-- Mais une fonction `language sql` ou `plpgsql` garde son **texte**. 0064
-- l'avait vu — c'est toute la raison de `my_student_id()` et de l'alias
-- `my_parent_id()` — puis en a conclu que `my_parent_id()` etait la seule
-- concernee. Elle etait seulement la plus visible.
--
-- Trois autres fonctions portaient dans leur corps, en clair, soit la table
-- `parents`, soit une colonne `parent_id` d'une table renommee :
--
--   * `has_bought_course`          — `course_purchases.parent_id`
--   * `accorder_points_checkpoint` — `join parents p on p.id = e.parent_id`
--   * `est_membre_groupe`          — deux jointures, seances et contrats
--
-- Ce que cela cassait, pendant ce temps : l'acces a un cours achete,
-- l'appartenance a un groupe de discussion, et les points d'un point de
-- controle. Trois des quatre choses qu'un eleve fait de l'application.
--
-- --- Les deux fonctions qui gardent `parent_id`, et c'est voulu ---------
--
-- `creer_classe` et `groupes_de` le gardent : chez elles, `parent_id` est le
-- lien d'arbre de `chat_groups` — le groupe dont une matiere depend. C'est le
-- piege nomme dans l'en-tete de 0064, `parent_id` designe deux choses sans
-- rapport, et il vaut pour les fonctions autant que pour les colonnes.
--
-- --- Comment ces corps ont ete ecrits ----------------------------------
--
-- Pas de memoire. Ils sont repris **mot pour mot** du schema, avec deux
-- substitutions nommees par fonction et rien d'autre. `est_membre_groupe`
-- est la seule barriere de l'appartenance a un groupe : la reecrire a la
-- main ouvrirait ou fermerait des conversations, et ni l'une ni l'autre
-- erreur ne se verrait avant qu'un eleve lise le fil d'une autre classe.
--
-- Verifie apres substitution : plus aucune occurrence de `parents` ni de
-- `parent_id` dans les trois corps.

begin;

create or replace function has_bought_course(course text)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public
as $$
  select exists (
    select 1 from course_purchases p
    where p.course_id = course
      and p.student_id = my_student_id()
      and p.status = 'PAID'
  );
$$;

create or replace function accorder_points_checkpoint() returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  beneficiaire uuid;
begin
  -- La place payee porte le parent ; le parent porte le compte.
  select p.user_id into beneficiaire
    from session_enrolments e
    join students p on p.id = e.student_id
   where e.id = new.enrolment_id;

  perform crediter_points(
    beneficiaire,
    2,
    'Participation en séance',
    'checkpoint:' || new.checkpoint_id || ':' || new.enrolment_id
  );
  return new;
end;
$$;

create or replace function est_membre_groupe(groupe text, qui uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from chat_groups g
     where g.id = groupe
       and (
         -- --- Les trois formes d'avant le 29/10, recopiees telles quelles -
         --
         -- `create or replace` remplace le CORPS ENTIER : ne garder que les
         -- deux nouvelles formes retirerait l'acces a tous les groupes de
         -- cours, de contrat et de classe existants. Elles sont donc
         -- recopiees mot pour mot depuis 0040.
         --
         -- Une fonction d'aide aurait evite la copie, au prix d'un appel de
         -- plus a revoquer et d'une regle d'acces ecrite a deux endroits.
         -- Pour la fonction qui decide qui lit les conversations de mineurs,
         -- un seul corps lisible d'un bloc vaut mieux.
         (g.kind = 'COURSE' and (
            exists (
              select 1
                from live_courses c
                join teachers t on t.id = c.teacher_id
               where c.id = g.source_id
                 and t.user_id = qui
            )
            or exists (
              select 1
                from live_sessions s
                join session_enrolments e on e.session_id = s.id
                join students p on p.id = e.student_id
               where s.live_course_id = g.source_id
                 and e.status = 'CONFIRMED'
                 and p.user_id = qui
            )
         ))
         or (g.kind = 'CONTRACT' and exists (
              select 1
                from work_contracts w
                left join teachers t      on t.id = w.teacher_id
                left join students p      on p.id = w.student_id
                left join institutions i  on i.id = w.institution_id
               where w.id = g.source_id
                 and w.status in ('PENDING', 'ACTIVE')
                 and (t.user_id = qui or p.user_id = qui or i.owner_id = qui)
         ))
         -- La classe : le professeur, et les eleves qui en font partie.
         or (g.kind = 'CLASSE' and (
            exists (
              select 1
                from teachers t
               where t.id = g.source_id
                 and t.user_id = qui
            )
            or exists (
              select 1
                from teacher_students ts
               where ts.teacher_id = g.source_id
                 and ts.status = 'ACTIVE'
                 and ts.student_user_id = qui
            )
         ))

         -- La classe d'une ecole.
         or (g.kind = 'CLASSE_ECOLE' and exists (
              select 1
                from institution_classes ic
                join institutions i on i.id = ic.institution_id
               where ic.id = g.source_id
                 and (
                   i.owner_id = qui
                   or exists (
                     select 1
                       from institution_class_subjects ics
                       join teachers t on t.id = ics.teacher_id
                      where ics.class_id = ic.id and t.user_id = qui
                   )
                   or exists (
                     select 1
                       from institution_class_students s
                      where s.class_id = ic.id
                        and s.status <> 'ENDED'
                        and s.student_user_id = qui
                   )
                 )
         ))

         -- Une matiere de cette classe.
         or (g.kind = 'MATIERE' and exists (
              select 1
                from institution_class_subjects ics
                join institution_classes ic on ic.id = ics.class_id
                join institutions i on i.id = ic.institution_id
               where ics.id = g.source_id
                 and (
                   i.owner_id = qui
                   or exists (
                     select 1 from teachers t
                      where t.id = ics.teacher_id and t.user_id = qui
                   )
                   or exists (
                     select 1
                       from institution_class_students s
                      where s.class_id = ic.id
                        and s.status <> 'ENDED'
                        and s.student_user_id = qui
                   )
                 )
         ))
       )
  );
$$;

commit;


-- ---------------------------------------------------------------------
-- 0066_qui_a_passe_le_quiz.sql
-- ---------------------------------------------------------------------

-- =========================================================================
-- 0066 — Qui a passe le quiz, et comment il s'en est sorti
-- =========================================================================
--
-- Demande du 08/11 : un professeur ne voyait pas qui avait passe son quiz ni
-- ce qu'il avait obtenu. La note s'affichait sur l'ecran de l'eleve et
-- disparaissait — `corriger_etape` est `stable`, elle ne garde rien.
--
-- --- La question que l'auteur d'origine avait laissee ouverte ------------
--
-- Le commentaire de `corriger_etape` la posait en toutes lettres :
--
--     « N'ecrit rien : conserver une tentative demande d'abord de trancher
--       ce que vaut une etape dont le temps est ecoule. »
--
-- Une etape est minutee (`quiz_steps.secondes`, de 3 a 300). Il fallait donc
-- choisir ce qu'on inscrit quand le chrono tombe sans reponse.
--
-- **Une etape sans reponse n'a pas de ligne.** Ni juste, ni fausse : absente.
--
-- La compter comme fausse melangerait « il ne savait pas » et « il n'y est
-- pas arrive », et ce sont deux lectures opposees pour le professeur : dix
-- faux a l'etape 9 veut dire que la classe a une lacune, dix absences a
-- l'etape 9 veut dire que le chrono de l'etape 9 est trop court. Le second
-- est un defaut de l'enonce, pas de la classe.
--
-- L'absence se deduit sans colonne de plus : `nombre d'etapes du quiz` moins
-- `lignes de cet eleve`. Un booleen suffit donc la ou un etat a trois
-- valeurs aurait demande au client de signaler l'expiration — c'est-a-dire
-- un protocole de plus, et une facon de plus de se tromper.
--
-- --- Pourquoi le professeur voit le « qui », ici et pas ailleurs ---------
--
-- ⚠ Ce choix traverse une position ecrite ailleurs dans ce schema, et il
-- faut le dire franchement. Au-dessus de `course_views` et `course_likes` :
--
--     « Un professeur ne voit pas qui a regarde son cours, et c'est voulu :
--       il a besoin du combien pour etre paye, pas du qui. »
--
-- Cette phrase raisonne sur la **consommation** : ce qu'une personne regarde
-- et ce qu'elle aime la concerne seule, et ce sont souvent des mineurs.
--
-- Un quiz n'est pas de la consommation, c'est un devoir que le professeur a
-- donne. Savoir qui a repondu quoi, c'est corriger — le meme geste qu'un
-- cahier ramasse en classe. La distinction tient donc sur ce que le
-- professeur a besoin de faire, exactement comme la phrase d'origine.
--
-- Ce qu'on inscrit reste le minimum : l'etape, juste ou faux, et quand. Pas
-- les reponses cochees. Un professeur a besoin de savoir que l'etape 4 n'est
-- pas passee, pas de relire le cheminement d'un eleve de quinze ans.
--
-- --- L'essai du professeur ne s'inscrit pas -----------------------------
--
-- `PasserQuiz essai` est la relecture par l'auteur : « Essai — rien n'est
-- compte ». Le client appelle **la meme** correction dans les deux modes, et
-- c'est le Worker qui choisit : `corriger_etape` pour un essai,
-- `repondre_etape` pour un vrai passage. Sans cela, un professeur qui relit
-- son quiz apparaitrait dans ses propres resultats.

begin;

-- --- La table ------------------------------------------------------------
--
-- Clef primaire `(user_id, step_id)` : repasser une etape remplace la ligne
-- plutot que d'en empiler une seconde. Un quiz se reprend, et c'est le
-- dernier etat qui interesse — garder l'historique des tentatives demande de
-- savoir ce qu'est une « tentative », et rien dans le produit ne la delimite
-- aujourd'hui.
--
-- `quiz_id` est denormalise : il se deduit de `step_id` par une jointure,
-- mais la politique de lecture et la requete du professeur le lisent a
-- chaque fois, et une jointure dans une politique RLS se paie sur chaque
-- ligne rendue.
create table if not exists quiz_attempts (
  quiz_id     text not null references quizzes (id) on delete cascade,
  step_id     text not null references quiz_steps (id) on delete cascade,
  user_id     uuid not null references profiles (id) on delete cascade,
  juste       boolean not null,
  answered_at timestamptz not null default now(),
  primary key (user_id, step_id)
);

create index if not exists quiz_attempts_quiz_idx
  on quiz_attempts (quiz_id, user_id);

-- --- Qui lit ------------------------------------------------------------
alter table quiz_attempts enable row level security;

create policy "tentative : l eleve et son professeur" on quiz_attempts
  for select using (
    user_id = auth.uid()
    or exists (
      select 1
        from quizzes q
        join teachers t on t.id = q.teacher_id
       where q.id = quiz_attempts.quiz_id
         and t.user_id = auth.uid()
    )
  );

-- Aucune politique d'ecriture : tout passe par le Worker, comme pour les vues
-- et les j'aime. Un client qui inscrirait lui-meme choisirait son `juste`, et
-- la note ne vaudrait plus rien.

-- --- La correction qui inscrit -------------------------------------------
--
-- Elle **appelle** `corriger_etape` au lieu de recopier sa logique : juger
-- « l'ensemble coche est exactement l'ensemble des vraies » est la regle du
-- produit, et deux copies d'une regle finissent par en faire deux.
create or replace function repondre_etape(
  p_etape   text,
  p_cochees text[],
  p_user    uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_verdict jsonb;
  v_quiz    text;
begin
  select quiz_id into v_quiz from quiz_steps where id = p_etape;
  if v_quiz is null then
    raise exception 'etape inconnue' using errcode = '42704';
  end if;

  v_verdict := corriger_etape(p_etape, p_cochees);

  insert into quiz_attempts (quiz_id, step_id, user_id, juste)
  values (v_quiz, p_etape, p_user, (v_verdict->>'juste')::boolean)
  on conflict (user_id, step_id) do update
    set juste = excluded.juste,
        answered_at = now();

  return v_verdict;
end;
$$;

comment on function repondre_etape(text, text[], uuid) is
  'Corrige une etape ET inscrit le resultat. L''essai du professeur passe '
  'par corriger_etape, qui n''inscrit rien.';

-- Meme fermeture que `corriger_etape` : appelee par le Worker sous la cle de
-- service, jamais depuis un client. Elle prend un `p_user` en argument —
-- ouverte aux roles publics, n'importe qui inscrirait une note au nom de
-- n'importe qui.
revoke all on function repondre_etape(text, text[], uuid) from public;
revoke all on function repondre_etape(text, text[], uuid) from anon;
revoke all on function repondre_etape(text, text[], uuid) from authenticated;

-- --- Ce que le professeur lit ---------------------------------------------
--
-- Une fonction, et pas une requete dans la route. La regle de 0062 est
-- absolue, et `les-quiz.test.ts` la garde : aucune route ne lit `quiz_steps`
-- ni `quiz_answers` en direct, parce que la cle de service ignore les
-- politiques — une seule lecture directe de `quiz_answers` rendrait la
-- colonne `correcte`, c'est-a-dire les bonnes reponses.
--
-- Compter les etapes est inoffensif en soi. La ligne reste nette quand on ne
-- la franchit jamais, et un comptage est un mauvais motif pour la franchir.
create or replace function resultats_du_quiz(p_quiz text, p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_titre   text;
  v_etapes  integer;
  v_eleves  jsonb;
begin
  -- Le meme refus pour un quiz absent et pour celui d'un autre : distinguer
  -- les deux ferait de cette fonction un annuaire d'identifiants.
  select q.title into v_titre
    from quizzes q
    join teachers t on t.id = q.teacher_id
   where q.id = p_quiz
     and t.user_id = p_user;

  if v_titre is null then
    raise exception 'quiz inaccessible' using errcode = '42501';
  end if;

  select count(*) into v_etapes from quiz_steps where quiz_id = p_quiz;

  select coalesce(jsonb_agg(l order by l->>'justes', l->>'nom'), '[]'::jsonb)
    into v_eleves
    from (
      select jsonb_build_object(
               'userId', a.user_id,
               -- Un profil incomplet se lit « Eleve » plutot qu'une ligne
               -- vide : la liste doit rester lisible.
               'nom', nullif(btrim(coalesce(pr.first_name, '') || ' '
                                  || coalesce(pr.last_name, '')), ''),
               'repondues', count(*),
               'justes', count(*) filter (where a.juste),
               'dernierPassage', max(a.answered_at)
             ) as l
        from quiz_attempts a
        join profiles pr on pr.id = a.user_id
       where a.quiz_id = p_quiz
       group by a.user_id, pr.first_name, pr.last_name
    ) s;

  return jsonb_build_object(
    'quizId', p_quiz,
    'titre', v_titre,
    'etapes', v_etapes,
    'eleves', v_eleves
  );
end;
$$;

comment on function resultats_du_quiz(text, uuid) is
  'Par eleve : repondues, justes, dernier passage. Les etapes sans reponse '
  'se deduisent (etapes - repondues) : elles n''ont pas de ligne.';

revoke all on function resultats_du_quiz(text, uuid) from public;
revoke all on function resultats_du_quiz(text, uuid) from anon;
revoke all on function resultats_du_quiz(text, uuid) from authenticated;

commit;


-- ---------------------------------------------------------------------
-- 0067_dix_secondes_par_etape.sql
-- ---------------------------------------------------------------------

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


-- ---------------------------------------------------------------------
-- 0068_retirer_et_supprimer_un_quiz.sql
-- ---------------------------------------------------------------------

-- =========================================================================
-- 0068 — Retirer un quiz du catalogue, ou le supprimer
-- =========================================================================
--
-- Demande du 15/11 : « the creator of a quiz can edit, delete it […] he
-- should be able to push it or remove it ».
--
-- « Pousser » existait deja : `publier_quiz` met le statut a PUBLISHED, sans
-- condition sur l'etat de depart, donc elle sert aussi bien a publier un
-- brouillon qu'a remettre en ligne un quiz retire. Il manquait les deux
-- autres portes.
--
-- --- Retirer n'est pas supprimer -----------------------------------------
--
-- La colonne `status` porte deja trois valeurs : DRAFT, PUBLISHED, HIDDEN.
-- HIDDEN n'etait ecrit par personne — aucune fonction ne l'y mettait. C'est
-- exactement « remove it » : le quiz quitte le catalogue (`quiz_catalogue`
-- ne rend que PUBLISHED), ses etapes restent, ses resultats restent, et un
-- `publier_quiz` le remet en ligne tel quel.
--
-- --- Pourquoi un quiz deja passe ne se supprime pas ---------------------
--
-- `quiz_attempts.quiz_id references quizzes (id) on delete cascade`.
--
-- Supprimer un quiz efface donc, sans un mot, toutes les tentatives qui s'y
-- rattachent — c'est-a-dire la note de chaque eleve qui l'a passe. Ce sont
-- les seules traces qu'un professeur ait de ce que sa classe a repondu : la
-- correction est `stable` et ne garde rien, et c'est precisement pour cela
-- que 0066 a cree cette table il y a une semaine.
--
-- La regle est donc : tant qu'une tentative existe, la suppression est
-- refusee et le retrait est propose a la place. Un brouillon, ou un quiz
-- publie que personne n'a ouvert, se supprime sans rien detruire.
--
-- Ce n'est pas une precaution abstraite. Le geste qui detruit est a un clic
-- de celui qui range, les deux se disent « enlever ce quiz » dans la tete de
-- celui qui le fait, et rien a l'ecran ne distingue un quiz passe par trente
-- eleves d'un quiz passe par personne.
--
-- Le refus porte le code `P0001` : la route le traduit en 409, et dit
-- combien d'eleves l'ont passe. Un nombre repond a la question suivante
-- — « est-ce que je peux le jeter ? » — mieux qu'une phrase.

begin;

-- --- Retirer du catalogue -------------------------------------------------

create or replace function retirer_quiz(p_quiz text, p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1
      from quizzes q
      join teachers t on t.id = q.teacher_id
     where q.id = p_quiz
       and t.user_id = p_user
  ) then
    raise exception 'quiz inaccessible' using errcode = '42501';
  end if;

  -- Sans condition sur l'etat de depart, et a dessein : retirer un brouillon
  -- revient a le ranger, et refuser au motif qu'il n'etait pas en ligne
  -- obligerait l'appelant a connaitre un etat qu'il ne regarde pas.
  update quizzes
     set status = 'HIDDEN',
         updated_at = now()
   where id = p_quiz;

  return jsonb_build_object('quizId', p_quiz, 'status', 'HIDDEN');
end;
$$;

comment on function retirer_quiz(text, uuid) is
  'Sort un quiz du catalogue sans rien detruire : etapes et tentatives '
  'restent, et publier_quiz le remet en ligne. C''est la seule fonction qui '
  'ecrive HIDDEN.';

revoke all on function retirer_quiz(text, uuid) from public;
revoke all on function retirer_quiz(text, uuid) from anon;
revoke all on function retirer_quiz(text, uuid) from authenticated;

-- --- Supprimer ------------------------------------------------------------

create or replace function supprimer_quiz(p_quiz text, p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_eleves integer;
begin
  if not exists (
    select 1
      from quizzes q
      join teachers t on t.id = q.teacher_id
     where q.id = p_quiz
       and t.user_id = p_user
  ) then
    raise exception 'quiz inaccessible' using errcode = '42501';
  end if;

  -- Des eleves distincts, et non des lignes : une tentative vit par etape,
  -- et « 24 tentatives » pour huit eleves sur trois etapes ne veut rien dire
  -- a qui lit le message.
  select count(distinct user_id) into v_eleves
    from quiz_attempts
   where quiz_id = p_quiz;

  if v_eleves > 0 then
    raise exception 'quiz deja passe par % eleve(s)', v_eleves
      using errcode = 'P0001';
  end if;

  -- Les etapes et les reponses partent par cascade (0062), et il n'y a
  -- aucune tentative a ce point.
  delete from quizzes where id = p_quiz;

  return jsonb_build_object('quizId', p_quiz, 'supprime', true);
end;
$$;

comment on function supprimer_quiz(text, uuid) is
  'Supprime un quiz que personne n''a passe. Refuse (P0001) des qu''une '
  'tentative existe : la cascade effacerait la note de chaque eleve, et '
  'retirer_quiz fait ce qu''on voulait dans ce cas.';

revoke all on function supprimer_quiz(text, uuid) from public;
revoke all on function supprimer_quiz(text, uuid) from anon;
revoke all on function supprimer_quiz(text, uuid) from authenticated;

commit;


-- ---------------------------------------------------------------------
-- 0069_un_seul_taux_de_commission.sql
-- ---------------------------------------------------------------------

-- Un seul taux de commission : 20 %, pour le direct comme pour la video.
--
-- `revenus_enseignant` comptait le direct a 60/100, en dur dans le SQL.
-- Pendant ce temps le Worker encaissait la MEME seance au taux des cours
-- video (`COURSE_COMMISSION`, applique dans `/sessions/:id/enrol`), et les
-- deux ecrans annoncaient « la plateforme retient 40 % ». Trois chiffres
-- pour un seul geste : un professeur payait une commission et en lisait
-- une autre dans ses revenus.
--
-- Le proprietaire a tranche le 08/12 : la commission reste a 20 %. Le taux
-- vit dans `shared/formules/formules.json`, que les epreuves du mobile, du
-- site et du Worker comparent a leurs constantes. Cette migration aligne le
-- dernier endroit qui lui echappait, parce qu'un `.sql` ne lit pas un JSON.
--
-- Les achats deja faits ne bougent pas : `course_purchases.commission` est
-- figee a l'achat, et la branche `videos` de cette fonction la soustrait
-- telle quelle. Seul le direct est recalcule — il n'a jamais stocke sa part,
-- il la deduit du prix du cours a chaque lecture. Un professeur verra donc
-- ses seances passees remonter de 60 a 80 % du prix. C'est voulu : le
-- montant qu'il lisait n'etait pas celui qui lui etait du.

create or replace function revenus_enseignant(prof text)
  returns table (
    direct_gnf     bigint,
    videos_gnf     bigint,
    contrats_gnf   bigint,
    retire_gnf     bigint,
    en_cours_gnf   bigint,
    places         bigint,
    achats         bigint
  )
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  with direct as (
    select
      -- 80 % : le prix moins la commission de 20 %. Entier, arrondi vers le
      -- bas comme partout ailleurs dans ce depot.
      coalesce(sum((lc.price * 80) / 100), 0)::bigint as montant,
      count(*)::bigint                                as places
    from session_enrolments se
    join live_sessions ls on ls.id = se.session_id
    join live_courses  lc on lc.id = ls.live_course_id
    where lc.teacher_id = prof
      and se.status = 'CONFIRMED'
  ),
  videos as (
    select
      coalesce(sum(cp.amount - cp.commission), 0)::bigint as montant,
      count(*)::bigint                                    as achats
    from course_purchases cp
    join video_courses vc on vc.id = cp.course_id
    where vc.teacher_id = prof
  ),
  contrats as (
    select coalesce(sum(pay.amount), 0)::bigint as montant
    from contract_payments pay
    join work_contracts wc on wc.id = pay.contract_id
    where wc.teacher_id = prof
      and pay.status = 'PAID'
  ),
  retraits as (
    select
      coalesce(sum(amount) filter (where status = 'PAID'), 0)::bigint
        as regle,
      coalesce(sum(amount) filter (where status in ('REQUESTED', 'APPROVED')),
               0)::bigint
        as en_cours
    from payout_requests
    where teacher_id = prof
  )
  select
    direct.montant,
    videos.montant,
    contrats.montant,
    retraits.regle,
    retraits.en_cours,
    direct.places,
    videos.achats
  from direct, videos, contrats, retraits;
$$;

-- Les droits ne sont pas rejoues : `create or replace` les garde. La
-- migration 0031 avait revoque `public` et `anon` et accorde `authenticated`,
-- et 0044 a inscrit cette fonction dans la liste de celles que le Worker
-- seul appelle.


-- ---------------------------------------------------------------------
-- 0070_une_ressource_a_un_proprietaire.sql
-- ---------------------------------------------------------------------

-- A1 : le modele Video/Ressource -- matiere, chapitre, titre, niveau,
-- description, fichiers, proprietaire, prix facultatif.
--
-- Demande du 07/12. Ce qui existait portait presque tout, mais au mauvais
-- niveau : `video_courses` tient la matiere, le niveau, le prix et l'auteur,
-- et `course_items` ne tient que le titre et le fichier. Une ressource ne
-- pouvait donc pas exister sans un cours autour d'elle.
--
-- A4 demande justement l'inverse : « rattacher PLUSIEURS ressources a une
-- seance, avec ordre ». On rattache ce qui existe deja ; il faut donc qu'une
-- ressource puisse vivre seule, dans la bibliotheque de son auteur.
--
-- ===========================================================================
-- Le piege, trouve avant d'ecrire : la RLS passait par le chapitre
-- ===========================================================================
--
-- Les deux politiques de `course_items` (migration 0010) walkent
-- `chapter_id -> course_chapters -> video_courses -> teacher_id`. Rendre
-- `chapter_id` nullable sans y toucher aurait rendu toute ressource de
-- bibliotheque **invisible a son propre auteur** : `exists(...)` est faux
-- quand la jointure ne rend aucune ligne, donc ni lecture ni ecriture.
--
-- Et rien ne l'aurait signale. La ligne existe, l'ecran la demande, le
-- serveur rend zero ligne : « aucune ressource », pour quelqu'un qui vient
-- d'en deposer une.
--
-- Les politiques sont donc refaites sur `owner_teacher_id`, qui est la vraie
-- reponse a « a qui est-ce ». C'est aussi moins cher : une comparaison au
-- lieu d'une jointure a trois tables sur chaque ligne lue.
--
-- ===========================================================================
-- Une asymetrie assumee : 1-N pour un chapitre, N-N pour une seance
-- ===========================================================================
--
-- `chapter_id` reste une colonne : une ressource appartient a un chapitre, ou
-- a aucun. Les seances passent par une table de liaison, parce qu'une meme
-- ressource sert a deux seances -- le cours du mardi et la revision du
-- samedi.
--
-- On pourrait tout passer en liaison, et ce serait plus regulier. Ce serait
-- aussi reecrire chaque requete qui lit `course_items.chapter_id`, c'est-a-dire
-- le lecteur, le formulaire, la vitrine et la purge hors ligne. L'asymetrie
-- coute un commentaire ; l'uniformite couterait une reecriture a l'aveugle.

-- --- 1. Le proprietaire ----------------------------------------------------
--
-- Ajoutee nullable, remplie depuis la chaine existante, puis rendue
-- obligatoire. Dans cet ordre : `add column not null` sans defaut echoue sur
-- une table qui a des lignes.

alter table course_items
  add column if not exists owner_teacher_id text
    references teachers (id) on delete cascade;

update course_items ci
   set owner_teacher_id = v.teacher_id
  from course_chapters ch
  join video_courses v on v.id = ch.course_id
 where ch.id = ci.chapter_id
   and ci.owner_teacher_id is null;

-- A ce stade `chapter_id` est encore `not null`, donc chaque ligne a trouve
-- son auteur. S'il en restait une sans, c'est que la base porte un element
-- orphelin : on le dirait plutot que de poser une contrainte qui echoue au
-- milieu de la migration.
do $$
declare
  orphelins integer;
begin
  select count(*) into orphelins
    from course_items where owner_teacher_id is null;
  if orphelins > 0 then
    raise exception
      'A1 : % element(s) de cours sans auteur retrouvable. '
      'Verifiez course_items.chapter_id avant de poser la contrainte.',
      orphelins;
  end if;
end $$;

alter table course_items
  alter column owner_teacher_id set not null;

create index if not exists course_items_owner_idx
  on course_items (owner_teacher_id, created_at desc);

-- --- 2. Ce que A1 demande en plus ------------------------------------------

alter table course_items
  -- A3 : « titre/matiere/description obligatoires ». Obligatoire a la
  -- SAISIE, pas en base : les elements deja deposes n'en ont pas, et leur
  -- imposer une valeur voudrait dire en inventer une.
  add column if not exists description text,

  -- La matiere et le niveau de la ressource elle-meme. Ils vivaient sur le
  -- cours : une ressource de bibliotheque n'a pas de cours.
  add column if not exists subject_id text
    references subjects (id) on delete set null,
  add column if not exists level_id text
    references levels (id) on delete set null,

  -- « Prix facultatif ». Nul veut dire « ne se vend pas separement » -- la
  -- ressource suit alors le prix de son cours. Zero voudrait dire « gratuit »,
  -- ce qui n'est pas la meme chose.
  add column if not exists price integer
    check (price is null or price >= 0);

-- Le chapitre devient facultatif : c'est ce qui permet la bibliotheque.
alter table course_items
  alter column chapter_id drop not null;

-- --- 3. A4 : les ressources d'une seance -----------------------------------

create table if not exists session_resources (
  id          text primary key default gen_random_uuid()::text,

  session_id  text not null references live_sessions (id) on delete cascade,
  item_id     text not null references course_items (id) on delete cascade,

  -- « avec ordre ». Le professeur decide de la suite : l'enonce avant le
  -- corrige, et non l'ordre de depot.
  position    integer not null default 0,

  created_at  timestamptz not null default now(),

  -- Une ressource ne se rattache pas deux fois a la meme seance. Sans cette
  -- contrainte, un double appui en ajoute deux et la liste les affiche
  -- toutes les deux.
  unique (session_id, item_id)
);

create index if not exists session_resources_session_idx
  on session_resources (session_id, position);

-- --- 3 bis. A2 : l'etat d'un envoi en parties ----------------------------
--
-- Le depot passait par une adresse presignee et un seul `PUT` : une coupure a
-- 90 % perd les 90 %. Un envoi en parties reprend, mais il faut se souvenir
-- de deux choses entre deux tentatives : l'identifiant de l'envoi, et
-- l'etiquette de chaque partie confirmee.
--
-- ===========================================================================
-- Pourquoi au serveur, et pas dans le telephone
-- ===========================================================================
--
-- Les etiquettes sont ce qui permet de recoller. Gardees dans le telephone,
-- une reinstallation les perd : les parties sont chez l'hebergeur, payees, et
-- plus personne ne peut les assembler -- il faudrait tout renvoyer.
--
-- Au serveur, la reprise marche depuis n'importe quel appareil. C'est le cas
-- courant ici : un professeur depose depuis le telephone de l'ecole, puis
-- finit depuis le sien.

alter table course_items
  -- L'identifiant rendu par R2 a l'ouverture. Nul quand l'envoi est fini ou
  -- n'a pas commence : une valeur presente veut dire « un envoi est en
  -- cours », et c'est ce qui distingue une reprise d'un depot neuf.
  add column if not exists upload_id text,

  -- Le poids annonce par le client. Il decide du nombre de parties, donc de
  -- ce que la reprise doit refaire.
  add column if not exists upload_bytes integer
    check (upload_bytes is null or upload_bytes >= 0);

create table if not exists course_item_parts (
  item_id     text not null references course_items (id) on delete cascade,
  part_number integer not null check (part_number >= 1),

  -- L'etiquette, guillemets compris. R2 les rend dans l'en-tete `ETag` et les
  -- veut dans le corps du recollage : les retirer -- reflexe naturel en
  -- lisant un en-tete -- fait echouer sur `InvalidPart`, apres que tout est
  -- envoye.
  etag        text not null,

  created_at  timestamptz not null default now(),

  -- Une partie confirmee deux fois remplacerait son etiquette, et la seconde
  -- est la bonne : R2 accepte de renvoyer une partie, et c'est ce que fait
  -- une reprise quand elle doute. La cle primaire rend l'ecriture idempotente.
  primary key (item_id, part_number)
);

alter table course_item_parts enable row level security;

-- Seul l'auteur de la ressource compose son envoi. Personne d'autre n'a de
-- raison de lire ces lignes : elles ne portent rien d'autre que des
-- etiquettes, mais elles permettraient de recoller un fichier qu'on ne
-- possede pas.
create policy "parties : son auteur et lui seul" on course_item_parts
  for all using (
    exists (
      select 1 from course_items ci
      where ci.id = item_id and ci.owner_teacher_id = my_teacher_id()
    )
  )
  with check (
    exists (
      select 1 from course_items ci
      where ci.id = item_id and ci.owner_teacher_id = my_teacher_id()
    )
  );

comment on table course_item_parts is
  'A2 : les parties confirmees d''un envoi, pour reprendre apres une coupure. '
  'Au serveur et non dans le telephone : une reinstallation perdrait les '
  'etiquettes, et les parties deja payees deviendraient inassemblables.';

comment on column course_items.upload_id is
  'A2 : l''envoi en cours chez R2. Nul = aucun envoi en cours.';

-- --- 4. Les politiques, refaites sur le proprietaire -----------------------

drop policy if exists "element : l auteur et les acheteurs" on course_items;
drop policy if exists "element : son auteur le gere" on course_items;

-- La lecture : trois chemins, et ils sont tous les trois necessaires.
create policy "element : l auteur, les acheteurs, les inscrits" on course_items
  for select using (
    -- Son auteur, toujours. C'est ce chemin qui manquait pour une ressource
    -- de bibliotheque.
    owner_teacher_id = my_teacher_id()

    -- Celui qui a achete le cours dont elle fait partie.
    or exists (
      select 1 from course_chapters ch
      join video_courses v on v.id = ch.course_id
      where ch.id = chapter_id and has_bought_course(v.id)
    )

    -- Celui qui est inscrit a une seance ou elle est posee (A4). Sans ce
    -- chemin, rattacher une ressource a une seance ne la montrerait a
    -- personne : le professeur la verrait, les eleves non.
    or exists (
      select 1 from session_resources sr
      join session_enrolments se on se.session_id = sr.session_id
      where sr.item_id = course_items.id
        and se.status = 'CONFIRMED'
        -- `my_student_id()` et non une jointure sur `students` : la
        -- colonne `user_id` y est un `uuid`, et la comparer a
        -- `auth.uid()::text` aurait echoue a la pose de la politique.
        --
        -- ⚠ Et `student_id`, non `parent_id` : la colonne a change de nom
        -- le jour ou `parents` est devenue `students`. `my_parent_id()`
        -- survit en alias, ce qui rend le predicat fautif d'apparence
        -- juste — la fonction existe, la colonne non.
        and se.student_id = my_student_id()
    )
  );

-- L'ecriture : son auteur, et lui seul.
create policy "element : son auteur le gere" on course_items
  for all using (owner_teacher_id = my_teacher_id())
  with check (owner_teacher_id = my_teacher_id());

alter table session_resources enable row level security;

-- Le professeur de la seance la compose ; l'inscrit la lit.
create policy "ressource de seance : le professeur compose" on session_resources
  for all using (
    exists (
      select 1 from live_sessions ls
      join live_courses lc on lc.id = ls.live_course_id
      where ls.id = session_id and lc.teacher_id = my_teacher_id()
    )
  )
  with check (
    exists (
      select 1 from live_sessions ls
      join live_courses lc on lc.id = ls.live_course_id
      where ls.id = session_id and lc.teacher_id = my_teacher_id()
    )
  );

create policy "ressource de seance : l inscrit la lit" on session_resources
  for select using (
    exists (
      select 1 from session_enrolments se
      where se.session_id = session_resources.session_id
        and se.status = 'CONFIRMED'
        and se.student_id = my_student_id()
    )
  );

-- --- 5. Ce qui lisait l'ancienne chaine ------------------------------------
--
-- `course_of_item` walke encore `chapter_id`, et c'est juste : elle repond
-- « de quel cours vient cet element », et une ressource de bibliotheque ne
-- vient d'aucun. Elle rend alors nul, ce que ses appelants traitent deja --
-- ils la comparent a un identifiant de cours.

comment on column course_items.owner_teacher_id is
  'A qui est la ressource. Obligatoire : c''est ce qui permet a une ressource '
  'de vivre hors d''un cours, et c''est sur cette colonne que la RLS decide.';

comment on column course_items.chapter_id is
  'Le chapitre, ou nul pour une ressource de bibliotheque. Facultatif depuis '
  '0070 (A1).';

comment on column course_items.price is
  'Prix de la ressource seule, en GNF. Nul = ne se vend pas separement, elle '
  'suit le prix de son cours. Zero voudrait dire gratuit, ce qui differe.';

comment on table session_resources is
  'A4 : les ressources posees sur une seance, dans l''ordre voulu par le '
  'professeur. Une liaison et non une colonne, parce qu''une meme ressource '
  'sert a deux seances.';


-- ---------------------------------------------------------------------
-- 0071_les_sous_titres_dune_video.sql
-- ---------------------------------------------------------------------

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


-- ---------------------------------------------------------------------
-- 0072_le_role_ne_se_declare_pas.sql
-- ---------------------------------------------------------------------

-- ===========================================================================
-- Le role et les badges ne se declarent pas depuis un client
-- ===========================================================================
--
-- --- Ce qui etait ouvert, et depuis quand --------------------------------
--
-- Revue de securite du 12/12. Deux chemins, tous deux exploitables avec la
-- seule cle `anon` -- celle qui voyage dans l'APK et se lit dans le paquet du
-- site. Le depot avait diagnostique les deux par ecrit et pose la garde a
-- l'etage au-dessus : dans le Worker, ou dans la liste de colonnes de
-- `/sync/push`. Un client qui parle directement a PostgREST ne passe ni par
-- l'un ni par l'autre.
--
-- **1. Un compte neuf se declarait `ADMIN`.** La policy d'insertion de
-- `profiles` (0002, ligne 74) ne contraint que `id` :
--
--     for insert with check (id = auth.uid())
--
-- et `profiles_guard_role` (0004, ligne 167) est `before update` seul. Le
-- seul trigger d'insertion est `profiles_bienvenue` (0023), qui credite des
-- points. Donc : `auth.signUp` cote client, puis un `POST` direct sur
-- `/rest/v1/profiles` portant `role = 'ADMIN'`. La contrainte de colonne
-- accepte la valeur, rien ne la relit, et `POST /account` la **preserve**
-- (`existant?.role ?? entree.role`). De la, `operateurOf()` ouvre
-- `/supervision/*` et `/operations/*`, qui lisent sous la cle de service les
-- listes nominatives d'eleves, de professeurs et d'etablissements.
--
-- **2. N'importe qui se decernait « identite verifiee ».** La policy de la
-- fiche professeur (0002, ligne 81) :
--
--     for all using (user_id = auth.uid()) with check (user_id = auth.uid())
--
-- ne regarde pas `profiles.role`, et aucun trigger ni `revoke` ne protege
-- `identity_status`, `diploma_status` ni `boosted_until`. Or
-- `teacher_public_profiles` expose les deux premieres et le classement lit la
-- troisieme. Un inconnu apparaissait donc, aux familles qui cherchent un
-- repetiteur pour leur enfant, comme **identite et diplome verifies, en tete
-- de liste**. C'est un badge de confiance forge, et c'est la raison pour
-- laquelle cette migration passe avant tout le reste.
--
-- Creer la fiche suffisait aussi a franchir `teacherIdOf()`, donc a obtenir
-- les routes professeur -- dont celle qui rattache un eleve par son numero,
-- et resout un numero a neuf chiffres en identifiant de compte.
--
-- Meme chose sur `institutions.verification_status` : une fausse ecole
-- verifiee au catalogue.
--
-- --- Pourquoi un trigger, et non un `revoke` de colonne ------------------
--
-- Une policy ne sait pas restreindre une colonne : elle juge une ligne. Et un
-- `revoke` au niveau colonne ne retire pas un privilege detenu au niveau
-- table -- ce que 0004 esperait ligne 151, et qui n'a probablement jamais
-- tenu, puisque Supabase accorde `all` sur les tables de `public`. La garde
-- qui tient vraiment est le trigger, et c'est donc celui-la qu'on pose, sur
-- `insert` **et** `update`.
--
-- --- Ce que cette migration ne ferme pas --------------------------------
--
-- L'inscription du site insere elle-meme `profiles` puis `teachers` avec la
-- cle `anon` : ces deux policies doivent rester ouvertes a leur titulaire.
-- On garde donc l'insertion et on borne ce qu'elle peut y ecrire. Le jour ou
-- le site passera par `POST /account` comme le telephone, les deux policies
-- pourront disparaitre.
-- ===========================================================================

-- --- 1. `profiles` : le role a l'insertion -------------------------------

drop policy if exists "profil : creation de soi" on profiles;

-- `role` borne aux trois roles reels : `ADMIN` n'est pas une valeur qu'un
-- client propose. Les deux drapeaux de back-office non plus.
create policy "profil : creation de soi" on profiles
  for insert to authenticated
  with check (
    id = auth.uid()
    and role in ('TEACHER', 'INSTITUTION', 'STUDENT')
    and not suspended
    and not phone_verified
  );

create or replace function profiles_guard() returns trigger as $$
begin
  if tg_op = 'INSERT' then
    -- La policy le dit deja ; le trigger le redit, parce qu'un GRANT
    -- reintroduit par erreur ou une policy reecrite ne doit pas suffire a
    -- rouvrir la porte du back-office.
    if new.role = 'ADMIN' then
      raise exception 'Le role ADMIN ne se pose pas depuis le client.';
    end if;
    if new.suspended or new.phone_verified then
      raise exception 'Suspension et verification relevent du back-office.';
    end if;
    return new;
  end if;

  if new.role is distinct from old.role then
    raise exception 'Le role d''un compte ne se change pas depuis le client.';
  end if;
  if new.suspended is distinct from old.suspended then
    raise exception 'La suspension d''un compte releve du back-office.';
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

-- `before insert or update` : c'est tout le correctif. Le `when` laisse
-- passer la cle de service, qui est le back-office et les semences.
drop trigger if exists profiles_guard_role on profiles;
create trigger profiles_guard_role
  before insert or update on profiles
  for each row
  when (current_setting('request.jwt.claim.role', true) is distinct from 'service_role')
  execute function profiles_guard();

-- --- 2. `teachers` : la fiche, et ses colonnes de confiance --------------

drop policy if exists "enseignant : gestion de sa fiche" on teachers;

-- Sa fiche, et seulement si son profil dit qu'il est professeur. Sans cette
-- seconde condition, un compte eleve se creait une fiche et franchissait
-- `teacherIdOf()`.
create policy "enseignant : gestion de sa fiche" on teachers
  for all to authenticated
  using (user_id = auth.uid() and current_role_is('TEACHER'))
  with check (user_id = auth.uid() and current_role_is('TEACHER'));

create or replace function teachers_guard() returns trigger as $$
begin
  if tg_op = 'INSERT' then
    if new.identity_status is distinct from 'NONE'
       or new.diploma_status is distinct from 'NONE'
       or new.boosted_until is not null then
      raise exception
        'Verification et Visibilite+ se posent en back-office, pas a la creation.';
    end if;
    return new;
  end if;

  if new.identity_status is distinct from old.identity_status
     or new.diploma_status is distinct from old.diploma_status
     or new.boosted_until is distinct from old.boosted_until then
    raise exception
      'Verification et Visibilite+ ne se declarent pas depuis le client.';
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

drop trigger if exists teachers_guard_confiance on teachers;
create trigger teachers_guard_confiance
  before insert or update on teachers
  for each row
  when (current_setting('request.jwt.claim.role', true) is distinct from 'service_role')
  execute function teachers_guard();

-- --- 3. `institutions` : le statut de verification ----------------------

create or replace function institutions_guard() returns trigger as $$
begin
  if tg_op = 'INSERT' then
    if new.verification_status is distinct from 'PENDING' then
      raise exception
        'La verification d''un etablissement se pose en back-office.';
    end if;
    return new;
  end if;

  if new.verification_status is distinct from old.verification_status then
    raise exception
      'La verification d''un etablissement ne se declare pas depuis le client.';
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

drop trigger if exists institutions_guard_verification on institutions;
create trigger institutions_guard_verification
  before insert or update on institutions
  for each row
  when (current_setting('request.jwt.claim.role', true) is distinct from 'service_role')
  execute function institutions_guard();

-- --- 4. `test_questions_public` : une vue `definer` oubliee -------------
--
-- La policy de `test_questions` est `for select using (false)` (0002, ligne
-- 43) : la banque de questions est fermee, et c'est assume. Mais la vue de
-- 0001 ligne 208 n'a jamais recu `security_invoker = true` -- la seule des
-- huit vues du schema dont l'option ne soit ni posee ni discutee. Le defaut
-- de PostgreSQL est `false` : elle s'execute avec les droits de son
-- proprietaire et traverse la RLS, et Supabase accorde `select` a `anon` sur
-- toute vue neuve de `public`. Un `GET` suffisait a tirer la banque entiere.
--
-- Elle n'est servie que par le Worker, sous la cle de service. On la ferme
-- aux deux roles clients plutot que de poser `security_invoker`, qui la
-- rendrait vide pour tout le monde y compris le Worker.

revoke all on test_questions_public from anon;
revoke all on test_questions_public from authenticated;

-- --- 5. Les gardes sont fermees a tout le monde -------------------------
--
-- Elles ne sont appelees que par leurs triggers, et un trigger s'execute
-- sans passer par les privileges de l'appelant.

revoke all on function profiles_guard() from public;
revoke all on function profiles_guard() from anon;
revoke all on function profiles_guard() from authenticated;
revoke all on function teachers_guard() from public;
revoke all on function teachers_guard() from anon;
revoke all on function teachers_guard() from authenticated;
revoke all on function institutions_guard() from public;
revoke all on function institutions_guard() from anon;
revoke all on function institutions_guard() from authenticated;

comment on function teachers_guard() is
  'Les colonnes de confiance d''une fiche professeur -- identite, diplome, '
  'Visibilite+ -- ne se posent que sous la cle de service. Un badge forge '
  's''affiche aux familles comme un badge verifie.';

comment on function institutions_guard() is
  'Le statut de verification d''un etablissement ne se declare pas depuis '
  'un client.';


-- ---------------------------------------------------------------------
-- 0073_le_consentement_de_leleve.sql
-- ---------------------------------------------------------------------

-- ===========================================================================
-- Le consentement de l'eleve, et trois ecritures trop larges
-- ===========================================================================
--
-- Suite de 0072, meme revue. 0072 fermait ce qu'on pouvait se **declarer**
-- (un role, un badge) ; celle-ci ferme ce qu'on pouvait **ecrire chez
-- quelqu'un d'autre**.
--
-- --- Le fil conducteur ---------------------------------------------------
--
-- Les policies de ce schema disent toujours « cette ligne est-elle a moi ? »
-- et presque jamais « ai-je le droit d'ecrire **cette colonne** ? ». Une
-- policy juge une ligne : elle ne sait pas restreindre une colonne. La ou
-- c'est une colonne qu'il faut tenir, il faut donc des privileges, ou un
-- trigger -- jamais une policy seule.
--
-- Le depot l'a deja fait **tres bien une fois** : `institution_teachers`
-- (0057) interdit a l'ecole d'ecrire `status = 'ACTIVE'`, et seul le
-- professeur peut accepter son rattachement. Le consentement y est modelise
-- dans la base, pas dans l'applicatif. Cette migration recopie ce patron du
-- cote de l'eleve, ou il manquait.
-- ===========================================================================

-- --- 1. Une ecole n'inscrit pas un compte dans sa classe ----------------
--
-- `classes_eleves_gestion` (0056:457) ne contraint que `class_id`. Les
-- colonnes libres sont `student_name`, `student_phone`, **`student_user_id`**
-- -- une reference a `profiles` -- `added_by` et `status`.
--
-- Une ecole pouvait donc inserer dans sa propre classe une ligne portant
-- l'identifiant de compte de n'importe qui, avec `status = 'ACTIVE'`.
-- `est_membre_groupe()` en fait alors un membre du groupe `CLASSE_ECOLE` de
-- cette ecole : le groupe apparait dans sa liste de discussions. 0056 dit
-- elle-meme ce qui est en jeu -- « ces groupes contiennent des conversations
-- entre adolescents et leurs professeurs ».
--
-- Ce qui est rendu : une ecole **invite** (un nom, un numero), et c'est
-- l'eleve qui lie son compte. Le rattachement numero -> compte passe par
-- `ajouter_eleves()`, deja reservee a `service_role`, et c'est par elle que
-- la route de l'application ecrit -- donc rien ne change pour l'ecran.

drop policy if exists classes_eleves_gestion on institution_class_students;

create policy classes_eleves_gestion on institution_class_students
  for all to authenticated
  using (
    class_id in (
      select id from institution_classes
       where institution_id = my_institution_id()
    )
  )
  with check (
    class_id in (
      select id from institution_classes
       where institution_id = my_institution_id()
    )
    -- C'est ce rattachement, et lui seul, qui ouvre un groupe de discussion.
    and student_user_id is null
    and status = 'INVITED'
  );

-- L'eleve repond a l'invitation : c'est lui qui lie son compte, et lui seul.
--
-- Il la reconnait a **son numero**, et non a un identifiant de compte que la
-- ligne ne porte pas encore : l'insertion ci-dessus force `student_user_id` a
-- nul, donc une policy qui le comparerait a `auth.uid()` ne trouverait jamais
-- rien. C'est l'ecole qui invite un numero ; c'est le titulaire de ce numero
-- qui se reconnait dedans. La table l'exige deja -- son `check` demande un
-- numero ou un compte, et il ne peut plus y avoir de compte a l'invitation.

drop policy if exists classes_eleves_reponse on institution_class_students;

create policy classes_eleves_reponse on institution_class_students
  for update to authenticated
  using (
    status = 'INVITED'
    and student_user_id is null
    and student_phone = (select phone from profiles where id = auth.uid())
  )
  with check (status = 'ACTIVE' and student_user_id = auth.uid());

-- Et il s'en va quand il veut : une classe qu'on a rejointe se quitte.
drop policy if exists classes_eleves_depart on institution_class_students;

create policy classes_eleves_depart on institution_class_students
  for update to authenticated
  using (student_user_id = auth.uid())
  with check (status = 'ENDED' and student_user_id = auth.uid());

-- --- 2. Le chat etait ferme a tous les clients --------------------------
--
-- `est_membre_groupe(text, uuid)` est revoquee de `public`, `anon` **et
-- `authenticated`** par 0056 (lignes 322-324), sans aucun `grant` ensuite.
-- Or les trois policies de `chat_groups` et `chat_messages` (0027:164-178)
-- l'appellent, et les routes lisent sous le jeton du lecteur : toute lecture
-- du chat rendait `42501 permission denied for function`.
--
-- C'est ferme, donc ce n'etait pas une faille -- mais c'est **la raison pour
-- laquelle ce `grant` vient dans le meme lot que le point 1**. Qui
-- diagnostique « le chat ne marche plus » elargit la policy, et c'est la
-- porte d'un groupe d'adolescents qui s'ouvre. L'ordre compte : le
-- consentement d'abord, l'acces ensuite.
--
-- 0045 enonce la regle que 0056 a contredite : une fonction appelee **depuis
-- une policy** doit rester executable par le role qui declenche la policy.
-- C'est le cas ici, et `fonctions-fermees.test.ts` la nomme en exemption.

grant execute on function est_membre_groupe(text, uuid) to authenticated;

-- --- 3. Une partie d'un fil reecrivait le message de l'autre ------------
--
-- `"message : marquer comme lu"` (0007:209) n'a pas de `with check` : Postgres
-- reutilise alors son `using`, qui porte sur **le fil** et jamais sur
-- `sender_id`. Un etablissement en salon de recrutement pouvait donc reecrire
-- le corps et l'auteur des messages du professeur -- negociation falsifiee,
-- et repudiation.
--
-- Une policy ne sait pas restreindre une colonne : c'est donc au niveau des
-- privileges que cela se tient. La policy reste telle quelle, et elle ne
-- gouverne plus que la seule colonne que la mise a jour peut encore toucher.
--
-- `message` est dans `REFUSED` cote synchronisation et aucun client n'ecrit
-- cette table en direct : seule la route de messagerie insere, et l'insertion
-- n'est pas touchee ici.

revoke update on messages from anon;
revoke update on messages from authenticated;
grant update (read_at) on messages to authenticated;

-- --- 4. L'eleve ecrivait le statut de sa propre demande -----------------
--
-- `"inscriptions : annulation par le parent"` (0004:130) s'appelle
-- « annulation » et autorise **tout** changement de statut : la demande
-- pouvait passer a `ACCEPTED` directement sur PostgREST. La regle metier
-- existe cote serveur (`canSetEnrolmentStatus`), elle vivait seulement du
-- mauvais cote.
--
-- Integrite d'un dossier, pas fuite de donnees -- mais un dossier
-- d'inscription accepte sans que l'etablissement l'ait accepte est une
-- affirmation fausse dans la base.

drop policy if exists "inscriptions : annulation par le parent" on enrolment_requests;

-- `student_id`, et non `parent_id` : 0064 a renomme six colonnes le jour ou
-- `parents` est devenue `students`, et `my_parent_id()` a **survecu en
-- alias**. La fonction existe donc, et un predicat `parent_id =
-- my_parent_id()` a l'air juste jusqu'a la pose. C'est le piege que
-- `colonnes-renommees.test.ts` existe pour attraper, et il l'a attrape ici.
create policy "inscriptions : annulation par le parent" on enrolment_requests
  for update to authenticated
  using (student_id = my_parent_id() and status in ('SENT', 'VIEWED'))
  with check (student_id = my_parent_id() and status = 'CANCELLED');

-- --- 5. Le parcours professionnel, lisible par toute ecole --------------
--
-- La boucle de 0002 (lignes 88-100) pose, pour quatre tables :
--
--     for select using (current_role_is('INSTITUTION'))
--
-- sans exiger le moindre lien entre l'ecole et le professeur. Trois de ces
-- tables sont de toute facon publiques. La quatrieme ne l'est pas, et 0009
-- dit pourquoi : « elles nomment des etablissements et des dates, ce qui
-- compose un parcours professionnel identifiant ».
--
-- Une ecole la lit desormais quand elle a une raison de la lire : une
-- candidature a l'une de ses offres, un salon de recrutement ouvert, ou un
-- professeur deja rattache.

drop policy if exists "teacher_experiences : lecture par un etablissement"
  on teacher_experiences;

create policy "teacher_experiences : lecture par un etablissement"
  on teacher_experiences
  for select to authenticated
  using (
    exists (
      select 1 from applications a
        join jobs j on j.id = a.job_id
       where a.teacher_id = teacher_experiences.teacher_id
         and j.institution_id = my_institution_id()
    )
    or exists (
      select 1 from recruitment_rooms r
       where r.teacher_id = teacher_experiences.teacher_id
         and r.institution_id = my_institution_id()
    )
    or exists (
      select 1 from institution_teachers it
       where it.teacher_id = teacher_experiences.teacher_id
         and it.institution_id = my_institution_id()
    )
  );

comment on policy "teacher_experiences : lecture par un etablissement"
  on teacher_experiences is
  'Une ecole lit le parcours d''un professeur quand elle a une raison de le '
  'lire : une candidature chez elle, un salon ouvert, ou un rattachement. '
  'Le role seul ne suffit pas.';


-- ---------------------------------------------------------------------
-- 0074_une_seule_policy_dannulation.sql
-- ---------------------------------------------------------------------

-- ===========================================================================
-- Une seule policy d'annulation, et elle est bornee
-- ===========================================================================
--
-- --- Le defaut de 0073, et comment il a ete vu --------------------------
--
-- 0073 voulait borner `"inscriptions : annulation par le parent"` (0004:130),
-- qui s'appelle « annulation » et autorisait **tout** changement de statut --
-- une demande pouvait passer a `ACCEPTED` directement sur PostgREST, sans que
-- l'etablissement l'ait acceptee.
--
-- Elle a fait `drop policy if exists` sur ce nom-la, puis recree une policy
-- bornee du meme nom. Le `drop` n'a rien trouve : **0064 renomme en masse
-- toute policy dont le nom contient « parent »** (lignes 357-366), et
-- celle-ci etait devenue `"inscriptions : annulation par le eleve"` le jour
-- ou `parents` est devenue `students`.
--
-- Resultat : deux policies cote a cote. Les policies d'une meme table se
-- cumulent par OU -- il suffit qu'une seule autorise -- donc l'ancienne, sans
-- borne, rendait la nouvelle sans effet. **0073 n'a rien corrige du tout sur
-- cette table.**
--
-- Ce n'est pas la lecture des migrations qui l'a montre, c'est
-- l'interrogation de `pg_policies` apres la pose. Les migrations disent ce
-- qu'on a voulu ; la base dit ce qu'il y a. Quand un nom a pu etre reecrit
-- par une migration anterieure, les deux ne coincident plus.
--
-- --- Ce que celle-ci fait -----------------------------------------------
--
-- Elle retire les deux noms et n'en pose qu'un, ecrit dans le vocabulaire
-- d'aujourd'hui : l'eleve est titulaire de son compte depuis 0064, il n'y a
-- plus de parent.
-- ===========================================================================

drop policy if exists "inscriptions : annulation par le eleve"
  on enrolment_requests;
drop policy if exists "inscriptions : annulation par l'eleve"
  on enrolment_requests;
-- Celle que 0073 a posee, sous le nom d'avant le renommage.
drop policy if exists "inscriptions : annulation par le parent"
  on enrolment_requests;

-- Annuler, c'est passer d'une demande en cours a `CANCELLED`. Rien d'autre.
-- `student_id` et non `parent_id` : 0064 a renomme la colonne, et
-- `my_parent_id()` a survecu en alias -- la fonction existe donc, et un
-- predicat qui nomme l'ancienne colonne a l'air juste jusqu'a la pose.
create policy "inscriptions : annulation par l'eleve" on enrolment_requests
  for update to authenticated
  using (student_id = my_parent_id() and status in ('SENT', 'VIEWED'))
  with check (student_id = my_parent_id() and status = 'CANCELLED');

comment on table enrolment_requests is
  'Une demande d''inscription. Son statut est arbitre par l''etablissement : '
  'l''eleve ne peut que l''annuler tant qu''elle est en cours.';


-- ---------------------------------------------------------------------
-- 0075_une_preuve_avant_le_mot_de_passe.sql
-- ---------------------------------------------------------------------

-- ===========================================================================
-- Une preuve avant de changer un mot de passe
-- ===========================================================================
--
-- --- Ce que faisait la route, et ce que cela permettait ----------------
--
-- `POST /auth/mot-de-passe/oublie` prenait un numero, **sans
-- authentification**, et appelait `updateUserById(id, { password })` avant
-- toute preuve que l'appelant possede ce numero ou cette adresse. Le nouveau
-- mot de passe partait ensuite chez le titulaire.
--
-- Ce n'est donc pas une prise de compte -- l'attaquant ne recoit rien -- mais
-- un **verrouillage a la demande** : un appel suffisait pour que l'ancien mot
-- de passe de quelqu'un cesse de fonctionner. Par n'importe qui, sur
-- n'importe quel numero a neuf chiffres, et autant de fois qu'on veut. Le
-- courriel l'ecrivait meme en toutes lettres : « ton ancien mot de passe ne
-- fonctionne plus ».
--
-- Le plafond existant etait de trois par dix minutes **par empreinte d'IP** :
-- il ne protege pas une cible, il ralentit un balayage.
--
-- Et seuls les comptes les mieux renseignes etaient verrouillables : un
-- compte sans adresse courriel repartait sans ecriture. La protection etait
-- donc l'absence de donnees.
--
-- --- Ce que cette table change -----------------------------------------
--
-- Le mot de passe ne bouge plus a la demande. Un code a six chiffres part a
-- l'adresse enregistree, et c'est sa presentation qui autorise le changement.
-- Qui ne possede pas la boite n'obtient rien, et le titulaire garde son mot
-- de passe tant qu'il n'a pas lui-meme repondu.
--
-- --- Pourquoi six chiffres, et pas un lien -----------------------------
--
-- C'est la forme que ce public connait : un code recu, recopie dans un champ.
-- Un lien suppose qu'on lise ses courriels sur le telephone ou l'on
-- s'inscrit, ce qui n'est pas acquis ici. La force vient donc d'ailleurs que
-- de la longueur : quinze minutes de validite, cinq essais, un seul usage, et
-- le plafond de debit porte desormais **sur le numero vise** autant que sur
-- l'appelant.
--
-- Le code n'est pas stocke : seul son HMAC l'est, avec la cle de service pour
-- secret. Une lecture de cette table ne rend donc aucun code utilisable.
-- ===========================================================================

create table if not exists reinitialisations (
  id          text primary key default gen_random_uuid()::text,
  user_id     uuid not null references profiles (id) on delete cascade,

  -- HMAC-SHA256 du code, jamais le code. Meme fonction que les empreintes de
  -- debit, donc meme secret : la cle de service, qui ne quitte pas le Worker.
  code_hache  text not null,

  expire_le   timestamptz not null,

  -- Cinq essais, puis la demande est morte. Sans ce compteur, six chiffres se
  -- devinent en un million d'appels -- et le plafond de debit ne compte que
  -- les DEMANDES, pas les tentatives de reponse.
  essais      integer not null default 0,

  -- Un seul usage. Une demande consommee ne rouvre rien, meme dans sa
  -- fenetre de quinze minutes.
  utilise_le  timestamptz,

  created_at  timestamptz not null default now()
);

create index if not exists reinitialisations_compte_idx
  on reinitialisations (user_id, created_at desc);

-- Pour la purge : une demande expiree ne sert plus a rien.
create index if not exists reinitialisations_expiration_idx
  on reinitialisations (expire_le);

-- --- Fermee a tous les clients ------------------------------------------
--
-- Aucune policy : RLS active sans policy veut dire « personne », et c'est
-- exactement ce qu'on veut. La route lit et ecrit sous la cle de service,
-- qui contourne RLS.
--
-- Lire cette table ne donnerait rien d'utilisable -- les codes y sont haches
-- -- mais elle dit **qui a demande a retrouver son mot de passe et quand**,
-- ce qui n'est l'affaire de personne.

alter table reinitialisations enable row level security;

revoke all on reinitialisations from anon;
revoke all on reinitialisations from authenticated;

comment on table reinitialisations is
  'Une demande de reinitialisation de mot de passe, en attente de sa preuve. '
  'Le code n''y est que hache. Fermee a tous les clients : seule la route '
  'la lit, sous la cle de service.';


-- ---------------------------------------------------------------------
-- 0076_les_trois_autres_types_de_quiz.sql
-- ---------------------------------------------------------------------

-- ===========================================================================
-- Les trois autres types de quiz
-- ===========================================================================
--
-- `QuizTypesPage` les nomme depuis le 30/10 et les affiche grises :
--
--   * `TF`    — Vrai ou faux : une affirmation, deux reponses ;
--   * `ORDER` — Remettre dans l'ordre : des evenements a replacer ;
--   * `MATCH` — Associer deux colonnes : un mot, sa definition.
--
-- Son commentaire disait « chacun devient actif en otant son
-- `disponible: false` ». C'etait vrai de l'ecran, pas du reste.
--
-- --- Ce que 0062 avait prevu, et qui tient -----------------------------
--
-- `quizzes.kind` existe depuis le premier jour, avec un seul code autorise,
-- et son commentaire dit pourquoi : « un second type ajoute sans colonne
-- obligerait a migrer les lignes deja ecrites, et une migration de donnees
-- est la chose la plus chere a faire tard ». Elle est la, il n'y a qu'a
-- elargir sa contrainte.
--
-- Mieux : les trois types tiennent dans le modele existant sans en changer
-- la forme.
--
--   * **`TF`** n'est pas un type de donnees, c'est un type d'ECRAN. Deux
--     reponses, « Vrai » et « Faux », une seule vraie : exactement ce que
--     `quiz_answers` exprime deja. Rien a ajouter, rien a corriger
--     differemment. Ce qui change est la saisie — on tape une affirmation,
--     pas quatre libelles — et le rendu, deux grands boutons.
--
--   * **`ORDER`** se sert de `position`, qui porte deja un ordre. L'ordre
--     stocke EST la bonne reponse ; c'est le client qui recoit la liste
--     melangee. `correcte` ne veut rien dire ici.
--
--   * **`MATCH`** est le seul qui demande une colonne : chaque reponse porte
--     son vis-a-vis.
--
-- --- Et la correction tient dans la meme signature ----------------------
--
-- `corriger_etape(p_etape, p_cochees text[])` recoit un tableau, donc une
-- suite ORDONNEE. Elle s'en servait comme d'un ensemble ; les deux nouveaux
-- types s'en servent comme d'une suite :
--
--   * `QA` et `TF` : l'ensemble coche est exactement l'ensemble des vraies ;
--   * `ORDER`      : la suite d'identifiants egale celle des `position` ;
--   * `MATCH`      : `p_cochees[i]` est le vis-a-vis choisi pour la reponse
--                    de rang i.
--
-- Aucune route ne change de forme, et `repondre_etape` n'est pas touchee.
-- ===========================================================================

-- --- 1. Les quatre codes ------------------------------------------------

alter table quizzes drop constraint if exists quizzes_kind_check;
alter table quizzes
  add constraint quizzes_kind_check
  check (kind in ('QA', 'TF', 'ORDER', 'MATCH'));

comment on column quizzes.kind is
  'QA : une question, plusieurs reponses. TF : une affirmation, vrai ou '
  'faux. ORDER : remettre dans l''ordre, que `quiz_answers.position` porte. '
  'MATCH : associer deux colonnes, dont la seconde est `quiz_answers.paire`.';

-- --- 2. Le vis-a-vis, pour `MATCH` seul ---------------------------------

alter table quiz_answers add column if not exists paire text;

alter table quiz_answers drop constraint if exists quiz_answers_paire_check;
alter table quiz_answers
  add constraint quiz_answers_paire_check
  check (paire is null or length(btrim(paire)) between 1 and 200);

comment on column quiz_answers.paire is
  'Le vis-a-vis, pour un quiz MATCH : `libelle` est le mot, `paire` est sa '
  'definition. Nulle pour les trois autres types. Elle ne sort jamais telle '
  'quelle vers un client qui passe le quiz : le Worker melange la colonne de '
  'droite, sinon l''appariement se lit dans l''ordre des lignes.';

-- --- 3. La correction, par type ------------------------------------------

create or replace function corriger_etape(p_etape text, p_cochees text[])
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with etape as (
    select s.id, q.kind
      from quiz_steps s
      join quizzes q on q.id = s.quiz_id
     where s.id = p_etape
  ),
  reponses as (
    select a.id, a.position, a.libelle, a.paire, a.correcte
      from quiz_answers a
     where a.step_id = p_etape
  ),
  propose as (
    select x.valeur, x.rang
      from unnest(coalesce(p_cochees, '{}'::text[]))
           with ordinality as x(valeur, rang)
  )
  select jsonb_build_object(
           'stepId', p_etape,
           'kind', (select kind from etape),
           'juste', case (select kind from etape)

             /*
              * Remettre dans l'ordre : la SUITE compte.
              *
              * La comparaison d'ensembles d'origine aurait rendu « juste »
              * pour n'importe quelle permutation — c'est-a-dire pour tout,
              * puisque c'est l'ordre qu'on demande.
              */
             when 'ORDER' then (
               select coalesce(
                        array_agg(p.valeur order by p.rang),
                        '{}'::text[]
                      ) = coalesce(
                        (select array_agg(r.id order by r.position)
                           from reponses r),
                        '{}'::text[]
                      )
                 from propose p
             )

             /*
              * Associer deux colonnes : le vis-a-vis de rang i.
              *
              * On compare des libelles et non des identifiants, et c'est
              * voulu : rendre au client l'identifiant du vis-a-vis lui
              * donnerait l'appariement, puisque les deux cotes vivent sur la
              * meme ligne. Il recoit donc des mots melanges, et il renvoie
              * des mots.
              */
             when 'MATCH' then (
               select count(*) = (select count(*) from reponses)
                      and count(*) filter (
                        where exists (
                          select 1 from reponses r
                           where r.position = p.rang
                             and btrim(r.paire) = btrim(p.valeur)
                        )
                      ) = count(*)
                 from propose p
             )

             /*
              * `QA` et `TF` : l'ensemble coche est EXACTEMENT l'ensemble des
              * vraies. En cocher une sur deux n'est pas une reussite
              * partielle, c'est une erreur. Regle inchangee depuis 0062.
              */
             else (
               select coalesce(
                        array_agg(r.id order by r.id) filter (where r.correcte),
                        '{}'::text[]
                      ) = coalesce(
                        (select array_agg(p.valeur order by p.valeur)
                           from propose p),
                        '{}'::text[]
                      )
                 from reponses r
             )
           end,

           /*
            * Ce qu'il fallait repondre, pour l'ecran de correction.
            *
            * Sa forme suit le type : des identifiants pour `QA` et `TF`, la
            * suite attendue pour `ORDER`, les couples pour `MATCH`. Elle ne
            * sort qu'APRES la reponse, avec le verdict.
            */
           'correctes', case (select kind from etape)
             when 'ORDER' then coalesce(
               (select jsonb_agg(r.id order by r.position) from reponses r),
               '[]'::jsonb
             )
             when 'MATCH' then coalesce(
               (select jsonb_agg(
                         jsonb_build_object('libelle', r.libelle, 'paire', r.paire)
                         order by r.position
                       )
                  from reponses r),
               '[]'::jsonb
             )
             else coalesce(
               (select jsonb_agg(r.id order by r.position)
                  from reponses r where r.correcte),
               '[]'::jsonb
             )
           end
         );
$$;

comment on function corriger_etape(text, text[]) is
  'Dit juste ou faux, et ce qu''il fallait repondre. Le sens de `p_cochees` '
  'suit le type du quiz : un ensemble pour QA et TF, une suite pour ORDER, '
  'les vis-a-vis de chaque rang pour MATCH. N''ecrit rien.';

revoke all on function corriger_etape(text, text[]) from public;
revoke all on function corriger_etape(text, text[]) from anon;
revoke all on function corriger_etape(text, text[]) from authenticated;

-- --- 4. Enregistrer une etape : le vis-a-vis entre avec la reponse -------
--
-- `p_reponses` est deja un `jsonb` : `[{ "libelle": "...", "correcte": true }]`.
-- Il accepte desormais `paire`, et c'est tout — la forme ne change pas, un
-- client qui ne l'envoie pas ecrit `null`, ce que les trois autres types
-- veulent.
--
-- Le corps vient de 0062, **copie mot pour mot**, a la seule insertion pres :
-- `create or replace` remplace le corps entier, donc le reecrire de memoire
-- aurait change quatre choses sans le dire -- le defaut des six secondes, le
-- traitement d'un chemin d'image vide, celui d'une question nulle, et le
-- message de l'exception.

create or replace function enregistrer_etape(
  p_quiz      text,
  p_user      uuid,
  p_position  integer,
  p_secondes  integer,
  p_image     text,
  p_question  text,
  -- [{ "libelle": "...", "correcte": true, "paire": "..." }, ...]
  p_reponses  jsonb
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_etape   text;
  v_reponse jsonb;
  v_rang    integer := 0;
begin
  if not exists (
    select 1
      from quizzes q
      join teachers t on t.id = q.teacher_id
     where q.id = p_quiz
       and t.user_id = p_user
  ) then
    raise exception 'quiz inaccessible' using errcode = '42501';
  end if;

  insert into quiz_steps (quiz_id, position, secondes, image_path, question)
  values (
    p_quiz,
    p_position,
    coalesce(p_secondes, 6),
    p_image,
    btrim(coalesce(p_question, ''))
  )
  on conflict (quiz_id, position) do update
    set secondes = excluded.secondes,
        image_path = excluded.image_path,
        question = excluded.question
  returning id into v_etape;

  delete from quiz_answers where step_id = v_etape;

  for v_reponse in
    select * from jsonb_array_elements(coalesce(p_reponses, '[]'::jsonb))
  loop
    v_rang := v_rang + 1;
    insert into quiz_answers (step_id, position, libelle, correcte, paire)
    values (
      v_etape,
      v_rang,
      btrim(coalesce(v_reponse->>'libelle', '')),
      coalesce((v_reponse->>'correcte')::boolean, false),
      nullif(btrim(coalesce(v_reponse->>'paire', '')), '')
    );
  end loop;

  update quizzes set updated_at = now() where id = p_quiz;

  return v_etape;
end;
$$;

comment on function enregistrer_etape(text, uuid, integer, integer, text, text, jsonb) is
  'Pose ou remplace une etape et ses reponses. `paire` entre ici pour un '
  'quiz MATCH, et reste nulle pour les trois autres types.';

revoke all on function enregistrer_etape(text, uuid, integer, integer, text, text, jsonb) from public;
revoke all on function enregistrer_etape(text, uuid, integer, integer, text, text, jsonb) from anon;
revoke all on function enregistrer_etape(text, uuid, integer, integer, text, text, jsonb) from authenticated;

-- --- 5. Servir un quiz : le vis-a-vis part avec l'etape ------------------
--
-- La fonction rend `paire` telle quelle. **C'est le Worker qui melange** la
-- colonne de droite et retire ce qui ne doit pas sortir : melanger ici
-- demanderait `random()`, qui est volatile, et la fonction cesserait d'etre
-- `stable`. Le melange est une mise en forme ; il vit avec les autres.

create or replace function quiz_a_passer(p_quiz text)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
           'id', q.id,
           'title', q.title,
           'kind', q.kind,
           'subjectId', q.subject_id,
           'levelIds', q.level_ids,
           'steps', coalesce(
             (
               select jsonb_agg(
                        jsonb_build_object(
                          'id', s.id,
                          'position', s.position,
                          'secondes', s.secondes,
                          'imagePath', s.image_path,
                          'question', s.question,
                          'answers', coalesce(
                            (
                              select jsonb_agg(
                                       jsonb_build_object(
                                         'id', a.id,
                                         'position', a.position,
                                         'libelle', a.libelle,
                                         'paire', a.paire
                                       )
                                       order by a.position
                                     )
                                from quiz_answers a
                               where a.step_id = s.id
                            ),
                            '[]'::jsonb
                          )
                        )
                        order by s.position
                      )
                 from quiz_steps s
                where s.quiz_id = q.id
             ),
             '[]'::jsonb
           )
         )
    from quizzes q
   where q.id = p_quiz;
$$;

comment on function quiz_a_passer(text) is
  'Un quiz a passer, sans aucune correction : ni `correcte`, ni l''ordre '
  'vrai pour ORDER — c''est `position`, et le Worker melange. `paire` sort '
  'ici, et c''est le Worker qui detache la colonne de droite et la melange, '
  'sinon l''appariement se lit dans l''ordre des lignes.';

revoke all on function quiz_a_passer(text) from public;
revoke all on function quiz_a_passer(text) from anon;
revoke all on function quiz_a_passer(text) from authenticated;


-- ---------------------------------------------------------------------
-- 0077_lessai_vaut_aussi_pour_une_ecole.sql
-- ---------------------------------------------------------------------

-- ===========================================================================
-- L'essai vaut aussi pour une ecole
-- ===========================================================================
--
-- --- Ce que la porte faisait --------------------------------------------
--
-- `ecole_a_acces()` (0060, ligne 277) ne lisait qu'une chose :
--
--     select exists (... where institution_id = p_institution
--                          and finit_le > now())
--
-- Ni la date de creation du compte, ni les soixante jours. Une ecole qui
-- vient de s'inscrire n'a aucune ligne d'abonnement : la fonction rendait
-- donc `false` **au jour 1**, et sa premiere classe recevait un 402 —
-- « L'abonnement de ton etablissement est arrive a echeance » — sur un compte
-- ne le matin meme, qui n'a jamais eu d'abonnement.
--
-- La regle du produit est pourtant ecrite, et elle vaut pour tout le monde :
-- soixante jours ou tout est ouvert, par compte (`JOURS_ESSAI`, dans
-- `formules.ts`). `formuleEffective` l'applique aux comptes individuels ; rien
-- ne l'appliquait aux ecoles, qui passent par cette porte-ci et non par elle.
-- La vitrine promet « soixante jours, sans rien payer » a une ecole comme aux
-- autres.
--
-- --- Quelle date compte --------------------------------------------------
--
-- Celle du **compte du gestionnaire** (`profiles.created_at`), et non celle de
-- la fiche de l'etablissement. C'est la meme horloge que pour un compte
-- individuel — « soixante jours par compte » — et elle ne se remet pas a zero
-- si le gestionnaire recree sa fiche.
--
-- --- Pourquoi le nombre est ecrit ici ------------------------------------
--
-- La base ne lit pas `formules.ts`. Le `60` est donc recopie, et
-- `abonnement-ecole.test.ts` compare les deux : changer `JOURS_ESSAI` sans
-- changer cette fonction donnerait deux durees d'essai selon qu'on est une
-- ecole ou non, et c'est exactement le defaut qu'on corrige.
-- ===========================================================================

create or replace function ecole_a_acces(p_institution text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    -- Un abonnement en cours : la fenetre court.
    exists (
      select 1 from institution_subscriptions
       where institution_id = p_institution
         and finit_le > now()
    )
    -- Ou l'essai : le compte du gestionnaire a moins de soixante jours.
    or exists (
      select 1
        from institutions i
        join profiles p on p.id = i.owner_id
       where i.id = p_institution
         and p.created_at > now() - interval '60 days'
    );
$$;

comment on function ecole_a_acces(text) is
  'Vrai tant qu''un abonnement court, ou tant que le compte du gestionnaire '
  'a moins de soixante jours — l''essai, le meme que pour un compte '
  'individuel. Fermee, les donnees restent : c''est le service qui '
  's''arrete, pas le compte.';

revoke all on function ecole_a_acces(text) from public;
revoke all on function ecole_a_acces(text) from anon;
revoke all on function ecole_a_acces(text) from authenticated;

-- --- L'ecole a-t-elle deja souscrit ? ------------------------------------
--
-- Le refus ne dit pas la meme chose aux deux : « ton abonnement est arrive a
-- echeance » a qui a deja paye, « ton essai est termine » a qui n'a jamais
-- souscrit. Annoncer une echeance a une ecole qui n'a jamais eu d'abonnement
-- lui fait chercher une facture qui n'existe pas.

create or replace function ecole_a_deja_souscrit(p_institution text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from institution_subscriptions
     where institution_id = p_institution
  );
$$;

comment on function ecole_a_deja_souscrit(text) is
  'Vrai si l''ecole a eu au moins un abonnement, en cours ou non. Sert a '
  'choisir la phrase du refus, pas a ouvrir quoi que ce soit.';

revoke all on function ecole_a_deja_souscrit(text) from public;
revoke all on function ecole_a_deja_souscrit(text) from anon;
revoke all on function ecole_a_deja_souscrit(text) from authenticated;


-- ---------------------------------------------------------------------
-- 0078_qui_est_le_back_office.sql
-- ---------------------------------------------------------------------

-- ===========================================================================
-- Qui est le back-office, et ce qu'un compte ne s'ecrit pas a lui-meme
-- ===========================================================================
--
-- Deux defauts, dont le premier est le mien.
--
-- --- 1. Les gardes ne reconnaissaient pas la cle de service --------------
--
-- Quatre triggers laissent passer le back-office par la meme clause :
--
--     when (current_setting('request.jwt.claim.role', true)
--             is distinct from 'service_role')
--
-- — celui de 0004 sur `profiles`, et les trois de 0072. Mesure le 14/12, en
-- appelant une fonction par PostgREST avec la cle de service :
--
--     { "ancien_reglage": null, "role_dans_les_claims": "service_role" }
--
-- PostgREST ne pose plus `request.jwt.claim.role` sur ce projet. Il pose
-- `request.jwt.claims`, un objet JSON, et le role y est bien. L'ancien
-- reglage vaut donc `null` pour TOUT LE MONDE, cle de service comprise, et
-- `null is distinct from 'service_role'` est vrai : **les gardes se
-- declenchaient pour le back-office comme pour un client**.
--
-- Ce que cela cassait, en production :
--
--   * `PATCH /supervision/comptes/:id` ne pouvait suspendre personne — le
--     garde de 0004 repondait « La suspension d'un compte releve du
--     back-office » au back-office lui-meme. La route n'a jamais marche ;
--   * depuis 0072, plus rien ne pouvait poser `identity_status`,
--     `diploma_status`, `boosted_until` ni `verification_status` : les deux
--     scripts de semence auraient echoue, et la future verification des
--     pieces aussi.
--
-- Pourquoi personne ne l'a vu, moi compris : 0064 et mes sondes de 0072
-- traversaient le garde en posant l'ancien reglage **a la main**
-- (`set local request.jwt.claim.role = 'service_role'`). Le garde s'ouvrait
-- donc dans la sonde et pas dans le trafic reel. Une sonde qui fabrique la
-- condition qu'elle verifie ne verifie rien.
--
-- Les deux formes sont lues desormais, en un seul endroit. L'ancienne reste
-- reconnue : c'est par elle que 0064 passe, et que l'editeur SQL du tableau
-- de bord se declare — une session directe n'a pas de jeton du tout.
--
-- --- 2. Un compte s'ecrivait sa formule, et sa date de naissance ---------
--
-- La policy de mise a jour de `profiles` est `using (id = auth.uid())`, sans
-- restriction de colonne, et `profiles_guard` ne tenait que `role` et
-- `suspended`. Donc, avec la seule cle publique :
--
--     PATCH /rest/v1/profiles?id=eq.<soi>
--     { "plan": "MASTER", "plan_renews_at": "2099-01-01" }
--
-- — une formule Illimite gratuite. Le commentaire de 0034 se croyait
-- protege : « sans `plan_renews_at` dans le futur, elle ne donne aucun droit
-- : sinon il suffirait de l'ecrire ». Les deux colonnes sont sur la meme
-- ligne, sous la meme policy : il suffisait d'ecrire les deux.
--
-- Et `created_at` de meme : le remettre a aujourd'hui rouvre soixante jours
-- d'essai, autant de fois qu'on veut. C'est exploitable des maintenant, avant
-- meme qu'une formule soit vendue.
--
-- Aucun client n'ecrit ces colonnes legitimement — verifie : le site ne met
-- jamais `profiles` a jour, et la synchronisation refuse l'entite `user`.
-- ===========================================================================

-- --- Qui appelle ? --------------------------------------------------------

create or replace function appelant_de_service()
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select coalesce(
    -- L'ancienne forme : 0064, l'editeur SQL, et tout ce qui se declare a la
    -- main dans une session directe.
    nullif(current_setting('request.jwt.claim.role', true), ''),
    -- La forme que PostgREST pose reellement sur ce projet.
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'
  ) is not distinct from 'service_role';
$$;

comment on function appelant_de_service() is
  'Vrai quand la requete porte la cle de service. Lit les DEUX formes du '
  'reglage : PostgREST ne pose plus `request.jwt.claim.role` ici, seulement '
  '`request.jwt.claims`. Un garde qui ne lisait que l''ancienne prenait le '
  'back-office pour un client.';

-- Pas `security definer` : elle ne lit que des reglages de session, et doit
-- pouvoir etre evaluee dans la clause `when` de n'importe quel role.
revoke all on function appelant_de_service() from public;
grant execute on function appelant_de_service() to anon, authenticated, service_role;

-- --- Le garde des profils, complete --------------------------------------

create or replace function profiles_guard() returns trigger as $$
begin
  if tg_op = 'INSERT' then
    if new.role = 'ADMIN' then
      raise exception 'Le role ADMIN ne se pose pas depuis le client.';
    end if;
    if new.suspended or new.phone_verified then
      raise exception 'Suspension et verification relevent du back-office.';
    end if;
    -- Un compte nait gratuit : la formule vient d'un paiement constate.
    if (new.plan is not null and new.plan <> 'FREE')
       or new.plan_renews_at is not null then
      raise exception 'Une formule ne se pose pas a la creation du compte.';
    end if;
    -- Et il nait maintenant : une date choisie par le client deciderait de
    -- la duree de son propre essai.
    new.created_at := now();
    return new;
  end if;

  if new.role is distinct from old.role then
    raise exception 'Le role d''un compte ne se change pas depuis le client.';
  end if;
  if new.suspended is distinct from old.suspended then
    raise exception 'La suspension d''un compte releve du back-office.';
  end if;
  if new.phone_verified is distinct from old.phone_verified then
    raise exception 'La verification d''un numero releve du back-office.';
  end if;
  if new.plan is distinct from old.plan
     or new.plan_renews_at is distinct from old.plan_renews_at then
    raise exception 'La formule d''un compte vient d''un paiement, pas du client.';
  end if;
  if new.created_at is distinct from old.created_at then
    raise exception 'La date de creation d''un compte ne se reecrit pas.';
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke all on function profiles_guard() from public;
revoke all on function profiles_guard() from anon;
revoke all on function profiles_guard() from authenticated;

-- --- Les trois gardes, sur la bonne question ------------------------------

drop trigger if exists profiles_guard_role on profiles;
create trigger profiles_guard_role
  before insert or update on profiles
  for each row
  when (not appelant_de_service())
  execute function profiles_guard();

drop trigger if exists teachers_guard_confiance on teachers;
create trigger teachers_guard_confiance
  before insert or update on teachers
  for each row
  when (not appelant_de_service())
  execute function teachers_guard();

drop trigger if exists institutions_guard_verification on institutions;
create trigger institutions_guard_verification
  before insert or update on institutions
  for each row
  when (not appelant_de_service())
  execute function institutions_guard();

-- --- Le jour du dernier rappel d'essai -----------------------------------
--
-- `relanceDue()` existe et est eprouvee des deux cotes, sans aucun appelant :
-- il lui manquait l'endroit ou ranger « deja vue aujourd'hui ». Une `date` et
-- non un horodatage — `jourDe()` rend deja `AAAA-MM-JJ`.
--
-- Cote serveur et non sur l'appareil : trois appareils sont autorises par
-- compte, et en local ce serait trois rappels le meme jour.
--
-- Un client peut ecrire cette colonne, et ce n'est pas garde : il ne ferait
-- que taire son propre rappel.

alter table profiles add column if not exists relance_vue_le date;

comment on column profiles.relance_vue_le is
  'Le jour ou le rappel de fin d''essai a ete vu pour la derniere fois. Une '
  'fois par jour pendant les dix derniers jours de l''essai.';


-- ---------------------------------------------------------------------
-- 0079_acheter_une_formule.sql
-- ---------------------------------------------------------------------

-- ===========================================================================
-- Acheter une formule
-- ===========================================================================
--
-- --- Ce qui manquait, et depuis quand ------------------------------------
--
-- `profiles.plan` et `plan_renews_at` existent depuis 0034, dont le
-- commentaire le dit sans detour : « rien ne les ecrit encore ». Rien ne les
-- a ecrites depuis. `POST /purchases` n'achete qu'un cours video, le webhook
-- de l'encaisseur ne touche que `course_purchases`, et `pending_plan` — la
-- formule choisie a l'inscription — n'est relue par personne.
--
-- Aucun compte ne pouvait donc devenir payant. Les soixante jours d'essai
-- menaient a un mur sans porte : meme avec tous les ecrans de relance, la
-- personne qui voulait payer n'avait rien a quoi dire oui.
--
-- --- Pourquoi une table a elle, et pas une colonne de plus ---------------
--
-- Un achat de formule a sa propre vie — demande, en attente, paye, echoue —
-- et il se repete tous les mois. Le ranger dans `course_purchases` avec un
-- cours nul ferait deux objets dans une table dont chaque ligne compte au
-- revenu d'un professeur : une formule vendue apparaitrait comme une vente
-- de cours sans cours.
--
-- --- Trente jours, et non « jusqu'a la fin du mois » ---------------------
--
-- L'encaisseur n'offre pas de prelevement recurrent : une formule est un
-- achat de trente jours a refaire. Renouveler AVANT l'echeance prolonge a
-- partir de l'echeance, et non d'aujourd'hui — sinon payer en avance ferait
-- perdre les jours restants, et personne ne paierait en avance.
-- ===========================================================================

create table if not exists plan_purchases (
  id          text primary key default gen_random_uuid()::text,
  user_id     uuid not null references profiles (id) on delete cascade,

  -- Ce qui est vendu. `FREE` ne s'achete pas.
  plan        text not null check (plan in ('PRO', 'MASTER')),

  -- Le prix au moment de l'achat, en francs guineens entiers. Recopie et non
  -- relu : une formule qui change de prix ne doit pas reecrire ce que
  -- quelqu'un a paye le mois dernier.
  amount      integer not null check (amount > 0),

  -- La duree achetee. Une colonne, parce qu'elle changera le jour ou un
  -- trimestre sera vendu — et que la deduire du prix serait la deviner.
  jours       integer not null default 30 check (jours between 1 and 366),

  status      text not null default 'PENDING'
                check (status in ('PENDING', 'PAID', 'FAILED', 'CANCELLED')),

  provider          text,
  provider_ref      text,
  provider_method   text,
  provider_fees     numeric,
  provider_received numeric,
  payer_identifier  text,
  paid_at           timestamptz,

  -- Quand la formule a ete posee sur le compte. Nul tant qu'elle ne l'est
  -- pas : c'est ce qui rend `activer_formule` rejouable sans doubler.
  applique_le timestamptz,

  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists plan_purchases_compte_idx
  on plan_purchases (user_id, created_at desc);

-- Le rapprochement par la reference de l'encaisseur, quand la notre manque.
create index if not exists plan_purchases_reference_idx
  on plan_purchases (provider_ref)
  where provider_ref is not null;

comment on table plan_purchases is
  'Un achat de formule : trente jours de Decouverte ou d''Illimite. Ecrit '
  'par le Worker seul ; la formule elle-meme se pose par `activer_formule`.';

-- --- Qui lit, qui ecrit ----------------------------------------------------
--
-- Chacun lit les siens. Personne n'ecrit depuis un client : un achat qu'on
-- pourrait s'inserer `PAID` serait une formule gratuite, et c'est le Worker
-- qui cree la demande, puis le webhook de l'encaisseur qui la constate.

alter table plan_purchases enable row level security;

drop policy if exists "achat de formule : les siens" on plan_purchases;
create policy "achat de formule : les siens" on plan_purchases
  for select to authenticated
  using (user_id = auth.uid());

revoke insert, update, delete on plan_purchases from anon;
revoke insert, update, delete on plan_purchases from authenticated;

-- --- Poser la formule sur le compte ---------------------------------------
--
-- Une seule instruction decide et ecrit, sous verrou de ligne : le webhook de
-- l'encaisseur arrive parfois deux fois, et deux activations feraient
-- soixante jours pour un paiement. `applique_le` tient l'unicite — la seconde
-- fois, l'`update` de l'achat ne trouve plus rien et la fonction rend `null`.
--
-- Elle ne croit pas son appelant : c'est le STATUT en base qui dit si l'achat
-- est paye, pas un argument.

create or replace function activer_formule(p_achat text)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_achat   plan_purchases%rowtype;
  v_fin     timestamptz;
begin
  -- On prend l'achat s'il est paye et pas encore applique, et on le marque
  -- dans le meme geste. Rejouee, cette ligne ne rend plus rien.
  update plan_purchases
     set applique_le = now(),
         updated_at = now()
   where id = p_achat
     and status = 'PAID'
     and applique_le is null
  returning * into v_achat;

  if not found then
    return null;
  end if;

  -- Renouveler en avance prolonge a partir de l'echeance : payer tot ne doit
  -- pas faire perdre les jours qui restaient. Une formule deja echue, ou une
  -- formule differente, repart d'aujourd'hui.
  select case
           when p.plan = v_achat.plan
                and p.plan_renews_at is not null
                and p.plan_renews_at > now()
             then p.plan_renews_at
           else now()
         end + make_interval(days => v_achat.jours)
    into v_fin
    from profiles p
   where p.id = v_achat.user_id;

  -- Cette ecriture traverse `profiles_guard` : la fonction est appelee par le
  -- Worker sous la cle de service, que `appelant_de_service()` reconnait.
  update profiles
     set plan = v_achat.plan,
         plan_renews_at = v_fin,
         -- L'intention de l'inscription est satisfaite : la garder ferait
         -- reproposer une formule deja prise.
         pending_plan = null,
         updated_at = now()
   where id = v_achat.user_id;

  return v_fin;
end;
$$;

comment on function activer_formule(text) is
  'Pose la formule d''un achat PAID sur le compte, une seule fois. Rend la '
  'nouvelle echeance, ou null si l''achat n''est pas paye ou deja applique. '
  'Renouveler avant l''echeance prolonge a partir d''elle.';

-- Fermee aux trois roles clients : elle prend un identifiant d'achat et ecrit
-- une formule. Ouverte, n'importe qui activerait n'importe quel achat paye.
revoke all on function activer_formule(text) from public;
revoke all on function activer_formule(text) from anon;
revoke all on function activer_formule(text) from authenticated;


-- ---------------------------------------------------------------------
-- 0080_le_tableau_de_lecole.sql
-- ---------------------------------------------------------------------

-- 0080 — Le tableau de bord d'une ecole, et la presence de ses eleves.
--
-- --- Ce qui manquait --------------------------------------------------------
--
-- Une ecole saisit ses professeurs, ses classes et ses eleves, puis ne voit
-- plus rien. La presence est comptee a la minute depuis 0018, et deux
-- personnes la lisent : le professeur, pour sa seance, et la famille, pour son
-- enfant. Celui qui paie l'abonnement — le directeur — n'avait aucun ecran.
-- Il ne pouvait pas repondre a la premiere question qu'on lui pose : « mes
-- classes tournent-elles ? ».
--
-- --- Ce qu'une ecole a le droit de lire -------------------------------------
--
-- La presence de SES eleves, dans les seances de SES professeurs. Deux bornes,
-- et les deux comptent :
--
--   * ses eleves : les lignes `ACTIVE` de ses classes — ceux qui ont accepte
--     d'en faire partie (0073). Un eleve seulement invite n'a rien consenti,
--     et il n'a de toute facon aucune presence a montrer ;
--   * ses professeurs : les liens `ACTIVE` de `institution_teachers`. Un eleve
--     qui prend par ailleurs un cours chez un professeur exterieur ne doit pas
--     voir ce cours remonter chez son directeur. Ce n'est pas le service de
--     l'ecole, et ce n'est pas son affaire.
--
-- --- Pourquoi des fonctions, et pas des lectures depuis le serveur ----------
--
-- Le calcul croise six tables. Le faire depuis le Worker, ce serait six
-- allers-retours et des listes d'identifiants passees dans l'adresse de la
-- requete : a deux cents eleves, l'adresse depasse ce que PostgREST accepte,
-- et le tableau de bord d'une grande ecole serait le seul a tomber en panne.
--
-- `security definer`, et fermees aux trois roles : seul le serveur les
-- appelle, apres avoir verifie que l'appelant est le proprietaire de l'ecole.
-- Elles prennent l'identifiant de l'ecole en parametre et ne lisent aucun
-- jeton — ouvertes a la cle publique, elles donneraient la presence des eleves
-- de n'importe quelle ecole a qui connait son identifiant.
--
-- La fenetre est bornee a quatre-vingt-dix jours : au-dela, la reponse grossit
-- avec l'histoire de l'ecole et plus avec ce qu'elle regarde.

create or replace function tableau_de_lecole(
  p_institution text,
  p_jours       integer default 30
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with
  borne as (
    select greatest(1, least(coalesce(p_jours, 30), 90)) as jours
  ),
  classes as (
    select c.id, c.name
      from institution_classes c
     where c.institution_id = p_institution
  ),
  eleves as (
    select cs.id, cs.class_id, cs.student_user_id, cs.status
      from institution_class_students cs
      join classes c on c.id = cs.class_id
     where cs.status <> 'ENDED'
  ),
  profs as (
    select it.teacher_id
      from institution_teachers it
     where it.institution_id = p_institution
       and it.status = 'ACTIVE'
  ),
  seances as (
    select s.id, s.starts_at, s.duration_minutes, lc.title, lc.teacher_id
      from live_sessions s
      join live_courses lc on lc.id = s.live_course_id
     where lc.teacher_id in (select teacher_id from profs)
       and s.status <> 'CANCELLED'
  ),
  -- Une seance « tenue » est une seance dont l'heure de fin est passee : avant,
  -- les minutes ne sont pas encore toutes comptees.
  tenues as (
    select se.*
      from seances se, borne b
     where se.starts_at >= now() - make_interval(days => b.jours)
       and se.starts_at + make_interval(mins => se.duration_minutes) <= now()
  ),
  places as (
    select e.id as enrolment_id,
           el.class_id,
           t.starts_at,
           t.duration_minutes,
           least(
             coalesce((select sum(coalesce(a.minutes, 0))
                         from session_attendance a
                        where a.enrolment_id = e.id), 0),
             t.duration_minutes
           )::integer as suivies
      from session_enrolments e
      join students st on st.id = e.student_id
      join eleves   el on el.student_user_id = st.user_id
                      and el.status = 'ACTIVE'
      join tenues   t  on t.id = e.session_id
     where e.status = 'CONFIRMED'
  ),
  -- Un eleve inscrit dans deux classes de la meme ecole ne compte qu'une fois
  -- dans les totaux ; il compte dans chacune de ses classes.
  uniques as (
    select distinct on (enrolment_id)
           enrolment_id, starts_at, duration_minutes, suivies
      from places
     order by enrolment_id
  )
  select jsonb_build_object(
    'jours', (select jours from borne),

    'ecole', jsonb_build_object(
      'classes',        (select count(*) from classes),
      'professeurs',    (select count(*) from profs),
      'elevesSaisis',   (select count(*) from eleves),
      'elevesInscrits', (select count(*) from eleves where status = 'ACTIVE'),
      'elevesInvites',  (select count(*) from eleves where status = 'INVITED')
    ),

    'seances', jsonb_build_object(
      'tenues', (select count(*) from tenues),
      'aVenir', (select count(*) from seances where starts_at > now()),
      'prochaines', coalesce((
        select jsonb_agg(p order by p.debut)
          from (
            select se.id,
                   se.title           as titre,
                   se.starts_at       as debut,
                   se.duration_minutes as minutes,
                   btrim(coalesce(pr.first_name, '') || ' '
                         || coalesce(pr.last_name, '')) as professeur
              from seances se
              join teachers t   on t.id = se.teacher_id
              left join profiles pr on pr.id = t.user_id
             where se.starts_at > now()
             order by se.starts_at
             limit 3
          ) p
      ), '[]'::jsonb)
    ),

    'presence', jsonb_build_object(
      'places',         (select count(*) from uniques),
      'presences',      (select count(*) from uniques where suivies > 0),
      'minutesDues',    (select coalesce(sum(duration_minutes), 0) from uniques),
      'minutesSuivies', (select coalesce(sum(suivies), 0) from uniques)
    ),

    'parClasse', coalesce((
      select jsonb_agg(x order by x.nom)
        from (
          select c.id,
                 c.name as nom,
                 (select count(*) from eleves e where e.class_id = c.id) as eleves,
                 (select count(*) from eleves e
                   where e.class_id = c.id and e.status = 'ACTIVE') as inscrits,
                 (select count(*) from places p where p.class_id = c.id) as places,
                 (select count(*) from places p
                   where p.class_id = c.id and p.suivies > 0) as presences
            from classes c
        ) x
    ), '[]'::jsonb),

    -- Par semaine, du lundi : c'est ainsi qu'une ecole compte.
    'parSemaine', coalesce((
      select jsonb_agg(w order by w.semaine)
        from (
          select date_trunc('week', u.starts_at)::date as semaine,
                 count(*)                               as places,
                 count(*) filter (where u.suivies > 0)  as presences
            from uniques u
           group by 1
        ) w
    ), '[]'::jsonb),

    'recrutement', jsonb_build_object(
      'offresEnLigne', (
        select count(*) from jobs j
         where j.institution_id = p_institution and j.status = 'PUBLISHED'
      ),
      'candidaturesATraiter', (
        select count(*)
          from applications a
          join jobs j on j.id = a.job_id
         where j.institution_id = p_institution
           and a.status in ('SENT', 'VIEWED')
      )
    ),

    'visibilite', jsonb_build_object(
      'vuesDeLaFiche', coalesce((
        select i.profile_view_count from institutions i where i.id = p_institution
      ), 0),
      'misesEnAvant', (
        select count(*) from promotions p
         where p.institution_id = p_institution and p.status = 'ACTIVE'
      ),
      'famillesAtteintes', coalesce((
        select sum(p.views) from promotions p
         where p.institution_id = p_institution
      ), 0)
    )
  );
$$;

revoke all on function tableau_de_lecole(text, integer) from public;
revoke all on function tableau_de_lecole(text, integer) from anon;
revoke all on function tableau_de_lecole(text, integer) from authenticated;
grant execute on function tableau_de_lecole(text, integer) to service_role;

comment on function tableau_de_lecole(text, integer) is
  'Le tableau de bord d''une ecole : ses classes, ses seances tenues et la '
  'presence de ses eleves ACTIFS dans les seances de ses professeurs ACTIFS. '
  'Fermee aux trois roles : le serveur verifie le proprietaire avant d''appeler.';


-- --- La presence, eleve par eleve et seance par seance ----------------------
--
-- Le tableau donne les totaux ; cet ecran donne les noms. Un total ne permet
-- pas d'appeler une famille : « quatre absents en Terminale » ne dit pas
-- lesquels.
--
-- Le nom rendu est celui que L'ECOLE a saisi (`student_name`) et non celui du
-- profil : c'est sous ce nom que le directeur connait l'eleve, et c'est une
-- donnee qu'il a deja. Aucun numero, aucun identifiant de compte ne sort.
--
-- Cinquante seances au plus, les plus recentes : au-dela, on ne lit plus une
-- liste, on la fait defiler.

create or replace function presence_de_lecole(
  p_institution text,
  p_jours       integer default 30
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with
  borne as (
    select greatest(1, least(coalesce(p_jours, 30), 90)) as jours
  ),
  classes as (
    select c.id, c.name
      from institution_classes c
     where c.institution_id = p_institution
  ),
  eleves as (
    select cs.id, cs.class_id, cs.student_name, cs.student_user_id, cs.status
      from institution_class_students cs
      join classes c on c.id = cs.class_id
     where cs.status <> 'ENDED'
  ),
  profs as (
    select it.teacher_id
      from institution_teachers it
     where it.institution_id = p_institution
       and it.status = 'ACTIVE'
  ),
  tenues as (
    select s.id, s.starts_at, s.duration_minutes, lc.title, lc.teacher_id
      from live_sessions s
      join live_courses lc on lc.id = s.live_course_id, borne b
     where lc.teacher_id in (select teacher_id from profs)
       and s.status <> 'CANCELLED'
       and s.starts_at >= now() - make_interval(days => b.jours)
       and s.starts_at + make_interval(mins => s.duration_minutes) <= now()
  ),
  places as (
    select e.id as enrolment_id,
           e.session_id,
           el.id as eleve_id,
           t.starts_at,
           t.duration_minutes,
           least(
             coalesce((select sum(coalesce(a.minutes, 0))
                         from session_attendance a
                        where a.enrolment_id = e.id), 0),
             t.duration_minutes
           )::integer as suivies
      from session_enrolments e
      join students st on st.id = e.student_id
      join eleves   el on el.student_user_id = st.user_id
                      and el.status = 'ACTIVE'
      join tenues   t  on t.id = e.session_id
     where e.status = 'CONFIRMED'
  )
  select jsonb_build_object(
    'jours', (select jours from borne),

    'classes', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'nom', c.name) order by c.name)
        from classes c
    ), '[]'::jsonb),

    'eleves', coalesce((
      select jsonb_agg(x order by x.classe, x.nom)
        from (
          select el.id,
                 el.class_id     as "classeId",
                 c.name          as classe,
                 el.student_name as nom,
                 el.status       as statut,
                 (select count(*) from places p where p.eleve_id = el.id) as places,
                 (select count(*) from places p
                   where p.eleve_id = el.id and p.suivies > 0) as presences,
                 (select coalesce(sum(p.duration_minutes), 0) from places p
                   where p.eleve_id = el.id) as "minutesDues",
                 (select coalesce(sum(p.suivies), 0) from places p
                   where p.eleve_id = el.id) as "minutesSuivies",
                 (select max(p.starts_at) from places p
                   where p.eleve_id = el.id and p.suivies > 0) as "dernierePresence"
            from eleves el
            join classes c on c.id = el.class_id
        ) x
    ), '[]'::jsonb),

    'seances', coalesce((
      select jsonb_agg(y order by y.debut desc)
        from (
          select t.id,
                 t.title            as titre,
                 t.starts_at        as debut,
                 t.duration_minutes as minutes,
                 btrim(coalesce(pr.first_name, '') || ' '
                       || coalesce(pr.last_name, '')) as professeur,
                 (select count(distinct p.enrolment_id) from places p
                   where p.session_id = t.id) as inscrits,
                 (select count(distinct p.enrolment_id) from places p
                   where p.session_id = t.id and p.suivies > 0) as presents
            from tenues t
            join teachers te     on te.id = t.teacher_id
            left join profiles pr on pr.id = te.user_id
           order by t.starts_at desc
           limit 50
        ) y
    ), '[]'::jsonb)
  );
$$;

revoke all on function presence_de_lecole(text, integer) from public;
revoke all on function presence_de_lecole(text, integer) from anon;
revoke all on function presence_de_lecole(text, integer) from authenticated;
grant execute on function presence_de_lecole(text, integer) to service_role;

comment on function presence_de_lecole(text, integer) is
  'La presence des eleves ACTIFS d''une ecole, eleve par eleve et seance par '
  'seance, dans les seances de ses professeurs ACTIFS. Aucun numero ni '
  'identifiant de compte. Fermee aux trois roles.';


-- ---------------------------------------------------------------------
-- 0081_ladresse_de_secours.sql
-- ---------------------------------------------------------------------

-- 0081 — L'adresse de secours : celle qui rend son compte a quelqu'un.
--
-- --- Ce qui etait casse -----------------------------------------------------
--
-- « Mot de passe oublie » envoie un code a `profiles.email`, et cette colonne
-- etait vide sur les 85 comptes de production : aucun ecran ne la demandait,
-- aucune route ne l'ecrivait. La recuperation marchait, et ne pouvait servir a
-- personne. Mesure le 15/12, en cherchant un compte pour l'essayer.
--
-- --- Ce que cette adresse a le pouvoir de faire -----------------------------
--
-- Changer le mot de passe. C'est donc une cle du compte, et elle se traite
-- comme telle :
--
--   * elle est PROUVEE avant d'etre ecrite : un code y part, on le recopie.
--     Sans cela une faute de frappe enverrait la cle a un inconnu ;
--   * elle ne s'ecrit que par le serveur : la garde de `profiles` refuse
--     qu'un client la pose. La politique de mise a jour d'un profil laissait
--     un compte reecrire toute sa ligne, donc aussi celle-ci ;
--   * `courriel_confirme_le` dit QUAND elle a ete prouvee. Une adresse saisie
--     par un directeur pour son professeur n'est pas prouvee : elle sert a lui
--     envoyer ses identifiants, pas a reprendre son compte.
--
-- Pas d'unicite sur l'adresse, et c'est voulu : un parent de trois eleves n'a
-- qu'une boite.

alter table profiles
  add column if not exists courriel_confirme_le timestamptz;

-- Le dernier jour ou la carte « ajoutez une adresse de secours » a ete
-- fermee. Une date en base et non sur l'appareil, pour la meme raison que
-- `relance_vue_le` : trois appareils par compte feraient trois rappels.
alter table profiles
  add column if not exists secours_vu_le date;

comment on column profiles.courriel_confirme_le is
  'Quand l''adresse de secours a ete prouvee par un code. Nul : `email` ne '
  'sert pas a recuperer le compte.';
comment on column profiles.secours_vu_le is
  'Le dernier jour ou la personne a remis l''adresse de secours a plus tard.';

create table if not exists courriels_a_confirmer (
  id          text primary key default gen_random_uuid()::text,
  user_id     uuid not null references profiles (id) on delete cascade,

  -- L'adresse DEMANDEE. Elle n'entre dans `profiles` qu'une fois prouvee.
  adresse     text not null check (length(adresse) between 6 and 160),

  -- HMAC du code, jamais le code : comme `reinitialisations` (0075), et pour
  -- la meme raison.
  code_hache  text not null,
  expire_le   timestamptz not null,
  essais      integer not null default 0,
  utilise_le  timestamptz,
  created_at  timestamptz not null default now()
);

create index if not exists courriels_a_confirmer_compte_idx
  on courriels_a_confirmer (user_id, created_at desc);

alter table courriels_a_confirmer enable row level security;

revoke all on courriels_a_confirmer from anon;
revoke all on courriels_a_confirmer from authenticated;

comment on table courriels_a_confirmer is
  'Une adresse de secours en attente de sa preuve. Fermee a tous les clients.';

-- --- La garde, reprise mot pour mot de 0078, plus l'adresse -----------------

create or replace function profiles_guard() returns trigger as $$
begin
  if tg_op = 'INSERT' then
    if new.role = 'ADMIN' then
      raise exception 'Le role ADMIN ne se pose pas depuis le client.';
    end if;
    if new.suspended or new.phone_verified then
      raise exception 'Suspension et verification relevent du back-office.';
    end if;
    -- Un compte nait gratuit : la formule vient d'un paiement constate.
    if (new.plan is not null and new.plan <> 'FREE')
       or new.plan_renews_at is not null then
      raise exception 'Une formule ne se pose pas a la creation du compte.';
    end if;
    -- Et il nait maintenant : une date choisie par le client deciderait de
    -- la duree de son propre essai.
    new.created_at := now();
    -- L'adresse de secours ouvre le compte : elle ne nait pas d'une saisie,
    -- elle nait d'un code recu et recopie (0081).
    new.email := null;
    new.courriel_confirme_le := null;
    return new;
  end if;

  if new.role is distinct from old.role then
    raise exception 'Le role d''un compte ne se change pas depuis le client.';
  end if;
  if new.suspended is distinct from old.suspended then
    raise exception 'La suspension d''un compte releve du back-office.';
  end if;
  if new.phone_verified is distinct from old.phone_verified then
    raise exception 'La verification d''un numero releve du back-office.';
  end if;
  if new.plan is distinct from old.plan
     or new.plan_renews_at is distinct from old.plan_renews_at then
    raise exception 'La formule d''un compte vient d''un paiement, pas du client.';
  end if;
  if new.created_at is distinct from old.created_at then
    raise exception 'La date de creation d''un compte ne se reecrit pas.';
  end if;
  -- Poser son adresse sans la prouver, puis « mot de passe oublie » : une
  -- minute sur un telephone prete suffirait a garder le compte (0081).
  if new.email is distinct from old.email
     or new.courriel_confirme_le is distinct from old.courriel_confirme_le then
    raise exception 'L''adresse de secours se confirme par un code.';
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke all on function profiles_guard() from public;
revoke all on function profiles_guard() from anon;
revoke all on function profiles_guard() from authenticated;


-- ---------------------------------------------------------------------
-- 0082_un_compte_peut_partir.sql
-- ---------------------------------------------------------------------

-- 0082 — Un compte peut partir, meme s'il a gagne des points.
--
-- --- Ce qui etait casse -----------------------------------------------------
--
-- `point_ledger` est en ajout seul, et c'est voulu : on corrige un solde par
-- une ecriture inverse, jamais en reecrivant l'histoire. Mais sa cle vers le
-- compte est en `on delete cascade`, et le declencheur refusait AUSSI cette
-- suppression-la. Un compte qui avait gagne un seul point ne pouvait donc
-- plus etre supprime — alors que nos mentions legales le promettent a qui le
-- demande. Trouve le 16/12, en repetant un menage de comptes d'essai.
--
-- --- L'exception, et rien de plus -------------------------------------------
--
-- Une ligne ne part que si son compte N'EXISTE PLUS : c'est le cas pendant la
-- cascade, et jamais autrement. Effacer des points a la main, ou en changer le
-- nombre, reste refuse comme avant, pour tout le monde.
--
-- `security definer` : la table des comptes n'est pas lisible par le role qui
-- declenche. `search_path` vide, donc chaque nom est ecrit en entier.

create or replace function public.point_ledger_append_only() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE'
     and not exists (select 1 from auth.users u where u.id = old.owner_id) then
    return old;
  end if;

  raise exception
    'point_ledger est en ajout seul : corriger par une ecriture inverse '
    '(delta negatif) au lieu de modifier ou supprimer la ligne %.',
    old.id;
end;
$$;

revoke all on function public.point_ledger_append_only() from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 0083_les_matieres_ont_leurs_accents.sql
-- ---------------------------------------------------------------------

-- 0083 — Six matieres s'affichaient sans accents, dans tout le produit.
--
-- « Mathematiques », « Francais », « Geographie » : ce sont les premiers mots
-- qu'un visiteur lit dans l'annuaire. Le nom vient du referentiel, ecrit a la
-- main sans accents en octobre, alors que les matieres ajoutees ensuite les
-- portaient. Les identifiants ne changent pas : rien ne compare un nom.
--
-- Les trois copies de `catalog.json` portent les memes noms.

update subjects set name = 'Mathématiques' where id = 'sub_math';
update subjects set name = 'Français'      where id = 'sub_fran';
update subjects set name = 'Économie'      where id = 'sub_econ';
update subjects set name = 'Comptabilité'  where id = 'sub_comp';
update subjects set name = 'Géographie'    where id = 'sub_geog';
update subjects set name = 'Géologie'      where id = 'sub_geol';

-- Les titres des douze professeurs d'exemple, avec leur seule matiere.
update teachers set headline = v.titre
from (values
  ('tch_mamadou',            'Enseignant en mathématiques'),
  ('tch_ibrahima',           'Enseignant en physique'),
  ('tch_fatoumata',          'Enseignante en chimie'),
  ('tch_aissatou',           'Formatrice en informatique'),
  ('tch_mariama',            'Professeure de français'),
  ('tch_kadiatou',           'Enseignante d’anglais'),
  ('tch_saran_soumah',       'Enseignante en biologie'),
  ('tch_facinet_sidibe',     'Enseignant en géographie'),
  ('tch_binta_doumbouya',    'Enseignante en histoire'),
  ('tch_fatoumata_bangoura', 'Enseignante en philosophie'),
  ('tch_mariama_traore',     'Enseignante en comptabilité'),
  ('tch_lansana_yansane',    'Enseignant en économie')
) as v(id, titre)
where teachers.id = v.id;


-- ---------------------------------------------------------------------
-- 0084_les_revenus_ne_comptent_que_le_paye.sql
-- ---------------------------------------------------------------------

-- Les revenus d'un professeur ne comptent que les achats payes (16/12).
--
-- La branche `videos` de `revenus_enseignant` additionnait toutes les lignes
-- de `course_purchases`, quel que soit leur statut. Or `/purchases` cree la
-- ligne en PENDING des que l'eleve lance le paiement : un achat abandonne
-- apparaissait comme « disponible », et `/teacher/payouts` acceptait un
-- retrait sur cette somme. Trouve par la relecture du parcours professeur.
--
-- Seul ce filtre change ; le reste de la fonction est celui de 0069.

create or replace function revenus_enseignant(prof text)
  returns table (
    direct_gnf     bigint,
    videos_gnf     bigint,
    contrats_gnf   bigint,
    retire_gnf     bigint,
    en_cours_gnf   bigint,
    places         bigint,
    achats         bigint
  )
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  with direct as (
    select
      -- 80 % : le prix moins la commission de 20 %. Entier, arrondi vers le
      -- bas comme partout ailleurs dans ce depot.
      coalesce(sum((lc.price * 80) / 100), 0)::bigint as montant,
      count(*)::bigint                                as places
    from session_enrolments se
    join live_sessions ls on ls.id = se.session_id
    join live_courses  lc on lc.id = ls.live_course_id
    where lc.teacher_id = prof
      and se.status = 'CONFIRMED'
  ),
  videos as (
    select
      coalesce(sum(cp.amount - cp.commission), 0)::bigint as montant,
      count(*)::bigint                                    as achats
    from course_purchases cp
    join video_courses vc on vc.id = cp.course_id
    where vc.teacher_id = prof
      -- Paye seulement. `/purchases` cree la ligne en PENDING avant que
      -- l'eleve valide sur son telephone : un achat abandonne comptait
      -- comme gagne, et un retrait pouvait etre demande dessus.
      and cp.status = 'PAID'
  ),
  contrats as (
    select coalesce(sum(pay.amount), 0)::bigint as montant
    from contract_payments pay
    join work_contracts wc on wc.id = pay.contract_id
    where wc.teacher_id = prof
      and pay.status = 'PAID'
  ),
  retraits as (
    select
      coalesce(sum(amount) filter (where status = 'PAID'), 0)::bigint
        as regle,
      coalesce(sum(amount) filter (where status in ('REQUESTED', 'APPROVED')),
               0)::bigint
        as en_cours
    from payout_requests
    where teacher_id = prof
  )
  select
    direct.montant,
    videos.montant,
    contrats.montant,
    retraits.regle,
    retraits.en_cours,
    direct.places,
    videos.achats
  from direct, videos, contrats, retraits;
$$;


-- ---------------------------------------------------------------------
-- 0085_une_ecole_ne_voit_que_les_siens.sql
-- ---------------------------------------------------------------------

-- Deux droits trop larges sur les classes d'une ecole (16/12).
--
-- Trouves par la relecture du parcours « Ecole ». Les deux ne servent qu'a qui
-- interroge la base directement avec son jeton : le Worker filtre de son cote.
-- C'est justement ce chemin-la que ces regles doivent fermer.
--
-- 1. `classes_matieres_gestion` verifiait que la classe est a l'ecole, pas que
--    le professeur y travaille. Une ecole pouvait mettre n'importe quel
--    professeur dans un groupe de matiere, sans son accord, et lui ouvrir le
--    groupe et ses eleves. Le Worker refuse deja (`/institution/classes`) :
--    la base refuse maintenant aussi.
--
-- 2. `teacher_students_lecture` laissait une ecole lire TOUS les eleves des
--    professeurs qu'elle emploie : ceux qu'une autre ecole leur avait confies,
--    et ceux qu'ils suivent en particulier, noms et numeros compris. Une
--    ecole ne lit plus que les lignes qu'elle a ajoutees (`added_by`).

drop policy if exists classes_matieres_gestion on institution_class_subjects;
create policy classes_matieres_gestion on institution_class_subjects
  for all
  using (
    class_id in (
      select id from institution_classes
       where institution_id = my_institution_id()
    )
  )
  with check (
    class_id in (
      select id from institution_classes
       where institution_id = my_institution_id()
    )
    and teacher_id in (
      select teacher_id from institution_teachers
       where institution_id = my_institution_id()
         and status = 'ACTIVE'
    )
  );

drop policy if exists teacher_students_lecture on teacher_students;
create policy teacher_students_lecture on teacher_students
  for select using (
    -- Le professeur voit sa classe.
    exists (
      select 1 from teachers t
       where t.id = teacher_students.teacher_id
         and t.user_id = auth.uid()
    )
    -- L'eleve voit la ligne qui le concerne, et elle seule.
    or teacher_students.student_user_id = auth.uid()
    -- L'ecole voit les eleves qu'ELLE a confies a un professeur qu'elle
    -- emploie, et pas ceux des autres.
    or (
      teacher_students.added_by = auth.uid()
      and exists (
        select 1
          from institution_teachers it
          join institutions i on i.id = it.institution_id
         where it.teacher_id = teacher_students.teacher_id
           and it.status = 'ACTIVE'
           and i.owner_id = auth.uid()
      )
    )
  );


-- ---------------------------------------------------------------------
-- 0086_le_direct_compte_ce_qui_est_encaisse.sql
-- ---------------------------------------------------------------------

-- La part du professeur sur un direct : ce qui a ete encaisse (16/12).
--
-- Decision prise pour le proprietaire (« carte blanche ») : la branche
-- `direct` de `revenus_enseignant` lit desormais `course_purchases` (les
-- places payees, `enrolment_id` renseigne), comme la branche `videos` depuis
-- 0084. Le montant et la commission sont ceux de l'achat : ni un changement de
-- prix, ni une place confirmee sans paiement ne modifient ce qui est du.
--
-- Le reste de la fonction est celui de 0084.

create or replace function revenus_enseignant(prof text)
  returns table (
    direct_gnf     bigint,
    videos_gnf     bigint,
    contrats_gnf   bigint,
    retire_gnf     bigint,
    en_cours_gnf   bigint,
    places         bigint,
    achats         bigint
  )
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  with direct as (
    -- Ce qui a ete ENCAISSE pour une place (16/12) : le montant paye moins
    -- la commission, tous deux figes a l'achat. On comptait le prix ACTUEL du
    -- cours pour toute place confirmee, payee ou non : changer le prix
    -- changeait le passe, et une place confirmee sans paiement comptait
    -- comme gagnee.
    select
      coalesce(sum(cp.amount - cp.commission), 0)::bigint as montant,
      count(*)::bigint                                    as places
    from course_purchases cp
    join session_enrolments se on se.id = cp.enrolment_id
    join live_sessions      ls on ls.id = se.session_id
    join live_courses       lc on lc.id = ls.live_course_id
    where lc.teacher_id = prof
      and cp.status = 'PAID'
  ),
  videos as (
    select
      coalesce(sum(cp.amount - cp.commission), 0)::bigint as montant,
      count(*)::bigint                                    as achats
    from course_purchases cp
    join video_courses vc on vc.id = cp.course_id
    where vc.teacher_id = prof
      -- Paye seulement. `/purchases` cree la ligne en PENDING avant que
      -- l'eleve valide sur son telephone : un achat abandonne comptait
      -- comme gagne, et un retrait pouvait etre demande dessus.
      and cp.status = 'PAID'
  ),
  contrats as (
    select coalesce(sum(pay.amount), 0)::bigint as montant
    from contract_payments pay
    join work_contracts wc on wc.id = pay.contract_id
    where wc.teacher_id = prof
      and pay.status = 'PAID'
  ),
  retraits as (
    select
      coalesce(sum(amount) filter (where status = 'PAID'), 0)::bigint
        as regle,
      coalesce(sum(amount) filter (where status in ('REQUESTED', 'APPROVED')),
               0)::bigint
        as en_cours
    from payout_requests
    where teacher_id = prof
  )
  select
    direct.montant,
    videos.montant,
    contrats.montant,
    retraits.regle,
    retraits.en_cours,
    direct.places,
    videos.achats
  from direct, videos, contrats, retraits;
$$;


-- ---------------------------------------------------------------------
-- 0087_abonnement_ecole_et_premiere_reponse.sql
-- ---------------------------------------------------------------------

-- Deux regles tranchees le 17/12 (le proprietaire a laisse « carte blanche »).
--
-- 1. L'abonnement d'une ecole : la facture porte le vrai nombre d'eleves, un
--    renouvellement part de la fin de la periode en cours, et l'ajustement ne
--    vise que la periode en cours.
-- 2. Les quiz : la premiere reponse a une etape est celle qui compte.
--
-- Chaque fonction est la derniere version (0060, 0066), avec ces seuls changements.

create or replace function souscrire_ecole(
  p_institution text,
  p_formule     text,
  p_prix        integer,
  p_jours_mois  integer default 30,
  p_jours_annee integer default 365,
  p_remise      numeric default 0.05
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_eleves  integer;
  v_jours   integer;
  v_remise  numeric;
  v_mois    numeric;
  v_montant integer;
  v_ligne   text;
  v_fin     timestamptz;
  v_debut   timestamptz;
begin
  if p_formule not in ('MOIS', 'ANNEE') then
    raise exception 'formule inconnue : %', p_formule using errcode = '22023';
  end if;

  select count(*) into v_eleves
    from institution_class_students s
    join institution_classes c on c.id = s.class_id
   where c.institution_id = p_institution
     and s.status <> 'ENDED';

  if p_formule = 'ANNEE' then
    v_jours  := p_jours_annee;
    v_remise := p_remise;
    v_mois   := 12;
  else
    v_jours  := p_jours_mois;
    v_remise := 0;
    v_mois   := 1;
  end if;

  -- 15 000 x 12 x 0,95 = 171 000 par eleve et par an.
  v_montant := ceil(v_eleves * p_prix * v_mois * (1 - v_remise));
  -- Un renouvellement part de la fin de la periode en cours, pas d'aujourd'hui :
  -- les jours qui restaient ne sont plus payes deux fois (17/12).
  select greatest(now(), coalesce(max(finit_le), now())) into v_debut
    from institution_subscriptions
   where institution_id = p_institution
     and finit_le > now();
  v_fin     := v_debut + make_interval(days => v_jours);

  insert into institution_subscriptions
    (institution_id, formule, commence_le, finit_le, eleves, prix_unitaire, remise, montant_gnf)
  values
    (p_institution, p_formule, v_debut, v_fin, v_eleves, p_prix, v_remise, v_montant)
  returning id into v_ligne;

  insert into institution_invoices
    (institution_id, subscription_id, eleves, prix_unitaire, montant_gnf,
     motif, jours_factures, jours_periode)
  values
    -- Le vrai nombre d'eleves (17/12). « Au moins un » faisait croire a
    -- `facturer_ecole` qu'un eleve etait deja facture : le premier ajoute ne
    -- l'etait jamais.
    (p_institution, v_ligne, v_eleves, p_prix, v_montant,
     'INITIAL', v_jours, v_jours);

  return jsonb_build_object(
    'abonnementId', v_ligne,
    'formule', p_formule,
    'finitLe', v_fin,
    'eleves', v_eleves,
    'montantGnf', v_montant
  );
end;
$$;

create or replace function facturer_ecole(
  p_institution text,
  p_periode     text default null,
  p_prix        integer default 15000
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_abo       institution_subscriptions%rowtype;
  v_actuels   integer;
  v_factures  integer;
  v_diff      integer;
  v_restants  integer;
  v_total     integer;
  v_montant   integer;
  v_ligne     text;
begin
  if p_institution is null then
    raise exception 'ecole requise' using errcode = '22023';
  end if;

  /*
   * La fenetre en cours. Sans abonnement actif, il n'y a rien a facturer :
   * l'ecole n'a pas acces au service, et les eleves qu'elle ajouterait
   * seront comptes a sa prochaine souscription.
   */
  select * into v_abo
    from institution_subscriptions
   where institution_id = p_institution
     and finit_le > now()
     -- La periode EN COURS (17/12) : un renouvellement anticipe cree une
     -- periode future, sur laquelle le prorata depasserait 1.
     and commence_le <= now()
   order by finit_le desc
   limit 1;

  if v_abo.id is null then
    return null;
  end if;

  select count(*) into v_actuels
    from institution_class_students s
    join institution_classes c on c.id = s.class_id
   where c.institution_id = p_institution
     and s.status <> 'ENDED';

  -- Ce qui a deja ete facture SUR CETTE FENETRE.
  select coalesce(sum(eleves), 0) into v_factures
    from institution_invoices
   where subscription_id = v_abo.id;

  v_diff := v_actuels - v_factures;
  if v_diff <= 0 then
    return null;
  end if;

  v_total    := greatest(ceil(extract(epoch from (v_abo.finit_le - v_abo.commence_le)) / 86400)::integer, 1);
  v_restants := greatest(ceil(extract(epoch from (v_abo.finit_le - now())) / 86400)::integer, 1);

  -- Le prix d'une periode entiere pour un eleve, remise comprise.
  v_montant := ceil(
    v_diff * v_abo.prix_unitaire
      * (case when v_abo.formule = 'ANNEE' then 12 else 1 end)
      * (1 - v_abo.remise)
      * (v_restants::numeric / v_total)
  );

  insert into institution_invoices
    (institution_id, subscription_id, eleves, prix_unitaire, montant_gnf,
     motif, jours_factures, jours_periode)
  values
    (p_institution, v_abo.id, v_diff, v_abo.prix_unitaire, v_montant,
     'AJUSTEMENT', v_restants, v_total)
  returning id into v_ligne;

  return jsonb_build_object(
    'ligneId', v_ligne,
    'eleves', v_diff,
    'montantGnf', v_montant,
    'joursFactures', v_restants,
    'joursPeriode', v_total,
    'motif', 'AJUSTEMENT',
    'totalEleves', v_actuels
  );
end;
$$;

create or replace function repondre_etape(
  p_etape   text,
  p_cochees text[],
  p_user    uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_verdict jsonb;
  v_quiz    text;
begin
  select quiz_id into v_quiz from quiz_steps where id = p_etape;
  if v_quiz is null then
    raise exception 'etape inconnue' using errcode = '42704';
  end if;

  v_verdict := corriger_etape(p_etape, p_cochees);

  insert into quiz_attempts (quiz_id, step_id, user_id, juste)
  values (v_quiz, p_etape, p_user, (v_verdict->>'juste')::boolean)
  -- La PREMIERE reponse compte (17/12) : la correction est rendue a chaque
  -- envoi, et garder la derniere laissait lire la bonne reponse puis la
  -- renvoyer.
  on conflict (user_id, step_id) do nothing;

  return v_verdict;
end;
$$;

-- L'auteur d'une etape, et lui seul (17/12). La route de correction en a
-- besoin pour reserver l'« essai » au professeur qui a ecrit le quiz ; lire
-- `quiz_steps` sous la cle de service depuis une route est interdit (les
-- bonnes reponses n'en sortent jamais), d'ou cette fonction qui ne rend
-- qu'un identifiant.
create or replace function auteur_de_l_etape(p_etape text)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select q.teacher_id
    from quiz_steps s
    join quizzes q on q.id = s.quiz_id
   where s.id = p_etape;
$$;

revoke all on function auteur_de_l_etape(text) from public;
revoke all on function auteur_de_l_etape(text) from anon;
revoke all on function auteur_de_l_etape(text) from authenticated;


-- ---------------------------------------------------------------------
-- 0088_une_offre_close_ne_recoit_plus.sql
-- ---------------------------------------------------------------------

-- Une offre cloturee ne recoit plus de candidature (17/12).
--
-- « Cloturer » passait l'offre a CLOSED, mais la base acceptait encore une
-- candidature : le site ecrivait directement, et la politique ne verifiait
-- que l'auteur. L'ecole recevait des candidatures pour un poste pourvu.

drop policy if exists "candidatures : depot par l'enseignant" on applications;
create policy "candidatures : depot par l'enseignant" on applications
  for insert with check (
    teacher_id = my_teacher_id()
    and exists (
      select 1 from jobs j
       where j.id = applications.job_id
         and j.status = 'PUBLISHED'
    )
  );


-- ---------------------------------------------------------------------
-- 0089_le_bareme_des_points.sql
-- ---------------------------------------------------------------------

-- Le barème des points, et le classement des élèves (19/12).
--
-- --- La décision ------------------------------------------------------------
--
-- Le propriétaire, le 19/12 : « 100 points à la création du compte, 80 pour
-- un quiz terminé, 100 pour la participation à un cours, 200 pour un cours
-- acheté ». Le classement montre les vrais comptes élèves.
--
--   * création du compte : 100, déjà accordés par `profiles_bienvenue` (0023) ;
--   * séance en direct suivie : 100, une fois par séance — elle rapportait un
--     point par tranche de cinq minutes ;
--   * quiz terminé : 80, une fois par quiz, quand chaque étape a sa réponse ;
--   * cours acheté : 200, au paiement, et seulement pour un cours payant.
--
-- --- Pourquoi des déclencheurs ------------------------------------------------
--
-- Comme les gains de 0023 : la ligne qui prouve le geste — la présence, la
-- réponse, le paiement — est aussi celle qui le récompense. Un gain écrit par
-- le Worker à côté pourrait manquer le jour où une autre route écrit la même
-- ligne. `crediter_points` refuse une référence déjà vue : un geste rejoué ne
-- paie pas deux fois.

begin;

-- --- 1. La séance suivie : 100 points, une fois ------------------------------
--
-- Le professeur de la séance a aussi sa ligne de présence, sans place payée
-- (`enrolment_id` nul) : il ne gagne rien à donner son propre cours.
create or replace function accorder_points_presence() returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
begin
  if new.enrolment_id is null or coalesce(new.minutes, 0) <= 0 then
    return new;
  end if;
  perform crediter_points(
    new.user_id,
    100,
    'Séance en direct suivie',
    'seance:' || new.session_id || ':' || new.user_id
  );
  return new;
end;
$$;

-- --- 2. Le quiz terminé : 80 points, une fois par quiz ----------------------
create or replace function accorder_points_quiz() returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  etapes integer;
  repondues integer;
begin
  select count(*) into etapes from quiz_steps where quiz_id = new.quiz_id;
  select count(*) into repondues
    from quiz_attempts
   where quiz_id = new.quiz_id and user_id = new.user_id;
  if etapes > 0 and repondues >= etapes then
    perform crediter_points(
      new.user_id,
      80,
      'Quiz terminé',
      'quiz:' || new.quiz_id || ':' || new.user_id
    );
  end if;
  return new;
end;
$$;

drop trigger if exists quiz_points on quiz_attempts;
create trigger quiz_points
  after insert on quiz_attempts
  for each row execute function accorder_points_quiz();

-- --- 3. Le cours acheté : 200 points, au paiement ---------------------------
--
-- Un cours offert (prix zéro) ne rapporte rien : sinon s'« acheter » tous les
-- cours gratuits vaudrait 200 points chacun.
create or replace function accorder_points_achat() returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  acheteur uuid;
begin
  select s.user_id into acheteur from students s where s.id = new.student_id;
  perform crediter_points(acheteur, 200, 'Cours acheté', 'achat:' || new.id);
  return new;
end;
$$;

drop trigger if exists achat_points on course_purchases;
create trigger achat_points
  after insert or update of status on course_purchases
  for each row
  when (new.status = 'PAID' and new.amount > 0)
  execute function accorder_points_achat();

-- --- 4. Le classement des élèves ----------------------------------------------
--
-- Les vrais comptes élèves, par points. Le prénom et l'initiale du nom
-- seulement : beaucoup sont mineurs, et le classement se lit par tous.
-- Ex aequo : même rang (`rank`), et le plus ancien compte passe devant.
create or replace function classement_eleves(limite integer default 20)
  returns table (
    rang integer,
    user_id uuid,
    prenom text,
    initiale text,
    points integer
  )
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select (rank() over (order by b.balance desc))::integer as rang,
         p.id as user_id,
         coalesce(nullif(btrim(p.first_name), ''), 'Élève') as prenom,
         left(coalesce(btrim(p.last_name), ''), 1) as initiale,
         b.balance as points
    from point_balances b
    join profiles p on p.id = b.owner_id
   where p.role = 'STUDENT'
     and b.balance > 0
   order by b.balance desc, p.created_at asc
   limit greatest(1, least(coalesce(limite, 20), 100));
$$;

-- Le rang d'un élève, même hors des vingt premiers.
create or replace function rang_de_l_eleve(qui uuid)
  returns table (rang integer, points integer)
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  with moi as (
    select coalesce((select balance from point_balances where owner_id = qui), 0) as points
  )
  select (
           select count(*)::integer + 1
             from point_balances b
             join profiles p on p.id = b.owner_id
            where p.role = 'STUDENT' and b.balance > moi.points
         ) as rang,
         moi.points
    from moi;
$$;

-- Le Worker les appelle avec la clé de service ; personne d'autre.
revoke all on function classement_eleves(integer) from public;
revoke all on function classement_eleves(integer) from anon;
revoke all on function classement_eleves(integer) from authenticated;
revoke all on function rang_de_l_eleve(uuid) from public;
revoke all on function rang_de_l_eleve(uuid) from anon;
revoke all on function rang_de_l_eleve(uuid) from authenticated;
revoke all on function accorder_points_quiz() from public;
revoke all on function accorder_points_quiz() from anon;
revoke all on function accorder_points_quiz() from authenticated;
revoke all on function accorder_points_achat() from public;
revoke all on function accorder_points_achat() from anon;
revoke all on function accorder_points_achat() from authenticated;

commit;


-- ---------------------------------------------------------------------
-- 0090_la_boutique_des_forfaits.sql
-- ---------------------------------------------------------------------

-- La boutique : des forfaits internet et des AirPods, plus de téléphone (19/12).
--
-- Demande du propriétaire : « change all the objects in the boutique for pass
-- internet with difference in GB — 600 Mo, 1 Go et 2 Go —, AirPods, no
-- phones ».
--
-- Les anciens lots sont désactivés, et non supprimés : des demandes d'échange
-- (`redemptions`) et des participations aux tirages s'y rattachent, et elles
-- sont la trace de points dépensés. Le semis (`shared/seed/catalog.json`) dit
-- la même chose pour une base neuve.
--
-- Les prix en points suivent l'échelle des forfaits d'avant, relevée avec le
-- barème du 19/12 (0089) : une séance suivie rapporte désormais 100 points.

begin;

update shop_items
   set active = false, updated_at = now()
 where id not in ('lot_forfait_600mo', 'lot_forfait_1go', 'lot_forfait_2go', 'lot_airpods');

insert into shop_items (id, name, summary, image, points_price, value_gnf, stock, position, kind, draws_at, active)
values
  ('lot_forfait_600mo', 'Forfait internet 600 Mo', 'De quoi suivre deux séances en direct.',
   '', 300, 9000, 100, 0, 'DIRECT', null, true),
  ('lot_forfait_1go', 'Forfait internet 1 Go',
   'De quoi suivre quatre séances en direct, ou télécharger une dizaine de cours vidéo.',
   '', 500, 15000, 50, 1, 'DIRECT', null, true),
  ('lot_forfait_2go', 'Forfait internet 2 Go', 'De quoi tenir deux semaines de séances en direct.',
   '', 900, 30000, 30, 2, 'DIRECT', null, true),
  ('lot_airpods', 'AirPods', 'Écouteurs sans fil. Mis au tirage : chaque entrée est une chance.',
   '', 300, 1500000, 1, 3, 'RAFFLE', now() + interval '30 days', true)
on conflict (id) do update set
  name = excluded.name,
  summary = excluded.summary,
  image = excluded.image,
  points_price = excluded.points_price,
  value_gnf = excluded.value_gnf,
  position = excluded.position,
  kind = excluded.kind,
  active = true,
  updated_at = now();

commit;


-- ---------------------------------------------------------------------
-- 0091_parrainage_et_provenance.sql
-- ---------------------------------------------------------------------

-- Le parrainage, la provenance des inscrits et les témoignages (19/12).
--
-- Tirés de la revue marketing du 19/12, transformés en fonctions du produit :
--
--   * chaque compte a un code de parrainage, et chaque école un code
--     d'inscription, à partager par WhatsApp, Facebook ou TikTok ;
--   * un compte neuf garde d'où il vient (`provenance`) et qui l'a invité ;
--     celui qui invite gagne des points quand l'ami s'inscrit ;
--   * une école reçoit des témoignages écrits par de vraies personnes, et
--     ne les publie qu'avec leur accord. Rien n'est jamais inventé.
--
-- Le lien se pose côté serveur, par `lier_parrainage`, et une seule fois :
-- un client qui écrirait lui-même son parrain choisirait qui gagne.

begin;

-- --- 1. Les codes -------------------------------------------------------------
alter table profiles add column if not exists code_parrainage text unique;
alter table profiles add column if not exists parraine_par uuid
  references profiles (id) on delete set null;
alter table profiles add column if not exists provenance text
  check (provenance is null or char_length(provenance) <= 40);
alter table profiles add column if not exists ecole_d_origine text
  references institutions (id) on delete set null;

-- Onze anciens numeros ne respectent pas « neuf chiffres » (voir 0064) : la
-- contrainte est `not valid`, mais toute ligne modifiee est reverifiee. On la
-- retire le temps de poser les codes, puis on la remet a l'identique.
alter table profiles drop constraint if exists profiles_phone_national;

update profiles
   set code_parrainage = upper(substr(replace(id::text, '-', ''), 1, 8))
 where code_parrainage is null;

alter table profiles
  add constraint profiles_phone_national
  check (phone ~ '^[0-9]{9}$')
  not valid;

comment on constraint profiles_phone_national on profiles is
  'Neuf chiffres, sans indicatif ni separateur. L''affichage ajoute « +224 » '
  'et les espaces ; la colonne ne porte que les chiffres.';

create or replace function poser_code_parrainage() returns trigger
  language plpgsql
  set search_path = public, pg_temp
as $$
begin
  if new.code_parrainage is null then
    new.code_parrainage := upper(substr(replace(new.id::text, '-', ''), 1, 8));
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_code_parrainage on profiles;
create trigger profiles_code_parrainage
  before insert on profiles
  for each row execute function poser_code_parrainage();

alter table institutions add column if not exists code_inscription text unique;

update institutions
   set code_inscription = upper(substr(md5(id), 1, 8))
 where code_inscription is null;

create or replace function poser_code_inscription() returns trigger
  language plpgsql
  set search_path = public, pg_temp
as $$
begin
  if new.code_inscription is null then
    new.code_inscription := upper(substr(md5(new.id), 1, 8));
  end if;
  return new;
end;
$$;

drop trigger if exists institutions_code_inscription on institutions;
create trigger institutions_code_inscription
  before insert on institutions
  for each row execute function poser_code_inscription();

-- --- 2. Lier un compte neuf, une fois ----------------------------------------
--
-- Rend ce qui s'est passé, pour que le Worker le dise : PARRAIN, ECOLE,
-- SANS_CODE, INCONNU, SOI_MEME, TROP_TARD. Le parrain gagne 100 points,
-- une fois par compte invité (`crediter_points` refuse une référence vue).
create or replace function lier_parrainage(
  p_compte uuid,
  p_code text,
  p_provenance text
) returns text
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  deja uuid;
  cree timestamptz;
  parrain uuid;
  ecole text;
  code text := upper(btrim(coalesce(p_code, '')));
begin
  select parraine_par, created_at into deja, cree from profiles where id = p_compte;
  -- Deux jours : le lien se pose à l'inscription, pas un mois plus tard.
  if cree is null or cree < now() - interval '2 days' then
    return 'TROP_TARD';
  end if;

  update profiles
     set provenance = coalesce(provenance, nullif(left(btrim(coalesce(p_provenance, '')), 40), ''))
   where id = p_compte;

  if code = '' or deja is not null then
    return 'SANS_CODE';
  end if;

  select id into parrain from profiles where code_parrainage = code;
  if parrain is null then
    select id into ecole from institutions where code_inscription = code;
    if ecole is not null then
      update profiles set ecole_d_origine = ecole
       where id = p_compte and ecole_d_origine is null;
      return 'ECOLE';
    end if;
    return 'INCONNU';
  end if;

  if parrain = p_compte then
    return 'SOI_MEME';
  end if;

  update profiles set parraine_par = parrain where id = p_compte;
  perform crediter_points(parrain, 100, 'Ami invité', 'parrainage:' || p_compte);
  return 'PARRAIN';
end;
$$;

revoke all on function lier_parrainage(uuid, text, text) from public;
revoke all on function lier_parrainage(uuid, text, text) from anon;
revoke all on function lier_parrainage(uuid, text, text) from authenticated;

-- --- 3. Les témoignages ----------------------------------------------------------
create table if not exists temoignages (
  id                 text primary key default gen_random_uuid()::text,
  auteur_id          uuid not null references profiles (id) on delete cascade,
  institution_id     text references institutions (id) on delete cascade,
  texte              text not null check (char_length(btrim(texte)) between 20 and 1200),
  nom_affiche        text check (nom_affiche is null or char_length(nom_affiche) <= 80),
  -- Sans accord, un témoignage reste dans la base : il ne paraît nulle part.
  accord_publication boolean not null default false,
  statut             text not null default 'RECU'
                       check (statut in ('RECU', 'PUBLIE', 'REFUSE')),
  cree_le            timestamptz not null default now()
);

alter table temoignages enable row level security;

drop policy if exists "temoignages : chacun lit les siens" on temoignages;
create policy "temoignages : chacun lit les siens" on temoignages
  for select using (auteur_id = auth.uid());

commit;


-- ---------------------------------------------------------------------
-- 0092_deux_failles_fermees.sql
-- ---------------------------------------------------------------------

-- Deux failles, fermées (19/12).
--
-- --- 1. N'importe quel compte pouvait créer un établissement -----------------
--
-- La politique de 0002 (« gestion par son responsable ») couvrait `for all` :
-- lecture, création, modification, suppression, dès que `owner_id` vaut le
-- compte appelant. Un élève connecté pouvait donc créer une école à son nom,
-- avec la seule clé publique, et passer pour un établissement.
--
-- Or aucun client ne crée d'établissement : l'inscription d'une école le fait
-- côté serveur, avec la clé de service (`/auth/register`). La création et la
-- suppression sont donc retirées aux comptes ; le responsable garde la
-- modification de sa fiche.
--
-- --- 2. Une classe pouvait rattacher un compte qui n'est pas élève ----------
--
-- `ajouter_eleves` (0058) cherchait le compte par numéro, quel que soit son
-- rôle : le numéro d'un professeur ou d'un directeur, collé dans une liste
-- d'élèves, faisait entrer ce compte dans les groupes de la classe. Seul un
-- compte élève est désormais rattaché ; les autres restent « invités ».

begin;

drop policy if exists "etablissement : gestion par son responsable" on institutions;

drop policy if exists "etablissement : son responsable la modifie" on institutions;
create policy "etablissement : son responsable la modifie" on institutions
  for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create or replace function ajouter_eleves(
  p_institution text,
  p_classe      text,
  p_eleves      jsonb,
  p_par         uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_eleve   jsonb;
  v_nom     text;
  v_numero  text;
  v_compte  uuid;
  v_ajoutes integer := 0;
  v_refuses jsonb := '[]'::jsonb;
begin
  if not exists (
    select 1 from institution_classes
     where id = p_classe and institution_id = p_institution
  ) then
    raise exception 'classe introuvable dans cette ecole' using errcode = '42501';
  end if;

  for v_eleve in select * from jsonb_array_elements(coalesce(p_eleves, '[]'::jsonb))
  loop
    v_nom := btrim(coalesce(v_eleve->>'nom', ''));
    v_numero := regexp_replace(coalesce(v_eleve->>'numero', ''), '\D', '', 'g');
    if length(v_numero) > 9 and left(v_numero, 3) = '224' then
      v_numero := right(v_numero, 9);
    end if;

    if v_nom = '' or v_numero !~ '^[0-9]{9}$' then
      v_refuses := v_refuses || jsonb_build_object(
        'nom', v_nom,
        'numero', coalesce(v_eleve->>'numero', ''),
        'motif', case when v_nom = '' then 'nom manquant'
                      else 'numero invalide' end
      );
      continue;
    end if;

    -- Un compte ÉLÈVE seulement (19/12) : le numéro d'un professeur ou d'un
    -- directeur ne fait plus entrer ce compte dans la classe.
    v_compte := null;
    select id into v_compte from profiles
     where phone = v_numero and role = 'STUDENT';

    insert into institution_class_students
      (class_id, student_name, student_phone, student_user_id, added_by, status)
    values (
      p_classe,
      v_nom,
      v_numero,
      v_compte,
      p_par,
      case when v_compte is null then 'INVITED' else 'ACTIVE' end
    )
    on conflict do nothing;

    v_ajoutes := v_ajoutes + 1;
  end loop;

  return jsonb_build_object(
    'ajoutes', v_ajoutes,
    'refuses', v_refuses
  );
end;
$$;

revoke all on function ajouter_eleves(text, text, jsonb, uuid) from public;
revoke all on function ajouter_eleves(text, text, jsonb, uuid) from anon;
revoke all on function ajouter_eleves(text, text, jsonb, uuid) from authenticated;

commit;


-- ---------------------------------------------------------------------
-- 0093_supprimer_son_compte.sql
-- ---------------------------------------------------------------------

-- =============================================================================
-- 0093 — Supprimer son compte depuis l'application (19/12)
-- =============================================================================
--
-- Un compte ne pouvait pas être supprimé par son titulaire : il fallait nous
-- écrire. Les magasins d'applications l'exigent, et c'est surtout un droit.
--
-- Ce que fait la demande :
--   1. le compte est suspendu tout de suite (`profiles.suspended`) : il
--      disparaît des listes publiques — `compte_actif` le lit déjà ;
--   2. une ligne est posée ici, et l'exploitation efface les données
--      personnelles dans les trente jours.
--
-- Pourquoi pas un effacement immédiat : un achat, un paiement à un
-- professeur, une écriture de points renvoient à ce compte. Les effacer
-- d'un geste ferait disparaître l'argent versé aux autres. On garde les
-- pièces comptables, on efface la personne.
--
-- Aucune politique : seul le serveur, sous la clé de service, lit et écrit.
-- =============================================================================

begin;

create table if not exists demandes_suppression (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null unique references profiles (id) on delete cascade,
  demandee_le  timestamptz not null default now(),
  traitee_le   timestamptz
);

alter table demandes_suppression enable row level security;

comment on table demandes_suppression is
  'Une demande de suppression de compte par son titulaire (19/12). Le compte '
  'est suspendu à la demande ; les données personnelles sont effacées dans les '
  'trente jours, les pièces comptables restent.';

commit;


-- ---------------------------------------------------------------------
-- 0094_prix_de_la_boutique.sql
-- ---------------------------------------------------------------------

-- =============================================================================
-- 0094 — Les prix de la boutique, fixés par le propriétaire (19/12)
-- =============================================================================
--
-- « 1000 pour les 600 Mo, etc. » Les prix de 0090 (300 / 500 / 900 / 300)
-- étaient une proposition. Le reste suit la même échelle :
--
--   600 Mo   1 000 points
--   1 Go     1 500 points
--   2 Go     3 000 points
--   AirPods  1 000 points la participation au tirage
--
-- Un échange déjà fait garde son prix : `redemptions.points_spent` garde les points
-- dépensés au moment de l'échange, rien ne le réécrit ici.
-- =============================================================================

begin;

update shop_items set points_price = 1000 where id = 'lot_forfait_600mo';
update shop_items set points_price = 1500 where id = 'lot_forfait_1go';
update shop_items set points_price = 3000 where id = 'lot_forfait_2go';
update shop_items set points_price = 1000 where id = 'lot_airpods';

commit;


-- ---------------------------------------------------------------------
-- 0095_demandes_et_quiz_de_bienvenue.sql
-- ---------------------------------------------------------------------

-- =============================================================================
-- 0095 — Demander à son professeur, et un quiz de bienvenue (20/12)
-- =============================================================================
--
-- Décision du propriétaire : « a screen should never appear empty ». Deux
-- pistes retenues demandent la base :
--
-- 1. **Demander à son professeur.** Un élève qui attend un quiz, un cours
--    vidéo ou une séance le dit d'un geste ; le professeur est prévenu, et son
--    tableau de bord compte les demandes. Une ligne par élève, par professeur
--    et par type : redemander rafraîchit la date, sans doublon.
--
-- 2. **Un quiz de bienvenue, publié par EduQuali.** Le catalogue des quiz
--    n'est jamais vide au premier jour, et le premier quiz terminé rapporte
--    ses 80 points. Un quiz sans professeur (`teacher_id` nul) est celui
--    d'EduQuali : aucun faux compte de professeur n'apparaît dans l'annuaire.
--    Les fonctions du côté professeur (saisie, publication, essai) joignent
--    `teachers` et ne le voient donc pas ; celles de l'élève (`quiz_a_passer`,
--    `repondre_etape`, le barème des points) n'en dépendent pas.
--
-- Chaque réponse du quiz repose sur une règle du produit : quinze places par
-- séance, le rattrapage par l'enregistrement, 80 points par quiz terminé
-- (0089), aucune carte bancaire à l'inscription, les points échangés contre
-- des forfaits internet (0090, 0094).
-- =============================================================================

begin;

-- --- 1. Les demandes ----------------------------------------------------------

create table if not exists demandes_aux_professeurs (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  text not null references teachers (id) on delete cascade,
  user_id     uuid not null references profiles (id) on delete cascade,
  quoi        text not null check (quoi in ('QUIZ', 'COURS_VIDEO', 'SEANCE')),
  cree_le     timestamptz not null default now(),
  unique (teacher_id, user_id, quoi)
);

create index if not exists demandes_aux_professeurs_prof_idx
  on demandes_aux_professeurs (teacher_id, cree_le desc);

-- Aucune politique : seul le serveur, sous la clé de service, lit et écrit.
alter table demandes_aux_professeurs enable row level security;

comment on table demandes_aux_professeurs is
  'Un élève attend un quiz, un cours vidéo ou une séance de ce professeur '
  '(20/12). Une ligne par élève, professeur et type ; redemander rafraîchit '
  'cree_le.';

-- --- 2. Le quiz de bienvenue ---------------------------------------------------

alter table quizzes alter column teacher_id drop not null;

comment on column quizzes.teacher_id is
  'Le professeur qui a écrit le quiz. Nul : un quiz publié par EduQuali '
  '(0095), que personne ne modifie depuis un client.';

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility)
values ('bienvenue-eduquali', null, 'Découvrir EduQuali en 5 questions', 'QA', null, '', 'PUBLISHED', 'PUBLIC')
on conflict (id) do nothing;

insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('bienvenue-1', 'bienvenue-eduquali', 1, 20, 'Combien d’élèves au plus suivent une séance en direct ?'),
  ('bienvenue-2', 'bienvenue-eduquali', 2, 25, 'La connexion coupe pendant la séance. Que se passe-t-il ?'),
  ('bienvenue-3', 'bienvenue-eduquali', 3, 20, 'Combien de points rapporte un quiz terminé ?'),
  ('bienvenue-4', 'bienvenue-eduquali', 4, 20, 'Faut-il une carte bancaire pour créer son compte ?'),
  ('bienvenue-5', 'bienvenue-eduquali', 5, 20, 'Contre quoi échangez-vous vos points dans la boutique ?')
on conflict (id) do nothing;

insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('bienvenue-1-a', 'bienvenue-1', 1, '15 élèves', true),
  ('bienvenue-1-b', 'bienvenue-1', 2, '30 élèves', false),
  ('bienvenue-1-c', 'bienvenue-1', 3, '100 élèves', false),
  ('bienvenue-2-a', 'bienvenue-2', 1, 'Je reviens dans la salle et je rattrape sur l’enregistrement', true),
  ('bienvenue-2-b', 'bienvenue-2', 2, 'La séance est perdue', false),
  ('bienvenue-2-c', 'bienvenue-2', 3, 'Je dois la payer une seconde fois', false),
  ('bienvenue-3-a', 'bienvenue-3', 1, '10 points', false),
  ('bienvenue-3-b', 'bienvenue-3', 2, '80 points', true),
  ('bienvenue-3-c', 'bienvenue-3', 3, '1 000 points', false),
  ('bienvenue-4-a', 'bienvenue-4', 1, 'Non', true),
  ('bienvenue-4-b', 'bienvenue-4', 2, 'Oui', false),
  ('bienvenue-5-a', 'bienvenue-5', 1, 'Des forfaits internet', true),
  ('bienvenue-5-b', 'bienvenue-5', 2, 'De l’argent liquide', false),
  ('bienvenue-5-c', 'bienvenue-5', 3, 'Des notes de classe', false)
on conflict (id) do nothing;

commit;


-- ---------------------------------------------------------------------
-- 0096_examens_blancs_rapport_et_olympiades.sql
-- ---------------------------------------------------------------------

-- =============================================================================
-- 0096 — Examens blancs, rapport aux parents, Olympiades EduQuali (20/12)
-- =============================================================================
--
-- Trois demandes du propriétaire, après l'étude des concurrents (uLesson,
-- Duolingo, Khan Academy) et des « JO éducatifs » de Conakry :
--
-- 1. **Les examens blancs du BEPC et du BAC.** Un examen blanc est un quiz qui
--    porte l'examen préparé et une durée totale. Il garde les étapes, la
--    correction côté serveur et les 80 points d'un quiz terminé. Le début est
--    noté par le serveur : le chronomètre ne se déclare pas.
--
-- 2. **Le rapport de la semaine aux parents.** Le parent n'a pas de compte
--    (décision du 30/10 : l'app est celle de l'élève). L'élève lui envoie un
--    lien privé ; le jeton se change d'un geste, ce qui coupe l'ancien lien.
--
-- 3. **Les Olympiades EduQuali.** Une saison, une épreuve par semaine et par
--    examen, les écoles inscrites. Les résultats ne sont pas stockés : ils se
--    déduisent des tentatives, et un résultat recopié finit par diverger.
--    Nom « Olympiades », jamais « JO » : voir `_lib/olympiades.ts`.
-- =============================================================================

begin;

-- --- 1. Les examens blancs --------------------------------------------------

alter table quizzes
  add column if not exists examen text check (examen in ('BEPC', 'BAC'));
alter table quizzes
  add column if not exists duree_minutes integer check (duree_minutes between 5 and 240);

alter table quizzes drop constraint if exists quizzes_examen_a_sa_duree;
alter table quizzes add constraint quizzes_examen_a_sa_duree
  check (examen is null or duree_minutes is not null);

comment on column quizzes.examen is
  'BEPC ou BAC : ce quiz est un examen blanc (0096). Nul : un quiz ordinaire.';
comment on column quizzes.duree_minutes is
  'La durée totale d''un examen blanc. Le temps de chaque étape est ignoré.';

create index if not exists quizzes_examens_idx
  on quizzes (examen, created_at desc)
  where examen is not null and status = 'PUBLISHED';

create table if not exists examens_commences (
  quiz_id  text not null references quizzes (id) on delete cascade,
  user_id  uuid not null references profiles (id) on delete cascade,
  debut    timestamptz not null default now(),
  primary key (quiz_id, user_id)
);

-- Aucune politique : seul le serveur écrit le début, sinon on le reculerait.
alter table examens_commences enable row level security;

comment on table examens_commences is
  'Le début d''un examen blanc, posé par le serveur au premier « Commencer » '
  '(0096). Une réponse arrivée après la durée et deux minutes de grâce est '
  'refusée.';

-- --- 2. Le lien des parents --------------------------------------------------

create table if not exists liens_parents (
  user_id  uuid primary key references profiles (id) on delete cascade,
  jeton    text not null unique check (length(jeton) >= 24),
  cree_le  timestamptz not null default now()
);

alter table liens_parents enable row level security;

comment on table liens_parents is
  'Le lien privé du rapport de la semaine, que l''élève envoie à ses parents '
  '(0096). Un jeton par élève ; en changer coupe l''ancien lien.';

-- --- 3. Les Olympiades EduQuali ---------------------------------------------

create table if not exists olympiades_saisons (
  id          text primary key,
  titre       text not null check (length(btrim(titre)) between 3 and 60),
  debut       date not null check (extract(isodow from debut) = 1),
  fin         date not null,
  created_at  timestamptz not null default now(),
  check (fin > debut)
);

create table if not exists olympiades_epreuves (
  id          text primary key default gen_random_uuid()::text,
  saison_id   text not null references olympiades_saisons (id) on delete cascade,
  -- Le lundi de la semaine de l'épreuve.
  semaine     date not null check (extract(isodow from semaine) = 1),
  examen      text not null check (examen in ('BEPC', 'BAC')),
  -- `restrict` : supprimer le quiz effacerait les résultats d'une semaine.
  quiz_id     text not null references quizzes (id) on delete restrict,
  created_at  timestamptz not null default now(),
  unique (saison_id, semaine, examen)
);

create table if not exists olympiades_inscriptions (
  saison_id       text not null references olympiades_saisons (id) on delete cascade,
  institution_id  text not null references institutions (id) on delete cascade,
  inscrite_le     timestamptz not null default now(),
  primary key (saison_id, institution_id)
);

alter table olympiades_saisons enable row level security;
alter table olympiades_epreuves enable row level security;
alter table olympiades_inscriptions enable row level security;

comment on table olympiades_saisons is
  'Une saison des Olympiades EduQuali (0096) : vingt semaines, le tour de '
  'Guinée de Conakry à Nzérékoré.';
comment on table olympiades_epreuves is
  'L''épreuve d''une semaine pour un examen : un quiz publié. Les résultats '
  'se déduisent des tentatives de la semaine.';
comment on table olympiades_inscriptions is
  'Les écoles inscrites à une saison. Leurs classes forment les équipes ; '
  'les autres élèves courent avec leur ville.';

insert into olympiades_saisons (id, titre, debut, fin)
values ('saison-1', 'Saison 1', '2027-01-11', '2027-05-30')
on conflict (id) do nothing;

-- --- 4. Les lectures, par fonctions ------------------------------------------
--
-- Aucune route ne lit `quiz_steps` en direct (règle de 0062, gardée par
-- `les-quiz.test.ts`). Compter les étapes d'un examen passe donc par ici.

-- Les examens blancs publiés, et où en est l'élève sur chacun.
create or replace function examens_publies(p_user uuid)
  returns table (
    id text,
    titre text,
    examen text,
    duree_minutes integer,
    subject_id text,
    level_ids text,
    etapes integer,
    repondues integer,
    justes integer,
    debut timestamptz,
    fini_le timestamptz,
    created_at timestamptz
  )
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select q.id,
         q.title,
         q.examen,
         q.duree_minutes,
         q.subject_id,
         q.level_ids,
         (select count(*)::integer from quiz_steps s where s.quiz_id = q.id),
         (select count(*)::integer from quiz_attempts a
           where a.quiz_id = q.id and a.user_id = p_user),
         (select count(*)::integer from quiz_attempts a
           where a.quiz_id = q.id and a.user_id = p_user and a.juste),
         (select e.debut from examens_commences e
           where e.quiz_id = q.id and e.user_id = p_user),
         (select max(a.answered_at) from quiz_attempts a
           where a.quiz_id = q.id and a.user_id = p_user),
         q.created_at
    from quizzes q
   where q.examen is not null
     and q.status = 'PUBLISHED'
     and q.visibility = 'PUBLIC'
   order by q.created_at desc
   limit 200;
$$;

-- L'examen auquel appartient une étape : le chronomètre se vérifie avant
-- d'inscrire la réponse.
create or replace function examen_de_l_etape(p_etape text)
  returns table (quiz_id text, examen text, duree_minutes integer)
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select q.id, q.examen, q.duree_minutes
    from quiz_steps s
    join quizzes q on q.id = s.quiz_id
   where s.id = p_etape;
$$;

-- Les tentatives d'un quiz dans une fenêtre : la semaine d'une épreuve.
create or replace function tentatives_du_quiz(
  p_quiz text,
  p_depuis timestamptz,
  p_jusqua timestamptz
)
  returns table (user_id uuid, repondues integer, justes integer, etapes integer)
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select a.user_id,
         count(*)::integer,
         (count(*) filter (where a.juste))::integer,
         (select count(*)::integer from quiz_steps s where s.quiz_id = p_quiz)
    from quiz_attempts a
   where a.quiz_id = p_quiz
     and a.answered_at >= p_depuis
     and a.answered_at < p_jusqua
   group by a.user_id;
$$;

-- Le nombre d'étapes d'un quiz, pour le studio des examens.
create or replace function etapes_du_quiz(p_quiz text)
  returns integer
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select count(*)::integer from quiz_steps where quiz_id = p_quiz;
$$;

-- Le Worker les appelle avec la clé de service ; personne d'autre.
revoke all on function examens_publies(uuid) from public;
revoke all on function examens_publies(uuid) from anon;
revoke all on function examens_publies(uuid) from authenticated;
revoke all on function examen_de_l_etape(text) from public;
revoke all on function examen_de_l_etape(text) from anon;
revoke all on function examen_de_l_etape(text) from authenticated;
revoke all on function tentatives_du_quiz(text, timestamptz, timestamptz) from public;
revoke all on function tentatives_du_quiz(text, timestamptz, timestamptz) from anon;
revoke all on function tentatives_du_quiz(text, timestamptz, timestamptz) from authenticated;
revoke all on function etapes_du_quiz(text) from public;
revoke all on function etapes_du_quiz(text) from anon;
revoke all on function etapes_du_quiz(text) from authenticated;

commit;


-- ---------------------------------------------------------------------
-- 0097_une_epreuve_se_passe_dans_sa_semaine.sql
-- ---------------------------------------------------------------------

-- =============================================================================
-- 0097 — Une épreuve se passe dans sa semaine ; un quiz non publié ne se passe
--        pas (20/12)
-- =============================================================================
--
-- Deux défauts trouvés en relisant les Olympiades :
--
-- 1. **Une épreuve pouvait être « grillée ».** C'était un quiz ordinaire,
--    visible au catalogue. Un élève qui le passait avant sa semaine voyait sa
--    réponse gardée (seule la première compte), datée hors de la semaine : il
--    ne comptait plus jamais dans le relais de sa classe. Désormais l'épreuve
--    est hors du catalogue, et le serveur refuse de la servir ou de la
--    corriger hors de sa semaine.
--
-- 2. **Un brouillon se passait par son adresse.** `quiz_a_passer` et
--    `repondre_etape` ne regardaient pas le statut. Le contenu « à relire »
--    d'EduQuali serait passé avant d'être validé par un professeur.
--
-- Les deux contrôles vivent dans le Worker ; cette migration lui donne de
-- quoi les faire sans lire `quiz_steps` en direct (règle de 0062).
-- =============================================================================

begin;

-- Un quiz, une épreuve : programmé deux fois, il ferait compter les réponses
-- d'une semaine dans l'autre.
create unique index if not exists olympiades_epreuves_quiz_idx
  on olympiades_epreuves (quiz_id);

-- Ce qu'il faut savoir d'une étape avant d'inscrire une réponse.
create or replace function controle_de_l_etape(p_etape text)
  returns table (
    quiz_id text,
    status text,
    examen text,
    duree_minutes integer,
    epreuve date
  )
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select q.id,
         q.status,
         q.examen,
         q.duree_minutes,
         (select e.semaine from olympiades_epreuves e where e.quiz_id = q.id limit 1)
    from quiz_steps s
    join quizzes q on q.id = s.quiz_id
   where s.id = p_etape;
$$;

-- Le contenu d'EduQuali, questions ET corrections, pour la relecture par un
-- professeur dans le back-office. La seule sortie de `correcte` hors d'une
-- correction : elle est réservée à l'équipe, et le Worker le vérifie.
create or replace function contenus_a_relire()
  returns table (
    id text,
    titre text,
    examen text,
    status text,
    visibility text,
    epreuve date,
    etapes jsonb
  )
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select q.id,
         q.title,
         q.examen,
         q.status,
         q.visibility,
         (select e.semaine from olympiades_epreuves e where e.quiz_id = q.id limit 1),
         coalesce(
           (select jsonb_agg(
                     jsonb_build_object(
                       'position', s.position,
                       'question', s.question,
                       'reponses', (
                         select coalesce(jsonb_agg(
                                  jsonb_build_object('libelle', a.libelle, 'correcte', a.correcte)
                                  order by a.position), '[]'::jsonb)
                           from quiz_answers a
                          where a.step_id = s.id
                       )
                     ) order by s.position)
              from quiz_steps s
             where s.quiz_id = q.id),
           '[]'::jsonb)
    from quizzes q
   where q.teacher_id is null
     and q.id <> 'bienvenue-eduquali'
   order by 6 nulls first, q.title;
$$;

revoke all on function controle_de_l_etape(text) from public;
revoke all on function controle_de_l_etape(text) from anon;
revoke all on function controle_de_l_etape(text) from authenticated;
revoke all on function contenus_a_relire() from public;
revoke all on function contenus_a_relire() from anon;
revoke all on function contenus_a_relire() from authenticated;

commit;


-- ---------------------------------------------------------------------
-- 0098_contenu_de_la_saison_1.sql
-- ---------------------------------------------------------------------

-- =============================================================================
-- 0098 — Le contenu de la saison 1 : examens blancs et épreuves (20/12)
-- =============================================================================
--
-- 8 examens blancs de 10 questions (BEPC et BAC) et 40 épreuves de 5 questions
-- (20 semaines des Olympiades, BEPC et BAC). Tiré de shared/contenus/saison-1.json.
--
-- **Rien n'est publié.** Tout arrive HIDDEN et PRIVATE : un professeur relit
-- dans le back-office (« Contenus à relire »), puis l'équipe publie. Ce ne
-- sont pas des sujets officiels, et aucun titre ne le prétend.
--
-- Les épreuves sont programmées dès maintenant ; une épreuve non publiée ne
-- s'affiche pas chez l'élève (0097 et la route /olympiades/moi).
-- =============================================================================

begin;

-- --- Les examens blancs ---------------------------------------------------

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('eduquali-examen-bepc-math', null, 'Mathématiques · examen blanc du BEPC', 'QA', 'sub_math', 'lvl_10', 'HIDDEN', 'PRIVATE', 'BEPC', 60) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('eduquali-examen-bepc-math-01', 'eduquali-examen-bepc-math', 1, 60, 'Développez (x + 3)².'),
  ('eduquali-examen-bepc-math-02', 'eduquali-examen-bepc-math', 2, 60, 'Résolvez 2x − 5 = 7.'),
  ('eduquali-examen-bepc-math-03', 'eduquali-examen-bepc-math', 3, 60, 'Factorisez x² − 16.'),
  ('eduquali-examen-bepc-math-04', 'eduquali-examen-bepc-math', 4, 60, 'Un triangle rectangle a des côtés de l’angle droit de 6 cm et 8 cm. Combien mesure l’hypoténuse ?'),
  ('eduquali-examen-bepc-math-05', 'eduquali-examen-bepc-math', 5, 60, 'Combien font 25 % de 840 ?'),
  ('eduquali-examen-bepc-math-06', 'eduquali-examen-bepc-math', 6, 60, 'Quel est le PGCD de 36 et 48 ?'),
  ('eduquali-examen-bepc-math-07', 'eduquali-examen-bepc-math', 7, 60, 'Quel est le coefficient directeur de la droite y = 3x − 2 ?'),
  ('eduquali-examen-bepc-math-08', 'eduquali-examen-bepc-math', 8, 60, 'Simplifiez √50.'),
  ('eduquali-examen-bepc-math-09', 'eduquali-examen-bepc-math', 9, 60, 'Quelle est l’aire d’un disque de rayon 3 cm (π ≈ 3,14) ?'),
  ('eduquali-examen-bepc-math-10', 'eduquali-examen-bepc-math', 10, 60, 'Résolvez le système x + y = 10 et x − y = 2.')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('eduquali-examen-bepc-math-01-1', 'eduquali-examen-bepc-math-01', 1, 'x² + 6x + 9', true),
  ('eduquali-examen-bepc-math-01-2', 'eduquali-examen-bepc-math-01', 2, 'x² + 3x + 9', false),
  ('eduquali-examen-bepc-math-01-3', 'eduquali-examen-bepc-math-01', 3, '2x + 6', false),
  ('eduquali-examen-bepc-math-01-4', 'eduquali-examen-bepc-math-01', 4, 'x² + 9', false),
  ('eduquali-examen-bepc-math-02-1', 'eduquali-examen-bepc-math-02', 1, 'x = 1', false),
  ('eduquali-examen-bepc-math-02-2', 'eduquali-examen-bepc-math-02', 2, 'x = 12', false),
  ('eduquali-examen-bepc-math-02-3', 'eduquali-examen-bepc-math-02', 3, 'x = 6', true),
  ('eduquali-examen-bepc-math-02-4', 'eduquali-examen-bepc-math-02', 4, 'x = −1', false),
  ('eduquali-examen-bepc-math-03-1', 'eduquali-examen-bepc-math-03', 1, '(x − 8)(x + 8)', false),
  ('eduquali-examen-bepc-math-03-2', 'eduquali-examen-bepc-math-03', 2, 'x(x − 16)', false),
  ('eduquali-examen-bepc-math-03-3', 'eduquali-examen-bepc-math-03', 3, '(x − 4)(x + 4)', true),
  ('eduquali-examen-bepc-math-03-4', 'eduquali-examen-bepc-math-03', 4, '(x − 4)²', false),
  ('eduquali-examen-bepc-math-04-1', 'eduquali-examen-bepc-math-04', 1, '12 cm', false),
  ('eduquali-examen-bepc-math-04-2', 'eduquali-examen-bepc-math-04', 2, '100 cm', false),
  ('eduquali-examen-bepc-math-04-3', 'eduquali-examen-bepc-math-04', 3, '14 cm', false),
  ('eduquali-examen-bepc-math-04-4', 'eduquali-examen-bepc-math-04', 4, '10 cm', true),
  ('eduquali-examen-bepc-math-05-1', 'eduquali-examen-bepc-math-05', 1, '210', true),
  ('eduquali-examen-bepc-math-05-2', 'eduquali-examen-bepc-math-05', 2, '200', false),
  ('eduquali-examen-bepc-math-05-3', 'eduquali-examen-bepc-math-05', 3, '84', false),
  ('eduquali-examen-bepc-math-05-4', 'eduquali-examen-bepc-math-05', 4, '336', false),
  ('eduquali-examen-bepc-math-06-1', 'eduquali-examen-bepc-math-06', 1, '12', true),
  ('eduquali-examen-bepc-math-06-2', 'eduquali-examen-bepc-math-06', 2, '4', false),
  ('eduquali-examen-bepc-math-06-3', 'eduquali-examen-bepc-math-06', 3, '6', false),
  ('eduquali-examen-bepc-math-06-4', 'eduquali-examen-bepc-math-06', 4, '24', false),
  ('eduquali-examen-bepc-math-07-1', 'eduquali-examen-bepc-math-07', 1, '−3', false),
  ('eduquali-examen-bepc-math-07-2', 'eduquali-examen-bepc-math-07', 2, '−2', false),
  ('eduquali-examen-bepc-math-07-3', 'eduquali-examen-bepc-math-07', 3, '2', false),
  ('eduquali-examen-bepc-math-07-4', 'eduquali-examen-bepc-math-07', 4, '3', true),
  ('eduquali-examen-bepc-math-08-1', 'eduquali-examen-bepc-math-08', 1, '10√5', false),
  ('eduquali-examen-bepc-math-08-2', 'eduquali-examen-bepc-math-08', 2, '25√2', false),
  ('eduquali-examen-bepc-math-08-3', 'eduquali-examen-bepc-math-08', 3, '5√2', true),
  ('eduquali-examen-bepc-math-08-4', 'eduquali-examen-bepc-math-08', 4, '2√5', false),
  ('eduquali-examen-bepc-math-09-1', 'eduquali-examen-bepc-math-09', 1, '113,04 cm²', false),
  ('eduquali-examen-bepc-math-09-2', 'eduquali-examen-bepc-math-09', 2, '18,84 cm²', false),
  ('eduquali-examen-bepc-math-09-3', 'eduquali-examen-bepc-math-09', 3, '9,42 cm²', false),
  ('eduquali-examen-bepc-math-09-4', 'eduquali-examen-bepc-math-09', 4, '28,26 cm²', true),
  ('eduquali-examen-bepc-math-10-1', 'eduquali-examen-bepc-math-10', 1, 'x = 5 et y = 5', false),
  ('eduquali-examen-bepc-math-10-2', 'eduquali-examen-bepc-math-10', 2, 'x = 8 et y = 2', false),
  ('eduquali-examen-bepc-math-10-3', 'eduquali-examen-bepc-math-10', 3, 'x = 6 et y = 4', true),
  ('eduquali-examen-bepc-math-10-4', 'eduquali-examen-bepc-math-10', 4, 'x = 4 et y = 6', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('eduquali-examen-bepc-fran', null, 'Français · examen blanc du BEPC', 'QA', 'sub_fran', 'lvl_10', 'HIDDEN', 'PRIVATE', 'BEPC', 45) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('eduquali-examen-bepc-fran-01', 'eduquali-examen-bepc-fran', 1, 60, 'Dans « Les élèves que j’ai vus », avec quoi s’accorde « vus » ?'),
  ('eduquali-examen-bepc-fran-02', 'eduquali-examen-bepc-fran', 2, 60, '« Finir » au passé simple, 3e personne du pluriel :'),
  ('eduquali-examen-bepc-fran-03', 'eduquali-examen-bepc-fran', 3, 60, '« Cet homme est un lion. » Quelle figure de style ?'),
  ('eduquali-examen-bepc-fran-04', 'eduquali-examen-bepc-fran', 4, 60, 'Quelle phrase est à la voix passive ?'),
  ('eduquali-examen-bepc-fran-05', 'eduquali-examen-bepc-fran', 5, 60, 'Le pluriel de « un travail » :'),
  ('eduquali-examen-bepc-fran-06', 'eduquali-examen-bepc-fran', 6, 60, '« Bien qu’il pleuve, nous sortirons. » La subordonnée exprime :'),
  ('eduquali-examen-bepc-fran-07', 'eduquali-examen-bepc-fran', 7, 60, 'Un synonyme de « rapide » :'),
  ('eduquali-examen-bepc-fran-08', 'eduquali-examen-bepc-fran', 8, 60, 'Dans « Il faut que tu viennes », « viennes » est au :'),
  ('eduquali-examen-bepc-fran-09', 'eduquali-examen-bepc-fran', 9, 60, 'Lequel de ces mots est un adverbe ?'),
  ('eduquali-examen-bepc-fran-10', 'eduquali-examen-bepc-fran', 10, 60, 'Qui a écrit « L’Enfant noir » ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('eduquali-examen-bepc-fran-01-1', 'eduquali-examen-bepc-fran-01', 1, 'Avec le verbe « ai »', false),
  ('eduquali-examen-bepc-fran-01-2', 'eduquali-examen-bepc-fran-01', 2, 'Avec « que », mis pour « les élèves »', true),
  ('eduquali-examen-bepc-fran-01-3', 'eduquali-examen-bepc-fran-01', 3, 'Avec le sujet « j’ »', false),
  ('eduquali-examen-bepc-fran-01-4', 'eduquali-examen-bepc-fran-01', 4, 'Il ne s’accorde pas', false),
  ('eduquali-examen-bepc-fran-02-1', 'eduquali-examen-bepc-fran-02', 1, 'ils finirent', true),
  ('eduquali-examen-bepc-fran-02-2', 'eduquali-examen-bepc-fran-02', 2, 'ils finissaient', false),
  ('eduquali-examen-bepc-fran-02-3', 'eduquali-examen-bepc-fran-02', 3, 'ils finiront', false),
  ('eduquali-examen-bepc-fran-02-4', 'eduquali-examen-bepc-fran-02', 4, 'ils finissèrent', false),
  ('eduquali-examen-bepc-fran-03-1', 'eduquali-examen-bepc-fran-03', 1, 'Une hyperbole', false),
  ('eduquali-examen-bepc-fran-03-2', 'eduquali-examen-bepc-fran-03', 2, 'Une personnification', false),
  ('eduquali-examen-bepc-fran-03-3', 'eduquali-examen-bepc-fran-03', 3, 'Une métaphore', true),
  ('eduquali-examen-bepc-fran-03-4', 'eduquali-examen-bepc-fran-03', 4, 'Une comparaison', false),
  ('eduquali-examen-bepc-fran-04-1', 'eduquali-examen-bepc-fran-04', 1, 'L’élève lira le livre.', false),
  ('eduquali-examen-bepc-fran-04-2', 'eduquali-examen-bepc-fran-04', 2, 'L’élève lit le livre.', false),
  ('eduquali-examen-bepc-fran-04-3', 'eduquali-examen-bepc-fran-04', 3, 'Le livre est lu par l’élève.', true),
  ('eduquali-examen-bepc-fran-04-4', 'eduquali-examen-bepc-fran-04', 4, 'L’élève a lu le livre.', false),
  ('eduquali-examen-bepc-fran-05-1', 'eduquali-examen-bepc-fran-05', 1, 'des travails', false),
  ('eduquali-examen-bepc-fran-05-2', 'eduquali-examen-bepc-fran-05', 2, 'des travaille', false),
  ('eduquali-examen-bepc-fran-05-3', 'eduquali-examen-bepc-fran-05', 3, 'des travailx', false),
  ('eduquali-examen-bepc-fran-05-4', 'eduquali-examen-bepc-fran-05', 4, 'des travaux', true),
  ('eduquali-examen-bepc-fran-06-1', 'eduquali-examen-bepc-fran-06', 1, 'la cause', false),
  ('eduquali-examen-bepc-fran-06-2', 'eduquali-examen-bepc-fran-06', 2, 'la conséquence', false),
  ('eduquali-examen-bepc-fran-06-3', 'eduquali-examen-bepc-fran-06', 3, 'la concession', true),
  ('eduquali-examen-bepc-fran-06-4', 'eduquali-examen-bepc-fran-06', 4, 'le but', false),
  ('eduquali-examen-bepc-fran-07-1', 'eduquali-examen-bepc-fran-07', 1, 'lourd', false),
  ('eduquali-examen-bepc-fran-07-2', 'eduquali-examen-bepc-fran-07', 2, 'calme', false),
  ('eduquali-examen-bepc-fran-07-3', 'eduquali-examen-bepc-fran-07', 3, 'lent', false),
  ('eduquali-examen-bepc-fran-07-4', 'eduquali-examen-bepc-fran-07', 4, 'véloce', true),
  ('eduquali-examen-bepc-fran-08-1', 'eduquali-examen-bepc-fran-08', 1, 'présent du subjonctif', true),
  ('eduquali-examen-bepc-fran-08-2', 'eduquali-examen-bepc-fran-08', 2, 'présent de l’impératif', false),
  ('eduquali-examen-bepc-fran-08-3', 'eduquali-examen-bepc-fran-08', 3, 'présent de l’indicatif', false),
  ('eduquali-examen-bepc-fran-08-4', 'eduquali-examen-bepc-fran-08', 4, 'présent du conditionnel', false),
  ('eduquali-examen-bepc-fran-09-1', 'eduquali-examen-bepc-fran-09', 1, 'rapidement', true),
  ('eduquali-examen-bepc-fran-09-2', 'eduquali-examen-bepc-fran-09', 2, 'rapide', false),
  ('eduquali-examen-bepc-fran-09-3', 'eduquali-examen-bepc-fran-09', 3, 'rapidité', false),
  ('eduquali-examen-bepc-fran-09-4', 'eduquali-examen-bepc-fran-09', 4, 'rapides', false),
  ('eduquali-examen-bepc-fran-10-1', 'eduquali-examen-bepc-fran-10', 1, 'Djibril Tamsir Niane', false),
  ('eduquali-examen-bepc-fran-10-2', 'eduquali-examen-bepc-fran-10', 2, 'Camara Laye', true),
  ('eduquali-examen-bepc-fran-10-3', 'eduquali-examen-bepc-fran-10', 3, 'Williams Sassine', false),
  ('eduquali-examen-bepc-fran-10-4', 'eduquali-examen-bepc-fran-10', 4, 'Tierno Monénembo', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('eduquali-examen-bepc-phys', null, 'Physique-Chimie · examen blanc du BEPC', 'QA', 'sub_phys', 'lvl_10', 'HIDDEN', 'PRIVATE', 'BEPC', 45) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('eduquali-examen-bepc-phys-01', 'eduquali-examen-bepc-phys', 1, 60, 'Quelle est l’unité de l’intensité du courant électrique ?'),
  ('eduquali-examen-bepc-phys-02', 'eduquali-examen-bepc-phys', 2, 60, 'Quelle est la loi d’Ohm ?'),
  ('eduquali-examen-bepc-phys-03', 'eduquali-examen-bepc-phys', 3, 60, 'Une résistance de 10 Ω est traversée par un courant de 2 A. Quelle est la tension à ses bornes ?'),
  ('eduquali-examen-bepc-phys-04', 'eduquali-examen-bepc-phys', 4, 60, 'Quelle est la formule chimique de l’eau ?'),
  ('eduquali-examen-bepc-phys-05', 'eduquali-examen-bepc-phys', 5, 60, 'Le passage de l’état solide à l’état liquide s’appelle :'),
  ('eduquali-examen-bepc-phys-06', 'eduquali-examen-bepc-phys', 6, 60, 'La masse volumique de l’eau vaut environ :'),
  ('eduquali-examen-bepc-phys-07', 'eduquali-examen-bepc-phys', 7, 60, 'Quel est le poids d’un objet de masse 2 kg (g = 10 N/kg) ?'),
  ('eduquali-examen-bepc-phys-08', 'eduquali-examen-bepc-phys', 8, 60, 'Une solution de pH 3 est :'),
  ('eduquali-examen-bepc-phys-09', 'eduquali-examen-bepc-phys', 9, 60, 'Une voiture parcourt 120 km en 2 h. Quelle est sa vitesse moyenne ?'),
  ('eduquali-examen-bepc-phys-10', 'eduquali-examen-bepc-phys', 10, 60, 'Dans un atome, les électrons portent une charge :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('eduquali-examen-bepc-phys-01-1', 'eduquali-examen-bepc-phys-01', 1, 'l’ohm', false),
  ('eduquali-examen-bepc-phys-01-2', 'eduquali-examen-bepc-phys-01', 2, 'le watt', false),
  ('eduquali-examen-bepc-phys-01-3', 'eduquali-examen-bepc-phys-01', 3, 'le volt', false),
  ('eduquali-examen-bepc-phys-01-4', 'eduquali-examen-bepc-phys-01', 4, 'l’ampère', true),
  ('eduquali-examen-bepc-phys-02-1', 'eduquali-examen-bepc-phys-02', 1, 'U = R / I', false),
  ('eduquali-examen-bepc-phys-02-2', 'eduquali-examen-bepc-phys-02', 2, 'U = I / R', false),
  ('eduquali-examen-bepc-phys-02-3', 'eduquali-examen-bepc-phys-02', 3, 'U = R + I', false),
  ('eduquali-examen-bepc-phys-02-4', 'eduquali-examen-bepc-phys-02', 4, 'U = R × I', true),
  ('eduquali-examen-bepc-phys-03-1', 'eduquali-examen-bepc-phys-03', 1, '20 V', true),
  ('eduquali-examen-bepc-phys-03-2', 'eduquali-examen-bepc-phys-03', 2, '0,2 V', false),
  ('eduquali-examen-bepc-phys-03-3', 'eduquali-examen-bepc-phys-03', 3, '5 V', false),
  ('eduquali-examen-bepc-phys-03-4', 'eduquali-examen-bepc-phys-03', 4, '12 V', false),
  ('eduquali-examen-bepc-phys-04-1', 'eduquali-examen-bepc-phys-04', 1, 'H₂O₂', false),
  ('eduquali-examen-bepc-phys-04-2', 'eduquali-examen-bepc-phys-04', 2, 'OH', false),
  ('eduquali-examen-bepc-phys-04-3', 'eduquali-examen-bepc-phys-04', 3, 'HO₂', false),
  ('eduquali-examen-bepc-phys-04-4', 'eduquali-examen-bepc-phys-04', 4, 'H₂O', true),
  ('eduquali-examen-bepc-phys-05-1', 'eduquali-examen-bepc-phys-05', 1, 'la fusion', true),
  ('eduquali-examen-bepc-phys-05-2', 'eduquali-examen-bepc-phys-05', 2, 'la solidification', false),
  ('eduquali-examen-bepc-phys-05-3', 'eduquali-examen-bepc-phys-05', 3, 'la vaporisation', false),
  ('eduquali-examen-bepc-phys-05-4', 'eduquali-examen-bepc-phys-05', 4, 'la condensation', false),
  ('eduquali-examen-bepc-phys-06-1', 'eduquali-examen-bepc-phys-06', 1, '10 g/cm³', false),
  ('eduquali-examen-bepc-phys-06-2', 'eduquali-examen-bepc-phys-06', 2, '0,1 g/cm³', false),
  ('eduquali-examen-bepc-phys-06-3', 'eduquali-examen-bepc-phys-06', 3, '100 g/cm³', false),
  ('eduquali-examen-bepc-phys-06-4', 'eduquali-examen-bepc-phys-06', 4, '1 g/cm³', true),
  ('eduquali-examen-bepc-phys-07-1', 'eduquali-examen-bepc-phys-07', 1, '20 N', true),
  ('eduquali-examen-bepc-phys-07-2', 'eduquali-examen-bepc-phys-07', 2, '200 N', false),
  ('eduquali-examen-bepc-phys-07-3', 'eduquali-examen-bepc-phys-07', 3, '2 N', false),
  ('eduquali-examen-bepc-phys-07-4', 'eduquali-examen-bepc-phys-07', 4, '0,2 N', false),
  ('eduquali-examen-bepc-phys-08-1', 'eduquali-examen-bepc-phys-08', 1, 'neutre', false),
  ('eduquali-examen-bepc-phys-08-2', 'eduquali-examen-bepc-phys-08', 2, 'acide', true),
  ('eduquali-examen-bepc-phys-08-3', 'eduquali-examen-bepc-phys-08', 3, 'basique', false),
  ('eduquali-examen-bepc-phys-08-4', 'eduquali-examen-bepc-phys-08', 4, 'salée', false),
  ('eduquali-examen-bepc-phys-09-1', 'eduquali-examen-bepc-phys-09', 1, '122 km/h', false),
  ('eduquali-examen-bepc-phys-09-2', 'eduquali-examen-bepc-phys-09', 2, '60 km/h', true),
  ('eduquali-examen-bepc-phys-09-3', 'eduquali-examen-bepc-phys-09', 3, '240 km/h', false),
  ('eduquali-examen-bepc-phys-09-4', 'eduquali-examen-bepc-phys-09', 4, '30 km/h', false),
  ('eduquali-examen-bepc-phys-10-1', 'eduquali-examen-bepc-phys-10', 1, 'positive', false),
  ('eduquali-examen-bepc-phys-10-2', 'eduquali-examen-bepc-phys-10', 2, 'nulle', false),
  ('eduquali-examen-bepc-phys-10-3', 'eduquali-examen-bepc-phys-10', 3, 'négative', true),
  ('eduquali-examen-bepc-phys-10-4', 'eduquali-examen-bepc-phys-10', 4, 'variable selon l’atome', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('eduquali-examen-bepc-biol', null, 'Biologie · examen blanc du BEPC', 'QA', 'sub_biol', 'lvl_10', 'HIDDEN', 'PRIVATE', 'BEPC', 45) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('eduquali-examen-bepc-biol-01', 'eduquali-examen-bepc-biol', 1, 60, 'Où se fait principalement la photosynthèse ?'),
  ('eduquali-examen-bepc-biol-02', 'eduquali-examen-bepc-biol', 2, 60, 'Quel gaz la plante rejette-t-elle pendant la photosynthèse ?'),
  ('eduquali-examen-bepc-biol-03', 'eduquali-examen-bepc-biol', 3, 60, 'Quelle est l’unité de base des êtres vivants ?'),
  ('eduquali-examen-bepc-biol-04', 'eduquali-examen-bepc-biol', 4, 60, 'Combien de cavités compte le cœur humain ?'),
  ('eduquali-examen-bepc-biol-05', 'eduquali-examen-bepc-biol', 5, 60, 'Le paludisme est transmis par :'),
  ('eduquali-examen-bepc-biol-06', 'eduquali-examen-bepc-biol', 6, 60, 'Quel organe filtre le sang et produit l’urine ?'),
  ('eduquali-examen-bepc-biol-07', 'eduquali-examen-bepc-biol', 7, 60, 'Où commence la digestion de l’amidon ?'),
  ('eduquali-examen-bepc-biol-08', 'eduquali-examen-bepc-biol', 8, 60, 'Les globules rouges transportent surtout :'),
  ('eduquali-examen-bepc-biol-09', 'eduquali-examen-bepc-biol', 9, 60, 'Combien de chromosomes compte une cellule humaine ordinaire ?'),
  ('eduquali-examen-bepc-biol-10', 'eduquali-examen-bepc-biol', 10, 60, 'Le VIH s’attaque principalement :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('eduquali-examen-bepc-biol-01-1', 'eduquali-examen-bepc-biol-01', 1, 'dans les fleurs', false),
  ('eduquali-examen-bepc-biol-01-2', 'eduquali-examen-bepc-biol-01', 2, 'dans les graines', false),
  ('eduquali-examen-bepc-biol-01-3', 'eduquali-examen-bepc-biol-01', 3, 'dans les racines', false),
  ('eduquali-examen-bepc-biol-01-4', 'eduquali-examen-bepc-biol-01', 4, 'dans les feuilles', true),
  ('eduquali-examen-bepc-biol-02-1', 'eduquali-examen-bepc-biol-02', 1, 'l’azote', false),
  ('eduquali-examen-bepc-biol-02-2', 'eduquali-examen-bepc-biol-02', 2, 'le dioxygène', true),
  ('eduquali-examen-bepc-biol-02-3', 'eduquali-examen-bepc-biol-02', 3, 'le méthane', false),
  ('eduquali-examen-bepc-biol-02-4', 'eduquali-examen-bepc-biol-02', 4, 'le dioxyde de carbone', false),
  ('eduquali-examen-bepc-biol-03-1', 'eduquali-examen-bepc-biol-03', 1, 'le tissu', false),
  ('eduquali-examen-bepc-biol-03-2', 'eduquali-examen-bepc-biol-03', 2, 'l’appareil', false),
  ('eduquali-examen-bepc-biol-03-3', 'eduquali-examen-bepc-biol-03', 3, 'la cellule', true),
  ('eduquali-examen-bepc-biol-03-4', 'eduquali-examen-bepc-biol-03', 4, 'l’organe', false),
  ('eduquali-examen-bepc-biol-04-1', 'eduquali-examen-bepc-biol-04', 1, '2', false),
  ('eduquali-examen-bepc-biol-04-2', 'eduquali-examen-bepc-biol-04', 2, '3', false),
  ('eduquali-examen-bepc-biol-04-3', 'eduquali-examen-bepc-biol-04', 3, '4', true),
  ('eduquali-examen-bepc-biol-04-4', 'eduquali-examen-bepc-biol-04', 4, '6', false),
  ('eduquali-examen-bepc-biol-05-1', 'eduquali-examen-bepc-biol-05', 1, 'la puce', false),
  ('eduquali-examen-bepc-biol-05-2', 'eduquali-examen-bepc-biol-05', 2, 'la mouche tsé-tsé', false),
  ('eduquali-examen-bepc-biol-05-3', 'eduquali-examen-bepc-biol-05', 3, 'l’anophèle femelle', true),
  ('eduquali-examen-bepc-biol-05-4', 'eduquali-examen-bepc-biol-05', 4, 'le cafard', false),
  ('eduquali-examen-bepc-biol-06-1', 'eduquali-examen-bepc-biol-06', 1, 'l’estomac', false),
  ('eduquali-examen-bepc-biol-06-2', 'eduquali-examen-bepc-biol-06', 2, 'le pancréas', false),
  ('eduquali-examen-bepc-biol-06-3', 'eduquali-examen-bepc-biol-06', 3, 'le rein', true),
  ('eduquali-examen-bepc-biol-06-4', 'eduquali-examen-bepc-biol-06', 4, 'le foie', false),
  ('eduquali-examen-bepc-biol-07-1', 'eduquali-examen-bepc-biol-07', 1, 'dans le gros intestin', false),
  ('eduquali-examen-bepc-biol-07-2', 'eduquali-examen-bepc-biol-07', 2, 'dans l’estomac', false),
  ('eduquali-examen-bepc-biol-07-3', 'eduquali-examen-bepc-biol-07', 3, 'dans la bouche', true),
  ('eduquali-examen-bepc-biol-07-4', 'eduquali-examen-bepc-biol-07', 4, 'dans l’intestin grêle', false),
  ('eduquali-examen-bepc-biol-08-1', 'eduquali-examen-bepc-biol-08', 1, 'les anticorps', false),
  ('eduquali-examen-bepc-biol-08-2', 'eduquali-examen-bepc-biol-08', 2, 'les hormones', false),
  ('eduquali-examen-bepc-biol-08-3', 'eduquali-examen-bepc-biol-08', 3, 'les vitamines', false),
  ('eduquali-examen-bepc-biol-08-4', 'eduquali-examen-bepc-biol-08', 4, 'le dioxygène', true),
  ('eduquali-examen-bepc-biol-09-1', 'eduquali-examen-bepc-biol-09', 1, '44', false),
  ('eduquali-examen-bepc-biol-09-2', 'eduquali-examen-bepc-biol-09', 2, '46', true),
  ('eduquali-examen-bepc-biol-09-3', 'eduquali-examen-bepc-biol-09', 3, '48', false),
  ('eduquali-examen-bepc-biol-09-4', 'eduquali-examen-bepc-biol-09', 4, '23', false),
  ('eduquali-examen-bepc-biol-10-1', 'eduquali-examen-bepc-biol-10', 1, 'aux os', false),
  ('eduquali-examen-bepc-biol-10-2', 'eduquali-examen-bepc-biol-10', 2, 'au système nerveux', false),
  ('eduquali-examen-bepc-biol-10-3', 'eduquali-examen-bepc-biol-10', 3, 'au système digestif', false),
  ('eduquali-examen-bepc-biol-10-4', 'eduquali-examen-bepc-biol-10', 4, 'au système immunitaire', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('eduquali-examen-bac-math', null, 'Mathématiques · examen blanc du BAC', 'QA', 'sub_math', 'lvl_terminale', 'HIDDEN', 'PRIVATE', 'BAC', 60) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('eduquali-examen-bac-math-01', 'eduquali-examen-bac-math', 1, 60, 'Quelle est la dérivée de f(x) = x³ − 2x ?'),
  ('eduquali-examen-bac-math-02', 'eduquali-examen-bac-math', 2, 60, 'Que vaut la limite de e⁻ˣ quand x tend vers +∞ ?'),
  ('eduquali-examen-bac-math-03', 'eduquali-examen-bac-math', 3, 60, 'Une primitive de f(x) = 2x + 1 :'),
  ('eduquali-examen-bac-math-04', 'eduquali-examen-bac-math', 4, 60, 'Que vaut ln(e²) ?'),
  ('eduquali-examen-bac-math-05', 'eduquali-examen-bac-math', 5, 60, 'Suite arithmétique de premier terme u₀ = 3 et de raison 4. Que vaut u₅ ?'),
  ('eduquali-examen-bac-math-06', 'eduquali-examen-bac-math', 6, 60, 'Suite géométrique de premier terme u₀ = 2 et de raison 3. Que vaut u₃ ?'),
  ('eduquali-examen-bac-math-07', 'eduquali-examen-bac-math', 7, 60, 'Quel est le module de z = 3 + 4i ?'),
  ('eduquali-examen-bac-math-08', 'eduquali-examen-bac-math', 8, 60, 'Probabilité d’obtenir un 6 en lançant un dé équilibré :'),
  ('eduquali-examen-bac-math-09', 'eduquali-examen-bac-math', 9, 60, 'Que vaut l’intégrale de 2x entre 0 et 1 ?'),
  ('eduquali-examen-bac-math-10', 'eduquali-examen-bac-math', 10, 60, 'Quelle est la solution de eˣ = 1 ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('eduquali-examen-bac-math-01-1', 'eduquali-examen-bac-math-01', 1, '3x² − 2x', false),
  ('eduquali-examen-bac-math-01-2', 'eduquali-examen-bac-math-01', 2, '3x − 2', false),
  ('eduquali-examen-bac-math-01-3', 'eduquali-examen-bac-math-01', 3, '3x² − 2', true),
  ('eduquali-examen-bac-math-01-4', 'eduquali-examen-bac-math-01', 4, 'x² − 2', false),
  ('eduquali-examen-bac-math-02-1', 'eduquali-examen-bac-math-02', 1, '−∞', false),
  ('eduquali-examen-bac-math-02-2', 'eduquali-examen-bac-math-02', 2, '+∞', false),
  ('eduquali-examen-bac-math-02-3', 'eduquali-examen-bac-math-02', 3, '1', false),
  ('eduquali-examen-bac-math-02-4', 'eduquali-examen-bac-math-02', 4, '0', true),
  ('eduquali-examen-bac-math-03-1', 'eduquali-examen-bac-math-03', 1, '2x', false),
  ('eduquali-examen-bac-math-03-2', 'eduquali-examen-bac-math-03', 2, '2x² + x', false),
  ('eduquali-examen-bac-math-03-3', 'eduquali-examen-bac-math-03', 3, 'x² + x', true),
  ('eduquali-examen-bac-math-03-4', 'eduquali-examen-bac-math-03', 4, 'x² + 1', false),
  ('eduquali-examen-bac-math-04-1', 'eduquali-examen-bac-math-04', 1, '2', true),
  ('eduquali-examen-bac-math-04-2', 'eduquali-examen-bac-math-04', 2, '1/2', false),
  ('eduquali-examen-bac-math-04-3', 'eduquali-examen-bac-math-04', 3, 'e²', false),
  ('eduquali-examen-bac-math-04-4', 'eduquali-examen-bac-math-04', 4, 'e', false),
  ('eduquali-examen-bac-math-05-1', 'eduquali-examen-bac-math-05', 1, '20', false),
  ('eduquali-examen-bac-math-05-2', 'eduquali-examen-bac-math-05', 2, '27', false),
  ('eduquali-examen-bac-math-05-3', 'eduquali-examen-bac-math-05', 3, '23', true),
  ('eduquali-examen-bac-math-05-4', 'eduquali-examen-bac-math-05', 4, '19', false),
  ('eduquali-examen-bac-math-06-1', 'eduquali-examen-bac-math-06', 1, '18', false),
  ('eduquali-examen-bac-math-06-2', 'eduquali-examen-bac-math-06', 2, '54', true),
  ('eduquali-examen-bac-math-06-3', 'eduquali-examen-bac-math-06', 3, '162', false),
  ('eduquali-examen-bac-math-06-4', 'eduquali-examen-bac-math-06', 4, '11', false),
  ('eduquali-examen-bac-math-07-1', 'eduquali-examen-bac-math-07', 1, '1', false),
  ('eduquali-examen-bac-math-07-2', 'eduquali-examen-bac-math-07', 2, '5', true),
  ('eduquali-examen-bac-math-07-3', 'eduquali-examen-bac-math-07', 3, '7', false),
  ('eduquali-examen-bac-math-07-4', 'eduquali-examen-bac-math-07', 4, '25', false),
  ('eduquali-examen-bac-math-08-1', 'eduquali-examen-bac-math-08', 1, '1/2', false),
  ('eduquali-examen-bac-math-08-2', 'eduquali-examen-bac-math-08', 2, '1/6', true),
  ('eduquali-examen-bac-math-08-3', 'eduquali-examen-bac-math-08', 3, '1/3', false),
  ('eduquali-examen-bac-math-08-4', 'eduquali-examen-bac-math-08', 4, '6', false),
  ('eduquali-examen-bac-math-09-1', 'eduquali-examen-bac-math-09', 1, '0', false),
  ('eduquali-examen-bac-math-09-2', 'eduquali-examen-bac-math-09', 2, '1', true),
  ('eduquali-examen-bac-math-09-3', 'eduquali-examen-bac-math-09', 3, '2', false),
  ('eduquali-examen-bac-math-09-4', 'eduquali-examen-bac-math-09', 4, '1/2', false),
  ('eduquali-examen-bac-math-10-1', 'eduquali-examen-bac-math-10', 1, 'il n’y en a pas', false),
  ('eduquali-examen-bac-math-10-2', 'eduquali-examen-bac-math-10', 2, 'x = 1', false),
  ('eduquali-examen-bac-math-10-3', 'eduquali-examen-bac-math-10', 3, 'x = e', false),
  ('eduquali-examen-bac-math-10-4', 'eduquali-examen-bac-math-10', 4, 'x = 0', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('eduquali-examen-bac-phys', null, 'Physique · examen blanc du BAC', 'QA', 'sub_phys', 'lvl_terminale', 'HIDDEN', 'PRIVATE', 'BAC', 60) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('eduquali-examen-bac-phys-01', 'eduquali-examen-bac-phys', 1, 60, 'Quelle est l’unité de la force ?'),
  ('eduquali-examen-bac-phys-02', 'eduquali-examen-bac-phys', 2, 60, 'Que dit la deuxième loi de Newton ?'),
  ('eduquali-examen-bac-phys-03', 'eduquali-examen-bac-phys', 3, 60, 'Énergie cinétique d’un objet de 2 kg qui se déplace à 3 m/s :'),
  ('eduquali-examen-bac-phys-04', 'eduquali-examen-bac-phys', 4, 60, 'Quelle est la période d’un signal de fréquence 50 Hz ?'),
  ('eduquali-examen-bac-phys-05', 'eduquali-examen-bac-phys', 5, 60, 'La vitesse de la lumière dans le vide vaut environ :'),
  ('eduquali-examen-bac-phys-06', 'eduquali-examen-bac-phys', 6, 60, 'Puissance d’un appareil sous 220 V traversé par 2 A :'),
  ('eduquali-examen-bac-phys-07', 'eduquali-examen-bac-phys', 7, 60, 'Charge d’un condensateur de capacité C sous une tension U :'),
  ('eduquali-examen-bac-phys-08', 'eduquali-examen-bac-phys', 8, 60, 'Un objet en chute libre, sans frottement, a une accélération :'),
  ('eduquali-examen-bac-phys-09', 'eduquali-examen-bac-phys', 9, 60, 'La période d’un pendule simple, aux petites oscillations, dépend :'),
  ('eduquali-examen-bac-phys-10', 'eduquali-examen-bac-phys', 10, 60, 'Que contient le noyau d’un atome ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('eduquali-examen-bac-phys-01-1', 'eduquali-examen-bac-phys-01', 1, 'le pascal', false),
  ('eduquali-examen-bac-phys-01-2', 'eduquali-examen-bac-phys-01', 2, 'le joule', false),
  ('eduquali-examen-bac-phys-01-3', 'eduquali-examen-bac-phys-01', 3, 'le newton', true),
  ('eduquali-examen-bac-phys-01-4', 'eduquali-examen-bac-phys-01', 4, 'le watt', false),
  ('eduquali-examen-bac-phys-02-1', 'eduquali-examen-bac-phys-02', 1, 'ΣF = m·a', true),
  ('eduquali-examen-bac-phys-02-2', 'eduquali-examen-bac-phys-02', 2, 'ΣF = m·v', false),
  ('eduquali-examen-bac-phys-02-3', 'eduquali-examen-bac-phys-02', 3, 'ΣF = m / a', false),
  ('eduquali-examen-bac-phys-02-4', 'eduquali-examen-bac-phys-02', 4, 'ΣF = m·g·h', false),
  ('eduquali-examen-bac-phys-03-1', 'eduquali-examen-bac-phys-03', 1, '18 J', false),
  ('eduquali-examen-bac-phys-03-2', 'eduquali-examen-bac-phys-03', 2, '3 J', false),
  ('eduquali-examen-bac-phys-03-3', 'eduquali-examen-bac-phys-03', 3, '6 J', false),
  ('eduquali-examen-bac-phys-03-4', 'eduquali-examen-bac-phys-03', 4, '9 J', true),
  ('eduquali-examen-bac-phys-04-1', 'eduquali-examen-bac-phys-04', 1, '0,02 s', true),
  ('eduquali-examen-bac-phys-04-2', 'eduquali-examen-bac-phys-04', 2, '2 s', false),
  ('eduquali-examen-bac-phys-04-3', 'eduquali-examen-bac-phys-04', 3, '50 s', false),
  ('eduquali-examen-bac-phys-04-4', 'eduquali-examen-bac-phys-04', 4, '0,5 s', false),
  ('eduquali-examen-bac-phys-05-1', 'eduquali-examen-bac-phys-05', 1, '3 × 10⁵ m/s', false),
  ('eduquali-examen-bac-phys-05-2', 'eduquali-examen-bac-phys-05', 2, '9,8 m/s', false),
  ('eduquali-examen-bac-phys-05-3', 'eduquali-examen-bac-phys-05', 3, '340 m/s', false),
  ('eduquali-examen-bac-phys-05-4', 'eduquali-examen-bac-phys-05', 4, '3 × 10⁸ m/s', true),
  ('eduquali-examen-bac-phys-06-1', 'eduquali-examen-bac-phys-06', 1, '222 W', false),
  ('eduquali-examen-bac-phys-06-2', 'eduquali-examen-bac-phys-06', 2, '440 W', true),
  ('eduquali-examen-bac-phys-06-3', 'eduquali-examen-bac-phys-06', 3, '0,01 W', false),
  ('eduquali-examen-bac-phys-06-4', 'eduquali-examen-bac-phys-06', 4, '110 W', false),
  ('eduquali-examen-bac-phys-07-1', 'eduquali-examen-bac-phys-07', 1, 'Q = U / C', false),
  ('eduquali-examen-bac-phys-07-2', 'eduquali-examen-bac-phys-07', 2, 'Q = C + U', false),
  ('eduquali-examen-bac-phys-07-3', 'eduquali-examen-bac-phys-07', 3, 'Q = C × U', true),
  ('eduquali-examen-bac-phys-07-4', 'eduquali-examen-bac-phys-07', 4, 'Q = C / U', false),
  ('eduquali-examen-bac-phys-08-1', 'eduquali-examen-bac-phys-08', 1, 'nulle', false),
  ('eduquali-examen-bac-phys-08-2', 'eduquali-examen-bac-phys-08', 2, 'égale à g', true),
  ('eduquali-examen-bac-phys-08-3', 'eduquali-examen-bac-phys-08', 3, 'qui augmente avec sa masse', false),
  ('eduquali-examen-bac-phys-08-4', 'eduquali-examen-bac-phys-08', 4, 'qui diminue avec le temps', false),
  ('eduquali-examen-bac-phys-09-1', 'eduquali-examen-bac-phys-09', 1, 'de sa masse', false),
  ('eduquali-examen-bac-phys-09-2', 'eduquali-examen-bac-phys-09', 2, 'de sa longueur', true),
  ('eduquali-examen-bac-phys-09-3', 'eduquali-examen-bac-phys-09', 3, 'de la matière du fil', false),
  ('eduquali-examen-bac-phys-09-4', 'eduquali-examen-bac-phys-09', 4, 'de la forme de la masse', false),
  ('eduquali-examen-bac-phys-10-1', 'eduquali-examen-bac-phys-10', 1, 'des protons et des électrons', false),
  ('eduquali-examen-bac-phys-10-2', 'eduquali-examen-bac-phys-10', 2, 'des protons et des neutrons', true),
  ('eduquali-examen-bac-phys-10-3', 'eduquali-examen-bac-phys-10', 3, 'des neutrons seulement', false),
  ('eduquali-examen-bac-phys-10-4', 'eduquali-examen-bac-phys-10', 4, 'des électrons seulement', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('eduquali-examen-bac-philo', null, 'Philosophie · examen blanc du BAC', 'QA', 'sub_philo', 'lvl_terminale', 'HIDDEN', 'PRIVATE', 'BAC', 45) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('eduquali-examen-bac-philo-01', 'eduquali-examen-bac-philo', 1, 60, '« Je pense, donc je suis » est une phrase de :'),
  ('eduquali-examen-bac-philo-02', 'eduquali-examen-bac-philo', 2, 60, '« Connais-toi toi-même » est associé à :'),
  ('eduquali-examen-bac-philo-03', 'eduquali-examen-bac-philo', 3, 60, 'Qui est l’auteur de « Du contrat social » ?'),
  ('eduquali-examen-bac-philo-04', 'eduquali-examen-bac-philo', 4, 60, 'Pour Sartre, l’existence précède :'),
  ('eduquali-examen-bac-philo-05', 'eduquali-examen-bac-philo', 5, 60, 'L’allégorie de la caverne est de :'),
  ('eduquali-examen-bac-philo-06', 'eduquali-examen-bac-philo', 6, 60, 'La discipline qui étudie la connaissance scientifique :'),
  ('eduquali-examen-bac-philo-07', 'eduquali-examen-bac-philo', 7, 60, '« L’homme est un animal politique » est une idée de :'),
  ('eduquali-examen-bac-philo-08', 'eduquali-examen-bac-philo', 8, 60, 'Pour Kant, agir moralement, c’est agir par :'),
  ('eduquali-examen-bac-philo-09', 'eduquali-examen-bac-philo', 9, 60, 'Qui a écrit le « Discours de la méthode » ?'),
  ('eduquali-examen-bac-philo-10', 'eduquali-examen-bac-philo', 10, 60, 'Une connaissance a priori est une connaissance :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('eduquali-examen-bac-philo-01-1', 'eduquali-examen-bac-philo-01', 1, 'Kant', false),
  ('eduquali-examen-bac-philo-01-2', 'eduquali-examen-bac-philo-01', 2, 'Sartre', false),
  ('eduquali-examen-bac-philo-01-3', 'eduquali-examen-bac-philo-01', 3, 'Platon', false),
  ('eduquali-examen-bac-philo-01-4', 'eduquali-examen-bac-philo-01', 4, 'Descartes', true),
  ('eduquali-examen-bac-philo-02-1', 'eduquali-examen-bac-philo-02', 1, 'Nietzsche', false),
  ('eduquali-examen-bac-philo-02-2', 'eduquali-examen-bac-philo-02', 2, 'Hegel', false),
  ('eduquali-examen-bac-philo-02-3', 'eduquali-examen-bac-philo-02', 3, 'Rousseau', false),
  ('eduquali-examen-bac-philo-02-4', 'eduquali-examen-bac-philo-02', 4, 'Socrate', true),
  ('eduquali-examen-bac-philo-03-1', 'eduquali-examen-bac-philo-03', 1, 'Montesquieu', false),
  ('eduquali-examen-bac-philo-03-2', 'eduquali-examen-bac-philo-03', 2, 'Voltaire', false),
  ('eduquali-examen-bac-philo-03-3', 'eduquali-examen-bac-philo-03', 3, 'Rousseau', true),
  ('eduquali-examen-bac-philo-03-4', 'eduquali-examen-bac-philo-03', 4, 'Hobbes', false),
  ('eduquali-examen-bac-philo-04-1', 'eduquali-examen-bac-philo-04', 1, 'la morale', false),
  ('eduquali-examen-bac-philo-04-2', 'eduquali-examen-bac-philo-04', 2, 'la liberté', false),
  ('eduquali-examen-bac-philo-04-3', 'eduquali-examen-bac-philo-04', 3, 'l’essence', true),
  ('eduquali-examen-bac-philo-04-4', 'eduquali-examen-bac-philo-04', 4, 'la conscience', false),
  ('eduquali-examen-bac-philo-05-1', 'eduquali-examen-bac-philo-05', 1, 'Platon', true),
  ('eduquali-examen-bac-philo-05-2', 'eduquali-examen-bac-philo-05', 2, 'Épicure', false),
  ('eduquali-examen-bac-philo-05-3', 'eduquali-examen-bac-philo-05', 3, 'Descartes', false),
  ('eduquali-examen-bac-philo-05-4', 'eduquali-examen-bac-philo-05', 4, 'Aristote', false),
  ('eduquali-examen-bac-philo-06-1', 'eduquali-examen-bac-philo-06', 1, 'l’éthique', false),
  ('eduquali-examen-bac-philo-06-2', 'eduquali-examen-bac-philo-06', 2, 'la politique', false),
  ('eduquali-examen-bac-philo-06-3', 'eduquali-examen-bac-philo-06', 3, 'l’épistémologie', true),
  ('eduquali-examen-bac-philo-06-4', 'eduquali-examen-bac-philo-06', 4, 'l’esthétique', false),
  ('eduquali-examen-bac-philo-07-1', 'eduquali-examen-bac-philo-07', 1, 'Aristote', true),
  ('eduquali-examen-bac-philo-07-2', 'eduquali-examen-bac-philo-07', 2, 'Machiavel', false),
  ('eduquali-examen-bac-philo-07-3', 'eduquali-examen-bac-philo-07', 3, 'Marx', false),
  ('eduquali-examen-bac-philo-07-4', 'eduquali-examen-bac-philo-07', 4, 'Platon', false),
  ('eduquali-examen-bac-philo-08-1', 'eduquali-examen-bac-philo-08', 1, 'intérêt', false),
  ('eduquali-examen-bac-philo-08-2', 'eduquali-examen-bac-philo-08', 2, 'plaisir', false),
  ('eduquali-examen-bac-philo-08-3', 'eduquali-examen-bac-philo-08', 3, 'devoir', true),
  ('eduquali-examen-bac-philo-08-4', 'eduquali-examen-bac-philo-08', 4, 'habitude', false),
  ('eduquali-examen-bac-philo-09-1', 'eduquali-examen-bac-philo-09', 1, 'Spinoza', false),
  ('eduquali-examen-bac-philo-09-2', 'eduquali-examen-bac-philo-09', 2, 'Descartes', true),
  ('eduquali-examen-bac-philo-09-3', 'eduquali-examen-bac-philo-09', 3, 'Pascal', false),
  ('eduquali-examen-bac-philo-09-4', 'eduquali-examen-bac-philo-09', 4, 'Bacon', false),
  ('eduquali-examen-bac-philo-10-1', 'eduquali-examen-bac-philo-10', 1, 'toujours fausse', false),
  ('eduquali-examen-bac-philo-10-2', 'eduquali-examen-bac-philo-10', 2, 'transmise par la tradition', false),
  ('eduquali-examen-bac-philo-10-3', 'eduquali-examen-bac-philo-10', 3, 'tirée de l’expérience', false),
  ('eduquali-examen-bac-philo-10-4', 'eduquali-examen-bac-philo-10', 4, 'indépendante de l’expérience', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('eduquali-examen-bac-hist', null, 'Histoire-Géographie · examen blanc du BAC', 'QA', 'sub_hist', 'lvl_terminale', 'HIDDEN', 'PRIVATE', 'BAC', 45) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('eduquali-examen-bac-hist-01', 'eduquali-examen-bac-hist', 1, 60, 'À quelle date la Guinée accède-t-elle à l’indépendance ?'),
  ('eduquali-examen-bac-hist-02', 'eduquali-examen-bac-hist', 2, 60, 'Qui fut le premier président de la Guinée ?'),
  ('eduquali-examen-bac-hist-03', 'eduquali-examen-bac-hist', 3, 60, 'Au référendum du 28 septembre 1958, la Guinée a voté :'),
  ('eduquali-examen-bac-hist-04', 'eduquali-examen-bac-hist', 4, 60, 'Le Fouta-Djalon est surnommé :'),
  ('eduquali-examen-bac-hist-05', 'eduquali-examen-bac-hist', 5, 60, 'Quel est le point culminant de la Guinée ?'),
  ('eduquali-examen-bac-hist-06', 'eduquali-examen-bac-hist', 6, 60, 'Quel est le principal minerai exporté par la Guinée ?'),
  ('eduquali-examen-bac-hist-07', 'eduquali-examen-bac-hist', 7, 60, 'En quelle année l’Organisation de l’unité africaine (OUA) est-elle créée ?'),
  ('eduquali-examen-bac-hist-08', 'eduquali-examen-bac-hist', 8, 60, 'Samory Touré a résisté à la conquête :'),
  ('eduquali-examen-bac-hist-09', 'eduquali-examen-bac-hist', 9, 60, 'Où le fleuve Niger prend-il sa source ?'),
  ('eduquali-examen-bac-hist-10', 'eduquali-examen-bac-hist', 10, 60, 'En quelle année la Seconde Guerre mondiale se termine-t-elle en Europe ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('eduquali-examen-bac-hist-01-1', 'eduquali-examen-bac-hist-01', 1, 'le 28 septembre 1958', false),
  ('eduquali-examen-bac-hist-01-2', 'eduquali-examen-bac-hist-01', 2, 'le 2 octobre 1958', true),
  ('eduquali-examen-bac-hist-01-3', 'eduquali-examen-bac-hist-01', 3, 'le 1er janvier 1960', false),
  ('eduquali-examen-bac-hist-01-4', 'eduquali-examen-bac-hist-01', 4, 'le 3 avril 1984', false),
  ('eduquali-examen-bac-hist-02-1', 'eduquali-examen-bac-hist-02', 1, 'Diallo Telli', false),
  ('eduquali-examen-bac-hist-02-2', 'eduquali-examen-bac-hist-02', 2, 'Ahmed Sékou Touré', true),
  ('eduquali-examen-bac-hist-02-3', 'eduquali-examen-bac-hist-02', 3, 'Lansana Conté', false),
  ('eduquali-examen-bac-hist-02-4', 'eduquali-examen-bac-hist-02', 4, 'Alpha Condé', false),
  ('eduquali-examen-bac-hist-03-1', 'eduquali-examen-bac-hist-03', 1, 'non', true),
  ('eduquali-examen-bac-hist-03-2', 'eduquali-examen-bac-hist-03', 2, 'blanc en majorité', false),
  ('eduquali-examen-bac-hist-03-3', 'eduquali-examen-bac-hist-03', 3, 'il n’a pas eu lieu en Guinée', false),
  ('eduquali-examen-bac-hist-03-4', 'eduquali-examen-bac-hist-03', 4, 'oui', false),
  ('eduquali-examen-bac-hist-04-1', 'eduquali-examen-bac-hist-04', 1, 'le château d’eau de l’Afrique de l’Ouest', true),
  ('eduquali-examen-bac-hist-04-2', 'eduquali-examen-bac-hist-04', 2, 'la Côte des Graines', false),
  ('eduquali-examen-bac-hist-04-3', 'eduquali-examen-bac-hist-04', 3, 'le grenier du Sahel', false),
  ('eduquali-examen-bac-hist-04-4', 'eduquali-examen-bac-hist-04', 4, 'la porte du désert', false),
  ('eduquali-examen-bac-hist-05-1', 'eduquali-examen-bac-hist-05', 1, 'le mont Loura', false),
  ('eduquali-examen-bac-hist-05-2', 'eduquali-examen-bac-hist-05', 2, 'le mont Nimba', true),
  ('eduquali-examen-bac-hist-05-3', 'eduquali-examen-bac-hist-05', 3, 'le mont Kakoulima', false),
  ('eduquali-examen-bac-hist-05-4', 'eduquali-examen-bac-hist-05', 4, 'le mont Gangan', false),
  ('eduquali-examen-bac-hist-06-1', 'eduquali-examen-bac-hist-06', 1, 'le charbon', false),
  ('eduquali-examen-bac-hist-06-2', 'eduquali-examen-bac-hist-06', 2, 'l’uranium', false),
  ('eduquali-examen-bac-hist-06-3', 'eduquali-examen-bac-hist-06', 3, 'la bauxite', true),
  ('eduquali-examen-bac-hist-06-4', 'eduquali-examen-bac-hist-06', 4, 'le cuivre', false),
  ('eduquali-examen-bac-hist-07-1', 'eduquali-examen-bac-hist-07', 1, '1960', false),
  ('eduquali-examen-bac-hist-07-2', 'eduquali-examen-bac-hist-07', 2, '1963', true),
  ('eduquali-examen-bac-hist-07-3', 'eduquali-examen-bac-hist-07', 3, '1975', false),
  ('eduquali-examen-bac-hist-07-4', 'eduquali-examen-bac-hist-07', 4, '1957', false),
  ('eduquali-examen-bac-hist-08-1', 'eduquali-examen-bac-hist-08', 1, 'française', true),
  ('eduquali-examen-bac-hist-08-2', 'eduquali-examen-bac-hist-08', 2, 'portugaise', false),
  ('eduquali-examen-bac-hist-08-3', 'eduquali-examen-bac-hist-08', 3, 'allemande', false),
  ('eduquali-examen-bac-hist-08-4', 'eduquali-examen-bac-hist-08', 4, 'britannique', false),
  ('eduquali-examen-bac-hist-09-1', 'eduquali-examen-bac-hist-09', 1, 'au Niger', false),
  ('eduquali-examen-bac-hist-09-2', 'eduquali-examen-bac-hist-09', 2, 'au Nigeria', false),
  ('eduquali-examen-bac-hist-09-3', 'eduquali-examen-bac-hist-09', 3, 'en Guinée', true),
  ('eduquali-examen-bac-hist-09-4', 'eduquali-examen-bac-hist-09', 4, 'au Mali', false),
  ('eduquali-examen-bac-hist-10-1', 'eduquali-examen-bac-hist-10', 1, '1945', true),
  ('eduquali-examen-bac-hist-10-2', 'eduquali-examen-bac-hist-10', 2, '1958', false),
  ('eduquali-examen-bac-hist-10-3', 'eduquali-examen-bac-hist-10', 3, '1918', false),
  ('eduquali-examen-bac-hist-10-4', 'eduquali-examen-bac-hist-10', 4, '1939', false)
on conflict (id) do nothing;

-- --- Les épreuves des Olympiades ------------------------------------------

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-01', null, 'Olympiades, semaine 1 : Mathématiques', 'QA', 'sub_math', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-01-01', 'olympiades-s1-bepc-01', 1, 60, 'Combien font 3 × (4 + 5) − 7 ?'),
  ('olympiades-s1-bepc-01-02', 'olympiades-s1-bepc-01', 2, 60, 'Quelle est l’écriture décimale de 3/4 ?'),
  ('olympiades-s1-bepc-01-03', 'olympiades-s1-bepc-01', 3, 60, 'Résolvez 5x = 35.'),
  ('olympiades-s1-bepc-01-04', 'olympiades-s1-bepc-01', 4, 60, 'Quel est le périmètre d’un carré de 6 cm de côté ?'),
  ('olympiades-s1-bepc-01-05', 'olympiades-s1-bepc-01', 5, 60, 'Combien vaut 10³ ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-01-01-1', 'olympiades-s1-bepc-01-01', 1, '12', false),
  ('olympiades-s1-bepc-01-01-2', 'olympiades-s1-bepc-01-01', 2, '34', false),
  ('olympiades-s1-bepc-01-01-3', 'olympiades-s1-bepc-01-01', 3, '22', false),
  ('olympiades-s1-bepc-01-01-4', 'olympiades-s1-bepc-01-01', 4, '20', true),
  ('olympiades-s1-bepc-01-02-1', 'olympiades-s1-bepc-01-02', 1, '1,33', false),
  ('olympiades-s1-bepc-01-02-2', 'olympiades-s1-bepc-01-02', 2, '0,43', false),
  ('olympiades-s1-bepc-01-02-3', 'olympiades-s1-bepc-01-02', 3, '0,34', false),
  ('olympiades-s1-bepc-01-02-4', 'olympiades-s1-bepc-01-02', 4, '0,75', true),
  ('olympiades-s1-bepc-01-03-1', 'olympiades-s1-bepc-01-03', 1, 'x = 7', true),
  ('olympiades-s1-bepc-01-03-2', 'olympiades-s1-bepc-01-03', 2, 'x = 175', false),
  ('olympiades-s1-bepc-01-03-3', 'olympiades-s1-bepc-01-03', 3, 'x = 30', false),
  ('olympiades-s1-bepc-01-03-4', 'olympiades-s1-bepc-01-03', 4, 'x = 40', false),
  ('olympiades-s1-bepc-01-04-1', 'olympiades-s1-bepc-01-04', 1, '36 cm', false),
  ('olympiades-s1-bepc-01-04-2', 'olympiades-s1-bepc-01-04', 2, '18 cm', false),
  ('olympiades-s1-bepc-01-04-3', 'olympiades-s1-bepc-01-04', 3, '24 cm', true),
  ('olympiades-s1-bepc-01-04-4', 'olympiades-s1-bepc-01-04', 4, '12 cm', false),
  ('olympiades-s1-bepc-01-05-1', 'olympiades-s1-bepc-01-05', 1, '30', false),
  ('olympiades-s1-bepc-01-05-2', 'olympiades-s1-bepc-01-05', 2, '1 000', true),
  ('olympiades-s1-bepc-01-05-3', 'olympiades-s1-bepc-01-05', 3, '100', false),
  ('olympiades-s1-bepc-01-05-4', 'olympiades-s1-bepc-01-05', 4, '10 000', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-02', null, 'Olympiades, semaine 2 : Français', 'QA', 'sub_fran', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-02-01', 'olympiades-s1-bepc-02', 1, 60, 'Le féminin de « acteur » :'),
  ('olympiades-s1-bepc-02-02', 'olympiades-s1-bepc-02', 2, 60, '« Ils (aller) au marché hier », au passé composé :'),
  ('olympiades-s1-bepc-02-03', 'olympiades-s1-bepc-02', 3, 60, '« Le soleil sourit aux enfants. » Quelle figure de style ?'),
  ('olympiades-s1-bepc-02-04', 'olympiades-s1-bepc-02', 4, 60, 'Le contraire de « généreux » :'),
  ('olympiades-s1-bepc-02-05', 'olympiades-s1-bepc-02', 5, 60, 'Dans « Je sais que tu viendras », « que » est :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-02-01-1', 'olympiades-s1-bepc-02-01', 1, 'actrice', true),
  ('olympiades-s1-bepc-02-01-2', 'olympiades-s1-bepc-02-01', 2, 'acteure', false),
  ('olympiades-s1-bepc-02-01-3', 'olympiades-s1-bepc-02-01', 3, 'actresse', false),
  ('olympiades-s1-bepc-02-01-4', 'olympiades-s1-bepc-02-01', 4, 'acteuse', false),
  ('olympiades-s1-bepc-02-02-1', 'olympiades-s1-bepc-02-02', 1, 'sont allés', true),
  ('olympiades-s1-bepc-02-02-2', 'olympiades-s1-bepc-02-02', 2, 'ont allé', false),
  ('olympiades-s1-bepc-02-02-3', 'olympiades-s1-bepc-02-02', 3, 'sont allé', false),
  ('olympiades-s1-bepc-02-02-4', 'olympiades-s1-bepc-02-02', 4, 'avaient allé', false),
  ('olympiades-s1-bepc-02-03-1', 'olympiades-s1-bepc-02-03', 1, 'une personnification', true),
  ('olympiades-s1-bepc-02-03-2', 'olympiades-s1-bepc-02-03', 2, 'une litote', false),
  ('olympiades-s1-bepc-02-03-3', 'olympiades-s1-bepc-02-03', 3, 'une comparaison', false),
  ('olympiades-s1-bepc-02-03-4', 'olympiades-s1-bepc-02-03', 4, 'une antithèse', false),
  ('olympiades-s1-bepc-02-04-1', 'olympiades-s1-bepc-02-04', 1, 'pauvre', false),
  ('olympiades-s1-bepc-02-04-2', 'olympiades-s1-bepc-02-04', 2, 'riche', false),
  ('olympiades-s1-bepc-02-04-3', 'olympiades-s1-bepc-02-04', 3, 'avare', true),
  ('olympiades-s1-bepc-02-04-4', 'olympiades-s1-bepc-02-04', 4, 'gentil', false),
  ('olympiades-s1-bepc-02-05-1', 'olympiades-s1-bepc-02-05', 1, 'une conjonction de subordination', true),
  ('olympiades-s1-bepc-02-05-2', 'olympiades-s1-bepc-02-05', 2, 'un pronom relatif', false),
  ('olympiades-s1-bepc-02-05-3', 'olympiades-s1-bepc-02-05', 3, 'un adverbe', false),
  ('olympiades-s1-bepc-02-05-4', 'olympiades-s1-bepc-02-05', 4, 'une préposition', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-03', null, 'Olympiades, semaine 3 : Physique-Chimie', 'QA', 'sub_phys', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-03-01', 'olympiades-s1-bepc-03', 1, 60, 'Quelle est l’unité de la tension électrique ?'),
  ('olympiades-s1-bepc-03-02', 'olympiades-s1-bepc-03', 2, 60, 'Sous la pression normale, l’eau bout à :'),
  ('olympiades-s1-bepc-03-03', 'olympiades-s1-bepc-03', 3, 60, 'Quel est le symbole chimique du fer ?'),
  ('olympiades-s1-bepc-03-04', 'olympiades-s1-bepc-03', 4, 60, 'Lequel de ces matériaux conduit l’électricité ?'),
  ('olympiades-s1-bepc-03-05', 'olympiades-s1-bepc-03', 5, 60, 'Le passage de l’état liquide à l’état gazeux s’appelle :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-03-01-1', 'olympiades-s1-bepc-03-01', 1, 'l’ohm', false),
  ('olympiades-s1-bepc-03-01-2', 'olympiades-s1-bepc-03-01', 2, 'le joule', false),
  ('olympiades-s1-bepc-03-01-3', 'olympiades-s1-bepc-03-01', 3, 'l’ampère', false),
  ('olympiades-s1-bepc-03-01-4', 'olympiades-s1-bepc-03-01', 4, 'le volt', true),
  ('olympiades-s1-bepc-03-02-1', 'olympiades-s1-bepc-03-02', 1, '0 °C', false),
  ('olympiades-s1-bepc-03-02-2', 'olympiades-s1-bepc-03-02', 2, '50 °C', false),
  ('olympiades-s1-bepc-03-02-3', 'olympiades-s1-bepc-03-02', 3, '100 °C', true),
  ('olympiades-s1-bepc-03-02-4', 'olympiades-s1-bepc-03-02', 4, '212 °C', false),
  ('olympiades-s1-bepc-03-03-1', 'olympiades-s1-bepc-03-03', 1, 'Ir', false),
  ('olympiades-s1-bepc-03-03-2', 'olympiades-s1-bepc-03-03', 2, 'Fe', true),
  ('olympiades-s1-bepc-03-03-3', 'olympiades-s1-bepc-03-03', 3, 'F', false),
  ('olympiades-s1-bepc-03-03-4', 'olympiades-s1-bepc-03-03', 4, 'Fr', false),
  ('olympiades-s1-bepc-03-04-1', 'olympiades-s1-bepc-03-04', 1, 'le plastique', false),
  ('olympiades-s1-bepc-03-04-2', 'olympiades-s1-bepc-03-04', 2, 'le bois sec', false),
  ('olympiades-s1-bepc-03-04-3', 'olympiades-s1-bepc-03-04', 3, 'le verre', false),
  ('olympiades-s1-bepc-03-04-4', 'olympiades-s1-bepc-03-04', 4, 'le cuivre', true),
  ('olympiades-s1-bepc-03-05-1', 'olympiades-s1-bepc-03-05', 1, 'la solidification', false),
  ('olympiades-s1-bepc-03-05-2', 'olympiades-s1-bepc-03-05', 2, 'la liquéfaction', false),
  ('olympiades-s1-bepc-03-05-3', 'olympiades-s1-bepc-03-05', 3, 'la fusion', false),
  ('olympiades-s1-bepc-03-05-4', 'olympiades-s1-bepc-03-05', 4, 'la vaporisation', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-04', null, 'Olympiades, semaine 4 : Biologie', 'QA', 'sub_biol', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-04-01', 'olympiades-s1-bepc-04', 1, 60, 'Les végétaux verts fabriquent leur matière grâce :'),
  ('olympiades-s1-bepc-04-02', 'olympiades-s1-bepc-04', 2, 60, 'Qu’est-ce qui met le sang en mouvement ?'),
  ('olympiades-s1-bepc-04-03', 'olympiades-s1-bepc-04', 3, 60, 'À quoi servent les poumons ?'),
  ('olympiades-s1-bepc-04-04', 'olympiades-s1-bepc-04', 4, 60, 'Lequel de ces aliments est riche en protéines ?'),
  ('olympiades-s1-bepc-04-05', 'olympiades-s1-bepc-04', 5, 60, 'La reproduction des plantes à fleurs commence par :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-04-01-1', 'olympiades-s1-bepc-04-01', 1, 'au vent', false),
  ('olympiades-s1-bepc-04-01-2', 'olympiades-s1-bepc-04-01', 2, 'à l’obscurité', false),
  ('olympiades-s1-bepc-04-01-3', 'olympiades-s1-bepc-04-01', 3, 'à la lumière', true),
  ('olympiades-s1-bepc-04-01-4', 'olympiades-s1-bepc-04-01', 4, 'au froid', false),
  ('olympiades-s1-bepc-04-02-1', 'olympiades-s1-bepc-04-02', 1, 'les reins', false),
  ('olympiades-s1-bepc-04-02-2', 'olympiades-s1-bepc-04-02', 2, 'les poumons', false),
  ('olympiades-s1-bepc-04-02-3', 'olympiades-s1-bepc-04-02', 3, 'le cœur', true),
  ('olympiades-s1-bepc-04-02-4', 'olympiades-s1-bepc-04-02', 4, 'le foie', false),
  ('olympiades-s1-bepc-04-03-1', 'olympiades-s1-bepc-04-03', 1, 'à la respiration', true),
  ('olympiades-s1-bepc-04-03-2', 'olympiades-s1-bepc-04-03', 2, 'à l’excrétion', false),
  ('olympiades-s1-bepc-04-03-3', 'olympiades-s1-bepc-04-03', 3, 'à la digestion', false),
  ('olympiades-s1-bepc-04-03-4', 'olympiades-s1-bepc-04-03', 4, 'à la circulation', false),
  ('olympiades-s1-bepc-04-04-1', 'olympiades-s1-bepc-04-04', 1, 'le sucre', false),
  ('olympiades-s1-bepc-04-04-2', 'olympiades-s1-bepc-04-04', 2, 'l’huile', false),
  ('olympiades-s1-bepc-04-04-3', 'olympiades-s1-bepc-04-04', 3, 'le poisson', true),
  ('olympiades-s1-bepc-04-04-4', 'olympiades-s1-bepc-04-04', 4, 'le riz', false),
  ('olympiades-s1-bepc-04-05-1', 'olympiades-s1-bepc-04-05', 1, 'la pollinisation', true),
  ('olympiades-s1-bepc-04-05-2', 'olympiades-s1-bepc-04-05', 2, 'la photosynthèse', false),
  ('olympiades-s1-bepc-04-05-3', 'olympiades-s1-bepc-04-05', 3, 'la transpiration', false),
  ('olympiades-s1-bepc-04-05-4', 'olympiades-s1-bepc-04-05', 4, 'la germination', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-05', null, 'Olympiades, semaine 5 : Histoire-Géographie', 'QA', 'sub_hist', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-05-01', 'olympiades-s1-bepc-05', 1, 60, 'Quelle est la capitale de la Guinée ?'),
  ('olympiades-s1-bepc-05-02', 'olympiades-s1-bepc-05', 2, 60, 'Laquelle n’est pas une région naturelle de la Guinée ?'),
  ('olympiades-s1-bepc-05-03', 'olympiades-s1-bepc-05', 3, 60, 'Quelle est la monnaie de la Guinée ?'),
  ('olympiades-s1-bepc-05-04', 'olympiades-s1-bepc-05', 4, 60, 'Qu’est-ce qui borde la Guinée à l’ouest ?'),
  ('olympiades-s1-bepc-05-05', 'olympiades-s1-bepc-05', 5, 60, 'Qui a proposé le référendum du 28 septembre 1958 ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-05-01-1', 'olympiades-s1-bepc-05-01', 1, 'Kindia', false),
  ('olympiades-s1-bepc-05-01-2', 'olympiades-s1-bepc-05-01', 2, 'Kankan', false),
  ('olympiades-s1-bepc-05-01-3', 'olympiades-s1-bepc-05-01', 3, 'Conakry', true),
  ('olympiades-s1-bepc-05-01-4', 'olympiades-s1-bepc-05-01', 4, 'Labé', false),
  ('olympiades-s1-bepc-05-02-1', 'olympiades-s1-bepc-05-02', 1, 'la Basse-Guinée', false),
  ('olympiades-s1-bepc-05-02-2', 'olympiades-s1-bepc-05-02', 2, 'la Moyenne-Guinée', false),
  ('olympiades-s1-bepc-05-02-3', 'olympiades-s1-bepc-05-02', 3, 'la Guinée forestière', false),
  ('olympiades-s1-bepc-05-02-4', 'olympiades-s1-bepc-05-02', 4, 'le Sahel', true),
  ('olympiades-s1-bepc-05-03-1', 'olympiades-s1-bepc-05-03', 1, 'le franc guinéen', true),
  ('olympiades-s1-bepc-05-03-2', 'olympiades-s1-bepc-05-03', 2, 'le cedi', false),
  ('olympiades-s1-bepc-05-03-3', 'olympiades-s1-bepc-05-03', 3, 'le dalasi', false),
  ('olympiades-s1-bepc-05-03-4', 'olympiades-s1-bepc-05-03', 4, 'le franc CFA', false),
  ('olympiades-s1-bepc-05-04-1', 'olympiades-s1-bepc-05-04', 1, 'la mer Méditerranée', false),
  ('olympiades-s1-bepc-05-04-2', 'olympiades-s1-bepc-05-04', 2, 'l’océan Atlantique', true),
  ('olympiades-s1-bepc-05-04-3', 'olympiades-s1-bepc-05-04', 3, 'la mer Rouge', false),
  ('olympiades-s1-bepc-05-04-4', 'olympiades-s1-bepc-05-04', 4, 'l’océan Indien', false),
  ('olympiades-s1-bepc-05-05-1', 'olympiades-s1-bepc-05-05', 1, 'François Mitterrand', false),
  ('olympiades-s1-bepc-05-05-2', 'olympiades-s1-bepc-05-05', 2, 'Jules Ferry', false),
  ('olympiades-s1-bepc-05-05-3', 'olympiades-s1-bepc-05-05', 3, 'Napoléon', false),
  ('olympiades-s1-bepc-05-05-4', 'olympiades-s1-bepc-05-05', 4, 'le général de Gaulle', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-06', null, 'Olympiades, semaine 6 : Mathématiques', 'QA', 'sub_math', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-06-01', 'olympiades-s1-bepc-06', 1, 60, 'Développez 2(x − 3).'),
  ('olympiades-s1-bepc-06-02', 'olympiades-s1-bepc-06', 2, 60, 'Quelle est la moyenne de 8, 12 et 16 ?'),
  ('olympiades-s1-bepc-06-03', 'olympiades-s1-bepc-06', 3, 60, 'Combien vaut la somme des angles d’un triangle ?'),
  ('olympiades-s1-bepc-06-04', 'olympiades-s1-bepc-06', 4, 60, 'Combien vaut 2⁵ ?'),
  ('olympiades-s1-bepc-06-05', 'olympiades-s1-bepc-06', 5, 60, 'Quel est le volume d’un cube de 3 cm d’arête ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-06-01-1', 'olympiades-s1-bepc-06-01', 1, '2x − 3', false),
  ('olympiades-s1-bepc-06-01-2', 'olympiades-s1-bepc-06-01', 2, '2x − 6', true),
  ('olympiades-s1-bepc-06-01-3', 'olympiades-s1-bepc-06-01', 3, 'x − 6', false),
  ('olympiades-s1-bepc-06-01-4', 'olympiades-s1-bepc-06-01', 4, '2x + 6', false),
  ('olympiades-s1-bepc-06-02-1', 'olympiades-s1-bepc-06-02', 1, '12', true),
  ('olympiades-s1-bepc-06-02-2', 'olympiades-s1-bepc-06-02', 2, '36', false),
  ('olympiades-s1-bepc-06-02-3', 'olympiades-s1-bepc-06-02', 3, '10', false),
  ('olympiades-s1-bepc-06-02-4', 'olympiades-s1-bepc-06-02', 4, '14', false),
  ('olympiades-s1-bepc-06-03-1', 'olympiades-s1-bepc-06-03', 1, '270°', false),
  ('olympiades-s1-bepc-06-03-2', 'olympiades-s1-bepc-06-03', 2, '90°', false),
  ('olympiades-s1-bepc-06-03-3', 'olympiades-s1-bepc-06-03', 3, '360°', false),
  ('olympiades-s1-bepc-06-03-4', 'olympiades-s1-bepc-06-03', 4, '180°', true),
  ('olympiades-s1-bepc-06-04-1', 'olympiades-s1-bepc-06-04', 1, '25', false),
  ('olympiades-s1-bepc-06-04-2', 'olympiades-s1-bepc-06-04', 2, '16', false),
  ('olympiades-s1-bepc-06-04-3', 'olympiades-s1-bepc-06-04', 3, '32', true),
  ('olympiades-s1-bepc-06-04-4', 'olympiades-s1-bepc-06-04', 4, '10', false),
  ('olympiades-s1-bepc-06-05-1', 'olympiades-s1-bepc-06-05', 1, '12 cm³', false),
  ('olympiades-s1-bepc-06-05-2', 'olympiades-s1-bepc-06-05', 2, '9 cm³', false),
  ('olympiades-s1-bepc-06-05-3', 'olympiades-s1-bepc-06-05', 3, '27 cm³', true),
  ('olympiades-s1-bepc-06-05-4', 'olympiades-s1-bepc-06-05', 4, '18 cm³', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-07', null, 'Olympiades, semaine 7 : Français', 'QA', 'sub_fran', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-07-01', 'olympiades-s1-bepc-07', 1, 60, 'Le pluriel de « un cheval » :'),
  ('olympiades-s1-bepc-07-02', 'olympiades-s1-bepc-07', 2, 60, '« Nous (finir) » au présent :'),
  ('olympiades-s1-bepc-07-03', 'olympiades-s1-bepc-07', 3, 60, 'Une phrase interrogative se termine par :'),
  ('olympiades-s1-bepc-07-04', 'olympiades-s1-bepc-07', 4, 60, '« Il est fort comme un lion. » Quelle figure de style ?'),
  ('olympiades-s1-bepc-07-05', 'olympiades-s1-bepc-07', 5, 60, 'Quel est le complément d’objet direct dans « Mariama lit un roman » ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-07-01-1', 'olympiades-s1-bepc-07-01', 1, 'des chevals', false),
  ('olympiades-s1-bepc-07-01-2', 'olympiades-s1-bepc-07-01', 2, 'des chevaux', true),
  ('olympiades-s1-bepc-07-01-3', 'olympiades-s1-bepc-07-01', 3, 'des chevauxs', false),
  ('olympiades-s1-bepc-07-01-4', 'olympiades-s1-bepc-07-01', 4, 'des chevales', false),
  ('olympiades-s1-bepc-07-02-1', 'olympiades-s1-bepc-07-02', 1, 'finons', false),
  ('olympiades-s1-bepc-07-02-2', 'olympiades-s1-bepc-07-02', 2, 'finirons', false),
  ('olympiades-s1-bepc-07-02-3', 'olympiades-s1-bepc-07-02', 3, 'finissions', false),
  ('olympiades-s1-bepc-07-02-4', 'olympiades-s1-bepc-07-02', 4, 'finissons', true),
  ('olympiades-s1-bepc-07-03-1', 'olympiades-s1-bepc-07-03', 1, 'un point', false),
  ('olympiades-s1-bepc-07-03-2', 'olympiades-s1-bepc-07-03', 2, 'un point d’exclamation', false),
  ('olympiades-s1-bepc-07-03-3', 'olympiades-s1-bepc-07-03', 3, 'un point d’interrogation', true),
  ('olympiades-s1-bepc-07-03-4', 'olympiades-s1-bepc-07-03', 4, 'des points de suspension', false),
  ('olympiades-s1-bepc-07-04-1', 'olympiades-s1-bepc-07-04', 1, 'une métaphore', false),
  ('olympiades-s1-bepc-07-04-2', 'olympiades-s1-bepc-07-04', 2, 'une comparaison', true),
  ('olympiades-s1-bepc-07-04-3', 'olympiades-s1-bepc-07-04', 3, 'une hyperbole', false),
  ('olympiades-s1-bepc-07-04-4', 'olympiades-s1-bepc-07-04', 4, 'un euphémisme', false),
  ('olympiades-s1-bepc-07-05-1', 'olympiades-s1-bepc-07-05', 1, 'Mariama', false),
  ('olympiades-s1-bepc-07-05-2', 'olympiades-s1-bepc-07-05', 2, 'lit', false),
  ('olympiades-s1-bepc-07-05-3', 'olympiades-s1-bepc-07-05', 3, 'un roman', true),
  ('olympiades-s1-bepc-07-05-4', 'olympiades-s1-bepc-07-05', 4, 'il n’y en a pas', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-08', null, 'Olympiades, semaine 8 : Physique-Chimie', 'QA', 'sub_phys', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-08-01', 'olympiades-s1-bepc-08', 1, 60, 'Avec quel instrument mesure-t-on une masse ?'),
  ('olympiades-s1-bepc-08-02', 'olympiades-s1-bepc-08', 2, 60, 'Quelle est la formule du dioxyde de carbone ?'),
  ('olympiades-s1-bepc-08-03', 'olympiades-s1-bepc-08', 3, 60, 'Dans un circuit en série, l’intensité du courant est :'),
  ('olympiades-s1-bepc-08-04', 'olympiades-s1-bepc-08', 4, 60, 'Quelle est l’unité de l’énergie ?'),
  ('olympiades-s1-bepc-08-05', 'olympiades-s1-bepc-08', 5, 60, 'Une solution de pH 7 est :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-08-01-1', 'olympiades-s1-bepc-08-01', 1, 'une balance', true),
  ('olympiades-s1-bepc-08-01-2', 'olympiades-s1-bepc-08-01', 2, 'un ampèremètre', false),
  ('olympiades-s1-bepc-08-01-3', 'olympiades-s1-bepc-08-01', 3, 'un dynamomètre', false),
  ('olympiades-s1-bepc-08-01-4', 'olympiades-s1-bepc-08-01', 4, 'un thermomètre', false),
  ('olympiades-s1-bepc-08-02-1', 'olympiades-s1-bepc-08-02', 1, 'CO', false),
  ('olympiades-s1-bepc-08-02-2', 'olympiades-s1-bepc-08-02', 2, 'CO₂', true),
  ('olympiades-s1-bepc-08-02-3', 'olympiades-s1-bepc-08-02', 3, 'C₂O', false),
  ('olympiades-s1-bepc-08-02-4', 'olympiades-s1-bepc-08-02', 4, 'O₂', false),
  ('olympiades-s1-bepc-08-03-1', 'olympiades-s1-bepc-08-03', 1, 'différente dans chaque lampe', false),
  ('olympiades-s1-bepc-08-03-2', 'olympiades-s1-bepc-08-03', 2, 'la même partout', true),
  ('olympiades-s1-bepc-08-03-3', 'olympiades-s1-bepc-08-03', 3, 'plus forte près de la pile', false),
  ('olympiades-s1-bepc-08-03-4', 'olympiades-s1-bepc-08-03', 4, 'nulle à la fin du circuit', false),
  ('olympiades-s1-bepc-08-04-1', 'olympiades-s1-bepc-08-04', 1, 'le hertz', false),
  ('olympiades-s1-bepc-08-04-2', 'olympiades-s1-bepc-08-04', 2, 'le joule', true),
  ('olympiades-s1-bepc-08-04-3', 'olympiades-s1-bepc-08-04', 3, 'le newton', false),
  ('olympiades-s1-bepc-08-04-4', 'olympiades-s1-bepc-08-04', 4, 'le volt', false),
  ('olympiades-s1-bepc-08-05-1', 'olympiades-s1-bepc-08-05', 1, 'neutre', true),
  ('olympiades-s1-bepc-08-05-2', 'olympiades-s1-bepc-08-05', 2, 'basique', false),
  ('olympiades-s1-bepc-08-05-3', 'olympiades-s1-bepc-08-05', 3, 'concentrée', false),
  ('olympiades-s1-bepc-08-05-4', 'olympiades-s1-bepc-08-05', 4, 'acide', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-09', null, 'Olympiades, semaine 9 : Biologie', 'QA', 'sub_biol', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-09-01', 'olympiades-s1-bepc-09', 1, 60, 'Combien d’os compte environ le squelette d’un adulte ?'),
  ('olympiades-s1-bepc-09-02', 'olympiades-s1-bepc-09', 2, 60, 'À quoi sert un vaccin ?'),
  ('olympiades-s1-bepc-09-03', 'olympiades-s1-bepc-09', 3, 60, 'Par où les plantes absorbent-elles surtout l’eau ?'),
  ('olympiades-s1-bepc-09-04', 'olympiades-s1-bepc-09', 4, 60, 'Le choléra se transmet surtout par :'),
  ('olympiades-s1-bepc-09-05', 'olympiades-s1-bepc-09', 5, 60, 'Quel organe produit l’insuline ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-09-01-1', 'olympiades-s1-bepc-09-01', 1, '206', true),
  ('olympiades-s1-bepc-09-01-2', 'olympiades-s1-bepc-09-01', 2, '306', false),
  ('olympiades-s1-bepc-09-01-3', 'olympiades-s1-bepc-09-01', 3, '26', false),
  ('olympiades-s1-bepc-09-01-4', 'olympiades-s1-bepc-09-01', 4, '106', false),
  ('olympiades-s1-bepc-09-02-1', 'olympiades-s1-bepc-09-02', 1, 'à remplacer un repas', false),
  ('olympiades-s1-bepc-09-02-2', 'olympiades-s1-bepc-09-02', 2, 'à soigner une carie', false),
  ('olympiades-s1-bepc-09-02-3', 'olympiades-s1-bepc-09-02', 3, 'à prévenir une maladie', true),
  ('olympiades-s1-bepc-09-02-4', 'olympiades-s1-bepc-09-02', 4, 'à guérir une fracture', false),
  ('olympiades-s1-bepc-09-03-1', 'olympiades-s1-bepc-09-03', 1, 'par les fruits', false),
  ('olympiades-s1-bepc-09-03-2', 'olympiades-s1-bepc-09-03', 2, 'par les feuilles', false),
  ('olympiades-s1-bepc-09-03-3', 'olympiades-s1-bepc-09-03', 3, 'par les fleurs', false),
  ('olympiades-s1-bepc-09-03-4', 'olympiades-s1-bepc-09-03', 4, 'par les racines', true),
  ('olympiades-s1-bepc-09-04-1', 'olympiades-s1-bepc-09-04', 1, 'le soleil', false),
  ('olympiades-s1-bepc-09-04-2', 'olympiades-s1-bepc-09-04', 2, 'l’air', false),
  ('olympiades-s1-bepc-09-04-3', 'olympiades-s1-bepc-09-04', 3, 'l’eau souillée', true),
  ('olympiades-s1-bepc-09-04-4', 'olympiades-s1-bepc-09-04', 4, 'les moustiques', false),
  ('olympiades-s1-bepc-09-05-1', 'olympiades-s1-bepc-09-05', 1, 'l’estomac', false),
  ('olympiades-s1-bepc-09-05-2', 'olympiades-s1-bepc-09-05', 2, 'la rate', false),
  ('olympiades-s1-bepc-09-05-3', 'olympiades-s1-bepc-09-05', 3, 'le pancréas', true),
  ('olympiades-s1-bepc-09-05-4', 'olympiades-s1-bepc-09-05', 4, 'le foie', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-10', null, 'Olympiades, semaine 10 : Histoire-Géographie', 'QA', 'sub_hist', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-10-01', 'olympiades-s1-bepc-10', 1, 60, 'Combien de pays ont une frontière avec la Guinée ?'),
  ('olympiades-s1-bepc-10-02', 'olympiades-s1-bepc-10', 2, 60, 'Quel cours d’eau traverse Kankan ?'),
  ('olympiades-s1-bepc-10-03', 'olympiades-s1-bepc-10', 3, 60, 'En quelle année l’esclavage a-t-il été aboli dans les colonies françaises ?'),
  ('olympiades-s1-bepc-10-04', 'olympiades-s1-bepc-10', 4, 60, 'Dans quelle région se trouve le Fouta-Djalon ?'),
  ('olympiades-s1-bepc-10-05', 'olympiades-s1-bepc-10', 5, 60, 'Quel est le plus long fleuve d’Afrique ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-10-01-1', 'olympiades-s1-bepc-10-01', 1, '4', false),
  ('olympiades-s1-bepc-10-01-2', 'olympiades-s1-bepc-10-01', 2, '5', false),
  ('olympiades-s1-bepc-10-01-3', 'olympiades-s1-bepc-10-01', 3, '6', true),
  ('olympiades-s1-bepc-10-01-4', 'olympiades-s1-bepc-10-01', 4, '8', false),
  ('olympiades-s1-bepc-10-02-1', 'olympiades-s1-bepc-10-02', 1, 'le Konkouré', false),
  ('olympiades-s1-bepc-10-02-2', 'olympiades-s1-bepc-10-02', 2, 'la Mano', false),
  ('olympiades-s1-bepc-10-02-3', 'olympiades-s1-bepc-10-02', 3, 'la Fatala', false),
  ('olympiades-s1-bepc-10-02-4', 'olympiades-s1-bepc-10-02', 4, 'le Milo', true),
  ('olympiades-s1-bepc-10-03-1', 'olympiades-s1-bepc-10-03', 1, '1960', false),
  ('olympiades-s1-bepc-10-03-2', 'olympiades-s1-bepc-10-03', 2, '1848', true),
  ('olympiades-s1-bepc-10-03-3', 'olympiades-s1-bepc-10-03', 3, '1789', false),
  ('olympiades-s1-bepc-10-03-4', 'olympiades-s1-bepc-10-03', 4, '1905', false),
  ('olympiades-s1-bepc-10-04-1', 'olympiades-s1-bepc-10-04', 1, 'en Guinée forestière', false),
  ('olympiades-s1-bepc-10-04-2', 'olympiades-s1-bepc-10-04', 2, 'en Basse-Guinée', false),
  ('olympiades-s1-bepc-10-04-3', 'olympiades-s1-bepc-10-04', 3, 'en Moyenne-Guinée', true),
  ('olympiades-s1-bepc-10-04-4', 'olympiades-s1-bepc-10-04', 4, 'en Haute-Guinée', false),
  ('olympiades-s1-bepc-10-05-1', 'olympiades-s1-bepc-10-05', 1, 'le Sénégal', false),
  ('olympiades-s1-bepc-10-05-2', 'olympiades-s1-bepc-10-05', 2, 'le Niger', false),
  ('olympiades-s1-bepc-10-05-3', 'olympiades-s1-bepc-10-05', 3, 'le Congo', false),
  ('olympiades-s1-bepc-10-05-4', 'olympiades-s1-bepc-10-05', 4, 'le Nil', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-11', null, 'Olympiades, semaine 11 : Mathématiques', 'QA', 'sub_math', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-11-01', 'olympiades-s1-bepc-11', 1, 60, 'Factorisez 3x + 12.'),
  ('olympiades-s1-bepc-11-02', 'olympiades-s1-bepc-11', 2, 60, 'Un article à 50 000 GNF baisse de 10 %. Quel est son nouveau prix ?'),
  ('olympiades-s1-bepc-11-03', 'olympiades-s1-bepc-11', 3, 60, 'Résolvez 2x > 8.'),
  ('olympiades-s1-bepc-11-04', 'olympiades-s1-bepc-11', 4, 60, 'Dans quel triangle s’applique le théorème de Pythagore ?'),
  ('olympiades-s1-bepc-11-05', 'olympiades-s1-bepc-11', 5, 60, 'Combien vaut √81 ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-11-01-1', 'olympiades-s1-bepc-11-01', 1, '3(x + 4)', true),
  ('olympiades-s1-bepc-11-01-2', 'olympiades-s1-bepc-11-01', 2, 'x(3 + 12)', false),
  ('olympiades-s1-bepc-11-01-3', 'olympiades-s1-bepc-11-01', 3, '3x(1 + 4)', false),
  ('olympiades-s1-bepc-11-01-4', 'olympiades-s1-bepc-11-01', 4, '3(x + 12)', false),
  ('olympiades-s1-bepc-11-02-1', 'olympiades-s1-bepc-11-02', 1, '45 000 GNF', true),
  ('olympiades-s1-bepc-11-02-2', 'olympiades-s1-bepc-11-02', 2, '40 000 GNF', false),
  ('olympiades-s1-bepc-11-02-3', 'olympiades-s1-bepc-11-02', 3, '49 990 GNF', false),
  ('olympiades-s1-bepc-11-02-4', 'olympiades-s1-bepc-11-02', 4, '5 000 GNF', false),
  ('olympiades-s1-bepc-11-03-1', 'olympiades-s1-bepc-11-03', 1, 'x > 16', false),
  ('olympiades-s1-bepc-11-03-2', 'olympiades-s1-bepc-11-03', 2, 'x > 6', false),
  ('olympiades-s1-bepc-11-03-3', 'olympiades-s1-bepc-11-03', 3, 'x < 4', false),
  ('olympiades-s1-bepc-11-03-4', 'olympiades-s1-bepc-11-03', 4, 'x > 4', true),
  ('olympiades-s1-bepc-11-04-1', 'olympiades-s1-bepc-11-04', 1, 'rectangle', true),
  ('olympiades-s1-bepc-11-04-2', 'olympiades-s1-bepc-11-04', 2, 'isocèle', false),
  ('olympiades-s1-bepc-11-04-3', 'olympiades-s1-bepc-11-04', 3, 'équilatéral', false),
  ('olympiades-s1-bepc-11-04-4', 'olympiades-s1-bepc-11-04', 4, 'quelconque', false),
  ('olympiades-s1-bepc-11-05-1', 'olympiades-s1-bepc-11-05', 1, '9', true),
  ('olympiades-s1-bepc-11-05-2', 'olympiades-s1-bepc-11-05', 2, '8', false),
  ('olympiades-s1-bepc-11-05-3', 'olympiades-s1-bepc-11-05', 3, '40,5', false),
  ('olympiades-s1-bepc-11-05-4', 'olympiades-s1-bepc-11-05', 4, '18', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-12', null, 'Olympiades, semaine 12 : Français', 'QA', 'sub_fran', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-12-01', 'olympiades-s1-bepc-12', 1, 60, 'Un synonyme de « courageux » :'),
  ('olympiades-s1-bepc-12-02', 'olympiades-s1-bepc-12', 2, 60, '« Si j’avais de l’argent, j’(acheter) un livre. »'),
  ('olympiades-s1-bepc-12-03', 'olympiades-s1-bepc-12', 3, 60, 'Dans « incroyable », quel est le préfixe ?'),
  ('olympiades-s1-bepc-12-04', 'olympiades-s1-bepc-12', 4, 60, 'Dans un récit, le narrateur est :'),
  ('olympiades-s1-bepc-12-05', 'olympiades-s1-bepc-12', 5, 60, '« Les filles sont (parti) tôt. »')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-12-01-1', 'olympiades-s1-bepc-12-01', 1, 'timide', false),
  ('olympiades-s1-bepc-12-01-2', 'olympiades-s1-bepc-12-01', 2, 'faible', false),
  ('olympiades-s1-bepc-12-01-3', 'olympiades-s1-bepc-12-01', 3, 'brave', true),
  ('olympiades-s1-bepc-12-01-4', 'olympiades-s1-bepc-12-01', 4, 'peureux', false),
  ('olympiades-s1-bepc-12-02-1', 'olympiades-s1-bepc-12-02', 1, 'achèterais', true),
  ('olympiades-s1-bepc-12-02-2', 'olympiades-s1-bepc-12-02', 2, 'achetais', false),
  ('olympiades-s1-bepc-12-02-3', 'olympiades-s1-bepc-12-02', 3, 'achète', false),
  ('olympiades-s1-bepc-12-02-4', 'olympiades-s1-bepc-12-02', 4, 'achèterai', false),
  ('olympiades-s1-bepc-12-03-1', 'olympiades-s1-bepc-12-03', 1, '-ble', false),
  ('olympiades-s1-bepc-12-03-2', 'olympiades-s1-bepc-12-03', 2, '-able', false),
  ('olympiades-s1-bepc-12-03-3', 'olympiades-s1-bepc-12-03', 3, 'croy-', false),
  ('olympiades-s1-bepc-12-03-4', 'olympiades-s1-bepc-12-03', 4, 'in-', true),
  ('olympiades-s1-bepc-12-04-1', 'olympiades-s1-bepc-12-04', 1, 'toujours l’auteur du livre', false),
  ('olympiades-s1-bepc-12-04-2', 'olympiades-s1-bepc-12-04', 2, 'celui qui raconte l’histoire', true),
  ('olympiades-s1-bepc-12-04-3', 'olympiades-s1-bepc-12-04', 3, 'toujours le personnage principal', false),
  ('olympiades-s1-bepc-12-04-4', 'olympiades-s1-bepc-12-04', 4, 'le lecteur', false),
  ('olympiades-s1-bepc-12-05-1', 'olympiades-s1-bepc-12-05', 1, 'partis', false),
  ('olympiades-s1-bepc-12-05-2', 'olympiades-s1-bepc-12-05', 2, 'parties', true),
  ('olympiades-s1-bepc-12-05-3', 'olympiades-s1-bepc-12-05', 3, 'partie', false),
  ('olympiades-s1-bepc-12-05-4', 'olympiades-s1-bepc-12-05', 4, 'parti', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-13', null, 'Olympiades, semaine 13 : Physique-Chimie', 'QA', 'sub_phys', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-13-01', 'olympiades-s1-bepc-13', 1, 60, 'Combien vaut 1 kilowatt ?'),
  ('olympiades-s1-bepc-13-02', 'olympiades-s1-bepc-13', 2, 60, 'Quel gaz est nécessaire à une combustion ?'),
  ('olympiades-s1-bepc-13-03', 'olympiades-s1-bepc-13', 3, 60, 'Comment se branche un ampèremètre ?'),
  ('olympiades-s1-bepc-13-04', 'olympiades-s1-bepc-13', 4, 60, 'La rouille se forme sur le fer en présence :'),
  ('olympiades-s1-bepc-13-05', 'olympiades-s1-bepc-13', 5, 60, 'Une lampe de 60 W reste allumée 2 h. Elle consomme :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-13-01-1', 'olympiades-s1-bepc-13-01', 1, '10 watts', false),
  ('olympiades-s1-bepc-13-01-2', 'olympiades-s1-bepc-13-01', 2, '10 000 watts', false),
  ('olympiades-s1-bepc-13-01-3', 'olympiades-s1-bepc-13-01', 3, '100 watts', false),
  ('olympiades-s1-bepc-13-01-4', 'olympiades-s1-bepc-13-01', 4, '1 000 watts', true),
  ('olympiades-s1-bepc-13-02-1', 'olympiades-s1-bepc-13-02', 1, 'le diazote', false),
  ('olympiades-s1-bepc-13-02-2', 'olympiades-s1-bepc-13-02', 2, 'l’hélium', false),
  ('olympiades-s1-bepc-13-02-3', 'olympiades-s1-bepc-13-02', 3, 'le dioxyde de carbone', false),
  ('olympiades-s1-bepc-13-02-4', 'olympiades-s1-bepc-13-02', 4, 'le dioxygène', true),
  ('olympiades-s1-bepc-13-03-1', 'olympiades-s1-bepc-13-03', 1, 'en série', true),
  ('olympiades-s1-bepc-13-03-2', 'olympiades-s1-bepc-13-03', 2, 'hors du circuit', false),
  ('olympiades-s1-bepc-13-03-3', 'olympiades-s1-bepc-13-03', 3, 'à la place de la pile', false),
  ('olympiades-s1-bepc-13-03-4', 'olympiades-s1-bepc-13-03', 4, 'en dérivation', false),
  ('olympiades-s1-bepc-13-04-1', 'olympiades-s1-bepc-13-04', 1, 'd’eau et de dioxygène', true),
  ('olympiades-s1-bepc-13-04-2', 'olympiades-s1-bepc-13-04', 2, 'de chaleur seulement', false),
  ('olympiades-s1-bepc-13-04-3', 'olympiades-s1-bepc-13-04', 3, 'de sel seulement', false),
  ('olympiades-s1-bepc-13-04-4', 'olympiades-s1-bepc-13-04', 4, 'de lumière', false),
  ('olympiades-s1-bepc-13-05-1', 'olympiades-s1-bepc-13-05', 1, '62 Wh', false),
  ('olympiades-s1-bepc-13-05-2', 'olympiades-s1-bepc-13-05', 2, '120 Wh', true),
  ('olympiades-s1-bepc-13-05-3', 'olympiades-s1-bepc-13-05', 3, '0,12 Wh', false),
  ('olympiades-s1-bepc-13-05-4', 'olympiades-s1-bepc-13-05', 4, '30 Wh', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-14', null, 'Olympiades, semaine 14 : Biologie', 'QA', 'sub_biol', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-14-01', 'olympiades-s1-bepc-14', 1, 60, 'La fécondation est la rencontre :'),
  ('olympiades-s1-bepc-14-02', 'olympiades-s1-bepc-14', 2, 60, 'Un manque de vitamines provoque :'),
  ('olympiades-s1-bepc-14-03', 'olympiades-s1-bepc-14', 3, 60, 'Les champignons sont :'),
  ('olympiades-s1-bepc-14-04', 'olympiades-s1-bepc-14', 4, 60, 'Le système nerveux central comprend :'),
  ('olympiades-s1-bepc-14-05', 'olympiades-s1-bepc-14', 5, 60, 'Un écosystème associe :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-14-01-1', 'olympiades-s1-bepc-14-01', 1, 'de deux cellules de la peau', false),
  ('olympiades-s1-bepc-14-01-2', 'olympiades-s1-bepc-14-01', 2, 'd’un virus et d’une cellule', false),
  ('olympiades-s1-bepc-14-01-3', 'olympiades-s1-bepc-14-01', 3, 'de deux ovules', false),
  ('olympiades-s1-bepc-14-01-4', 'olympiades-s1-bepc-14-01', 4, 'd’un ovule et d’un spermatozoïde', true),
  ('olympiades-s1-bepc-14-02-1', 'olympiades-s1-bepc-14-02', 1, 'des fractures', false),
  ('olympiades-s1-bepc-14-02-2', 'olympiades-s1-bepc-14-02', 2, 'la fièvre jaune', false),
  ('olympiades-s1-bepc-14-02-3', 'olympiades-s1-bepc-14-02', 3, 'le paludisme', false),
  ('olympiades-s1-bepc-14-02-4', 'olympiades-s1-bepc-14-02', 4, 'des maladies de carence', true),
  ('olympiades-s1-bepc-14-03-1', 'olympiades-s1-bepc-14-03', 1, 'des minéraux', false),
  ('olympiades-s1-bepc-14-03-2', 'olympiades-s1-bepc-14-03', 2, 'des êtres vivants sans chlorophylle', true),
  ('olympiades-s1-bepc-14-03-3', 'olympiades-s1-bepc-14-03', 3, 'des animaux', false),
  ('olympiades-s1-bepc-14-03-4', 'olympiades-s1-bepc-14-03', 4, 'des végétaux verts', false),
  ('olympiades-s1-bepc-14-04-1', 'olympiades-s1-bepc-14-04', 1, 'les muscles', false),
  ('olympiades-s1-bepc-14-04-2', 'olympiades-s1-bepc-14-04', 2, 'l’estomac et l’intestin', false),
  ('olympiades-s1-bepc-14-04-3', 'olympiades-s1-bepc-14-04', 3, 'le cœur et les vaisseaux', false),
  ('olympiades-s1-bepc-14-04-4', 'olympiades-s1-bepc-14-04', 4, 'l’encéphale et la moelle épinière', true),
  ('olympiades-s1-bepc-14-05-1', 'olympiades-s1-bepc-14-05', 1, 'des êtres vivants et leur milieu', true),
  ('olympiades-s1-bepc-14-05-2', 'olympiades-s1-bepc-14-05', 2, 'des roches seulement', false),
  ('olympiades-s1-bepc-14-05-3', 'olympiades-s1-bepc-14-05', 3, 'des machines', false),
  ('olympiades-s1-bepc-14-05-4', 'olympiades-s1-bepc-14-05', 4, 'des nuages', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-15', null, 'Olympiades, semaine 15 : Histoire-Géographie', 'QA', 'sub_hist', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-15-01', 'olympiades-s1-bepc-15', 1, 60, 'Quelle est la grande ville de la Guinée forestière ?'),
  ('olympiades-s1-bepc-15-02', 'olympiades-s1-bepc-15', 2, 60, 'Où se tient la conférence de 1884-1885 qui organise le partage de l’Afrique ?'),
  ('olympiades-s1-bepc-15-03', 'olympiades-s1-bepc-15', 3, 60, 'Pour quelle ressource la région de Boké est-elle connue ?'),
  ('olympiades-s1-bepc-15-04', 'olympiades-s1-bepc-15', 4, 60, 'Le climat de la Haute-Guinée est surtout :'),
  ('olympiades-s1-bepc-15-05', 'olympiades-s1-bepc-15', 5, 60, 'En quelle année l’ONU est-elle créée ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-15-01-1', 'olympiades-s1-bepc-15-01', 1, 'Boké', false),
  ('olympiades-s1-bepc-15-01-2', 'olympiades-s1-bepc-15-01', 2, 'Mamou', false),
  ('olympiades-s1-bepc-15-01-3', 'olympiades-s1-bepc-15-01', 3, 'Faranah', false),
  ('olympiades-s1-bepc-15-01-4', 'olympiades-s1-bepc-15-01', 4, 'Nzérékoré', true),
  ('olympiades-s1-bepc-15-02-1', 'olympiades-s1-bepc-15-02', 1, 'à Bruxelles', false),
  ('olympiades-s1-bepc-15-02-2', 'olympiades-s1-bepc-15-02', 2, 'à Paris', false),
  ('olympiades-s1-bepc-15-02-3', 'olympiades-s1-bepc-15-02', 3, 'à Berlin', true),
  ('olympiades-s1-bepc-15-02-4', 'olympiades-s1-bepc-15-02', 4, 'à Londres', false),
  ('olympiades-s1-bepc-15-03-1', 'olympiades-s1-bepc-15-03', 1, 'la bauxite', true),
  ('olympiades-s1-bepc-15-03-2', 'olympiades-s1-bepc-15-03', 2, 'le café', false),
  ('olympiades-s1-bepc-15-03-3', 'olympiades-s1-bepc-15-03', 3, 'le thé', false),
  ('olympiades-s1-bepc-15-03-4', 'olympiades-s1-bepc-15-03', 4, 'le pétrole', false),
  ('olympiades-s1-bepc-15-04-1', 'olympiades-s1-bepc-15-04', 1, 'méditerranéen', false),
  ('olympiades-s1-bepc-15-04-2', 'olympiades-s1-bepc-15-04', 2, 'équatorial', false),
  ('olympiades-s1-bepc-15-04-3', 'olympiades-s1-bepc-15-04', 3, 'désertique', false),
  ('olympiades-s1-bepc-15-04-4', 'olympiades-s1-bepc-15-04', 4, 'tropical sec (soudanien)', true),
  ('olympiades-s1-bepc-15-05-1', 'olympiades-s1-bepc-15-05', 1, '1963', false),
  ('olympiades-s1-bepc-15-05-2', 'olympiades-s1-bepc-15-05', 2, '1945', true),
  ('olympiades-s1-bepc-15-05-3', 'olympiades-s1-bepc-15-05', 3, '1919', false),
  ('olympiades-s1-bepc-15-05-4', 'olympiades-s1-bepc-15-05', 4, '1958', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-16', null, 'Olympiades, semaine 16 : Mathématiques', 'QA', 'sub_math', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-16-01', 'olympiades-s1-bepc-16', 1, 60, 'Quelle est l’image de 2 par f(x) = 3x − 1 ?'),
  ('olympiades-s1-bepc-16-02', 'olympiades-s1-bepc-16', 2, 60, 'Quelle est la fraction irréductible égale à 12/18 ?'),
  ('olympiades-s1-bepc-16-03', 'olympiades-s1-bepc-16', 3, 60, 'Aire d’un triangle de base 10 cm et de hauteur 4 cm :'),
  ('olympiades-s1-bepc-16-04', 'olympiades-s1-bepc-16', 4, 60, 'Écriture scientifique de 4 500 :'),
  ('olympiades-s1-bepc-16-05', 'olympiades-s1-bepc-16', 5, 60, 'Si x = −2, combien vaut x² ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-16-01-1', 'olympiades-s1-bepc-16-01', 1, '5', true),
  ('olympiades-s1-bepc-16-01-2', 'olympiades-s1-bepc-16-01', 2, '6', false),
  ('olympiades-s1-bepc-16-01-3', 'olympiades-s1-bepc-16-01', 3, '7', false),
  ('olympiades-s1-bepc-16-01-4', 'olympiades-s1-bepc-16-01', 4, '1', false),
  ('olympiades-s1-bepc-16-02-1', 'olympiades-s1-bepc-16-02', 1, '2/3', true),
  ('olympiades-s1-bepc-16-02-2', 'olympiades-s1-bepc-16-02', 2, '4/6', false),
  ('olympiades-s1-bepc-16-02-3', 'olympiades-s1-bepc-16-02', 3, '3/2', false),
  ('olympiades-s1-bepc-16-02-4', 'olympiades-s1-bepc-16-02', 4, '6/9', false),
  ('olympiades-s1-bepc-16-03-1', 'olympiades-s1-bepc-16-03', 1, '40 cm²', false),
  ('olympiades-s1-bepc-16-03-2', 'olympiades-s1-bepc-16-03', 2, '14 cm²', false),
  ('olympiades-s1-bepc-16-03-3', 'olympiades-s1-bepc-16-03', 3, '20 cm²', true),
  ('olympiades-s1-bepc-16-03-4', 'olympiades-s1-bepc-16-03', 4, '10 cm²', false),
  ('olympiades-s1-bepc-16-04-1', 'olympiades-s1-bepc-16-04', 1, '4,5 × 10²', false),
  ('olympiades-s1-bepc-16-04-2', 'olympiades-s1-bepc-16-04', 2, '0,45 × 10⁴', false),
  ('olympiades-s1-bepc-16-04-3', 'olympiades-s1-bepc-16-04', 3, '4,5 × 10³', true),
  ('olympiades-s1-bepc-16-04-4', 'olympiades-s1-bepc-16-04', 4, '45 × 10²', false),
  ('olympiades-s1-bepc-16-05-1', 'olympiades-s1-bepc-16-05', 1, '2', false),
  ('olympiades-s1-bepc-16-05-2', 'olympiades-s1-bepc-16-05', 2, '−2', false),
  ('olympiades-s1-bepc-16-05-3', 'olympiades-s1-bepc-16-05', 3, '−4', false),
  ('olympiades-s1-bepc-16-05-4', 'olympiades-s1-bepc-16-05', 4, '4', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-17', null, 'Olympiades, semaine 17 : Français', 'QA', 'sub_fran', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-17-01', 'olympiades-s1-bepc-17', 1, 60, 'À quel temps est « il chantait » ?'),
  ('olympiades-s1-bepc-17-02', 'olympiades-s1-bepc-17', 2, 60, 'Dans quelle phrase « leur » est-il un pronom personnel ?'),
  ('olympiades-s1-bepc-17-03', 'olympiades-s1-bepc-17', 3, 60, 'Comment s’appelle un poème de quatorze vers ?'),
  ('olympiades-s1-bepc-17-04', 'olympiades-s1-bepc-17', 4, 60, 'Le contraire de « obscur » :'),
  ('olympiades-s1-bepc-17-05', 'olympiades-s1-bepc-17', 5, 60, '« Malgré la pluie, il est venu. » Cette phrase exprime :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-17-01-1', 'olympiades-s1-bepc-17-01', 1, 'au présent', false),
  ('olympiades-s1-bepc-17-01-2', 'olympiades-s1-bepc-17-01', 2, 'au plus-que-parfait', false),
  ('olympiades-s1-bepc-17-01-3', 'olympiades-s1-bepc-17-01', 3, 'à l’imparfait', true),
  ('olympiades-s1-bepc-17-01-4', 'olympiades-s1-bepc-17-01', 4, 'au passé simple', false),
  ('olympiades-s1-bepc-17-02-1', 'olympiades-s1-bepc-17-02', 1, 'Leurs cahiers sont neufs.', false),
  ('olympiades-s1-bepc-17-02-2', 'olympiades-s1-bepc-17-02', 2, 'C’est leur maison.', false),
  ('olympiades-s1-bepc-17-02-3', 'olympiades-s1-bepc-17-02', 3, 'Ce sont les leurs.', false),
  ('olympiades-s1-bepc-17-02-4', 'olympiades-s1-bepc-17-02', 4, 'Je leur parle.', true),
  ('olympiades-s1-bepc-17-03-1', 'olympiades-s1-bepc-17-03', 1, 'une ode', false),
  ('olympiades-s1-bepc-17-03-2', 'olympiades-s1-bepc-17-03', 2, 'un sonnet', true),
  ('olympiades-s1-bepc-17-03-3', 'olympiades-s1-bepc-17-03', 3, 'une fable', false),
  ('olympiades-s1-bepc-17-03-4', 'olympiades-s1-bepc-17-03', 4, 'une ballade', false),
  ('olympiades-s1-bepc-17-04-1', 'olympiades-s1-bepc-17-04', 1, 'noir', false),
  ('olympiades-s1-bepc-17-04-2', 'olympiades-s1-bepc-17-04', 2, 'clair', true),
  ('olympiades-s1-bepc-17-04-3', 'olympiades-s1-bepc-17-04', 3, 'flou', false),
  ('olympiades-s1-bepc-17-04-4', 'olympiades-s1-bepc-17-04', 4, 'sombre', false),
  ('olympiades-s1-bepc-17-05-1', 'olympiades-s1-bepc-17-05', 1, 'l’opposition', true),
  ('olympiades-s1-bepc-17-05-2', 'olympiades-s1-bepc-17-05', 2, 'le but', false),
  ('olympiades-s1-bepc-17-05-3', 'olympiades-s1-bepc-17-05', 3, 'le temps', false),
  ('olympiades-s1-bepc-17-05-4', 'olympiades-s1-bepc-17-05', 4, 'la cause', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-18', null, 'Olympiades, semaine 18 : Physique-Chimie', 'QA', 'sub_phys', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-18-01', 'olympiades-s1-bepc-18', 1, 60, 'Où le son ne se propage-t-il pas ?'),
  ('olympiades-s1-bepc-18-02', 'olympiades-s1-bepc-18', 2, 60, 'Quelle est la masse d’un objet de poids 50 N (g = 10 N/kg) ?'),
  ('olympiades-s1-bepc-18-03', 'olympiades-s1-bepc-18', 3, 60, 'Un atome est électriquement :'),
  ('olympiades-s1-bepc-18-04', 'olympiades-s1-bepc-18', 4, 60, 'Quelle est la formule du sel de cuisine (chlorure de sodium) ?'),
  ('olympiades-s1-bepc-18-05', 'olympiades-s1-bepc-18', 5, 60, 'Que donne la lumière blanche qui traverse un prisme ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-18-01-1', 'olympiades-s1-bepc-18-01', 1, 'dans l’eau', false),
  ('olympiades-s1-bepc-18-01-2', 'olympiades-s1-bepc-18-01', 2, 'dans le vide', true),
  ('olympiades-s1-bepc-18-01-3', 'olympiades-s1-bepc-18-01', 3, 'dans les solides', false),
  ('olympiades-s1-bepc-18-01-4', 'olympiades-s1-bepc-18-01', 4, 'dans l’air', false),
  ('olympiades-s1-bepc-18-02-1', 'olympiades-s1-bepc-18-02', 1, '500 kg', false),
  ('olympiades-s1-bepc-18-02-2', 'olympiades-s1-bepc-18-02', 2, '5 kg', true),
  ('olympiades-s1-bepc-18-02-3', 'olympiades-s1-bepc-18-02', 3, '50 kg', false),
  ('olympiades-s1-bepc-18-02-4', 'olympiades-s1-bepc-18-02', 4, '0,5 kg', false),
  ('olympiades-s1-bepc-18-03-1', 'olympiades-s1-bepc-18-03', 1, 'variable', false),
  ('olympiades-s1-bepc-18-03-2', 'olympiades-s1-bepc-18-03', 2, 'neutre', true),
  ('olympiades-s1-bepc-18-03-3', 'olympiades-s1-bepc-18-03', 3, 'positif', false),
  ('olympiades-s1-bepc-18-03-4', 'olympiades-s1-bepc-18-03', 4, 'négatif', false),
  ('olympiades-s1-bepc-18-04-1', 'olympiades-s1-bepc-18-04', 1, 'NaCl', true),
  ('olympiades-s1-bepc-18-04-2', 'olympiades-s1-bepc-18-04', 2, 'KCl', false),
  ('olympiades-s1-bepc-18-04-3', 'olympiades-s1-bepc-18-04', 3, 'NaOH', false),
  ('olympiades-s1-bepc-18-04-4', 'olympiades-s1-bepc-18-04', 4, 'HCl', false),
  ('olympiades-s1-bepc-18-05-1', 'olympiades-s1-bepc-18-05', 1, 'une lumière noire', false),
  ('olympiades-s1-bepc-18-05-2', 'olympiades-s1-bepc-18-05', 2, 'un spectre de couleurs', true),
  ('olympiades-s1-bepc-18-05-3', 'olympiades-s1-bepc-18-05', 3, 'une lumière rouge seulement', false),
  ('olympiades-s1-bepc-18-05-4', 'olympiades-s1-bepc-18-05', 4, 'rien du tout', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-19', null, 'Olympiades, semaine 19 : Biologie', 'QA', 'sub_biol', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-19-01', 'olympiades-s1-bepc-19', 1, 60, 'Quel est l’organe de la vue ?'),
  ('olympiades-s1-bepc-19-02', 'olympiades-s1-bepc-19', 2, 60, 'Le diabète correspond à un excès :'),
  ('olympiades-s1-bepc-19-03', 'olympiades-s1-bepc-19', 3, 60, 'Les plantes rejettent de la vapeur d’eau par :'),
  ('olympiades-s1-bepc-19-04', 'olympiades-s1-bepc-19', 4, 60, 'Le lait maternel protège le bébé grâce :'),
  ('olympiades-s1-bepc-19-05', 'olympiades-s1-bepc-19', 5, 60, 'Une chaîne alimentaire commence par :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-19-01-1', 'olympiades-s1-bepc-19-01', 1, 'l’oreille', false),
  ('olympiades-s1-bepc-19-01-2', 'olympiades-s1-bepc-19-01', 2, 'l’œil', true),
  ('olympiades-s1-bepc-19-01-3', 'olympiades-s1-bepc-19-01', 3, 'la langue', false),
  ('olympiades-s1-bepc-19-01-4', 'olympiades-s1-bepc-19-01', 4, 'la peau', false),
  ('olympiades-s1-bepc-19-02-1', 'olympiades-s1-bepc-19-02', 1, 'de fer dans le sang', false),
  ('olympiades-s1-bepc-19-02-2', 'olympiades-s1-bepc-19-02', 2, 'de sucre dans le sang', true),
  ('olympiades-s1-bepc-19-02-3', 'olympiades-s1-bepc-19-02', 3, 'de sel dans l’urine', false),
  ('olympiades-s1-bepc-19-02-4', 'olympiades-s1-bepc-19-02', 4, 'd’eau dans les poumons', false),
  ('olympiades-s1-bepc-19-03-1', 'olympiades-s1-bepc-19-03', 1, 'la fécondation', false),
  ('olympiades-s1-bepc-19-03-2', 'olympiades-s1-bepc-19-03', 2, 'la germination', false),
  ('olympiades-s1-bepc-19-03-3', 'olympiades-s1-bepc-19-03', 3, 'la pollinisation', false),
  ('olympiades-s1-bepc-19-03-4', 'olympiades-s1-bepc-19-03', 4, 'la transpiration', true),
  ('olympiades-s1-bepc-19-04-1', 'olympiades-s1-bepc-19-04', 1, 'à la chaleur', false),
  ('olympiades-s1-bepc-19-04-2', 'olympiades-s1-bepc-19-04', 2, 'au fer', false),
  ('olympiades-s1-bepc-19-04-3', 'olympiades-s1-bepc-19-04', 3, 'aux anticorps', true),
  ('olympiades-s1-bepc-19-04-4', 'olympiades-s1-bepc-19-04', 4, 'au sucre seulement', false),
  ('olympiades-s1-bepc-19-05-1', 'olympiades-s1-bepc-19-05', 1, 'un carnivore', false),
  ('olympiades-s1-bepc-19-05-2', 'olympiades-s1-bepc-19-05', 2, 'un végétal', true),
  ('olympiades-s1-bepc-19-05-3', 'olympiades-s1-bepc-19-05', 3, 'un décomposeur', false),
  ('olympiades-s1-bepc-19-05-4', 'olympiades-s1-bepc-19-05', 4, 'un herbivore', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bepc-20', null, 'Olympiades, semaine 20 : Histoire-Géographie', 'QA', 'sub_hist', 'lvl_10', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bepc-20-01', 'olympiades-s1-bepc-20', 1, 60, 'Quel est le continent le plus peuplé ?'),
  ('olympiades-s1-bepc-20-02', 'olympiades-s1-bepc-20', 2, 60, 'En quelle année la Guinée devient-elle membre de l’ONU ?'),
  ('olympiades-s1-bepc-20-03', 'olympiades-s1-bepc-20', 3, 60, 'Alfa Yaya Diallo fut roi :'),
  ('olympiades-s1-bepc-20-04', 'olympiades-s1-bepc-20', 4, 60, 'Quelle ligne imaginaire partage la Terre en deux hémisphères, nord et sud ?'),
  ('olympiades-s1-bepc-20-05', 'olympiades-s1-bepc-20', 5, 60, 'En Guinée, la saison des pluies va surtout :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bepc-20-01-1', 'olympiades-s1-bepc-20-01', 1, 'l’Europe', false),
  ('olympiades-s1-bepc-20-01-2', 'olympiades-s1-bepc-20-01', 2, 'l’Amérique', false),
  ('olympiades-s1-bepc-20-01-3', 'olympiades-s1-bepc-20-01', 3, 'l’Afrique', false),
  ('olympiades-s1-bepc-20-01-4', 'olympiades-s1-bepc-20-01', 4, 'l’Asie', true),
  ('olympiades-s1-bepc-20-02-1', 'olympiades-s1-bepc-20-02', 1, '1963', false),
  ('olympiades-s1-bepc-20-02-2', 'olympiades-s1-bepc-20-02', 2, '1958', true),
  ('olympiades-s1-bepc-20-02-3', 'olympiades-s1-bepc-20-02', 3, '1975', false),
  ('olympiades-s1-bepc-20-02-4', 'olympiades-s1-bepc-20-02', 4, '1960', false),
  ('olympiades-s1-bepc-20-03-1', 'olympiades-s1-bepc-20-03', 1, 'de Kindia', false),
  ('olympiades-s1-bepc-20-03-2', 'olympiades-s1-bepc-20-03', 2, 'de Boké', false),
  ('olympiades-s1-bepc-20-03-3', 'olympiades-s1-bepc-20-03', 3, 'de Kankan', false),
  ('olympiades-s1-bepc-20-03-4', 'olympiades-s1-bepc-20-03', 4, 'du Labé', true),
  ('olympiades-s1-bepc-20-04-1', 'olympiades-s1-bepc-20-04', 1, 'le cercle polaire', false),
  ('olympiades-s1-bepc-20-04-2', 'olympiades-s1-bepc-20-04', 2, 'le méridien de Greenwich', false),
  ('olympiades-s1-bepc-20-04-3', 'olympiades-s1-bepc-20-04', 3, 'l’équateur', true),
  ('olympiades-s1-bepc-20-04-4', 'olympiades-s1-bepc-20-04', 4, 'le tropique du Cancer', false),
  ('olympiades-s1-bepc-20-05-1', 'olympiades-s1-bepc-20-05', 1, 'de janvier à mars', false),
  ('olympiades-s1-bepc-20-05-2', 'olympiades-s1-bepc-20-05', 2, 'toute l’année au même rythme', false),
  ('olympiades-s1-bepc-20-05-3', 'olympiades-s1-bepc-20-05', 3, 'de décembre à février', false),
  ('olympiades-s1-bepc-20-05-4', 'olympiades-s1-bepc-20-05', 4, 'de mai-juin à octobre', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-01', null, 'Olympiades, semaine 1 : Mathématiques', 'QA', 'sub_math', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-01-01', 'olympiades-s1-bac-01', 1, 60, 'Quelle est la dérivée de f(x) = 5x² ?'),
  ('olympiades-s1-bac-01-02', 'olympiades-s1-bac-01', 2, 60, 'Que vaut ln(1) ?'),
  ('olympiades-s1-bac-01-03', 'olympiades-s1-bac-01', 3, 60, 'Résolvez 2x² − 8 = 0.'),
  ('olympiades-s1-bac-01-04', 'olympiades-s1-bac-01', 4, 60, 'Que vaut la limite de 1/x quand x tend vers +∞ ?'),
  ('olympiades-s1-bac-01-05', 'olympiades-s1-bac-01', 5, 60, 'Que vaut e⁰ ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-01-01-1', 'olympiades-s1-bac-01-01', 1, '5x', false),
  ('olympiades-s1-bac-01-01-2', 'olympiades-s1-bac-01-01', 2, '10x', true),
  ('olympiades-s1-bac-01-01-3', 'olympiades-s1-bac-01-01', 3, '10x²', false),
  ('olympiades-s1-bac-01-01-4', 'olympiades-s1-bac-01-01', 4, '2x', false),
  ('olympiades-s1-bac-01-02-1', 'olympiades-s1-bac-01-02', 1, 'il n’est pas défini', false),
  ('olympiades-s1-bac-01-02-2', 'olympiades-s1-bac-01-02', 2, '1', false),
  ('olympiades-s1-bac-01-02-3', 'olympiades-s1-bac-01-02', 3, 'e', false),
  ('olympiades-s1-bac-01-02-4', 'olympiades-s1-bac-01-02', 4, '0', true),
  ('olympiades-s1-bac-01-03-1', 'olympiades-s1-bac-01-03', 1, 'x = 4', false),
  ('olympiades-s1-bac-01-03-2', 'olympiades-s1-bac-01-03', 2, 'x = 2 ou x = −2', true),
  ('olympiades-s1-bac-01-03-3', 'olympiades-s1-bac-01-03', 3, 'x = 8', false),
  ('olympiades-s1-bac-01-03-4', 'olympiades-s1-bac-01-03', 4, 'il n’y a pas de solution', false),
  ('olympiades-s1-bac-01-04-1', 'olympiades-s1-bac-01-04', 1, '0', true),
  ('olympiades-s1-bac-01-04-2', 'olympiades-s1-bac-01-04', 2, '−∞', false),
  ('olympiades-s1-bac-01-04-3', 'olympiades-s1-bac-01-04', 3, '+∞', false),
  ('olympiades-s1-bac-01-04-4', 'olympiades-s1-bac-01-04', 4, '1', false),
  ('olympiades-s1-bac-01-05-1', 'olympiades-s1-bac-01-05', 1, 'e', false),
  ('olympiades-s1-bac-01-05-2', 'olympiades-s1-bac-01-05', 2, '−1', false),
  ('olympiades-s1-bac-01-05-3', 'olympiades-s1-bac-01-05', 3, '1', true),
  ('olympiades-s1-bac-01-05-4', 'olympiades-s1-bac-01-05', 4, '0', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-02', null, 'Olympiades, semaine 2 : Physique', 'QA', 'sub_phys', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-02-01', 'olympiades-s1-bac-02', 1, 60, 'Quelle est l’unité de la puissance ?'),
  ('olympiades-s1-bac-02-02', 'olympiades-s1-bac-02', 2, 60, 'L’énergie potentielle de pesanteur s’écrit :'),
  ('olympiades-s1-bac-02-03', 'olympiades-s1-bac-02', 3, 60, 'Quelle est la fréquence d’un signal de période 0,01 s ?'),
  ('olympiades-s1-bac-02-04', 'olympiades-s1-bac-02', 4, 60, 'Une lentille convergente est :'),
  ('olympiades-s1-bac-02-05', 'olympiades-s1-bac-02', 5, 60, 'L’accélération de la pesanteur sur Terre vaut environ :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-02-01-1', 'olympiades-s1-bac-02-01', 1, 'le joule', false),
  ('olympiades-s1-bac-02-01-2', 'olympiades-s1-bac-02-01', 2, 'le watt', true),
  ('olympiades-s1-bac-02-01-3', 'olympiades-s1-bac-02-01', 3, 'le newton', false),
  ('olympiades-s1-bac-02-01-4', 'olympiades-s1-bac-02-01', 4, 'le volt', false),
  ('olympiades-s1-bac-02-02-1', 'olympiades-s1-bac-02-02', 1, 'Ep = F·d', false),
  ('olympiades-s1-bac-02-02-2', 'olympiades-s1-bac-02-02', 2, 'Ep = m·g·h', true),
  ('olympiades-s1-bac-02-02-3', 'olympiades-s1-bac-02-02', 3, 'Ep = ½·m·v²', false),
  ('olympiades-s1-bac-02-02-4', 'olympiades-s1-bac-02-02', 4, 'Ep = m·a', false),
  ('olympiades-s1-bac-02-03-1', 'olympiades-s1-bac-02-03', 1, '1 000 Hz', false),
  ('olympiades-s1-bac-02-03-2', 'olympiades-s1-bac-02-03', 2, '10 Hz', false),
  ('olympiades-s1-bac-02-03-3', 'olympiades-s1-bac-02-03', 3, '100 Hz', true),
  ('olympiades-s1-bac-02-03-4', 'olympiades-s1-bac-02-03', 4, '0,01 Hz', false),
  ('olympiades-s1-bac-02-04-1', 'olympiades-s1-bac-02-04', 1, 'plus épaisse au centre', true),
  ('olympiades-s1-bac-02-04-2', 'olympiades-s1-bac-02-04', 2, 'opaque', false),
  ('olympiades-s1-bac-02-04-3', 'olympiades-s1-bac-02-04', 3, 'plus épaisse au bord', false),
  ('olympiades-s1-bac-02-04-4', 'olympiades-s1-bac-02-04', 4, 'plate', false),
  ('olympiades-s1-bac-02-05-1', 'olympiades-s1-bac-02-05', 1, '1 m/s²', false),
  ('olympiades-s1-bac-02-05-2', 'olympiades-s1-bac-02-05', 2, '9,8 m/s²', true),
  ('olympiades-s1-bac-02-05-3', 'olympiades-s1-bac-02-05', 3, '98 m/s²', false),
  ('olympiades-s1-bac-02-05-4', 'olympiades-s1-bac-02-05', 4, '0,98 m/s²', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-03', null, 'Olympiades, semaine 3 : Philosophie', 'QA', 'sub_philo', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-03-01', 'olympiades-s1-bac-03', 1, 60, 'Étymologiquement, « philosophie » signifie :'),
  ('olympiades-s1-bac-03-02', 'olympiades-s1-bac-03', 2, 60, '« L’homme est un loup pour l’homme » est une formule reprise par :'),
  ('olympiades-s1-bac-03-03', 'olympiades-s1-bac-03', 3, 60, 'Le doute méthodique est associé à :'),
  ('olympiades-s1-bac-03-04', 'olympiades-s1-bac-03', 4, 60, 'La morale étudie :'),
  ('olympiades-s1-bac-03-05', 'olympiades-s1-bac-03', 5, 60, '« Dieu est mort » est une formule de :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-03-01-1', 'olympiades-s1-bac-03-01', 1, 'étude des nombres', false),
  ('olympiades-s1-bac-03-01-2', 'olympiades-s1-bac-03-01', 2, 'science des dieux', false),
  ('olympiades-s1-bac-03-01-3', 'olympiades-s1-bac-03-01', 3, 'amour de la sagesse', true),
  ('olympiades-s1-bac-03-01-4', 'olympiades-s1-bac-03-01', 4, 'art de parler', false),
  ('olympiades-s1-bac-03-02-1', 'olympiades-s1-bac-03-02', 1, 'Kant', false),
  ('olympiades-s1-bac-03-02-2', 'olympiades-s1-bac-03-02', 2, 'Hobbes', true),
  ('olympiades-s1-bac-03-02-3', 'olympiades-s1-bac-03-02', 3, 'Locke', false),
  ('olympiades-s1-bac-03-02-4', 'olympiades-s1-bac-03-02', 4, 'Rousseau', false),
  ('olympiades-s1-bac-03-03-1', 'olympiades-s1-bac-03-03', 1, 'Hume', false),
  ('olympiades-s1-bac-03-03-2', 'olympiades-s1-bac-03-03', 2, 'Pascal', false),
  ('olympiades-s1-bac-03-03-3', 'olympiades-s1-bac-03-03', 3, 'Marx', false),
  ('olympiades-s1-bac-03-03-4', 'olympiades-s1-bac-03-03', 4, 'Descartes', true),
  ('olympiades-s1-bac-03-04-1', 'olympiades-s1-bac-03-04', 1, 'le bien et le mal', true),
  ('olympiades-s1-bac-03-04-2', 'olympiades-s1-bac-03-04', 2, 'les nombres', false),
  ('olympiades-s1-bac-03-04-3', 'olympiades-s1-bac-03-04', 3, 'les astres', false),
  ('olympiades-s1-bac-03-04-4', 'olympiades-s1-bac-03-04', 4, 'le beau seulement', false),
  ('olympiades-s1-bac-03-05-1', 'olympiades-s1-bac-03-05', 1, 'Spinoza', false),
  ('olympiades-s1-bac-03-05-2', 'olympiades-s1-bac-03-05', 2, 'Aristote', false),
  ('olympiades-s1-bac-03-05-3', 'olympiades-s1-bac-03-05', 3, 'Hegel', false),
  ('olympiades-s1-bac-03-05-4', 'olympiades-s1-bac-03-05', 4, 'Nietzsche', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-04', null, 'Olympiades, semaine 4 : Biologie', 'QA', 'sub_biol', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-04-01', 'olympiades-s1-bac-04', 1, 60, 'Quel est le support de l’information génétique ?'),
  ('olympiades-s1-bac-04-02', 'olympiades-s1-bac-04', 2, 60, 'Que produit la méiose ?'),
  ('olympiades-s1-bac-04-03', 'olympiades-s1-bac-04', 3, 60, 'Qui produit les anticorps ?'),
  ('olympiades-s1-bac-04-04', 'olympiades-s1-bac-04', 4, 60, 'La mitochondrie est le lieu de :'),
  ('olympiades-s1-bac-04-05', 'olympiades-s1-bac-04', 5, 60, 'Combien de chromosomes compte un gamète humain ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-04-01-1', 'olympiades-s1-bac-04-01', 1, 'l’ATP', false),
  ('olympiades-s1-bac-04-01-2', 'olympiades-s1-bac-04-01', 2, 'la kératine', false),
  ('olympiades-s1-bac-04-01-3', 'olympiades-s1-bac-04-01', 3, 'l’ADN', true),
  ('olympiades-s1-bac-04-01-4', 'olympiades-s1-bac-04-01', 4, 'le glucose', false),
  ('olympiades-s1-bac-04-02-1', 'olympiades-s1-bac-04-02', 1, 'des cellules de la peau', false),
  ('olympiades-s1-bac-04-02-2', 'olympiades-s1-bac-04-02', 2, 'des neurones', false),
  ('olympiades-s1-bac-04-02-3', 'olympiades-s1-bac-04-02', 3, 'des gamètes', true),
  ('olympiades-s1-bac-04-02-4', 'olympiades-s1-bac-04-02', 4, 'des globules rouges', false),
  ('olympiades-s1-bac-04-03-1', 'olympiades-s1-bac-04-03', 1, 'les globules rouges', false),
  ('olympiades-s1-bac-04-03-2', 'olympiades-s1-bac-04-03', 2, 'les lymphocytes B', true),
  ('olympiades-s1-bac-04-03-3', 'olympiades-s1-bac-04-03', 3, 'les plaquettes', false),
  ('olympiades-s1-bac-04-03-4', 'olympiades-s1-bac-04-03', 4, 'les neurones', false),
  ('olympiades-s1-bac-04-04-1', 'olympiades-s1-bac-04-04', 1, 'la digestion', false),
  ('olympiades-s1-bac-04-04-2', 'olympiades-s1-bac-04-04', 2, 'la respiration cellulaire', true),
  ('olympiades-s1-bac-04-04-3', 'olympiades-s1-bac-04-04', 3, 'la division cellulaire', false),
  ('olympiades-s1-bac-04-04-4', 'olympiades-s1-bac-04-04', 4, 'la photosynthèse', false),
  ('olympiades-s1-bac-04-05-1', 'olympiades-s1-bac-04-05', 1, '92', false),
  ('olympiades-s1-bac-04-05-2', 'olympiades-s1-bac-04-05', 2, '22', false),
  ('olympiades-s1-bac-04-05-3', 'olympiades-s1-bac-04-05', 3, '46', false),
  ('olympiades-s1-bac-04-05-4', 'olympiades-s1-bac-04-05', 4, '23', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-05', null, 'Olympiades, semaine 5 : Histoire-Géographie', 'QA', 'sub_hist', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-05-01', 'olympiades-s1-bac-05', 1, 60, 'La conférence de Bandung (1955) a réuni surtout des pays :'),
  ('olympiades-s1-bac-05-02', 'olympiades-s1-bac-05', 2, 60, 'La guerre froide oppose principalement :'),
  ('olympiades-s1-bac-05-03', 'olympiades-s1-bac-05', 3, 60, 'En quelle année le mur de Berlin tombe-t-il ?'),
  ('olympiades-s1-bac-05-04', 'olympiades-s1-bac-05', 4, 60, 'En quelle année la CEDEAO est-elle créée ?'),
  ('olympiades-s1-bac-05-05', 'olympiades-s1-bac-05', 5, 60, 'En quelle année Lansana Conté arrive-t-il au pouvoir ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-05-01-1', 'olympiades-s1-bac-05-01', 1, 'd’Europe', false),
  ('olympiades-s1-bac-05-01-2', 'olympiades-s1-bac-05-01', 2, 'd’Asie et d’Afrique', true),
  ('olympiades-s1-bac-05-01-3', 'olympiades-s1-bac-05-01', 3, 'd’Amérique', false),
  ('olympiades-s1-bac-05-01-4', 'olympiades-s1-bac-05-01', 4, 'd’Océanie', false),
  ('olympiades-s1-bac-05-02-1', 'olympiades-s1-bac-05-02', 1, 'le Royaume-Uni et l’Inde', false),
  ('olympiades-s1-bac-05-02-2', 'olympiades-s1-bac-05-02', 2, 'les États-Unis et l’URSS', true),
  ('olympiades-s1-bac-05-02-3', 'olympiades-s1-bac-05-02', 3, 'la France et l’Allemagne', false),
  ('olympiades-s1-bac-05-02-4', 'olympiades-s1-bac-05-02', 4, 'la Chine et le Japon', false),
  ('olympiades-s1-bac-05-03-1', 'olympiades-s1-bac-05-03', 1, '1991', false),
  ('olympiades-s1-bac-05-03-2', 'olympiades-s1-bac-05-03', 2, '1961', false),
  ('olympiades-s1-bac-05-03-3', 'olympiades-s1-bac-05-03', 3, '1975', false),
  ('olympiades-s1-bac-05-03-4', 'olympiades-s1-bac-05-03', 4, '1989', true),
  ('olympiades-s1-bac-05-04-1', 'olympiades-s1-bac-05-04', 1, '1990', false),
  ('olympiades-s1-bac-05-04-2', 'olympiades-s1-bac-05-04', 2, '2002', false),
  ('olympiades-s1-bac-05-04-3', 'olympiades-s1-bac-05-04', 3, '1963', false),
  ('olympiades-s1-bac-05-04-4', 'olympiades-s1-bac-05-04', 4, '1975', true),
  ('olympiades-s1-bac-05-05-1', 'olympiades-s1-bac-05-05', 1, '1958', false),
  ('olympiades-s1-bac-05-05-2', 'olympiades-s1-bac-05-05', 2, '1993', false),
  ('olympiades-s1-bac-05-05-3', 'olympiades-s1-bac-05-05', 3, '2008', false),
  ('olympiades-s1-bac-05-05-4', 'olympiades-s1-bac-05-05', 4, '1984', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-06', null, 'Olympiades, semaine 6 : Mathématiques', 'QA', 'sub_math', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-06-01', 'olympiades-s1-bac-06', 1, 60, 'Quelle est la dérivée de ln(x) ?'),
  ('olympiades-s1-bac-06-02', 'olympiades-s1-bac-06', 2, 60, 'Combien vaut 1 + 2 + 3 + … + 10 ?'),
  ('olympiades-s1-bac-06-03', 'olympiades-s1-bac-06', 3, 60, 'Quel est le discriminant de x² − 4x + 4 ?'),
  ('olympiades-s1-bac-06-04', 'olympiades-s1-bac-06', 4, 60, 'Quel est le conjugué de z = 2 − 3i ?'),
  ('olympiades-s1-bac-06-05', 'olympiades-s1-bac-06', 5, 60, 'De combien de façons peut-on ranger 3 objets distincts ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-06-01-1', 'olympiades-s1-bac-06-01', 1, 'x', false),
  ('olympiades-s1-bac-06-01-2', 'olympiades-s1-bac-06-01', 2, '1/x', true),
  ('olympiades-s1-bac-06-01-3', 'olympiades-s1-bac-06-01', 3, 'ln(x)/x', false),
  ('olympiades-s1-bac-06-01-4', 'olympiades-s1-bac-06-01', 4, 'eˣ', false),
  ('olympiades-s1-bac-06-02-1', 'olympiades-s1-bac-06-02', 1, '50', false),
  ('olympiades-s1-bac-06-02-2', 'olympiades-s1-bac-06-02', 2, '55', true),
  ('olympiades-s1-bac-06-02-3', 'olympiades-s1-bac-06-02', 3, '100', false),
  ('olympiades-s1-bac-06-02-4', 'olympiades-s1-bac-06-02', 4, '45', false),
  ('olympiades-s1-bac-06-03-1', 'olympiades-s1-bac-06-03', 1, '0', true),
  ('olympiades-s1-bac-06-03-2', 'olympiades-s1-bac-06-03', 2, '4', false),
  ('olympiades-s1-bac-06-03-3', 'olympiades-s1-bac-06-03', 3, '8', false),
  ('olympiades-s1-bac-06-03-4', 'olympiades-s1-bac-06-03', 4, '−4', false),
  ('olympiades-s1-bac-06-04-1', 'olympiades-s1-bac-06-04', 1, '−2 − 3i', false),
  ('olympiades-s1-bac-06-04-2', 'olympiades-s1-bac-06-04', 2, '3 − 2i', false),
  ('olympiades-s1-bac-06-04-3', 'olympiades-s1-bac-06-04', 3, '−2 + 3i', false),
  ('olympiades-s1-bac-06-04-4', 'olympiades-s1-bac-06-04', 4, '2 + 3i', true),
  ('olympiades-s1-bac-06-05-1', 'olympiades-s1-bac-06-05', 1, '6', true),
  ('olympiades-s1-bac-06-05-2', 'olympiades-s1-bac-06-05', 2, '3', false),
  ('olympiades-s1-bac-06-05-3', 'olympiades-s1-bac-06-05', 3, '9', false),
  ('olympiades-s1-bac-06-05-4', 'olympiades-s1-bac-06-05', 4, '27', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-07', null, 'Olympiades, semaine 7 : Physique', 'QA', 'sub_phys', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-07-01', 'olympiades-s1-bac-07', 1, 60, 'La quantité de mouvement s’écrit :'),
  ('olympiades-s1-bac-07-02', 'olympiades-s1-bac-07', 2, 60, 'Deux dipôles en série : la tension totale à leurs bornes est :'),
  ('olympiades-s1-bac-07-03', 'olympiades-s1-bac-07', 3, 60, 'Travail d’une force de 10 N sur 3 m, dans sa direction :'),
  ('olympiades-s1-bac-07-04', 'olympiades-s1-bac-07', 4, 60, 'La radioactivité α émet :'),
  ('olympiades-s1-bac-07-05', 'olympiades-s1-bac-07', 5, 60, 'Quelle est l’unité de la résistance électrique ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-07-01-1', 'olympiades-s1-bac-07-01', 1, 'p = ½·m·v²', false),
  ('olympiades-s1-bac-07-01-2', 'olympiades-s1-bac-07-01', 2, 'p = m / v', false),
  ('olympiades-s1-bac-07-01-3', 'olympiades-s1-bac-07-01', 3, 'p = m·v', true),
  ('olympiades-s1-bac-07-01-4', 'olympiades-s1-bac-07-01', 4, 'p = m·a', false),
  ('olympiades-s1-bac-07-02-1', 'olympiades-s1-bac-07-02', 1, 'nulle', false),
  ('olympiades-s1-bac-07-02-2', 'olympiades-s1-bac-07-02', 2, 'le produit des deux', false),
  ('olympiades-s1-bac-07-02-3', 'olympiades-s1-bac-07-02', 3, 'égale à la plus grande', false),
  ('olympiades-s1-bac-07-02-4', 'olympiades-s1-bac-07-02', 4, 'la somme des deux', true),
  ('olympiades-s1-bac-07-03-1', 'olympiades-s1-bac-07-03', 1, '3,3 J', false),
  ('olympiades-s1-bac-07-03-2', 'olympiades-s1-bac-07-03', 2, '300 J', false),
  ('olympiades-s1-bac-07-03-3', 'olympiades-s1-bac-07-03', 3, '13 J', false),
  ('olympiades-s1-bac-07-03-4', 'olympiades-s1-bac-07-03', 4, '30 J', true),
  ('olympiades-s1-bac-07-04-1', 'olympiades-s1-bac-07-04', 1, 'des électrons', false),
  ('olympiades-s1-bac-07-04-2', 'olympiades-s1-bac-07-04', 2, 'des photons seulement', false),
  ('olympiades-s1-bac-07-04-3', 'olympiades-s1-bac-07-04', 3, 'des neutrons seulement', false),
  ('olympiades-s1-bac-07-04-4', 'olympiades-s1-bac-07-04', 4, 'des noyaux d’hélium', true),
  ('olympiades-s1-bac-07-05-1', 'olympiades-s1-bac-07-05', 1, 'le volt', false),
  ('olympiades-s1-bac-07-05-2', 'olympiades-s1-bac-07-05', 2, 'l’ohm', true),
  ('olympiades-s1-bac-07-05-3', 'olympiades-s1-bac-07-05', 3, 'l’ampère', false),
  ('olympiades-s1-bac-07-05-4', 'olympiades-s1-bac-07-05', 4, 'le farad', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-08', null, 'Olympiades, semaine 8 : Philosophie', 'QA', 'sub_philo', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-08-01', 'olympiades-s1-bac-08', 1, 60, 'Pour Rousseau, l’homme naît :'),
  ('olympiades-s1-bac-08-02', 'olympiades-s1-bac-08', 2, 60, 'L’inconscient est un concept central chez :'),
  ('olympiades-s1-bac-08-03', 'olympiades-s1-bac-08', 3, 60, 'La logique étudie :'),
  ('olympiades-s1-bac-08-04', 'olympiades-s1-bac-08', 4, 60, '« La religion est l’opium du peuple » est une formule de :'),
  ('olympiades-s1-bac-08-05', 'olympiades-s1-bac-08', 5, 60, 'Pour l’empirisme, la connaissance vient :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-08-01-1', 'olympiades-s1-bac-08-01', 1, 'naturellement méchant', false),
  ('olympiades-s1-bac-08-01-2', 'olympiades-s1-bac-08-01', 2, 'naturellement bon', true),
  ('olympiades-s1-bac-08-01-3', 'olympiades-s1-bac-08-01', 3, 'déjà savant', false),
  ('olympiades-s1-bac-08-01-4', 'olympiades-s1-bac-08-01', 4, 'esclave par nature', false),
  ('olympiades-s1-bac-08-02-1', 'olympiades-s1-bac-08-02', 1, 'Freud', true),
  ('olympiades-s1-bac-08-02-2', 'olympiades-s1-bac-08-02', 2, 'Descartes', false),
  ('olympiades-s1-bac-08-02-3', 'olympiades-s1-bac-08-02', 3, 'Platon', false),
  ('olympiades-s1-bac-08-02-4', 'olympiades-s1-bac-08-02', 4, 'Sartre', false),
  ('olympiades-s1-bac-08-03-1', 'olympiades-s1-bac-08-03', 1, 'les règles du raisonnement juste', true),
  ('olympiades-s1-bac-08-03-2', 'olympiades-s1-bac-08-03', 2, 'les émotions', false),
  ('olympiades-s1-bac-08-03-3', 'olympiades-s1-bac-08-03', 3, 'l’histoire', false),
  ('olympiades-s1-bac-08-03-4', 'olympiades-s1-bac-08-03', 4, 'les sons', false),
  ('olympiades-s1-bac-08-04-1', 'olympiades-s1-bac-08-04', 1, 'Kant', false),
  ('olympiades-s1-bac-08-04-2', 'olympiades-s1-bac-08-04', 2, 'Marx', true),
  ('olympiades-s1-bac-08-04-3', 'olympiades-s1-bac-08-04', 3, 'Durkheim', false),
  ('olympiades-s1-bac-08-04-4', 'olympiades-s1-bac-08-04', 4, 'Pascal', false),
  ('olympiades-s1-bac-08-05-1', 'olympiades-s1-bac-08-05', 1, 'de la révélation', false),
  ('olympiades-s1-bac-08-05-2', 'olympiades-s1-bac-08-05', 2, 'de l’instinct', false),
  ('olympiades-s1-bac-08-05-3', 'olympiades-s1-bac-08-05', 3, 'de la raison seule', false),
  ('olympiades-s1-bac-08-05-4', 'olympiades-s1-bac-08-05', 4, 'de l’expérience', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-09', null, 'Olympiades, semaine 9 : Biologie', 'QA', 'sub_biol', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-09-01', 'olympiades-s1-bac-09', 1, 60, 'Que transmet le neurone ?'),
  ('olympiades-s1-bac-09-02', 'olympiades-s1-bac-09', 2, 60, 'Quelle hormone fait baisser la glycémie ?'),
  ('olympiades-s1-bac-09-03', 'olympiades-s1-bac-09', 3, 60, 'L’ARN messager est fabriqué lors de :'),
  ('olympiades-s1-bac-09-04', 'olympiades-s1-bac-09', 4, 60, 'Un allèle dominant s’exprime :'),
  ('olympiades-s1-bac-09-05', 'olympiades-s1-bac-09', 5, 60, 'La fécondation rétablit :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-09-01-1', 'olympiades-s1-bac-09-01', 1, 'le message nerveux', true),
  ('olympiades-s1-bac-09-01-2', 'olympiades-s1-bac-09-01', 2, 'le sang', false),
  ('olympiades-s1-bac-09-01-3', 'olympiades-s1-bac-09-01', 3, 'le dioxygène', false),
  ('olympiades-s1-bac-09-01-4', 'olympiades-s1-bac-09-01', 4, 'les sucres', false),
  ('olympiades-s1-bac-09-02-1', 'olympiades-s1-bac-09-02', 1, 'l’hémoglobine', false),
  ('olympiades-s1-bac-09-02-2', 'olympiades-s1-bac-09-02', 2, 'l’insuline', true),
  ('olympiades-s1-bac-09-02-3', 'olympiades-s1-bac-09-02', 3, 'la mélanine', false),
  ('olympiades-s1-bac-09-02-4', 'olympiades-s1-bac-09-02', 4, 'la kératine', false),
  ('olympiades-s1-bac-09-03-1', 'olympiades-s1-bac-09-03', 1, 'la réplication', false),
  ('olympiades-s1-bac-09-03-2', 'olympiades-s1-bac-09-03', 2, 'la mitose', false),
  ('olympiades-s1-bac-09-03-3', 'olympiades-s1-bac-09-03', 3, 'la traduction', false),
  ('olympiades-s1-bac-09-03-4', 'olympiades-s1-bac-09-03', 4, 'la transcription', true),
  ('olympiades-s1-bac-09-04-1', 'olympiades-s1-bac-09-04', 1, 'même à l’état hétérozygote', true),
  ('olympiades-s1-bac-09-04-2', 'olympiades-s1-bac-09-04', 2, 'jamais', false),
  ('olympiades-s1-bac-09-04-3', 'olympiades-s1-bac-09-04', 3, 'seulement chez les mâles', false),
  ('olympiades-s1-bac-09-04-4', 'olympiades-s1-bac-09-04', 4, 'seulement à l’état homozygote', false),
  ('olympiades-s1-bac-09-05-1', 'olympiades-s1-bac-09-05', 1, 'la méiose', false),
  ('olympiades-s1-bac-09-05-2', 'olympiades-s1-bac-09-05', 2, 'l’haploïdie', false),
  ('olympiades-s1-bac-09-05-3', 'olympiades-s1-bac-09-05', 3, 'une mutation', false),
  ('olympiades-s1-bac-09-05-4', 'olympiades-s1-bac-09-05', 4, 'la diploïdie', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-10', null, 'Olympiades, semaine 10 : Histoire-Géographie', 'QA', 'sub_hist', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-10-01', 'olympiades-s1-bac-10', 1, 60, 'Quelle année est restée « l’année de l’Afrique », celle de nombreuses indépendances ?'),
  ('olympiades-s1-bac-10-02', 'olympiades-s1-bac-10', 2, 60, 'Le canal de Suez relie :'),
  ('olympiades-s1-bac-10-03', 'olympiades-s1-bac-10', 3, 60, 'Où siège l’Union africaine ?'),
  ('olympiades-s1-bac-10-04', 'olympiades-s1-bac-10', 4, 60, 'En quelle année Nelson Mandela devient-il président de l’Afrique du Sud ?'),
  ('olympiades-s1-bac-10-05', 'olympiades-s1-bac-10', 5, 60, 'Que mesure le PIB ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-10-01-1', 'olympiades-s1-bac-10-01', 1, '1990', false),
  ('olympiades-s1-bac-10-01-2', 'olympiades-s1-bac-10-01', 2, '1945', false),
  ('olympiades-s1-bac-10-01-3', 'olympiades-s1-bac-10-01', 3, '1960', true),
  ('olympiades-s1-bac-10-01-4', 'olympiades-s1-bac-10-01', 4, '1975', false),
  ('olympiades-s1-bac-10-02-1', 'olympiades-s1-bac-10-02', 1, 'la mer Méditerranée et la mer Rouge', true),
  ('olympiades-s1-bac-10-02-2', 'olympiades-s1-bac-10-02', 2, 'l’océan Indien et l’Atlantique', false),
  ('olympiades-s1-bac-10-02-3', 'olympiades-s1-bac-10-02', 3, 'l’Atlantique et le Pacifique', false),
  ('olympiades-s1-bac-10-02-4', 'olympiades-s1-bac-10-02', 4, 'la mer Noire et la mer Caspienne', false),
  ('olympiades-s1-bac-10-03-1', 'olympiades-s1-bac-10-03', 1, 'à Dakar', false),
  ('olympiades-s1-bac-10-03-2', 'olympiades-s1-bac-10-03', 2, 'à Nairobi', false),
  ('olympiades-s1-bac-10-03-3', 'olympiades-s1-bac-10-03', 3, 'à Addis-Abeba', true),
  ('olympiades-s1-bac-10-03-4', 'olympiades-s1-bac-10-03', 4, 'à Abuja', false),
  ('olympiades-s1-bac-10-04-1', 'olympiades-s1-bac-10-04', 1, '1994', true),
  ('olympiades-s1-bac-10-04-2', 'olympiades-s1-bac-10-04', 2, '1999', false),
  ('olympiades-s1-bac-10-04-3', 'olympiades-s1-bac-10-04', 3, '1985', false),
  ('olympiades-s1-bac-10-04-4', 'olympiades-s1-bac-10-04', 4, '1990', false),
  ('olympiades-s1-bac-10-05-1', 'olympiades-s1-bac-10-05', 1, 'la superficie d’un pays', false),
  ('olympiades-s1-bac-10-05-2', 'olympiades-s1-bac-10-05', 2, 'le nombre d’écoles', false),
  ('olympiades-s1-bac-10-05-3', 'olympiades-s1-bac-10-05', 3, 'la population d’un pays', false),
  ('olympiades-s1-bac-10-05-4', 'olympiades-s1-bac-10-05', 4, 'la richesse produite dans un pays en un an', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-11', null, 'Olympiades, semaine 11 : Mathématiques', 'QA', 'sub_math', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-11-01', 'olympiades-s1-bac-11', 1, 60, 'Quelle est la dérivée de eˣ ?'),
  ('olympiades-s1-bac-11-02', 'olympiades-s1-bac-11', 2, 60, 'ln(a × b) est égal à :'),
  ('olympiades-s1-bac-11-03', 'olympiades-s1-bac-11', 3, 60, 'Une fonction dont la dérivée est positive sur un intervalle y est :'),
  ('olympiades-s1-bac-11-04', 'olympiades-s1-bac-11', 4, 60, 'Que vaut l’intégrale de 3 entre 0 et 2 ?'),
  ('olympiades-s1-bac-11-05', 'olympiades-s1-bac-11', 5, 60, 'Si P(A) = 0,3, que vaut la probabilité de l’événement contraire ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-11-01-1', 'olympiades-s1-bac-11-01', 1, 'x·eˣ', false),
  ('olympiades-s1-bac-11-01-2', 'olympiades-s1-bac-11-01', 2, 'eˣ', true),
  ('olympiades-s1-bac-11-01-3', 'olympiades-s1-bac-11-01', 3, 'ln(x)', false),
  ('olympiades-s1-bac-11-01-4', 'olympiades-s1-bac-11-01', 4, '1/x', false),
  ('olympiades-s1-bac-11-02-1', 'olympiades-s1-bac-11-02', 1, 'ln(a) × ln(b)', false),
  ('olympiades-s1-bac-11-02-2', 'olympiades-s1-bac-11-02', 2, 'ln(a) − ln(b)', false),
  ('olympiades-s1-bac-11-02-3', 'olympiades-s1-bac-11-02', 3, 'ln(a + b)', false),
  ('olympiades-s1-bac-11-02-4', 'olympiades-s1-bac-11-02', 4, 'ln(a) + ln(b)', true),
  ('olympiades-s1-bac-11-03-1', 'olympiades-s1-bac-11-03', 1, 'croissante', true),
  ('olympiades-s1-bac-11-03-2', 'olympiades-s1-bac-11-03', 2, 'constante', false),
  ('olympiades-s1-bac-11-03-3', 'olympiades-s1-bac-11-03', 3, 'nulle', false),
  ('olympiades-s1-bac-11-03-4', 'olympiades-s1-bac-11-03', 4, 'décroissante', false),
  ('olympiades-s1-bac-11-04-1', 'olympiades-s1-bac-11-04', 1, '9', false),
  ('olympiades-s1-bac-11-04-2', 'olympiades-s1-bac-11-04', 2, '3', false),
  ('olympiades-s1-bac-11-04-3', 'olympiades-s1-bac-11-04', 3, '2', false),
  ('olympiades-s1-bac-11-04-4', 'olympiades-s1-bac-11-04', 4, '6', true),
  ('olympiades-s1-bac-11-05-1', 'olympiades-s1-bac-11-05', 1, '0,3', false),
  ('olympiades-s1-bac-11-05-2', 'olympiades-s1-bac-11-05', 2, '0,7', true),
  ('olympiades-s1-bac-11-05-3', 'olympiades-s1-bac-11-05', 3, '1,3', false),
  ('olympiades-s1-bac-11-05-4', 'olympiades-s1-bac-11-05', 4, '0', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-12', null, 'Olympiades, semaine 12 : Physique', 'QA', 'sub_phys', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-12-01', 'olympiades-s1-bac-12', 1, 60, 'Un mouvement rectiligne uniforme a une accélération :'),
  ('olympiades-s1-bac-12-02', 'olympiades-s1-bac-12', 2, 60, 'Quelle relation lie longueur d’onde λ, célérité c et fréquence f ?'),
  ('olympiades-s1-bac-12-03', 'olympiades-s1-bac-12', 3, 60, 'En quelle unité s’exprime l’inductance d’une bobine ?'),
  ('olympiades-s1-bac-12-04', 'olympiades-s1-bac-12', 4, 60, 'Un objet de 4 kg soumis à une force résultante de 8 N a une accélération de :'),
  ('olympiades-s1-bac-12-05', 'olympiades-s1-bac-12', 5, 60, 'La demi-vie radioactive est le temps au bout duquel :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-12-01-1', 'olympiades-s1-bac-12-01', 1, 'constante non nulle', false),
  ('olympiades-s1-bac-12-01-2', 'olympiades-s1-bac-12-01', 2, 'croissante', false),
  ('olympiades-s1-bac-12-01-3', 'olympiades-s1-bac-12-01', 3, 'égale à g', false),
  ('olympiades-s1-bac-12-01-4', 'olympiades-s1-bac-12-01', 4, 'nulle', true),
  ('olympiades-s1-bac-12-02-1', 'olympiades-s1-bac-12-02', 1, 'λ = f / c', false),
  ('olympiades-s1-bac-12-02-2', 'olympiades-s1-bac-12-02', 2, 'λ = c + f', false),
  ('olympiades-s1-bac-12-02-3', 'olympiades-s1-bac-12-02', 3, 'λ = c × f', false),
  ('olympiades-s1-bac-12-02-4', 'olympiades-s1-bac-12-02', 4, 'λ = c / f', true),
  ('olympiades-s1-bac-12-03-1', 'olympiades-s1-bac-12-03', 1, 'le tesla', false),
  ('olympiades-s1-bac-12-03-2', 'olympiades-s1-bac-12-03', 2, 'le henry', true),
  ('olympiades-s1-bac-12-03-3', 'olympiades-s1-bac-12-03', 3, 'le weber', false),
  ('olympiades-s1-bac-12-03-4', 'olympiades-s1-bac-12-03', 4, 'le farad', false),
  ('olympiades-s1-bac-12-04-1', 'olympiades-s1-bac-12-04', 1, '32 m/s²', false),
  ('olympiades-s1-bac-12-04-2', 'olympiades-s1-bac-12-04', 2, '2 m/s²', true),
  ('olympiades-s1-bac-12-04-3', 'olympiades-s1-bac-12-04', 3, '0,5 m/s²', false),
  ('olympiades-s1-bac-12-04-4', 'olympiades-s1-bac-12-04', 4, '12 m/s²', false),
  ('olympiades-s1-bac-12-05-1', 'olympiades-s1-bac-12-05', 1, 'la moitié des noyaux s’est désintégrée', true),
  ('olympiades-s1-bac-12-05-2', 'olympiades-s1-bac-12-05', 2, 'aucun noyau ne s’est désintégré', false),
  ('olympiades-s1-bac-12-05-3', 'olympiades-s1-bac-12-05', 3, 'le quart des noyaux s’est désintégré', false),
  ('olympiades-s1-bac-12-05-4', 'olympiades-s1-bac-12-05', 4, 'tous les noyaux se sont désintégrés', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-13', null, 'Olympiades, semaine 13 : Philosophie', 'QA', 'sub_philo', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-13-01', 'olympiades-s1-bac-13', 1, 60, '« Le cœur a ses raisons que la raison ne connaît point » est de :'),
  ('olympiades-s1-bac-13-02', 'olympiades-s1-bac-13', 2, 60, 'La conscience morale permet de :'),
  ('olympiades-s1-bac-13-03', 'olympiades-s1-bac-13', 3, 60, 'Qui a écrit « L’Esprit des lois » ?'),
  ('olympiades-s1-bac-13-04', 'olympiades-s1-bac-13', 4, 60, 'Pour le rationalisme, la connaissance est surtout l’œuvre :'),
  ('olympiades-s1-bac-13-05', 'olympiades-s1-bac-13', 5, 60, 'Platon était le disciple de :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-13-01-1', 'olympiades-s1-bac-13-01', 1, 'Voltaire', false),
  ('olympiades-s1-bac-13-01-2', 'olympiades-s1-bac-13-01', 2, 'Montaigne', false),
  ('olympiades-s1-bac-13-01-3', 'olympiades-s1-bac-13-01', 3, 'Descartes', false),
  ('olympiades-s1-bac-13-01-4', 'olympiades-s1-bac-13-01', 4, 'Pascal', true),
  ('olympiades-s1-bac-13-02-1', 'olympiades-s1-bac-13-02', 1, 'mesurer le temps', false),
  ('olympiades-s1-bac-13-02-2', 'olympiades-s1-bac-13-02', 2, 'calculer vite', false),
  ('olympiades-s1-bac-13-02-3', 'olympiades-s1-bac-13-02', 3, 'mémoriser sans effort', false),
  ('olympiades-s1-bac-13-02-4', 'olympiades-s1-bac-13-02', 4, 'juger le bien et le mal de nos actes', true),
  ('olympiades-s1-bac-13-03-1', 'olympiades-s1-bac-13-03', 1, 'Rousseau', false),
  ('olympiades-s1-bac-13-03-2', 'olympiades-s1-bac-13-03', 2, 'Diderot', false),
  ('olympiades-s1-bac-13-03-3', 'olympiades-s1-bac-13-03', 3, 'Montesquieu', true),
  ('olympiades-s1-bac-13-03-4', 'olympiades-s1-bac-13-03', 4, 'Voltaire', false),
  ('olympiades-s1-bac-13-04-1', 'olympiades-s1-bac-13-04', 1, 'de l’habitude', false),
  ('olympiades-s1-bac-13-04-2', 'olympiades-s1-bac-13-04', 2, 'des sens', false),
  ('olympiades-s1-bac-13-04-3', 'olympiades-s1-bac-13-04', 3, 'de la raison', true),
  ('olympiades-s1-bac-13-04-4', 'olympiades-s1-bac-13-04', 4, 'de la foi', false),
  ('olympiades-s1-bac-13-05-1', 'olympiades-s1-bac-13-05', 1, 'Aristote', false),
  ('olympiades-s1-bac-13-05-2', 'olympiades-s1-bac-13-05', 2, 'Socrate', true),
  ('olympiades-s1-bac-13-05-3', 'olympiades-s1-bac-13-05', 3, 'Épicure', false),
  ('olympiades-s1-bac-13-05-4', 'olympiades-s1-bac-13-05', 4, 'Pythagore', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-14', null, 'Olympiades, semaine 14 : Biologie', 'QA', 'sub_biol', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-14-01', 'olympiades-s1-bac-14', 1, 60, 'Qu’est-ce qu’une synapse ?'),
  ('olympiades-s1-bac-14-02', 'olympiades-s1-bac-14', 2, 60, 'Les ribosomes assurent :'),
  ('olympiades-s1-bac-14-03', 'olympiades-s1-bac-14', 3, 60, 'Le VIH infecte surtout :'),
  ('olympiades-s1-bac-14-04', 'olympiades-s1-bac-14', 4, 60, 'Que donne une mitose ?'),
  ('olympiades-s1-bac-14-05', 'olympiades-s1-bac-14', 5, 60, 'Une mutation est :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-14-01-1', 'olympiades-s1-bac-14-01', 1, 'un muscle', false),
  ('olympiades-s1-bac-14-01-2', 'olympiades-s1-bac-14-01', 2, 'une glande', false),
  ('olympiades-s1-bac-14-01-3', 'olympiades-s1-bac-14-01', 3, 'un os', false),
  ('olympiades-s1-bac-14-01-4', 'olympiades-s1-bac-14-01', 4, 'la zone de communication entre deux neurones', true),
  ('olympiades-s1-bac-14-02-1', 'olympiades-s1-bac-14-02', 1, 'la photosynthèse', false),
  ('olympiades-s1-bac-14-02-2', 'olympiades-s1-bac-14-02', 2, 'la respiration', false),
  ('olympiades-s1-bac-14-02-3', 'olympiades-s1-bac-14-02', 3, 'le stockage de l’eau', false),
  ('olympiades-s1-bac-14-02-4', 'olympiades-s1-bac-14-02', 4, 'la synthèse des protéines', true),
  ('olympiades-s1-bac-14-03-1', 'olympiades-s1-bac-14-03', 1, 'les lymphocytes T4', true),
  ('olympiades-s1-bac-14-03-2', 'olympiades-s1-bac-14-03', 2, 'les globules rouges', false),
  ('olympiades-s1-bac-14-03-3', 'olympiades-s1-bac-14-03', 3, 'les neurones', false),
  ('olympiades-s1-bac-14-03-4', 'olympiades-s1-bac-14-03', 4, 'les cellules osseuses', false),
  ('olympiades-s1-bac-14-04-1', 'olympiades-s1-bac-14-04', 1, 'des gamètes', false),
  ('olympiades-s1-bac-14-04-2', 'olympiades-s1-bac-14-04', 2, 'quatre cellules différentes', false),
  ('olympiades-s1-bac-14-04-3', 'olympiades-s1-bac-14-04', 3, 'deux cellules identiques', true),
  ('olympiades-s1-bac-14-04-4', 'olympiades-s1-bac-14-04', 4, 'une seule cellule', false),
  ('olympiades-s1-bac-14-05-1', 'olympiades-s1-bac-14-05', 1, 'une modification de l’ADN', true),
  ('olympiades-s1-bac-14-05-2', 'olympiades-s1-bac-14-05', 2, 'une hormone', false),
  ('olympiades-s1-bac-14-05-3', 'olympiades-s1-bac-14-05', 3, 'une maladie contagieuse', false),
  ('olympiades-s1-bac-14-05-4', 'olympiades-s1-bac-14-05', 4, 'un vaccin', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-15', null, 'Olympiades, semaine 15 : Histoire-Géographie', 'QA', 'sub_hist', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-15-01', 'olympiades-s1-bac-15', 1, 60, 'La Première Guerre mondiale a duré de :'),
  ('olympiades-s1-bac-15-02', 'olympiades-s1-bac-15', 2, 60, 'Où le fleuve Sénégal prend-il sa source ?'),
  ('olympiades-s1-bac-15-03', 'olympiades-s1-bac-15', 3, 60, 'L’indice de développement humain (IDH) combine la santé, l’éducation et :'),
  ('olympiades-s1-bac-15-04', 'olympiades-s1-bac-15', 4, 60, 'Kwame Nkrumah a conduit à l’indépendance :'),
  ('olympiades-s1-bac-15-05', 'olympiades-s1-bac-15', 5, 60, 'Les accords d’Évian (1962) ont mis fin à la guerre :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-15-01-1', 'olympiades-s1-bac-15-01', 1, '1870 à 1871', false),
  ('olympiades-s1-bac-15-01-2', 'olympiades-s1-bac-15-01', 2, '1950 à 1953', false),
  ('olympiades-s1-bac-15-01-3', 'olympiades-s1-bac-15-01', 3, '1939 à 1945', false),
  ('olympiades-s1-bac-15-01-4', 'olympiades-s1-bac-15-01', 4, '1914 à 1918', true),
  ('olympiades-s1-bac-15-02-1', 'olympiades-s1-bac-15-02', 1, 'en Mauritanie', false),
  ('olympiades-s1-bac-15-02-2', 'olympiades-s1-bac-15-02', 2, 'au Sénégal', false),
  ('olympiades-s1-bac-15-02-3', 'olympiades-s1-bac-15-02', 3, 'dans le Fouta-Djalon', true),
  ('olympiades-s1-bac-15-02-4', 'olympiades-s1-bac-15-02', 4, 'au Mali', false),
  ('olympiades-s1-bac-15-03-1', 'olympiades-s1-bac-15-03', 1, 'l’altitude', false),
  ('olympiades-s1-bac-15-03-2', 'olympiades-s1-bac-15-03', 2, 'le revenu', true),
  ('olympiades-s1-bac-15-03-3', 'olympiades-s1-bac-15-03', 3, 'le climat', false),
  ('olympiades-s1-bac-15-03-4', 'olympiades-s1-bac-15-03', 4, 'la superficie', false),
  ('olympiades-s1-bac-15-04-1', 'olympiades-s1-bac-15-04', 1, 'le Ghana', true),
  ('olympiades-s1-bac-15-04-2', 'olympiades-s1-bac-15-04', 2, 'le Nigeria', false),
  ('olympiades-s1-bac-15-04-3', 'olympiades-s1-bac-15-04', 3, 'le Sénégal', false),
  ('olympiades-s1-bac-15-04-4', 'olympiades-s1-bac-15-04', 4, 'le Kenya', false),
  ('olympiades-s1-bac-15-05-1', 'olympiades-s1-bac-15-05', 1, 'de Corée', false),
  ('olympiades-s1-bac-15-05-2', 'olympiades-s1-bac-15-05', 2, 'du Vietnam', false),
  ('olympiades-s1-bac-15-05-3', 'olympiades-s1-bac-15-05', 3, 'd’Indochine', false),
  ('olympiades-s1-bac-15-05-4', 'olympiades-s1-bac-15-05', 4, 'd’Algérie', true)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-16', null, 'Olympiades, semaine 16 : Mathématiques', 'QA', 'sub_math', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-16-01', 'olympiades-s1-bac-16', 1, 60, 'Une primitive de cos(x) :'),
  ('olympiades-s1-bac-16-02', 'olympiades-s1-bac-16', 2, 60, 'Que vaut e^(ln 5) ?'),
  ('olympiades-s1-bac-16-03', 'olympiades-s1-bac-16', 3, 60, 'Combien de façons de choisir 2 éléments parmi 4 ?'),
  ('olympiades-s1-bac-16-04', 'olympiades-s1-bac-16', 4, 60, 'Que vaut la limite de ln(x) quand x tend vers 0 par valeurs positives ?'),
  ('olympiades-s1-bac-16-05', 'olympiades-s1-bac-16', 5, 60, 'Que vaut i² ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-16-01-1', 'olympiades-s1-bac-16-01', 1, '−sin(x)', false),
  ('olympiades-s1-bac-16-01-2', 'olympiades-s1-bac-16-01', 2, 'cos(x)', false),
  ('olympiades-s1-bac-16-01-3', 'olympiades-s1-bac-16-01', 3, 'sin(x)', true),
  ('olympiades-s1-bac-16-01-4', 'olympiades-s1-bac-16-01', 4, '−cos(x)', false),
  ('olympiades-s1-bac-16-02-1', 'olympiades-s1-bac-16-02', 1, 'e⁵', false),
  ('olympiades-s1-bac-16-02-2', 'olympiades-s1-bac-16-02', 2, '1', false),
  ('olympiades-s1-bac-16-02-3', 'olympiades-s1-bac-16-02', 3, 'ln 5', false),
  ('olympiades-s1-bac-16-02-4', 'olympiades-s1-bac-16-02', 4, '5', true),
  ('olympiades-s1-bac-16-03-1', 'olympiades-s1-bac-16-03', 1, '12', false),
  ('olympiades-s1-bac-16-03-2', 'olympiades-s1-bac-16-03', 2, '8', false),
  ('olympiades-s1-bac-16-03-3', 'olympiades-s1-bac-16-03', 3, '4', false),
  ('olympiades-s1-bac-16-03-4', 'olympiades-s1-bac-16-03', 4, '6', true),
  ('olympiades-s1-bac-16-04-1', 'olympiades-s1-bac-16-04', 1, '0', false),
  ('olympiades-s1-bac-16-04-2', 'olympiades-s1-bac-16-04', 2, '+∞', false),
  ('olympiades-s1-bac-16-04-3', 'olympiades-s1-bac-16-04', 3, '1', false),
  ('olympiades-s1-bac-16-04-4', 'olympiades-s1-bac-16-04', 4, '−∞', true),
  ('olympiades-s1-bac-16-05-1', 'olympiades-s1-bac-16-05', 1, '0', false),
  ('olympiades-s1-bac-16-05-2', 'olympiades-s1-bac-16-05', 2, '1', false),
  ('olympiades-s1-bac-16-05-3', 'olympiades-s1-bac-16-05', 3, '−1', true),
  ('olympiades-s1-bac-16-05-4', 'olympiades-s1-bac-16-05', 4, 'i', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-17', null, 'Olympiades, semaine 17 : Physique', 'QA', 'sub_phys', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-17-01', 'olympiades-s1-bac-17', 1, 60, 'L’énergie d’un photon s’écrit :'),
  ('olympiades-s1-bac-17-02', 'olympiades-s1-bac-17', 2, 60, 'La relation E = m·c² est associée à :'),
  ('olympiades-s1-bac-17-03', 'olympiades-s1-bac-17', 3, 60, 'Un champ magnétique se mesure en :'),
  ('olympiades-s1-bac-17-04', 'olympiades-s1-bac-17', 4, 60, 'La constante de temps d’un circuit RC vaut :'),
  ('olympiades-s1-bac-17-05', 'olympiades-s1-bac-17', 5, 60, 'Un satellite en orbite circulaire autour de la Terre est soumis surtout à :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-17-01-1', 'olympiades-s1-bac-17-01', 1, 'E = q·U', false),
  ('olympiades-s1-bac-17-01-2', 'olympiades-s1-bac-17-01', 2, 'E = h·ν', true),
  ('olympiades-s1-bac-17-01-3', 'olympiades-s1-bac-17-01', 3, 'E = m·c', false),
  ('olympiades-s1-bac-17-01-4', 'olympiades-s1-bac-17-01', 4, 'E = ½·m·v²', false),
  ('olympiades-s1-bac-17-02-1', 'olympiades-s1-bac-17-02', 1, 'Newton', false),
  ('olympiades-s1-bac-17-02-2', 'olympiades-s1-bac-17-02', 2, 'Einstein', true),
  ('olympiades-s1-bac-17-02-3', 'olympiades-s1-bac-17-02', 3, 'Ohm', false),
  ('olympiades-s1-bac-17-02-4', 'olympiades-s1-bac-17-02', 4, 'Faraday', false),
  ('olympiades-s1-bac-17-03-1', 'olympiades-s1-bac-17-03', 1, 'ohms', false),
  ('olympiades-s1-bac-17-03-2', 'olympiades-s1-bac-17-03', 2, 'coulombs', false),
  ('olympiades-s1-bac-17-03-3', 'olympiades-s1-bac-17-03', 3, 'teslas', true),
  ('olympiades-s1-bac-17-03-4', 'olympiades-s1-bac-17-03', 4, 'volts', false),
  ('olympiades-s1-bac-17-04-1', 'olympiades-s1-bac-17-04', 1, 'C / R', false),
  ('olympiades-s1-bac-17-04-2', 'olympiades-s1-bac-17-04', 2, 'R + C', false),
  ('olympiades-s1-bac-17-04-3', 'olympiades-s1-bac-17-04', 3, 'R / C', false),
  ('olympiades-s1-bac-17-04-4', 'olympiades-s1-bac-17-04', 4, 'R × C', true),
  ('olympiades-s1-bac-17-05-1', 'olympiades-s1-bac-17-05', 1, 'aucune force', false),
  ('olympiades-s1-bac-17-05-2', 'olympiades-s1-bac-17-05', 2, 'l’attraction de la Terre', true),
  ('olympiades-s1-bac-17-05-3', 'olympiades-s1-bac-17-05', 3, 'la poussée de l’air', false),
  ('olympiades-s1-bac-17-05-4', 'olympiades-s1-bac-17-05', 4, 'la force de son moteur', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-18', null, 'Olympiades, semaine 18 : Philosophie', 'QA', 'sub_philo', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-18-01', 'olympiades-s1-bac-18', 1, 60, 'Un syllogisme est :'),
  ('olympiades-s1-bac-18-02', 'olympiades-s1-bac-18', 2, 60, '« Je sais que je ne sais rien » est attribué à :'),
  ('olympiades-s1-bac-18-03', 'olympiades-s1-bac-18', 3, 60, 'L’existentialisme est associé à :'),
  ('olympiades-s1-bac-18-04', 'olympiades-s1-bac-18', 4, 60, 'Chez Kant, la question « Que puis-je savoir ? » relève :'),
  ('olympiades-s1-bac-18-05', 'olympiades-s1-bac-18', 5, 60, 'Au sens politique, la liberté est surtout garantie par :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-18-01-1', 'olympiades-s1-bac-18-01', 1, 'un raisonnement à deux prémisses et une conclusion', true),
  ('olympiades-s1-bac-18-01-2', 'olympiades-s1-bac-18-01', 2, 'une loi physique', false),
  ('olympiades-s1-bac-18-01-3', 'olympiades-s1-bac-18-01', 3, 'un poème', false),
  ('olympiades-s1-bac-18-01-4', 'olympiades-s1-bac-18-01', 4, 'une figure de style', false),
  ('olympiades-s1-bac-18-02-1', 'olympiades-s1-bac-18-02', 1, 'Hegel', false),
  ('olympiades-s1-bac-18-02-2', 'olympiades-s1-bac-18-02', 2, 'Bergson', false),
  ('olympiades-s1-bac-18-02-3', 'olympiades-s1-bac-18-02', 3, 'Socrate', true),
  ('olympiades-s1-bac-18-02-4', 'olympiades-s1-bac-18-02', 4, 'Kant', false),
  ('olympiades-s1-bac-18-03-1', 'olympiades-s1-bac-18-03', 1, 'Leibniz', false),
  ('olympiades-s1-bac-18-03-2', 'olympiades-s1-bac-18-03', 2, 'Thomas d’Aquin', false),
  ('olympiades-s1-bac-18-03-3', 'olympiades-s1-bac-18-03', 3, 'Spinoza', false),
  ('olympiades-s1-bac-18-03-4', 'olympiades-s1-bac-18-03', 4, 'Sartre', true),
  ('olympiades-s1-bac-18-04-1', 'olympiades-s1-bac-18-04', 1, 'de la religion', false),
  ('olympiades-s1-bac-18-04-2', 'olympiades-s1-bac-18-04', 2, 'de la politique', false),
  ('olympiades-s1-bac-18-04-3', 'olympiades-s1-bac-18-04', 3, 'de la morale', false),
  ('olympiades-s1-bac-18-04-4', 'olympiades-s1-bac-18-04', 4, 'de la connaissance', true),
  ('olympiades-s1-bac-18-05-1', 'olympiades-s1-bac-18-05', 1, 'l’absence de lois', false),
  ('olympiades-s1-bac-18-05-2', 'olympiades-s1-bac-18-05', 2, 'la force', false),
  ('olympiades-s1-bac-18-05-3', 'olympiades-s1-bac-18-05', 3, 'les lois', true),
  ('olympiades-s1-bac-18-05-4', 'olympiades-s1-bac-18-05', 4, 'le hasard', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-19', null, 'Olympiades, semaine 19 : Biologie', 'QA', 'sub_biol', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-19-01', 'olympiades-s1-bac-19', 1, 60, 'La testostérone est produite principalement par :'),
  ('olympiades-s1-bac-19-02', 'olympiades-s1-bac-19', 2, 60, 'L’immunité acquise par la vaccination est :'),
  ('olympiades-s1-bac-19-03', 'olympiades-s1-bac-19', 3, 60, 'Un codon est formé de :'),
  ('olympiades-s1-bac-19-04', 'olympiades-s1-bac-19', 4, 60, 'Quelle hormone déclenche l’ovulation ?'),
  ('olympiades-s1-bac-19-05', 'olympiades-s1-bac-19', 5, 60, 'Les plaquettes interviennent dans :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-19-01-1', 'olympiades-s1-bac-19-01', 1, 'le foie', false),
  ('olympiades-s1-bac-19-01-2', 'olympiades-s1-bac-19-01', 2, 'les reins', false),
  ('olympiades-s1-bac-19-01-3', 'olympiades-s1-bac-19-01', 3, 'les ovaires', false),
  ('olympiades-s1-bac-19-01-4', 'olympiades-s1-bac-19-01', 4, 'les testicules', true),
  ('olympiades-s1-bac-19-02-1', 'olympiades-s1-bac-19-02', 1, 'spécifique', true),
  ('olympiades-s1-bac-19-02-2', 'olympiades-s1-bac-19-02', 2, 'sans mémoire', false),
  ('olympiades-s1-bac-19-02-3', 'olympiades-s1-bac-19-02', 3, 'la même pour toutes les maladies', false),
  ('olympiades-s1-bac-19-02-4', 'olympiades-s1-bac-19-02', 4, 'héréditaire', false),
  ('olympiades-s1-bac-19-03-1', 'olympiades-s1-bac-19-03', 1, 'trois nucléotides', true),
  ('olympiades-s1-bac-19-03-2', 'olympiades-s1-bac-19-03', 2, 'un acide aminé', false),
  ('olympiades-s1-bac-19-03-3', 'olympiades-s1-bac-19-03', 3, 'deux nucléotides', false),
  ('olympiades-s1-bac-19-03-4', 'olympiades-s1-bac-19-03', 4, 'quatre nucléotides', false),
  ('olympiades-s1-bac-19-04-1', 'olympiades-s1-bac-19-04', 1, 'la LH', true),
  ('olympiades-s1-bac-19-04-2', 'olympiades-s1-bac-19-04', 2, 'l’insuline', false),
  ('olympiades-s1-bac-19-04-3', 'olympiades-s1-bac-19-04', 3, 'la thyroxine', false),
  ('olympiades-s1-bac-19-04-4', 'olympiades-s1-bac-19-04', 4, 'la mélatonine', false),
  ('olympiades-s1-bac-19-05-1', 'olympiades-s1-bac-19-05', 1, 'la coagulation du sang', true),
  ('olympiades-s1-bac-19-05-2', 'olympiades-s1-bac-19-05', 2, 'la respiration', false),
  ('olympiades-s1-bac-19-05-3', 'olympiades-s1-bac-19-05', 3, 'la digestion', false),
  ('olympiades-s1-bac-19-05-4', 'olympiades-s1-bac-19-05', 4, 'la vision', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility, examen, duree_minutes) values ('olympiades-s1-bac-20', null, 'Olympiades, semaine 20 : Histoire-Géographie', 'QA', 'sub_hist', 'lvl_terminale', 'HIDDEN', 'PRIVATE', null, null) on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('olympiades-s1-bac-20-01', 'olympiades-s1-bac-20', 1, 60, 'Où la Charte des Nations unies a-t-elle été signée ?'),
  ('olympiades-s1-bac-20-02', 'olympiades-s1-bac-20', 2, 60, 'Quelle est la ville la plus peuplée de Guinée ?'),
  ('olympiades-s1-bac-20-03', 'olympiades-s1-bac-20', 3, 60, 'La mondialisation désigne :'),
  ('olympiades-s1-bac-20-04', 'olympiades-s1-bac-20', 4, 60, 'Quelle est la langue officielle de la Guinée ?'),
  ('olympiades-s1-bac-20-05', 'olympiades-s1-bac-20', 5, 60, 'Le relief de la Basse-Guinée est surtout :')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('olympiades-s1-bac-20-01-1', 'olympiades-s1-bac-20-01', 1, 'à Paris', false),
  ('olympiades-s1-bac-20-01-2', 'olympiades-s1-bac-20-01', 2, 'à Genève', false),
  ('olympiades-s1-bac-20-01-3', 'olympiades-s1-bac-20-01', 3, 'à San Francisco', true),
  ('olympiades-s1-bac-20-01-4', 'olympiades-s1-bac-20-01', 4, 'à New York', false),
  ('olympiades-s1-bac-20-02-1', 'olympiades-s1-bac-20-02', 1, 'Conakry', true),
  ('olympiades-s1-bac-20-02-2', 'olympiades-s1-bac-20-02', 2, 'Nzérékoré', false),
  ('olympiades-s1-bac-20-02-3', 'olympiades-s1-bac-20-02', 3, 'Kankan', false),
  ('olympiades-s1-bac-20-02-4', 'olympiades-s1-bac-20-02', 4, 'Kindia', false),
  ('olympiades-s1-bac-20-03-1', 'olympiades-s1-bac-20-03', 1, 'l’intensification des échanges à l’échelle mondiale', true),
  ('olympiades-s1-bac-20-03-2', 'olympiades-s1-bac-20-03', 2, 'la fin du commerce', false),
  ('olympiades-s1-bac-20-03-3', 'olympiades-s1-bac-20-03', 3, 'le retour à l’autarcie', false),
  ('olympiades-s1-bac-20-03-4', 'olympiades-s1-bac-20-03', 4, 'la fermeture des frontières', false),
  ('olympiades-s1-bac-20-04-1', 'olympiades-s1-bac-20-04', 1, 'le portugais', false),
  ('olympiades-s1-bac-20-04-2', 'olympiades-s1-bac-20-04', 2, 'l’arabe', false),
  ('olympiades-s1-bac-20-04-3', 'olympiades-s1-bac-20-04', 3, 'l’anglais', false),
  ('olympiades-s1-bac-20-04-4', 'olympiades-s1-bac-20-04', 4, 'le français', true),
  ('olympiades-s1-bac-20-05-1', 'olympiades-s1-bac-20-05', 1, 'une haute montagne', false),
  ('olympiades-s1-bac-20-05-2', 'olympiades-s1-bac-20-05', 2, 'un désert', false),
  ('olympiades-s1-bac-20-05-3', 'olympiades-s1-bac-20-05', 3, 'une plaine côtière', true),
  ('olympiades-s1-bac-20-05-4', 'olympiades-s1-bac-20-05', 4, 'un plateau enneigé', false)
on conflict (id) do nothing;

insert into olympiades_epreuves (saison_id, semaine, examen, quiz_id) values
  ('saison-1', '2027-01-11', 'BEPC', 'olympiades-s1-bepc-01'),
  ('saison-1', '2027-01-18', 'BEPC', 'olympiades-s1-bepc-02'),
  ('saison-1', '2027-01-25', 'BEPC', 'olympiades-s1-bepc-03'),
  ('saison-1', '2027-02-01', 'BEPC', 'olympiades-s1-bepc-04'),
  ('saison-1', '2027-02-08', 'BEPC', 'olympiades-s1-bepc-05'),
  ('saison-1', '2027-02-15', 'BEPC', 'olympiades-s1-bepc-06'),
  ('saison-1', '2027-02-22', 'BEPC', 'olympiades-s1-bepc-07'),
  ('saison-1', '2027-03-01', 'BEPC', 'olympiades-s1-bepc-08'),
  ('saison-1', '2027-03-08', 'BEPC', 'olympiades-s1-bepc-09'),
  ('saison-1', '2027-03-15', 'BEPC', 'olympiades-s1-bepc-10'),
  ('saison-1', '2027-03-22', 'BEPC', 'olympiades-s1-bepc-11'),
  ('saison-1', '2027-03-29', 'BEPC', 'olympiades-s1-bepc-12'),
  ('saison-1', '2027-04-05', 'BEPC', 'olympiades-s1-bepc-13'),
  ('saison-1', '2027-04-12', 'BEPC', 'olympiades-s1-bepc-14'),
  ('saison-1', '2027-04-19', 'BEPC', 'olympiades-s1-bepc-15'),
  ('saison-1', '2027-04-26', 'BEPC', 'olympiades-s1-bepc-16'),
  ('saison-1', '2027-05-03', 'BEPC', 'olympiades-s1-bepc-17'),
  ('saison-1', '2027-05-10', 'BEPC', 'olympiades-s1-bepc-18'),
  ('saison-1', '2027-05-17', 'BEPC', 'olympiades-s1-bepc-19'),
  ('saison-1', '2027-05-24', 'BEPC', 'olympiades-s1-bepc-20'),
  ('saison-1', '2027-01-11', 'BAC', 'olympiades-s1-bac-01'),
  ('saison-1', '2027-01-18', 'BAC', 'olympiades-s1-bac-02'),
  ('saison-1', '2027-01-25', 'BAC', 'olympiades-s1-bac-03'),
  ('saison-1', '2027-02-01', 'BAC', 'olympiades-s1-bac-04'),
  ('saison-1', '2027-02-08', 'BAC', 'olympiades-s1-bac-05'),
  ('saison-1', '2027-02-15', 'BAC', 'olympiades-s1-bac-06'),
  ('saison-1', '2027-02-22', 'BAC', 'olympiades-s1-bac-07'),
  ('saison-1', '2027-03-01', 'BAC', 'olympiades-s1-bac-08'),
  ('saison-1', '2027-03-08', 'BAC', 'olympiades-s1-bac-09'),
  ('saison-1', '2027-03-15', 'BAC', 'olympiades-s1-bac-10'),
  ('saison-1', '2027-03-22', 'BAC', 'olympiades-s1-bac-11'),
  ('saison-1', '2027-03-29', 'BAC', 'olympiades-s1-bac-12'),
  ('saison-1', '2027-04-05', 'BAC', 'olympiades-s1-bac-13'),
  ('saison-1', '2027-04-12', 'BAC', 'olympiades-s1-bac-14'),
  ('saison-1', '2027-04-19', 'BAC', 'olympiades-s1-bac-15'),
  ('saison-1', '2027-04-26', 'BAC', 'olympiades-s1-bac-16'),
  ('saison-1', '2027-05-03', 'BAC', 'olympiades-s1-bac-17'),
  ('saison-1', '2027-05-10', 'BAC', 'olympiades-s1-bac-18'),
  ('saison-1', '2027-05-17', 'BAC', 'olympiades-s1-bac-19'),
  ('saison-1', '2027-05-24', 'BAC', 'olympiades-s1-bac-20')
on conflict (saison_id, semaine, examen) do nothing;

commit;


-- ---------------------------------------------------------------------
-- 0099_la_question_du_jour.sql
-- ---------------------------------------------------------------------

-- =============================================================================
-- 0099 — La question du jour (20/12)
-- =============================================================================
--
-- Une micro-action de dix secondes sur l'accueil de l'élève : une question,
-- une réponse d'un geste, chaque jour. Elle compte dans la série de la
-- semaine (pas dans l'objectif, ni dans les points : le barème reste
-- 100 / 80 / 100 / 200).
--
-- La question vient des quiz publiés et publics du niveau de l'élève, hors
-- examens blancs et hors épreuves des Olympiades : apprendre une réponse
-- d'entraînement ne fausse rien. Elle est tirée par le jour (md5), donc la
-- même pour tous les élèves d'un niveau, et rien n'est stocké pour la
-- choisir.
--
-- La réponse est corrigée par `corriger_etape`, qui n'inscrit rien dans le
-- quiz : la question du jour ne « grille » pas le quiz d'où elle vient.
-- =============================================================================

begin;

create table if not exists questions_du_jour (
  user_id     uuid not null references profiles (id) on delete cascade,
  jour        date not null,
  step_id     text not null references quiz_steps (id) on delete cascade,
  juste       boolean not null,
  repondu_le  timestamptz not null default now(),
  primary key (user_id, jour)
);

-- Aucune politique : seul le serveur écrit la réponse, sinon on la choisirait.
alter table questions_du_jour enable row level security;

comment on table questions_du_jour is
  'La réponse d''un élève à la question du jour (0099) : une par jour. '
  'Elle compte dans la série de la semaine.';

create or replace function question_du_jour(p_niveau text, p_jour date)
  returns table (
    step_id text,
    quiz_id text,
    quiz_titre text,
    question text,
    kind text,
    reponses jsonb
  )
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  with candidates as (
    select s.id, s.quiz_id, q.title, s.question, q.kind
      from quiz_steps s
      join quizzes q on q.id = s.quiz_id
     where q.status = 'PUBLISHED'
       and q.visibility = 'PUBLIC'
       and q.examen is null
       and q.kind in ('QA', 'TF')
       and not exists (select 1 from olympiades_epreuves e where e.quiz_id = q.id)
       and (
         p_niveau is null
         or q.level_ids = ''
         or (',' || q.level_ids || ',') like ('%,' || p_niveau || ',%')
       )
  )
  select c.id,
         c.quiz_id,
         c.title,
         c.question,
         c.kind,
         (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'libelle', a.libelle)
                                    order by a.position), '[]'::jsonb)
            from quiz_answers a
           where a.step_id = c.id)
    from candidates c
   order by md5(c.id || p_jour::text)
   limit 1;
$$;

revoke all on function question_du_jour(text, date) from public;
revoke all on function question_du_jour(text, date) from anon;
revoke all on function question_du_jour(text, date) from authenticated;

commit;


-- ---------------------------------------------------------------------
-- 0100_deux_questions_apres_la_seance.sql
-- ---------------------------------------------------------------------

-- =============================================================================
-- 0100 — Deux questions juste après la séance (20/12)
-- =============================================================================
--
-- Une micro-action : l'élève sort d'une séance, l'accueil lui pose deux
-- questions pour retenir ce qu'il vient d'entendre. Elles viennent du quiz
-- rattaché au cours en direct (0063) ; sans lui, de quiz publiés de la même
-- matière, tirés par la séance (md5), hors examens blancs et épreuves.
--
-- La correction passe par `corriger_etape`, qui n'inscrit rien : aucun quiz
-- n'est « grillé » par ces deux questions.
-- =============================================================================

begin;

create or replace function questions_apres_seance(
  p_quiz text,
  p_matiere text,
  p_graine text
)
  returns table (step_id text, question text, kind text, reponses jsonb)
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  with candidates as (
    select s.id, s.question, q.kind, s.position, q.id as quiz_id
      from quiz_steps s
      join quizzes q on q.id = s.quiz_id
     where q.status = 'PUBLISHED'
       and q.examen is null
       and q.kind in ('QA', 'TF')
       and not exists (select 1 from olympiades_epreuves e where e.quiz_id = q.id)
       and (
         (p_quiz is not null and q.id = p_quiz)
         or (p_quiz is null and q.visibility = 'PUBLIC' and q.subject_id = p_matiere)
       )
  )
  select c.id,
         c.question,
         c.kind,
         (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'libelle', a.libelle)
                                    order by a.position), '[]'::jsonb)
            from quiz_answers a
           where a.step_id = c.id)
    from candidates c
   order by case when p_quiz is not null then lpad(c.position::text, 4, '0') else md5(c.id || p_graine) end
   limit 2;
$$;

revoke all on function questions_apres_seance(text, text, text) from public;
revoke all on function questions_apres_seance(text, text, text) from anon;
revoke all on function questions_apres_seance(text, text, text) from authenticated;

commit;


-- ---------------------------------------------------------------------
-- 0101_l_eleve_choisit_les_olympiades.sql
-- ---------------------------------------------------------------------

-- =============================================================================
-- 0101 — L'élève choisit de participer aux Olympiades (20/12)
-- =============================================================================
--
-- Demande du propriétaire : les Olympiades ne sont plus un onglet de l'élève.
-- Une fenêtre s'ouvre à la connexion, dans les sept jours qui précèdent le
-- début de la saison, et pose la question une seule fois : participez-vous ?
-- La réponse est gardée ici, donc elle vaut sur tous ses appareils.
--
-- Seuls les élèves inscrits forment les équipes : le relais de 8 sur 10 se
-- compte parmi eux, et non parmi toute une classe qui n'a pas choisi de
-- courir.
-- =============================================================================

begin;

create table if not exists olympiades_participants (
  saison_id   text not null references olympiades_saisons (id) on delete cascade,
  user_id     uuid not null references profiles (id) on delete cascade,
  inscrit     boolean not null,
  repondu_le  timestamptz not null default now(),
  primary key (saison_id, user_id)
);

-- Aucune politique : seul le serveur écrit, au nom de l'élève connecté.
alter table olympiades_participants enable row level security;

comment on table olympiades_participants is
  'La réponse d''un élève à « Participez-vous aux Olympiades ? » (0101), une '
  'par saison. Seuls les inscrits forment les équipes.';

commit;


-- ---------------------------------------------------------------------
-- 0102_les_questions_du_jour_du_proprietaire.sql
-- ---------------------------------------------------------------------

-- =============================================================================
-- 0102 — Les questions du jour du propriétaire (20/12)
-- =============================================================================
--
-- 90 questions fournies par le propriétaire (Afrique, humanité, espace, santé),
-- avec leur explication. Les 60 premières, mélangées, forment la réserve des
-- questions du jour : trois par jour, en fenêtre, l'une après l'autre, chacune
-- suivie de son explication. Une bonne réponse rapporte 10 points, la
-- première fois seulement pour une question donnée.
--
-- Les 30 suivantes deviennent trois quiz publiés de dix questions.
--
-- Tiré de shared/contenus/questions-du-jour.json par questions_du_jour.py.
-- =============================================================================

begin;

create table if not exists banque_du_jour (
  id           text primary key,
  rang         integer not null unique check (rang >= 1),
  question     text not null,
  reponses     jsonb not null,
  juste        text not null,
  explication  text not null
);

alter table banque_du_jour enable row level security;

comment on table banque_du_jour is
  'La réserve des questions du jour (0102). La bonne réponse ne sort qu''après '
  'la réponse de l''élève, par le Worker.';

create table if not exists reponses_du_jour (
  user_id      uuid not null references profiles (id) on delete cascade,
  jour         date not null,
  question_id  text not null references banque_du_jour (id) on delete cascade,
  juste        boolean not null,
  repondu_le   timestamptz not null default now(),
  primary key (user_id, jour, question_id)
);

alter table reponses_du_jour enable row level security;

comment on table reponses_du_jour is
  'Les réponses aux questions du jour (0102), trois par jour au plus. Elles '
  'comptent dans la série de la semaine.';

insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-30', 1, 'Le choléra se transmet surtout par :', '[{"id": "qdj-30-a", "libelle": "Une poignée de main au soleil"}, {"id": "qdj-30-b", "libelle": "L’eau ou les aliments souillés par une bactérie"}, {"id": "qdj-30-c", "libelle": "Le bruit"}]'::jsonb, 'qdj-30-b', 'La bactérie Vibrio cholerae provoque une forte diarrhée, et le corps perd son eau très vite. L’eau potable, les latrines et les sels de réhydratation sauvent des vies.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-10', 2, 'Qu’est-ce que le microbiote intestinal ?', '[{"id": "qdj-10-a", "libelle": "Une maladie de l’estomac"}, {"id": "qdj-10-b", "libelle": "Les milliards de petits êtres vivants qui habitent nos intestins"}, {"id": "qdj-10-c", "libelle": "Une sorte de vitamine"}]'::jsonb, 'qdj-10-b', 'La plupart de ces microbes sont utiles. Ils aident à digérer, fabriquent certaines vitamines et entraînent les défenses du corps.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-21', 3, 'Quel est le plus long fleuve d’Afrique ?', '[{"id": "qdj-21-a", "libelle": "Le Nil"}, {"id": "qdj-21-b", "libelle": "Le Congo"}, {"id": "qdj-21-c", "libelle": "Le Niger"}]'::jsonb, 'qdj-21-a', 'Le Nil mesure environ 6 650 km et traverse onze pays avant de se jeter dans la Méditerranée. La civilisation égyptienne est née sur ses rives.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-47', 4, 'Quel écrivain guinéen a écrit « L’Enfant noir » ?', '[{"id": "qdj-47-a", "libelle": "Camara Laye"}, {"id": "qdj-47-b", "libelle": "Chinua Achebe"}, {"id": "qdj-47-c", "libelle": "Léopold Sédar Senghor"}]'::jsonb, 'qdj-47-a', 'Publié en 1953, ce livre raconte son enfance à Kouroussa, en Haute-Guinée. C’est l’un des romans africains les plus lus dans le monde.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-41', 5, 'En 1896, à Adoua, l’Éthiopie de l’empereur Ménélik II a vaincu l’armée :', '[{"id": "qdj-41-a", "libelle": "De la France"}, {"id": "qdj-41-b", "libelle": "De l’Italie"}, {"id": "qdj-41-c", "libelle": "Du Portugal"}]'::jsonb, 'qdj-41-b', 'Cette victoire a permis à l’Éthiopie de rester indépendante pendant que presque toute l’Afrique était colonisée. Elle a donné de l’espoir à tout le continent.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-14', 6, 'Les antibiotiques agissent contre :', '[{"id": "qdj-14-a", "libelle": "Les virus, comme la grippe"}, {"id": "qdj-14-b", "libelle": "Toutes les maladies"}, {"id": "qdj-14-c", "libelle": "Les bactéries"}]'::jsonb, 'qdj-14-c', 'Les antibiotiques ne font rien contre les virus du rhume ou de la grippe. En prendre sans besoin rend les bactéries résistantes, et le médicament ne marche plus le jour où il est nécessaire.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-53', 7, 'Quel est l’animal terrestre le plus rapide ?', '[{"id": "qdj-53-a", "libelle": "Le lion"}, {"id": "qdj-53-b", "libelle": "Le guépard"}, {"id": "qdj-53-c", "libelle": "La gazelle"}]'::jsonb, 'qdj-53-b', 'Le guépard, qui vit en Afrique, peut dépasser 100 km/h sur une courte distance. Il s’épuise vite et doit attraper sa proie en quelques secondes.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-27', 8, 'À quoi sert la mélanine, qui donne sa couleur à la peau ?', '[{"id": "qdj-27-a", "libelle": "À protéger la peau des rayons du soleil"}, {"id": "qdj-27-b", "libelle": "À digérer les aliments"}, {"id": "qdj-27-c", "libelle": "À respirer"}]'::jsonb, 'qdj-27-a', 'Plus la peau contient de mélanine, plus elle est foncée et mieux elle résiste aux rayons ultraviolets. La peau foncée est une adaptation au fort soleil d’Afrique.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-43', 9, '« Lucy », l’un des fossiles les plus célèbres du monde, a été découverte :', '[{"id": "qdj-43-a", "libelle": "En Éthiopie"}, {"id": "qdj-43-b", "libelle": "En France"}, {"id": "qdj-43-c", "libelle": "En Chine"}]'::jsonb, 'qdj-43-a', 'Lucy a été trouvée en 1974 et elle a environ 3,2 millions d’années. Ses os montrent que nos lointains parents marchaient déjà debout sur deux jambes.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-51', 10, 'Il y a combien de temps l’écriture est-elle apparue ?', '[{"id": "qdj-51-a", "libelle": "Environ 500 ans"}, {"id": "qdj-51-b", "libelle": "Environ 5 000 ans"}, {"id": "qdj-51-c", "libelle": "Environ 500 000 ans"}]'::jsonb, 'qdj-51-b', 'Les premières écritures sont nées en Mésopotamie et en Égypte. Avant, et longtemps après, le savoir se transmettait par la parole, comme le font les griots.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-04', 11, 'Combien de pays compte l’Afrique ?', '[{"id": "qdj-04-a", "libelle": "48"}, {"id": "qdj-04-b", "libelle": "54"}, {"id": "qdj-04-c", "libelle": "60"}]'::jsonb, 'qdj-04-b', 'L’Afrique compte 54 États reconnus par les Nations unies. C’est le continent qui a le plus de pays.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-38', 12, 'Wole Soyinka est le premier Africain à avoir reçu :', '[{"id": "qdj-38-a", "libelle": "Le prix Nobel de littérature"}, {"id": "qdj-38-b", "libelle": "Une médaille d’or olympique"}, {"id": "qdj-38-c", "libelle": "Le Ballon d’or"}]'::jsonb, 'qdj-38-a', 'Cet écrivain nigérian, auteur de pièces de théâtre, de poèmes et de romans, a reçu le prix Nobel en 1986.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-59', 13, 'Que faut-il faire en premier en cas de petite brûlure ?', '[{"id": "qdj-59-a", "libelle": "Mettre du dentifrice"}, {"id": "qdj-59-b", "libelle": "Mettre de l’huile"}, {"id": "qdj-59-c", "libelle": "Faire couler de l’eau fraîche dessus pendant au moins dix minutes"}]'::jsonb, 'qdj-59-c', 'L’eau fraîche arrête la chaleur qui continue d’abîmer la peau. Le dentifrice, l’huile ou le beurre gardent la chaleur et peuvent infecter la plaie. Une brûlure grande ou profonde se montre au centre de santé.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-40', 14, 'Lequel de ces aliments apporte au corps de bonnes bactéries vivantes ?', '[{"id": "qdj-40-a", "libelle": "Le lait caillé ou le yaourt"}, {"id": "qdj-40-b", "libelle": "Le soda"}, {"id": "qdj-40-c", "libelle": "Les bonbons"}]'::jsonb, 'qdj-40-a', 'Le lait caillé est fermenté : de bonnes bactéries rendent le lait acide et épais. Beaucoup d’aliments africains sont préparés par fermentation.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-13', 15, 'Quelle est la plus haute montagne d’Afrique ?', '[{"id": "qdj-13-a", "libelle": "Le mont Kenya"}, {"id": "qdj-13-b", "libelle": "Le Kilimandjaro"}, {"id": "qdj-13-c", "libelle": "Le mont Cameroun"}]'::jsonb, 'qdj-13-b', 'Le Kilimandjaro, en Tanzanie, culmine à 5 895 mètres. Son sommet porte de la neige alors qu’il se trouve près de l’équateur.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-22', 16, 'Depuis combien de temps notre espèce, Homo sapiens, existe-t-elle ?', '[{"id": "qdj-22-a", "libelle": "Environ 6 000 ans"}, {"id": "qdj-22-b", "libelle": "Environ 300 000 ans"}, {"id": "qdj-22-c", "libelle": "Environ 65 millions d’années"}]'::jsonb, 'qdj-22-b', 'Les plus anciens fossiles connus d’Homo sapiens ont été trouvés à Djebel Irhoud, au Maroc. La Terre, elle, a environ 4,5 milliards d’années : l’humain est arrivé très tard.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-55', 17, 'Qui était Imhotep ?', '[{"id": "qdj-55-a", "libelle": "Un soldat romain"}, {"id": "qdj-55-b", "libelle": "Un roi du Ghana"}, {"id": "qdj-55-c", "libelle": "L’architecte de la première grande pyramide de pierre d’Égypte"}]'::jsonb, 'qdj-55-c', 'Vers 2650 avant notre ère, Imhotep a conçu la pyramide à degrés de Djéser, à Saqqarah. Les Égyptiens l’ont ensuite honoré aussi comme un grand guérisseur.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-50', 18, 'Le Dr Jean-Jacques Muyembe, de la RD Congo, est connu pour ses travaux sur quelle maladie ?', '[{"id": "qdj-50-a", "libelle": "Ebola"}, {"id": "qdj-50-b", "libelle": "Le diabète"}, {"id": "qdj-50-c", "libelle": "Les caries"}]'::jsonb, 'qdj-50-a', 'Il a fait partie des premiers scientifiques à étudier l’épidémie d’Ebola de 1976, puis il a contribué à mettre au point un traitement qui sauve des vies. La science faite en Afrique a résolu un problème africain.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-57', 19, 'Le Ghanéen Kofi Annan a été :', '[{"id": "qdj-57-a", "libelle": "Secrétaire général des Nations unies"}, {"id": "qdj-57-b", "libelle": "Champion du monde de boxe"}, {"id": "qdj-57-c", "libelle": "Empereur du Mali"}]'::jsonb, 'qdj-57-a', 'Il a dirigé l’ONU de 1997 à 2006 et reçu le prix Nobel de la paix en 2001.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-03', 20, 'Comment attrape-t-on le paludisme ?', '[{"id": "qdj-03-a", "libelle": "Par la piqûre d’un moustique infecté"}, {"id": "qdj-03-b", "libelle": "Par l’air frais de la nuit"}, {"id": "qdj-03-c", "libelle": "En mangeant trop de mangues"}]'::jsonb, 'qdj-03-a', 'Le paludisme est causé par un parasite, le Plasmodium, transmis par le moustique anophèle femelle. Dormir sous une moustiquaire imprégnée et supprimer les eaux stagnantes protègent toute la famille.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-33', 21, 'Quel pays possède les plus grandes réserves de bauxite au monde ?', '[{"id": "qdj-33-a", "libelle": "La Guinée"}, {"id": "qdj-33-b", "libelle": "Le Japon"}, {"id": "qdj-33-c", "libelle": "La France"}]'::jsonb, 'qdj-33-a', 'La bauxite est la roche rouge qui sert à fabriquer l’aluminium des casseroles, des avions et des canettes. Connaître les richesses de son pays, c’est aussi savoir les défendre.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-09', 22, 'Qui était Kwame Nkrumah ?', '[{"id": "qdj-09-a", "libelle": "Le premier président du Ghana"}, {"id": "qdj-09-b", "libelle": "Un roi zoulou"}, {"id": "qdj-09-c", "libelle": "Un explorateur portugais"}]'::jsonb, 'qdj-09-a', 'Nkrumah a conduit le Ghana à l’indépendance en 1957. Il défendait le panafricanisme, c’est-à-dire l’unité des peuples africains.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-44', 23, 'Combien d’années Nelson Mandela a-t-il passées en prison ?', '[{"id": "qdj-44-a", "libelle": "7 ans"}, {"id": "qdj-44-b", "libelle": "17 ans"}, {"id": "qdj-44-c", "libelle": "27 ans"}]'::jsonb, 'qdj-44-c', 'Mandela a été emprisonné pour avoir combattu l’apartheid, le système de séparation raciale en Afrique du Sud. Libéré en 1990, il est devenu en 1994 le premier président noir du pays. Il a choisi la réconciliation plutôt que la vengeance.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-48', 24, 'Quel est le plus grand pays d’Afrique par la superficie ?', '[{"id": "qdj-48-a", "libelle": "L’Algérie"}, {"id": "qdj-48-b", "libelle": "Le Nigeria"}, {"id": "qdj-48-c", "libelle": "Le Sénégal"}]'::jsonb, 'qdj-48-a', 'L’Algérie couvre environ 2,4 millions de km², soit près de dix fois la Guinée. Une grande partie de son territoire est dans le Sahara.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-34', 25, 'À quoi sert un vaccin ?', '[{"id": "qdj-34-a", "libelle": "À guérir tout de suite une maladie déjà grave"}, {"id": "qdj-34-b", "libelle": "À apprendre au corps à se défendre avant la maladie"}, {"id": "qdj-34-c", "libelle": "À donner de la force aux muscles"}]'::jsonb, 'qdj-34-b', 'Le vaccin montre au corps un microbe affaibli ou un morceau de microbe, et le corps apprend à le reconnaître. Grâce à la vaccination, la variole a disparu de la planète en 1980.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-26', 26, 'Miriam Makeba, surnommée « Mama Africa », était :', '[{"id": "qdj-26-a", "libelle": "Une reine d’Angola"}, {"id": "qdj-26-b", "libelle": "Une chanteuse sud-africaine qui a combattu l’apartheid"}, {"id": "qdj-26-c", "libelle": "Une astronaute"}]'::jsonb, 'qdj-26-b', 'Ses chansons ont fait connaître au monde l’injustice de l’apartheid. Chassée de son pays, elle a vécu de nombreuses années en Guinée.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-28', 27, 'Aux XVe et XVIe siècles, Tombouctou, au Mali, était célèbre comme :', '[{"id": "qdj-28-a", "libelle": "Un grand centre de savoir et de livres"}, {"id": "qdj-28-b", "libelle": "Un port de pêche sur l’océan"}, {"id": "qdj-28-c", "libelle": "Une mine de diamants"}]'::jsonb, 'qdj-28-a', 'Des savants venaient de loin pour étudier à Sankoré et dans d’autres écoles. Des milliers de manuscrits d’astronomie, de médecine, de droit et de mathématiques existent encore.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-45', 28, 'La tuberculose touche surtout :', '[{"id": "qdj-45-a", "libelle": "Les dents"}, {"id": "qdj-45-b", "libelle": "Les poumons"}, {"id": "qdj-45-c", "libelle": "Les yeux"}]'::jsonb, 'qdj-45-b', 'Cette maladie est causée par une bactérie qui se transmet par l’air quand un malade tousse. Elle se guérit avec un traitement de plusieurs mois qu’il faut suivre jusqu’au bout.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-29', 29, 'Quel est le plus grand désert chaud du monde ?', '[{"id": "qdj-29-a", "libelle": "Le Kalahari"}, {"id": "qdj-29-b", "libelle": "Le Sahara"}, {"id": "qdj-29-c", "libelle": "Le désert de Gobi"}]'::jsonb, 'qdj-29-b', 'Le Sahara couvre environ 9 millions de km², presque la taille de la Chine. Il y a quelques milliers d’années, il était vert, avec des lacs et des animaux.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-18', 30, 'Quelle planète appelle-t-on la « planète rouge » ?', '[{"id": "qdj-18-a", "libelle": "Mars"}, {"id": "qdj-18-b", "libelle": "Saturne"}, {"id": "qdj-18-c", "libelle": "Neptune"}]'::jsonb, 'qdj-18-a', 'Le sol de Mars est couvert d’oxyde de fer, autrement dit de rouille. C’est ce qui lui donne sa couleur.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-24', 31, 'Quel est le moyen le plus simple d’éviter beaucoup d’infections ?', '[{"id": "qdj-24-a", "libelle": "Prendre des médicaments chaque jour"}, {"id": "qdj-24-b", "libelle": "Se laver les mains au savon"}, {"id": "qdj-24-c", "libelle": "Rester à la maison"}]'::jsonb, 'qdj-24-b', 'Les microbes sont invisibles et voyagent sur nos mains. Se laver au savon avant de manger et après les toilettes réduit d’environ un tiers les maladies diarrhéiques.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-08', 32, 'Quelle était l’espérance de vie moyenne des humains vers l’an 1000 ?', '[{"id": "qdj-08-a", "libelle": "Environ 30 ans"}, {"id": "qdj-08-b", "libelle": "Environ 55 ans"}, {"id": "qdj-08-c", "libelle": "Environ 75 ans"}]'::jsonb, 'qdj-08-a', 'La moyenne était basse surtout parce que beaucoup de bébés et de jeunes enfants mouraient d’infections. Celui qui survivait à l’enfance pouvait souvent atteindre 50 ou 60 ans. L’eau potable, les vaccins et la médecine ont changé cette moyenne.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-42', 33, 'Pourquoi le baobab résiste-t-il si bien à la saison sèche ?', '[{"id": "qdj-42-a", "libelle": "Il garde de l’eau dans son tronc"}, {"id": "qdj-42-b", "libelle": "Il n’a pas de racines"}, {"id": "qdj-42-c", "libelle": "Il dort sous la terre"}]'::jsonb, 'qdj-42-a', 'Son énorme tronc peut contenir des milliers de litres d’eau. Certains baobabs vivent plus de mille ans.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-05', 34, 'Thomas Sankara était :', '[{"id": "qdj-05-a", "libelle": "Un chanteur"}, {"id": "qdj-05-b", "libelle": "Un footballeur"}, {"id": "qdj-05-c", "libelle": "Un président et un révolutionnaire"}]'::jsonb, 'qdj-05-c', 'Sankara a dirigé le Burkina Faso de 1983 à 1987. Il a donné au pays son nom actuel (c’était la Haute-Volta), lancé de grandes campagnes de vaccination et de reboisement et défendu les droits des femmes. Il jouait aussi de la guitare, mais ce n’était pas son métier.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-32', 35, 'Combien de temps la lumière du Soleil met-elle pour atteindre la Terre ?', '[{"id": "qdj-32-a", "libelle": "8 secondes"}, {"id": "qdj-32-b", "libelle": "Environ 8 minutes"}, {"id": "qdj-32-c", "libelle": "8 heures"}]'::jsonb, 'qdj-32-b', 'La lumière parcourt environ 300 000 km par seconde et le Soleil est à environ 150 millions de km. La lumière que tu vois est partie du Soleil il y a 8 minutes.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-46', 36, 'En quelle année un humain a-t-il marché sur la Lune pour la première fois ?', '[{"id": "qdj-46-a", "libelle": "1949"}, {"id": "qdj-46-b", "libelle": "1969"}, {"id": "qdj-46-c", "libelle": "1999"}]'::jsonb, 'qdj-46-b', 'L’Américain Neil Armstrong a posé le pied sur la Lune en juillet 1969, lors de la mission Apollo 11. La Lune est le satellite naturel de la Terre.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-52', 37, 'Qui était Chaka Zoulou ?', '[{"id": "qdj-52-a", "libelle": "Un roi qui a bâti un puissant royaume en Afrique australe au XIXe siècle"}, {"id": "qdj-52-b", "libelle": "Un pharaon d’Égypte"}, {"id": "qdj-52-c", "libelle": "Un navigateur arabe"}]'::jsonb, 'qdj-52-a', 'Chaka a réuni de nombreux clans et transformé l’organisation de son armée. Le royaume zoulou est devenu l’un des plus puissants de la région.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-17', 38, 'En quelle année la Guinée est-elle devenue indépendante ?', '[{"id": "qdj-17-a", "libelle": "1945"}, {"id": "qdj-17-b", "libelle": "1958"}, {"id": "qdj-17-c", "libelle": "1960"}]'::jsonb, 'qdj-17-b', 'Après le « non » au référendum du 28 septembre, la Guinée a proclamé son indépendance le 2 octobre 1958, avec Ahmed Sékou Touré comme premier président. Elle a été la première colonie française d’Afrique subsaharienne à devenir indépendante.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-54', 39, 'Pourquoi utilise-t-on du sel iodé en cuisine ?', '[{"id": "qdj-54-a", "libelle": "Pour que le plat soit plus rouge"}, {"id": "qdj-54-b", "libelle": "Pour éviter le goitre et aider le cerveau à bien se développer"}, {"id": "qdj-54-c", "libelle": "Pour conserver le sel plus longtemps"}]'::jsonb, 'qdj-54-b', 'L’iode est nécessaire à la glande thyroïde, située dans le cou. Sans iode, cette glande gonfle (c’est le goitre) et les enfants apprennent moins bien.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-31', 40, 'La reine Nzinga est restée dans l’histoire parce qu’elle :', '[{"id": "qdj-31-a", "libelle": "A résisté aux Portugais dans l’actuel Angola au XVIIe siècle"}, {"id": "qdj-31-b", "libelle": "A construit les pyramides d’Égypte"}, {"id": "qdj-31-c", "libelle": "A découvert la source du Nil"}]'::jsonb, 'qdj-31-a', 'Nzinga a régné sur les royaumes du Ndongo et du Matamba. Pendant des dizaines d’années, elle a utilisé la diplomatie et la guerre pour protéger son peuple de la conquête et de la traite des esclaves.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-12', 41, 'Qui a fondé l’empire du Mali ?', '[{"id": "qdj-12-a", "libelle": "Soundjata Keïta"}, {"id": "qdj-12-b", "libelle": "Samory Touré"}, {"id": "qdj-12-c", "libelle": "Chaka Zoulou"}]'::jsonb, 'qdj-12-a', 'Soundjata Keïta a vaincu Soumaoro Kanté à la bataille de Kirina vers 1235 et réuni les royaumes mandingues. La tradition situe sa capitale, Niani, dans l’actuelle Guinée.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-16', 42, 'Il y a combien de temps nos ancêtres ont-ils appris à maîtriser le feu ?', '[{"id": "qdj-16-a", "libelle": "Environ 10 000 ans"}, {"id": "qdj-16-b", "libelle": "Environ 100 000 ans"}, {"id": "qdj-16-c", "libelle": "Environ 1 million d’années"}]'::jsonb, 'qdj-16-c', 'Les traces les plus anciennes viennent de la grotte de Wonderwerk, en Afrique du Sud. Cela représente mille millénaires, bien avant l’apparition de notre espèce. Le feu a apporté la chaleur, la protection et la cuisson, qui rend les aliments plus faciles à digérer.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-20', 43, 'Qui était Samory Touré ?', '[{"id": "qdj-20-a", "libelle": "Le premier président de la Guinée indépendante"}, {"id": "qdj-20-b", "libelle": "Le fondateur de l’empire du Wassoulou, qui a résisté à la colonisation française"}, {"id": "qdj-20-c", "libelle": "Un musicien malien"}]'::jsonb, 'qdj-20-b', 'Né vers 1830 dans l’actuelle Guinée, Samory a bâti un empire et combattu l’armée française pendant environ seize ans. Capturé en 1898, il est mort en exil au Gabon en 1900.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-02', 44, 'Combien y a-t-il de planètes dans notre système solaire ?', '[{"id": "qdj-02-a", "libelle": "7"}, {"id": "qdj-02-b", "libelle": "8"}, {"id": "qdj-02-c", "libelle": "12"}]'::jsonb, 'qdj-02-b', 'Mercure, Vénus, la Terre, Mars, Jupiter, Saturne, Uranus et Neptune. Pluton est classée planète naine depuis 2006.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-58', 45, 'Qu’est-ce que l’os d’Ishango, trouvé en RD Congo ?', '[{"id": "qdj-58-a", "libelle": "Une dent de dinosaure"}, {"id": "qdj-58-b", "libelle": "Un os gravé de séries d’encoches, l’un des plus anciens outils pour compter"}, {"id": "qdj-58-c", "libelle": "Une flûte ancienne"}]'::jsonb, 'qdj-58-b', 'Il a environ 20 000 ans. Les encoches regroupées laissent penser que des habitants d’Afrique centrale comptaient déjà, et peut-être calculaient, bien avant l’écriture.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-11', 46, 'Le Soleil est :', '[{"id": "qdj-11-a", "libelle": "Une planète"}, {"id": "qdj-11-b", "libelle": "Une lune"}, {"id": "qdj-11-c", "libelle": "Une étoile"}]'::jsonb, 'qdj-11-c', 'Le Soleil est une énorme boule de gaz brûlant qui produit sa propre lumière. Les étoiles que l’on voit la nuit sont d’autres soleils, beaucoup plus lointains.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-49', 47, 'Quels aliments nourrissent le mieux les bonnes bactéries de l’intestin ?', '[{"id": "qdj-49-a", "libelle": "Les boissons sucrées"}, {"id": "qdj-49-b", "libelle": "Les fritures"}, {"id": "qdj-49-c", "libelle": "Les haricots, les légumes, les fruits et les céréales complètes comme le mil et le fonio"}]'::jsonb, 'qdj-49-c', 'Ces aliments sont riches en fibres. Nous ne digérons pas les fibres nous-mêmes, mais nos bactéries le font et produisent des substances qui protègent l’intestin.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-01', 48, 'Qui était Mansa Moussa ?', '[{"id": "qdj-01-a", "libelle": "Un célèbre architecte égyptien"}, {"id": "qdj-01-b", "libelle": "L’empereur du Mali au XIVe siècle"}, {"id": "qdj-01-c", "libelle": "Un résistant sud-africain"}]'::jsonb, 'qdj-01-b', 'Mansa Moussa a régné sur le Mali d’environ 1312 à 1337. Lors de son pèlerinage à La Mecque en 1324, il a distribué tellement d’or au Caire que son prix a baissé pendant des années. On le présente souvent comme l’homme le plus riche de l’histoire.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-60', 49, 'Qu’est-ce que le Grand Zimbabwe ?', '[{"id": "qdj-60-a", "libelle": "Une grande cité de pierre bâtie entre le XIe et le XVe siècle"}, {"id": "qdj-60-b", "libelle": "Un fleuve d’Afrique australe"}, {"id": "qdj-60-c", "libelle": "Une chaîne de montagnes"}]'::jsonb, 'qdj-60-a', 'Ses hauts murs de pierre ont été montés sans mortier par les ancêtres des Shona. La ville, enrichie par le commerce de l’or, a donné son nom au Zimbabwe actuel.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-23', 50, 'Qui était Patrice Lumumba ?', '[{"id": "qdj-23-a", "libelle": "Le premier Premier ministre du Congo indépendant"}, {"id": "qdj-23-b", "libelle": "Un empereur d’Éthiopie"}, {"id": "qdj-23-c", "libelle": "Un savant égyptien"}]'::jsonb, 'qdj-23-a', 'Lumumba a mené le Congo à l’indépendance en 1960. Il a été assassiné en 1961 et reste un symbole de la lutte pour la liberté en Afrique.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-37', 51, 'Quel est le pays le plus peuplé d’Afrique ?', '[{"id": "qdj-37-a", "libelle": "L’Égypte"}, {"id": "qdj-37-b", "libelle": "L’Éthiopie"}, {"id": "qdj-37-c", "libelle": "Le Nigeria"}]'::jsonb, 'qdj-37-c', 'Le Nigeria compte plus de 200 millions d’habitants. Environ un Africain sur six est nigérian.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-15', 52, 'Wangari Maathai a reçu le prix Nobel de la paix en 2004 pour :', '[{"id": "qdj-15-a", "libelle": "L’invention d’un vaccin"}, {"id": "qdj-15-b", "libelle": "La plantation d’arbres et la défense de l’environnement et de la démocratie"}, {"id": "qdj-15-c", "libelle": "Le commandement d’une armée"}]'::jsonb, 'qdj-15-b', 'Cette biologiste kényane a fondé en 1977 le Mouvement de la ceinture verte, qui a planté des dizaines de millions d’arbres. Elle est la première Africaine à avoir reçu ce prix.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-56', 53, 'Comment s’appelle notre galaxie ?', '[{"id": "qdj-56-a", "libelle": "La Voie lactée"}, {"id": "qdj-56-b", "libelle": "Andromède"}, {"id": "qdj-56-c", "libelle": "La Grande Ourse"}]'::jsonb, 'qdj-56-a', 'La Voie lactée contient des centaines de milliards d’étoiles, dont le Soleil. Par nuit bien noire, on la voit comme une bande blanche dans le ciel.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-36', 54, 'Sur quel continent les premiers humains sont-ils apparus ?', '[{"id": "qdj-36-a", "libelle": "L’Asie"}, {"id": "qdj-36-b", "libelle": "L’Europe"}, {"id": "qdj-36-c", "libelle": "L’Afrique"}]'::jsonb, 'qdj-36-c', 'Les fossiles et l’ADN désignent tous deux l’Afrique. Tous les humains d’aujourd’hui descendent d’ancêtres africains : c’est pourquoi on appelle l’Afrique le berceau de l’humanité.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-25', 55, 'Quelle est la plus grande planète du système solaire ?', '[{"id": "qdj-25-a", "libelle": "Jupiter"}, {"id": "qdj-25-b", "libelle": "La Terre"}, {"id": "qdj-25-c", "libelle": "Mars"}]'::jsonb, 'qdj-25-a', 'Jupiter est une géante gazeuse. Elle pourrait contenir plus de 1 300 fois la Terre.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-19', 56, 'Quel fruit africain est très riche en vitamine C ?', '[{"id": "qdj-19-a", "libelle": "La noix de coco"}, {"id": "qdj-19-b", "libelle": "L’avocat"}, {"id": "qdj-19-c", "libelle": "Le pain de singe, fruit du baobab"}]'::jsonb, 'qdj-19-c', 'La pulpe du fruit du baobab contient plusieurs fois plus de vitamine C que l’orange. La vitamine C aide le corps à se défendre et à cicatriser.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-07', 57, 'Dans quel pays le fleuve Niger prend-il sa source ?', '[{"id": "qdj-07-a", "libelle": "Au Mali"}, {"id": "qdj-07-b", "libelle": "En Guinée"}, {"id": "qdj-07-c", "libelle": "Au Nigeria"}]'::jsonb, 'qdj-07-b', 'Le Niger naît en Guinée, dans la région de Faranah, puis traverse le Mali, le Niger et le Nigeria sur environ 4 200 km. On appelle la Guinée le « château d’eau de l’Afrique de l’Ouest ».') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-35', 58, 'Qui était Cheikh Anta Diop ?', '[{"id": "qdj-35-a", "libelle": "Un historien et physicien sénégalais"}, {"id": "qdj-35-b", "libelle": "Un romancier nigérian"}, {"id": "qdj-35-c", "libelle": "Un marathonien kényan"}]'::jsonb, 'qdj-35-a', 'Diop (1923-1986) a défendu l’idée que l’Égypte ancienne était une civilisation africaine et a créé un laboratoire de datation au carbone 14 à Dakar. L’université de Dakar porte son nom.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-06', 59, 'Combien d’os compte le squelette d’un adulte ?', '[{"id": "qdj-06-a", "libelle": "106"}, {"id": "qdj-06-b", "libelle": "206"}, {"id": "qdj-06-c", "libelle": "306"}]'::jsonb, 'qdj-06-b', 'Un bébé naît avec environ 300 os, dont certains se soudent en grandissant. Le lait, le poisson et le soleil aident à garder des os solides.') on conflict (id) do nothing;
insert into banque_du_jour (id, rang, question, reponses, juste, explication) values ('qdj-39', 60, 'Pourquoi y a-t-il le jour et la nuit ?', '[{"id": "qdj-39-a", "libelle": "Le Soleil s’éteint la nuit"}, {"id": "qdj-39-b", "libelle": "Les nuages cachent le Soleil"}, {"id": "qdj-39-c", "libelle": "La Terre tourne sur elle-même"}]'::jsonb, 'qdj-39-c', 'La Terre fait un tour complet en 24 heures. Le côté tourné vers le Soleil a le jour, l’autre côté a la nuit.') on conflict (id) do nothing;

-- --- Les trois quiz ---------------------------------------------------------

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility) values ('culture-generale-1', null, 'Afrique, humanité, espace et santé · série 1', 'QA', null, '', 'PUBLISHED', 'PUBLIC') on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('culture-generale-1-01', 'culture-generale-1', 1, 30, 'Le Malien Cheikh Modibo Diarra a travaillé à la NASA comme :'),
  ('culture-generale-1-02', 'culture-generale-1', 2, 30, 'Quelle est la planète la plus chaude du système solaire ?'),
  ('culture-generale-1-03', 'culture-generale-1', 3, 30, 'Où se trouvait l’ancien empire du Ghana, aussi appelé Wagadou ?'),
  ('culture-generale-1-04', 'culture-generale-1', 4, 30, 'Que faire après la morsure d’un chien inconnu ?'),
  ('culture-generale-1-05', 'culture-generale-1', 5, 30, 'Ellen Johnson Sirleaf est la première femme :'),
  ('culture-generale-1-06', 'culture-generale-1', 6, 30, 'Quelle part du corps humain est faite d’eau ?'),
  ('culture-generale-1-07', 'culture-generale-1', 7, 30, 'Quel est le plus grand lac d’Afrique ?'),
  ('culture-generale-1-08', 'culture-generale-1', 8, 30, 'Qu’est-ce que la charte du Manden, proclamée à Kouroukan Fouga ?'),
  ('culture-generale-1-09', 'culture-generale-1', 9, 30, 'Combien de temps la Terre met-elle pour faire le tour du Soleil ?'),
  ('culture-generale-1-10', 'culture-generale-1', 10, 30, 'Lequel est le plus petit ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('culture-generale-1-01-1', 'culture-generale-1-01', 1, 'Cuisinier des astronautes', false),
  ('culture-generale-1-01-2', 'culture-generale-1-01', 2, 'Navigateur chargé de guider des sondes vers d’autres planètes', true),
  ('culture-generale-1-01-3', 'culture-generale-1-01', 3, 'Peintre de fusées', false),
  ('culture-generale-1-02-1', 'culture-generale-1-02', 1, 'Mercure', false),
  ('culture-generale-1-02-2', 'culture-generale-1-02', 2, 'Vénus', true),
  ('culture-generale-1-02-3', 'culture-generale-1-02', 3, 'Mars', false),
  ('culture-generale-1-03-1', 'culture-generale-1-03', 1, 'Dans le Ghana actuel', false),
  ('culture-generale-1-03-2', 'culture-generale-1-03', 2, 'Entre la Mauritanie et le Mali actuels', true),
  ('culture-generale-1-03-3', 'culture-generale-1-03', 3, 'En Égypte', false),
  ('culture-generale-1-04-1', 'culture-generale-1-04', 1, 'Attendre de voir si la plaie guérit', false),
  ('culture-generale-1-04-2', 'culture-generale-1-04', 2, 'Mettre de la terre sur la plaie', false),
  ('culture-generale-1-04-3', 'culture-generale-1-04', 3, 'Laver longuement la plaie à l’eau et au savon, puis aller vite au centre de santé', true),
  ('culture-generale-1-05-1', 'culture-generale-1-05', 1, 'Élue présidente d’un pays africain', true),
  ('culture-generale-1-05-2', 'culture-generale-1-05', 2, 'À avoir marché sur la Lune', false),
  ('culture-generale-1-05-3', 'culture-generale-1-05', 3, 'À avoir traversé le Sahara à pied', false),
  ('culture-generale-1-06-1', 'culture-generale-1-06', 1, 'Environ 10 %', false),
  ('culture-generale-1-06-2', 'culture-generale-1-06', 2, 'Environ 60 %', true),
  ('culture-generale-1-06-3', 'culture-generale-1-06', 3, 'Environ 95 %', false),
  ('culture-generale-1-07-1', 'culture-generale-1-07', 1, 'Le lac Tchad', false),
  ('culture-generale-1-07-2', 'culture-generale-1-07', 2, 'Le lac Victoria', true),
  ('culture-generale-1-07-3', 'culture-generale-1-07', 3, 'Le lac Volta', false),
  ('culture-generale-1-08-1', 'culture-generale-1-08', 1, 'Un ensemble de règles de vie de l’empire du Mali, vers 1236', true),
  ('culture-generale-1-08-2', 'culture-generale-1-08', 2, 'Une chanson de mariage', false),
  ('culture-generale-1-08-3', 'culture-generale-1-08', 3, 'Un traité de commerce avec l’Europe', false),
  ('culture-generale-1-09-1', 'culture-generale-1-09', 1, '24 heures', false),
  ('culture-generale-1-09-2', 'culture-generale-1-09', 2, '30 jours', false),
  ('culture-generale-1-09-3', 'culture-generale-1-09', 3, 'Environ 365 jours', true),
  ('culture-generale-1-10-1', 'culture-generale-1-10', 1, 'Un virus', true),
  ('culture-generale-1-10-2', 'culture-generale-1-10', 2, 'Une bactérie', false),
  ('culture-generale-1-10-3', 'culture-generale-1-10', 3, 'Un grain de sable', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility) values ('culture-generale-2', null, 'Afrique, humanité, espace et santé · série 2', 'QA', null, '', 'PUBLISHED', 'PUBLIC') on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('culture-generale-2-01', 'culture-generale-2', 1, 30, 'Qui était Amílcar Cabral ?'),
  ('culture-generale-2-02', 'culture-generale-2', 2, 30, 'Quelle est la plus grande île d’Afrique ?'),
  ('culture-generale-2-03', 'culture-generale-2', 3, 30, 'Il y a combien de temps les humains ont-ils commencé à cultiver la terre ?'),
  ('culture-generale-2-04', 'culture-generale-2', 4, 30, 'Les églises de Lalibela, en Éthiopie, sont célèbres parce qu’elles sont :'),
  ('culture-generale-2-05', 'culture-generale-2', 5, 30, 'Le premier antibiotique, la pénicilline, vient :'),
  ('culture-generale-2-06', 'culture-generale-2', 6, 30, 'À 14 ans, le Malawien William Kamkwamba a construit :'),
  ('culture-generale-2-07', 'culture-generale-2', 7, 30, 'Quel est le point culminant de la Guinée ?'),
  ('culture-generale-2-08', 'culture-generale-2', 8, 30, 'Que s’est-il passé à la conférence de Berlin, en 1884-1885 ?'),
  ('culture-generale-2-09', 'culture-generale-2', 9, 30, 'Quel est le plus gros animal terrestre ?'),
  ('culture-generale-2-10', 'culture-generale-2', 10, 30, 'Qui était Yaa Asantewaa ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('culture-generale-2-01-1', 'culture-generale-2-01', 1, 'Un ingénieur agronome qui a mené la lutte pour l’indépendance de la Guinée-Bissau et du Cap-Vert', true),
  ('culture-generale-2-01-2', 'culture-generale-2-01', 2, 'Un chanteur angolais', false),
  ('culture-generale-2-01-3', 'culture-generale-2-01', 3, 'Un roi du Dahomey', false),
  ('culture-generale-2-02-1', 'culture-generale-2-02', 1, 'Zanzibar', false),
  ('culture-generale-2-02-2', 'culture-generale-2-02', 2, 'Madagascar', true),
  ('culture-generale-2-02-3', 'culture-generale-2-02', 3, 'L’île Maurice', false),
  ('culture-generale-2-03-1', 'culture-generale-2-03', 1, 'Environ 1 000 ans', false),
  ('culture-generale-2-03-2', 'culture-generale-2-03', 2, 'Environ 10 000 ans', true),
  ('culture-generale-2-03-3', 'culture-generale-2-03', 3, 'Environ 1 million d’années', false),
  ('culture-generale-2-04-1', 'culture-generale-2-04', 1, 'Taillées d’un seul bloc dans la roche', true),
  ('culture-generale-2-04-2', 'culture-generale-2-04', 2, 'Recouvertes d’or', false),
  ('culture-generale-2-04-3', 'culture-generale-2-04', 3, 'Construites sous l’eau', false),
  ('culture-generale-2-05-1', 'culture-generale-2-05', 1, 'D’un venin de serpent', false),
  ('culture-generale-2-05-2', 'culture-generale-2-05', 2, 'D’une moisissure', true),
  ('culture-generale-2-05-3', 'culture-generale-2-05', 3, 'D’un métal', false),
  ('culture-generale-2-06-1', 'culture-generale-2-06', 1, 'Une éolienne avec de la ferraille, pour donner de l’électricité à sa famille', true),
  ('culture-generale-2-06-2', 'culture-generale-2-06', 2, 'Un avion en bois', false),
  ('culture-generale-2-06-3', 'culture-generale-2-06', 3, 'Un pont sur le fleuve Zambèze', false),
  ('culture-generale-2-07-1', 'culture-generale-2-07', 1, 'Le mont Kakoulima', false),
  ('culture-generale-2-07-2', 'culture-generale-2-07', 2, 'Le mont Loura', false),
  ('culture-generale-2-07-3', 'culture-generale-2-07', 3, 'Le mont Nimba', true),
  ('culture-generale-2-08-1', 'culture-generale-2-08', 1, 'Les pays africains ont créé une monnaie commune', false),
  ('culture-generale-2-08-2', 'culture-generale-2-08', 2, 'Les puissances européennes se sont partagé l’Afrique', true),
  ('culture-generale-2-08-3', 'culture-generale-2-08', 3, 'L’esclavage a été aboli dans le monde', false),
  ('culture-generale-2-09-1', 'culture-generale-2-09', 1, 'L’éléphant d’Afrique', true),
  ('culture-generale-2-09-2', 'culture-generale-2-09', 2, 'La girafe', false),
  ('culture-generale-2-09-3', 'culture-generale-2-09', 3, 'L’hippopotame', false),
  ('culture-generale-2-10-1', 'culture-generale-2-10', 1, 'Une chanteuse malienne', false),
  ('culture-generale-2-10-2', 'culture-generale-2-10', 2, 'Une reine mère ashanti qui a mené la guerre contre les Britanniques en 1900', true),
  ('culture-generale-2-10-3', 'culture-generale-2-10', 3, 'Une savante égyptienne', false)
on conflict (id) do nothing;

insert into quizzes (id, teacher_id, title, kind, subject_id, level_ids, status, visibility) values ('culture-generale-3', null, 'Afrique, humanité, espace et santé · série 3', 'QA', null, '', 'PUBLISHED', 'PUBLIC') on conflict (id) do nothing;
insert into quiz_steps (id, quiz_id, position, secondes, question) values
  ('culture-generale-3-01', 'culture-generale-3', 1, 30, 'Quel pays compte le plus de pyramides ?'),
  ('culture-generale-3-02', 'culture-generale-3', 2, 30, 'Environ combien de langues parle-t-on en Afrique ?'),
  ('culture-generale-3-03', 'culture-generale-3', 3, 30, 'Dans quel pays a eu lieu la première greffe du cœur humain, en 1967 ?'),
  ('culture-generale-3-04', 'culture-generale-3', 4, 30, 'Le Burkinabè Francis Kéré est célèbre comme :'),
  ('culture-generale-3-05', 'culture-generale-3', 5, 30, 'Qui a écrit le roman « Le monde s’effondre » ?'),
  ('culture-generale-3-06', 'culture-generale-3', 6, 30, 'Dans quelle ville se trouve le siège de l’Union africaine ?'),
  ('culture-generale-3-07', 'culture-generale-3', 7, 30, 'Comment s’appelle l’écriture de l’Égypte ancienne ?'),
  ('culture-generale-3-08', 'culture-generale-3', 8, 30, 'L’île de Gorée, au Sénégal, est un lieu de mémoire :'),
  ('culture-generale-3-09', 'culture-generale-3', 9, 30, 'Le Dr Denis Mukwege a reçu le prix Nobel de la paix en 2018 parce qu’il :'),
  ('culture-generale-3-10', 'culture-generale-3', 10, 30, 'Qui était l’Askia Mohammed ?')
on conflict (id) do nothing;
insert into quiz_answers (id, step_id, position, libelle, correcte) values
  ('culture-generale-3-01-1', 'culture-generale-3-01', 1, 'L’Égypte', false),
  ('culture-generale-3-01-2', 'culture-generale-3-01', 2, 'Le Soudan', true),
  ('culture-generale-3-01-3', 'culture-generale-3-01', 3, 'Le Mexique', false),
  ('culture-generale-3-02-1', 'culture-generale-3-02', 1, '50', false),
  ('culture-generale-3-02-2', 'culture-generale-3-02', 2, '500', false),
  ('culture-generale-3-02-3', 'culture-generale-3-02', 3, 'Plus de 2 000', true),
  ('culture-generale-3-03-1', 'culture-generale-3-03', 1, 'Les États-Unis', false),
  ('culture-generale-3-03-2', 'culture-generale-3-03', 2, 'L’Afrique du Sud', true),
  ('culture-generale-3-03-3', 'culture-generale-3-03', 3, 'La France', false),
  ('culture-generale-3-04-1', 'culture-generale-3-04', 1, 'Architecte', true),
  ('culture-generale-3-04-2', 'culture-generale-3-04', 2, 'Astronaute', false),
  ('culture-generale-3-04-3', 'culture-generale-3-04', 3, 'Boxeur', false),
  ('culture-generale-3-05-1', 'culture-generale-3-05', 1, 'Chinua Achebe', true),
  ('culture-generale-3-05-2', 'culture-generale-3-05', 2, 'Nelson Mandela', false),
  ('culture-generale-3-05-3', 'culture-generale-3-05', 3, 'Kwame Nkrumah', false),
  ('culture-generale-3-06-1', 'culture-generale-3-06', 1, 'Dakar', false),
  ('culture-generale-3-06-2', 'culture-generale-3-06', 2, 'Le Caire', false),
  ('culture-generale-3-06-3', 'culture-generale-3-06', 3, 'Addis-Abeba', true),
  ('culture-generale-3-07-1', 'culture-generale-3-07', 1, 'L’alphabet latin', false),
  ('culture-generale-3-07-2', 'culture-generale-3-07', 2, 'Les hiéroglyphes', true),
  ('culture-generale-3-07-3', 'culture-generale-3-07', 3, 'Le braille', false),
  ('culture-generale-3-08-1', 'culture-generale-3-08', 1, 'De la traite des esclaves', true),
  ('culture-generale-3-08-2', 'culture-generale-3-08', 2, 'De la découverte du feu', false),
  ('culture-generale-3-08-3', 'culture-generale-3-08', 3, 'Du premier vol en avion', false),
  ('culture-generale-3-09-1', 'culture-generale-3-09', 1, 'A inventé un téléphone', false),
  ('culture-generale-3-09-2', 'culture-generale-3-09', 2, 'Soigne les femmes victimes des violences de la guerre en RD Congo', true),
  ('culture-generale-3-09-3', 'culture-generale-3-09', 3, 'A gagné une élection', false),
  ('culture-generale-3-10-1', 'culture-generale-3-10', 1, 'Un empereur songhaï dont la capitale était Gao', true),
  ('culture-generale-3-10-2', 'culture-generale-3-10', 2, 'Un explorateur anglais', false),
  ('culture-generale-3-10-3', 'culture-generale-3-10', 3, 'Un pharaon', false)
on conflict (id) do nothing;

commit;


-- ---------------------------------------------------------------------
-- 0103_rejoindre_un_groupe.sql
-- ---------------------------------------------------------------------

-- Rejoindre un groupe (20/12, demande du propriétaire).
--
-- Un élève sans groupe voyait une page vide. Il peut désormais demander à
-- rejoindre la classe d'un professeur, ou celle d'une école, comme on demande
-- à entrer dans un clan : la liste montre la classe, son école, ses
-- professeurs et ses membres ; le professeur ou l'école accepte.
--
-- --- Rien ne change dans la règle d'appartenance --------------------------
--
-- Un groupe n'existe qu'autour d'une relation (0027, 0056) et l'appartenance
-- se DÉDUIT de cette relation (`est_membre_groupe`). Accepter une demande ne
-- touche donc pas aux groupes : le Worker ajoute l'élève à la classe
-- (`teacher_students` ou `institution_class_students`), et le groupe s'ouvre
-- à lui par la règle de toujours. Celui qui décide reste celui qui a la
-- classe — un produit qui traite des mineurs ne laisse entrer personne seul.
--
-- --- Ce qui est listé ------------------------------------------------------
--
--   * la classe d'un professeur dont l'identité est vérifiée ;
--   * la classe d'une école PUBLIQUE. Une école privée a choisi de ne pas
--     être listée (0056) : ni ses classes ni son nom n'apparaissent ici.

begin;

create table if not exists demandes_de_groupe (
  id          text primary key default gen_random_uuid()::text,
  user_id     uuid not null references profiles (id) on delete cascade,
  -- `CLASSE` : `source_id` est le professeur ; `CLASSE_ECOLE` : la classe.
  kind        text not null check (kind in ('CLASSE', 'CLASSE_ECOLE')),
  source_id   text not null,
  statut      text not null default 'EN_ATTENTE'
              check (statut in ('EN_ATTENTE', 'ACCEPTEE')),
  cree_le     timestamptz not null default now(),
  decide_le   timestamptz,
  decide_par  uuid references profiles (id) on delete set null,
  unique (user_id, kind, source_id)
);

create index if not exists demandes_de_groupe_cible_idx
  on demandes_de_groupe (kind, source_id) where statut = 'EN_ATTENTE';

-- Aucune politique : seul le Worker lit et écrit, avec la clé de service.
alter table demandes_de_groupe enable row level security;

/*
 * Les classes qu'un élève peut demander à rejoindre, avec sa demande en
 * cours. Celles dont il est déjà membre n'y sont pas.
 */
create or replace function groupes_a_rejoindre(p_user uuid)
  returns table (
    kind        text,
    source_id   text,
    nom         text,
    ecole       text,
    ville       text,
    professeurs text[],
    matieres    text[],
    membres     integer,
    demande     text
  )
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  -- La classe d'un professeur vérifié.
  select 'CLASSE'::text,
         t.id::text,
         btrim('Classe de ' || coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')),
         (select i.name
            from institution_teachers it
            join institutions i on i.id = it.institution_id
           where it.teacher_id = t.id
             and it.status = 'ACTIVE'
             and i.visibility = 'PUBLIC'
           order by it.created_at
           limit 1),
         t.city,
         array[btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, ''))],
         coalesce((select array_agg(s.name order by s.sort_order)
                     from teacher_subjects ts
                     join subjects s on s.id = ts.subject_id
                    where ts.teacher_id = t.id), '{}'),
         (select count(*)::integer
            from teacher_students m
           where m.teacher_id = t.id and m.status = 'ACTIVE'),
         (select d.statut
            from demandes_de_groupe d
           where d.user_id = p_user and d.kind = 'CLASSE' and d.source_id = t.id::text)
    from teachers t
    join profiles p on p.id = t.user_id
   where t.identity_status = 'VERIFIED'
     and t.user_id <> p_user
     and not exists (
       select 1 from teacher_students m
        where m.teacher_id = t.id
          and m.student_user_id = p_user
          and m.status = 'ACTIVE'
     )

  union all

  -- La classe d'une école publique.
  select 'CLASSE_ECOLE'::text,
         ic.id::text,
         ic.name,
         i.name,
         i.city,
         coalesce((select array_agg(distinct btrim(coalesce(tp.first_name, '') || ' ' || coalesce(tp.last_name, '')))
                     from institution_class_subjects ics
                     join teachers tt on tt.id = ics.teacher_id
                     join profiles tp on tp.id = tt.user_id
                    where ics.class_id = ic.id), '{}'),
         coalesce((select array_agg(distinct s.name)
                     from institution_class_subjects ics
                     join subjects s on s.id = ics.subject_id
                    where ics.class_id = ic.id), '{}'),
         (select count(*)::integer
            from institution_class_students m
           where m.class_id = ic.id and m.status <> 'ENDED'),
         (select d.statut
            from demandes_de_groupe d
           where d.user_id = p_user and d.kind = 'CLASSE_ECOLE' and d.source_id = ic.id::text)
    from institution_classes ic
    join institutions i on i.id = ic.institution_id
   where i.visibility = 'PUBLIC'
     and not exists (
       select 1 from institution_class_students m
        where m.class_id = ic.id
          and m.student_user_id = p_user
          and m.status <> 'ENDED'
     );
$$;

-- Le Worker l'appelle avec la clé de service ; personne d'autre.
revoke all on function groupes_a_rejoindre(uuid) from public;
revoke all on function groupes_a_rejoindre(uuid) from anon;
revoke all on function groupes_a_rejoindre(uuid) from authenticated;

commit;


-- ---------------------------------------------------------------------
-- 0104_les_fiches_d_un_cours.sql
-- ---------------------------------------------------------------------

-- Les fiches tirées d'un cours (21/12, lot 3).
--
-- L'élève envoie une photo de cahier, un PDF ou un texte ; l'assistant en
-- tire une carte mentale, des fiches, un QCM et un résumé, rangés dans sa
-- Biblio. Le document lui-même n'est PAS gardé : seul ce qui en est tiré.
--
-- Aucune politique : le Worker lit et écrit avec la clé de service, et ne
-- rend à chacun que ses propres fiches.

begin;

create table if not exists fiches_ia (
  id        text primary key default gen_random_uuid()::text,
  user_id   uuid not null references profiles (id) on delete cascade,
  titre     text not null check (char_length(titre) between 1 and 80),
  matiere   text not null default '' check (char_length(matiere) <= 40),
  source    text not null check (source in ('photo', 'pdf', 'texte')),
  contenu   jsonb not null,
  cree_le   timestamptz not null default now()
);

create index if not exists fiches_ia_eleve_idx on fiches_ia (user_id, cree_le desc);

alter table fiches_ia enable row level security;

commit;


commit;
