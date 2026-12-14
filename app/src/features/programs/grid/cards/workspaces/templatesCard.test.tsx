import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CardFace,
  assertZeroBubbleOverflow,
  cardSize,
  type CardSizeClass,
  type CardSlot,
} from '@features/widgets';
import type { UseBeneficiariesReturn } from '../../../hooks/useBeneficiaries';
import { PROGRAM_TEMPLATES } from '../../../templates';
import { ProgramsPageDataValue } from '../../data/programsPageContext';
import type { ProgramsPageData, ProgramsTabBodies } from '../../data/programsPageData';
import { programsPageFixture } from '../../data/programsPageFixture';
import { STRESS_PROGRAM_NAME, drawExpanded } from '../expandedTestHarness';

const nav = vi.hoisted(() => ({ tab: vi.fn() }));
const apiMocks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock('@hooks/useResourceLimit', () => ({ useResourceLimit: () => ({ isAtLimit: false }) }));
vi.mock('@lib/dashboardNavigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@lib/dashboardNavigation')>()),
  dispatchDashboardTabNavigation: (...args: unknown[]) => nav.tab(...args),
}));
vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    programsApi: {
      ...actual.programsApi,
      create: (...args: unknown[]) => apiMocks.create(...args),
    },
  };
});

import { templatesCard } from './templatesCard';
import { TEMPLATES_LINE } from './templatesFace';

const STILL = { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null };
const SIZES = {
  '1x1': cardSize(1, 1),
  wide: cardSize(2, 1),
  tall: cardSize(1, 2),
  large: cardSize(2, 2),
};

function slotOf(size: CardSizeClass, summary = false): CardSlot {
  const drawn = SIZES[size];
  return {
    card: templatesCard.card,
    visibility: summary ? 'summary' : 'full',
    savedSize: drawn,
    size: drawn,
    sizeClass: size,
    lifted: false,
    controls: STILL,
  };
}

function bodiesOf(onSave = vi.fn(), onCreate = vi.fn()): ProgramsTabBodies {
  return {
    bene: {} as UseBeneficiariesReturn,
    onSave,
    onDelete: vi.fn(),
    onArchive: vi.fn(),
    doors: { onCreate, onEdit: vi.fn() },
  };
}

const wrap =
  (data: ProgramsPageData = programsPageFixture()) =>
  ({ children }: { children: ReactNode }) => (
    <ProgramsPageDataValue value={data}>{children}</ProgramsPageDataValue>
  );

afterEach(() => vi.clearAllMocks());

describe('templatesCard', () => {
  it('defines a resizable 1x1-to-2x2 gallery card with a creator-studio expanded stencil', () => {
    expect(templatesCard.card).toMatchObject({
      key: 'templates',
      title: 'Templates',
      page: 'programs',
      group: 'programs',
      hasSummaryFace: true,
      fixed: false,
      minSize: cardSize(1, 1),
      maxSize: cardSize(2, 2),
      defaultSize: cardSize(1, 1),
    });
    expect(templatesCard.expanded?.kind).toBe('creator-studio');
    expect(templatesCard.Popup).toBeUndefined();

    const retry = vi.fn();
    const failed = programsPageFixture({
      retry,
      reads: { ...programsPageFixture().reads, programs: { state: 'failed', error: 'down' } },
    });
    const err = renderHook(templatesCard.useCardState, { wrapper: wrap(failed) }).result.current;
    expect(err.status).toBe('error');
    if (err.status === 'error') err.retry();
    expect(retry).toHaveBeenCalledTimes(1);

    expect(
      renderHook(templatesCard.useCardState, {
        wrapper: wrap(programsPageFixture({ programs: [] })),
      }).result.current,
    ).toEqual({ status: 'ready' });
  });

  it('draws SetupStencil across 1x1, 2x2, and summary and wires Start a program', () => {
    const onCreate = vi.fn();
    const open = vi.fn();
    const view = render(<CardFace module={templatesCard} slot={slotOf('1x1')} open={open} />, {
      wrapper: wrap(programsPageFixture({ bodies: bodiesOf(vi.fn(), onCreate) })),
    });
    expect(screen.getByText(`${PROGRAM_TEMPLATES.length} templates`)).toBeInTheDocument();
    expect(screen.queryByText(TEMPLATES_LINE)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Start a program' }));
    expect(onCreate).toHaveBeenCalledTimes(1);

    view.rerender(<CardFace module={templatesCard} slot={slotOf('large')} open={open} />);
    expect(screen.getByText(TEMPLATES_LINE)).toBeInTheDocument();
    expect(
      screen.getByText(`${PROGRAM_TEMPLATES[0].title} (${PROGRAM_TEMPLATES[0].frequency})`),
    ).toBeInTheDocument();

    view.rerender(<CardFace module={templatesCard} slot={slotOf('large', true)} open={open} />);
    expect(screen.getByText(`${PROGRAM_TEMPLATES.length} templates`)).toBeInTheDocument();
    expect(screen.queryByRole('list')).toBeNull();
    view.unmount();

    const borrowedView = render(
      <CardFace module={templatesCard} slot={slotOf('1x1')} open={open} />,
      { wrapper: wrap(programsPageFixture()) },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start a program' }));
    expect(nav.tab).toHaveBeenCalledWith('programs:templates', 'Start a program');
    borrowedView.unmount();
  });

  it('opens the human Blueprint sheet via doors.onCreate(draft) when applying a template and never calls programsApi.create', () => {
    const onCreate = vi.fn();
    const collapse = vi.fn();
    const data = programsPageFixture({ bodies: bodiesOf(vi.fn(), onCreate) });

    drawExpanded(templatesCard, data, { collapse });
    expect(screen.getByTestId('expanded-creator-studio')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Youth Arts Studio' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Food Pantry' }));
    expect(screen.getByRole('heading', { name: 'Community Food Pantry' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open program sheet' }));
    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(onCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Community Food Pantry',
        blueprintId: 'food-pantry',
        frequency: 'Weekly',
      }),
    );
    expect(collapse).toHaveBeenCalledTimes(1);
    expect(apiMocks.create).not.toHaveBeenCalled();
  });

  it('passes zero-bubble-overflow under stress data', () => {
    const base = programsPageFixture();
    const stressData = programsPageFixture({
      programs: base.programs.map((p, idx) =>
        idx === 0 ? { ...p, name: STRESS_PROGRAM_NAME, budget: 12450000 } : p,
      ),
    });
    const { container } = drawExpanded(templatesCard, stressData);
    assertZeroBubbleOverflow(container);
  });

  it('shows only catalog summary counts at summary visibility', () => {
    drawExpanded(templatesCard, programsPageFixture(), { visibility: 'summary' });
    expect(screen.getByText(`${PROGRAM_TEMPLATES.length} program templates`)).toBeInTheDocument();
    expect(screen.queryByText(/Ana Ruiz/)).toBeNull();
    expect(screen.queryByText(/Community Food Pantry/)).toBeNull();
  });
});
