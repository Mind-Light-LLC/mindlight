import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PHIL_LAUNCH_INTEGRATION_EVENT,
  PHIL_UI_ACTION_EVENT,
  type PhilLaunchIntegrationDetail,
} from '../runtime/philUiActionBus';
import {
  PhilConnectorCard,
  resolveConnectorAuthMode,
  resolveConnectorCardSpec,
} from './PhilConnectorCard';
import type { OrgConnectorGrant } from '../contracts/philDataStandard';
import { PhilVaultLoginCard } from './PhilVaultLoginCard';

const mocks = vi.hoisted(() => ({
  connectProvider: vi.fn(),
  syncConnector: vi.fn(),
}));

vi.mock('@api', () => ({
  integrationsApi: {
    connectProvider: mocks.connectProvider,
    syncConnector: mocks.syncConnector,
  },
}));

describe('PhilConnectorCard', () => {
  beforeEach(() => {
    mocks.connectProvider.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
    mocks.syncConnector.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
  });

  it('resolves auth modes and brand specs accurately across OAuth, API key, and browser login tools', () => {
    expect(resolveConnectorAuthMode('givebutter')).toBe('api_key');
    expect(resolveConnectorAuthMode('littlegreenlight')).toBe('api_key');
    expect(resolveConnectorAuthMode('bloomerang')).toBe('api_key');
    expect(resolveConnectorAuthMode('neoncrm')).toBe('api_key');
    expect(resolveConnectorAuthMode('instrumentl')).toBe('api_key');
    expect(resolveConnectorAuthMode('submittable')).toBe('browser_login');

    expect(resolveConnectorAuthMode('quickbooks')).toBe('oauth');
    expect(resolveConnectorAuthMode('plaid')).toBe('oauth');
    expect(resolveConnectorAuthMode('stripe')).toBe('oauth');
    expect(resolveConnectorAuthMode('googledrive')).toBe('oauth');
    expect(resolveConnectorAuthMode('google_workspace')).toBe('oauth');
    expect(resolveConnectorAuthMode('gmail')).toBe('oauth');
    expect(resolveConnectorAuthMode('google_docs')).toBe('oauth');
    expect(resolveConnectorAuthMode('google_sheets')).toBe('oauth');
    expect(resolveConnectorAuthMode('outlook')).toBe('oauth');
    expect(resolveConnectorAuthMode('onedrive')).toBe('oauth');

    expect(resolveConnectorAuthMode('signupgenius')).toBe('browser_login');
    expect(resolveConnectorAuthMode('custom_portal', { authMode: 'api_key' })).toBe('api_key');

    expect(resolveConnectorCardSpec('givebutter', 'Givebutter').key).toBe('givebutter-crm');
    expect(resolveConnectorCardSpec('google', 'Google Drive').key).toBe('googledrive');
    expect(resolveConnectorCardSpec('google_workspace', 'Google Workspace').key).toBe(
      'googledrive',
    );
    expect(resolveConnectorCardSpec('gmail', 'Gmail').key).toBe('googledrive');
    expect(resolveConnectorCardSpec('google_docs', 'Google Docs').key).toBe('googledrive');
    expect(resolveConnectorCardSpec('google_sheets', 'Google Sheets').key).toBe('googledrive');
    expect(resolveConnectorCardSpec('outlook', 'Outlook / OneDrive').key).toBe('sharepoint');
  });

  it('renders a clean branded card for Givebutter and opens PhilConnectorApiKeyModal to save an API key', async () => {
    const onConnected = vi.fn();
    render(
      <PhilConnectorCard
        providerKey="givebutter"
        providerName="Givebutter"
        nonprofitId="np-1"
        onConnected={onConnected}
      />,
    );

    const card = screen.getByTestId('phil-connector-card-givebutter');
    expect(card).toHaveAttribute('data-auth-mode', 'api_key');
    expect(card.getAttribute('style') ?? '').toContain('--ml-elev-3');
    expect(screen.getByText('Givebutter')).toBeInTheDocument();
    expect(screen.getByTestId('phil-connector-auth-givebutter')).toHaveTextContent('API key');
    expect(card.querySelector('img')).toHaveAttribute(
      'src',
      '/logos/integrations/givebutter-crm.svg',
    );

    fireEvent.click(screen.getByTestId('phil-connector-connect-givebutter'));
    expect(screen.getByTestId('phil-connector-apikey-modal-givebutter')).toBeInTheDocument();

    const input = screen.getByLabelText('API key');
    expect(input).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByLabelText('Show API key'));
    expect(input).toHaveAttribute('type', 'text');

    fireEvent.change(input, { target: { value: 'gb-live-secret-123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save & connect' }));

    await waitFor(() => {
      expect(mocks.connectProvider).toHaveBeenCalledWith(
        expect.objectContaining({
          nonprofitId: 'np-1',
          provider: 'givebutter',
          apiKey: 'gb-live-secret-123',
          saveToVault: true,
        }),
      );
    });
    expect(mocks.syncConnector).toHaveBeenCalledWith(
      expect.objectContaining({ nonprofitId: 'np-1', provider: 'givebutter', fullSync: true }),
    );
    expect(onConnected).toHaveBeenCalledWith('givebutter');
  });

  it('supports multi-field API key connectors (Neon CRM) and surfaces save errors honestly', async () => {
    const onSaveApiKey = vi.fn().mockResolvedValue({ error: 'Invalid Neon CRM API key' });
    render(
      <PhilConnectorCard
        providerKey="neoncrm"
        providerName="Neon CRM"
        nonprofitId="np-1"
        onSaveApiKey={onSaveApiKey}
      />,
    );

    fireEvent.click(screen.getByTestId('phil-connector-connect-neoncrm'));
    fireEvent.change(screen.getByLabelText('Organization ID'), { target: { value: 'org-42' } });
    fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'bad-key' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save & connect' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid Neon CRM API key');
    expect(onSaveApiKey).toHaveBeenCalledWith({ orgId: 'org-42', apiKey: 'bad-key' });
  });

  it('routes OAuth connectors to the existing OAuth connect handler cleanly', () => {
    const launched: PhilLaunchIntegrationDetail[] = [];
    const onLaunch = (e: Event) => {
      const detail = (e as CustomEvent<PhilLaunchIntegrationDetail>).detail;
      detail.handled = true;
      launched.push(detail);
    };
    window.addEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, onLaunch);

    const { rerender } = render(
      <PhilConnectorCard providerKey="quickbooks" providerName="QuickBooks" nonprofitId="np-1" />,
    );
    expect(screen.getByTestId('phil-connector-auth-quickbooks')).toHaveTextContent('OAuth');
    fireEvent.click(screen.getByTestId('phil-connector-connect-quickbooks'));
    expect(launched).toEqual([expect.objectContaining({ provider: 'quickbooks', handled: true })]);
    window.removeEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, onLaunch);

    const uiActions: unknown[] = [];
    const onUiAction = (e: Event) => uiActions.push((e as CustomEvent).detail);
    window.addEventListener(PHIL_UI_ACTION_EVENT, onUiAction);
    rerender(
      <PhilConnectorCard
        providerKey="googledrive"
        providerName="Google Drive"
        nonprofitId="np-1"
      />,
    );
    fireEvent.click(screen.getByTestId('phil-connector-connect-googledrive'));
    window.removeEventListener(PHIL_UI_ACTION_EVENT, onUiAction);
    expect(uiActions).toEqual([
      expect.objectContaining({
        action: expect.objectContaining({
          type: 'open_integration_connect',
          provider: 'googledrive',
        }),
      }),
    ]);

    const googleLaunched: PhilLaunchIntegrationDetail[] = [];
    const onGoogleLaunch = (e: Event) => {
      const detail = (e as CustomEvent<PhilLaunchIntegrationDetail>).detail;
      detail.handled = true;
      googleLaunched.push(detail);
    };
    window.addEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, onGoogleLaunch);
    for (const [slug, label] of [
      ['gmail', 'Gmail'],
      ['google_docs', 'Google Docs'],
      ['google_sheets', 'Google Sheets'],
    ] as const) {
      rerender(<PhilConnectorCard providerKey={slug} providerName={label} nonprofitId="np-1" />);
      expect(screen.getByTestId(`phil-connector-auth-${slug}`)).toHaveTextContent('OAuth 2.0');
      fireEvent.click(screen.getByTestId(`phil-connector-connect-${slug}`));
    }
    window.removeEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, onGoogleLaunch);
    expect(googleLaunched.map((d) => d.provider)).toEqual([
      'gmail',
      'google_docs',
      'google_sheets',
    ]);
  });

  it('routes browser-login connectors to PhilVaultLoginModal in-place and renders via PhilVaultLoginCard when authMode is set', () => {
    render(
      <PhilVaultLoginCard
        action={{
          kind: 'platform_vault_login',
          providerKey: 'signupgenius',
          providerName: 'SignUpGenius',
          domain: 'signupgenius.com',
          syncSummary: null,
          authMode: 'browser_login',
        }}
        nonprofitId="np-1"
      />,
    );

    expect(screen.getByTestId('phil-connector-card-signupgenius')).toHaveAttribute(
      'data-auth-mode',
      'browser_login',
    );
    expect(screen.getByTestId('phil-connector-auth-signupgenius')).toHaveTextContent(
      'Browser login',
    );
    fireEvent.click(screen.getByTestId('phil-connector-connect-signupgenius'));
    expect(screen.getByLabelText('Email or username')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
  });

  describe('org-shared access', () => {
    const grant: OrgConnectorGrant = {
      connectorSlug: 'quickbooks',
      ownershipScope: 'org_scoped',
      connectedByUserId: 'u1',
      connectedByLabel: 'Dana',
      allowedRoles: ['ed_admin'],
      scopeSummary: 'Read-only ledger',
    };

    it('shows approved shared badge and Access Ready without login', () => {
      render(
        <PhilConnectorCard
          providerKey="quickbooks"
          providerName="QuickBooks"
          orgGrants={[grant]}
          role="ed_admin"
        />,
      );
      expect(screen.getByTestId('phil-connector-shared-quickbooks').textContent).toContain(
        'Connected by Dana · Read-only ledger · No login needed',
      );
      expect(screen.getByTestId('phil-connector-connect-quickbooks').textContent).toBe(
        'Access Ready',
      );
    });

    it('offers one-click org access request for excluded roles', () => {
      const onRequestOrgAccess = vi.fn();
      render(
        <PhilConnectorCard
          providerKey="quickbooks"
          providerName="QuickBooks"
          orgGrants={[grant]}
          role="board_read"
          onRequestOrgAccess={onRequestOrgAccess}
        />,
      );
      const btn = screen.getByText('Request org access');
      fireEvent.click(btn);
      expect(onRequestOrgAccess).toHaveBeenCalledWith('quickbooks');
    });
  });
});
