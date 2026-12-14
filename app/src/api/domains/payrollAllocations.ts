import api from '@api/client';
import { financialTransactionMatchApi } from './financialTransactionMatch';

type PayrollQuery = {
  select: (columns: string) => PayrollQuery;
  eq: (column: string, value: unknown) => PayrollQuery;
  is: (column: string, value: null) => PayrollQuery;
  order: (column: string, options: { ascending: boolean }) => PayrollQuery;
};

export type PayrollFunctionType = 'program' | 'management' | 'fundraising';

export type PayrollAllocationInsert = {
  nonprofit_id: string;
  tenant_id: string;
  period_start: string;
  period_end: string;
  employee_ref?: string | null;
  gross_amount: number;
  function_type: PayrollFunctionType;
  program_id?: string | null;
  allocation_pct: number;
  basis?: string | null;
  source_system?: string | null;
};

/**
 * Wave D2 write surface for payroll_allocations.
 * List stays on financialTransactionMatchApi (Inbox period picker).
 */
export const payrollAllocationsApi = {
  listPayrollAllocations: financialTransactionMatchApi.listPayrollAllocations,

  listProgramsForPicker: (nonprofitId: string) =>
    api.query('nonprofit_programs', (q: PayrollQuery) =>
      q.select('id, name').eq('nonprofit_id', nonprofitId).order('name', { ascending: true }),
    ),

  createPayrollAllocation: (row: PayrollAllocationInsert) =>
    api.create('payroll_allocations', {
      ...row,
      tenant_id: row.tenant_id || row.nonprofit_id,
      updated_at: new Date().toISOString(),
    }),

  softDeletePayrollAllocation: (id: string) =>
    api.update('payroll_allocations', id, {
      deleted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }),

  /**
   * Replace all live split rows for a period (and optional employee_ref).
   * Soft-deletes prior rows, then inserts the new 100%-summing set.
   */
  replacePeriodSplits: async (
    nonprofitId: string,
    periodStart: string,
    periodEnd: string,
    rows: Omit<
      PayrollAllocationInsert,
      'nonprofit_id' | 'tenant_id' | 'period_start' | 'period_end'
    >[],
    employeeRef: string | null = null,
  ) => {
    const { data: existing, error: listError } = await api.query(
      'payroll_allocations',
      (q: PayrollQuery) => {
        let query = q
          .select('id, employee_ref')
          .eq('nonprofit_id', nonprofitId)
          .eq('period_start', periodStart)
          .eq('period_end', periodEnd)
          .is('deleted_at', null);
        if (employeeRef) query = query.eq('employee_ref', employeeRef);
        else query = query.is('employee_ref', null);
        return query;
      },
    );
    if (listError) return { data: null, error: listError };

    const now = new Date().toISOString();
    for (const row of existing ?? []) {
      const id = String((row as { id?: string }).id ?? '');
      if (!id) continue;
      const { error } = await api.update('payroll_allocations', id, {
        deleted_at: now,
        updated_at: now,
      });
      if (error) return { data: null, error };
    }

    const created: unknown[] = [];
    for (const row of rows) {
      const { data, error } = await api.create('payroll_allocations', {
        nonprofit_id: nonprofitId,
        tenant_id: nonprofitId,
        period_start: periodStart,
        period_end: periodEnd,
        employee_ref: employeeRef,
        gross_amount: row.gross_amount,
        function_type: row.function_type,
        program_id: row.program_id ?? null,
        allocation_pct: row.allocation_pct,
        basis: row.basis ?? 'manual',
        source_system: row.source_system ?? 'mindlight',
        updated_at: now,
      });
      if (error) return { data: null, error };
      if (data) created.push(data);
    }
    return { data: created, error: null };
  },
};
