import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useSearchParams } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';

const workspace = vi.hoisted(() => ({
  showPremiumModuleExplainer: false,
  expandedStencilV8Enabled: true,
  userRole: 'staff' as string | null,
  pageOverrides: {} as Record<string, unknown>,
  openSidePortal: vi.fn(),
}));

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({ nonprofit: { id: 'np-1', name: 'Test Org' }, refresh: vi.fn() }),
}));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ ...workspace, isFree: false }),
}));
vi.mock('@features/phil', () => ({
  DASHBOARD_TAB_ACCENTS: { programs: 'var(--wg-accent)' },
  useWorkspacePhilSignals: () => ({ tabSignals: { programs: 0 } }),
  consumePhilUiActionHandoff: () => null,
  PHIL_UI_ACTION_EVENT: 'phil-ui-action',
  openSidePortal: (...args: unknown[]) => workspace.openSidePortal(...args),
}));
vi.mock('@features/widgets', async (importOriginal) => {
  const widgets = await importOriginal<typeof import('@features/widgets')>();
  return { ...widgets, createSavedCardLayoutStore: widgets.createLocalCardLayoutStore };
});
vi.mock('@components/ui/ModuleAccessPrompt', () => ({
  default: () => <p>Sign in to open Programs.</p>,
}));
vi.mock('@hooks/useResourceLimit', () => ({ useResourceLimit: () => ({ isAtLimit: false }) }));
vi.mock('../blueprint/ProgramBlueprintSheet', () => ({
  ProgramBlueprintSheet: (props: {
    open: boolean;
    mode: string;
    initialDraft: { name: string };
  }) => (
    <div
      data-testid="blueprint-sheet"
      data-open={String(props.open)}
      data-mode={props.mode}
      data-name={props.initialDraft?.name ?? ''}
    />
  ),
}));
vi.mock('./data/ProgramsPageDataProvider', async () => {
  const context = await import('./data/programsPageContext');
  const { programsPageFixture } = await import('./data/programsPageFixture');
  // A card's own cached read stays paused offline here, so no card reaches the network.
  const { QueryClient, QueryClientProvider, onlineManager } = await import('@tanstack/react-query');
  onlineManager.setOnline(false);
  const queries = new QueryClient();
  type Doors = { onCreate: () => void; onEdit: (program: unknown) => void };
  const ProgramsPageDataProvider = ({ doors, children }: { doors: Doors; children: ReactNode }) => (
    <QueryClientProvider client={queries}>
      <context.ProgramsPageDataValue
        value={programsPageFixture({
          bodies: { bene: {}, onSave: vi.fn(), onDelete: vi.fn(), onArchive: vi.fn(), doors },
          ...workspace.pageOverrides,
        } as never)}
      >
        {children}
      </context.ProgramsPageDataValue>
    </QueryClientProvider>
  );
  return { ...context, ProgramsPageDataProvider };
});

import { WORKSPACE_CARD_KEYS } from '@api';
import { placementKey } from '@features/widgets';
import type { LayoutSeed } from '@features/widgets';
import ProgramsCardPage from './ProgramsCardPage';
import { cardForTabId } from './deepLinks';
import { PROGRAMS_CARD_MODULES, PROGRAMS_SEEDS, programsCardRegistry } from './registry';

/** The page's own two cards, which open the page and every later card is placed after. */
const OWN = ['enrolled', 'directory'];
/** Today's Programs tab ids, each a link to the card whose pop-up now holds its body. */
const TAB_IDS = [
  'directory',
  'templates',
  'enrolled',
  'import',
  'portfolio',
  'people',
  'campaigns',
  'overview',
  'case-builder',
  'quiet-phase',
  'timeline',
];
const keyOf = (seed: LayoutSeed) => (typeof seed === 'string' ? seed : seed.key);

/** What the page draws by default: each seeded card the registry holds, in seed order. */
function seededCards() {
  const { modules } = programsCardRegistry();
  return PROGRAMS_SEEDS.map(keyOf).flatMap((key) => {
    const module = modules.get(key);
    return module ? [{ key, title: module.card.title }] : [];
  });
}

function UrlProbe() {
  const [params] = useSearchParams();
  return <div data-testid="url">{params.toString()}</div>;
}

async function renderPage(url = '/', routeTabId: string | null = null) {
  const view = render(
    <MemoryRouter initialEntries={[url]}>
      <UrlProbe />
      <ProgramsCardPage routeTabId={routeTabId} />
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: 'People enrolled' });
  await act(() => Promise.resolve());
  return view;
}

const url = () => screen.getByTestId('url').textContent;
const titles = () =>
  screen.getAllByRole('article').map((card) => card.querySelector('h2')?.textContent);
const sheet = () => screen.getByTestId('blueprint-sheet');
const escape = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

