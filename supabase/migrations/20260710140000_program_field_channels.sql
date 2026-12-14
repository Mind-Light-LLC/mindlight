-- Program field channels: the interconnection between a program, a field worker,
-- and the messaging channel (SMS/MMS today) that worker uses from the field.
--
-- Why this exists
--   The MMS inventory capture agent (supabase/functions/mms-inventory) lets a
--   person text a photo of goods to a Mind Light number and have it land in a
--   program's inventory tool. It routes the sender's phone to a program via a
--   hardcoded env map (MMS_INVENTORY_ROUTES); its own comment flags "a per-org
--   routing table is a follow-up". This migration is that follow-up: the
--   persistent, org-owned, self-serve layer that connects a program to the
--   phones of its field workers, so a nonprofit can enroll a worker from the
--   workspace instead of an engineer editing an env var.
--
--   It is deliberately channel-agnostic and module-agnostic:
--     - channel-agnostic: `channel` names the delivery path (sms/mms/whatsapp/
--       rcs). SMS/MMS is what the Twilio integration reaches today; the column
--       lets a future channel be an adapter, not a schema change. (Apple
--       iMessage / Messages for Business is intentionally NOT in the CHECK: it
--       requires Apple approval + a Messaging Service Provider and is not
--       reachable through the current Twilio path.)
--     - module-agnostic: a route targets a program and, optionally, a specific
--       surface module + its type, so the same enrollment layer can feed
--       inventory today and other stateful modules later.
--
-- Field worker identity
--   A field worker is NOT necessarily a platform user. profile_id is nullable:
--   a warehouse volunteer with only a phone can be enrolled without an account
--   (this is the "act from the field without logging in" case the product
--   wants). When the worker also has an app account, profile_id links them.
--
-- Tables
--   program_field_channels  one row per (worker phone -> program/module) enrollment
--   program_field_messages  append-only log of inbound/outbound field messages
--
-- Routing safety
--   A single shared inbound number means an inbound phone must resolve to exactly
--   ONE active enrollment, or the router cannot know which workspace to write to.
--   A partial UNIQUE index on lower(phone_e164) WHERE active enforces that and
--   avoids the ".single() crashes on duplicate phone" failure the pilot notes
--   warned about. Deactivating (active=false) frees the number for re-enrollment
--   without deleting history.
--
-- RLS
--   Default deny, RLS on, authenticated only, org-scoped by nonprofit_team
--   membership (the same check program_surface_records uses). These rows carry
--   worker PII (name + phone), so there is no anon access. The inbound Edge
--   resolver reads with the service role (which bypasses RLS); the Edge function
--   remains the validator on that path, exactly as inventoryWrite.ts already is.
--
-- Idempotency
--   Tables/indexes use IF NOT EXISTS. Postgres has no IF NOT EXISTS for CREATE
--   POLICY/TRIGGER, so each is preceded by DROP ... IF EXISTS.

-- ── program_field_channels ────────────────────────────────────────────────

create table if not exists public.program_field_channels (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null,
  -- Data-contract tenant scope (warehouse CDC / RLS): mirrors nonprofit_id.
  tenant_id text not null generated always as (nonprofit_id) stored,
  program_id uuid not null
    references public.nonprofit_programs(id) on delete cascade,
  -- Target surface module the worker's messages land in. Nullable = program
  -- level (the handler picks a default module). module_type mirrors the closed
  -- ProgramSurfaceModuleType set when present, so the router can pick a handler
  -- without parsing workspace_config.
  module_id text,
  module_type text
    check (module_type is null or module_type in (
      'inventory_catalog',
      'field_sites',
      'volunteer_shifts',
      'kpi_strip',
      'quick_links'
    )),
  worker_name text not null,
  worker_role text,
  phone_e164 text not null,
  channel text not null default 'sms'
    check (channel in ('sms', 'mms', 'whatsapp', 'rcs')),
  -- Nullable: a field worker need not have a platform account.
  profile_id uuid,
  active boolean not null default true,
  -- TCPA / consent + verification bookkeeping (set when the worker opts in and
  -- when their number is verified). Nullable until those steps happen. There is
  -- no STOP/consent capture in the inbound handlers yet (a flagged launch gap),
  -- so for now consent is the enrolling org attesting it at creation time.
  consent_at timestamptz,
  verified_at timestamptz,
  last_message_at timestamptz,
  -- Data contract: provenance for connector imports (e.g. a roster synced from
  -- an external system). 'mindlight' = enrolled in-app.
  source_system text not null default 'mindlight',
  source_record_id text,
  -- Soft delete (no hard DELETE for tenant data; null = live). Erasure of a
  -- worker phone for a privacy request is still possible via a scoped delete.
  deleted_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- One ACTIVE enrollment per phone (shared-number inbound routing must be
-- unambiguous). Case-insensitive on the E.164 string for safety.
create unique index if not exists uq_program_field_channels_active_phone
  on public.program_field_channels (lower(phone_e164))
  where active and deleted_at is null;

create index if not exists idx_program_field_channels_program
  on public.program_field_channels (program_id, active);
create index if not exists idx_program_field_channels_nonprofit
  on public.program_field_channels (nonprofit_id);

alter table public.program_field_channels enable row level security;

drop policy if exists "Team can read field channels" on public.program_field_channels;
create policy "Team can read field channels"
  on public.program_field_channels for select to authenticated
  using (nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid()));

