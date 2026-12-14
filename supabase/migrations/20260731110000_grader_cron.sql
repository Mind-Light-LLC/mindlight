-- Loop 4, switched on: the online grader runs on pg_cron, and a watchdog goes red
-- when it stops.
--
-- WHY THIS EXISTS. Every script for loop 4 already existed and none of them ran.
-- The nightly workflow that was supposed to drive them lives on GitHub Actions,
-- which is billing-dead for this org, so `phil_online_grades` has zero rows while
-- `phil_turns` gains rows every day. This migration moves the schedule into the
-- database, next to the 28 cron jobs that already work, and adds a dead-man so a
-- second silent stall cannot go unnoticed for months.
--
-- THREE THINGS THE PREFLIGHT CAUGHT, each of which would have shipped broken:
--
-- 1. `phil_online_grades.assistant_run_id` is NOT NULL with an FK to
--    `phil_assistant_runs`, the retired legacy table (92 rows, last write
--    2026-06-16). The live table is `phil_turns` (748 rows, still growing). As
--    the schema stood, a grade for a real turn was physically impossible to
--    insert. Fixed here additively: the column becomes nullable, `turn_id` is
--    added alongside it, and a CHECK requires exactly one source.
--
-- 2. 693 of 748 turns are the `prod-truth-probe` capability question, fired every
--    10 minutes. Grading them would bill forever to re-score one string and would
--    drown the corpus. Eligibility excludes them, in ONE place, so the worker and
--    the watchdog cannot disagree about what "should have been graded" means.
--
-- 3. A naive "no new grade in 48h" dead-man would page constantly. Only ~55
--    non-probe turns exist, so once they are graded there is legitimately nothing
--    to do. The correct signal is BACKLOG: turns old enough that they should have
--    been graded and were not. Silence with an empty backlog is healthy.

-- ---------------------------------------------------------------------------
-- 1. Let a grade point at a phil_turns row
-- ---------------------------------------------------------------------------
alter table public.phil_online_grades
  alter column assistant_run_id drop not null;

alter table public.phil_online_grades
  add column if not exists turn_id uuid references public.phil_turns (id) on delete cascade;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'phil_online_grades_one_source'
  ) then
    alter table public.phil_online_grades
      add constraint phil_online_grades_one_source
      check (num_nonnulls(assistant_run_id, turn_id) = 1);
  end if;
end;
$$;

comment on column public.phil_online_grades.turn_id is
  'The graded phil_turns row. Exactly one of turn_id / assistant_run_id is set.';

-- One grade per turn PER RUBRIC. Changing the rubric changes criteria_hash, so a
-- rubric change re-grades the corpus rather than being blocked by this index, and
-- the two verdicts stay side by side and comparable.
create unique index if not exists phil_online_grades_turn_criteria_uidx
  on public.phil_online_grades (turn_id, criteria_hash)
  where turn_id is not null;

create index if not exists phil_online_grades_created_at_idx
  on public.phil_online_grades (created_at desc);

