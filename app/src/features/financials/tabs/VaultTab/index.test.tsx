import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const vaultRenderSpy = vi.fn();

vi.mock('@components/ui/Modal', () => ({
  Modal: ({
    isOpen,
    'aria-label': ariaLabel,
    children,
  }: {
    isOpen: boolean;
    'aria-label'?: string;
    children: React.ReactNode;
  }) =>
    isOpen ? (
      <div role="dialog" aria-label={ariaLabel}>
        {children}
      </div>
    ) : null,
}));

vi.mock('../../integrations/LGLConnect', () => ({
  default: ({
    nonprofitId,
    onConnectionChange,
  }: {
    nonprofitId?: string | null;
    onConnectionChange?: () => void;
  }) => (
    <div data-testid="lgl-rotate">
      <span>{nonprofitId}</span>
      <button type="button" onClick={() => onConnectionChange?.()}>
        Finish LGL
      </button>
    </div>
  ),
}));

vi.mock('../../integrations/ApiKeyConnect', () => ({
  default: ({
    provider,
    nonprofitId,
    onConnected,
  }: {
    provider: string;
    nonprofitId?: string | null;
    onConnected?: () => void;
  }) => (
    <div data-testid="apikey-rotate">
      <span>
        {provider}:{nonprofitId}
      </span>
      <button type="button" onClick={() => onConnected?.()}>
        Finish API key
      </button>
    </div>
  ),
}));

vi.mock('../../integrations/connect-host/ConnectorVaultPanel', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../integrations/connect-host/ConnectorVaultPanel')>();
  return {
    ...actual,
    ConnectorVaultPanel: ({
      nonprofitId,
      isAdmin,
      onRotateKey,
    }: {
      nonprofitId?: string | null;
      isAdmin?: boolean;
      onRotateKey?: (provider: string) => void;
    }) => {
      vaultRenderSpy({ nonprofitId, isAdmin });
      return (
        <div data-testid="connector-vault-panel">
          <span>{isAdmin ? 'admin' : 'member'}</span>
          <button type="button" onClick={() => onRotateKey?.('bloomerang')}>
            Rotate Bloomerang
          </button>
          <button type="button" onClick={() => onRotateKey?.('littlegreenlight')}>
            Rotate LGL
          </button>
        </div>
      );
    },
  };
});

import { VaultModal } from '../../integrations/connect-host/ConnectorVaultPanel';
import VaultTab from './index';

describe('VaultTab', () => {
  afterEach(() => {
    cleanup();
    vaultRenderSpy.mockClear();
  });

  it('renders ConnectorVaultPanel with nonprofitId and admin permission state', () => {
    render(<VaultTab nonprofitId="org-1" canManage />);
    expect(screen.getByTestId('connector-vault-panel')).toHaveTextContent('admin');
    expect(vaultRenderSpy).toHaveBeenCalledWith({ nonprofitId: 'org-1', isAdmin: true });
  });

  it('opens ApiKeyConnect when rotating a pasted-key provider and refreshes Vault on completion', () => {
    render(<VaultTab nonprofitId="org-1" canManage />);
    fireEvent.click(screen.getByRole('button', { name: 'Rotate Bloomerang' }));
    expect(screen.getByRole('dialog', { name: 'Rotate connector credential' })).toBeInTheDocument();
    expect(screen.getByTestId('apikey-rotate')).toHaveTextContent('bloomerang:org-1');

    fireEvent.click(screen.getByRole('button', { name: 'Finish API key' }));
    expect(screen.queryByRole('dialog', { name: 'Rotate connector credential' })).toBeNull();
  });

  it('opens LGLConnect when rotating Little Green Light', () => {
    render(<VaultTab nonprofitId="org-1" canManage />);
    fireEvent.click(screen.getByRole('button', { name: 'Rotate LGL' }));
    expect(
      screen.getByRole('dialog', { name: 'Rotate Little Green Light credential' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('lgl-rotate')).toHaveTextContent('org-1');
  });

  it('keeps VaultModal closed when open is false', () => {
    render(<VaultModal open={false} nonprofitId="org-1" onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
