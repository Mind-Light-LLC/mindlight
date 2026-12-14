-- ═══════════════════════════════════════════════════════════════════════════
-- FOUNDATION 990-PF BACKFILL PROGRESS - add SOURCE discriminator (additive)
-- ═══════════════════════════════════════════════════════════════════════════
--
-- The 990-PF backfill driver (Edge function grant-990pf-backfill) now supports
-- TWO enumeration sources that discover filings differently:
--   - 'irs_index'  : the historical per-year IRS e-file index (default).
--   - 'propublica' : ProPublica Nonprofit Explorer search.json enumeration.
--
-- Each source pages through the universe with its OWN cursor semantics (an offset
-- into a CSV vs an offset into search results), so a single per-year row can no
-- longer be shared. This migration adds a `source` column and recomposes the
-- primary key to (year, source) so the two sweeps of the same filing year resume
-- independently and never corrupt each other's cursor.
--
-- ADDITIVE + NON-DESTRUCTIVE:
--   - Adds one column with a default of 'irs_index', so every pre-existing row is
--     backfilled to the historical source. No data is lost.
--   - Recomposes the primary key on this new, internal ops table to include the
--     new column. All existing rows are preserved (they become the 'irs_index'
--     partition). Idempotent: safe to re-run.
--   - Touches ONLY foundation_backfill_progress. Does NOT touch
--     foundation_profiles, foundation_grants_history, or the matches table.
--
-- RLS UNCHANGED: still enabled, still no anon/authenticated policy (default-deny),
-- still service-role only. No policy is added, altered, or removed here.
-- ═══════════════════════════════════════════════════════════════════════════

-- 1) Add the discriminator, defaulting existing rows to the historical source.
alter table public.foundation_backfill_progress
  add column if not exists source text not null default 'irs_index';

comment on column public.foundation_backfill_progress.source is
  'Enumeration source for this sweep: ''irs_index'' (per-year IRS e-file index) '
  'or ''propublica'' (ProPublica Nonprofit Explorer search). Part of the primary '
  'key so the two sources page the same year independently.';

-- 2) Recompose the primary key to (year, source). Idempotent: drop the old single
--    -column key if present, then add the composite key only when it is absent.
alter table public.foundation_backfill_progress
  drop constraint if exists foundation_backfill_progress_pkey;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.foundation_backfill_progress'::regclass
      and contype = 'p'
  ) then
    alter table public.foundation_backfill_progress
      add constraint foundation_backfill_progress_pkey primary key (year, source);
  end if;
end
$$;
