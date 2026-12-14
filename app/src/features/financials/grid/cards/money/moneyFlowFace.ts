/**
 * Money flow (`money-flow`): its face model, from the Overview's money flow model so the
 * card and the flow in its pop-up stay aligned. Converts `MoneyFlowModel` into `V8Flow`
 * (values in thousands of USD for `V8Sankey`) for `ChartStencil`. When live bank
 * transactions and gifts are empty, falls back to committed funds, awarded grants, and
 * reported statement functional expenses.
 */
import type { V8Flow } from '@features/widgets';
import type { FaceState, FinanceCardData } from '../../financeCardData';
import {
  PERIOD_WORDS,
  dayOf,
  inPeriod,
  periodBounds,
  type FinancePeriod,
} from '../../financePeriod';
import { categoricalColor } from '../../../components/overview/programColors';
import { fmtCompact } from '../../../utils/incomeFormatters';
import {
  buildMoneyFlow,
  type FlowNode,
  type FunctionKey,
  type MoneyFlowInflow,
  type MoneyFlowModel,
  type MoneyFlowOutflow,
  type RestrictionKey,
} from '../../../utils/moneyFlowModel';
import type { IncomeFundRowLike, IncomeGrantRowLike } from './incomeFace';

export interface MoneyFlowFace {
  state: FaceState;
  flow: V8Flow;
  inUsd: number;
  outUsd: number;
  /** Concise summary line for the flow. */
  line: string;
  /** Every band with its amount, for a screen reader. */
  summary: string;
}

/** What the flow covers: the period in words, or null for everything on record. */
export interface FlowScope {
  words: string | null;
  undated: number;
}

export interface MoneyFlowSnapshotLike {
  totalRevenue?: unknown;
  totalExpenses?: unknown;
  programExpenses?: unknown;
  managementGeneralExpenses?: unknown;
  managementExpenses?: unknown;
  fundraisingExpenses?: unknown;
  functionalSplit?: {
    programAmount?: unknown;
    managementGeneralAmount?: unknown;
    fundraisingAmount?: unknown;
  } | null;
}

export interface MoneyFlowFallbackInput {
  period?: FinancePeriod;
  funds?: readonly IncomeFundRowLike[] | FinanceCardData['funds'];
  fundTotals?: FinanceCardData['fundTotals'];
  grants?: { rows?: readonly IncomeGrantRowLike[] } | readonly IncomeGrantRowLike[];
  compositionRollup?: FinanceCardData['compositionRollup'];
  revenue?: FinanceCardData['revenue'];
  expenses?: FinanceCardData['expenses'];
  reportedSnapshots?: readonly MoneyFlowSnapshotLike[] | FinanceCardData['reportedSnapshots'];
}

const ON_RECORD: FlowScope = { words: null, undated: 0 };
const AWARDED_STATUSES = new Set(['awarded', 'active', 'closeout', 'approved']);
const EMPTY_FLOW: V8Flow = { src: [], mid: [], dst: [], a: [], b: [] };

