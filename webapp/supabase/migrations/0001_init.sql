-- Veris M2 schema (session 2.2).
--
-- Access model: Row Level Security is on for every table and there are NO policies, so the public
-- (anon / authenticated) API keys can read and write nothing. Only the Next.js server talks to the
-- database, with the secret key (service_role bypasses RLS), and it checks ownership itself.
-- The rules that must never break are enforced here, not only in the app:
--   * a saved agent version cannot be edited
--   * a test's rules snapshot cannot be edited
--   * a finished run (and its findings) cannot be edited
--   * the audit log is append-only
-- Owner data (tests, uploads, runs, findings, coaching) expires 90 days after the test is created;
-- the daily retention job (session 2.8) deletes tests past expires_at, and the rest cascades.

-- ---------- Helpers ----------

create or replace function public.reject_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% on %.% is not allowed: % rows cannot be changed',
    tg_op, tg_table_schema, tg_table_name, tg_table_name
    using errcode = 'P0001';
end;
$$;

-- ---------- Users ----------
-- One row per Privy account. Email is optional (wallet logins have none).

create table public.users (
  id uuid primary key default gen_random_uuid(),
  privy_user_id text not null unique check (length(privy_user_id) between 1 and 200),
  email text check (email is null or length(email) <= 320),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

-- ---------- Agents and versions ----------

create table public.agents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  description text not null default '' check (length(description) <= 500),
  created_at timestamptz not null default now()
);
create index agents_user_id_idx on public.agents (user_id, created_at desc);

create table public.agent_versions (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents (id) on delete cascade,
  label text not null check (length(btrim(label)) between 1 and 30),
  notes text not null default '' check (length(notes) <= 2000),
  created_at timestamptz not null default now(),
  unique (agent_id, label)
);

-- A saved version is read-only: results are compared across versions, so a version must keep
-- meaning what it meant when it was tested. Deleting (with its agent) is still allowed.
create trigger agent_versions_read_only
  before update on public.agent_versions
  for each row execute function public.reject_change();

-- ---------- Tests ----------
-- A test is one check of one version: the owner's rules and benchmark, frozen at creation.
-- config = { startingBalance, period: { start, end }, rules: {...}, benchmarkAssets: [...] }

create table public.tests (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.agent_versions (id) on delete cascade,
  config jsonb not null check (jsonb_typeof(config) = 'object'),
  source text not null check (source in ('upload', 'sample')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '90 days'),
  check (expires_at > created_at)
);
create index tests_version_id_idx on public.tests (version_id, created_at desc);
create index tests_expires_at_idx on public.tests (expires_at);

create or replace function public.tests_freeze_snapshot()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.version_id is distinct from old.version_id
     or new.config is distinct from old.config
     or new.source is distinct from old.source
     or new.created_at is distinct from old.created_at then
    raise exception 'a test''s version, rules snapshot and source cannot be changed' using errcode = 'P0001';
  end if;
  -- Only an earlier deletion date is allowed (owner deletes sooner); never a longer retention.
  if new.expires_at > old.expires_at then
    raise exception 'retention cannot be extended past 90 days' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger tests_snapshot_frozen
  before update on public.tests
  for each row execute function public.tests_freeze_snapshot();

-- ---------- Uploads ----------
-- The owner's trade file, encrypted by the app (AES-GCM, key held only as a Worker secret) on top
-- of Supabase's disk encryption. Only the hash and size are stored in clear.

create table public.uploads (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null unique references public.tests (id) on delete cascade,
  file_name text not null check (length(file_name) between 1 and 200),
  size_bytes integer not null check (size_bytes between 1 and 5242880),
  row_count integer not null check (row_count >= 0),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  ciphertext bytea not null,
  iv bytea not null check (length(iv) = 12),
  key_version smallint not null check (key_version >= 1),
  created_at timestamptz not null default now()
);

create trigger uploads_read_only
  before update on public.uploads
  for each row execute function public.reject_change();

-- ---------- Runs ----------
-- One engine run of a test. engine_version + data_hash make the result reproducible.

create table public.runs (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests (id) on delete cascade,
  state text not null default 'queued' check (state in ('queued', 'running', 'done', 'failed')),
  engine_version text check (engine_version ~ '^[0-9]+\.[0-9]+\.[0-9]+$'),
  data_hash text check (data_hash ~ '^[0-9a-f]{64}$'),
  result jsonb,
  error text check (error is null or length(error) <= 2000),
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  -- A finished run carries everything needed to reproduce and show it.
  check (state <> 'done' or (engine_version is not null and data_hash is not null and result is not null and finished_at is not null)),
  check (state <> 'failed' or (error is not null and finished_at is not null))
);
create index runs_test_id_idx on public.runs (test_id, created_at desc);

