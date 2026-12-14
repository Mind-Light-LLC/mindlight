-- 20260803031500_drop_backup_schemas.sql
--
-- Drops the stale backup objects that account for all 13 no_primary_key
-- advisories and a slice of unused_index noise. Human-directed on 2026-08-03
-- (destructive changes wait for a person; this one got an explicit "drop the
-- backup schemas"). Inventory verified by object on live immediately before
-- writing this file:
--
--   wipe_backup_20260619 (9 tables, ~15 MB): the pre-wipe snapshot of the old
--     2,605-org dataset from June 19 (nonprofits 2,605 rows, nonprofit_locations
--     2,580, public_map_items 2,580, _scope_ids 2,605, five near-empty others).
--   archive.purged_test_*_20260729 (3 tables): test-org rows purged off the live
--     map on July 29. The archive schema contains nothing else; the schema
--     itself is KEPT as the destination for future purges.
--   public.nonprofits_wipe_backup_20260622 (410 rows, ~3 MB): the June 22 wipe
--     backup.
--
-- After this drop, the only recovery path for that data is Supabase's own
-- point-in-time/scheduled backups. The wiped datasets have been superseded for
-- six-plus weeks; nothing in the product or repo reads any of these objects
-- (they are unreachable by application code and carry no policies).

drop table if exists public.nonprofits_wipe_backup_20260622;

drop table if exists archive.purged_test_audit_logs_20260729;
drop table if exists archive.purged_test_map_items_20260729;
drop table if exists archive.purged_test_nonprofits_20260729;

drop schema if exists wipe_backup_20260619 cascade;
