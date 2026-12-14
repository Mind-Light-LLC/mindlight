-- 20261020210756_task_chains_revive.sql
--
-- Allocated by: npm run migrations:new -- task_chains_revive
--
-- ============================================================================
-- Widget task chains start on install and come back when they die (RV3)
-- ============================================================================
-- WHY
--   An org's widget tasks run on two self-renewing jobs in public.phil_jobs:
--   a `task_schedule` chain (scheduled runs) and a `task_event_watch` chain
--   (Trail events such as a gift). Until this migration only the Run now
--   button (task-run-now) seeded them. Read on prod 2026-10-20: both chains on
--   the demo org were seeded by Run now on 2026-10-13 17:24, the minute the two
--   installs were created, and nothing else has ever seeded one. So a task
--   installed without pressing Run now never ran, and a chain that ended
--   (flag off, nothing listening, a job that failed out of its retries) stayed
--   ended until someone pressed the button again.
--
-- WHAT IT DOES
--   public.task_chains_ensure(org, force)
--     For one org with the `widgets` flag on and a live task install (enabled,
--     not retired, not deleted, template kind task, template not deleted):
--       - a `task_schedule` tick at the next minute when an install has a
--         schedule and no schedule tick is pending or processing;
--       - a `task_event_watch` tick at the next even minute when an install
--         listens for a sourced trigger and no watch tick is pending or
--         processing. It resumes from the furthest cursor of the org's last
--         ten watch ticks (the rule trailStore.ts lastWatchCursor applies), else
--         the org clock, else 0, so events between a chain's death and its
--         revival are still read. The watcher drops anything older than a day.
--     NEVER TWO CHAINS. A per-org transaction advisory lock serializes every
--     ensure for the org, the pending-or-processing check runs under it, and
--     the insert uses the same idempotency keys the Edge side uses
--     (`schedule:<minute>`, `watch:<even minute>`, uq_phil_jobs_idempotency),
--     so a concurrent Run now seed for the same minute collapses into one row.
--     A slot whose key a dead tick still holds is skipped for the next one
--     (up to five), so a chain that died a minute ago still comes back; the
--     prod dry run found that case on its first pass.
--     DAMPER. Without force, a chain whose newest tick ended on purpose (its
--     result carries `stopped`, for example events_off) within the last hour,
--     with no install changed since, is left alone, so a deliberate stop is
--     retried hourly rather than every five minutes.
--   trigger task_installs_ensure_chains
--     AFTER INSERT, and AFTER UPDATE of level, enabled, schedule, retired_at,
--     deleted_at, template_id or pinned_version, ensures the org's chains with
--     force. Every install path (task bank, widget layout, placement, seed)
--     writes task_installs directly, so the table is the one place all of them
--     meet. A failure is a warning and never blocks the install write.
--   public.task_chains_revive()
--     Ensures every org with a live install. Scheduled every five minutes as
--     pg_cron job `task-chains-revive`. One org's failure is a warning and the
--     sweep goes on.
--
-- KEPT IN STEP WITH EDGE (pinned by supabase/functions/tests/task-chains-revive.test.ts)
--   The sourced trigger list is events.ts SOURCED_TRIGGERS; the schedule words
--   are schedule.ts TEMPLATE_SCHEDULE_CRON; job kinds, idempotency keys and
--   payload keys are the ones schedule.ts and events.ts write.
--
-- SAFETY
--   Additive: two functions, one trigger function, one trigger, one cron job.
--   No table, column or policy changes. All three functions are SECURITY
--   DEFINER with search_path '', revoked from public, anon and authenticated;
--   service_role may call the two entry points. They write phil_jobs rows on
--   the worker lane only for the org named by the install row, as the
--   install's own adder or installer, never from a request body.
-- ============================================================================

