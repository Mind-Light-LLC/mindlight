/**
 * Pure types, deterministic bounds, AWS BAA endpoint fence, and wire normalizer
 * for Phil's zero-egress Ephemeral Compute Sandbox (`philSandboxWorker`).
 *
 * Pure module (Edge / Deno runtime): no I/O, no network, no DB, zero em dashes.
 * Every sandbox-derived artifact stamps `requiresHumanConfirmation: true` so
 * persistence always requires editable human review and explicit confirmation.
 */

export const SANDBOX_SECRET_HEADER = 'x-mindlight-sandbox-secret' as const;

export const SANDBOX_CAPS = {
  maxPayloadBytes: 512 * 1024,
  maxRows: 10_000,
  requestTimeoutMs: 15_000,
  urlMax: 2_048,
  previewRowsMax: 50,
  tableCharsMax: 6_000,
  snippetCharsMax: 3_600,
} as const;

export type SandboxOperation =
  | 'clean_csv'
  | 'clean_donor_csv'
  | 'program_budget_table'
  | 'functional_expense_990'
  | 'grant_burn_projection';
export type FunctionalExpenseClass = 'program_services' | 'management_and_general' | 'fundraising';

export interface CleanCsvTaskInput {
  readonly operation: 'clean_csv' | 'clean_donor_csv';
  readonly label?: string;
  readonly csvText: string;
  readonly requiredColumns?: readonly string[];
  readonly amountColumns?: readonly string[];
  readonly dateColumns?: readonly string[];
  readonly emailColumns?: readonly string[];
}

export interface SandboxBudgetAllocationInput {
  readonly programId: string;
  readonly programName?: string;
  readonly grantId?: string;
  readonly restricted?: boolean;
  readonly allocatedCents: number;
}

export interface SandboxBudgetExpenseInput {
  readonly id?: string;
  readonly programId?: string;
  readonly programName?: string;
  readonly grantId?: string;
  readonly restricted?: boolean;
  readonly functionalClass: FunctionalExpenseClass;
  readonly amountCents: number;
}

export interface ProgramBudgetTaskInput {
  readonly operation: 'program_budget_table';
  readonly label?: string;
  readonly allocations: readonly SandboxBudgetAllocationInput[];
  readonly expenses: readonly SandboxBudgetExpenseInput[];
  readonly indirectRateBps?: number;
}

export interface FunctionalExpense990LineInput {
  readonly description?: string;
  readonly amountCents?: number;
  readonly amountUsd?: number | string;
  readonly functionalClass?: string;
  readonly programBps?: number;
  readonly managementBps?: number;
  readonly fundraisingBps?: number;
}

export interface FunctionalExpense990TaskInput {
  readonly operation: 'functional_expense_990';
  readonly label?: string;
  readonly values?: readonly number[];
  readonly lineItems?: readonly FunctionalExpense990LineInput[];
}

export interface GrantBurnProjectionTaskInput {
  readonly operation: 'grant_burn_projection';
  readonly label?: string;
  readonly awardCents: number;
  readonly spentCents: number;
  readonly elapsedMonths: number;
  readonly totalMonths: number;
}

export type SandboxTaskInput =
  | CleanCsvTaskInput
  | ProgramBudgetTaskInput
  | FunctionalExpense990TaskInput
  | GrantBurnProjectionTaskInput;

export interface SandboxCsvIssue {
  readonly rowNumber: number;
  readonly column: string;
  readonly code: string;
  readonly message: string;
  readonly rawValue: string;
}

export interface SandboxCleanedCsvRow {
  readonly rowNumber: number;
  readonly status: 'clean' | 'duplicate' | 'malformed';
  readonly valid: boolean;
  readonly isDuplicate: boolean;
  readonly duplicateOfRow: number | null;
  readonly rowSha256: string;
  readonly values: Readonly<Record<string, string>>;
  readonly amountCents: Readonly<Record<string, number | null>>;
}

export interface CleanCsvSandboxSummary {
  readonly totalRows: number;
  readonly cleanRows: number;
  readonly malformedRows: number;
  readonly duplicateRows: number;
  readonly issueCount: number;
  readonly amountTotalsCents: Readonly<Record<string, number>>;
}

export interface CleanCsvSandboxResult {
  readonly operation: 'clean_csv' | 'clean_donor_csv';
  readonly requiresHumanConfirmation: true;
  readonly inputSha256: string;
  readonly outputSha256: string;
  readonly headers: readonly string[];
  readonly rows: readonly SandboxCleanedCsvRow[];
  readonly normalizedCsv: string;
  readonly issues: readonly SandboxCsvIssue[];
  readonly summary: CleanCsvSandboxSummary;
}

