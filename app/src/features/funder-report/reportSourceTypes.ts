import type { FunderReportInput } from '@lib/export/funderReport/model';

export interface GrantRecordLike {
  id?: string;
  nonprofit_id?: string;
  funder_name?: string | null;
  title?: string | null;
  grant_name?: string | null;
  project_period_start?: string | null;
  project_period_end?: string | null;
  amount_awarded?: number | null;
  amount_requested?: number | null;
}
export interface AllocationRowLike {
  id: string;
  nonprofit_id: string;
  grant_id: string;
  program_id: string | null;
  allocated_amount: number;
  status: string;
  time_window_start?: string | null;
  time_window_end?: string | null;
}
export interface TransactionRowLike {
  id: string;
  nonprofit_id: string;
  grant_id?: string | null;
  allocation_id?: string | null;
  program_id?: string | null;
  transaction_date?: string | null;
  amount?: number | null;
  transaction_type?: string | null;
}
export interface OutcomeRowLike {
  id: string;
  nonprofit_id: string;
  program_id: string | null;
  metric_name: string;
  metric_target: number | null;
  metric_achieved: number | null;
  metric_unit: string | null;
  measurement_period: string | null;
  source_attribution: string;
  notes?: string | null;
}
export interface ReportPeriod {
  start: string | null;
  end: string | null;
}
export interface AssembleArgs {
  nonprofitId: string;
  grantId: string;
  organizationName: string;
  grant: GrantRecordLike | null;
  period?: ReportPeriod;
  allocations: readonly AllocationRowLike[];
  programs: readonly { id: string; name: string }[];
  outcomes: readonly OutcomeRowLike[];
  transactions: readonly TransactionRowLike[];
  transactionRead?: FunderReportInput['spendReadStatus'];
  allocationRead?: FunderReportInput['spendReadStatus'];
  outcomeRead?: FunderReportInput['spendReadStatus'];
  programRead?: FunderReportInput['spendReadStatus'];
  narrative?: { activities?: string; challenges?: string };
  asOf?: string;
}
