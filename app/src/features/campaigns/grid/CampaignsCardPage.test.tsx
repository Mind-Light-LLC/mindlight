import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useSearchParams } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';

const state = vi.hoisted(() => ({
  showPremiumModuleExplainer: false,
  userRole: 'admin' as string | null,
  handleNewCampaign: vi.fn(),
  openSidePortal: vi.fn(),
  pageOverrides: {} as Record<string, unknown>,
}));

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({
    nonprofit: { id: 'np-1', name: 'Harbor Stage', plan_type: 'pro' },
    team: [],
  }),
}));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    isDemoMode: false,
    showPremiumModuleExplainer: state.showPremiumModuleExplainer,
    userRole: state.userRole,
  }),
}));
vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));
vi.mock('@hooks/useResourceLimit', () => ({
  useResourceLimit: () => ({ canCreate: true, isAtLimit: false, maxCount: 10, isUnlimited: true }),
}));
vi.mock('@hooks/useStripeCheckout', () => ({
  useStripeCheckout: () => ({ redirectToCheckout: vi.fn() }),
}));
vi.mock('@features/phil', () => ({
  OPEN_SIDE_PORTAL_EVENT: 'ml-open-side-portal',
  PHIL_UI_ACTION_EVENT: 'phil-ui-action',
  consumePhilUiActionHandoff: () => null,
  openSidePortal: state.openSidePortal,
  workspaceAccentVars: () => ({
    '--ml-workspace-accent': '#2563EB',
    '--ml-workspace-accent-ink': '#2563EB',
  }),
}));
vi.mock('@components/ui/ModuleAccessPrompt', () => ({
  default: () => <div data-testid="campaigns-access-prompt">Sign in to open Campaigns.</div>,
}));
vi.mock('../hooks/useCampaignsLogic', () => ({
  useCampaignsLogic: () => ({
    campaigns: [{ id: 'camp-stage', name: 'Stage Door', goal: 1_200_000, status: 'active' }],
    loading: false,
    error: null,
    selectedCampaign: null,
    setSelectedCampaign: vi.fn(),
    modalOpen: false,
    setModalOpen: vi.fn(),
    editingCampaign: null,
    setEditingCampaign: vi.fn(),
    handleSaveCampaign: vi.fn(),
    handleEdit: vi.fn(),
    handleViewGrants: vi.fn(),
    handleArchive: vi.fn(),
    handleDelete: vi.fn(),
    handleNewCampaign: state.handleNewCampaign,
    userPermissions: {
      canCreateCampaigns: true,
      canEditCampaigns: true,
      canArchiveCampaigns: true,
      canDeleteCampaigns: true,
    },
  }),
}));
vi.mock('../blueprint/CampaignBlueprintSheet', () => ({ CampaignBlueprintSheet: () => null }));
vi.mock('../document-editor/CampaignDocumentEditor', () => ({ default: () => null }));
vi.mock('../components/CampaignsOverviewSection', () => ({
  CampaignsOverviewSection: (props: { onCreateCampaign?: () => void }) => (
    <div data-testid="body-overview">
      Overview body
      {props.onCreateCampaign ? (
        <button
          type="button"
          data-testid="overview-create-campaign-btn"
          onClick={props.onCreateCampaign}
        >
          Create Campaign
        </button>
      ) : null}
    </div>
  ),
}));
vi.mock('../CaseBuilder', () => ({
  default: () => <div data-testid="body-case">Case builder body</div>,
}));
vi.mock('../QuietPhaseDashboard', () => ({
  default: () => <div data-testid="body-quiet-phase">Quiet phase body</div>,
}));
vi.mock('../components/CampaignsTimelinePanel', () => ({
  CampaignsTimelinePanel: () => <div data-testid="body-timeline">Timeline body</div>,
}));
vi.mock('./data/CampaignsPageDataProvider', async () => {
  const actual = await vi.importActual<typeof import('./data/CampaignsPageDataProvider')>(
    './data/CampaignsPageDataProvider',
  );
  const { campaignsPageFixture } = await import('./data/campaignsPageData');
  const CampaignsPageDataProvider = ({ children }: { children: ReactNode }) => (
    <actual.CampaignsPageDataValue value={campaignsPageFixture(state.pageOverrides as never)}>
      {children}
    </actual.CampaignsPageDataValue>
  );
  return { ...actual, CampaignsPageDataProvider };
});

import { createLocalCardLayoutStore, type CardLayoutStore } from '@features/widgets';
import CampaignsCardPage, {
  CAMPAIGNS_CARD_MODULES,
  campaignsCardRegistry,
} from './CampaignsCardPage';
import { readOf } from './data/campaignsPageData';

const NOW = new Date('2026-11-18T12:00:00Z');
let store: CardLayoutStore;

function UrlProbe() {
  const [params] = useSearchParams();
  return <div data-testid="url">{params.toString()}</div>;
}

async function renderPage(
  url = '/',
  routeTabId: string | null = null,
  customStore?: CardLayoutStore,
) {
  const view = render(
    <MemoryRouter initialEntries={[url]}>
      <UrlProbe />
      <CampaignsCardPage
        setActiveTab={vi.fn()}
        routeTabId={routeTabId}
        store={customStore ?? store}
        now={NOW}
      />
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: 'Campaigns', level: 1 });
  await act(() => Promise.resolve());
  return view;
}

