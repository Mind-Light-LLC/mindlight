import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PhilVaultLoginModal } from './PhilVaultLoginModal';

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

describe('PhilVaultLoginModal', () => {
  beforeEach(() => {
    mocks.connectProvider.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
    mocks.syncConnector.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
  });

  it('forwards fullSync: true, chunked: true, and custody on submit and computer 2FA sync', async () => {
    const onConnected = vi.fn();
    render(
      <PhilVaultLoginModal
        isOpen={true}
        onClose={vi.fn()}
        nonprofitId="np-1"
        action={{
          kind: 'platform_vault_login',
          providerKey: 'bloomerang',
          providerName: 'Bloomerang',
          domain: 'bloomerang.co',
          syncSummary: null,
          custody: 'adopted',
        }}
        onConnected={onConnected}
      />,
    );

    const pwInput = screen.getByLabelText('API key');
    expect(pwInput).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByLabelText('Show API key'));
    expect(pwInput).toHaveAttribute('type', 'text');

    fireEvent.change(pwInput, { target: { value: 'blm-key-999' } });
    expect(screen.queryByText(/Encrypted in server Vault/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));

    await waitFor(() => {
      expect(mocks.connectProvider).toHaveBeenCalledWith(
        expect.objectContaining({
          nonprofitId: 'np-1',
          provider: 'bloomerang',
          fullSync: true,
          chunked: true,
          custody: 'adopted',
          apiKey: 'blm-key-999',
        }),
      );
    });
    expect(mocks.syncConnector).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'np-1',
        provider: 'bloomerang',
        fullSync: true,
        chunked: true,
        custody: 'adopted',
      }),
    );
    expect(onConnected).toHaveBeenCalledWith('bloomerang');

    const twoFa = await screen.findByLabelText('2FA or verification code');
    fireEvent.change(twoFa, { target: { value: '482910' } });
    fireEvent.click(screen.getByRole('button', { name: /Sync on Computer/i }));
    await waitFor(() => {
      expect(mocks.syncConnector).toHaveBeenCalledWith(
        expect.objectContaining({
          provider: 'bloomerang',
          fullSync: true,
          chunked: true,
          custody: 'adopted',
          twoFactorCode: '482910',
        }),
      );
    });
  });

  it('displays credential errors honestly without claiming connection', async () => {
    mocks.connectProvider.mockResolvedValue({ data: null, error: 'Invalid credentials' });
    render(
      <PhilVaultLoginModal
        isOpen={true}
        onClose={vi.fn()}
        nonprofitId="np-1"
        action={{
          kind: 'platform_vault_login',
          providerKey: 'donorperfect',
          providerName: 'DonorPerfect',
          domain: 'donorperfect.com',
          syncSummary: null,
        }}
      />,
    );

    fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'bad-key' } });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid credentials');
    expect(mocks.syncConnector).not.toHaveBeenCalled();
  });

  it('renders Email and Password inputs with stencil styles for Submittable browser login', async () => {
    render(
      <PhilVaultLoginModal
        isOpen={true}
        onClose={vi.fn()}
        nonprofitId="np-1"
        action={{
          kind: 'platform_vault_login',
          providerKey: 'submittable',
          providerName: 'Submittable',
          domain: 'submittable.com',
          syncSummary: null,
          authMode: 'browser_login',
        }}
      />,
    );

    const shell = screen.getByTestId('phil-vault-login-modal-submittable');
    expect(shell.className).not.toContain('bg-white');
    expect(shell.className).not.toContain('text-slate-900');
    expect(screen.getByLabelText('Email or username')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.queryByLabelText('API key')).toBeNull();
    expect(screen.queryByText(/Nonprofit Computer/i)).toBeNull();
    expect(screen.queryByText(/Never shown to Phil/i)).toBeNull();

    fireEvent.change(screen.getByLabelText('Email or username'), {
      target: { value: 'grants@org.org' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret-123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));

    await waitFor(() => {
      expect(mocks.connectProvider).toHaveBeenCalledWith(
        expect.objectContaining({
          nonprofitId: 'np-1',
          provider: 'submittable',
          username: 'grants@org.org',
          apiKey: 'grants@org.org:secret-123',
          saveToVault: true,
        }),
      );
    });
  });
});
