import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { i18n } from '@/i18n';
import type { AgentTaskRecord } from '@features/agent-tasks';

const reads = vi.hoisted(() => ({
  ledger: vi.fn(),
  workspace: vi.fn(),
  none: () => Promise.resolve({ data: [], error: null }),
}));

// The reads are the network seam; the provider, the faces and the grid stay real.
vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  listMemberTasksAssignedToMe: reads.none,
  orgActivityApi: { listOrgActivity: () => Promise.resolve({ data: { rows: [] }, error: null }) },
  grantsApi: { listApplicationsEnriched: reads.none },
  financialsApi: { listInvoices: reads.none },
  listDonorPledges: reads.none,
  eventsApi: { listUpcomingForInbox: reads.none },
}));
vi.mock('@features/agent-tasks', () => ({
  useAgentTaskLedger: reads.ledger,
  workspaceLabelForTab: (tab: string) => tab,
  TasksSurface: () => <div data-testid="tasks-surface" />,
}));
vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: reads.workspace }));
// The saved table is not read in a test; the page keeps its layout on this device.
vi.mock('@features/widgets', async (importOriginal) => {
  const widgets = await importOriginal<typeof import('@features/widgets')>();
  return { ...widgets, createSavedCardLayoutStore: () => widgets.createLocalCardLayoutStore() };
});

import type { LayoutSeed } from '@features/widgets';
import { HomeCardPage } from './HomeCardPage';
import type { HomeCardPageProps } from './HomeCardPage';
import { HOME_SEEDS, homeCardRegistry } from './homeCardRegistry';

/** Home's own two cards, which every viewer sees in full. */
const OWN = ['Waiting on you, everywhere', 'What Phil ran'];
const keyOf = (seed: LayoutSeed) => (typeof seed === 'string' ? seed : seed.key);
/** The titles the page draws by default for a person who sees every card, in seed order. */
const seededTitles = () =>
  HOME_SEEDS.map(keyOf).flatMap((key) => {
    const card = homeCardRegistry.catalog.get(key);
    return card ? [card.title] : [];
  });

const NOW = new Date(2026, 10, 10, 9, 0);
const DRAFT = {
  id: 'work_item:w1',
  title: 'Send the HEAR Center quote',
  workspaceTabId: 'grants',
  createdAt: '2026-11-08T10:00:00Z',
  canDecide: true,
} as AgentTaskRecord;
const setActiveTab = vi.fn();

function Page(props: Partial<HomeCardPageProps>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrap = (children: ReactNode) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return wrap(
    <HomeCardPage
      nonprofitId="np-1"
      userId="u-1"
      setActiveTab={setActiveTab}
      viewerRole="founder"
      routeTabId="home"
      firstName="Dishant"
      formattedDate="TUESDAY, NOVEMBER 10"
      now={NOW}
      {...props}
    />,
  );
}

/** Renders and lets the lazy grid, the store and the reads answer. */
async function renderPage(props: Partial<HomeCardPageProps> = {}) {
  const view = render(<Page {...props} />);
  await screen.findByRole('heading', { name: 'Waiting on you, everywhere' });
  await act(() => Promise.resolve());
  return view;
}

/** The card titles on the grid, in order. The frame draws each as an h2. */
const titles = () =>
  within(screen.getByRole('list', { name: 'Home cards' }))
    .getAllByRole('heading', { level: 2 })
    .map((heading) => heading.textContent);

