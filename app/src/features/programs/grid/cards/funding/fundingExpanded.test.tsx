import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { assertZeroBubbleOverflow } from '@features/widgets';
import type { UseBeneficiariesReturn } from '../../../hooks/useBeneficiaries';
import type { ProgramsTabBodies } from '../../data/programsPageData';
import { programsPageFixture } from '../../data/programsPageFixture';
import { STRESS_PROGRAM_NAME, drawExpanded } from '../expandedTestHarness';
import { allocationWindowsOf } from './allocationWindowsRead';
import { fundingCard, portfolioCard, reportsCard } from './index';

const mocks = vi.hoisted(() => ({
  propose: vi.fn().mockResolvedValue({ data: { id: 'alloc-1' }, error: null }),
  generateReport: vi.fn().mockResolvedValue({
    saved: true,
    stagedDistribution: false,
    title: 'Funder Progress Report: Community Resilience Award',
    funderName: 'Bay Area Fund',
    recipientEmail: null,
    subject: 'Progress Report',
    fullMarkdown: '# Report',
    citations: ['Award record'],
    orgArtifactId: 'art-1',
    version: 1,
  }),
  windowsData: null as ReturnType<typeof allocationWindowsOf>,
  awardsData: [] as unknown[],
  outcomesData: [] as unknown[],
  invalidateQueries: vi.fn(),
}));

vi.mock('@tanstack/react-query', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-query')>();
  return {
    ...actual,
    useQuery: (opts: { queryKey: readonly unknown[] }) => {
      const key = opts.queryKey.join(':');
      if (key.includes('allocation-windows')) {
        return {
          data: mocks.windowsData,
          isPending: false,
          isError: false,
          isSuccess: true,
          refetch: vi.fn(),
        };
      }
      if (key.includes('funder-report-outcomes')) {
        return {
          data: mocks.outcomesData,
          isPending: false,
          isError: false,
          isSuccess: true,
          refetch: vi.fn(),
        };
      }
      return {
        data: mocks.awardsData,
        isPending: false,
        isError: false,
        isSuccess: true,
        refetch: vi.fn(),
      };
    },
    useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }),
  };
});

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    grantAllocationsApi: {
      ...actual.grantAllocationsApi,
      propose: (...args: unknown[]) => mocks.propose(...args),
    },
  };
});

vi.mock('./headlessReportGenerator', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./headlessReportGenerator')>();
  return {
    ...actual,
    generateHeadlessFunderReport: (...args: unknown[]) => mocks.generateReport(...args),
  };
});

const defaultWindows = () =>
  allocationWindowsOf([
    {
      program_id: 'prog-pantry',
      grant_name: 'Bay Resilience Grant',
      allocated_amount: 40000,
      time_window_end: '2026-12-31',
      status: 'approved',
    },
  ]);

const defaultAwards = () => [
  {
    id: 'award-99',
    status: 'awarded',
    amount_awarded: 75000,
    grant_opportunity: { title: 'Community Resilience Award', funder_name: 'Bay Area Fund' },
  },
];

const stressFixture = () => {
  const base = programsPageFixture();
  return programsPageFixture({
    programs: base.programs.map((p, i) =>
      i === 0 ? { ...p, name: STRESS_PROGRAM_NAME, budget: 12_450_000 } : p,
    ),
    financials: {
      ...base.financials,
      'prog-pantry': {
        moneyIn: 2_500_000,
        spend: 7_250_000,
        budget: 12_450_000,
        coverage: 80,
        health: 'good',
      },
    },
  });
};

const bodiesOf = (): ProgramsTabBodies => ({
  bene: {} as UseBeneficiariesReturn,
  onSave: vi.fn(),
  onDelete: vi.fn().mockResolvedValue(undefined),
  onArchive: vi.fn().mockResolvedValue(undefined),
  doors: { onCreate: vi.fn(), onEdit: vi.fn() },
});

afterEach(() => {
  mocks.windowsData = null;
  mocks.awardsData = [];
  mocks.outcomesData = [];
  vi.clearAllMocks();
});