beforeEach(() => {
  workspace.showPremiumModuleExplainer = false;
  workspace.expandedStencilV8Enabled = true;
  workspace.userRole = 'staff';
  workspace.pageOverrides = {};
  workspace.openSidePortal.mockReset();
  resetOverlayRuntime();
  window.localStorage.clear();
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => 1000);
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('PointerEvent', MouseEvent);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the Programs registry', () => {
  it('holds every card its groups list, the core cards first, and seeds the page as pages.md writes it', () => {
    const registry = programsCardRegistry();
    expect(registry.page).toBe('programs');
    // A repeated key would keep only its first module, so the two lists would differ.
    const keys = [...registry.modules.keys()];
    expect(keys).toEqual(
      PROGRAMS_CARD_MODULES.map((module) => placementKey(module.card, 'programs')),
    );
    expect(keys.slice(0, 2)).toEqual(OWN);
    expect(PROGRAMS_SEEDS.slice(0, 2)).toEqual(OWN);
    expect(PROGRAMS_SEEDS).toContain('finances.budgets');
  });

  it('uses only keys the closed catalog knows, so every saved row is read back', () => {
    const known: readonly string[] = WORKSPACE_CARD_KEYS.programs;
    for (const key of programsCardRegistry().modules.keys()) expect(known).toContain(key);
    for (const seed of PROGRAMS_SEEDS) expect(known).toContain(keyOf(seed));
  });
});

