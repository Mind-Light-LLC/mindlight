import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CardFace, ExpandedStencilSurface, cardSize } from '@features/widgets';
import type { CardSlot, ExpandedStencilContext } from '@features/widgets';
import type { HomeDatedItem } from '../../data/homeWeek';
import { HomePageDataValue, type HomePageData } from '../../data/HomePageDataProvider';
import { homePageFixture } from '../../data/homePageFixture';
import { HomeShellProvider } from '../../homeShell';
import { weekCard, weekModule } from './weekCard';

const NOW = new Date(2026, 10, 10, 12, 0);
const ITEMS: HomeDatedItem[] = [
  { id: 'task:t1', kind: 'task', title: 'Review board minutes', day: '2026-11-10', amount: null },
  { id: 'grant:g1', kind: 'grant', title: 'City Youth Fund', day: '2026-11-11', amount: null },
  { id: 'bill:b1', kind: 'bill', title: 'Pacific Printing', day: '2026-11-13', amount: 4200 },
  { id: 'pledge:p1', kind: 'pledge', title: 'Pledge payment', day: '2026-11-14', amount: 500 },
];

const slotCols = (colSpan: number, visibility: CardSlot['visibility'] = 'full'): CardSlot => ({
  card: weekCard,
  visibility,
  savedSize: cardSize(colSpan, 1),
  size: cardSize(colSpan, 1),
  sizeClass: 'wide',
  lifted: false,
  controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
});