export interface SandboxBudgetLine {
  readonly programId: string;
  readonly programName: string;
  readonly allocatedCents: number;
  readonly restrictedAllocatedCents: number;
  readonly unrestrictedAllocatedCents: number;
  readonly programServicesCents: number;
  readonly managementAndGeneralCents: number;
  readonly fundraisingCents: number;
  readonly directExpensesCents: number;
  readonly indirectCents: number;
  readonly totalCostCents: number;
  readonly restrictedSpentCents: number;
  readonly restrictedRemainingCents: number;
  readonly budgetRemainingCents: number;
}

export interface Form990FunctionalSplit {
  readonly programServicesBps: number;
  readonly managementAndGeneralBps: number;
  readonly fundraisingBps: number;
  readonly programServicesPct: string;
  readonly managementAndGeneralPct: string;
  readonly fundraisingPct: string;
}

export interface SandboxBudgetTotals extends Omit<SandboxBudgetLine, 'programId' | 'programName'> {
  readonly indirectRateBps: number;
  readonly form990FunctionalSplit: Form990FunctionalSplit;
}

export interface ProgramBudgetSandboxResult {
  readonly operation: 'program_budget_table';
  readonly requiresHumanConfirmation: true;
  readonly inputSha256: string;
  readonly outputSha256: string;
  readonly lines: readonly SandboxBudgetLine[];
  readonly totals: SandboxBudgetTotals;
  readonly markdownTable: string;
  readonly csvTable: string;
}

export interface FunctionalExpense990AllocatedItem {
  readonly description: string;
  readonly amountCents: number;
  readonly programServicesCents: number;
  readonly managementAndGeneralCents: number;
  readonly fundraisingCents: number;
}

export interface FunctionalExpense990Allocation extends Form990FunctionalSplit {
  readonly totalExpensesCents: number;
  readonly programServicesCents: number;
  readonly managementAndGeneralCents: number;
  readonly fundraisingCents: number;
}

export interface FunctionalExpense990SandboxResult {
  readonly operation: 'functional_expense_990';
  readonly requiresHumanConfirmation: true;
  readonly inputSha256: string;
  readonly outputSha256: string;
  readonly allocation: FunctionalExpense990Allocation;
  readonly items: readonly FunctionalExpense990AllocatedItem[];
}

export type GrantBurnVarianceStatus =
  'on_track' | 'overspend_risk' | 'underspend_risk' | 'exhausted';

export interface GrantBurnProjectionMetrics {
  readonly awardCents: number;
  readonly spentCents: number;
  readonly remainingAwardCents: number;
  readonly elapsedMonths: number;
  readonly totalMonths: number;
  readonly remainingMonths: number;
  readonly monthlyBurnRateCents: number;
  readonly targetSpendToDateCents: number;
  readonly projectedTotalSpendCents: number;
  readonly projectedVarianceCents: number;
  readonly scheduleVarianceCents: number;
  readonly utilizationBps: number;
  readonly scheduleElapsedBps: number;
  readonly paceVarianceBps: number;
  readonly remainingRunwayMonths: number | null;
  readonly varianceStatus: GrantBurnVarianceStatus;
}

export interface GrantBurnProjectionSandboxResult {
  readonly operation: 'grant_burn_projection';
  readonly requiresHumanConfirmation: true;
  readonly inputSha256: string;
  readonly outputSha256: string;
  readonly metrics: GrantBurnProjectionMetrics;
}

export type SandboxTaskResult =
  | CleanCsvSandboxResult
  | ProgramBudgetSandboxResult
  | FunctionalExpense990SandboxResult
  | GrantBurnProjectionSandboxResult;

export interface PhilSandboxWorkerPort {
  execute(input: SandboxTaskInput): Promise<SandboxTaskResult | null>;
  run?(input: SandboxTaskInput): Promise<SandboxTaskResult | null>;
}

export type SandboxBaaFenceErrorCode =
  | 'empty_url'
  | 'url_too_long'
  | 'invalid_url'
  | 'embedded_credentials'
  | 'insecure_protocol'
  | 'non_baa_host';

export class SandboxBaaFenceError extends Error {
  readonly code: SandboxBaaFenceErrorCode;
  constructor(code: SandboxBaaFenceErrorCode, message: string) {
    super(message);
    this.name = 'SandboxBaaFenceError';
    this.code = code;
  }
}

const BAA_HOST_SUFFIXES = ['.amazonaws.com', '.on.aws', '.internal', '.mindlight.studio'] as const;
const SHA256_RE = /^[0-9a-f]{64}$/;

export const isValidSha256Hex = (v: unknown): v is string =>
  typeof v === 'string' && SHA256_RE.test(v);

export const asSandboxRecord = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

