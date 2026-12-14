import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { GrantApplicationMilestone } from '@api';
import type { CardPopupFilter, CardSizeClass, CardSlot } from '@features/widgets';
import { CardFace, cardSize } from '@features/widgets';
import type { EnrichedApplicationRow } from '../../../workspace-v2/hooks/usePortfolioData';
import type { PortfolioData } from '../../../workspace-v2/hooks/usePortfolioData';
import { GrantsPageDataValue, type GrantsPageData } from '../../data/GrantsPageDataProvider';
import { approvalsCard, approvalsViewOnly } from './approvalsCard';
import { deadlinesCard } from './deadlinesCard';

vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: () => ({ isAdminOrFounder: true }) }));

const NOW = new Date();
const inDays = (days: number) => {
  const date = new Date(NOW.getTime() + days * 86_400_000);
  return date.toISOString().slice(0, 10);
};
const READY = { state: 'ready', error: null } as const;

function app(id: string, fields: Partial<EnrichedApplicationRow> = {}): EnrichedApplicationRow {
  return {
    id,
    status: 'in_progress',
    grant_opportunity: { title: `Grant ${id}`, funder_name: `Funder ${id}`, deadline: null },
    ...fields,
  } as EnrichedApplicationRow;
}

const APPLICATIONS = [
  app('a', { reminder_date: inDays(12), phil_drafted_at: '2026-11-01T00:00:00Z' }),
  app('b', { reminder_date: inDays(5) }),
  app('c', { reminder_date: inDays(30), phil_drafted_at: '2026-11-02T00:00:00Z' }),
];
const MILESTONES = [
  { id: 'm1', application_id: 'a', title: 'Budget', status: 'pending', due_date: inDays(3) },
] as GrantApplicationMilestone[];

function pageData(overrides: Partial<GrantsPageData> = {}): GrantsPageData {
  return {
    nonprofitId: 'np-1',
    applications: APPLICATIONS,
    roster: [{ id: 'team-1' }] as GrantsPageData['roster'],
    milestones: MILESTONES,
    library: { current: [], history: [] },
    viewer: { canSignOff: true },
    reads: { applications: READY, roster: READY, milestones: READY, library: READY },
    portfolio: { applications: APPLICATIONS } as PortfolioData,
    retry: vi.fn(),
    ...overrides,
  };
}

const STILL = { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null };

function slotOf(
  module: typeof deadlinesCard,
  sizeClass: CardSizeClass,
  visibility: 'full' | 'summary' = 'full',
): CardSlot {
  const size = {
    '1x1': cardSize(1, 1),
    wide: cardSize(2, 1),
    tall: cardSize(1, 2),
    large: cardSize(2, 2),
  }[sizeClass];
  return {
    card: module.card,
    visibility,
    savedSize: size,
    size,
    sizeClass,
    lifted: false,
    controls: STILL,
  };
}

function renderWith(data: GrantsPageData, ui: React.ReactElement) {
  return render(<GrantsPageDataValue value={data}>{ui}</GrantsPageDataValue>);
}

const face = (
  module: typeof deadlinesCard | typeof approvalsCard,
  sizeClass: CardSizeClass,
  opts: {
    visibility?: 'full' | 'summary';
    open?: (target?: CardPopupFilter) => void;
    stale?: boolean;
  } = {},
) => (
  <CardFace
    module={module}
    slot={slotOf(module, sizeClass, opts.visibility)}
    open={opts.open}
    stale={opts.stale}
  />
);

