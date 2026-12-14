/**
 * Operator overlay (`raw_data._mindlight_overlays`) and human coding preservation
 * for `financial_transactions` across QuickBooks Online syncs (`fullSync`,
 * `incrementalSync` / `scheduledSweep`) and `finance-orchestrator` pipeline writes.
 *
 * Strict Deno TypeScript. Zero `any`. Zero em dashes.
 */
import { mergeMindlightOverlays } from '../../connectorImport/custodyPolicy.ts';

export type TransactionRow = Record<string, unknown>;

export const FINANCIAL_TRANSACTION_OVERLAY_SELECT_COLS =
  'external_id, raw_data, function_type, fund_type, program_area, program_id, fund_id, grant_id, allocation_id, category, memo';

const DEFAULT_SYNC_CATEGORIES: ReadonlySet<string> = new Set(['General Expenses', 'Revenue']);
const OVERLAY_LOOKUP_BATCH_SIZE = 200;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function nonEmptyStr(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizeFunctionalCategory(value: unknown): string | null {
  const s = nonEmptyStr(value);
  if (!s) return null;
  if (/program/i.test(s)) return 'program';
  if (/manage|admin|general/i.test(s)) return 'management';
  if (/fundrais|develop/i.test(s)) return 'fundraising';
  return s;
}

/**
 * Merge existing `raw_data._mindlight_overlays` and human-coded attribution columns
 * (`function_type`, `fund_type`, `program_area`, `program_id`, `fund_id`, `grant_id`,
 * `allocation_id`, `category`, `memo`) onto incoming synced `financial_transactions`
 * rows matched by `external_id`.
 */
export function applyFinancialTransactionOverlays(
  rows: readonly TransactionRow[],
  existingRows: readonly TransactionRow[],
): TransactionRow[] {
  if (rows.length === 0 || existingRows.length === 0) {
    return [...rows];
  }

  const byExternalId = new Map<string, TransactionRow>();
  for (const existing of existingRows) {
    const key = nonEmptyStr(existing.external_id);
    if (key) byExternalId.set(key, existing);
  }
  if (byExternalId.size === 0) {
    return [...rows];
  }

  return rows.map((row) => {
    const extKey = nonEmptyStr(row.external_id);
    const ex = extKey ? byExternalId.get(extKey) : undefined;
    if (!ex) return row;

    const mergedRaw = mergeMindlightOverlays(row.raw_data, ex.raw_data);
    const ov = isRecord(mergedRaw._mindlight_overlays) ? mergedRaw._mindlight_overlays : {};

    const ovFn = normalizeFunctionalCategory(ov.functional_category ?? ov.function_type);
    const functionType =
      ovFn ?? nonEmptyStr(ex.function_type) ?? nonEmptyStr(row.function_type) ?? null;

    const ovFundType = nonEmptyStr(ov.fund_type);
    const exFundType = nonEmptyStr(ex.fund_type);
    const rowFundType = nonEmptyStr(row.fund_type);
    const fundType =
      ovFundType ??
      (exFundType && exFundType !== 'unrestricted' ? exFundType : null) ??
      rowFundType ??
      exFundType;

    const programId =
      nonEmptyStr(ov.program_id) ?? nonEmptyStr(ex.program_id) ?? nonEmptyStr(row.program_id);
    const fundId = nonEmptyStr(ov.fund_id) ?? nonEmptyStr(ex.fund_id) ?? nonEmptyStr(row.fund_id);
    const grantId =
      nonEmptyStr(ov.grant_id) ?? nonEmptyStr(ex.grant_id) ?? nonEmptyStr(row.grant_id);
    const allocationId =
      nonEmptyStr(ov.allocation_id) ??
      nonEmptyStr(ex.allocation_id) ??
      nonEmptyStr(row.allocation_id);

    const programArea =
      nonEmptyStr(ov.program_area) ?? nonEmptyStr(ex.program_area) ?? nonEmptyStr(row.program_area);

    const exCategory = nonEmptyStr(ex.category);
    const category =
      nonEmptyStr(ov.category) ??
      (exCategory && !DEFAULT_SYNC_CATEGORIES.has(exCategory) ? exCategory : null) ??
      nonEmptyStr(row.category) ??
      exCategory;

    const memo = nonEmptyStr(ov.memo) ?? nonEmptyStr(ex.memo) ?? nonEmptyStr(row.memo);

    const next: TransactionRow = {
      ...row,
      raw_data: mergedRaw,
    };

    if (functionType !== null || 'function_type' in row) {
      next.function_type = functionType;
    }
    if (fundType !== null || 'fund_type' in row) {
      next.fund_type = fundType;
    }
    if (programArea !== null) {
      next.program_area = programArea;
    }
    if (programId !== null) {
      next.program_id = programId;
    }
    if (fundId !== null) {
      next.fund_id = fundId;
    }
    if (grantId !== null) {
      next.grant_id = grantId;
    }
    if (allocationId !== null) {
      next.allocation_id = allocationId;
    }
    if (category !== null || 'category' in row) {
      next.category = category;
    }
    if (memo !== null) {
      next.memo = memo;
    }

    return next;
  });
}

interface OverlaySelectChain {
  eq(column: string, value: string): OverlaySelectChain;
  in(column: string, values: readonly string[]): PromiseLike<{ data: unknown; error: unknown }>;
}

function readDbErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (isRecord(error) && typeof error.message === 'string' && error.message.trim()) {
    return error.message.trim();
  }
  return String(error);
}

