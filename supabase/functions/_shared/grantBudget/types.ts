/**
 * Deterministic Grant Budget & Narrative Agreement types.
 */
import type { ParsedRfpRecord } from '../rfpIntakeRecord.ts';

export type UnconfirmedSourceClass = 'form_990_unconfirmed';
export type DbRow = Record<string, unknown>;
export type DbErr = { message?: string; code?: string } | null;

export interface ConfirmedBudgetRow {
  id: string;
  nonprofit_id: string;
  name: string;
  fiscal_year?: number | null;
  status: string;
  total_amount: number;
}
export interface ConfirmedBudgetLineItemRow {
  id: string;
  nonprofit_id: string;
  budget_id: string;
  program_id: string | null;
  category: string | null;
  planned_amount: number;
  notes: string | null;
}
export interface VerifiedTransactionRow {
  id: string;
  nonprofit_id: string;
  transaction_type: string;
  transaction_date: string;
  amount: number;
  category: string | null;
  program_id: string | null;
  status: string | null;
  approved_at: string | null;
  approved_by?: string | null;
  reconciled_at: string | null;
  allowability_status?: string | null;
  is_agency_transaction?: boolean;
  is_noncash?: boolean;
}
export interface ActiveNonprofitFundRow {
  id: string;
  nonprofit_id: string;
  name: string;
  type: string;
  balance: number;
  program_id: string | null;
  status: string;
  expires_at?: string | null;
  net_asset_class?: string | null;
  restriction_type?: string | null;
  is_agency_fund?: boolean;
}

export interface ConfirmedFinanceInput {
  budgets: ConfirmedBudgetRow[];
  budgetLineItems: ConfirmedBudgetLineItemRow[];
  verifiedTransactions: VerifiedTransactionRow[];
  activeFunds: ActiveNonprofitFundRow[];
  unconfirmedForm990Revenue?: number | null;
  unconfirmedForm990SourceClass?: UnconfirmedSourceClass;
  unconfirmedForm990FiscalYear?: number | null;
}

export interface RfpBudgetConstraints {
  indirectCostCapPct: number | null;
  matchRequired: boolean | null;
  matchPercent: number | null;
  amountMin: number | null;
  amountMax: number | null;
  unallowableNotes: string;
}
export type RfpConstraintSource = RfpBudgetConstraints | ParsedRfpRecord | null | undefined;

export function toRfpBudgetConstraints(s?: RfpConstraintSource): RfpBudgetConstraints {
  const r = s && 'budgetRules' in s ? s : null;
  const p = s && !('budgetRules' in s) ? s : null;
  return {
    indirectCostCapPct: (r ? r.budgetRules.indirectCostCapPct : p?.indirectCostCapPct) ?? null,
    matchRequired: (r ? r.eligibility.matchRequired : p?.matchRequired) ?? null,
    matchPercent: (r ? r.eligibility.matchPercent : p?.matchPercent) ?? null,
    amountMin: (r ? r.awardRange.amountMin : p?.amountMin) ?? null,
    amountMax: (r ? r.awardRange.amountMax : p?.amountMax) ?? null,
    unallowableNotes: (r ? r.budgetRules.unallowableNotes : p?.unallowableNotes) ?? '',
  };
}

export type GrantBudgetCitationTable =
  'budget_line_items' | 'budgets' | 'financial_transactions' | 'nonprofit_funds';
export interface GrantBudgetCitation {
  sourceTable: GrantBudgetCitationTable;
  recordId: string;
  recordIds?: string[];
}
export interface GrantBudgetLineItem {
  id: string;
  category: string;
  label: string;
  amount: number;
  kind: 'direct' | 'indirect' | 'match';
  citation: GrantBudgetCitation;
}
export interface ExcludedUnconfirmedSource {
  sourceClass: UnconfirmedSourceClass;
  label: string;
  amount: number;
  fiscalYear: number | null;
  reason: string;
}
export interface GrantBudgetDataTablePayload {
  title: string;
  template_key: 'grant_budget_v1';
  columns: Array<Record<string, unknown>>;
  rows: Array<Record<string, unknown>>;
}

