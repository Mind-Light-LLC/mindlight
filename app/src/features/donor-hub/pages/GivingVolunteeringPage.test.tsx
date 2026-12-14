import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import GivingVolunteeringPage from './GivingVolunteeringPage';
import type { DonorVolunteerLog } from '../types';

const log = {
  id: 'v-1',
  hours: 3,
  nonprofits: { name: 'River Cleanup Fund', logo_url: null },
} as unknown as DonorVolunteerLog;

describe('GivingVolunteeringPage', () => {
  it('renders the reused volunteering content', () => {
    render(<GivingVolunteeringPage upcomingEvents={[]} volunteerLogs={[log]} totalHours={3} />);
    expect(screen.getByRole('heading', { name: 'Volunteering' })).toBeInTheDocument();
    expect(screen.getAllByText('Logged hours').length).toBeGreaterThan(0);
    expect(screen.getByText('River Cleanup Fund')).toBeInTheDocument();
  });

  it('renders the existing empty state with no activity', () => {
    render(<GivingVolunteeringPage upcomingEvents={[]} volunteerLogs={[]} totalHours={0} />);
    expect(screen.getByText('No volunteering yet')).toBeInTheDocument();
  });
});
