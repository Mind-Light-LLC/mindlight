-- ============================================================================
-- daily-connector-sync: scheduled sweep of QuickBooks + Plaid connectors
-- ============================================================================
-- WHY
--   Before this job, NO schedule existed for any finance connector. QuickBooks
--   synced only when a human found "Sync Now" in Settings > Integrations, and
--   Plaid moved only when Plaid pushed a webhook. A workspace whose admin
--   connected books once and never returned showed month-old numbers on the
--   Financial management tab with nothing anywhere saying so. The Overview
--   panel derives cash, burn, and program spend from financial_transactions;
--   those figures are only honest if the feeds behind them refresh themselves.
--
-- WHAT
--   One pg_cron job, daily at 10:00 UTC, posting to integration-api's
--   scheduled-sync action with the service-role bearer. The action (gated by
--   exact service-role bearer equality, the outbox-dispatcher pattern) runs a
--   CDC incremental for every enabled QuickBooks connector and a
--   /transactions/sync for every org with active Plaid Items, stalest first,
--   capped at 25 orgs per provider per run.
--
-- HOW
--   cron.schedule(jobname, schedule, command) upserts by job name, so this is
--   idempotent and does not depend on environment-specific jobids. Credentials
--   come from Vault ('supabase_url', 'service_role_key'), the single source
--   established by 20260802210500_cron_credential_single_source.sql. The
--   "where s.url is not null and s.key is not null" guard means a missing
--   Vault secret degrades the job to a no-op rather than firing a request
--   with a null bearer.
--
-- SAFETY
--   Additive and reversible (cron.unschedule('daily-connector-sync') undoes
--   it). No DDL, no schema change, no row is touched by this migration itself.
--   The job's writes are the same writes a human pressing "Sync Now" causes,
--   idempotent upserts keyed on (nonprofit_id, source, external_id).
--   NOTE: the Vault secret 'service_role_key' was observed carrying an
--   anon-role key on 2026-08-02 (all Vault-reading cron jobs 401 until a human
--   rewrites it). This job joins the same single credential store on purpose:
--   the one human fix repairs every job at once.
-- ============================================================================

select cron.schedule(
  'daily-connector-sync',
  '0 10 * * *',
  $job$
  with s as (
    select
      (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
      (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
  )
  select net.http_post(
    url := s.url || '/functions/v1/integration-api',
    headers := jsonb_build_object('Authorization', 'Bearer ' || s.key, 'Content-Type', 'application/json'),
    body := '{"action": "scheduled-sync", "limit": 25}'::jsonb
  ) from s where s.url is not null and s.key is not null;
  $job$
);
