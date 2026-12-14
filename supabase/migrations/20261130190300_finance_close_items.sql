-- 20261130190300_finance_close_items.sql
--
-- Additive operational table public.finance_close_items for persisting finance
-- reporting workbench checklist, month-close readiness, deadline overrides, and
-- audit receipt voucher notes per organization instead of browser localStorage.
--
-- Row contract (docs/engineering/DATA_CONTRACT.md):
--   id, nonprofit_id, tenant_id, source_system, source_record_id,
--   created_at, updated_at, deleted_at.
--
-- Security posture:
--   * RLS enabled and forced at creation.
--   * Explicit REVOKE ALL FROM PUBLIC, anon, authenticated, service_role.
--   * authenticated receives SELECT, INSERT, UPDATE only (no hard DELETE).
--   * Policies require public.user_has_capability(nonprofit_id, 'feature:financial_command_center')
--     and enforce updated_by IS NULL OR updated_by = (SELECT auth.uid()) on writes.
--
-- No em dashes. No explicit BEGIN/COMMIT so dry-run rollback wraps cleanly.

CREATE TABLE IF NOT EXISTS public.finance_close_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  tenant_id text NOT NULL GENERATED ALWAYS AS (nonprofit_id) STORED,
  workbench text NOT NULL CONSTRAINT finance_close_items_workbench_check
    CHECK (workbench IN ('board_close', 'tax_990', 'up_next_deadline', 'audit_voucher')),
  scope_key text NOT NULL DEFAULT 'org' CHECK (btrim(scope_key) <> ''),
  item_key text NOT NULL CHECK (btrim(item_key) <> ''),
  completed boolean NOT NULL DEFAULT false,
  target_date date,
  note text,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  source_system text NOT NULL DEFAULT 'mindlight',
  source_record_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT finance_close_items_unique_item UNIQUE (nonprofit_id, workbench, scope_key, item_key)
);

COMMENT ON TABLE public.finance_close_items IS
  'Per-organization persistence for finance reporting close checks, 990 schedule readiness, deadline overrides, and audit voucher notes.';

CREATE INDEX IF NOT EXISTS idx_finance_close_items_active_scope
  ON public.finance_close_items (nonprofit_id, workbench, scope_key)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_finance_close_items_updated_by
  ON public.finance_close_items (updated_by);

DROP TRIGGER IF EXISTS finance_close_items_touch_updated_at ON public.finance_close_items;
CREATE TRIGGER finance_close_items_touch_updated_at
  BEFORE UPDATE ON public.finance_close_items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.finance_close_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_close_items FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.finance_close_items FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.finance_close_items TO authenticated;
GRANT ALL ON TABLE public.finance_close_items TO service_role;

DROP POLICY IF EXISTS finance_close_items_select ON public.finance_close_items;
CREATE POLICY finance_close_items_select
  ON public.finance_close_items
  FOR SELECT
  TO authenticated
  USING (public.user_has_capability(nonprofit_id, 'feature:financial_command_center'));

DROP POLICY IF EXISTS finance_close_items_insert ON public.finance_close_items;
CREATE POLICY finance_close_items_insert
  ON public.finance_close_items
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.user_has_capability(nonprofit_id, 'feature:financial_command_center')
    AND (updated_by IS NULL OR updated_by = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS finance_close_items_update ON public.finance_close_items;
CREATE POLICY finance_close_items_update
  ON public.finance_close_items
  FOR UPDATE
  TO authenticated
  USING (public.user_has_capability(nonprofit_id, 'feature:financial_command_center'))
  WITH CHECK (
    public.user_has_capability(nonprofit_id, 'feature:financial_command_center')
    AND (updated_by IS NULL OR updated_by = (SELECT auth.uid()))
  );
