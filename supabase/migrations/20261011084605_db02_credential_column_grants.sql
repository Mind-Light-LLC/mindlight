-- DB-02 (high) + DB-09 (medium), breach map 2026-10-11: credential columns
-- are readable by the browser roles.
--
-- Live state read 2026-10-11: anon and authenticated hold TABLE-level SELECT
-- on qb_connections, sf_connections, social_connections, plaid_connections,
-- google_workspace_connections and crm_contacts. So every OAuth access_token,
-- refresh_token and token_expires_at, Plaid's access_token, and
-- crm_contacts.donor_ssn_encrypted / bank_account_number_encrypted are
-- returned to any caller whose row the RLS policy admits. On
-- qb_connections and sf_connections that is every nonprofit_team row, any
-- role; on crm_contacts every nonprofit_team row. RLS decides rows, not
-- columns, and a ciphertext beside a reachable key is not a secret.
--
-- The fix is column privilege. Postgres ignores a column REVOKE while a
-- table grant stands, so for each table the table-level SELECT is revoked
-- from anon and authenticated, and authenticated gets SELECT back on every
-- column EXCEPT the secret ones. anon gets nothing back: no RLS policy on
-- these tables admits an anonymous caller, and no anonymous path reads them.
-- INSERT, UPDATE and DELETE grants are untouched (the browser disconnect
-- path still nulls social tokens).
--
-- Who still reads the secrets: service_role (every edge function that uses a
-- token: plaid-api, google-api, the QuickBooks, Salesforce and social
-- adapters, finance-orchestrator) and postgres. Checked 2026-10-11: no edge
-- function reads these tables with a user client, no view depends on them,
-- no policy on another table and no SECURITY INVOKER function references
-- them. The browser reads that used `select('*')` (social.ts, the QuickBooks
-- fallback in integrations.ts, listPlaidConnections in financials.ts) are
-- changed in this cell to named columns, because `*` needs every column.
--
-- A column added to these tables later is NOT readable by authenticated
-- until granted. That is the safe default for credential tables.
--
-- Rollback: `grant select on public.<table> to anon, authenticated;` per table.
--
-- No em dashes.

revoke select on public.qb_connections from anon, authenticated;
grant select (
  id, nonprofit_id, realm_id, company_name, environment, is_active,
  last_synced_at, sync_error, created_at, updated_at, created_by
) on public.qb_connections to authenticated;

revoke select on public.sf_connections from anon, authenticated;
grant select (
  id, nonprofit_id, instance_url, org_id, org_name, environment, is_active,
  api_version, last_synced_at, sync_error, sync_contacts, sync_opportunities,
  sync_campaigns, total_contacts_synced, total_donations_synced,
  total_campaigns_synced, created_at, updated_at, created_by
) on public.sf_connections to authenticated;

revoke select on public.social_connections from anon, authenticated;
grant select (
  id, nonprofit_id, connected_by, platform, platform_user_id,
  platform_username, platform_display_name, platform_avatar_url, scopes,
  page_id, page_name, is_active, connection_status, last_posted_at,
  last_error, connected_at, created_at, updated_at
) on public.social_connections to authenticated;

revoke select on public.plaid_connections from anon, authenticated;
grant select (
  id, nonprofit_id, item_id, institution_id, institution_name, status,
  error_code, error_message, consent_expiration, last_sync_at, created_at,
  updated_at, sync_cursor, transactions_last_synced_at
) on public.plaid_connections to authenticated;

revoke select on public.google_workspace_connections from anon, authenticated;
grant select (
  id, nonprofit_id, user_id, granted_scopes, google_email, connected_at,
  last_used_at
) on public.google_workspace_connections to authenticated;

-- DB-09: donor SSN and bank account ciphertext.
revoke select on public.crm_contacts from anon, authenticated;
grant select (
  id, nonprofit_id, first_name, last_name, email, phone, address_line1,
  address_city, address_state, address_zip, stripe_customer_id,
  salesforce_contact_id, quickbooks_vendor_id, quickbooks_customer_id,
  total_given, created_at, updated_at, raw_data, lgl_constituent_id,
  donor_type, org_name, first_gift_date, last_gift_date, gift_count,
  address_line2, address_country, entity_type, tags, notes_summary,
  source_updated_at, connector_id, mapping_version, last_sync_run_id,
  alternate_emails
) on public.crm_contacts to authenticated;
