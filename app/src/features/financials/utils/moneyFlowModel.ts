/**
 * The Overview money flow: where each dollar came from, what it was allowed to
 * do, and where it went.
 *
 * This replaces the four door cards (2026-09-02, Dishant's ruling). The cards
 * answered four questions on four surfaces and never showed money arriving and
 * money leaving in the same frame, which is the one thing a director opens
 * Finance to find out.
 *
 * Three columns: SOURCES -> FUNDS -> USES. The middle column is the
 * nonprofit-specific one and the reason a general ledger tool cannot draw this:
 * money does not simply arrive and leave, it arrives CARRYING A RESTRICTION
 * that governs what it may be spent on.
 *
 * ## The conservation rule, and the two synthetic nodes that keep it
 *
 * A period's inflow does not equal its outflow, and pretending otherwise is how
 * a chart starts lying. Rather than scale the two halves independently (which
 * makes a ribbon's width mean something different on each side of the page),
 * the imbalance is absorbed by two synthetic nodes:
 *
 *   `held`           a fund took in more than it spent. The remainder is a USE:
 *                    it is still sitting there, which is a real answer.
 *   `prior-balance`  a fund spent more than it took in. The difference came
 *                    from money banked earlier, so it enters as a SOURCE.
 *
 * With those, every fund's inflow equals its outflow EXACTLY, one scale governs
 * the whole diagram, and a ribbon's thickness means the same thing everywhere.
 * `moneyFlowLayout` and its tests hold that invariant.
 *
 * ## What this deliberately does not do
 *
 * It does not attribute a specific source dollar to a specific expense. Money
 * is fungible inside a restriction class and the product has no allocation that
 * would support the claim. Ribbons cross the middle column, never the whole
 * page: source -> fund is read off each gift's own restriction, fund -> use off
 * each expense's own `fund_type` and `function_type`. Both are row facts.
 */

/**
 * Restriction classes, in the fixed order they stack in the middle column.
 *
 * `unknown` is load-bearing and not a fallback of convenience. `donations` has
 * NO restriction column: it carries `fund_id` into `nonprofit_funds`, and a
 * gift recorded without a fund is money whose permissions nobody has stated.
 * Bucketing those into `unrestricted` would assert the org may spend them on
 * anything, which is the single most expensive thing this diagram could get
 * wrong. DR-006: unknown is never rendered as a known value.
 */
export const RESTRICTION_ORDER = [
  'unrestricted',
  'restricted',
  'board_designated',
  'unknown',
] as const;
export type RestrictionKey = (typeof RESTRICTION_ORDER)[number];

/** Functional expense classes, in the fixed order they stack on the right. */
export const FUNCTION_ORDER = ['program', 'management', 'fundraising', 'unclassified'] as const;
export type FunctionKey = (typeof FUNCTION_ORDER)[number];

export type ColumnKey = 'sources' | 'funds' | 'uses';

export const PRIOR_BALANCE_KEY = 'prior-balance';
export const HELD_KEY = 'held';

const RESTRICTION_LABEL: Record<RestrictionKey, string> = {
  unrestricted: 'Unrestricted',
  restricted: 'Donor restricted',
  board_designated: 'Board designated',
  unknown: 'Restriction not recorded',
};

const FUNCTION_LABEL: Record<FunctionKey, string> = {
  program: 'Programs',
  management: 'Management',
  fundraising: 'Fundraising',
  unclassified: 'Not yet coded',
};

/** One gift or deposit, already classified by channel and by restriction. */
export interface MoneyFlowInflow {
  /** Stable channel id. Drives colour, so it must not change with rank. */
  channelKey: string;
  channelLabel: string;
  restriction: RestrictionKey;
  amountUsd: number;
}

/** One expense, with the fund it drew from and the function it served. */
export interface MoneyFlowOutflow {
  restriction: RestrictionKey;
  fn: FunctionKey;
  amountUsd: number;
}

