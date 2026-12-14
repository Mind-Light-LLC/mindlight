-- 20261125191741_api_request_log.sql
--
-- Allocated by: npm run migrations:new -- api_request_log
--
-- One row per call to the REST API (`supabase/functions/api`), so an
-- organization's owners and admins can see their own usage and request log in
-- Settings, and so we can watch API health (error rate, latency) from data
-- rather than from guesses. Decided by Dishant 2026-11-25: customers see 30
-- days of their own calls.
--
-- What a row holds: the request id the caller was given, method, the ROUTE
-- PATTERN (never the raw path, so path parameters such as a program id stay
-- out), the capability name, HTTP status, latency, an estimated row count, and
-- which credential called (the key row id or OAuth grant id, never a secret).
-- A row is written only once the caller's credential resolved to an
-- organization; an anonymous or invalid-key request has no organization to
-- belong to and is not stored here (it still reaches the function log).
--
-- Shape:
--   * nonprofit_id is TEXT referencing public.nonprofits(id), the shape of
--     every sibling (nonprofit_agent_access, nonprofit_phil_api_keys).
--     on delete cascade: an organization's usage log leaves with it.
--   * id, tenant_id, created_at, updated_at, deleted_at satisfy the row
--     contract migrations:verify enforces (docs/engineering/DATA_CONTRACT.md).
--     tenant_id is generated from nonprofit_id, as in nonprofit_agent_access.
--   * credential_id has no foreign key: it may name a key row or an OAuth
--     grant, and revoking or deleting either must never block on the log.
--
-- Access:
--   * RLS on at birth, REVOKE ALL from anon and authenticated, and NO policy.
--     Nobody reads this table from a browser. The api function writes it and
--     phil-ops reads it, both on the service role, and phil-ops requires an
--     active owner or admin of the organization first (the same floor as
--     minting an agent key). Same posture as nonprofit_phil_api_keys.
--
-- Retention: 30 days. A pg_cron job deletes older rows daily. The delete is
-- the retention policy itself, not a backfill.
--
-- Additive only: one table, two indexes, one trigger, one cron job.
--
-- No explicit BEGIN/COMMIT: a self-committing migration escapes the transaction
-- a dry run wraps it in.

create table if not exists public.api_request_log (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  request_id text not null,
  method text not null check (method in ('GET', 'POST')),
  route text,
  capability text,
  status smallint not null check (status between 100 and 599),
  latency_ms integer not null check (latency_ms >= 0),
  rows_returned integer check (rows_returned is null or rows_returned >= 0),
  credential_kind text check (credential_kind in ('api_key', 'oauth')),
  credential_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.api_request_log is
  'One row per REST API call whose credential resolved to an organization. Written by the api Edge function, read by phil-ops for the Settings usage and log views (owner or admin). 30-day retention via the api-request-log-retention cron job.';
comment on column public.api_request_log.route is
  'Route pattern such as GET /programs/{programId}. Never the raw path.';
comment on column public.api_request_log.credential_id is
  'nonprofit_phil_api_keys.id or an OAuth grant id. Never a secret. Deliberately no foreign key.';

create index if not exists api_request_log_org_created_idx
  on public.api_request_log (nonprofit_id, created_at desc);
create index if not exists api_request_log_created_idx
  on public.api_request_log (created_at);

drop trigger if exists api_request_log_touch_updated_at on public.api_request_log;
create trigger api_request_log_touch_updated_at
  before update on public.api_request_log
  for each row execute function public.update_updated_at_column();

alter table public.api_request_log enable row level security;
revoke all on table public.api_request_log from anon;
revoke all on table public.api_request_log from authenticated;

do $retention$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron not installed; skipping api_request_log retention schedule.';
    return;
  end if;

  perform cron.unschedule('api-request-log-retention')
  where exists (select 1 from cron.job where jobname = 'api-request-log-retention');

  perform cron.schedule(
    'api-request-log-retention',
    '17 3 * * *',
    $job$delete from public.api_request_log where created_at < now() - interval '30 days'$job$
  );
end
$retention$;
