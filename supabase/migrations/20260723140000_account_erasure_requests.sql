-- Account erasure requests: the ledger + SLA clock for the right-to-erasure flow.
--
-- WHY THIS EXISTS
-- ---------------
-- The public security page promises "upon account deletion, all vector
-- embeddings, financial summaries, and agent-generated drafts are purged
-- within 24 hours" (PrivacyStandardsPage) and a 30-day deletion window
-- (legalContent.ts). Until now there was no mechanism at all: no deletion
-- endpoint, no auth.admin.deleteUser call, no purge job. Advertising an
-- erasure SLA with nothing behind it is a CCPA/GDPR misrepresentation.
--
-- This table is the spine of the account-erasure Edge function
-- (supabase/functions/account-erasure). See docs/engineering/ACCOUNT_ERASURE_SPEC.md.
--
-- The flow is deliberately two-step so a failed purge is visible and
-- retryable rather than half-done inside one HTTP request:
--   1. request  -> insert a row here (status='pending', 24h SLA clock starts)
--                  and global-sign-out the user.
--   2. execute  -> a service-role worker (cron every 15 min) performs the
--                  purge in order, then stamps status='completed' with a
--                  cleanup_audit_log receipt. Held rows are skipped.
--
-- SAFETY: additive only. One new table, RLS on, owner-scoped policies plus
-- service-role bypass. Nothing existing is altered or dropped. Idempotent.

CREATE TABLE IF NOT EXISTS public.account_erasure_requests (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  -- The subject of the erasure. SET NULL (not CASCADE) so the compliance
  -- receipt survives the auth.users delete that the worker itself performs.
  user_id       uuid REFERENCES auth.users (id) ON DELETE SET NULL,

  -- Captured at request time. Lets the login edge show "scheduled for
  -- deletion" during the pending window and identifies the subject in the
  -- audit trail. Nulled by the worker on completion so no erased-user PII
  -- is retained past the purge.
  subject_email text,

  -- 'self_serve'  = the authenticated user erasing their own account.
  -- 'operator'    = a service-role caller (support runbook) with a reason.
  mode          text NOT NULL DEFAULT 'self_serve'
                  CHECK (mode IN ('self_serve', 'operator')),

  status        text NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'held')),

  -- Operator-recorded justification (operator mode) or self-serve note.
  reason        text,

  -- Operator-settable. The worker skips held rows; the audit trail shows why.
  legal_hold    boolean NOT NULL DEFAULT false,

  -- Who initiated: the user themselves (self_serve) or the operator uid.
  requested_by  uuid,

  requested_at  timestamptz NOT NULL DEFAULT now(),
  -- The public 24-hour promise, made explicit as data.
  sla_deadline  timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  started_at    timestamptz,
  completed_at  timestamptz,
  -- Populated on a failed purge so the row is retryable and observable.
  error         text
);

COMMENT ON TABLE public.account_erasure_requests IS
  'Right-to-erasure ledger. One row per account-deletion request; the account-erasure Edge worker drains pending rows and writes a cleanup_audit_log receipt. See docs/engineering/ACCOUNT_ERASURE_SPEC.md.';

-- The worker asks "oldest pending, non-held request".
CREATE INDEX IF NOT EXISTS account_erasure_requests_status_requested_at_idx
  ON public.account_erasure_requests (status, requested_at);

ALTER TABLE public.account_erasure_requests ENABLE ROW LEVEL SECURITY;

-- Owner may open an erasure request for THEIR OWN account only. The user id
-- is taken from the row and checked against auth.uid(); a caller can never
-- request erasure of someone else. Operator-mode rows come in over the
-- service role, which bypasses RLS.
DROP POLICY IF EXISTS "Users can request erasure of their own account"
  ON public.account_erasure_requests;
CREATE POLICY "Users can request erasure of their own account"
  ON public.account_erasure_requests
  FOR INSERT
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND mode = 'self_serve'
    AND requested_by = (SELECT auth.uid())
  );

-- Owner may watch the status of their own request (drives the "erasure
-- started / in progress" UI). No UPDATE/DELETE policy: only the service-role
-- worker mutates a row after it is filed.
DROP POLICY IF EXISTS "Users can see their own erasure request"
  ON public.account_erasure_requests;
CREATE POLICY "Users can see their own erasure request"
  ON public.account_erasure_requests
  FOR SELECT
  USING (user_id = (SELECT auth.uid()));
