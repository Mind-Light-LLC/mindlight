import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Inbox } from 'lucide-react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CARD_SIZE_SPANS, resolveDisciplineCssVars, type WorkspaceStakeholderKind } from '@api';
import { StencilGalleryPage } from '@features/design-previews';
import { FinancialsView } from '@features/financials';
import { VerificationView } from '@features/verification';
import {
  CardFace,
  CardFrame,
  STENCIL_KINDS,
  StakeholderWorkspaceSurface,
  cardRegistry,
  type CardPopupFilter,
  type ExpandedCardStencil,
  type CardState,
  type StencilKind,
} from '@features/widgets';
import {
  SAMPLE_MODELS,
  TEST_STILL_CONTROLS,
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
  document.documentElement.removeAttribute('data-ml-scene');
  window.history.replaceState(null, '', '/');
});

describe('Tier 3: Pairwise Interactions Matrix (>= 9 tests)', () => {
  it('P1: Stencil x FrameState renders all 10 stencils across loading/error/not-connected/empty/stale', () => {
    const fn = vi.fn();
    const act = { label: 'Add', onClick: fn };
    const stale = { updated: '2d', refresh: fn };
    const states: Array<[string, CardState]> = [
      ['loading', { status: 'loading' }],
      ['error', { status: 'error', retry: fn }],
      ['not-connected', { status: 'not-connected', source: 'QB', action: null }],
      ['empty', { status: 'empty', title: 'None', message: 'Add.', action: act }],
      ['stale', { status: 'ready', stale }],
    ];
    for (const kind of STENCIL_KINDS) {
      const card = makeTestCard({ key: `p1-${kind}`, title: `Card ${kind}`, page: 'programs' });
      const mod = makeStencilModule(kind, SAMPLE_MODELS[kind], { card });
      for (const [exp, state] of states) {
        const slot = slotAt(2, 2, { card });
        const { container, unmount } = render(
          <CardFrame slot={slot} icon={Inbox} state={state}>
            <CardFace module={mod} slot={slot} stale={exp === 'stale'} />
          </CardFrame>,
        );
        expect(container.querySelector('article')).toHaveAttribute('data-state', exp);
        expect(Boolean(container.querySelector(`[data-stencil="${kind}"]`))).toBe(exp === 'stale');
        unmount();
      }
    }
  });

  it('P2: Span x Phone evaluates 1x1/2x1/2x2/4x1 across desktop and <640px phone viewports', () => {
    const vp = stubPhoneViewport(false);
    cleanupVp = vp.restore;
    const actionsMod = makeStencilModule('actions', SAMPLE_MODELS.actions);
    const calMod = makeStencilModule('calendar', SAMPLE_MODELS.calendar);
    const spans: ReadonlyArray<readonly [number, number]> = [
      [1, 1],
      [2, 1],
      [2, 2],
      [4, 1],
    ];
    for (const isPhone of [false, true]) {
      vp.setPhone(isPhone);
      for (const [c, r] of spans) {
        const { unmount: u1 } = render(
          <CardFace module={actionsMod} slot={slotAt(c, r)} open={vi.fn()} />,
        );
        const btn = screen.queryByRole('button', { name: 'Review grant report' });
        expect(Boolean(btn)).toBe(!(isPhone && c === 1 && r === 1));
        u1();
        const { container, unmount: u2 } = render(
          <CardFace module={calMod} slot={slotAt(c, r)} open={vi.fn()} />,
        );
        const week = container.querySelector('[aria-label="This week"]');
        expect(week?.querySelectorAll('button').length).toBe(isPhone ? 0 : 2);
        u2();
      }
    }
  });

  it('P3: Scene x WorkspacePalette verifies morning/evening across gallery and 5 stakeholder kinds', () => {
    const kinds = ['foundation', 'corporate', 'donor', 'beneficiary', 'board'] as const;
    for (const scene of ['morning', 'evening'] as const) {
      window.history.replaceState(
        null,
        '',
        `/__previews/card-stencils?stencil=figure&scene=${scene}`,
      );
      const { unmount } = render(<StencilGalleryPage />);
      expect(document.documentElement.getAttribute('data-ml-scene')).toBe(scene);
      unmount();
      for (const k of kinds) {
        expect(
          resolveDisciplineCssVars(k as WorkspaceStakeholderKind, scene)['--wg-accent'],
        ).toMatch(/^#/);
      }
    }
  });

  it('P4: Summary x All 10 StencilKinds enforces zero row/stage/slice buttons and Totals only.', () => {
    const totalsKinds = new Set(['actions', 'feed', 'checklist', 'calendar', 'roster']);
    const priv = 'Jordan Alvarez,Gift arrived,Confirm EIN,Board call,Review grant report'.split(
      ',',
    );
    for (const kind of STENCIL_KINDS) {
      const mod = makeStencilModule(kind, SAMPLE_MODELS[kind]);
      const { container, unmount } = render(
        <CardFace
          module={mod}
          slot={slotAt(2, 2, { visibility: 'summary' })}
          open={kind === 'setup' ? undefined : vi.fn()}
        />,
      );
      assertStencilInvariants(container, { expectSummary: true });
      if (totalsKinds.has(kind)) expect(container.textContent).toContain('Totals only.');
      for (const name of priv) expect(container.textContent).not.toContain(name);
      unmount();
    }
  });

  it('P5: Arranging/Lifted x Interactive Stencils suppresses clicks across all interactive shapes', () => {
    const kinds: StencilKind[] = ['actions', 'pipeline', 'calendar', 'checklist', 'chart', 'setup'];
    const arranging = { ...TEST_STILL_CONTROLS, arranging: true };
    for (const kind of kinds) {
      const mod = makeStencilModule(kind, SAMPLE_MODELS[kind]);
      for (const s of [slotAt(2, 2, { controls: arranging }), slotAt(2, 2, { lifted: true })]) {
        const { container, unmount } = render(<CardFace module={mod} slot={s} open={vi.fn()} />);
        assertStencilInvariants(container, { expectArranging: true });
        unmount();
      }
    }
  });

  it('P6: Pop-up Filter x StencilKind inside WorkspaceCardPage forwards item, category, and period', async () => {
    let lastFilter: CardPopupFilter | undefined;
    const probeExpanded: ExpandedCardStencil = {
      kind: 'dossier-split',
      shape: 'compact',
      useModel: (ctx) => {
        lastFilter = ctx.initialFilter;
        return {
          listTitle: 'Probe',
          items: [{ id: 'p', title: 'Probe item', sub: '', badge: 'Ok' }],
          selectedId: 'p',
          detail: {
            eyebrow: 'Probe',
            title: 'Probe item',
            subtitle: '',
            pairs: [],
            actions: [{ id: 'close', label: 'Close probe', tone: 'primary' }],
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
    const mk = (k: 'actions' | 'pipeline' | 'calendar', key: string) =>
      makeStencilModule(k, SAMPLE_MODELS[k], {
        card: makeTestCard({ key, title: key, page: 'grants' }),
        expanded: probeExpanded,
      });
    const reg = cardRegistry('grants', [
      mk('actions', 'act'),
      mk('pipeline', 'pipe'),
      mk('calendar', 'cal'),
    ]);
    const defs = ['act', 'pipe', 'cal'].map((key) => ({ key, size: { colSpan: 2, rowSpan: 2 } }));
    renderWorkspaceCardHost(reg, defs, 'org-p6');
    const closeAndExpect = async (expected: CardPopupFilter) => {
      fireEvent.click(await screen.findByRole('button', { name: 'Close probe' }));
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Close probe' })).toBeNull());
      expect(lastFilter).toEqual(expected);
    };
    fireEvent.click(await screen.findByRole('button', { name: 'Review grant report' }));
    await closeAndExpect({ item: 'act-1' });
    fireEvent.click(screen.getByRole('button', { name: /Drafting/ }));
    await closeAndExpect({ category: 'draft' });
    fireEvent.click(screen.getByRole('button', { name: /Mon/ }));
    await closeAndExpect({ period: '2026-12-07' });
  });

  it('P7: Borrowed Card x Host Page keeps finances and grants data-page inside home grid', async () => {
    const m1 = makeStencilModule('figure', SAMPLE_MODELS.figure, {
      card: makeTestCard({ key: 'runway', title: 'Runway', page: 'finances' }),
    });
    const m2 = makeStencilModule('calendar', SAMPLE_MODELS.calendar, {
      card: makeTestCard({ key: 'deadlines', title: 'Deadlines', page: 'grants' }),
    });
    const { container } = renderWorkspaceCardHost(
      cardRegistry('home', [m1, m2]),
      ['finances.runway', 'grants.deadlines'],
      'org-p7',
    );
    await waitFor(() =>
      expect(container.querySelector('article[data-page="grants"]')).toBeInTheDocument(),
    );
    for (const p of ['finances', 'grants']) {
      expect(
        container.querySelector(`article[data-page="${p}"] [data-cw="${p}"]`),
      ).toBeInTheDocument();
    }
  });

  it('P8: Stakeholder Discipline x Span x Arrange Tray across board fiduciary and audit rooms', () => {
    const pairs = [
      ['board', 'fiduciary', 'board-financials'],
      ['board', 'audit-review', 'review-form-ratios'],
    ] as const;
    for (const [kind, tab, cardKey] of pairs) {
      const scope = `mind-light-test-nonprofit:preview:${kind}`;
      const { unmount } = render(
        <WorkspaceHarnessProviders>
          <StakeholderWorkspaceSurface
            principalKind={kind}
            principalId={`test-${kind}`}
            workspaceScopeId={scope}
            activeTab={tab}
            testOrgPreviewSampleMode
          />
        </WorkspaceHarnessProviders>,
      );
      fireEvent.click(screen.getByTestId('stakeholder-arrange-toggle'));
      const tid = `stakeholder-card-${cardKey}`;
      for (const span of CARD_SIZE_SPANS) {
        fireEvent.click(screen.getByTestId(`card-span-${cardKey}-${span}`));
        expect(screen.getByTestId(tid)).toHaveAttribute('data-span', span);
      }
      fireEvent.click(screen.getByTestId(`card-hide-${cardKey}`));
      expect(screen.queryByTestId(tid)).toBeNull();
      fireEvent.click(screen.getByTestId(`grid-tray-${cardKey}`));
      expect(screen.getByTestId(tid)).toBeInTheDocument();
      unmount();
    }
  });

  it('P9: Feature-Flagged Nonprofit Workspaces pass stencil and frame health invariants', async () => {
    resetWorkspaceHarness({
      flags: { 'verification.eligibility_grid': true, 'financials.disbursements': true },
    });
    for (const view of [<VerificationView key="v" />, <FinancialsView key="f" />]) {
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
