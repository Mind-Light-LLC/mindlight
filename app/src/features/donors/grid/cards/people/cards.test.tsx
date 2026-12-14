import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CardFace, ExpandedStencilSurface } from '@features/widgets';
import type {
  CardModule,
  CardSizeClass,
  CardSlot,
  ExpandedStencilContext,
  StencilOpen,
} from '@features/widgets';
import { DonorCardDataProvider } from '../../data/DonorCardData';
import { DonorPeopleFromCardData, DonorsPageProvider } from '../../data/cardHost';
import { commitmentsCard, directoryCard, newDonorsCard, segmentsCard } from './cards';
import { PEOPLE_CARDS } from './index';

const hooks = vi.hoisted(() => ({
  donorList: vi.fn(),
  approvals: vi.fn(),
  activity: vi.fn(),
  pledges: vi.fn(),
  listSegments: vi.fn(),
}));
vi.mock('../../../hooks/useDonorList', () => ({ useDonorList: hooks.donorList }));
vi.mock('../../../donor-outreach-log/useOutreachApprovals', () => ({
  useOutreachApprovals: hooks.approvals,
}));
vi.mock('../../../donor-outreach-log/useOutreachActivity', () => ({
  useOutreachActivity: hooks.activity,
}));
vi.mock('@hooks/usePledges', () => ({ usePledges: hooks.pledges }));
vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api')>()),
  listDonorSegments: hooks.listSegments,
}));
vi.mock('../../../donor-households/useDonorHouseholds', () => ({
  useDonorHouseholds: () => ({ households: [], loading: false, error: null }),
}));
vi.mock('../../../donor-segment-builder/useDonorSegments', () => ({
  useDonorSegments: () => ({
    savedSegments: [{ id: 's1', name: 'Major Donors', count: 4 }],
    deleteSegment: vi.fn(),
  }),
}));
vi.mock('../../../donor-segment-builder/useFiscalYearStartMonth', () => ({
  useFiscalYearStartMonth: () => 1,
}));

const NOW = new Date('2026-11-10T12:00:00Z');
const ROWS = [
  { id: 'g1', donor_name: 'Ada', amount: 150, received_date: '2026-11-04' },
  { id: 'g2', donor_name: 'Cy', amount: 500, received_date: '2025-12-01' },
];
const donor = (id: string, name: string, giftCount: number, totalGiven: number, date: string) => ({
  id,
  name,
  giftCount,
  totalGiven,
  firstGift: date,
  lastGift: date,
  donationIds: [id],
  sources: ['mindlight'],
  affinity: { riskLevel: 'safe' },
});
const DONORS = [donor('g1', 'Ada', 1, 150, '2026-11-04'), donor('g2', 'Cy', 2, 500, '2025-12-01')];
const PLEDGES = [
  {
    id: 'p1',
    donor_name: 'Ada',
    total_amount: 1000,
    received_amount: 250,
    status: 'active',
    installments: [
      {
        id: 'i1',
        sequence_number: 1,
        due_date: '2026-11-01',
        amount: 500,
        received_amount: 250,
        status: 'scheduled',
      },
    ],
  },
];

const importGiving = vi.fn();
const retry = vi.fn();
const setDonors = (donors = DONORS) =>
  hooks.donorList.mockReturnValue({
    donors,
    loading: false,
    error: null,
    contactsTruncated: false,
  });

function Page({ rows = ROWS, children }: { rows?: unknown[]; children: ReactNode }) {
  return (
    <DonorsPageProvider value={{ importGiving, outreachState: 'drafts', cardKeys: new Set() }}>
      <DonorCardDataProvider nonprofitId="np-1" donations={rows} now={NOW}>
        <DonorPeopleFromCardData retry={retry}>{children}</DonorPeopleFromCardData>
      </DonorCardDataProvider>
    </DonorsPageProvider>
  );
}

function slotFor(
  module: CardModule,
  sizeClass: CardSizeClass,
  opts?: { visibility?: 'full' | 'summary'; stale?: boolean },
): CardSlot {
  const size = {
    colSpan: sizeClass === '1x1' || sizeClass === 'tall' ? 1 : 2,
    rowSpan: sizeClass === 'tall' || sizeClass === 'large' ? 2 : 1,
  };
  return {
    card: module.card,
    visibility: opts?.visibility ?? 'full',
    savedSize: size,
    size,
    sizeClass,
    lifted: false,
    stale: opts?.stale,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };
}

