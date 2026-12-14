-- 20260917150424_outbox_monitors.sql
--
-- Allocated by: npm run migrations:new -- outbox_monitors
--
-- Outcome monitors, the database half (docs/engineering/FLAG_IT_PROGRAM.md,
-- section 2 hop 12, section 3, section 4 row T426). On 2026-09-16 one monitor
-- existed: the Phil probe with its 45-minute dead-man. Nothing alerted on
-- audit.outbox_dead_letters, so an outbox event that exhausted its eight
-- delivery attempts sat in the view until a person happened to query it. This
-- migration adds public.outbox_watchdog(), the SQL organ that turns a dead
-- letter into a prod_truth_alerts row within one minute; the drain
-- (20260803030000) then delivers that row the way it delivers every other.
--
-- SHAPE. The same organ as prod_truth_watchdog (20260721143500): pure SQL on
-- pg_cron, no Edge dependency, so a dead dispatcher still gets reported. It
-- counts dead letters newer than the last outbox_dead_letter alert row (every
-- dead letter when none exists), writes ONE row {probe 'outbox', kind
-- 'outbox_dead_letter', severity 'drain', ref 'outbox:<count>'} when the count
-- is above zero and no such row was written in the last 6 hours (the
-- prod_truth_watchdog re-alert gap), and returns the count. It sends nothing
-- itself: the drain owns delivery and reconciliation.
--
-- SEVERITY. Section 6 of the program lists "Probe failed, backup missing,
-- outbox dead letter, alert delivery failed" as one routing row: the drain,
-- coalesced per probe and kind, re-alert every 6 h. 20260917095739 names that
-- row 'drain' in prod_truth_alerts_severity_check, so a dead letter is 'drain'
-- by the table's own word, not by analogy.
--
-- WHAT "NEWER THAN THE LAST ALERT" MEANS. audit.outbox_dead_letters carries
-- occurred_at (the event's birth) and no timestamp for the attempt that killed
-- it, so the count keys on occurred_at. An event born before the last alert
-- and dead after it is not re-counted by this function; the view stays
-- readable and the drain's health function still shows it. A died_at on the
-- outbox is a separate cell.
--
-- DEPENDS ON 20260917095739_flag_it_tables (T421): the severity and ref
-- columns and the widened kind check. This file refuses to apply without them
-- rather than create a function that would fail on every cron tick. The kind
-- check is dropped by its live name and re-added with T421's nine values plus
-- outbox_dead_letter, after proving the live check holds no value outside that
-- list (so nothing that exists on production is ever dropped). The ref check
-- gains the outbox:<count> shape; the report and incident shapes are kept
-- verbatim.
--
-- SCHEDULE. Every minute on pg_cron, job name outbox-watchdog, unscheduled
-- first so re-running this file replaces rather than duplicates. The guard
-- tests for the cron objects themselves, not for the extension row, so the SQL
-- harness can stand in a stub and prove the job is registered; on production
-- (pg_cron 1.6.4, read 2026-09-17) both are true.
--
-- GRANTS. The function is born executable by PUBLIC and is revoked from
-- public, anon and authenticated; service_role keeps EXECUTE, matching the
-- live ACL of prod_truth_watchdog, so a person can run it by hand through the
-- service role. No table, no policy, no RLS change: prod_truth_alerts keeps
-- RLS on with no policies.
--
-- No explicit BEGIN/COMMIT: a self-committing migration escapes the
-- transaction a dry run wraps it in.

-- ---------------------------------------------------------------------------
-- 1. Preconditions: the T421 columns, and a kind check this file can widen
-- ---------------------------------------------------------------------------

do $$
declare
  v_def   text;
  v_live  text[];
  v_kept  constant text[] := array[
    'probe_failed', 'probe_silent', 'recovered', 'grader_stalled', 'backup_stale',
    'flag_received', 'incident_opened', 'incident_reopened', 'incident_recovered'
  ];
  v_extra text[];
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'prod_truth_alerts' and column_name = 'severity'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'prod_truth_alerts' and column_name = 'ref'
  ) then
    raise exception 'outbox_monitors: prod_truth_alerts has no severity or ref column. Apply 20260917095739_flag_it_tables first.'
      using errcode = 'object_not_in_prerequisite_state';
  end if;

  select pg_get_constraintdef(c.oid) into v_def
  from pg_constraint c
  where c.conrelid = 'public.prod_truth_alerts'::regclass
    and c.conname = 'prod_truth_alerts_kind_check';

  -- Every quoted literal in the live definition, whatever characters it holds.
  -- A value this file does not list would be dropped by the re-add below, so
  -- its presence stops the file.
  select coalesce(array_agg(m[1]), '{}'::text[]) into v_live
  from regexp_matches(coalesce(v_def, ''), '''([^'']*)''', 'g') as m;

  select coalesce(array_agg(k), '{}'::text[]) into v_extra
  from unnest(v_live) as k
  where k <> all (array_append(v_kept, 'outbox_dead_letter'));

  if cardinality(v_extra) > 0 then
    raise exception 'outbox_monitors: prod_truth_alerts_kind_check holds % which this file does not list; widen the list before applying.', v_extra
      using errcode = 'object_not_in_prerequisite_state';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2. prod_truth_alerts: the dead-letter kind, the outbox:<count> ref shape
