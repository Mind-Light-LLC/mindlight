import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { IntegrationsTabModals } from './IntegrationsTabModals';

vi.mock('../../../integrations/ApiKeyConnect', () => ({
  default: ({
    provider,
    onConnected,
    onCancel,
  }: {
    provider: string;
    onConnected: (summary?: unknown) => void;
    onCancel: () => void;
  }) => (
    <div data-testid="stub-api-key-connect">
      <span>Provider: {provider}</span>
      <button type="button" onClick={() => onConnected({ synced: 12 })}>
        Finish connect
      </button>
      <button type="button" onClick={onCancel}>
        Cancel connect
      </button>
    </div>
  ),
}));

describe('IntegrationsTabModals', () => {
  it('mounts the API key modal on the Modal contract and notifies confirmConnection on success', () => {
    const setApiKeyProvider = vi.fn();
    const confirmConnection = vi.fn().mockResolvedValue(undefined);
    const fetchStatuses = vi.fn();

    render(
      <IntegrationsTabModals
        nonprofitId="np-1"
        showPlaid={false}
        setShowPlaid={vi.fn()}
        showLgl={false}
        setShowLgl={vi.fn()}
        showWorkflows={false}
        setShowWorkflows={vi.fn()}
        plaidConnected={false}
        apiKeyProvider="bloomerang"
        setApiKeyProvider={setApiKeyProvider}
        bridgeOpen={false}
        setBridgeOpen={vi.fn()}
        bridgeSpec={null}
        confirmConnection={confirmConnection}
        fetchStatuses={fetchStatuses}
      />,
    );

    expect(screen.getByRole('dialog', { name: 'Connect a donor system' })).toBeInTheDocument();
    expect(screen.getByText('Provider: bloomerang')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Finish connect'));
    expect(setApiKeyProvider).toHaveBeenCalledWith(null);
    expect(confirmConnection).toHaveBeenCalledWith('bloomerang', { synced: 12 });
    expect(fetchStatuses).toHaveBeenCalledTimes(1);
  });
});
