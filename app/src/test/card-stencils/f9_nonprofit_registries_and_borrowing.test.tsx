import { Suspense } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WORKSPACE_CARD_KEYS } from '@api';
import { CampaignsView } from '@features/campaigns';
import { DonorPeopleProvider, DonorsView, loadDonorsTodayCard } from '@features/donors';
import { EventsView } from '@features/events';
import { FinancialsView, loadFinanceCards } from '@features/financials';
import { GrantsCardsHost, GrantsView } from '@features/grants';
import { HomeView } from '@features/home';
import { MemoryPageDoor } from '@features/knowledge-hub';
import { ProgramsView, loadProgramsBorrowedCards } from '@features/programs';
import { TeamView } from '@features/team';
import { VerificationView } from '@features/verification';
import { CardFace, CardFrame, placementKey, type CardModule } from '@features/widgets';
import { slotAt } from './stencilTestHarness';
import {
  WorkspaceHarnessProviders,
  assertWorkspaceCardsHealthy,
  buildAuthContextValue,
  buildProfileContextValue,
  buildWorkspaceContextValue,
  readHarnessFlag,
  resetWorkspaceHarness,
} from './workspaceViewHarness';

vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: () => buildWorkspaceContextValue() }));
vi.mock('@contexts/AuthContext', () => ({ useAuth: () => buildAuthContextValue() }));
vi.mock('@contexts/UserProfileContext', () => ({ useProfile: () => buildProfileContextValue() }));
vi.mock('@features/feature-flags', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@features/feature-flags')>()),
  useOrgFeatureFlag: (key: string) => readHarnessFlag(key),
}));
vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  const harness = await import('./invariantPatterns');
  return harness.createSafeApiStub(actual);
});

beforeEach(() => resetWorkspaceHarness());
afterEach(() => window.history.replaceState(null, '', '/'));

async function loadBorrowedModules(): Promise<Array<[string, CardModule]>> {
  const [finMod, progMod, donorToday] = await Promise.all([
    loadFinanceCards(),
    loadProgramsBorrowedCards(),
    loadDonorsTodayCard(),
  ]);
  const runway = finMod.borrowFinanceCards(['runway'])[0];
  const enrolled = progMod.cards.find((m) => m.card.key === 'enrolled');
  let deadlines: CardModule | undefined;
  const { unmount } = render(
    <WorkspaceHarnessProviders>
      <Suspense fallback={null}>
        <GrantsCardsHost nonprofitId="">
          {(cards) => {
            deadlines = cards.deadlines;
            return null;
          }}
        </GrantsCardsHost>
      </Suspense>
    </WorkspaceHarnessProviders>,
  );
  await waitFor(() => expect(deadlines).toBeDefined());
  unmount();
  return [
    ['finances.runway', runway],
    ['grants.deadlines', deadlines as CardModule],
    ['donors.today', donorToday],
    ['programs.enrolled', enrolled as CardModule],
  ];
}