export interface MoneyFlowInput {
  inflows: readonly MoneyFlowInflow[];
  outflows: readonly MoneyFlowOutflow[];
  /**
   * Whether anything was actually read. False means nobody looked, which is
   * `not-connected`, NOT `empty`. Collapsing the two tells an organisation it
   * has no money when the truth is that no source is wired. DR-006.
   */
  balancesKnown: boolean;
  /** A read was attempted and failed. Distinct from both of the above. */
  readFailed?: boolean;
}

export interface FlowNode {
  key: string;
  label: string;
  amountUsd: number;
  column: ColumnKey;
  /** `held` and `prior-balance`. They carry a neutral, never a category hue. */
  synthetic: boolean;
}

export interface FlowLink {
  fromKey: string;
  toKey: string;
  amountUsd: number;
}

export type MoneyFlowState = 'ready' | 'empty' | 'not-connected' | 'error';

export interface MoneyFlowModel {
  state: MoneyFlowState;
  sources: FlowNode[];
  funds: FlowNode[];
  uses: FlowNode[];
  links: FlowLink[];
  totals: {
    inUsd: number;
    outUsd: number;
    heldUsd: number;
    priorBalanceUsd: number;
  };
}

/** Money below this is rounding, not a band anybody can see or click. */
const EPSILON_USD = 0.005;

/**
 * Composite-key separator. A NUL byte rather than a space, because
 * `channelKey` is caller-supplied and a channel called "donor advised fund"
 * would otherwise split into the wrong pair.
 */
const SEP = '\u0000';

const clean = (n: number): number => (Number.isFinite(n) && n > 0 ? n : 0);

const emptyModel = (state: MoneyFlowState): MoneyFlowModel => ({
  state,
  sources: [],
  funds: [],
  uses: [],
  links: [],
  totals: { inUsd: 0, outUsd: 0, heldUsd: 0, priorBalanceUsd: 0 },
});

/** Sum values into a map keyed by a composite string. */
function tally<T>(rows: readonly T[], keyOf: (row: T) => string, amountOf: (row: T) => number) {
  const out = new Map<string, number>();
  for (const row of rows) {
    const amount = clean(amountOf(row));
    if (amount <= EPSILON_USD) continue;
    out.set(keyOf(row), (out.get(keyOf(row)) ?? 0) + amount);
  }
  return out;
}

