-- Wave D2: authenticated write policies for payroll_allocations.
-- Table already has FORCE RLS + SELECT via feature:financial_command_center.
-- Grants for INSERT/UPDATE/DELETE exist; without policies, browser clients cannot write.
-- Soft-delete is UPDATE (deleted_at). Hard DELETE kept for capability holders.

DROP POLICY IF EXISTS payroll_allocations_insert_with_capability ON public.payroll_allocations;
CREATE POLICY payroll_allocations_insert_with_capability
  ON public.payroll_allocations
  FOR INSERT
  TO authenticated
  WITH CHECK (user_has_capability(nonprofit_id, 'feature:financial_command_center'));

DROP POLICY IF EXISTS payroll_allocations_update_with_capability ON public.payroll_allocations;
CREATE POLICY payroll_allocations_update_with_capability
  ON public.payroll_allocations
  FOR UPDATE
  TO authenticated
  USING (user_has_capability(nonprofit_id, 'feature:financial_command_center'))
  WITH CHECK (user_has_capability(nonprofit_id, 'feature:financial_command_center'));

DROP POLICY IF EXISTS payroll_allocations_delete_with_capability ON public.payroll_allocations;
CREATE POLICY payroll_allocations_delete_with_capability
  ON public.payroll_allocations
  FOR DELETE
  TO authenticated
  USING (user_has_capability(nonprofit_id, 'feature:financial_command_center'));

COMMENT ON POLICY payroll_allocations_insert_with_capability ON public.payroll_allocations IS
  'Wave D2: FCC capability required to create payroll allocation split rows.';
COMMENT ON POLICY payroll_allocations_update_with_capability ON public.payroll_allocations IS
  'Wave D2: FCC capability required to edit or soft-delete payroll allocation rows.';
COMMENT ON POLICY payroll_allocations_delete_with_capability ON public.payroll_allocations IS
  'Wave D2: FCC capability required to hard-delete payroll allocation rows.';
