import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WORKSPACE_CARD_KEYS } from '@api';
import {
  CardFace,
  cardSize,
  type CardModule,
  type CardSizeClass,
  type CardSlot,
} from '@features/widgets';
import { ProgramsPageDataValue } from '../../data/programsPageContext';
import type { ProgramsPageData } from '../../data/programsPageData';
import { programsPageFixture } from '../../data/programsPageFixture';

const api = vi.hoisted(() => ({ listPeople: vi.fn() }));
vi.mock('@api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@api')>();
  const listPeople = (...args: unknown[]) => api.listPeople(...args);
  return { ...real, programsApi: { ...real.programsApi, listPeople } };
});
vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: () => ({ isFree: false }) }));
vi.mock('@features/phil', () => ({ openSidePortal: vi.fn() }));

import { PEOPLE_CARDS } from '.';
import { peopleCard } from './peopleCard';
import { intakeCard, waitlistCard } from './statusCards';

const person = (name: string, ...enrollments: Array<[string, string]>) => ({
  id: `person-${name}`,
  display_name: name,
  email: `${name.split(' ')[0].toLowerCase()}@example.org`,
  enrollments: enrollments.map(([programId, status]) => ({ program_id: programId, status })),
});
const NAMES = /Maya|Omar|Rosa|Ivy|example\.org/;
/** Two waiting (pantry, mentoring) and two referred (pantry, housing), with names. */
const ROSTER = [
  person('Maya Lin', ['prog-pantry', 'waitlisted']),
  person('Omar Haddad', ['prog-mentors', 'waitlisted'], ['prog-pantry', 'referred']),
  person('Rosa Diaz', ['prog-housing', 'referred']),
  person('Ivy Chen', ['prog-pantry', 'active']),
];
const answer = (people: unknown[]) => ({ data: { people }, error: null });

const STILL = { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null };
const SIZES = {
  '1x1': cardSize(1, 1),
  wide: cardSize(2, 1),
  tall: cardSize(1, 2),
  large: cardSize(2, 2),
};

function slotOf(module: CardModule, size: CardSizeClass, summary = false): CardSlot {
  const drawn = SIZES[size];
  const visibility = summary ? 'summary' : 'full';
  return {
    card: module.card,
    visibility,
    savedSize: drawn,
    size: drawn,
    sizeClass: size,
    lifted: false,
    controls: STILL,
  };
}

function wrap(data: ProgramsPageData = programsPageFixture()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <ProgramsPageDataValue value={data}>{children}</ProgramsPageDataValue>
    </QueryClientProvider>
  );
}

// Braced: a function returned from beforeEach is run as its teardown.
beforeEach(() => {
  api.listPeople.mockResolvedValue(answer(ROSTER));
});
afterEach(() => vi.clearAllMocks());

