-- 20260917095739_flag_it_tables.sql
--
-- Allocated by: npm run migrations:new -- flag_it_tables
--
-- Flag it, the tables (docs/engineering/FLAG_IT_PROGRAM.md, T421). A person on
-- a nonprofit team presses Flag it on the page where something broke. The row
-- carries their one line, their own word for how bad it is, and the evidence
-- the client attached. The fix comes back to them on a trail they can read,
-- and they close it with That fixed it or reopen it with Still happening. On
-- 2026-09-16 none of that could be stored: no table, no incident, no outbox
-- event, no severity on the alert ledger. This migration gives each hop a row.
--
-- ADDS, additive only: public.incidents (one row per matched failure, platform
-- scoped), public.bug_reports (one row per flag), public.bug_report_trail
-- (append-only, the reporter's labels), the trail appender, the outbox emitter
-- (report.created and report.status_changed, fail-soft), the incident counter,
-- the trail guard, three functions (close, incident counts, quiet close), and
-- four columns plus a widened kind check on public.prod_truth_alerts. Nothing
-- is dropped, rewritten or backfilled; the one drop is the kind check, re-added
-- with every live value kept (five, read by object on 2026-09-17).
--
-- GRANTS. Every table is born granting anon SELECT (rxtm) and authenticated the
-- full verb set (pg_default_acl, read live); REVOKE ALL strips both. authenticated
-- gets SELECT on bug_reports and bug_report_trail behind the active-membership
-- shape of coordination_loops_select_org (read by object: an inline query on
-- nonprofit_team), and INSERT on bug_reports only as themselves, into their own
-- organization, as a fresh received flag, on the reporter's columns alone (a
-- column-level grant: live_at, ledger_ref, created_at, deleted_at and the source
-- columns are not theirs to write). No UPDATE or DELETE for authenticated
-- anywhere: closing goes through bug_report_close. incidents is the owner and
-- service_role only; a reporter learns counts through bug_report_incident_counts
-- and never another organization's name. prod_truth_alerts keeps its posture:
-- RLS on, no policies. Every function is born executable by PUBLIC and is
-- revoked at the end; the two definer functions a reporter calls check active
-- membership through public.coordination_is_member (both membership tables,
-- status honoured), which runs as the owner. The two shapes differ on purpose:
-- the policies mirror the newest landed policy by object, the functions use the
-- helper that honours nonprofit_admins too. When helper-based policies land
-- (T362), move these three policies to the same helper so both agree.
--
-- FAIL-SOFT. The outbox emit is wrapped: a failure raises a warning and the
-- reporter's insert still lands. The trail appender is not wrapped; a flag with
-- no Received line is worse than a refused insert.
--
-- No explicit BEGIN/COMMIT: a self-committing migration escapes the transaction
-- a dry run wraps it in.

-- ---------------------------------------------------------------------------
-- 1. incidents: one row per matched failure, across organizations
-- ---------------------------------------------------------------------------

create table if not exists public.incidents (
  id uuid primary key default gen_random_uuid(),
  tenant_id text constraint incidents_tenant_id_null check (tenant_id is null),
  signature text not null constraint incidents_signature_key unique,
  page text,
  error_signature text,
  release_sha text,
  title text,
  severity text constraint incidents_severity_check
    check (severity is null or severity in ('stuck', 'workaround', 'small', 'idea')),
  status text not null default 'open' constraint incidents_status_check
    check (status in ('open', 'fixing', 'on_the_way', 'live', 'closed')),
  report_count integer not null default 0,
  org_count integer not null default 0,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  ledger_ref text,
  sentry_issue_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  source_system text not null default 'mindlight',
  source_record_id text
);

comment on table public.incidents is
  'One row per matched failure: the same page, error signature and release (signature is their join). Platform scoped: it spans organizations, so it has no nonprofit_id and no policy; the owner and service_role read it, and a reporter sees only the counts through public.bug_report_incident_counts. report_count, org_count and last_seen_at are recomputed by the trigger on bug_reports, never written by hand. T423 does the matching.';
comment on column public.incidents.tenant_id is
  'Always null, and checked so. An incident spans organizations; the tenant lives on each bug_reports row. Present for the row contract only.';

drop trigger if exists incidents_touch_updated_at on public.incidents;
create trigger incidents_touch_updated_at
  before update on public.incidents
  for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- 2. bug_reports: one row per flag
