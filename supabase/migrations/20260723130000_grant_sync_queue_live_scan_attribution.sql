-- Engine 2 (Phil grant live-scan write-back): attribution columns on
-- grant_sync_queue.
--
-- RENAMED 2026-08-03 from 20260723120000 to 20260723130000, recorded here
-- rather than done quietly. It shared the 20260723120000 timestamp with
-- foundation_backfill_progress_source.sql, and that timestamp is the PRIMARY
-- KEY of supabase_migrations.schema_migrations, so only one of the two could
-- ever be recorded and the other would be skipped forever with no error.
-- Verified before renaming: the ledger held ZERO rows for 20260723120000, and
-- none of the six columns below exist on prod, so neither file was applied and
-- moving this one costs nothing. 20260723130000 is free in the repo and in the
-- live ledger, and keeps this file after the foundation migration and before
-- 20260723140000_account_erasure_requests.sql. See
-- scripts/audit/verify_migrations.mjs (version-collision detector).
--
-- The grant_live_scan skill enqueues web-verified discoveries as system_ingest
-- items the grant-worker drains for full NOFO enrichment. These ADDITIVE,
-- nullable columns carry the discovery's provenance so a landed opportunity is
-- attributable (labeled source, tied to the discovering org) and never a
-- silent, anonymous curated-corpus row. Existing user_upload / system_ingest
-- producers set none of them, so their behavior is unchanged (all NULL).
--
-- Additive only. No column is dropped or retyped. RLS stays ON (already enabled
-- on grant_sync_queue); the enqueue runs with the service-role key inside the
-- grant_live_scan Edge port, which bypasses RLS, so no new policy is required.
-- The existing user-scoped insert/select policies (auth.uid() = uploaded_by)
-- are untouched. Idempotent (IF NOT EXISTS).

alter table if exists "public"."grant_sync_queue"
  add column if not exists "source" text,
  add column if not exists "discovered_nonprofit_id" uuid,
  add column if not exists "discovered_title" text,
  add column if not exists "discovered_funder_name" text,
  add column if not exists "discovered_deadline" text,
  add column if not exists "discovered_citation_url" text;

comment on column "public"."grant_sync_queue"."source" is
  'Provenance label for the queued item (e.g. phil_live_scan). NULL for legacy user_upload / system_ingest items.';
comment on column "public"."grant_sync_queue"."discovered_nonprofit_id" is
  'The nonprofit whose Mission Ledger grounded a live-scan discovery. NULL for non-discovery items.';
comment on column "public"."grant_sync_queue"."discovered_title" is
  'Live-scan reported opportunity title, carried for provenance and worker labeling.';
comment on column "public"."grant_sync_queue"."discovered_funder_name" is
  'Live-scan reported funder name, carried for provenance and worker labeling.';
comment on column "public"."grant_sync_queue"."discovered_deadline" is
  'Live-scan reported deadline display string exactly as found (e.g. "Rolling"); not cast to a timestamp here.';
comment on column "public"."grant_sync_queue"."discovered_citation_url" is
  'The web citation URL that verified the live-scan discovery this turn.';

-- Attribution lookups (discoveries for an org) stay cheap without scanning the
-- queue. Partial: only discovery rows carry a nonprofit id.
create index if not exists "idx_grant_sync_queue_discovered_nonprofit"
  on "public"."grant_sync_queue" ("discovered_nonprofit_id")
  where ("discovered_nonprofit_id" is not null);
