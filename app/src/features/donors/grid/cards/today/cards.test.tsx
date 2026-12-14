import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CardFace, ExpandedStencilSurface } from '@features/widgets';
import type { CardSizeClass, CardSlot, ExpandedStencilContext } from '@features/widgets';
import { DonorCardDataProvider } from '../../data/DonorCardData';
import { DonorPeopleProvider, DonorsPageProvider } from '../../data/cardHost';
import { lapsedCard, todayCard } from './cards';
import { TODAY_CARDS } from './index';

const hooks = vi.hoisted(() => ({
  donorList: vi.fn(),
  approvals: vi.fn(),
  activity: vi.fn(),
  pledges: vi.fn(),
}));
vi.mock('../../../hooks/useDonorList', () => ({ useDonorList: hooks.donorList }));
vi.mock('../../../donor-outreach-log/useOutreachApprovals', () => ({
  useOutreachApprovals: hooks.approvals,
}));
vi.mock('../../../donor-outreach-log/useOutreachActivity', () => ({
  useOutreachActivity: hooks.activity,
}));
vi.mock('@hooks/usePledges', () => ({ usePledges: hooks.pledges }));

const NOW = new Date('2026-11-09T12:00:00Z');
const ROWS = [
  { id: 'g1', donor_name: 'Ada', amount: 100, received_date: '2026-11-05' },
  { id: 'g2', donor_name: 'Cy', amount: 500, received_date: '2025-12-01' },
  { id: 'g3', donor_name: 'Eve', amount: 250, received_date: '2025-05-20' },
];
const donor = (name: string, gifts: string[], totalGiven: number, donationIds: string[]) => ({
  id: name.toLowerCase(),
  name,
  giftCount: gifts.length,
  totalGiven,
  firstGift: gifts[0],
  lastGift: gifts[gifts.length - 1],
  donationIds,
  sources: ['mindlight'],
  affinity: { riskLevel: 'safe' },
});
const DONORS = [
  donor('Ada', ['2026-11-05'], 100, ['g1']),
  donor('Cy', ['2025-12-01'], 500, ['g2']),
  donor('Eve', ['2025-05-20'], 250, ['g3']),
];

const read = (over: Record<string, unknown> = {}) => ({
  donors: DONORS,
  loading: false,
  error: null,
  contactsTruncated: false,
  ...over,
});

/** A slot as the grid hands one to a face, at a size class. */
function slotFor(
  card: CardSlot['card'],
  sizeClass: CardSizeClass,
  opts?: { visibility?: 'full' | 'summary'; stale?: boolean },
): CardSlot {
  const size = {
    colSpan: sizeClass === '1x1' || sizeClass === 'tall' ? 1 : 2,
    rowSpan: sizeClass === 'tall' || sizeClass === 'large' ? 2 : 1,
  };
  return {
    card,
    visibility: opts?.visibility ?? 'full',
    savedSize: size,
    size,
    sizeClass,
    lifted: false,
    stale: opts?.stale,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };
}

const importGiving = vi.fn();

/** Today under the narrow read Home uses, with the page's doors where a test sets them. */
function People({ children, cardKeys = [] }: { children: ReactNode; cardKeys?: string[] }) {
  return (
    <DonorsPageProvider
      value={{ importGiving, outreachState: 'drafts', cardKeys: new Set(cardKeys) }}
    >
      <DonorPeopleProvider nonprofitId="np-1" donations={ROWS} now={NOW}>
        {children}
      </DonorPeopleProvider>
    </DonorsPageProvider>
  );
}

function Giving({ children }: { children: ReactNode }) {
  return (
    <DonorCardDataProvider nonprofitId="np-1" donations={ROWS} now={NOW}>
      {children}
    </DonorCardDataProvider>
  );
}

beforeEach(() => {
  importGiving.mockReset();
  hooks.donorList.mockReset().mockReturnValue(read());
  hooks.approvals.mockReturnValue({ items: [], loading: false, error: null });
  hooks.activity.mockReturnValue({ items: [], loading: false, error: null });
  hooks.pledges.mockReturnValue({ pledges: [], loading: false, error: '' });
});