describe('the people Programs cards', () => {
  it('define themselves as pages.md lists them, in the programs group and the closed catalog', () => {
    expect(PEOPLE_CARDS).toEqual([waitlistCard, intakeCard, peopleCard]);
    const page = { page: 'programs', group: 'programs' };
    expect(waitlistCard.card).toMatchObject({
      ...page,
      key: 'waitlist',
      title: 'Waitlist',
      fixed: true,
      hasSummaryFace: false,
    });
    expect(intakeCard.card).toMatchObject({
      ...page,
      key: 'intake',
      title: 'Sign-ups to place',
      hasSummaryFace: false,
      minSize: cardSize(2, 1),
      maxSize: cardSize(2, 2),
      defaultSize: cardSize(2, 1),
    });
    expect(peopleCard.card).toMatchObject({
      ...page,
      key: 'people',
      title: 'People',
      hasSummaryFace: true,
    });
    const known: readonly string[] = WORKSPACE_CARD_KEYS.programs;
    for (const module of PEOPLE_CARDS) expect(known).toContain(module.card.key);
  });

  it('read their state from the page data and the people list, with one retry for what failed', async () => {
    api.listPeople.mockReturnValueOnce(new Promise(() => undefined));
    const pending = renderHook(waitlistCard.useCardState, { wrapper: wrap() });
    expect(pending.result.current).toEqual({ status: 'loading' });

    api.listPeople.mockResolvedValueOnce({ data: null, error: new Error('denied') });
    const failed = renderHook(intakeCard.useCardState, { wrapper: wrap() });
    await waitFor(() => expect(failed.result.current.status).toBe('error'));
    if (failed.result.current.status === 'error') failed.result.current.retry();
    await waitFor(() => expect(failed.result.current).toEqual({ status: 'ready' }));
    expect(api.listPeople).toHaveBeenCalledTimes(3);

    const retry = vi.fn();
    const reads = {
      ...programsPageFixture().reads,
      programs: { state: 'failed' as const, error: 'down' },
    };
    const down = renderHook(waitlistCard.useCardState, {
      wrapper: wrap(programsPageFixture({ retry, reads })),
    });
    await waitFor(() => expect(down.result.current.status).toBe('error'));
    if (down.result.current.status === 'error') down.result.current.retry();
    expect(retry).toHaveBeenCalledTimes(1);

    api.listPeople.mockResolvedValueOnce(answer([person('Ivy Chen', ['prog-pantry', 'active'])]));
    const nobody = renderHook(waitlistCard.useCardState, { wrapper: wrap() });
    await waitFor(() =>
      expect(nobody.result.current).toMatchObject({
        status: 'empty',
        message: 'Nobody is waiting for a place.',
        action: { label: 'Open Programs' },
      }),
    );
    expect(renderHook(peopleCard.useCardState, { wrapper: wrap() }).result.current).toEqual({
      status: 'ready',
    });
  });

  it('draw Waitlist as people waiting, never naming a person, and redact single program at summary', async () => {
    const { unmount } = render(
      <CardFace module={waitlistCard} slot={slotOf(waitlistCard, '1x1')} />,
      { wrapper: wrap() },
    );
    expect(await screen.findByText('Waiting for a place in 2 programs.')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('people')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(NAMES);
    unmount();

    api.listPeople.mockResolvedValueOnce(
      answer([person('Maya Lin', ['prog-pantry', 'waitlisted'])]),
    );
    const singleSummary = render(
      <CardFace module={waitlistCard} slot={slotOf(waitlistCard, '1x1', true)} />,
      { wrapper: wrap() },
    );
    expect(await screen.findByText('Waiting for a place in 1 program.')).toBeInTheDocument();
    expect(screen.queryByText(/Community Food Pantry/)).toBeNull();
    singleSummary.unmount();

    const quiet = Array.from({ length: 499 }, () => person('Ivy Chen', ['prog-pantry', 'active']));
    api.listPeople.mockResolvedValueOnce(answer([...ROSTER.slice(0, 1), ...quiet]));
    render(<CardFace module={waitlistCard} slot={slotOf(waitlistCard, '1x1')} />, {
      wrapper: wrap(),
    });
    const capped = 'Counted from the 500 people added most recently, so it may be incomplete.';
    expect(await screen.findByText(capped)).toBeInTheDocument();
    expect(screen.getByText('May be incomplete')).toBeInTheDocument();
    expect(screen.getByText('person')).toBeInTheDocument();
  });

  it('draw Sign-ups to place from referrals via ActionsStencil, route item click, and hide rows at summary', async () => {
    const open = vi.fn();
    const { rerender } = render(
      <CardFace module={intakeCard} slot={slotOf(intakeCard, 'wide')} open={open} />,
      { wrapper: wrap() },
    );
    const list = await screen.findByRole('list', { name: '2 people' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(screen.getByText('Community Food Pantry')).toBeInTheDocument();
    expect(screen.getByText('Housing Navigation')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(NAMES);

    fireEvent.click(screen.getByRole('button', { name: /Community Food Pantry/i }));
    expect(open).toHaveBeenCalledWith({ item: 'prog-pantry' });

    rerender(<CardFace module={intakeCard} slot={slotOf(intakeCard, 'wide', true)} open={open} />);
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('draw People from the people served count, the same at summary, and guard null figure while count loads', () => {
    const { rerender, unmount } = render(
      <CardFace module={peopleCard} slot={slotOf(peopleCard, '1x1')} />,
      { wrapper: wrap() },
    );
    expect(screen.getByText('57')).toBeInTheDocument();
    expect(screen.getByText('Served in the last 30 days.')).toBeInTheDocument();
    expect(screen.getByText('Last 30 days')).toBeInTheDocument();
    rerender(<CardFace module={peopleCard} slot={slotOf(peopleCard, 'wide', true)} />);
    expect(
      screen.getByText(
        'Served in the last 30 days, with 63 enrollments and 140 services recorded.',
      ),
    ).toBeInTheDocument();
    expect(api.listPeople).not.toHaveBeenCalled();
    unmount();

    render(<CardFace module={peopleCard} slot={slotOf(peopleCard, '1x1')} />, {
      wrapper: wrap(programsPageFixture({ peopleServed: null })),
    });
    expect(screen.getByText('Count pending')).toBeInTheDocument();
    expect(
      screen.getByText('People served in the last 30 days is not available right now.'),
    ).toBeInTheDocument();
  });

  it('declare in-place expanded stencils and remove legacy Popups', () => {
    expect(waitlistCard.Popup).toBeUndefined();
    expect(intakeCard.Popup).toBeUndefined();
    expect(peopleCard.Popup).toBeUndefined();
    expect(waitlistCard.expanded).toMatchObject({ kind: 'action-queue', shape: 'ledger' });
    expect(intakeCard.expanded).toMatchObject({ kind: 'kanban-board', shape: 'wide' });
    expect(peopleCard.expanded).toMatchObject({ kind: 'graph-explorer', shape: 'wide' });
  });
});
