/**
 * Payouts (`payouts`), a gallery card fixed at 1x1 (pages.md), in the Bank accounts and
 * payroll group (access.md). Its closed face reads Stripe Connect status and recent
 * settlements under the shared query keys; its expanded surface is an `action-queue`
 * (ledger) that lists settlements and reconciles or unmatches them against bank deposits
 * via `financialsApi.matchTransaction` / `unmatchTransaction`.
 */
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Banknote } from 'lucide-react';
import { financialsApi } from '@api';
import { defineCard, emptyCardState, tabDoor } from '@features/widgets';
import type {
  ActionQueueModel,
  CardState,
  ExpandedStencilContext,
  FigureModel,
  StencilView,
} from '@features/widgets';
import { dispatchDashboardSettingsNavigation } from '@lib/dashboardNavigation';
import { getEdgeInvokeDetails } from '@lib/edgeInvokeDetails';
import { derivePayoutsHealth, normalizePayouts } from '../../../utils/payoutsModel';
import type { PayoutRow, PayoutsStatusResult } from '../../../utils/payoutsModel';
import { useFinanceCardData } from '../../financeCardData';
import type { FaceState, FinanceCardModule } from '../../financeCardData';
import { countOf, faceRead, headerUsd, pillUsd } from '../page/financeExpanded';
import { financeViewOnly } from '../page/runwayCard';
import {
  findUnmatchedDepositForPayout,
  mapReconciledTxByPayoutId,
  summarizePayoutRows,
} from './PayoutsWorkbenchModel';

type ReadState = 'loading' | 'error' | 'ready';
type PayoutLens = 'all' | 'in_transit' | 'paid';

export interface PayoutsRead {
  /** A Stripe account is on record. Without one nothing is read. */
  linked: boolean;
  status: { state: ReadState; data: PayoutsStatusResult | null; http: number | null };
  settlements: { state: ReadState | 'idle'; rows: readonly PayoutRow[] };
}

export interface PayoutsFace {
  state: FaceState;
  figure: { value: number; currency: string } | null;
  line: string;
  flag: string | null;
  /** The door an empty face offers: connecting Stripe. */
  connect: boolean;
}

type Extra = Partial<Omit<PayoutsFace, 'state' | 'line'>>;
const face = (state: FaceState, line: string, extra: Extra = {}): PayoutsFace => {
  return { figure: null, flag: null, connect: false, ...extra, state, line };
};
const day = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
const newest = (a: PayoutRow, b: PayoutRow) =>
  (b.arrivalDate ?? '') < (a.arrivalDate ?? '') ? -1 : 1;

export function buildPayoutsFace(read: PayoutsRead): PayoutsFace {
  const unlinked = face('empty', 'No payout account is connected yet.', { connect: true });
  if (!read.linked) return unlinked;
  const { state: status, data, http } = read.status;
  if (status === 'loading') return face('loading', 'Checking the payout account.');
  const health = derivePayoutsHealth({
    status: data,
    errorStatus: http,
    failed: status === 'error',
  });
  if (health.kind === 'forbidden') return face('ready', 'Payouts are shown to billing admins.');
  if (health.kind === 'stale') return face('error', 'Payout status could not be loaded.');
  if (health.kind === 'not_connected') return unlinked;
  const { state, rows } = read.settlements;
  if (state === 'error') return face('error', 'Payouts could not be loaded.');
  if (state !== 'ready') return face('loading', 'Loading payouts.');

  const paused = health.payoutsEnabled ? null : 'Payouts are paused';
  const flag = rows.some((row) => row.status === 'failed') ? 'A payout failed' : paused;
  const [landed] = rows.filter((row) => row.status === 'paid').sort(newest);
  const moving = rows.filter((row) => row.status === 'pending' || row.status === 'in_transit');
  const shown = landed ?? moving[0];
  if (!shown)
    return face(flag ? 'ready' : 'empty', 'No payout has reached your bank yet.', { flag });
  const value = landed ? landed.amount : moving.reduce((sum, row) => sum + row.amount, 0);
  const when = landed?.arrivalDate ? ` on ${day(landed.arrivalDate)}` : '';
  const line = landed ? `reached your bank${when}` : 'is on its way to your bank';
  return face('ready', line, { figure: { value, currency: shown.currency.toUpperCase() }, flag });
}

const MINUTE = 60 * 1000;
const stateOf = (query: { isError: boolean; isPending: boolean }): ReadState =>
  query.isError ? 'error' : query.isPending ? 'loading' : 'ready';

