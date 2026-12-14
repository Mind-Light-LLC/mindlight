-- Phil knowledge indexer on-write trigger (Wave 1b of the continual loop).
--
-- Purpose
--   Today public.phil_knowledge_chunks is refreshed only when
--   phil-knowledge-indexer is invoked by hand, so Phil's retrieval evidence
--   goes stale the moment a nonprofit edits its mission ledger, programs, or
--   program budgets. This migration makes indexing fire on write via a
--   DECOUPLED queue: a write to a source table enqueues a cheap local row, and
--   a system-authed drain on the Edge function later re-embeds the touched
--   rows. The write path is never coupled to Edge availability.
--
-- CORE SAFETY PROPERTY (escalate-class)
--   The trigger function does ONE thing: a single local INSERT into
--   public.phil_knowledge_index_queue. It makes NO external/HTTP call (no
--   pg_net, no http extension) and swallows its own failure, so a financial /
--   ledger write can NEVER be rolled back or slowed by indexing. A failed
--   enqueue degrades to "retrieval lags until the next write or a manual
--   re-index"; it never costs the org its edit.
--
-- Source tables (grounded against phil-knowledge-indexer/sources.ts, not
-- guessed). Each adapter in sources.ts reads exactly these tables:
--   nonprofit_mission, nonprofit_pillars, nonprofit_aspirations,
--   nonprofit_voice_profile  -> source_kind 'mission_ledger'
--   nonprofit_programs        -> source_kind 'program' AND 'financial'
--                                (the financials adapter is a per-program
--                                budget projection from the same table).
--   All five live under public; all have id uuid, nonprofit_id text
--   (FK public.nonprofits(id)), updated_at. public.nonprofits and its
--   prevent_mass_delete / tr_audit_nonprofits triggers are NOT touched here.
--
-- Drain path (NOT in this migration; in phil-knowledge-indexer/index.ts):
--   System shared-secret header (PHIL_KNOWLEDGE_INDEXER_TOKEN), fail closed,
--   no anon path. The drain re-runs adapterFor(source_kind) for the touched
--   (nonprofit_id, source_kind) groups and stamps processed_at. The cron that
--   periodically POSTs { action: 'drain' } is a DEPLOY-TIME follow-up, not
--   wired here.
--
-- RLS shape mirrors 20260601100000_phil_action_outcomes.sql:
--   member SELECT via _internal.is_member_of_tenant(nonprofit_id) with an
--   _internal.is_platform_admin() override, service_role FOR ALL, and NO
--   authenticated write policy (default-deny; system writes only).
--
-- Row contract (scripts/audit/verify_migrations.mjs) wants
-- tenant_id / updated_at / deleted_at on new public tables. This is an
-- internal work-queue: lifecycle is enqueued_at -> processed_at and rows are
-- hard-purged after drain, so soft-delete columns do not apply. It is
-- allowlisted in scripts/audit/row_contract_allowlist.json with a
-- justification, the same mechanism the Wave 0 tables used.
--
-- Timestamp rationale
--   The latest existing migration is 20260601100000_phil_action_outcomes.sql.
--   20260601110000 keeps the future-dated chain monotonic and sorts after it.
--
-- ESCALATE-CLASS: new triggers on financial / ledger / program tables, a new
-- RLS table, and a system write path. BUILD AND VERIFY ON A BRANCH ONLY. Do
-- NOT apply to any remote here; the human signs off the deploy at the wave
-- gate.

BEGIN;

-- ───────────────────────────────────────────────────────────────────────────
-- 1. phil_knowledge_index_queue (decoupled re-index work queue)
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.phil_knowledge_index_queue (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id  TEXT NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  -- The indexer SourceKind to re-run. Constrained to the kinds the trigger
  -- enqueues; matches SourceKind in phil-knowledge-indexer/sources.ts so the
  -- drain can call adapterFor(source_kind) directly.
  source_kind   TEXT NOT NULL CHECK (source_kind IN ('mission_ledger', 'program', 'financial')),
  -- The id of the source row that changed (uuid cast to text). The drain uses
  -- the adapter (the single source of truth for the exact chunk source_row_id
  -- strings and labels), so this is advisory provenance, not the chunk key.
  source_row_id TEXT NOT NULL,
  op            TEXT NOT NULL CHECK (op IN ('insert', 'update')),
  enqueued_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- NULL until the drain re-indexes the touched group. Set by the drain.
  processed_at  TIMESTAMPTZ,
  -- Bumped by the drain on each attempt; lets a scheduled job back off / alert
  -- on rows that keep failing without coupling that logic to the write path.
  attempts      INT NOT NULL DEFAULT 0
);