-- ---------------------------------------------------------------------------

create table if not exists public.bug_reports (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  reporter_id uuid references auth.users(id) on delete set null,
  severity text not null constraint bug_reports_severity_check
    check (severity in ('stuck', 'workaround', 'small', 'idea')),
  line text not null constraint bug_reports_line_check
    check (char_length(btrim(line)) between 1 and 500),
  evidence jsonb not null default '{}'::jsonb constraint bug_reports_evidence_check
    check (jsonb_typeof(evidence) = 'object'),
  status text not null default 'received' constraint bug_reports_status_check
    check (status in ('received', 'seen', 'fixing', 'on_the_way', 'live',
                      'confirmed', 'reopened', 'quiet_closed')),
  incident_id uuid references public.incidents(id) on delete set null,
  ledger_ref text,
  credit_opt_in boolean not null default false,
  live_at timestamptz,
  closed_at timestamptz,
  closed_by text constraint bug_reports_closed_by_check
    check (closed_by is null or closed_by in ('reporter', 'quiet')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  source_system text not null default 'mindlight',
  source_record_id text,
  constraint bug_reports_close_stamped check (
    (status not in ('confirmed', 'quiet_closed') and closed_at is null and closed_by is null)
    or (status = 'confirmed' and closed_at is not null and closed_by = 'reporter')
    or (status = 'quiet_closed' and closed_at is not null and closed_by = 'quiet')
  )
);

comment on table public.bug_reports is
  'One row per flag (docs/engineering/FLAG_IT_PROGRAM.md). severity is the reporter''s word: stuck (I''m stuck), workaround (I can work around it), small (Small thing), idea (An idea). line is their one line, 1 to 500 characters after trimming. evidence is what the client attached and scrubbed before send: page, route, release, correlation_id, sentry_event_id, user_agent, recent_failed_calls. status follows the trail in section 5; only the reporter confirms or reopens (public.bug_report_close), and a flag fourteen days past Live with no word closes quietly (public.bug_reports_quiet_close). credit_opt_in is the changelog credit, default no name.';
comment on column public.bug_reports.reporter_id is
  'The signed-in reporter. Null only for a flag from a public page (section 8, call 4), which has nobody to loop back to.';

create index if not exists idx_bug_reports_org_created
  on public.bug_reports (nonprofit_id, created_at desc);
create index if not exists idx_bug_reports_incident
  on public.bug_reports (incident_id);
create index if not exists idx_bug_reports_status
  on public.bug_reports (status);

drop trigger if exists bug_reports_touch_updated_at on public.bug_reports;
create trigger bug_reports_touch_updated_at
  before update on public.bug_reports
  for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- 3. bug_report_trail: append-only, the reporter's labels
-- ---------------------------------------------------------------------------

create table if not exists public.bug_report_trail (
  id bigint generated always as identity primary key,
  report_id uuid not null references public.bug_reports(id) on delete cascade,
  nonprofit_id text not null,
  tenant_id text not null generated always as (nonprofit_id) stored,
  label text not null constraint bug_report_trail_label_check
    check (label in ('received', 'seen', 'fixing', 'on_the_way', 'live',
                     'confirmed', 'reopened', 'quiet_closed')),
  note text,
  actor text not null,
  at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  source_system text not null default 'mindlight',
  source_record_id text
);

comment on table public.bug_report_trail is
  'The trail a reporter reads (section 5). One line per status the flag has carried, written by the trigger on bug_reports: received on insert, then every status change. actor is the signed-in user who caused the change, the request role when nobody was signed in, or system:quiet_close. UPDATE and TRUNCATE raise for every role; DELETE only cascades from the flag.';

create index if not exists idx_bug_report_trail_report
  on public.bug_report_trail (report_id, at);

-- ---------------------------------------------------------------------------
-- 4. Row level security and grants
-- ---------------------------------------------------------------------------

alter table public.incidents enable row level security;
alter table public.bug_reports enable row level security;
alter table public.bug_report_trail enable row level security;

revoke all on table public.incidents from anon, authenticated;
revoke all on table public.bug_reports from anon, authenticated;
revoke all on table public.bug_report_trail from anon, authenticated;
revoke all on sequence public.bug_report_trail_id_seq from anon, authenticated;

grant select on table public.bug_reports to authenticated;
-- The reporter's columns only. id is theirs so a client can retry one flag
-- idempotently; live_at, ledger_ref, the timestamps and the source columns are
-- the platform's, and PostgREST refuses a body naming them with 42501.
grant insert (id, nonprofit_id, reporter_id, severity, line, evidence, credit_opt_in)
  on table public.bug_reports to authenticated;
grant select on table public.bug_report_trail to authenticated;

drop policy if exists bug_reports_select_org on public.bug_reports;
create policy bug_reports_select_org
  on public.bug_reports
  for select
  to authenticated
  using (
    deleted_at is null
    and nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
        and nonprofit_team.status = 'active'
    )
  );

