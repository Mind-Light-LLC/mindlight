import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { keyFixture, mocks, resetMocks } from './developersTestKit';
import { DevelopersPanel } from '../DevelopersPanel';

vi.mock('@api', async () => {
  const kit = await import('./developersTestKit');
  const m = kit.mocks;
  return {
    developerApi: {
      getApiAccess: m.getApiAccess,
      listApiKeys: m.listApiKeys,
      createApiKey: m.createApiKey,
      rotateApiKey: m.rotateApiKey,
      revokeApiKey: m.revokeApiKey,
      getApiUsage: m.getApiUsage,
      listApiRequests: m.listApiRequests,
    },
  };
});
vi.mock('@contexts/WorkspaceContext', async () => {
  const kit = await import('./developersTestKit');
  return { useWorkspace: () => kit.mocks.workspace };
});
vi.mock('@components/ui/ConfirmDialog', async () => {
  const kit = await import('./developersTestKit');
  return { useConfirmDialog: () => kit.mocks.confirm };
});

describe('DevelopersPanel header and keys', () => {
  beforeEach(resetMocks);

  it('shows loading, then the empty key state and access summary', async () => {
    render(<DevelopersPanel nonprofitId="org-1" />);
    expect(screen.getByText('Loading keys…')).toBeInTheDocument();
    expect(await screen.findByText(/No API keys yet/)).toBeInTheDocument();
    expect(await screen.findByText('API included')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'API docs' })).toHaveAttribute(
      'href',
      'https://api.mindlight.studio',
    );
  });

  it('shows the plan message and upgrade link without blocking the panel', async () => {
    mocks.getApiAccess.mockResolvedValue({
      data: { switchEnabled: false, planTier: 'free', planEligible: false },
      error: null,
    });
    render(<DevelopersPanel nonprofitId="org-1" />);
    expect(await screen.findByText(/API access comes with Plus and Pro/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Upgrade your plan' })).toHaveAttribute(
      'href',
      '/billing',
    );
    expect(screen.getByRole('button', { name: 'Create key' })).toBeInTheDocument();
  });

  it('shows a load error with retry', async () => {
    mocks.listApiKeys.mockResolvedValueOnce({ data: null, error: new Error('Forbidden') });
    render(<DevelopersPanel nonprofitId="org-1" />);
    expect(await screen.findByText(/Forbidden/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry loading keys' }));
    expect(await screen.findByText(/No API keys yet/)).toBeInTheDocument();
  });

  it('lists keys and shows a new secret exactly once', async () => {
    mocks.listApiKeys.mockResolvedValue({
      data: [keyFixture, { ...keyFixture, id: 'ctx', scopes: ['context:read'], name: 'Ctx' }],
      error: null,
    });
    mocks.createApiKey.mockResolvedValue({
      data: { id: 'k9', apiKey: 'mlk_phil_secret_once', keyPrefix: null, scopes: [] },
      error: null,
    });
    render(<DevelopersPanel nonprofitId="org-1" />);
    expect(await screen.findByText('Reporting')).toBeInTheDocument();
    expect(screen.getByText('Ana Ruiz')).toBeInTheDocument();
    expect(screen.queryByText('Ctx')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Key name'), { target: { value: 'Zapier' } });
    fireEvent.click(screen.getByRole('combobox', { name: 'Access' }));
    fireEvent.click(screen.getByRole('option', { name: 'Read and propose changes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create key' }));
    await waitFor(() =>
      expect(mocks.createApiKey).toHaveBeenCalledWith({
        nonprofitId: 'org-1',
        name: 'Zapier',
        scopes: ['mcp:read', 'mcp:stage'],
      }),
    );
    expect(await screen.findByText('mlk_phil_secret_once')).toBeInTheDocument();
    expect(screen.getByText(/You will not see this key again/)).toBeInTheDocument();

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    fireEvent.click(screen.getByRole('button', { name: 'Copy key' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('mlk_phil_secret_once'));
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'I saved it' }));
    expect(screen.queryByText('mlk_phil_secret_once')).not.toBeInTheDocument();
  });

  it('rotates a key after confirmation and shows the replacement once', async () => {
    mocks.listApiKeys.mockResolvedValue({ data: [keyFixture], error: null });
    mocks.rotateApiKey.mockResolvedValue({
      data: {
        id: 'k2',
        apiKey: 'mlk_phil_rotated',
        keyPrefix: 'mlk_phil_cd',
        scopes: ['mcp:read'],
        replacedKeyId: 'k1',
        message: 'The old key was revoked.',
      },
      error: null,
    });
    render(<DevelopersPanel nonprofitId="org-1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Rotate Reporting' }));
    await waitFor(() =>
      expect(mocks.rotateApiKey).toHaveBeenCalledWith({ nonprofitId: 'org-1', keyId: 'k1' }),
    );
    expect(mocks.confirm).toHaveBeenCalledWith(expect.objectContaining({ confirmLabel: 'Rotate' }));
    const region = await screen.findByRole('region', { name: 'New API key' });
    expect(within(region).getByText('mlk_phil_rotated')).toBeInTheDocument();
    expect(within(region).getByText('The old key was revoked.')).toBeInTheDocument();
  });

  it('revokes only after the confirm dialog approves', async () => {
    mocks.listApiKeys.mockResolvedValue({ data: [keyFixture], error: null });
    mocks.confirm.mockResolvedValueOnce(false);
    render(<DevelopersPanel nonprofitId="org-1" />);
    const revoke = await screen.findByRole('button', { name: 'Revoke Reporting' });
    fireEvent.click(revoke);
    await waitFor(() => expect(mocks.confirm).toHaveBeenCalledTimes(1));
    expect(mocks.revokeApiKey).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Revoke Reporting' }));
    await waitFor(() =>
      expect(mocks.revokeApiKey).toHaveBeenCalledWith({ nonprofitId: 'org-1', keyId: 'k1' }),
    );
    expect(mocks.confirm).toHaveBeenLastCalledWith(
      expect.objectContaining({ confirmLabel: 'Revoke', variant: 'danger' }),
    );
  });

  it('hides key management from members without a leadership role', async () => {
    mocks.workspace = { userRole: 'volunteer', dashboardNonprofitId: 'org-1' };
    mocks.listApiKeys.mockResolvedValue({ data: [keyFixture], error: null });
    render(<DevelopersPanel nonprofitId="org-1" />);
    expect(await screen.findByText('Reporting')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create key' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Revoke Reporting' })).not.toBeInTheDocument();
  });
});
