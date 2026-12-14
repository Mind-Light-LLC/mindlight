-- 20261122174249_phil_actors_monitors_memory_v1.sql
--
-- Allocated by: npm run migrations:new -- phil_actors_monitors_memory_v1
-- (23 migration directories scanned, 469 versions on disk, 359 live ledger versions consulted).
--
-- Preflight attestations:
--   .claude/plans/2026-11-22-phil-platform-schema-v1/schema-attestation.md
--   .claude/plans/2026-11-22-phil-platform-schema-v1/security-attestation.md
--
-- WHAT THIS ADDS (additive only, nothing existing is altered):
--   public.phil_actor_leases      single-writer fencing leases per actor_id (service_role only).
--   public.phil_actor_states      durable actor state, sleep/alarm metadata, KMS ciphertext.
--   public.phil_actor_events      append-only actor event journal with confidential sealing.
--   public.phil_monitors          per-tenant parameterized monitors with governed staging.
--   public.phil_memory_logs       event-sourced dreaming memory log across five scopes.
--   public.phil_memory_currents   compacted dreaming memory currents tracking last_log_seq.
--   public.phil_org_guardrails    org-level Pause Phil kill-switch and Auto ceilings.
--   _internal.phil_org_guardrails_keys_immutable()  BEFORE UPDATE key-freeze trigger.
--
-- LIVE SCHEMA NOTES (verified live 2026-11-22 via scripts/tools/supabase-db-url.sh):
--   * public.nonprofits.id is text, so all nonprofit_id foreign keys and generated
--     tenant_id columns are text.
--   * Every public.* table carries id, tenant_id, created_at, updated_at, and deleted_at
--     per docs/engineering/DATA_CONTRACT.md and scripts/audit/verify_migrations.mjs.
--   * Live case assignment tables are public.program_enrollments (owner_profile_id)
--     and public.households (case_manager_profile_id).
--   * Org admin/owner/ED checks mirror live public.phil_turns: active nonprofit_team
--     seat with operator_role in ('owner','admin') or nonprofit_team_role_tier(role) <= 1,
--     plus active nonprofit_admins in ('owner','admin') or nonprofits.owner_id.
--
-- BORN-OPEN DEFAULTS:
--   On prod pg_default_acl grants new public tables to anon and authenticated and new
--   functions to PUBLIC. Every table and helper function below revokes all privileges
--   from PUBLIC, anon, authenticated, and service_role, grants back least-privilege
--   verbs only, enables row level security, and verifies the resulting posture in a
--   fail-closed DO block at the end of this migration.
--
-- No em dashes. Do not apply from a cell.

-- ---------------------------------------------------------------------------
-- 1. Helpers
-- ---------------------------------------------------------------------------

create or replace function _internal.phil_org_guardrails_keys_immutable()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.nonprofit_id is distinct from old.nonprofit_id then
    raise exception 'phil_org_guardrails: nonprofit_id cannot change'
      using errcode = '42501';
  end if;
  return new;
end;
$function$;

comment on function _internal.phil_org_guardrails_keys_immutable() is
  'BEFORE UPDATE trigger on phil_org_guardrails: freezes nonprofit_id so an upsert '
  'may name it unchanged without allowing a row to move across organizations. 2026-11-22.';

revoke all on function _internal.phil_org_guardrails_keys_immutable() from public;
revoke all on function _internal.phil_org_guardrails_keys_immutable() from anon;
revoke all on function _internal.phil_org_guardrails_keys_immutable() from authenticated;

-- ---------------------------------------------------------------------------
-- 2. public.phil_actor_leases (service_role only)
-- ---------------------------------------------------------------------------

