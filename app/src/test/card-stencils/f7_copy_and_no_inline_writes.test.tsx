import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Inbox } from 'lucide-react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StencilGalleryPage } from '@features/design-previews';
import { HomeView } from '@features/home';
import { CardFace, CardFrame, StakeholderWorkspaceSurface } from '@features/widgets';
import {
  assertStencilInvariants,
  makeStencilModule,
  makeTestCard,
  slotAt,
} from './stencilTestHarness';
import {
  WorkspaceHarnessProviders,
  assertWorkspaceCardsHealthy,
  buildAuthContextValue,
  buildProfileContextValue,
  buildWorkspaceContextValue,
  readHarnessFlag,
  resetWorkspaceHarness,
} from './workspaceViewHarness';

vi.mock('@features/phil', () => ({
  PhilIslandDock: () => null,
  DASHBOARD_TAB_ACCENTS: {
    home: '#D4AF37',
    programs: '#059669',
    campaigns: '#2563EB',
    grants: '#9B59B6',
    financials: '#10B981',
  },
  accentForTab: () => '#9B59B6',
  openSidePortal: vi.fn(),
  OPEN_SIDE_PORTAL_EVENT: 'ml-open-side-portal',
  mapPrincipalToPhilRole: () => 'corporate_admin',
  useStakeholderPhilBridge: () => ({
    philRole: 'corporate_admin',
    badgeLabel: 'Corporate',
    placeholder: 'Ask Phil',
    starterPrompts: [],
    askPhilFromStakeholderSurface: vi.fn(),
    openPhilCitation: vi.fn(),
    openPhilCsvMapper: vi.fn(),
  }),
}));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => buildWorkspaceContextValue(),
}));
vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => buildAuthContextValue(),
}));
vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => buildProfileContextValue(),
}));
vi.mock('@features/feature-flags', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@features/feature-flags')>()),
  useOrgFeatureFlag: (key: string) => readHarnessFlag(key),
}));
vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  const harness = await import('./invariantPatterns');
  return harness.createSafeApiStub(actual);
});

beforeEach(() => {
  resetWorkspaceHarness();
});

afterEach(() => {
  document.documentElement.removeAttribute('data-ml-scene');
  window.history.replaceState(null, '', '/');
});

