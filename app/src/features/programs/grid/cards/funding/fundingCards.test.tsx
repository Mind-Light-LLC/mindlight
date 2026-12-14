import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WORKSPACE_CARD_KEYS } from '@api';
import {
  CardFace,
  ExpandedStencilSurface,
  cardSize,
  placementKey,
  type CardModule,
  type CardSizeClass,
  type CardSlot,
} from '@features/widgets';
import { queryKeys } from '@lib/queryKeys';
import type { UseBeneficiariesReturn } from '../../../hooks/useBeneficiaries';
import { ProgramsPageDataValue } from '../../data/programsPageContext';
import type { ProgramsPageData, ProgramsTabBodies } from '../../data/programsPageData';
import { programsPageFixture } from '../../data/programsPageFixture';
import { PROGRAMS_SEEDS } from '../../registry';
import { expandedContextFor } from '../expandedTestHarness';
import { allocationWindowsKey, allocationWindowsOf } from './allocationWindowsRead';
import {
  FUNDING_CARDS,
  borrowedBudgetsCard,
  fundingCard,
  portfolioCard,
  reportsCard,
} from './index';

const state = vi.hoisted(() => ({
  allocations: vi.fn(),
  applications: vi.fn(),
  outcomes: vi.fn().mockResolvedValue({ data: [], error: null }),
  nonprofit: { id: 'np-1', name: 'Test Org' } as Record<string, unknown> | null,
}));

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    api: { ...actual.api, query: (...args: unknown[]) => state.allocations(...args) },
    grantsApi: {
      ...actual.grantsApi,
      listApplicationsEnriched: (...args: unknown[]) => state.applications(...args),
    },
    programOutcomesApi: {
      ...actual.programOutcomesApi,
      listForNonprofit: (...args: unknown[]) => state.outcomes(...args),
    },
  };
});
vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({ nonprofit: state.nonprofit }),
}));
vi.mock('@lib/dashboardNavigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@lib/dashboardNavigation')>()),
  dispatchDashboardTabNavigation: vi.fn(),
}));

import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';

const STILL = { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null };
const slotOf = (m: CardModule, sizeClass: CardSizeClass, summary = false): CardSlot => {
  const sizes = {
    '1x1': cardSize(1, 1),
    wide: cardSize(2, 1),
    tall: cardSize(1, 2),
    large: cardSize(2, 2),
  };
  const size = sizes[sizeClass];
  return {
    card: m.card,
    visibility: summary ? 'summary' : 'full',
    savedSize: size,
    size,
    sizeClass,
    lifted: false,
    controls: STILL,
  };
};
const bodiesOf = (): ProgramsTabBodies => ({
  bene: {} as UseBeneficiariesReturn,
  onSave: vi.fn(),
  onDelete: vi.fn(),
  onArchive: vi.fn(),
  doors: { onCreate: vi.fn(), onEdit: vi.fn() },
});
const createWrap = (data: ProgramsPageData, client = new QueryClient()) =>
  function Wrap({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <ProgramsPageDataValue value={data}>{children}</ProgramsPageDataValue>
      </QueryClientProvider>
    );
  };

afterEach(() => {
  state.nonprofit = { id: 'np-1', name: 'Test Org' };
  vi.clearAllMocks();
});

