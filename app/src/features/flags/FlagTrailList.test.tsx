import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import type { FlagStatus, FlagWithTrail } from './flagModel';

const listMyFlags = vi.fn();
const closeFlag = vi.fn();
const incidentCounts = vi.fn();
vi.mock('@api', () => ({
  FLAG_LINE_MAX: 500,
  flagsApi: {
    listMyFlags: (...args: unknown[]) => listMyFlags(...args),
    closeFlag: (...args: unknown[]) => closeFlag(...args),
    incidentCounts: (...args: unknown[]) => incidentCounts(...args),
  },
}));
vi.mock('@contexts/AuthContext', () => ({ useAuthSession: () => ({ user: { id: 'user-1' } }) }));

import { FlagTrailList } from './FlagTrailList';
import { FlagTrailPane, openFlagTrail } from './FlagTrailPane';

/** The eight statuses and the reporter's label for each (FLAG_IT_PROGRAM.md, section 5). */
const LABELS: Record<FlagStatus, string> = {
  received: 'Received',
  seen: 'We can see it',
  fixing: 'Being fixed',
  on_the_way: 'On the way',
  live: 'Live',
  confirmed: 'Confirmed',
  reopened: 'Reopened',
  quiet_closed: 'Closed quietly',
};
const STATUSES = Object.keys(LABELS) as FlagStatus[];

function item(
  id: string,
  status: FlagStatus,
  labels: FlagStatus[],
  extra: Partial<FlagWithTrail['flag']> = {},
): FlagWithTrail {
  const flagId = `${id}-0000-4000-8000-000000000000`;
  return {
    flag: {
      id: flagId,
      reporter_id: 'user-1',
      severity: 'workaround',
      line: `Line for ${id}`,
      status,
      incident_id: null,
      created_at: '2026-09-17T10:00:00Z',
      ...extra,
    },
    trail: labels.map((label, i) => ({
      id: i + 1,
      report_id: flagId,
      label,
      note: label === 'quiet_closed' ? 'Closed quietly: not a confirmation.' : null,
      at: `2026-09-17T1${i}:00:00Z`,
    })),
  };
}

const renderList = (nonprofitId: string | null = 'org-1') =>
  render(<FlagTrailList nonprofitId={nonprofitId} reporterId="user-1" onClose={() => undefined} />);

beforeEach(() => {
  listMyFlags.mockReset();
  closeFlag.mockReset();
  incidentCounts.mockReset().mockResolvedValue({ data: null, error: null });
});

