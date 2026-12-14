import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { DonorRsvpRow, DonorVolunteerLog } from '../types';
import VolunteeringTab from './VolunteeringTab';

const FUTURE = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

const upcoming: DonorRsvpRow[] = [
  {
    event_id: 'e-1',
    status: 'going',
    nonprofit_events: {
      id: 'e-1',
      title: 'River cleanup day',
      event_date: FUTURE,
      location: 'Sacramento',
      nonprofits: { name: 'River Cleanup Collective', logo_url: null },
    },
  },
];

const logs: DonorVolunteerLog[] = [
  {
    id: 'v-1',
    hours: 2.5,
    nonprofits: { name: 'River Cleanup Collective', logo_url: null },
  } as DonorVolunteerLog,
  {
    id: 'v-2',
    hours: 'not-a-number' as unknown as number,
    nonprofits: null,
  } as DonorVolunteerLog,
];

describe('VolunteeringTab', () => {
  it('renders logged hours and upcoming counts from real rows', () => {
    render(<VolunteeringTab upcomingEvents={upcoming} volunteerLogs={logs} totalHours={2.5} />);
    expect(screen.getByText('2.5')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('River cleanup day')).toBeInTheDocument();
    expect(screen.getByText('2.5h')).toBeInTheDocument();
    expect(screen.getByText('0h')).toBeInTheDocument();
  });

  it('uses honest section labels, not the old fabricated ones', () => {
    render(<VolunteeringTab upcomingEvents={upcoming} volunteerLogs={logs} totalHours={2.5} />);
    expect(screen.getByText('Upcoming events')).toBeInTheDocument();
    expect(screen.getAllByText('Logged hours').length).toBeGreaterThan(0);
    expect(screen.queryByText(/ACTIVE DEPLOYMENTS/i)).toBeNull();
    expect(screen.queryByText(/HISTORICAL RECORD/i)).toBeNull();
  });

  it('skips rsvp rows whose event join is missing', () => {
    const withNullEvent: DonorRsvpRow[] = [
      ...upcoming,
      { event_id: 'e-2', status: 'going', nonprofit_events: null },
    ];
    render(<VolunteeringTab upcomingEvents={withNullEvent} volunteerLogs={[]} totalHours={0} />);
    expect(screen.getAllByText('River cleanup day')).toHaveLength(1);
  });

  it('renders the honest glass empty state when there is nothing to show', () => {
    render(<VolunteeringTab upcomingEvents={[]} volunteerLogs={[]} totalHours={0} />);
    expect(screen.getByText('No volunteering yet')).toBeInTheDocument();
    expect(
      screen.getByText('Events you RSVP to and hours you log appear here.'),
    ).toBeInTheDocument();
  });
});
