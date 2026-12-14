-- User channel preferences + MCP API tokens.
--
-- Purpose
--   Two related changes that share a single migration so they ship atomically:
--     1. Extend the user-profile table with channel-preference columns so
--        Phil knows how to reach a given user (web today; SMS, voice, email
--        coming) and which channel they prefer.
--     2. Create public.mcp_tokens — long-lived API tokens that external MCP
--        clients (Claude Desktop, Cursor, ChatGPT, etc.) present when calling
--        Phil's MCP server. Tokens are per-user, scoped, hashable, revocable.
--
-- Schema alignment notes (coordinator: please confirm)
--   - The unit spec called for `ALTER TABLE users` and `REFERENCES users(id)`.
--     There is no `public.users` table in this repo. User identity lives in
--     `auth.users` (Supabase-managed) and user-facing profile data lives in
--     `public.profiles` (baseline line 5620, FK profiles.id → auth.users.id).
--     This migration follows the established convention used by sibling
--     migrations 20260601020000_grant_applications.sql and
--     20260601040000_phil_sessions.sql:
--       * Part 1 ALTERs public.profiles (we cannot ALTER auth.users; the new
--         columns are profile/preference data, which is exactly what
--         public.profiles is for).
--       * Part 2 uses `REFERENCES auth.users(id)` for the mcp_tokens FK,
--         matching mission_ledger_foundation.sql + phil_sessions.sql.
--   - public.profiles already has a `phone` column (baseline line 5627). We
--     add `phone_number` as a distinct column to avoid colliding with that
--     existing field; `phone_number` is the E.164-normalized routing value,
--     `phone` remains the legacy free-text display field.
--   - `auth.uid()` is the standard Supabase JWT helper and is available on
--     every project; no setup needed.
--
-- What this ships
--   1. Three new columns on public.profiles (phone_number, phone_verified_at,
--      preferred_channel) plus two indexes for phone_number lookup/uniqueness.
--   2. public.mcp_tokens table with four indexes (incl. partial active-token).
--   3. RLS enabled on mcp_tokens with three policies: owner read, owner
--      write, service_role full access. token_hash is protected by scoping
--      every SELECT to user_id = auth.uid(); service_role is the only
--      principal that can read across users (Edge Functions verifying an
--      inbound token need this).

BEGIN;

-- ────────────────────────────────────────────────────────────────────────────
-- PART 1: Profile channel columns
--
-- Safely re-runnable via ADD COLUMN IF NOT EXISTS. We intentionally do NOT
-- touch any other profile columns or add constraints to existing columns.
-- ────────────────────────────────────────────────────────────────────────────

-- E.164-formatted phone number, e.g. +14155551234. Nullable: most users will
-- not have a phone on file initially. Distinct from the legacy `phone` column
-- which is free-text display only.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone_number text;

COMMENT ON COLUMN public.profiles.phone_number IS
  'E.164-formatted phone number for SMS / voice channel routing (e.g. '
  '+14155551234). Distinct from the legacy `phone` column, which is free-text '
  'display only.';

-- Timestamp of successful phone verification (SMS code, etc.). NULL = never
-- verified. Application code must treat NULL as "do not route SMS/voice to
-- this number."
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone_verified_at timestamptz;

COMMENT ON COLUMN public.profiles.phone_verified_at IS
  'When the user completed phone verification. NULL means unverified — do '
  'not route SMS/voice messages to phone_number until this is set.';

-- Preferred delivery channel. Default 'web' matches today's behaviour (the
-- product is web-only at the moment) so the column is safe to add to existing
-- rows without backfill.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS preferred_channel text
    DEFAULT 'web'
    CHECK (preferred_channel IN ('web', 'sms', 'voice', 'email'));

COMMENT ON COLUMN public.profiles.preferred_channel IS
  'User-selected primary delivery channel for Phil notifications and replies. '
  'Default web matches current product behaviour; sms/voice/email come online '
  'as those channels ship.';

-- Uniqueness on phone_number where present. Partial index avoids the trap of
-- treating multiple NULLs as duplicates (Postgres would otherwise allow many
-- NULL phone_numbers, which is what we want; the partial index keeps the
-- uniqueness guarantee scoped to actual values).
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_number_unique
  ON public.profiles (phone_number)
  WHERE phone_number IS NOT NULL;

-- Plain lookup index for "find profile by phone_number" (inbound SMS routing,
-- voice callbacks, etc.). Partial for the same reason as the unique index:
-- NULL phone_numbers dominate and have no value in this index.
CREATE INDEX IF NOT EXISTS idx_users_phone_number
  ON public.profiles (phone_number)
  WHERE phone_number IS NOT NULL;

