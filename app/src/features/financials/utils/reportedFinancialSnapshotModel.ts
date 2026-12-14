/**
 * Pure model for Reported Financial Statement Snapshots stored in
 * `public.org_assertions` (`entity_domain = 'financials'`, `field_key = 'financial_statement_fy*'`).
 *
 * Powers the provenance-badged Reported Financial Snapshot surface on Finances
 * when live QuickBooks / trial_balance_lines feeds are empty.
 * No I/O, no `any`, no dashes in prose.
 */

import type { OrgAssertionRow } from '@api';

export type FinancialSnapshotSourceKind = 'audited_financials' | 'form_990' | 'board_budget';

export interface FunctionalExpenseSplit {
  programAmount: number;
  managementGeneralAmount: number;
  fundraisingAmount: number;
  basisTotal: number;
  programPct: number;
  managementGeneralPct: number;
  fundraisingPct: number;
}

export interface ReportedFinancialSnapshot {
  assertionId: string;
  fieldKey: string;
  fiscalYear: number;
  asOfDate: string;
  asOfLabel: string;
  sourceKind: FinancialSnapshotSourceKind;
  sourceKindLabel: string;
  headerBadge: string;
  auditorOrPreparer: string | null;
  totalRevenue: number;
  totalExpenses: number | null;
  programExpenses: number | null;
  managementGeneralExpenses: number | null;
  fundraisingExpenses: number | null;
  cashAndEquivalents: number | null;
  contractsReceivableNet: number | null;
  totalAssets: number | null;
  totalLiabilities: number | null;
  netAssetsWithoutRestrictions: number | null;
  netAssetsWithRestrictions: number | null;
  totalNetAssets: number | null;
  functionalSplit: FunctionalExpenseSplit | null;
  evidenceQuote: string | null;
  sourceLocation: string | null;
  workspaceFileId: string | null;
  recordedAt: string;
}

const FIELD_KEY_RE = /^financial_statement_fy(\d{4})$/i;

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const SOURCE_KIND_LABELS: Readonly<Record<FinancialSnapshotSourceKind, string>> = {
  audited_financials: 'Audited Financials',
  form_990: 'IRS Form 990',
  board_budget: 'Board-Approved Budget',
};

function cleanText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function readNum(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
}

export function formatSnapshotAsOfDate(rawDate: string): string {
  const iso = rawDate.trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return rawDate.trim() || 'Date unrecorded';
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthLabel = MONTHS_SHORT[monthIdx];
  if (!monthLabel || day < 1 || day > 31) return iso;
  return `${monthLabel} ${day}, ${year}`;
}

function normalizeSourceKind(raw: unknown): FinancialSnapshotSourceKind {
  if (raw === 'form_990' || raw === 'board_budget' || raw === 'audited_financials') {
    return raw;
  }
  return 'audited_financials';
}

function computeFunctionalSplit(
  program: number | null,
  mgmt: number | null,
  fundraising: number | null,
  totalExpenses: number | null,
): FunctionalExpenseSplit | null {
  if (program === null && mgmt === null && fundraising === null) return null;
  const p = Math.max(0, program ?? 0);
  const m = Math.max(0, mgmt ?? 0);
  const f = Math.max(0, fundraising ?? 0);
  const sumParts = p + m + f;
  const basis = sumParts > 0 ? sumParts : totalExpenses && totalExpenses > 0 ? totalExpenses : 0;
  if (basis <= 0) return null;
  const round1 = (val: number) => Math.round((val / basis) * 1000) / 10;
  return {
    programAmount: p,
    managementGeneralAmount: m,
    fundraisingAmount: f,
    basisTotal: basis,
    programPct: round1(p),
    managementGeneralPct: round1(m),
    fundraisingPct: round1(f),
  };
}

export function extractReportedFinancialSnapshots(
  rows: readonly OrgAssertionRow[],
): ReportedFinancialSnapshot[] {
  const byYear = new Map<number, ReportedFinancialSnapshot>();

  for (const row of rows) {
    if (!row || row.valid_to !== null || row.superseded_by !== null) continue;
    if (row.entity_domain && row.entity_domain !== 'financials') continue;
    const match = FIELD_KEY_RE.exec(row.field_key ?? '');
    if (!match) continue;

    const structured =
      row.value_structured && typeof row.value_structured === 'object' ? row.value_structured : {};
    const fyRaw = readNum(structured.fiscal_year) ?? Number(match[1]);
    if (!Number.isInteger(fyRaw) || fyRaw < 1900 || fyRaw > 2100) continue;

    const totalRevenue = readNum(structured.total_revenue) ?? readNum(row.value_scalar);
    if (totalRevenue === null) continue;

    const asOfDate =
      cleanText(structured.as_of_date) ??
      (typeof row.valid_from === 'string' && row.valid_from.length >= 10
        ? row.valid_from.slice(0, 10)
        : `${fyRaw}-12-31`);
    const asOfLabel = formatSnapshotAsOfDate(asOfDate);
    const sourceKind = normalizeSourceKind(structured.source_kind);
    const sourceKindLabel = SOURCE_KIND_LABELS[sourceKind];

    const totalExpenses = readNum(structured.total_expenses);
    const programExpenses = readNum(structured.program_expenses);
    const managementGeneralExpenses = readNum(structured.management_general_expenses);
    const fundraisingExpenses = readNum(structured.fundraising_expenses);
    const netWithout = readNum(structured.net_assets_without_restrictions);
    const netWith = readNum(structured.net_assets_with_restrictions);
    const totalNetAssets =
      readNum(structured.total_net_assets) ??
      (netWithout !== null && netWith !== null ? netWithout + netWith : null);

    const candidate: ReportedFinancialSnapshot = {
      assertionId: row.id,
      fieldKey: row.field_key,
      fiscalYear: fyRaw,
      asOfDate,
      asOfLabel,
      sourceKind,
      sourceKindLabel,
      headerBadge: `As of ${asOfLabel} · ${sourceKindLabel}`,
      auditorOrPreparer: cleanText(structured.auditor_or_preparer),
      totalRevenue,
      totalExpenses,
      programExpenses,
      managementGeneralExpenses,
      fundraisingExpenses,
      cashAndEquivalents: readNum(structured.cash_and_equivalents),
      contractsReceivableNet: readNum(structured.contracts_receivable_net),
      totalAssets: readNum(structured.total_assets),
      totalLiabilities: readNum(structured.total_liabilities),
      netAssetsWithoutRestrictions: netWithout,
      netAssetsWithRestrictions: netWith,
      totalNetAssets,
      functionalSplit: computeFunctionalSplit(
        programExpenses,
        managementGeneralExpenses,
        fundraisingExpenses,
        totalExpenses,
      ),
      evidenceQuote:
        cleanText(structured.evidence_quote) ?? cleanText(row.source_record_id ? null : null),
      sourceLocation: cleanText(structured.source_location),
      workspaceFileId: cleanText(structured.workspace_file_id) ?? cleanText(row.source_record_id),
      recordedAt: row.recorded_at ?? '',
    };

    const existing = byYear.get(fyRaw);
    if (!existing || candidate.recordedAt > existing.recordedAt) {
      byYear.set(fyRaw, candidate);
    }
  }

  return [...byYear.values()].sort((a, b) => b.fiscalYear - a.fiscalYear);
}
