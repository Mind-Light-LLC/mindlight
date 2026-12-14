/**
 * Saved views for the finance ledgers, and the URL contract behind them.
 *
 * The Stripe property worth stealing is not the visual design, it is that
 * **every filter is an address**. A finance director who says "look at the
 * unreceipted spend over five hundred dollars" should be able to send that
 * sentence as a link, and the person who opens it should land on exactly that
 * screen. Today the filter lives in component state and dies on reload.
 *
 * Money In and Spending already share the list kit (`useDataList`, one header,
 * one pager, adopted in D1.4a/b). What they did not share was a way to NAME a
 * slice of the list. That is this file.
 *
 * ## One contract, two row shapes
 *
 * A gift and an expense are genuinely different objects: one has a donor and a
 * received date, the other a payee and a coded function. Forcing them into a
 * single row type would drop columns that matter to both. So the VIEW is the
 * shared abstraction rather than the row: each surface declares its own
 * predicates, and both encode into the same `?view=` / `?q=` parameters, sort
 * through the same kit, and read back the same way.
 *
 * ## Why an unknown view id falls back rather than throwing
 *
 * Links outlive code. A view removed in a later release must not turn a
 * bookmarked URL into an error page, so an unrecognised id resolves to the
 * surface's default and the caller can say so.
 */

/** The URL parameters this owns. `tab` belongs to the dashboard shell. */
export const LEDGER_VIEW_PARAM = 'view';
export const LEDGER_QUERY_PARAM = 'q';

export interface LedgerView<Row> {
  /** Stable, URL-safe, and never reused for a different meaning. */
  id: string;
  label: string;
  /** One line naming what the view holds, for a tooltip or an empty state. */
  describe: string;
  /**
   * Rows this view keeps. The default view returns true for everything rather
   * than being special-cased, so there is one code path.
   */
  match: (row: Row) => boolean;
}

/**
 * A view id that is safe in a query string and stable across releases:
 * lowercase, starts and ends alphanumeric, hyphens only between. A trailing
 * hyphen is almost always a typo and makes an ugly link.
 */
const ID_SHAPE = /^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/;

export function isValidViewId(id: string): boolean {
  return ID_SHAPE.test(id);
}

/**
 * Resolve a URL parameter to a real view.
 *
 * Returns the fallback AND says it did, because a caller that silently
 * substitutes a different list than the link asked for is lying to whoever
 * followed the link.
 */
export function resolveView<Row>(
  views: readonly LedgerView<Row>[],
  rawId: string | null | undefined,
): { view: LedgerView<Row>; requestedId: string | null; recognised: boolean } {
  const fallback = views[0];
  const requestedId = (rawId ?? '').trim() || null;

  if (!requestedId) return { view: fallback, requestedId: null, recognised: true };

  const found = views.find((v) => v.id === requestedId);
  if (found) return { view: found, requestedId, recognised: true };

  return { view: fallback, requestedId, recognised: false };
}

/** Apply a view's predicate. Kept separate so it can be tested without React. */
export function applyView<Row>(rows: readonly Row[], view: LedgerView<Row> | null): Row[] {
  if (!view) return [...rows];
  return rows.filter((row) => {
    try {
      return view.match(row);
    } catch {
      // A predicate that throws on one malformed row must not blank the list.
      // Keeping the row is the safe direction: the reader sees it and can judge.
      return true;
    }
  });
}

/**
 * The params a view + query should write. A default view and an empty query
 * write NOTHING, so the common case leaves a clean URL rather than
 * `?view=all&q=`.
 */
export function viewParams(
  viewId: string | null,
  query: string,
  defaultViewId: string,
): Record<string, string | null> {
  const trimmed = query.trim();
  return {
    [LEDGER_VIEW_PARAM]: viewId && viewId !== defaultViewId ? viewId : null,
    [LEDGER_QUERY_PARAM]: trimmed ? trimmed : null,
  };
}

// ── Surface predicates ───────────────────────────────────────────────────────
//
// Written against the loosest row shape each surface actually has, so a view
// never assumes a column the live table may not carry.

export interface SpendingRowLike {
  amount?: number | string | null;
  program_id?: string | null;
  function_type?: string | null;
  fund_type?: string | null;
  receipt_url?: string | null;
  match_kind?: string | null;
  transaction_type?: string | null;
}

const num = (v: unknown): number => {
  const n = typeof v === 'string' ? Number.parseFloat(v) : Number(v);
  return Number.isFinite(n) ? Math.abs(n) : 0;
};

/** A row nobody has coded to a program AND a function. */
const isUncoded = (r: SpendingRowLike): boolean => !r.program_id || !r.function_type;

/**
 * Spending views. `all` is first, so it is the fallback for an unknown id.
 *
 * The receipt threshold is a VIEW definition, not a policy: it names the slice
 * a reader asked for. The organisation's actual receipt policy lives with the
 * expense rules, not here.
 */
export const SPENDING_VIEWS: readonly LedgerView<SpendingRowLike>[] = [
  {
    id: 'all',
    label: 'All activity',
    describe: 'Every recorded expense, coded or not.',
    match: () => true,
  },
  {
    id: 'uncoded',
    label: 'Needs coding',
    describe: 'Expenses with no program or no functional category yet.',
    match: isUncoded,
  },
  {
    id: 'no-receipt',
    label: 'No receipt over $500',
    describe: 'Larger expenses with nothing attached to support them.',
    match: (r) => !r.receipt_url && num(r.amount) >= 500,
  },
  {
    id: 'unmatched',
    label: 'Unmatched',
    describe: 'Not yet linked to a vendor bill, an overhead line, or a request.',
    match: (r) => !r.match_kind,
  },
  {
    id: 'restricted',
    label: 'Restricted funds',
    describe: 'Spending drawn from money that carries a donor restriction.',
    match: (r) =>
      Boolean(
        r.fund_type &&
        r.fund_type.toLowerCase().includes('restricted') &&
        !r.fund_type.toLowerCase().includes('unrestricted'),
      ),
  },
];

export interface MoneyInRowLike {
  amount?: number | string | null;
  status?: string | null;
  is_noncash?: boolean | null;
  is_recurring?: boolean | null;
  fund_id?: string | null;
  program_id?: string | null;
}

/** Money In views. `all` first, same fallback rule. */
export const MONEY_IN_VIEWS: readonly LedgerView<MoneyInRowLike>[] = [
  {
    id: 'all',
    label: 'All gifts',
    describe: 'Everything recorded as arriving.',
    match: () => true,
  },
  {
    id: 'unrestricted-unknown',
    label: 'Restriction not recorded',
    describe: 'Gifts with no fund attached, so nobody has stated what they may pay for.',
    match: (r) => !r.fund_id,
  },
  {
    id: 'noncash',
    label: 'In-kind and non-cash',
    describe: 'Goods, services, stock and other gifts that were not money.',
    match: (r) => Boolean(r.is_noncash),
  },
  {
    id: 'recurring',
    label: 'Recurring',
    describe: 'Gifts that repeat on a schedule.',
    match: (r) => Boolean(r.is_recurring),
  },
  {
    id: 'unprogrammed',
    label: 'No program',
    describe: 'Gifts not yet attributed to a program.',
    match: (r) => !r.program_id,
  },
];
