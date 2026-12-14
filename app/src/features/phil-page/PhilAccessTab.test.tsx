import type { ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ listPrograms: vi.fn(), listChannels: vi.fn() }));
vi.mock('@api', () => ({
  programsApi: { list: api.listPrograms },
  programFieldChannelsApi: { list: api.listChannels },
}));
vi.mock('@features/agent-tasks', () => ({ workspaceLabelForTab: () => 'Phil' }));

import { PhilAccessTab } from './PhilAccessTab';
import { buildReachGroups } from './philPageModel';

const team = [
  { id: 'seat-1', profile_id: 'u-1', status: 'active', role: 'founder', full_name: 'Dana Ruiz' },
  { id: 'seat-2', profile_id: 'u-2', status: 'removed', role: 'staff', full_name: 'Gone Person' },
];

function renderTab(roster: unknown = team) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrap = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return render(
    <PhilAccessTab groups={buildReachGroups(1, true)} team={roster} nonprofitId="np-1" />,
    { wrapper: wrap },
  );
}

const choose = (group: string) =>
  fireEvent.click(
    within(document.querySelector(`[data-group="${group}"]`) as HTMLElement).getByRole('button'),
  );

beforeEach(() => {
  vi.clearAllMocks();
  api.listPrograms.mockResolvedValue({
    data: { programs: [{ id: 'p1', name: 'Food pantry', lead_team_member_id: 'seat-1' }] },
    error: null,
  });
  api.listChannels.mockResolvedValue({ data: [{ active: true }], error: null });
});

describe('PhilAccessTab', () => {
  it('opens on staff and board with each active seat, and reads no programs until asked', () => {
    renderTab();
    const panel = screen.getByTestId('phil-access-panel');
    expect(within(panel).getByRole('heading', { name: 'Staff and board' })).toBeTruthy();
    expect(within(panel).getByText('Dana Ruiz')).toBeTruthy();
    expect(within(panel).getByText('Founder')).toBeTruthy();
    expect(within(panel).getByText('Workspace, iMessage, SMS, WhatsApp')).toBeTruthy();
    expect(within(panel).queryByText('Gone Person')).toBeNull();
    expect(api.listPrograms).not.toHaveBeenCalled();
  });

  it('says the roster has not loaded rather than showing nobody', () => {
    renderTab(null);
    expect(screen.getByText('The team roster has not loaded yet.')).toBeTruthy();
  });

  it('shows each program and whether it has a field line', async () => {
    renderTab();
    choose('field');
    const panel = screen.getByTestId('phil-access-panel');
    expect(await within(panel).findByText('Food pantry')).toBeTruthy();
    expect(within(panel).getByText('Set up')).toBeTruthy();
    expect(within(panel).getByText('1 phone')).toBeTruthy();
    expect(api.listChannels).toHaveBeenCalledWith('p1');
  });

  it('says "Not set up" honestly with no programs, and an error when the read fails', async () => {
    api.listPrograms.mockResolvedValueOnce({ data: { programs: [] }, error: null });
    const { unmount } = renderTab();
    choose('field');
    expect(await screen.findByText(/^Not set up\. No programs yet/)).toBeTruthy();
    unmount();
    api.listChannels.mockResolvedValueOnce({ data: [], error: { message: 'denied' } });
    renderTab();
    choose('field');
    expect(await screen.findByText('Field lines did not load.')).toBeTruthy();
    expect(screen.queryByText('Not set up')).toBeNull();
  });

  it('shows donors and supporters as not connected, with no invite form', () => {
    renderTab();
    choose('supporters');
    const panel = screen.getByTestId('phil-access-panel');
    expect(within(panel).getByText(/^Not connected\./)).toBeTruthy();
    expect(within(panel).queryByRole('textbox')).toBeNull();
  });
});
