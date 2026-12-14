-- ============================================================================
-- One credential store for the cron fleet: Vault, and a detector to keep it so
-- ============================================================================
-- WHAT
--   1. Records, durably and where a cron author will actually look, that
--      vault.decrypted_secrets is the only store for cron credentials.
--   2. Installs public.cron_credential_sources, a read-only view that classifies
--      every scheduled job by where it gets its bearer token, so the claim in
--      point 1 is continuously checkable instead of a one-time assertion.
--
--   No GUC is created. app.settings.service_role_key and app.settings.supabase_url
--   are deliberately left undefined. That is the decision this migration records,
--   and the reasoning is below because it is the non-obvious part.
--
-- WHY LEAVING THE SETTING UNSET IS THE SAFE CHOICE
--   After 20260802210000, nothing in the database reads
--   current_setting('app.settings.service_role_key'). The tempting cleanup is to
--   define the GUC so it is "not broken". That would be a mistake, for a reason
--   worth writing down:
--
--   An undefined GUC is already fail-closed. The single-argument form of
--   current_setting() RAISES on an undefined parameter; it does not return NULL.
--   Job 7 proved this 22 consecutive times over five months, aborting before it
--   could send anything. Defining the GUC would convert that loud, logged,
--   request-free SQL error into a successful HTTP call carrying a second,
--   independently drifting copy of a credential. The failure mode would become a
--   silent 401 against a stale key.
--
--   That is not hypothetical. It is the shape of the live 2026-08-02 incident,
--   in which the Vault copy of service_role_key was overwritten with a key whose
--   role claim is 'anon'. One store that can be wrong is an outage a human
--   fixes once. Two stores that can disagree is an outage that looks fixed.
--
--   So the honest posture is: leave it undefined, because undefined is the
--   enforcement. Nothing further is required to make a future job that reads it
--   fail. It already cannot succeed.
--
-- WHY THIS IS A DETECTOR AND NOT A GUARD
--   The stronger-sounding option is a mechanism that PREVENTS a future job from
--   being scheduled against a GUC. Postgres cannot do that soundly here, and
--   claiming otherwise would be worse than claiming nothing:
--
--   * Event triggers fire on DDL. cron.schedule(...) is an ordinary function
--     call, so no event trigger observes it.
--   * The only interception point is a trigger on cron.job. That table is owned
--     by supabase_admin and is managed by the pg_cron extension. A trigger there
--     that raised would break scheduling for all 31 jobs, would run outside our
--     ownership, and would be silently dropped or broken by an extension
--     upgrade. Trading a detectable single-job defect for an undetectable
--     fleet-wide outage vector is a bad trade, so it is not made here.
--
--   What is genuinely enforceable is visibility. The view below turns "are all
--   authenticated cron jobs on the Vault?" into one query that anyone, or the
--   weekly db-health digest, can run and get a current answer to. The five-month
--   survival of job 7 was an observability failure, and this is the instrument
--   that addresses it. It reports; it does not prevent, and it should never be
--   described as preventing.
--
-- SAFETY
--   Additive and read-only. One view over cron.job plus comments. No job is
--   rescheduled, no GUC is set, no secret is read, stored or moved.
--
--   Access: cron.job carries RLS (policy cron_job_policy, USING username =
--   CURRENT_USER), which is why anon and authenticated see zero rows from it
--   today despite holding the SELECT grant. A view executes as its owner and
--   would therefore BYPASS that filter, so the grants below are explicit rather
--   than inherited. Supabase's default privileges on schema public grant to
--   anon and authenticated, so silence here would have been a regression.
--   Command text carries no secret values (only Vault lookups by name), but the
--   internal function routes are not public information.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- The detector. One row per scheduled job, classified by credential source.
-- ---------------------------------------------------------------------------
create or replace view public.cron_credential_sources as
select
  j.jobid,
  j.jobname,
  j.schedule,
  j.active,
  case
    -- No Authorization header at all: pure SQL job, needs no credential.
    when j.command !~* 'Authorization'                    then 'none'
    -- The sanctioned store.
    when j.command ~* 'vault\.decrypted_secrets'          then 'vault'
    -- The retired March idiom. Undefined GUC, so these jobs raise and send nothing.
    when j.command ~* 'current_setting\s*\(\s*''app\.settings' then 'guc'
    else 'other'
  end as credential_source,
  -- Never the value. A boolean answer to "is a key pasted into this command?",
  -- so the "no literals anywhere in the fleet" claim stays continuously true
  -- rather than being re-established by hand each time someone wonders.
  (j.command ~* 'Bearer\s+(eyJ|sb_secret_)') as embeds_literal_key
from cron.job j;

comment on view public.cron_credential_sources is
  'Credential-source classification for every pg_cron job. Expected steady state: credential_source is only ever ''vault'' or ''none'', and embeds_literal_key is false for every row. A ''guc'' or ''other'' row, or any true embeds_literal_key, is drift and should be repaired in a migration. This view DETECTS drift, it does not prevent it: cron.schedule is a function call, so no event trigger can gate it. Never exposes secret values, only the store each job reads from.';

-- Ops-only, same posture as db_health_snapshots. See the SAFETY note above:
-- a view bypasses the RLS that currently hides cron.job from these roles.
revoke all on public.cron_credential_sources from anon, authenticated;

-- ---------------------------------------------------------------------------
-- The doctrine, parked where a cron author looks. This replaces the March
-- comment ("Nightly grant refresh automation ..."), which described one feature
-- rather than the extension and has been stale since the July rebuild.
-- ---------------------------------------------------------------------------
comment on extension pg_cron is
  'Scheduled jobs. CREDENTIAL RULE: a job needing a service-role bearer reads it from vault.decrypted_secrets by name (''supabase_url'', ''service_role_key''), guarded by "where url is not null and key is not null". Do NOT use current_setting(''app.settings.*''): those GUCs are deliberately undefined, so such a job raises and sends nothing (22 consecutive failures of weekly-grant-deep-quality, 2026-03 to 2026-08). Do NOT paste a key literal. Verify the fleet with: select * from public.cron_credential_sources where credential_source not in (''vault'',''none'') or embeds_literal_key;';
