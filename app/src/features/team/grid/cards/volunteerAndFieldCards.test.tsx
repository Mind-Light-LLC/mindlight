import type { ReactNode } from 'react';
import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CardFace,
  CardFrame,
  cardSize,
  type CardModule,
  type CardSizeClass,
  type CardSlot,
} from '@features/widgets';

const workerCountSpy = vi.hoisted(() => vi.fn().mockReturnValue(4));

vi.mock('@features/volunteers', () => ({
  VolunteersOverviewSubtab: () => <div data-testid="mock-volunteers-overview">Overview body</div>,
  VolunteersPeopleSubtab: (p: { onInviteVolunteer?: () => void }) => (
    <div data-testid="mock-volunteers-people">
      <button type="button" onClick={p.onInviteVolunteer}>
        Invite volunteer
      </button>
    </div>
  ),
  VolunteersOpportunitiesSubtab: () => (
    <div data-testid="mock-volunteers-opportunities">Opportunities body</div>
  ),
}));

vi.mock('@features/field-reports', () => ({
  useEnrolledFieldWorkerCount: (id: string | null) => workerCountSpy(id),
  FieldReportReviewQueue: (p: { enrolledWorkerCount?: number }) => (
    <div data-testid="mock-field-reports-queue">
      Workers: {String(p.enrolledWorkerCount ?? 'unknown')}
    </div>
  ),
}));

vi.mock('../../internal/components/VolunteerInviteModal', () => ({
  default: (p: { isOpen: boolean; onInviteSent: () => void }) =>
    p.isOpen ? (
      <button type="button" onClick={p.onInviteSent}>
        Send volunteer invite
      </button>
    ) : null,
}));

vi.mock('../../internal/components/DirectorySubtab', () => ({ default: () => null }));
vi.mock('../../internal/components/routing/RoutingSubtab', () => ({ RoutingSubtab: () => null }));
vi.mock('../../internal/components/board/BoardSubtab', () => ({ BoardSubtab: () => null }));

import { TeamPageDataValue } from '../data/TeamPageDataProvider';
import { readOf, type TeamPageData } from '../data/teamPageData';
import { teamPageFixture } from '../data/teamPageFixture';
import { TeamPageDoorsProvider, type TeamPageDoors } from './coreCards';
import { FIELD_REPORTS_EMPTY } from './fieldReportsFace';
import {
  FIELD_REPORTS_CARD,
  OPPORTUNITIES_CARD,
  VOLUNTEERS_CARD,
  volunteersDoorSummary,
  type VolunteersDoorSummary,
} from './volunteerAndFieldCards';

function makeSlot(
  mod: CardModule,
  sizeClass: CardSizeClass,
  visibility: CardSlot['visibility'] = 'full',
  cols = sizeClass === '1x1' || sizeClass === 'tall' ? 1 : 2,
  rows = sizeClass === '1x1' || sizeClass === 'wide' ? 1 : 2,
  overrides: { arranging?: boolean; lifted?: boolean } = {},
): CardSlot {
  return {
    card: mod.card,
    visibility,
    savedSize: cardSize(cols, rows),
    size: cardSize(cols, rows),
    sizeClass,
    lifted: overrides.lifted ?? false,
    controls: {
      arranging: overrides.arranging ?? false,
      busy: null,
      handle: null,
      onNextSize: null,
      onCornerDown: null,
    },
  };
}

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

function Harness(props: { data: TeamPageData; doors?: TeamPageDoors; children: ReactNode }) {
  const defaultDoors: TeamPageDoors = {
    nonprofit: { id: props.data.nonprofitId, name: 'Harbor Arts' },
    isOwner: true,
    volunteers: [],
    onRefresh: vi.fn(),
    initialVolunteersBody: 'overview',
    onNavigateTab: vi.fn(),
  };
  return (
    <TeamPageDataValue value={props.data}>
      <TeamPageDoorsProvider value={props.doors ?? defaultDoors}>
        {props.children}
      </TeamPageDoorsProvider>
    </TeamPageDataValue>
  );
}

