import { fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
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
import { ProgramsPageDataValue } from '../../data/programsPageContext';
import type { ProgramsPageData, ProgramsTabBodies } from '../../data/programsPageData';
import { programsPageFixture } from '../../data/programsPageFixture';
import { STRESS_PROGRAM_NAME, drawExpanded } from '../expandedTestHarness';

const apiMocks = vi.hoisted(() => ({
  execute: vi.fn(),
  listArtifacts: vi.fn(),
  createArtifact: vi.fn(),
}));
vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    assistantActions: {
      ...actual.assistantActions,
      execute: (...args: unknown[]) => apiMocks.execute(...args),
    },
    programsApi: {
      ...actual.programsApi,
      listArtifacts: (...args: unknown[]) => apiMocks.listArtifacts(...args),
      createArtifact: (...args: unknown[]) => apiMocks.createArtifact(...args),
    },
  };
});

import { storiesCard } from './storiesCard';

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
    card: storiesCard.card,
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

describe('storiesCard (PG-06)', () => {
  it('defines a resizable 1x1-to-2x2 gallery card with a media-gallery expanded stencil', () => {
    expect(storiesCard.card).toMatchObject({
      key: 'stories',
      title: 'Stories',
      page: 'programs',
      group: 'programs',
      hasSummaryFace: true,
      fixed: false,
      minSize: cardSize(1, 1),
      maxSize: cardSize(2, 2),
      defaultSize: cardSize(1, 1),
    });
    expect(storiesCard.expanded?.kind).toBe('media-gallery');
    expect(storiesCard.Popup).toBeUndefined();

    const onCreate = vi.fn();
    const emptyState = renderHook(storiesCard.useCardState, {
      wrapper: wrap(programsPageFixture({ programs: [], bodies: bodiesOf(onCreate) })),
    }).result.current;
    expect(emptyState.status).toBe('empty');
    if (emptyState.status === 'empty') emptyState.action?.onClick();
    expect(onCreate).toHaveBeenCalledTimes(1);

    const open = vi.fn();
    const view = render(<CardFace module={storiesCard} slot={slotOf('wide')} open={open} />, {
      wrapper: wrap(),
    });
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('of 4 done')).toBeInTheDocument();
    expect(
      within(screen.getByRole('list', { name: '0 of 4 done' })).getAllByRole('listitem'),
    ).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /Community Food Pantry/i }));
    expect(open).toHaveBeenCalledWith({ item: 'prog-pantry' });

    view.rerender(<CardFace module={storiesCard} slot={slotOf('wide', true)} open={open} />);
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).toBeNull();
    view.unmount();
  });

  it('renders program stories in media-gallery and gates publication behind confirm', async () => {
    apiMocks.listArtifacts.mockResolvedValue({ data: { artifacts: [] }, error: null });
    apiMocks.execute.mockResolvedValue({ data: { ok: true }, error: null });
    const onEdit = vi.fn();
    const onDataMutated = vi.fn();
    const data = programsPageFixture({ bodies: bodiesOf(vi.fn(), onEdit) });

    drawExpanded(storiesCard, data, { onDataMutated });
    expect(screen.getByTestId('expanded-media-gallery')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Community Food Pantry' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit program' }));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 'prog-pantry' }));

    const publishButtons = screen.getAllByRole('button', { name: 'Publish story' });
    fireEvent.click(publishButtons[0]);
    expect(apiMocks.execute).not.toHaveBeenCalled();
    expect(
      screen.getByText(/Publish a donor and public story for Community Food Pantry\?/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() =>
      expect(apiMocks.execute).toHaveBeenCalledWith(
        'program-artifact-publish',
        { programId: 'prog-pantry', visibility: 'public', skipApproval: true },
        'org-fixture',
        {},
        { allowUnsafePayloadKeys: true },
      ),
    );
    expect(onDataMutated).toHaveBeenCalledWith(['stories']);
  });

  it('passes zero-bubble-overflow under stress program names and huge budgets', () => {
    apiMocks.listArtifacts.mockResolvedValue({ data: { artifacts: [] }, error: null });
    const base = programsPageFixture();
    const stressData = programsPageFixture({
      programs: base.programs.map((p, idx) =>
        idx === 0 ? { ...p, name: STRESS_PROGRAM_NAME, budget: 12450000 } : p,
      ),
      financials: {
        ...base.financials,
        'prog-pantry': {
          ...base.financials['prog-pantry'],
          budget: 12450000,
          spend: 9400000,
        },
      },
    });
    const { container } = drawExpanded(storiesCard, stressData);
    assertZeroBubbleOverflow(container);
  });

  it('omits program and person names at summary visibility', () => {
    apiMocks.listArtifacts.mockResolvedValue({ data: { artifacts: [] }, error: null });
    drawExpanded(storiesCard, programsPageFixture(), { visibility: 'summary' });
    expect(screen.getByText('4 programs on record')).toBeInTheDocument();
    expect(screen.queryByText(/Community Food Pantry/)).toBeNull();
    expect(screen.queryByText(/Ana Ruiz/)).toBeNull();
  });
});
