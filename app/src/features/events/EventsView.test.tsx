import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

const ws = {
  nonprofit: { id: 'org-1', name: 'Harbor Civic Arts' },
  events: [{ id: 'ev-1', title: 'Benefit Night', event_date: '2026-12-01T18:00:00' }],
  rsvps: [],
  tickets: [],
  volunteers: [],
  refresh: vi.fn(),
};
const limits = { canCreate: true, isAtLimit: false, maxCount: 5, isUnlimited: true };

vi.mock('@contexts/WorkspaceDataContext', () => ({ useWorkspaceData: () => ws }));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ isDemoMode: false, isFree: false }),
}));
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), partial: vi.fn() }),
}));
vi.mock('@features/phil', () => ({
  DASHBOARD_TAB_ACCENTS: { events: '#F4703A' },
  consumePhilUiActionHandoff: () => null,
  PHIL_UI_ACTION_EVENT: 'phil-ui-action',
}));
vi.mock('@hooks/useResourceLimit', () => ({ useResourceLimit: () => limits }));
vi.mock('@hooks/useStripeCheckout', () => ({
  useStripeCheckout: () => ({ redirectToCheckout: vi.fn() }),
}));
vi.mock('@api', () => ({
  eventsApi: { create: vi.fn(), createTicketTypes: vi.fn() },
  uploadWorkspaceFile: vi.fn(),
}));
vi.mock('./event-creator', () => ({ default: () => <div data-testid="event-creator-modal" /> }));
vi.mock('./grid/EventsCardPage', () => ({
  default: (p: { routeTabId?: string | null; onCreateEvent?: () => void }) => (
    <div data-testid="events-card-page" data-route={p.routeTabId ?? ''}>
      <button type="button" onClick={p.onCreateEvent}>
        Card new event
      </button>
    </div>
  ),
}));

import EventsView from './EventsView';

const ManagerStub = ({ selectedEventId }: { selectedEventId?: string }) => (
  <div data-testid="event-manager">{selectedEventId}</div>
);

describe('EventsView', () => {
  it('mounts EventsCardPage directly, forwards routeTabId, and opens EventCreator', async () => {
    render(
      <MemoryRouter>
        <EventsView
          onSelectEvent={vi.fn()}
          selectedEventId={null}
          EventManager={null}
          routeTabId="events:ticketing"
        />
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('events-card-page')).toHaveAttribute(
      'data-route',
      'events:ticketing',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Card new event' }));
    expect(screen.getByTestId('event-creator-modal')).toBeInTheDocument();
  });

  it('opens EventCreator on inbound Phil UI action handoff event', async () => {
    render(
      <MemoryRouter>
        <EventsView onSelectEvent={vi.fn()} selectedEventId={null} EventManager={null} />
      </MemoryRouter>,
    );
    await screen.findByTestId('events-card-page');
    fireEvent(
      window,
      new CustomEvent('phil-ui-action', {
        detail: {
          action: { type: 'open_creation_flow', entityKind: 'event', prefill: { title: 'Gala' } },
        },
      }),
    );
    expect(screen.getByTestId('event-creator-modal')).toBeInTheDocument();
  });

  it('renders EventManager when selectedEventId is set', () => {
    render(
      <MemoryRouter>
        <EventsView
          onSelectEvent={vi.fn()}
          selectedEventId="ev-1"
          EventManager={ManagerStub as unknown as React.ComponentType<Record<string, unknown>>}
        />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('event-manager')).toHaveTextContent('ev-1');
    expect(screen.queryByTestId('events-card-page')).toBeNull();
  });
});
