-- ═══════════════════════════════════════════════════════════════════════════
-- WAREHOUSE FOUNDATION — schemas, tenant helpers, outbox
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Purpose: lay the structural rails so the next phases (RLS consolidation,
-- tenant-id migration to uuid, CDC into a data warehouse) can land without
-- rewriting policies and adapters again.
--
-- Safe to apply: this migration is additive only.
--   - Creates schemas; does not move any existing objects.
--   - Creates helper functions in `_internal`; no existing policy uses them yet.
--   - Creates `audit.outbox_events` empty; no writers exist yet.
--   - Does NOT change `nonprofit_id` types, RLS, or any `public.*` table.
--
-- Once this lands, follow-up work (tracked separately):
--   1. Migrate `nonprofit_id text -> tenant_id uuid` across `public.*`.
--   2. Rewrite RLS to use `_internal.is_member_of_tenant(tenant_id)`.
--   3. Move dormant tables into `archive.*` (see `npm run db:dormant-report`).
--   4. Convert `SECURITY DEFINER` views into `analytics.*` materialized views.
--   5. Wire connector adapters to write `staging.{provider}_*_raw` first.
--
-- Reference: docs/engineering/DATA_CONTRACT.md
-- ═══════════════════════════════════════════════════════════════════════════


-- ── 1. Foundation schemas ─────────────────────────────────────────────────
--
-- Five purpose-specific schemas. The app continues to read/write `public.*`
-- exclusively for now. The other schemas exist so future migrations have a
-- clear destination instead of more accumulation in `public`.

create schema if not exists staging;
comment on schema staging is
  'Raw ingested payloads from external connectors (QuickBooks, Plaid, '
  'Bloomerang, etc.) before normalization into public.*. Re-runnable: '
  'normalization can be replayed without re-fetching from the source.';

create schema if not exists analytics;
comment on schema analytics is
  'Derived read-models refreshed on schedule (pg_cron). Replace '
  'SECURITY DEFINER views in public.*. Safe to drop and rebuild.';

create schema if not exists audit;
comment on schema audit is
  'Append-only event and audit logs. Never UPDATE or DELETE rows here. '
  'CDC pipelines treat audit.* as the event-stream source of truth.';

create schema if not exists archive;
comment on schema archive is
  'Soft-deleted or dormant tables kept for historical reference and '
  'warehouse sync. Not exposed to anon/authenticated roles.';

create schema if not exists _internal;
comment on schema _internal is
  'Helper functions, tenant predicates, and SECURITY DEFINER utilities. '
  'Never granted to anon/authenticated; reachable only from RLS policies '
  'and trusted server roles.';


-- ── 2. Role grants ────────────────────────────────────────────────────────
--
-- App roles (anon, authenticated) keep full access to public, gain none on the
-- new schemas. service_role implicitly has access via BYPASSRLS. This is the
-- minimum-privilege baseline; specific GRANTs can be added later for analytics.

revoke all on schema staging   from anon, authenticated;
revoke all on schema analytics from anon, authenticated;
revoke all on schema audit     from anon, authenticated;
revoke all on schema archive   from anon, authenticated;
revoke all on schema _internal from anon, authenticated;

-- Default privileges: nothing created later in these schemas leaks to app roles
-- unless an explicit GRANT is added.
alter default privileges in schema staging   revoke all on tables    from anon, authenticated;
alter default privileges in schema staging   revoke all on sequences from anon, authenticated;
alter default privileges in schema staging   revoke all on functions from anon, authenticated;

alter default privileges in schema analytics revoke all on tables    from anon, authenticated;
alter default privileges in schema analytics revoke all on sequences from anon, authenticated;
alter default privileges in schema analytics revoke all on functions from anon, authenticated;

alter default privileges in schema audit     revoke all on tables    from anon, authenticated;
alter default privileges in schema audit     revoke all on sequences from anon, authenticated;
alter default privileges in schema audit     revoke all on functions from anon, authenticated;

alter default privileges in schema archive   revoke all on tables    from anon, authenticated;
alter default privileges in schema archive   revoke all on sequences from anon, authenticated;
alter default privileges in schema archive   revoke all on functions from anon, authenticated;

alter default privileges in schema _internal revoke all on tables    from anon, authenticated;
alter default privileges in schema _internal revoke all on sequences from anon, authenticated;
alter default privileges in schema _internal revoke all on functions from anon, authenticated;


-- ── 3. Tenant helper functions (_internal) ────────────────────────────────
--
-- Single source of truth for "who is the current tenant?" — wraps the
-- existing nonprofit_team / nonprofit_admins membership lookups. All future
-- RLS policies should use these instead of inlining auth.uid()-based checks.
--
-- Type note: returns `text` to match the current `public.*.nonprofit_id text`
-- shape. After the planned text -> uuid migration, the return type changes
-- in a single place and every dependent policy keeps working.

-- Stable wrapper for auth.uid() so the policy planner can cache it once per
-- statement instead of re-evaluating per row (fixes auth_rls_initplan
-- advisor warnings when policies start using this helper).
create or replace function _internal.current_user_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid()
$$;
comment on function _internal.current_user_id() is
  'Stable wrapper around auth.uid(). Use in RLS instead of bare auth.uid() '
  'to let the planner cache the result per statement.';

-- Returns every tenant the current user is an active member of. Membership is
-- defined as: an approved row in either nonprofit_team OR nonprofit_admins.
create or replace function _internal.current_tenant_ids()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select t.nonprofit_id
  from public.nonprofit_team t
  where t.profile_id = auth.uid()
    and (t.status is null or t.status in ('active', 'approved'))
    and t.nonprofit_id is not null
  union
  select a.nonprofit_id
  from public.nonprofit_admins a
  where a.user_id = auth.uid()
    and (a.status is null or a.status in ('active', 'approved'))
    and a.nonprofit_id is not null
