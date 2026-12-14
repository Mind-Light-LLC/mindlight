/**
 * Pledges owed (`pledges`), a gallery card fixed at 1x1 (pages.md), in the Donor detail
 * group (access.md): its closed face shows active pledge totals and next payment due; its
 * expanded surface is a `graph-explorer` (gantt, wide) showing each active pledge's
 * collection progress and schedule window, with a door to Donors > Commitments.
 */
import { useState } from 'react';
import { Handshake } from 'lucide-react';
import type { PledgeWithInstallments } from '@api';
import { defineCard, emptyCardState, tabDoor } from '@features/widgets';
import type {
  CardState,
  ExpandedStencilContext,
  FigureModel,
  GanttLaneDatum,
  GraphExplorerModel,
  StencilView,
} from '@features/widgets';
import { useFinanceCardData } from '../../financeCardData';
import type { FaceState, FinanceCardModule, FinanceRowsRead } from '../../financeCardData';
import {
  countOf,
  doorAction,
  faceRead,
  headerUsd,
  openDoor,
  pillUsd,
} from '../page/financeExpanded';
import { financeViewOnly, usd } from '../page/runwayCard';

export interface PledgesFace {
  state: FaceState;
  /** Promised on active pledges and not yet received. Null when no pledge is active. */
  owed: number | null;
  line: string;
  detail: string | null;
  flag: string | null;
}

interface DueInstallment {
  pledgeId: string;
  donorName: string;
  amount: number;
  dueDate: string;
  overdue: boolean;
}

type PledgeLens = 'all' | 'overdue' | 'upcoming';

const DAY_MS = 86_400_000;
const TONES: readonly GanttLaneDatum['tone'][] = ['s1', 's2', 's3', 's4'];
/** Expanded Gantt timeline fits 6 pledge lanes cleanly without vertical scroll clutter. */
const EXPANDED_PLEDGE_LANE_CAP = 6;

const face = (state: FaceState, line: string): PledgesFace => {
  return { state, line, owed: null, detail: null, flag: null };
};
const num = (value: unknown): number => (Number.isFinite(Number(value)) ? Number(value) : 0);
const day = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
const shortDay = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

function dueInstallments(pledges: readonly PledgeWithInstallments[], now: Date): DueInstallment[] {
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const rows: DueInstallment[] = [];
  for (const pledge of pledges) {
    if ((pledge.status ?? 'active') !== 'active') continue;
    for (const inst of pledge.installments ?? []) {
      const status = inst.status ?? 'scheduled';
      if (status !== 'scheduled' && status !== 'past_due') continue;
      const remaining = Math.max(0, num(inst.amount) - num(inst.received_amount));
      if (remaining <= 0 || !inst.due_date) continue;
      const parsed = new Date(inst.due_date);
      if (Number.isNaN(parsed.getTime())) continue;
      const dueUtc = Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate());
      rows.push({
        pledgeId: pledge.id,
        donorName: pledge.donor_name ?? 'Unnamed donor',
        amount: remaining,
        dueDate: inst.due_date,
        overdue: Math.floor((todayUtc - dueUtc) / DAY_MS) > 0 || status === 'past_due',
      });
    }
  }
  return rows.sort((a, b) => Date.parse(a.dueDate) - Date.parse(b.dueDate));
}

export function buildPledgesFace(
  read: FinanceRowsRead<PledgeWithInstallments>,
  asOf: Date = new Date(),
): PledgesFace {
  const hasError = read.status === 'error';
  if (hasError) return face('error', 'Pledges could not be loaded.');
  if (read.status !== 'ready') return face('loading', 'Loading pledges.');
  if (read.rows.length === 0) {
    return face('empty', 'No pledges are recorded yet. Donors records them, under Commitments.');
  }
  const live = read.rows.filter((pledge) => (pledge.status ?? 'active') === 'active');
  if (live.length === 0) return face('ready', 'Nothing is owed on the pledges on record.');
  const owed = live.reduce((sum, p) => sum + num(p.total_amount) - num(p.received_amount), 0);
  const due = dueInstallments(live, asOf);
  const late = due.filter((row) => row.overdue).length;
  const [next] = due.filter((row) => !row.overdue);
  return {
    state: 'ready',
    owed: Math.max(0, owed),
    line: `on ${countOf(live.length, 'active pledge')}`,
    detail: next ? `Next, ${usd(next.amount)} due ${day(next.dueDate)}.` : null,
    flag: late > 0 ? `${countOf(late, 'payment')} late` : null,
  };
}

function usePledgesFigure(view: StencilView): FigureModel {
  const { state, owed, line, detail, flag } = buildPledgesFace(useFinanceCardData().pledges);
  if (state !== 'ready') {
    return { value: { display: '$0', zero: true, unit: 'owed' }, line };
  }
  if (owed === null) {
    return {
      value: { display: '$0', zero: true, unit: 'owed' },
      status: { label: 'Fulfilled', tone: 'ok' },
      line,
    };
  }
  const summary = view.visibility === 'summary';
  return {
    value: { display: usd(owed), zero: owed === 0, unit: 'owed' },
    status: flag ? { label: flag, tone: 'danger' } : undefined,
    line: summary ? line : detail ? `${line} · ${detail}` : line,
  };
}

function usePledgesExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const data = useFinanceCardData();
  const [lens, setLens] = useState<PledgeLens>('all');
  const now = new Date();
  const faceModel = buildPledgesFace(data.pledges, now);
  const summary = ctx.visibility === 'summary';
  const live = data.pledges.rows.filter((p) => (p.status ?? 'active') === 'active');
  const due = dueInstallments(live, now);
  const latePledgeIds = new Set(due.filter((r) => r.overdue).map((r) => r.pledgeId));

  const shown = live.filter((p) => {
    if (lens === 'overdue') return latePledgeIds.has(p.id);
    if (lens === 'upcoming') return !latePledgeIds.has(p.id);
    return true;
  });

  const totalPromised = live.reduce((sum, p) => sum + num(p.total_amount), 0);
  const totalReceived = live.reduce((sum, p) => sum + num(p.received_amount), 0);
  const totalOwed = Math.max(0, totalPromised - totalReceived);
  const lateCount = due.filter((r) => r.overdue).length;

  const lanes: GanttLaneDatum[] = summary
    ? totalPromised > 0
      ? [
          {
            id: 'all-pledges',
            label: countOf(live.length, 'active pledge'),
            sublabel: `${pillUsd(totalReceived)} received`,
            startPct: 4,
            widthPct: Math.max(8, Math.min(92, Math.round((totalOwed / totalPromised) * 92))),
            tone: 's1',
            amountLabel: pillUsd(totalOwed),
            warn: lateCount > 0,
          },
        ]
      : []
    : shown.slice(0, EXPANDED_PLEDGE_LANE_CAP).map((pledge, idx) => {
        const promised = Math.max(1, num(pledge.total_amount));
        const received = Math.max(0, num(pledge.received_amount));
        const remaining = Math.max(0, promised - received);
        const startPct = Math.min(82, Math.round((received / promised) * 82));
        const widthPct = Math.max(
          8,
          Math.min(96 - startPct, Math.round((remaining / promised) * 92)),
        );
        const nextDue = due.find((r) => r.pledgeId === pledge.id);
        const isLate = latePledgeIds.has(pledge.id);
        return {
          id: pledge.id,
          label: pledge.donor_name ?? `Pledge ${idx + 1}`,
          sublabel: nextDue
            ? `${isLate ? 'Overdue' : 'Due'} ${shortDay(nextDue.dueDate)}`
            : `${Math.round((received / promised) * 100)}% collected`,
          startPct,
          widthPct,
          tone: TONES[idx % TONES.length] ?? 's1',
          amountLabel: pillUsd(remaining),
          warn: isLate,
        };
      });

  return {
    ...faceRead(faceModel.state, faceModel.line),
    headline: headerUsd(totalOwed),
    headlineDelta: countOf(live.length, 'active pledge'),
    statusPill: faceModel.flag ?? (live.length > 0 ? 'On schedule' : undefined),
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All pledges' },
        { id: 'overdue', label: 'Overdue' },
        { id: 'upcoming', label: 'On track' },
      ],
    },
    headerActions: [
      ...(data.openDashboardTab ? [doorAction('tab:donors:commitments', 'Open Commitments')] : []),
      doorAction('card:income', 'Money in'),
    ],
    graph:
      lanes.length > 0
        ? { kind: 'gantt', lanes, axis: ['Collected', 'Balance due', 'Target'], todayPct: 45 }
        : null,
    callout: {
      eyebrow: lateCount > 0 ? 'Overdue installments' : 'Remaining to collect',
      value: headerUsd(totalOwed),
      note:
        [faceModel.line, faceModel.detail].filter(Boolean).join(' ') ||
        'Pledges are recorded on Donors under Commitments.',
    },
    metrics: [
      { label: 'Owed', value: pillUsd(totalOwed) },
      { label: 'Received', value: pillUsd(totalReceived) },
      { label: 'Promised', value: pillUsd(totalPromised) },
      { label: 'Late', value: String(lateCount) },
    ],
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (
          groupId === 'lens' &&
          (chipId === 'all' || chipId === 'overdue' || chipId === 'upcoming')
        ) {
          setLens(chipId);
        }
      },
      onAction: ({ actionId }) => openDoor(actionId, ctx, data),
    },
    zeroLine: faceModel.line,
  };
}

/** No pledge yet: the one door is Donors, where pledges are recorded. */
function usePledgesState(): CardState {
  const { pledges, openDashboardTab: open } = useFinanceCardData();
  const { state, line } = buildPledgesFace(pledges);
  if (state === 'loading' || state === 'ready') return { status: state };
  if (state === 'error') return { status: 'error', retry: pledges.retry };
  const action = open
    ? { label: 'Open pledges', onClick: () => open('donors:commitments') }
    : tabDoor('donors:commitments', 'Open pledges');
  return emptyCardState({ title: 'No pledges yet', message: line, action });
}

export const pledgesCard: FinanceCardModule = {
  card: defineCard({
    key: 'pledges',
    title: 'Pledges owed',
    page: 'finances',
    group: 'donor-detail',
    size: 'fixed',
  }),
  icon: Handshake,
  popup: {
    size: 'wide',
    sentence: 'Promised gifts, and when each payment is due.',
    source: 'Read from the pledges recorded on Donors, so nothing is typed twice.',
  },
  useCardState: usePledgesState,
  stencil: { kind: 'figure', useModel: usePledgesFigure },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: usePledgesExpanded },
  viewOnly: financeViewOnly,
  reads: ['pledges'],
};
