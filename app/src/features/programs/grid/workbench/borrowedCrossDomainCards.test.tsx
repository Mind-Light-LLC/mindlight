import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CardFace,
  ExpandedStencilSurface,
  assertZeroBubbleOverflow,
  cardSize as s,
  type CardModule,
  type CardSlot,
  type ExpandedStencilContext,
} from '@features/widgets';
import { STRESS_PROGRAM_NAME } from '../cards/expandedTestHarness';

const {
  useWorkspaceDataMock,
  listPlaidAccountsMock,
  listManualAccountsMock,
  listApplicationsMock,
  dispatchDashboardTabNavigationMock,
} = vi.hoisted(() => ({
  useWorkspaceDataMock: vi.fn(),
  listPlaidAccountsMock: vi.fn(),
  listManualAccountsMock: vi.fn(),
  listApplicationsMock: vi.fn(),
  dispatchDashboardTabNavigationMock: vi.fn(),
}));

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => useWorkspaceDataMock(),
}));
vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    financialsApi: {
      ...actual.financialsApi,
      listPlaidAccounts: (...args: unknown[]) => listPlaidAccountsMock(...args),
    },
    grantsApi: {
      ...actual.grantsApi,
      listApplications: (...args: unknown[]) => listApplicationsMock(...args),
    },
  };
});
vi.mock('@lib/dashboardNavigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@lib/dashboardNavigation')>()),
  dispatchDashboardTabNavigation: (...args: unknown[]) =>
    dispatchDashboardTabNavigationMock(...args),
}));

import {
  BORROWED_CROSS_DOMAIN_CARDS,
  borrowedDeadlinesCard,
  borrowedDonorsTodayCard,
  borrowedRunwayCard,
} from './borrowedCrossDomainCards';

function wrapQuery(children: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function makeSlot(module: CardModule): CardSlot {
  return {
    card: module.card,
    visibility: 'full',
    savedSize: s(2, 2),
    size: s(2, 2),
    sizeClass: 'large',
    lifted: false,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };
}

function makeCtx(
  module: CardModule,
  visibility: 'full' | 'summary' = 'full',
): ExpandedStencilContext {
  return {
    card: module.card,
    page: 'programs',
    visibility,
    orgKey: 'np-1',
    readOnlyActor: null,
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('borrowedCrossDomainCards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useWorkspaceDataMock.mockReturnValue({
      nonprofit: { id: 'np-1', name: 'Bay Aid' },
      donations: [
        { id: 'don-1', donor_name: 'Maria Alvarez', amount: 2500, created_at: '2026-11-01' },
      ],
    });
    listPlaidAccountsMock.mockResolvedValue({
      data: [{ id: 'acc-1', current_balance: 120000 }],
      error: null,
    });
    listManualAccountsMock.mockResolvedValue({
      data: [{ id: 'man-1', balance: 30000 }],
      error: null,
    });
    listApplicationsMock.mockResolvedValue({
      data: [
        {
          id: 'app-1',
          title: 'Community Nutrition Grant',
          status: 'draft',
          deadline: '2026-12-20',
          amount_requested: 50000,
        },
      ],
      error: null,
    });
  });

  it('exports the three cross-domain cards as stencil + expanded modules without Popup or Face', () => {
    expect(BORROWED_CROSS_DOMAIN_CARDS).toEqual([
      borrowedRunwayCard,
      borrowedDeadlinesCard,
      borrowedDonorsTodayCard,
    ]);
    for (const mod of BORROWED_CROSS_DOMAIN_CARDS) {
      expect(mod.stencil).toBeDefined();
      expect(mod.expanded).toBeDefined();
      expect('Popup' in mod).toBe(false);
      expect('Face' in mod).toBe(false);
    }
    expect(borrowedRunwayCard.viewOnly?.({ tier: 5, role: 'volunteer' })).toBe(
      'Staff on the Finances page',
    );
    expect(borrowedRunwayCard.viewOnly?.({ tier: 2, role: 'admin' })).toBeNull();
  });

  it('renders Cash on hand closed face and expanded surface with zero bubble overflow', async () => {
    const { container } = render(
      wrapQuery(
        <>
          <CardFace module={borrowedRunwayCard} slot={makeSlot(borrowedRunwayCard)} />
          <ExpandedStencilSurface
            stencil={borrowedRunwayCard.expanded!}
            context={makeCtx(borrowedRunwayCard)}
            title={borrowedRunwayCard.card.title}
            icon={borrowedRunwayCard.icon}
            page="programs"
            motion="settled"
          />
        </>,
      ),
    );
    await waitFor(() => expect(screen.getAllByText('$120K').length).toBeGreaterThan(0));
    assertZeroBubbleOverflow(container);
    fireEvent.click(screen.getByRole('button', { name: 'Open Finances' }));
    expect(dispatchDashboardTabNavigationMock).toHaveBeenCalledWith(
      'financials:overview',
      'Open Finances',
    );
  });

  it('renders Deadlines expanded surface with stress title and zero bubble overflow', async () => {
    listApplicationsMock.mockResolvedValue({
      data: [
        {
          id: 'app-stress',
          title: STRESS_PROGRAM_NAME,
          status: 'in_review',
          deadline: '2026-12-31',
          amount_requested: 12450000,
        },
      ],
      error: null,
    });
    const { container } = render(
      wrapQuery(
        <ExpandedStencilSurface
          stencil={borrowedDeadlinesCard.expanded!}
          context={makeCtx(borrowedDeadlinesCard)}
          title={borrowedDeadlinesCard.card.title}
          icon={borrowedDeadlinesCard.icon}
          page="programs"
          motion="settled"
        />,
      ),
    );
    await waitFor(() => expect(screen.getByText(/Eastside Intergenerational/)).toBeInTheDocument());
    assertZeroBubbleOverflow(container);
  });

  it('hides donor names at summary visibility and passes overflow check under stress', () => {
    useWorkspaceDataMock.mockReturnValue({
      nonprofit: { id: 'np-1', name: 'Bay Aid' },
      donations: [
        {
          id: 'don-stress',
          donor_name: STRESS_PROGRAM_NAME,
          amount: 12450000,
          created_at: '2026-11-01',
        },
      ],
    });
    const full = render(
      wrapQuery(
        <ExpandedStencilSurface
          stencil={borrowedDonorsTodayCard.expanded!}
          context={makeCtx(borrowedDonorsTodayCard, 'full')}
          title={borrowedDonorsTodayCard.card.title}
          icon={borrowedDonorsTodayCard.icon}
          page="programs"
          motion="settled"
        />,
      ),
    );
    expect(screen.getByText(/Eastside Intergenerational/)).toBeInTheDocument();
    assertZeroBubbleOverflow(full.container);
    full.unmount();

    render(
      wrapQuery(
        <ExpandedStencilSurface
          stencil={borrowedDonorsTodayCard.expanded!}
          context={makeCtx(borrowedDonorsTodayCard, 'summary')}
          title={borrowedDonorsTodayCard.card.title}
          icon={borrowedDonorsTodayCard.icon}
          page="programs"
          motion="settled"
        />,
      ),
    );
    expect(screen.queryByText(/Eastside Intergenerational/)).toBeNull();
  });
});