describe('F9: Nonprofit Registries & Cross-Domain Borrowing (Tier 1 & Tier 2)', () => {
  it('T1-1: loads all 4 borrowed card modules with valid CardDefinition, icon, popup, and placementKey', async () => {
    const entries = await loadBorrowedModules();
    for (const [expectedKey, mod] of entries) {
      expect(mod).toBeDefined();
      expect(mod.card.key.length).toBeGreaterThan(0);
      expect(typeof mod.card.hasSummaryFace).toBe('boolean');
      expect(mod.card.presets.length).toBeGreaterThan(0);
      expect(mod.card.defaultSize.colSpan).toBeGreaterThanOrEqual(mod.card.minSize.colSpan);
      expect(mod.card.defaultSize.rowSpan).toBeGreaterThanOrEqual(mod.card.minSize.rowSpan);
      expect(mod.viewOnly === undefined || typeof mod.viewOnly === 'function').toBe(true);
      expect(mod.icon).toBeDefined();
      expect(mod.popup.size).toBeDefined();
      expect(placementKey(mod.card, 'home')).toBe(expectedKey);
    }
  });

  it('T1-2: mounts HomeView, MemoryPageDoor, GrantsView, ProgramsView, DonorsView, and FinancialsView', async () => {
    const views = [
      <HomeView key="home" setActiveTab={vi.fn()} />,
      <MemoryPageDoor
        key="mem"
        nonprofitId="np-e2e-1"
        setActiveTab={vi.fn()}
        onAddFile={vi.fn()}
      />,
      <GrantsView key="grants" />,
      <ProgramsView key="programs" />,
      <DonorsView key="donors" />,
      <FinancialsView key="fin" />,
    ];
    for (const view of views) {
      const { container, unmount } = render(
        <WorkspaceHarnessProviders>{view}</WorkspaceHarnessProviders>,
      );
      await waitFor(() =>
        expect(container.querySelectorAll('article[data-page]').length).toBeGreaterThan(0),
      );
      unmount();
    }
  });

  it('T1-3: mounts CampaignsView, EventsView, TeamView, and VerificationView with card_grid enabled', async () => {
    const views = [
      <CampaignsView key="camp" setActiveTab={vi.fn()} />,
      <EventsView key="ev" onSelectEvent={vi.fn()} selectedEventId={null} EventManager={null} />,
      <TeamView key="team" />,
      <VerificationView key="ver" />,
    ];
    for (const view of views) {
      const { container, unmount } = render(
        <WorkspaceHarnessProviders>{view}</WorkspaceHarnessProviders>,
      );
      await waitFor(() =>
        expect(container.querySelectorAll('article[data-page]').length).toBeGreaterThan(0),
      );
      unmount();
    }
  });

  it('T1-4: mounts VerificationView eligibility_grid and FinancialsView disbursements when flagged on', async () => {
    resetWorkspaceHarness({
      flags: { 'verification.eligibility_grid': true, 'financials.disbursements': true },
    });
    const { container: verContainer, unmount: unmountVer } = render(
      <WorkspaceHarnessProviders>
        <VerificationView />
      </WorkspaceHarnessProviders>,
    );
    await waitFor(() =>
      expect(verContainer.querySelectorAll('article[data-page]').length).toBeGreaterThan(0),
    );
    expect(assertWorkspaceCardsHealthy(verContainer).articles).toBeGreaterThan(0);
    unmountVer();

    const { container: finContainer } = render(
      <WorkspaceHarnessProviders>
        <FinancialsView />
      </WorkspaceHarnessProviders>,
    );
    await waitFor(() =>
      expect(finContainer.querySelectorAll('article[data-page]').length).toBeGreaterThan(0),
    );
    expect(assertWorkspaceCardsHealthy(finContainer).articles).toBeGreaterThan(0);
  });

  it('T1-5: WORKSPACE_CARD_KEYS preserves canonical native and borrowed keys across workspaces', () => {
    expect(WORKSPACE_CARD_KEYS.home).toEqual(
      expect.arrayContaining([
        'waiting',
        'finances.runway',
        'grants.deadlines',
        'donors.today',
        'programs.enrolled',
        'since',
        'week',
        'phil',
      ]),
    );
    expect(WORKSPACE_CARD_KEYS.programs).toContain('finances.budgets');
    expect(WORKSPACE_CARD_KEYS.programs).toContain('grants.matches');
    expect(WORKSPACE_CARD_KEYS.grants).toContain('finances.funds');
    expect(WORKSPACE_CARD_KEYS.donors).toContain('finances.income');
    expect(WORKSPACE_CARD_KEYS.financials.length).toBeGreaterThanOrEqual(20);
  });

  it('T2-1: borrowed cards render cleanly inside CardFrame + CardFace with own page colors', async () => {
    const [finMod, progMod, donorToday] = await Promise.all([
      loadFinanceCards(),
      loadProgramsBorrowedCards(),
      loadDonorsTodayCard(),
    ]);
    const runway = finMod.borrowFinanceCards(['runway'])[0];
    const enrolled = progMod.cards.find((m) => m.card.key === 'enrolled') as CardModule;
    const { FinanceBorrowedData } = finMod;
    const { Data: ProgramsBorrowedData } = progMod;

    function RenderBorrowed({ mod }: { readonly mod: CardModule }) {
      const state = mod.useCardState();
      const slot = slotAt(1, 1, { card: mod.card });
      return (
        <CardFrame slot={slot} icon={mod.icon} state={state}>
          <CardFace module={mod} slot={slot} />
        </CardFrame>
      );
    }

    const { container } = render(
      <WorkspaceHarnessProviders>
        <FinanceBorrowedData nonprofitId="np-e2e-1" keys={['runway']}>
          <RenderBorrowed mod={runway} />
        </FinanceBorrowedData>
        <DonorPeopleProvider nonprofitId="np-e2e-1" donations={[]}>
          <RenderBorrowed mod={donorToday} />
        </DonorPeopleProvider>
        <ProgramsBorrowedData nonprofitId="np-e2e-1">
          <RenderBorrowed mod={enrolled} />
        </ProgramsBorrowedData>
      </WorkspaceHarnessProviders>,
    );
    expect(container.querySelector('article[data-page="finances"]')).toBeInTheDocument();
    expect(container.querySelector('article[data-page="donors"]')).toBeInTheDocument();
    expect(container.querySelector('article[data-page="programs"]')).toBeInTheDocument();
    assertWorkspaceCardsHealthy(container);
  });

  it('T2-2: GrantsCardsHost with empty nonprofitId hands over deadlines safely without crashing', async () => {
    let handed: CardModule | undefined;
    render(
      <WorkspaceHarnessProviders>
        <Suspense fallback={null}>
          <GrantsCardsHost nonprofitId="">
            {(cards) => {
              handed = cards.deadlines;
              return null;
            }}
          </GrantsCardsHost>
        </Suspense>
      </WorkspaceHarnessProviders>,
    );
    await waitFor(() => expect(handed).toBeDefined());
    expect(handed?.card.page).toBe('grants');
    expect(handed?.card.key).toBe('deadlines');
  });

  it('T2-3: ProgramsBorrowedData mounts enrolled card cleanly with narrow organization read', async () => {
    const { cards, Data } = await loadProgramsBorrowedCards();
    const enrolled = cards.find((m) => m.card.key === 'enrolled') as CardModule;
    function EnrolledProbe() {
      const state = enrolled.useCardState();
      return <div data-testid="enrolled-state">{state.status}</div>;
    }
    render(
      <WorkspaceHarnessProviders>
        <Data nonprofitId="np-e2e-1">
          <EnrolledProbe />
        </Data>
      </WorkspaceHarnessProviders>,
    );
    expect(screen.getByTestId('enrolled-state')).toBeInTheDocument();
  });

  it('T2-4: HomeView handles unresolved unclaimed-user-dashboard org safely with calm status', () => {
    resetWorkspaceHarness({ nonprofitId: 'unclaimed-user-dashboard' });
    render(
      <WorkspaceHarnessProviders>
        <HomeView setActiveTab={vi.fn()} />
      </WorkspaceHarnessProviders>,
    );
    expect(screen.getByTestId('home-card-loading')).toHaveAttribute('aria-busy', 'true');
  });

  it('T2-5: sweeps all rendered [data-stencil] and <article data-page> invariants across 10 workspaces', async () => {
    const targets = [
      <HomeView key="home" setActiveTab={vi.fn()} />,
      <CampaignsView key="camp" setActiveTab={vi.fn()} />,
      <EventsView key="ev" onSelectEvent={vi.fn()} selectedEventId={null} EventManager={null} />,
      <TeamView key="team" />,
      <MemoryPageDoor
        key="mem"
        nonprofitId="np-e2e-1"
        setActiveTab={vi.fn()}
        onAddFile={vi.fn()}
      />,
      <VerificationView key="ver" />,
      <GrantsView key="grants" />,
      <ProgramsView key="programs" />,
      <DonorsView key="donors" />,
      <FinancialsView key="fin" />,
    ];
    for (const view of targets) {
      const { container, unmount } = render(
        <WorkspaceHarnessProviders>{view}</WorkspaceHarnessProviders>,
      );
      await waitFor(() =>
        expect(container.querySelectorAll('article[data-page]').length).toBeGreaterThan(0),
      );
      expect(assertWorkspaceCardsHealthy(container).articles).toBeGreaterThan(0);
      unmount();
    }
  });
});
