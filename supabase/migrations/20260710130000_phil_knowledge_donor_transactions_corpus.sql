-- Phil knowledge corpus widening: donor summaries + transaction cashflow.
--
-- Why this migration exists
--   Today public.phil_knowledge_chunks indexes only the Mission Ledger, program
--   descriptions, and per-program budgets, so a vague "how are we doing with
--   donors" or "how are we doing with our money" question cannot SEMANTICALLY
--   surface real donor / cashflow context; that data is reachable only via the
--   coarse read tools. This migration ships the DB half of two new indexer
--   adapters (donor_summary, transactions) so those corpora become live:
--     - donor_summary  -> bounded per-donor giving rollup from crm_contacts.
--     - transactions   -> bounded per-month cashflow rollup from
--                          financial_transactions.
--   The adapters live in phil-knowledge-indexer/sources.donor.ts and
--   sources.transactions.ts. This migration is grounded against those files, not
--   guessed: it wires the SAME decoupled on-write queue the Ledger / program /
--   financial tables already use (migration 20260601110000).
--
-- What this migration ships (additive only)
--   1. Extends public.phil_knowledge_index_queue.source_kind CHECK to allow the
--      two new indexer kinds ('donor_summary', 'transactions').
--   2. Extends public.phil_knowledge_chunks.source_kind CHECK to allow them.
--   3. Extends public.phil_knowledge_chunks.source_id_required CHECK:
--        - donor_summary requires a NON-NULL source_id (a real crm_contacts uuid,
--          the per-donor path like program / mission);
--        - transactions permits a NULL source_id (its id is the composite text
--          'txn-rollup-<nonprofit>-<YYYY-MM>' that routes through
--          source_record_id, the financial_summary / directory_profile path).
--   4. CREATE OR REPLACE public.enqueue_phil_knowledge_index() to map two more
--      source tables to their indexer kind (crm_contacts -> donor_summary,
--      financial_transactions -> transactions). Behaviour for the existing five
--      Ledger / program tables is UNCHANGED.
--   5. AFTER INSERT OR UPDATE triggers on public.crm_contacts and
--      public.financial_transactions that call the same enqueue function.
--
-- CORE SAFETY PROPERTY (unchanged from 20260601110000, escalate-class)
--   The trigger function does ONE thing: a single local INSERT into
--   public.phil_knowledge_index_queue. It makes NO external / HTTP call and
--   swallows its own failure, so a donor / financial write can NEVER be rolled
--   back or slowed by indexing. A failed enqueue degrades to "retrieval lags
--   until the next write or a manual re-index"; it never costs the org its edit.
--   This guarantee matters most HERE: crm_contacts and financial_transactions
--   take high-volume connector syncs (Salesforce / QuickBooks / Plaid).
--
-- High-write note (not a correctness issue; a volume note)
--   These two tables can take bulk syncs, so the trigger can enqueue many cheap
--   queue rows in a burst. That is bounded and safe: the drain groups by
--   (nonprofit_id, source_kind), and for the AGGREGATE transactions rollup a
--   whole burst collapses to ONE rebuild per drain cycle; donor rebuilds are
--   bounded by the indexer's per-donor cap. The queue has a pending index and is
--   drained then purged. A future optimization could add a WHEN clause to skip
--   no-op UPDATEs; we mirror the existing no-WHEN pattern for consistency.
--
-- RLS / row contract
--   No new table is created, so there is no new RLS surface and no row-contract
--   obligation. The queue table's existing member-SELECT / service-role-ALL /
--   default-deny-write policies (20260601110000) are unchanged. The enqueue
--   function stays SECURITY DEFINER to insert past the queue RLS.
--
-- Recall needs NO change: phil-v3/lib/assistRetrievalPort.ts and the
-- match_phil_knowledge_chunks RPC read every source_kind for the org except
-- 'voice_profile' (and filter deleted_at IS NULL), so the new kinds are picked
-- up automatically once chunks exist.
--
-- Timestamp rationale
--   Sorts after 20260710120000 as required by the corpus-widening task. It does
--   not depend on any migration dated later (e.g. the program_id column add);
--   it only reads crm_contacts / financial_transactions columns present since
--   the baseline.
--
-- Both CHECK swaps are drop-then-add so a re-apply is deterministic. A CHECK is a
-- single named constraint, so this is the safe way to relax it in place.
--
-- ESCALATE-CLASS: new triggers on donor + financial tables and a relaxed corpus
-- CHECK. BUILD AND VERIFY ON A BRANCH ONLY. Do NOT apply to any remote here; the
-- human signs off the deploy at the wave gate.

BEGIN;

-- ───────────────────────────────────────────────────────────────────────────
-- 1. phil_knowledge_index_queue.source_kind: allow the two new indexer kinds.
--    (Auto-named column CHECK from 20260601110000.)
-- ───────────────────────────────────────────────────────────────────────────

ALTER TABLE public.phil_knowledge_index_queue
  DROP CONSTRAINT IF EXISTS phil_knowledge_index_queue_source_kind_check;

