-- Phil remembers uploaded files (on-write indexing of workspace_files).
--
-- Purpose
--   Today saving a workspace file writes bytes to storage and a metadata row to
--   public.workspace_files, but nothing ever indexes it into
--   public.phil_knowledge_chunks (Phil's recallable org corpus), so future
--   conversations do not know the file exists or what is in it. This migration
--   closes that gap by mirroring the Wave 1b on-write pattern
--   (20260601110000_phil_knowledge_indexer_trigger.sql): a write to
--   workspace_files enqueues a cheap local row into the SAME
--   public.phil_knowledge_index_queue, and the existing drain cron
--   (20260609230000_phil_knowledge_indexer_drain_cron.sql) re-indexes it through
--   the new `workspace_file` adapter in phil-knowledge-indexer/sources.ts.
--
-- CORE SAFETY PROPERTY (mirrors the Wave 1b trigger)
--   The trigger function does ONE thing: a single local INSERT into
--   public.phil_knowledge_index_queue. It makes NO external/HTTP call and
--   swallows its own failure, so a file save can NEVER be rolled back or slowed
--   by indexing. A failed enqueue degrades to "retrieval lags until the next
--   write or a manual re-index"; it never costs the org its upload.
--
-- Soft-delete aware
--   workspace_files is soft-deleted via deleted_at. The trigger skips enqueuing
--   when NEW.deleted_at IS NOT NULL, and the adapter's SELECT filters
--   deleted_at IS NULL, so a soft-deleted file is never (re)indexed. Consistent
--   with the existing indexer, hard removal of already-indexed chunks on delete
--   is NOT coupled here (a later follow-up if needed).
--
-- What this migration ships (additive only; RLS unchanged):
--   1. Extends the queue source_kind CHECK to allow 'workspace_file'.
--   2. Extends the chunks source_kind CHECK to allow 'workspace_file'.
--   3. Extends the chunks source_id_required CHECK: 'workspace_file' requires a
--      NON-NULL source_id (workspace_files.id is always a uuid, keyed on
--      source_id like the program / mission kinds).
--   4. Adds enqueue_phil_knowledge_index_workspace_file() (SECURITY DEFINER,
--      soft-delete aware, single local INSERT, fail-safe).
--   5. Adds an AFTER INSERT OR UPDATE OF (title, storage_path, discipline)
--      trigger on public.workspace_files.
--
-- CONSTRAINT-UNION NOTE (drop-and-recreate semantics)
--   20260710130000_phil_knowledge_donor_transactions_corpus.sql rewrites the
--   SAME three constraints to add donor_summary / transactions. This migration
--   sorts AFTER it, and drop-and-recreate is last-writer-wins, so every list
--   below re-states that migration's kinds PLUS workspace_file. If another
--   migration extends these enums later, it must union all prior kinds again.
--
-- What this migration does NOT touch:
--   - The queue table shape, its RLS, or the drain path (all reused as-is).
--   - The Wave 1b enqueue_phil_knowledge_index() function or its five triggers
--     (and not the two ELSIF branches 20260710130000 added to it).
--   - The unique chunk-identity index.
--   - Any data (the adapter + drain fill the corpus; a one-time backfill catches
--     already-uploaded files: POST { action: 'index', nonprofitId, scope: 'files' }).
--
-- Timestamp rationale
--   Originally authored as 20260710120000, which collided with the prod-applied
--   20260710120000_donations_thanked_at (schema_migrations keys on version).
--   Re-stamped 20260713060000 so it sorts strictly after every applied
--   migration AND after 20260710130000 (see the constraint-union note above).
--
-- RED-tier: new trigger on a source table + queue/chunk CHECK relaxations + a
-- system write path. BUILD AND VERIFY ON A BRANCH ONLY. Do NOT apply to any
-- remote here; the human signs off the deploy (apply migration + ship:edge
-- phil-knowledge-indexer + one-time files backfill).

BEGIN;

-- ───────────────────────────────────────────────────────────────────────────
-- 1. Queue source_kind CHECK: allow the new 'workspace_file' kind.
--    The Wave 1b table declared this as an inline column CHECK, auto-named
--    phil_knowledge_index_queue_source_kind_check. Drop-then-add is deterministic.
--    Re-states donor_summary / transactions from 20260710130000 (union rule).
-- ───────────────────────────────────────────────────────────────────────────

ALTER TABLE public.phil_knowledge_index_queue
  DROP CONSTRAINT IF EXISTS phil_knowledge_index_queue_source_kind_check;

ALTER TABLE public.phil_knowledge_index_queue
  ADD CONSTRAINT phil_knowledge_index_queue_source_kind_check
  CHECK (source_kind IN (
    'mission_ledger',
    'program',
    'financial',
    'donor_summary',
    'transactions',
    'workspace_file'
  ));

-- ───────────────────────────────────────────────────────────────────────────
-- 2. Chunks source_kind CHECK: add 'workspace_file' to the closed enum.
--    Mirrors 20260709120000_phil_knowledge_chunks_add_document_kind.sql and
--    re-states donor_summary / transactions from 20260710130000 (union rule).
-- ───────────────────────────────────────────────────────────────────────────

ALTER TABLE public.phil_knowledge_chunks
  DROP CONSTRAINT IF EXISTS phil_knowledge_chunks_source_kind_check;

ALTER TABLE public.phil_knowledge_chunks
  ADD CONSTRAINT phil_knowledge_chunks_source_kind_check CHECK (source_kind IN (
    'mission',
    'pillar',
    'aspiration',
    'voice_profile',
    'program',
    'financial_summary',
    'directory_profile',
    'document',
    'donor_summary',
    'transactions',
    'workspace_file'
  ));

-- ───────────────────────────────────────────────────────────────────────────
-- 3. Chunks source_id_required CHECK: 'workspace_file' requires a NON-NULL
--    source_id. workspace_files.id is always a uuid, so the writer keys the
--    chunk on source_id (like program / mission), not source_record_id.
--    Re-states the donor_summary / transactions rows from 20260710130000.
-- ───────────────────────────────────────────────────────────────────────────

ALTER TABLE public.phil_knowledge_chunks
  DROP CONSTRAINT IF EXISTS phil_knowledge_chunks_source_id_required;

ALTER TABLE public.phil_knowledge_chunks
  ADD CONSTRAINT phil_knowledge_chunks_source_id_required CHECK (
    CASE source_kind
      WHEN 'mission'            THEN source_id IS NOT NULL
      WHEN 'pillar'             THEN source_id IS NOT NULL
      WHEN 'aspiration'         THEN source_id IS NOT NULL
      WHEN 'voice_profile'      THEN source_id IS NOT NULL
      WHEN 'program'            THEN source_id IS NOT NULL
      WHEN 'donor_summary'      THEN source_id IS NOT NULL
      WHEN 'workspace_file'     THEN source_id IS NOT NULL
      WHEN 'financial_summary'  THEN TRUE
      WHEN 'directory_profile'  THEN TRUE
      WHEN 'document'           THEN TRUE
      WHEN 'transactions'       THEN TRUE
      ELSE TRUE
    END
  );

COMMENT ON COLUMN public.phil_knowledge_chunks.source_kind IS
  'Closed enum of corpora: mission | pillar | aspiration | voice_profile | '
  'program | financial_summary | directory_profile | document | donor_summary | '
  'transactions | workspace_file. Adding a new corpus is a deliberate schema '
  'change that ships with new indexer code. donor_summary is a bounded '
  'per-donor giving rollup (keyed on a crm_contacts uuid). transactions is a '
  'bounded per-month cashflow rollup (composite text id, so it may omit '
  'source_id). workspace_file is an org-uploaded file indexed by '
  'phil-knowledge-indexer (metadata sentence always; extracted text for '
  'text-like types); keyed on source_id (workspace_files.id is a uuid).';

-- ───────────────────────────────────────────────────────────────────────────
-- 4. enqueue_phil_knowledge_index_workspace_file() trigger function
--
-- A dedicated function (NOT the Wave 1b enqueue_phil_knowledge_index) because
-- only workspace_files carries deleted_at; referencing NEW.deleted_at inside the
-- shared function would error on the five columnless source tables. Same safety
-- contract: SECURITY DEFINER + SET search_path = '', one local INSERT, no
-- external/HTTP call, swallows its own failure so a file save is never coupled
-- to or rolled back by indexing.
-- ───────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.enqueue_phil_knowledge_index_workspace_file()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_nonprofit_id TEXT := NEW.nonprofit_id;
  v_row_id       TEXT := NEW.id::text;
  v_op           TEXT := lower(TG_OP);  -- 'insert' | 'update'
BEGIN
  -- Never enqueue a soft-deleted row (it must not be indexed) or a tenantless
  -- row (cannot scope a re-index).
  IF NEW.deleted_at IS NOT NULL OR v_nonprofit_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- The enqueue is wrapped so ANY failure degrades gracefully instead of
  -- bubbling up and rolling back the parent write. This is the core decoupling
  -- guarantee (identical to the Wave 1b enqueue function).
  BEGIN
    INSERT INTO public.phil_knowledge_index_queue
      (nonprofit_id, source_kind, source_row_id, op)
    VALUES (v_nonprofit_id, 'workspace_file', v_row_id, v_op);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'enqueue_phil_knowledge_index_workspace_file: enqueue failed for row % (%); skipped to protect the parent write',
      v_row_id, SQLERRM;
  END;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.enqueue_phil_knowledge_index_workspace_file() IS
  'AFTER INSERT/UPDATE trigger that enqueues one cheap row into '
  'phil_knowledge_index_queue (source_kind = workspace_file) for the '
  'phil-knowledge-indexer drain. Skips soft-deleted rows. Makes NO external/HTTP '
  'call and swallows its own failure so a file save is never coupled to or '
  'rolled back by indexing. SECURITY DEFINER to bypass the queue RLS for the '
  'system INSERT.';

-- ───────────────────────────────────────────────────────────────────────────
-- 5. AFTER INSERT OR UPDATE OF (title, storage_path, discipline) trigger.
--
-- Content-bearing columns only: title / storage_path (bytes) / discipline drive
-- the indexed text. A pure soft-delete (only deleted_at changes) is out of this
-- column list and does not re-enqueue, matching "we do not couple deletes".
-- ───────────────────────────────────────────────────────────────────────────

DROP TRIGGER IF EXISTS trg_knowledge_index_workspace_file ON public.workspace_files;
CREATE TRIGGER trg_knowledge_index_workspace_file
  AFTER INSERT OR UPDATE OF title, storage_path, discipline ON public.workspace_files
  FOR EACH ROW EXECUTE FUNCTION public.enqueue_phil_knowledge_index_workspace_file();

COMMIT;

-- end of migration: phil_knowledge_indexer_workspace_files