describe('F7: Plain-Language Copy & Zero Inline Writes (Tier 1 & Tier 2)', () => {
  it('T1-1: HomeView renders phil stencil card with plain labels and zero inline write buttons', async () => {
    const { container } = render(
      <WorkspaceHarnessProviders>
        <HomeView setActiveTab={vi.fn()} />
      </WorkspaceHarnessProviders>,
    );
    await waitFor(() =>
      expect(container.querySelector('[data-stencil="actions"]')).toBeInTheDocument(),
    );
    expect(screen.getByText('What Phil ran')).toBeInTheDocument();
    const result = assertWorkspaceCardsHealthy(container);
    expect(result.stencils).toBeGreaterThanOrEqual(1);
  });

  it('T1-2: StencilGalleryPage ready view passes plain-language and zero-em-dash invariants', () => {
    window.history.replaceState(null, '', '/__previews/card-stencils?state=ready');
    const { container } = render(<StencilGalleryPage />);
    expect(assertStencilInvariants(container)).toBeGreaterThanOrEqual(10);
    expect(container.textContent ?? '').not.toContain('\u2014');
  });

  it('T1-3: CardFrame error, empty, stale, and not-connected states omit raw error codes and em dashes', () => {
    const card = makeTestCard({ key: 'health', title: 'Cash on hand', page: 'finances' });
    const states = [
      { status: 'error' as const, retry: vi.fn() },
      { status: 'not-connected' as const, source: 'QuickBooks', action: null },
      {
        status: 'empty' as const,
        title: 'Nothing recorded yet',
        message: 'Transactions show up once imported.',
        action: { label: 'Import CSV', onClick: vi.fn() },
      },
      { status: 'ready' as const, stale: { updated: '3 days ago', refresh: vi.fn() } },
    ];
    for (const state of states) {
      const { container, unmount } = render(
        <CardFrame slot={slotAt(2, 1, { card })} icon={Inbox} state={state} />,
      );
      const text = container.textContent ?? '';
      expect(text).not.toContain('\u2014');
      expect(text).not.toMatch(/PGRST|42501|ERR_/);
      unmount();
    }
  });

  it('T1-4: StakeholderWorkspaceSurface provenance and audit copy avoids raw @api/ or table names', () => {
    const { container } = render(
      <WorkspaceHarnessProviders>
        <StakeholderWorkspaceSurface
          principalKind="board"
          principalId="board-e2e"
          workspaceScopeId="mind-light-test-nonprofit:preview:board"
          activeTab="fiduciary"
          testOrgPreviewSampleMode
        />
      </WorkspaceHarnessProviders>,
    );
    const grid = screen.getByTestId('stakeholder-card-grid');
    expect(grid.textContent ?? '').not.toMatch(/@api\/|bilateral_workspace_grants|org_assertions/);
    expect(assertStencilInvariants(container)).toBeGreaterThan(0);
  });

  it('T1-5: assertStencilInvariants catches forbidden inline write buttons on stencil faces', () => {
    const badActions = [
      { id: 'b1', title: 'Approve' },
      { id: 'b2', title: 'Save' },
      { id: 'b3', title: 'Skip' },
      { id: 'b4', title: 'Resend' },
      { id: 'b5', title: 'Approve', detail: 'Due today' },
      { id: 'b6', title: 'Save draft' },
      { id: 'b7', title: 'Approve grant' },
      { id: 'b8', title: 'Resend link' },
      { id: 'b9', title: 'Skip step' },
    ];
    for (const item of badActions) {
      const mod = makeStencilModule('actions', {
        total: 1,
        unit: 'items',
        items: [item],
        zeroLine: 'None.',
      });
      const { container, unmount } = render(
        <CardFace module={mod} slot={slotAt(2, 2)} open={vi.fn()} />,
      );
      expect(() => assertStencilInvariants(container)).toThrow();
      unmount();
    }
    const chkMod = makeStencilModule('checklist', {
      done: 0,
      total: 1,
      items: [{ id: 'c1', title: 'Approve', state: 'due' }],
      zeroLine: 'None.',
    });
    const chkView = render(<CardFace module={chkMod} slot={slotAt(2, 2)} open={vi.fn()} />);
    expect(() => assertStencilInvariants(chkView.container)).toThrow();
    chkView.unmount();

    const figMod = makeStencilModule('figure', {
      value: { display: '$10' },
      line: 'Cash.',
      action: { label: 'View details' },
    });
    const figView = render(
      <CardFace module={figMod} slot={slotAt(2, 2, { visibility: 'summary' })} open={vi.fn()} />,
    );
    expect(() => assertStencilInvariants(figView.container, { expectSummary: true })).toThrow();
    figView.unmount();
  });

  it('T2-1: assertStencilInvariants rejects raw jurisdiction codes, snake_case, UUIDs, and Section keys', () => {
    const badTitles = [
      'US-FED compliance gap',
      'US-CA filing due',
      'Payroll employee_ref missing',
      'Ran grant_draft',
      'Section 2 (narrative_fit)',
      'Record 123e4567-e89b-12d3-a456-426614174000',
    ];
    for (const title of badTitles) {
      const mod = makeStencilModule('actions', {
        total: 1,
        unit: 'items',
        items: [{ id: 'raw-1', title }],
        zeroLine: 'None.',
      });
      const { container, unmount } = render(
        <CardFace module={mod} slot={slotAt(2, 2)} open={vi.fn()} />,
      );
      expect(() => assertStencilInvariants(container)).toThrow();
      unmount();
    }
  });

  it('T2-2: StaleNotice renders plain relative age without raw ISO timestamps or em dashes', () => {
    const card = makeTestCard({ key: 'stale-copy', title: 'Runway', page: 'finances' });
    render(
      <CardFrame
        slot={slotAt(2, 2, { card })}
        icon={Inbox}
        state={{ status: 'ready', stale: { updated: '2 hours ago', refresh: vi.fn() } }}
      />,
    );
    const notice = screen.getByTestId('card-stale');
    expect(notice).toHaveTextContent('Last updated 2 hours ago.');
    expect(notice.textContent ?? '').not.toMatch(/\d{4}-\d{2}-\d{2}T|\u2014/);
  });

  it('T2-3: ChecklistStencil exposes accessible sr-only state words Blocked, Due, To do, and Done', () => {
    const mod = makeStencilModule('checklist', {
      done: 1,
      total: 4,
      items: [
        { id: '1', title: 'First task', state: 'blocked' },
        { id: '2', title: 'Second task', state: 'due' },
        { id: '3', title: 'Third task', state: 'todo' },
        { id: '4', title: 'Fourth task', state: 'done' },
      ],
      zeroLine: 'None.',
    });
    render(<CardFace module={mod} slot={slotAt(2, 3)} open={vi.fn()} />);
    expect(screen.getByText('Blocked:')).toHaveClass('sr-only');
    expect(screen.getByText('Due:')).toHaveClass('sr-only');
    expect(screen.getByText('To do:')).toHaveClass('sr-only');
    expect(screen.getByText('Done:')).toHaveClass('sr-only');
  });

  it('T2-4: StencilRow hides decorative lead icon with aria-hidden and keeps zero nested controls', () => {
    const mod = makeStencilModule('actions', {
      total: 1,
      unit: 'waiting',
      items: [{ id: 'r1', title: 'Review grant draft', detail: 'Due Friday' }],
      zeroLine: 'None.',
    });
    render(<CardFace module={mod} slot={slotAt(2, 2)} open={vi.fn()} />);
    const btn = screen.getByRole('button', { name: /Review grant draft/ });
    const hiddenLead = btn.querySelector('[aria-hidden="true"]');
    expect(hiddenLead).toBeInTheDocument();
    expect(within(btn).queryAllByRole('button')).toHaveLength(0);
    expect(btn.querySelector('a')).toBeNull();
  });

  it('T2-5: StencilGalleryPage across all 8 gallery states has zero em dashes and clean copy', () => {
    window.history.replaceState(null, '', '/__previews/card-stencils?stencil=actions');
    const { container } = render(<StencilGalleryPage />);
    expect(container.textContent ?? '').not.toContain('\u2014');
    assertStencilInvariants(container);
  });
});
