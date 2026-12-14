-- Wave 3: grant_data_tables one-row-per-section guarantee.
--
-- The data-table workspace persists exactly one grid per data_table section via
-- an idempotent upsert (ON CONFLICT (section_id)). The foundation migration
-- (20260622170000_grant_workspace_foundation.sql) created the table with only a
-- plain index on section_id, so the upsert has no conflict target. This adds the
-- UNIQUE constraint that the upsert requires.
--
-- Idempotent: guarded so re-running is a no-op. No data backfill (the table is
-- empty pre-launch). RLS is already enabled with org-scoped policies on this
-- table; this migration only adds a uniqueness constraint and does not touch
-- RLS or any donor/PII/financial surface.

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'grant_data_tables_section_id_key'
      and conrelid = 'public.grant_data_tables'::regclass
  ) then
    alter table public.grant_data_tables
      add constraint grant_data_tables_section_id_key unique (section_id);
  end if;
end
$$;