beforeEach(() => {
  mockMatchMedia(false);
  workerCountSpy.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('volunteerAndFieldCards', () => {
  it('builds honest DR-006 volunteer door copy and never renders zero when roster count is unknown', () => {
    const withVolunteer: VolunteersDoorSummary = volunteersDoorSummary(teamPageFixture().team);
    expect(withVolunteer.headline).toBe('1 of 7 workspace seat');
    expect(withVolunteer.pill).toBe('Workspace access');

    const withoutVolunteer = volunteersDoorSummary([]);
    expect(withoutVolunteer.headline).toBe('Roster and hours');
    expect(withoutVolunteer.pill).toBeNull();
    expect(withoutVolunteer.headline).not.toMatch(/\b0\b/);

    const unknownView = render(
      <Harness data={teamPageFixture({ team: [] })}>
        <CardFace
          module={VOLUNTEERS_CARD}
          slot={makeSlot(VOLUNTEERS_CARD, 'wide')}
          open={vi.fn()}
        />
      </Harness>,
    );
    expect(screen.getByText('Roster and hours')).toBeInTheDocument();
    expect(unknownView.container.textContent).not.toMatch(/\b0\b/);
    expect(unknownView.container.querySelector('[data-zero="true"]')).toBeNull();
    unknownView.unmount();
  });

  it('renders Volunteers figure stencil and expanded dossier-split contract', () => {
    const fixture = teamPageFixture();
    const doors: TeamPageDoors = {
      nonprofit: { id: fixture.nonprofitId, name: 'Harbor Arts' },
      isOwner: true,
      volunteers: [],
      onRefresh: vi.fn(),
      initialVolunteersBody: 'overview',
      onNavigateTab: vi.fn(),
    };
    render(
      <Harness data={fixture} doors={doors}>
        <CardFace
          module={VOLUNTEERS_CARD}
          slot={makeSlot(VOLUNTEERS_CARD, 'wide')}
          open={vi.fn()}
        />
      </Harness>,
    );

    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('of 7 workspace seat')).toBeInTheDocument();
    expect(screen.getByText('Workspace access')).toBeInTheDocument();
    expect(VOLUNTEERS_CARD.expanded?.kind).toBe('dossier-split');
    expect(VOLUNTEERS_CARD.Popup).toBeUndefined();
  });

  it('renders Opportunities setup stencil with onOpenCard and tab fallback', () => {
    const fixture = teamPageFixture();
    const onOpenCard = vi.fn();
    const onNavigateTab = vi.fn();
    const doors: TeamPageDoors = {
      nonprofit: { id: fixture.nonprofitId, name: 'Harbor Arts' },
      isOwner: true,
      volunteers: [],
      onRefresh: vi.fn(),
      initialVolunteersBody: 'overview',
      onNavigateTab,
      onOpenCard,
    };

    const { rerender } = render(
      <Harness data={fixture} doors={doors}>
        <CardFace
          module={OPPORTUNITIES_CARD}
          slot={makeSlot(OPPORTUNITIES_CARD, '1x1')}
          open={vi.fn()}
        />
      </Harness>,
    );

    expect(screen.getByText('Open shifts')).toBeInTheDocument();
    expect(screen.queryByText(/Role counts load inside this card/)).toBeNull();
    const postBtn = screen.getByRole('button', { name: 'Post a shift' });
    expect(postBtn).toHaveAttribute('data-weight', 'solid');
    fireEvent.click(postBtn);
    expect(onOpenCard).toHaveBeenCalledWith('opportunities');
    expect(OPPORTUNITIES_CARD.expanded?.kind).toBe('creator-studio');
    expect(OPPORTUNITIES_CARD.Popup).toBeUndefined();

    rerender(
      <Harness data={fixture} doors={{ ...doors, onOpenCard: undefined }}>
        <CardFace
          module={OPPORTUNITIES_CARD}
          slot={makeSlot(OPPORTUNITIES_CARD, 'wide')}
          open={vi.fn()}
        />
      </Harness>,
    );
    expect(screen.getByText(/Role counts load inside this card/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Post a shift' }));
    expect(onNavigateTab).toHaveBeenCalledWith('team:vol-opportunities');
  });

  it('renders Field reports actions stencil across states and item clicks without fetching worker count on closed face', () => {
    const fixture = teamPageFixture();
    const open = vi.fn();

    const faceView = render(
      <Harness data={fixture}>
        <CardFace
          module={FIELD_REPORTS_CARD}
          slot={makeSlot(FIELD_REPORTS_CARD, 'large')}
          open={open}
        />
      </Harness>,
    );
    expect(workerCountSpy).not.toHaveBeenCalled();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('reports to review')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Distributed 18 pantry boxes/ }));
    expect(open).toHaveBeenCalledWith({ item: 'proposal-pantry' });
    expect(FIELD_REPORTS_CARD.expanded?.kind).toBe('action-queue');
    expect(FIELD_REPORTS_CARD.Popup).toBeUndefined();
    faceView.unmount();

    const retry = vi.fn();
    const stateLoading = renderHook(() => FIELD_REPORTS_CARD.useCardState(), {
      wrapper: ({ children }) => (
        <Harness
          data={teamPageFixture({
            fieldReports: null,
            reads: { ...fixture.reads, fieldReports: readOf(true, null) },
          })}
        >
          {children}
        </Harness>
      ),
    }).result.current;
    expect(stateLoading).toEqual({ status: 'loading' });

    const stateError = renderHook(() => FIELD_REPORTS_CARD.useCardState(), {
      wrapper: ({ children }) => (
        <Harness
          data={teamPageFixture({
            retry,
            fieldReports: null,
            reads: { ...fixture.reads, fieldReports: readOf(false, 'down') },
          })}
        >
          {children}
        </Harness>
      ),
    }).result.current;
    expect(stateError.status).toBe('error');
    if (stateError.status === 'error') stateError.retry();
    expect(retry).toHaveBeenCalledTimes(1);

    const stateNotConnected = renderHook(() => FIELD_REPORTS_CARD.useCardState(), {
      wrapper: ({ children }) => (
        <Harness data={teamPageFixture({ fieldReportsEnabled: false, fieldReports: null })}>
          {children}
        </Harness>
      ),
    }).result.current;
    expect(stateNotConnected).toMatchObject({ status: 'not-connected', source: 'Field reports' });

    const confirmedZeroView = render(
      <Harness data={teamPageFixture({ fieldReports: [] })}>
        <CardFace
          module={FIELD_REPORTS_CARD}
          slot={makeSlot(FIELD_REPORTS_CARD, 'wide')}
          open={vi.fn()}
        />
      </Harness>,
    );
    expect(screen.getByText(FIELD_REPORTS_EMPTY)).toBeInTheDocument();
    confirmedZeroView.unmount();
  });

  it.each([
    ['1x1', 1, 1],
    ['wide', 2, 1],
    ['wide', 4, 1],
    ['tall', 1, 2],
    ['large', 2, 2],
  ] as const)(
    'renders volunteer and field cards cleanly across %s (%sx%s), summary, stale, phone, and arranging',
    (sizeClass, cols, rows) => {
      const fixture = teamPageFixture();
      const spanView = render(
        <Harness data={fixture}>
          <CardFace
            module={VOLUNTEERS_CARD}
            slot={makeSlot(VOLUNTEERS_CARD, sizeClass, 'full', cols, rows)}
            open={vi.fn()}
          />
          <CardFace
            module={OPPORTUNITIES_CARD}
            slot={makeSlot(OPPORTUNITIES_CARD, sizeClass, 'full', cols, rows)}
            open={vi.fn()}
          />
          <CardFace
            module={FIELD_REPORTS_CARD}
            slot={makeSlot(FIELD_REPORTS_CARD, sizeClass, 'full', cols, rows)}
            open={vi.fn()}
          />
        </Harness>,
      );
      expect(screen.getByText('of 7 workspace seat')).toBeInTheDocument();
      expect(screen.getByText('Open shifts')).toBeInTheDocument();
      expect(screen.getByText('reports to review')).toBeInTheDocument();
      spanView.unmount();
    },
  );

  it('enforces summary privacy, arranging/lifted rest, phone, and stale tight states', () => {
    const fixture = teamPageFixture();
    const summaryView = render(
      <Harness data={fixture}>
        <CardFace
          module={VOLUNTEERS_CARD}
          slot={makeSlot(VOLUNTEERS_CARD, 'wide', 'summary')}
          open={vi.fn()}
        />
        <CardFace
          module={OPPORTUNITIES_CARD}
          slot={makeSlot(OPPORTUNITIES_CARD, 'wide', 'summary')}
          open={vi.fn()}
        />
        <CardFace
          module={FIELD_REPORTS_CARD}
          slot={makeSlot(FIELD_REPORTS_CARD, 'large', 'summary')}
          open={vi.fn()}
        />
      </Harness>,
    );
    expect(screen.getAllByText(/Totals only\./).length).toBe(3);
    expect(screen.queryByText(/Mateo Alvarez/)).toBeNull();
    expect(screen.queryByText(/Distributed 18 pantry boxes/)).toBeNull();
    summaryView.unmount();

    const arrangingView = render(
      <Harness data={fixture}>
        <CardFace
          module={OPPORTUNITIES_CARD}
          slot={makeSlot(OPPORTUNITIES_CARD, '1x1', 'full', 1, 1, {
            arranging: true,
            lifted: true,
          })}
        />
      </Harness>,
    );
    expect(screen.queryByRole('button', { name: 'Post a shift' })).toBeNull();
    arrangingView.unmount();

    mockMatchMedia(true);
    const phoneView = render(
      <Harness data={fixture}>
        <CardFace
          module={FIELD_REPORTS_CARD}
          slot={makeSlot(FIELD_REPORTS_CARD, '1x1', 'full', 1, 1)}
          open={vi.fn()}
        />
      </Harness>,
    );
    expect(screen.queryByRole('list')).toBeNull();
    phoneView.unmount();
    mockMatchMedia(false);

    const staleView = render(
      <Harness data={fixture}>
        <CardFrame
          icon={OPPORTUNITIES_CARD.icon}
          slot={makeSlot(OPPORTUNITIES_CARD, '1x1', 'full', 1, 1)}
          state={{ status: 'ready', stale: { updated: '1 day ago', refresh: vi.fn() } }}
        >
          <CardFace
            module={OPPORTUNITIES_CARD}
            slot={makeSlot(OPPORTUNITIES_CARD, '1x1', 'full', 1, 1)}
            stale
            open={vi.fn()}
          />
        </CardFrame>
      </Harness>,
    );
    expect(staleView.container.querySelector('[data-tight="true"]')).toBeInTheDocument();
    expect(screen.getByText(/Last updated 1 day ago/)).toBeInTheDocument();
    staleView.unmount();
  });
});