COMMENT ON TABLE public.phil_knowledge_index_queue IS
  'Decoupled re-index work queue for phil-knowledge-indexer (Wave 1b of the '
  'continual loop). A row means "this source row changed; re-embed it". '
  'Written ONLY by the enqueue_phil_knowledge_index trigger (SECURITY DEFINER, '
  'a single local INSERT, no external call) and drained by the '
  'phil-knowledge-indexer drain path (service role). Holds NO donor PII: '
  'org id, source kind, source row id, and timing only.';
COMMENT ON COLUMN public.phil_knowledge_index_queue.source_kind IS
  'Indexer SourceKind to re-run (mission_ledger | program | financial). The '
  'drain calls adapterFor(source_kind) for the touched (nonprofit_id, kind).';
COMMENT ON COLUMN public.phil_knowledge_index_queue.processed_at IS
  'NULL until drained. The drain stamps this after re-embedding the group.';

-- Drain pop: cheap scan over the unprocessed backlog, oldest first.
CREATE INDEX IF NOT EXISTS idx_phil_knowledge_index_queue_pending
  ON public.phil_knowledge_index_queue (enqueued_at)
  WHERE processed_at IS NULL;

-- ───────────────────────────────────────────────────────────────────────────
-- 2. enqueue_phil_knowledge_index() trigger function
--
-- MINIMAL and FAIL-SAFE by contract:
--   - one local INSERT, no external/HTTP call (no pg_net, no http);
--   - swallows its own failure so it can never roll back the parent write;
--   - SECURITY DEFINER + SET search_path = '' (mirrors
--     public.log_mission_ledger_revision()), so it bypasses the queue table's
--     RLS to insert while every object reference stays fully qualified.
-- ───────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.enqueue_phil_knowledge_index()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_nonprofit_id TEXT := COALESCE(NEW.nonprofit_id, OLD.nonprofit_id);
  v_row_id       TEXT := COALESCE(NEW.id::text, OLD.id::text);
  v_op           TEXT := lower(TG_OP);  -- 'insert' | 'update'
BEGIN
  -- Defensive: never enqueue a tenantless row (cannot scope a re-index).
  IF v_nonprofit_id IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- The enqueue is wrapped so ANY failure (constraint, unexpected type, etc.)
  -- degrades gracefully instead of bubbling up and rolling back the parent
  -- (possibly financial) write. This is the core decoupling guarantee.
  BEGIN
    IF TG_TABLE_NAME = 'nonprofit_programs' THEN
      -- The programs table feeds two indexer adapters: 'program' and the
      -- per-program budget projection 'financial'. Enqueue both.
      INSERT INTO public.phil_knowledge_index_queue
        (nonprofit_id, source_kind, source_row_id, op)
      VALUES
        (v_nonprofit_id, 'program',   v_row_id, v_op),
        (v_nonprofit_id, 'financial', v_row_id, v_op);
    ELSE
      -- nonprofit_mission / nonprofit_pillars / nonprofit_aspirations /
      -- nonprofit_voice_profile all feed the 'mission_ledger' adapter.
      INSERT INTO public.phil_knowledge_index_queue
        (nonprofit_id, source_kind, source_row_id, op)
      VALUES (v_nonprofit_id, 'mission_ledger', v_row_id, v_op);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'enqueue_phil_knowledge_index: enqueue failed for table % row % (%); skipped to protect the parent write',
      TG_TABLE_NAME, v_row_id, SQLERRM;
  END;

  RETURN COALESCE(NEW, OLD);
