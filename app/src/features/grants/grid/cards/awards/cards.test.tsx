import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { WORKSPACE_CARD_KEYS } from '@api';
import type { CardModule, CardPopupFilter, CardSizeClass, CardSlot } from '@features/widgets';
import { CardFace, cardSize } from '@features/widgets';
import type { EnrichedApplicationRow } from '../../../workspace-v2/hooks/usePortfolioData';
import type { PortfolioData } from '../../../workspace-v2/hooks/usePortfolioData';
import { GrantsPageDataValue, type GrantsPageData } from '../../data/GrantsPageDataProvider';
import { AWARDS_CARDS } from '.';
import { awardsCard } from './awardsCard';
import { declinesCard } from './declinesCard';
import { reportsCard } from './reportsCard';

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ isAdminOrFounder: false }),
}));

const READY = { state: 'ready', error: null } as const;

function app(id: string, fields: Partial<EnrichedApplicationRow> = {}): EnrichedApplicationRow {
  return {
    id,
    status: 'awarded',
    grant_opportunity: { title: `Grant ${id}`, funder_name: `Funder ${id}`, deadline: null },
    ...fields,
  } as EnrichedApplicationRow;
}

const APPLICATIONS = [
  app('a', { amount_awarded: 99000, decision_date: '2026-10-02' }),
  app('b', { amount_awarded: 60000, decision_date: '2026-08-15' }),
  app('c', { amount_awarded: 12000, decision_date: '2026-10-20' }),
  app('d', { status: 'declined', decision_date: '2026-10-28' }),
  app('e', { status: 'in_progress' }),
];

function pageData(overrides: Partial<GrantsPageData> = {}): GrantsPageData {
  return {
    nonprofitId: 'np-1',
    applications: APPLICATIONS,
    roster: [],
    milestones: [],
    library: { current: [], history: [] },
    viewer: { canSignOff: true },
    reads: { applications: READY, roster: READY, milestones: READY, library: READY },
    portfolio: { applications: APPLICATIONS } as PortfolioData,
    retry: vi.fn(),
    ...overrides,
  };
}

const STILL = { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null };
const SIZES: Record<CardSizeClass, ReturnType<typeof cardSize>> = {
  '1x1': cardSize(1, 1),
  wide: cardSize(2, 1),
  tall: cardSize(1, 2),
  large: cardSize(2, 2),
};

function slotOf(
  module: CardModule,
  sizeClass: CardSizeClass,
  visibility: 'full' | 'summary' = 'full',
): CardSlot {
  const size = SIZES[sizeClass];
  const at = { savedSize: size, size, sizeClass, lifted: false, controls: STILL };
  return { card: module.card, visibility, ...at };
}

function renderWith(data: GrantsPageData, ui: React.ReactElement) {
  return render(<GrantsPageDataValue value={data}>{ui}</GrantsPageDataValue>);
}

function stateOf(module: CardModule, data: GrantsPageData) {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <GrantsPageDataValue value={data}>{children}</GrantsPageDataValue>
  );
  return renderHook(() => module.useCardState(), { wrapper }).result.current;
}

