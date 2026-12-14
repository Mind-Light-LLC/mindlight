/**
 * Governed `org_financial_snapshot_stage` handler (`MN-09`, `RC-06`).
 *
 * Writes an approved CPA audited financial statement, IRS Form 990, or
 * board-approved budget snapshot to `public.org_assertions` under
 * `entityDomain: 'financials'`, `fieldKey: 'financial_statement_fy<YYYY>'`,
 * with mandatory quote and source location provenance.
 *
 * Runs client-side only after human approval; fail-closed via `@api`.
 * No `any`, no dashes in prose.
 */

import { orgAssertionsApi } from '../../orgAssertions';
import type { AssistantActionHandler, AssistantActionResult } from '../../assistantActionsTypes';
import { handleFundUpsert } from './financeFundUpsert';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SOURCE_KINDS = new Set(['audited_financials', 'form_990', 'board_budget']);

const SOURCE_LABELS: Readonly<Record<string, string>> = {
  audited_financials: 'Audited Financials',
  form_990: 'IRS Form 990',
  board_budget: 'Board-Approved Budget',
};

function fail(message: string): AssistantActionResult {
  return { success: false, data: null, message };
}

function cleanString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function errorReason(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg.trim();
  }
  return fallback;
}

function fmtDollars(value: number): string {
  const sign = value < 0 ? '-' : '';
  return `${sign}$${Math.round(Math.abs(value)).toLocaleString('en-US')}`;
}

interface MoneyParseResult {
  ok: boolean;
  value: number | null;
  errorMessage?: string;
}

function readOptionalMoney(
  payload: Record<string, unknown>,
  key: string,
  nonNegative: boolean,
): MoneyParseResult {
  const raw = payload[key];
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: null };
  }
  const num = typeof raw === 'string' ? Number(raw) : raw;
  if (typeof num !== 'number' || !Number.isFinite(num)) {
    return { ok: false, value: null, errorMessage: `${key} must be a valid dollar number.` };
  }
  if (nonNegative && num < 0) {
    return { ok: false, value: null, errorMessage: `${key} cannot be negative.` };
  }
  return { ok: true, value: Math.round(num * 100) / 100 };
}