export const asSandboxStrArray = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 64) : [];

export async function sha256HexPure(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function assertSandboxBaaEndpoint(
  rawUrl: string,
  options: { allowLocalhost?: boolean } = {},
): string {
  const trimmed = (rawUrl ?? '').trim();
  if (trimmed.length === 0) throw new SandboxBaaFenceError('empty_url', 'Sandbox URL is empty');
  if (trimmed.length > SANDBOX_CAPS.urlMax) {
    throw new SandboxBaaFenceError('url_too_long', 'Sandbox URL exceeds length cap');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new SandboxBaaFenceError('invalid_url', 'Sandbox URL is not valid');
  }
  if (parsed.username.length > 0 || parsed.password.length > 0) {
    throw new SandboxBaaFenceError('embedded_credentials', 'Sandbox URL embeds credentials');
  }
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (host === 'localhost' || host === '127.0.0.1') {
    if (options.allowLocalhost !== true) {
      throw new SandboxBaaFenceError('non_baa_host', `Refusing loopback host: ${host}`);
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new SandboxBaaFenceError('insecure_protocol', 'Loopback URL requires http(s)');
    }
    return `${parsed.origin}${parsed.pathname}${parsed.search}`;
  }
  if (!BAA_HOST_SUFFIXES.some((s) => host.endsWith(s) && host.length > s.length)) {
    throw new SandboxBaaFenceError('non_baa_host', `Refusing non-BAA sandbox host: ${host}`);
  }
  if (parsed.protocol !== 'https:') {
    throw new SandboxBaaFenceError('insecure_protocol', `BAA host ${host} requires https`);
  }
  return `${parsed.origin}${parsed.pathname}${parsed.search}`;
}

export function parseSandboxWireResult(body: Record<string, unknown>): SandboxTaskResult | null {
  if (body.ok !== true) return null;
  if (!isValidSha256Hex(body.inputSha256) || !isValidSha256Hex(body.outputSha256)) return null;
  const raw = asSandboxRecord(body.result);
  if (!raw) return null;
  if (body.operation === 'clean_csv' || body.operation === 'clean_donor_csv') {
    const summary = asSandboxRecord(raw.summary);
    if (!summary || typeof raw.normalizedCsv !== 'string') return null;
    return {
      operation: body.operation,
      requiresHumanConfirmation: true,
      inputSha256: body.inputSha256,
      outputSha256: body.outputSha256,
      headers: asSandboxStrArray(raw.headers),
      rows: (Array.isArray(raw.rows) ? raw.rows : []) as SandboxCleanedCsvRow[],
      normalizedCsv: raw.normalizedCsv.slice(0, SANDBOX_CAPS.maxPayloadBytes),
      issues: (Array.isArray(raw.issues) ? raw.issues : []) as SandboxCsvIssue[],
      summary: summary as unknown as CleanCsvSandboxSummary,
    };
  }
  if (body.operation === 'program_budget_table') {
    const totals = asSandboxRecord(raw.totals);
    if (!totals || typeof raw.markdownTable !== 'string' || typeof raw.csvTable !== 'string') {
      return null;
    }
    return {
      operation: 'program_budget_table',
      requiresHumanConfirmation: true,
      inputSha256: body.inputSha256,
      outputSha256: body.outputSha256,
      lines: (Array.isArray(raw.lines) ? raw.lines : []) as SandboxBudgetLine[],
      totals: totals as unknown as SandboxBudgetTotals,
      markdownTable: raw.markdownTable.slice(0, SANDBOX_CAPS.tableCharsMax),
      csvTable: raw.csvTable.slice(0, SANDBOX_CAPS.tableCharsMax),
    };
  }
  if (body.operation === 'functional_expense_990') {
    const allocation = asSandboxRecord(raw.allocation);
    if (!allocation || typeof allocation.totalExpensesCents !== 'number') return null;
    return {
      operation: 'functional_expense_990',
      requiresHumanConfirmation: true,
      inputSha256: body.inputSha256,
      outputSha256: body.outputSha256,
      allocation: allocation as unknown as FunctionalExpense990Allocation,
      items: (Array.isArray(raw.items) ? raw.items : []) as FunctionalExpense990AllocatedItem[],
    };
  }
  if (body.operation === 'grant_burn_projection') {
    const metrics = asSandboxRecord(raw.metrics);
    if (!metrics || typeof metrics.monthlyBurnRateCents !== 'number') return null;
    return {
      operation: 'grant_burn_projection',
      requiresHumanConfirmation: true,
      inputSha256: body.inputSha256,
      outputSha256: body.outputSha256,
      metrics: metrics as unknown as GrantBurnProjectionMetrics,
    };
  }
  return null;
}