drop policy if exists bug_reports_insert_own on public.bug_reports;
create policy bug_reports_insert_own
  on public.bug_reports
  for insert
  to authenticated
  with check (
    reporter_id = (select auth.uid())
    and status = 'received'
    and incident_id is null
    and closed_at is null
    and nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
        and nonprofit_team.status = 'active'
    )
  );

-- Scoped through the flag, not the trail's copied nonprofit_id: a flag that
-- moves or is soft-deleted takes its trail with it.
drop policy if exists bug_report_trail_select_org on public.bug_report_trail;
create policy bug_report_trail_select_org
  on public.bug_report_trail
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.bug_reports r
      where r.id = bug_report_trail.report_id
        and r.deleted_at is null
        and r.nonprofit_id in (
          select nonprofit_team.nonprofit_id
          from public.nonprofit_team
          where nonprofit_team.profile_id = (select auth.uid())
            and nonprofit_team.status = 'active'
        )
    )
  );

-- ---------------------------------------------------------------------------
-- 5. The trail guard: written by the trigger, immutable
-- ---------------------------------------------------------------------------

create or replace function public.bug_report_trail_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if TG_OP = 'TRUNCATE' then
    raise exception 'The flag trail cannot be removed.' using errcode = 'check_violation';
  end if;
  if TG_OP = 'UPDATE' then
    raise exception 'Flag trail lines are immutable.' using errcode = 'check_violation';
  end if;
  if TG_OP = 'DELETE' and pg_trigger_depth() <= 1 then
    raise exception 'Flag trail lines cannot be deleted; they go with their flag.' using errcode = 'check_violation';
  end if;
  return case when TG_OP = 'DELETE' then old else new end;
end;
$$;

comment on function public.bug_report_trail_guard() is
  'Refuses UPDATE and TRUNCATE on the trail for every role, service_role included, and DELETE at trigger depth 1 (a caller); the cascade from a deleted flag runs at depth 2 and passes.';

drop trigger if exists bug_report_trail_guard on public.bug_report_trail;
create trigger bug_report_trail_guard
  before update or delete on public.bug_report_trail
  for each row execute function public.bug_report_trail_guard();
drop trigger if exists bug_report_trail_guard_truncate on public.bug_report_trail;
create trigger bug_report_trail_guard_truncate
  before truncate on public.bug_report_trail
  for each statement execute function public.bug_report_trail_guard();

-- ---------------------------------------------------------------------------
-- 6. Who caused the change, the trail appender, the live stamp
-- ---------------------------------------------------------------------------

create or replace function public.bug_report_request_actor()
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_claims jsonb;
begin
  if auth.uid() is not null then
    return auth.uid()::text;
  end if;
  begin
    v_claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  exception when others then
    v_claims := null;
  end;
  return coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    v_claims ->> 'role',
    session_user::text
  );
end;
$$;

comment on function public.bug_report_request_actor() is
  'The signed-in user id when there is one, else the JWT role PostgREST saw, else session_user (psql, cron, a migration). The actor stamped on a trail line.';

create or replace function public.bug_report_trail_append()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_label text;
  v_actor text;
  v_note  text;
begin
  if TG_OP = 'INSERT' then
    v_label := 'received';
    v_actor := coalesce(new.reporter_id::text, public.bug_report_request_actor());
  else
    v_label := new.status;
    if new.status = 'quiet_closed' and new.closed_by = 'quiet' then
      v_actor := 'system:quiet_close';
      v_note  := 'Closed quietly: fourteen days after Live with no word from the reporter. Not a confirmation.';
    else
      v_actor := public.bug_report_request_actor();
    end if;
  end if;

  insert into public.bug_report_trail (report_id, nonprofit_id, label, note, actor)
  values (new.id, new.nonprofit_id, v_label, v_note, v_actor);
  return new;
