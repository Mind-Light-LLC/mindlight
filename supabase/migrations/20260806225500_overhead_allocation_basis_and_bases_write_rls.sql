-- Wave D1: Overhead workplace
-- 1) Commit prod-only recurring_expenses.allocation_basis (prior attempt; IF NOT EXISTS).
-- 2) Authenticated write policies for cost_allocation_bases (was SELECT-only).

ALTER TABLE public.recurring_expenses
  ADD COLUMN IF NOT EXISTS allocation_basis text;

COMMENT ON COLUMN public.recurring_expenses.allocation_basis IS
  'Optional split recipe vocabulary mirrored from cost_allocation_bases.basis_type (sq ft / FTE / %).';

ALTER TABLE public.recurring_expenses
  DROP CONSTRAINT IF EXISTS recurring_expenses_allocation_basis_check;

ALTER TABLE public.recurring_expenses
  ADD CONSTRAINT recurring_expenses_allocation_basis_check
  CHECK (
    allocation_basis IS NULL
    OR allocation_basis = ANY (ARRAY[
      'square_footage',
      'fte',
      'direct_labor_cost',
      'headcount',
      'usage',
      'direct_cost',
      'manual'
    ])
  );

DROP POLICY IF EXISTS cost_allocation_bases_insert_with_capability ON public.cost_allocation_bases;
CREATE POLICY cost_allocation_bases_insert_with_capability
  ON public.cost_allocation_bases
  FOR INSERT
  TO authenticated
  WITH CHECK (user_has_capability(nonprofit_id, 'feature:financial_command_center'));

DROP POLICY IF EXISTS cost_allocation_bases_update_with_capability ON public.cost_allocation_bases;
CREATE POLICY cost_allocation_bases_update_with_capability
  ON public.cost_allocation_bases
  FOR UPDATE
  TO authenticated
  USING (user_has_capability(nonprofit_id, 'feature:financial_command_center'))
  WITH CHECK (user_has_capability(nonprofit_id, 'feature:financial_command_center'));

DROP POLICY IF EXISTS cost_allocation_bases_delete_with_capability ON public.cost_allocation_bases;
CREATE POLICY cost_allocation_bases_delete_with_capability
  ON public.cost_allocation_bases
  FOR DELETE
  TO authenticated
  USING (user_has_capability(nonprofit_id, 'feature:financial_command_center'));

COMMENT ON POLICY cost_allocation_bases_insert_with_capability ON public.cost_allocation_bases IS
  'Wave D1: FCC capability required to create cost allocation basis recipes.';
COMMENT ON POLICY cost_allocation_bases_update_with_capability ON public.cost_allocation_bases IS
  'Wave D1: FCC capability required to edit or soft-delete cost allocation bases.';
COMMENT ON POLICY cost_allocation_bases_delete_with_capability ON public.cost_allocation_bases IS
  'Wave D1: FCC capability required to hard-delete cost allocation bases.';
