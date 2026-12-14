import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { ToastProvider } from '@components/ui/Toast';
import { OPEN_SIDE_PORTAL_EVENT, type OpenSidePortalDetail } from '@features/phil';
import { createLocalCardLayoutStore } from '@features/widgets';
import {
  COMPLIANCE_CARD_MODULES,
  ComplianceCardPage,
  askPhilAboutComplianceCard,
} from './ComplianceCardPage';
import { compliancePageFixture } from './data/compliancePageFixture';
import type { CompliancePageData } from './data/compliancePageData';

const setDashboardTabMock = vi.fn();

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({
    nonprofit: { id: 'org-fixture', name: 'Harbor Civic Arts' },
    canManageOrganizationSettings: true,
    isOwner: true,
  }),
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    userRole: 'owner',
    isDemoMode: false,
    isWorkspaceReadOnly: false,
    orgRecordModelV2Enabled: true,
    setDashboardTab: setDashboardTabMock,
  }),
}));

vi.mock('../compliance/useCompliancePosture', () => ({
  useCompliancePosture: () => ({
    posture: null,
    loading: false,
    unreadableSources: [],
    attest: vi.fn().mockResolvedValue({ error: null }),
    attesting: null,
    refresh: vi.fn(),
  }),
}));

function SearchReadout() {
  const location = useLocation();
  return <output data-testid="router-search">{location.search}</output>;
}

function renderCardPage(
  options: {
    url?: string;
    routeTabId?: string | null;
    data?: CompliancePageData;
  } = {},
) {
  const data = options.data ?? compliancePageFixture();
  const store = createLocalCardLayoutStore();
  return render(
    <MemoryRouter initialEntries={[options.url ?? '/?tab=verification']}>
      <ToastProvider>
        <ComplianceCardPage
          routeTabId={options.routeTabId}
          orgName="Harbor Civic Arts"
          store={store}
          data={data}
        />
        <SearchReadout />
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});