describe('FUNDING_CARDS', () => {
  it('exports funding, finances.budgets, reports and portfolio with catalog-verified definitions', () => {
    const keys = FUNDING_CARDS.map((module) => placementKey(module.card, 'programs'));
    expect(keys).toEqual(['funding', 'finances.budgets', 'reports', 'portfolio']);
    for (const key of keys) expect(WORKSPACE_CARD_KEYS.programs).toContain(key);
    expect([fundingCard.card.group, reportsCard.card.group, portfolioCard.card.group]).toEqual([
      'money-totals',
      'grants',
      'money-totals',
    ]);
    expect([fundingCard.card.defaultSize, portfolioCard.card.defaultSize]).toEqual([
      cardSize(2, 2),
      cardSize(2, 2),
    ]);
    expect(reportsCard.card.fixed).toBe(true);
    expect([fundingCard, reportsCard, portfolioCard].map((m) => m.card.hasSummaryFace)).toEqual([
      false,
      false,
      false,
    ]);
    expect(fundingCard.expanded?.kind).toBe('graph-explorer');
    expect(fundingCard.expanded?.shape).toBe('wide');
    expect(portfolioCard.expanded?.kind).toBe('media-gallery');
    expect(portfolioCard.expanded?.shape).toBe('wide');
    expect(reportsCard.expanded?.kind).toBe('media-gallery');
    expect(reportsCard.expanded?.shape).toBe('wide');
    expect(fundingCard.Popup).toBeUndefined();
    expect(portfolioCard.Popup).toBeUndefined();
    expect(reportsCard.Popup).toBeUndefined();
  });

  it('renders Funded through face from cached windows and invalidates windows on expanded unmount', async () => {
    const data = programsPageFixture({ bodies: bodiesOf() });
    const client = new QueryClient();
    const row = {
      program_id: 'prog-pantry',
      allocated_amount: 40000,
      time_window_end: '2026-12-31',
      status: 'approved',
    };
    client.setQueryData(allocationWindowsKey(data.nonprofitId), allocationWindowsOf([row]));
    client.setQueryData(queryKeys.grants.applications(data.nonprofitId), []);
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const wrapper = createWrap(data, client);

    const { rerender } = render(
      <CardFace module={fundingCard} slot={slotOf(fundingCard, 'wide')} />,
      { wrapper },
    );
    expect(screen.getByText('Dec 31, 2026')).toBeInTheDocument();
    expect(screen.getByText('1 of 4 with end dates')).toBeInTheDocument();
    expect(screen.getByText('Community Food Pantry')).toBeInTheDocument();
    expect(screen.getByText('Through Dec 31, 2026')).toBeInTheDocument();

    rerender(<CardFace module={fundingCard} slot={slotOf(fundingCard, 'large')} />);
    expect(screen.getByText('Today')).toBeInTheDocument();
    expect(screen.getByText('6 months')).toBeInTheDocument();
    expect(screen.getByText('12 months')).toBeInTheDocument();

    rerender(<CardFace module={fundingCard} slot={slotOf(fundingCard, 'large', true)} />);
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Community Food Pantry')).toBeNull();

    const open = vi.fn();
    const expanded = render(
      <ExpandedStencilSurface
        stencil={fundingCard.expanded!}
        context={expandedContextFor(fundingCard, { open, initialFilter: { item: 'prog-pantry' } })}
        title={fundingCard.card.title}
        icon={fundingCard.icon}
        page="programs"
        motion="settled"
      />,
      { wrapper },
    );
    expect(screen.getByTestId('expanded-graph-explorer')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Browse templates' }));
    expect(open).toHaveBeenCalledWith('templates');
    expanded.unmount();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: allocationWindowsKey(data.nonprofitId) });
  });

  it('surfaces error retry, Portfolio face and Funder reports expanded navigation', async () => {
    state.allocations.mockResolvedValueOnce({ data: null, error: { message: 'db down' } });
    const data = programsPageFixture();
    const client = new QueryClient();
    const opp = { title: 'Community Resilience Award', funder_name: 'Bay Area Fund' };
    client.setQueryData(queryKeys.grants.applications(data.nonprofitId), [
      { id: 'award-99', status: 'awarded', amount_awarded: 75000, grant_opportunity: opp },
    ]);
    const wrapper = createWrap(data, client);

    const { result } = renderHook(fundingCard.useCardState, { wrapper });
    await waitFor(() => expect(result.current.status).toBe('error'));

    const openPortfolio = vi.fn();
    const portfolioFace = render(
      <CardFace module={portfolioCard} slot={slotOf(portfolioCard, 'wide')} open={openPortfolio} />,
      { wrapper },
    );
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('Summer Reading')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Summer Reading/i }));
    expect(openPortfolio).toHaveBeenCalledWith({ item: 'prog-reading' });
    portfolioFace.unmount();

    const closePortfolio = vi.fn();
    const pExp = render(
      <ExpandedStencilSurface
        stencil={portfolioCard.expanded!}
        context={expandedContextFor(portfolioCard, { collapse: closePortfolio })}
        title={portfolioCard.card.title}
        icon={portfolioCard.icon}
        page="programs"
        motion="settled"
      />,
      { wrapper },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open Programs' }));
    expect(dispatchDashboardTabNavigation).toHaveBeenCalledWith(
      'programs:portfolio',
      'Open Programs',
    );
    pExp.unmount();

    render(<CardFace module={reportsCard} slot={slotOf(reportsCard, '1x1')} />, { wrapper });
    expect(screen.getByText(/Report dates live in each award notice/)).toBeInTheDocument();

    const closeReports = vi.fn();
    render(
      <ExpandedStencilSurface
        stencil={reportsCard.expanded!}
        context={expandedContextFor(reportsCard, { collapse: closeReports })}
        title={reportsCard.card.title}
        icon={reportsCard.icon}
        page="programs"
        motion="settled"
      />,
      { wrapper },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Read requirements' }));
    expect(closeReports).toHaveBeenCalledTimes(1);
    expect(dispatchDashboardTabNavigation).toHaveBeenCalledWith(
      'grants:award-99:requirements',
      'Read requirements',
    );
  });

  it('renders borrowed Program budgets card via stencil and expanded surface', () => {
    expect(PROGRAMS_SEEDS).toContain('finances.budgets');
    expect(borrowedBudgetsCard.expanded?.kind).toBe('graph-explorer');
    expect(borrowedBudgetsCard.expanded?.shape).toBe('wide');
    expect(borrowedBudgetsCard.viewOnly?.({ tier: 5, role: null })).toBe(
      'Staff on the Finances page',
    );
    expect(borrowedBudgetsCard.viewOnly?.({ tier: 2, role: null })).toBeNull();

    const data = programsPageFixture();
    const wrapper = createWrap(data);
    const { rerender, unmount } = render(
      <CardFace module={borrowedBudgetsCard} slot={slotOf(borrowedBudgetsCard, 'tall')} />,
      { wrapper },
    );
    expect(screen.getByText('$137,000')).toBeInTheDocument();
    rerender(
      <CardFace module={borrowedBudgetsCard} slot={slotOf(borrowedBudgetsCard, '1x1', true)} />,
    );
    expect(screen.getByText('$137,000')).toBeInTheDocument();
    unmount();

    const collapse = vi.fn();
    render(
      <ExpandedStencilSurface
        stencil={borrowedBudgetsCard.expanded!}
        context={expandedContextFor(borrowedBudgetsCard, { collapse })}
        title={borrowedBudgetsCard.card.title}
        icon={borrowedBudgetsCard.icon}
        page="programs"
        motion="settled"
      />,
      { wrapper },
    );
    expect(screen.getByTestId('expanded-graph-explorer')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open Finances' }));
    expect(collapse).toHaveBeenCalledTimes(1);
    expect(dispatchDashboardTabNavigation).toHaveBeenCalledWith(
      'financials:budgets',
      'Open Finances',
    );
  });
});