create or replace function public.task_chains_ensure(
  p_nonprofit_id text,
  p_force boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  -- sourced-triggers:begin (events.ts SOURCED_TRIGGERS)
  v_sourced constant text[] := array[
    'gift.received',
    'team.member_joined',
    'event.rsvp_received',
    'fund.restriction_expiring',
    'grant.deadline_approaching',
    'grant.report_due',
    'event.ended'
  ];
  -- sourced-triggers:end
  -- schedule-words:begin (schedule.ts TEMPLATE_SCHEDULE_CRON)
  v_words constant text[] := array['daily', 'weekly', 'monthly'];
  -- schedule-words:end
  v_minute timestamptz := date_trunc('minute', now());
  v_schedule_at timestamptz;
  v_watch_at timestamptz;
  v_iso text;
  v_actor uuid;
  v_scheduled boolean;
  v_listening boolean;
  v_changed timestamptz;
  v_cursor bigint;
  v_rows integer;
  v_try integer;
  v_schedule text := 'none';
  v_watch text := 'none';
begin
  if p_nonprofit_id is null or p_nonprofit_id = '' then
    return jsonb_build_object('skipped', 'no_org');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('task_chains:' || p_nonprofit_id, 0));

  if not exists (
    select 1 from public.org_feature_flags f
    where f.nonprofit_id = p_nonprofit_id
      and f.flag_key = 'widgets'
      and f.enabled
      and f.deleted_at is null
  ) then
    return jsonb_build_object('skipped', 'flag_off');
  end if;

  -- The person a chain runs for: the oldest live install's adder, else its installer.
  select
    (array_agg(coalesce(i.added_by, i.installed_by) order by i.created_at, i.id))[1],
    coalesce(bool_or(
      i.schedule is not null
      or (t.descriptor -> 'trigger' ->> 'schedule') is not null
      or t.schedule = any (v_words)
    ), false),
    coalesce(bool_or(
      coalesce(
        t.descriptor -> 'trigger' ->> 'event',
        case when t.schedule = 'on_event' then t.schedule_event end
      ) = any (v_sourced)
    ), false),
    max(i.updated_at)
  into v_actor, v_scheduled, v_listening, v_changed
  from public.task_installs i
  join public.task_templates t on t.id = i.template_id
  where i.nonprofit_id = p_nonprofit_id
    and i.enabled
    and i.retired_at is null
    and i.deleted_at is null
    and coalesce(i.added_by, i.installed_by) is not null
    and t.kind = 'task'
    and t.deleted_at is null;

  if v_actor is null then
    return jsonb_build_object('skipped', 'no_live_install');
  end if;

  if v_scheduled then
    if exists (
      select 1 from public.phil_jobs j
      where j.nonprofit_id = p_nonprofit_id
        and j.job_type = 'task_schedule'
        and j.status in ('pending', 'processing')
    ) then
      v_schedule := 'running';
    elsif not p_force and exists (
      select 1 from (
        select j.status, j.result, j.finished_at from public.phil_jobs j
        where j.nonprofit_id = p_nonprofit_id and j.job_type = 'task_schedule'
        order by j.created_at desc limit 1
      ) last
      where last.status = 'completed'
        and last.result ? 'stopped'
        and last.finished_at > now() - interval '1 hour'
        and v_changed <= last.finished_at
    ) then
      v_schedule := 'damped';
    else
      -- A minute whose key a dead tick still holds (cancelled, failed, or
      -- completed seconds ago) cannot take a row, so try the next few.
      v_schedule := 'blocked';
      for v_try in 1..5 loop
        v_schedule_at := v_minute + make_interval(mins => v_try);
        v_iso := to_char(v_schedule_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS".000Z"');
        insert into public.phil_jobs
          (nonprofit_id, user_id, job_type, status, lane, payload, idempotency_key, run_after)
        values (
          p_nonprofit_id, v_actor, 'task_schedule', 'pending', 'worker',
          jsonb_build_object('fireAt', v_iso, 'seededBy', 'task_chains_ensure'),
          'schedule:' || v_iso, v_schedule_at
        )
        on conflict (nonprofit_id, job_type, idempotency_key)
          where idempotency_key is not null do nothing;
        get diagnostics v_rows = row_count;
        if v_rows > 0 then
          v_schedule := 'seeded';
          exit;
        end if;
      end loop;
    end if;
  end if;

  if v_listening then
    if exists (
      select 1 from public.phil_jobs j
      where j.nonprofit_id = p_nonprofit_id
        and j.job_type = 'task_event_watch'
        and j.status in ('pending', 'processing')
    ) then
      v_watch := 'running';
    elsif not p_force and exists (
      select 1 from (
        select j.status, j.result, j.finished_at from public.phil_jobs j
        where j.nonprofit_id = p_nonprofit_id and j.job_type = 'task_event_watch'
        order by j.created_at desc limit 1
      ) last
      where last.status = 'completed'
        and last.result ? 'stopped'
        and last.finished_at > now() - interval '1 hour'
        and v_changed <= last.finished_at
    ) then
      v_watch := 'damped';
    else
      select max(c) into v_cursor
      from (
        select coalesce(
          case when (j.result ->> 'cursor') ~ '^\d{1,15}$' then (j.result ->> 'cursor')::bigint end,
          case when (j.payload ->> 'afterClock') ~ '^\d{1,15}$'
            then (j.payload ->> 'afterClock')::bigint end
        ) as c
        from public.phil_jobs j
        where j.nonprofit_id = p_nonprofit_id and j.job_type = 'task_event_watch'
        order by j.run_after desc
        limit 10
      ) recent;
      if v_cursor is null then
        select c.clock into v_cursor from audit.org_clocks c where c.nonprofit_id = p_nonprofit_id;
      end if;
      -- The next even minute strictly after this one (events.ts nextWatchAt),
      -- else the even minutes after it when a dead tick still holds the key.
      v_watch := 'blocked';
      for v_try in 1..5 loop
        v_watch_at := to_timestamp(floor(extract(epoch from v_minute) / 120) * 120 + 120 * v_try);
        v_iso := to_char(v_watch_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS".000Z"');
        insert into public.phil_jobs
          (nonprofit_id, user_id, job_type, status, lane, payload, idempotency_key, run_after)
        values (
          p_nonprofit_id, v_actor, 'task_event_watch', 'pending', 'worker',
          jsonb_build_object(
            'fireAt', v_iso,
            'afterClock', coalesce(v_cursor, 0),
            'seededBy', 'task_chains_ensure'
          ),
          'watch:' || v_iso, v_watch_at
        )
        on conflict (nonprofit_id, job_type, idempotency_key)
          where idempotency_key is not null do nothing;
        get diagnostics v_rows = row_count;
        if v_rows > 0 then
          v_watch := 'seeded';
          exit;
        end if;
      end loop;
    end if;
  end if;

  return jsonb_build_object('schedule', v_schedule, 'watch', v_watch);
end;
$fn$;

comment on function public.task_chains_ensure(text, boolean) is
  'RV3: start an org''s task_schedule and task_event_watch chains when a live install needs one and none is pending or processing. Idempotent, one chain per kind per org.';

create or replace function public.task_chains_revive()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  r record;
  v_out jsonb;
  v_orgs integer := 0;
  v_seeded integer := 0;
  v_failed integer := 0;
begin
  for r in
    select distinct i.nonprofit_id
    from public.task_installs i
    where i.enabled and i.retired_at is null and i.deleted_at is null
  loop
    v_orgs := v_orgs + 1;
    begin
      v_out := public.task_chains_ensure(r.nonprofit_id, false);
      if v_out ->> 'schedule' = 'seeded' or v_out ->> 'watch' = 'seeded' then
        v_seeded := v_seeded + 1;
      end if;
    exception when others then
      v_failed := v_failed + 1;
      raise warning 'task_chains_revive: org % not ensured (%)', r.nonprofit_id, sqlerrm;
    end;
  end loop;
  return jsonb_build_object('orgs', v_orgs, 'seeded', v_seeded, 'failed', v_failed);
end;
$fn$;

comment on function public.task_chains_revive() is
  'RV3: every five minutes (pg_cron task-chains-revive), ensure the task chains of every org with a live install.';

create or replace function public.task_installs_ensure_chains()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  begin
    perform public.task_chains_ensure(new.nonprofit_id, true);
  exception when others then
    raise warning 'task_installs_ensure_chains: chains not ensured for org % (%)',
      new.nonprofit_id, sqlerrm;
  end;
  return null;
end;
$fn$;

drop trigger if exists task_installs_ensure_chains on public.task_installs;
create trigger task_installs_ensure_chains
  after insert or update of level, enabled, schedule, retired_at, deleted_at, template_id, pinned_version
  on public.task_installs
  for each row execute function public.task_installs_ensure_chains();

revoke all on function public.task_chains_ensure(text, boolean) from public, anon, authenticated;
revoke all on function public.task_chains_revive() from public, anon, authenticated;
revoke all on function public.task_installs_ensure_chains() from public, anon, authenticated;
grant execute on function public.task_chains_ensure(text, boolean) to service_role;
grant execute on function public.task_chains_revive() to service_role;

do $migration$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron is not installed; task-chains-revive not scheduled';
    return;
  end if;
  perform cron.schedule(
    'task-chains-revive',
    '*/5 * * * *',
    $cmd$ select public.task_chains_revive(); $cmd$
  );
end
$migration$;
