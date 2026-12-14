import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PolicyKnowledgeHubSection } from './PolicyKnowledgeHubSection';

const apiInvoke = vi.fn();

vi.mock('@api', () => ({
  api: {
    invoke: (...args: unknown[]) => apiInvoke(...args),
  },
}));

describe('PolicyKnowledgeHubSection', () => {
  beforeEach(() => {
    apiInvoke.mockReset();
  });

  it('loads provider statuses, connects Notion, and syncs connected Slack policies', async () => {
    apiInvoke.mockImplementation((_fn: string, body: { action?: string }) => {
      if (body.action === 'policy-hub-status') {
        return Promise.resolve({
          data: {
            ok: true,
            providers: [{ provider: 'slack', status: 'connected' }],
            indexedFileCounts: { slack: 2, notion: 0, confluence: 0, sharepoint: 0 },
          },
          error: null,
        });
      }
      if (body.action === 'policy-hub-sync') {
        return Promise.resolve({
          data: { ok: true, provider: 'slack', documentsSynced: 2, chunksWritten: 5 },
          error: null,
        });
      }
      return Promise.resolve({
        data: { ok: true, provider: 'notion', status: 'connected' },
        error: null,
      });
    });

    render(<PolicyKnowledgeHubSection nonprofitId="org-1" />);

    await waitFor(() => {
      expect(screen.getByText(/Connected · 2 indexed policy docs/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }));
    await waitFor(() => {
      expect(apiInvoke).toHaveBeenCalledWith('phil', {
        action: 'policy-hub-sync',
        nonprofitId: 'org-1',
        provider: 'slack',
      });
    });

    const configButtons = screen.getAllByRole('button', { name: 'Configure' });
    fireEvent.click(configButtons[1]);
    fireEvent.change(screen.getByLabelText(/Notion Integration Secret/i), {
      target: { value: 'ntn_secret_123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save & Verify Notion Policy Wiki/i }));

    await waitFor(() => {
      expect(apiInvoke).toHaveBeenCalledWith('phil', {
        action: 'policy-hub-connect',
        nonprofitId: 'org-1',
        provider: 'notion',
        accessToken: 'ntn_secret_123',
      });
    });
  });
});
