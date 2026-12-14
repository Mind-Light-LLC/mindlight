import { Suspense } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { Inbox } from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DISCIPLINE_PALETTE_SPECS,
  WORKSPACE_STAKEHOLDER_KINDS,
  resolveDisciplineCssVars,
} from '@api';
import { ToastProvider } from '@components/ui/Toast';
import { StencilGalleryPage } from '@features/design-previews';
import {
  CardFace,
  CardFrame,
  STENCIL_KINDS,
  StakeholderWorkspaceSurface,
  WorkspaceCardPage,
  cardRegistry,
  createLocalCardLayoutStore,
  type CardPage,
} from '@features/widgets';
import {
  assertStencilInvariants,
  makeStencilModule,
  makeTestCard,
  slotAt,
} from './stencilTestHarness';

const ALL_CARD_PAGES: readonly CardPage[] = [
  'home',
  'finances',
  'grants',
  'donors',
  'programs',
  'events',
  'campaigns',
  'team',
  'team-chat',
  'cases',
  'verification',
  'auditing',
];

const EMPTY_BUNDLE = {
  layouts: [],
  customWorkspaces: [],
  storeRows: [],
  memberships: [],
  bilateralGrants: [],
  csrPolicy: null,
  shiftHolds: [],
  rfps: [],
  granteeProjection: null,
  passAllowances: [],
};

function openGallery(query: string) {
  window.history.replaceState(null, '', `/__previews/card-stencils${query}`);
  return render(<StencilGalleryPage />);
}

afterEach(() => {
  document.documentElement.removeAttribute('data-ml-scene');
  window.history.replaceState(null, '', '/');
});

