import { fireEvent, render, renderHook, screen } from '@testing-library/react';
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
import { DonorsPageProvider } from '../../data/cardHost';
import { giftSizesCard, givingCard, reportsCard, retentionCard, statementsCard } from './cards';
import { GIVING_CARDS } from './index';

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

const NOW = new Date(2026, 10, 9, 12);
/** Ada gave twice this year; Bo came back in 2025 and Dee did not; Cy and Eve were new then. */
const ROWS = [
  { id: 'g1', donor_name: 'Ada', amount: 80, received_date: '2026-03-04' },
  { id: 'g2', donor_name: 'Ada', amount: 1500, received_date: '2026-11-02' },
  { id: 'g3', donor_name: 'Cy', amount: 500, received_date: '2025-12-01' },
  { id: 'g4', donor_name: 'Eve', amount: 250, received_date: '2025-05-20' },
  { id: 'g5', donor_name: 'Bo', amount: 100, received_date: '2024-06-01' },
  { id: 'g6', donor_name: 'Bo', amount: 300, received_date: '2025-06-01' },
  { id: 'g7', donor_name: 'Dee', amount: 60, received_date: '2024-02-10' },
];
const importGiving = vi.fn();

interface PageProps {
  rows?: unknown[];
  /** Left off, the card sits on a page with no importer to offer. */
  doors?: boolean;
  children: ReactNode;
}

function Page({ rows = ROWS, doors = true, children }: PageProps) {
  const data = (
    <DonorCardDataProvider nonprofitId="np-1" orgName="Lantern" donations={rows} now={NOW}>
      {children}
    </DonorCardDataProvider>
  );
  return doors ? (
    <DonorsPageProvider value={{ importGiving, outreachState: 'drafts', cardKeys: new Set() }}>
      {data}
    </DonorsPageProvider>
  ) : (
    data
  );
}

/** A slot as the grid hands one to a face, at a size class. */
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

function face(
  module: CardModule,
  sizeClass: CardSizeClass,
  rows: unknown[] = ROWS,
  opts?: { visibility?: 'full' | 'summary'; stale?: boolean; open?: StencilOpen },
) {
  return render(
    <Page rows={rows}>
      <CardFace
        module={module}
        slot={slotFor(module, sizeClass, opts)}
        open={opts?.open}
        stale={opts?.stale}
      />
    </Page>,
  );
}

beforeEach(() => {
  importGiving.mockReset();
  hooks.donorList.mockReturnValue({
    donors: [],
    loading: false,
    error: null,
    contactsTruncated: false,
  });
  hooks.approvals.mockReturnValue({ items: [], loading: false, error: null });
  hooks.activity.mockReturnValue({ items: [], loading: false, error: null });
  hooks.pledges.mockReturnValue({ pledges: [], loading: false, error: '' });
});