const face = (
  module: CardModule,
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

describe('the awards group', () => {
  it('lists its cards as pages.md says, under keys the closed catalog holds', () => {
    expect(AWARDS_CARDS.map((module) => module.card.key)).toEqual([
      'awards',
      'declines',
      'reports',
    ]);
    const known = WORKSPACE_CARD_KEYS.grants as readonly string[];
    for (const module of AWARDS_CARDS) expect(known).toContain(module.card.key);
    expect(awardsCard.card).toMatchObject({
      title: 'Awards and obligations',
      page: 'grants',
      group: 'money-totals',
      hasSummaryFace: false,
      fixed: false,
      minSize: cardSize(2, 1),
      maxSize: cardSize(4, 2),
      defaultSize: cardSize(2, 2),
      presets: [cardSize(2, 1), cardSize(2, 2), cardSize(4, 2)],
    });
    expect(declinesCard.card).toMatchObject({ title: 'Declines', group: 'grants', fixed: true });
    expect(reportsCard.card).toMatchObject({
      title: 'Funder reports',
      group: 'grants',
      fixed: true,
    });
  });

  it('reads each state from the page: loading, could not load with retry, empty, ready', () => {
    const retry = vi.fn();
    const failed = {
      applications: { state: 'failed', error: 'down' },
      roster: READY,
      milestones: READY,
      library: READY,
    } as const;
    for (const module of AWARDS_CARDS) {
      const loading = {
        ...pageData().reads,
        applications: { state: 'loading', error: null },
      } as const;
      expect(stateOf(module, pageData({ reads: loading }))).toEqual({ status: 'loading' });
      const error = stateOf(module, pageData({ reads: failed, retry }));
      if (error.status === 'error') error.retry();
      expect(
        stateOf(module, pageData({ applications: [app('e', { status: 'in_progress' })] })).status,
      ).toBe('empty');
      expect(stateOf(module, pageData())).toEqual({ status: 'ready' });
    }
    expect(retry).toHaveBeenCalledTimes(3);
  });
});

describe('the Awards card face', () => {
  it('renders the roster stencil across sizes, summary, and opens an award item', () => {
    const open = vi.fn();
    const { rerender } = renderWith(pageData(), face(awardsCard, 'wide', { open }));
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText(/awards · \$171K awarded/)).toBeInTheDocument();
    expect(screen.getByText('Funder c')).toBeInTheDocument();
    expect(screen.getByText('$12K')).toBeInTheDocument();
    expect(screen.queryByText('Funder b')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Funder c/ }));
    expect(open).toHaveBeenCalledWith({ item: 'c' });

    rerender(
      <GrantsPageDataValue value={pageData()}>
        {face(awardsCard, '1x1', { open })}
      </GrantsPageDataValue>,
    );
    expect(screen.getByText('Funder c')).toBeInTheDocument();

    rerender(
      <GrantsPageDataValue value={pageData()}>
        {face(awardsCard, 'large', { visibility: 'summary' })}
      </GrantsPageDataValue>,
    );
    expect(screen.getByText('3 Amount recorded')).toBeInTheDocument();
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Funder c')).toBeNull();
  });
});

describe('the one-fact faces', () => {
  it('counts declines with short chip and redacts title at summary', () => {
    const { rerender } = renderWith(pageData(), face(declinesCard, '1x1'));
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('decline')).toBeInTheDocument();
    expect(screen.getByText('Most recent: Grant d, Oct 28, 2026.')).toBeInTheDocument();
    expect(screen.getByText('No reason logged')).toBeInTheDocument();

    rerender(
      <GrantsPageDataValue value={pageData()}>
        {face(declinesCard, '1x1', { visibility: 'summary' })}
      </GrantsPageDataValue>,
    );
    expect(screen.getByText('1 decline on record.')).toBeInTheDocument();
    expect(screen.queryByText(/Grant d/)).toBeNull();
  });

  it('counts the awards that owe funder reports, never reports due', () => {
    renderWith(pageData(), face(reportsCard, '1x1'));
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('awards')).toBeInTheDocument();
    expect(screen.getByText('Rules per award')).toBeInTheDocument();
    expect(
      screen.getByText('Report dates are kept in the funder’s own words.'),
    ).toBeInTheDocument();
  });
});

describe('the expanded stencils', () => {
  it('declares expanded stencils and no legacy Popups for awards, declines, and reports', () => {
    expect(awardsCard.expanded?.kind).toBe('graph-explorer');
    expect(declinesCard.expanded?.kind).toBe('dossier-split');
    expect(reportsCard.expanded?.kind).toBe('media-gallery');
    for (const mod of AWARDS_CARDS) {
      expect(mod.Popup).toBeUndefined();
    }
  });
});