-- ---------------------------------------------------------------------------
-- 2. ONE definition of "gradeable", shared by the worker and the watchdog
--
-- If these two ever drift, the watchdog alerts on work the worker would never
-- pick up, or stays quiet while a real backlog builds. Same predicate, one place.
-- ---------------------------------------------------------------------------
create or replace function public.phil_grader_eligible_turns(
  p_criteria_hash text,
  p_limit integer default 25
)
returns table (
  id uuid,
  nonprofit_id text,
  skill text,
  question text,
  answer text
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select t.id, t.nonprofit_id, t.skill, t.question, t.answer
  from public.phil_turns t
  where coalesce(length(btrim(t.answer)), 0) >= 40
    -- The prod-truth-probe capability question, every 10 minutes forever.
    and t.question not like 'In one sentence, what would you help our team with today?%'
    and not exists (
      select 1 from public.phil_online_grades g
      where g.turn_id = t.id and g.criteria_hash = p_criteria_hash
    )
  order by t.created_at desc
  limit greatest(1, least(coalesce(p_limit, 25), 200));
$$;

revoke all on function public.phil_grader_eligible_turns(text, integer) from public, anon, authenticated;

comment on function public.phil_grader_eligible_turns(text, integer) is
  'Turns that should be graded under the given rubric hash. Excludes the prod-truth probe.';

-- Backlog under ANY rubric: turns old enough to have been graded, that never were.
-- Deliberately hash-free so the watchdog does not need to know the rubric.
create or replace function public.phil_grader_backlog(
  p_older_than interval default interval '48 hours'
)
returns integer
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select count(*)::integer
  from public.phil_turns t
  where t.created_at < now() - p_older_than
    and coalesce(length(btrim(t.answer)), 0) >= 40
    and t.question not like 'In one sentence, what would you help our team with today?%'
    and not exists (select 1 from public.phil_online_grades g where g.turn_id = t.id);
$$;

revoke all on function public.phil_grader_backlog(interval) from public, anon, authenticated;

comment on function public.phil_grader_backlog(interval) is
  'Count of turns that should already be graded and are not. The dead-man signal for loop 4.';

-- ---------------------------------------------------------------------------
-- 3. The dead-man
--
-- A SEPARATE function rather than an edit to prod_truth_watchdog. That function
-- works today and pages on a different condition; rewriting it wholesale to
-- append a clause risks breaking a live alarm to add a new one. It reuses
-- prod_truth_alerts for re-alert suppression, so both alarms share one history.
-- ---------------------------------------------------------------------------
create or replace function public.phil_grader_watchdog()
returns void
language plpgsql
security definer
set search_path to 'public', 'extensions', 'vault', 'pg_temp'
as $$
declare
  alert_probe  text := 'phil-grader';
  realert_gap  interval := interval '12 hours';
  backlog      integer;
  last_alert   timestamptz;
  sb_url       text;
  sb_key       text;
begin
  backlog := public.phil_grader_backlog();

  -- No backlog means the worker is keeping up, OR there is genuinely nothing to
  -- grade. Both are healthy. Quiet is only alarming when work is waiting.
  if backlog = 0 then
    return;
  end if;

  select max(created_at) into last_alert
  from public.prod_truth_alerts
  where probe = alert_probe and kind = 'grader_stalled';

  if last_alert is not null and last_alert > now() - realert_gap then
    return;
  end if;

  select decrypted_secret into sb_url from vault.decrypted_secrets where name = 'supabase_url';
  select decrypted_secret into sb_key from vault.decrypted_secrets where name = 'service_role_key';

  if sb_url is null or sb_key is null then
    raise notice 'phil_grader_watchdog: vault secrets missing, cannot send alert.';
    return;
  end if;

  perform net.http_post(
    url := sb_url || '/functions/v1/send-email',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || sb_key,
      'Content-Type', 'application/json'
    ),
    body := jsonb_build_object(
      'to', 'dpujara@mindlight.studio',
      'template', 'prod-truth-alert',
      'props', jsonb_build_object(
        'kind', 'grader_stalled',
        'probe', alert_probe,
        'headline', 'The online grader has stalled',
        'detail', backlog || ' turn(s) older than 48h have never been graded.'
      )
    )
  );

  insert into public.prod_truth_alerts (probe, kind) values (alert_probe, 'grader_stalled');
end;
$$;

revoke all on function public.phil_grader_watchdog() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Schedule
--
-- Hourly, not every 10 minutes: grading is offline signal, nothing waits on it,
-- and a slower cadence keeps spend proportional to a corpus that grows slowly.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron absent, skipping grader schedule.';
    return;
  end if;

  perform cron.unschedule('phil-grader-worker')
    where exists (select 1 from cron.job where jobname = 'phil-grader-worker');
  perform cron.schedule(
    'phil-grader-worker',
    '15 * * * *',
    $job$
    WITH s AS (
      SELECT
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'supabase_url') AS url,
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key') AS key
    )
    SELECT net.http_post(
      url := s.url || '/functions/v1/phil-grader-worker',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || s.key,
        'Content-Type', 'application/json'
      ),
      body := '{"limit":25}'::jsonb
    ) FROM s WHERE s.url IS NOT NULL AND s.key IS NOT NULL;
    $job$
  );

  perform cron.unschedule('phil-grader-watchdog')
    where exists (select 1 from cron.job where jobname = 'phil-grader-watchdog');
  perform cron.schedule(
    'phil-grader-watchdog',
    '40 */6 * * *',
    $job$ SELECT public.phil_grader_watchdog(); $job$
  );

  raise notice 'Scheduled phil-grader-worker (hourly) and phil-grader-watchdog (every 6h).';
end;
$$;