describe('the Deadlines card', () => {
  it('is defined as pages.md says, in the grants group', () => {
    expect(deadlinesCard.card).toMatchObject({
      key: 'deadlines',
      title: 'Deadlines',
      page: 'grants',
      group: 'grants',
      fixed: false,
      minSize: cardSize(1, 1),
      maxSize: cardSize(4, 2),
      defaultSize: cardSize(2, 2),
    });
  });

  it('reads its state from the page: loading, could not load with retry, empty, ready', () => {
    const retry = vi.fn();
    const state = (data: GrantsPageData) =>
      renderHook(() => deadlinesCard.useCardState(), {
        wrapper: ({ children }) => (
          <GrantsPageDataValue value={data}>{children}</GrantsPageDataValue>
        ),
      }).result.current;
    const reads = (applications: GrantsPageData['reads']['applications']) => ({
      ...pageData().reads,
      applications,
    });
    expect(state(pageData({ reads: reads({ state: 'loading', error: null }) }))).toEqual({
      status: 'loading',
    });
    const failed = state(pageData({ reads: reads({ state: 'failed', error: 'down' }), retry }));
    expect(failed.status).toBe('error');
    if (failed.status === 'error') failed.retry();
    expect(retry).toHaveBeenCalledTimes(1);
    expect(state(pageData({ applications: [] }))).toMatchObject({
      status: 'empty',
      title: 'No open deadlines',
      action: { label: 'Start an application' },
    });
    expect(state(pageData())).toEqual({ status: 'ready' });
  });

  it('draws the calendar week strip and dated entries across sizes, summary, and stale', () => {
    const open = vi.fn();
    const { rerender } = renderWith(pageData(), face(deadlinesCard, '1x1', { open }));
    expect(screen.getByRole('group', { name: 'This week' })).toBeInTheDocument();
    expect(screen.getByText('Budget')).toBeInTheDocument();
    expect(screen.getByText('3 days left')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Budget/ }));
    expect(open).toHaveBeenCalledWith({ item: 'ms-m1', period: inDays(3) });

    rerender(
      <GrantsPageDataValue value={pageData()}>
        {face(deadlinesCard, 'large', { open })}
      </GrantsPageDataValue>,
    );
    expect(screen.getAllByText('Grant b').length).toBeGreaterThan(0);
    expect(screen.getByText('Funder b')).toBeInTheDocument();
    expect(screen.getByText('5 days left')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'See all deadlines' })).toBeInTheDocument();

    rerender(
      <GrantsPageDataValue value={pageData()}>
        {face(deadlinesCard, 'large', { visibility: 'summary' })}
      </GrantsPageDataValue>,
    );
    expect(screen.getByText('2 this week. Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Grant b')).toBeNull();

    rerender(
      <GrantsPageDataValue value={pageData()}>
        {face(deadlinesCard, '1x1', { stale: true })}
      </GrantsPageDataValue>,
    );
    expect(screen.queryByText('Budget')).toBeNull();
  });

  it('shows overdue countdown label for a late application on the calendar stencil', () => {
    const late = pageData({ applications: [app('late', { reminder_date: inDays(-2) })] });
    renderWith(late, face(deadlinesCard, '1x1'));
    expect(screen.getByText('Grant late')).toBeInTheDocument();
    expect(screen.getByText('2 days overdue')).toBeInTheDocument();
  });

  it('declares the calendar-matrix expanded stencil and no legacy Popup', () => {
    expect(deadlinesCard.expanded?.kind).toBe('calendar-matrix');
    expect(deadlinesCard.expanded?.shape).toBe('wide');
    expect(deadlinesCard.Popup).toBeUndefined();
  });
});

describe('the Waiting for sign-off card', () => {
  it('is one fact, fixed at 1x1, in the grants group', () => {
    expect(approvalsCard.card).toMatchObject({
      key: 'approvals',
      title: 'Waiting for sign-off',
      page: 'grants',
      group: 'grants',
      fixed: true,
    });
  });

  it('counts every draft awaiting sign-off, redacts titles at summary, and says who signs when this person cannot', () => {
    const { rerender } = renderWith(pageData(), face(approvalsCard, '1x1'));
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('drafts')).toBeInTheDocument();
    expect(screen.getByText('Grant a has waited longest.')).toBeInTheDocument();
    expect(screen.getByText('Ready for your review')).toBeInTheDocument();

    rerender(
      <GrantsPageDataValue value={pageData()}>
        {face(approvalsCard, '1x1', { visibility: 'summary' })}
      </GrantsPageDataValue>,
    );
    expect(screen.getByText('2 drafts are ready to review.')).toBeInTheDocument();
    expect(screen.queryByText(/Grant a/)).toBeNull();
  });

  it('reads as view-only for a person outside leadership, the rule the review stage uses', () => {
    renderWith(pageData({ viewer: { canSignOff: false } }), face(approvalsCard, '1x1'));
    expect(screen.getByText('Leadership signs these off. You can read them.')).toBeInTheDocument();
    expect(screen.queryByText('Ready for your review')).toBeNull();
    expect(screen.getByText('View only')).toBeInTheDocument();
    expect(approvalsViewOnly({ tier: 0, role: 'owner' })).toBeNull();
    expect(approvalsViewOnly({ tier: 1, role: 'admin' })).toBeNull();
    expect(approvalsViewOnly({ tier: 1, role: 'board_member' })).toBe('Leadership');
    expect(approvalsViewOnly({ tier: 4, role: 'staff' })).toBe('Leadership');
  });

  it('shows zero as a real answer, never an empty card', () => {
    const quiet = pageData({ applications: [app('b')] });
    const { result } = renderHook(() => approvalsCard.useCardState(), {
      wrapper: ({ children }) => (
        <GrantsPageDataValue value={quiet}>{children}</GrantsPageDataValue>
      ),
    });
    expect(result.current).toEqual({ status: 'ready' });
    renderWith(quiet, face(approvalsCard, '1x1'));
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('Nothing is waiting for sign-off.')).toBeInTheDocument();
  });

  it('declares the action-queue expanded stencil and no legacy Popup', () => {
    expect(approvalsCard.expanded?.kind).toBe('action-queue');
    expect(approvalsCard.expanded?.shape).toBe('compact');
    expect(approvalsCard.Popup).toBeUndefined();
  });
});
