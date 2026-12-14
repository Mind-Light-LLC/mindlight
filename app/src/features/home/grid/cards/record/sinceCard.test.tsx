import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrgActivityRow } from '@api';
import { CardFace, ExpandedStencilSurface, cardSize } from '@features/widgets';
import type { CardSizeClass, CardSlot, ExpandedStencilContext } from '@features/widgets';
import { HomePageDataValue, type HomePageData } from '../../data/HomePageDataProvider';
import { homePageFixture } from '../../data/homePageFixture';
import { HomeShellProvider } from '../../homeShell';
import { resetHomeVisitStore, useHomeVisit } from './useHomeVisit';

const apiMocks = vi.hoisted(() => ({
  markVisited: vi.fn(),
  listOrgActivity: vi.fn(),
  openHomeSidePortalDraft: vi.fn(),
}));
vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  workspacePageVisitsApi: { markVisited: apiMocks.markVisited },
  orgActivityApi: { listOrgActivity: apiMocks.listOrgActivity },
}));
vi.mock('../../workbench/homeSidePortalBridge', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  openHomeSidePortalDraft: apiMocks.openHomeSidePortalDraft,
}));

import { sinceCard, sinceModule } from './sinceCard';

const NOW = new Date(2026, 10, 10, 14, 0);
const PREV_VISIT = new Date(2026, 10, 9, 17, 40).toISOString();

function activityRow(
  id: string,
  at: string,
  actionName: string,
  fullName?: string,
  extra?: Partial<OrgActivityRow>,
): OrgActivityRow {
  const isAgent = !fullName;
  const actor = isAgent
    ? null
    : { profileId: 'p-1', teamMemberId: 'tm-1', fullName, avatarUrl: null, role: 'staff' };
  return {
    id,
    source: isAgent ? 'governance' : 'audit',
    occurredAt: at,
    actionName,
    targetType: null,
    targetId: null,
    status: 'completed',
    capabilityKey: null,
    actor,
    isAgent,
    ...extra,
  };
}

const slotAt = (
  sizeClass: CardSizeClass,
  visibility: CardSlot['visibility'] = 'full',
  colSpan = sizeClass === 'tall' ? 1 : 2,
): CardSlot => ({
  card: sinceCard,
  visibility,
  savedSize: cardSize(colSpan, 2),
  size: cardSize(colSpan, 2),
  sizeClass,
  lifted: false,
  controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
});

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

const setActiveTab = vi.fn();
const wrap =
  (data: HomePageData) =>
  ({ children }: { children: ReactNode }) => (
    <HomeShellProvider value={{ setActiveTab, userId: 'u-1' }}>
      <HomePageDataValue value={data}>{children}</HomePageDataValue>
    </HomeShellProvider>
  );

