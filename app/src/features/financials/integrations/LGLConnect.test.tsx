import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import LGLConnect from './LGLConnect';

const getLglConnection = vi.fn();
const lglConnect = vi.fn();
const lglSync = vi.fn();

vi.mock('@api', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    integrationsApi: {
      ...(actual.integrationsApi as object),
      getLglConnection: (...a: unknown[]) => getLglConnection(...a),
      lglConnect: (...a: unknown[]) => lglConnect(...a),
      lglSync: (...a: unknown[]) => lglSync(...a),
    },
  };
});

vi.mock('@components/ui/ConfirmDialog', () => ({
  useConfirmDialog: () => vi.fn().mockResolvedValue(true),
}));

describe('LGLConnect honest Vault verification and sync status', () => {
  beforeEach(() => {
    getLglConnection.mockReset().mockResolvedValue({ data: [], error: null });
    lglConnect.mockReset();
    lglSync.mockReset();
  });

  it('calls lglConnect immediately without fake timer delays and reports real sync counts', async () => {
    let resolveConnect!: (value: unknown) => void;
    lglConnect.mockReturnValue(
      new Promise((resolve) => {
        resolveConnect = resolve;
      }),
    );
    lglSync.mockResolvedValue({
      data: { synced: { constituents: 64, gifts: 182 } },
      error: null,
    });
    const onConnectionChange = vi.fn();

    render(<LGLConnect nonprofitId="np_1" onConnectionChange={onConnectionChange} />);
    const input = await screen.findByLabelText(/API Access Token/i);
    fireEvent.change(input, { target: { value: 'lgl_live_token' } });
    fireEvent.click(screen.getByRole('button', { name: /Connect Little Green Light/i }));

    expect(lglConnect).toHaveBeenCalledWith('np_1', 'lgl_live_token');
    expect(screen.getByTestId('lgl-live-status')).toHaveTextContent(
      'Verifying Little Green Light API key in Vault...',
    );

    resolveConnect({ id: 'conn_1', account_name: 'Hope LGL' });
    await waitFor(() =>
      expect(onConnectionChange).toHaveBeenCalledWith({ id: 'conn_1', account_name: 'Hope LGL' }),
    );
    expect(screen.getByText('CONNECTED')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sync Now/i }));
    await waitFor(() =>
      expect(screen.getByTestId('lgl-sync-result')).toHaveTextContent(
        'Connected · Synced 64 constituents and 182 gifts',
      ),
    );
  });
});
