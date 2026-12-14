-- Account erasure: fix two constraints that make auth.admin.deleteUser impossible.
--
-- Found by the first live-database test of the account-erasure worker
-- (2026-07-28, throwaway account against prod). Both are schema defects, not
-- worker bugs: no amount of application logic can delete these users.
--
-- 1. assistant_action_log.user_id is an ON DELETE SET NULL foreign key to
--    auth.users on a NOT NULL column. The referential action is therefore
--    self-contradictory: deleting the user fires the cascade, which
--    immediately violates the not-null constraint:
--      null value in column "user_id" of relation "assistant_action_log"
--      violates not-null constraint
--    Any user with a single row here can never be deleted. Dropping NOT NULL
--    lets the existing SET NULL behave as designed (the log entry survives,
--    anonymized), matching how audit_logs.user_id already works.
--    This is the only SET-NULL-onto-NOT-NULL pair in the database; verified by
--    scanning pg_constraint for confdeltype='n' against a NOT NULL attribute.
--
-- 2. expense_requests.submitted_by is NOT NULL but is a NO ACTION foreign key
--    to auth.users, so the erasure worker must clear it before deleting the
--    user and cannot:
--      null value in column "submitted_by" of relation "expense_requests"
--      violates not-null constraint
--    Anyone who ever submitted an expense could never be erased. Expense
--    requests are financial records that must survive erasure for audit and
--    tax retention, exactly like donations, so the column is relaxed and the
--    row is anonymized rather than deleted.
--
-- SAFETY: relaxing two NOT NULL constraints only. No data is read, written,
-- moved or dropped. Existing rows stay valid. Idempotent: DROP NOT NULL is a
-- no-op when the column is already nullable.

ALTER TABLE public.assistant_action_log ALTER COLUMN user_id DROP NOT NULL;

COMMENT ON COLUMN public.assistant_action_log.user_id IS
  'Actor for the assistant action. Nullable on purpose: the ON DELETE SET NULL foreign key to auth.users anonymizes this row when the account is erased, and the entry itself is retained.';

ALTER TABLE public.expense_requests ALTER COLUMN submitted_by DROP NOT NULL;

COMMENT ON COLUMN public.expense_requests.submitted_by IS
  'Submitter of the expense request. Nullable on purpose: the account-erasure worker nulls it so the financial record survives erasure anonymized, matching the donations retention rule.';