export interface GrantBudgetTable {
  directTotal: number;
  indirectAmount: number;
  indirectRatePct: number;
  matchAmount: number;
  matchPercentAchieved: number;
  totalRequested: number;
  totalProjectCost: number;
  lines: GrantBudgetLineItem[];
  warnings: string[];
  excludedUnconfirmedSources: ExcludedUnconfirmedSource[];
  dataTablePayload: GrantBudgetDataTablePayload;
}

export interface BuildGrantBudgetOptions {
  programId?: string | null;
  budgetId?: string | null;
  grantId?: string | null;
  requestedIndirectRatePct?: number | null;
  requestedIndirectAmount?: number | null;
  title?: string;
}
export type BudgetDiscrepancyCode =
  | 'total_mismatch'
  | 'category_mismatch'
  | 'unbudgeted_narrative_claim'
  | 'exceeds_award_ceiling'
  | 'below_award_floor'
  | 'indirect_cap_exceeded'
  | 'match_shortfall';
export interface BudgetNarrativeDiscrepancy {
  code: BudgetDiscrepancyCode;
  severity: 'error' | 'warning';
  sectionId: string;
  quote: string;
  expectedAmount: number | null;
  claimedAmount: number | null;
  message: string;
  citation: GrantBudgetCitation | null;
  category?: string | null;
}
export interface BudgetNarrativeAgreementResult {
  agreed: boolean;
  discrepancies: BudgetNarrativeDiscrepancy[];
}
export interface NarrativeSectionInput {
  sectionId: string;
  title?: string | null;
  kind?: string | null;
  content: string;
}
export interface CheckBudgetNarrativeAgreementInput {
  sections: NarrativeSectionInput[];
  budgetTable: GrantBudgetTable;
  amountRequested?: number | null;
  constraints?: RfpConstraintSource;
  toleranceDollars?: number;
}

export interface RlsQueryChain extends PromiseLike<{ data: DbRow[] | null; error: DbErr }> {
  select(columns: string): RlsQueryChain;
  eq(column: string, value: string | number | boolean): RlsQueryChain;
  is(column: string, value: null | boolean): RlsQueryChain;
  order(column: string, options?: { ascending?: boolean }): RlsQueryChain;
  limit(count: number): RlsQueryChain;
  upsert(values: DbRow, options?: { onConflict?: string }): RlsQueryChain;
  single(): PromiseLike<{ data: DbRow | null; error: DbErr }>;
  maybeSingle(): PromiseLike<{ data: DbRow | null; error: DbErr }>;
}

export interface RlsBudgetClient {
  from(table: string): RlsQueryChain;
}
export interface ApplicationBudgetContext {
  id: string;
  nonprofit_id: string | null;
  grant_opportunity_id: string | null;
  status: string | null;
  amount_requested: number | null;
  program_id: string | null;
  fund_id: string | null;
}
export interface OpportunityBudgetContext {
  id: string;
  title: string;
  funder_name: string;
  amount_min: number | null;
  amount_max: number | null;
  cost_sharing: boolean | null;
  solicitation_parsed: DbRow | null;
}
export interface LoadedBudgetContext {
  financeInput: ConfirmedFinanceInput;
  application: ApplicationBudgetContext | null;
  opportunity: OpportunityBudgetContext | null;
  sections: NarrativeSectionInput[];
}
export interface SaveBudgetDataTableInput {
  nonprofitId: string;
  applicationId: string;
  sectionId: string;
  budgetTable: GrantBudgetTable;
  confirmedByUser: boolean;
}
export interface SavedBudgetDataTableRecord {
  id: string;
  section_id: string;
  application_id: string;
  nonprofit_id: string;
  title: string | null;
  template_key: string | null;
  source_system: string;
  auditLogId: string;
  auditEntryHash: string;
}
export interface LoadBudgetContextParams {
  nonprofitId: string;
  applicationId?: string | null;
  unconfirmedForm990Revenue?: number | null;
  unconfirmedForm990FiscalYear?: number | null;
}
export interface GrantBudgetPort {
  loadBudgetContext(params: LoadBudgetContextParams): Promise<LoadedBudgetContext>;
  saveBudgetDataTable(input: SaveBudgetDataTableInput): Promise<SavedBudgetDataTableRecord>;
}
