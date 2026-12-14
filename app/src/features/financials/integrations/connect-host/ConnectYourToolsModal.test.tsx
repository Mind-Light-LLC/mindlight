import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import type { ConnectorReadinessEntry } from '@api/domains/integrations';
import { PHIL_LAUNCH_VAULT_LOGIN_EVENT } from '@features/phil';
import {
  ConnectYourToolsModal,
  CONNECTED_TOOLS_STORAGE_KEY,
  CONNECTED_TOOLS_UPDATED_EVENT,
  OPEN_CONNECT_TOOLS_MODAL_EVENT,
  type ConnectedToolsUpdatedDetail,
} from './ConnectYourToolsModal';
import { PhilConnectHost } from './PhilConnectHost';

const mocks = vi.hoisted(() => ({
  getConnectorReadiness: vi.fn(),
  syncConnector: vi.fn(),
  setConnectorCustody: vi.fn(),
  getConnectorVaultSummary: vi.fn(),
  testConnector: vi.fn(),
  disconnectWithOptions: vi.fn(),
}));
vi.mock('@api', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    integrationsApi: {
      ...(actual.integrationsApi as object),
      getConnectorReadiness: mocks.getConnectorReadiness,
      syncConnector: mocks.syncConnector,
      setConnectorCustody: mocks.setConnectorCustody,
    },
  };
});
vi.mock('@api/domains/connectorVaultApi', () => ({
  connectorVaultApi: {
    getConnectorVaultSummary: mocks.getConnectorVaultSummary,
    testConnector: mocks.testConnector,
    disconnectWithOptions: mocks.disconnectWithOptions,
  },
}));
const { getConnectorReadiness, syncConnector, getConnectorVaultSummary } = mocks;
const { testConnector, disconnectWithOptions } = mocks;
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }),
}));
vi.mock('@components/ui/AlertDialog', () => ({ useAlertDialog: () => vi.fn() }));
vi.mock('../PlaidLink', () => ({
  default: () => <div data-testid="plaid-link" />,
}));
vi.mock('../LGLConnect', () => ({ default: () => <div data-testid="lgl-connect" /> }));

const mkReady = (provider: string, p: Partial<ConnectorReadinessEntry> = {}) =>
  ({ provider, syncedCounts: {}, ...p }) as ConnectorReadinessEntry;