end;
$$;

comment on function public.bug_report_trail_append() is
  'Appends received on insert and the new status on every status change. A quiet close carries its note and the system actor; everything else names who caused it.';

drop trigger if exists bug_reports_trail_insert on public.bug_reports;
create trigger bug_reports_trail_insert
  after insert on public.bug_reports
  for each row execute function public.bug_report_trail_append();
drop trigger if exists bug_reports_trail_status on public.bug_reports;
create trigger bug_reports_trail_status
  after update of status on public.bug_reports
  for each row
  when (old.status is distinct from new.status)
  execute function public.bug_report_trail_append();

create or replace function public.bug_report_stamp_live()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'live' and old.status is distinct from 'live' then
    new.live_at := now();
  end if;
  return new;
end;
$$;

comment on function public.bug_report_stamp_live() is
  'Stamps live_at on every transition into Live, so the fourteen-day quiet close counts from the latest fix a reopened flag received, not the first.';

drop trigger if exists bug_reports_stamp_live on public.bug_reports;
create trigger bug_reports_stamp_live
  before update of status on public.bug_reports
  for each row execute function public.bug_report_stamp_live();

-- ---------------------------------------------------------------------------
-- 7. The outbox: report.created and report.status_changed, fail-soft
-- ---------------------------------------------------------------------------

create or replace function public.bug_report_emit_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_type    text;
  v_payload jsonb;
begin
  if TG_OP = 'INSERT' then
    v_type := 'report.created';
    -- Ids, words and the evidence keys the router needs. Never the line, never
    -- the user agent: an outbox payload can travel into an alert path.
    v_payload := jsonb_build_object(
      'severity', new.severity,
      'status', new.status,
      'incident_id', new.incident_id,
      'page', new.evidence ->> 'page',
      'route', new.evidence ->> 'route',
      'release', new.evidence ->> 'release',
      'correlation_id', new.evidence ->> 'correlation_id',
      'sentry_event_id', new.evidence ->> 'sentry_event_id',
      'has_reporter', new.reporter_id is not null,
      'line_chars', char_length(btrim(new.line))
    );
  else
    v_type := 'report.status_changed';
    v_payload := jsonb_build_object(
      'from', old.status,
      'to', new.status,
      'severity', new.severity,
      'incident_id', new.incident_id,
      'closed_by', new.closed_by,
      'live_at', new.live_at
    );
  end if;

  begin
    perform audit.emit_event(
      new.nonprofit_id,
      v_type,
      'bug_report',
      new.id::text,
      v_payload,
      1,
      'mindlight',
      null,
      case when TG_OP = 'INSERT' then new.reporter_id else null end,
      0
    );
  exception when others then
    raise warning 'bug_reports: outbox emit % for % failed and was skipped: % (%)',
      v_type, new.id, sqlerrm, sqlstate;
  end;
  return new;
end;
$$;

comment on function public.bug_report_emit_event() is
  'Emits report.created on insert and report.status_changed on every status change through audit.emit_event (the ten-argument overload, the coordination loop call shape). Fail-soft: a failed emit is a warning, never a refused flag.';

drop trigger if exists bug_reports_outbox_insert on public.bug_reports;
create trigger bug_reports_outbox_insert
  after insert on public.bug_reports
  for each row execute function public.bug_report_emit_event();
drop trigger if exists bug_reports_outbox_status on public.bug_reports;
create trigger bug_reports_outbox_status
  after update of status on public.bug_reports
  for each row
  when (old.status is distinct from new.status)
  execute function public.bug_report_emit_event();

-- ---------------------------------------------------------------------------
-- 8. Incident counts, recomputed from the flags
-- ---------------------------------------------------------------------------