END;
$$;

COMMENT ON FUNCTION public.enqueue_phil_knowledge_index() IS
  'AFTER INSERT/UPDATE trigger that enqueues ONE (or two, for nonprofit_programs) '
  'cheap rows into phil_knowledge_index_queue for the phil-knowledge-indexer '
  'drain. Makes NO external/HTTP call and swallows its own failure so a source '
  'write (including financial tables) is never coupled to or rolled back by '
  'indexing. SECURITY DEFINER to bypass the queue RLS for the system INSERT.';

-- ───────────────────────────────────────────────────────────────────────────
-- 3. AFTER INSERT OR UPDATE triggers on the REAL source tables
--
-- Only INSERT/UPDATE (the indexer re-embeds current content; a delete is
-- handled by the writer's delete-then-insert idempotency on the next write,
-- and we deliberately do not couple deletes here). public.nonprofits and its
-- prevent_mass_delete / tr_audit_nonprofits triggers are NOT touched.
-- ───────────────────────────────────────────────────────────────────────────

DROP TRIGGER IF EXISTS trg_knowledge_index_mission ON public.nonprofit_mission;
CREATE TRIGGER trg_knowledge_index_mission
  AFTER INSERT OR UPDATE ON public.nonprofit_mission
  FOR EACH ROW EXECUTE FUNCTION public.enqueue_phil_knowledge_index();

DROP TRIGGER IF EXISTS trg_knowledge_index_pillars ON public.nonprofit_pillars;
CREATE TRIGGER trg_knowledge_index_pillars
  AFTER INSERT OR UPDATE ON public.nonprofit_pillars
  FOR EACH ROW EXECUTE FUNCTION public.enqueue_phil_knowledge_index();

DROP TRIGGER IF EXISTS trg_knowledge_index_aspirations ON public.nonprofit_aspirations;
CREATE TRIGGER trg_knowledge_index_aspirations
  AFTER INSERT OR UPDATE ON public.nonprofit_aspirations
  FOR EACH ROW EXECUTE FUNCTION public.enqueue_phil_knowledge_index();

DROP TRIGGER IF EXISTS trg_knowledge_index_voice ON public.nonprofit_voice_profile;
CREATE TRIGGER trg_knowledge_index_voice
  AFTER INSERT OR UPDATE ON public.nonprofit_voice_profile
  FOR EACH ROW EXECUTE FUNCTION public.enqueue_phil_knowledge_index();

DROP TRIGGER IF EXISTS trg_knowledge_index_programs ON public.nonprofit_programs;
CREATE TRIGGER trg_knowledge_index_programs
  AFTER INSERT OR UPDATE ON public.nonprofit_programs
  FOR EACH ROW EXECUTE FUNCTION public.enqueue_phil_knowledge_index();

-- ───────────────────────────────────────────────────────────────────────────
-- 4. Row Level Security (mirrors 20260601100000_phil_action_outcomes.sql)
--   - Member SELECT via _internal.is_member_of_tenant(nonprofit_id)
--   - Platform admin override via _internal.is_platform_admin()
--   - service_role FOR ALL (the drain's read/stamp path)
--   - NO authenticated write policy: browser / model-loop writes fail closed
--     under default-deny. The enqueue trigger is SECURITY DEFINER and inserts
--     out of band of RLS.
-- ───────────────────────────────────────────────────────────────────────────

ALTER TABLE public.phil_knowledge_index_queue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS phil_knowledge_index_queue_org_read
  ON public.phil_knowledge_index_queue;
CREATE POLICY phil_knowledge_index_queue_org_read
  ON public.phil_knowledge_index_queue
  FOR SELECT
  USING (
    _internal.is_member_of_tenant(nonprofit_id)
    OR _internal.is_platform_admin()
  );

DROP POLICY IF EXISTS phil_knowledge_index_queue_service_all
  ON public.phil_knowledge_index_queue;
CREATE POLICY phil_knowledge_index_queue_service_all
  ON public.phil_knowledge_index_queue
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

COMMIT;

-- end of migration: phil_knowledge_indexer_trigger
