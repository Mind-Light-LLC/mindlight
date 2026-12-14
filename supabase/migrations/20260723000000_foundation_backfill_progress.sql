-- ═══════════════════════════════════════════════════════════════════════════
-- FOUNDATION 990-PF BACKFILL PROGRESS (additive)
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Bookkeeping table for the resumable, bounded 990-PF mass-backfill driver
-- (Edge function grant-990pf-backfill). One row per calendar filing YEAR records
-- how far the sweep has paged through that year's IRS e-file index, so a later
-- invocation resumes exactly where the last one stopped.
--
-- ADDITIVE ONLY: this creates one new internal ops table plus nothing else. It
-- does NOT touch foundation_profiles, foundation_grants_history, or
-- foundation_nonprofit_matches. Idempotent (if not exists).
--
-- RLS: enabled with NO anon/authenticated policy. This is internal ops
-- bookkeeping (index cursors, counts), not public foundation reference data, so
-- it is default-deny for everyone except the service role. The service role
-- bypasses RLS and is the only writer/reader (the driver runs service-role
-- only). anon + authenticated are explicitly revoked below and left with no
-- policy on purpose.
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists public.foundation_backfill_progress (
  year          integer primary key,
  cursor        integer not null default 0,
  processed     integer not null default 0,
  ingested      integer not null default 0,
  failed        integer not null default 0,
  last_object_id text,
  updated_at    timestamp with time zone not null default now(),
  created_at    timestamp with time zone not null default now()
);

comment on table public.foundation_backfill_progress is
  'Resume state for the 990-PF backfill driver: per filing year, how far the '
  'sweep has paged through the IRS e-file index (cursor) plus running counts. '
  'Internal ops bookkeeping, service-role only, default-deny for anon and '
  'authenticated.';

comment on column public.foundation_backfill_progress.cursor is
  'Count of 990-PF index rows already consumed for this year (the resume offset).';

-- Default-deny for non-service roles: RLS on, no permissive policy, and an
-- explicit revoke so the intent is unambiguous. Service role bypasses RLS.
alter table public.foundation_backfill_progress enable row level security;

revoke all on public.foundation_backfill_progress from anon, authenticated;