describe('funding expanded stencil', () => {
  it('renders Sankey graph, metrics, and cliff callout in normal mode', () => {
    mocks.windowsData = defaultWindows();
    mocks.awardsData = defaultAwards();
    drawExpanded(fundingCard, programsPageFixture());
    expect(screen.getByTestId('expanded-graph-explorer')).toBeInTheDocument();
    expect(screen.getByText('Dec 31, 2026')).toBeInTheDocument();
    expect(screen.getByText('Program budgets')).toBeInTheDocument();
  });

  it('passes zero-bubble-overflow under stress names and huge amounts', () => {
    mocks.windowsData = allocationWindowsOf([
      {
        program_id: 'prog-pantry',
        grant_name: STRESS_PROGRAM_NAME,
        allocated_amount: 12_450_000,
        time_window_end: '2027-06-30',
        status: 'approved',
      },
    ]);
    const { container } = drawExpanded(fundingCard, stressFixture());
    assertZeroBubbleOverflow(container);
  });

  it('shows totals only without program or grant names at summary visibility', () => {
    mocks.windowsData = defaultWindows();
    drawExpanded(fundingCard, programsPageFixture(), { visibility: 'summary' });
    expect(screen.getByText(/Totals only/i)).toBeInTheDocument();
    expect(screen.queryByText(/Community Food Pantry/i)).toBeNull();
    expect(screen.queryByText(/Bay Resilience Grant/i)).toBeNull();
    expect(screen.queryByText(/Ana Ruiz/i)).toBeNull();
  });

  it('requires confirm before calling grantAllocationsApi.propose', async () => {
    mocks.windowsData = defaultWindows();
    mocks.awardsData = defaultAwards();
    const onDataMutated = vi.fn();
    drawExpanded(fundingCard, programsPageFixture(), { onDataMutated });
    fireEvent.click(screen.getByRole('button', { name: 'Propose allocation' }));
    expect(mocks.propose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Save allocation' }));
    await waitFor(() => expect(mocks.propose).toHaveBeenCalledTimes(1));
    expect(onDataMutated).toHaveBeenCalledWith(['funding', 'portfolio']);
  });
});

describe('portfolio expanded stencil', () => {
  it('renders media-gallery showcase with program cards, status badges, and wired funding action', () => {
    const open = vi.fn();
    drawExpanded(portfolioCard, programsPageFixture({ bodies: bodiesOf() }), { open });
    expect(screen.getByTestId('expanded-media-gallery')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Community Food Pantry' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Youth Mentoring' })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Funding details' })[0]);
    expect(open).toHaveBeenCalledWith('funding');
  });

  it('passes zero-bubble-overflow under stress names and huge amounts', () => {
    const { container } = drawExpanded(portfolioCard, stressFixture());
    assertZeroBubbleOverflow(container);
  });

  it('shows totals only without program or person names at summary visibility', () => {
    drawExpanded(portfolioCard, programsPageFixture(), { visibility: 'summary' });
    expect(screen.getAllByText(/Totals only/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Community Food Pantry/i)).toBeNull();
    expect(screen.queryByText(/Youth Mentoring/i)).toBeNull();
    expect(screen.queryByText(/Ana Ruiz/i)).toBeNull();
  });

  it('requires confirm before calling onArchive and onDelete via view mode switch', async () => {
    const bodies = bodiesOf();
    const onDataMutated = vi.fn();
    drawExpanded(portfolioCard, programsPageFixture({ bodies }), { onDataMutated });

    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    const archiveButtons = screen.getAllByRole('button', { name: 'Archive' });
    fireEvent.click(archiveButtons[archiveButtons.length - 1]);
    expect(bodies.onArchive).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Archive program' }));
    await waitFor(() => expect(bodies.onArchive).toHaveBeenCalledTimes(1));
    expect(onDataMutated).toHaveBeenCalledWith(['portfolio', 'funding']);

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const deleteButtons = screen.getAllByRole('button', { name: 'Delete' });
    fireEvent.click(deleteButtons[deleteButtons.length - 1]);
    expect(bodies.onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete program' }));
    await waitFor(() => expect(bodies.onDelete).toHaveBeenCalledTimes(1));
  });
});

describe('reports expanded stencil', () => {
  it('renders media gallery tiles for awarded grants', () => {
    mocks.awardsData = defaultAwards();
    drawExpanded(reportsCard, programsPageFixture());
    expect(screen.getByTestId('expanded-media-gallery')).toBeInTheDocument();
    expect(screen.getByText('Community Resilience Award')).toBeInTheDocument();
    expect(screen.getByText('Bay Area Fund')).toBeInTheDocument();
  });

  it('passes zero-bubble-overflow under stress names and huge amounts', () => {
    mocks.awardsData = [
      {
        id: 'award-stress',
        status: 'awarded',
        amount_awarded: 12_450_000,
        grant_opportunity: { title: STRESS_PROGRAM_NAME, funder_name: STRESS_PROGRAM_NAME },
      },
    ];
    const { container } = drawExpanded(reportsCard, stressFixture());
    assertZeroBubbleOverflow(container);
  });

  it('shows totals only without award or funder names at summary visibility', () => {
    mocks.awardsData = defaultAwards();
    drawExpanded(reportsCard, programsPageFixture(), { visibility: 'summary' });
    expect(screen.getAllByText(/Totals only/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Community Resilience Award/i)).toBeNull();
    expect(screen.queryByText(/Bay Area Fund/i)).toBeNull();
    expect(screen.queryByText(/Community Food Pantry/i)).toBeNull();
  });

  it('requires confirm before calling generateHeadlessFunderReport', async () => {
    mocks.awardsData = defaultAwards();
    const onDataMutated = vi.fn();
    drawExpanded(reportsCard, programsPageFixture(), { onDataMutated });
    fireEvent.click(screen.getByRole('button', { name: 'Generate report' }));
    expect(mocks.generateReport).not.toHaveBeenCalled();
    const confirmBtns = screen.getAllByRole('button', { name: 'Generate report' });
    fireEvent.click(confirmBtns[confirmBtns.length - 1]!);
    await waitFor(() => expect(mocks.generateReport).toHaveBeenCalledTimes(1));
    expect(onDataMutated).toHaveBeenCalledWith(['reports']);
  });
});