function mockMatchMedia(matches: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

const setActiveTab = vi.fn();
const wrap =
  (data: HomePageData) =>
  ({ children }: { children: ReactNode }) => (
    <HomeShellProvider value={{ setActiveTab, userId: 'u-1' }}>
      <HomePageDataValue value={data}>{children}</HomePageDataValue>
    </HomeShellProvider>
  );

const fullWeek = () =>
  homePageFixture({ week: { from: '2026-11-10', to: '2026-11-16', items: ITEMS } }, NOW);

describe('week card', () => {
  beforeEach(() => {
    setActiveTab.mockReset();
    mockMatchMedia(false);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is Home-owned, 2x1 to 4x1, default 2x1, with a summary face', () => {
    expect(weekCard).toMatchObject({
      key: 'week',
      title: 'This week',
      page: 'home',
      group: 'programs',
      hasSummaryFace: true,
      fixed: false,
      minSize: { colSpan: 2, rowSpan: 1 },
      maxSize: { colSpan: 4, rowSpan: 1 },
      defaultSize: { colSpan: 2, rowSpan: 1 },
      presets: [
        { colSpan: 2, rowSpan: 1 },
        { colSpan: 3, rowSpan: 1 },
        { colSpan: 4, rowSpan: 1 },
      ],
    });
  });

  it('reads loading, error, empty and ready states from the week sources', () => {
    const loading = homePageFixture(
      { reads: { ...homePageFixture().reads, events: { state: 'loading', error: null } } },
      NOW,
    );
    expect(renderHook(weekModule.useCardState, { wrapper: wrap(loading) }).result.current).toEqual({
      status: 'loading',
    });

    const retry = vi.fn();
    const failed = homePageFixture(
      { retry, reads: { ...homePageFixture().reads, pledges: { state: 'failed', error: 'err' } } },
      NOW,
    );
    const state = renderHook(weekModule.useCardState, { wrapper: wrap(failed) }).result.current;
    expect(state.status).toBe('error');
    if (state.status === 'error') state.retry();
    expect(retry).toHaveBeenCalledTimes(1);

    expect(
      renderHook(weekModule.useCardState, { wrapper: wrap(homePageFixture({}, NOW)) }).result
        .current,
    ).toMatchObject({
      status: 'empty',
      title: 'Nothing due this week',
      message:
        'Grant deadlines, unpaid bills, pledge payments, events, and tasks given to you show up here.',
      action: { label: "Ask Phil what's coming" },
    });
    expect(
      renderHook(weekModule.useCardState, { wrapper: wrap(fullWeek()) }).result.current,
    ).toEqual({
      status: 'ready',
    });
  });

  it('draws the 7-day calendar stencil across spans, stale, phone, and summary visibility', () => {
    const open = vi.fn();
    const { rerender } = render(<CardFace module={weekModule} slot={slotCols(2)} open={open} />, {
      wrapper: wrap(fullWeek()),
    });

    const strip = screen.getByRole('group', { name: 'This week' });
    expect(strip.children).toHaveLength(7);
    expect(strip.children[0]).toHaveAttribute('data-today', 'true');
    fireEvent.click(strip.children[1]);
    expect(open).toHaveBeenCalledWith({ period: '2026-11-11' });

    const list = screen.getByRole('list', { name: 'Coming up' });
    expect(list.children).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /Review board minutes/ }));
    expect(open).toHaveBeenCalledWith({ item: 'task:t1', period: '2026-11-10' });

    rerender(<CardFace module={weekModule} slot={slotCols(4)} open={open} />);
    expect(screen.getByRole('group', { name: 'This week' }).children).toHaveLength(7);

    rerender(<CardFace module={weekModule} slot={slotCols(2)} stale open={open} />);
    expect(screen.getByRole('group', { name: 'This week' }).children).toHaveLength(7);
    expect(screen.queryByRole('list', { name: 'Coming up' })).toBeNull();

    mockMatchMedia(true);
    rerender(<CardFace module={weekModule} slot={slotCols(2)} open={open} />);
    expect(screen.queryByRole('list', { name: 'Coming up' })).toBeNull();
    expect(screen.getByRole('group', { name: 'This week' }).children[1].tagName).toBe('SPAN');
    mockMatchMedia(false);

    rerender(<CardFace module={weekModule} slot={slotCols(3, 'summary')} open={open} />);
    expect(screen.queryByText(/Pacific Printing/)).toBeNull();
    expect(screen.queryByText(/\$4,200/)).toBeNull();
    expect(screen.getByText('4 this week. Totals only.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('renders the expanded calendar-matrix stencil, filters by period, jumps to sources, and shows an alert on failure', () => {
    expect(weekModule.expanded?.kind).toBe('calendar-matrix');
    if (!weekModule.expanded) throw new Error('expected expanded stencil');
    const open = vi.fn();
    const collapse = vi.fn();
    const baseCtx: ExpandedStencilContext = {
      card: weekCard,
      page: 'home',
      visibility: 'full',
      collapse,
      open,
    };
    const { rerender } = render(
      <ExpandedStencilSurface
        stencil={weekModule.expanded}
        context={baseCtx}
        title={weekCard.title}
        icon={weekModule.icon}
        page="home"
      />,
      { wrapper: wrap(fullWeek()) },
    );
    expect(screen.getByTestId('expanded-calendar-matrix')).toBeInTheDocument();
    expect(screen.getByText(/Payroll dates are not recorded yet\./)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Review board minutes/ }));
    expect(open).toHaveBeenCalledWith('waiting');
    fireEvent.click(screen.getByRole('button', { name: /Pacific Printing/ }));
    expect(setActiveTab).toHaveBeenCalledWith('financials:spending:vendors');
    fireEvent.click(screen.getByRole('button', { name: /Pledge payment/ }));
    expect(setActiveTab).toHaveBeenCalledWith('donors:commitments');
    fireEvent.click(screen.getByRole('button', { name: /City Youth Fund/ }));
    expect(setActiveTab).toHaveBeenCalledWith('grants');

    rerender(
      <ExpandedStencilSurface
        stencil={weekModule.expanded}
        context={{ ...baseCtx, initialFilter: { period: '2026-11-13', item: 'bill:b1' } }}
        title={weekCard.title}
        icon={weekModule.icon}
        page="home"
      />,
    );
    expect(screen.getByText('Pacific Printing')).toBeInTheDocument();
    expect(screen.queryByText('City Youth Fund')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show all 7 days' }));
    expect(screen.getByText('City Youth Fund')).toBeInTheDocument();

    const failed = homePageFixture(
      { reads: { ...homePageFixture().reads, bills: { state: 'failed', error: 'err' } } },
      NOW,
    );
    rerender(
      <HomePageDataValue value={failed}>
        <ExpandedStencilSurface
          stencil={weekModule.expanded}
          context={baseCtx}
          title={weekCard.title}
          icon={weekModule.icon}
          page="home"
        />
      </HomePageDataValue>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load bills for this week.');
  });
});