describe('ComplianceCardPage', () => {
  it('renders all five V8 Compliance cards on verification teal chrome and hides Organization record when gated off', async () => {
    const view = renderCardPage();

    const page = await screen.findByTestId('compliance-card-page');
    await screen.findByRole('button', { name: 'Arrange' });
    expect(page.querySelector('[data-page="verification"]')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'Compliance' })).toBeInTheDocument();
    expect(screen.getByText('Obligations checked')).toBeInTheDocument();
    expect(screen.getByTestId('compliance-phil-brief')).toHaveTextContent(
      '6 of 11 obligations met',
    );

    expect(screen.getByRole('heading', { name: 'Obligations' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Verification' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Go live' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Where you operate' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Organization record' })).toBeInTheDocument();
    expect(screen.getByText('United States (federal) and California')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: '4 of 5 done' })).toBeInTheDocument();
    expect(page.textContent).not.toMatch(/US-FED|US-CA/);

    view.unmount();
    renderCardPage({ data: compliancePageFixture({ orgRecordVisible: false }) });
    await screen.findByRole('button', { name: 'Arrange' });
    expect(screen.queryByRole('heading', { name: 'Organization record' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Obligations' })).toBeInTheDocument();
  });

  it('handles failed and unrecorded reads honestly without faking zeros', async () => {
    const data = compliancePageFixture({
      orgVerified: true,
      nonprofit: { id: 'org-fixture', name: 'Harbor Civic Arts' },
      reads: {
        obligations: { state: 'ready', error: null },
        listing: { state: 'failed', error: 'Could not check the public listing.' },
        orgRecord: { state: 'ready', error: null },
      },
    });
    renderCardPage({ data });

    await screen.findByRole('button', { name: 'Arrange' });
    expect(screen.getByText('Listing check failed')).toBeInTheDocument();
    expect(screen.queryByText('0 of 2 gates live')).not.toBeInTheDocument();
    expect(screen.getByText('Country and state are unrecorded.')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: '4 of 5 done' })).toBeInTheDocument();
    expect(screen.getByText('Confirm')).toBeInTheDocument();
  });

  it('deep-links into Obligations sub-tabs, switches domain lenses, and normalizes tab on close', async () => {
    renderCardPage({ url: '/?tab=verification:restricted-funds' });

    const layer = await screen.findByTestId('expanded-stencil-layer');
    expect(within(layer).getByTestId('expanded-graph-explorer')).toBeInTheDocument();
    const restrictedChip = within(layer).getByRole('button', { name: 'Restricted funds' });
    const governanceChip = within(layer).getByRole('button', { name: 'Governance' });
    expect(restrictedChip).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(governanceChip);
    expect(governanceChip).toHaveAttribute('aria-pressed', 'true');

    const closeBtn = within(layer).getByRole('button', { name: /Collapse Obligations/i });
    fireEvent.click(closeBtn);
    await waitFor(() => {
      expect(screen.getByTestId('router-search')).toHaveTextContent('?tab=verification');
    });
  });

  it('opens Verification expanded dossier and Organization record with settings navigation', async () => {
    renderCardPage();

    const openVerification = await screen.findByRole('button', { name: 'Open Verification' });
    fireEvent.click(openVerification);
    const verLayer = await screen.findByTestId('expanded-stencil-layer');
    expect(within(verLayer).getByTestId('expanded-dossier-split')).toBeInTheDocument();
    expect(within(verLayer).getByText('ana@example.org')).toBeInTheDocument();

    fireEvent.click(within(verLayer).getByRole('button', { name: /Collapse Verification/i }));
    await waitFor(() =>
      expect(screen.queryByTestId('expanded-stencil-layer')).not.toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Organization record' }));
    const orgLayer = await screen.findByTestId('expanded-stencil-layer');
    expect(within(orgLayer).getByTestId('expanded-dossier-split')).toBeInTheDocument();
    fireEvent.click(within(orgLayer).getByRole('button', { name: 'Open org profile' }));
    expect(setDashboardTabMock).toHaveBeenCalledWith('settings:org-profile');
  });

  it('enters live Arrange mode and resizes Compliance cards across presets', async () => {
    renderCardPage();

    const arrangeBtn = await screen.findByRole('button', { name: 'Arrange' });
    fireEvent.click(arrangeBtn);
    expect(screen.getByRole('button', { name: 'Done' })).toHaveAttribute('aria-pressed', 'true');

    const resizeCorner = screen.getByRole('button', {
      name: /Change the size of Obligations, now 4 by 2/i,
    });
    fireEvent.click(resizeCorner);
    expect(
      screen.getByRole('button', { name: /Change the size of Obligations, now 1 by 1/i }),
    ).toBeInTheDocument();
  });

  it('dispatches both open-phil and a grounded Side Portal Compliance Brief when asking Phil about a card', () => {
    const philEvents: CustomEvent[] = [];
    const portalEvents: OpenSidePortalDetail[] = [];
    const onPhil = (e: Event) => philEvents.push(e as CustomEvent);
    const onPortal = (e: Event) =>
      portalEvents.push((e as CustomEvent<OpenSidePortalDetail>).detail);

    window.addEventListener('open-phil', onPhil);
    window.addEventListener(OPEN_SIDE_PORTAL_EVENT, onPortal);

    const obligationsCard = COMPLIANCE_CARD_MODULES.find((m) => m.card.key === 'obligations')!;
    askPhilAboutComplianceCard(obligationsCard, 'Harbor Civic Arts');

    window.removeEventListener('open-phil', onPhil);
    window.removeEventListener(OPEN_SIDE_PORTAL_EVENT, onPortal);

    expect(philEvents).toHaveLength(1);
    expect(philEvents[0]?.detail).toEqual({
      prompt: 'What is on record for Obligations in Compliance, and what needs our attention?',
    });
    expect(portalEvents).toHaveLength(1);
    expect(portalEvents[0]).toMatchObject({
      action: 'open',
      tab: 'live_draft',
      liveDraft: {
        kind: 'donor_brief',
        artifactKind: 'compliance-packet',
        domainLabel: 'Compliance',
        accentHex: '#0f766e',
      },
    });
  });
});