/**
 * Load existing `financial_transactions` rows by `(nonprofit_id, source, external_id)`
 * in bounded chunks before an upsert so human coding and `_mindlight_overlays` survive.
 *
 * Minimal unit-test stubs that omit `.select()` on `from('financial_transactions')`
 * resolve to `[]`; real PostgREST errors throw so a failed lookup never silently
 * overwrites human-coded columns.
 */
export async function loadExistingFinancialTransactionOverlays(
  supabaseClient: unknown,
  input: {
    nonprofitId: string;
    source: string;
    externalIds: readonly string[];
  },
): Promise<TransactionRow[]> {
  const uniqueIds = Array.from(
    new Set(input.externalIds.map((id) => id.trim()).filter((id) => id.length > 0)),
  );
  if (uniqueIds.length === 0 || !input.nonprofitId || !input.source) {
    return [];
  }
  if (!isRecord(supabaseClient) || typeof supabaseClient.from !== 'function') {
    return [];
  }

  const out: TransactionRow[] = [];
  for (let offset = 0; offset < uniqueIds.length; offset += OVERLAY_LOOKUP_BATCH_SIZE) {
    const chunk = uniqueIds.slice(offset, offset + OVERLAY_LOOKUP_BATCH_SIZE);
    const table = (supabaseClient.from as (name: string) => unknown)('financial_transactions');
    if (!isRecord(table) || typeof table.select !== 'function') {
      return [];
    }
    const selected = (table.select as (cols: string) => unknown)(
      FINANCIAL_TRANSACTION_OVERLAY_SELECT_COLS,
    );
    if (
      !isRecord(selected) ||
      typeof selected.eq !== 'function' ||
      typeof selected.in !== 'function'
    ) {
      return [];
    }
    const query = (selected as unknown as OverlaySelectChain)
      .eq('nonprofit_id', input.nonprofitId)
      .eq('source', input.source);
    if (!isRecord(query) || typeof query.in !== 'function') {
      return [];
    }
    const { data, error } = await query.in('external_id', chunk);
    if (error) {
      throw new Error(
        `QuickBooks financial_transactions overlay lookup failed: ${readDbErrorMessage(error)}`,
      );
    }
    if (Array.isArray(data)) {
      for (const item of data) {
        if (isRecord(item)) out.push(item);
      }
    }
  }
  return out;
}
