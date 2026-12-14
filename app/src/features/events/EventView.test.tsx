import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { api, eventsApi } from '@api';
import EventView from './EventView';

interface ViewerState {
  user: { id: string; user_metadata: Record<string, string> } | null;
  profile: { nonprofit_id: string | null; full_name: string } | null;
}

const viewer: ViewerState = { user: null, profile: null };

vi.mock('@api', () => ({
  api: { list: vi.fn() },
  eventsApi: {
    getWithNonprofit: vi.fn(),
    listRsvps: vi.fn(),
    listTicketTypes: vi.fn(),
    checkRsvpStatus: vi.fn(),
  },
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: viewer.user }),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ profile: viewer.profile }),
}));

vi.mock('./hooks/useCheckoutSuccessOrder', () => ({
  useCheckoutSuccessOrder: () => null,
}));

const EVENT_ROW = {
  id: 'ev-1',
  title: 'Spring Gala',
  description: 'An evening with the org.',
  event_date: '2026-11-01T18:00:00Z',
  event_type: 'free',
  nonprofit_id: 'org-1',
  location: 'Main Hall',
  // The public view embed: no owner_id column.
  nonprofits: { name: 'Host Org', logo_url: null },
};

function renderEventView() {
  return render(
    <MemoryRouter initialEntries={['/event/ev-1']}>
      <Routes>
        <Route path="/event/:id" element={<EventView />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('EventView manage control', () => {
  beforeEach(() => {
    vi.mocked(eventsApi.getWithNonprofit).mockResolvedValue({ data: EVENT_ROW, error: null });
    vi.mocked(eventsApi.listRsvps).mockResolvedValue({ data: [], error: null });
    vi.mocked(eventsApi.listTicketTypes).mockResolvedValue({ data: [], error: null });
    vi.mocked(eventsApi.checkRsvpStatus).mockResolvedValue({ data: null, error: null });
    vi.mocked(api.list).mockReset();
  });

  it('shows host check-in to an org admin whose profile is not linked to the org', async () => {
    viewer.user = { id: 'owner-1', user_metadata: {} };
    viewer.profile = { nonprofit_id: null, full_name: 'Org Owner' };
    vi.mocked(api.list).mockResolvedValue({
      data: [{ id: 'admin-row-1' }],
      error: null,
      count: null,
      hasMore: false,
    });

    renderEventView();

    expect(await screen.findByRole('button', { name: /host check-in/i })).toBeDefined();
  });

  it('hides host check-in from an unrelated signed-in user', async () => {
    viewer.user = { id: 'stranger-1', user_metadata: {} };
    viewer.profile = { nonprofit_id: 'org-2', full_name: 'Stranger' };
    vi.mocked(api.list).mockResolvedValue({ data: [], error: null, count: null, hasMore: false });

    renderEventView();

    expect((await screen.findAllByText('Spring Gala')).length).toBeGreaterThan(0);
    await waitFor(() => expect(vi.mocked(api.list)).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: /host check-in/i })).toBeNull();
  });
});
