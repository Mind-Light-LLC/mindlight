export type ManualCashAccountType = 'checking' | 'savings' | 'cash';

export interface ManualFinancialAccountInput {
  name: string;
  institutionName?: string | null;
  accountType: ManualCashAccountType;
  balance: number;
  currency: string;
  asOf: string;
}

export interface ManualFinancialAccountIdentity {
  nonprofitId: string;
  accountId: string;
}

export interface CreateManualFinancialAccountInput extends ManualFinancialAccountInput {
  nonprofitId: string;
  requestId: string;
}

export interface UpdateManualFinancialAccountInput
  extends ManualFinancialAccountInput, ManualFinancialAccountIdentity {
  expectedUpdatedAt: string;
}

export interface ArchiveManualFinancialAccountInput extends ManualFinancialAccountIdentity {
  expectedUpdatedAt: string;
}

export interface ManualFinancialAccount {
  id: string;
  nonprofit_id: string;
  name: string;
  institution_name: string | null;
  account_type: string | null;
  balance: number;
  currency: string;
  plaid_account_id: null;
  is_active: boolean;
  as_of: string | null;
  created_at: string;
  updated_at: string;
}

export interface ManualFinancialAccountValues {
  name: string;
  institution_name: string | null;
  account_type: ManualCashAccountType;
  balance: number;
  currency: string;
  as_of: string;
}
