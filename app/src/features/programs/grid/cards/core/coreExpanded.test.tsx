import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { assertZeroBubbleOverflow } from '@features/widgets';
import type { UseBeneficiariesReturn } from '../../../hooks/useBeneficiaries';
import type { ProgramsTabBodies } from '../../data/programsPageData';
import { programsPageFixture } from '../../data/programsPageFixture';
import { drawExpanded, STRESS_PROGRAM_NAME } from '../expandedTestHarness';
import { directoryCard } from './directoryCard';
import { enrolledCard } from './enrolledCard';

const apiMocks = vi.hoisted(() => ({
  recordService: vi.fn(),
  listMealConnectInventory: vi.fn(),
  processMealConnectPickup: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@api')>();
  return {
    ...real,
    programsApi: {
      ...real.programsApi,
      recordService: (...args: unknown[]) => apiMocks.recordService(...args),
    },
    listMealConnectInventory: (...args: unknown[]) => apiMocks.listMealConnectInventory(...args),
    processMealConnectPickup: (...args: unknown[]) => apiMocks.processMealConnectPickup(...args),
  };
});

vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: () => ({ isFree: false }) }));
vi.mock('@hooks/useResourceLimit', () => ({ useResourceLimit: () => ({ isAtLimit: false }) }));
vi.mock('@lib/dashboardNavigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@lib/dashboardNavigation')>()),
  dispatchDashboardTabNavigation: vi.fn(),
}));

import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';

function bodiesOf(overrides: Partial<ProgramsTabBodies> = {}): ProgramsTabBodies {
  return {
    bene: {
      filtered: [{ id: 'enr-1', program_id: 'prog-pantry' }],
      setSelectedProgramId: vi.fn(),
    } as unknown as UseBeneficiariesReturn,
    onSave: vi.fn(),
    onDelete: vi.fn().mockResolvedValue(undefined),
    onArchive: vi.fn().mockResolvedValue(undefined),
    doors: { onCreate: vi.fn(), onEdit: vi.fn() },
    ...overrides,
  };
}

function stressData() {
  const base = programsPageFixture({ bodies: bodiesOf() });
  return {
    ...base,
    programs: base.programs.map((program, idx) => ({
      ...program,
      name: idx === 0 ? STRESS_PROGRAM_NAME : `${STRESS_PROGRAM_NAME} ${idx + 1}`,
      budget: 12_450_000,
    })),
    activeEnrollment: {
      total: 12_450_000,
      byProgram: {
        'prog-pantry': 8_200_000,
        'prog-mentors': 3_150_000,
        'prog-housing': 1_100_000,
      },
    },
    financials: {
      ...base.financials,
      'prog-pantry': { ...base.financials['prog-pantry'], budget: 12_450_000, spend: 9_800_000 },
    },
  };
}

afterEach(() => vi.clearAllMocks());