function stateOf(module: CardModule, rows: unknown[] = ROWS) {
  const wrapper = ({ children }: { children: ReactNode }) => <Page rows={rows}>{children}</Page>;
  return renderHook(() => module.useCardState(), { wrapper });
}

function renderCard(
  module: CardModule,
  sizeClass: CardSizeClass,
  opts?: { visibility?: 'full' | 'summary'; stale?: boolean; open?: StencilOpen },
) {
  const ctx: ExpandedStencilContext = {
    card: module.card,
    visibility: opts?.visibility ?? 'full',
    collapse: vi.fn(),
    open: vi.fn(),
    readOnlyActor: false,
  };
  return render(
    <Page>
      <CardFace
        module={module}
        slot={slotFor(module, sizeClass, opts)}
        open={opts?.open}
        stale={opts?.stale}
      />
      <ExpandedStencilSurface
        stencil={module.expanded!}
        context={ctx}
        title={module.card.title}
        icon={module.icon}
        page={module.card.page}
        motion="settled"
      />
    </Page>,
  );
}

beforeEach(() => {
  importGiving.mockReset();
  retry.mockReset();
  setDonors();
  hooks.approvals.mockReturnValue({ items: [], loading: false, error: null });
  hooks.activity.mockReturnValue({ items: [], loading: false, error: null });
  hooks.pledges.mockReturnValue({ pledges: PLEDGES, loading: false, error: '' });
  hooks.listSegments.mockResolvedValue({
    data: [{ id: 's1', name: 'Major Donors', definition: { count: 4 }, created_at: '2026-10-01' }],
    error: null,
  });
});