describe('ProgramsCardPage', () => {
  it('draws the title block and the cards this person is shown, each from the page data', async () => {
    await renderPage();
    expect(screen.getByRole('heading', { name: 'Programs', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('The work you deliver, and its public profile.')).toBeInTheDocument();
    expect(screen.getByText('Rosters updated this morning')).toBeInTheDocument();
    expect(screen.getByTestId('programs-phil-sentence')).toHaveTextContent(
      '57 people were served in the last 30 days across 4 programs.',
    );
    expect(screen.getByRole('heading', { name: 'People enrolled' })).toBeInTheDocument();
    expect(screen.getByText('Active count not available yet.')).toBeInTheDocument();
    expect(screen.getByText('Community Food Pantry')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sheet()).toHaveAttribute('data-open', 'false');

    fireEvent.click(screen.getByTestId('programs-new-btn'));
    expect(sheet()).toHaveAttribute('data-open', 'true');
    expect(sheet()).toHaveAttribute('data-mode', 'create');
  });

  it('summarizes real enrolled counts when available and guides import when 0 programs exist', async () => {
    workspace.pageOverrides = {
      activeEnrollment: { total: 622, byProgram: { 'prog-youth': 312 } },
    };
    const enrolledView = await renderPage();
    expect(screen.getByTestId('programs-phil-sentence')).toHaveTextContent(
      '622 people are enrolled across 4 programs.',
    );
    enrolledView.unmount();

    workspace.pageOverrides = { programs: [], financials: {} };
    render(
      <MemoryRouter>
        <ProgramsCardPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: 'Programs', level: 1 })).toBeInTheDocument();
    expect(screen.getByTestId('programs-phil-sentence')).toHaveTextContent(
      'Add your programs or import from your Form 990 and website to track enrollment, funding, and outcomes.',
    );
  });

  it('switches into a dedicated custom workspace via ml-custom-workspace-changed and back to Programs', async () => {
    await renderPage();
    expect(screen.getByRole('heading', { name: 'Programs', level: 1 })).toBeInTheDocument();

    act(() => {
      window.localStorage.setItem(
        'ml_active_custom_workspace_v1',
        JSON.stringify({ id: 'food-pantry', label: 'Food Pantry' }),
      );
      window.dispatchEvent(
        new CustomEvent('ml-custom-workspace-changed', {
          detail: { id: 'food-pantry', label: 'Food Pantry' },
        }),
      );
    });

    expect(
      await screen.findByRole('heading', { name: 'Food Pantry', level: 1 }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Dedicated workspace for Food Pantry at Test Org.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Updated this morning')).toBeInTheDocument();
    expect(screen.getByTestId('programs-phil-sentence')).toHaveTextContent(
      'Starter cards matched to Food Pantry (participant demand, intake placement, and program budgets).',
    );
    expect(screen.getByTestId('custom-workspace-surface')).toHaveAttribute(
      'data-color-id',
      'emerald',
    );
    expect(screen.getByTestId('custom-workspace-surface')).toHaveAttribute(
      'data-icon-id',
      'pantry',
    );
    expect(screen.queryByTestId('programs-new-btn')).toBeNull();
    expect(await screen.findByRole('list', { name: 'Food Pantry cards' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'People enrolled' })).toBeInTheDocument();
    expect(screen.getByTestId('custom-ws-recommended-strip')).toBeInTheDocument();

    // Adding a recommended card from the strip places it onto the custom workspace grid and persists
    fireEvent.click(screen.getByTestId('custom-ws-rec-add-directory'));
    await waitFor(() =>
      expect(window.localStorage.getItem('ml_card_grid_v1:np-1:food-pantry:programs')).toBeTruthy(),
    );

    // Returning to standard Programs restores the Programs header, brief, and layout
    act(() => {
      window.localStorage.removeItem('ml_active_custom_workspace_v1');
      window.dispatchEvent(new CustomEvent('ml-custom-workspace-changed', { detail: null }));
    });
    expect(await screen.findByRole('heading', { name: 'Programs', level: 1 })).toBeInTheDocument();
    expect(await screen.findByRole('list', { name: 'Programs cards' })).toBeInTheDocument();
    expect(screen.getByTestId('programs-new-btn')).toBeInTheDocument();
  });

  it('draws, in seed order, a card for every seeded card the registry holds, its own among them', async () => {
    // Leadership is shown every card group in full, so no registered card is held back.
    workspace.userRole = 'owner';
    await renderPage();
    const seeded = seededCards();
    expect(seeded.map((card) => card.key)).toEqual(expect.arrayContaining(OWN));
    expect(titles()).toEqual(seeded.map((card) => card.title));
  });

  it("opens the card one of today's tab ids names, keeps the address on the card, and stays closed after", async () => {
    await renderPage('/?tab=programs:enrolled');
    const expanded = await screen.findByTestId('expanded-stencil-card');
    expect(expanded).toHaveAccessibleName('People enrolled, expanded');
    expect(url()).toBe('tab=programs&card=enrolled');
    escape();
    await waitFor(() => expect(screen.queryByTestId('expanded-stencil-card')).toBeNull());
    expect(url()).toBe('tab=programs');
  });

  it('opens a grounded Program Brief in the Side Portal when Ask Phil about this is clicked', async () => {
    await renderPage('/?card=enrolled');
    const surface = await screen.findByTestId('expanded-stencil-layer');
    fireEvent.click(within(surface).getByRole('button', { name: /Ask Phil about this/i }));
    expect(workspace.openSidePortal).toHaveBeenCalledWith({
      action: 'open',
      tab: 'live_draft',
      liveDraft: expect.objectContaining({
        kind: 'donor_brief',
        artifactKind: 'program-story',
        domainLabel: 'Programs',
        accentHex: '#0d9488',
        bodyLabel: 'Program Brief',
      }),
    });
    await waitFor(() => expect(screen.queryByTestId('expanded-stencil-layer')).toBeNull());
  });

  it('opens the card the route names, and lands on the page for a card not built yet', async () => {
    const { unmount } = await renderPage('/', 'programs:directory');
    expect(await screen.findByTestId('expanded-stencil-card')).toHaveAccessibleName(
      'Programs, expanded',
    );
    expect(url()).toBe('card=directory');
    unmount();

    // The spreadsheet import now opens Sign-ups to place, once that card is registered.
    const { modules } = programsCardRegistry();
    const intake = modules.get('intake');
    const imported = await renderPage('/?tab=programs:import', 'programs:import');
    if (intake) {
      expect(await screen.findByTestId('expanded-stencil-card')).toHaveAccessibleName(
        `${intake.card.title}, expanded`,
      );
      expect(url()).toBe('tab=programs&card=intake');
    } else {
      expect(screen.queryByTestId('expanded-stencil-card')).toBeNull();
    }
    imported.unmount();

    const unbuilt = TAB_IDS.find((id) => !modules.has(cardForTabId(id) ?? ''));
    if (!unbuilt) return;
    await renderPage(`/?tab=programs:${unbuilt}`, `programs:${unbuilt}`);
    expect(screen.queryByTestId('expanded-stencil-card')).toBeNull();
    expect(url()).toBe(`tab=programs%3A${unbuilt}`);
  });

  it('opens the program sheet from an expanded door and from a Phil handoff', async () => {
    await renderPage('/?card=directory');
    const expanded = await screen.findByTestId('expanded-stencil-card');
    fireEvent.click(within(expanded).getByRole('button', { name: /New program/i }));
    expect(sheet()).toHaveAttribute('data-open', 'true');
    expect(sheet()).toHaveAttribute('data-mode', 'create');

    fireEvent(
      window,
      new CustomEvent('phil-ui-action', {
        detail: {
          action: {
            type: 'open_creation_flow',
            entityKind: 'program',
            prefill: { name: 'Phil Seeded' },
          },
        },
      }),
    );
    expect(sheet()).toHaveAttribute('data-name', 'Phil Seeded');
  });

  it('shows nothing of the page to a person who is not on the team, as the tab page does', async () => {
    workspace.showPremiumModuleExplainer = true;
    render(
      <MemoryRouter>
        <ProgramsCardPage />
      </MemoryRouter>,
    );
    expect(screen.getByText('Sign in to open Programs.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'People enrolled' })).toBeNull();
  });
});