describe('since card and useHomeVisit', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
    resetHomeVisitStore();
    setActiveTab.mockReset();
    apiMocks.markVisited.mockReset();
    apiMocks.listOrgActivity.mockReset();
    apiMocks.openHomeSidePortalDraft.mockReset();
    apiMocks.markVisited.mockResolvedValue({
      data: { pageKey: 'home', previousVisitAt: PREV_VISIT, visitedAt: NOW.toISOString() },
      error: null,
    });
    apiMocks.listOrgActivity.mockResolvedValue({
      data: { rows: [], nextCursor: null },
      error: null,
    });
    mockMatchMedia(false);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('is Home-owned, 1x2 to 2x2, default 2x2, with a summary face', () => {
    expect(sinceCard).toMatchObject({
      key: 'since',
      title: 'Since you last looked',
      page: 'home',
      group: 'programs',
      hasSummaryFace: true,
      fixed: false,
      minSize: { colSpan: 1, rowSpan: 2 },
      maxSize: { colSpan: 2, rowSpan: 2 },
      defaultSize: { colSpan: 2, rowSpan: 2 },
    });
  });

  it('maps not_available to absent and retries visit failures in useHomeVisit', async () => {
    vi.useRealTimers();
    apiMocks.markVisited.mockResolvedValueOnce({
      data: null,
      error: { code: 'not_available', message: 'Not applied.' },
    });
    const unapplied = renderHook(() => useHomeVisit('np-1', { state: 'absent' }, 'u-1'));
    await waitFor(() => expect(unapplied.result.current.visit).toEqual({ state: 'absent' }));

    apiMocks.markVisited.mockResolvedValueOnce({
      data: null,
      error: { code: 'database', message: 'Save failed.' },
    });
    const failing = renderHook(() => useHomeVisit('np-2', { state: 'absent' }, 'u-1'));
    await waitFor(() =>
      expect(failing.result.current.visit).toEqual({ state: 'failed', error: 'Save failed.' }),
    );
    apiMocks.markVisited.mockResolvedValueOnce({
      data: { pageKey: 'home', previousVisitAt: null, visitedAt: NOW.toISOString() },
      error: null,
    });
    act(() => failing.result.current.retryVisit());
    await waitFor(() => expect(failing.result.current.visit).toEqual({ state: 'ready', at: null }));
  });

  it('reads loading, error and empty states, retrying page reads', () => {
    const base = homePageFixture().reads;
    const loading = homePageFixture({
      lastVisit: { state: 'ready', at: null },
      reads: { ...base, activity: { state: 'loading', error: null } },
    });
    expect(renderHook(sinceModule.useCardState, { wrapper: wrap(loading) }).result.current).toEqual(
      {
        status: 'loading',
      },
    );

    const retry = vi.fn();
    const failed = homePageFixture({
      retry,
      lastVisit: { state: 'ready', at: null },
      reads: { ...base, activity: { state: 'failed', error: 'err' } },
    });
    const state = renderHook(sinceModule.useCardState, { wrapper: wrap(failed) }).result.current;
    expect(state.status).toBe('error');
    if (state.status === 'error') state.retry();
    expect(retry).toHaveBeenCalledTimes(1);

    const empty = homePageFixture({ lastVisit: { state: 'ready', at: null } });
    expect(
      renderHook(sinceModule.useCardState, { wrapper: wrap(empty) }).result.current,
    ).toMatchObject({
      status: 'empty',
      title: 'No activity yet',
      message: 'Gifts, grant moves, team changes, and other recorded work show up here.',
      action: { label: 'What Phil ran' },
    });
  });

  it('marks Home visited once and draws tall, large, stale, phone, summary and dossier-split views', async () => {
    vi.useRealTimers();
    const rows = [
      activityRow(
        'a1',
        new Date(2026, 10, 10, 11, 0).toISOString(),
        'phil.draft_grant',
        undefined,
        {
          targetType: 'grant_application',
          status: 'needs_approval',
        },
      ),
      activityRow('a2', new Date(2026, 10, 10, 10, 0).toISOString(), 'donor_tagged', 'Dana Cole', {
        targetType: 'donor',
        details: { amount: 2500 },
      }),
      activityRow('a3', new Date(2026, 10, 9, 21, 0).toISOString(), 'phil.check_deadlines'),
      activityRow('a4', new Date(2026, 10, 9, 19, 0).toISOString(), 'phil.sort_charge'),
      activityRow('a5', new Date(2026, 10, 9, 18, 30).toISOString(), 'phil.send_receipt'),
      activityRow('noise-1', new Date(2026, 10, 10, 11, 30).toISOString(), 'phil.v3.turn'),
      activityRow(
        'noise-2',
        new Date(2026, 10, 10, 11, 20).toISOString(),
        'Phil memory turn capture',
      ),
      activityRow('old', new Date(2026, 10, 8, 9, 0).toISOString(), 'before_visit'),
    ];
    const data = homePageFixture({ activity: { rows, hasOlder: false } }, NOW);
    const open = vi.fn();
    const { rerender } = render(
      <CardFace module={sinceModule} slot={slotAt('tall')} open={open} />,
      { wrapper: wrap(data) },
    );

    const list = await screen.findByRole('list', { name: /Changes .* newest first/ });
    expect(apiMocks.markVisited).toHaveBeenCalledTimes(1);
    expect(list.children).toHaveLength(5);
    expect(screen.getByText('Phil drafted a grant application')).toBeInTheDocument();
    expect(screen.getByText('Dana Cole tagged a donor')).toBeInTheDocument();
    const times = list.querySelectorAll('time');
    expect(times.length).toBeGreaterThan(0);
    expect(times[0]).toHaveAttribute('datetime', rows[0].occurredAt);

    fireEvent.click(screen.getByRole('button', { name: /Phil drafted a grant application/ }));
    expect(open).toHaveBeenCalledWith({ item: 'a1' });

    rerender(<CardFace module={sinceModule} slot={slotAt('large')} open={open} />);
    expect(screen.getByRole('list', { name: /Changes .* newest first/ }).children).toHaveLength(5);
    expect(screen.getByTestId('feed-brief-block')).toHaveTextContent(
      '5 updates by Dana Cole and Phil across Grants, Donors, and 1 more',
    );
    expect(screen.getByTestId('feed-discipline-split')).toHaveAttribute(
      'aria-label',
      'Activity by discipline: 2 Grants, 2 Donors, 1 Finances',
    );
    expect(screen.queryByRole('button', { name: 'Open all 5' })).toBeNull();
    expect(screen.queryByText(/v3 turn/i)).toBeNull();
    expect(screen.queryByText(/memory turn capture/i)).toBeNull();

    rerender(<CardFace module={sinceModule} slot={slotAt('large')} stale open={open} />);
    expect(screen.getByRole('list', { name: /Changes .* newest first/ }).children).toHaveLength(4);

    mockMatchMedia(true);
    rerender(<CardFace module={sinceModule} slot={slotAt('large')} open={open} />);
    expect(screen.getByRole('list', { name: /Changes .* newest first/ }).children).toHaveLength(4);
    rerender(<CardFace module={sinceModule} slot={slotAt('large')} stale open={open} />);
    expect(screen.getByRole('list', { name: /Changes .* newest first/ }).children).toHaveLength(3);
    mockMatchMedia(false);

    rerender(<CardFace module={sinceModule} slot={slotAt('large', 'summary')} open={open} />);
    expect(screen.queryByText(/Dana Cole/)).toBeNull();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('Totals only.')).toBeInTheDocument();

    const calm = homePageFixture(
      {
        activity: { rows: [rows[rows.length - 1]], hasOlder: false },
      },
      NOW,
    );
    rerender(
      <HomePageDataValue value={calm}>
        <CardFace module={sinceModule} slot={slotAt('large')} open={open} />
      </HomePageDataValue>,
    );
    expect(await screen.findByText('0')).toBeInTheDocument();
    expect(screen.getByText('Nothing has changed since you last looked.')).toBeInTheDocument();

    expect(sinceModule.expanded?.kind).toBe('dossier-split');
    expect(sinceModule.expanded?.shape).toBe('wide');
    if (!sinceModule.expanded) throw new Error('expected expanded stencil');
    const collapse = vi.fn();
    const expandedCtx: ExpandedStencilContext = {
      card: sinceCard,
      page: 'home',
      visibility: 'full',
      initialFilter: { item: 'a2' },
      collapse,
      open: vi.fn(),
    };
    rerender(
      <HomePageDataValue value={data}>
        <ExpandedStencilSurface
          stencil={sinceModule.expanded}
          context={expandedCtx}
          title={sinceCard.title}
          icon={sinceModule.icon}
          page="home"
        />
      </HomePageDataValue>,
    );
    expect(screen.getByTestId('expanded-dossier-split')).toBeInTheDocument();
    expect(screen.getByText('5 updates')).toBeInTheDocument();
    expect(screen.getByText('PROVENANCE & RECORD TIE-OUT')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Dana Cole tagged a donor' })).toBeInTheDocument();
    expect(screen.getByText('$2,500')).toBeInTheDocument();
    expect(screen.getByText('Needs review')).toBeInTheDocument();

    // Category filter chips show real counts and filter list cleanly
    expect(screen.getByRole('button', { name: 'All updates (5)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Money & gifts (3)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Programs (0)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filings (2)' })).toBeInTheDocument();

    // Toggle mode between View feed and Sources
    fireEvent.click(screen.getByRole('button', { name: 'Sources' }));
    expect(screen.getByText('SOURCE & ACTOR TIE-OUT')).toBeInTheDocument();
    expect(screen.getByText('Dana Cole (staff)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View feed' }));
    expect(screen.getByText('PROVENANCE & RECORD TIE-OUT')).toBeInTheDocument();

    // Toggle Mark reviewed in-memory (no localStorage)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Mark reviewed' }));
    });
    expect(screen.getByText('Marked "Dana Cole tagged a donor" reviewed.')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reviewed' }));
    });
    expect(screen.getByText('Marked "Dana Cole tagged a donor" unreviewed.')).toBeInTheDocument();

    // Draft thank-you for gift/donor row and Export daily digest header action
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Draft thank-you' }));
    });
    expect(apiMocks.openHomeSidePortalDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'home-since-followup-a2',
        stewardshipKind: 'thank_you',
      }),
      collapse,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Export daily digest' }));
    });
    expect(apiMocks.openHomeSidePortalDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        id: `home-since-daily-digest-${data.nonprofitId}`,
        bodyLabel: 'Home Daily Digest',
      }),
      collapse,
    );

    // Select another row in the left list and open its workspace record + follow up
    fireEvent.click(screen.getByRole('button', { name: /Phil drafted a grant application/ }));
    expect(
      screen.getByRole('heading', { name: 'Phil drafted a grant application' }),
    ).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Follow up' }));
    });
    expect(apiMocks.openHomeSidePortalDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'home-since-followup-a1',
        stewardshipKind: 'check_in',
      }),
      collapse,
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Open Grants record' }));
    });
    expect(setActiveTab).toHaveBeenCalledWith('grants');
    expect(collapse).toHaveBeenCalled();

    // Filter to empty category shows honest zero line
    fireEvent.click(screen.getByRole('button', { name: 'Programs (0)' }));
    expect(
      screen.getByText('No updates in this category since your last visit.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Filings (2)' }));
    expect(screen.getByTestId('expanded-dossier-split')).toBeInTheDocument();

    // What Phil ran header action routes to home:phil instead of retired trail
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'What Phil ran' }));
    });
    expect(setActiveTab).toHaveBeenCalledWith('home:phil');

    // Honest empty state when 0 updates exist
    rerender(
      <HomePageDataValue value={calm}>
        <ExpandedStencilSurface
          stencil={sinceModule.expanded}
          context={{ ...expandedCtx, initialFilter: undefined }}
          title={sinceCard.title}
          icon={sinceModule.icon}
          page="home"
        />
      </HomePageDataValue>,
    );
    expect(screen.getByText('No updates')).toBeInTheDocument();
    expect(screen.getByText('Nothing has changed since your last visit.')).toBeInTheDocument();

    // Summary visibility hides individual rows and Export daily digest
    rerender(
      <HomePageDataValue value={data}>
        <ExpandedStencilSurface
          stencil={sinceModule.expanded}
          context={{ ...expandedCtx, visibility: 'summary' }}
          title={sinceCard.title}
          icon={sinceModule.icon}
          page="home"
        />
      </HomePageDataValue>,
    );
    expect(screen.queryByRole('button', { name: 'Export daily digest' })).toBeNull();
    expect(
      screen.getByText(
        'Totals only. Open this card from a full-access role to review individual updates.',
      ),
    ).toBeInTheDocument();
  });
});