describe('people cards', () => {
  it('exports commitments and the three gallery cards with plan sizes and groups', () => {
    expect(PEOPLE_CARDS.map((m) => m.card.key)).toEqual([
      'commitments',
      'directory',
      'segments',
      'new-donors',
    ]);
    const shape = ({ card, popup }: CardModule) => {
      const sizes = [card.minSize, card.maxSize, card.defaultSize].map(
        (s) => `${s.colSpan}x${s.rowSpan}`,
      );
      return [card.title, card.group, card.hasSummaryFace, popup.size, ...sizes].join(' ');
    };
    expect(PEOPLE_CARDS.map(shape)).toEqual([
      'Pledges donor-detail false wide 1x1 2x1 1x1',
      'Directory donor-detail false wide 1x1 2x2 1x1',
      'Segments donor-detail false wide 1x1 2x1 1x1',
      'New donors donor-detail false lg 1x1 2x2 1x1',
    ]);
    for (const module of PEOPLE_CARDS) {
      expect(module.popup.sentence).toMatch(/\.$/);
      expect(module.popup.source).toMatch(/\.$/);
    }
    expect(commitmentsCard.popup.source).toMatch(/Recurring giving plans are not recorded/);
  });

  it('drives Pledges across loading, error with retry, empty, ready face, and pop-up', async () => {
    expect(stateOf(commitmentsCard).result.current).toEqual({ status: 'ready' });
    hooks.pledges.mockReturnValue({ pledges: [], loading: true, error: '' });
    expect(stateOf(commitmentsCard).result.current).toEqual({ status: 'loading' });
    hooks.pledges.mockReturnValue({ pledges: [], loading: false, error: 'db down' });
    const failed = stateOf(commitmentsCard).result.current;
    expect(failed).toMatchObject({ status: 'error' });
    if (failed.status === 'error') failed.retry();
    expect(retry).toHaveBeenCalledTimes(1);
    hooks.pledges.mockReturnValue({ pledges: [], loading: false, error: '' });
    expect(stateOf(commitmentsCard).result.current).toMatchObject({
      status: 'empty',
      message: 'No pledges are recorded yet.',
    });

    hooks.pledges.mockReturnValue({ pledges: PLEDGES, loading: false, error: '' });
    const { unmount } = renderCard(commitmentsCard, 'wide');
    expect(screen.getAllByText('$750').length).toBeGreaterThan(0);
    expect(screen.getByText('owed')).toBeInTheDocument();
    expect(screen.getByText('1 pledge overdue')).toBeInTheDocument();
    expect(screen.getByText(/Ada: \$250 due/)).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Pledge installments due by month over the next year.' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Outstanding balance')).toBeInTheDocument();
    unmount();

    const { unmount: unmountSummary } = renderCard(commitmentsCard, 'wide', {
      visibility: 'summary',
    });
    expect(screen.getByText('still owed, with 1 pledge overdue')).toBeInTheDocument();
    expect(screen.queryByText(/Ada:/)).toBeNull();
    unmountSummary();

    renderCard(commitmentsCard, '1x1', { stale: true });
    expect(screen.getAllByText('$750').length).toBeGreaterThan(0);
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('draws Directory with roster stencil and opens expanded dossier-split', () => {
    expect(stateOf(directoryCard).result.current).toEqual({ status: 'ready' });
    setDonors([]);
    const empty = stateOf(directoryCard, []).result.current;
    expect(empty).toMatchObject({ status: 'empty', action: { label: 'Import giving history' } });
    if (empty.status === 'empty') empty.action?.onClick();
    expect(importGiving).toHaveBeenCalledTimes(1);

    setDonors();
    const open = vi.fn();
    const { unmount } = renderCard(directoryCard, 'tall', { open });
    expect(screen.getAllByText('2').length).toBeGreaterThan(0);
    expect(screen.getByText('people in your directory')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: '2 people in your directory' });
    expect(list.children).toHaveLength(2);
    fireEvent.click(within(list).getByRole('button', { name: /Cy/ }));
    expect(open).toHaveBeenCalledWith({ item: 'g2' });
    fireEvent.click(screen.getByRole('button', { name: 'Open directory' }));
    expect(open).toHaveBeenLastCalledWith(undefined);
    expect(screen.getByText('Donor directory')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Import CSV' }));
    expect(importGiving).toHaveBeenCalledTimes(2);
    unmount();

    renderCard(directoryCard, 'wide', { visibility: 'summary', open });
    expect(screen.getByText('2 active')).toBeInTheDocument();
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cy/ })).toBeNull();
  });

  it('loads saved segments honestly, retries on error, and opens expanded creator-studio', async () => {
    const hook = stateOf(segmentsCard);
    expect(hook.result.current).toEqual({ status: 'loading' });
    await waitFor(() => expect(hook.result.current).toEqual({ status: 'ready' }));

    hooks.listSegments.mockResolvedValueOnce({ data: [], error: { message: 'failed' } });
    const failing = stateOf(segmentsCard);
    await waitFor(() => expect(failing.result.current).toMatchObject({ status: 'error' }));
    hooks.listSegments.mockResolvedValueOnce({ data: [], error: null });
    act(() => {
      if (failing.result.current.status === 'error') failing.result.current.retry();
    });
    await waitFor(() => expect(failing.result.current).toEqual({ status: 'ready' }));

    renderCard(segmentsCard, 'wide');
    expect(await screen.findByText('1')).toBeInTheDocument();
    expect(screen.getByText('saved segment, plus 8 built-in presets')).toBeInTheDocument();
    expect(screen.getByText('2 givers to filter')).toBeInTheDocument();
    expect(screen.getByText('Standard cohorts')).toBeInTheDocument();
  });

  it('draws New donors through actions stencil and opens expanded action-queue', () => {
    expect(stateOf(newDonorsCard).result.current).toEqual({ status: 'ready' });
    const open = vi.fn();
    const view = renderCard(newDonorsCard, 'tall', { open });
    expect(screen.getByText('first-time giver in the last 45 days')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ada/ }));
    expect(open).toHaveBeenCalledWith({ item: 'g1' });
    fireEvent.click(screen.getByRole('button', { name: 'Draft welcomes' }));
    expect(open).toHaveBeenLastCalledWith(undefined);
    expect(screen.getByText('1 new')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Draft welcome' })).toBeInTheDocument();

    view.rerender(
      <Page>
        <CardFace
          module={newDonorsCard}
          slot={slotFor(newDonorsCard, 'wide', { visibility: 'summary' })}
          open={open}
        />
      </Page>,
    );
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ada/ })).toBeNull();

    setDonors([donor('g2', 'Cy', 2, 500, '2025-12-01')]);
    const emptyCtx: ExpandedStencilContext = {
      card: newDonorsCard.card,
      visibility: 'full',
      collapse: vi.fn(),
      open: vi.fn(),
      readOnlyActor: false,
    };
    view.rerender(
      <Page>
        <ExpandedStencilSurface
          stencil={newDonorsCard.expanded!}
          context={emptyCtx}
          title={newDonorsCard.card.title}
          icon={newDonorsCard.icon}
          page={newDonorsCard.card.page}
          motion="settled"
        />
      </Page>,
    );
    expect(
      screen.getByText('No first-time donors recorded in the last 45 days.'),
    ).toBeInTheDocument();
  });
});
