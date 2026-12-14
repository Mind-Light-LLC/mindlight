import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardFace, cardSize, type CardSizeClass, type CardSlot } from '@features/widgets';
import type { UseBeneficiariesReturn } from '../../../hooks/useBeneficiaries';
import { ProgramsPageDataValue } from '../../data/programsPageContext';
import type { ProgramsPageData, ProgramsTabBodies } from '../../data/programsPageData';
import { programsPageFixture } from '../../data/programsPageFixture';
import { directoryCard } from './directoryCard';
import { enrolledCard } from './enrolledCard';

vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: () => ({ isFree: false }) }));
vi.mock('@hooks/useResourceLimit', () => ({ useResourceLimit: () => ({ isAtLimit: true }) }));

const STILL = { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null };

function slotOf(module: typeof enrolledCard, size: CardSizeClass, summary = false): CardSlot {
  const sizes = {
    '1x1': cardSize(1, 1),
    wide: cardSize(2, 1),
    tall: cardSize(1, 2),
    large: cardSize(2, 2),
  };
  const drawn = sizes[size];
  return {
    card: module.card,
    visibility: summary ? 'summary' : 'full',
    savedSize: drawn,
    size: drawn,
    sizeClass: size,
    lifted: false,
    controls: STILL,
  };
}

function bodiesOf(doors: Partial<ProgramsTabBodies['doors']> = {}): ProgramsTabBodies {
  return {
    bene: {} as UseBeneficiariesReturn,
    onSave: vi.fn(),
    onDelete: vi.fn(),
    onArchive: vi.fn(),
    doors: { onCreate: vi.fn(), onEdit: vi.fn(), ...doors },
  };
}

const wrap =
  (data: ProgramsPageData) =>
  ({ children }: { children: ReactNode }) => (
    <ProgramsPageDataValue value={data}>{children}</ProgramsPageDataValue>
  );

afterEach(() => vi.clearAllMocks());