describe('ConnectYourToolsModal', () => {
  beforeEach(() => {
    window.localStorage.clear();
    getConnectorReadiness
      .mockReset()
      .mockResolvedValue({ connectors: [], byProvider: {}, source: 'edge' });
    syncConnector.mockReset().mockResolvedValue({ data: { queued: true }, error: null });
    getConnectorVaultSummary
      .mockReset()
      .mockResolvedValue({ airgapStatement: 'Server Vault airgap.', items: [] });
    testConnector.mockReset();
    disconnectWithOptions.mockReset();
    mocks.setConnectorCustody.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
  });

  it('opens when window receives ml-open-connect-tools-modal and ranks an empty record to bank and books', async () => {
    render(<PhilConnectHost nonprofitId="np_1" />);
    expect(screen.queryByTestId('connect-your-tools-modal')).toBeNull();

    act(() => {
      window.dispatchEvent(new CustomEvent(OPEN_CONNECT_TOOLS_MODAL_EVENT));
    });

    const modal = await screen.findByTestId('connect-your-tools-modal');
    expect(modal).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Connect your tools' })).toHaveAttribute(
      'data-glass-sheet-side',
      'right',
    );
    expect(
      screen.getByText('Phil reads them, fills in your workspace and keeps it in sync.'),
    ).toBeInTheDocument();

    const cardIds = Array.from(screen.getByTestId('connect-tools-grid').children).map((n) =>
      n.getAttribute('data-testid'),
    );
    expect(cardIds).toEqual(['connect-tool-card-plaid', 'connect-tool-card-quickbooks']);
    expect(screen.getByTestId('connect-tool-reason-plaid')).toHaveTextContent(
      'No bank is connected.',
    );
    expect(screen.getByTestId('connect-tools-filter-all').textContent ?? '').toMatch(
      /^Browse \d+ tools$/,
    );
    expect(screen.getByTestId('connect-tools-filter-all')).not.toHaveTextContent('80+');
    expect(screen.getByLabelText('Search integrations').getAttribute('placeholder') ?? '').toMatch(
      /^Browse \d+ integrations/,
    );

    expect(screen.getByTestId('connect-tool-card-plaid')).toHaveTextContent('Your bank');
    expect(screen.getByTestId('connect-tool-destination-plaid')).toHaveTextContent('To Finance');
    expect(screen.getByTestId('connect-tool-card-quickbooks')).toHaveTextContent('Accounting');
    expect(screen.getByTestId('connect-tool-destination-quickbooks')).toHaveTextContent(
      'To Finance',
    );
    expect(screen.queryByTestId('connect-all-tools-btn')).toBeNull();
    expect(screen.getByTestId('connect-tool-badge-plaid').querySelector('img')).not.toBeNull();
    expect(screen.getByTestId('connect-tools-footer-status')).toHaveTextContent(
      '0 connected · Read-only, auto-synced every 15 min',
    );
  });

  it('searches across the full CONNECTORS catalog by name, category, or workflow and filters by domain tabs', () => {
    render(<ConnectYourToolsModal isOpen={true} />);

    const searchInput = screen.getByLabelText('Search integrations');
    fireEvent.change(searchInput, { target: { value: 'Givebutter' } });
    expect(screen.getByTestId('connect-tool-card-givebutter-crm')).toBeInTheDocument();
    expect(screen.queryByTestId('connect-tool-card-quickbooks')).toBeNull();

    fireEvent.change(searchInput, { target: { value: 'Gusto' } });
    expect(screen.getByTestId('connect-tool-card-gusto')).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'Candid' } });
    expect(screen.getByTestId('connect-tool-card-candid')).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: '' } });
    fireEvent.click(screen.getByTestId('connect-tools-filter-Grants'));
    expect(screen.getByTestId('connect-tool-card-submittable')).toBeInTheDocument();
    expect(screen.getByTestId('connect-tool-card-instrumentl')).toBeInTheDocument();
    expect(screen.queryByTestId('connect-tool-card-quickbooks')).toBeNull();
  });

  it('hydrates real connected status, counts, Sync now, and Reconnect without touching localStorage', async () => {
    const bl = mkReady('bloomerang', {
      connected: true,
      status: 'connected',
      syncedCounts: { gifts: 389 },
    });
    const qb = mkReady('quickbooks', { status: 'error', reauthRequired: true });
    getConnectorReadiness.mockResolvedValue({
      connectors: [bl, qb],
      byProvider: { bloomerang: bl, quickbooks: qb },
      source: 'edge',
    });
    render(<ConnectYourToolsModal isOpen={true} nonprofitId="np_1" />);
    await waitFor(() =>
      expect(screen.getByTestId('connect-tools-footer-status')).toHaveTextContent('1 connected'),
    );
    expect(screen.getByTestId('connect-tool-synced-details-bloomerang')).toHaveTextContent('389');
    expect(screen.getByTestId('connect-tool-btn-quickbooks')).toHaveTextContent('Reconnect');
    expect(window.localStorage.getItem(CONNECTED_TOOLS_STORAGE_KEY)).toBeNull();
    const evtDetail: ConnectedToolsUpdatedDetail = { connected: ['bloomerang'] };
    expect([CONNECTED_TOOLS_UPDATED_EVENT, evtDetail.connected[0]]).toEqual([
      'ml-connected-tools-updated',
      'bloomerang',
    ]);
    fireEvent.click(screen.getByTestId('connect-tool-sync-btn-bloomerang'));
    await waitFor(() => expect(syncConnector).toHaveBeenCalled());
  });

  it('launches real Plaid/API-key flows and routes guided/blocked tools to open-phil or Vault', async () => {
    const host = render(<PhilConnectHost nonprofitId="np_1" />);
    act(() => void window.dispatchEvent(new CustomEvent(OPEN_CONNECT_TOOLS_MODAL_EVENT)));
    fireEvent.click(await screen.findByTestId('connect-tool-btn-plaid'));
    expect(await screen.findByTestId('plaid-link')).toBeInTheDocument();
    host.unmount();

    const qb = mkReady('quickbooks', { operationalMode: 'blocked' });
    getConnectorReadiness.mockResolvedValue({
      connectors: [qb],
      byProvider: { quickbooks: qb },
      source: 'edge',
    });
    const events: unknown[] = [];
    const push = (e: Event) => events.push((e as CustomEvent).detail);
    window.addEventListener('open-phil', push);
    window.addEventListener(PHIL_LAUNCH_VAULT_LOGIN_EVENT, push);

    render(<ConnectYourToolsModal isOpen={true} nonprofitId="np_1" />);
    const qbBtn = screen.getByTestId('connect-tool-btn-quickbooks');
    await waitFor(() => expect(qbBtn).toHaveTextContent('Connect with Phil'));
    fireEvent.click(qbBtn);
    fireEvent.change(screen.getByLabelText('Search integrations'), { target: { value: 'ADP' } });
    fireEvent.click(screen.getByTestId('connect-tool-portal-btn-adp'));
    expect(events).toEqual([
      expect.objectContaining({ modeKey: 'phil' }),
      expect.objectContaining({ providerKey: 'adp', domain: 'workforcenow.adp.com' }),
    ]);
    window.removeEventListener('open-phil', push);
    window.removeEventListener(PHIL_LAUNCH_VAULT_LOGIN_EVENT, push);
  });

  it('switches into Credential Vault inside the single GlassSheet without stacking modals', async () => {
    const bl = mkReady('bloomerang', {
      connected: true,
      status: 'connected',
      verificationState: 'verified',
    });
    getConnectorReadiness.mockResolvedValue({
      connectors: [bl],
      byProvider: { bloomerang: bl },
      source: 'edge',
    });
    render(<ConnectYourToolsModal isOpen={true} nonprofitId="np_1" />);
    fireEvent.click(await screen.findByTestId('connect-tool-vault-bloomerang'));
    expect(await screen.findByTestId('connector-vault-panel')).toBeInTheDocument();
    expect(getConnectorVaultSummary).toHaveBeenCalledWith('np_1', 'bloomerang');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('connector-vault-back-btn'));
    expect(screen.getByTestId('connect-tools-grid')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('connect-tools-open-vault-btn'));
    await waitFor(() => expect(getConnectorVaultSummary).toHaveBeenCalledWith('np_1', undefined));
    expect(screen.getByTestId('connector-vault-panel')).toBeInTheDocument();
  });

  it('launches Monday.com API-key connect directly and polls readiness every 2,500ms while porting', async () => {
    const host = render(<PhilConnectHost nonprofitId="np_1" />);
    act(() => void window.dispatchEvent(new CustomEvent(OPEN_CONNECT_TOOLS_MODAL_EVENT)));
    const searchInput = await screen.findByLabelText('Search integrations');
    fireEvent.change(searchInput, { target: { value: 'Monday' } });
    const mondayBtn = screen.getByTestId('connect-tool-btn-monday');
    expect(mondayBtn).toHaveTextContent('Connect');
    fireEvent.click(mondayBtn);
    expect(await screen.findByRole('dialog', { name: 'Connect Monday.com' })).toBeInTheDocument();
    host.unmount();

    vi.useFakeTimers();
    try {
      getConnectorReadiness.mockClear();
      const syncingMonday = mkReady('monday', {
        connected: true,
        status: 'syncing',
        syncRunStatus: 'running',
        syncedCounts: { items: 100 },
        sourceTotals: { items: 400 },
        sliceIndex: 1,
      });
      const completedMonday = mkReady('monday', {
        connected: true,
        status: 'connected',
        syncRunStatus: 'completed',
        syncedCounts: { items: 400 },
        sourceTotals: { items: 400 },
      });
      getConnectorReadiness
        .mockResolvedValueOnce({
          connectors: [syncingMonday],
          byProvider: { monday: syncingMonday },
          source: 'edge',
        })
        .mockResolvedValueOnce({
          connectors: [completedMonday],
          byProvider: { monday: completedMonday },
          source: 'edge',
        });

      const { unmount } = render(<ConnectYourToolsModal isOpen={true} nonprofitId="np_1" />);
      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.getByTestId('connect-tool-porting-details-monday')).toHaveTextContent(
        '100 / 400 records',
      );
      expect(getConnectorReadiness).toHaveBeenCalledTimes(1);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2500);
      });
      expect(getConnectorReadiness).toHaveBeenCalledTimes(2);
      expect(screen.queryByTestId('connect-tool-porting-details-monday')).toBeNull();
      expect(screen.getByTestId('connect-tool-synced-details-monday')).toHaveTextContent('400');

      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000);
      });
      expect(getConnectorReadiness).toHaveBeenCalledTimes(2);
      unmount();
    } finally {
      vi.useRealTimers();
    }
  });

  it('auto-opens Your Stack Plan from ?connectStack=, cleans URL query, toggles custody, and switches to Show all tools', async () => {
    const origUrl = window.location.pathname + window.location.search;
    window.history.replaceState(
      {},
      '',
      '/dashboard?connectStack=quickbooks:mirrored,salesforce:adopted,monday:adopted,submittable:adopted',
    );
    try {
      render(<PhilConnectHost nonprofitId="np_1" />);
      const banner = await screen.findByTestId('connect-stack-plan-banner');
      expect(banner).toHaveTextContent('Your Stack Plan');
      expect(window.location.search).toBe('');

      const cardIds = Array.from(screen.getByTestId('connect-tools-grid').children).map((n) =>
        n.getAttribute('data-testid'),
      );
      expect(cardIds).toEqual([
        'connect-tool-card-quickbooks',
        'connect-tool-card-salesforce',
        'connect-tool-card-monday',
        'connect-tool-card-submittable',
      ]);

      expect(screen.getByTestId('connect-tool-custody-quickbooks')).toHaveTextContent(
        'Live Mirror',
      );
      expect(screen.getByTestId('connect-tool-custody-salesforce')).toHaveTextContent(
        'Port & Adopt',
      );

      fireEvent.click(screen.getByTestId('connect-tool-custody-salesforce'));
      expect(screen.getByTestId('connect-tool-custody-salesforce')).toHaveTextContent(
        'Live Mirror',
      );
      expect(mocks.setConnectorCustody).toHaveBeenCalledWith('np_1', 'salesforce', 'mirrored');

      const showAllBtn = screen.getByTestId('connect-stack-show-all-btn');
      expect(showAllBtn.textContent).toMatch(/Show all \d+ tools/);
      fireEvent.click(showAllBtn);
      expect(screen.getByTestId('connect-tool-card-plaid')).toBeInTheDocument();
      expect(screen.getByTestId('connect-stack-show-all-btn')).toHaveTextContent(
        'Back to Your Stack Plan',
      );
    } finally {
      window.history.replaceState({}, '', origUrl || '/');
    }
  });

  it('renders foundation and corporate connector stacks cleanly when principalKind is provided', () => {
    const foundationView = render(
      <ConnectYourToolsModal isOpen={true} principalKind="foundation" />,
    );
    expect(screen.getByTestId('connect-your-tools-modal')).toHaveAttribute(
      'data-principal-kind',
      'foundation',
    );
    expect(
      screen.getByText('Connect grantmaking, banking, and accounting tools for your foundation.'),
    ).toBeInTheDocument();
    const foundationCards = Array.from(screen.getByTestId('connect-tools-grid').children).map((n) =>
      n.getAttribute('data-testid'),
    );
    expect(foundationCards.slice(0, 4)).toEqual([
      'connect-tool-card-foundant',
      'connect-tool-card-fluxx',
      'connect-tool-card-submittable',
      'connect-tool-card-candid',
    ]);
    expect(screen.getByTestId('connect-tool-reason-foundant')).toHaveTextContent(
      'Foundation grant lifecycle',
    );
    foundationView.unmount();

    render(<ConnectYourToolsModal isOpen={true} principalKind="corporate" />);
    expect(screen.getByTestId('connect-your-tools-modal')).toHaveAttribute(
      'data-principal-kind',
      'corporate',
    );
    expect(
      screen.getByText(
        'Connect HR, payroll, banking, and CSR disbursement tools for your giving program.',
      ),
    ).toBeInTheDocument();
    const corporateCards = Array.from(screen.getByTestId('connect-tools-grid').children).map((n) =>
      n.getAttribute('data-testid'),
    );
    expect(corporateCards.slice(0, 4)).toEqual([
      'connect-tool-card-adp',
      'connect-tool-card-gusto',
      'connect-tool-card-rippling',
      'connect-tool-card-paylocity',
    ]);
    expect(screen.getByTestId('connect-tool-reason-adp')).toHaveTextContent(
      'Employee roster and payroll giving exports',
    );
  });
});