describe('today card', () => {
  it('is the page card with the group, sizes and presets from the plan', () => {
    expect(TODAY_CARDS.map((module) => module.card.key)).toEqual(['today', 'lapsed']);
    expect(todayCard.card).toMatchObject({
      title: 'Today',
      page: 'donors',
      group: 'donor-detail',
      hasSummaryFace: false,
      fixed: false,
      defaultSize: { colSpan: 2, rowSpan: 2 },
    });
    expect(todayCard.card.presets).toHaveLength(4);
    expect(todayCard.popup).toMatchObject({ size: 'wide', source: /lists on Today/ });
  });

  it('reads its state from the face model, with the importer as the empty door', () => {
    const state = () => renderHook(() => todayCard.useCardState(), { wrapper: People }).result;
    expect(state().current).toEqual({ status: 'ready' });

    hooks.donorList.mockReturnValue(read({ donors: [], loading: true }));
    expect(state().current).toEqual({ status: 'loading' });

    hooks.donorList.mockReturnValue(read({ error: 'timeout' }));
    expect(state().current).toMatchObject({ status: 'error' });

    hooks.donorList.mockReturnValue(read({ donors: [] }));
    const empty = state().current;
    expect(empty).toMatchObject({ status: 'empty', action: { label: 'Import giving history' } });
    if (empty.status === 'empty') empty.action?.onClick();
    expect(importGiving).toHaveBeenCalledTimes(1);
  });

  it('draws the actions stencil across sizes, summary visibility, stale, and item open', () => {
    const open = vi.fn();
    const { rerender } = render(
      <CardFace module={todayCard} slot={slotFor(todayCard.card, '1x1')} open={open} />,
      { wrapper: People },
    );
    // Ada gave four days ago and is still to thank; Cy and Eve are quiet by the calendar,
    // not by the cadence Today judges with, so Today counts one person.
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('person worth a note today')).toBeInTheDocument();
    expect(screen.getByText('Ada')).toBeInTheDocument();
    expect(screen.getByText('Gave 4d ago · $100 total')).toBeInTheDocument();
    expect(screen.getByText('Thank')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ada/ }));
    expect(open).toHaveBeenCalledWith({ item: 'ada' });

    rerender(<CardFace module={todayCard} slot={slotFor(todayCard.card, 'large')} open={open} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Today list' }));
    expect(open).toHaveBeenLastCalledWith(undefined);

    rerender(
      <CardFace
        module={todayCard}
        slot={slotFor(todayCard.card, 'wide', { visibility: 'summary' })}
        open={open}
      />,
    );
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Ada')).toBeNull();

    rerender(
      <CardFace
        module={todayCard}
        slot={slotFor(todayCard.card, '1x1', { stale: true })}
        open={open}
        stale
      />,
    );
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.queryByText('Ada')).toBeNull();
  });

  it('counts nobody to thank once every gift is thanked in Mind Light', () => {
    const thanked = ROWS.map((row) => ({ ...row, thanked_at: '2026-11-06T09:00:00Z' }));
    render(
      <DonorPeopleProvider nonprofitId="np-1" donations={thanked} now={NOW}>
        <CardFace module={todayCard} slot={slotFor(todayCard.card, 'wide')} />
      </DonorPeopleProvider>,
    );
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('waiting on a note today')).toBeInTheDocument();
    expect(screen.getByText('Nobody is waiting on a note today.')).toBeInTheDocument();
  });

  it('reads the donor list again on Try again', () => {
    hooks.donorList.mockReturnValue(read({ error: 'timeout' }));
    const { result } = renderHook(() => todayCard.useCardState(), { wrapper: People });
    const before = hooks.donorList.mock.calls.length;
    act(() => {
      if (result.current.status === 'error') result.current.retry();
    });
    expect(hooks.donorList.mock.calls.length).toBeGreaterThan(before);
  });

  it('opens Today expanded action queue with directory door only when directory is registered', () => {
    const open = vi.fn();
    const ctx: ExpandedStencilContext = {
      card: todayCard.card,
      visibility: 'full',
      collapse: vi.fn(),
      open,
      readOnlyActor: false,
    };
    const { unmount } = render(
      <ExpandedStencilSurface
        stencil={todayCard.expanded!}
        context={ctx}
        title={todayCard.card.title}
        icon={todayCard.icon}
        page={todayCard.card.page}
        motion="settled"
      />,
      { wrapper: People },
    );
    expect(screen.getByText('1 person')).toBeInTheDocument();
    expect(screen.getByText('Ada')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Import giving' }));
    expect(importGiving).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Open directory' })).toBeNull();
    unmount();

    render(
      <People cardKeys={['directory']}>
        <ExpandedStencilSurface
          stencil={todayCard.expanded!}
          context={ctx}
          title={todayCard.card.title}
          icon={todayCard.icon}
          page={todayCard.card.page}
          motion="settled"
        />
      </People>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open directory' }));
    expect(open).toHaveBeenCalledWith('directory');
  });
});

describe('lapsed card', () => {
  it('is one fact, named for LYBUNT', () => {
    expect(lapsedCard.card).toMatchObject({
      key: 'lapsed',
      title: 'Not back this year',
      group: 'donor-detail',
      fixed: true,
    });
    expect(lapsedCard.popup).toEqual({
      size: 'lg',
      source: 'Gave last calendar year, not yet this one (LYBUNT)',
    });
  });

  it('counts who gave in 2025 and not in 2026, and renders the expanded pyramid', () => {
    expect(renderHook(() => lapsedCard.useCardState(), { wrapper: Giving }).result.current).toEqual(
      { status: 'ready' },
    );
    const ctx: ExpandedStencilContext = {
      card: lapsedCard.card,
      visibility: 'full',
      collapse: vi.fn(),
      open: vi.fn(),
      readOnlyActor: false,
    };
    render(
      <Giving>
        <div data-testid="face">
          <CardFace module={lapsedCard} slot={slotFor(lapsedCard.card, '1x1')} />
        </div>
        <ExpandedStencilSurface
          stencil={lapsedCard.expanded!}
          context={ctx}
          title={lapsedCard.card.title}
          icon={lapsedCard.icon}
          page={lapsedCard.card.page}
          motion="settled"
        />
      </Giving>,
    );
    const face = within(screen.getByTestId('face'));
    expect(face.getByText('2')).toBeInTheDocument();
    expect(face.getByText('$750 given by them to date')).toBeInTheDocument();
    expect(face.getByText('Gave in 2025, not yet in 2026')).toBeInTheDocument();
    expect(screen.getAllByText('2 donors').length).toBeGreaterThan(0);
    expect(screen.getByText('Prior-year total (2025)')).toBeInTheDocument();
    expect(screen.getAllByText('$750').length).toBeGreaterThan(0);
  });
});