export function buildMoneyFlow(input: MoneyFlowInput): MoneyFlowModel {
  if (input.readFailed) return emptyModel('error');

  const inflows = input.inflows ?? [];
  const outflows = input.outflows ?? [];

  // Source -> fund, keyed by the pair, because one channel can land in more
  // than one restriction (an individual gift may be restricted or not).
  const inPairs = tally(
    inflows,
    (r) => `${r.channelKey}${SEP}${r.restriction}`,
    (r) => r.amountUsd,
  );
  const outPairs = tally(
    outflows,
    (r) => `${r.restriction}${SEP}${r.fn}`,
    (r) => r.amountUsd,
  );

  if (inPairs.size === 0 && outPairs.size === 0) {
    return emptyModel(input.balancesKnown ? 'empty' : 'not-connected');
  }

  const channelLabels = new Map<string, string>();
  for (const row of inflows) {
    if (!channelLabels.has(row.channelKey)) channelLabels.set(row.channelKey, row.channelLabel);
  }

  const sourceTotals = new Map<string, number>();
  const fundIn = new Map<RestrictionKey, number>();
  const links: FlowLink[] = [];

  for (const [pair, amount] of inPairs) {
    const [channelKey, restriction] = pair.split(SEP) as [string, RestrictionKey];
    sourceTotals.set(channelKey, (sourceTotals.get(channelKey) ?? 0) + amount);
    fundIn.set(restriction, (fundIn.get(restriction) ?? 0) + amount);
    links.push({ fromKey: channelKey, toKey: restriction, amountUsd: amount });
  }

  const useTotals = new Map<string, number>();
  const fundOut = new Map<RestrictionKey, number>();
  const fundToUse: FlowLink[] = [];

  for (const [pair, amount] of outPairs) {
    const [restriction, fn] = pair.split(SEP) as [RestrictionKey, FunctionKey];
    useTotals.set(fn, (useTotals.get(fn) ?? 0) + amount);
    fundOut.set(restriction, (fundOut.get(restriction) ?? 0) + amount);
    fundToUse.push({ fromKey: restriction, toKey: fn, amountUsd: amount });
  }

  // Balance every fund. This is what lets one scale govern both halves.
  let heldUsd = 0;
  let priorBalanceUsd = 0;
  const restrictions = new Set<RestrictionKey>([...fundIn.keys(), ...fundOut.keys()]);

  for (const restriction of RESTRICTION_ORDER) {
    if (!restrictions.has(restriction)) continue;
    const inAmt = fundIn.get(restriction) ?? 0;
    const outAmt = fundOut.get(restriction) ?? 0;
    const delta = inAmt - outAmt;

    if (delta > EPSILON_USD) {
      heldUsd += delta;
      fundToUse.push({ fromKey: restriction, toKey: HELD_KEY, amountUsd: delta });
      useTotals.set(HELD_KEY, (useTotals.get(HELD_KEY) ?? 0) + delta);
    } else if (delta < -EPSILON_USD) {
      const drawn = -delta;
      priorBalanceUsd += drawn;
      links.push({ fromKey: PRIOR_BALANCE_KEY, toKey: restriction, amountUsd: drawn });
      sourceTotals.set(PRIOR_BALANCE_KEY, (sourceTotals.get(PRIOR_BALANCE_KEY) ?? 0) + drawn);
    }
  }

  // Real channels first, largest first so ribbons cross as little as possible.
  // Colour is hashed off `key` elsewhere, so ordering by size here does NOT
  // make hue track rank. `prior-balance` is synthetic and always sits last.
  const sources: FlowNode[] = [...sourceTotals.entries()]
    .filter(([key]) => key !== PRIOR_BALANCE_KEY)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([key, amountUsd]) => ({
      key,
      label: channelLabels.get(key) ?? key,
      amountUsd,
      column: 'sources' as const,
      synthetic: false,
    }));

  if (priorBalanceUsd > EPSILON_USD) {
    sources.push({
      key: PRIOR_BALANCE_KEY,
      label: 'Prior balance',
      amountUsd: priorBalanceUsd,
      column: 'sources',
      synthetic: true,
    });
  }

  const funds: FlowNode[] = RESTRICTION_ORDER.filter((r) => restrictions.has(r)).map((key) => ({
    key,
    label: RESTRICTION_LABEL[key],
    // Balanced above, so either side is the node's size.
    amountUsd: Math.max(fundIn.get(key) ?? 0, fundOut.get(key) ?? 0),
    column: 'funds' as const,
    synthetic: false,
  }));

  const uses: FlowNode[] = [
    ...FUNCTION_ORDER.filter((fn) => (useTotals.get(fn) ?? 0) > EPSILON_USD).map((key) => ({
      key,
      label: FUNCTION_LABEL[key],
      amountUsd: useTotals.get(key) ?? 0,
      column: 'uses' as const,
      synthetic: false,
    })),
  ];

  if (heldUsd > EPSILON_USD) {
    uses.push({
      key: HELD_KEY,
      label: 'Held, not yet spent',
      amountUsd: heldUsd,
      column: 'uses',
      synthetic: true,
    });
  }

  return {
    state: 'ready',
    sources,
    funds,
    uses,
    links: [...links, ...fundToUse],
    totals: {
      inUsd: [...fundIn.values()].reduce((s, n) => s + n, 0),
      outUsd: [...fundOut.values()].reduce((s, n) => s + n, 0),
      heldUsd,
      priorBalanceUsd,
    },
  };
}