beforeEach(async () => {
  await i18n.changeLanguage('en');
  setActiveTab.mockReset();
  resetOverlayRuntime();
  window.localStorage.clear();
  reads.workspace.mockReturnValue({ isAdminOrFounder: true });
  reads.ledger.mockReturnValue({
    needsApproval: [DRAFT],
    running: [],
    recent: [],
    loading: false,
    error: false,
    refetch: vi.fn(),
  });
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

describe('HomeCardPage', () => {
  it('draws the unified v8 header, Connect your tools button, greeting brief, and Home cards', async () => {
    await renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument();
    expect(
      screen.queryByText('What needs you today, from every page of the workspace.'),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Updated just now')).toBeInTheDocument();
    const sentence = await screen.findByTestId('home-phil-sentence');
    expect(sentence).toHaveTextContent(
      'Morning, Dishant. You have 1 Phil draft to decide. Nothing is due this week.',
    );
    expect(sentence.querySelector('[data-brief="greeting"]')).toHaveTextContent(
      'Morning, Dishant.',
    );
    expect(sentence.querySelector('[data-brief="lede"]')).toHaveTextContent(
      'You have 1 Phil draft to decide.',
    );
    expect(titles()).toEqual(seededTitles());
    expect(titles()).toEqual(expect.arrayContaining(OWN));
    const waiting = screen.getByRole('article', { name: 'Waiting on you, everywhere' });
    expect(waiting).toHaveTextContent('Send the HEAR Center quote');
    expect(waiting).toHaveTextContent('waiting on you');
    expect(screen.queryByRole('dialog')).toBeNull();

    const onOpenTools = vi.fn();
    window.addEventListener('ml-open-connect-tools-modal', onOpenTools);
    const connectBtn = screen.getByTestId('home-connect-tools-btn');
    const arrangeBtn = screen.getByTestId('grid-arrange');
    expect(screen.queryByTestId('workspace-top-left-action')).toBeNull();
    expect(connectBtn.parentElement).toBe(arrangeBtn.parentElement);
    expect(connectBtn.nextElementSibling).toBe(arrangeBtn);
    fireEvent.click(connectBtn);
    expect(onOpenTools).toHaveBeenCalledTimes(1);
    window.removeEventListener('ml-open-connect-tools-modal', onOpenTools);

    act(() => {
      window.localStorage.setItem(
        'ml_connected_tools_v1',
        JSON.stringify(['plaid', 'quickbooks', 'submittable', 'zeffy', 'bloomerang']),
      );
      window.dispatchEvent(new CustomEvent('ml-connected-tools-updated'));
    });
    expect(screen.queryByTestId('home-connect-tools-btn')).toBeNull();
  });

  it('shows the warm fallback brief while the page reads are still loading', async () => {
    reads.ledger.mockReturnValue({
      needsApproval: [],
      running: [],
      recent: [],
      loading: true,
      error: false,
      refetch: vi.fn(),
    });
    const pending = new Promise<{ data: never[]; error: null }>(() => {});
    vi.spyOn(reads, 'none').mockImplementation(() => pending);
    render(<Page />);
    expect(await screen.findByTestId('home-phil-sentence')).toHaveTextContent(
      'Morning, Dishant. Here is what is moving across your workspace today.',
    );
  });

  it('shows a volunteer both cards in full, with What Phil ran view-only', async () => {
    reads.workspace.mockReturnValue({ isAdminOrFounder: false });
    reads.ledger.mockReturnValue({
      ...reads.ledger(),
      needsApproval: [{ ...DRAFT, canDecide: false, canRedraft: false }],
    });
    await renderPage({ viewerRole: 'volunteer' });
    // Cards from other pages may be hidden from a volunteer; Home's own two never are.
    expect(titles().filter((title) => OWN.includes(title))).toEqual(OWN);
    expect(screen.getByText(/View only. Leadership can act on this./)).toBeInTheDocument();
    const waiting = screen.getByRole('article', { name: 'Waiting on you, everywhere' });
    expect(waiting).toHaveTextContent('Nothing is waiting on you.');
    expect(waiting).toHaveTextContent('Leadership decides 1 Phil draft. You can read it.');
  });

  it('opens the card a home:<card> address names and closes back to home', async () => {
    await renderPage({ routeTabId: 'home:phil', expandedStencil: true });
    const expanded = await screen.findByTestId('expanded-stencil-card');
    expect(within(expanded).getByText('What Phil ran')).toBeInTheDocument();
    expect(within(expanded).getByTestId('expanded-graph-explorer')).toBeInTheDocument();
    // Closing goes back through the shell address; the overlay leaves on its own time.
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(setActiveTab).toHaveBeenCalledWith('home');
  });

  it('opens a card through the shell address so the link can be shared, on the legacy ids too', async () => {
    const { rerender } = await renderPage({ routeTabId: 'overview', expandedStencil: true });
    expect(screen.queryByTestId('expanded-stencil-card')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open Waiting on you, everywhere' }));
    expect(setActiveTab).toHaveBeenCalledWith('home:waiting');
    const expanded = await screen.findByTestId('expanded-stencil-card');
    expect(within(expanded).getByTestId('expanded-action-queue')).toBeInTheDocument();
    expect(within(expanded).getByRole('button', { name: 'Teammate tasks' })).toBeInTheDocument();

    // The address the shell then sends keeps the same card open, and a new one changes it.
    rerender(<Page routeTabId="home:waiting" expandedStencil />);
    expect(screen.getByTestId('expanded-stencil-card')).toBeInTheDocument();
    rerender(<Page routeTabId="home:phil" expandedStencil />);
    expect(
      within(screen.getByTestId('expanded-stencil-card')).getByText('What Phil ran'),
    ).toBeInTheDocument();
  });
});
