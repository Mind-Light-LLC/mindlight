export type ExpenseFunctionType = 'program' | 'management' | 'fundraising';
export type ExpenseFundType = 'unrestricted' | 'temporarily_restricted' | 'permanently_restricted';

export interface RecordFinanceExpenseParams {
  nonprofitId: string;
  requestId: string;
  expense: {
    expenseDate: string;
    amount: string;
    currency: string;
    payee: string;
    functionType: ExpenseFunctionType;
    fundType: ExpenseFundType;
    programId?: string | null;
    vendorId?: string | null;
    allocationId?: string | null;
    category?: string | null;
    receiptUrl?: string | null;
    memo?: string | null;
  };
}

export type ExpenseAllocationCheck =
  | { state: 'unallocated'; basis: 'recorded_unreconciled' }
  | {
      state: 'matched_at_entry';
      basis: 'local_recorded_linked_expenses';
      allocation_id: string;
      grant_id: string;
      scope_hash: string;
      allocation_updated_at: string;
      currency: string;
      allocation_amount_major: string;
      previously_recorded_major: string;
      proposed_major: string;
      remaining_after_major: string;
      linked_record_count: number;
    };

export interface ExpenseEntryReceipt {
  duplicate: boolean;
  transaction: {
    id: string;
    nonprofit_id: string;
    source: 'manual';
    external_type: 'manual_expense';
    external_id: string;
    transaction_type: 'expense';
    transaction_date: string;
    amount: string;
    currency: string;
    vendor_name: string;
    vendor_id: string | null;
    function_type: ExpenseFunctionType;
    fund_type: ExpenseFundType;
    program_id: string | null;
    allocation_id: string | null;
    grant_id: string | null;
    category: string | null;
    receipt_url: string | null;
    memo: string | null;
    status: string;
    allowability_status: 'allowed' | 'not_allowed' | 'needs_review';
    approved_by: string | null;
    approved_at: string | null;
    reconciled_at: string | null;
    reconciliation_meta: {
      manual_expense: {
        version: 1;
        actor_id: string;
        recorded_at: string;
        basis: 'recorded_unreconciled';
        allocation_check: ExpenseAllocationCheck;
      };
    };
  };
}