-- ---------------------------------------------------------------------------

-- Widened, not replaced: the nine values 20260917095739 leaves stay.
alter table public.prod_truth_alerts
  drop constraint if exists prod_truth_alerts_kind_check;
alter table public.prod_truth_alerts
  add constraint prod_truth_alerts_kind_check
  check (kind in ('probe_failed', 'probe_silent', 'recovered', 'grader_stalled', 'backup_stale',
                  'flag_received', 'incident_opened', 'incident_reopened', 'incident_recovered',
                  'outbox_dead_letter'));

alter table public.prod_truth_alerts
  drop constraint if exists prod_truth_alerts_ref_check;
alter table public.prod_truth_alerts
  add constraint prod_truth_alerts_ref_check
  check (
    ref is null
    or ref ~ '^(report|incident):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or ref ~ '^outbox:[0-9]+$'
  );

comment on column public.prod_truth_alerts.ref is
  'What the alert is about: report:<uuid> or incident:<uuid> for a flag, outbox:<count> for a dead-letter alert (how many dead letters were newer than the previous alert). Null for probe and platform alerts.';

-- ---------------------------------------------------------------------------
-- 3. The watchdog
-- ---------------------------------------------------------------------------

create or replace function public.outbox_watchdog()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_probe       constant text     := 'outbox';
  v_kind        constant text     := 'outbox_dead_letter';
  v_realert_gap constant interval := interval '6 hours';
  v_last_alert  timestamptz;
  v_count       integer;
begin
  select max(a.created_at) into v_last_alert
  from public.prod_truth_alerts a
  where a.probe = v_probe and a.kind = v_kind;

  -- The view is security_invoker; inside this definer body the invoker is the
  -- owner, which is the only role that reads audit.* on production.
  select count(*)::integer into v_count
  from audit.outbox_dead_letters d
  where v_last_alert is null or d.occurred_at > v_last_alert;

  if v_count = 0 then
    return 0;
  end if;

  -- Already written for this burst: the drain is delivering it. Stay quiet.
  if v_last_alert is not null and v_last_alert > now() - v_realert_gap then
    return v_count;
  end if;

  insert into public.prod_truth_alerts (probe, kind, severity, ref)
  values (v_probe, v_kind, 'drain', 'outbox:' || v_count);

  return v_count;
end $$;

comment on function public.outbox_watchdog() is
  'Dead-letter monitor. Counts audit.outbox_dead_letters rows newer than the last outbox_dead_letter alert (all of them when none exists) and writes one prod_truth_alerts row {outbox, outbox_dead_letter, drain, outbox:<count>} when the count is above zero and no such row was written in the last 6 hours. Returns the count. Lives in SQL on pg_cron so a dead dispatcher is still reported; the drain delivers the row.';

revoke all on function public.outbox_watchdog() from public, anon, authenticated;
grant execute on function public.outbox_watchdog() to service_role;

-- ---------------------------------------------------------------------------
-- 4. Schedule: every minute, replacing any job of the same name
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regclass('cron.job') is null
     or to_regprocedure('cron.schedule(text,text,text)') is null then
    raise notice 'outbox_monitors: pg_cron absent, outbox-watchdog not scheduled.';
    return;
  end if;

  if exists (select 1 from cron.job where jobname = 'outbox-watchdog') then
    perform cron.unschedule('outbox-watchdog');
  end if;

  perform cron.schedule(
    'outbox-watchdog',
    '* * * * *',
    $job$ select public.outbox_watchdog(); $job$
  );

  raise notice 'Scheduled outbox-watchdog (every minute).';
end $$;
