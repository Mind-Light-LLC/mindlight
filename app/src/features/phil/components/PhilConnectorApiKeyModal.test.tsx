import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveConnectorCardSpec } from './PhilConnectorCard';
import { PhilConnectorApiKeyModal } from './PhilConnectorApiKeyModal';
import { PHIL_CONNECT_CONFIRMED_EVENT } from './philConnectorPortingCard';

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

describe('PhilConnectorApiKeyModal', () => {
  beforeEach(() => {
    mocks.connectProvider.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
    mocks.syncConnector.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
  });

  it('returns null when closed', () => {
    const { container } = render(
      <PhilConnectorApiKeyModal
        isOpen={false}
        onClose={vi.fn()}
        providerKey="givebutter"
        providerName="Givebutter"
        spec={resolveConnectorCardSpec('givebutter', 'Givebutter')}
        nonprofitId="np-1"
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders provider fields, toggles secret visibility, and connects via integrationsApi', async () => {
    const onClose = vi.fn();
    const onConnected = vi.fn();
    const confirmedEvents: CustomEvent[] = [];
    const listener = (event: Event) => {
      confirmedEvents.push(event as CustomEvent);
    };
    window.addEventListener(PHIL_CONNECT_CONFIRMED_EVENT, listener);

    try {
      render(
        <PhilConnectorApiKeyModal
          isOpen
          onClose={onClose}
          providerKey="neoncrm"
          providerName="Neon CRM"
          spec={resolveConnectorCardSpec('neoncrm', 'Neon CRM')}
          nonprofitId="np-42"
          custody="adopted"
          onConnected={onConnected}
        />,
      );

      const orgInput = screen.getByLabelText('Organization ID');
      const keyInput = screen.getByLabelText('API key');
      const submitBtn = screen.getByRole('button', { name: 'Save & connect' });

      expect(screen.queryByText(/Encrypted org vault/i)).toBeNull();
      expect(screen.queryByText(/never exposed in prompts/i)).toBeNull();
      expect(submitBtn).toBeDisabled();
      expect(keyInput).toHaveAttribute('type', 'password');

      fireEvent.click(screen.getByRole('button', { name: 'Show API key' }));
      expect(keyInput).toHaveAttribute('type', 'text');

      fireEvent.change(orgInput, { target: { value: 'org_123' } });
      fireEvent.change(keyInput, { target: { value: 'sk_live_neon_999' } });
      expect(submitBtn).not.toBeDisabled();

      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(mocks.connectProvider).toHaveBeenCalledWith({
          nonprofitId: 'np-42',
          provider: 'neoncrm',
          fullSync: true,
          chunked: true,
          custody: 'adopted',
          orgId: 'org_123',
          apiKey: 'sk_live_neon_999',
          saveToVault: true,
        });
      });

      expect(mocks.syncConnector).toHaveBeenCalledWith({
        nonprofitId: 'np-42',
        provider: 'neoncrm',
        fullSync: true,
        chunked: true,
        custody: 'adopted',
      });
      expect(onConnected).toHaveBeenCalledWith('neoncrm');
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(confirmedEvents).toHaveLength(1);
      expect(confirmedEvents[0]?.detail).toEqual({
        provider: 'neoncrm',
        providerName: 'Neon CRM',
        status: 'queued',
      });
    } finally {
      window.removeEventListener(PHIL_CONNECT_CONFIRMED_EVENT, listener);
    }
  });

  it('shows an inline error alert and stays open when onSaveApiKey fails', async () => {
    const onClose = vi.fn();
    const onSaveApiKey = vi.fn().mockResolvedValue({ error: 'Invalid Givebutter API key' });

    render(
      <PhilConnectorApiKeyModal
        isOpen
        onClose={onClose}
        providerKey="givebutter"
        providerName="Givebutter"
        spec={resolveConnectorCardSpec('givebutter', 'Givebutter')}
        onSaveApiKey={onSaveApiKey}
      />,
    );

    fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'bad-key' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save & connect' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Invalid Givebutter API key');
    expect(onClose).not.toHaveBeenCalled();
  });
});
