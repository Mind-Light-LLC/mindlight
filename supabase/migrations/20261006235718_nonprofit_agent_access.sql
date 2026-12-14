-- 20261006235718_nonprofit_agent_access.sql
--
-- Allocated by: npm run migrations:new -- nonprofit_agent_access
--
-- The per-organization switch for outside agents (MCP-03A, decided by Dishant
-- 2026-10-06): agents connecting over MCP are OFF by default for every
-- organization, and an owner or admin turns them on. Until now the mcp Edge
-- function checked only a global env kill switch and that a key's creator was
-- still an owner or admin, so minting a key was the only opt-in.
--
-- One row per organization. A missing row means OFF, and so does a row with
-- enabled = false or a soft-deleted row: the mcp function and phil-ops read it
-- that way and fail closed when the read errors. Nothing is backfilled, so
-- every organization starts off. Live prod held 0 rows in
-- nonprofit_phil_api_keys on 2026-10-06, so nobody is cut off by this.
--
-- Shape:
--   * nonprofit_id is TEXT, not uuid: public.nonprofits.id is text on the live
--     database (read 2026-10-06), and a uuid column cannot reference it. Every
--     sibling (nonprofit_team, nonprofit_admins, nonprofit_phil_api_keys) is
--     text too. Recorded in the cell's schema attestation.
--   * id, tenant_id, created_at and deleted_at satisfy the row contract that
--     migrations:verify enforces (docs/engineering/DATA_CONTRACT.md).
--     tenant_id is generated from nonprofit_id, the volunteer_enquiries shape.
--   * updated_by names the owner or admin who last flipped it. No foreign key,
--     so account erasure never blocks on, or rewrites, this audit field.
--
-- Access:
--   * RLS on at birth. The postgres default ACL births a table granting anon
--     SELECT and authenticated every verb; REVOKE ALL strips both, then SELECT
--     alone is granted back to authenticated.
--   * Exactly one policy, FOR SELECT to authenticated, through the live helper
--     public.can_access_nonprofit_id(text): an ACTIVE nonprofit_team member of
--     that organization, or a platform admin (profiles.role = 'admin'). No
--     client write path and no write policy.
--   * Writes arrive only through phil-ops agent-access-set on the service role,
--     which requires owner or admin, the same floor as minting an mcp key.
--
-- Additive only: one table, one trigger, one policy. Nothing dropped or
-- rewritten. No new function: updated_at uses the live
-- public.update_updated_at_column().
--
-- No explicit BEGIN/COMMIT: a self-committing migration escapes the transaction
-- a dry run wraps it in.

create table if not exists public.nonprofit_agent_access (
  nonprofit_id text primary key references public.nonprofits(id) on delete cascade,
  id uuid not null default gen_random_uuid() unique,
  tenant_id text not null generated always as (nonprofit_id) stored,
  enabled boolean not null default false,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.nonprofit_agent_access is
  'Per-organization switch for outside agents over MCP. Missing row, enabled = false, or deleted_at set all mean OFF. Read by the mcp Edge function before tools/list or tools/call (fails closed on a read error); written only by phil-ops agent-access-set, owner or admin.';
comment on column public.nonprofit_agent_access.enabled is
  'True only when an owner or admin turned outside agents on for this organization.';
comment on column public.nonprofit_agent_access.updated_by is
  'Profile id of the owner or admin who last changed the switch. Audit field; deliberately no foreign key.';

drop trigger if exists nonprofit_agent_access_touch_updated_at on public.nonprofit_agent_access;
create trigger nonprofit_agent_access_touch_updated_at
  before update on public.nonprofit_agent_access
  for each row execute function public.update_updated_at_column();

alter table public.nonprofit_agent_access enable row level security;
revoke all on table public.nonprofit_agent_access from anon;
revoke all on table public.nonprofit_agent_access from authenticated;
grant select on table public.nonprofit_agent_access to authenticated;

drop policy if exists nonprofit_agent_access_select_member on public.nonprofit_agent_access;
create policy nonprofit_agent_access_select_member
  on public.nonprofit_agent_access
  for select
  to authenticated
  using (public.can_access_nonprofit_id(nonprofit_id));
