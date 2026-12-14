/**
 * Phil payroll_split DB port interface (Edge / Deno runtime).
 */

export interface PayrollAllocationRow {
  id: string;
  employeeRef: string | null;
  periodStart: string;
  periodEnd: string;
  grossAmount: number;
  functionType: string;
  programId: string | null;
  allocationPct: number | null;
}

export interface PayrollSplitPort {
  loadPayrollAllocations(args: {
    nonprofitId: string;
    limit: number;
  }): Promise<PayrollAllocationRow[]>;
}

export class PayrollSplitPortError extends Error {
  constructor(message = 'payroll_split read failed') {
    super(message);
    this.name = 'PayrollSplitPortError';
  }
}
