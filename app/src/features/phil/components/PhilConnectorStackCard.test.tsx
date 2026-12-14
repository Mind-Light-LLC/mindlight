import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PhilVaultLoginCard } from './PhilVaultLoginCard';
import { parseStagedVaultLogin } from '../runtime/stagedCommitAction';
import { PHIL_LAUNCH_INTEGRATION_EVENT } from '../runtime/philUiActionBus';

const mocks = vi.hoisted(() => ({
  getConnectorReadiness: vi.fn(),
  setConnectorCustody: vi.fn(),
  syncConnector: vi.fn(),
  connectProvider: vi.fn(),
}));

vi.mock('@api', () => ({
  integrationsApi: {
    getConnectorReadiness: mocks.getConnectorReadiness,
    setConnectorCustody: mocks.setConnectorCustody,
    syncConnector: mocks.syncConnector,
    connectProvider: mocks.connectProvider,
  },
}));

describe('PhilConnectorStackCard', () => {
  beforeEach(() => {
    mocks.getConnectorReadiness
      .mockReset()
      .mockResolvedValue({ connectors: [], byProvider: {}, source: 'edge' });
    mocks.setConnectorCustody.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
    mocks.syncConnector.mockReset().mockResolvedValue({ data: { queued: true }, error: null });
    mocks.connectProvider.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
  });

  it('renders multi-tool stack from ?connectStack= URL with custody badges, live statuses, Connect / Start port, and Open stack in Connect drawer', async () => {
    mocks.getConnectorReadiness.mockResolvedValue({
      connectors: [],
      byProvider: {
        quickbooks: {
          provider: 'quickbooks',
          connected: false,
          status: 'disconnected',
          reauthRequired: false,
          syncedCounts: {},
        },
        salesforce: {
          provider: 'salesforce',
          connected: true,
          status: 'connected',
          reauthRequired: false,
          syncedCounts: {},
        },
        monday: {
          provider: 'monday',
          connected: true,
          status: 'syncing',
          syncRunStatus: 'running',
          sliceIndex: 2,
          estimatedSlices: 5,
          reauthRequired: false,
          syncedCounts: { items: 400 },
        },
        submittable: {
          provider: 'submittable',
          connected: true,
          status: 'connected',
          syncRunStatus: 'completed',
          reauthRequired: false,
          syncedCounts: { grants: 84 },
        },
      },
      source: 'edge',
    });

    const parsed = parseStagedVaultLogin(
      null,
      'https://mindlight.studio/dashboard?connectStack=quickbooks:mirrored,salesforce:adopted,monday:adopted,submittable:adopted',
    );
    expect(parsed?.stackItems).toHaveLength(4);

    render(<PhilVaultLoginCard action={parsed!} nonprofitId="np-1" />);

    const card = await screen.findByTestId('phil-connector-stack-card');
    expect(card).toBeInTheDocument();
    expect(screen.getByText('Your Stack Plan')).toBeInTheDocument();
    expect(screen.getByText('4 tools')).toBeInTheDocument();
    expect(
      screen.queryByText(/Runs in 20s slices in the background without locking your workspace/i),
    ).toBeNull();
    expect(screen.queryByText(/Choose Live Mirror or Port & Adopt per tool/i)).toBeNull();

    await waitFor(() => {
      expect(screen.getByTestId('phil-stack-status-quickbooks')).toHaveTextContent('Needs auth');
      expect(screen.getByTestId('phil-stack-status-salesforce')).toHaveTextContent('Connected');
      expect(screen.getByTestId('phil-stack-status-monday')).toHaveTextContent('Porting slice 2/5');
      expect(screen.getByTestId('phil-stack-status-submittable')).toHaveTextContent('Reconciled');
    });

    expect(screen.getByTestId('phil-stack-custody-quickbooks')).toHaveTextContent('Live Mirror');
    expect(screen.getByTestId('phil-stack-custody-salesforce')).toHaveTextContent('Port & Adopt');
    expect(screen.getByTestId('phil-stack-action-quickbooks')).toHaveTextContent('Connect');
    expect(screen.getByTestId('phil-stack-action-salesforce')).toHaveTextContent('Start port');
    expect(screen.getByTestId('phil-stack-action-monday')).toBeDisabled();

    // 1-click custody toggle persists via setConnectorCustody
    fireEvent.click(screen.getByTestId('phil-stack-custody-salesforce'));
    expect(screen.getByTestId('phil-stack-custody-salesforce')).toHaveTextContent('Live Mirror');
    expect(mocks.setConnectorCustody).toHaveBeenCalledWith('np-1', 'salesforce', 'mirrored');

    // Start port triggers universal chunked sync with current custody
    await act(async () => {
      fireEvent.click(screen.getByTestId('phil-stack-action-salesforce'));
    });
    expect(mocks.syncConnector).toHaveBeenCalledWith({
      nonprofitId: 'np-1',
      provider: 'salesforce',
      fullSync: true,
      chunked: true,
      custody: 'mirrored',
    });

    // Connect button dispatches host integration launch with custody
    const launched: unknown[] = [];
    const onLaunch = (e: Event) => {
      const detail = (e as CustomEvent<Record<string, unknown>>).detail;
      detail.handled = true;
      launched.push(detail);
    };
    window.addEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, onLaunch);
    fireEvent.click(screen.getByTestId('phil-stack-action-quickbooks'));
    window.removeEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, onLaunch);
    expect(launched).toEqual([
      expect.objectContaining({ provider: 'quickbooks', custody: 'mirrored', handled: true }),
    ]);

    // Open stack in Connect drawer dispatches ml-open-connect-tools-modal with updated stackItems
    const drawerEvents: unknown[] = [];
    const onOpenDrawer = (e: Event) => drawerEvents.push((e as CustomEvent).detail);
    window.addEventListener('ml-open-connect-tools-modal', onOpenDrawer);
    fireEvent.click(screen.getByTestId('phil-stack-open-drawer-btn'));
    window.removeEventListener('ml-open-connect-tools-modal', onOpenDrawer);

    expect(drawerEvents).toHaveLength(1);
    expect(drawerEvents[0]).toEqual({
      stackItems: [
        expect.objectContaining({ providerKey: 'quickbooks', custody: 'mirrored' }),
        expect.objectContaining({ providerKey: 'salesforce', custody: 'mirrored' }),
        expect.objectContaining({ providerKey: 'monday', custody: 'adopted' }),
        expect.objectContaining({ providerKey: 'submittable', custody: 'adopted' }),
      ],
    });
  });

  it('routes Connect buttons by auth mode across OAuth, API key, and browser-login cards in a stack', async () => {
    render(
      <PhilVaultLoginCard
        action={{
          kind: 'platform_vault_login',
          providerKey: 'givebutter',
          providerName: 'Givebutter',
          domain: 'givebutter.com',
          syncSummary: null,
          stackItems: [
            {
              providerKey: 'givebutter',
              providerName: 'Givebutter',
              domain: 'givebutter.com',
              custody: 'adopted',
              authMode: 'api_key',
            },
            {
              providerKey: 'signupgenius',
              providerName: 'SignUpGenius',
              domain: 'signupgenius.com',
              custody: 'adopted',
              authMode: 'browser_login',
            },
          ],
        }}
        nonprofitId="np-1"
      />,
    );

    expect(await screen.findByTestId('phil-stack-row-givebutter')).toHaveAttribute(
      'data-auth-mode',
      'api_key',
    );
    expect(screen.getByTestId('phil-stack-row-signupgenius')).toHaveAttribute(
      'data-auth-mode',
      'browser_login',
    );

    fireEvent.click(screen.getByTestId('phil-stack-action-givebutter'));
    expect(screen.getByTestId('phil-connector-apikey-modal-givebutter')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Close modal'));

    fireEvent.click(screen.getByTestId('phil-stack-action-signupgenius'));
    const sgModal = screen.getByTestId('phil-vault-login-modal-signupgenius');
    expect(within(sgModal).getByLabelText('Email or username')).toBeInTheDocument();
    expect(within(sgModal).getByLabelText('Password')).toBeInTheDocument();
    expect(within(sgModal).getByRole('button', { name: 'Connect' })).toBeInTheDocument();
    expect(screen.queryByText(/Encrypted in server Vault/i)).toBeNull();
    expect(screen.queryByText(/Never shown to Phil/i)).toBeNull();
  });

  it('opens Email + Password modal with Connect button when clicking Connect on Submittable', async () => {
    render(
      <PhilVaultLoginCard
        action={{
          kind: 'platform_vault_login',
          providerKey: 'submittable',
          providerName: 'Submittable',
          domain: 'submittable.com',
          syncSummary: null,
          stackItems: [
            {
              providerKey: 'submittable',
              providerName: 'Submittable',
              domain: 'submittable.com',
              custody: 'adopted',
            },
            {
              providerKey: 'givebutter',
              providerName: 'Givebutter',
              domain: 'givebutter.com',
              custody: 'adopted',
            },
          ],
        }}
        nonprofitId="np-1"
      />,
    );

    expect(await screen.findByTestId('phil-stack-row-submittable')).toHaveAttribute(
      'data-auth-mode',
      'browser_login',
    );
    expect(screen.getByTestId('phil-stack-row-givebutter')).toHaveAttribute(
      'data-auth-mode',
      'api_key',
    );

    fireEvent.click(screen.getByTestId('phil-stack-action-submittable'));
    const subModal = screen.getByTestId('phil-vault-login-modal-submittable');
    expect(subModal).toBeInTheDocument();
    expect(within(subModal).getByLabelText('Email or username')).toBeInTheDocument();
    expect(within(subModal).getByLabelText('Password')).toBeInTheDocument();
    expect(within(subModal).queryByLabelText('API key')).toBeNull();
    expect(within(subModal).getByRole('button', { name: 'Connect' })).toBeInTheDocument();
    expect(screen.queryByText(/Nonprofit Computer/i)).toBeNull();
    expect(screen.queryByText(/Encrypted in server Vault/i)).toBeNull();
  });
});
