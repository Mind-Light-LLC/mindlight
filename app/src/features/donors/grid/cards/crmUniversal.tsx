/**
 * Registerable Universal CRM cards for the Donors grid:
 * - `institutional-accounts`: Foundations, corporations, and fund sponsors (`setup` -> `dossier-split`)
 * - `pledge-schedules`: Multi-installment pledge schedules (`figure` -> `graph-explorer` gantt)
 * - `duplicate-queue`: Approval-gated fuzzy duplicate review (`actions` -> `action-queue`)
 */
import { Building2, CalendarClock, GitMerge } from 'lucide-react';
import { cardSize as s, defineCard } from '@features/widgets';
import type {
  ActionsModel,
  CardModule,
  CardState,
  FigureModel,
  SetupModel,
  StencilView,
} from '@features/widgets';
import { buildDuplicateCandidates } from '../../crm-universal/ConnectedDuplicateMergeQueue';
import { useDonorCardData } from '../data/DonorCardData';
import { useDonorPeople, useDonorsPage } from '../data/cardHost';
import {
  toDuplicateInputs,
  useDuplicateQueueExpanded,
  useInstitutionalAccountsExpanded,
  usePledgeSchedulesExpanded,
} from './crmUniversalExpanded';

const EMPTY_MERGED: ReadonlySet<string> = new Set();

function useReadyCardState(): CardState {
  return { status: 'ready' };
}

function usePledgeSchedulesState(): CardState {
  const { pledges } = useDonorCardData();
  const { retry } = useDonorPeople();
  if (pledges.error) return { status: 'error', retry };
  if (pledges.loading && pledges.items.length === 0) return { status: 'loading' };
  return { status: 'ready' };
}

function useDuplicateQueueState(): CardState {
  const { people, retry } = useDonorPeople();
  if (people.error) return { status: 'error', retry };
  if (people.loading && people.donors.length === 0) return { status: 'loading' };
  return { status: 'ready' };
}

function useInstitutionalAccountsSetup(): SetupModel {
  const { openCard } = useDonorsPage();
  return {
    title: 'Foundations, corporations, and DAF sponsors',
    message: 'Browse institutional donor accounts and contact affiliations.',
    start: {
      label: 'Open accounts',
      run: () => openCard?.('institutional-accounts'),
    },
  };
}

function usePledgeSchedulesFigure(): FigureModel {
  const { pledges } = useDonorCardData();
  const count = pledges.items.filter(
    (p) => !['cancelled', 'written_off', 'fulfilled'].includes(p.status ?? ''),
  ).length;
  return {
    value: {
      display: count.toLocaleString('en-US'),
      zero: count === 0,
      unit: count === 1 ? 'pledge' : 'pledges',
    },
    status:
      pledges.overdue > 0
        ? { label: `${pledges.overdue.toLocaleString('en-US')} overdue`, tone: 'warn' }
        : count > 0
          ? { label: 'Tracked', tone: 'ok' }
          : { label: 'None active', tone: 'quiet' },
    line:
      count > 0
        ? 'Installment schedules and fulfillment.'
        : 'Open to review installment due dates and record payments.',
    action: { label: 'Open schedules' },
  };
}

function useDuplicateQueueActions(view: StencilView): ActionsModel {
  const { people } = useDonorPeople();
  const candidates = buildDuplicateCandidates(toDuplicateInputs(people.donors), EMPTY_MERGED);
  const total = candidates.length;
  return {
    total,
    unit: total === 1 ? 'potential duplicate' : 'potential duplicates',
    items:
      view.visibility === 'summary'
        ? []
        : candidates.map((c) => ({
            id: c.id,
            title: `${c.survivor.displayName} / ${c.duplicate.displayName}`,
            detail: c.matchReasons.join(', '),
            status: { label: 'Review', tone: 'warn' as const },
          })),
    zeroLine: 'No potential duplicate donor records found.',
    action: { label: 'Review duplicates' },
  };
}

export const institutionalAccountsCard: CardModule = {
  card: defineCard({
    key: 'institutional-accounts',
    title: 'Institutional accounts',
    page: 'donors',
    group: 'donor-detail',
    size: {
      min: s(1, 1),
      max: s(2, 2),
      presets: [s(1, 1), s(2, 1), s(2, 2)],
      defaultSize: s(1, 1),
    },
  }),
  icon: Building2,
  popup: {
    size: 'wide',
    sentence: 'Foundations, corporations, and fund sponsors giving to your organization.',
    source: 'Donor institutional accounts and contact affiliations in this workspace.',
  },
  useCardState: useReadyCardState,
  stencil: { kind: 'setup', useModel: useInstitutionalAccountsSetup },
  expanded: { kind: 'dossier-split', shape: 'wide', useModel: useInstitutionalAccountsExpanded },
};

export const pledgeSchedulesCard: CardModule = {
  card: defineCard({
    key: 'pledge-schedules',
    title: 'Pledge schedules',
    page: 'donors',
    group: 'donor-detail',
    size: {
      min: s(1, 1),
      max: s(2, 2),
      presets: [s(1, 1), s(2, 1), s(2, 2)],
      defaultSize: s(1, 1),
    },
  }),
  icon: CalendarClock,
  popup: {
    size: 'wide',
    sentence: 'Multi-installment donor and institutional pledges with fulfillment tracking.',
    source: 'Universal CRM pledge schedules and recorded installment payments.',
  },
  useCardState: usePledgeSchedulesState,
  stencil: { kind: 'figure', useModel: usePledgeSchedulesFigure },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: usePledgeSchedulesExpanded },
};

export const duplicateQueueCard: CardModule = {
  card: defineCard({
    key: 'duplicate-queue',
    title: 'Duplicate review',
    page: 'donors',
    group: 'donor-detail',
    size: {
      min: s(1, 1),
      max: s(2, 2),
      presets: [s(1, 1), s(2, 1), s(2, 2)],
      defaultSize: s(1, 1),
    },
  }),
  icon: GitMerge,
  popup: {
    size: 'wide',
    sentence: 'Review potential duplicate donor records and restore any merge in one click.',
    source: 'Donor contact records and reversible merge audit history; beneficiaries excluded.',
  },
  useCardState: useDuplicateQueueState,
  stencil: { kind: 'actions', useModel: useDuplicateQueueActions },
  expanded: { kind: 'action-queue', shape: 'ledger', useModel: useDuplicateQueueExpanded },
};

export const CRM_UNIVERSAL_CARDS: readonly CardModule[] = [
  institutionalAccountsCard,
  pledgeSchedulesCard,
  duplicateQueueCard,
];
