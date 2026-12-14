import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PhilSettingsAgentActivity } from '../PhilSettingsAgentActivity';

const listAgentActivity = vi.hoisted(() => vi.fn());

vi.mock('@api', () => ({ intelligenceApi: { listAgentActivity } }));

const read = {
  kind: 'read',
  id: 'a1',
  at: '2026-10-06T12:00:00Z',
  capability: 'grant-summary',
  outcome: 'ok',
  actingPersonId: 'person-1',
  actingPersonName: 'Ana Rivera',
};

const refused = { ...read, id: 'a0', at: '2026-10-06T08:00:00Z', outcome: 'refused' };

const proposal = {
  kind: 'proposal',
  id: 'w1',
  at: '2026-10-06T10:00:00Z',
  title: 'Update the award deadline',
  status: 'pending_approval',
  actingPersonId: 'person-1',
  actingPersonName: null,
};

function page(entries: unknown[], nextCursor: string | null = null) {
  return { data: { keyId: 'key-1', entries, nextCursor }, error: null };
}

function renderActivity() {
  return render(
    <PhilSettingsAgentActivity nonprofitId="org-1" keyId="key-1" agentName="Claude Desktop" />,
  );
}

describe('PhilSettingsAgentActivity', () => {
  beforeEach(() => {
    listAgentActivity.mockReset();
  });

  it('shows a skeleton, then every read and proposal with when and for whom', async () => {
    listAgentActivity.mockResolvedValue(page([read, proposal]));
    renderActivity();
    expect(
      screen.getByRole('status', { name: /Loading Activity for Claude Desktop/ }),
    ).toBeTruthy();
    expect(await screen.findByText('Read grant summary')).toBeInTheDocument();
    expect(screen.getByText('Proposed: Update the award deadline')).toBeInTheDocument();
    expect(screen.getByText(/Waiting for approval/)).toBeInTheDocument();
    expect(screen.getByText(/for Ana Rivera/)).toBeInTheDocument();
    expect(screen.getByText(/for a teammate/)).toBeInTheDocument();
    expect(listAgentActivity).toHaveBeenCalledWith({
      nonprofitId: 'org-1',
      keyId: 'key-1',
      limit: 25,
    });
    expect(screen.queryByRole('button', { name: 'Show older activity' })).not.toBeInTheDocument();
  });

  it('says plainly when the agent has done nothing yet', async () => {
    listAgentActivity.mockResolvedValue(page([]));
    renderActivity();
    expect(await screen.findByText('No activity yet')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a failed read as an error with a retry, never as no activity', async () => {
    listAgentActivity
      .mockResolvedValueOnce({
        data: null,
        error: new Error('Could not load this agent activity.'),
      })
      .mockResolvedValue(page([refused]));
    renderActivity();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load this agent activity',
    );
    expect(screen.queryByText('No activity yet')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Retry loading activity/ }));
    expect(await screen.findByText(/Refused/)).toBeInTheDocument();
  });

  it('pages older activity under what is shown, and retries a failed page', async () => {
    listAgentActivity
      .mockResolvedValueOnce(page([read], '2026-10-06T12:00:00Z'))
      .mockResolvedValueOnce({ data: null, error: new Error('Network down') })
      .mockResolvedValueOnce(page([proposal]));
    renderActivity();
    fireEvent.click(await screen.findByRole('button', { name: 'Show older activity' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Network down');
    expect(screen.getByText('Read grant summary')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry loading older activity' }));
    expect(await screen.findByText('Proposed: Update the award deadline')).toBeInTheDocument();
    expect(screen.getByText('Read grant summary')).toBeInTheDocument();
    await waitFor(() =>
      expect(listAgentActivity).toHaveBeenLastCalledWith({
        nonprofitId: 'org-1',
        keyId: 'key-1',
        cursor: '2026-10-06T12:00:00Z',
        limit: 25,
      }),
    );
    expect(screen.queryByRole('button', { name: 'Show older activity' })).not.toBeInTheDocument();
  });
});