-- ────────────────────────────────────────────────────────────────────────────
-- PART 2: mcp_tokens table
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.mcp_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Owner. CASCADE on auth user deletion so we don't keep orphan tokens
  -- referencing deleted accounts.
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Human-readable label chosen by the user, e.g. 'Claude Desktop on Macbook'.
  -- Surfaced in the token management UI.
  name text NOT NULL,
  -- sha256 of the raw token. The raw token is shown ONCE on creation and
  -- never persisted anywhere. UNIQUE so duplicate hashes (collision or bug)
  -- cannot silently exist.
  token_hash text NOT NULL UNIQUE,
  -- Granted scopes, e.g. ARRAY['read:nonprofit','read:grants','write:grants'].
  -- Default empty array means a token with no scopes cannot do anything —
  -- safer than implicit-all.
  scopes text[] NOT NULL DEFAULT '{}',
  -- Updated by the MCP server on every successful auth. Useful for surfacing
  -- "last used" in the UI and for stale-token pruning.
  last_used_at timestamptz,
  -- Optional hard expiry. NULL means no expiration (user-managed lifetime).
  expires_at timestamptz,
  -- When the user (or admin) revoked this token. Non-null = inactive; we
  -- keep the row for audit rather than deleting.
  revoked_at timestamptz,
  created_at timestamptz DEFAULT now()
);

COMMENT ON TABLE public.mcp_tokens IS
  'API tokens issued to external MCP clients (Claude Desktop, Cursor, '
  'ChatGPT, etc.) so they can authenticate to Phil''s MCP server on behalf '
  'of a user. token_hash stores sha256(raw_token); the raw token is shown '
  'once on creation and never stored.';
COMMENT ON COLUMN public.mcp_tokens.token_hash IS
  'sha256 of the raw bearer token. The raw token is returned to the user '
  'ONCE at creation time and is unrecoverable thereafter; rotation requires '
  'issuing a new token.';
COMMENT ON COLUMN public.mcp_tokens.scopes IS
  'Permission scopes granted to this token, e.g. ARRAY[''read:nonprofit'','
  '''write:grants'']. Empty array = no permissions.';
COMMENT ON COLUMN public.mcp_tokens.revoked_at IS
  'When the token was revoked. Non-null = inactive. Rows are retained for '
  'audit; do not delete on revocation.';

-- ────────────────────────────────────────────────────────────────────────────
-- mcp_tokens indexes
-- ────────────────────────────────────────────────────────────────────────────

-- List-tokens-for-a-user (token management UI).
CREATE INDEX IF NOT EXISTS idx_mcp_tokens_user_id
  ON public.mcp_tokens (user_id);

-- Lookup by hash (every inbound MCP request hits this path). Note the table
-- also has a UNIQUE constraint on token_hash; this redundant index is
-- explicit per spec and Postgres collapses the planner cost either way.
CREATE INDEX IF NOT EXISTS idx_mcp_tokens_token_hash
  ON public.mcp_tokens (token_hash);

-- Partial index for the hot "active tokens for this user" query. Excludes
-- revoked rows so the index stays small as revocations accumulate.
CREATE INDEX IF NOT EXISTS idx_mcp_tokens_user_active
  ON public.mcp_tokens (user_id)
  WHERE revoked_at IS NULL;

-- ────────────────────────────────────────────────────────────────────────────
-- mcp_tokens Row Level Security
--
-- Critical posture: token_hash MUST NOT leak across users. Every SELECT path
-- below is scoped to user_id = auth.uid(); service_role is the only
-- principal that can read across users (Edge Functions verifying an inbound
-- token hash need exactly that capability).
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.mcp_tokens ENABLE ROW LEVEL SECURITY;

-- Read: owner only.
DROP POLICY IF EXISTS mcp_tokens_owner_read ON public.mcp_tokens;
CREATE POLICY mcp_tokens_owner_read ON public.mcp_tokens
  FOR SELECT
  USING (user_id = auth.uid());

-- Write: owner-only insert/update/delete. Single FOR ALL policy; USING
-- guards UPDATE/DELETE visibility, WITH CHECK guards INSERT/UPDATE values
-- (prevents a user from setting user_id to someone else's id).
DROP POLICY IF EXISTS mcp_tokens_owner_write ON public.mcp_tokens;
CREATE POLICY mcp_tokens_owner_write ON public.mcp_tokens
  FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- service_role bypass for Edge Functions that verify inbound tokens, prune
-- expired rows, and perform administrative revocations.
DROP POLICY IF EXISTS mcp_tokens_service_all ON public.mcp_tokens;
CREATE POLICY mcp_tokens_service_all ON public.mcp_tokens
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

COMMIT;

-- end of migration: user_channels
