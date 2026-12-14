-- 20260928002950_connector_sync_every_15_minutes.sql
--
-- Allocated by: npm run migrations:new -- connector_sync_every_15_minutes
--
-- ============================================================================
-- connector-sync: every enabled connector, every fifteen minutes
-- ============================================================================
-- WHY
--   20260817182132 scheduled `daily-connector-sync` at 10:00 UTC, and the
--   handler behind it swept QuickBooks and Plaid only. Every CRM connector,
--   Little Green Light included, refreshed only when a person pressed Sync in
--   Settings. Organizations were told their data refreshes every fifteen to
--   twenty minutes; nothing kept that promise. Read on production 2026-09-27:
--   cron.job 46, one daily job, zero rows on integration_sync_runs ever.
--
-- WHAT
--   Replaces the daily job with `connector-sync` on a fifteen-minute tick,
--   posting the same `scheduled-sync` action to integration-api with the Vault
--   service-role bearer. The handler (integration-api/lib/scheduledSweep.ts)
--   now sweeps every enabled row on integration_connectors that is DUE by its
--   provider's interval (fifteen minutes for providers with a true incremental
--   path, an hour for full-walk providers), stalest first, capped at 25 per
--   tick, plus every org's active Plaid Items. A tick with nothing due costs
--   one HTTP call and two reads.
--
-- HOW
--   cron.schedule upserts by job name, so this is idempotent. The old job is
--   unscheduled by name inside a guard, because cron.unschedule raises when the
--   name is absent and a re-run on a database that never had it must not fail.
--   Credentials come from Vault ('supabase_url', 'service_role_key'), the single
--   source established by 20260802210500; a missing secret degrades the job to
--   a no-op rather than firing with a null bearer.
--
-- SAFETY
--   Additive and reversible: cron.unschedule('connector-sync') undoes it and
--   20260817182132 can be re-run to restore the daily job. No DDL, no schema
--   change, no row touched by this migration itself. The job's writes are the
--   same idempotent upserts a person pressing Sync causes.
-- ============================================================================

do $$
begin
  if exists (select 1 from cron.job where jobname = 'daily-connector-sync') then
    perform cron.unschedule('daily-connector-sync');
  end if;
end
$$;

select cron.schedule(
  'connector-sync',
  '*/15 * * * *',
  $job$
  with s as (
    select
      (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
      (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
  )
  select net.http_post(
    url := s.url || '/functions/v1/integration-api',
    headers := jsonb_build_object('Authorization', 'Bearer ' || s.key, 'Content-Type', 'application/json'),
    body := '{"action": "scheduled-sync", "limit": 25}'::jsonb,
    timeout_milliseconds := 120000
  ) from s where s.url is not null and s.key is not null;
  $job$
);
