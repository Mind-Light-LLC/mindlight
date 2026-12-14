/**
 * Expand a QuickBooks expense document into ONE ROW PER LINE.
 *
 * Slice 1 of the mapping plan. Two defects are fixed together here because they
 * are the same defect seen from two sides:
 *
 * 1. The document was stored as a single row at `TotalAmt`, so a purchase split
 *    across program and admin accounts collapsed into one amount.
 * 2. `classifyLines` returned on the FIRST line whose account was known and
 *    applied that classification to the whole document. So a 70/30 program/admin
 *    purchase became 100% program. That is worse than unclassified: it is
 *    confidently wrong, it still balances, and nothing flags it.
 *
 * And the dimension nonprofits actually use was being thrown away. `ClassRef` is
 * where a nonprofit QuickBooks file records the program or fund a line belongs
 * to; `DepartmentRef` records the location or branch. We already fetch both and
 * never read either.
 *
 * PURE. No I/O, no provider client, no `any` leaking outward.
 */

export interface AccountClassification {
  functionType?: string | null;
  fundType?: string | null;
}

export type AccountClassificationMap = Map<string, AccountClassification>;

/** The subset of a QuickBooks line this mapper understands. */
export interface QboLine {
  Id?: string;
  Amount?: number | string;
  Description?: string;
  DetailType?: string;
  AccountBasedExpenseLineDetail?: {
    AccountRef?: { value?: string; name?: string };
    ClassRef?: { value?: string; name?: string };
  };
  JournalEntryLineDetail?: {
    AccountRef?: { value?: string; name?: string };
    ClassRef?: { value?: string; name?: string };
  };
  [k: string]: unknown;
}

export interface ExpandedLine {
  /** Stable per line, so a re-sync updates rather than duplicates. */
  lineSuffix: string;
  /** Positive magnitude; the caller applies the expense sign. */
  amount: number;
  description: string | null;
  accountId: string | null;
  accountName: string | null;
  /** ClassRef: the program / fund dimension. */
  className: string | null;
  classId: string | null;
  functionType: string | null;
  fundType: string | null;
}

const detail = (line: QboLine) =>
  line.AccountBasedExpenseLineDetail ?? line.JournalEntryLineDetail ?? undefined;

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number.parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : 0;
};

/** Lines that carry an account and a non-zero amount. Subtotals and text lines have neither. */
export function usableLines(lines: readonly QboLine[] | null | undefined): QboLine[] {
  return (lines ?? []).filter((l) => {
    const d = detail(l);
    return Boolean(d?.AccountRef?.value) && num(l.Amount) !== 0;
  });
}

/**
 * Expand into per-line rows.
 *
 * Returns an EMPTY array when the document has no usable lines, so the caller
 * keeps its single-row fallback rather than dropping the transaction. Losing a
 * document entirely would be a far worse failure than storing it unsplit.
 */
export function expandExpenseLines(
  lines: readonly QboLine[] | null | undefined,
  accountMap: AccountClassificationMap = new Map(),
): ExpandedLine[] {
  const usable = usableLines(lines);
  if (usable.length === 0) return [];

  return usable.map((line, index) => {
    const d = detail(line);
    const accountId = d?.AccountRef?.value ?? null;
    // Each line is classified from ITS OWN account. This is the whole fix.
    const cls = accountId ? accountMap.get(accountId) : undefined;

    return {
      // Prefer QuickBooks' own line id; fall back to position so the suffix is
      // still stable for a document whose lines are unnumbered.
      lineSuffix: line.Id ? `l${line.Id}` : `i${index}`,
      amount: Math.abs(num(line.Amount)),
      description: line.Description?.trim() || null,
      accountId,
      accountName: d?.AccountRef?.name ?? null,
      className: d?.ClassRef?.name ?? null,
      classId: d?.ClassRef?.value ?? null,
      functionType: cls?.functionType ?? null,
      fundType: cls?.fundType ?? null,
    };
  });
}

/**
 * Do the expanded lines account for the document total?
 *
 * A document whose lines do not reconcile to `TotalAmt` (discounts, taxes,
 * negative adjustments we do not model) must NOT be split, or the ledger would
 * silently disagree with the books by the difference. Half a cent of tolerance,
 * matching the fiscal-period close check.
 */
export function linesReconcile(lines: readonly ExpandedLine[], totalAmt: unknown): boolean {
  const total = Math.abs(num(totalAmt));
  if (total === 0) return false;
  const sum = lines.reduce((acc, l) => acc + l.amount, 0);
  return Math.abs(sum - total) < 0.005;
}
