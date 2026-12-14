-- 20260928002951_lgl_connections_api_key_server_only.sql
--
-- Allocated by: npm run migrations:new -- lgl_connections_api_key_server_only
--
-- ============================================================================
-- lgl_connections.api_key: server only, and the legacy row says what it is
-- ============================================================================
-- WHY
--   public.lgl_connections is the pre-platform Little Green Light table. Read on
--   production 2026-09-27: `anon` holds SELECT, `authenticated` holds
--   SELECT/INSERT/UPDATE/DELETE, and lgl_connections_select_norm admits ANY
--   nonprofit_team member. So any team member's browser session could read the
--   stored api_key column through PostgREST. Every connector since 2026-08-04
--   keeps its credentials on connector_credentials, which no browser role can
--   read at all; this table was the one exception.
--
--   The same read found the table's one row (All Peoples, connected 2026-03-18,
--   synced once 2026-03-19) still is_active = true, so Settings and Phil report
--   the connection as Connected, while the sync path has read integration_
--   connectors and connector_credentials since 2026-03-31 and cannot see this
--   row at all: pressing Sync fails with "connector not found" against a card
--   that says Connected.
--
-- WHAT
--   1. Revokes the table-level browser grants and re-grants SELECT on every
--      column EXCEPT api_key to `authenticated`. Every reader in the codebase
--      selects explicit columns without api_key (src/api/domains/integrations.ts,
--      _shared/world-model/registry/integrationStatusCapabilities.ts,
--      _shared/loadConnectorStatus.ts) and no SQL function in public reads the
--      table, so nothing that works today stops working. Client writes are
--      revoked outright: the only writer is the edge function, as service_role.
--   2. Marks the legacy row inactive with the reason in sync_error, so the UI
--      stops claiming a connection the sync path cannot use and offers Connect
--      instead. The organization reconnects by pasting its key once in Settings,
--      which stores it on connector_credentials and starts the scheduled sweep.
--
-- SAFETY
--   Grants are reversible with the inverse GRANT. The row update touches one
--   row, changes no data the organization entered, and is reversed by setting
--   is_active back to true. RLS stays enabled with its policies untouched. The
--   api_key value is neither read nor moved by this migration.
-- ============================================================================

revoke all on public.lgl_connections from anon;
revoke all on public.lgl_connections from authenticated;

grant select (
  id,
  nonprofit_id,
  account_name,
  is_active,
  last_synced_at,
  sync_error,
  sync_constituents,
  sync_gifts,
  sync_campaigns,
  total_constituents_synced,
  total_gifts_synced,
  total_campaigns_synced,
  created_at,
  updated_at,
  created_by,
  sync_offset
) on public.lgl_connections to authenticated;

comment on column public.lgl_connections.api_key is
  'Server only. Not granted to anon or authenticated (20260928002951). New connections store their key on connector_credentials instead.';

update public.lgl_connections
set
  is_active = false,
  sync_error = 'This connection predates the connector platform and cannot be synced. Reconnect Little Green Light from Settings > Integrations.',
  updated_at = now()
where is_active = true;