describe('FlagTrailList', () => {
  it('maps every status to the reporter label, with the severity word and the quiet-close note', async () => {
    listMyFlags.mockResolvedValue({
      data: STATUSES.map((s, i) => item(`f${i}`, s, [s])),
      error: null,
    });
    renderList();
    for (const label of Object.values(LABELS)) {
      expect(await screen.findByText(label)).toBeInTheDocument();
    }
    expect(screen.getAllByText('I can work around it')).toHaveLength(STATUSES.length);
    expect(screen.getByText('Closed quietly: not a confirmation.')).toBeInTheDocument();
    expect(incidentCounts).not.toHaveBeenCalled();
  });

  it('shows That fixed it and Still happening only while the flag is live, and only to its reporter', async () => {
    listMyFlags.mockResolvedValue({
      data: [
        item('live', 'live', ['received', 'seen', 'fixing', 'on_the_way', 'live']),
        item('fixing', 'fixing', ['received', 'fixing']),
        item('other', 'live', ['received', 'live'], { reporter_id: 'user-2' }),
      ],
      error: null,
    });
    renderList();
    const live = await screen.findByRole('article', { name: 'Flag live' });
    expect(within(live).getByRole('button', { name: 'That fixed it' })).toBeInTheDocument();
    expect(within(live).getByRole('button', { name: 'Still happening' })).toBeInTheDocument();
    for (const name of ['Flag fixing', 'Flag other']) {
      expect(within(screen.getByRole('article', { name })).queryAllByRole('button')).toHaveLength(
        0,
      );
    }
  });

  it('That fixed it closes with true, Still happening with false; each refetches and is announced politely', async () => {
    const user = userEvent.setup();
    listMyFlags.mockResolvedValue({ data: [item('live', 'live', ['live'])], error: null });
    closeFlag.mockResolvedValue({ data: null, error: null });
    renderList();
    const receipt = screen.getByTestId('flag-trail-receipt');
    expect(receipt).toHaveAttribute('aria-live', 'polite');
    expect(receipt).toHaveAttribute('role', 'status');

    await user.click(await screen.findByRole('button', { name: 'That fixed it' }));
    expect(closeFlag).toHaveBeenLastCalledWith('live-0000-4000-8000-000000000000', true);
    await waitFor(() =>
      expect(within(receipt).getByText('Thank you. Marked as fixed.')).toBeInTheDocument(),
    );
    await waitFor(() => expect(listMyFlags).toHaveBeenCalledTimes(2));

    await user.click(await screen.findByRole('button', { name: 'Still happening' }));
    expect(closeFlag).toHaveBeenLastCalledWith('live-0000-4000-8000-000000000000', false);
    await waitFor(() =>
      expect(within(receipt).getByText('Reopened. We will look again.')).toBeInTheDocument(),
    );
    await waitFor(() => expect(listMyFlags).toHaveBeenCalledTimes(3));
  });

  it('a refused close leaves an alert and does not refetch', async () => {
    const user = userEvent.setup();
    listMyFlags.mockResolvedValue({ data: [item('live', 'live', ['live'])], error: null });
    closeFlag.mockResolvedValue({
      data: null,
      error: new Error('Only the reporter closes or reopens a flag.'),
    });
    renderList();
    await user.click(await screen.findByRole('button', { name: 'Still happening' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'That did not save. Only the reporter closes or reopens a flag.',
    );
    expect(listMyFlags).toHaveBeenCalledTimes(1);
  });

  it('says how many other organizations see the incident, hides the line at zero, and never a name', async () => {
    listMyFlags.mockResolvedValue({
      data: [
        item('shared', 'seen', ['received', 'seen'], { incident_id: 'inc-1' }),
        item('alone', 'seen', ['received', 'seen'], { incident_id: 'inc-2' }),
        item('none', 'received', ['received']),
      ],
      error: null,
    });
    incidentCounts.mockImplementation(async (id: string) => ({
      data: id.startsWith('shared')
        ? { report_count: 4, org_count: 3, status: 'open', names: ['Riverbend Shelter'] }
        : { report_count: 1, org_count: 1, status: 'open' },
      error: null,
    }));
    renderList();
    const shared = await screen.findByRole('article', { name: 'Flag shared' });
    expect(
      await within(shared).findByText('Also seen by 2 other organizations'),
    ).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('Riverbend Shelter');
    expect(screen.queryAllByText(/Also seen by/)).toHaveLength(1);
    expect(incidentCounts).toHaveBeenCalledTimes(2);
    expect(incidentCounts).not.toHaveBeenCalledWith('none-0000-4000-8000-000000000000');
  });

  it('renders loading, empty, error and no-organization as distinct states', async () => {
    let resolve: (v: { data: FlagWithTrail[]; error: null }) => void = () => undefined;
    listMyFlags.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    const view = renderList();
    expect(screen.getByRole('status', { name: 'Loading your flags' })).toBeInTheDocument();
    await act(async () => resolve({ data: [], error: null }));
    expect(await screen.findByText('No flags yet')).toBeInTheDocument();
    expect(
      screen.getByText('Press Flag it on any page where something broke.'),
    ).toBeInTheDocument();
    view.unmount();

    listMyFlags.mockResolvedValueOnce({ data: null, error: new Error('permission denied') });
    const failed = renderList();
    expect(await screen.findByRole('alert')).toHaveTextContent('permission denied');
    expect(screen.queryByText('No flags yet')).not.toBeInTheDocument();
    failed.unmount();

    renderList(null);
    expect(screen.getByText('Pick an organization first')).toBeInTheDocument();
    expect(listMyFlags).toHaveBeenCalledTimes(2);
  });
});

describe('FlagTrailPane', () => {
  it('opens on the bus as the labelled Your flags sheet with the signed-in reporter, and Escape closes it', async () => {
    const user = userEvent.setup();
    listMyFlags.mockResolvedValue({ data: [item('live', 'live', ['live'])], error: null });
    render(<FlagTrailPane nonprofitId="org-1" />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    act(() => openFlagTrail());
    const sheet = screen.getByRole('dialog', { name: 'Your flags' });
    expect(within(sheet).getByRole('heading', { name: 'Your flags' })).toBeInTheDocument();
    expect(listMyFlags).toHaveBeenCalledWith('org-1');
    // The reporter comes from the session, so their live flag carries the two words.
    expect(await within(sheet).findByRole('button', { name: 'That fixed it' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