create table if not exists public.phil_actor_leases (
  actor_id text primary key
    constraint phil_actor_leases_actor_id_length
    check (char_length(btrim(actor_id)) between 1 and 256),
  id uuid not null default gen_random_uuid()
    constraint phil_actor_leases_id_key unique,
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  actor_kind text not null
    constraint phil_actor_leases_actor_kind_check
    check (actor_kind in ('session', 'monitor', 'task', 'dreamer', 'connector')),
  holder_id text not null
    constraint phil_actor_leases_holder_id_length
    check (char_length(btrim(holder_id)) between 1 and 256),
  fencing_token bigint not null default 1
    constraint phil_actor_leases_fencing_token_positive
    check (fencing_token >= 1),
  leased_until timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.phil_actor_leases is
  'Single-writer fencing leases for Phil actors (session, monitor, task, dreamer, '
  'connector). Intentionally locked to service_role only: RLS is enabled with zero '
  'browser policies and all grants revoked from PUBLIC, anon, and authenticated. 2026-11-22.';

create index if not exists phil_actor_leases_org_kind
  on public.phil_actor_leases (nonprofit_id, actor_kind);

create index if not exists phil_actor_leases_leased_until
  on public.phil_actor_leases (leased_until);

alter table public.phil_actor_leases enable row level security;

drop trigger if exists phil_actor_leases_updated_at on public.phil_actor_leases;
create trigger phil_actor_leases_updated_at
  before update on public.phil_actor_leases
  for each row execute function public.update_updated_at_column();

revoke all on table public.phil_actor_leases from public;
revoke all on table public.phil_actor_leases from anon;
revoke all on table public.phil_actor_leases from authenticated;
revoke all on table public.phil_actor_leases from service_role;
grant select, insert, update, delete on table public.phil_actor_leases to service_role;

-- ---------------------------------------------------------------------------
-- 3. public.phil_actor_states
-- ---------------------------------------------------------------------------

create table if not exists public.phil_actor_states (
  actor_id text primary key
    constraint phil_actor_states_actor_id_length
    check (char_length(btrim(actor_id)) between 1 and 256),
  id uuid not null default gen_random_uuid()
    constraint phil_actor_states_id_key unique,
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  actor_kind text not null
    constraint phil_actor_states_actor_kind_check
    check (actor_kind in ('session', 'monitor', 'task', 'dreamer', 'connector')),
  entity_key text not null
    constraint phil_actor_states_entity_key_length
    check (char_length(btrim(entity_key)) between 1 and 256),
  version bigint not null default 1
    constraint phil_actor_states_version_positive
    check (version >= 1),
  status text not null
    constraint phil_actor_states_status_check
    check (status in ('idle', 'running', 'sleeping_on_approval', 'hibernating', 'stopped', 'failed')),
  encrypted_state bytea,
  kms_key_id text,
  state_metadata jsonb not null default '{}'::jsonb
    constraint phil_actor_states_metadata_object
    check (jsonb_typeof(state_metadata) = 'object'),
  next_alarm_at timestamptz,
  sleeping_work_item_id uuid,
  sleeping_payload_sha256 text,
  acting_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.phil_actor_states is
  'Durable Phil actor state. Writes and encrypted_state ciphertext reads are '
  'service_role only; active org admins and owners may SELECT safe metadata columns '
  'while deleted_at is null. 2026-11-22.';
comment on column public.phil_actor_states.encrypted_state is
  'KMS-encrypted actor state bytes. Excluded from authenticated column grants; service_role only.';

create index if not exists phil_actor_states_org_status
  on public.phil_actor_states (nonprofit_id, status)
  where deleted_at is null;

create index if not exists phil_actor_states_next_alarm
  on public.phil_actor_states (next_alarm_at)
  where next_alarm_at is not null and deleted_at is null;

create index if not exists phil_actor_states_sleeping_work_item
  on public.phil_actor_states (sleeping_work_item_id)
  where sleeping_work_item_id is not null and deleted_at is null;

alter table public.phil_actor_states enable row level security;

drop trigger if exists phil_actor_states_updated_at on public.phil_actor_states;
create trigger phil_actor_states_updated_at
  before update on public.phil_actor_states
  for each row execute function public.update_updated_at_column();

revoke all on table public.phil_actor_states from public;
revoke all on table public.phil_actor_states from anon;
revoke all on table public.phil_actor_states from authenticated;
revoke all on table public.phil_actor_states from service_role;
grant select (
  id, actor_id, nonprofit_id, tenant_id, actor_kind, entity_key, version, status,
  kms_key_id, state_metadata, next_alarm_at, sleeping_work_item_id,
  sleeping_payload_sha256, acting_user_id, created_at, updated_at, deleted_at
) on table public.phil_actor_states to authenticated;
grant select, insert, update, delete on table public.phil_actor_states to service_role;

drop policy if exists phil_actor_states_select_admin on public.phil_actor_states;
create policy phil_actor_states_select_admin on public.phil_actor_states
  as permissive for select to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_actor_states.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
           and coalesce(
                 nullif(lower(nt.operator_role), ''),
                 case
                   when public.nonprofit_team_role_tier(nt.role) <= 1 then 'admin'
                   else 'member'
                 end
               ) = any (array['owner', 'admin'])
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_actor_states.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
           and lower(na.role) = any (array['owner', 'admin'])
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_actor_states.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  );

comment on policy phil_actor_states_select_admin on public.phil_actor_states is
  'Active org admins, owners, and executive directors read non-deleted actor metadata '
  '(encrypted_state is withheld by column grant). Mirrors phil_turns admin read policy. 2026-11-22.';

-- ---------------------------------------------------------------------------
-- 4. public.phil_actor_events
-- ---------------------------------------------------------------------------

create table if not exists public.phil_actor_events (
  id bigint generated always as identity primary key,
  actor_id text not null
    constraint phil_actor_events_actor_id_length
    check (char_length(btrim(actor_id)) between 1 and 256),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  seq bigint not null
    constraint phil_actor_events_seq_nonnegative
    check (seq >= 0),
  event_kind text not null
    constraint phil_actor_events_event_kind_length
    check (char_length(btrim(event_kind)) between 1 and 120),
  is_confidential boolean not null default false,
  payload jsonb not null default '{}'::jsonb
    constraint phil_actor_events_payload_object
    check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint phil_actor_events_actor_seq_key unique (actor_id, seq)
);

comment on table public.phil_actor_events is
  'Append-only Phil actor event journal. Written only by service_role; active org '
  'admins and owners may SELECT non-confidential, non-deleted events. 2026-11-22.';

create index if not exists phil_actor_events_org_created
  on public.phil_actor_events (nonprofit_id, created_at desc)
  where deleted_at is null;

alter table public.phil_actor_events enable row level security;

drop trigger if exists phil_actor_events_updated_at on public.phil_actor_events;
create trigger phil_actor_events_updated_at
  before update on public.phil_actor_events
  for each row execute function public.update_updated_at_column();

revoke all on table public.phil_actor_events from public;
revoke all on table public.phil_actor_events from anon;
revoke all on table public.phil_actor_events from authenticated;
revoke all on table public.phil_actor_events from service_role;
grant select on table public.phil_actor_events to authenticated;
grant select, insert, update, delete on table public.phil_actor_events to service_role;

drop policy if exists phil_actor_events_select_admin on public.phil_actor_events;
create policy phil_actor_events_select_admin on public.phil_actor_events
  as permissive for select to authenticated
  using (
    is_confidential = false
    and deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_actor_events.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
           and coalesce(
                 nullif(lower(nt.operator_role), ''),
                 case
                   when public.nonprofit_team_role_tier(nt.role) <= 1 then 'admin'
                   else 'member'
                 end
               ) = any (array['owner', 'admin'])
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_actor_events.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
           and lower(na.role) = any (array['owner', 'admin'])
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_actor_events.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  );

comment on policy phil_actor_events_select_admin on public.phil_actor_events is
  'Active org admins, owners, and executive directors read non-confidential, '
  'non-deleted actor events. Confidential events remain sealed to service_role. 2026-11-22.';

-- ---------------------------------------------------------------------------
-- 5. public.phil_monitors
-- ---------------------------------------------------------------------------

create table if not exists public.phil_monitors (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  created_by uuid not null,
  acting_user_id uuid not null,
  title text not null
    constraint phil_monitors_title_length
    check (char_length(btrim(title)) between 1 and 240),
  source_stream text not null
    constraint phil_monitors_source_stream_check
    check (source_stream in ('trail', 'inbound_email', 'inbound_sms', 'connector_sync', 'case_verification', 'schedule')),
  predicate jsonb not null
    constraint phil_monitors_predicate_object
    check (jsonb_typeof(predicate) = 'object'),
  action_descriptor jsonb not null
    constraint phil_monitors_action_descriptor_object
    check (jsonb_typeof(action_descriptor) = 'object'),
  approval_level text not null default 'approve'
    constraint phil_monitors_approval_level_check
    check (approval_level in ('suggest', 'approve', 'auto')),
  auto_ceiling_cents bigint
    constraint phil_monitors_auto_ceiling_nonnegative
    check (auto_ceiling_cents is null or auto_ceiling_cents >= 0),
  coalesce_window_seconds integer not null default 120
    constraint phil_monitors_coalesce_window_range
    check (coalesce_window_seconds between 0 and 86400),
  expires_at timestamptz,
  status text not null default 'active'
    constraint phil_monitors_status_check
    check (status in ('active', 'paused', 'expired', 'retired')),
  last_triggered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.phil_monitors is
  'Per-tenant parameterized monitors. INSERT is service_role only (governed staging); '
  'active org members read live monitors; the creator (while holding an active seat) '
  'or an active org admin may UPDATE status and updated_at to pause or retire. 2026-11-22.';

create index if not exists phil_monitors_org_stream_active
  on public.phil_monitors (nonprofit_id, source_stream)
  where status = 'active' and deleted_at is null;

create index if not exists phil_monitors_expires_at
  on public.phil_monitors (expires_at)
  where status = 'active' and expires_at is not null and deleted_at is null;

alter table public.phil_monitors enable row level security;

drop trigger if exists phil_monitors_updated_at on public.phil_monitors;
create trigger phil_monitors_updated_at
  before update on public.phil_monitors
  for each row execute function public.update_updated_at_column();

revoke all on table public.phil_monitors from public;
revoke all on table public.phil_monitors from anon;
revoke all on table public.phil_monitors from authenticated;
revoke all on table public.phil_monitors from service_role;
grant select on table public.phil_monitors to authenticated;
grant update (status, updated_at) on table public.phil_monitors to authenticated;
grant select, insert, update, delete on table public.phil_monitors to service_role;

drop policy if exists phil_monitors_select_team on public.phil_monitors;
create policy phil_monitors_select_team on public.phil_monitors
  as permissive for select to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_monitors.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_monitors.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_monitors.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  );

drop policy if exists phil_monitors_update_lifecycle on public.phil_monitors;
create policy phil_monitors_update_lifecycle on public.phil_monitors
  as permissive for update to authenticated
  using (
    deleted_at is null
    and (
      (
        created_by = (select auth.uid())
        and (
          exists (
            select 1 from public.nonprofit_team nt
             where nt.nonprofit_id = phil_monitors.nonprofit_id
               and nt.profile_id = (select auth.uid())
               and nt.status = 'active'
          )
          or exists (
            select 1 from public.nonprofit_admins na
             where na.nonprofit_id = phil_monitors.nonprofit_id
               and na.user_id = (select auth.uid())
               and na.status = 'active'
          )
          or exists (
            select 1 from public.nonprofits n
             where n.id = phil_monitors.nonprofit_id
               and n.owner_id = (select auth.uid())
          )
        )
      )
      or exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_monitors.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
           and coalesce(
                 nullif(lower(nt.operator_role), ''),
                 case
                   when public.nonprofit_team_role_tier(nt.role) <= 1 then 'admin'
                   else 'member'
                 end
               ) = any (array['owner', 'admin'])
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_monitors.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
           and lower(na.role) = any (array['owner', 'admin'])
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_monitors.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  )
  with check (
    deleted_at is null
    and status in ('paused', 'retired')
    and (
      (
        created_by = (select auth.uid())
        and (
          exists (
            select 1 from public.nonprofit_team nt
             where nt.nonprofit_id = phil_monitors.nonprofit_id
               and nt.profile_id = (select auth.uid())
               and nt.status = 'active'
          )
          or exists (
            select 1 from public.nonprofit_admins na
             where na.nonprofit_id = phil_monitors.nonprofit_id
               and na.user_id = (select auth.uid())
               and na.status = 'active'
          )
          or exists (
            select 1 from public.nonprofits n
             where n.id = phil_monitors.nonprofit_id
               and n.owner_id = (select auth.uid())
          )
        )
      )
      or exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_monitors.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
           and coalesce(
                 nullif(lower(nt.operator_role), ''),
                 case
                   when public.nonprofit_team_role_tier(nt.role) <= 1 then 'admin'
                   else 'member'
                 end
               ) = any (array['owner', 'admin'])
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_monitors.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
           and lower(na.role) = any (array['owner', 'admin'])
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_monitors.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  );

comment on policy phil_monitors_select_team on public.phil_monitors is
  'Active org members read non-deleted monitors for their organization. 2026-11-22.';
comment on policy phil_monitors_update_lifecycle on public.phil_monitors is
  'Monitor creator (while holding an active seat) or active org admin/owner may '
  'transition status to paused or retired; column grant restricts updates to status and updated_at. 2026-11-22.';

-- ---------------------------------------------------------------------------
-- 6. public.phil_memory_logs
-- ---------------------------------------------------------------------------

create table if not exists public.phil_memory_logs (
  id uuid primary key default gen_random_uuid(),
  log_seq bigint generated by default as identity not null
    constraint phil_memory_logs_log_seq_key unique,
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  scope text not null
    constraint phil_memory_logs_scope_check
    check (scope in ('org', 'leadership', 'user', 'thread', 'case')),
  scope_key text not null default 'default'
    constraint phil_memory_logs_scope_key_length
    check (char_length(btrim(scope_key)) between 1 and 256),
  visibility text not null default 'team'
    constraint phil_memory_logs_visibility_check
    check (visibility in ('team', 'admins', 'private', 'case_assigned')),
  owner_user_id uuid,
  thread_id text,
  case_id uuid,
  event_kind text not null default 'observation'
    constraint phil_memory_logs_event_kind_length
    check (char_length(btrim(event_kind)) between 1 and 120),
  is_confidential boolean not null default false,
  markdown_body text not null default '',
  encrypted_body bytea,
  kms_key_id text,
  last_log_seq bigint not null default 0
    constraint phil_memory_logs_last_log_seq_nonnegative
    check (last_log_seq >= 0),
  source_refs jsonb not null default '[]'::jsonb
    constraint phil_memory_logs_source_refs_array
    check (jsonb_typeof(source_refs) = 'array'),
  provenance text not null default 'working_unverified'
    constraint phil_memory_logs_provenance_check
    check (provenance in ('working_unverified', 'record_verified')),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.phil_memory_logs is
  'Event-sourced dreaming memory log across org, leadership, user, thread, and case '
  'scopes. Writes and encrypted_body reads are service_role only; browser SELECT is '
  'strictly scoped by visibility tier and seals confidential rows. 2026-11-22.';
comment on column public.phil_memory_logs.encrypted_body is
  'KMS-encrypted memory log payload for confidential rows. Excluded from authenticated grants.';

create index if not exists phil_memory_logs_org_scope_seq
  on public.phil_memory_logs (nonprofit_id, scope, scope_key, log_seq)
  where deleted_at is null;

create index if not exists phil_memory_logs_case_id
  on public.phil_memory_logs (nonprofit_id, case_id)
  where case_id is not null and deleted_at is null;

alter table public.phil_memory_logs enable row level security;

drop trigger if exists phil_memory_logs_updated_at on public.phil_memory_logs;
create trigger phil_memory_logs_updated_at
  before update on public.phil_memory_logs
  for each row execute function public.update_updated_at_column();

revoke all on table public.phil_memory_logs from public;
revoke all on table public.phil_memory_logs from anon;
revoke all on table public.phil_memory_logs from authenticated;
revoke all on table public.phil_memory_logs from service_role;
grant select (
  id, log_seq, nonprofit_id, tenant_id, scope, scope_key, visibility,
  owner_user_id, thread_id, case_id, event_kind, is_confidential,
  markdown_body, kms_key_id, last_log_seq, source_refs, provenance,
  created_by, created_at, updated_at, deleted_at
) on table public.phil_memory_logs to authenticated;
grant select, insert, update, delete on table public.phil_memory_logs to service_role;

drop policy if exists phil_memory_logs_select_scoped on public.phil_memory_logs;
create policy phil_memory_logs_select_scoped on public.phil_memory_logs
  as permissive for select to authenticated
  using (
    deleted_at is null
    and is_confidential = false
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_memory_logs.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_memory_logs.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_memory_logs.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
    and (
      visibility = 'team'
      or (
        visibility = 'admins'
        and (
          exists (
            select 1 from public.nonprofit_team nt
             where nt.nonprofit_id = phil_memory_logs.nonprofit_id
               and nt.profile_id = (select auth.uid())
               and nt.status = 'active'
               and coalesce(
                     nullif(lower(nt.operator_role), ''),
                     case
                       when public.nonprofit_team_role_tier(nt.role) <= 1 then 'admin'
                       else 'member'
                     end
                   ) = any (array['owner', 'admin'])
          )
          or exists (
            select 1 from public.nonprofit_admins na
             where na.nonprofit_id = phil_memory_logs.nonprofit_id
               and na.user_id = (select auth.uid())
               and na.status = 'active'
               and lower(na.role) = any (array['owner', 'admin'])
          )
          or exists (
            select 1 from public.nonprofits n
             where n.id = phil_memory_logs.nonprofit_id
               and n.owner_id = (select auth.uid())
          )
        )
      )
      or (
        visibility = 'private'
        and owner_user_id = (select auth.uid())
      )
      or (
        visibility = 'case_assigned'
        and case_id is not null
        and (
          exists (
            select 1 from public.program_enrollments pe
             where pe.id = phil_memory_logs.case_id
               and pe.nonprofit_id = phil_memory_logs.nonprofit_id
               and pe.deleted_at is null
               and pe.owner_profile_id = (select auth.uid())
          )
          or exists (
            select 1 from public.households h
             where h.id = phil_memory_logs.case_id
               and h.nonprofit_id = phil_memory_logs.nonprofit_id
               and h.deleted_at is null
               and h.case_manager_profile_id = (select auth.uid())
          )
        )
      )
    )
  );

comment on policy phil_memory_logs_select_scoped on public.phil_memory_logs is
  'Scoped read of non-deleted, non-confidential memory log entries for active org '
  'seats across team, admins, private (owner_user_id), and case_assigned (live '
  'program_enrollments.owner_profile_id or households.case_manager_profile_id). 2026-11-22.';

-- ---------------------------------------------------------------------------
-- 7. public.phil_memory_currents
-- ---------------------------------------------------------------------------

create table if not exists public.phil_memory_currents (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  scope text not null
    constraint phil_memory_currents_scope_check
    check (scope in ('org', 'leadership', 'user', 'thread', 'case')),
  scope_key text not null default 'default'
    constraint phil_memory_currents_scope_key_length
    check (char_length(btrim(scope_key)) between 1 and 256),
  visibility text not null default 'team'
    constraint phil_memory_currents_visibility_check
    check (visibility in ('team', 'admins', 'private', 'case_assigned')),
  owner_user_id uuid,
  thread_id text,
  case_id uuid,
  is_confidential boolean not null default false,
  markdown_body text not null default '',
  encrypted_body bytea,
  kms_key_id text,
  last_log_seq bigint not null default 0
    constraint phil_memory_currents_last_log_seq_nonnegative
    check (last_log_seq >= 0),
  version bigint not null default 1
    constraint phil_memory_currents_version_positive
    check (version >= 1),
  source_refs jsonb not null default '[]'::jsonb
    constraint phil_memory_currents_source_refs_array
    check (jsonb_typeof(source_refs) = 'array'),
  provenance text not null default 'working_unverified'
    constraint phil_memory_currents_provenance_check
    check (provenance in ('working_unverified', 'record_verified')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint phil_memory_currents_org_scope_key unique (nonprofit_id, scope, scope_key)
);

comment on table public.phil_memory_currents is
  'Materialized dreaming memory currents per (nonprofit_id, scope, scope_key), '
  'tracking last_log_seq and provenance (working_unverified vs record_verified). '
  'Writes and encrypted_body reads are service_role only. 2026-11-22.';
comment on column public.phil_memory_currents.encrypted_body is
  'KMS-encrypted memory current payload for confidential rows. Excluded from authenticated grants.';

create index if not exists phil_memory_currents_case_id
  on public.phil_memory_currents (nonprofit_id, case_id)
  where case_id is not null and deleted_at is null;

alter table public.phil_memory_currents enable row level security;

drop trigger if exists phil_memory_currents_updated_at on public.phil_memory_currents;
create trigger phil_memory_currents_updated_at
  before update on public.phil_memory_currents
  for each row execute function public.update_updated_at_column();

revoke all on table public.phil_memory_currents from public;
revoke all on table public.phil_memory_currents from anon;
revoke all on table public.phil_memory_currents from authenticated;
revoke all on table public.phil_memory_currents from service_role;
grant select (
  id, nonprofit_id, tenant_id, scope, scope_key, visibility,
  owner_user_id, thread_id, case_id, is_confidential,
  markdown_body, kms_key_id, last_log_seq, version, source_refs, provenance,
  created_at, updated_at, deleted_at
) on table public.phil_memory_currents to authenticated;
grant select, insert, update, delete on table public.phil_memory_currents to service_role;

drop policy if exists phil_memory_currents_select_scoped on public.phil_memory_currents;
create policy phil_memory_currents_select_scoped on public.phil_memory_currents
  as permissive for select to authenticated
  using (
    deleted_at is null
    and is_confidential = false
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_memory_currents.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_memory_currents.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_memory_currents.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
    and (
      visibility = 'team'
      or (
        visibility = 'admins'
        and (
          exists (
            select 1 from public.nonprofit_team nt
             where nt.nonprofit_id = phil_memory_currents.nonprofit_id
               and nt.profile_id = (select auth.uid())
               and nt.status = 'active'
               and coalesce(
                     nullif(lower(nt.operator_role), ''),
                     case
                       when public.nonprofit_team_role_tier(nt.role) <= 1 then 'admin'
                       else 'member'
                     end
                   ) = any (array['owner', 'admin'])
          )
          or exists (
            select 1 from public.nonprofit_admins na
             where na.nonprofit_id = phil_memory_currents.nonprofit_id
               and na.user_id = (select auth.uid())
               and na.status = 'active'
               and lower(na.role) = any (array['owner', 'admin'])
          )
          or exists (
            select 1 from public.nonprofits n
             where n.id = phil_memory_currents.nonprofit_id
               and n.owner_id = (select auth.uid())
          )
        )
      )
      or (
        visibility = 'private'
        and owner_user_id = (select auth.uid())
      )
      or (
        visibility = 'case_assigned'
        and case_id is not null
        and (
          exists (
            select 1 from public.program_enrollments pe
             where pe.id = phil_memory_currents.case_id
               and pe.nonprofit_id = phil_memory_currents.nonprofit_id
               and pe.deleted_at is null
               and pe.owner_profile_id = (select auth.uid())
          )
          or exists (
            select 1 from public.households h
             where h.id = phil_memory_currents.case_id
               and h.nonprofit_id = phil_memory_currents.nonprofit_id
               and h.deleted_at is null
               and h.case_manager_profile_id = (select auth.uid())
          )
        )
      )
    )
  );

comment on policy phil_memory_currents_select_scoped on public.phil_memory_currents is
  'Scoped read of non-deleted, non-confidential dreaming memory currents for active '
  'org seats across team, admins, private, and case_assigned tiers. 2026-11-22.';

-- ---------------------------------------------------------------------------
-- 8. public.phil_org_guardrails
-- ---------------------------------------------------------------------------

create table if not exists public.phil_org_guardrails (
  nonprofit_id text primary key references public.nonprofits(id) on delete cascade,
  id uuid not null default gen_random_uuid()
    constraint phil_org_guardrails_id_key unique,
  tenant_id text not null generated always as (nonprofit_id) stored,
  paused boolean not null default false,
  paused_by uuid,
  paused_at timestamptz,
  pause_reason text
    constraint phil_org_guardrails_pause_reason_length
    check (pause_reason is null or char_length(pause_reason) <= 1000),
  auto_enabled boolean not null default false,
  auto_max_amount_cents bigint not null default 0
    constraint phil_org_guardrails_auto_max_nonnegative
    check (auto_max_amount_cents >= 0),
  allow_external_send_auto boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.phil_org_guardrails is
  'Organization-level Pause Phil kill-switch and Auto execution ceilings. Active '
  'org members read; only active org admins, owners, and executive directors may '
  'INSERT or UPDATE; nonprofit_id is frozen by trigger. 2026-11-22.';

alter table public.phil_org_guardrails enable row level security;

drop trigger if exists phil_org_guardrails_keys_immutable on public.phil_org_guardrails;
create trigger phil_org_guardrails_keys_immutable
  before update on public.phil_org_guardrails
  for each row execute function _internal.phil_org_guardrails_keys_immutable();

drop trigger if exists phil_org_guardrails_updated_at on public.phil_org_guardrails;
create trigger phil_org_guardrails_updated_at
  before update on public.phil_org_guardrails
  for each row execute function public.update_updated_at_column();

revoke all on table public.phil_org_guardrails from public;
revoke all on table public.phil_org_guardrails from anon;
revoke all on table public.phil_org_guardrails from authenticated;
revoke all on table public.phil_org_guardrails from service_role;
grant select on table public.phil_org_guardrails to authenticated;
grant insert (
  nonprofit_id, paused, paused_by, paused_at, pause_reason,
  auto_enabled, auto_max_amount_cents, allow_external_send_auto, updated_at
) on table public.phil_org_guardrails to authenticated;
grant update (
  nonprofit_id, paused, paused_by, paused_at, pause_reason,
  auto_enabled, auto_max_amount_cents, allow_external_send_auto, updated_at
) on table public.phil_org_guardrails to authenticated;
grant select, insert, update, delete on table public.phil_org_guardrails to service_role;

drop policy if exists phil_org_guardrails_select_team on public.phil_org_guardrails;
create policy phil_org_guardrails_select_team on public.phil_org_guardrails
  as permissive for select to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_org_guardrails.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_org_guardrails.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_org_guardrails.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  );

drop policy if exists phil_org_guardrails_insert_admin on public.phil_org_guardrails;
create policy phil_org_guardrails_insert_admin on public.phil_org_guardrails
  as permissive for insert to authenticated
  with check (
    deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_org_guardrails.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
           and coalesce(
                 nullif(lower(nt.operator_role), ''),
                 case
                   when public.nonprofit_team_role_tier(nt.role) <= 1 then 'admin'
                   else 'member'
                 end
               ) = any (array['owner', 'admin'])
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_org_guardrails.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
           and lower(na.role) = any (array['owner', 'admin'])
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_org_guardrails.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  );

drop policy if exists phil_org_guardrails_update_admin on public.phil_org_guardrails;
create policy phil_org_guardrails_update_admin on public.phil_org_guardrails
  as permissive for update to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_org_guardrails.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
           and coalesce(
                 nullif(lower(nt.operator_role), ''),
                 case
                   when public.nonprofit_team_role_tier(nt.role) <= 1 then 'admin'
                   else 'member'
                 end
               ) = any (array['owner', 'admin'])
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_org_guardrails.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
           and lower(na.role) = any (array['owner', 'admin'])
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_org_guardrails.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  )
  with check (
    deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_org_guardrails.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
           and coalesce(
                 nullif(lower(nt.operator_role), ''),
                 case
                   when public.nonprofit_team_role_tier(nt.role) <= 1 then 'admin'
                   else 'member'
                 end
               ) = any (array['owner', 'admin'])
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_org_guardrails.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
           and lower(na.role) = any (array['owner', 'admin'])
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_org_guardrails.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  );

comment on policy phil_org_guardrails_select_team on public.phil_org_guardrails is
  'Active org members read their organization''s Phil guardrails. 2026-11-22.';
comment on policy phil_org_guardrails_insert_admin on public.phil_org_guardrails is
  'Active org admins, owners, and executive directors create their organization''s guardrails row. 2026-11-22.';
comment on policy phil_org_guardrails_update_admin on public.phil_org_guardrails is
  'Active org admins, owners, and executive directors update their organization''s guardrails; nonprofit_id is frozen by trigger. 2026-11-22.';

-- ---------------------------------------------------------------------------
-- 9. Fail closed: abort unless RLS, grants, and policies hold as stated
-- ---------------------------------------------------------------------------

do $$
declare
  v_tbl text;
  v_priv text;
begin
  foreach v_tbl in array array[
    'public.phil_actor_leases',
    'public.phil_actor_states',
    'public.phil_actor_events',
    'public.phil_monitors',
    'public.phil_memory_logs',
    'public.phil_memory_currents',
    'public.phil_org_guardrails'
  ] loop
    if not (select c.relrowsecurity from pg_class c where c.oid = v_tbl::regclass) then
      raise exception '%: row level security is off', v_tbl;
    end if;

    foreach v_priv in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] loop
      if has_table_privilege('anon', v_tbl, v_priv) then
        raise exception '%: anon holds %', v_tbl, v_priv;
      end if;
    end loop;

    if has_any_column_privilege('anon', v_tbl, 'SELECT')
       or has_any_column_privilege('anon', v_tbl, 'INSERT')
       or has_any_column_privilege('anon', v_tbl, 'UPDATE') then
      raise exception '%: anon holds a column privilege', v_tbl;
    end if;

    foreach v_priv in array array['DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] loop
      if has_table_privilege('authenticated', v_tbl, v_priv) then
        raise exception '%: authenticated holds %', v_tbl, v_priv;
      end if;
    end loop;

    foreach v_priv in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE'] loop
      if not has_table_privilege('service_role', v_tbl, v_priv) then
        raise exception '%: service_role lacks %', v_tbl, v_priv;
      end if;
    end loop;

    if exists (
      select 1 from pg_policy p
       where p.polrelid = v_tbl::regclass
         and (p.polroles = '{0}'::oid[]
              or 'anon'::regrole::oid = any (p.polroles)
              or p.polcmd in ('d', '*'))
    ) then
      raise exception '%: a policy reaches PUBLIC or anon, or grants DELETE or ALL', v_tbl;
    end if;
  end loop;

  -- phil_actor_leases: strictly service_role only.
  if has_any_column_privilege('authenticated', 'public.phil_actor_leases', 'SELECT')
     or has_any_column_privilege('authenticated', 'public.phil_actor_leases', 'INSERT')
     or has_any_column_privilege('authenticated', 'public.phil_actor_leases', 'UPDATE')
     or exists (select 1 from pg_policy p where p.polrelid = 'public.phil_actor_leases'::regclass) then
    raise exception 'phil_actor_leases: authenticated or a policy reaches service-role-only table';
  end if;

  -- Ciphertext columns must never be selectable by authenticated.
  if has_column_privilege('authenticated', 'public.phil_actor_states', 'encrypted_state', 'SELECT') then
    raise exception 'phil_actor_states: authenticated holds SELECT on encrypted_state';
  end if;
  if has_column_privilege('authenticated', 'public.phil_memory_logs', 'encrypted_body', 'SELECT') then
    raise exception 'phil_memory_logs: authenticated holds SELECT on encrypted_body';
  end if;
  if has_column_privilege('authenticated', 'public.phil_memory_currents', 'encrypted_body', 'SELECT') then
    raise exception 'phil_memory_currents: authenticated holds SELECT on encrypted_body';
  end if;

  -- Service-role-only writers: no authenticated INSERT or UPDATE on actor states/events or memory tables.
  foreach v_tbl in array array[
    'public.phil_actor_states',
    'public.phil_actor_events',
    'public.phil_memory_logs',
    'public.phil_memory_currents'
  ] loop
    if has_any_column_privilege('authenticated', v_tbl, 'INSERT')
       or has_any_column_privilege('authenticated', v_tbl, 'UPDATE') then
      raise exception '%: authenticated holds a write column privilege', v_tbl;
    end if;
  end loop;

  -- phil_monitors: authenticated may never INSERT or UPDATE predicate/action_descriptor/approval_level/auto_ceiling_cents.
  if has_any_column_privilege('authenticated', 'public.phil_monitors', 'INSERT') then
    raise exception 'phil_monitors: authenticated holds INSERT';
  end if;
  if has_column_privilege('authenticated', 'public.phil_monitors', 'predicate', 'UPDATE')
     or has_column_privilege('authenticated', 'public.phil_monitors', 'action_descriptor', 'UPDATE')
     or has_column_privilege('authenticated', 'public.phil_monitors', 'approval_level', 'UPDATE')
     or has_column_privilege('authenticated', 'public.phil_monitors', 'auto_ceiling_cents', 'UPDATE')
     or has_column_privilege('authenticated', 'public.phil_monitors', 'deleted_at', 'UPDATE') then
    raise exception 'phil_monitors: authenticated holds UPDATE outside (status, updated_at)';
  end if;

  -- phil_org_guardrails: authenticated may never write id, tenant_id, created_at, or deleted_at.
  if has_column_privilege('authenticated', 'public.phil_org_guardrails', 'id', 'INSERT')
     or has_column_privilege('authenticated', 'public.phil_org_guardrails', 'id', 'UPDATE')
     or has_column_privilege('authenticated', 'public.phil_org_guardrails', 'deleted_at', 'INSERT')
     or has_column_privilege('authenticated', 'public.phil_org_guardrails', 'deleted_at', 'UPDATE') then
    raise exception 'phil_org_guardrails: authenticated holds write privilege on system columns';
  end if;

  -- Trigger helper: nothing executable by PUBLIC, anon, or authenticated.
  if exists (
    select 1
      from pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
     where p.oid = '_internal.phil_org_guardrails_keys_immutable()'::regprocedure
       and (a.grantee = 0 or a.grantee in ('anon'::regrole::oid, 'authenticated'::regrole::oid))
  ) then
    raise exception 'phil_org_guardrails_keys_immutable: executable by PUBLIC, anon, or authenticated';
  end if;
end $$;
