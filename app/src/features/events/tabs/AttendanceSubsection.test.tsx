// @vitest-environment jsdom
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AttendanceSubsection } from './AttendanceSubsection';

const sampleEvents = [
  {
    id: 'evt-1',
    title: 'Spring Benefit Dinner',
    event_date: '2099-05-14T18:30:00Z',
    location: 'Fort Mason',
  },
  {
    id: 'evt-2',
    title: 'Neighborhood Forum',
    event_date: '2099-06-20T18:00:00Z',
    location: 'Civic Center',
  },
];

const sampleRsvps = [
  {
    id: 'rsvp-1',
    event_id: 'evt-1',
    status: 'checked_in',
    guest_name: 'Elena Vance',
    guest_email: 'elena@example.org',
    paddle_number: '101',
    table_number: '1',
    checked_in_at: '2099-05-14T18:45:00Z',
  },
  {
    id: 'rsvp-2',
    event_id: 'evt-1',
    status: 'committed',
    guest_name: 'Marcus Sterling',
    guest_email: 'marcus@example.org',
    table_number: '2',
  },
];

describe('AttendanceSubsection (Board 50)', () => {
  it('does not invent guests when the event has no RSVPs', () => {
    render(<AttendanceSubsection events={sampleEvents} rsvps={[]} />);
    expect(screen.getByText('No guests are recorded for this event.')).toBeTruthy();
    expect(screen.queryByText(/Elena Vance/)).toBeNull();
    expect(screen.queryByText(/Jonathan Sterling/)).toBeNull();
    expect(screen.queryByText(/Clara Morales/)).toBeNull();
    expect(screen.queryByText(/apexhealth/)).toBeNull();
  });

  it('renders EmptyState when no events exist', () => {
    render(<AttendanceSubsection events={[]} rsvps={[]} />);
    expect(screen.getByText('No Attendance Data')).toBeTruthy();
  });

  it('renders Attendance and Check-in cards plus DoorScannerShareCard and check-in table', () => {
    render(<AttendanceSubsection events={sampleEvents} rsvps={sampleRsvps} />);

    expect(screen.getByRole('region', { name: 'Attendance' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Check-in' })).toBeTruthy();
    expect(screen.getByText(/Spring Benefit Dinner · ATTENDANCE/i)).toBeTruthy();
    expect(screen.getByText('1 of 2')).toBeTruthy();
    expect(screen.getByText('by phone')).toBeTruthy();
    expect(screen.getByText(/Phil thanks new people by text the next morning/i)).toBeTruthy();

    // DoorScannerShareCard moved from Ticketing to Attendance
    expect(screen.getByText('Door scanner links')).toBeTruthy();

    // Check-in and undo in table
    const checkInBtn = screen.getByRole('button', { name: /check in/i });
    fireEvent.click(checkInBtn);
    expect(screen.getByText('2 of 2')).toBeTruthy();

    const undoBtns = screen.getAllByRole('button', { name: /undo/i });
    fireEvent.click(undoBtns[0]);
    expect(screen.getByText('1 of 2')).toBeTruthy();
  });
});
