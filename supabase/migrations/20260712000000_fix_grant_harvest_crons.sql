-- ============================================================================
-- Fix grant-harvest cron jobs
-- ============================================================================
-- WHAT
--   Rewrite the three grant-harvest cron jobs to the working Vault secret
--   pattern and repoint them at the current (July rebuild) functions:
--     1. nightly-grant-discovery       -> POST /functions/v1/grant-ingestor {"action":"run-sync"}   (daily)
--     2. grant-worker-drain (NEW)       -> POST /functions/v1/grant-worker    {"action":"process-next"} (every 10 min)
--     3. nightly-grant-quality-refresh  -> POST /functions/v1/grant-auto-refresh (daily, unchanged target)
--
-- WHY
--   jobid 5 (nightly-grant-discovery) and jobid 6 (nightly-grant-quality-refresh)
--   failed every night with:
--     ERROR: unrecognized configuration parameter "app.settings.supabase_url"
--   because their commands read current_setting('app.settings.supabase_url' /
--   'service_role_key'), GUCs that do not exist in this project. The working cron
--   (jobid 17, claw-grant-deadline-check) instead reads from vault.decrypted_secrets,
--   where secrets named 'supabase_url' and 'service_role_key' DO exist. jobid 5 also
--   pointed at the retired March function daily-grant-discovery rather than the
--   producer grant-ingestor, and nothing was draining grant-worker's queue.
--
-- HOW
--   We use cron.schedule(jobname, schedule, command), which upserts by job name, so
--   this migration is idempotent and does not depend on environment-specific jobids.
--   The command bodies mirror jobid 17's Vault construction exactly (WITH s AS (...)
--   selecting decrypted_secret, guarded by s.url IS NOT NULL AND s.key IS NOT NULL).
--
-- Landing this migration does NOT run the harvest. Activation is manual (see the
-- feat/grant-harvest-fix report): apply migration, ship grant-ingestor + grant-worker,
-- then confirm grant_opportunities.last_seen_at freshens and the queue drains.
-- ============================================================================

-- 1. Producer: nightly full sync (CA CKAN + Grants.gov Search2 direct-insert).
select cron.schedule(
  'nightly-grant-discovery',
  '0 10 * * *',
  $job$
  with s as (
    select
      (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
      (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
  )
  select net.http_post(
    url := s.url || '/functions/v1/grant-ingestor',
    headers := jsonb_build_object('Authorization', 'Bearer ' || s.key, 'Content-Type', 'application/json'),
    body := '{"action": "run-sync"}'::jsonb
  ) from s where s.url is not null and s.key is not null;
  $job$
);

-- 2. Consumer: frequent queue drain (user_upload dropzone items -> grant-worker).
select cron.schedule(
  'grant-worker-drain',
  '*/10 * * * *',
  $job$
  with s as (
    select
      (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
      (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
  )
  select net.http_post(
    url := s.url || '/functions/v1/grant-worker',
    headers := jsonb_build_object('Authorization', 'Bearer ' || s.key, 'Content-Type', 'application/json'),
    body := '{"action": "process-next"}'::jsonb
  ) from s where s.url is not null and s.key is not null;
  $job$
);

-- 3. Quality refresh: convert to the Vault pattern (target function unchanged).
select cron.schedule(
  'nightly-grant-quality-refresh',
  '0 11 * * *',
  $job$
  with s as (
    select
      (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
      (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
  )
  select net.http_post(
    url := s.url || '/functions/v1/grant-auto-refresh',
    headers := jsonb_build_object('Authorization', 'Bearer ' || s.key, 'Content-Type', 'application/json'),
    body := '{"mode": "stale", "max_grants": 50}'::jsonb
  ) from s where s.url is not null and s.key is not null;
  $job$
);