create or replace function public.runs_lock_finished()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.state in ('done', 'failed') then
    raise exception 'a finished run cannot be changed' using errcode = 'P0001';
  end if;
  if new.id is distinct from old.id or new.test_id is distinct from old.test_id or new.created_at is distinct from old.created_at then
    raise exception 'a run''s test cannot be changed' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger runs_finished_locked
  before update on public.runs
  for each row execute function public.runs_lock_finished();

-- ---------- Findings ----------
-- One row per check result, linked to the trades behind it. Written once, with the finished run.

create table public.findings (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.runs (id) on delete cascade,
  check_key text not null check (check_key ~ '^[a-z][a-z0-9_]{1,40}$'),
  status text not null check (status in ('ok', 'over', 'note')),
  title text not null check (length(title) between 1 and 200),
  detail jsonb not null default '{}'::jsonb,
  trade_ids text[] not null default '{}',
  position smallint not null default 0
);
create index findings_run_id_idx on public.findings (run_id, position);

create trigger findings_read_only
  before update on public.findings
  for each row execute function public.reject_change();

-- ---------- Coaching ----------
-- Each attempt to get AI coaching for a run, with the proof it passed (or why it did not).

create table public.coaching_attempts (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.runs (id) on delete cascade,
  state text not null default 'pending' check (state in ('pending', 'verified', 'failed')),
  reason text check (reason is null or length(reason) <= 1000),
  model text check (model is null or length(model) <= 100),
  attestation jsonb,
  receipt jsonb,
  coaching_text text check (coaching_text is null or length(coaching_text) <= 20000),
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  check (state <> 'verified' or (attestation is not null and receipt is not null and coaching_text is not null)),
  check (state <> 'failed' or reason is not null)
);
create index coaching_attempts_run_id_idx on public.coaching_attempts (run_id, created_at desc);

create or replace function public.coaching_lock_finished()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.state in ('verified', 'failed') then
    raise exception 'a finished coaching attempt cannot be changed' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger coaching_finished_locked
  before update on public.coaching_attempts
  for each row execute function public.coaching_lock_finished();

-- ---------- Audit log ----------
-- Append-only record of what happened to owner data (created, run, downloaded, deleted).
-- No foreign keys on purpose: entries outlive the rows they describe. No trade data in detail.

create table public.audit_log (
  id bigint generated always as identity primary key,
  user_id uuid,
  action text not null check (action ~ '^[a-z][a-z0-9_.]{1,60}$'),
  target_type text check (target_type is null or target_type ~ '^[a-z_]{1,40}$'),
  target_id uuid,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_user_id_idx on public.audit_log (user_id, created_at desc);

create trigger audit_log_append_only
  before update or delete on public.audit_log
  for each row execute function public.reject_change();

-- TRUNCATE skips row triggers, so block it separately.
create trigger audit_log_no_truncate
  before truncate on public.audit_log
  for each statement execute function public.reject_change();

-- ---------- Lock down the public API ----------

alter table public.users enable row level security;
alter table public.agents enable row level security;
alter table public.agent_versions enable row level security;
alter table public.tests enable row level security;
alter table public.uploads enable row level security;
alter table public.runs enable row level security;
alter table public.findings enable row level security;
alter table public.coaching_attempts enable row level security;
alter table public.audit_log enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;

-- Tables and functions added by later migrations start locked too (Supabase grants them to the API
-- roles by default).
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated, public;

-- ---------- Health ----------
-- Row counts for /api/health, in one call. Server key only.

create or replace function public.table_counts()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'users', (select count(*) from public.users),
    'agents', (select count(*) from public.agents),
    'agent_versions', (select count(*) from public.agent_versions),
    'tests', (select count(*) from public.tests),
    'uploads', (select count(*) from public.uploads),
    'runs', (select count(*) from public.runs),
    'findings', (select count(*) from public.findings),
    'coaching_attempts', (select count(*) from public.coaching_attempts),
    'audit_log', (select count(*) from public.audit_log)
  );
$$;

revoke all on function public.table_counts() from public, anon, authenticated;
grant execute on function public.table_counts() to service_role;
