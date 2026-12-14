/**
 * Pure readers for grant review checks (Edge / Deno runtime): the saved budget
 * table into labelled lines, the funder's parsed solicitation, and money text.
 * Split from grantReviewChecks.ts to keep both under the modularity cap.
 *
 * The budget section editor (`FinancialSectionEditor`) saves rows as
 * `{ id, category, amount_cents, notes }`, each cell `{ raw: string }`, with
 * `amount_cents` an integer count of cents. Older free-form tables use a dollar
 * amount column; both read here.
 *
 * Product facts only, no model fact. No I/O, no `any`, no em dashes.
 */

import type { GrantReviewRow } from './grantReview.io.ts';

export type Rec = Record<string, unknown>;
export type LineKind = 'direct' | 'indirect' | 'match' | 'total';
export interface BudgetLine {
  /** The row's own id (the budget editor stores one per line), or null. */
  id: string | null;
  label: string;
  /** Dollars. */
  amount: number;
  kind: LineKind;
}

export const rec = (v: unknown): Rec | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : null;
export const str = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v.trim() : null;
export function num(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  const s = typeof v === 'string' ? v.replace(/[$,\s%]/g, '') : '';
  return /^-?\d+(?:\.\d+)?$/.test(s) ? Number(s) : null;
}
export const firstNum = (r: Rec | null, ...keys: string[]): number | null =>
  keys.map((k) => num(r?.[k])).find((n) => n !== null) ?? null;

const CENTS_KEY = 'amount_cents';
// prettier-ignore
const AMOUNT_KEY_RE = /^(?:requested|grant_requested|amount_requested|requested_amount|amount|amount_cents)$/i;
const LABEL_KEY_RE = /^(?:label|line|line_item|item|category|description|name)$/i;
const INDIRECT_RE = /indirect|overhead|f\s*&\s*a\b|facilities and admin/i;
const MATCH_RE = /match|in[\s_-]?kind|cost[\s_-]?share/i;
const TOTAL_RE = /^(?:grand\s+)?total\b/i;
const MODEL_LINES_MAX = 20;

/** A cell as text: the grid stores `{ raw }`, older rows a bare value. */
export function cellText(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'string') return str(value);
  const r = rec(value);
  return r ? cellText(r.raw ?? r.value) : null;
}

/**
 * Dollars from an amount cell. `amount_cents` holds an integer count of cents;
 * a value carrying a decimal point or currency punctuation was typed as dollars
 * (the same rule as the editor's own reader, `budgetModel.readBudgetLine`).
 */
function cellDollars(cell: unknown, isCents: boolean): number | null {
  const t = cellText(cell);
  const n = t === null ? null : num(t);
  if (t === null || n === null) return null;
  return isCents && !/[.,$]/.test(t) ? Math.round(n) / 100 : n;
}

function lineKind(label: string): LineKind {
  if (TOTAL_RE.test(label)) return 'total';
  if (INDIRECT_RE.test(label)) return 'indirect';
  return MATCH_RE.test(label) ? 'match' : 'direct';
}

/** Read the saved table into labelled lines. Empty when no amount column exists. */
export function parseBudgetLines(columns: unknown, rows: unknown): BudgetLine[] {
  const cols = (Array.isArray(columns) ? columns : []).map(rec).filter((c): c is Rec => !!c);
  const keys = cols.map((c) => str(c.key) ?? '');
  const amountKey =
    keys.find((k) => AMOUNT_KEY_RE.test(k)) ??
    keys.find((k, i) => cols[i]?.type === 'currency' && !MATCH_RE.test(k));
  if (!amountKey) return [];
  const labelKey = keys.find((k) => LABEL_KEY_RE.test(k)) ?? keys.find((k) => k !== amountKey);
  const out: BudgetLine[] = [];
  for (const raw of Array.isArray(rows) ? rows : []) {
    const row = rec(raw);
    const amount = row ? cellDollars(row[amountKey], amountKey === CENTS_KEY) : null;
    if (!row || amount === null) continue;
    const label = (labelKey ? cellText(row[labelKey]) : null) ?? 'Line';
    out.push({ id: cellText(row.id), label, amount, kind: lineKind(label) });
  }
  return out;
}

/**
 * Model-facing only (never shown): the budget table id and each line's id and
 * current cents, so a staged fix (`grant_budget_rebalance`) names real lines and
 * the amounts it read. Empty when no line carries an id.
 */
export function budgetLinesModelText(tableId: string, lines: readonly BudgetLine[]): string {
  const rows = lines.filter((l) => l.id && l.kind !== 'total').slice(0, MODEL_LINES_MAX);
  if (rows.length === 0) return '';
  const body = rows.map((l) => `- line ${l.id}: ${l.label}, ${Math.round(l.amount * 100)} cents`);
  return [`Budget table ${tableId} (the budget id for a fix), lines and cents now:`, ...body].join(
    '\n',
  );
}

/** "$45,000" or "$45,000.50". */
export function money(value: number): string {
  const cents = Math.round(value * 100) % 100 !== 0;
  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function pct(value: number): string {
  return `${Math.round(value * 10) / 10}%`;
}

/** The parsed solicitation and its `rfp_intake` record, when present. */
export function solicitation(row: GrantReviewRow): { rfp: Rec | null; sol: Rec | null } {
  const sol = rec(row.solicitationParsed);
  return { sol, rfp: rec(sol?.rfp_intake) ?? sol };
}
