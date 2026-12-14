-- 20260903155005_org_data_keys.sql
--
-- Per-organisation data encryption keys, wrapped under the platform key.
--
-- Why this exists. Application level encryption in this product currently seals
-- every ciphertext in the system under ONE secret, TOKEN_ENCRYPTION_KEY, read by
-- supabase/functions/_shared/encryption.ts. Two consequences follow from that and
-- this table addresses both. First, there is no per customer cryptographic
-- boundary: one key compromise is a total compromise, and there is no place to
-- put a customer managed key later. Second, there is no mechanism that could make
-- a cryptographic erasure claim true. docs/DATA_RETENTION_AND_DISPOSAL_POLICY.md
-- carries a TODO(erasure) block recording that exactly such a claim was REMOVED
-- from the policy because nothing performed it. This table is the named mechanism
-- that would let the claim be made truthfully later. It does not make the claim.
--
-- The shape. One data key (DEK) per nonprofit, held here only in wrapped form:
-- the DEK is 32 random bytes, encrypted under the platform key by
-- _shared/encryption.ts, so the platform key becomes a key encryption key and a
-- database read alone still yields nothing usable. Ciphertext written under a DEK
-- is tagged mlv1:<key_version>: so a reader can always tell it from a legacy
-- string sealed directly under the platform key. See _shared/orgEnvelopeCrypto.ts.
--
-- What a reader must NOT assume:
--   * That destroying a row here erases data. It erases the ABILITY to read data
--     sealed under that key version. Rows sealed under the legacy platform key,
--     backups, and anything already decrypted and copied elsewhere are untouched.
--   * That anything invokes destruction today. As of this migration nothing does;
--     destroyOrgKey ships as a tested capability with no caller, because account
--     erasure is per USER and a data key is per ORG, and shredding an org key
--     during one member's erasure would destroy the other members' data.
--   * That wrapped_dek being nullable is sloppiness. It is the shred. A row whose
--     wrapped_dek is null and whose destroyed_at is set is the audit trail saying
--     a key existed here and can no longer be unwrapped. The check constraint
--     below is what keeps that the ONLY reason it can be null.

create table if not exists public.org_data_keys (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null,
  -- Row contract (docs/engineering/DATA_CONTRACT.md). Equals nonprofit_id, the
  -- convention every populated table on prod follows, and supplied explicitly by
  -- the writer because the column is NOT NULL with no default.
  tenant_id text not null,
  -- Monotonic per org. Version 1 is minted on first use; a rotation mints N+1 and
  -- only then destroys N, so an org is never without a usable key mid-rotation.
  key_version integer not null default 1,
  -- The data key, AES-256-GCM ciphertext produced by _shared/encryption.ts over
  -- the base64 of the raw 32 key bytes. NEVER the raw key. Null ONLY after the
  -- shred, which the check constraint below enforces.
  wrapped_dek text,
  -- Names the primitive the DEK is used with, so a future algorithm change is a
  -- new value here rather than a silent reinterpretation of old ciphertext.
  algorithm text not null default 'AES-256-GCM',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  -- Set by the crypto shred, together with nulling wrapped_dek. Distinct from
  -- deleted_at: destroyed_at is a statement about key material, deleted_at is the
  -- row contract's soft delete. Destruction NEVER removes the row, because a row
  -- that remembers a key existed is the whole audit value.
  destroyed_at timestamptz,
  -- Row contract, present for uniformity. Not the disposal path for this table.
  deleted_at timestamptz,
  constraint org_data_keys_wrapped_dek_present check (
    (wrapped_dek is not null and destroyed_at is null)
    or (wrapped_dek is null and destroyed_at is not null)
  )
);

-- One row per org per version. This is also the arbiter the writer relies on: key
-- creation is an insert with on conflict do nothing followed by a re-read, so two
-- concurrent first uses for the same org converge on one DEK instead of the loser
-- sealing data under a key that is about to be overwritten.
create unique index if not exists org_data_keys_org_version_key
  on public.org_data_keys (nonprofit_id, key_version);

-- Supports the only hot query: the current key for this org, highest version
-- first. Partial on live rows so a long shred history never costs a read.
create index if not exists org_data_keys_current_idx
  on public.org_data_keys (nonprofit_id, key_version desc)
  where destroyed_at is null and deleted_at is null;

alter table public.org_data_keys enable row level security;

-- Deliberately NO policy for anon or authenticated, exactly like
-- connector_credentials. The service role bypasses RLS; with row level security
-- on and no permissive policy, every browser role read and write is denied by
-- default. The revoke makes that explicit rather than implied.
--
-- The revoke is NOT decoration, and this is the part that is easy to get wrong on
-- this database: the default ACL grants anon ALL on every newly created relation,
-- so a table is born readable by the public role and stays that way unless a
-- revoke runs. Verify by object after applying, never by reading this file:
--   select grantee, privilege_type from information_schema.role_table_grants
--    where table_schema = 'public' and table_name = 'org_data_keys';
revoke all on public.org_data_keys from anon, authenticated;

comment on table public.org_data_keys is
  'Per-organisation data encryption keys, stored wrapped under the platform key (TOKEN_ENCRYPTION_KEY). Service-role only: RLS is on with no browser-role policy, by design, because a browser-readable wrapped key turns one platform key leak into a total compromise. Destruction sets destroyed_at and nulls wrapped_dek; the row is never deleted, so the record that a key existed survives the loss of the key itself.';

comment on column public.org_data_keys.wrapped_dek is
  'AES-256-GCM ciphertext of the base64-encoded 32-byte data key. Null only when destroyed_at is set (the crypto shred), enforced by org_data_keys_wrapped_dek_present.';

comment on column public.org_data_keys.destroyed_at is
  'When the key material was destroyed. Data sealed under this version becomes permanently unreadable; nothing else about the data changes.';

drop trigger if exists set_org_data_keys_updated_at on public.org_data_keys;
create trigger set_org_data_keys_updated_at
  before update on public.org_data_keys
  for each row execute function public.update_updated_at_column();
