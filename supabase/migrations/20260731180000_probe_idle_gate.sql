-- Stop paying to monitor an idle product.
--
-- MEASURED, not estimated. `phil_llm_calls` shows exactly 144 model calls per
-- day, every day, all of them `phil-v3`, at roughly $5.70/day and ~$170/month.
-- 144 is 24 x 6: the `prod-truth-probe` cron firing every ten minutes forever.
-- In the last 24 hours, 119 turns were recorded and 2 of them were real. The
-- probe is 98% of all traffic and effectively 100% of the bill, with zero users.
--
-- THE PROBE IS STILL WORTH HAVING. It is what would tell us Phil is broken
-- before a customer does, and it is what surfaced the 2026-07-31 abstain
-- incident. The goal is not to blind ourselves, it is to stop paying full price
-- to watch a product nobody is using yet.
--
-- THE DESIGN: the cron keeps firing every ten minutes, but the EXPENSIVE part
-- becomes conditional. The model is only invoked when it can tell us something:
--
--   ACTIVE  real (non-probe) traffic in the last hour  -> POST to the probe
--           function exactly as before. Full coverage, unchanged, and it turns
--           itself back on the moment a user appears.
--   FLOOR   no real traffic, but no real probe for 20h -> POST once. A daily
--           liveness check, so a silent breakage cannot hide for a week.
--   IDLE    otherwise -> write the heartbeat row DIRECTLY in SQL. No HTTP, no
--           model, no cost.
--
-- WHY WRITE AN IDLE HEARTBEAT INSTEAD OF SIMPLY SKIPPING. `prod_truth_watchdog`
-- pages when `prod_truth_heartbeat` goes quiet for 45 minutes. Slowing the probe
-- without accounting for that would page every 45 minutes forever. Emitting a
-- cheap heartbeat keeps the existing alarm honest and UNCHANGED: no rewrite of a
-- live, working alerting function to accommodate a cost optimization. The
-- heartbeat carries `status = 'idle'` and a reason, so the distinction between
-- "checked and healthy" and "not checked, nobody home" is recorded rather than
-- blurred.
--
-- Cost after this change, at zero users: one probe per day, about $0.04, or
-- roughly $1.20/month. It scales back up on its own with real usage, which is
-- the property we actually wanted: pay for monitoring in proportion to having
-- something to monitor.
--
-- No schema change. No edge function change, so this needs no ship:edge and
-- takes effect on the next cron tick.

-- ---------------------------------------------------------------------------
-- Is anyone actually using Phil right now?
--
-- Deliberately EXCLUDES the probe's own question, or the probe would observe
-- itself and conclude the product is busy. That is the same predicate
-- `phil_grader_eligible_turns` uses, and for the same reason.
-- ---------------------------------------------------------------------------
create or replace function public.phil_has_real_traffic(
  p_within interval default interval '1 hour'
)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $fn$
  select exists (
    select 1 from public.phil_turns t
    where t.created_at > now() - p_within
      and t.question not like 'In one sentence, what would you help our team with today?%'
  );
$fn$;

revoke all on function public.phil_has_real_traffic(interval) from public, anon, authenticated;

comment on function public.phil_has_real_traffic(interval) is
  'True when a non-probe turn happened recently. Gates paid monitoring so an idle product costs nothing to watch.';

-- ---------------------------------------------------------------------------
-- Reschedule the probe with the cost gate inline.
--
-- Same cadence, same endpoint, same payload. The only change is the WHERE that
-- decides whether the paid call happens at all, plus the free heartbeat when it
-- does not.
-- ---------------------------------------------------------------------------
do $do$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron absent, leaving probe schedule untouched.';
    return;
  end if;

  perform cron.unschedule('prod-truth-probe')
    where exists (select 1 from cron.job where jobname = 'prod-truth-probe');

  perform cron.schedule(
    'prod-truth-probe',
    '*/10 * * * *',
    $job$
    WITH gate AS (
      SELECT
        public.phil_has_real_traffic(interval '1 hour') AS active,
        COALESCE(
          (SELECT max(created_at) FROM public.prod_truth_heartbeat
            WHERE probe = 'phil-v3' AND status <> 'idle'),
          'epoch'::timestamptz
        ) < now() - interval '20 hours' AS floor_due
    ),
    s AS (
      SELECT
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'supabase_url') AS url,
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key') AS key
    ),
    paid AS (
      SELECT net.http_post(
        url := s.url || '/functions/v1/prod-truth-probe',
        headers := jsonb_build_object(
          'Authorization', 'Bearer ' || s.key,
          'Content-Type', 'application/json'
        ),
        body := '{"probe":"phil-v3"}'::jsonb
      ) AS request_id
      FROM s, gate
      WHERE s.url IS NOT NULL AND s.key IS NOT NULL
        AND (gate.active OR gate.floor_due)
    ),
    free AS (
      INSERT INTO public.prod_truth_heartbeat (probe, status, detail)
      SELECT 'phil-v3', 'idle', jsonb_build_object(
        'reason', 'no real traffic in the last hour; paid probe skipped',
        'daily_floor_due', gate.floor_due
      )
      FROM gate
      WHERE NOT (gate.active OR gate.floor_due)
      RETURNING id
    )
    SELECT (SELECT count(*) FROM paid) + (SELECT count(*) FROM free);
    $job$
  );

  raise notice 'prod-truth-probe rescheduled with the idle cost gate.';
end;
$do$;
