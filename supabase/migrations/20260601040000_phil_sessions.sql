-- Phil cross-channel session state.
--
-- Purpose
--   Persist Phil's conversation state so a single logical "session" can span
--   multiple delivery channels (web today; SMS, voice, MCP, etc. coming).
--   The row stores:
--     - channel snapshots (which surfaces the user has touched, and when)
--     - an optional context-cache handle (e.g. Gemini cachedContents) so we
--       can resume without re-priming the model
--     - lifecycle state + last-activity timestamp for cleanup / resumption
--
-- Schema alignment notes (coordinator: please confirm)
--   - The unit spec called for `user_id uuid REFERENCES users(id)`. There is
--     no `public.users` table in this repo; user identity is `auth.users(id)`
--     mirrored by `public.profiles(id)`. This migration references
--     `auth.users(id)` directly, matching the pattern used by
--     20260522000000_mission_ledger_foundation.sql (`updated_by UUID
--     REFERENCES auth.users(id)`).
--   - The unit spec called for `nonprofit_id uuid REFERENCES nonprofits(id)`.
--     `public.nonprofits.id` is TEXT in this codebase (see baseline line 5091
--     and every later migration). To keep referential integrity intact, this
--     column is declared TEXT — not UUID — matching the established pattern
--     in mission_ledger_foundation.sql.
--   - `auth.uid()` is the standard Supabase JWT helper and is available on
--     every project; no setup needed.
--
-- What this ships
--   1. public.phil_sessions table
--   2. Three indexes including a partial index for active sessions
--   3. RLS enabled with three policies: owner read, owner write, service_role
--   4. updated_at trigger using the existing public.update_updated_at_column()

BEGIN;

-- ────────────────────────────────────────────────────────────────────────────
-- 1. Table
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.phil_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Owner of the session. CASCADE on auth user deletion so we don't keep
  -- conversation state for accounts that no longer exist.
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Tenant scope. TEXT to match public.nonprofits.id; CASCADE so org wipes
  -- drop their Phil sessions.
  nonprofit_id TEXT NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  -- Array of channel snapshots:
  --   [{channel: 'web', session_token: '...', last_seen_at: '...'}, ...]
  -- jsonb (not jsonb[]) because we want flexible per-channel metadata without
  -- a rigid sub-schema; the application layer owns the shape.
  channels JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Optional provider cache reference:
  --   {provider: 'gemini', handle: 'cachedContents/abc', expires_at: '...'}
  -- Nullable because not every session has a cached context (yet).
  context_cache_ref JSONB,
  state TEXT NOT NULL DEFAULT 'active'
    CHECK (state IN ('active', 'paused', 'resolved')),
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.phil_sessions IS
  'Cross-channel Phil conversation state. One row per logical session; the '
  'channels JSONB array tracks which surfaces (web, sms, voice, mcp, ...) '
  'have participated and when. context_cache_ref points at a provider-side '
  'cached prompt prefix so we can resume cheaply.';
COMMENT ON COLUMN public.phil_sessions.channels IS
  'Array of {channel, session_token, last_seen_at} snapshots. Shape owned by '
  'the application layer; no DB-level validation today.';
COMMENT ON COLUMN public.phil_sessions.context_cache_ref IS
  'Optional provider cache handle, e.g. {provider:"gemini", handle:'
  '"cachedContents/abc", expires_at:"..."}.';

-- ────────────────────────────────────────────────────────────────────────────
-- 2. Indexes
-- ────────────────────────────────────────────────────────────────────────────

-- Lookup by owner (resume / list sessions for a user).
CREATE INDEX IF NOT EXISTS idx_phil_sessions_user_id
  ON public.phil_sessions(user_id);

-- Partial index: hot path is "fetch active sessions for an org".
-- Partial keeps the index tiny because resolved/paused rows dominate over time.
CREATE INDEX IF NOT EXISTS idx_phil_sessions_nonprofit_state
  ON public.phil_sessions(nonprofit_id, state)
  WHERE state = 'active';

-- Activity ordering for cleanup jobs and "recent sessions" surfaces.
CREATE INDEX IF NOT EXISTS idx_phil_sessions_last_activity
  ON public.phil_sessions(last_activity_at DESC);

-- ────────────────────────────────────────────────────────────────────────────
-- 3. Row Level Security
--
-- Posture: strict owner-only for now. Spec deferred org-member visibility
-- to a later pass — capture that as a TODO in the policy comments rather
-- than baking it in prematurely.
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.phil_sessions ENABLE ROW LEVEL SECURITY;

-- Read: only the session owner.
DROP POLICY IF EXISTS phil_sessions_owner_read ON public.phil_sessions;
CREATE POLICY phil_sessions_owner_read ON public.phil_sessions
  FOR SELECT
  USING (user_id = auth.uid());

-- Write: owner-only insert/update/delete. Single FOR ALL policy covers
-- INSERT, UPDATE, and DELETE per the spec; the USING clause guards
-- UPDATE/DELETE row visibility and WITH CHECK guards INSERT/UPDATE values.
DROP POLICY IF EXISTS phil_sessions_owner_write ON public.phil_sessions;
CREATE POLICY phil_sessions_owner_write ON public.phil_sessions
  FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- service_role bypass for Edge Functions / server jobs that need to
-- write on behalf of the user (cache sweeps, channel handoff, etc.).
DROP POLICY IF EXISTS phil_sessions_service_all ON public.phil_sessions;
CREATE POLICY phil_sessions_service_all ON public.phil_sessions
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ────────────────────────────────────────────────────────────────────────────
-- 4. updated_at trigger
--    Uses the existing public.update_updated_at_column() helper from baseline.
-- ────────────────────────────────────────────────────────────────────────────

DROP TRIGGER IF EXISTS trg_phil_sessions_updated_at ON public.phil_sessions;
CREATE TRIGGER trg_phil_sessions_updated_at
  BEFORE UPDATE ON public.phil_sessions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

COMMIT;

-- end of migration: phil_sessions