create or replace function public.incident_recount(p_incident_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.incidents i
     set report_count = c.reports,
         org_count = c.orgs,
         last_seen_at = greatest(i.last_seen_at, coalesce(c.latest, i.last_seen_at))
    from (
      select count(*)::integer as reports,
             count(distinct r.nonprofit_id)::integer as orgs,
             max(r.created_at) as latest
        from public.bug_reports r
       where r.incident_id = p_incident_id
         and r.deleted_at is null
    ) c
   where i.id = p_incident_id;
$$;

comment on function public.incident_recount(uuid) is
  'report_count, org_count (distinct organizations) and last_seen_at for one incident, from its live flags. Called by the trigger on bug_reports.';

create or replace function public.bug_report_sync_incident()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if TG_OP in ('UPDATE', 'DELETE') and old.incident_id is not null then
    perform public.incident_recount(old.incident_id);
  end if;
  if TG_OP in ('INSERT', 'UPDATE') and new.incident_id is not null
     and (TG_OP = 'INSERT' or new.incident_id is distinct from old.incident_id) then
    perform public.incident_recount(new.incident_id);
  end if;
  return null;
end;
$$;

comment on function public.bug_report_sync_incident() is
  'Recounts every incident a flag touched: the one it joined, the one it left, or the one it stays on when its organization or soft-delete changed.';

drop trigger if exists bug_reports_sync_incident on public.bug_reports;
create trigger bug_reports_sync_incident
  after insert or delete or update of incident_id, deleted_at, nonprofit_id on public.bug_reports
  for each row execute function public.bug_report_sync_incident();

-- ---------------------------------------------------------------------------
-- 9. prod_truth_alerts: severity, acknowledgement, ref, the flag kinds
-- ---------------------------------------------------------------------------

alter table public.prod_truth_alerts add column if not exists severity text;
alter table public.prod_truth_alerts add column if not exists acknowledged_at timestamptz;
alter table public.prod_truth_alerts add column if not exists acknowledged_by text;
alter table public.prod_truth_alerts add column if not exists ref text;

alter table public.prod_truth_alerts
  drop constraint if exists prod_truth_alerts_severity_check;
alter table public.prod_truth_alerts
  add constraint prod_truth_alerts_severity_check
  check (severity is null or severity in ('critical', 'stuck', 'drain', 'triage', 'recovery'));

alter table public.prod_truth_alerts
  drop constraint if exists prod_truth_alerts_ref_check;
alter table public.prod_truth_alerts
  add constraint prod_truth_alerts_ref_check
  check (ref is null or ref ~ '^(report|incident):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');

-- Widened, not replaced: the five live values (read by object 2026-09-17) stay.
alter table public.prod_truth_alerts
  drop constraint if exists prod_truth_alerts_kind_check;
alter table public.prod_truth_alerts
  add constraint prod_truth_alerts_kind_check
  check (kind in ('probe_failed', 'probe_silent', 'recovered', 'grader_stalled', 'backup_stale',
                  'flag_received', 'incident_opened', 'incident_reopened', 'incident_recovered'));

comment on column public.prod_truth_alerts.severity is
  'The routing row of FLAG_IT_PROGRAM.md section 6. critical = data exposure, finances wrong or a wide outage (page every channel, 15 min). stuck = an I''m stuck flag or a Sentry issue first seen on a paid org (Slack and email now, re-page at 30 min). drain = probe failed, backup missing, dead letter, delivery failed (coalesced, re-alert every 6 h). triage = a workaround, a small thing, an idea (the queue and the weekly digest). recovery = verified recovery (the thread, the reporters, the changelog). Null on rows written before this column existed.';
comment on column public.prod_truth_alerts.acknowledged_at is
  'When a person pressed acknowledge. Separate from dispatch_outcome, which is the provider accepting the message. Null past the row''s acknowledge-by window means re-page.';
comment on column public.prod_truth_alerts.ref is
  'What the alert is about: report:<uuid> or incident:<uuid>. Null for probe and platform alerts.';

create index if not exists prod_truth_alerts_unacknowledged_idx
  on public.prod_truth_alerts (created_at)
  where acknowledged_at is null and severity is not null;

-- ---------------------------------------------------------------------------
-- 10. The reporter's two calls, and the quiet close
-- ---------------------------------------------------------------------------

create or replace function public.bug_report_close(p_report_id uuid, p_confirmed boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller   uuid := auth.uid();
  v_reporter uuid;
  v_status   text;
begin
  if p_confirmed is null then
    raise exception 'p_confirmed is required: true for That fixed it, false for Still happening.'
      using errcode = 'null_value_not_allowed';
  end if;

  select r.reporter_id, r.status into v_reporter, v_status
    from public.bug_reports r
   where r.id = p_report_id and r.deleted_at is null;
  -- A missing flag and someone else's flag read the same: no existence oracle.
  if not found or v_caller is null or v_reporter is null or v_caller <> v_reporter then
    raise exception 'Only the reporter closes or reopens a flag.' using errcode = 'insufficient_privilege';
  end if;

  -- Both words answer a fix that reached the reporter. Saying either twice is
  -- a no-op, so a close is stamped once and the trail gains no repeated line.
  if p_confirmed then
    if v_status = 'confirmed' then
      return;
    end if;
    if v_status not in ('live', 'on_the_way', 'reopened') then
      raise exception 'That fixed it answers a fix on the way or live; this flag is %.', v_status
        using errcode = 'check_violation';
    end if;
    update public.bug_reports
       set status = 'confirmed', closed_at = now(), closed_by = 'reporter'
     where id = p_report_id;
  else
    if v_status = 'reopened' then
      return;
    end if;
    if v_status not in ('live', 'confirmed', 'quiet_closed') then
      raise exception 'Still happening answers a fix that went live; this flag is %.', v_status
        using errcode = 'check_violation';
    end if;
    update public.bug_reports
       set status = 'reopened', closed_at = null, closed_by = null
     where id = p_report_id;
  end if;
end;
$$;

comment on function public.bug_report_close(uuid, boolean) is
  'That fixed it (true: confirmed, closed by the reporter; from live, on_the_way or reopened) or Still happening (false: reopened, the close cleared; from live, confirmed or quiet_closed). Only the row''s reporter may call it; any other state is 23514; repeating the same word is a no-op; the trail line comes from the status trigger.';

create or replace function public.bug_report_incident_counts(p_report_id uuid)
returns table (report_count integer, org_count integer, status text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_org      text;
  v_incident uuid;
begin
  select r.nonprofit_id, r.incident_id into v_org, v_incident
    from public.bug_reports r
   where r.id = p_report_id and r.deleted_at is null;
  if not found or not public.coordination_is_member(v_org, auth.uid()) then
    raise exception 'Incident counts are readable by active members of the flag''s organization.'
      using errcode = 'insufficient_privilege';
  end if;
  if v_incident is null then
    return;
  end if;
  return query
    select i.report_count, i.org_count, i.status
      from public.incidents i
     where i.id = v_incident;
end;
$$;

comment on function public.bug_report_incident_counts(uuid) is
  'How many flags and how many organizations sit on the incident this flag joined, and where the incident stands. Counts only, never a name. Zero rows while the flag has no incident.';

create or replace function public.bug_reports_quiet_close()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.bug_reports
     set status = 'quiet_closed', closed_at = now(), closed_by = 'quiet'
   where status = 'live'
     and deleted_at is null
     and live_at is not null
     and live_at < now() - interval '14 days';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

comment on function public.bug_reports_quiet_close() is
  'Closes every flag fourteen days past Live with no word from the reporter, counted separately from a confirmation. Returns how many. Scheduling is a later cell. The trail line names system:quiet_close; the outbox row reads actor_kind system:unidentified until resolve_actor_kind learns the bug_report aggregate (a shared function, its own cell).';

-- ---------------------------------------------------------------------------
-- 11. Function grants: born-PUBLIC EXECUTE stripped, two calls opened
-- ---------------------------------------------------------------------------

revoke all on function public.bug_report_trail_guard() from public, anon, authenticated, service_role;
revoke all on function public.bug_report_request_actor() from public, anon, authenticated, service_role;
revoke all on function public.bug_report_trail_append() from public, anon, authenticated, service_role;
revoke all on function public.bug_report_stamp_live() from public, anon, authenticated, service_role;
revoke all on function public.bug_report_emit_event() from public, anon, authenticated, service_role;
revoke all on function public.incident_recount(uuid) from public, anon, authenticated, service_role;
revoke all on function public.bug_report_sync_incident() from public, anon, authenticated, service_role;
revoke all on function public.bug_report_close(uuid, boolean) from public, anon, service_role;
grant execute on function public.bug_report_close(uuid, boolean) to authenticated;
revoke all on function public.bug_report_incident_counts(uuid) from public, anon, service_role;
grant execute on function public.bug_report_incident_counts(uuid) to authenticated;
revoke all on function public.bug_reports_quiet_close() from public, anon, authenticated;
grant execute on function public.bug_reports_quiet_close() to service_role;
