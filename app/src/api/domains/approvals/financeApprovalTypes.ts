export type FinanceApprovalEntityType = 'invoice' | 'expense_request';
export type FinanceApprovalDecision = 'approve' | 'reject';

export interface FinanceApprovalSubject {
  nonprofitId: string;
  entityType: FinanceApprovalEntityType;
  entityId: string;
}

export interface FinanceApprovalPolicy {
  nonprofit_id: string;
  entity_type: FinanceApprovalEntityType;
  policy_revision: number;
  policy_hash: string;
  currency: string | null;
  threshold_minor_units: number;
  required_approvals: number;
  distinct_approvers: true;
}

interface ApprovalSubjectContent {
  id: string;
  nonprofit_id: string;
  amount: number;
  currency: string | null;
  description: string | null;
  notes: string | null;
  business_unit: string | null;
}

interface InvoiceApprovalContent extends ApprovalSubjectContent {
  vendor_id: string;
  created_by: string | null;
  invoice_number: string | null;
  invoice_date: string | null;
  due_date: string | null;
  expense_category: string | null;
  fund_id: string | null;
  grant_id: string | null;
  attachment_url: string | null;
}

interface ExpenseApprovalContent extends ApprovalSubjectContent {
  submitted_by: string | null;
  category: string | null;
  expense_date: string | null;
  receipt_url: string | null;
}

interface ApprovalVendorContent {
  id: string;
  nonprofit_id: string;
  name: string;
  category: string;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  payment_terms: string | null;
  w9_status: string | null;
  notes: string | null;
  is_active: boolean | null;
}

export type FinanceApprovalContent =
  | {
      version: 1;
      entity_type: 'invoice';
      subject: InvoiceApprovalContent;
      vendor: ApprovalVendorContent;
      vendor_revision: number;
    }
  | { version: 1; entity_type: 'expense_request'; subject: ExpenseApprovalContent };

export interface FinanceApprovalState extends FinanceApprovalPolicy {
  entity_id: string;
  revision: number;
  content_hash: string;
  content: FinanceApprovalContent;
  amount_cents: number;
  policy_currency: string | null;
  approval_count: number;
  actor_decision: FinanceApprovalDecision | null;
  approved: boolean;
  rejected: boolean;
  block_reason: string | null;
}

export interface RecordFinanceApprovalParams extends FinanceApprovalSubject {
  expectedRevision: number;
  expectedContentHash: string;
  expectedPolicyRevision: number;
  expectedPolicyHash: string;
  decision: FinanceApprovalDecision;
  note?: string;
}

export interface SetFinanceApprovalPolicyParams {
  nonprofitId: string;
  entityType: FinanceApprovalEntityType;
  currency: string;
  thresholdMinorUnits: number;
  requiredApprovals: number;
  expectedPolicyRevision: number;
}