function isValidIsoCalendarDate(iso: string): boolean {
  if (!ISO_DATE.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export async function handleOrgFinancialSnapshotStage(
  payload: Record<string, unknown>,
  nonprofitId: string,
): Promise<AssistantActionResult> {
  const orgId = cleanString(nonprofitId);
  if (!orgId) return fail('An active organization is required.');

  const rawYear =
    typeof payload.fiscal_year === 'string' ? Number(payload.fiscal_year) : payload.fiscal_year;
  if (
    typeof rawYear !== 'number' ||
    !Number.isInteger(rawYear) ||
    rawYear < 1990 ||
    rawYear > 2100
  ) {
    return fail('fiscal_year must be a four-digit integer between 1990 and 2100.');
  }
  const fiscalYear = rawYear;

  const asOfDate = cleanString(payload.as_of_date);
  if (!asOfDate || !isValidIsoCalendarDate(asOfDate)) {
    return fail('as_of_date must be a valid calendar date formatted as YYYY-MM-DD.');
  }

  const sourceKind = cleanString(payload.source_kind);
  if (!sourceKind || !SOURCE_KINDS.has(sourceKind)) {
    return fail('source_kind must be audited_financials, form_990, or board_budget.');
  }

  const evidenceQuote = cleanString(payload.evidence_quote);
  if (!evidenceQuote) {
    return fail(
      'evidence_quote is required so every reported figure carries verifiable provenance.',
    );
  }
  const sourceLocation = cleanString(payload.source_location);
  if (!sourceLocation) {
    return fail('source_location is required (for example, page or statement line).');
  }

  const revParsed = readOptionalMoney(payload, 'total_revenue', false);
  if (!revParsed.ok) return fail(revParsed.errorMessage ?? 'Invalid total_revenue.');
  if (revParsed.value === null) {
    return fail('total_revenue is required when staging a financial statement snapshot.');
  }
  const totalRevenue = revParsed.value;

  const nonNegativeKeys = [
    'total_expenses',
    'program_expenses',
    'management_general_expenses',
    'fundraising_expenses',
    'cash_and_equivalents',
    'contracts_receivable_net',
    'total_assets',
    'total_liabilities',
  ] as const;
  const signedKeys = [
    'net_assets_without_restrictions',
    'net_assets_with_restrictions',
    'total_net_assets',
  ] as const;

  const numericValues: Record<string, number | null> = {};
  for (const key of nonNegativeKeys) {
    const res = readOptionalMoney(payload, key, true);
    if (!res.ok) return fail(res.errorMessage ?? `Invalid ${key}.`);
    numericValues[key] = res.value;
  }
  for (const key of signedKeys) {
    const res = readOptionalMoney(payload, key, false);
    if (!res.ok) return fail(res.errorMessage ?? `Invalid ${key}.`);
    numericValues[key] = res.value;
  }

  if (
    numericValues.total_expenses === null &&
    numericValues.program_expenses !== null &&
    numericValues.management_general_expenses !== null &&
    numericValues.fundraising_expenses !== null
  ) {
    numericValues.total_expenses =
      Math.round(
        (numericValues.program_expenses +
          numericValues.management_general_expenses +
          numericValues.fundraising_expenses) *
          100,
      ) / 100;
  }

  if (
    numericValues.total_net_assets === null &&
    numericValues.net_assets_without_restrictions !== null &&
    numericValues.net_assets_with_restrictions !== null
  ) {
    numericValues.total_net_assets =
      Math.round(
        (numericValues.net_assets_without_restrictions +
          numericValues.net_assets_with_restrictions) *
          100,
      ) / 100;
  }

  const auditorOrPreparer = cleanString(payload.auditor_or_preparer);
  const workspaceFileId = cleanString(payload.workspace_file_id);

  const snapshotFields: Record<string, unknown> = {
    fiscal_year: fiscalYear,
    as_of_date: asOfDate,
    source_kind: sourceKind,
    auditor_or_preparer: auditorOrPreparer,
    total_revenue: totalRevenue,
    total_expenses: numericValues.total_expenses,
    program_expenses: numericValues.program_expenses,
    management_general_expenses: numericValues.management_general_expenses,
    fundraising_expenses: numericValues.fundraising_expenses,
    cash_and_equivalents: numericValues.cash_and_equivalents,
    contracts_receivable_net: numericValues.contracts_receivable_net,
    total_assets: numericValues.total_assets,
    total_liabilities: numericValues.total_liabilities,
    net_assets_without_restrictions: numericValues.net_assets_without_restrictions,
    net_assets_with_restrictions: numericValues.net_assets_with_restrictions,
    total_net_assets: numericValues.total_net_assets,
    evidence_quote: evidenceQuote,
    source_location: sourceLocation,
    workspace_file_id: workspaceFileId,
  };

  const factRes = await orgAssertionsApi.recordFact({
    nonprofitId: orgId,
    entityDomain: 'financials',
    fieldKey: `financial_statement_fy${fiscalYear}`,
    valueScalar: String(totalRevenue),
    valueStructured: snapshotFields,
    validFrom: asOfDate,
    sourceRecordId: workspaceFileId,
    supersessionReason: 'subsequent_filing',
  });

  if (factRes.error || !factRes.data) {
    return fail(
      `Could not record FY${fiscalYear} financial statement snapshot: ${errorReason(factRes.error, 'assertion refused')}. Nothing changed.`,
    );
  }

  const label = SOURCE_LABELS[sourceKind] ?? sourceKind;
  return {
    success: true,
    data: factRes.data,
    message: `Recorded **FY${fiscalYear} ${label}** snapshot (as of ${asOfDate}, revenue ${fmtDollars(totalRevenue)}) with provenance from ${sourceLocation}.`,
  };
}

export const financeDocStagingHandlers: Record<string, AssistantActionHandler> = {
  fund_upsert: handleFundUpsert,
  org_financial_snapshot_stage: handleOrgFinancialSnapshotStage,
};
