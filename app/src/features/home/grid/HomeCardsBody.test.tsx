import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { i18n } from '@/i18n';
import type { AgentTaskRecord } from '@features/agent-tasks';
import { OPEN_SIDE_PORTAL_EVENT, type OpenSidePortalDetail } from '@features/phil';

const reads = vi.hoisted(() => ({
  ledger: vi.fn(),
  workspace: vi.fn(),
  none: () => Promise.resolve({ data: [], error: null }),
}));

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
vi.mock('@features/widgets', async (importOriginal) => {
  const widgets = await importOriginal<typeof import('@features/widgets')>();
  return { ...widgets, createSavedCardLayoutStore: () => widgets.createLocalCardLayoutStore() };
});

import HomeCardsBody from './HomeCardsBody';

const NOW = new Date(2026, 10, 10, 9, 0);
const DRAFT = {
  id: 'work_item:w1',
  title: 'Send the HEAR Center quote',
  workspaceTabId: 'grants',
  createdAt: '2026-11-08T10:00:00Z',
  canDecide: true,
} as AgentTaskRecord;

describe('HomeCardsBody', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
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

  it('opens a grounded Home Executive Brief in Side Portal when clicking Ask Phil about this', async () => {
    const setActiveTab = vi.fn();
    const portalEvents: OpenSidePortalDetail[] = [];
    const onPortal = (e: Event) =>
      portalEvents.push((e as CustomEvent<OpenSidePortalDetail>).detail);
    window.addEventListener(OPEN_SIDE_PORTAL_EVENT, onPortal);

    try {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={client}>
          <HomeCardsBody
            nonprofitId="np-1"
            userId="u-1"
            setActiveTab={setActiveTab}
            viewerRole="founder"
            routeTabId="home:waiting"
            firstName="Dishant"
            formattedDate="TUESDAY, NOVEMBER 10"
            now={NOW}
          />
        </QueryClientProvider>,
      );

      const surface = await screen.findByTestId('expanded-stencil-layer');
      await act(() => Promise.resolve());

      const askPhilBtn = within(surface).getByRole('button', { name: /Ask Phil about this/i });
      fireEvent.click(askPhilBtn);

      expect(portalEvents).toHaveLength(1);
      expect(portalEvents[0]).toMatchObject({
        action: 'open',
        tab: 'live_draft',
        liveDraft: expect.objectContaining({
          kind: 'donor_brief',
          artifactKind: 'workspace-draft',
          bodyLabel: 'Home Executive Brief',
          domainLabel: 'Home',
          accentHex: '#52525b',
        }),
      });
      expect(setActiveTab).toHaveBeenCalledWith('home');
    } finally {
      window.removeEventListener(OPEN_SIDE_PORTAL_EVENT, onPortal);
    }
  });
});