/** The Payouts reads, under shared query keys so closed and expanded views share one cache. */
export function usePayoutsRead(): { read: PayoutsRead; retry: () => void } {
  const { nonprofitId, connected } = useFinanceCardData();
  const linked = Boolean(nonprofitId) && connected.stripe;
  const status = useQuery({
    queryKey: ['financials', 'connect-account-status', nonprofitId],
    queryFn: async () => {
      const result = await financialsApi.getStripeConnectStatus({ nonprofitId });
      return ((result as { data?: PayoutsStatusResult })?.data ?? result) as PayoutsStatusResult;
    },
    enabled: linked,
    retry: false,
    staleTime: MINUTE,
  });
  const live = status.data?.connected === true;
  const settlements = useQuery({
    queryKey: ['financials', 'stripe-payouts', nonprofitId],
    queryFn: async () => normalizePayouts(await financialsApi.listStripePayouts({ nonprofitId })),
    enabled: linked && live,
    retry: false,
    staleTime: MINUTE,
  });
  const http = getEdgeInvokeDetails(status.error)?.status ?? null;
  const read: PayoutsRead = {
    linked,
    status: { state: stateOf(status), data: status.data ?? null, http },
    settlements: { state: live ? stateOf(settlements) : 'idle', rows: settlements.data ?? [] },
  };
  return { read, retry: () => void (live ? settlements.refetch() : status.refetch()) };
}

function formatMoney(value: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

function usePayoutsFigure(_view: StencilView): FigureModel {
  const { state, figure, line, flag } = buildPayoutsFace(usePayoutsRead().read);
  if (state !== 'ready') {
    return { value: { display: '$0', zero: true, unit: 'latest payout' }, line };
  }
  if (!figure) {
    if (flag) {
      return {
        value: { display: '$0', zero: true },
        status: { label: flag, tone: flag === 'A payout failed' ? 'danger' : 'warn' },
        line,
      };
    }
    return {
      value: { display: 'Admins only' },
      status: { label: 'Restricted', tone: 'quiet' },
      line,
    };
  }
  const landed = line.startsWith('reached');
  return {
    value: {
      display: formatMoney(figure.value, figure.currency),
      zero: figure.value === 0,
      unit: landed ? 'latest payout' : 'in transit',
    },
    status: flag
      ? { label: flag, tone: flag === 'A payout failed' ? 'danger' : 'warn' }
      : undefined,
    line,
  };
}

function usePayoutsExpanded(ctx: ExpandedStencilContext): ActionQueueModel {
  const data = useFinanceCardData();
  const { read } = usePayoutsRead();
  const faceModel = buildPayoutsFace(read);
  const [lens, setLens] = useState<PayoutLens>('all');
  const [matchedOverlay, setMatchedOverlay] = useState<Record<string, string | null>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const summary = ctx.visibility === 'summary';

  const rows = read.settlements.rows;
  const stats = useMemo(() => summarizePayoutRows(rows), [rows]);
  const txs = useMemo<readonly Record<string, unknown>[]>(
    () => (data.transactions ?? []).map((tx) => tx as unknown as Record<string, unknown>),
    [data.transactions],
  );
  const reconciledMap = useMemo(() => mapReconciledTxByPayoutId(txs), [txs]);

  const filtered = rows.filter((row) => {
    if (lens === 'in_transit') return row.status === 'pending' || row.status === 'in_transit';
    if (lens === 'paid') return row.status === 'paid';
    return true;
  });

  const handleAction = async (actionId: string, itemId?: string) => {
    if (actionId === 'connect-stripe') {
      dispatchDashboardSettingsNavigation('integrations', 'Connect Stripe');
      return;
    }
    const payout = rows.find((r) => r.id === itemId);
    if (!payout || !data.nonprofitId) return;
    setBusyId(payout.id);
    setNote(null);
    try {
      if (actionId === 'reconcile') {
        const match = findUnmatchedDepositForPayout(payout, txs);
        if (!match || match.id == null) {
          setNote(`No unmatched ${headerUsd(payout.amount)} bank deposit on the ledger yet.`);
          return;
        }
        const txId = String(match.id);
        const res = await financialsApi.matchTransaction(txId, {
          kind: 'stripe_payout',
          payout_id: payout.id,
        });
        if (!res || res.error) {
          setNote('Could not reconcile payout to bank deposit.');
          return;
        }
        setMatchedOverlay((prev) => ({ ...prev, [payout.id]: txId }));
        ctx.onDataMutated?.(['payouts', 'runway']);
        void data.readiness?.retry?.();
      } else if (actionId === 'unmatch') {
        const matchedId = matchedOverlay[payout.id] ?? reconciledMap.get(payout.id) ?? null;
        if (matchedId == null) return;
        const res = await financialsApi.unmatchTransaction(String(matchedId));
        if (!res || res.error) {
          setNote('Could not unmatch payout.');
          return;
        }
        setMatchedOverlay((prev) => ({ ...prev, [payout.id]: null }));
        ctx.onDataMutated?.(['payouts', 'runway']);
        void data.readiness?.retry?.();
      }
    } finally {
      setBusyId(null);
    }
  };

  return {
    ...faceRead(faceModel.state, faceModel.line || 'Payouts could not be loaded.'),
    headline: headerUsd(stats.settledTotal + stats.pendingTotal),
    headlineDelta: countOf(rows.length, 'settlement'),
    statusPill: note ?? faceModel.flag ?? (read.linked ? 'Stripe live' : 'Not connected'),
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All' },
        { id: 'in_transit', label: 'In transit' },
        { id: 'paid', label: 'Paid' },
      ],
    },
    headerActions: [{ id: 'connect-stripe', label: 'Stripe settings', tone: 'outline' }],
    kpis: [
      { label: 'Settled', value: pillUsd(stats.settledTotal) },
      { label: 'In transit', value: pillUsd(stats.pendingTotal) },
      { label: 'Failed', value: String(stats.failedCount) },
    ],
    rows: summary
      ? rows.length > 0
        ? [
            {
              id: 'summary',
              primary: countOf(rows.length, 'Stripe payout'),
              secondary: `${pillUsd(stats.settledTotal)} settled · ${pillUsd(stats.pendingTotal)} in transit`,
              chip: 'Summary',
              amount: pillUsd(stats.settledTotal + stats.pendingTotal),
              actions: [],
            },
          ]
        : []
      : filtered.map((payout) => {
          const overlay = matchedOverlay[payout.id];
          const reconciled =
            overlay !== undefined ? overlay !== null : reconciledMap.has(payout.id);
          const busy = busyId === payout.id;
          const arrival = payout.arrivalDate ? `Arrives ${day(payout.arrivalDate)}` : 'Settlement';
          return {
            id: payout.id,
            primary: payout.description ? payout.description : 'Stripe bank transfer',
            secondary: `${arrival} · ${payout.status.replace('_', ' ')}`,
            chip: reconciled ? 'Matched' : payout.status === 'paid' ? 'Paid' : 'Pending',
            amount: pillUsd(payout.amount),
            actions: reconciled
              ? [
                  { id: 'matched', label: 'Reconciled', tone: 'done' as const, disabled: true },
                  {
                    id: 'unmatch',
                    label: busy ? 'Saving' : 'Unmatch',
                    tone: 'quiet' as const,
                    disabled: busy,
                    confirm: {
                      prompt: `Unmatch this ${headerUsd(payout.amount)} payout from its bank deposit?`,
                      confirmLabel: 'Unmatch',
                    },
                  },
                ]
              : [
                  {
                    id: 'reconcile',
                    label: busy ? 'Matching' : 'Match deposit',
                    tone: 'primary' as const,
                    disabled: busy,
                    confirm: {
                      prompt: `Match this ${headerUsd(payout.amount)} payout to its bank deposit?`,
                      confirmLabel: 'Match deposit',
                    },
                  },
                ],
          };
        }),
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (
          groupId === 'lens' &&
          (chipId === 'all' || chipId === 'in_transit' || chipId === 'paid')
        ) {
          setLens(chipId);
        }
      },
      onAction: ({ actionId, itemId }) => handleAction(actionId, itemId),
    },
    zeroLine: faceModel.line || 'No payout has reached your bank yet.',
  };
}