describe('F4: Workspace Color Tokens & Scenes (Tier 1 & Tier 2)', () => {
  it('T1-1: CardFrame binds data-page and data-cw for every CardPage', () => {
    for (const page of ALL_CARD_PAGES) {
      const card = makeTestCard({ key: `card-${page}`, title: `Card ${page}`, page });
      const { container, unmount } = render(
        <CardFrame slot={slotAt(1, 1, { card })} icon={Inbox} state={{ status: 'ready' }} />,
      );
      const article = container.querySelector('article');
      expect(article).toHaveAttribute('data-page', page);
      expect(article?.style.getPropertyValue('--card-tint')).toBeTruthy();
      expect(container.querySelector('[data-cw]')).toHaveAttribute('data-cw', page);
      unmount();
    }
  });

  it('T1-2: StencilGalleryPage defaults to evening scene and switches to morning via query', () => {
    const { unmount } = openGallery('?stencil=figure&state=ready');
    expect(document.documentElement.getAttribute('data-ml-scene')).toBe('evening');
    unmount();
    expect(document.documentElement.getAttribute('data-ml-scene')).toBeNull();

    openGallery('?stencil=figure&state=ready&scene=morning');
    expect(document.documentElement.getAttribute('data-ml-scene')).toBe('morning');
  });

  it('T1-3: StencilChip renders only valid StencilTone values across figure/actions/roster', () => {
    const mod = makeStencilModule('roster', {
      total: 4,
      unit: 'members',
      members: [
        { id: 'm1', title: 'Alex Rivera', status: { label: 'Active', tone: 'ok' } },
        { id: 'm2', title: 'Sam Patel', status: { label: 'Expiring', tone: 'warn' } },
        { id: 'm3', title: 'Lee Kim', status: { label: 'Paused', tone: 'quiet' } },
        { id: 'm4', title: 'Dana Cruz', status: { label: 'Overdue', tone: 'danger' } },
      ],
      byStatus: [{ label: 'Active', tone: 'ok', count: 1 }],
      zeroLine: 'No members.',
    });
    const { container } = render(<CardFace module={mod} slot={slotAt(2, 2)} open={vi.fn()} />);
    const tones = [...container.querySelectorAll('[data-tone]')].map((el) =>
      el.getAttribute('data-tone'),
    );
    expect(tones).toEqual(['ok', 'warn', 'quiet', 'danger']);
    expect(assertStencilInvariants(container)).toBe(1);
  });

  it('T1-4: StakeholderWorkspaceSurface binds --wg-accent and --ml-discipline-spec-hex per discipline', () => {
    for (const kind of WORKSPACE_STAKEHOLDER_KINDS) {
      const { unmount } = render(
        <ToastProvider>
          <StakeholderWorkspaceSurface
            principalKind={kind}
            principalId={`p-${kind}`}
            workspaceScopeId={`scope-${kind}`}
            activeTab="home"
            initialBundle={EMPTY_BUNDLE}
          />
        </ToastProvider>,
      );
      const surface = screen.getByTestId('stakeholder-workspace-surface');
      const spec = DISCIPLINE_PALETTE_SPECS[kind];
      expect(surface.style.getPropertyValue('--wg-accent')).toBe(spec.morningInk);
      expect(surface.style.getPropertyValue('--wg-accent-ink')).toBe(spec.morningInk);
      expect(surface.style.getPropertyValue('--wg-accent-deep')).toBe(spec.morningInk);
      expect(surface.style.getPropertyValue('--wg-accent-soft')).toBe(`rgba(${spec.rgb}, 0.15)`);
      expect(surface.style.getPropertyValue('--ml-discipline-spec-hex')).toBe(spec.specHex);
      unmount();
    }
  });

  it('T1-5: WorkspaceCardPage on home applies warm-paper home scope and data-cw', async () => {
    const card = makeTestCard({ key: 'waiting', title: 'Waiting', page: 'home' });
    const mod = makeStencilModule(
      'figure',
      { value: { display: '4' }, line: 'Open items.' },
      { card },
    );
    const registry = cardRegistry('home', [mod]);
    const { container } = render(
      <Suspense fallback={null}>
        <WorkspaceCardPage
          registry={registry}
          defaults={['waiting']}
          store={createLocalCardLayoutStore()}
          orgKey="org-home"
          viewer={{ tier: 0, role: 'founder' }}
          label="Home cards"
          openCard={null}
          onOpenCardChange={vi.fn()}
        />
      </Suspense>,
    );
    await waitFor(() =>
      expect(
        container.querySelector('article[data-page="home"] [data-cw="home"]'),
      ).toBeInTheDocument(),
    );
    expect(container.querySelector('[data-page="home"]')).toBeInTheDocument();
  });

  it('T2-1: StencilGalleryPage falls back safely on invalid ?stencil and ?state params', () => {
    const { container } = openGallery('?stencil=unknown-shape&state=invalid-state');
    const sections = [...container.querySelectorAll('section[data-stencil]')];
    expect(sections.map((el) => el.getAttribute('data-stencil'))).toEqual([...STENCIL_KINDS]);
  });

  it('T2-2: StencilGalleryPage renders explicit data-sample="true" fixture notice', () => {
    openGallery('?stencil=goal&state=ready');
    expect(screen.getByText(/Sample cards:/)).toHaveAttribute('data-sample', 'true');
  });

  it('T2-3: resolveDisciplineCssVars produces distinct morning and evening --wg-accent tokens', () => {
    for (const kind of WORKSPACE_STAKEHOLDER_KINDS) {
      const spec = DISCIPLINE_PALETTE_SPECS[kind];
      const morning = resolveDisciplineCssVars(kind, 'morning');
      const evening = resolveDisciplineCssVars(kind, 'evening');
      expect(morning['--wg-accent']).toBe(spec.morningInk);
      expect(evening['--wg-accent']).toBe(spec.eveningInk);
      expect(morning['--wg-accent-ink']).toBe(spec.morningInk);
      expect(evening['--wg-accent-ink']).toBe(spec.eveningInk);
      expect(morning['--wg-accent-deep']).toBe(spec.morningInk);
      expect(evening['--wg-accent-deep']).toBe(spec.morningInk);
      expect(morning['--wg-accent-soft']).toBe(`rgba(${spec.rgb}, 0.15)`);
      expect(evening['--wg-accent-soft']).toBe(`rgba(${spec.rgb}, 0.16)`);
      expect(morning['--wg-accent']).not.toBe(evening['--wg-accent']);
      expect(morning['--ml-discipline-spec-hex']).toBe(evening['--ml-discipline-spec-hex']);
    }
  });

  it('T2-4: borrowed card preserves its own data-page and data-cw accent inside home grid', async () => {
    const borrowed = makeTestCard({ key: 'runway', title: 'Cash runway', page: 'finances' });
    const mod = makeStencilModule(
      'figure',
      { value: { display: '5.2 mo' }, line: 'Operating cash.' },
      { card: borrowed },
    );
    const registry = cardRegistry('home', [mod]);
    const { container } = render(
      <Suspense fallback={null}>
        <WorkspaceCardPage
          registry={registry}
          defaults={['finances.runway']}
          store={createLocalCardLayoutStore()}
          orgKey="org-borrow"
          viewer={{ tier: 0, role: 'founder' }}
          label="Home cards"
          openCard={null}
          onOpenCardChange={vi.fn()}
        />
      </Suspense>,
    );
    await waitFor(() =>
      expect(container.querySelector('article[data-page="finances"]')).toBeInTheDocument(),
    );
    expect(container.querySelector('[data-page="home"]')).toBeInTheDocument();
    const article = container.querySelector('article[data-page="finances"]');
    expect(article?.querySelector('[data-cw="finances"]')).toBeInTheDocument();
  });

  it('T2-5: full StencilGalleryPage across all 10 stencils passes tone and em-dash invariants', () => {
    const { container } = openGallery('?state=ready');
    expect(assertStencilInvariants(container)).toBeGreaterThanOrEqual(STENCIL_KINDS.length);
  });
});
