import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PhilSettingsAgentAccess } from '../PhilSettingsAgentAccess';

const listPhilApiKeys = vi.hoisted(() => vi.fn());
const createPhilApiKey = vi.hoisted(() => vi.fn());
const revokePhilApiKey = vi.hoisted(() => vi.fn());
const getAgentAccess = vi.hoisted(() => vi.fn());
const setAgentAccess = vi.hoisted(() => vi.fn());
const listAgentActivity = vi.hoisted(() => vi.fn());
const confirm = vi.hoisted(() => vi.fn());
const alertDialog = vi.hoisted(() => vi.fn());
const workspace = vi.hoisted(() => ({
  current: { userRole: 'admin', dashboardNonprofitId: 'org-1' },
}));

vi.mock('@api', () => ({
  intelligenceApi: {
    listPhilApiKeys,
    createPhilApiKey,
    revokePhilApiKey,
    getAgentAccess,
    setAgentAccess,
    listAgentActivity,
  },
}));
vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: () => workspace.current }));
vi.mock('@components/ui/ConfirmDialog', () => ({ useConfirmDialog: () => confirm }));
vi.mock('@components/ui/AlertDialog', () => ({ useAlertDialog: () => alertDialog }));

describe('PhilSettingsAgentAccess', () => {
  beforeEach(() => {
    workspace.current = { userRole: 'admin', dashboardNonprofitId: 'org-1' };
    listPhilApiKeys.mockReset().mockResolvedValue({ data: { keys: [] }, error: null });
    createPhilApiKey.mockReset().mockResolvedValue({
      data: { apiKey: 'mlk_phil_one_time' },
      error: null,
    });
    revokePhilApiKey.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
    getAgentAccess.mockReset().mockResolvedValue({
      data: { enabled: false, updatedAt: null, updatedBy: null },
      error: null,
    });
    setAgentAccess.mockReset();
    listAgentActivity.mockReset().mockResolvedValue({
      data: { keyId: 'key-1', entries: [], nextCursor: null },
      error: null,
    });
    confirm.mockReset().mockResolvedValue(true);
    alertDialog.mockReset().mockResolvedValue(undefined);
  });

  it('lets an admin mint read and stage keys and shows the secret once', async () => {
    render(<PhilSettingsAgentAccess nonprofitId="org-1" />);
    expect(await screen.findByText('No agent keys yet.')).toBeInTheDocument();
    expect(await screen.findByRole('checkbox', { name: /Allow outside agents/ })).not.toBeChecked();
    expect(getAgentAccess).toHaveBeenCalledWith('org-1');
    fireEvent.change(screen.getByLabelText('Agent name'), {
      target: { value: 'Claude Desktop' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create read-only key' }));
    await waitFor(() =>
      expect(createPhilApiKey).toHaveBeenCalledWith({
        nonprofitId: 'org-1',
        name: 'Claude Desktop',
        scopes: ['mcp:read'],
      }),
    );
    expect(await screen.findByText('mlk_phil_one_time')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss key' }));
    expect(screen.queryByText('mlk_phil_one_time')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create read and stage key' }));
    await waitFor(() =>
      expect(createPhilApiKey).toHaveBeenLastCalledWith({
        nonprofitId: 'org-1',
        name: 'Claude Desktop',
        scopes: ['mcp:read', 'mcp:stage'],
      }),
    );
  });

  it('shows the public MCP address, never the Supabase project URL of the build', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://projectref.supabase.co');
    try {
      render(<PhilSettingsAgentAccess nonprofitId="org-1" />);
      expect(await screen.findByText('https://mindlight.studio/mcp')).toBeInTheDocument();
      expect(screen.queryByText(/supabase\.co/)).not.toBeInTheDocument();
      expect(
        screen.queryByText('MCP endpoint is unavailable in this build.'),
      ).not.toBeInTheDocument();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('keeps MCP minting hidden for other roles and another organization', async () => {
    workspace.current = { userRole: 'board_member', dashboardNonprofitId: 'org-1' };
    const { rerender } = render(<PhilSettingsAgentAccess nonprofitId="org-1" />);
    await waitFor(() => expect(listPhilApiKeys).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Create read-only key' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByText('https://mindlight.studio/mcp')).not.toBeInTheDocument();
    expect(getAgentAccess).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'New context key' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'New context key' }));
    await waitFor(() =>
      expect(createPhilApiKey).toHaveBeenCalledWith({
        nonprofitId: 'org-1',
        name: 'Cursor / automation',
        scopes: ['context:read'],
      }),
    );
    workspace.current = { userRole: 'admin', dashboardNonprofitId: 'org-2' };
    rerender(<PhilSettingsAgentAccess nonprofitId="org-1" />);
    expect(screen.queryByRole('button', { name: 'Create read-only key' })).not.toBeInTheDocument();
  });

  it('shows a load error, then lists and revokes an agent key', async () => {
    listPhilApiKeys
      .mockResolvedValueOnce({ data: null, error: new Error('Could not load keys') })
      .mockResolvedValue({
        data: {
          keys: [
            {
              id: 'key-1',
              key_prefix: 'mlk_phil_123',
              name: 'Claude Desktop',
              scopes: ['mcp:read'],
              created_at: '2026-10-06T00:00:00Z',
              revoked_at: null,
            },
          ],
        },
        error: null,
      });
    render(<PhilSettingsAgentAccess nonprofitId="org-1" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load keys');
    expect(screen.queryByText('No agent keys yet.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry loading keys' }));
    expect(await screen.findByText('Claude Desktop')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Revoke Claude Desktop' }));
    await waitFor(() =>
      expect(revokePhilApiKey).toHaveBeenCalledWith({ nonprofitId: 'org-1', keyId: 'key-1' }),
    );
  });

  it('says who each agent key acts for and opens its activity inline', async () => {
    listPhilApiKeys.mockResolvedValue({
      data: {
        keys: [
          {
            id: 'key-1',
            key_prefix: 'mlk_phil_123',
            name: 'Claude Desktop',
            scopes: ['mcp:read'],
            created_at: '2026-10-06T00:00:00Z',
            revoked_at: null,
            created_by: 'person-1',
            created_by_name: 'Ana Rivera',
          },
          {
            id: 'key-2',
            key_prefix: 'mlk_phil_456',
            name: 'Grant scout',
            scopes: ['mcp:read', 'mcp:stage'],
            created_at: '2026-10-05T00:00:00Z',
            revoked_at: '2026-10-06T00:00:00Z',
            created_by: 'person-2',
            created_by_name: null,
          },
          {
            id: 'key-3',
            key_prefix: 'mlk_phil_789',
            name: 'Cursor / automation',
            scopes: ['context:read'],
            created_at: '2026-10-04T00:00:00Z',
            revoked_at: null,
            created_by: 'person-1',
            created_by_name: 'Ana Rivera',
          },
        ],
      },
      error: null,
    });
    render(<PhilSettingsAgentAccess nonprofitId="org-1" />);
    expect(await screen.findByText('Acts for Ana Rivera')).toBeInTheDocument();
    expect(screen.getByText('Acts for a teammate with no profile name')).toBeInTheDocument();
    expect(screen.getAllByText(/^Acts for/)).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Activity for Cursor / automation' })).toBeNull();

    const toggle = screen.getByRole('button', { name: 'Activity for Claude Desktop' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByText('No activity yet')).toBeInTheDocument();
    expect(listAgentActivity).toHaveBeenCalledWith({
      nonprofitId: 'org-1',
      keyId: 'key-1',
      limit: 25,
    });
    expect(screen.getByRole('button', { name: 'Activity for Grant scout' })).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.queryByText('No activity yet')).not.toBeInTheDocument();
  });
});
