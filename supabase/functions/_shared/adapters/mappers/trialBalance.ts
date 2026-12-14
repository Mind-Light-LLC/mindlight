/**
 * QuickBooks TrialBalance report -> canonical trial balance lines.
 *
 * Pure and unit-tested (tests/trial-balance-mapper.test.ts), independent of
 * transport and OAuth, so the mapping can be verified before the adapter is
 * wired to a live account. Same contract as crmMappers.ts.
 *
 * UNVERIFIED AGAINST A LIVE ACCOUNT. The field names below encode the documented
 * shape of the QuickBooks Reports API response, not a payload we have observed.
 * There has never been a connector claim on prod, so confirming this against one
 * real company file is Slice 0 of the plan and it is still open. The parser is
 * deliberately tolerant of shape drift (missing columns, nested sections,
 * absent ids) and reports what it could not read rather than guessing.
 *
 * The report shape being parsed:
 *   { Header:  { StartPeriod, EndPeriod, Currency, ReportName },
 *     Columns: { Column: [ {ColTitle,ColType}, ... ] },
 *     Rows:    { Row: [ { type:'Data', ColData:[{value,id},{value},{value}] },
 *                       { type:'Section', Rows:{Row:[...]}, Summary:{...} } ] } }
 */
import { rec, str } from './canonical.ts';

export interface TrialBalanceLine {
  /** The provider's account id. Empty when the report omitted it (see `gaps`). */
  account_external_id: string;
  account_name: string | null;
  debit: number;
  credit: number;
}

export interface TrialBalanceParse {
  period_start: string | null;
  period_end: string | null;
  currency: string | null;
  lines: TrialBalanceLine[];
  total_debit: number;
  total_credit: number;
  /** A trial balance that does not balance is not usable. Callers must check. */
  balanced: boolean;
  /**
   * What could not be read, in the same spirit as the provenance layer: a parse
   * that quietly drops rows is worse than one that says which rows it dropped.
   */
  gaps: string[];
}

/** Rounding guard for float accumulation. Anything under a cent is not a real break. */
const BALANCE_TOLERANCE = 0.005;

/**
 * Money as reported in a QuickBooks report cell.
 *
 * Differs from canonical.ts `money()` in one way that matters here: accounting
 * reports write negatives in parentheses, and `money()` strips the parens and
 * returns a positive. On a trial balance that would flip the sign of a contra
 * account and silently unbalance the statement.
 */
export function reportMoney(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v !== 'string') return 0;
  const raw = v.trim();
  if (!raw) return 0;
  const negated = /^\(.*\)$/.test(raw);
  const n = Number(raw.replace(/[()]/g, '').replace(/[^0-9.-]/g, ''));
  if (!Number.isFinite(n)) return 0;
  return negated ? -Math.abs(n) : n;
}

/** Rows nest arbitrarily deep via Section rows; collect every leaf Data row. */
function collectDataRows(node: unknown, out: Record<string, unknown>[]): void {
  const r = rec(node);
  const nested = rec(r.Rows).Row;
  if (Array.isArray(nested)) {
    for (const child of nested) collectDataRows(child, out);
  }
  // A Section row carries children AND (usually) a Summary. The Summary is a
  // subtotal of rows already collected, so including it would double-count.
  // Only leaf rows with their own ColData and no children are real lines.
  if (Array.isArray(r.ColData) && !Array.isArray(nested)) {
    out.push(r);
  }
}

function cell(row: Record<string, unknown>, index: number): Record<string, unknown> {
  const cols = Array.isArray(row.ColData) ? row.ColData : [];
  return rec(cols[index]);
}

/**
 * Parse a QuickBooks TrialBalance report payload.
 *
 * Never throws on a malformed report: a statement pipeline that dies on one odd
 * row is less useful than one that returns what it read plus a list of what it
 * could not. Callers decide whether `balanced` and `gaps` permit going further.
 */
export function parseTrialBalanceReport(raw: unknown): TrialBalanceParse {
  const report = rec(raw);
  const header = rec(report.Header);
  const gaps: string[] = [];

  const dataRows: Record<string, unknown>[] = [];
  const top = rec(report.Rows).Row;
  if (Array.isArray(top)) {
    for (const row of top) collectDataRows(row, dataRows);
  } else {
    gaps.push('The report contained no Rows array; nothing could be read from it.');
  }

  const lines: TrialBalanceLine[] = [];
  let totalDebit = 0;
  let totalCredit = 0;
  let missingIds = 0;

  for (const row of dataRows) {
    const accountCell = cell(row, 0);
    const externalId = str(accountCell.id) ?? '';
    const name = str(accountCell.value) ?? null;

    const debit = reportMoney(cell(row, 1).value);
    const credit = reportMoney(cell(row, 2).value);

    // A row with no account and no money is report furniture (spacers, blank
    // section headers), not a line. Dropping it is correct and not a gap.
    if (!externalId && !name && debit === 0 && credit === 0) continue;

    if (!externalId) missingIds += 1;

    lines.push({
      // Fall back to the account name so the line is still addressable and the
      // period-level unique key does not collapse every unidentified row onto one.
      account_external_id: externalId || (name ? `name:${name}` : `row:${lines.length}`),
      account_name: name,
      debit,
      credit,
    });

    totalDebit += debit;
    totalCredit += credit;
  }

  if (missingIds > 0) {
    gaps.push(
      `${missingIds} line(s) carried no provider account id and were keyed by account name instead. ` +
        'Those lines cannot be joined to the chart of accounts, so they will not be classified.',
    );
  }

  totalDebit = round2(totalDebit);
  totalCredit = round2(totalCredit);
  const balanced = Math.abs(totalDebit - totalCredit) < BALANCE_TOLERANCE;

  if (!balanced) {
    gaps.push(
      `The trial balance does not balance: debits ${totalDebit.toFixed(2)} against credits ` +
        `${totalCredit.toFixed(2)}, a difference of ${Math.abs(totalDebit - totalCredit).toFixed(2)}. ` +
        'No statement may be derived from it until this is resolved.',
    );
  }

  if (lines.length === 0) {
    gaps.push('The report returned no account lines for this period.');
  }

  return {
    period_start: str(header.StartPeriod) ?? null,
    period_end: str(header.EndPeriod) ?? null,
    currency: str(header.Currency) ?? null,
    lines,
    total_debit: totalDebit,
    total_credit: totalCredit,
    balanced,
    gaps,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Deterministic canonical string for hashing a parsed report.
 *
 * Two syncs of an unchanged closed period must hash identically, so the string
 * is built from sorted, rounded values only and deliberately excludes anything
 * time-varying. A changed hash on a closed period means something moved that
 * should not have.
 */
export function canonicalizeForHash(parsed: TrialBalanceParse): string {
  const rows = parsed.lines
    .map((l) => `${l.account_external_id}|${l.debit.toFixed(2)}|${l.credit.toFixed(2)}`)
    .sort();
  return [
    `period:${parsed.period_start ?? ''}..${parsed.period_end ?? ''}`,
    `currency:${parsed.currency ?? ''}`,
    ...rows,
  ].join('\n');
}