describe('the core Programs cards', () => {
  it('define themselves as pages.md lists them, in the programs group with the page colour', () => {
    expect(enrolledCard.card).toMatchObject({
      key: 'enrolled',
      page: 'programs',
      group: 'programs',
      hasSummaryFace: true,
      fixed: false,
      minSize: cardSize(1, 1),
      maxSize: cardSize(2, 2),
      defaultSize: cardSize(2, 2),
    });
    expect(directoryCard.card).toMatchObject({
      key: 'directory',
      page: 'programs',
      group: 'programs',
      minSize: cardSize(2, 1),
      maxSize: cardSize(4, 2),
      defaultSize: cardSize(2, 2),
    });
  });

  it('read their state from the page data: loading, failed with retry, empty with a door, ready', () => {
    const retry = vi.fn();
    const loading = programsPageFixture({
      reads: { ...programsPageFixture().reads, programs: { state: 'loading', error: null } },
    });
    expect(
      renderHook(enrolledCard.useCardState, { wrapper: wrap(loading) }).result.current,
    ).toEqual({ status: 'loading' });

    const failed = programsPageFixture({
      retry,
      reads: { ...loading.reads, programs: { state: 'failed', error: 'down' } },
    });
    const state = renderHook(directoryCard.useCardState, { wrapper: wrap(failed) }).result.current;
    expect(state.status).toBe('error');
    if (state.status === 'error') state.retry();
    expect(retry).toHaveBeenCalledTimes(1);

    const onCreate = vi.fn();
    const empty = programsPageFixture({ programs: [], bodies: bodiesOf({ onCreate }) });
    const emptyState = renderHook(enrolledCard.useCardState, { wrapper: wrap(empty) }).result
      .current;
    expect(emptyState).toMatchObject({
      status: 'empty',
      message: 'No programs yet, so nobody is enrolled.',
    });
    if (emptyState.status === 'empty') emptyState.action?.onClick();
    expect(onCreate).toHaveBeenCalledTimes(1);
    const borrowedEmpty = renderHook(enrolledCard.useCardState, {
      wrapper: wrap(programsPageFixture({ programs: [] })),
    });
    expect(borrowedEmpty.result.current).toMatchObject({
      status: 'empty',
      message: 'No programs yet, so nobody is enrolled.',
      action: { label: 'Open Programs' },
    });

    expect(
      renderHook(directoryCard.useCardState, { wrapper: wrap(programsPageFixture()) }).result
        .current,
    ).toEqual({ status: 'ready' });
  });

  it('draws People enrolled without a number until the server counts active people', () => {
    render(<CardFace module={enrolledCard} slot={slotOf(enrolledCard, 'large')} />, {
      wrapper: wrap(programsPageFixture()),
    });
    expect(screen.getByText('Count pending')).toBeInTheDocument();
    expect(screen.getByText('Active count not available yet.')).toBeInTheDocument();
    expect(screen.getByText('4 programs on record')).toBeInTheDocument();
    expect(screen.queryByText('57')).toBeNull();
  });

  it('draws People enrolled from the active count via chart:meters, drops meters at 1x1, opens category filter, and redacts at summary', () => {
    const counted = programsPageFixture({
      activeEnrollment: {
        total: 1234,
        byProgram: { 'prog-pantry': 900, 'prog-mentors': 300, 'prog-housing': 34 },
      },
    });
    const open = vi.fn();
    const { rerender } = render(
      <CardFace module={enrolledCard} slot={slotOf(enrolledCard, '1x1')} open={open} />,
      { wrapper: wrap(counted) },
    );
    expect(screen.getByText('1,234')).toBeInTheDocument();
    expect(screen.getByText('people')).toBeInTheDocument();
    expect(screen.getByText('Across 4 programs')).toBeInTheDocument();
    expect(screen.queryByText('Community Food Pantry')).toBeNull();

    rerender(<CardFace module={enrolledCard} slot={slotOf(enrolledCard, 'wide')} open={open} />);
    expect(
      screen.getByText('Capacity is not recorded, so counts stand alone.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Community Food Pantry')).toBeInTheDocument();
    expect(screen.getByText('900 of 1234')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Community Food Pantry/i }));
    expect(open).toHaveBeenCalledWith({ category: 'prog-pantry' });

    rerender(<CardFace module={enrolledCard} slot={slotOf(enrolledCard, 'large')} open={open} />);
    expect(screen.getByText('Youth Mentoring')).toBeInTheDocument();
    expect(screen.getByText('300 of 1234')).toBeInTheDocument();

    const withCapacity = programsPageFixture({
      programs: counted.programs.map((p) =>
        p.id === 'prog-pantry' ? { ...p, workspace_config: { capacity: 900 } } : p,
      ),
      activeEnrollment: counted.activeEnrollment,
    });
    rerender(
      <ProgramsPageDataValue value={withCapacity}>
        <CardFace module={enrolledCard} slot={slotOf(enrolledCard, 'large', true)} open={open} />
      </ProgramsPageDataValue>,
    );
    expect(screen.getByText('1,234')).toBeInTheDocument();
    expect(screen.getByText('1 at capacity')).toBeInTheDocument();
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Community Food Pantry')).toBeNull();
  });

  it('draws Programs via roster stencil at full and summary visibility and routes item clicks', () => {
    const open = vi.fn();
    const { rerender } = render(
      <CardFace module={directoryCard} slot={slotOf(directoryCard, 'wide')} open={open} />,
      { wrapper: wrap(programsPageFixture()) },
    );
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('programs')).toBeInTheDocument();
    expect(screen.getByText('Community Food Pantry')).toBeInTheDocument();
    expect(screen.getByText('61% budget used, led by Ana Ruiz, on the map')).toBeInTheDocument();
    expect(screen.getByText('Youth Mentoring')).toBeInTheDocument();
    expect(screen.getByText('90% budget used')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Community Food Pantry/i }));
    expect(open).toHaveBeenCalledWith({ item: 'prog-pantry' });

    rerender(<CardFace module={directoryCard} slot={slotOf(directoryCard, 'large')} open={open} />);
    expect(screen.getByText('Housing Navigation')).toBeInTheDocument();
    expect(screen.getByText('Summer Reading')).toBeInTheDocument();
    expect(screen.getByText('117% budget used')).toBeInTheDocument();

    rerender(
      <CardFace module={directoryCard} slot={slotOf(directoryCard, 'large', true)} open={open} />,
    );
    expect(screen.getByText('2 active')).toBeInTheDocument();
    expect(screen.getByText('1 planning')).toBeInTheDocument();
    expect(screen.getByText('1 paused')).toBeInTheDocument();
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Community Food Pantry')).toBeNull();
  });

  it('declares expanded stencils on both core cards and removes legacy Popup', () => {
    expect(enrolledCard.Popup).toBeUndefined();
    expect(enrolledCard.expanded).toMatchObject({ kind: 'graph-explorer', shape: 'wide' });
    expect(directoryCard.Popup).toBeUndefined();
    expect(directoryCard.expanded).toMatchObject({ kind: 'media-gallery', shape: 'wide' });
  });
});