/** An empty face offers its one door: connecting Stripe, where Settings keeps it. */
function usePayoutsState(): CardState {
  const { read, retry } = usePayoutsRead();
  const { state, line, connect } = buildPayoutsFace(read);
  if (state === 'loading' || state === 'ready') return { status: state };
  if (state === 'error') return { status: 'error', retry };
  const onClick = () => dispatchDashboardSettingsNavigation('integrations', 'Connect Stripe');
  if (connect) {
    return {
      status: 'not-connected',
      source: 'Stripe',
      action: { label: 'Connect Stripe', onClick },
    };
  }
  return emptyCardState({
    title: 'No payouts yet',
    message: line,
    action: tabDoor('financials', 'Open Finance'),
  });
}

export const payoutsCard: FinanceCardModule = {
  card: defineCard({
    key: 'payouts',
    title: 'Payouts',
    page: 'finances',
    group: 'accounts-and-payroll',
    size: 'fixed',
  }),
  icon: Banknote,
  popup: {
    size: 'lg',
    sentence: 'Online gifts on their way to your bank account.',
    source: 'Read live from your Stripe account. Mind Light never holds your money.',
  },
  useCardState: usePayoutsState,
  stencil: { kind: 'figure', useModel: usePayoutsFigure },
  expanded: { kind: 'action-queue', shape: 'ledger', useModel: usePayoutsExpanded },
  viewOnly: financeViewOnly,
  reads: [],
};
