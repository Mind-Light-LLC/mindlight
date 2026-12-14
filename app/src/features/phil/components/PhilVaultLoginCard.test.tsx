import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PhilVaultLoginCard } from './PhilVaultLoginCard';
import { parseStagedVaultLogin } from '../runtime/stagedCommitAction';
import {
  PHIL_LAUNCH_INTEGRATION_EVENT,
  PHIL_UI_ACTION_EVENT,
  type PhilLaunchIntegrationDetail,
} from '../runtime/philUiActionBus';

const {
  connectProviderMock,
  syncConnectorMock,
  discoverConnectorSchemaMock,
  getConnectorStatusMock,
} = vi.hoisted(() => ({
  connectProviderMock: vi.fn(),
  syncConnectorMock: vi.fn(),
  discoverConnectorSchemaMock: vi.fn(),
  getConnectorStatusMock: vi.fn(),
}));

vi.mock('@api', () => ({
  integrationsApi: {
    connectProvider: connectProviderMock,
    syncConnector: syncConnectorMock,
    discoverConnectorSchema: discoverConnectorSchemaMock,
    getConnectorStatus: getConnectorStatusMock,
  },
}));

describe('PhilVaultLoginCard and parseStagedVaultLogin', () => {
  beforeEach(() => {
    connectProviderMock.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
    syncConnectorMock.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
    discoverConnectorSchemaMock
      .mockReset()
      .mockResolvedValue({ data: { mappings: [], totalSourceRecords: 0 }, error: null });
    getConnectorStatusMock
      .mockReset()
      .mockResolvedValue({ data: { connection: null }, error: null });
  });

  it('parses valid draftAction or URL fallback and rejects invalid domains', () => {
    const base = {
      kind: 'platform_vault_login' as const,
      providerKey: 'signupgenius',
      providerName: 'SignUpGenius',
      domain: 'signupgenius.com',
      syncSummary: 'Opens a secure form',
    };
    expect(parseStagedVaultLogin(base)).toEqual(base);
    expect(parseStagedVaultLogin({ ...base, domain: 'javascript:alert(1)' })).toBeNull();
    expect(
      parseStagedVaultLogin(
        null,
        'URL: https://mindlight.studio/dashboard?vaultConnect=signupgenius&domain=signupgenius.com&name=SignUpGenius.',
      ),
    ).toEqual({ ...base, syncSummary: null });
  });

  it('renders scene-native tokens, opens the vault form, and transitions to Nonprofit Computer on submit', async () => {
    const action = {
      kind: 'platform_vault_login' as const,
      providerKey: 'signupgenius',
      providerName: 'SignUpGenius',
      domain: 'signupgenius.com',
      syncSummary: 'Opens a secure form',
    };

    render(<PhilVaultLoginCard action={action} nonprofitId="org-narika-123" />);
    const card = screen.getByTestId('phil-vault-login-card-signupgenius');
    expect(card.className).not.toContain('bg-white');
    expect(card.className).not.toContain('text-slate-900');
    expect(card.getAttribute('style') ?? '').toContain('--ml-elev-3');
    expect(screen.getByText('Sign in to SignUpGenius')).toBeInTheDocument();
    expect(screen.getByText('Opens a secure form')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Open/i }));
    expect(screen.getByText(/Securely save to Phil's vault/i)).toBeInTheDocument();
    expect(screen.queryByText(/Never shown to Phil/i)).toBeNull();

    fireEvent.change(screen.getByLabelText('Email or username'), {
      target: { value: 'staff@narika.org' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'super-secret-pass' } });
    fireEvent.click(screen.getByRole('button', { name: /^Connect$/i }));

    await waitFor(() => {
      expect(connectProviderMock).toHaveBeenCalledWith(
        expect.objectContaining({
          nonprofitId: 'org-narika-123',
          provider: 'signupgenius',
          saveToVault: true,
        }),
      );
    });
    expect(syncConnectorMock).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'org-narika-123',
        provider: 'signupgenius',
        fullSync: true,
        chunked: true,
      }),
    );
    expect(await screen.findByText(/Vault Session Active/i)).toBeInTheDocument();
  });

  it('routes handled OAuth, Plaid, Submittable, and Monday launchers first and falls back to modal when unhandled', async () => {
    const mk = (
      providerKey: string,
      providerName: string,
      domain: string,
      syncSummary: string,
      authKind?: 'vault_credentials' | 'oauth' | 'plaid_link',
    ) => ({
      kind: 'platform_vault_login' as const,
      providerKey,
      providerName,
      domain,
      syncSummary,
      ...(authKind ? { authKind } : {}),
    });

    const launched: Array<{ provider: string; handled?: boolean }> = [];
    const take = (e: Event) => {
      const d = (e as CustomEvent<PhilLaunchIntegrationDetail>).detail;
      d.handled = true;
      launched.push({ provider: d.provider, handled: d.handled });
    };
    window.addEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, take);

    const sf = mk('salesforce', 'Salesforce', 'salesforce.com', 'OAuth consent', 'oauth');
    const { rerender } = render(<PhilVaultLoginCard action={sf} nonprofitId="org-1" />);
    expect(screen.getByText('To Donors & Grants')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Authorize Salesforce/i }));

    const plaid = mk('plaid', 'Plaid', 'plaid.com', 'Bank feed', 'plaid_link');
    rerender(<PhilVaultLoginCard action={plaid} nonprofitId="org-1" />);
    expect(screen.getByText('To Finances')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Connect bank account/i }));

    const sub = mk('submittable', 'Submittable', 'submittable.com', 'Grants');
    rerender(<PhilVaultLoginCard action={sub} nonprofitId="org-1" />);
    expect(screen.getByText('To Grants & Programs')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Connect Submittable/i }));

    const monHandled = mk('monday', 'Monday.com', 'monday.com', 'Boards');
    rerender(<PhilVaultLoginCard action={monHandled} nonprofitId="org-1" />);
    fireEvent.click(screen.getByRole('button', { name: /Connect Monday API key/i }));

    expect(launched).toEqual([
      { provider: 'salesforce', handled: true },
      { provider: 'plaid', handled: true },
      { provider: 'submittable', handled: true },
      { provider: 'monday', handled: true },
    ]);
    expect(screen.queryByLabelText('API key')).toBeNull();
    window.removeEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, take);

    const monFallback = mk('monday', 'Monday.com', 'monday.com', 'Boards');
    rerender(<PhilVaultLoginCard action={monFallback} nonprofitId="org-1" />);
    fireEvent.click(screen.getByRole('button', { name: /Connect Monday API key/i }));
    expect(screen.queryByLabelText('Email or username')).toBeNull();
    fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'mon-secret' } });
    fireEvent.click(screen.getByRole('button', { name: /^Connect$/i }));
    await waitFor(() => expect(connectProviderMock).toHaveBeenCalled());
    const arg = connectProviderMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(arg).toMatchObject({
      nonprofitId: 'org-1',
      provider: 'monday',
      apiKey: 'mon-secret',
      saveToVault: true,
    });
    expect(arg.username).toBeUndefined();
  });

  it('supports teammate login delegation and CSV destination fallback controls in Stage 1', () => {
    const navEvents: unknown[] = [];
    const onNav = (e: Event) => navEvents.push((e as CustomEvent).detail);
    window.addEventListener(PHIL_UI_ACTION_EVENT, onNav);

    render(
      <PhilVaultLoginCard
        action={{
          kind: 'platform_vault_login',
          providerKey: 'quickbooks',
          providerName: 'QuickBooks',
          domain: 'qbo.intuit.com',
          syncSummary: 'Read-only OAuth consent',
          authKind: 'oauth',
          destinationTab: 'financials',
        }}
        nonprofitId="org-1"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Drop CSV instead/i }));
    fireEvent.click(screen.getByRole('button', { name: /Someone else holds this login/i }));
    expect(screen.getByText(/Invite the teammate who manages QuickBooks/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Open Team/i }));

    window.removeEventListener(PHIL_UI_ACTION_EVENT, onNav);
    expect(navEvents.length).toBeGreaterThanOrEqual(2);
  });

  it('displays Live Mirror custody pill on single-tool cards and renders PhilConnectorStackCard for 2+ stackItems', () => {
    const { rerender } = render(
      <PhilVaultLoginCard
        action={{
          kind: 'platform_vault_login',
          providerKey: 'quickbooks',
          providerName: 'QuickBooks',
          domain: 'qbo.intuit.com',
          syncSummary: 'Ledger mirror',
          custody: 'mirrored',
        }}
        nonprofitId="org-1"
      />,
    );
    expect(screen.getByTestId('phil-vault-custody-quickbooks')).toHaveTextContent('Live Mirror');

    rerender(
      <PhilVaultLoginCard
        action={{
          kind: 'platform_vault_login',
          providerKey: 'quickbooks',
          providerName: 'QuickBooks',
          domain: 'qbo.intuit.com',
          syncSummary: 'Full stack onboarding',
          stackItems: [
            {
              providerKey: 'quickbooks',
              providerName: 'QuickBooks',
              domain: 'qbo.intuit.com',
              custody: 'mirrored',
            },
            {
              providerKey: 'monday',
              providerName: 'Monday.com',
              domain: 'monday.com',
              custody: 'adopted',
            },
          ],
        }}
        nonprofitId="org-1"
      />,
    );
    expect(screen.getByTestId('phil-connector-stack-card')).toBeInTheDocument();
    expect(screen.getByTestId('phil-stack-custody-quickbooks')).toHaveTextContent('Live Mirror');
    expect(screen.getByTestId('phil-stack-custody-monday')).toHaveTextContent('Port & Adopt');
  });
});