describe('CampaignsCardPage', () => {
  beforeEach(() => {
    state.showPremiumModuleExplainer = false;
    state.userRole = 'admin';
    state.pageOverrides = {};
    state.handleNewCampaign.mockClear();
    state.openSidePortal.mockClear();
    resetOverlayRuntime();
    window.localStorage.clear();
    store = createLocalCardLayoutStore();
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => 1000);
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    resetOverlayRuntime();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('draws the Campaigns v8 card page on data-page="campaigns" with freshness pill, + New campaign, and live Arrange', async () => {
    expect(campaignsCardRegistry().page).toBe('campaigns');
    const view = render(
      <MemoryRouter initialEntries={['/']}>
        <CampaignsCardPage setActiveTab={vi.fn()} now={NOW} />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { name: 'Campaigns', level: 1 });
    await act(() => Promise.resolve());

    const host = screen.getByTestId('campaigns-card-page');
    const pageRoot = host.querySelector('[data-page="campaigns"]');
    expect(pageRoot).not.toBeNull();
    expect(screen.getByText('Campaigns synced')).toBeInTheDocument();
    expect(screen.getByTestId('campaigns-brief')).toHaveTextContent(
      'Stage Door: $412,000 of $1,200,000. 34% of goal from 30 gifts and 3 pledges.',
    );
    const titles = screen.getAllByRole('article').map((a) => a.querySelector('h2')?.textContent);
    expect(titles).toEqual(CAMPAIGNS_CARD_MODULES.map((m) => m.card.title));

    const newBtn = screen.getByTestId('campaigns-new-btn');
    expect(newBtn).toHaveTextContent('New campaign');
    fireEvent.click(newBtn);
    expect(state.handleNewCampaign).toHaveBeenCalledTimes(1);

    const arrangeBtn = screen.getByTestId('grid-arrange');
    expect(arrangeBtn).toHaveTextContent('Arrange');
    expect(pageRoot).not.toHaveAttribute('data-v8-arranging');

    fireEvent.click(arrangeBtn);
    await waitFor(() => expect(screen.getByTestId('grid-arrange')).toHaveTextContent('Done'));
    expect(pageRoot).toHaveAttribute('data-v8-arranging', 'true');

    fireEvent.click(screen.getByTestId('grid-arrange'));
    await waitFor(() => expect(screen.getByTestId('grid-arrange')).toHaveTextContent('Arrange'));
    expect(pageRoot).not.toHaveAttribute('data-v8-arranging');
    view.unmount();
  });

  it('opens a card pop-up with its expanded stencil body and supports Ask Phil', async () => {
    await renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Open Case builder' }));
    const surface = within(await screen.findByTestId('expanded-stencil-layer'));
    expect(surface.getByTestId('expanded-creator-studio')).toBeInTheDocument();

    const asked = vi.fn();
    window.addEventListener('open-phil', asked);
    try {
      fireEvent.click(surface.getByRole('button', { name: /Ask Phil about this/ }));
      expect((asked.mock.calls[0]?.[0] as CustomEvent<{ prompt: string }>).detail.prompt).toContain(
        'Case builder',
      );
      expect(state.openSidePortal).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'open',
          tab: 'live_draft',
          liveDraft: expect.objectContaining({
            kind: 'donor_brief',
            artifactKind: 'campaign-case',
            domainLabel: 'Campaigns',
            accentHex: '#2563eb',
            title: 'Stage Door · Case builder Brief',
          }),
        }),
      );
    } finally {
      window.removeEventListener('open-phil', asked);
    }
  });

  it('deep-links legacy tab ids and ?card= onto the matching pop-up and stays closed after Escape', async () => {
    const first = await renderPage('/?tab=campaigns:timeline');
    const surface = await screen.findByTestId('expanded-stencil-layer');
    expect(within(surface).getByTestId('expanded-graph-explorer')).toBeInTheDocument();
    expect(screen.getByTestId('url')).toHaveTextContent('tab=campaigns&card=timeline');

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('expanded-stencil-layer')).toBeNull());
    expect(screen.getByTestId('url')).toHaveTextContent('tab=campaigns');
    first.unmount();

    await renderPage('/', 'campaigns:quiet-phase');
    const quietSurface = await screen.findByTestId('expanded-stencil-layer');
    expect(within(quietSurface).getByTestId('expanded-action-queue')).toBeInTheDocument();
    expect(screen.getByTestId('url')).toHaveTextContent('card=quiet-phase');
  });

  it('renders honest error states and respects ModuleAccessPrompt', async () => {
    const retry = vi.fn();
    state.pageOverrides = {
      retry,
      campaign: null,
      campaigns: [],
      reads: {
        campaigns: readOf(false, 'Offline'),
        pledges: readOf(false, null),
        giftTotals: readOf(false, null),
      },
    };
    const failedView = await renderPage();
    expect(screen.getByTestId('campaigns-brief')).toHaveTextContent(
      'Your campaigns could not load right now.',
    );
    expect(
      screen.getByText('Raised toward goal could not load. Nothing was changed.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Try again' })[0]);
    expect(retry).toHaveBeenCalledTimes(1);
    failedView.unmount();

    state.showPremiumModuleExplainer = true;
    render(
      <MemoryRouter>
        <CampaignsCardPage />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('campaigns-access-prompt')).toBeInTheDocument();
    expect(screen.queryByTestId('campaigns-card-page')).toBeNull();
  });

  it('closes the open card popup before opening the campaign creator', async () => {
    await renderPage('/?tab=campaigns&card=raised');
    const surface = await screen.findByTestId('expanded-stencil-layer');
    expect(within(surface).getByTestId('expanded-graph-explorer')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('campaigns-new-btn'));
    expect(state.handleNewCampaign).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId('expanded-stencil-layer')).toBeNull());
  });
});
