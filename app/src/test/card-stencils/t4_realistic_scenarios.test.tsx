import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mediaBelow } from '@styles/breakpoints';
import { DonorsView } from '@features/donors';
import { FinancialsView } from '@features/financials';
import { HomeView } from '@features/home';
import { MemoryPageDoor } from '@features/knowledge-hub';
import { VerificationView } from '@features/verification';
import {
  CardFace,
  CardFrame,
  StakeholderWorkspaceSurface,
  cardRegistry,
  type ExpandedCardStencil,
} from '@features/widgets';
import {
  SAMPLE_MODELS,
  assertStencilInvariants,
  makeStencilModule,
  makeTestCard,
  slotAt,
  stubPhoneViewport,
} from './stencilTestHarness';
import {
  WorkspaceHarnessProviders,
  assertWorkspaceCardsHealthy,
  buildAuthContextValue,
  buildProfileContextValue,
  buildWorkspaceContextValue,
  readHarnessFlag,
  renderWorkspaceCardHost,
  resetWorkspaceHarness,
} from './workspaceViewHarness';

vi.mock('@features/phil', () => {
  const fn = vi.fn();
  return {
    PhilIslandDock: () => null,
    PhilConnectorCard: () => null,
    PhilWorkspaceSetupCard: () => <div data-testid="phil-workspace-setup-card" />,
    DASHBOARD_TAB_ACCENTS: { home: '#D4AF37', donors: '#E11D48' },
    accentForTab: () => '#9B59B6',
    openSidePortal: fn,
    OPEN_SIDE_PORTAL_EVENT: 'ml-open-side-portal',
    mapPrincipalToPhilRole: () => 'foundation_admin',
    workspaceAccentVars: () => ({}),
    NAV_ITEMS: [],
    useStakeholderPhilBridge: () => ({
      philRole: 'foundation_admin',
      badgeLabel: 'F',
      placeholder: 'Ask',
      starterPrompts: [],
      askPhilFromStakeholderSurface: fn,
      openPhilCitation: fn,
      openPhilCsvMapper: fn,
    }),
  };
});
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

let cleanupVp: (() => void) | null = null;
beforeEach(() => resetWorkspaceHarness());
afterEach(() => {
  cleanupVp?.();
  cleanupVp = null;
  window.history.replaceState(null, '', '/');
});