drop policy if exists "Team can create field channels" on public.program_field_channels;
create policy "Team can create field channels"
  on public.program_field_channels for insert to authenticated
  with check (
    created_by = auth.uid()
    and nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid())
    and program_id in (select id from public.nonprofit_programs where nonprofit_programs.nonprofit_id = program_field_channels.nonprofit_id)
  );

drop policy if exists "Team can update field channels" on public.program_field_channels;
create policy "Team can update field channels"
  on public.program_field_channels for update to authenticated
  using (nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid()))
  with check (nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid()));

drop policy if exists "Team can delete field channels" on public.program_field_channels;
create policy "Team can delete field channels"
  on public.program_field_channels for delete to authenticated
  using (nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid()));

drop trigger if exists set_program_field_channels_updated_at on public.program_field_channels;
create trigger set_program_field_channels_updated_at
  before update on public.program_field_channels
  for each row execute function public.update_updated_at_column();

-- ── program_field_messages ────────────────────────────────────────────────
-- Append-only audit + inbox of field messages. Written by the inbound/outbound
-- Edge path (service role); readable by the org team. channel_id is set null on
-- enrollment delete so history survives. result_record_id points at the
-- program_surface_records row an inbound message produced, when any.

create table if not exists public.program_field_messages (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null,
  -- Data-contract tenant scope (warehouse CDC / RLS): mirrors nonprofit_id.
  tenant_id text not null generated always as (nonprofit_id) stored,
  program_id uuid
    references public.nonprofit_programs(id) on delete cascade,
  channel_id uuid
    references public.program_field_channels(id) on delete set null,
  direction text not null check (direction in ('inbound', 'outbound')),
  phone_e164 text not null,
  channel text not null default 'sms'
    check (channel in ('sms', 'mms', 'whatsapp', 'rcs')),
  body text,
  media_url text,
  -- What the inbound handler did with it: logged a record, ignored it, could not
  -- route it, or errored. Free text so new handlers add outcomes without a DDL.
  result_kind text,
  result_record_id uuid
    references public.program_surface_records(id) on delete set null,
  status text,
  -- Data contract: provenance ('twilio' for carrier SMS/MMS, 'mindlight' for
  -- app-originated). Kept generic so a new transport is a value, not a DDL.
  source_system text not null default 'mindlight',
  source_record_id text,
  -- Soft delete (append-only in practice; retained for the data contract).
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_program_field_messages_program
  on public.program_field_messages (program_id, created_at desc);
create index if not exists idx_program_field_messages_channel
  on public.program_field_messages (channel_id);
create index if not exists idx_program_field_messages_nonprofit
  on public.program_field_messages (nonprofit_id);

alter table public.program_field_messages enable row level security;

-- Read-only for the org team. Writes are service-role only (the Edge messaging
-- path), which bypasses RLS; there is intentionally no authenticated insert
-- policy, so the browser client can never forge a field message.
drop policy if exists "Team can read field messages" on public.program_field_messages;
create policy "Team can read field messages"
  on public.program_field_messages for select to authenticated
  using (nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid()));

drop trigger if exists set_program_field_messages_updated_at on public.program_field_messages;
create trigger set_program_field_messages_updated_at
  before update on public.program_field_messages
  for each row execute function public.update_updated_at_column();

-- end of migration: program_field_channels
