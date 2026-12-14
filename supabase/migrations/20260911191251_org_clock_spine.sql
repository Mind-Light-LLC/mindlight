-- 20260911191251_org_clock_spine.sql
--
-- Allocated by: npm run migrations:new -- org_clock_spine
--
-- THE ORG CLOCK, cell 1 of 5. Decision record: docs/engineering/ADR_ORG_CLOCK.md.
--
-- One logical clock per nonprofit, after Lamport, "Time, Clocks, and the Ordering
-- of Events in a Distributed System" (CACM 1978). Every organization on this
-- platform is its own small distributed system: browser tabs, Phil runs inside
-- Edge functions, connector syncs on cron, webhooks, the nightly consolidation.
-- The database serializes their writes, and until now nothing recorded the
-- order it chose. audit.outbox_events (the Trail) orders by occurred_at, which
-- is now() at transaction START, plus a random uuid. Two transactions on one
-- organization can commit in the opposite order of their occurred_at, a page
-- boundary between two events of one transaction drops one of them, and a
-- consumer that follows the Trail by wall time can skip an event forever (it
-- started before the consumer's cursor and committed after it). Measured 9/11:
-- trail_list_for_org keysets on occurred_at, philMemoryConsolidation.ts takes
-- the newest 200 rows filtered by a wall window, and no event table anywhere in
-- this database carries a sequence or a clock.
--
-- WHAT THIS CHANGES. All additive. No data is dropped, nothing is backfilled.
--
--   1. audit.org_clocks: one row per tenant. The row IS the clock.
--   2. audit.tick(p_nonprofit_id, p_observed): Lamport's IR1 and IR2 in one
--      statement, clock := greatest(local, observed) + 1. The UPDATE takes the
--      organization's row lock, so a second transaction ticking the same org
--      waits until the first commits or aborts. Within a tenant, clock order IS
--      commit order. Tenants never contend with each other.
--   3. audit.outbox_events.clock bigint, plus a partial UNIQUE index on
--      (tenant_id, clock) WHERE clock IS NOT NULL. "No two events of one
--      organization share a clock" is a database constraint, not hygiene. The
--      same index serves the forward reader below.
--   4. audit.emit_event: the 9-argument overload is replaced by a 10-argument
--      one whose trailing p_observed bigint DEFAULT 0 mints the clock. The
--      9-argument overload must be DROPPED first: a 10-argument function with a
--      default cannot coexist with it, because a 9-argument call would then be
--      ambiguous. Trigger bodies resolve the call at execution time, so all 13
--      live outbox triggers keep working unchanged. The 8-argument overload now
--      DELEGATES to the 10-argument one, so a clock is minted in exactly one
--      place. Side effect, and a deliberate one: its two live callers
--      (audit.outbox_on_mission_revised and the service-role wrapper
--      public.emit_outbox_event) stop writing a null actor_kind, which was the
--      acceptance criterion of 20260817152911 that they still missed on 9/11.
--   5. public.trail_list_for_org: same signature, same paging, returns clock.
--      RETURNS TABLE cannot be changed with CREATE OR REPLACE, so it is dropped
--      and recreated with its grants re-applied in the same file.
--   6. public.trail_since_clock: the forward reader. "Every event of this
--      organization with clock > cursor, in clock order." A consumer that keeps
--      one integer per organization sees every event exactly once, in the order
--      the database chose, with no window cap. Rows written before the clock
--      existed have a NULL clock and are never returned by this reader; they
--      were consumed through the old path already.
--   7. public.org_clock_current: a member reads their own organization's clock.
--
-- REACHABILITY, stated before the code per .claude/rules/security-truth.md.
--
--   audit.org_clocks: no grants to anon, authenticated or service_role, and no
--   policies. RLS is enabled as a second lock. None of the three roles holds
--   USAGE on the audit schema (verified live 9/11), so the table is reachable
--   only through SECURITY DEFINER functions owned by postgres, exactly like
--   audit.outbox_events today.
--
--   audit.tick: EXECUTE revoked from PUBLIC, anon and authenticated. Its only
--   caller is audit.emit_event. Nothing a browser holds can tick a clock.
--
--   public.trail_since_clock: service_role only, the same posture as
--   trail_list_for_org (verified live: authenticated=f, anon=f, service_role=t).
--   Every new function in this database is born granted to PUBLIC, so the
--   revoke is explicit and in this file.
--
--   public.org_clock_current: authenticated and service_role. The tenant
--   predicate is _internal.is_member_of_tenant(p_nonprofit_id), the helper 68
--   live policies already use (nonprofit_team active/approved UNION
--   nonprofit_admins active/approved, by auth.uid()). A caller who is not a
--   member gets NULL, never another organization's number. The service role
--   passes on auth.role() = 'service_role', the pattern 20260805100000 uses,
--   because Edge code reads the clock for cell 2 with a service-role client and
--   has no auth.uid(). WHAT A MEMBER LEARNS: one integer, their own org's event
--   count. That is not more than the activity feed they can already read.
--
-- CORE SAFETY PROPERTY, preserved from 20260610120100: every outbox trigger
-- wraps its emit in BEGIN ... EXCEPTION WHEN OTHERS THEN RAISE WARNING. The tick
-- runs INSIDE emit_event, so a clock failure degrades to a missing event plus a
-- warning, exactly as an outbox failure does today. A donation is never blocked
-- by its clock. Pinned by supabase/tests/orgClock.test.sql.
--
-- WHAT THIS DOES NOT DO. It does not backfill. The 438 existing rows keep a
-- NULL clock, which honestly means "before the clock existed". A backfilled
-- number would be an invented order that every reader would treat as a promise.
-- It does not change what any screen shows. It does not measure time: the
-- clock is an ordinal, and occurred_at stays for people and for windows.
--
-- No explicit commit in this file.

-- ---------------------------------------------------------------------------
-- 1. The clock rows
-- ---------------------------------------------------------------------------

create table if not exists audit.org_clocks (
  nonprofit_id text        primary key,
  clock        bigint      not null default 0 check (clock >= 0),
  ticked_at    timestamptz not null default now()
);

comment on table audit.org_clocks is
  'One row per organization. The row is the organization''s Lamport clock: '
  'clock is the number of the most recent event on its Trail, and audit.tick '
  'advances it under the row lock so clock order is commit order within the '
  'tenant. ticked_at is wall time for people; nothing orders by it. Reachable '
  'only through SECURITY DEFINER functions (no grants, no policies, RLS on).';

comment on column audit.org_clocks.clock is
  'The organization''s current logical clock. Advanced only by audit.tick. '
  'An ordinal, never a duration: a gap of 400 means 400 events, which may '
  'have taken a minute or a month.';

alter table audit.org_clocks enable row level security;

revoke all on table audit.org_clocks from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. audit.tick: IR1 and IR2 in one statement
-- ---------------------------------------------------------------------------

create or replace function audit.tick(p_nonprofit_id text, p_observed bigint default 0)
returns bigint
language sql
security definer
set search_path = ''
as $$
  insert into audit.org_clocks as c (nonprofit_id, clock)
  values (p_nonprofit_id, greatest(coalesce(p_observed, 0), 0) + 1)
  on conflict (nonprofit_id) do update
     set clock = greatest(c.clock, coalesce(p_observed, 0)) + 1,
         ticked_at = now()
  returning clock;
$$;

comment on function audit.tick(text, bigint) is
  'Mint the next clock value for an organization: greatest(local, observed) + 1. '
  'IR1: every call advances the clock. IR2: a caller that observed a later '
  'clock pulls this one forward; an older observation never turns it back. '
  'Serialized per organization by the row lock the UPDATE takes, so two '
  'transactions ticking one org commit in clock order. Called only by '
  'audit.emit_event.';

revoke all on function audit.tick(text, bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. The Trail carries the value
-- ---------------------------------------------------------------------------

alter table audit.outbox_events add column if not exists clock bigint;

comment on column audit.outbox_events.clock is
  'The organization''s logical clock at this event, minted by audit.tick inside '
  'audit.emit_event. Unique per tenant (partial unique index). NULL on rows '
  'written before 20260911191251, which means "before the clock existed"; '
  'readers sort NULLs first and never invent a number. Order by clock; window '
  'by occurred_at. Never page or de-duplicate by occurred_at again.';

create unique index if not exists outbox_events_tenant_clock_uidx
  on audit.outbox_events (tenant_id, clock)
  where clock is not null;

-- ---------------------------------------------------------------------------
-- 4. audit.emit_event mints the clock, in exactly one body
-- ---------------------------------------------------------------------------

-- The 9-argument overload (20260817152911) cannot survive beside a 10-argument
-- overload with a default: a 9-argument call would match both. Drop it first.
-- Trigger bodies bind at execution time, so every live caller re-resolves to
-- the new overload on its next fire.
drop function if exists audit.emit_event(text, text, text, text, jsonb, integer, text, text, uuid);

create or replace function audit.emit_event(
  p_tenant_id        text,
  p_event_type       text,
  p_aggregate_type   text,
  p_aggregate_id     text,
  p_payload          jsonb,
  p_schema_version   integer,
  p_source_system    text,
  p_source_record_id text,
  p_actor_id         uuid,
  p_observed         bigint default 0
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    uuid;
  v_actor uuid   := coalesce(p_actor_id, auth.uid());
  v_clock bigint := audit.tick(p_tenant_id, p_observed);
begin
  insert into audit.outbox_events
    (tenant_id, event_type, aggregate_type, aggregate_id, payload,
     schema_version, source_system, source_record_id, created_by, actor_kind, clock)
  values
    (p_tenant_id,
     p_event_type,
     p_aggregate_type,
     p_aggregate_id,
     coalesce(p_payload, '{}'::jsonb),
     coalesce(p_schema_version, 1),
     coalesce(p_source_system, 'mindlight'),
     p_source_record_id,
     v_actor,
     public.resolve_actor_kind(v_actor, p_aggregate_type),
     v_clock)
  returning id into v_id;
  return v_id;
end;
$$;

comment on function audit.emit_event(text, text, text, text, jsonb, integer, text, text, uuid, bigint) is
  'Single sanctioned writer for audit.outbox_events. Mints the organization''s '
  'clock through audit.tick before the insert. p_observed carries the highest '
  'clock the caller had observed (Lamport IR2); a write that is a decision about '
  'a view passes it, a webhook passes nothing. Called by the outbox triggers in '
  'the parent write''s transaction and, through the 8-argument overload, by the '
  'service-role Edge wrapper. SECURITY DEFINER with pinned search_path.';

revoke all on function audit.emit_event(text, text, text, text, jsonb, integer, text, text, uuid, bigint)
  from public, anon, authenticated;

-- The 8-argument overload keeps its signature (two live callers) and delegates,
-- so the clock and the actor are minted in one body.
create or replace function audit.emit_event(
  p_tenant_id        text,
  p_event_type       text,
  p_aggregate_type   text,
  p_aggregate_id     text,
  p_payload          jsonb,
  p_schema_version   integer default 1,
  p_source_system    text    default 'mindlight',
  p_source_record_id text    default null
)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select audit.emit_event(
    p_tenant_id, p_event_type, p_aggregate_type, p_aggregate_id,
    p_payload, p_schema_version, p_source_system, p_source_record_id,
    null::uuid, 0::bigint);
$$;

comment on function audit.emit_event(text, text, text, text, jsonb, integer, text, text) is
  'Compatibility overload. Delegates to the 10-argument emit_event so the clock '
  'and actor_kind are minted in one place. Callers: audit.outbox_on_mission_revised '
  'and public.emit_outbox_event.';

revoke all on function audit.emit_event(text, text, text, text, jsonb, integer, text, text)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. trail_list_for_org returns the clock (drop + recreate: RETURNS TABLE)
-- ---------------------------------------------------------------------------

drop function if exists public.trail_list_for_org(text, timestamptz, integer);

create or replace function public.trail_list_for_org(
  p_nonprofit_id text,
  p_before       timestamptz default null,
  p_limit        integer default 50
)
returns table (
  id             uuid,
  occurred_at    timestamptz,
  event_type     text,
  aggregate_type text,
  aggregate_id   text,
  payload        jsonb,
  created_by     uuid,
  actor_kind     text,
  clock          bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.occurred_at, e.event_type, e.aggregate_type, e.aggregate_id,
         e.payload, e.created_by, e.actor_kind, e.clock
  from audit.outbox_events e
  where e.tenant_id = p_nonprofit_id
    and p_nonprofit_id is not null
    and p_nonprofit_id <> ''
    and (p_before is null or e.occurred_at < p_before)
  order by e.occurred_at desc, e.id desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$$;

comment on function public.trail_list_for_org(text, timestamptz, integer) is
  'Service-role read of one organization''s Trail for the activity feed, newest '
  'first, keyset on occurred_at (unchanged from 20260817192215). Now returns '
  'clock so a consumer can carry it forward. The feed itself keysets on clock '
  'in a later cell. Tenant predicate first, no OR branch, no default. Payload is '
  'projected by the caller (philTrailSource.ts) before anything reaches a browser.';

revoke all on function public.trail_list_for_org(text, timestamptz, integer)
  from public, anon, authenticated;
grant execute on function public.trail_list_for_org(text, timestamptz, integer)
  to service_role;

-- ---------------------------------------------------------------------------
-- 6. trail_since_clock: the forward reader
-- ---------------------------------------------------------------------------

create or replace function public.trail_since_clock(
  p_nonprofit_id text,
  p_after_clock  bigint  default 0,
  p_limit        integer default 200
)
returns table (
  id             uuid,
  clock          bigint,
  occurred_at    timestamptz,
  event_type     text,
  aggregate_type text,
  aggregate_id   text,
  payload        jsonb,
  created_by     uuid,
  actor_kind     text
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.clock, e.occurred_at, e.event_type, e.aggregate_type, e.aggregate_id,
         e.payload, e.created_by, e.actor_kind
  from audit.outbox_events e
  where e.tenant_id = p_nonprofit_id
    and p_nonprofit_id is not null
    and p_nonprofit_id <> ''
    and e.clock > coalesce(p_after_clock, 0)
  order by e.clock asc
  limit greatest(1, least(coalesce(p_limit, 200), 1000));
$$;

comment on function public.trail_since_clock(text, bigint, integer) is
  'Service-role forward reader: every event of one organization with clock > '
  'p_after_clock, in clock order. A consumer that stores one integer per '
  'organization (its consumed_through_clock) sees every event exactly once, in '
  'commit order, with no window cap and no wall-clock hole. Rows with a NULL '
  'clock (before 20260911191251) are never returned here. Tenant predicate '
  'first, no OR branch, no default.';

revoke all on function public.trail_since_clock(text, bigint, integer)
  from public, anon, authenticated;
grant execute on function public.trail_since_clock(text, bigint, integer)
  to service_role;

-- ---------------------------------------------------------------------------
-- 7. org_clock_current: a member reads their own organization's clock
-- ---------------------------------------------------------------------------

create or replace function public.org_clock_current(p_nonprofit_id text)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select c.clock
  from audit.org_clocks c
  where c.nonprofit_id = p_nonprofit_id
    and p_nonprofit_id is not null
    and p_nonprofit_id <> ''
    and (_internal.is_member_of_tenant(p_nonprofit_id) or auth.role() = 'service_role');
$$;

comment on function public.org_clock_current(text) is
  'The organization''s current logical clock, for its own members (tenant '
  'predicate _internal.is_member_of_tenant, the one 68 live policies use) and '
  'for service-role Edge code (auth.role()). NULL for a non-member and for an '
  'organization that has never ticked. One integer: the number of the latest '
  'event on the org''s Trail, which is not more than the activity feed already '
  'shows a member. Never shown to people as a number; the product renders "n '
  'changes since you looked".';

revoke all on function public.org_clock_current(text) from public, anon;
grant execute on function public.org_clock_current(text) to authenticated, service_role;