describe('Tier 4: Realistic End-to-End Application Scenarios (>= 6 scenarios)', () => {
  it('S1: Nonprofit founder opens HomeView, inspects phil & borrowed cards, opens expanded stencil & restores focus', async () => {
    const { container } = render(
      <WorkspaceHarnessProviders>
        <HomeView setActiveTab={vi.fn()} />
      </WorkspaceHarnessProviders>,
    );
    await waitFor(() =>
      expect(container.querySelector('[data-stencil="actions"]')).toBeInTheDocument(),
    );
    const health = assertWorkspaceCardsHealthy(container);
    expect(health.articles).toBeGreaterThanOrEqual(4);
    expect(health.stencils).toBeGreaterThan(0);
    const openBtn = screen.getByRole('button', { name: 'Open What Phil ran' });
    openBtn.focus();
    fireEvent.click(openBtn);
    const expanded = await screen.findByTestId('expanded-stencil-card');
    expect(within(expanded).getByTestId('expanded-graph-explorer')).toBeInTheDocument();
    fireEvent.click(within(expanded).getByRole('button', { name: 'Collapse What Phil ran' }));
    await waitFor(() => expect(screen.queryByTestId('expanded-stencil-card')).toBeNull());
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-opens', 'home.phil'));
  });

  it('S2: Operator enters Arrange mode on WorkspaceCardPage, resizes card, moves to tray, restores & exits', async () => {
    const c1 = makeTestCard({
      key: 'funds',
      title: 'Funds health',
      page: 'finances',
      group: 'money-totals',
    });
    const c2 = makeTestCard({ key: 'bills', title: 'Upcoming bills', page: 'finances' });
    const m1 = makeStencilModule('figure', SAMPLE_MODELS.figure, { card: c1 });
    const m2 = makeStencilModule('actions', SAMPLE_MODELS.actions, { card: c2 });
    renderWorkspaceCardHost(cardRegistry('finances', [m1, m2]), ['funds', 'bills'], 'org-s2', {
      title: 'Workspace',
      onBuildWithPhil: vi.fn(),
    });
    fireEvent.click(await screen.findByTestId('grid-arrange'));
    expect(await screen.findByTestId('grid-tray', {}, { timeout: 5000 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Change the size of Funds health/ }));
    const fundsSize = screen
      .getByText('Funds health')
      .closest('article')
      ?.getAttribute('data-size');
    expect(fundsSize).toMatch(/^(wide|tall|large)$/);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Upcoming bills from this page' }));
    const gridList = screen.getByRole('list', { name: 'Workspace cards' });
    expect(within(gridList).queryByText('Upcoming bills')).toBeNull();
    fireEvent.click(screen.getByTestId('grid-tray-bills'));
    expect(within(gridList).getByText('Upcoming bills')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('grid-done'));
    expect(screen.queryByTestId('grid-tray')).toBeNull();
    expect(screen.getByRole('button', { name: 'Open Funds health' })).toBeInTheDocument();
  });

  it('S3: Mobile operator (<640px) views calendar, actions, and chart with phone constraints & row open', async () => {
    const vp = stubPhoneViewport(true);
    cleanupVp = vp.restore;
    let openedFilter: unknown;
    const mobileExpanded: ExpandedCardStencil = {
      kind: 'dossier-split',
      shape: 'compact',
      useModel: (ctx) => {
        openedFilter = ctx.initialFilter;
        return {
          listTitle: 'Mobile',
          items: [{ id: 'm', title: 'Mobile item', sub: '', badge: 'Ok' }],
          selectedId: 'm',
          detail: {
            eyebrow: 'Mobile',
            title: 'Mobile item',
            subtitle: '',
            pairs: [],
            actions: [{ id: 'close', label: 'Close mobile popup', tone: 'primary' }],
          },
          handlers: {
            onAction: (ev) => {
              if (ev.actionId === 'close') ctx.collapse();
            },
          },
          zeroLine: 'None.',
        };
      },
    };
    const mk = <K extends 'actions' | 'calendar' | 'chart'>(
      k: K,
      key: string,
      title: string,
      model = SAMPLE_MODELS[k],
    ) =>
      makeStencilModule(k, model, {
        card: makeTestCard({ key, title, page: 'home' }),
        expanded: mobileExpanded,
      });
    const barsChart = {
      headline: { display: '$32K' },
      line: 'Six months.',
      plot: {
        variant: 'bars' as const,
        columns: [
          { label: 'Jul', values: [3, 1] },
          { label: 'Aug', values: [2, 2] },
        ],
        series: ['Donations', 'Grants'],
      },
      plotLabel: 'Income bars',
      zeroLine: 'No data.',
    };
    const reg = cardRegistry('home', [
      mk('actions', 'act1', 'Mobile 1x1'),
      mk('calendar', 'cal2', 'Mobile calendar'),
      mk('chart', 'cht1', 'Mobile chart', barsChart),
    ]);
    const { container } = renderWorkspaceCardHost(
      reg,
      ['act1', { key: 'cal2', size: { colSpan: 2, rowSpan: 2 } }, 'cht1'],
      'org-mobile',
      { title: 'Workspace', onBuildWithPhil: vi.fn() },
    );
    await screen.findByText('Mobile 1x1');
    expect(screen.queryByText('Review grant report')).toBeNull();
    expect(
      screen.getByRole('group', { name: 'This week' }).querySelectorAll('button'),
    ).toHaveLength(0);
    expect(
      container.querySelector('[data-stencil="chart"] [data-variant="bars"]'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Series' })).toBeNull();
    expect(screen.queryByText('Jul')).toBeNull();
    expect(screen.queryByText('Six months.')).toBeNull();
    expect(mediaBelow('sm')).toBe('(max-width: 639px)');
    const css = readFileSync(
      resolve(process.cwd(), 'src/features/widgets/grid/stencils/stencils.module.css'),
      'utf8',
    );
    expect(css).toContain('@media (max-width: 639px)');
    const rowBtn = screen.getByText('Board call').closest('button') as HTMLElement;
    expect(rowBtn.className).toMatch(/row/);
    fireEvent.click(rowBtn);
    fireEvent.click(await screen.findByText('Close mobile popup'));
    expect(openedFilter).toEqual({ item: 'c-1', period: '2026-12-07' });
  });

  it('S4: Staff/observer viewer sees summary privacy (Totals only.) and viewOnly frame footer', () => {
    const card = makeTestCard({
      key: 'roster',
      title: 'Team roster',
      page: 'team',
      group: 'grants',
    });
    const mod = makeStencilModule('roster', SAMPLE_MODELS.roster, {
      card,
      viewOnly: () => 'Leadership',
    });
    const slot = slotAt(2, 2, { card, visibility: 'summary' });
    const { container } = render(
      <CardFrame slot={slot} icon={mod.icon} state={{ status: 'ready' }} viewOnly="Leadership">
        <CardFace module={mod} slot={slot} />
      </CardFrame>,
    );
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.getByText('View only. Leadership can act on this.')).toBeInTheDocument();
    expect(screen.queryByText('Jordan Alvarez')).toBeNull();
    assertStencilInvariants(container, { expectSummary: true });
  });

  it('S5: Board stakeholder journeys from Day-Zero empty door to sample mode, resize, and workbook popup', async () => {
    const emptyKeys =
      'layouts,customWorkspaces,storeRows,memberships,bilateralGrants,shiftHolds,rfps,passAllowances';
    const emptyBundle = {
      ...Object.fromEntries(emptyKeys.split(',').map((k) => [k, []])),
      csrPolicy: null,
      granteeProjection: null,
    } as Parameters<typeof StakeholderWorkspaceSurface>[0]['initialBundle'];
    const renderBoard = (activeTab: 'home' | 'fiduciary', preview?: boolean) => (
      <WorkspaceHarnessProviders>
        <StakeholderWorkspaceSurface
          principalKind="board"
          principalId="board-s5"
          workspaceScopeId="mind-light-test-nonprofit:preview:board"
          activeTab={activeTab}
          initialBundle={preview ? undefined : emptyBundle}
          testOrgPreviewSampleMode={preview}
        />
      </WorkspaceHarnessProviders>
    );
    const { rerender } = render(renderBoard('home'));
    expect(screen.getByTestId('phil-workspace-setup-card')).toBeInTheDocument();
    rerender(renderBoard('fiduciary', true));
    fireEvent.click(screen.getByTestId('stakeholder-arrange-toggle'));
    fireEvent.click(screen.getByTestId('card-span-board-financials-4x1'));
    expect(screen.getByTestId('stakeholder-card-board-financials')).toHaveAttribute(
      'data-span',
      '4x1',
    );
    fireEvent.click(screen.getByTestId('stakeholder-arrange-toggle'));
    fireEvent.click(screen.getByRole('button', { name: /^Open Unrestricted vs restricted cash/ }));
    expect(await screen.findByTestId('workbench-board-financials')).toBeInTheDocument();
  });

  it('S6: Multi-workspace rendered sweep across MemoryPageDoor, VerificationView, FinancialsView, and DonorsView', async () => {
    resetWorkspaceHarness({
      flags: {
        'donors.card_grid': true,
        'verification.eligibility_grid': true,
        'financials.disbursements': true,
      },
    });
    const views = [
      <MemoryPageDoor
        key="mem"
        nonprofitId="np-e2e-1"
        setActiveTab={vi.fn()}
        onAddFile={vi.fn()}
      />,
      <VerificationView key="ver" />,
      <FinancialsView key="fin" />,
      <DonorsView key="donors" />,
    ];
    for (const target of views) {
      const { container, unmount } = render(
        <WorkspaceHarnessProviders>{target}</WorkspaceHarnessProviders>,
      );
      await waitFor(() =>
        expect(container.querySelectorAll('article[data-page]').length).toBeGreaterThan(0),
      );
      expect(assertWorkspaceCardsHealthy(container).articles).toBeGreaterThan(0);
      unmount();
    }
  });
});
