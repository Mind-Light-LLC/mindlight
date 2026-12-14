-- Connector OAuth credentials, in their own table, reachable only by the service role.
--
-- Why this exists. Every adapter under supabase/functions/_shared/adapters/ reads
-- and writes integration_connectors.auth_metadata. That column has never existed:
-- no migration in this repo declares it, and introspection of prod on 2026-08-04
-- confirms integration_connectors carries account_metadata and no auth_metadata.
-- Worse than a hard error, ensureIntegrationConnector destructures a fixed set of
-- named options and simply drops auth_metadata, so persistTokens appeared to
-- succeed while discarding the tokens, the connector row was written status
-- 'connected', and the next sync failed trying to decrypt undefined. That is why
-- prod holds zero connector rows.
--
-- Why a separate table rather than adding the missing column. integration_connectors
-- is SELECT-able by every member of a nonprofit team, not only settings admins
-- (policy integration_connectors_select_norm). Connector status belongs there and
-- should stay broadly readable. Credentials should not be on the same row as
-- something the whole team reads, even encrypted, so they get a table whose RLS
-- grants the browser roles nothing at all.
--
-- Values are AES-256-GCM ciphertext produced by _shared/encryption.ts. The key
-- lives in TOKEN_ENCRYPTION_KEY in the Edge environment and never in the database,
-- so a database read alone does not yield a usable token.

create table if not exists public.connector_credentials (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null,
  -- Required by the row contract (docs/engineering/DATA_CONTRACT.md) so RLS,
  -- soft delete and warehouse CDC behave uniformly. It equals nonprofit_id, the
  -- convention every populated table on prod follows. Supplied explicitly by
  -- saveConnectorTokens: chart_of_accounts shows what happens when a NOT NULL
  -- column with no default is left to a caller that does not know about it.
  tenant_id text not null,
  provider text not null,
  connector_id uuid references public.integration_connectors (id) on delete cascade,
  -- AES-256-GCM ciphertext, never plaintext. Nullable because api_key providers
  -- carry no refresh token and oauth providers carry no api key.
  encrypted_access_token text,
  encrypted_refresh_token text,
  token_expires_at timestamptz,
  -- Non-token auth extras a provider needs alongside the token, e.g. QuickBooks
  -- realm_id. Encrypted per value by the caller when sensitive.
  extra jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  -- Soft delete, per the row contract. Revoking a grant should normally use
  -- deleteConnectorTokens and remove the secret outright, so this exists for
  -- contract uniformity rather than as the expected disconnect path.
  deleted_at timestamptz
);

-- One credential set per org per provider, matching integration_connectors'
-- own unique (nonprofit_id, provider) so the two stay one-to-one.
create unique index if not exists connector_credentials_org_provider_key
  on public.connector_credentials (nonprofit_id, provider);

create index if not exists connector_credentials_connector_id_idx
  on public.connector_credentials (connector_id);

alter table public.connector_credentials enable row level security;

-- Deliberately NO policy for anon or authenticated. This table is service-role
-- only: the service role bypasses RLS, and with row level security enabled and
-- no permissive policy present, every browser-role read and write is denied by
-- default. The revokes below make that explicit rather than implied, so a future
-- blanket grant on the schema cannot quietly open it.
revoke all on public.connector_credentials from anon, authenticated;

comment on table public.connector_credentials is
  'Encrypted OAuth and API credentials per (nonprofit, provider). Service-role only: RLS is on with no browser-role policy, by design. Connector status and non-secret account metadata stay on integration_connectors, which the whole team may read.';

drop trigger if exists set_connector_credentials_updated_at on public.connector_credentials;
create trigger set_connector_credentials_updated_at
  before update on public.connector_credentials
  for each row execute function public.update_updated_at_column();
