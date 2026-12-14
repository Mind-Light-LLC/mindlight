-- Security deep dive 2026-06-12, finding DB-1: zz_nonprofits_snapshot_20260605 was created
-- ad hoc via CREATE TABLE AS on 2026-06-05 (never part of migration history). RLS was disabled
-- and anon/authenticated held full grants including TRUNCATE. No code references the table.
-- Applied to prod 2026-06-12 via MCP apply_migration; this file mirrors the remote version.
DROP TABLE IF EXISTS public.zz_nonprofits_snapshot_20260605;
