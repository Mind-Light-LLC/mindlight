import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

const list = vi.fn();
vi.mock('@api', () => ({ eventsApi: { list: (...args: unknown[]) => list(...args) } }));

import EventsSubtab from './EventsSubtab';

const UTC = { timeZone: 'UTC' } as const;

const future = () => new Date(Date.now() + 7 * 86400000).toISOString();
const pastDate = () => new Date(Date.now() - 7 * 86400000).toISOString();

afterEach(() => {
  vi.clearAllMocks();
});

const renderSubtab = (nonprofitId: string | null = 'np-1') =>
  render(<EventsSubtab nonprofit={nonprofitId ? { id: nonprofitId } : null} formatOptions={UTC} />);

describe('EventsSubtab', () => {
  it('asks for the events of the org it was given, and nobody else', async () => {
    list.mockResolvedValue({ data: [], error: null });

    renderSubtab('np-42');

    await waitFor(() => expect(list).toHaveBeenCalledWith('np-42'));
  });

  it('renders the real rows the query returned, split by date', async () => {
    list.mockResolvedValue({
      data: [
        {
          id: 'e1',
          title: 'Riverbank Cleanup',
          event_date: future(),
          venue: 'Rivertown Park',
          current_attendees: 6,
          max_capacity: 20,
          event_metadata: { kind: 'volunteer' },
        },
        { id: 'e2', title: 'Spring Gala', event_date: pastDate(), current_attendees: 88 },
      ],
      error: null,
    });

    renderSubtab();

    expect(await screen.findByText('Riverbank Cleanup')).toBeInTheDocument();
    expect(screen.getByText('Rivertown Park')).toBeInTheDocument();
    expect(screen.getByText('6/20')).toBeInTheDocument();
    expect(screen.getByText('Volunteer Day')).toBeInTheDocument();

    expect(screen.getByText('Spring Gala')).toBeInTheDocument();
    expect(screen.getByText('88 registered')).toBeInTheDocument();
  });

  it('shows a plain count instead of a bar when no capacity is set', async () => {
    list.mockResolvedValue({
      data: [{ id: 'e1', title: 'Open House', event_date: future(), current_attendees: 3 }],
      error: null,
    });

    renderSubtab();

    expect(await screen.findByText('Open House')).toBeInTheDocument();
    expect(screen.getByText(/3 people/)).toBeInTheDocument();
    expect(screen.getByText('(no capacity set)')).toBeInTheDocument();
  });

  it('never claims a volunteer count for an event', async () => {
    list.mockResolvedValue({
      data: [
        {
          id: 'e1',
          title: 'Riverbank Cleanup',
          event_date: future(),
          current_attendees: 6,
          max_capacity: 20,
        },
      ],
      error: null,
    });

    renderSubtab();

    await screen.findByText('Riverbank Cleanup');
    expect(screen.queryByText(/volunteers/i)).toBeNull();
    expect(screen.queryByText(/hours logged/i)).toBeNull();
    expect(screen.getByText('Registered')).toBeInTheDocument();
  });

  it('offers no create action, because events are created in the Events workspace', async () => {
    list.mockResolvedValue({ data: [], error: null });

    renderSubtab();

    await screen.findByText('No events yet');
    expect(screen.queryByRole('button', { name: /create event/i })).toBeNull();
  });

  it('shows an empty state rather than an empty grid when the org has no events', async () => {
    list.mockResolvedValue({ data: [], error: null });

    renderSubtab();

    expect(await screen.findByText('No events yet')).toBeInTheDocument();
  });

  it('surfaces a query error instead of reporting a false success', async () => {
    // The api client resolves `{ data, error }` and never rejects, so a
    // component that ignores `error` renders an empty state on a failed read.
    list.mockResolvedValue({ data: null, error: { message: 'permission denied' } });

    renderSubtab();

    expect(await screen.findByText(/could not load your events/i)).toBeInTheDocument();
    expect(screen.queryByText('No events yet')).toBeNull();
  });

  it('does not query at all without an org', async () => {
    renderSubtab(null);

    await waitFor(() => expect(screen.queryByText('Loading events...')).toBeNull());
    expect(list).not.toHaveBeenCalled();
  });
});
