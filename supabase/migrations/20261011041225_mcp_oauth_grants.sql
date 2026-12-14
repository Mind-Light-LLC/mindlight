-- 20261011041225_mcp_oauth_grants.sql
--
-- Allocated by: npm run migrations:new -- mcp_oauth_grants
--
-- The organization grant behind OAuth sign-in for outside agents (MCP-03,
-- design in docs/engineering/MCP_OAUTH_DESIGN.md). A valid Mind Light login
-- alone never opens an organization's record to an agent: the owner or admin
-- who connects one (claude.ai, ChatGPT) confirms which organization it may
-- read, and that confirmation is a row here, keyed by (user_id, client_id) and
-- bound to exactly one nonprofit_id. The mcp Edge function admits an OAuth
-- access token only when an unrevoked row exists for the token's user and
-- client, and derives the organization from the ROW, never from the request.
--
-- Shape:
--   * nonprofit_id is TEXT: public.nonprofits.id is text on the live database
--     (read 2026-10-11), like every sibling membership and key table.
--   * user_id references auth.users and cascades, so erasing the account
--     removes the grant with it. The mcp function also re-checks on every
--     request that this person is still an owner or admin of the organization.
--   * client_id is the OAuth client id Supabase Auth issued. client_name is
--     the client's self-reported name, kept for display only and never read as
--     who the agent is.
--   * access is 'read' or 'read_stage'. The first OAuth cell serves reads
--     only; 'read_stage' is recorded so the consent screen can ask once.
--   * One live grant per (user_id, client_id): a partial unique index over
--     unrevoked, undeleted rows. Revoking sets revoked_at and revoked_by;
--     reconnecting writes a new row, so the history stays readable.
--   * id, tenant_id, created_at, updated_at and deleted_at satisfy the row
--     contract migrations:verify enforces. tenant_id is generated from
--     nonprofit_id.
--
-- Access:
--   * RLS on at birth. The postgres default ACL births a table granting anon
--     SELECT and authenticated every verb; REVOKE ALL strips both, then SELECT
--     alone is granted back to authenticated.
--   * Exactly one policy, FOR SELECT to authenticated: a person reads only the
--     grants they made themselves. No write policy and no client write grant:
--     grants are written only by the consent flow on the service role, which
--     requires an active owner or admin of the organization.
--
-- Additive only: one table, one partial unique index, one trigger, one policy.
-- Nothing dropped or rewritten. No new function: updated_at uses the live
-- public.update_updated_at_column(). RED tier: written, not applied.
--
-- No explicit BEGIN/COMMIT: a self-committing migration escapes the transaction
-- a dry run wraps it in.

create table if not exists public.mcp_oauth_grants (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id text not null check (char_length(client_id) between 1 and 255),
  client_name text check (client_name is null or char_length(client_name) <= 200),
  access text not null check (access in ('read', 'read_stage')),
  last_used_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.mcp_oauth_grants is
  'One owner or admin''s consent for one OAuth client to read one organization over MCP. The mcp Edge function admits an OAuth token only through an unrevoked, undeleted row for its (user_id, client_id) and takes nonprofit_id from the row. Written only by the consent flow on the service role.';
comment on column public.mcp_oauth_grants.client_name is
  'Self-reported by the OAuth client. Display only; never treated as a verified identity.';
comment on column public.mcp_oauth_grants.access is
  'read: allowlisted reads. read_stage: reads plus staging proposals for approval (served by a later cell).';
comment on column public.mcp_oauth_grants.revoked_by is
  'Profile id of whoever revoked the grant. Audit field; deliberately no foreign key.';

create unique index if not exists mcp_oauth_grants_one_live_per_client
  on public.mcp_oauth_grants (user_id, client_id)
  where revoked_at is null and deleted_at is null;

drop trigger if exists mcp_oauth_grants_touch_updated_at on public.mcp_oauth_grants;
create trigger mcp_oauth_grants_touch_updated_at
  before update on public.mcp_oauth_grants
  for each row execute function public.update_updated_at_column();

alter table public.mcp_oauth_grants enable row level security;
revoke all on table public.mcp_oauth_grants from anon;
revoke all on table public.mcp_oauth_grants from authenticated;
grant select on table public.mcp_oauth_grants to authenticated;

drop policy if exists mcp_oauth_grants_select_own on public.mcp_oauth_grants;
create policy mcp_oauth_grants_select_own
  on public.mcp_oauth_grants
  for select
  to authenticated
  using (user_id = (select auth.uid()));
