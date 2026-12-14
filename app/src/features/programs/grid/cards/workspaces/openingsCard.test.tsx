import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WORKSPACE_CARD_KEYS } from '@api';
import {
  CardFace,
  assertZeroBubbleOverflow,
  cardSize,
  type CardSizeClass,
  type CardSlot,
} from '@features/widgets';
import type { UseBeneficiariesReturn } from '../../../hooks/useBeneficiaries';
import { ProgramsPageDataValue } from '../../data/programsPageContext';
import type { ProgramsPageData, ProgramsTabBodies } from '../../data/programsPageData';
import { programsPageFixture } from '../../data/programsPageFixture';
import { STRESS_PROGRAM_NAME, drawExpanded } from '../expandedTestHarness';

const apiMocks = vi.hoisted(() => ({ update: vi.fn() }));
vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    programsApi: {
      ...actual.programsApi,
      update: (...args: unknown[]) => apiMocks.update(...args),
    },
  };
});

import { WORKSPACE_CARDS, openingsCard, storiesCard, templatesCard } from '.';
import { EVERY_PROGRAM_LED, TEAM_ROSTER_MISSING } from './openingsFace';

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
    card: openingsCard.card,
    visibility: summary ? 'summary' : 'full',
    savedSize: drawn,
    size: drawn,
    sizeClass: size,
    lifted: false,
    controls: STILL,
  };
}

function bodiesOf(onCreate = vi.fn(), onEdit = vi.fn()): ProgramsTabBodies {
  return {
    bene: {} as UseBeneficiariesReturn,
    onSave: vi.fn(),
    onDelete: vi.fn(),
    onArchive: vi.fn(),
    doors: { onCreate, onEdit },
  };
}

const wrap =
  (data: ProgramsPageData = programsPageFixture()) =>
  ({ children }: { children: ReactNode }) => (
    <ProgramsPageDataValue value={data}>{children}</ProgramsPageDataValue>
  );

afterEach(() => vi.clearAllMocks());

describe('openingsCard ("Programs without a lead")', () => {
  it('registers in WORKSPACE_CARDS as a fixed 1x1 card with a wide creator-studio expanded stencil', () => {
    expect(WORKSPACE_CARDS).toEqual([openingsCard, templatesCard, storiesCard]);
    expect(openingsCard.card).toMatchObject({
      key: 'openings',
      title: 'Programs without a lead',
      page: 'programs',
      group: 'programs',
      hasSummaryFace: true,
      fixed: true,
    });
    expect(openingsCard.expanded?.kind).toBe('creator-studio');
    expect(openingsCard.expanded?.shape).toBe('wide');
    expect(openingsCard.Popup).toBeUndefined();
    const known: readonly string[] = WORKSPACE_CARD_KEYS.programs;
    for (const mod of WORKSPACE_CARDS) expect(known).toContain(mod.card.key);
  });

  it('derives loading, empty (with or without Create action) and ready states honestly', () => {
    const loading = programsPageFixture({
      reads: { ...programsPageFixture().reads, programs: { state: 'loading', error: null } },
    });
    expect(
      renderHook(openingsCard.useCardState, { wrapper: wrap(loading) }).result.current,
    ).toEqual({ status: 'loading' });

    const onCreate = vi.fn();
    const empty = renderHook(openingsCard.useCardState, {
      wrapper: wrap(programsPageFixture({ programs: [], bodies: bodiesOf(onCreate) })),
    }).result.current;
    expect(empty).toMatchObject({ status: 'empty', message: 'No programs yet.' });
    if (empty.status === 'empty') empty.action?.onClick();
    expect(onCreate).toHaveBeenCalledTimes(1);

    const allLed = programsPageFixture({
      programs: programsPageFixture().programs.map((p) => ({
        ...p,
        lead_team_member_id: 'team-ana',
      })),
      bodies: bodiesOf(onCreate),
    });
    expect(
      renderHook(openingsCard.useCardState, { wrapper: wrap(allLed) }).result.current,
    ).toMatchObject({
      status: 'empty',
      message: EVERY_PROGRAM_LED,
      action: { label: 'Open Programs' },
    });
  });

  it('draws the 1x1 FigureStencil face honestly and withholds counts when roster is absent', () => {
    const { rerender, unmount } = render(<CardFace module={openingsCard} slot={slotOf('1x1')} />, {
      wrapper: wrap(),
    });
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('Out of 4 programs. Open roles are not recorded.')).toBeInTheDocument();
    expect(screen.getByText('Assign a lead')).toBeInTheDocument();

    rerender(<CardFace module={openingsCard} slot={slotOf('1x1', true)} />);
    expect(screen.getByText('2')).toBeInTheDocument();
    unmount();

    const noTeam = render(<CardFace module={openingsCard} slot={slotOf('1x1')} />, {
      wrapper: wrap(programsPageFixture({ roster: [] })),
    });
    expect(screen.getByText('Team loading')).toBeInTheDocument();
    expect(screen.getByText(TEAM_ROSTER_MISSING)).toBeInTheDocument();
    noTeam.unmount();
  });

  it('renders real unled program content in creator-studio and gates lead assignment behind confirm', async () => {
    apiMocks.update.mockResolvedValue({ data: {}, error: null });
    const retry = vi.fn();
    const onDataMutated = vi.fn();
    const open = vi.fn();
    const data = programsPageFixture({ retry, bodies: bodiesOf() });

    drawExpanded(openingsCard, data, { open, onDataMutated });
    expect(screen.getByTestId('expanded-creator-studio')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Youth Mentoring' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Templates' }));
    expect(open).toHaveBeenCalledWith('templates');

    fireEvent.click(screen.getByRole('button', { name: 'Assign lead' }));
    expect(apiMocks.update).not.toHaveBeenCalled();
    expect(
      screen.getByText(/Assign Ana Ruiz as Program Lead for Youth Mentoring\?/),
    ).toBeInTheDocument();

    const confirmButtons = screen.getAllByRole('button', { name: 'Assign lead' });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() =>
      expect(apiMocks.update).toHaveBeenCalledWith('org-fixture', 'prog-mentors', {
        lead_team_member_id: 'team-ana',
        assigned_staff: ['team-ana'],
      }),
    );
    expect(retry).toHaveBeenCalledTimes(1);
    expect(onDataMutated).toHaveBeenCalledWith(['openings', 'directory']);
  });

  it('passes zero-bubble-overflow under stress program names and huge budgets', () => {
    const base = programsPageFixture();
    const stressData = programsPageFixture({
      programs: base.programs.map((p, idx) =>
        idx === 1 ? { ...p, name: STRESS_PROGRAM_NAME, budget: 12450000 } : p,
      ),
      financials: {
        ...base.financials,
        'prog-mentors': {
          ...base.financials['prog-mentors'],
          budget: 12450000,
          spend: 9850000,
        },
      },
    });
    const { container } = drawExpanded(openingsCard, stressData);
    assertZeroBubbleOverflow(container);
  });

  it('omits person and program names at summary visibility', () => {
    drawExpanded(openingsCard, programsPageFixture(), { visibility: 'summary' });
    expect(screen.getByText('2 programs without a lead')).toBeInTheDocument();
    expect(screen.queryByText(/Ana Ruiz/)).toBeNull();
    expect(screen.queryByText(/Ben Okafor/)).toBeNull();
    expect(screen.queryByText(/Youth Mentoring/)).toBeNull();
  });
});