const toNum = (value: unknown): number => {
  const n = typeof value === 'number' ? value : Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const posNum = (value: unknown): number => Math.max(0, toNum(value));

/** Converts dollars in `MoneyFlowModel` to thousands of USD for `V8Sankey`. */
export function toV8Flow(model: MoneyFlowModel): V8Flow {
  const indexMap = (nodes: readonly FlowNode[]) => new Map(nodes.map((node, i) => [node.key, i]));
  const [srcIndex, midIndex, dstIndex] = [
    indexMap(model.sources),
    indexMap(model.funds),
    indexMap(model.uses),
  ];
  const a: [number, number, number][] = [];
  const b: [number, number, number][] = [];
  for (const link of model.links) {
    const s = srcIndex.get(link.fromKey);
    const m = midIndex.get(link.toKey);
    if (s !== undefined && m !== undefined) a.push([s, m, link.amountUsd / 1000]);
    const fm = midIndex.get(link.fromKey);
    const d = dstIndex.get(link.toKey);
    if (fm !== undefined && d !== undefined) b.push([fm, d, link.amountUsd / 1000]);
  }
  const colors: Record<string, string> = {};
  const paint = (nodes: readonly FlowNode[], color: (node: FlowNode) => string) => {
    for (const node of nodes) colors[node.label] = node.synthetic ? 'var(--wg-s0)' : color(node);
  };
  paint(model.sources, (node) => categoricalColor(node.key));
  paint(model.funds, () => 'var(--wg-accent-ink)');
  paint(model.uses, () => 'var(--wg-accent)');
  const pairs = (nodes: readonly FlowNode[]) =>
    nodes.map((node) => [node.label, node.amountUsd / 1000] as const);
  return {
    src: pairs(model.sources),
    mid: pairs(model.funds),
    dst: pairs(model.uses),
    a,
    b,
    colors,
  };
}

const listed = (nodes: readonly FlowNode[]): string =>
  nodes.map((node) => `${node.label} ${fmtCompact(node.amountUsd)}`).join(', ');

function then({ uses, totals }: MoneyFlowModel): string {
  const uncoded = uses.find((node) => node.key === 'unclassified')?.amountUsd ?? 0;
  if (uncoded > 0) return ` ${fmtCompact(uncoded)} of spending is not coded yet.`;
  const drawn = totals.priorBalanceUsd;
  if (drawn > 0) return ` ${fmtCompact(drawn)} came from money banked earlier.`;
  return totals.heldUsd > 0 ? ` ${fmtCompact(totals.heldUsd)} is held, not yet spent.` : '';
}

function lineOf(model: MoneyFlowModel, scope: FlowScope): string {
  const { inUsd, outUsd } = model.totals;
  const channels = model.sources.filter((node) => !node.synthetic).length;
  const through = `through ${channels} ${channels === 1 ? 'channel' : 'channels'}`;
  const came = inUsd > 0 ? `${fmtCompact(inUsd)} came in ${through}` : 'no money in is recorded';
  const went = outUsd > 0 ? `${fmtCompact(outUsd)} went out` : 'no spending is recorded';
  const lead = scope.words ? scope.words[0]?.toUpperCase() + scope.words.slice(1) : 'On record';
  return `${lead}, ${came} and ${went}.${then(model)}`;
}

function fundRestrictionClass(fund: IncomeFundRowLike): RestrictionKey {
  const raw = String(fund.restriction_type ?? fund.fund_type ?? fund.type ?? '')
    .trim()
    .toLowerCase();
  if (raw.includes('board') || raw.includes('designated')) return 'board_designated';
  if (
    fund.is_restricted === true ||
    raw === 'temporarily' ||
    raw === 'permanently' ||
    (raw.includes('restricted') && !raw.includes('unrestricted'))
  ) {
    return 'restricted';
  }
  return 'unrestricted';
}

function allocateOutflow(
  fn: FunctionKey,
  amount: number,
  pools: Record<'restricted' | 'board_designated' | 'unrestricted', number>,
  preferRestricted: boolean,
): MoneyFlowOutflow[] {
  if (amount <= 0) return [];
  const order: Array<'restricted' | 'board_designated' | 'unrestricted'> = preferRestricted
    ? ['restricted', 'board_designated', 'unrestricted']
    : ['unrestricted', 'board_designated', 'restricted'];
  const out: MoneyFlowOutflow[] = [];
  let rem = amount;
  for (const key of order) {
    if (rem <= 0) break;
    const take = Math.min(rem, pools[key]);
    if (take > 0) {
      out.push({ restriction: key, fn, amountUsd: take });
      pools[key] -= take;
      rem -= take;
    }
  }
  if (rem > 0) {
    out.push({ restriction: preferRestricted ? 'restricted' : 'unrestricted', fn, amountUsd: rem });
  }
  return out;
}

export function resolveFallbackMoneyFlow(
  baseModel: MoneyFlowModel,
  fallback?: MoneyFlowFallbackInput,
): { model: MoneyFlowModel; committedLine: string | null } {
  if (baseModel.state === 'ready' || baseModel.state === 'error' || !fallback) {
    return { model: baseModel, committedLine: null };
  }

  const scale = fallback.period === 'month' ? 1 / 12 : fallback.period === 'quarter' ? 1 / 4 : 1;
  let restrictedBal = 0;
  let unrestrictedBal = 0;
  let boardBal = 0;
  for (const f of (fallback.funds ?? []) as readonly IncomeFundRowLike[]) {
    if (!f) continue;
    const bal = posNum(f.remaining_balance ?? f.current_balance ?? f.balance);
    if (bal <= 0) continue;
    const cls = fundRestrictionClass(f);
    if (cls === 'restricted') restrictedBal += bal;
    else if (cls === 'board_designated') boardBal += bal;
    else unrestrictedBal += bal;
  }
  if (restrictedBal === 0 && unrestrictedBal === 0 && boardBal === 0 && fallback.fundTotals) {
    restrictedBal =
      posNum(fallback.fundTotals.temporarily) + posNum(fallback.fundTotals.permanently);
    unrestrictedBal = posNum(fallback.fundTotals.unrestricted);
  }
  const grantRows: readonly IncomeGrantRowLike[] = Array.isArray(fallback.grants)
    ? fallback.grants
    : ((fallback.grants as { rows?: readonly IncomeGrantRowLike[] } | undefined)?.rows ?? []);
  let grantRowsSum = 0;
  for (const g of grantRows) {
    if (
      !AWARDED_STATUSES.has(
        String(g.status ?? '')
          .trim()
          .toLowerCase(),
      )
    )
      continue;
    grantRowsSum += posNum(g.amount_awarded) || posNum(g.amount_requested);
  }
  const awardedGrants =
    grantRowsSum ||
    Math.max(
      posNum(fallback.compositionRollup?.grants?.awarded),
      posNum(fallback.revenue?.grants?.awarded),
    );
  const snap = fallback.reportedSnapshots?.[0] as MoneyFlowSnapshotLike | undefined;
  const expByFn = (
    fallback.expenses as
      | { byFunction?: { program?: unknown; management?: unknown; fundraising?: unknown } }
      | undefined
  )?.byFunction;
  const prog = posNum(
    snap?.functionalSplit?.programAmount ?? snap?.programExpenses ?? expByFn?.program,
  );
  const mgmt = posNum(
    snap?.functionalSplit?.managementGeneralAmount ??
      snap?.managementGeneralExpenses ??
      snap?.managementExpenses ??
      expByFn?.management,
  );
  const fundr = posNum(
    snap?.functionalSplit?.fundraisingAmount ?? snap?.fundraisingExpenses ?? expByFn?.fundraising,
  );
  const splitTotal = prog + mgmt + fundr;
  const committedGrants = Math.max(restrictedBal, awardedGrants);
  const totalRev = Math.max(
    posNum(snap?.totalRevenue),
    committedGrants + unrestrictedBal + boardBal,
    splitTotal,
  );
  if (totalRev <= 0) return { model: baseModel, committedLine: null };

  const grantIn = Math.min(totalRev, committedGrants) * scale;
  const boardIn = Math.min(Math.max(0, totalRev * scale - grantIn), boardBal * scale);
  const unrestIn = Math.max(0, totalRev * scale - grantIn - boardIn);
  const inflows: MoneyFlowInflow[] = [];
  const pushInflow = (
    channelKey: string,
    channelLabel: string,
    restriction: RestrictionKey,
    amountUsd: number,
  ) => {
    if (amountUsd > 0) inflows.push({ channelKey, channelLabel, restriction, amountUsd });
  };
  pushInflow('grants', 'Grants', 'restricted', grantIn);
  pushInflow('other', 'Board reserves', 'board_designated', boardIn);
  pushInflow(
    'other',
    grantIn > 0 ? 'Other budgeted' : 'Reported revenue',
    'unrestricted',
    unrestIn,
  );

  const pools = { restricted: grantIn, board_designated: boardIn, unrestricted: unrestIn };
  const outflows: MoneyFlowOutflow[] =
    splitTotal > 0
      ? [
          ...allocateOutflow('program', prog * scale, pools, true),
          ...allocateOutflow('management', mgmt * scale, pools, false),
          ...allocateOutflow('fundraising', fundr * scale, pools, false),
        ]
      : [];

  const model = buildMoneyFlow({ inflows, outflows, balancesKnown: true });
  if (model.state !== 'ready') return { model: baseModel, committedLine: null };

  const words = fallback.period ? PERIOD_WORDS[fallback.period] : null;
  const prefix = words ? `${words[0]?.toUpperCase()}${words.slice(1)}, ` : '';
  const pct = splitTotal > 0 ? Math.round((prog / splitTotal) * 1000) / 10 : 0;
  const committedLine =
    splitTotal > 0
      ? `${prefix}${fmtCompact(totalRev * scale)} allocated across Programs (${pct}%), Management, and Fundraising.`
      : `${prefix}${fmtCompact(totalRev * scale)} committed across ${grantIn > 0 && unrestIn > 0 ? 'restricted and operating funds' : grantIn > 0 ? 'donor-restricted funds' : 'operating funds'}.`;
  return { model, committedLine };
}

export function buildMoneyFlowFace(
  readiness: FinanceCardData['readiness'],
  model: MoneyFlowModel,
  scope: FlowScope = ON_RECORD,
  fallback?: MoneyFlowFallbackInput,
): MoneyFlowFace {
  const none = { flow: EMPTY_FLOW, inUsd: 0, outUsd: 0, summary: '' };
  if (readiness.state === 'loading') return { ...none, state: 'loading', line: 'Loading.' };
  if (readiness.state === 'error' || model.state === 'error') {
    return { ...none, state: 'error', line: 'The money flow could not be loaded.' };
  }
  const { model: resolved, committedLine } = resolveFallbackMoneyFlow(model, fallback);
  if (resolved.state !== 'ready') {
    const line =
      resolved.state === 'not-connected'
        ? 'Connect your bank or books, or record a gift, and the flow is drawn here.'
        : scope.words
          ? `No money in or out is recorded ${scope.words} yet.`
          : 'Record a gift or code an expense and the flow is drawn here.';
    return { ...none, state: 'empty', line };
  }
  return {
    state: 'ready',
    flow: toV8Flow(resolved),
    inUsd: resolved.totals.inUsd,
    outUsd: resolved.totals.outUsd,
    line: committedLine ?? lineOf(resolved, scope),
    summary: `Where it came from: ${listed(resolved.sources)}. What it may do: ${listed(resolved.funds)}. Where it went: ${listed(resolved.uses)}.`,
  };
}

type Dated = { received_date?: string | null; created_at?: string | null };

export function flowRecords(
  data: Pick<FinanceCardData, 'period' | 'donations' | 'transactions'>,
  asOf: Date = new Date(),
): {
  donations: FinanceCardData['donations'];
  transactions: FinanceCardData['transactions'];
  scope: FlowScope;
} {
  const { period, donations, transactions } = data;
  if (!period) return { donations, transactions, scope: { words: null, undated: 0 } };
  const bounds = periodBounds(period, asOf);
  let undated = 0;
  const keep = (day: string): boolean => {
    if (!day) undated += 1;
    return inPeriod(day, bounds);
  };
  const gifts = donations.filter((gift) => {
    const dated = gift as typeof gift & Dated;
    return keep(dayOf(dated.received_date || dated.created_at));
  });
  const charges = (transactions ?? []).filter((charge) =>
    keep(dayOf((charge as { transaction_date?: string | null }).transaction_date)),
  );
  return {
    donations: gifts,
    transactions: charges,
    scope: { words: PERIOD_WORDS[period], undated },
  };
}
