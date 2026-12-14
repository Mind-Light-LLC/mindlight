// @vitest-environment jsdom
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TicketingSubsection } from './TicketingSubsection';

const sampleEvents = [
  {
    id: 'evt-spring',
    title: 'Spring Benefit Dinner',
    event_date: '2099-05-14T18:30:00Z',
    event_type: 'paid',
    ticket_price: 85,
    max_capacity: 180,
    location: 'Fort Mason',
  },
  {
    id: 'evt-past',
    title: 'Winter Gathering',
    event_date: '2025-12-01T18:00:00Z',
    event_type: 'free',
    ticket_price: 0,
    max_capacity: 100,
    location: { name: 'Oakland Hall' },
  },
];

const sampleTickets = [
  {
    id: 't-1',
    event_id: 'evt-spring',
    attendee_name: 'Maya Lin',
    attendee_email: 'maya@example.org',
    ticket_code: 'TKT-101',
    total_charged: 85,
    payment_status: 'completed',
    check_in_status: 'checked_in',
    quantity: 1,
    is_comp: false,
  },
  {
    id: 't-2',
    event_id: 'evt-spring',
    attendee_name: 'Devon Reed',
    attendee_email: 'devon@example.org',
    ticket_code: 'TKT-102',
    total_charged: 0,
    payment_status: 'completed',
    check_in_status: 'not_checked_in',
    quantity: 1,
    is_comp: true,
  },
];

const sampleRsvps = [
  { id: 'r-1', event_id: 'evt-spring', status: 'committed' },
  { id: 'r-2', event_id: 'evt-past', status: 'checked_in' },
];

describe('TicketingSubsection (Board 49)', () => {
  it('renders EmptyState when there are no events and triggers onGoToOverview', () => {
    const onGoToOverview = vi.fn();
    render(
      <TicketingSubsection events={[]} tickets={[]} rsvps={[]} onGoToOverview={onGoToOverview} />,
    );

    expect(screen.getByText('No Events Yet')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /create an event/i }));
    expect(onGoToOverview).toHaveBeenCalledTimes(1);
  });

  it('renders Board 49 Tickets and Ticket page sections with public /event/:id link and Phil actions', () => {
    render(
      <TicketingSubsection events={sampleEvents} tickets={sampleTickets} rsvps={sampleRsvps} />,
    );

    expect(screen.getByRole('region', { name: 'Tickets' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Ticket page' })).toBeTruthy();
    expect(screen.getByText(/Spring Benefit Dinner · TICKETS/i)).toBeTruthy();
    expect(screen.getByText('2 of 180')).toBeTruthy();
    expect(screen.getByText('1 issued')).toBeTruthy();

    // Public page card links to /event/evt-spring
    expect(screen.getByText('mindlight.studio/event/evt-spring')).toBeTruthy();
    const previewLink = screen.getByRole('link', { name: 'Preview' });
    expect(previewLink.getAttribute('href')).toBe('/event/evt-spring');

    expect(screen.queryByRole('button', { name: 'Ask Phil' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Read it' })).toBeNull();
    expect(screen.queryByText(/Phil drafted/)).toBeNull();
    expect(screen.queryByText('$600')).toBeNull();

    // Switching events updates the active event
    fireEvent.click(screen.getByText('Winter Gathering'));
    expect(screen.getByText(/Winter Gathering · TICKETS/i)).toBeTruthy();
  });
});