describe('giving cards', () => {
  it('lists the five cards with the groups, sizes and pop-ups from the plan', () => {
    expect(GIVING_CARDS.map((module) => module.card.key).join(' ')).toBe(
      'giving retention gift-sizes reports statements',
    );
    const shape = (module: CardModule) => {
      const { group, hasSummaryFace, minSize, maxSize, defaultSize } = module.card;
      const sizes = [minSize, maxSize, defaultSize].map((s) => `${s.colSpan}x${s.rowSpan}`);
      return [group, hasSummaryFace, ...sizes].join(' ');
    };
    expect(GIVING_CARDS.map(shape)).toEqual([
      'money-totals false 1x1 4x2 2x1',
      'donor-detail false 1x1 2x1 1x1',
      'donor-detail false 1x1 2x2 1x2',
      'donor-detail false 1x1 2x1 1x1',
      'donor-detail false 1x1 1x1 1x1',
    ]);
    expect(statementsCard.card.fixed).toBe(true);
    for (const module of GIVING_CARDS) {
      expect(module.popup.sentence).toMatch(/\.$/);
      expect(module.popup.source).toMatch(/\.$/);
    }
    expect(GIVING_CARDS.filter((module) => module.popup.picture).map((m) => m.card.key)).toEqual([
      'giving',
      'gift-sizes',
    ]);
  });

  it('reads each state from its face model, with the importer as the empty door', () => {
    for (const module of GIVING_CARDS) {
      const ready = renderHook(() => module.useCardState(), { wrapper: Page }).result.current;
      expect(ready).toEqual({ status: 'ready' });
      const Empty = ({ children }: { children: ReactNode }) => <Page rows={[]}>{children}</Page>;
      const empty = renderHook(() => module.useCardState(), { wrapper: Empty }).result.current;
      expect(empty).toMatchObject({ status: 'empty', action: { label: 'Import giving history' } });
      if (empty.status === 'empty') empty.action?.onClick();
    }
    expect(importGiving).toHaveBeenCalledTimes(GIVING_CARDS.length);
    const Bare = ({ children }: { children: ReactNode }) => (
      <Page rows={[]} doors={false}>
        {children}
      </Page>
    );
    const bare = renderHook(() => givingCard.useCardState(), { wrapper: Bare }).result.current;
    expect(bare).toMatchObject({
      status: 'empty',
      message: 'No gifts are recorded yet, so nothing raised can be shown.',
      action: { label: 'Import giving history' },
    });
  });

  it('draws Giving this year as a bars chart stencil across 1x1, wide, large, zero, and stale states', () => {
    const open = vi.fn();
    const { unmount } = face(givingCard, '1x1');
    expect(screen.getByText('$1,580')).toBeInTheDocument();
    expect(screen.getByText('Up 187% vs 2025 YTD')).toBeInTheDocument();
    expect(
      screen.getByRole('img', {
        name: /Raised by month in 2026:.*March, \$80.*November, \$1,500/,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText('from 1 donor in 2026')).toBeNull();
    unmount();

    const { unmount: unmountWide } = face(givingCard, 'wide');
    expect(screen.getByText('from 1 donor in 2026')).toBeInTheDocument();
    expect(screen.getByText('Up 187% vs 2025 YTD')).toBeInTheDocument();
    unmountWide();

    const { unmount: unmountLarge } = face(givingCard, 'large', ROWS, { open });
    fireEvent.click(screen.getByRole('button', { name: 'Open giving ledger' }));
    expect(open).toHaveBeenCalledTimes(1);
    unmountLarge();

    const { unmount: unmountZero } = face(
      givingCard,
      'wide',
      ROWS.filter((r) => !r.received_date.startsWith('2026')),
    );
    expect(screen.getByText('$0')).toBeInTheDocument();
    expect(screen.getByText('No gifts are dated this year yet.')).toBeInTheDocument();
    unmountZero();

    face(givingCard, '1x1', ROWS, { stale: true });
    expect(screen.getByText('$1,580')).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('draws Who came back as a donut chart stencil, with slice buttons when wide and not summary', () => {
    const open = vi.fn();
    const { unmount } = face(retentionCard, '1x1');
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByText("of 2024's donors")).toBeInTheDocument();
    expect(screen.getByText('1 came back')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Came back/ })).toBeNull();
    unmount();

    const { unmount: unmountWide } = face(retentionCard, 'wide', ROWS, { open });
    expect(screen.getByText('gave again in 2025')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Came back/ }));
    expect(open).toHaveBeenCalledWith({ category: 'retained' });
    expect(screen.getByRole('button', { name: /New/ })).toBeInTheDocument();
    unmountWide();

    face(retentionCard, 'wide', ROWS, { visibility: 'summary', open });
    expect(screen.queryByRole('button', { name: /Came back/ })).toBeNull();
  });

  it('draws Gift sizes as a bars chart stencil with median headline and three size columns', () => {
    const open = vi.fn();
    face(giftSizesCard, 'tall', ROWS, { open });
    expect(screen.getByText('$790')).toBeInTheDocument();
    expect(screen.getByText('median')).toBeInTheDocument();
    expect(screen.getByText('1 gift $1,000+')).toBeInTheDocument();
    expect(screen.getByText('2 gifts in 2026, January 1 through today')).toBeInTheDocument();
    expect(
      screen.getByRole('img', {
        name: 'Gifts by size in 2026: 1 under $100, 0 from $100 to $999, 1 of $1,000 and up.',
      }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open gift bands' }));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('draws Reports and Year-end statements through the figure stencil from the same gift set', () => {
    const { unmount } = face(reportsCard, '1x1');
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getByText('gifts in your reports, 2024 to 2026')).toBeInTheDocument();
    unmount();
    face(statementsCard, '1x1');
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('donor has a 2026 statement so far')).toBeInTheDocument();
  });

  it('says some gifts may not have loaded once the read reaches the server cap', () => {
    const rows = Array.from({ length: 1000 }, (_, at) => ({
      id: `r${at}`,
      donor_name: `Donor ${at % 40}`,
      amount: 50,
      received_date: '2026-05-01',
    }));
    face(givingCard, '1x1', rows);
    expect(screen.getByText('$50,000')).toBeInTheDocument();
    expect(screen.getByText('Some gifts may not have loaded')).toBeInTheDocument();
  });

  it('opens expanded stencils for Giving this year, Gift sizes, Retention, Reports, and Statements', () => {
    const renderExpanded = (module: CardModule) => {
      const ctx: ExpandedStencilContext = {
        card: module.card,
        visibility: 'full',
        collapse: vi.fn(),
        open: vi.fn(),
        readOnlyActor: false,
      };
      return render(
        <Page>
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
    };

    const { unmount: unmountGiving } = renderExpanded(givingCard);
    expect(screen.getByText('2026 year to date')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export YTD CSV' })).toBeInTheDocument();
    unmountGiving();

    const { unmount: unmountSizes } = renderExpanded(giftSizesCard);
    expect(screen.getByText('2026 gift distribution')).toBeInTheDocument();
    unmountSizes();

    const { unmount: unmountRet } = renderExpanded(retentionCard);
    expect(screen.getByText('2025 donor retention')).toBeInTheDocument();
    unmountRet();

    const { unmount: unmountRep } = renderExpanded(reportsCard);
    expect(screen.getByText('Year-over-year donor retention')).toBeInTheDocument();
    unmountRep();

    renderExpanded(statementsCard);
    expect(screen.getByText('1 statement')).toBeInTheDocument();
    expect(screen.getByText('Ada')).toBeInTheDocument();
    expect(screen.queryByText('Cy')).toBeNull();
  });
});