describe('enrolled expanded stencil', () => {
  it('renders donut graph, active totals, and wires borrowed navigation when bodies is null', () => {
    const data = programsPageFixture({
      activeEnrollment: {
        total: 142,
        byProgram: { 'prog-pantry': 90, 'prog-mentors': 52 },
      },
    });
    drawExpanded(enrolledCard, data);
    expect(screen.getByTestId('expanded-graph-explorer')).toBeInTheDocument();
    expect(screen.getByTestId('v8-donut')).toBeInTheDocument();
    expect(screen.getAllByText('142').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Open Programs' }));
    expect(dispatchDashboardTabNavigation).toHaveBeenCalledWith(
      'programs:enrolled',
      'Open Programs',
    );
  });

  it('has zero bubble overflow under stress names and huge counts', () => {
    const { container } = drawExpanded(enrolledCard, stressData());
    assertZeroBubbleOverflow(container);
  });

  it('hides program and person names in summary visibility', () => {
    const data = programsPageFixture({
      activeEnrollment: { total: 142, byProgram: { 'prog-pantry': 90 } },
    });
    drawExpanded(enrolledCard, data, { visibility: 'summary' });
    expect(screen.getByText('Summary view')).toBeInTheDocument();
    expect(screen.queryByText(/Community Food Pantry/i)).toBeNull();
    expect(screen.queryByText(/Youth Mentoring/i)).toBeNull();
    expect(screen.queryByText(/Ana Ruiz/i)).toBeNull();
  });

  it('wires create, navigation, and session logging actions when bodies exist', async () => {
    apiMocks.recordService.mockResolvedValue({ data: { id: 'svc-1' }, error: null });
    const bodies = bodiesOf();
    const open = vi.fn();
    const onDataMutated = vi.fn();
    drawExpanded(enrolledCard, programsPageFixture({ bodies }), { open, onDataMutated });

    fireEvent.click(screen.getByRole('button', { name: 'New program' }));
    expect(bodies.doors?.onCreate).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Open directory' }));
    expect(open).toHaveBeenCalledWith('directory');

    fireEvent.click(screen.getByRole('button', { name: 'Log session' }));
    await waitFor(() => expect(apiMocks.recordService).toHaveBeenCalledTimes(1));
    expect(onDataMutated).toHaveBeenCalledWith(['enrolled']);
  });
});

describe('directory expanded stencil', () => {
  it('renders program tiles and routes create, edit, and template navigation', () => {
    const bodies = bodiesOf();
    const open = vi.fn();
    drawExpanded(directoryCard, programsPageFixture({ bodies }), { open });

    expect(screen.getByTestId('expanded-media-gallery')).toBeInTheDocument();
    expect(screen.getByText('Community Food Pantry')).toBeInTheDocument();
    expect(screen.getByText('Youth Mentoring')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'New program' }));
    expect(bodies.doors?.onCreate).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Browse templates' }));
    expect(open).toHaveBeenCalledWith('templates');

    fireEvent.click(screen.getAllByRole('button', { name: 'Edit program' })[0]);
    expect(bodies.doors?.onEdit).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'prog-pantry' }),
    );
  });

  it('has zero bubble overflow under stress names and huge budgets', () => {
    const { container } = drawExpanded(directoryCard, stressData());
    assertZeroBubbleOverflow(container);
  });

  it('hides program and lead names in summary visibility', () => {
    drawExpanded(directoryCard, programsPageFixture(), { visibility: 'summary' });
    expect(screen.getAllByText('Status summary').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Community Food Pantry/i)).toBeNull();
    expect(screen.queryByText(/Ana Ruiz/i)).toBeNull();
  });

  it('requires confirm before calling governed archive and delete handlers', async () => {
    const bodies = bodiesOf();
    const onDataMutated = vi.fn();
    drawExpanded(directoryCard, programsPageFixture({ bodies }), { onDataMutated });

    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Archive' })[1]);
    expect(bodies.onArchive).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm archive' }));
    await waitFor(() =>
      expect(bodies.onArchive).toHaveBeenCalledWith(expect.objectContaining({ id: 'prog-pantry' })),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[1]);
    expect(bodies.onDelete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));
    await waitFor(() =>
      expect(bodies.onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'prog-pantry' })),
    );
    expect(onDataMutated).toHaveBeenCalledWith(['directory', 'enrolled']);
  });

  it('loads MealConnect pickups and processes them only after confirmation', async () => {
    apiMocks.listMealConnectInventory.mockResolvedValue({
      pickups: [
        {
          id: 'mc-1',
          donorSite: 'Trader Joes #42',
          category: 'Produce',
          asOfDate: '2026-11-09',
          quantityLb: 240,
          unitOfMeasure: 'lb',
          totalValue: 480,
        },
      ],
      donorSites: ['Trader Joes #42'],
      donorSitesCount: 1,
      error: null,
    });
    apiMocks.processMealConnectPickup.mockResolvedValue({
      stopRecord: null,
      pantryRecord: null,
      error: null,
    });

    const bodies = bodiesOf();
    drawExpanded(directoryCard, programsPageFixture({ bodies }));

    fireEvent.click(screen.getByRole('button', { name: 'MealConnect' }));
    expect(await screen.findByText('Trader Joes #42')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Process pickup' }));
    expect(apiMocks.processMealConnectPickup).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Process' }));
    await waitFor(() => expect(apiMocks.processMealConnectPickup).toHaveBeenCalledTimes(1));
  });
});
