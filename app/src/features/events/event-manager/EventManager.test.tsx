/**
 * The event detail view's check-in path, rendered for real.
 *
 * This file did not exist until 2026-09-03, and that is why the defect it
 * pins lived: `handleCheckIn` updated the row and then called `fetchRSVPs()`
 * or `fetchTickets()`, two props no parent ever supplied (the registry's
 * shell bag carries neither, and EventsView had nothing to forward). The
 * write landed, a TypeError fired, and the success receipt never showed.
 *
 * The refetch now comes from `useWorkspaceData().refresh`, so the provider
 * here is the REAL one: a harness owns the rows and its `refresh` swaps in
 * what a reload would return, which is what proves the list re-reads the row
 * rather than that a spy was called.
 */
import React, { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { WorkspaceDataProvider } from '@contexts/WorkspaceDataContext';

const toast = { success: vi.fn(), error: vi.fn(), partial: vi.fn() };
const updateWhere = vi.fn();

vi.mock('@api', () => ({
  eventsApi: { updateWhere: (...args: unknown[]) => updateWhere(...args) },
}));
// The receipt door (DR-007), mocked at the module boundary.
vi.mock('@components/ui/Toast', () => ({
  useToast: () => toast,
}));
// framer-motion -> plain elements so enter/exit are synchronous in jsdom.
vi.mock('framer-motion', () => {
  type MotionDivProps = React.HTMLAttributes<HTMLDivElement> & {
    initial?: unknown;
    animate?: unknown;
    exit?: unknown;
    transition?: unknown;
  };
  const MotionDiv = React.forwardRef<HTMLDivElement, MotionDivProps>(
    ({ initial, animate, exit, transition, children, ...rest }, ref) => {
      void initial;
      void animate;
      void exit;
      void transition;
      return (
        <div ref={ref} {...rest}>
          {children}
        </div>
      );
    },
  );
  MotionDiv.displayName = 'MotionDiv';
  return {
    motion: { div: MotionDiv },
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

import { EventManager } from './EventManager';

const EVENT_ID = 'evt-1';
const event = { id: EVENT_ID, title: 'Spring Gala', event_date: '2026-05-01', event_type: 'paid' };
const rsvp = {
  id: 'rsvp-1',
  event_id: EVENT_ID,
  status: 'committed',
  profiles: { full_name: 'Ada Lovelace' },
};
const ticket = {
  id: 'tkt-1',
  event_id: EVENT_ID,
  payment_status: 'completed',
  check_in_status: 'not_checked_in',
  total_charged: '40.00',
  attendee_name: 'Grace Hopper',
};

/**
 * Owns the rows the way the dashboard does. `refresh` is what the workspace
 * would do on a reload: hand back rows that carry the new status.
 */
function Harness({
  refresh,
  rsvps: initialRsvps = [rsvp],
  tickets: initialTickets = [ticket],
}: {
  refresh: ReturnType<typeof vi.fn>;
  rsvps?: (typeof rsvp)[];
  tickets?: (typeof ticket)[];
}) {
  const [rsvps, setRsvps] = useState(initialRsvps);
  const [tickets, setTickets] = useState(initialTickets);
  const doRefresh = (opts?: { background?: boolean }) => {
    refresh(opts);
    setRsvps((rows) => rows.map((r) => ({ ...r, status: 'checked_in' })));
    setTickets((rows) => rows.map((t) => ({ ...t, check_in_status: 'checked_in' })));
  };
  return (
    <WorkspaceDataProvider
      nonprofit={{ id: 'org-1' }}
      user={null}
      profile={null}
      team={[]}
      events={[event]}
      donations={[]}
      volunteers={[]}
      invitations={[]}
      rsvps={rsvps}
      tickets={tickets}
      refresh={doRefresh}
    >
      <EventManager
        selectedEventId={EVENT_ID}
        setSelectedEventId={vi.fn()}
        events={[event]}
        tickets={tickets}
        rsvps={rsvps}
        donations={[]}
        handleEventPhotoUpload={vi.fn()}
        navigate={vi.fn()}
      />
    </WorkspaceDataProvider>
  );
}

const checkInButtons = () => screen.getAllByRole('button', { name: 'Check In' });

describe('EventManager check-in', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateWhere.mockResolvedValue({ error: null });
  });

  it('updates the RSVP row and shows the success receipt without throwing', async () => {
    const refresh = vi.fn();
    render(<Harness refresh={refresh} />);

    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    fireEvent.click(checkInButtons()[0]);

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Guest checked in'));
    expect(updateWhere).toHaveBeenCalledWith(
      'event_rsvps',
      { id: 'rsvp-1' },
      { status: 'checked_in' },
    );
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('updates the ticket row through check_in_status', async () => {
    const refresh = vi.fn();
    render(<Harness refresh={refresh} rsvps={[]} />);

    fireEvent.click(checkInButtons()[0]);

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Guest checked in'));
    expect(updateWhere).toHaveBeenCalledWith(
      'event_tickets',
      { id: 'tkt-1' },
      { check_in_status: 'checked_in' },
    );
  });

  it('shows the error receipt and does not refetch when the update fails', async () => {
    updateWhere.mockResolvedValue({ error: new Error('row locked') });
    const refresh = vi.fn();
    render(<Harness refresh={refresh} />);

    fireEvent.click(checkInButtons()[0]);

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toast.success).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    // The row still reads as not checked in: nothing lied about the write.
    expect(checkInButtons()).toHaveLength(2);
  });

  it('refetches in the background and the list reflects the new status', async () => {
    const refresh = vi.fn();
    render(<Harness refresh={refresh} />);

    fireEvent.click(checkInButtons()[0]);

    await waitFor(() => expect(refresh).toHaveBeenCalledWith({ background: true }));
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /Checked In/ }).length).toBeGreaterThan(0),
    );
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('removes a check-in by writing the resting status for that table', async () => {
    const refresh = vi.fn();
    render(
      <Harness
        refresh={refresh}
        rsvps={[{ ...rsvp, status: 'checked_in' }]}
        tickets={[{ ...ticket, check_in_status: 'checked_in' }]}
      />,
    );

    const [rsvpButton, ticketButton] = screen.getAllByRole('button', { name: /Checked In/ });
    fireEvent.click(rsvpButton);
    fireEvent.click(ticketButton);

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(2));
    expect(updateWhere).toHaveBeenCalledWith(
      'event_rsvps',
      { id: 'rsvp-1' },
      { status: 'committed' },
    );
    expect(updateWhere).toHaveBeenCalledWith(
      'event_tickets',
      { id: 'tkt-1' },
      { check_in_status: 'not_checked_in' },
    );
    expect(toast.success).toHaveBeenCalledWith('Guest check-in removed');
  });
});