$$;
comment on function _internal.current_tenant_ids() is
  'Set of tenant ids the current user belongs to. Use as: '
  'WHERE nonprofit_id IN (SELECT _internal.current_tenant_ids()).';

-- Convenience boolean for the common single-row check.
create or replace function _internal.is_member_of_tenant(p_nonprofit_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from _internal.current_tenant_ids() t(id)
    where t.id = p_nonprofit_id
  )
$$;
comment on function _internal.is_member_of_tenant(text) is
  'Returns true if the current user belongs to the given tenant. '
  'Standard predicate for public.* RLS policies. After tenant_id migrates '
  'to uuid, an overload accepting uuid will be added (no caller changes).';

-- Service-role / privileged check: returns true if the current user has any
-- platform-wide admin marker. Centralized here so admin overrides in RLS
-- policies all flow through one definition.
create or replace function _internal.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  -- Uses public.profiles.role as the authoritative platform-admin marker.
  -- If the admin model changes (dedicated table, JWT claim, etc.), update
  -- this single function rather than every policy.
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(coalesce(p.role, '')) in ('platform_admin', 'admin', 'superadmin')
  )
$$;
comment on function _internal.is_platform_admin() is
  'True if the current user is a platform admin. Used to grant cross-tenant '
  'visibility in RLS without writing per-table admin policies. Source of '
  'truth is public.profiles.role; change here, not in every policy.';


-- ── 4. audit.outbox_events ────────────────────────────────────────────────
--
-- Append-only event stream. Operational writes that downstream systems care
-- about (donations, grants, sync runs, billing) write a row here in the same
-- transaction. A future worker ships pending rows to the warehouse and to
-- webhook subscribers, then sets `delivered_at`. Rows are NEVER updated
-- except to mark delivery; never DELETED.

create table if not exists audit.outbox_events (
  id                uuid        primary key default gen_random_uuid(),
  occurred_at       timestamptz not null    default now(),
  tenant_id         text        not null,
  event_type        text        not null,
  aggregate_type    text        not null,
  aggregate_id      text        not null,
  schema_version    integer     not null    default 1,
  payload           jsonb       not null    default '{}'::jsonb,
  source_system     text        not null    default 'mindlight',
  source_record_id  text,
  delivered_at      timestamptz,
  delivery_attempts integer     not null    default 0,
  last_error        text,
  created_by        uuid        default auth.uid()
);

comment on table audit.outbox_events is
  'Transactional outbox: every domain event downstream systems care about '
  'is written here in the same transaction as the operational change. '
  'Append-only; only delivered_at / delivery_attempts / last_error are '
  'mutated by the shipping worker. Replaces ad-hoc webhook fan-out.';

comment on column audit.outbox_events.tenant_id        is 'public.nonprofit_id at time of write (text today, uuid post-migration).';
comment on column audit.outbox_events.event_type       is 'Domain event name, e.g. donation.created, grant.submitted, integration.sync_completed.';
comment on column audit.outbox_events.aggregate_type   is 'Logical entity, e.g. donation, grant, integration_connector.';
comment on column audit.outbox_events.aggregate_id     is 'Primary key of the aggregate row this event is about.';
comment on column audit.outbox_events.schema_version   is 'Bump when payload shape changes; consumers branch on this.';
comment on column audit.outbox_events.payload          is 'Full snapshot of the aggregate at this moment (denormalized for warehouse).';
comment on column audit.outbox_events.source_system    is 'Origin system: mindlight | quickbooks | plaid | bloomerang | ...';
comment on column audit.outbox_events.delivered_at     is 'Timestamp when the shipping worker successfully delivered downstream.';
comment on column audit.outbox_events.delivery_attempts is 'Incremented on every send attempt; consumers can implement back-off.';

-- Indexes optimized for the two access patterns:
--   1. Worker drains: undelivered, oldest-first.
--   2. Replay / debugging: by tenant + aggregate.
create index if not exists outbox_events_undelivered_idx
  on audit.outbox_events (occurred_at)
  where delivered_at is null;

create index if not exists outbox_events_tenant_aggregate_idx
  on audit.outbox_events (tenant_id, aggregate_type, aggregate_id, occurred_at desc);

create index if not exists outbox_events_event_type_idx
  on audit.outbox_events (event_type, occurred_at desc);

-- RLS on audit tables: app roles cannot read or write. Only service_role
-- (which bypasses RLS) and platform admins should ever touch outbox.
alter table audit.outbox_events enable row level security;
-- No policies created — RLS is a deny-by-default lock for anon/authenticated.


-- ── 5. Sentinel row in audit ──────────────────────────────────────────────
-- Confirms outbox is reachable end-to-end as soon as the migration applies.
-- This row carries a special event_type so dashboards / replays can ignore it.

insert into audit.outbox_events (
  tenant_id, event_type, aggregate_type, aggregate_id, payload, source_system
) values (
  '__system__',
  'system.warehouse_foundation_initialized',
  'system',
  '20260503000000_warehouse_foundation_schemas',
  jsonb_build_object(
    'migration', '20260503000000_warehouse_foundation_schemas',
    'created_schemas', jsonb_build_array('staging', 'analytics', 'audit', 'archive', '_internal'),
    'created_helpers', jsonb_build_array(
      '_internal.current_user_id()',
      '_internal.current_tenant_ids()',
      '_internal.is_member_of_tenant(text)',
      '_internal.is_platform_admin()'
    ),
    'note', 'No public.* tables, policies, or types modified.'
  ),
  'mindlight'
);