ALTER TABLE public.phil_knowledge_index_queue
  ADD CONSTRAINT phil_knowledge_index_queue_source_kind_check CHECK (source_kind IN (
    'mission_ledger',
    'program',
    'financial',
    'donor_summary',
    'transactions'
  ));

COMMENT ON COLUMN public.phil_knowledge_index_queue.source_kind IS
  'Indexer SourceKind to re-run (mission_ledger | program | financial | '
  'donor_summary | transactions). The drain calls adapterFor(source_kind) for '
  'the touched (nonprofit_id, kind).';

-- ───────────────────────────────────────────────────────────────────────────
-- 2. phil_knowledge_chunks.source_kind: add 'donor_summary' + 'transactions'.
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
    'transactions'
  ));

-- ───────────────────────────────────────────────────────────────────────────
-- 3. phil_knowledge_chunks.source_id_required:
--      donor_summary keys on a real crm_contacts uuid  -> source_id NOT NULL;
--      transactions keys on a composite text rollup id  -> source_id may be NULL.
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
      WHEN 'financial_summary'  THEN TRUE
      WHEN 'directory_profile'  THEN TRUE
      WHEN 'document'           THEN TRUE
      WHEN 'donor_summary'      THEN source_id IS NOT NULL
      WHEN 'transactions'       THEN TRUE
      ELSE TRUE
    END
  );

COMMENT ON COLUMN public.phil_knowledge_chunks.source_kind IS
  'Closed enum of corpora: mission | pillar | aspiration | voice_profile | '
  'program | financial_summary | directory_profile | document | donor_summary | '
  'transactions. Adding a new corpus is a deliberate schema change that ships '
  'with new indexer code. donor_summary is a bounded per-donor giving rollup '
  '(keyed on a crm_contacts uuid). transactions is a bounded per-month cashflow '
  'rollup (composite text id, so it may omit source_id).';

-- ───────────────────────────────────────────────────────────────────────────
-- 4. enqueue_phil_knowledge_index(): map two more source tables to their kind.
--    Existing Ledger / program behaviour is byte-for-byte unchanged; only two
--    new ELSIF branches are added before the mission_ledger ELSE.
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
  -- (possibly donor / financial) write. This is the core decoupling guarantee.
  BEGIN
    IF TG_TABLE_NAME = 'nonprofit_programs' THEN
      -- The programs table feeds two indexer adapters: 'program' and the
      -- per-program budget projection 'financial'. Enqueue both.
      INSERT INTO public.phil_knowledge_index_queue
        (nonprofit_id, source_kind, source_row_id, op)
      VALUES
        (v_nonprofit_id, 'program',   v_row_id, v_op),
        (v_nonprofit_id, 'financial', v_row_id, v_op);
    ELSIF TG_TABLE_NAME = 'crm_contacts' THEN
      -- A donor row change re-embeds that donor's giving summary.
      INSERT INTO public.phil_knowledge_index_queue
        (nonprofit_id, source_kind, source_row_id, op)
      VALUES (v_nonprofit_id, 'donor_summary', v_row_id, v_op);
    ELSIF TG_TABLE_NAME = 'financial_transactions' THEN
      -- A transaction change re-embeds the org's month cashflow rollup. The
      -- rollup is an AGGREGATE, so the drain rebuilds the whole (bounded) rollup
      -- regardless of which specific transaction id is enqueued here.
      INSERT INTO public.phil_knowledge_index_queue
        (nonprofit_id, source_kind, source_row_id, op)
      VALUES (v_nonprofit_id, 'transactions', v_row_id, v_op);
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
  'AFTER INSERT/UPDATE trigger that enqueues cheap rows into '
  'phil_knowledge_index_queue for the phil-knowledge-indexer drain. Maps '
  'nonprofit_programs -> program + financial, crm_contacts -> donor_summary, '
  'financial_transactions -> transactions, and the Ledger tables -> '
  'mission_ledger. Makes NO external / HTTP call and swallows its own failure so '
  'a source write (including donor / financial tables) is never coupled to or '
  'rolled back by indexing. SECURITY DEFINER to bypass the queue RLS for the '
  'system INSERT.';

-- ───────────────────────────────────────────────────────────────────────────
-- 5. AFTER INSERT OR UPDATE triggers on the two new source tables.
--    Only INSERT/UPDATE (the indexer re-embeds current content; deletes are
--    handled by the writer's delete-then-insert idempotency on the next write,
--    exactly like the Ledger / program triggers).
-- ───────────────────────────────────────────────────────────────────────────

DROP TRIGGER IF EXISTS trg_knowledge_index_crm_contacts ON public.crm_contacts;
CREATE TRIGGER trg_knowledge_index_crm_contacts
  AFTER INSERT OR UPDATE ON public.crm_contacts
  FOR EACH ROW EXECUTE FUNCTION public.enqueue_phil_knowledge_index();

DROP TRIGGER IF EXISTS trg_knowledge_index_financial_transactions ON public.financial_transactions;
CREATE TRIGGER trg_knowledge_index_financial_transactions
  AFTER INSERT OR UPDATE ON public.financial_transactions
  FOR EACH ROW EXECUTE FUNCTION public.enqueue_phil_knowledge_index();

COMMIT;

-- end of migration: phil_knowledge_donor_transactions_corpus
