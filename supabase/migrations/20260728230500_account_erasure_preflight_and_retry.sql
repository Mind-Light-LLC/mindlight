-- Account erasure: a catalog-derived preflight guard, plus retry bookkeeping.
--
-- WHY
-- ---
-- The first live-database test of the worker (2026-07-28) left the throwaway
-- subject HALF-DELETED: runErasure is not transactional, so its Phase-1
-- content deletes committed, then a later step threw, and the account stayed
-- alive and signable-in with its content already destroyed. The request row
-- went to status='failed', which the drain never selected again.
--
-- The failures were all the same shape: a foreign key to auth.users (or to
-- public.profiles, which is itself CASCADE-deleted from auth.users) that
-- blocks the delete and that the hand-maintained plan in erasurePlan.ts did
-- not know about. A hand-maintained list drifts from the schema silently, and
-- the way you find out is a half-deleted user.
--
-- So the worker stops trusting its own list. This function asks the catalog
-- which foreign keys would actually block deleting this specific user, right
-- now, and the worker refuses to destroy anything if any of them is outside
-- what its plan covers. New blocking FKs added by future migrations are caught
-- automatically instead of at the cost of an account.
--
-- Two blocker shapes are reported:
--   restrict_fk             NO ACTION / RESTRICT FK: the delete is refused.
--   set_null_onto_not_null  ON DELETE SET NULL onto a NOT NULL column: the
--                           cascade fires and violates the not-null constraint.
--
-- SAFETY: additive. One read-only function plus one nullable counter column.
-- The function performs no writes. Idempotent.

ALTER TABLE public.account_erasure_requests
  ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.account_erasure_requests.attempts IS
  'Purge attempts made by the drain worker. The worker retries a failed row until this reaches its cap, then leaves it for a human so a broken request cannot spin the 15-minute cron forever.';

-- The drain now asks for pending rows, retryable failed rows, and rows stranded
-- in processing by a crashed run, so the index covers started_at as well.
CREATE INDEX IF NOT EXISTS account_erasure_requests_drain_idx
  ON public.account_erasure_requests (status, attempts, started_at);

CREATE OR REPLACE FUNCTION public.account_erasure_preflight(p_user_id uuid)
RETURNS TABLE (
  table_name    text,
  column_name   text,
  reason        text,
  blocking_rows bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  r   record;
  cnt bigint;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN;
  END IF;

  FOR r IN
    SELECT
      con.conrelid::regclass::text AS tbl,
      a.attname::text              AS col,
      CASE
        WHEN con.confdeltype IN ('a', 'r') THEN 'restrict_fk'
        ELSE 'set_null_onto_not_null'
      END                          AS why
    FROM pg_catalog.pg_constraint con
    JOIN pg_catalog.pg_class c      ON c.oid = con.conrelid
    JOIN pg_catalog.pg_namespace n  ON n.oid = c.relnamespace
    JOIN unnest(con.conkey) k(attnum) ON true
    JOIN pg_catalog.pg_attribute a  ON a.attrelid = con.conrelid AND a.attnum = k.attnum
    WHERE con.contype = 'f'
      AND n.nspname = 'public'
      AND con.confrelid IN ('auth.users'::regclass, 'public.profiles'::regclass)
      AND (
            con.confdeltype IN ('a', 'r')
        OR (con.confdeltype = 'n' AND a.attnotnull)
      )
  LOOP
    EXECUTE format('SELECT count(*) FROM %s WHERE %I = $1', r.tbl, r.col)
      INTO cnt
      USING p_user_id;

    IF cnt > 0 THEN
      table_name    := r.tbl;
      column_name   := r.col;
      reason        := r.why;
      blocking_rows := cnt;
      RETURN NEXT;
    END IF;
  END LOOP;
END;
$$;

COMMENT ON FUNCTION public.account_erasure_preflight(uuid) IS
  'Returns every foreign key that would block deleting this auth user right now, derived live from pg_constraint rather than from a hand-maintained list. Read-only. Called by the account-erasure worker before any destructive step; the worker aborts when a blocker is not covered by its purge plan.';

-- Service role only. This reads across every table in public, so it must never
-- be reachable from the browser: it is called from the Edge worker, which holds
-- the service-role key, and from nowhere else.
REVOKE ALL ON FUNCTION public.account_erasure_preflight(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.account_erasure_preflight(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.account_erasure_preflight(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.account_erasure_preflight(uuid) TO service_role;
